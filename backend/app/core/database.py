from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool
from app.core.config import settings


def _database_url(url: str) -> str:
    """Accept Supabase URIs. The pooler host is the one Render can reach."""
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if "sslmode=" not in url and ("supabase.co" in url or "pooler.supabase.com" in url):
        url += ("&" if "?" in url else "?") + "sslmode=require"
    return url


_url = _database_url(settings.DATABASE_URL)
_engine_kwargs = {"pool_pre_ping": True}
# Port 6543 is Supabase transaction mode: do not hold a SQLAlchemy pool open.
if ":6543" in _url:
    _engine_kwargs["poolclass"] = NullPool
else:
    _engine_kwargs["pool_size"] = 5
    _engine_kwargs["max_overflow"] = 2

engine = create_engine(_url, **_engine_kwargs)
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
    if "classification_purpose" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN classification_purpose TEXT")
    if "classification_evidence" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN classification_evidence TEXT")
    if "alternative_department_id" not in present:
        statements.append(
            "ALTER TABLE letters ADD COLUMN alternative_department_id INTEGER REFERENCES departments(id)"
        )
    if "source_institution_id" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN source_institution_id INTEGER REFERENCES institutions(id)")
    if "is_confidential" not in present:
        statements.append("ALTER TABLE letters ADD COLUMN is_confidential BOOLEAN NOT NULL DEFAULT FALSE")
    if statements:
        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))
    _ensure_organization_columns()
    _ensure_role_labels()


def _ensure_organization_columns():
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "institutions" not in inspector.get_table_names():
        return
    present = {column["name"] for column in inspector.get_columns("institutions")}
    user_columns = {column["name"] for column in inspector.get_columns("users")} if "users" in inspector.get_table_names() else set()
    statements = []
    if "description" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN description TEXT")
    if "location" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN location VARCHAR(255)")
    if "status" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'approved'")
    if "review_note" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN review_note TEXT")
    if "reviewed_at" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN reviewed_at TIMESTAMPTZ")
    if "deleted_at" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN deleted_at TIMESTAMPTZ")
    if "is_platform" not in present:
        statements.append("ALTER TABLE institutions ADD COLUMN is_platform BOOLEAN NOT NULL DEFAULT FALSE")
    if "is_active" not in user_columns and "users" in inspector.get_table_names():
        statements.append("ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE")
    if statements:
        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))
    with engine.begin() as connection:
        connection.execute(
            text(
                "UPDATE institutions SET is_platform = TRUE "
                "WHERE id IN (SELECT institution_id FROM users WHERE role = 'super_admin')"
            )
        )
        connection.execute(
            text(
                "UPDATE institutions SET location = address "
                "WHERE location IS NULL AND address IS NOT NULL AND is_platform = FALSE"
            )
        )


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
