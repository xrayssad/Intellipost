from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from app.core.database import Base


class ApprovalTemplateStep(Base):
    __tablename__ = "approval_template_steps"

    id = Column(Integer, primary_key=True)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False, index=True)
    step_order = Column(Integer, nullable=False)
    assignee_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(120), nullable=False)


class LetterApproval(Base):
    __tablename__ = "letter_approvals"

    id = Column(Integer, primary_key=True)
    letter_id = Column(Integer, ForeignKey("letters.id"), nullable=False, index=True)
    step_order = Column(Integer, nullable=False)
    assignee_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(120), nullable=False)
    status = Column(String(20), nullable=False, default="waiting")
    comment = Column(Text, nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
