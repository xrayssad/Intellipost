from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta
import re
from collections import Counter
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.letter import Letter, LetterStatus
from app.models.department import Department
from app.models.user import User
from app.models.logs import AuditLog, RoutingLog

router = APIRouter(tags=["Analytics"])

@router.get("/summary")
def summary(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    inst = user.institution_id
    total = db.query(func.count(Letter.id)).filter(Letter.institution_id == inst).scalar()
    by_status = dict(
        db.query(Letter.status, func.count(Letter.id))
        .filter(Letter.institution_id == inst)
        .group_by(Letter.status)
        .all()
    )
    by_dept = []
    for d in db.query(Department).filter(Department.institution_id == inst).all():
        n = (
            db.query(func.count(Letter.id))
            .filter(Letter.confirmed_department_id == d.id)
            .scalar()
        )
        by_dept.append({"department": d.name, "count": n})
    backlog = (
        db.query(func.count(Letter.id))
        .filter(
            Letter.institution_id == inst,
            Letter.status.in_(
                [LetterStatus.pending_review, LetterStatus.routed, LetterStatus.in_review]
            ),
        )
        .scalar()
    )

    # Average time to route / close (in hours)
    routed = (
        db.query(Letter.created_at, Letter.routed_at)
        .filter(Letter.institution_id == inst, Letter.routed_at.isnot(None))
        .all()
    )
    avg_route_hours = (
        sum((r - c).total_seconds() for c, r in routed) / len(routed) / 3600
        if routed
        else 0
    )
    closed = (
        db.query(Letter.routed_at, Letter.closed_at)
        .filter(Letter.institution_id == inst, Letter.closed_at.isnot(None))
        .all()
    )
    avg_close_hours = (
        sum((cl - r).total_seconds() for r, cl in closed) / len(closed) / 3600
        if closed
        else 0
    )

    return {
        "total": total,
        "by_status": {str(k.value if hasattr(k, "value") else k): v for k, v in by_status.items()},
        "by_department": by_dept,
        "backlog": backlog,
        "avg_route_hours": round(avg_route_hours, 2),
        "avg_close_hours": round(avg_close_hours, 2),
    }

@router.get("/timeseries")
def timeseries(
    days: int = 14,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Letters created per day for last `days` days."""
    inst = user.institution_id
    since = datetime.utcnow() - timedelta(days=days)
    rows = (
        db.query(func.date(Letter.created_at), func.count(Letter.id))
        .filter(Letter.institution_id == inst, Letter.created_at >= since)
        .group_by(func.date(Letter.created_at))
        .order_by(func.date(Letter.created_at))
        .all()
    )
    return [{"date": str(d), "count": n} for d, n in rows]

@router.get("/by-department")
def by_department(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    inst = user.institution_id
    rows = (
        db.query(Department.name, func.count(Letter.id))
        .outerjoin(Letter, Letter.confirmed_department_id == Department.id)
        .filter(Department.institution_id == inst)
        .group_by(Department.name)
        .all()
    )
    return [{"department": name, "count": n} for name, n in rows]


_KINDS = [
    ("complaint", ["malalamiko", "lalamiko", "complaint", "outage", "downtime", "usumbufu", "kuchelewa"]),
    ("payment request", ["malipo", "ankara", "invoice", "payment", "bajeti", "budget", "tzs"]),
    ("leave request", ["likizo", "leave"]),
    ("staff request", ["recruitment", "ajira", "staff", "employee"]),
    ("tender", ["tender", "zabuni", "ununuzi", "rfq", "bid"]),
    ("court matter", ["kesi", "court", "mahakama", "lawsuit", "civil suit"]),
    ("ICT request", ["network", "mtandao", "software", "server", "internet"]),
]

_ACTIONS = {
    "complaint": "Reply to the repeated complaint and record what was done.",
    "payment request": "Check the open invoices and approve payment before the deadline.",
    "leave request": "Confirm the leave and name who will cover the work.",
    "staff request": "Complete the open staff approvals.",
    "tender": "Watch the tender dates so bids are not late.",
    "court matter": "Prepare the legal reply before the hearing date.",
    "ICT request": "Fix the system faults that affect office services.",
    "other": "Review letters with no clear category and route those still open.",
}


def _letter_kind(letter: Letter) -> str:
    blob = " ".join(
        part
        for part in (letter.subject, letter.summary, (letter.extracted_text or "")[:500])
        if part
    ).lower()
    best_name = "other"
    best_score = 0
    for name, words in _KINDS:
        score = sum(1 for word in words if word in blob)
        if score > best_score:
            best_score = score
            best_name = name
    return best_name


def _subject_key(subject: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (subject or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()[:140]


@router.get("/insights")
def insights(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Plain-language reading of which office is busiest, and what the letters ask for."""
    inst = user.institution_id
    departments = db.query(Department).filter(Department.institution_id == inst).all()
    names = {d.id: d.name for d in departments}
    letters = db.query(Letter).filter(Letter.institution_id == inst).all()
    open_status = {"pending_review", "routed", "in_review"}

    grouped = {name: [] for name in names.values()}
    grouped["Not yet routed"] = []
    for letter in letters:
        dept_id = letter.confirmed_department_id or letter.suggested_department_id
        grouped.setdefault(names.get(dept_id, "Not yet routed"), []).append(letter)

    cards = []
    for name, rows in grouped.items():
        if not rows and name == "Not yet routed":
            continue
        kinds = Counter(_letter_kind(letter) for letter in rows)
        dominant = kinds.most_common(1)[0][0] if rows else "other"
        subjects = Counter()
        originals = {}
        for letter in rows:
            key = _subject_key(letter.subject or "")
            if not key or key in {"no subject detected", "unknown"}:
                continue
            subjects[key] += 1
            originals.setdefault(key, letter.subject)
        top_key, top_count = subjects.most_common(1)[0] if subjects else ("", 0)
        top_issue = originals.get(top_key, "")
        open_count = sum(
            1
            for letter in rows
            if (letter.status.value if hasattr(letter.status, "value") else str(letter.status))
            in open_status
        )
        if not rows:
            note = "This department has no letters."
            action = "No action is needed now."
        else:
            kind_count = kinds[dominant]
            note = f"Most repeated: {dominant} ({kind_count} of {len(rows)})."
            if top_issue and top_count > 1:
                note += f" The same subject appears {top_count} times: {top_issue}."
            elif top_issue:
                note += f" Leading subject: {top_issue}."
            action = _ACTIONS.get(dominant, _ACTIONS["other"])
        cards.append(
            {
                "department": name,
                "letters": len(rows),
                "open": open_count,
                "dominant_kind": dominant if rows else None,
                "kind_counts": dict(kinds),
                "top_issue": top_issue or None,
                "top_issue_count": top_count,
                "assessment": note,
                "recommendation": action,
            }
        )
    cards.sort(key=lambda card: card["letters"], reverse=True)
    busiest = next((card for card in cards if card["letters"] > 0), None)
    if busiest:
        headline = (
            f"{busiest['department']} has the most letters ({busiest['letters']}). "
            f"The most repeated item is {busiest['dominant_kind']}."
        )
        if busiest["top_issue"]:
            headline += f" Leading subject: {busiest['top_issue']}."
    else:
        headline = "There are not enough letters for an assessment yet."
    return {"headline": headline, "departments": cards}
