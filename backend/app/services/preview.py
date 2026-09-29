"""Page images of the original letter, so the file can be read in the browser."""

import os

from fastapi import HTTPException
from pdf2image import convert_from_path
from PIL import Image

from app.core.config import settings
from app.models.letter import Letter

_IMAGE = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".gif", ".webp"}


def _folder() -> str:
    folder = os.path.join(os.path.realpath(settings.UPLOAD_DIR), "previews")
    os.makedirs(folder, exist_ok=True)
    return folder


def _safe_ref(letter: Letter) -> str:
    ref = letter.reference_number or f"letter-{letter.id}"
    return "".join(ch for ch in ref if ch.isalnum() or ch in "-_")


def page_count(letter: Letter, source: str) -> int:
    folder = _folder()
    ref = _safe_ref(letter)
    existing = 0
    while os.path.isfile(os.path.join(folder, f"{ref}-{existing + 1}.jpg")):
        existing += 1
    if existing:
        return existing
    _render(letter, source, folder, ref)
    count = 0
    while os.path.isfile(os.path.join(folder, f"{ref}-{count + 1}.jpg")):
        count += 1
    if count < 1:
        raise HTTPException(404, "The letter file could not be opened")
    return count


def page_file(letter: Letter, source: str, page: int) -> str:
    if page < 1:
        raise HTTPException(404, "Page not found")
    folder = _folder()
    ref = _safe_ref(letter)
    target = os.path.join(folder, f"{ref}-{page}.jpg")
    if not os.path.isfile(target):
        _render(letter, source, folder, ref)
    target = os.path.realpath(target)
    if os.path.commonpath([folder, target]) != folder or not os.path.isfile(target):
        raise HTTPException(404, "Page not found")
    return target


def _render(letter: Letter, source: str, folder: str, ref: str) -> None:
    ext = os.path.splitext(source)[1].lower()
    if ext == ".pdf":
        images = convert_from_path(source, dpi=110)
        for index, image in enumerate(images, start=1):
            image.convert("RGB").save(os.path.join(folder, f"{ref}-{index}.jpg"), "JPEG", quality=75)
        return
    if ext in _IMAGE:
        with Image.open(source) as image:
            image.convert("RGB").save(os.path.join(folder, f"{ref}-1.jpg"), "JPEG", quality=80)
        return
    raise HTTPException(404, "The letter file could not be opened")
