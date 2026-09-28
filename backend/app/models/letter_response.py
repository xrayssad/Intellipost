from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base

class LetterResponse(Base):
    __tablename__ = "letter_responses"
    id = Column(Integer, primary_key=True)
    letter_id = Column(Integer, ForeignKey("letters.id"), nullable=False)
    responded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    response_text = Column(Text, nullable=True)
    attachment_path = Column(String(500), nullable=True)
    attachment_name = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
