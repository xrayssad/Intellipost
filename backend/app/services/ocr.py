import os
import re
import subprocess
import numpy as np
from PIL import Image
from pdf2image import convert_from_path

_engine = None


def _get_engine():
    """RapidOCR — nyepesi, ONNX-based, hakuna PyTorch."""
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR
        _engine = RapidOCR()
    return _engine


def _clean_ocr_text(text: str) -> str:
    """
    Safisha OCR output:
    - Ongeza nafasi baada ya colon: "Subject:Budget" -> "Subject: Budget"
    - Rekebisha 'o' kati ya tarakimu -> 0 (bila kuweka nafasi)
    - Rekebisha maneno yaliyounganishwa kwa maneno ya kawaida
    """
    if not text:
        return text

    # 1. Colon bila nafasi
    text = re.sub(r"([a-zA-Z]):([a-zA-Z])", r"\1: \2", text)

    # 2. 'o'/'O' kati ya tarakimu -> 0
    text = re.sub(r"(?<=\d)[oO](?=[\d,])", "0", text)

    # 3. Maneno ya kawaida yaliyounganishwa
    replacements = [
        ("Ministryof", "Ministry of "),
        ("MinistryOf", "Ministry of "),
        ("ofFinance", "of Finance"),
        ("ofFinance", "of Finance"),
        ("Werequest", "We request"),
        ("Werequest", "We request"),
        ("forQ1", "for Q1"),
        ("forsupplies", "for supplies"),
        ("forSupplies", "for supplies"),
        ("Thisis", "This is"),
        ("andneeds", "and needs"),
        ("SubjectBudget", "Subject: Budget"),
        ("Subjectapproval", "Subject: approval"),
        ("FromMinistry", "From: Ministry"),
        ("Budgetapproval", "Budget approval"),
        ("approvalfor", "approval for"),
    ]
    for old, new in replacements:
        text = text.replace(old, new)

    # 4. CamelCase: "Budgetapproval" -> "Budget approval" (herufi ndogo + kubwa)
    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)

    # 5. Ondoa nafasi nyingi mfululizo
    text = re.sub(r" {2,}", " ", text)

    return text


def extract_text_from_image(image_path: str) -> str:
    """Toa text kutoka picha kwa RapidOCR."""
    try:
        engine = _get_engine()
        result, _ = engine(image_path)
        if not result:
            return ""
        raw = "\n".join([line[1] for line in result]).strip()
        return _clean_ocr_text(raw)
    except Exception as e:
        print(f"OCR Error (image): {e}")
        return ""


def _embedded_pdf_text(pdf_path: str) -> str:
    """Read a PDF that already contains text. Scans return almost nothing."""
    try:
        result = subprocess.run(
            ["pdftotext", "-layout", pdf_path, "-"],
            capture_output=True,
            timeout=20,
            check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        return ""
    if result.returncode != 0:
        return ""
    return result.stdout.decode("utf-8", errors="replace").strip()


def extract_text_from_pdf(pdf_path: str) -> str:
    """Use the PDF's own text when it has one. Scan pages are read with OCR."""
    embedded = _embedded_pdf_text(pdf_path)
    if sum(ch.isalpha() for ch in embedded) >= 40:
        return _clean_ocr_text(embedded)
    try:
        pages = convert_from_path(pdf_path, dpi=150)
        engine = _get_engine()
        texts = []
        for i, page in enumerate(pages):
            try:
                img_array = np.array(page)
                result, _ = engine(img_array)
                if result:
                    raw = "\n".join([line[1] for line in result])
                    t = _clean_ocr_text(raw)
                    if t.strip():
                        texts.append(f"--- Page {i + 1} ---\n{t.strip()}")
            except Exception as e:
                print(f"OCR Error (page {i + 1}): {e}")
        return "\n\n".join(texts).strip() or "[No text extracted from PDF]"
    except Exception as e:
        print(f"PDF OCR Error: {e}")
        return f"[PDF OCR failed: {e}]"


def quick_text(file_path: str) -> str:
    """Text that can be read without scanning the page. Empty for images and scans."""
    ext = os.path.splitext(file_path)[1].lower()
    if ext != ".pdf":
        return ""
    embedded = _embedded_pdf_text(file_path)
    if sum(ch.isalpha() for ch in embedded) < 40:
        return ""
    return _clean_ocr_text(embedded)


def extract_text(file_path: str) -> str:
    ext = os.path.splitext(file_path)[1].lower()
    if ext in [".jpg", ".jpeg", ".png", ".tiff", ".bmp"]:
        return extract_text_from_image(file_path)
    if ext == ".pdf":
        return extract_text_from_pdf(file_path)
    return ""
