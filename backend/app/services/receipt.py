"""One-page counter receipt. Reference, office, and times only."""

import io
from datetime import datetime, timedelta, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from xml.sax.saxutils import escape

pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DejaVuBold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

INK = colors.HexColor("#1F2937")
MUTED = colors.HexColor("#6B7280")
DARK = colors.HexColor("#206244")
LINE = colors.HexColor("#E5E7EB")
EAT = timezone(timedelta(hours=3))


def _when(value) -> str:
    if value is None:
        return "Not set yet. The registry sets it when the letter is routed."
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    local = value.astimezone(EAT)
    return local.strftime("%d %b %Y, %H:%M") + " EAT"


def build_receipt(reference: str, office: str, received, due) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"{reference} receipt",
    )
    label = ParagraphStyle("label", fontName="DejaVu", fontSize=8, textColor=MUTED, leading=11)
    value = ParagraphStyle("value", fontName="DejaVuBold", fontSize=12, textColor=INK, leading=16)
    body = ParagraphStyle("body", fontName="DejaVu", fontSize=9, textColor=INK, leading=13)
    rows = []
    for name, text in (
        ("Reference", reference or "—"),
        ("Office", office or "Receiving office"),
        ("Received", _when(received)),
        ("Reply due", _when(due)),
    ):
        rows.append([
            Paragraph(escape(name), label),
            Paragraph(escape(text), value),
        ])
    table = Table(rows, colWidths=[32 * mm, 130 * mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("LINEBELOW", (0, 0), (-1, -2), 0.3, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story = [
        Paragraph("IntelliPost", ParagraphStyle("kicker", fontName="DejaVu", fontSize=8, textColor=DARK)),
        Spacer(1, 4),
        Paragraph("Counter receipt", ParagraphStyle("title", fontName="DejaVuBold", fontSize=16, textColor=INK, leading=20)),
        Spacer(1, 8),
        Paragraph("Give this page to the person who handed in the letter. It does not contain the letter text.", body),
        Spacer(1, 10),
        table,
    ]
    doc.build(story)
    return buffer.getvalue()
