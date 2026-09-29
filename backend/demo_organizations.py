"""Two approved offices for the demonstration. Safe to run again.

Does not drop existing data.
"""

from datetime import datetime, timezone

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.department import Department
from app.models.institution import Institution
from app.models.user import User, UserRole

# Same password for the same role in both offices, so the demonstration stays easy to remember.
OFFICES = [
    {
        "name": "Zanzibar Municipal Council",
        "description": "Receives and routes official letters for the municipality.",
        "location": "Stone Town",
        "prefix": "municipal",
        "label": "Municipal",
    },
    {
        "name": "Ministry of Health Zanzibar",
        "description": "Receives and routes official letters for health services.",
        "location": "Mnazi Mmoja",
        "prefix": "health",
        "label": "Health",
    },
]

DEPARTMENTS = [
    ("Finance", "Payments, invoices, and votes"),
    ("Administration", "Registry and general correspondence"),
]

# role, email local part, password, full name, department name or None
PEOPLE = [
    (UserRole.org_admin, "admin", "Admin@123", "Office Admin", None),
    (UserRole.org_head, "head", "Head@123", "Office Head", None),
    (UserRole.registrar, "registry", "Registrar@123", "Office Registrar", None),
    (UserRole.department_head, "finance.head", "Dept@123", "Finance Head", "Finance"),
    (UserRole.officer, "finance", "Officer@123", "Finance Officer", "Finance"),
    (UserRole.auditor, "auditor", "Auditor@123", "Office Auditor", None),
]


def main():
    db = SessionLocal()
    now = datetime.now(timezone.utc)
    try:
        for office in OFFICES:
            institution = db.query(Institution).filter(Institution.name == office["name"]).first()
            if institution is None:
                institution = Institution(
                    name=office["name"],
                    description=office["description"],
                    location=office["location"],
                    address=office["location"],
                    status="approved",
                    is_platform=False,
                    reviewed_at=now,
                )
                db.add(institution)
                db.flush()
            else:
                institution.status = "approved"
                institution.is_platform = False
                institution.description = office["description"]
                institution.location = office["location"]
                institution.reviewed_at = institution.reviewed_at or now

            departments = {}
            for name, description in DEPARTMENTS:
                row = (
                    db.query(Department)
                    .filter(Department.institution_id == institution.id, Department.name == name)
                    .first()
                )
                if row is None:
                    row = Department(institution_id=institution.id, name=name, description=description)
                    db.add(row)
                    db.flush()
                departments[name] = row

            for role, local, password, title, department_name in PEOPLE:
                email = f"{office['prefix']}.{local}@demo.test"
                person = db.query(User).filter(User.email == email).first()
                department_id = departments[department_name].id if department_name else None
                full_name = f"{office['label']} {title}"
                if person is None:
                    person = User(
                        institution_id=institution.id,
                        department_id=department_id,
                        full_name=full_name,
                        email=email,
                        password_hash=hash_password(password),
                        role=role,
                        is_active=True,
                    )
                    db.add(person)
                else:
                    person.institution_id = institution.id
                    person.department_id = department_id
                    person.full_name = full_name
                    person.password_hash = hash_password(password)
                    person.role = role
                    person.is_active = True
        db.commit()
    finally:
        db.close()

    print("Demonstration offices are ready.")
    print()
    for office in OFFICES:
        print(office["name"])
        for role, local, password, _title, department_name in PEOPLE:
            where = f" ({department_name})" if department_name else ""
            print(f"  {role.value:16} {office['prefix']}.{local}@demo.test  {password}{where}")
        print()


if __name__ == "__main__":
    main()
