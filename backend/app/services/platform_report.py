"""Platform-level picture: who joined, who is waiting, and where the network sits.

Letter text and office activity stay inside each organization.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.institution import Institution


def _as_utc(value):
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _median(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    mid = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[mid]
    return (ordered[mid - 1] + ordered[mid]) / 2


def _month_key(value: datetime) -> str:
    stamp = _as_utc(value)
    return stamp.strftime("%Y-%m")


def build_platform_report(db: Session) -> dict:
    now = datetime.now(timezone.utc)
    rows = (
        db.query(Institution)
        .filter(Institution.is_platform.is_(False))
        .all()
    )
    counts = {"registered": len(rows), "approved": 0, "pending": 0, "rejected": 0, "deleted": 0}
    for row in rows:
        status = row.status or "approved"
        if status not in counts:
            counts["registered"] += 0
        else:
            counts[status] += 1

    accepted = counts["approved"] + counts["deleted"]
    decided = accepted + counts["rejected"]
    approval_rate = round(accepted / decided * 100) if decided else None

    decision_hours = []
    for row in rows:
        if row.status not in ("approved", "rejected", "deleted"):
            continue
        started = _as_utc(row.created_at)
        decided_at = _as_utc(row.reviewed_at)
        if started and decided_at and decided_at >= started:
            decision_hours.append((decided_at - started).total_seconds() / 3600)
    median_hours = _median(decision_hours)

    recent_start = now - timedelta(days=30)
    previous_start = now - timedelta(days=60)
    last_30 = 0
    previous_30 = 0
    for row in rows:
        created = _as_utc(row.created_at)
        if created is None:
            continue
        if created >= recent_start:
            last_30 += 1
        elif created >= previous_start:
            previous_30 += 1
    if previous_30:
        change_percent = round((last_30 - previous_30) / previous_30 * 100)
    elif last_30:
        change_percent = 100
    else:
        change_percent = 0

    locations: dict[str, dict[str, int]] = {}
    for row in rows:
        if row.status not in ("approved", "pending"):
            continue
        place = (row.location or row.address or "Not stated").strip() or "Not stated"
        bucket = locations.setdefault(place, {"location": place, "approved": 0, "pending": 0})
        bucket[row.status] += 1
    by_location = sorted(locations.values(), key=lambda item: item["approved"] + item["pending"], reverse=True)

    pending_rows = [row for row in rows if row.status == "pending" and row.created_at]
    oldest = min(pending_rows, key=lambda row: _as_utc(row.created_at)) if pending_rows else None
    oldest_pending = None
    if oldest:
        waiting_days = max(0, int((now - _as_utc(oldest.created_at)).total_seconds() // 86400))
        oldest_pending = {
            "id": oldest.id,
            "name": oldest.name,
            "location": oldest.location or oldest.address,
            "waiting_days": waiting_days,
        }

    months = []
    cursor = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
    for _ in range(5):
        month = cursor.month - 1 or 12
        year = cursor.year - 1 if cursor.month == 1 else cursor.year
        cursor = datetime(year, month, 1, tzinfo=timezone.utc)
    cursor_months = []
    point = cursor
    for _ in range(6):
        cursor_months.append(point.strftime("%Y-%m"))
        month = point.month + 1
        year = point.year + (1 if month == 13 else 0)
        point = datetime(year if month < 13 else year, 1 if month == 13 else month, 1, tzinfo=timezone.utc)
    monthly_map = {key: {"month": key, "registered": 0, "approved": 0} for key in cursor_months}
    for row in rows:
        if row.created_at:
            key = _month_key(row.created_at)
            if key in monthly_map:
                monthly_map[key]["registered"] += 1
        if row.reviewed_at and row.status in ("approved", "deleted"):
            key = _month_key(row.reviewed_at)
            if key in monthly_map:
                monthly_map[key]["approved"] += 1
    months = [monthly_map[key] for key in cursor_months]

    live = counts["approved"]
    if live == 0 and counts["pending"] == 0:
        headline = "No organization has joined yet. The network starts when the first request is approved."
    elif counts["pending"]:
        headline = (
            f"{live} organizations can use IntelliPost. {counts['pending']} "
            f"{'request is' if counts['pending'] == 1 else 'requests are'} waiting. "
            "Approving one adds an office without opening its letters."
        )
    else:
        headline = (
            f"{live} organizations are live. IntelliPost's value is the size of that network, "
            "not the letters inside each office."
        )

    if change_percent > 0 and last_30:
        growth_sentence = f"{last_30} organizations registered in the last 30 days, {change_percent}% more than the 30 days before."
    elif change_percent < 0:
        growth_sentence = f"{last_30} organizations registered in the last 30 days, {abs(change_percent)}% fewer than the 30 days before."
    elif last_30:
        growth_sentence = f"{last_30} organizations registered in the last 30 days, the same pace as the 30 days before."
    else:
        growth_sentence = "No organization registered in the last 30 days."

    if oldest_pending:
        wait = oldest_pending["waiting_days"]
        wait_label = "today" if wait == 0 else f"for {wait} day" if wait == 1 else f"for {wait} days"
        waiting_sentence = f"{oldest_pending['name']} has been waiting {wait_label}. A decision keeps a new office from stalling."
    else:
        waiting_sentence = "Nothing is waiting. New offices can sign in as soon as they register only after you approve them."

    if approval_rate is None:
        decision_sentence = "No request has been decided yet."
    else:
        hours = f" A typical decision takes about {round(median_hours)} hours." if median_hours is not None else ""
        decision_sentence = f"{approval_rate}% of decided requests were accepted.{hours}"

    if by_location:
        lead = by_location[0]
        coverage_sentence = (
            f"Live and waiting offices are in {len(by_location)} "
            f"{'place' if len(by_location) == 1 else 'places'}. "
            f"The largest cluster is {lead['location']} ({lead['approved']} live, {lead['pending']} waiting)."
        )
    else:
        coverage_sentence = "No live location yet. Coverage appears after the first approval."

    removed_sentence = (
        f"{counts['deleted']} organizations were removed from the platform. "
        "Their letters stay in their own records and are not shown here."
        if counts["deleted"]
        else "No organization has been removed."
    )

    return {
        "counts": counts,
        "approval_rate": approval_rate,
        "median_decision_hours": round(median_hours, 1) if median_hours is not None else None,
        "growth": {
            "last_30_days": last_30,
            "previous_30_days": previous_30,
            "change_percent": change_percent,
        },
        "by_location": by_location[:8],
        "oldest_pending": oldest_pending,
        "monthly": months,
        "headline": headline,
        "brief": [
            {"key": "network", "title": "Live network", "sentence": f"{live} approved organizations can sign in and run their own offices."},
            {"key": "waiting", "title": "Waiting", "sentence": waiting_sentence},
            {"key": "decisions", "title": "Decisions", "sentence": decision_sentence},
            {"key": "growth", "title": "Growth", "sentence": growth_sentence},
            {"key": "coverage", "title": "Coverage", "sentence": coverage_sentence},
            {"key": "removed", "title": "Removed", "sentence": removed_sentence},
        ],
    }
