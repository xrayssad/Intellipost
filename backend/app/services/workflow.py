"""Ordered approval chain for a letter, copied from the organization's path."""

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.approval import ApprovalTemplateStep, LetterApproval
from app.models.department import Department
from app.models.institution import Institution
from app.models.letter import Letter, LetterStatus
from app.models.user import User, UserRole
from app.services.confidential import can_read_body
from app.services.notification_service import notify


class WorkflowError(Exception):
    pass


def _iso(value):
    if not value:
        return None
    return value.isoformat()


def _name(db: Session, user_id: int | None) -> str:
    if not user_id:
        return "Unassigned"
    person = db.query(User).filter(User.id == user_id).first()
    return person.full_name if person else "Unassigned"


def _dept(db: Session, dept_id: int | None) -> str | None:
    if not dept_id:
        return None
    row = db.query(Department).filter(Department.id == dept_id).first()
    return row.name if row else None


def _org(db: Session, inst_id: int | None) -> str | None:
    if not inst_id:
        return None
    row = db.query(Institution).filter(Institution.id == inst_id).first()
    return row.name if row else None


def _steps(db: Session, letter_id: int) -> list[LetterApproval]:
    return (
        db.query(LetterApproval)
        .filter(LetterApproval.letter_id == letter_id)
        .order_by(LetterApproval.step_order, LetterApproval.id)
        .all()
    )


def current_stage(db: Session, letter: Letter) -> str:
    rows = _steps(db, letter.id)
    pending = next((row for row in rows if row.status == "pending"), None)
    if pending:
        return f"With {_name(db, pending.assignee_id)} · {pending.title}"
    if any(row.status == "rejected" for row in rows):
        return "Returned for correction"
    status = letter.status.value if letter.status else ""
    if status in ("actioned", "closed"):
        return "Completed"
    if letter.confirmed_department_id:
        department = _dept(db, letter.confirmed_department_id) or "a department"
        if not rows:
            return f"Routed to {department} · approval path not set"
        return f"Routed to {department}"
    if letter.suggested_department_id or letter.classification_engine:
        return "Waiting for human review"
    return "Received · waiting to be read"


def start_approval(db: Session, letter: Letter) -> None:
    """Copy the organization path onto a routed letter. First person becomes current."""
    if _steps(db, letter.id):
        return
    template = (
        db.query(ApprovalTemplateStep)
        .filter(ApprovalTemplateStep.institution_id == letter.institution_id)
        .order_by(ApprovalTemplateStep.step_order, ApprovalTemplateStep.id)
        .all()
    )
    planned: list[tuple[int, str]] = [(step.assignee_id, step.title) for step in template]
    if not planned and letter.confirmed_department_id:
        head = (
            db.query(User)
            .filter(
                User.department_id == letter.confirmed_department_id,
                User.role == UserRole.department_head,
            )
            .first()
        )
        if head:
            planned = [(head.id, "Department head review")]
    if not planned:
        heads = (
            db.query(User)
            .filter(User.institution_id == letter.institution_id, User.role == UserRole.org_head)
            .all()
        )
        for head in heads:
            notify(
                db,
                head.id,
                "Approval path needed",
                f"{letter.reference_number} is routed and has no approvers yet.",
                letter_id=letter.id,
                link=f"/letters/{letter.id}",
            )
        return
    for index, (assignee_id, title) in enumerate(planned):
        db.add(
            LetterApproval(
                letter_id=letter.id,
                step_order=index + 1,
                assignee_id=assignee_id,
                title=(title or "Approval").strip()[:120],
                status="pending" if index == 0 else "waiting",
            )
        )
    letter.status = LetterStatus.in_review
    first_id = planned[0][0]
    notify(
        db,
        first_id,
        "Letter waiting for your approval",
        f"{letter.reference_number} is with you.",
        letter_id=letter.id,
        link=f"/letters/{letter.id}",
    )
    if letter.uploaded_by and letter.uploaded_by != first_id:
        notify(
            db,
            letter.uploaded_by,
            f"Letter {letter.reference_number} is in approval",
            f"Now with {_name(db, first_id)}.",
            letter_id=letter.id,
            link=f"/letters/{letter.id}",
        )


def replace_approvals(db: Session, letter: Letter, steps: list[dict]) -> None:
    rows = _steps(db, letter.id)
    if any(row.status in ("approved", "rejected") for row in rows):
        raise WorkflowError("This approval path has already started")
    if not steps:
        raise WorkflowError("Add at least one approver")
    for row in rows:
        db.delete(row)
    db.flush()
    for index, step in enumerate(steps):
        assignee = db.query(User).filter(User.id == step["assignee_id"]).first()
        if not assignee or assignee.institution_id != letter.institution_id:
            raise WorkflowError("Each approver must belong to the receiving organization")
        if assignee.role == UserRole.auditor:
            raise WorkflowError("An auditor cannot sit on the approval path")
        db.add(
            LetterApproval(
                letter_id=letter.id,
                step_order=index + 1,
                assignee_id=assignee.id,
                title=(step.get("title") or "Approval").strip()[:120],
                status="pending" if index == 0 else "waiting",
            )
        )
    letter.status = LetterStatus.in_review
    first = steps[0]
    notify(
        db,
        first["assignee_id"],
        "Letter waiting for your approval",
        f"{letter.reference_number} is with you.",
        letter_id=letter.id,
        link=f"/letters/{letter.id}",
    )


def decide_step(db: Session, letter: Letter, step: LetterApproval, user: User, decision: str, comment: str | None) -> None:
    if step.letter_id != letter.id:
        raise WorkflowError("This step does not belong to the letter")
    if step.status != "pending":
        raise WorkflowError("This step is not the current approval")
    role = user.role.value if hasattr(user.role, "value") else str(user.role)
    allowed = step.assignee_id == user.id or role == "super_admin" or (
        role == "org_head" and user.institution_id == letter.institution_id
    )
    if not allowed:
        raise WorkflowError("Only the assigned person can act on this step")
    note = (comment or "").strip()
    step.comment = note or None
    step.decided_at = datetime.now(timezone.utc)
    actor = user.full_name
    if decision == "rejected":
        if not note:
            raise WorkflowError("Write why the letter is being returned")
        step.status = "rejected"
        letter.status = LetterStatus.pending_review
        letter.rejection_reason = note
        if letter.uploaded_by:
            notify(
                db,
                letter.uploaded_by,
                f"Letter {letter.reference_number} was returned",
                f"{actor} returned it: {note}",
                letter_id=letter.id,
                link=f"/letters/{letter.id}",
            )
        return
    if decision != "approved":
        raise WorkflowError("Choose approve or reject")
    step.status = "approved"
    nxt = next((row for row in _steps(db, letter.id) if row.status == "waiting"), None)
    if nxt:
        nxt.status = "pending"
        notify(
            db,
            nxt.assignee_id,
            "Letter waiting for your approval",
            f"{letter.reference_number} was approved by {actor} and is now with you.",
            letter_id=letter.id,
            link=f"/letters/{letter.id}",
        )
        if letter.uploaded_by:
            notify(
                db,
                letter.uploaded_by,
                f"Letter {letter.reference_number} moved forward",
                f"Approved by {actor}. Now with {_name(db, nxt.assignee_id)}.",
                letter_id=letter.id,
                link=f"/letters/{letter.id}",
            )
        return
    letter.status = LetterStatus.actioned
    if letter.uploaded_by:
        notify(
            db,
            letter.uploaded_by,
            f"Letter {letter.reference_number} is complete",
            f"The last approval was given by {actor}.",
            letter_id=letter.id,
            link=f"/letters/{letter.id}",
        )


def build_track(db: Session, letter: Letter, user: User) -> dict:
    rows = _steps(db, letter.id)
    classified = bool(letter.classification_engine or letter.suggested_department_id or letter.subject)
    routed = bool(letter.confirmed_department_id)
    status = letter.status.value if letter.status else ""
    finished = status in ("actioned", "closed")
    pending = next((row for row in rows if row.status == "pending"), None)
    rejected = any(row.status == "rejected" for row in rows)

    steps = [
        {
            "key": "lodged",
            "label": "Lodged",
            "detail": _org(db, letter.source_institution_id) or letter.sender_name or "Sender",
            "state": "done",
            "at": _iso(letter.created_at),
        },
        {
            "key": "received",
            "label": "Received",
            "detail": _org(db, letter.institution_id) or "Receiving office",
            "state": "done",
            "at": _iso(letter.created_at),
        },
        {
            "key": "classified",
            "label": "Classified",
            "detail": _dept(db, letter.suggested_department_id)
            or ("Purpose recorded" if classified else "Sent straight to the department" if routed else "Waiting to be read"),
            "state": "done" if classified or routed or finished else "current",
            "at": None,
        },
        {
            "key": "routed",
            "label": "Routed",
            "detail": _dept(db, letter.confirmed_department_id) or "Department not confirmed",
            "state": "done" if routed else ("current" if classified else "upcoming"),
            "at": _iso(letter.routed_at) if routed else None,
        },
    ]
    if routed and not rows and not finished:
        steps.append(
            {
                "key": "awaiting-path",
                "label": "Approval path",
                "detail": "Head of organization assigns the approvers",
                "state": "current",
                "at": None,
            }
        )
    for row in rows:
        if row.status == "approved":
            state = "done"
        elif row.status == "rejected":
            state = "rejected"
        elif row.status == "pending":
            state = "current"
        else:
            state = "upcoming"
        detail = _name(db, row.assignee_id)
        if row.comment:
            detail = f"{detail} · {row.comment}"
        steps.append(
            {
                "key": f"approval-{row.id}",
                "label": row.title,
                "detail": detail,
                "state": state,
                "at": _iso(row.decided_at),
            }
        )
    steps.append(
        {
            "key": "completed",
            "label": "Completed",
            "detail": "Action recorded" if finished else "Waiting for the last approval",
            "state": "done" if finished else "upcoming",
            "at": _iso(letter.closed_at) if finished else None,
        }
    )
    if rejected:
        for step in steps:
            if step["key"] in ("classified", "routed", "awaiting-path") and step["state"] == "current":
                step["state"] = "done"

    readable = can_read_body(db, user, letter)
    if not readable:
        lodged = steps[0]
        lodged["detail"] = _org(db, letter.source_institution_id) or "Sender"
        for step in steps:
            if step["key"].startswith("approval-"):
                row = next((item for item in rows if step["key"] == f"approval-{item.id}"), None)
                if row:
                    step["detail"] = _name(db, row.assignee_id)

    role = user.role.value if hasattr(user.role, "value") else str(user.role)
    same_office = role == "super_admin" or user.institution_id == letter.institution_id
    can_decide = bool(pending and same_office and (
        pending.assignee_id == user.id or role in ("org_head", "super_admin")
    ))
    started = any(row.status in ("approved", "rejected") for row in rows)
    can_assign = bool(same_office and role in ("org_head", "super_admin") and routed and not finished and not started)

    return {
        "current_label": current_stage(db, letter),
        "can_decide": can_decide,
        "can_assign": can_assign,
        "pending_step_id": pending.id if pending and can_decide else None,
        "steps": steps,
    }
