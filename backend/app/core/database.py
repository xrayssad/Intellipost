from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

engine = create_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_letter_columns():
    """Add classify fields on databases created before those columns existed."""
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "letters" not in inspector.get_table_names():
        return
    present = {column["name"] for column in inspector.get_columns("letters")}
    statements = []
    if "routing_reason_sw" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN routing_reason_sw TEXT")
    if "routing_reason_en" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN routing_reason_en TEXT")
    if "classification_engine" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN classification_engine VARCHAR(32)")
    if "source_institution_id" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN source_institution_id INTEGER REFERENCES institutions(id)")
    if statements:
        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))
    _ensure_role_labels()


def _ensure_role_labels():
    """PostgreSQL enum values cannot be added inside the normal transaction."""
    from sqlalchemy import text

    labels = ("org_admin", "org_head", "department_head")
    connection = engine.connect().execution_options(isolation_level="AUTOCOMMIT")
    try:
        rows = connection.execute(
            text(
                "SELECT t.typname FROM pg_type t "
                "JOIN pg_enum e ON e.enumtypid = t.oid "
                "WHERE e.enumlabel = 'registrar'"
            )
        ).fetchall()
        for (type_name,) in rows:
            for label in labels:
                exists = connection.execute(
                    text(
                        "SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid "
                        "WHERE t.typname = :name AND e.enumlabel = :label"
                    ),
                    {"name": type_name, "label": label},
                ).first()
                if not exists:
                    connection.execute(text(f'ALTER TYPE "{type_name}" ADD VALUE \'{label}\''))
    except Exception as exc:
        print(f"role label check skipped: {type(exc).__name__}")
    finally:
        connection.close()
