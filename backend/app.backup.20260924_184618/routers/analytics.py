from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.letter import Letter, LetterStatus
from app.models.department import Department
from app.models.user import User
from app.models.logs import AuditLog, RoutingLog

router = APIRouter(prefix="/analytics", tags=["Analytics"])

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
