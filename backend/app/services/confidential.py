"""Who may read a confidential letter. Everyone else sees the cover only."""

from sqlalchemy import and_, exists, or_
from sqlalchemy.orm import Session

from app.models.approval import LetterApproval
from app.models.letter import Letter
from app.models.user import User


def _role(user: User) -> str:
    return user.role.value if hasattr(user.role, "value") else str(user.role or "")


def can_read_body(db: Session, user: User, letter: Letter) -> bool:
    if not getattr(letter, "is_confidential", False):
        return True
    if user.id == letter.uploaded_by:
        return True
    on_path = (
        db.query(LetterApproval.id)
        .filter(LetterApproval.letter_id == letter.id, LetterApproval.assignee_id == user.id)
        .first()
    )
    if on_path:
        return True
    if user.institution_id != letter.institution_id:
        return False
    role = _role(user)
    if role in ("org_head", "org_admin", "registrar"):
        return True
    if role in ("officer", "department_head"):
        if letter.assigned_officer_id == user.id:
            return True
        if letter.confirmed_department_id and letter.confirmed_department_id == user.department_id:
            return True
    return False


def readable_clause(user: User):
    """SQL match for letters whose text this user may search."""
    role = _role(user)
    on_path = exists().where(
        and_(LetterApproval.letter_id == Letter.id, LetterApproval.assignee_id == user.id)
    )
    same_office = Letter.institution_id == user.institution_id
    clauses = [
        Letter.is_confidential.is_(False),
        Letter.uploaded_by == user.id,
        on_path,
    ]
    if role in ("org_head", "org_admin", "registrar"):
        clauses.append(same_office)
    if role in ("officer", "department_head"):
        clauses.append(
            and_(
                same_office,
                or_(
                    Letter.assigned_officer_id == user.id,
                    and_(
                        Letter.confirmed_department_id.isnot(None),
                        Letter.confirmed_department_id == user.department_id,
                    ),
                ),
            )
        )
    return or_(*clauses)


def redact_metadata(db: Session, user: User, letter: Letter | None, metadata):
    if letter is None or can_read_body(db, user, letter):
        return metadata
    return {"confidential": True}
