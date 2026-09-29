from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import Optional
import csv
import io
from app.core.database import get_db
from app.core.security import get_current_user
from sqlalchemy import or_
from app.models.logs import AuditLog, RoutingLog
from app.models.user import User
from app.models.letter import Letter
from app.services.confidential import can_read_body, redact_metadata

router = APIRouter(prefix="/audit", tags=["Audit"])


def _deny_platform(user: User):
    if user.role.value == "super_admin":
        raise HTTPException(403, "The platform admin does not open an office audit log.")


def _audit_query(db: Session, user: User):
    """An organization sees only its own letters. The platform admin sees none of them."""
    _deny_platform(user)
    if user.role.value not in ("auditor", "org_admin", "org_head"):
        raise HTTPException(403, "The audit log is for the auditor, the head, and the organization admin.")
    query = db.query(AuditLog)
    letter_ids = [
        row[0]
        for row in db.query(Letter.id)
        .filter(or_(Letter.institution_id == user.institution_id, Letter.source_institution_id == user.institution_id))
        .all()
    ]
    actor_ids = [row[0] for row in db.query(User.id).filter(User.institution_id == user.institution_id).all()]
    return query.filter(
        or_(
            (AuditLog.entity_type == "letter") & (AuditLog.entity_id.in_(letter_ids or [-1])),
            AuditLog.actor_id.in_(actor_ids or [-1]),
        )
    )


def describe_event(action: str, metadata: Optional[dict], dept_names: Optional[dict] = None) -> str:
    """One readable line. The raw classification JSON stays out of the log."""
    meta = metadata or {}
    names = dept_names or {}

    def text(key: str) -> str:
        value = meta.get(key)
        if value is None or value == "":
            return ""
        return str(value)

    def dept(key: str) -> str:
        raw = meta.get(key)
        if raw is None or raw == "":
            return ""
        try:
            number = int(raw)
        except (TypeError, ValueError):
            return str(raw)
        return names.get(number, f"department #{number}")

    if action == "opened":
        return "Opened the confidential letter"
    if action == "upload_ocr":
        return f"Uploaded {text('filename') or 'a letter'}"
    if action == "classify":
        suggested = text("suggested_department") or "no department"
        confidence = meta.get("confidence")
        if isinstance(confidence, (int, float)):
            return f"Suggested {suggested} ({round(float(confidence) * 100)}%)"
        return f"Suggested {suggested}"
    if action == "route":
        target = dept("department_id") or "a department"
        if text("action") == "overridden":
            return f"Routed to {target}, overriding the suggestion"
        return f"Confirmed routing to {target}"
    if action == "re_route":
        reason = text("reason")
        target = dept("to_department_id") or "another department"
        return f"Re-routed to {target}" + (f": {reason}" if reason else "")
    if action == "status_change":
        return f"Status set to {text('status').replace('_', ' ') or 'a new status'}"
    if action == "response_added":
        reply = text("text")
        filename = text("file")
        if filename in ("None", "null"):
            filename = ""
        parts = ["Added a response"]
        if reply:
            parts.append(reply[:160])
        if filename:
            parts.append(f"file {filename}")
        return " · ".join(parts)
    if action == "approve":
        comment = text("comment")
        return f"Approved: {comment}" if comment else "Approved"
    if action == "reject":
        return f"Rejected: {text('reason') or 'no reason given'}"
    if action == "approval_assigned":
        return "Assigned the approval path"
    if action == "approval_decision":
        decision = text("decision").replace("_", " ") or "a decision"
        step = text("step")
        return f"{decision.capitalize()} · {step}" if step else decision.capitalize()
    return action.replace("_", " ")


def _letters_by_id(db: Session, rows) -> dict:
    ids = {row.entity_id for row in rows if row.entity_type == "letter" and row.entity_id}
    if not ids:
        return {}
    return {letter.id: letter for letter in db.query(Letter).filter(Letter.id.in_(ids)).all()}


def _safe_metadata(db: Session, user: User, letters: dict, row):
    letter = letters.get(row.entity_id) if row.entity_type == "letter" else None
    return redact_metadata(db, user, letter, row.metadata_json)


@router.get("/")
def list_audit(
    entity_type: Optional[str] = None,
    action: Optional[str] = None,
    limit: int = 200,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = _audit_query(db, user)
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action == action)
    rows = q.order_by(AuditLog.created_at.desc()).limit(limit).all()
    letters = _letters_by_id(db, rows)
    actor_ids = {r.actor_id for r in rows if r.actor_id}
    actors = {}
    if actor_ids:
        for u in db.query(User).filter(User.id.in_(actor_ids)).all():
            actors[u.id] = u.full_name
    return [
        {
            "id": r.id,
            "entity_type": r.entity_type,
            "entity_id": r.entity_id,
            "action": r.action,
            "actor_id": r.actor_id,
            "actor_name": actors.get(r.actor_id),
            "metadata": _safe_metadata(db, user, letters, r),
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.get("/letters/{letter_id}/timeline")
def letter_timeline(
    letter_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _deny_platform(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, "Letter not found")
    if (
        letter.institution_id != user.institution_id
        and letter.source_institution_id != user.institution_id
        and letter.uploaded_by != user.id
    ):
        raise HTTPException(404, "Letter not found")
    hidden = not can_read_body(db, user, letter)
    routing = (
        db.query(RoutingLog)
        .filter(RoutingLog.letter_id == letter_id)
        .order_by(RoutingLog.created_at.asc())
        .all()
    )
    audit = (
        db.query(AuditLog)
        .filter(AuditLog.entity_type == "letter", AuditLog.entity_id == letter_id)
        .order_by(AuditLog.created_at.asc())
        .all()
    )
    actor_ids = {r.actor_id for r in routing if r.actor_id} | {
        a.actor_id for a in audit if a.actor_id
    }
    actors = {}
    if actor_ids:
        for u in db.query(User).filter(User.id.in_(actor_ids)).all():
            actors[u.id] = u.full_name
    return {
        "routing": [
            {
                "id": r.id,
                "action": r.action,
                "from_department_id": r.from_department_id,
                "to_department_id": r.to_department_id,
                "reason": None if hidden else r.reason,
                "actor_id": r.actor_id,
                "actor_name": actors.get(r.actor_id),
                "created_at": r.created_at,
            }
            for r in routing
        ],
        "audit": [
            {
                "id": a.id,
                "action": a.action,
                "metadata": redact_metadata(db, user, letter, a.metadata_json),
                "actor_id": a.actor_id,
                "actor_name": actors.get(a.actor_id),
                "created_at": a.created_at,
            }
            for a in audit
        ],
    }


# ------------------------------------------------------------------
# CSV Export (FR-6.3)
# ------------------------------------------------------------------
@router.get("/export")
def export_audit_csv(
    entity_type: Optional[str] = None,
    action: Optional[str] = None,
    limit: int = 10000,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = _audit_query(db, user)
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action == action)
    rows = q.order_by(AuditLog.created_at.desc()).limit(limit).all()
    letters = _letters_by_id(db, rows)

    # Pata actors kwa majina
    actor_ids = {r.actor_id for r in rows if r.actor_id}
    actors = {}
    if actor_ids:
        for u in db.query(User).filter(User.id.in_(actor_ids)).all():
            actors[u.id] = u.full_name

    # Unda CSV
    buf = io.StringIO()
    writer = csv.writer(buf)
    from app.models.department import Department
    dept_names = {d.id: d.name for d in db.query(Department).all()}
    writer.writerow([
        "ID", "Timestamp", "Entity Type", "Entity ID",
        "Action", "Actor Name", "What happened",
    ])
    for r in rows:
        writer.writerow([
            r.id,
            r.created_at.isoformat() if r.created_at else "",
            r.entity_type,
            r.entity_id or "",
            r.action,
            actors.get(r.actor_id, ""),
            describe_event(r.action, _safe_metadata(db, user, letters, r), dept_names),
        ])

    buf.seek(0)
    from datetime import datetime
    fname = f"audit-log-{datetime.utcnow().strftime('%Y%m%d-%H%M%S')}.csv"

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )
