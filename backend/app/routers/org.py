from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.department import Department
from app.models.user import User

router = APIRouter(tags=["Organization"])

@router.get("/departments")
def list_departments(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.query(Department).filter(Department.institution_id == user.institution_id).all()
    return [{"id": d.id, "name": d.name, "description": d.description} for d in rows]
