from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta, timezone
import re
from collections import Counter
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.letter import Letter, LetterStatus
from app.models.department import Department
from app.models.user import User
from app.models.logs import AuditLog, RoutingLog
from app.models.approval import LetterApproval
from app.models.institution import Institution
from app.services.confidential import can_read_body

router = APIRouter(tags=["Analytics"])


def _office_only(user: User):
    if user.role.value == "super_admin":
        raise HTTPException(403, "Platform reports do not include letters inside an organization.")
    if user.role.value not in ("org_head", "auditor"):
        raise HTTPException(403, "The office report is for the head and the auditor.")


@router.get("/summary")
def summary(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _office_only(user)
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
    _office_only(user)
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
    _office_only(user)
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


class _Reading:
    """Hide the words of a confidential letter from someone who cannot open it."""

    _hidden_fields = {
        "subject",
        "summary",
        "extracted_text",
        "sender_name",
        "routing_reason_en",
        "routing_reason_sw",
        "rejection_reason",
        "original_filename",
    }

    def __init__(self, letter: Letter, hidden: bool):
        self._letter = letter
        self._hidden = hidden

    def __getattr__(self, name):
        if self._hidden and name in self._hidden_fields:
            return None
        return getattr(self._letter, name)


def _for_reading(db: Session, user: User, letters: list) -> list:
    return [_Reading(letter, not can_read_body(db, user, letter)) for letter in letters]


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
    _office_only(user)
    inst = user.institution_id
    departments = db.query(Department).filter(Department.institution_id == inst).all()
    names = {d.id: d.name for d in departments}
    letters = _for_reading(db, user, db.query(Letter).filter(Letter.institution_id == inst).all())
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
    return {"headline": headline, "departments": cards, "brief": _office_brief(db, inst, letters, names)}


@router.get("/report")
def office_report(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """PDF for a management meeting: the decision, the findings, and the department actions."""
    from app.services.office_report import build_office_report

    _office_only(user)
    picture = insights(db=db, user=user)
    totals = summary(db=db, user=user)
    org = db.query(Institution).filter(Institution.id == user.institution_id).first()
    role = user.role.value if hasattr(user.role, "value") else str(user.role or "")
    pdf = build_office_report(
        organization=org.name if org else "This organization",
        prepared_for=user.full_name or "Signed-in user",
        role=role,
        headline=picture["headline"],
        brief=picture["brief"],
        summary=totals,
        departments=picture["departments"],
    )
    stamp = datetime.now(timezone(timedelta(hours=3))).strftime("%Y%m%d")
    filename = f"intellipost-office-report-{stamp}.pdf"
    return StreamingResponse(
        iter([pdf]),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _as_utc(value):
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _hours_between(start, end):
    start_at = _as_utc(start)
    end_at = _as_utc(end)
    if not start_at or not end_at:
        return None
    hours = (end_at - start_at).total_seconds() / 3600
    if hours < 0:
        return None
    return hours


def _median(values):
    rows = sorted(value for value in values if value is not None)
    if not rows:
        return None
    mid = len(rows) // 2
    if len(rows) % 2:
        return rows[mid]
    return (rows[mid - 1] + rows[mid]) / 2


def _fmt_hours(hours):
    if hours is None:
        return None
    if hours < 1:
        minutes = max(1, round(hours * 60))
        return "1 minute" if minutes == 1 else f"{minutes} minutes"
    if hours < 48:
        return f"{round(hours)} hours"
    return f"{round(hours / 24, 1)} days"


def _status_value(letter: Letter) -> str:
    return letter.status.value if hasattr(letter.status, "value") else str(letter.status or "")


def _office_brief(db: Session, inst: int, letters: list, names: dict) -> list:
    """Six sentences an office head can act on. Charts stay underneath."""
    now = datetime.now(timezone.utc)
    open_status = {"pending_review", "routed", "in_review"}
    done_status = {"actioned", "closed"}
    users = {row.id: row.full_name for row in db.query(User).filter(User.institution_id == inst).all()}
    orgs = {row.id: row.name for row in db.query(Institution).all()}
    letter_ids = [letter.id for letter in letters]
    approvals = []
    if letter_ids:
        approvals = (
            db.query(LetterApproval)
            .filter(LetterApproval.letter_id.in_(letter_ids))
            .order_by(LetterApproval.step_order, LetterApproval.id)
            .all()
        )
    by_letter = {}
    for step in approvals:
        by_letter.setdefault(step.letter_id, []).append(step)

    def holder(letter: Letter) -> str:
        if _status_value(letter) == "in_review":
            pending = next((step for step in by_letter.get(letter.id, []) if step.status == "pending"), None)
            if pending:
                return users.get(pending.assignee_id, "the current approver")
        if letter.assigned_officer_id and letter.assigned_officer_id in users:
            return users[letter.assigned_officer_id]
        if _status_value(letter) == "pending_review":
            return "the registrar"
        dept = names.get(letter.confirmed_department_id)
        return f"the {dept} desk" if dept else "the receiving office"

    open_letters = [letter for letter in letters if _status_value(letter) in open_status]
    soon = []
    for letter in open_letters:
        deadline = _as_utc(letter.sla_deadline)
        if not deadline or deadline > now + timedelta(hours=4):
            continue
        soon.append(letter)
    soon.sort(key=lambda letter: _as_utc(letter.sla_deadline) or now)
    if not soon:
        sla_sentence = "No open letter is within four hours of its deadline."
    else:
        first = soon[0]
        late = sum(1 for letter in soon if (_as_utc(letter.sla_deadline) or now) < now)
        sla_sentence = (
            f"{len(soon)} open letter{'s' if len(soon) != 1 else ''} "
            f"{'are' if len(soon) != 1 else 'is'} inside four hours of the deadline"
            f"{f', including {late} already late' if late else ''}. "
            f"{first.reference_number} is with {holder(first)}."
        )

    registry_hours = []
    department_hours = []
    step_hours = {}
    for letter in letters:
        if letter.routed_at and letter.created_at:
            waited = _hours_between(letter.created_at, letter.routed_at)
            if waited is not None:
                registry_hours.append(waited)
        steps = by_letter.get(letter.id, [])
        first_decision = next((step.decided_at for step in steps if step.decided_at), None)
        dept_end = first_decision or (now if _status_value(letter) in open_status else None)
        if letter.routed_at and dept_end:
            waited = _hours_between(letter.routed_at, dept_end)
            if waited is not None:
                department_hours.append(waited)
        previous = letter.routed_at
        for step in steps:
            if not step.decided_at or not previous:
                previous = step.decided_at or previous
                continue
            waited = _hours_between(previous, step.decided_at)
            if waited is not None:
                step_hours.setdefault(step.title or "Approval", []).append(waited)
            previous = step.decided_at
    slow_step = None
    slow_hours = None
    for title, rows in step_hours.items():
        mid = _median(rows)
        if mid is not None and (slow_hours is None or mid > slow_hours):
            slow_step = title
            slow_hours = mid
    if not registry_hours and not department_hours:
        hours_sentence = "There is not enough movement yet to see which desk holds a letter longest."
    else:
        hours_sentence = (
            f"A letter waits {_fmt_hours(_median(registry_hours)) or 'an unknown time'} with the registry"
            f" and {_fmt_hours(_median(department_hours)) or 'an unknown time'} with the department."
        )
        if slow_step and slow_hours is not None:
            hours_sentence += f" The slowest approval is {slow_step}, at {_fmt_hours(slow_hours)}."

    open_kinds = Counter(_letter_kind(letter) for letter in open_letters)
    dominant = open_kinds.most_common(1)[0][0] if open_kinds else None
    same_kind = [letter for letter in open_letters if _letter_kind(letter) == dominant] if dominant else []
    backlog = len(open_letters)
    if not same_kind or not backlog:
        repeat_sentence = "There is no open repeated request to clear."
    else:
        oldest = min(same_kind, key=lambda letter: _as_utc(letter.created_at) or now)
        age_days = max(0, round((_hours_between(oldest.created_at, now) or 0) / 24))
        share = round(100 * len(same_kind) / backlog)
        if dominant == "other":
            kind_line = (
                f"{len(same_kind)} open letter{'s' if len(same_kind) != 1 else ''} "
                f"{'have' if len(same_kind) != 1 else 'has'} no clear category."
            )
        else:
            kind_line = (
                f"{len(same_kind)} open letter{'s' if len(same_kind) != 1 else ''} "
                f"{'are' if len(same_kind) != 1 else 'is'} a {dominant}."
            )
        repeat_sentence = (
            f"{kind_line} "
            f"The oldest has waited {age_days} day{'s' if age_days != 1 else ''}. "
            f"Clearing them removes {share}% of the backlog."
        )

    groups = {}
    for letter in letters:
        sender = re.sub(r"\s+", " ", (letter.sender_name or "").strip().lower())
        subject = _subject_key(letter.subject or "")
        if len(sender) < 3 or sender in {"unknown sender", "unknown"} or len(subject) < 8:
            continue
        groups.setdefault((sender, subject), []).append(letter)
    pairs = []
    for rows in groups.values():
        rows.sort(key=lambda letter: _as_utc(letter.created_at) or now)
        if len(rows) < 2:
            continue
        earlier = next((letter for letter in rows if _status_value(letter) in open_status), None)
        later = rows[-1]
        if earlier and later.id != earlier.id:
            pairs.append((earlier, later))
    if not pairs:
        repeat_sender_sentence = "No sender has written again while an earlier letter on the same subject is still open."
    else:
        earlier, later = pairs[0]
        repeat_sender_sentence = (
            f"{later.sender_name or 'A sender'} wrote again about “{later.subject or 'the same subject'}” "
            f"while {earlier.reference_number} was still open."
        )
        if len(pairs) > 1:
            repeat_sender_sentence = (
                f"{len(pairs)} senders wrote again before the first letter was finished. " + repeat_sender_sentence
            )

    logs = []
    if letter_ids:
        logs = (
            db.query(RoutingLog)
            .filter(RoutingLog.letter_id.in_(letter_ids), RoutingLog.action.in_(["overridden", "registrar_confirmed"]))
            .all()
        )
    by_dept = {}
    for log in logs:
        bucket = by_dept.setdefault(log.to_department_id, {"confirmed": 0, "overridden": 0})
        if log.action == "overridden":
            bucket["overridden"] += 1
        else:
            bucket["confirmed"] += 1
    ranked = []
    for dept_id, bucket in by_dept.items():
        total = bucket["confirmed"] + bucket["overridden"]
        if total and bucket["overridden"]:
            ranked.append((bucket["overridden"] / total, bucket["overridden"], total, names.get(dept_id, "a department")))
    ranked.sort(reverse=True)
    if not logs:
        override_sentence = "No letter has been confirmed or redirected yet, so there is no override rate."
    elif not ranked:
        override_sentence = "Staff kept the suggested department on every letter they confirmed."
    else:
        rate, overridden, total, dept_name = ranked[0]
        override_sentence = (
            f"{dept_name} is overridden on {overridden} of {total} routed letters ({round(rate * 100)}%). "
            "Check that department’s description if the suggestion keeps missing."
        )

    outgoing = (
        db.query(Letter)
        .filter(Letter.source_institution_id == inst, Letter.institution_id != inst)
        .all()
    )
    outgoing_by_org = {}
    for letter in outgoing:
        outgoing_by_org.setdefault(letter.institution_id, []).append(letter)
    slowest_org = None
    for org_id, rows in outgoing_by_org.items():
        waits = [_hours_between(letter.created_at, letter.routed_at or now) for letter in rows]
        waits = [wait for wait in waits if wait is not None]
        unread = sum(1 for letter in rows if _status_value(letter) == "pending_review")
        mid = _median(waits)
        if mid is None:
            continue
        if slowest_org is None or mid > slowest_org[0]:
            slowest_org = (mid, orgs.get(org_id, "another organization"), unread, len(rows))
    finish_by_dept = {}
    for letter in letters:
        if not letter.confirmed_department_id or _status_value(letter) not in done_status:
            continue
        finish = letter.closed_at or letter.updated_at
        waited = _hours_between(letter.routed_at or letter.created_at, finish)
        if waited is None:
            continue
        finish_by_dept.setdefault(letter.confirmed_department_id, []).append(waited)
    slowest_dept = None
    for dept_id, rows in finish_by_dept.items():
        mid = _median(rows)
        if mid is None:
            continue
        if slowest_dept is None or mid > slowest_dept[0]:
            slowest_dept = (mid, names.get(dept_id, "A department"))
    parts = []
    if slowest_org:
        mid, org_name, unread, count = slowest_org
        parts.append(
            f"Among {count} letter{'s' if count != 1 else ''} sent to {org_name}, "
            f"that office takes {_fmt_hours(mid)} to pick one up"
            f"{f', and {unread} are still unread' if unread else ''}."
        )
    else:
        parts.append("This office has not sent a letter to another organization yet.")
    if slowest_dept:
        parts.append(f"Inside this office, {slowest_dept[1]} is slowest to finish a letter, at {_fmt_hours(slowest_dept[0])}.")
    else:
        parts.append("No department has finished a letter yet, so the slowest desk cannot be named.")

    return [
        {"key": "sla", "title": "Deadline", "sentence": sla_sentence},
        {"key": "hours", "title": "Where the hours go", "sentence": hours_sentence},
        {"key": "repeat", "title": "Repeated issue still open", "sentence": repeat_sentence},
        {"key": "again", "title": "Written again", "sentence": repeat_sender_sentence},
        {"key": "override", "title": "Suggestion versus choice", "sentence": override_sentence},
        {"key": "others", "title": "The other organization", "sentence": " ".join(parts)},
    ]
