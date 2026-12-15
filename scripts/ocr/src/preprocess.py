"""
preprocess.py
=============
Stage 0: PDF -> upright page images -> blank-page gate (subtracting printed grid mask).
Supports PyMuPDF (`pymupdf`) with automatic fallback to `pypdfium2`.
"""
from __future__ import annotations

import subprocess
import tempfile
from dataclasses import dataclass

import cv2
import numpy as np

ANCHOR_KEYWORDS = ["LISTA", "ASISTENCIA", "PERU", "PERÚ", "PRODUCCION", "PRODUCCIÓN"]


@dataclass
class PageImage:
    page_num: int
    image: np.ndarray          # BGR, upright
    rotation_applied: int      # degrees CCW
    anchor_score: float
    is_blank: bool
    ink_ratio: float


def pdf_to_raw_images(pdf_path: str, dpi: int = 300) -> list[tuple[int, np.ndarray]]:
    """Render every page of the PDF to a BGR numpy array at the given DPI."""
    try:
        import pymupdf as fitz
        doc = fitz.open(pdf_path)
        out = []
        for i, page in enumerate(doc):
            pix = page.get_pixmap(dpi=dpi)
            img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            if pix.n == 4:
                img = cv2.cvtColor(img, cv2.COLOR_RGBA2BGR)
            elif pix.n == 3:
                img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
            else:
                img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
            out.append((i + 1, img))
        return out
    except ImportError:
        import pypdfium2 as pdfium
        pdf = pdfium.PdfDocument(pdf_path)
        out = []
        scale = dpi / 72.0
        for i in range(len(pdf)):
            arr = np.array(pdf[i].render(scale=scale).to_pil())
            if arr.ndim == 2:
                img = cv2.cvtColor(arr, cv2.COLOR_GRAY2BGR)
            elif arr.shape[2] == 4:
                img = cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
            else:
                img = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
            out.append((i + 1, img))
        return out


def rotate_ccw(img: np.ndarray, degrees: int) -> np.ndarray:
    degrees = degrees % 360
    if degrees == 0:
        return img
    if degrees == 90:
        return cv2.rotate(img, cv2.ROTATE_90_COUNTERCLOCKWISE)
    if degrees == 180:
        return cv2.rotate(img, cv2.ROTATE_180)
    if degrees == 270:
        return cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
    raise ValueError("degrees must be one of 0/90/180/270")


def _tesseract_text(img: np.ndarray) -> str:
    with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
        cv2.imwrite(tmp.name, img)
        try:
            result = subprocess.run(
                ["tesseract", tmp.name, "-", "--psm", "6", "-l", "eng"],
                capture_output=True, text=True, timeout=15,
            )
            return result.stdout.upper()
        except Exception:
            return ""


def anchor_based_orientation(img: np.ndarray, band_frac: float = 0.30) -> tuple[int, float]:
    best_rot, best_score = 0, -1.0
    for rot in (0, 90, 180, 270):
        test_full = rotate_ccw(img, rot)
        h, _ = test_full.shape[:2]
        band = test_full[0: int(h * band_frac), :]
        text = _tesseract_text(band)
        score = sum(1.0 for kw in ANCHOR_KEYWORDS if kw in text)
        if score > best_score:
            best_score = score
            best_rot = rot
    return best_rot, best_score


def _grid_line_mask(bw: np.ndarray) -> np.ndarray:
    h, w = bw.shape
    horiz_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (max(w // 20, 1), 1))
    horiz = cv2.dilate(cv2.erode(bw, horiz_struct), horiz_struct)
    vert_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(h // 40, 1)))
    vert = cv2.dilate(cv2.erode(bw, vert_struct), vert_struct)
    return cv2.bitwise_or(horiz, vert)


def table_body_ink_ratio(img: np.ndarray, header_band_frac: float = 0.30) -> float:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, bw = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    h, _ = bw.shape
    body = bw[int(h * header_band_frac):, :]
    grid = _grid_line_mask(body)
    content = cv2.bitwise_and(body, cv2.bitwise_not(grid))
    return float(content.mean()) / 255.0


def process_batch(
    pdf_path: str,
    dpi: int = 300,
    batch_fixed_rotation: int | None = None,
    blank_ink_threshold: float = 0.007,
) -> list[PageImage]:
    raw = pdf_to_raw_images(pdf_path, dpi=dpi)
    results = []
    for page_num, img in raw:
        detected_rot, score = anchor_based_orientation(img)
        if batch_fixed_rotation is not None:
            rot = batch_fixed_rotation
            if detected_rot != batch_fixed_rotation and score >= 1.0:
                print(f"[WARN] page {page_num}: batch rotation={batch_fixed_rotation} "
                      f"but anchor detector says {detected_rot} (score={score}).")
        else:
            rot = detected_rot

        upright = rotate_ccw(img, rot)
        ratio = table_body_ink_ratio(upright)
        is_blank = ratio < blank_ink_threshold

        results.append(PageImage(
            page_num=page_num,
            image=upright,
            rotation_applied=rot,
            anchor_score=score,
            is_blank=is_blank,
            ink_ratio=ratio,
        ))
    return results
