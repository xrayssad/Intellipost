from sqlalchemy.orm import Session
from app.models.notification import Notification
from app.models.user import User

def notify(
    db: Session,
    recipient_id: int,
    title: str,
    body: str = "",
    letter_id: int | None = None,
    link: str | None = None,
    channel: str = "in_app",
) -> Notification:
    n = Notification(
        recipient_id=recipient_id,
        letter_id=letter_id,
        title=title,
        body=body,
        link=link,
        channel=channel,
    )
    db.add(n)
    return n

def notify_department_officers(
    db: Session,
    department_id: int,
    title: str,
    body: str = "",
    letter_id: int | None = None,
    link: str | None = None,
) -> int:
    officers = (
        db.query(User)
        .filter(User.department_id == department_id, User.role == "officer")
        .all()
    )
    for o in officers:
        notify(db, o.id, title, body, letter_id, link)
    return len(officers)
