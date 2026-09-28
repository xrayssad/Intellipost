"""One-page office report: a decision, the findings, and the evidence behind them."""

import io
from datetime import datetime, timedelta, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DejaVuBold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

PINE = colors.HexColor("#36A372")
DARK = colors.HexColor("#206244")
STONE = colors.HexColor("#F0EBE9")
MINT = colors.HexColor("#E8F6EF")
INK = colors.HexColor("#1F2937")
MUTED = colors.HexColor("#6B7280")
LINE = colors.HexColor("#E5E7EB")

_ROLE = {
    "super_admin": "Platform admin",
    "org_admin": "Organization admin",
    "org_head": "Head of the organization",
    "registrar": "Registrar",
    "department_head": "Department head",
    "officer": "Officer",
    "auditor": "Auditor",
}

_STATUS = {
    "uploaded": "Received, not read",
    "ocr_processing": "Text being read",
    "pending_review": "Waiting for a department",
    "routed": "With a department",
    "in_review": "On an approval path",
    "actioned": "Decision recorded",
    "closed": "Closed",
}


def _eat_now() -> datetime:
    return datetime.now(timezone(timedelta(hours=3)))


def _styles():
    return {
        "kicker": ParagraphStyle(
            "kicker", fontName="DejaVu", fontSize=8, textColor=DARK, tracking=0.6, spaceAfter=2,
        ),
        "title": ParagraphStyle(
            "title", fontName="DejaVuBold", fontSize=16, textColor=INK, leading=20, spaceAfter=4,
        ),
        "meta": ParagraphStyle(
            "meta", fontName="DejaVu", fontSize=9, textColor=MUTED, leading=13, spaceAfter=8,
        ),
        "h": ParagraphStyle(
            "h", fontName="DejaVuBold", fontSize=11, textColor=DARK, spaceBefore=10, spaceAfter=4,
        ),
        "body": ParagraphStyle(
            "body", fontName="DejaVu", fontSize=9.5, textColor=INK, leading=14, alignment=TA_LEFT,
        ),
        "finding": ParagraphStyle(
            "finding", fontName="DejaVu", fontSize=9.5, textColor=INK, leading=13, leftIndent=0,
        ),
        "cell": ParagraphStyle(
            "cell", fontName="DejaVu", fontSize=8, textColor=INK, leading=11,
        ),
        "cellhead": ParagraphStyle(
            "cellhead", fontName="DejaVuBold", fontSize=8, textColor=DARK, leading=11,
        ),
    }


def _readable(text: str) -> str:
    """Break a long OCR token so a subject line can wrap on the page."""
    def piece(word: str) -> str:
        if len(word) <= 36:
            return word
        return " ".join(word[i:i + 36] for i in range(0, len(word), 36))

    return " ".join(piece(word) for word in (text or "").split())


def _decision(brief: list, summary: dict, departments: list) -> str:
    by_key = {item["key"]: item["sentence"] for item in brief}
    total = summary.get("total") or 0
    backlog = summary.get("backlog") or 0
    if backlog == 0:
        open_line = "none are still open"
    elif backlog == 1:
        open_line = "1 is still open"
    else:
        open_line = f"{backlog} are still open"
    opening = f"This office has {total} letter{'s' if total != 1 else ''}, and {open_line}. "
    sla = by_key.get("sla", "")
    again = by_key.get("again", "")
    repeat = by_key.get("repeat", "")
    override = by_key.get("override", "")
    others = by_key.get("others", "")
    named = [
        row for row in departments
        if row.get("open")
        and row.get("dominant_kind") not in (None, "other")
        and row.get("department") != "Not yet routed"
    ]
    named.sort(key=lambda row: row.get("open") or 0, reverse=True)
    if sla and not sla.startswith("No open letter"):
        action = "Deal with the deadline first. " + sla
    elif again and not again.startswith("No sender"):
        action = "A person has written again because the first letter is unfinished. " + again
    elif named and (not repeat or "no clear category" in repeat):
        top = named[0]
        count = top.get("open") or 0
        action = (
            f"{top.get('department')} still has {count} open letter{'s' if count != 1 else ''}. "
            f"{top.get('recommendation') or ''} "
        )
        if "no clear category" in (repeat or ""):
            action += repeat
    elif repeat and not repeat.startswith("There is no"):
        action = "Clear the repeated open request before taking new work. " + repeat
    elif "%" in override:
        action = "Staff are not keeping the suggested department. " + override
    else:
        action = others or "There is no urgent letter to move today."
    return opening + action


def _paint(canvas, doc):
    canvas.saveState()
    width, height = A4
    canvas.setFillColor(PINE)
    canvas.rect(0, height - 8 * mm, width, 8 * mm, fill=1, stroke=0)
    canvas.setFillColor(MUTED)
    canvas.setFont("DejaVu", 8)
    canvas.drawString(
        16 * mm,
        10 * mm,
        "IntelliPost  ·  A person confirms every department and every signature",
    )
    canvas.drawRightString(width - 16 * mm, 10 * mm, str(doc.page))
    canvas.restoreState()


def build_office_report(
    *,
    organization: str,
    prepared_for: str,
    role: str,
    headline: str,
    brief: list,
    summary: dict,
    departments: list,
) -> bytes:
    styles = _styles()
    story = []
    when = _eat_now().strftime("%d %B %Y, %H:%M")
    role_label = _ROLE.get(role, role.replace("_", " ").title())
    story.append(Paragraph("OFFICE REPORT", styles["kicker"]))
    story.append(Paragraph(escape(organization or "This organization"), styles["title"]))
    story.append(Paragraph(
        escape(f"Prepared for {prepared_for}, {role_label}. {when} East Africa Time. This report covers this organization only."),
        styles["meta"],
    ))
    story.append(Paragraph(escape(_readable(headline)), styles["body"]))

    story.append(Paragraph("Act on this first", styles["h"]))
    story.append(Paragraph(escape(_readable(_decision(brief, summary, departments))), styles["body"]))

    story.append(Paragraph("What the office should know", styles["h"]))
    for item in brief:
        story.append(Paragraph(
            f"<font color='#206244'><b>{escape(item['title'])}.</b></font> {escape(_readable(item['sentence']))}",
            styles["finding"],
        ))
        story.append(Spacer(1, 3))

    story.append(Paragraph("Where the letters sit", styles["h"]))
    status_rows = [[
        Paragraph("Stage", styles["cellhead"]),
        Paragraph("Letters", styles["cellhead"]),
    ]]
    by_status = summary.get("by_status") or {}
    for key, count in by_status.items():
        status_rows.append([
            Paragraph(escape(_STATUS.get(key, key.replace("_", " "))), styles["cell"]),
            Paragraph(str(count), styles["cell"]),
        ])
    if len(status_rows) == 1:
        status_rows.append([Paragraph("No letters yet", styles["cell"]), Paragraph("0", styles["cell"])])
    status_table = Table(status_rows, colWidths=[120 * mm, 40 * mm])
    status_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), MINT),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
        ("LINEBELOW", (0, 0), (-1, -2), 0.3, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(status_table)

    story.append(Paragraph("What each department should do", styles["h"]))
    active = [row for row in departments if row.get("letters")]
    dept_rows = [[
        Paragraph("Department", styles["cellhead"]),
        Paragraph("Letters", styles["cellhead"]),
        Paragraph("Open", styles["cellhead"]),
        Paragraph("Action", styles["cellhead"]),
    ]]
    if not active:
        dept_rows.append([
            Paragraph("No department has a letter yet.", styles["cell"]),
            Paragraph("—", styles["cell"]),
            Paragraph("—", styles["cell"]),
            Paragraph("Wait for the next letter.", styles["cell"]),
        ])
    for row in active:
        dept_rows.append([
            Paragraph(escape(row.get("department") or ""), styles["cell"]),
            Paragraph(str(row.get("letters") or 0), styles["cell"]),
            Paragraph(str(row.get("open") or 0), styles["cell"]),
            Paragraph(escape(row.get("recommendation") or ""), styles["cell"]),
        ])
    dept_table = Table(dept_rows, colWidths=[42 * mm, 22 * mm, 18 * mm, 78 * mm])
    dept_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), STONE),
        ("LINEBELOW", (0, 0), (-1, -2), 0.3, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    story.append(dept_table)
    story.append(Spacer(1, 8))
    story.append(Paragraph(
        "Use this sheet in a management meeting. The audit log remains the record of who acted. This report says what to do next.",
        styles["meta"],
    ))

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"IntelliPost office report — {organization}",
        author="IntelliPost",
    )
    doc.build(story, onFirstPage=_paint, onLaterPages=_paint)
    return buf.getvalue()
