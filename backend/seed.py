"""
Seed demo data kwa IntelliPost.
- Institution
- Departments (6)
- Users (5) — super_admin, registrar, officer x2, auditor
- Letters za mfano (10) zenye statuses tofauti
- RoutingLog + AuditLog za mfano
"""
from datetime import datetime, timedelta
from app.core.database import SessionLocal, engine, Base
from app.models.institution import Institution
from app.models.department import Department
from app.models.user import User, UserRole
from app.models.letter import Letter, LetterStatus, Urgency
from app.models.logs import RoutingLog, AuditLog
from app.models.notification import Notification
from app.core.security import hash_password

# ------------------------------------------------------------------
# Reset
# ------------------------------------------------------------------
Base.metadata.drop_all(bind=engine)
Base.metadata.create_all(bind=engine)

db = SessionLocal()

# ------------------------------------------------------------------
# Institution
# ------------------------------------------------------------------
inst = Institution(name="Government Headquarters", address="Capital City")
db.add(inst)
db.flush()

# ------------------------------------------------------------------
# Departments
# ------------------------------------------------------------------
dept_defs = [
    ("Finance", "Treasury, payments, votes"),
    ("Human Resources", "Staff, leave, recruitment"),
    ("Procurement", "Tenders and supplies"),
    ("Legal", "Opinions and litigation"),
    ("Administration", "Registry and circulars"),
    ("ICT", "Systems and networks"),
]
depts = {}
for name, desc in dept_defs:
    row = Department(institution_id=inst.id, name=name, description=desc)
    db.add(row)
    db.flush()
    depts[name] = row

# ------------------------------------------------------------------
# Users
# ------------------------------------------------------------------
users = [
    ("Amina Nkrumah", "admin@gov.test", "Admin@123", UserRole.super_admin, None),
    ("Joseph Registrar", "registrar@gov.test", "Registrar@123", UserRole.registrar, None),
    ("Grace Finance", "finance@gov.test", "Officer@123", UserRole.officer, "Finance"),
    ("Peter Legal", "legal@gov.test", "Officer@123", UserRole.officer, "Legal"),
    ("Fatma Auditor", "auditor@gov.test", "Auditor@123", UserRole.auditor, None),
]

for full_name, email, password, role, dept_name in users:
    db.add(
        User(
            institution_id=inst.id,
            department_id=depts[dept_name].id if dept_name else None,
            full_name=full_name,
            email=email,
            password_hash=hash_password(password),
            role=role,
        )
    )
db.flush()

registrar = db.query(User).filter(User.email == "registrar@gov.test").first()

# ------------------------------------------------------------------
# Demo letters
# ------------------------------------------------------------------
demo_letters = [
    {
        "subject": "Budget approval for Q1 supplies",
        "sender": "Ministry of Finance",
        "urgency": Urgency.high,
        "status": LetterStatus.routed,
        "dept": "Finance",
        "text": (
            "Subject: Budget approval for Q1 supplies\n"
            "From: Ministry of Finance\n\n"
            "We request approval of TZS 45,000,000 for Q1 office supplies.\n"
            "This is urgent and needs approval before end of month."
        ),
        "days_ago": 1,
    },
    {
        "subject": "Request for annual leave",
        "sender": "Jane Mwangi",
        "urgency": Urgency.normal,
        "status": LetterStatus.pending_review,
        "dept": None,
        "text": (
            "Subject: Request for annual leave\n"
            "From: Jane Mwangi\n\n"
            "I request 14 days of annual leave starting 1st December 2026.\n"
            "My duties will be handled by Mr. Ochieng."
        ),
        "days_ago": 2,
    },
    {
        "subject": "Tender for ICT equipment",
        "sender": "Procurement Unit",
        "urgency": Urgency.normal,
        "status": LetterStatus.routed,
        "dept": "Procurement",
        "text": (
            "Subject: Tender for ICT equipment\n"
            "From: Procurement Unit\n\n"
            "Bids are open for 50 laptops and 20 network switches.\n"
            "Submission deadline: 15th November 2026."
        ),
        "days_ago": 3,
    },
    {
        "subject": "Court case update - Civil Suit 234/2024",
        "sender": "Attorney General",
        "urgency": Urgency.critical,
        "status": LetterStatus.in_review,
        "dept": "Legal",
        "text": (
            "Subject: Court case update - Civil Suit 234/2024\n"
            "From: Attorney General\n\n"
            "The hearing is scheduled for next Monday.\n"
            "This is critical - we need your legal opinion urgently."
        ),
        "days_ago": 4,
    },
    {
        "subject": "Network downtime report",
        "sender": "ICT Department",
        "urgency": Urgency.high,
        "status": LetterStatus.actioned,
        "dept": "ICT",
        "text": (
            "Subject: Network downtime report\n"
            "From: ICT Department\n\n"
            "Summary of last week's outage affecting registry systems.\n"
            "Root cause: power fluctuation in server room."
        ),
        "days_ago": 5,
    },
    {
        "subject": "Staff recruitment approval",
        "sender": "Human Resources",
        "urgency": Urgency.normal,
        "status": LetterStatus.routed,
        "dept": "Human Resources",
        "text": (
            "Subject: Staff recruitment approval\n"
            "From: Human Resources\n\n"
            "We request approval to recruit 5 new registry clerks.\n"
            "Positions have been vacant since August 2026."
        ),
        "days_ago": 6,
    },
    {
        "subject": "Office supplies invoice",
        "sender": "Treasury Department",
        "urgency": Urgency.normal,
        "status": LetterStatus.closed,
        "dept": "Finance",
        "text": (
            "Subject: Office supplies invoice\n"
            "From: Treasury Department\n\n"
            "Please find attached invoice #INV-2026-0892 for office supplies.\n"
            "Payment due within 30 days."
        ),
        "days_ago": 8,
    },
    {
        "subject": "Meeting minutes - Quarterly review",
        "sender": "Administration",
        "urgency": Urgency.low,
        "status": LetterStatus.closed,
        "dept": "Administration",
        "text": (
            "Subject: Meeting minutes - Quarterly review\n"
            "From: Administration\n\n"
            "Minutes from the quarterly review meeting held on 15th October.\n"
            "Key decisions: budget reallocation, staff training."
        ),
        "days_ago": 10,
    },
    {
        "subject": "Legal opinion on contract dispute",
        "sender": "Ministry of Works",
        "urgency": Urgency.high,
        "status": LetterStatus.routed,
        "dept": "Legal",
        "text": (
            "Subject: Legal opinion on contract dispute\n"
            "From: Ministry of Works\n\n"
            "We need legal opinion on a contract dispute with contractor XYZ.\n"
            "Please review the attached contract documents."
        ),
        "days_ago": 12,
    },
    {
        "subject": "Request for internet upgrade",
        "sender": "Regional Office",
        "urgency": Urgency.normal,
        "status": LetterStatus.pending_review,
        "dept": None,
        "text": (
            "Subject: Request for internet upgrade\n"
            "From: Regional Office\n\n"
            "Our current internet bandwidth is insufficient.\n"
            "We request upgrade to fiber connection."
        ),
        "days_ago": 14,
    },
]

for i, d in enumerate(demo_letters):
    ref = f"IP-2026{d['days_ago']:02d}-{i+1:04d}"
    created = datetime.utcnow() - timedelta(days=d["days_ago"])
    letter = Letter(
        institution_id=inst.id,
        uploaded_by=registrar.id if registrar else None,
        reference_number=ref,
        original_filename=f"letter_{i+1}.pdf",
        file_path=f"uploads/{ref}.pdf",
        extracted_text=d["text"],
        sender_name=d["sender"],
        subject=d["subject"],
        urgency=d["urgency"],
        status=d["status"],
        suggested_department_id=depts[d["dept"]].id if d["dept"] else None,
        confirmed_department_id=depts[d["dept"]].id if d["dept"] else None,
        ai_confidence_score=0.72 + (i % 5) * 0.04,
        created_at=created,
        routed_at=created + timedelta(hours=2) if d["dept"] else None,
        closed_at=created + timedelta(days=2) if d["status"] == LetterStatus.closed else None,
    )
    db.add(letter)
    db.flush()

    # RoutingLog kama imeroutewa
    if d["dept"]:
        db.add(RoutingLog(
            letter_id=letter.id,
            to_department_id=depts[d["dept"]].id,
            action="ai_suggested",
            actor_id=registrar.id if registrar else None,
            created_at=created + timedelta(minutes=5),
        ))
        db.add(RoutingLog(
            letter_id=letter.id,
            to_department_id=depts[d["dept"]].id,
            action="registrar_confirmed",
            actor_id=registrar.id if registrar else None,
            created_at=created + timedelta(hours=2),
        ))

    # AuditLog
    db.add(AuditLog(
        entity_type="letter",
        entity_id=letter.id,
        action="upload_ocr",
        actor_id=registrar.id if registrar else None,
        metadata_json={"filename": f"letter_{i+1}.pdf"},
        created_at=created,
    ))
    db.add(AuditLog(
        entity_type="letter",
        entity_id=letter.id,
        action="classify",
        actor_id=registrar.id if registrar else None,
        metadata_json={
            "suggested_department": d["dept"],
            "confidence": letter.ai_confidence_score,
        },
        created_at=created + timedelta(minutes=5),
    ))
    if d["dept"]:
        db.add(AuditLog(
            entity_type="letter",
            entity_id=letter.id,
            action="route",
            actor_id=registrar.id if registrar else None,
            metadata_json={"department_id": depts[d["dept"]].id},
            created_at=created + timedelta(hours=2),
        ))

# ------------------------------------------------------------------
# Demo notifications
# ------------------------------------------------------------------
finance_officer = db.query(User).filter(User.email == "finance@gov.test").first()
legal_officer = db.query(User).filter(User.email == "legal@gov.test").first()

if finance_officer:
    db.add(Notification(
        recipient_id=finance_officer.id,
        title="New letter routed to Finance",
        body="Budget approval for Q1 supplies requires your attention.",
        link="/letters/1",
    ))
if legal_officer:
    db.add(Notification(
        recipient_id=legal_officer.id,
        title="New letter routed to Legal",
        body="Court case update - Civil Suit 234/2024.",
        link="/letters/4",
    ))

db.commit()
db.close()

print("=" * 50)
print("✅ Seed OK")
print("=" * 50)
print()
print("Institution: Government Headquarters")
print("Departments: 6")
print("Users: 5")
print("Letters: 10")
print("Notifications: 2")
print()
print("Demo accounts:")
print("  admin@gov.test     / Admin@123       (super_admin)")
print("  registrar@gov.test / Registrar@123   (registrar)")
print("  finance@gov.test   / Officer@123     (officer - Finance)")
print("  legal@gov.test     / Officer@123     (officer - Legal)")
print("  auditor@gov.test   / Auditor@123     (auditor)")
print("=" * 50)
