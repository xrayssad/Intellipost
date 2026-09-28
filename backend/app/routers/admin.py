from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel, EmailStr
from app.core.database import get_db
from app.core.security import get_current_user, hash_password
from app.models.user import User, UserRole
from app.models.department import Department
from app.models.institution import Institution
from app.services.notification_service import notify
from app.services.platform_report import build_platform_report

router = APIRouter(prefix="/admin", tags=["Admin"])


def _require_super_admin(user: User):
    if user.role.value != "super_admin":
        raise HTTPException(403, "Super Admin only")


class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: UserRole
    department_id: Optional[int] = None


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[UserRole] = None
    department_id: Optional[int] = None
    password: Optional[str] = None


@router.get("/users")
def list_users(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    _require_super_admin(user)
    rows = (
        db.query(User)
        .filter(User.institution_id == user.institution_id)
        .order_by(User.id)
        .all()
    )
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role.value,
            "department_id": u.department_id,
        }
        for u in rows
    ]


@router.post("/users")
def create_user(
    body: UserCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    existing = db.query(User).filter(User.email == body.email.lower()).first()
    if existing:
        raise HTTPException(400, "Email already exists")
    u = User(
        institution_id=user.institution_id,
        department_id=body.department_id,
        full_name=body.full_name,
        email=body.email.lower(),
        password_hash=hash_password(body.password),
        role=body.role,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return {"id": u.id, "email": u.email, "role": u.role.value}


@router.patch("/users/{user_id}")
def update_user(
    user_id: int,
    body: UserUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    u = (
        db.query(User)
        .filter(User.id == user_id, User.institution_id == user.institution_id)
        .first()
    )
    if not u:
        raise HTTPException(404, "User not found")
    if body.full_name is not None:
        u.full_name = body.full_name
    if body.role is not None:
        u.role = body.role
    if body.department_id is not None:
        u.department_id = body.department_id
    if body.password:
        u.password_hash = hash_password(body.password)
    db.commit()
    return {"ok": True}


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    if user_id == user.id:
        raise HTTPException(400, "Cannot delete yourself")
    u = (
        db.query(User)
        .filter(User.id == user_id, User.institution_id == user.institution_id)
        .first()
    )
    if not u:
        raise HTTPException(404, "User not found")
    db.delete(u)
    db.commit()
    return {"ok": True}


@router.get("/institution")
def get_institution(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    _require_super_admin(user)
    inst = db.query(Institution).filter(Institution.id == user.institution_id).first()
    if not inst:
        raise HTTPException(404, "Institution not found")
    return {"id": inst.id, "name": inst.name, "address": inst.address}


@router.get("/departments")
def list_all_departments(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    _require_super_admin(user)
    rows = (
        db.query(Department)
        .filter(Department.institution_id == user.institution_id)
        .order_by(Department.name)
        .all()
    )
    return [
        {"id": d.id, "name": d.name, "description": d.description} for d in rows
    ]


class DepartmentCreate(BaseModel):
    name: str
    description: Optional[str] = None


@router.post("/departments")
def create_department(
    body: DepartmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    d = Department(
        institution_id=user.institution_id,
        name=body.name,
        description=body.description,
    )
    db.add(d)
    db.commit()
    db.refresh(d)
    return {"id": d.id, "name": d.name}


class OrganizationUpdate(BaseModel):
    name: str
    description: str
    location: str


class RejectOrganization(BaseModel):
    note: Optional[str] = None


def _customer_org(db: Session, org_id: int) -> Institution:
    inst = (
        db.query(Institution)
        .filter(Institution.id == org_id, Institution.is_platform.is_(False))
        .first()
    )
    if not inst:
        raise HTTPException(404, "Organization not found")
    return inst


def _org_admin(db: Session, inst: Institution) -> Optional[User]:
    return (
        db.query(User)
        .filter(User.institution_id == inst.id, User.role == UserRole.org_admin)
        .order_by(User.id)
        .first()
    )


def _org_out(db: Session, inst: Institution) -> dict:
    admin = _org_admin(db, inst)
    return {
        "id": inst.id,
        "name": inst.name,
        "description": inst.description,
        "location": inst.location or inst.address,
        "status": inst.status or "approved",
        "review_note": inst.review_note,
        "created_at": inst.created_at,
        "reviewed_at": inst.reviewed_at,
        "admin": None
        if not admin
        else {"full_name": admin.full_name, "email": admin.email},
    }


@router.get("/organizations")
def list_organizations(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    query = db.query(Institution).filter(Institution.is_platform.is_(False))
    if status:
        query = query.filter(Institution.status == status)
    rows = query.order_by(Institution.created_at.desc()).all()
    return [_org_out(db, inst) for inst in rows]


@router.get("/platform-report")
def platform_report(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_super_admin(user)
    return build_platform_report(db)


@router.patch("/organizations/{org_id}")
def update_organization(
    org_id: int,
    body: OrganizationUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    inst = _customer_org(db, org_id)
    if inst.status == "deleted":
        raise HTTPException(400, "A removed organization cannot be edited.")
    name = body.name.strip()
    description = body.description.strip()
    location = body.location.strip()
    if not name or not description or not location:
        raise HTTPException(400, "Name, description, and location are required.")
    inst.name = name
    inst.description = description
    inst.location = location
    inst.address = location
    db.commit()
    db.refresh(inst)
    return _org_out(db, inst)


@router.post("/organizations/{org_id}/approve")
def approve_organization(
    org_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    inst = _customer_org(db, org_id)
    if inst.status != "pending":
        raise HTTPException(400, "Only a pending request can be approved.")
    inst.status = "approved"
    inst.reviewed_at = datetime.now(timezone.utc)
    inst.review_note = None
    admin = _org_admin(db, inst)
    if admin:
        admin.is_active = True
        notify(
            db,
            admin.id,
            f"{inst.name} is approved",
            "You can sign in and set up the office. No email was sent.",
            link="/",
        )
    db.commit()
    db.refresh(inst)
    return _org_out(db, inst)


@router.post("/organizations/{org_id}/reject")
def reject_organization(
    org_id: int,
    body: RejectOrganization,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    inst = _customer_org(db, org_id)
    if inst.status != "pending":
        raise HTTPException(400, "Only a pending request can be rejected.")
    note = (body.note or "").strip() or "The platform admin did not approve this registration."
    inst.status = "rejected"
    inst.review_note = note
    inst.reviewed_at = datetime.now(timezone.utc)
    admin = _org_admin(db, inst)
    if admin:
        admin.is_active = False
        notify(
            db,
            admin.id,
            f"{inst.name} was not approved",
            note,
            link="/login",
        )
    db.commit()
    db.refresh(inst)
    return _org_out(db, inst)


@router.delete("/organizations/{org_id}")
def delete_organization(
    org_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    inst = _customer_org(db, org_id)
    if inst.status == "deleted":
        raise HTTPException(400, "This organization is already removed.")
    inst.status = "deleted"
    inst.deleted_at = datetime.now(timezone.utc)
    inst.reviewed_at = inst.reviewed_at or datetime.now(timezone.utc)
    for member in db.query(User).filter(User.institution_id == inst.id).all():
        member.is_active = False
        notify(
            db,
            member.id,
            f"{inst.name} was removed from the platform",
            "Sign-in is closed. Letters that already exist stay with the organization and are not shown to the platform admin.",
            link="/login",
        )
    db.commit()
    return {"ok": True}
