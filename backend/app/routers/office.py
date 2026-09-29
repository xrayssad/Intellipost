from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional, List
from pydantic import BaseModel, EmailStr
from app.core.database import get_db
from app.core.security import get_current_user, hash_password
from app.models.user import User, UserRole
from app.models.department import Department
from app.models.institution import Institution
from app.models.approval import ApprovalTemplateStep

router = APIRouter(prefix="/office", tags=["Office"])


def _require_org_admin(user: User):
    if user.role.value != "org_admin":
        raise HTTPException(403, "The organization admin manages staff and departments.")


def _require_sender(user: User):
    if user.role.value not in ("org_admin", "org_head", "registrar"):
        raise HTTPException(403, "You cannot send from this account")


def _require_org_head(user: User):
    if user.role.value != "org_head":
        raise HTTPException(403, "Head of organization only")


ROLE_LABEL = {
    "org_head": "Head of organization",
    "department_head": "Head of department",
    "officer": "Staff",
    "auditor": "Auditor",
    "registrar": "Registrar",
    "org_admin": "Organization admin",
}


class StaffCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: UserRole
    department_id: Optional[int] = None


@router.get("/organizations")
def other_organizations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_sender(user)
    rows = (
        db.query(Institution)
        .filter(
            Institution.id != user.institution_id,
            Institution.status == "approved",
            Institution.is_platform.is_(False),
        )
        .order_by(Institution.name)
        .all()
    )
    return [{"id": row.id, "name": row.name, "address": row.address} for row in rows]


@router.get("/departments")
def own_departments(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_sender(user)
    rows = (
        db.query(Department)
        .filter(Department.institution_id == user.institution_id)
        .order_by(Department.name)
        .all()
    )
    return [{"id": row.id, "name": row.name, "description": row.description} for row in rows]


@router.get("/staff")
def list_staff(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_org_admin(user)
    rows = (
        db.query(User)
        .filter(
            User.institution_id == user.institution_id,
            User.role.in_(
                [
                    UserRole.auditor,
                    UserRole.officer,
                    UserRole.registrar,
                    UserRole.department_head,
                    UserRole.org_head,
                ]
            ),
        )
        .order_by(User.full_name)
        .all()
    )
    return [
        {
            "id": row.id,
            "full_name": row.full_name,
            "email": row.email,
            "role": row.role.value,
            "department_id": row.department_id,
        }
        for row in rows
    ]


@router.post("/staff")
def create_staff(
    body: StaffCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_org_admin(user)
    allowed_roles = (UserRole.auditor, UserRole.officer, UserRole.department_head, UserRole.org_head, UserRole.registrar)
    if body.role not in allowed_roles:
        raise HTTPException(400, "Choose a head of organization, department head, registrar, staff member, or auditor")
    if len(body.password) < 6:
        raise HTTPException(400, "Password must be at least 6 characters")
    if body.role == UserRole.department_head and not body.department_id:
        raise HTTPException(400, "Choose a department for this head")
    if body.role == UserRole.org_head:
        previous = (
            db.query(User)
            .filter(User.institution_id == user.institution_id, User.role == UserRole.org_head)
            .all()
        )
        for person in previous:
            person.role = UserRole.officer
    department_id = None
    if body.department_id:
        department = (
            db.query(Department)
            .filter(
                Department.id == body.department_id,
                Department.institution_id == user.institution_id,
            )
            .first()
        )
        if not department:
            raise HTTPException(400, "Department is not in your organization")
        department_id = department.id
    existing = db.query(User).filter(User.email == body.email.lower()).first()
    if existing:
        raise HTTPException(400, "Email already exists")
    row = User(
        institution_id=user.institution_id,
        department_id=department_id,
        full_name=body.full_name.strip(),
        email=body.email.lower(),
        password_hash=hash_password(body.password),
        role=body.role,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "full_name": row.full_name,
        "email": row.email,
        "role": row.role.value,
        "department_id": row.department_id,
    }


class DepartmentCreate(BaseModel):
    name: str
    description: Optional[str] = None


class WorkflowStepIn(BaseModel):
    assignee_id: int
    title: str


class WorkflowIn(BaseModel):
    steps: List[WorkflowStepIn]


@router.post("/departments")
def create_department(
    body: DepartmentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_org_admin(user)
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "Department name is required")
    row = Department(
        institution_id=user.institution_id,
        name=name,
        description=(body.description or "").strip() or None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "name": row.name, "description": row.description}


def _member(row: User) -> dict:
    return {
        "id": row.id,
        "full_name": row.full_name,
        "email": row.email,
        "role": row.role.value,
        "role_label": ROLE_LABEL.get(row.role.value, row.role.value),
        "department_id": row.department_id,
    }


@router.get("/members")
def list_members(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role.value not in ("org_head", "org_admin"):
        raise HTTPException(403, "The head of the organization sets the approval path.")
    rows = (
        db.query(User)
        .filter(
            User.institution_id == user.institution_id,
            User.role != UserRole.auditor,
        )
        .order_by(User.full_name)
        .all()
    )
    return [_member(row) for row in rows]


def _template_out(db: Session, user: User) -> list[dict]:
    rows = (
        db.query(ApprovalTemplateStep)
        .filter(ApprovalTemplateStep.institution_id == user.institution_id)
        .order_by(ApprovalTemplateStep.step_order, ApprovalTemplateStep.id)
        .all()
    )
    people = {row.id: row.full_name for row in db.query(User).filter(User.institution_id == user.institution_id).all()}
    return [
        {
            "id": row.id,
            "step_order": row.step_order,
            "assignee_id": row.assignee_id,
            "assignee_name": people.get(row.assignee_id, "Unassigned"),
            "title": row.title,
        }
        for row in rows
    ]


@router.get("/workflow")
def get_workflow(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _require_org_head(user)
    return _template_out(db, user)


@router.put("/workflow")
def save_workflow(
    body: WorkflowIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_org_head(user)
    if not body.steps:
        raise HTTPException(400, "Add at least one person to the approval path")
    assignees = []
    for step in body.steps:
        assignee = (
            db.query(User)
            .filter(User.id == step.assignee_id, User.institution_id == user.institution_id)
            .first()
        )
        if not assignee or assignee.role == UserRole.auditor:
            raise HTTPException(400, "Each approver must be a member of your organization")
        assignees.append(assignee)
    existing = (
        db.query(ApprovalTemplateStep)
        .filter(ApprovalTemplateStep.institution_id == user.institution_id)
        .all()
    )
    for row in existing:
        db.delete(row)
    db.flush()
    for index, (step, assignee) in enumerate(zip(body.steps, assignees)):
        db.add(
            ApprovalTemplateStep(
                institution_id=user.institution_id,
                step_order=index + 1,
                assignee_id=assignee.id,
                title=(step.title or "Approval").strip()[:120],
            )
        )
    db.commit()
    return _template_out(db, user)
