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
    if not statements:
        return
    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))
