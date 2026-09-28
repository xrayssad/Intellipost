from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import Optional
import csv
import io
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.logs import AuditLog, RoutingLog
from app.models.user import User

router = APIRouter(prefix="/audit", tags=["Audit"])


def _require_auditor(user: User):
    if user.role.value not in ("auditor", "super_admin"):
        raise HTTPException(403, "Auditor or Super Admin only")


@router.get("/")
def list_audit(
    entity_type: Optional[str] = None,
    action: Optional[str] = None,
    limit: int = 200,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_auditor(user)
    q = db.query(AuditLog)
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action == action)
    rows = q.order_by(AuditLog.created_at.desc()).limit(limit).all()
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
            "metadata": r.metadata_json,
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
                "reason": r.reason,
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
                "metadata": a.metadata_json,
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
    _require_auditor(user)

    q = db.query(AuditLog)
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action == action)
    rows = q.order_by(AuditLog.created_at.desc()).limit(limit).all()

    # Pata actors kwa majina
    actor_ids = {r.actor_id for r in rows if r.actor_id}
    actors = {}
    if actor_ids:
        for u in db.query(User).filter(User.id.in_(actor_ids)).all():
            actors[u.id] = u.full_name

    # Unda CSV
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ID", "Timestamp", "Entity Type", "Entity ID",
        "Action", "Actor ID", "Actor Name", "Metadata",
    ])
    for r in rows:
        import json as _json
        meta = _json.dumps(r.metadata_json) if r.metadata_json else ""
        writer.writerow([
            r.id,
            r.created_at.isoformat() if r.created_at else "",
            r.entity_type,
            r.entity_id or "",
            r.action,
            r.actor_id or "",
            actors.get(r.actor_id, ""),
            meta,
        ])

    buf.seek(0)
    from datetime import datetime
    fname = f"audit-log-{datetime.utcnow().strftime('%Y%m%d-%H%M%S')}.csv"

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )
