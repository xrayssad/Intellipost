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

# Collection routes are registered with a trailing slash. Rewriting here
# avoids a 307 to the internal host, which drops the Authorization header.
_COLLECTION_PATHS = {
    "/api/v1/letters",
    "/api/v1/audit",
    "/api/v1/notifications",
}


class KeepCollectionSlash:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("path") in _COLLECTION_PATHS:
            scope = dict(scope)
            scope["path"] = scope["path"] + "/"
            raw = scope.get("raw_path")
            if isinstance(raw, (bytes, bytearray)):
                scope["raw_path"] = bytes(raw) + b"/"
        await self.app(scope, receive, send)


Base.metadata.create_all(bind=engine)
ensure_letter_columns()

app = FastAPI(title="IntelliPost API", version="1.0.0", redirect_slashes=False)
app.add_middleware(KeepCollectionSlash)
# The browser calls this API from the Vercel site with an Authorization header.
# A wildcard origin cannot be combined with credentialed cookies.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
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
