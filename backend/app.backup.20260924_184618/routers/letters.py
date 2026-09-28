from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Form
from sqlalchemy.orm import Session
from typing import Optional, List
import os, uuid
from datetime import datetime

from app.core.database import get_db
from app.core.config import settings
from app.core.security import get_current_user
from app.models.letter import Letter, LetterStatus, Urgency
from app.models.department import Department
from app.models.user import User
from app.models.logs import RoutingLog, AuditLog
from app.services.ocr import extract_text
from app.services.ai_router import analyze_letter
from app.services.notification_service import notify, notify_department_officers

router = APIRouter(prefix="/letters", tags=["Letters"])
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

def _dept_name(db: Session, dept_id: Optional[int]) -> Optional[str]:
    if not dept_id:
        return None
    d = db.query(Department).filter(Department.id == dept_id).first()
    return d.name if d else None

def _out(db: Session, letter: Letter) -> dict:
    return {
        "id": letter.id,
        "reference_number": letter.reference_number,
        "original_filename": letter.original_filename,
        "file_path": letter.file_path,
        "extracted_text": letter.extracted_text,
        "sender_name": letter.sender_name,
        "subject": letter.subject,
        "urgency": letter.urgency.value if letter.urgency else "normal",
        "status": letter.status.value if letter.status else "uploaded",
        "suggested_department_id": letter.suggested_department_id,
        "confirmed_department_id": letter.confirmed_department_id,
        "assigned_officer_id": letter.assigned_officer_id,
        "ai_confidence_score": letter.ai_confidence_score,
        "requires_human_check": letter.requires_human_check,
        "created_at": letter.created_at,
        "routed_at": letter.routed_at,
        "closed_at": letter.closed_at,
        "suggested_department": _dept_name(db, letter.suggested_department_id),
        "confirmed_department": _dept_name(db, letter.confirmed_department_id),
    }

def audit(db, user, action, letter_id, meta=None):
    db.add(AuditLog(entity_type="letter", entity_id=letter_id, action=action, actor_id=user.id if user else None, metadata_json=meta))

@router.post("/upload")
async def upload_letter(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    allowed = [".pdf", ".jpg", ".jpeg", ".png", ".tiff", ".bmp"]
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in allowed:
        raise HTTPException(400, "File type not allowed")
    ref = f"IP-{datetime.now().strftime('%Y%m%d')}-{str(uuid.uuid4())[:8].upper()}"
    filename = f"{ref}{ext}"
    path = os.path.join(settings.UPLOAD_DIR, filename)
    with open(path, "wb") as f:
        f.write(await file.read())
    text = extract_text(path)
    letter = Letter(
        institution_id=user.institution_id,
        uploaded_by=user.id,
        reference_number=ref,
        original_filename=file.filename,
        file_path=path,
        extracted_text=text,
        status=LetterStatus.pending_review,
        requires_human_check=True,
    )
    db.add(letter)
    db.commit()
    db.refresh(letter)
    audit(db, user, "upload_ocr", letter.id, {"filename": file.filename})
    db.commit()
    return _out(db, letter)

@router.post("/{letter_id}/classify")
def classify(letter_id: int, extracted_text: Optional[str] = Form(None), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, "Letter not found")
    if extracted_text is not None:
        letter.extracted_text = extracted_text
    ai = analyze_letter(letter.extracted_text or "")
    dept = db.query(Department).filter(Department.institution_id == user.institution_id, Department.name == ai["suggested_department"]).first()
    letter.sender_name = ai["sender"]
    letter.subject = ai["subject"]
    try:
        letter.urgency = Urgency(ai["urgency"])
    except Exception:
        letter.urgency = Urgency.normal
    letter.suggested_department_id = dept.id if dept else None
    letter.ai_confidence_score = float(ai["confidence"])
    letter.status = LetterStatus.pending_review
    db.add(RoutingLog(letter_id=letter.id, to_department_id=letter.suggested_department_id, action="ai_suggested", actor_id=user.id))
    audit(db, user, "classify", letter.id, ai)
    db.commit()
    db.refresh(letter)
    return _out(db, letter)

@router.post("/{letter_id}/route")
def route_letter(
    letter_id: int,
    department_id: int = Form(...),
    reason: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, "Letter not found")
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(400, "Department not found")
    action = "registrar_confirmed" if letter.suggested_department_id == department_id else "overridden"
    letter.confirmed_department_id = department_id
    letter.status = LetterStatus.routed
    letter.routed_at = datetime.utcnow()
    officer = db.query(User).filter(User.department_id == department_id, User.role == "officer").first()
    if officer:
        letter.assigned_officer_id = officer.id
    db.add(RoutingLog(letter_id=letter.id, to_department_id=department_id, action=action, actor_id=user.id, reason=reason))
    audit(db, user, "route", letter.id, {"department_id": department_id, "action": action})
    if officer:
        notify(
            db,
            officer.id,
            f"New letter routed to {dept.name}",
            f"{letter.subject or letter.reference_number} requires your attention.",
            letter_id=letter.id,
            link=f"/letters/{letter.id}",
        )
    db.commit()
    db.refresh(letter)
    return _out(db, letter)

@router.patch("/{letter_id}/status")
def update_status(letter_id: int, status: str = Form(...), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, "Letter not found")
    try:
        letter.status = LetterStatus(status)
    except Exception:
        raise HTTPException(400, "Invalid status")
    if letter.status == LetterStatus.closed:
        letter.closed_at = datetime.utcnow()
    audit(db, user, "status_change", letter.id, {"status": status})
    if letter.uploaded_by and letter.uploaded_by != user.id:
        notify(
            db,
            letter.uploaded_by,
            f"Letter {letter.reference_number} updated",
            f"Status changed to {status}.",
            letter_id=letter.id,
            link=f"/letters/{letter.id}",
        )
    db.commit()
    db.refresh(letter)
    return _out(db, letter)

@router.get("/")
def list_letters(status: Optional[str] = None, department_id: Optional[int] = None, skip: int = 0, limit: int = 100, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    q = db.query(Letter).filter(Letter.institution_id == user.institution_id)
    if user.role.value == "officer" and user.department_id:
        q = q.filter(Letter.confirmed_department_id == user.department_id)
    if status:
        q = q.filter(Letter.status == status)
    if department_id:
        q = q.filter((Letter.confirmed_department_id == department_id) | (Letter.suggested_department_id == department_id))
    rows = q.order_by(Letter.created_at.desc()).offset(skip).limit(limit).all()
    return [_out(db, r) for r in rows]

@router.get("/{letter_id}")
def get_letter(letter_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, "Letter not found")
    return _out(db, letter)
