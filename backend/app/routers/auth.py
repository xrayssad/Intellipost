from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_token, get_current_user
from app.models.institution import Institution
from app.models.user import User, UserRole
from app.schemas.common import LoginIn, TokenOut
from app.services.notification_service import notify

router = APIRouter(prefix="/auth", tags=["Auth"])


class RegisterOrganizationIn(BaseModel):
    organization_name: str
    description: str
    location: str
    admin_full_name: str
    email: EmailStr
    password: str
    confirm_password: str


def _login_block_reason(db: Session, user: User) -> str | None:
    if user.is_active is False and user.role != UserRole.super_admin:
        institution = db.query(Institution).filter(Institution.id == user.institution_id).first()
        status = getattr(institution, "status", "approved") if institution else "approved"
        if status == "pending":
            return "This organization is waiting for platform approval. You can sign in after it is approved."
        if status == "rejected":
            note = (institution.review_note or "").strip() if institution else ""
            if note:
                return f"This registration was not approved. {note}"
            return "This registration was not approved."
        if status == "deleted":
            return "This organization is no longer on the platform."
        return "This account is not active."
    institution = db.query(Institution).filter(Institution.id == user.institution_id).first()
    status = getattr(institution, "status", "approved") if institution else "approved"
    if status == "deleted":
        return "This organization is no longer on the platform."
    if status == "pending":
        return "This organization is waiting for platform approval. You can sign in after it is approved."
    if status == "rejected":
        note = (institution.review_note or "").strip() if institution else ""
        if note:
            return f"This registration was not approved. {note}"
        return "This registration was not approved."
    return None


@router.post("/register-organization")
def register_organization(body: RegisterOrganizationIn, db: Session = Depends(get_db)):
    name = body.organization_name.strip()
    description = body.description.strip()
    location = body.location.strip()
    admin_name = body.admin_full_name.strip()
    if not name or not description or not location or not admin_name:
        raise HTTPException(400, "Name, description, location, and your name are required.")
    if len(description) > 500:
        raise HTTPException(400, "Keep the description under 500 characters.")
    if len(body.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters.")
    if body.password != body.confirm_password:
        raise HTTPException(400, "Password and confirmation do not match.")
    email = body.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(400, "That email is already registered.")
    institution = Institution(
        name=name,
        description=description,
        location=location,
        address=location,
        status="pending",
        is_platform=False,
    )
    db.add(institution)
    db.flush()
    admin = User(
        institution_id=institution.id,
        full_name=admin_name,
        email=email,
        password_hash=hash_password(body.password),
        role=UserRole.org_admin,
        is_active=False,
    )
    db.add(admin)
    db.flush()
    platforms = db.query(User).filter(User.role == UserRole.super_admin, User.is_active.is_(True)).all()
    for platform_admin in platforms:
        notify(
            db,
            platform_admin.id,
            f"{name} asked to join",
            f"{admin_name} registered {name} in {location}. Review the request before they can sign in.",
            link="/admin/organizations",
        )
    db.commit()
    return {
        "id": institution.id,
        "name": institution.name,
        "status": "pending",
        "message": "Request sent. You can sign in after the platform admin approves it.",
    }


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    reason = _login_block_reason(db, user)
    if reason:
        raise HTTPException(403, reason)
    return {
        "access_token": create_token(user),
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role.value,
            "department_id": user.department_id,
            "institution_id": user.institution_id,
        },
    }

@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role.value,
        "department_id": user.department_id,
        "institution_id": user.institution_id,
    }
