"""
preprocess.py
=============
Stage 0: PDF -> upright page images -> blank-page gate (subtracting printed grid mask).
Supports PyMuPDF (`pymupdf`) with automatic fallback to `pypdfium2`.
"""
from __future__ import annotations

import csv
import io
import math
import os
import subprocess
import tempfile
from dataclasses import dataclass

import cv2
import numpy as np


def _safe_float(raw: str | None, default: float) -> float:
    """Convierte un valor de entorno a float finito; si falla usa ``default``."""
    if raw is None or not str(raw).strip():
        return default
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return default
    return value if math.isfinite(value) else default


def _safe_int(raw: str | None, default: int) -> int:
    """Convierte un valor de entorno a int; si falla usa ``default``."""
    if raw is None or not str(raw).strip():
        return default
    try:
        return int(raw)
    except (TypeError, ValueError):
        return default


TESSERACT_BIN = os.environ.get("OCR_TESSERACT_BIN", "tesseract")
# Optional keyword boost; the primary orientation signal is OCR confidence + CV line orientation.
ANCHOR_KEYWORDS = tuple(
    s.strip().upper()
    for s in os.environ.get("OCR_ANCHOR_KEYWORDS", "").split(",")
    if s.strip()
)
ANCHOR_MIN_CONF = _safe_float(os.environ.get("OCR_ANCHOR_MIN_CONF"), 40.0)
ANCHOR_MIN_WORDS = _safe_int(os.environ.get("OCR_ANCHOR_MIN_WORDS"), 3)
ANCHOR_FULLPAGE_MIN_WORDS = _safe_int(os.environ.get("OCR_ANCHOR_FULLPAGE_MIN_WORDS"), 5)
DEFAULT_BLANK_INK_THRESHOLD = _safe_float(os.environ.get("OCR_BLANK_INK_THRESHOLD"), 0.0055)
# P2: gate de calidad óptica (varianza del Laplaciano + CLAHE condicional).
DEFAULT_OPTICAL_BLUR_THRESHOLD = _safe_float(os.environ.get("OCR_OPTICAL_BLUR_THRESHOLD"), 100.0)
DEFAULT_CLAHE_CLIP_LIMIT = _safe_float(os.environ.get("OCR_CLAHE_CLIP_LIMIT"), 2.0)
DEFAULT_CLAHE_TILE_GRID = _safe_int(os.environ.get("OCR_CLAHE_TILE_GRID"), 8)
# P2: aserción defensiva de resolución efectiva mínima.
DEFAULT_MIN_PAGE_PX = _safe_int(os.environ.get("OCR_MIN_PAGE_PX"), 1600)
DEFAULT_MIN_PAGE_DPI = _safe_float(os.environ.get("OCR_MIN_PAGE_DPI"), 200.0)
# P2: perceptual hash de páginas (ticket/opcional para lotes de otras fuentes).
DEFAULT_PHASH_MAX_HAMMING = _safe_int(os.environ.get("OCR_PHASH_MAX_HAMMING"), 1)
_TESSERACT_LANGS_CACHE: set[str] | None = None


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


def estimate_skew_deg(img: np.ndarray, max_abs: float = 15.0, min_lines: int = 10) -> float:
    """Dominant tilt (degrees) of the printed horizontal grid lines. Phone/camera photos of
    attendance sheets (pp. 60-62 of the sample) are tilted ~1 deg; over a 2300 px wide table that
    is ~40 px of drift, which smears every horizontal line across many pixel rows and makes the
    row-sum line detector in segment.py find nothing. Returns 0.0 if there is not enough evidence."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    bw = cv2.adaptiveThreshold(~gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)
    h, w = bw.shape
    k = cv2.getStructuringElement(cv2.MORPH_RECT, (max(w // 40, 1), 1))
    hz = cv2.dilate(cv2.erode(bw, k), k)
    lines = cv2.HoughLinesP(hz, 1, np.pi / 720, threshold=100, minLineLength=max(w // 6, 1), maxLineGap=20)
    if lines is None:
        return 0.0
    angs, wts = [], []
    for x1, y1, x2, y2 in np.asarray(lines).reshape(-1, 4):
        a = float(np.degrees(np.arctan2(y2 - y1, x2 - x1)))
        if abs(a) < max_abs:
            angs.append(a)
            wts.append(float(np.hypot(x2 - x1, y2 - y1)))
    if len(angs) < min_lines:
        return 0.0
    return float(np.average(angs, weights=wts))


def apply_skew(img: np.ndarray, angle_deg: float) -> np.ndarray:
    """Rotate by the estimated tilt (deterministic: the angle is cached and re-applied on cache hits)."""
    if abs(angle_deg) < 1e-6:
        return img
    h, w = img.shape[:2]
    M = cv2.getRotationMatrix2D((w / 2, h / 2), angle_deg, 1.0)
    return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def deskew(img: np.ndarray, min_deg: float = 0.25) -> tuple[np.ndarray, float]:
    a = estimate_skew_deg(img)
    if abs(a) < min_deg:
        return img, 0.0
    return apply_skew(img, a), a


def _tesseract_langs() -> set[str]:
    global _TESSERACT_LANGS_CACHE
    if _TESSERACT_LANGS_CACHE is None:
        langs: set[str] = set()
        try:
            res = subprocess.run([TESSERACT_BIN, "--list-langs"], capture_output=True, text=True, timeout=10)
            for line in (res.stdout or "").splitlines():
                line = line.strip()
                if line and " " not in line and not line.lower().startswith("list"):
                    langs.add(line)
        except Exception:
            pass
        _TESSERACT_LANGS_CACHE = langs
    return _TESSERACT_LANGS_CACHE


def _tesseract_lang() -> str:
    env = os.environ.get("OCR_TESSERACT_LANG")
    if env:
        return env
    langs = _tesseract_langs()
    if "spa" in langs and "eng" in langs:
        return "eng+spa"
    return "eng"


def _ocr_quality(img: np.ndarray, psm: int = 6, lang: str | None = None) -> tuple[str, float, int]:
    """Return (text, mean_word_confidence, word_count) from Tesseract TSV output."""
    if img is None or img.size == 0:
        return "", 0.0, 0
    with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
        cv2.imwrite(tmp.name, img)
        try:
            result = subprocess.run(
                [TESSERACT_BIN, tmp.name, "-", "--psm", str(psm), "-l", lang or _tesseract_lang(), "tsv"],
                capture_output=True, text=True, timeout=15,
            )
        except Exception:
            return "", 0.0, 0
    words: list[str] = []
    confs: list[float] = []
    try:
        reader = csv.DictReader(io.StringIO(result.stdout), delimiter="\t")
        for row in reader:
            txt = (row.get("text") or "").strip()
            if not txt:
                continue
            try:
                conf = float(row.get("conf") or -1)
            except ValueError:
                continue
            if conf < 0:
                continue
            words.append(txt)
            confs.append(conf)
    except Exception:
        pass
    if not words:
        return "", 0.0, 0
    return " ".join(words).upper(), sum(confs) / len(confs), len(words)


def _tesseract_text(img: np.ndarray, psm: int = 6, lang: str | None = None) -> str:
    text, _conf, _n = _ocr_quality(img, psm=psm, lang=lang)
    return text


def rank_rotations_cv(img: np.ndarray) -> list[int]:
    """Rank the four rotations using the dominant printed-line orientation (cheap, language-free)."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    scale = min(1.0, 1000.0 / max(gray.shape[1], 1))
    if scale < 1.0:
        gray = cv2.resize(gray, None, fx=scale, fy=scale)
    bw = cv2.adaptiveThreshold(~gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)
    h, w = bw.shape
    h_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (max(w // 20, 1), 1))
    v_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(h // 25, 1)))
    horiz = cv2.dilate(cv2.erode(bw, h_struct), h_struct)
    vert = cv2.dilate(cv2.erode(bw, v_struct), v_struct)
    h_mass, v_mass = float(horiz.sum()), float(vert.sum())
    if h_mass >= v_mass * 1.2:
        return [0, 180, 90, 270]
    if v_mass >= h_mass * 1.2:
        return [90, 270, 0, 180]
    return [0, 90, 180, 270]


def anchor_score_for_rotation(img: np.ndarray, band_frac: float = 0.30) -> float:
    """Automated anchor score: OCR confidence on the top band (fallback: full page),
    plus an optional configurable keyword boost. >= 1.0 means usable anchor evidence."""
    h = img.shape[0]
    band = img[0: int(h * band_frac), :]
    text, conf, n_words = _ocr_quality(band)
    min_words = ANCHOR_MIN_WORDS
    if n_words < ANCHOR_MIN_WORDS:
        scale = min(1.0, 1200.0 / max(img.shape[1], 1))
        small = cv2.resize(img, None, fx=scale, fy=scale) if scale < 1.0 else img
        text, conf, n_words = _ocr_quality(small)
        min_words = max(ANCHOR_MIN_WORDS, ANCHOR_FULLPAGE_MIN_WORDS)
    kw_hits = sum(1 for kw in ANCHOR_KEYWORDS if kw in text)
    conf_score = conf / 100.0 if n_words >= min_words else 0.0
    if kw_hits > 0:
        return 1.0 + conf_score + 0.1 * kw_hits
    if n_words >= min_words and conf >= ANCHOR_MIN_CONF:
        return 1.0 + conf_score
    return 0.0


def anchor_based_orientation(img: np.ndarray, band_frac: float = 0.30) -> tuple[int, float]:
    best_rot, best_score = 0, -1.0
    for rot in rank_rotations_cv(img):
        test_full = rotate_ccw(img, rot)
        score = anchor_score_for_rotation(test_full, band_frac)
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
    blank_ink_threshold: float = DEFAULT_BLANK_INK_THRESHOLD,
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


# ---------------------------------------------------------------------------
# P2: helpers de calidad óptica, resolución y duplicados de escaneo.
# Consumidos por pipeline.py en la etapa de render; no alteran las funciones
# existentes de renderizado/orientación.
# ---------------------------------------------------------------------------


def _to_gray(img: np.ndarray) -> np.ndarray:
    """Convierte una imagen BGR/BGRA/escala de grises a un único canal.

    OpenCV no soporta cvtColor sobre float64; en ese caso se reduce a float32.
    """
    if img.ndim == 2:
        return img
    if img.dtype == np.float64:
        img = img.astype(np.float32)
    if img.shape[2] == 4:
        return cv2.cvtColor(img, cv2.COLOR_BGRA2GRAY)
    return cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)


def _env_float(name: str, default: float) -> float:
    """Lee un umbral numérico desde el entorno en tiempo de llamada."""
    return _safe_float(os.environ.get(name), default)


def _env_int(name: str, default: int) -> int:
    """Lee un umbral entero desde el entorno en tiempo de llamada."""
    return _safe_int(os.environ.get(name), default)


def _ink_content_bbox(gray: np.ndarray) -> tuple[int, int, int, int] | None:
    """P2: calcula el bounding box ``(y0, y1, x0, x1)`` de píxeles con tinta.

    Se considera tinta todo píxel significativamente más oscuro que el blanco
    del fondo, adaptándose al dtype de la imagen. Devuelve ``None`` cuando no
    hay tinta suficiente para evaluar la nitidez de forma fiable (página vacía
    o con contenido ínfimo).
    """
    if gray.dtype == np.uint8:
        white = 255.0
    elif gray.dtype == np.uint16:
        white = 65535.0
    elif np.issubdtype(gray.dtype, np.floating):
        max_val = float(np.nanmax(gray)) if gray.size else 0.0
        white = 1.0 if max_val <= 1.0 else 255.0
    else:
        white = 255.0

    ink = gray < (white * 0.90)
    if np.issubdtype(gray.dtype, np.floating):
        ink &= np.isfinite(gray)
    if int(np.count_nonzero(ink)) < 32:
        return None

    ys, xs = np.nonzero(ink)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    if (y1 - y0) < 4 or (x1 - x0) < 4:
        return None
    return y0, y1, x0, x1


def assess_optical_quality(img: np.ndarray) -> dict:
    """P2: evalúa la nitidez de una página mediante la varianza del Laplaciano.

    La varianza se calcula sobre el bounding box del contenido con tinta para
    que páginas dispersas (poco texto sobre fondo blanco) no se marquen como
    borrosas solo por la gran superficie vacía. Si no hay tinta suficiente, la
    página no se considera borrosa para no disparar CLAHE innecesariamente.

    Devuelve un diccionario con la métrica calculada, el umbral aplicado y si la
    imagen se considera borrosa. El umbral es configurable con la variable de
    entorno ``OCR_OPTICAL_BLUR_THRESHOLD`` (por defecto 100.0).
    """
    if img is None or img.size == 0:
        threshold = _env_float("OCR_OPTICAL_BLUR_THRESHOLD", DEFAULT_OPTICAL_BLUR_THRESHOLD)
        return {
            "laplacian_var": 0.0,
            "threshold": threshold,
            "is_blurry": True,
            "width": 0,
            "height": 0,
            "mean_brightness": 0.0,
        }
    gray = _to_gray(img)
    threshold = _env_float("OCR_OPTICAL_BLUR_THRESHOLD", DEFAULT_OPTICAL_BLUR_THRESHOLD)
    bbox = _ink_content_bbox(gray)
    if bbox is None:
        # P2: sin tinta suficiente no se marca borrosa (evita CLAHE en páginas vacías).
        return {
            "laplacian_var": 0.0,
            "threshold": threshold,
            "is_blurry": False,
            "width": int(gray.shape[1]),
            "height": int(gray.shape[0]),
            "mean_brightness": float(gray.mean()),
        }
    y0, y1, x0, x1 = bbox
    roi = gray[y0:y1, x0:x1]
    # OpenCV no admite Laplacian float32->CV_64F; se elige la profundidad compatible.
    ddepth = cv2.CV_32F if roi.dtype == np.float32 else cv2.CV_64F
    lap_var = float(cv2.Laplacian(roi, ddepth).var())
    return {
        "laplacian_var": lap_var,
        "threshold": threshold,
        "is_blurry": lap_var < threshold,
        "width": int(gray.shape[1]),
        "height": int(gray.shape[0]),
        "mean_brightness": float(gray.mean()),
    }


def _to_uint8_for_clahe(img: np.ndarray) -> tuple[np.ndarray, str, float]:
    """P2: adapta la imagen a uint8 para CLAHE y registra cómo restaurar su dtype."""
    if img.dtype == np.uint8:
        return img, "same", 1.0
    if np.issubdtype(img.dtype, np.floating):
        max_val = float(np.nanmax(img)) if img.size else 0.0
        scale = 255.0 if max_val <= 1.0 else 1.0
        work = np.clip(img * scale, 0, 255).astype(np.uint8)
        return work, "float", scale
    if img.dtype == np.uint16:
        scale = 255.0 / 65535.0
        work = np.clip(img.astype(np.float32) * scale, 0, 255).round().astype(np.uint8)
        return work, "uint16", scale
    work = np.clip(img, 0, 255).astype(np.uint8)
    return work, "cast", 1.0


def _restore_clahe_dtype(
    enhanced: np.ndarray,
    original_dtype: np.dtype,
    mode: str,
    scale: float,
) -> np.ndarray:
    """P2: devuelve la imagen realzada al dtype original de la entrada."""
    if mode == "same":
        return enhanced
    if mode == "float":
        return (enhanced.astype(np.float32) / scale).astype(original_dtype)
    if mode == "uint16":
        return np.clip(enhanced.astype(np.float32) / scale, 0, 65535).round().astype(np.uint16)
    return enhanced.astype(original_dtype)


def _apply_clahe_preserving_format(
    img: np.ndarray,
    clip_limit: float,
    tile_grid: int,
) -> np.ndarray:
    """P2: aplica CLAHE sobre luminancia preservando canales, dtype y alfa."""
    work, mode, scale = _to_uint8_for_clahe(img)
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(tile_grid, tile_grid))

    if work.ndim == 2:
        enhanced = clahe.apply(work)
    elif work.shape[2] == 4:
        # OpenCV no expone COLOR_BGRA2LAB: se pasa por BGR y se conserva el alfa.
        bgr = cv2.cvtColor(work, cv2.COLOR_BGRA2BGR)
        lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
        lab[:, :, 0] = clahe.apply(lab[:, :, 0])
        bgr_enh = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
        enhanced = cv2.cvtColor(bgr_enh, cv2.COLOR_BGR2BGRA)
        enhanced[:, :, 3] = work[:, :, 3]
    else:
        lab = cv2.cvtColor(work, cv2.COLOR_BGR2LAB)
        lab[:, :, 0] = clahe.apply(lab[:, :, 0])
        enhanced = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)

    return _restore_clahe_dtype(enhanced, img.dtype, mode, scale)


def maybe_enhance_optical_quality(img: np.ndarray) -> tuple[np.ndarray, dict]:
    """P2: aplica CLAHE condicionalmente si la página se detecta borrosa.

    Si la nitidez supera el umbral, devuelve la imagen original sin copiar ni
    modificar. Si está borrosa, aplica CLAHE sobre el canal de luminancia (LAB)
    para imágenes en color o directamente sobre gris, preservando el formato de
    entrada (BGR, BGRA, gris y dtype). El segundo elemento del retorno contiene
    el diagnóstico de calidad y la bandera ``clahe_applied``.
    """
    info = assess_optical_quality(img)
    if not info["is_blurry"] or img is None or img.size == 0:
        info["clahe_applied"] = False
        return img, info

    clip_limit = _env_float("OCR_CLAHE_CLIP_LIMIT", DEFAULT_CLAHE_CLIP_LIMIT)
    tile_grid = max(1, _env_int("OCR_CLAHE_TILE_GRID", DEFAULT_CLAHE_TILE_GRID))
    enhanced = _apply_clahe_preserving_format(img, clip_limit, tile_grid)

    info["clahe_applied"] = True
    info["clahe_clip_limit"] = clip_limit
    info["clahe_tile_grid"] = tile_grid
    return enhanced, info


def validate_page_resolution(
    img: np.ndarray,
    dpi: float,
    min_px: int = DEFAULT_MIN_PAGE_PX,
    min_dpi: float = DEFAULT_MIN_PAGE_DPI,
    strict: bool = False,
) -> list[str]:
    """P2: aserción defensiva de resolución efectiva mínima de página.

    Devuelve una lista de advertencias (vacía si cumple). No lanza excepción por
    defecto: el pipeline puede registrar las advertencias y continuar. Con
    ``strict=True`` lanza ``ValueError`` si hay advertencias. Se avisa cuando el
    lado menor de la imagen es inferior a ``min_px`` o cuando el DPI declarado
    es inferior a ``min_dpi``.
    """
    warnings: list[str] = []
    if img is None or img.size == 0:
        warnings.append("RESOLUTION_EMPTY_IMAGE: imagen vacía o inválida")
    else:
        h, w = img.shape[:2]
        short_side = min(int(h), int(w))
        if short_side < int(min_px):
            warnings.append(
                f"LOW_RESOLUTION_PX: lado menor {short_side}px < {int(min_px)}px"
            )
        try:
            dpi_val = float(dpi)
        except (TypeError, ValueError):
            dpi_val = 0.0
        if not math.isfinite(dpi_val):
            dpi_val = 0.0
        if dpi_val < float(min_dpi):
            warnings.append(
                f"LOW_RESOLUTION_DPI: dpi {dpi_val:g} < {float(min_dpi):g}"
            )
    if strict and warnings:
        raise ValueError("; ".join(warnings))
    return warnings


def perceptual_hash(img: np.ndarray) -> str:
    """P2 (ticket/opcional): hash perceptual pHash (DCT 8x8) de 64 bits en hexadecimal.

    Convierte a gris, redimensiona a 32x32, aplica DCT y compara los coeficientes
    de baja frecuencia contra su mediana (excluyendo la componente DC). Es más
    discriminativo que un dHash de 8x8 entre páginas de plantilla similar y
    tolera ruido/compresión leve de escaneo. Sirve para detectar duplicados en
    lotes de otras fuentes (p. ej. fotos de celular); no se usa por defecto en
    el pipeline actual.
    """
    if img is None or img.size == 0:
        return "0" * 16
    gray = _to_gray(img)
    small = cv2.resize(gray, (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32)
    dct = cv2.dct(small)[:8, :8]
    median = float(np.median(dct.flatten()[1:]))
    bits = (dct > median).flatten()
    value = 0
    for bit in bits:
        value = (value << 1) | int(bool(bit))
    return f"{value:016x}"


def _hamming_distance_hex(a: str, b: str) -> int:
    """Distancia de Hamming entre dos hashes hexadecimales de igual longitud."""
    try:
        return bin(int(a, 16) ^ int(b, 16)).count("1")
    except (TypeError, ValueError):
        return 64


def _is_usable_phash(value: str) -> bool:
    """P2: valida un hash hexadecimal no vacío y no todo ceros.

    Los hashes todo-ceros provienen de imágenes vacías o de fallos de cálculo y
    se ignoran para no reportar falsos duplicados.
    """
    if not isinstance(value, str) or not value:
        return False
    if any(ch not in "0123456789abcdefABCDEF" for ch in value):
        return False
    return any(ch != "0" for ch in value)


def find_duplicate_pages(
    hashes: dict[int, str],
    max_hamming: int | None = None,
) -> list[tuple[int, int]]:
    """P2 (ticket/opcional): detecta pares de páginas con hash perceptual duplicado.

    Recibe un mapeo ``{numero_pagina: hash}`` y devuelve pares ``(pag_a, pag_b)``
    con ``pag_a < pag_b`` cuya distancia de Hamming es menor o igual a
    ``max_hamming`` (por defecto ``OCR_PHASH_MAX_HAMMING``, 1). El umbral es
    conservador para evitar falsos positivos entre plantillas similares; los
    hashes inválidos o todo-ceros se ignoran.
    """
    if max_hamming is None:
        max_hamming = _env_int("OCR_PHASH_MAX_HAMMING", DEFAULT_PHASH_MAX_HAMMING)
    max_hamming = max(0, int(max_hamming))
    pages = sorted(p for p, h in hashes.items() if _is_usable_phash(h))
    duplicates: list[tuple[int, int]] = []
    for i, p1 in enumerate(pages):
        for p2 in pages[i + 1:]:
            h1, h2 = hashes[p1], hashes[p2]
            if len(h1) != len(h2):
                continue
            if _hamming_distance_hex(h1, h2) <= max_hamming:
                duplicates.append((p1, p2))
    return duplicates
