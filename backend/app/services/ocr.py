import os
import re
import shutil
import subprocess
import tempfile

from PIL import Image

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


def _tesseract(image_path: str) -> str:
    """Read one image in a separate process so a failure cannot stop the API."""
    if not shutil.which("tesseract"):
        return ""
    languages = "eng+swa" if _tesseract_has("swa") else "eng"
    try:
        result = subprocess.run(
            ["tesseract", image_path, "stdout", "-l", languages, "--psm", "6"],
            capture_output=True,
            timeout=25,
            check=False,
        )
    except (subprocess.TimeoutExpired, OSError) as exc:
        print(f"OCR Error (tesseract): {type(exc).__name__}")
        return ""
    if result.returncode != 0:
        print(f"OCR Error (tesseract): {result.stderr.decode('utf-8', errors='replace')[:200]}")
        return ""
    return result.stdout.decode("utf-8", errors="replace").strip()


def _tesseract_has(language: str) -> bool:
    try:
        result = subprocess.run(
            ["tesseract", "--list-langs"],
            capture_output=True,
            timeout=10,
            check=False,
        )
    except (subprocess.TimeoutExpired, OSError):
        return False
    return language in result.stdout.decode("utf-8", errors="replace").split()


def _prepared_image(image_path: str) -> str:
    """Shrink a photo before reading it. The caller deletes the temp file."""
    with Image.open(image_path) as img:
        img = img.convert("L")
        longest = max(img.size)
        if longest > 1800:
            scale = 1800 / longest
            img = img.resize((int(img.width * scale), int(img.height * scale)), Image.Resampling.LANCZOS)
        handle = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
        img.save(handle.name, "PNG")
        handle.close()
        return handle.name


def _rapid_image(image_path: str) -> str:
    try:
        import numpy as np

        engine = _get_engine()
        result, _ = engine(image_path)
        if not result:
            return ""
        raw = "\n".join([line[1] for line in result]).strip()
        return _clean_ocr_text(raw)
    except Exception as exc:
        print(f"OCR Error (image): {type(exc).__name__}: {exc}")
        return ""


def extract_text_from_image(image_path: str) -> str:
    """Read a photo. Tesseract stays in its own process and fits the hosted machine."""
    prepared = ""
    try:
        prepared = _prepared_image(image_path)
        text = _tesseract(prepared)
        if sum(ch.isalpha() for ch in text) >= 15 or shutil.which("tesseract"):
            return _clean_ocr_text(text)
        return _rapid_image(prepared)
    except Exception as exc:
        print(f"OCR Error (image): {type(exc).__name__}: {exc}")
        return ""
    finally:
        if prepared and prepared != image_path and os.path.exists(prepared):
            os.remove(prepared)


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


def _pdf_page_count(pdf_path: str) -> int:
    try:
        result = subprocess.run(
            ["pdfinfo", pdf_path],
            capture_output=True,
            timeout=10,
            check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        return 1
    for line in result.stdout.decode("utf-8", errors="replace").splitlines():
        if line.startswith("Pages:"):
            try:
                return max(1, int(line.split()[1]))
            except (IndexError, ValueError):
                return 1
    return 1


def _render_pdf_page(pdf_path: str, page: int) -> str:
    folder = tempfile.mkdtemp(prefix="intellipost-page-")
    target = os.path.join(folder, "page")
    subprocess.run(
        ["pdftoppm", "-f", str(page), "-l", str(page), "-r", "120", "-png", "-singlefile", pdf_path, target],
        capture_output=True,
        timeout=20,
        check=False,
    )
    image = target + ".png"
    return image if os.path.exists(image) else ""


def extract_text_from_pdf(pdf_path: str) -> str:
    """Use the PDF's own text when it has one. Scan pages are read one at a time."""
    embedded = _embedded_pdf_text(pdf_path)
    if sum(ch.isalpha() for ch in embedded) >= 40:
        return _clean_ocr_text(embedded)
    texts = []
    pages = min(_pdf_page_count(pdf_path), 4)
    for page in range(1, pages + 1):
        image = ""
        try:
            image = _render_pdf_page(pdf_path, page)
            if not image:
                continue
            piece = extract_text_from_image(image)
            if piece.strip():
                texts.append(f"--- Page {page} ---\n{piece.strip()}")
        except Exception as exc:
            print(f"OCR Error (page {page}): {type(exc).__name__}: {exc}")
        finally:
            if image and os.path.exists(image):
                folder = os.path.dirname(image)
                os.remove(image)
                os.rmdir(folder)
    return "\n\n".join(texts).strip()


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
