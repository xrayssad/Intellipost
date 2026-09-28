from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel, EmailStr
from app.core.database import get_db
from app.core.security import get_current_user, hash_password
from app.models.user import User, UserRole
from app.models.department import Department
from app.models.institution import Institution
from app.models.letter import Letter
from sqlalchemy import func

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


class OrganizationCreate(BaseModel):
    name: str
    address: Optional[str] = None
    admin_full_name: str
    admin_email: EmailStr
    admin_password: str


def _org_out(db: Session, inst: Institution) -> dict:
    admin = (
        db.query(User)
        .filter(User.institution_id == inst.id, User.role == UserRole.org_admin)
        .order_by(User.id)
        .first()
    )
    departments = (
        db.query(Department)
        .filter(Department.institution_id == inst.id)
        .order_by(Department.name)
        .all()
    )
    received = (
        db.query(func.count(Letter.id)).filter(Letter.institution_id == inst.id).scalar() or 0
    )
    sent_out = (
        db.query(func.count(Letter.id))
        .filter(Letter.source_institution_id == inst.id, Letter.institution_id != inst.id)
        .scalar()
        or 0
    )
    return {
        "id": inst.id,
        "name": inst.name,
        "address": inst.address,
        "admin": None
        if not admin
        else {"id": admin.id, "full_name": admin.full_name, "email": admin.email},
        "departments": [
            {"id": d.id, "name": d.name, "description": d.description} for d in departments
        ],
        "letters_received": received,
        "letters_sent": sent_out,
    }


@router.get("/organizations")
def list_organizations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_super_admin(user)
    rows = db.query(Institution).order_by(Institution.name).all()
    return [_org_out(db, inst) for inst in rows]


@router.post("/organizations")
def create_organization(
    body: OrganizationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    if len(body.admin_password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    existing = db.query(User).filter(User.email == body.admin_email.lower()).first()
    if existing:
        raise HTTPException(400, "Email already exists")
    inst = Institution(name=body.name.strip(), address=(body.address or "").strip() or None)
    db.add(inst)
    db.flush()
    admin = User(
        institution_id=inst.id,
        full_name=body.admin_full_name.strip(),
        email=body.admin_email.lower(),
        password_hash=hash_password(body.admin_password),
        role=UserRole.org_admin,
    )
    db.add(admin)
    db.commit()
    db.refresh(inst)
    return _org_out(db, inst)


@router.post("/organizations/{org_id}/departments")
def create_organization_department(
    org_id: int,
    body: DepartmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_super_admin(user)
    inst = db.query(Institution).filter(Institution.id == org_id).first()
    if not inst:
        raise HTTPException(404, "Organization not found")
    if not body.name.strip():
        raise HTTPException(400, "Department name is required")
    row = Department(
        institution_id=inst.id,
        name=body.name.strip(),
        description=(body.description or "").strip() or None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "name": row.name, "description": row.description}
