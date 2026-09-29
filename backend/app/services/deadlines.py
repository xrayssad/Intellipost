"""Tell the registry and the head when an open letter is past its reply time."""

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.letter import Letter, LetterStatus
from app.models.notification import Notification
from app.models.user import User, UserRole
from app.services.notification_service import notify

_OPEN = (LetterStatus.pending_review, LetterStatus.routed, LetterStatus.in_review)
_TITLE = "Letter past its deadline"


def _as_utc(value):
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def remind_overdue(db: Session, user: User) -> int:
    now = datetime.now(timezone.utc)
    letters = (
        db.query(Letter)
        .filter(
            Letter.institution_id == user.institution_id,
            Letter.sla_deadline.isnot(None),
            Letter.status.in_(_OPEN),
        )
        .all()
    )
    overdue = [letter for letter in letters if (_as_utc(letter.sla_deadline) or now) < now]
    if not overdue:
        return 0
    recipients = (
        db.query(User)
        .filter(
            User.institution_id == user.institution_id,
            User.is_active.is_(True),
            User.role.in_([UserRole.registrar, UserRole.org_head]),
        )
        .all()
    )
    created = 0
    for letter in overdue:
        for person in recipients:
            already = (
                db.query(Notification.id)
                .filter(
                    Notification.recipient_id == person.id,
                    Notification.letter_id == letter.id,
                    Notification.title == _TITLE,
                )
                .first()
            )
            if already:
                continue
            notify(
                db,
                person.id,
                _TITLE,
                f"{letter.reference_number} is past the time a reply was due.",
                letter_id=letter.id,
                link=f"/letters/{letter.id}",
            )
            created += 1
    if created:
        db.commit()
    return created
