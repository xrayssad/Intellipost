from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict

class LoginIn(BaseModel):
    email: str
    password: str

class DepartmentOut(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    class Config:
        from_attributes = True

class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    department_id: Optional[int] = None
    institution_id: int
    class Config:
        from_attributes = True

class LetterOut(BaseModel):
    id: int
    reference_number: str
    original_filename: str
    file_path: str
    extracted_text: Optional[str] = None
    sender_name: Optional[str] = None
    subject: Optional[str] = None
    urgency: str
    status: str
    suggested_department_id: Optional[int] = None
    confirmed_department_id: Optional[int] = None
    assigned_officer_id: Optional[int] = None
    ai_confidence_score: Optional[float] = None
    requires_human_check: bool
    created_at: datetime
    routed_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None
    suggested_department: Optional[str] = None
    confirmed_department: Optional[str] = None
    class Config:
        from_attributes = True
