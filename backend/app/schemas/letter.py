from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from app.models.letter import LetterStatus

class LetterBase(BaseModel):
    reference_number: Optional[str] = None
    sender: Optional[str] = None
    subject: Optional[str] = None
    urgency: Optional[str] = "normal"
    suggested_department: Optional[str] = None
    suggested_recipient: Optional[str] = None

class LetterCreate(LetterBase):
    pass

class LetterUpdate(BaseModel):
    final_department: Optional[str] = None
    final_recipient: Optional[str] = None
    status: Optional[LetterStatus] = None
    requires_human_check: Optional[bool] = None
    human_notes: Optional[str] = None
    human_checked_by: Optional[str] = None

class LetterResponse(LetterBase):
    id: int
    original_filename: str
    file_path: str
    extracted_text: Optional[str] = None
    confidence_score: Optional[str] = None
    final_department: Optional[str] = None
    final_recipient: Optional[str] = None
    status: LetterStatus
    requires_human_check: bool
    human_checked_by: Optional[str] = None
    human_notes: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    routed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

    original_language = Column(String(20), nullable=True)
    summary = Column(Text, nullable=True)
    sla_deadline = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    last_decision_by = Column(Integer, ForeignKey("users.id"), nullable=True)
