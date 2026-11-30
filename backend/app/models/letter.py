from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, Enum, Float, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base
import enum

class LetterStatus(str, enum.Enum):
    uploaded = "uploaded"
    ocr_processing = "ocr_processing"
    pending_review = "pending_review"
    routed = "routed"
    in_review = "in_review"
    actioned = "actioned"
    closed = "closed"

class Urgency(str, enum.Enum):
    low = "low"
    normal = "normal"
    high = "high"
    critical = "critical"

class Letter(Base):
    __tablename__ = "letters"

    id = Column(Integer, primary_key=True, index=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    source_institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reference_number = Column(String(50), unique=True, index=True)
    original_filename = Column(String(255))
    file_path = Column(String(500))
    extracted_text = Column(Text, nullable=True)
    sender_name = Column(String(255), nullable=True)
    subject = Column(String(500), nullable=True)
    urgency = Column(Enum(Urgency), default=Urgency.normal)
    status = Column(Enum(LetterStatus), default=LetterStatus.uploaded)
    suggested_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    confirmed_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    assigned_officer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    ai_confidence_score = Column(Float, nullable=True)
    requires_human_check = Column(Boolean, default=True)
    is_confidential = Column(Boolean, default=False, nullable=False, server_default="false")

    original_language = Column(String(20), nullable=True)
    summary = Column(Text, nullable=True)
    routing_reason_sw = Column(Text, nullable=True)
    routing_reason_en = Column(Text, nullable=True)
    classification_engine = Column(String(32), nullable=True)
    classification_purpose = Column(Text, nullable=True)
    classification_evidence = Column(Text, nullable=True)
    alternative_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    sla_deadline = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    last_decision_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    routed_at = Column(DateTime(timezone=True), nullable=True)
    closed_at = Column(DateTime(timezone=True), nullable=True)
