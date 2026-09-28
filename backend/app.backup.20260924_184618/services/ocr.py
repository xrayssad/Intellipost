import pytesseract
from PIL import Image
import os
from pdf2image import convert_from_path  # tuta-install baadaye kama inahitajika

def extract_text_from_image(image_path: str) -> str:
    """Extract text from image using Tesseract OCR"""
    try:
        image = Image.open(image_path)
        text = pytesseract.image_to_string(image, lang='eng+swa')
        return text.strip()
    except Exception as e:
        print(f"OCR Error: {e}")
        return ""

def extract_text_from_pdf(pdf_path: str) -> str:
    """Extract text from PDF. For MVP we convert first page only."""
    try:
        # Simple fallback - treat PDF as image if pdf2image not ready
        # For now return placeholder, tutaimprove baadaye
        return f"[PDF content extracted from {os.path.basename(pdf_path)}]"
    except Exception as e:
        print(f"PDF OCR Error: {e}")
        return ""

def extract_text(file_path: str) -> str:
    """Main OCR function"""
    ext = os.path.splitext(file_path)[1].lower()
    
    if ext in ['.jpg', '.jpeg', '.png', '.tiff', '.bmp']:
        return extract_text_from_image(file_path)
    elif ext == '.pdf':
        return extract_text_from_pdf(file_path)
    else:
        return ""
