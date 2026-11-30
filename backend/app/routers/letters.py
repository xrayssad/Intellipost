from fastapi import APIRouter, BackgroundTasks, Depends, UploadFile, File, HTTPException, Form
from pydantic import BaseModel
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_
from typing import Optional, List
import asyncio
import json
import os, uuid
from datetime import datetime
from app.core.database import SessionLocal, get_db
from app.core.config import settings
from app.core.security import get_current_user
from app.models.letter import Letter, LetterStatus, Urgency
from app.models.department import Department
from app.models.institution import Institution
from app.models.user import User, UserRole
from app.models.logs import RoutingLog, AuditLog
from app.models.approval import LetterApproval
from app.services.workflow import (
    WorkflowError,
    build_track,
    current_stage,
    decide_step,
    replace_approvals,
    start_approval,
)
from app.services.ocr import extract_text, quick_text
from app.services.confidential import can_read_body, readable_clause
from app.services.ai_router import analyze_letter
from app.services.notification_service import notify, notify_department_officers
from app.services.receipt import build_receipt
from app.services.preview import page_count, page_file
from app.services.deadlines import remind_overdue
from datetime import datetime, timedelta, timezone
import re as _re

def _hide_letters_from_platform_admin(user: User = Depends(get_current_user)):
    if user.role.value == 'super_admin':
        raise HTTPException(403, 'The platform admin does not open letters inside an organization.')

def _detect_language(text: str) -> str:
    s = (text or '').lower()
    markers = ['kwa', 'na', 'ya', 'wa', 'ni', 'kutoka', 'somo', 'barua', 'ombi', 'idara', 'wizara', 'tarehe']
    hits = sum((1 for w in markers if _re.search(f'\\\\b{w}\\\\b', s)))
    return 'sw' if hits >= 3 else 'en'

def _make_summary(text: str, max_len: int=280) -> str:
    s = _re.sub('\\\\s+', ' ', (text or '').strip())
    return s[:max_len] + '…' if len(s) > max_len else s

def _compute_sla(urgency) -> datetime:
    u = urgency.value if hasattr(urgency, 'value') else str(urgency or 'normal')
    u = u.lower()
    hours = {'critical': 4, 'high': 4, 'medium': 24, 'normal': 24, 'low': 72}.get(u, 24)
    return datetime.now(timezone.utc) + timedelta(hours=hours)

def _deny_auditor(user):
    role = user.role.value if hasattr(user.role, 'value') else str(user.role)
    if role == 'auditor':
        raise HTTPException(status_code=403, detail='Auditor is read-only')
router = APIRouter(prefix='/letters', tags=['Letters'], dependencies=[Depends(_hide_letters_from_platform_admin)])
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

def _evidence_list(letter: Letter) -> list:
    raw = getattr(letter, 'classification_evidence', None)
    if not raw:
        return []
    try:
        data = json.loads(raw)
    except (TypeError, json.JSONDecodeError):
        return []
    if not isinstance(data, list):
        return []
    return [str(item) for item in data if str(item).strip()]

def _dept_name(db: Session, dept_id: Optional[int]) -> Optional[str]:
    if not dept_id:
        return None
    d = db.query(Department).filter(Department.id == dept_id).first()
    return d.name if d else None

def _inst_name(db: Session, inst_id: Optional[int]) -> Optional[str]:
    if not inst_id:
        return None
    row = db.query(Institution).filter(Institution.id == inst_id).first()
    return row.name if row else None

def _require_receiving(user, letter):
    if user.role.value == 'super_admin':
        return
    if letter.institution_id != user.institution_id:
        raise HTTPException(403, 'Only the receiving organization can continue this letter')

def _flag(value) -> bool:
    return str(value).lower() in ('1', 'true', 'yes', 'on')

def _require_reader(db, user, letter):
    if getattr(letter, 'is_confidential', False) and not can_read_body(db, user, letter):
        raise HTTPException(403, 'This letter is confidential. The registry and the head of the receiving organization handle it.')

def _out(db: Session, letter: Letter, user: User) -> dict:
    hidden = not can_read_body(db, user, letter)
    payload = {'id': letter.id, 'reference_number': letter.reference_number, 'original_filename': None if hidden else letter.original_filename, 'file_path': None if hidden else letter.file_path, 'extracted_text': None if hidden else letter.extracted_text, 'sender_name': None if hidden else letter.sender_name, 'subject': 'Confidential' if hidden else letter.subject, 'urgency': letter.urgency.value if letter.urgency else 'normal', 'status': letter.status.value if letter.status else 'uploaded', 'suggested_department_id': letter.suggested_department_id, 'confirmed_department_id': letter.confirmed_department_id, 'assigned_officer_id': letter.assigned_officer_id, 'ai_confidence_score': None if hidden else letter.ai_confidence_score, 'requires_human_check': letter.requires_human_check, 'created_at': letter.created_at, 'routed_at': letter.routed_at, 'closed_at': letter.closed_at, 'suggested_department': _dept_name(db, letter.suggested_department_id), 'confirmed_department': _dept_name(db, letter.confirmed_department_id), 'tracking_id': letter.reference_number, 'sender': None if hidden else letter.sender_name, 'original_language': None if hidden else getattr(letter, 'original_language', None), 'summary': None if hidden else getattr(letter, 'summary', None), 'sla_deadline': letter.sla_deadline.isoformat() if getattr(letter, 'sla_deadline', None) else None, 'rejection_reason': None if hidden else getattr(letter, 'rejection_reason', None), 'confidence_score': 0 if hidden else int(round((letter.ai_confidence_score or 0) * 100)), 'routing_reason_sw': None if hidden else getattr(letter, 'routing_reason_sw', None), 'routing_reason_en': None if hidden else getattr(letter, 'routing_reason_en', None), 'classification_engine': None if hidden else getattr(letter, 'classification_engine', None), 'classification_purpose': None if hidden else getattr(letter, 'classification_purpose', None), 'classification_evidence': [] if hidden else _evidence_list(letter), 'alternative_department': None if hidden else _dept_name(db, getattr(letter, 'alternative_department_id', None)), 'source_institution_id': getattr(letter, 'source_institution_id', None), 'source_institution': _inst_name(db, getattr(letter, 'source_institution_id', None)), 'receiving_institution': _inst_name(db, letter.institution_id), 'institution_id': letter.institution_id, 'current_stage': current_stage(db, letter), 'is_confidential': bool(getattr(letter, 'is_confidential', False)), 'body_hidden': hidden}
    return payload

def audit(db, user, action, letter_id, meta=None):
    db.add(AuditLog(entity_type='letter', entity_id=letter_id, action=action, actor_id=user.id if user else None, metadata_json=meta))

def _record_confidential_open(db, user, letter):
    if not getattr(letter, 'is_confidential', False) or not can_read_body(db, user, letter):
        return
    since = datetime.now(timezone.utc) - timedelta(minutes=15)
    recent = db.query(AuditLog.id).filter(AuditLog.entity_type == 'letter', AuditLog.entity_id == letter.id, AuditLog.action == 'opened', AuditLog.actor_id == user.id, AuditLog.created_at >= since).first()
    if recent:
        return
    audit(db, user, 'opened', letter.id, {'confidential': True})
    db.commit()

@router.post('/upload')
async def upload_letter(background: BackgroundTasks, file: UploadFile=File(...), confidential: str=Form('false'), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    if user.role.value != 'registrar':
        raise HTTPException(403, 'The registry uploads letters into the office.')
    allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.tiff', '.bmp']
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in allowed:
        raise HTTPException(400, 'File type not allowed')
    ref = f"IP-{datetime.now().strftime('%Y%m%d')}-{str(uuid.uuid4())[:8].upper()}"
    filename = f'{ref}{ext}'
    path = os.path.join(settings.UPLOAD_DIR, filename)
    with open(path, 'wb') as f:
        f.write(await file.read())
    text = quick_text(path)
    secret = _flag(confidential)
    letter = Letter(institution_id=user.institution_id, source_institution_id=user.institution_id, uploaded_by=user.id, reference_number=ref, original_filename=file.filename, file_path=path, extracted_text=text or None, status=LetterStatus.pending_review, requires_human_check=True, is_confidential=secret)
    db.add(letter)
    db.commit()
    db.refresh(letter)
    audit(db, user, 'upload_ocr', letter.id, {'confidential': True} if secret else {'filename': file.filename})
    db.commit()
    if not text:
        background.add_task(_read_saved_letter, letter.id, user.id, False)
    return _out(db, letter, user)

def _store_upload(file: UploadFile):
    allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.tiff', '.bmp']
    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in allowed:
        raise HTTPException(400, 'File type not allowed')
    ref = f"IP-{datetime.now().strftime('%Y%m%d')}-{str(uuid.uuid4())[:8].upper()}"
    filename = f'{ref}{ext}'
    path = os.path.join(settings.UPLOAD_DIR, filename)
    return ref, path

@router.post('/send')
async def send_to_organization(background: BackgroundTasks, file: UploadFile=File(...), scope: str=Form('external'), target_institution_id: Optional[int]=Form(None), department_id: Optional[int]=Form(None), confidential: str=Form('false'), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    if user.role.value not in ('org_admin', 'org_head', 'super_admin', 'registrar'):
        raise HTTPException(403, 'You cannot lodge a letter from this account')
    source = db.query(Institution).filter(Institution.id == user.institution_id).first()
    secret = _flag(confidential)
    if scope == 'internal':
        if user.role.value == 'super_admin':
            raise HTTPException(400, 'Choose an organization account to send inside an office')
        department = db.query(Department).filter(Department.id == department_id, Department.institution_id == user.institution_id).first()
        if not department:
            raise HTTPException(400, 'Choose a department in your organization')
        ref, path = _store_upload(file)
        with open(path, 'wb') as handle:
            handle.write(await file.read())
        text = quick_text(path)
        letter = Letter(institution_id=user.institution_id, source_institution_id=user.institution_id, uploaded_by=user.id, reference_number=ref, original_filename=file.filename, file_path=path, extracted_text=text or None, sender_name=source.name if source else user.full_name, confirmed_department_id=department.id, status=LetterStatus.routed, urgency=Urgency.normal, requires_human_check=True, routed_at=datetime.utcnow(), sla_deadline=_compute_sla(Urgency.normal), is_confidential=secret)
        db.add(letter)
        db.flush()
        audit(db, user, 'upload_ocr', letter.id, {'confidential': True, 'within_organization': department.name} if secret else {'filename': file.filename, 'within_organization': department.name})
        start_approval(db, letter)
        leader = db.query(User).filter(User.department_id == department.id, User.role == UserRole.department_head).first()
        if leader:
            notify(db, leader.id, f'Letter routed to {department.name}', f'{letter.reference_number} needs the department.', letter_id=letter.id, link=f'/letters/{letter.id}')
        db.commit()
        db.refresh(letter)
        if not text:
            background.add_task(_read_saved_letter, letter.id, user.id, False)
        return _out(db, letter, user)
    if user.role.value not in ('org_admin', 'org_head', 'super_admin'):
        raise HTTPException(403, 'Only an organization admin can send to another organization')
    if not target_institution_id or target_institution_id == user.institution_id:
        raise HTTPException(400, 'Choose a different organization')
    target = db.query(Institution).filter(Institution.id == target_institution_id).first()
    if not target:
        raise HTTPException(404, 'Organization not found')
    if target.is_platform or target.status != 'approved':
        raise HTTPException(400, 'That organization is not approved')
    ref, path = _store_upload(file)
    with open(path, 'wb') as handle:
        handle.write(await file.read())
    text = quick_text(path)
    letter = Letter(institution_id=target.id, source_institution_id=user.institution_id, uploaded_by=user.id, reference_number=ref, original_filename=file.filename, file_path=path, extracted_text=text or None, sender_name=source.name if source else user.full_name, status=LetterStatus.pending_review, requires_human_check=True, is_confidential=secret)
    db.add(letter)
    db.flush()
    audit(db, user, 'upload_ocr', letter.id, {'confidential': True, 'to_organization': target.name} if secret else {'filename': file.filename, 'to_organization': target.name})
    receivers = db.query(User).filter(User.institution_id == target.id, User.is_active.is_(True), User.role.in_([UserRole.registrar, UserRole.org_admin, UserRole.org_head])).all()
    if secret:
        notice = f'{letter.reference_number} is confidential. The registry and the head of the receiving organization can read it.'
    else:
        notice = f'{letter.reference_number} arrived. The registry reads it and chooses the department.'
    for receiver in receivers:
        notify(db, receiver.id, f'Letter received from {source.name if source else "another organization"}', notice, letter_id=letter.id, link=f'/letters/{letter.id}')
    db.commit()
    db.refresh(letter)
    background.add_task(_read_saved_letter, letter.id, user.id, True)
    return _out(db, letter, user)

def _read_saved_letter(letter_id: int, actor_id: int, classify: bool) -> None:
    """Finish reading a scan after the send response has already gone out."""
    db = SessionLocal()
    try:
        letter = db.query(Letter).filter(Letter.id == letter_id).first()
        if not letter or not letter.file_path:
            return
        if not (letter.extracted_text or '').strip():
            letter.extracted_text = extract_text(letter.file_path)
            db.commit()
            db.refresh(letter)
        if classify:
            _classify_letter(db, letter, actor_id, keep_sender=True)
            db.commit()
    except Exception as exc:
        db.rollback()
        print(f'[send] reading failed: {type(exc).__name__}: {exc}')
        if classify:
            _mark_classification_failed(letter_id)
    finally:
        db.close()

def _mark_classification_failed(letter_id: int) -> None:
    db = SessionLocal()
    try:
        letter = db.query(Letter).filter(Letter.id == letter_id).first()
        if not letter or letter.classification_engine not in (None, 'running'):
            return
        letter.classification_engine = 'failed'
        letter.requires_human_check = True
        letter.routing_reason_en = 'Classification could not be completed from the extracted text. Choose a department yourself.'
        letter.routing_reason_sw = 'Uainishaji haujakamilika kutokana na maandishi yaliyotolewa. Chagua idara mwenyewe.'
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()

def _persist_classification(db: Session, letter: Letter, actor_id: int, ai: dict, keep_sender: bool, dept_rows: list) -> dict:
    """Store the department suggestion. A person still confirms where the letter goes."""
    allowed = {d.id: d for d in dept_rows}
    dept = allowed.get(ai.get('suggested_department_id'))
    if dept is None and ai.get('suggested_department'):
        dept = next((d for d in dept_rows if d.name == ai['suggested_department']), None)
    if not keep_sender or not (letter.sender_name or '').strip():
        letter.sender_name = ai.get('sender') or letter.sender_name
    letter.subject = ai.get('subject') or letter.subject
    try:
        letter.urgency = Urgency(ai.get('urgency') or 'normal')
    except Exception:
        letter.urgency = Urgency.normal
    letter.suggested_department_id = dept.id if dept else None
    letter.original_language = ai.get('language') or _detect_language(letter.extracted_text or '')
    letter.summary = ai.get('summary') or _make_summary(letter.extracted_text or '')
    letter.routing_reason_sw = ai.get('routing_reason_sw')
    letter.routing_reason_en = ai.get('routing_reason_en')
    letter.classification_engine = ai.get('engine')
    letter.classification_purpose = (ai.get('purpose') or '').strip() or None
    phrases = ai.get('evidence_phrases') or []
    cleaned = [str(item).strip() for item in phrases if str(item).strip()][:4]
    letter.classification_evidence = json.dumps(cleaned) if cleaned else None
    alt_id = ai.get('alternative_department_id')
    letter.alternative_department_id = alt_id if alt_id in allowed and alt_id != letter.suggested_department_id else None
    letter.ai_confidence_score = float(ai.get('confidence') or 0)
    letter.requires_human_check = True
    if letter.status != LetterStatus.routed:
        letter.status = LetterStatus.pending_review
    db.add(RoutingLog(letter_id=letter.id, to_department_id=letter.suggested_department_id, action='ai_suggested', actor_id=actor_id))
    ai['department_name'] = dept.name if dept else None
    return ai

def _classify_letter(db: Session, letter: Letter, actor_id: int, keep_sender: bool=False) -> dict:
    dept_rows = db.query(Department).filter(Department.institution_id == letter.institution_id).all()
    inst = db.query(Institution).filter(Institution.id == letter.institution_id).first()
    departments = [{'id': d.id, 'name': d.name, 'description': d.description} for d in dept_rows]
    ministry = {'id': inst.id, 'name': inst.name} if inst else None
    ai = analyze_letter(letter.extracted_text or '', departments, ministry)
    return _persist_classification(db, letter, actor_id, ai, keep_sender, dept_rows)

async def _apply_classification(db: Session, letter: Letter, actor_id: int, keep_sender: bool=False) -> dict:
    """Read the letter and suggest a department. A person still confirms the route."""
    dept_rows = db.query(Department).filter(Department.institution_id == letter.institution_id).all()
    inst = db.query(Institution).filter(Institution.id == letter.institution_id).first()
    departments = [{'id': d.id, 'name': d.name, 'description': d.description} for d in dept_rows]
    ministry = {'id': inst.id, 'name': inst.name} if inst else None
    ai = await asyncio.to_thread(analyze_letter, letter.extracted_text or '', departments, ministry)
    return _persist_classification(db, letter, actor_id, ai, keep_sender, dept_rows)

@router.post('/{letter_id}/classify')
async def classify(letter_id: int, extracted_text: Optional[str]=Form(None), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    if user.role.value != 'registrar':
        raise HTTPException(403, 'The registry reviews and routes letters.')
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    if extracted_text is not None:
        letter.extracted_text = extracted_text
    ai = await _apply_classification(db, letter, user.id, keep_sender=letter.source_institution_id not in (None, letter.institution_id))
    audit(db, user, 'classify', letter.id, {'confidential': True} if letter.is_confidential else ai)
    db.commit()
    db.refresh(letter)
    return _out(db, letter, user)

@router.post('/{letter_id}/route')
def route_letter(letter_id: int, department_id: int=Form(...), reason: Optional[str]=Form(None), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    if user.role.value not in ('registrar', 'org_admin', 'org_head'):
        raise HTTPException(403, 'The registry or the organization admin routes this letter.')
    _deny_auditor(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(400, 'Department not found')
    if dept.institution_id != letter.institution_id:
        raise HTTPException(400, 'Department is not in the receiving organization')
    action = 'registrar_confirmed' if letter.suggested_department_id == department_id else 'overridden'
    letter.confirmed_department_id = department_id
    letter.status = LetterStatus.routed
    letter.sla_deadline = _compute_sla(letter.urgency)
    letter.routed_at = datetime.utcnow()
    officer = db.query(User).filter(User.department_id == department_id, User.role == UserRole.department_head).first()
    if not officer:
        officer = db.query(User).filter(User.department_id == department_id, User.role == UserRole.officer).first()
    if officer:
        letter.assigned_officer_id = officer.id
    db.add(RoutingLog(letter_id=letter.id, to_department_id=department_id, action=action, actor_id=user.id, reason=reason))
    audit(db, user, 'route', letter.id, {'department_id': department_id, 'action': action})
    if officer:
        notice = letter.reference_number if letter.is_confidential else letter.subject or letter.reference_number
        notify(db, officer.id, f'New letter routed to {dept.name}', f'{notice} requires your attention.', letter_id=letter.id, link=f'/letters/{letter.id}')
    start_approval(db, letter)
    if letter.uploaded_by and letter.uploaded_by != user.id:
        notify(db, letter.uploaded_by, f'Letter {letter.reference_number} was routed', f'It is now with {dept.name}.', letter_id=letter.id, link=f'/letters/{letter.id}')
    db.commit()
    db.refresh(letter)
    return _out(db, letter, user)

@router.patch('/{letter_id}/status')
def update_status(letter_id: int, status: str=Form(...), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _deny_auditor(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    if status == 'routed' and not letter.confirmed_department_id:
        raise HTTPException(400, 'The registry routes a letter by confirming a department.')
    try:
        letter.status = LetterStatus(status)
    except Exception:
        raise HTTPException(400, 'Invalid status')
    if letter.status == LetterStatus.closed:
        letter.closed_at = datetime.utcnow()
    audit(db, user, 'status_change', letter.id, {'status': status})
    if letter.uploaded_by and letter.uploaded_by != user.id:
        notify(db, letter.uploaded_by, f'Letter {letter.reference_number} updated', f'Status changed to {status}.', letter_id=letter.id, link=f'/letters/{letter.id}')
    db.commit()
    db.refresh(letter)
    return _out(db, letter, user)

@router.get('/')
def list_letters(status: Optional[str]=None, department_id: Optional[int]=None, urgency: Optional[str]=None, q: Optional[str]=None, box: Optional[str]=None, skip: int=0, limit: int=100, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    if box == 'sent':
        query = db.query(Letter).filter(or_(Letter.uploaded_by == user.id, (Letter.source_institution_id == user.institution_id) & (Letter.institution_id != user.institution_id)))
    elif box == 'between':
        if user.role.value != 'super_admin':
            raise HTTPException(403, 'Only the platform admin can see letters moving between organizations')
        query = db.query(Letter).filter(Letter.source_institution_id.isnot(None), Letter.source_institution_id != Letter.institution_id)
    elif box == 'approvals':
        pending_ids = [row[0] for row in db.query(LetterApproval.letter_id).filter(LetterApproval.assignee_id == user.id, LetterApproval.status == 'pending').all()]
        query = db.query(Letter).filter(Letter.id.in_(pending_ids or [-1]))
    else:
        query = db.query(Letter).filter(Letter.institution_id == user.institution_id)
        if user.role.value in ('officer', 'department_head') and user.department_id:
            query = query.filter(Letter.confirmed_department_id == user.department_id)
    if status:
        query = query.filter(Letter.status == status)
    if department_id:
        query = query.filter((Letter.confirmed_department_id == department_id) | (Letter.suggested_department_id == department_id))
    if urgency:
        query = query.filter(Letter.urgency == urgency)
    if q:
        like = f'%{q}%'
        text_hit = Letter.subject.ilike(like) | Letter.extracted_text.ilike(like) | Letter.sender_name.ilike(like)
        query = query.filter(Letter.reference_number.ilike(like) | and_(readable_clause(user), text_hit))
    rows = query.order_by(Letter.created_at.desc()).offset(skip).limit(limit).all()
    return [_out(db, r, user) for r in rows]

@router.post('/deadline-reminders')
def deadline_reminders(db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    return {'created': remind_overdue(db, user)}

def _letter_file_target(letter: Letter) -> str:
    if not letter.file_path:
        raise HTTPException(404, 'File not found')
    base = os.path.realpath(settings.UPLOAD_DIR)
    target = os.path.realpath(letter.file_path)
    if os.path.commonpath([base, target]) != base or not os.path.isfile(target):
        raise HTTPException(404, 'File not found')
    return target

@router.get('/{letter_id}/file')
def letter_file(letter_id: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _visible(user, letter)
    if not can_read_body(db, user, letter):
        raise HTTPException(403, 'This letter is confidential. The registry and the head of the receiving organization handle it.')
    target = _letter_file_target(letter)
    ext = os.path.splitext(target)[1].lower()
    media = {'.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.tif': 'image/tiff', '.tiff': 'image/tiff', '.bmp': 'image/bmp'}.get(ext, 'application/octet-stream')
    return FileResponse(target, media_type=media, filename=f'{letter.reference_number}{ext}', content_disposition_type='inline')

def _open_original(db, user, letter_id: int) -> tuple:
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _visible(user, letter)
    if not can_read_body(db, user, letter):
        raise HTTPException(403, 'This letter is confidential. The registry and the head of the receiving organization handle it.')
    return letter, _letter_file_target(letter)

@router.get('/{letter_id}/preview')
def letter_preview(letter_id: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    letter, source = _open_original(db, user, letter_id)
    return {'pages': page_count(letter, source)}

@router.get('/{letter_id}/preview/{page}')
def letter_preview_page(letter_id: int, page: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    letter, source = _open_original(db, user, letter_id)
    target = page_file(letter, source, page)
    return FileResponse(target, media_type='image/jpeg', filename=f'{letter.reference_number}-page-{page}.jpg')

@router.get('/{letter_id}/receipt')
def letter_receipt(letter_id: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _visible(user, letter)
    office = _inst_name(db, letter.institution_id) or 'Receiving office'
    pdf = build_receipt(letter.reference_number, office, letter.created_at, letter.sla_deadline)
    filename = f'{letter.reference_number}-receipt.pdf'
    return Response(content=pdf, media_type='application/pdf', headers={'Content-Disposition': f'attachment; filename="{filename}"'})

@router.get('/{letter_id}')
def get_letter(letter_id: int, background: BackgroundTasks, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    if user.role.value != 'super_admin' and letter.institution_id != user.institution_id and letter.source_institution_id != user.institution_id:
        raise HTTPException(404, 'Letter not found')
    _record_confidential_open(db, user, letter)
    if _needs_classification(user, letter) and can_read_body(db, user, letter):
        letter.classification_engine = 'running'
        db.commit()
        db.refresh(letter)
        background.add_task(_read_saved_letter, letter.id, user.id, True)
    return _out(db, letter, user)

def _needs_classification(user, letter) -> bool:
    if letter.status != LetterStatus.pending_review or letter.classification_engine:
        return False
    if user.institution_id != letter.institution_id:
        return False
    if user.role.value not in ('org_admin', 'org_head', 'registrar'):
        return False
    return bool((letter.extracted_text or '').strip() or letter.file_path)

class ApprovalStepIn(BaseModel):
    assignee_id: int
    title: str

class ApprovalPathIn(BaseModel):
    steps: List[ApprovalStepIn]

class DecisionIn(BaseModel):
    decision: str
    comment: Optional[str] = None

def _visible(user, letter):
    if user.role.value == 'super_admin':
        return
    if letter.institution_id != user.institution_id and letter.source_institution_id != user.institution_id and letter.uploaded_by != user.id:
        raise HTTPException(404, 'Letter not found')

@router.get('/{letter_id}/track')
def track_letter(letter_id: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _visible(user, letter)
    return build_track(db, letter, user)

@router.post('/{letter_id}/approvals')
def assign_approvals(letter_id: int, body: ApprovalPathIn, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    if user.role.value not in ('org_head', 'super_admin'):
        raise HTTPException(403, 'Only the head of the organization can assign the approval path')
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    try:
        replace_approvals(db, letter, [step.model_dump() for step in body.steps])
    except WorkflowError as exc:
        raise HTTPException(400, str(exc))
    audit(db, user, 'approval_assigned', letter.id, {'steps': [step.title for step in body.steps]})
    db.commit()
    db.refresh(letter)
    return build_track(db, letter, user)

@router.post('/{letter_id}/approvals/{step_id}/decide')
def decide_approval(letter_id: int, step_id: int, body: DecisionIn, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _deny_auditor(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    step = db.query(LetterApproval).filter(LetterApproval.id == step_id, LetterApproval.letter_id == letter.id).first()
    if not step:
        raise HTTPException(404, 'Approval step not found')
    try:
        decide_step(db, letter, step, user, body.decision, body.comment)
    except WorkflowError as exc:
        raise HTTPException(400, str(exc))
    audit(db, user, 'approval_decision', letter.id, {'step': step.title, 'decision': body.decision})
    db.commit()
    db.refresh(letter)
    return build_track(db, letter, user)

@router.post('/{letter_id}/reroute')
def reroute_letter(letter_id: int, department_id: int=Form(...), reason: str=Form(...), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _deny_auditor(user)
    'FR-4.5: Re-route a misrouted letter; reason is required and logged.'
    if user.role.value not in ('registrar', 'super_admin', 'org_admin', 'org_head'):
        raise HTTPException(403, 'Only registrar or admin can re-route')
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    if letter.status.value not in ('routed', 'in_review', 'actioned', 'pending_review'):
        raise HTTPException(400, f'Cannot re-route letter in status {letter.status.value}')
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(400, 'Department not found')
    if dept.institution_id != letter.institution_id:
        raise HTTPException(400, 'Department is not in the receiving organization')
    if not reason or not reason.strip():
        raise HTTPException(400, 'Reason is required for re-route')
    from_dept = letter.confirmed_department_id or letter.suggested_department_id
    letter.confirmed_department_id = department_id
    letter.status = LetterStatus.routed
    letter.sla_deadline = _compute_sla(letter.urgency)
    letter.routed_at = datetime.now(timezone.utc)
    letter.routed_at = datetime.utcnow()
    officer = db.query(User).filter(User.department_id == department_id, User.role == UserRole.officer).first()
    letter.assigned_officer_id = officer.id if officer else None
    db.add(RoutingLog(letter_id=letter.id, from_department_id=from_dept, to_department_id=department_id, action='re_routed', actor_id=user.id, reason=reason.strip()))
    audit(db, user, 're_route', letter.id, {'from_department_id': from_dept, 'to_department_id': department_id, 'reason': reason.strip()})
    officer = db.query(User).filter(User.department_id == department_id, User.role == 'officer').first()
    letter.assigned_officer_id = officer.id if officer else None
    try:
        from app.services.notification_service import notify_department_officers
        notify_department_officers(db, department_id, title='Letter re-routed to your department', body=f'Letter {letter.reference_number} was re-routed to your department. Reason: {reason.strip()}', letter_id=letter.id, link=f'/letters/{letter.id}')
    except Exception as e:
        print(f'[reroute] notify skipped: {e}')
    db.commit()
    db.refresh(letter)
    return _out(db, letter, user)
from app.models.letter_response import LetterResponse

@router.post('/{letter_id}/response')
async def add_response(letter_id: int, response_text: str=Form(''), file: Optional[UploadFile]=File(None), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _deny_auditor(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    attachment_path = None
    attachment_name = None
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1].lower()
        fname = f'resp-{letter.reference_number}-{str(uuid.uuid4())[:6]}{ext}'
        path = os.path.join(settings.UPLOAD_DIR, fname)
        with open(path, 'wb') as f:
            f.write(await file.read())
        attachment_path = path
        attachment_name = file.filename
    resp = LetterResponse(letter_id=letter_id, responded_by=user.id, response_text=response_text or None, attachment_path=attachment_path, attachment_name=attachment_name)
    db.add(resp)
    if letter.is_confidential:
        audit(db, user, 'response_added', letter_id, {'confidential': True, 'has_file': bool(attachment_name)})
        reply_notice = 'A response was added.'
    else:
        audit(db, user, 'response_added', letter_id, {'text': (response_text or '')[:100], 'file': attachment_name})
        reply_notice = response_text[:120] if response_text else 'Attachment added.'
    if letter.uploaded_by and letter.uploaded_by != user.id:
        notify(db, letter.uploaded_by, f'Response added to {letter.reference_number}', reply_notice, letter_id=letter.id, link=f'/letters/{letter.id}')
    db.commit()
    db.refresh(resp)
    return {'id': resp.id, 'letter_id': resp.letter_id, 'response_text': resp.response_text, 'attachment_name': resp.attachment_name, 'attachment_path': resp.attachment_path, 'created_at': resp.created_at}

def _open_letter(db, user, letter_id: int) -> Letter:
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _visible(user, letter)
    _require_reader(db, user, letter)
    return letter

@router.get('/{letter_id}/responses')
def list_responses(letter_id: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _open_letter(db, user, letter_id)
    rows = db.query(LetterResponse).filter(LetterResponse.letter_id == letter_id).order_by(LetterResponse.created_at.asc()).all()
    return [{'id': r.id, 'response_text': r.response_text, 'attachment_name': r.attachment_name, 'responded_by': r.responded_by, 'created_at': r.created_at} for r in rows]

@router.get('/{letter_id}/responses/{response_id}/file')
def download_response_file(letter_id: int, response_id: int, db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _open_letter(db, user, letter_id)
    row = db.query(LetterResponse).filter(LetterResponse.id == response_id, LetterResponse.letter_id == letter_id).first()
    if not row or not row.attachment_path:
        raise HTTPException(404, 'File not found')
    base = os.path.realpath(settings.UPLOAD_DIR)
    target = os.path.realpath(row.attachment_path)
    if os.path.commonpath([base, target]) != base or not os.path.isfile(target):
        raise HTTPException(404, 'File not found')
    return FileResponse(target, filename=row.attachment_name or os.path.basename(target))

@router.post('/{letter_id}/approve')
def approve_letter(letter_id: int, comment: str=Form(''), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _deny_auditor(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    if user.role.value not in ('officer', 'department_head', 'org_head', 'org_admin', 'super_admin', 'registrar'):
        raise HTTPException(403, 'Not allowed')
    letter.status = LetterStatus.actioned
    letter.last_decision_by = user.id
    letter.updated_at = datetime.utcnow()
    db.add(RoutingLog(letter_id=letter.id, to_department_id=letter.confirmed_department_id, action='approved', actor_id=user.id, reason=comment or 'Approved'))
    audit(db, user, 'approve', letter.id, {'confidential': True} if letter.is_confidential else {'comment': comment})
    db.commit()
    db.refresh(letter)
    return _out(db, letter, user)

@router.post('/{letter_id}/reject')
def reject_letter(letter_id: int, reason: str=Form(...), db: Session=Depends(get_db), user: User=Depends(get_current_user)):
    _deny_auditor(user)
    letter = db.query(Letter).filter(Letter.id == letter_id).first()
    if not letter:
        raise HTTPException(404, 'Letter not found')
    _require_receiving(user, letter)
    _require_reader(db, user, letter)
    if not reason.strip():
        raise HTTPException(400, 'Reason required')
    letter.rejection_reason = reason.strip()
    letter.last_decision_by = user.id
    letter.status = LetterStatus.pending_review
    letter.updated_at = datetime.utcnow()
    db.add(RoutingLog(letter_id=letter.id, to_department_id=letter.confirmed_department_id, action='rejected', actor_id=user.id, reason=reason.strip()))
    audit(db, user, 'reject', letter.id, {'confidential': True} if letter.is_confidential else {'reason': reason.strip()})
    db.commit()
    db.refresh(letter)
    return _out(db, letter, user)
