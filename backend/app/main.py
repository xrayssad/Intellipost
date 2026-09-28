from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.database import engine, Base, ensure_letter_columns
from app.models import (  # noqa
    Institution,
    Department,
    User,
    Letter,
    RoutingLog,
    AuditLog,
    Notification,
    ApprovalTemplateStep,
    LetterApproval,
)
from app.routers import letters, auth, org, analytics, admin, notifications, audit, office

Base.metadata.create_all(bind=engine)
ensure_letter_columns()

app = FastAPI(title="IntelliPost API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth.router, prefix="/api/v1")
app.include_router(letters.router, prefix="/api/v1")
app.include_router(org.router, prefix="/api/v1")
app.include_router(analytics.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(audit.router, prefix="/api/v1")
app.include_router(office.router, prefix="/api/v1")

@app.get("/")
def root():
    return {"message": "IntelliPost API", "docs": "/docs"}
