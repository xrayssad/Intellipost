"""Who may read a confidential letter. Everyone else sees the cover only."""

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
    role = _role(user)
    if user.institution_id != letter.institution_id:
        return False
    if role in ("org_head", "org_admin"):
        return True
    if role in ("officer", "department_head"):
        if letter.assigned_officer_id == user.id:
            return True
        if letter.confirmed_department_id and letter.confirmed_department_id == user.department_id:
            return True
    return False
