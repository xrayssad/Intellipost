from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.notification import Notification
from app.models.user import User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("/")
def list_notifications(
    unread_only: bool = False,
    limit: int = 50,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = db.query(Notification).filter(Notification.recipient_id == user.id)
    if unread_only:
        q = q.filter(Notification.is_read == False)  # noqa: E712
    rows = q.order_by(Notification.sent_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "letter_id": r.letter_id,
            "title": r.title,
            "body": r.body,
            "link": r.link,
            "channel": r.channel,
            "is_read": r.is_read,
            "sent_at": r.sent_at,
            "read_at": r.read_at,
        }
        for r in rows
    ]


@router.get("/unread-count")
def unread_count(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    n = (
        db.query(Notification)
        .filter(Notification.recipient_id == user.id, Notification.is_read == False)  # noqa: E712
        .count()
    )
    return {"count": n}


@router.patch("/{notif_id}/read")
def mark_read(
    notif_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    n = (
        db.query(Notification)
        .filter(Notification.id == notif_id, Notification.recipient_id == user.id)
        .first()
    )
    if not n:
        raise HTTPException(404, "Notification not found")
    n.is_read = True
    n.read_at = datetime.utcnow()
    db.commit()
    return {"ok": True}


@router.patch("/read-all")
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.query(Notification).filter(
        Notification.recipient_id == user.id,
        Notification.is_read == False,  # noqa: E712
    ).update({"is_read": True, "read_at": datetime.utcnow()})
    db.commit()
    return {"ok": True}
