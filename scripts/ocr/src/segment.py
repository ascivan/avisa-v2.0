"""
segment.py
==========
Stage 1: locate the table, detect the column-header strip (dark or gridded),
extract the metadata header crop (Fecha/Lugar/Tema), infer template column
schema, and cut ink-aware Set-of-Mark row strips.
"""
from __future__ import annotations

import csv
import io
import os
import subprocess
import tempfile
import unicodedata
from dataclasses import dataclass, field

import cv2
import numpy as np

MIN_ROW_HEIGHT_PX_AT_200DPI = 40
# R-3: umbrales alineados de height_flag respecto a la mediana de alturas.
SHORT_ROW_RATIO = 0.55
TALL_ROW_RATIO = 2.10
TALL_SPLIT_RATIO = 1.7
# R-7: etiquetas de columna que representan Organización/Ubicación.
ORG_UBICACION_KEYWORDS = (
    "ORGANIZACION", "OSPA", "INSTITUCION", "UBICACION", "CALETA", "REGION",
)
FIRMA_KEYWORDS = ("FIRMA",)
TESSERACT_BIN = os.environ.get("OCR_TESSERACT_BIN", "tesseract")
TESSERACT_LANG = os.environ.get("OCR_TESSERACT_LANG", "eng")
DNI_COLUMN_LABELS = tuple(
    s.strip().upper()
    for s in os.environ.get("OCR_DNI_COLUMN_LABELS", "DNI,DOCUMENTO,DOC").split(",")
    if s.strip()
)
HEADER_BAND_KEYWORDS = tuple(
    s.strip().upper()
    for s in os.environ.get(
        "OCR_HEADER_BAND_KEYWORDS",
        "NOMBRES,APELLIDOS,DNI,FIRMA,CARGO,CORREO,CELULAR,DOCUMENTO,REGION,CALETA,ORGANIZACION,INSTITUCION",
    ).split(",")
    if s.strip()
)


@dataclass
class TableLayout:
    header_y0: int
    header_y1: int
    row_boundaries: list[int]  # y-coordinates, len = n_rows + 1
    table_x0: int
    table_x1: int
    column_count: int
    schema_fingerprint: str    # "9_COL_CON_CORREO" | "8_COL_SIN_CORREO" | "UNKNOWN"
    column_xs: list[int] = field(default_factory=list)       # absolute x dividers, incl. table_x0/x1
    column_labels: list[str] = field(default_factory=list)   # ordered header labels
    header_text: str = ""                                    # raw header-band OCR
    header_words: list[dict] = field(default_factory=list)   # TSV word boxes (absolute coords)
    dni_col_span: tuple[int, int] | None = None              # absolute x span of DNI column
    is_partial: bool = False                                 # clipped/no-header table


@dataclass
class RowCrop:
    row_index: int
    image: np.ndarray          # Set-of-Mark row strip (header no longer stitched)
    y0: int
    y1: int
    height_flag: str           # "OK" | "TALL_SUSPECT" | "TALL_SUSPECT_MERGED_ROWS" | "SHORT_SUSPECT_NOISE" | "EMPTY_ROW"
    ink_ratio: float = 1.0
    is_empty: bool = False
    body_offset_y: int = 0
    dni_crop: np.ndarray | None = None
    column_labels: list[str] = field(default_factory=list)
    # R-7: posible arrastre vertical (comillas/guión de repetición) en Organización/Ubicación.
    possible_arrastre_vertical: bool = False
    arrastre_vertical_column: str | None = None
    arrastre_vertical_field: str | None = None
    # R-9: densidad de tinta de la columna FIRMA (None si la plantilla no tiene columna FIRMA).
    firma_ink_ratio: float | None = None


def _binarize(gray: np.ndarray) -> np.ndarray:
    return cv2.adaptiveThreshold(~gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)


def _norm_label(text: str) -> str:
    """Normaliza una etiqueta de columna (sin acentos, mayúsculas) para comparaciones."""
    no_acc = "".join(
        c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn"
    )
    return no_acc.upper().strip()


def _column_spans_for_labels(
    layout: TableLayout, keywords: tuple[str, ...]
) -> list[tuple[str, int, int]]:
    """Devuelve [(label, x0, x1), ...] usando layout.column_xs/column_labels (sin índices fijos)."""
    xs = layout.column_xs
    labels = layout.column_labels
    if not xs or len(xs) < 2 or not labels:
        return []
    norm_keywords = tuple(_norm_label(k) for k in keywords)
    spans: list[tuple[str, int, int]] = []
    for i, label in enumerate(labels):
        if i + 1 >= len(xs):
            break
        norm = _norm_label(label)
        if any(k in norm for k in norm_keywords):
            spans.append((label, int(xs[i]), int(xs[i + 1])))
    return spans


def _field_for_org_label(label: str) -> str:
    """Mapea la etiqueta de columna Organización/Ubicación al campo de salida correspondiente."""
    norm = _norm_label(label)
    if any(k in norm for k in ("ORGANIZACION", "OSPA", "INSTITUCION")):
        return "organizacion_ospa"
    return "ubicacion_caleta_region"


def _ink_density(ink: np.ndarray) -> float:
    """Densidad de tinta (fracción de píxeles oscuros) de un recorte binario."""
    if ink.size == 0:
        return 0.0
    return float(np.count_nonzero(ink)) / float(ink.size)


def _looks_like_repetition_mark(sub_ink: np.ndarray, max_density: float = 0.02) -> bool:
    """R-7: detecta una marca de repetición (comillas/guión) en vez de celda vacía o texto.

    Requiere densidad muy baja pero no nula, pocos trazos y centrados verticalmente.
    """
    if sub_ink.size == 0:
        return False
    density = _ink_density(sub_ink)
    if density <= 0.0 or density >= max_density:
        return False
    num, _labels, stats, centroids = cv2.connectedComponentsWithStats(sub_ink, connectivity=8)
    areas: list[int] = []
    ys: list[float] = []
    for cid in range(1, num):
        area = int(stats[cid, cv2.CC_STAT_AREA])
        if area >= 2:
            areas.append(area)
            ys.append(float(centroids[cid, 1]))
    if not areas or len(areas) > 8:
        return False
    h = sub_ink.shape[0]
    if h <= 0:
        return False
    mean_y = sum(a * y for a, y in zip(areas, ys)) / float(sum(areas))
    return 0.2 * h <= mean_y <= 0.8 * h


def _extract_grid_masks(bw: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Separate horizontal and vertical printed table lines from handwriting ink."""
    h, w = bw.shape
    h_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (max(w // 20, 1), 1))
    v_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(h // 25, 1)))
    horiz = cv2.dilate(cv2.erode(bw, h_struct), h_struct)
    vert = cv2.dilate(cv2.erode(bw, v_struct), v_struct)
    return horiz, vert


def _horizontal_line_ys_from_mask(horiz: np.ndarray, min_sep: int) -> list[int]:
    row_sums = horiz.sum(axis=1).astype(np.float64)
    if row_sums.max() == 0:
        return []
    # Windowed sum (7 rows): a line that is tilted/curved by a few px (hand-held photos) spreads its ink over
    # several adjacent pixel rows; summing a small window recovers its full length. The threshold is capped
    # by an ABSOLUTE fraction of the page width so one very long dark band (shadow, black border) cannot
    # raise it above every faint-but-real grid line (pp. 60-62 lost all their lower rows this way).
    win = np.convolve(row_sums, np.ones(7), mode="same")
    thresh = min(win.max() * 0.30, horiz.shape[1] * 255.0 * 0.35 * 7 / 7)
    row_sums = win
    hit_rows = np.where(row_sums > thresh)[0]
    if len(hit_rows) == 0:
        return []

    raw_lines = []
    start = prev = hit_rows[0]
    for r in hit_rows[1:]:
        if r - prev > 5:
            raw_lines.append((start + prev) // 2)
            start = r
        prev = r
    raw_lines.append((start + prev) // 2)

    merged = [raw_lines[0]]
    for y in raw_lines[1:]:
        if y - merged[-1] < min_sep:
            merged[-1] = (merged[-1] + y) // 2
        else:
            merged.append(y)
    return merged


def _vertical_table_extent(vert: np.ndarray) -> tuple[int, int]:
    _, w = vert.shape
    # Ignore outer 1.5% scanner border artifacts
    margin = max(5, int(w * 0.015))
    col_sums = vert.sum(axis=0).astype(np.float64)
    col_sums[:margin] = 0
    col_sums[w - margin:] = 0
    if col_sums.max() == 0:
        return 0, w
    hit_cols = np.where(col_sums > col_sums.max() * 0.30)[0]
    if len(hit_cols) == 0:
        return 0, w
    return int(hit_cols.min()), int(hit_cols.max())


def _ocr_header_layout(img_bgr: np.ndarray, y0: int, y1: int, x0: int, x1: int) -> tuple[str, list[dict]]:
    """OCR the header band once and return (text, word boxes with absolute coordinates)."""
    h, w = img_bgr.shape[:2]
    y0, y1 = max(0, y0), min(h, y1)
    x0, x1 = max(0, x0), min(w, x1)
    if y1 - y0 < 5 or x1 - x0 < 5:
        return "", []
    crop = img_bgr[y0:y1, x0:x1]
    if crop.size and float(crop.mean()) < 128:
        crop = 255 - crop
    with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
        cv2.imwrite(tmp.name, crop)
        try:
            result = subprocess.run(
                [TESSERACT_BIN, tmp.name, "-", "--psm", "6", "-l", TESSERACT_LANG, "tsv"],
                capture_output=True, text=True, timeout=15,
            )
        except Exception:
            return "", []
    words: list[dict] = []
    try:
        reader = csv.DictReader(io.StringIO(result.stdout), delimiter="\t")
        for row in reader:
            txt = (row.get("text") or "").strip()
            if not txt:
                continue
            try:
                conf = float(row.get("conf") or -1)
                left = int(row.get("left") or 0)
                top = int(row.get("top") or 0)
                width = int(row.get("width") or 0)
                height = int(row.get("height") or 0)
            except ValueError:
                continue
            if conf < 0:
                continue
            words.append({"text": txt, "left": left + x0, "top": top + y0,
                          "width": width, "height": height, "conf": conf})
    except Exception:
        pass
    text = " ".join(w["text"] for w in words).upper()
    return text, words


def _ocr_header_text(img_bgr: np.ndarray, y0: int, y1: int, x0: int, x1: int) -> str:
    text, _words = _ocr_header_layout(img_bgr, y0, y1, x0, x1)
    return text


def _labels_from_words(words: list[dict], column_xs: list[int]) -> list[str]:
    if not column_xs or len(column_xs) < 2:
        return []
    labels: list[str] = []
    for i in range(len(column_xs) - 1):
        x0c, x1c = column_xs[i], column_xs[i + 1]
        ws = [w for w in words if x0c <= w["left"] + w["width"] / 2.0 < x1c]
        ws.sort(key=lambda w: (w["top"], w["left"]))
        labels.append(" ".join(w["text"] for w in ws).strip())
    return labels


def _label_matches(label: str, keywords: tuple[str, ...]) -> bool:
    norm = label.upper().strip()
    if len(norm) < 2:
        return False
    for kw in keywords:
        if kw in norm:
            return True
    try:
        from rapidfuzz import fuzz
        return any(fuzz.ratio(norm, kw) >= 70 for kw in keywords)
    except ImportError:
        from difflib import SequenceMatcher
        return any(SequenceMatcher(None, norm, kw).ratio() >= 0.7 for kw in keywords)


def detect_dni_column_span(layout: TableLayout) -> tuple[int, int] | None:
    """Derive the DNI column x-span from the page's own header labels/word boxes."""
    xs = layout.column_xs
    if not xs or len(xs) < 3:
        return None
    for i, label in enumerate(layout.column_labels):
        if i + 1 < len(xs) and _label_matches(label, DNI_COLUMN_LABELS):
            return xs[i], xs[i + 1]
    for w in layout.header_words:
        if _label_matches(w.get("text", ""), DNI_COLUMN_LABELS):
            cx = w["left"] + w["width"] / 2.0
            for i in range(len(xs) - 1):
                if xs[i] <= cx < xs[i + 1]:
                    return xs[i], xs[i + 1]
    return None


def _detect_column_schema(bw: np.ndarray, layout_y1: int, last_y: int, x0: int, x1: int, dpi: int,
                           img_bgr: np.ndarray | None = None, header_y0: int = 0,
                           header_text: str | None = None) -> tuple[int, str, list[int]]:
    """
    Distinguish PRODUCE template variants by READING the printed column
    labels (OCR keyword match), not by counting vertical grid dividers.

    DEBUGGED FINDING: counting vertical lines in the column-header band
    cannot discriminate between this form's real template variants.
    Measured directly on the real sample: page 1 (has a CORREO column) and
    page 6 (does NOT have a CORREO column, but DOES have a leading "#"
    column that page 1's cropped table region excludes) both report exactly
    8 printed column labels -- the counts coincide even though the
    templates are materially different. A schema_fingerprint built purely
    from column count therefore silently classified pages 1-13 as the same
    schema, which would have broken the Case-2 "no_date_on_header, schema
    unchanged" merge guard in event_partition.py: a real template change
    (e.g. CORREO column disappearing) would NOT have been flagged as
    UNANCHORED_EVENT.

    Fix: OCR the header band (printed, high-contrast, bold text -- the same
    kind of signal the orientation anchor-detector in preprocess.py already
    relies on successfully) and key off whether "CORREO" literally appears.
    Verified on the real sample: Tesseract (eng-only, no spa pack installed
    in this sandbox) correctly reads "CORREO" in page 1's header and does
    NOT find it in page 6's, which also correctly reads "CARGO" and
    "CALETA-REGION" instead. Column count is kept only as a secondary,
    informational field -- never as the schema discriminator.
    """
    if last_y <= layout_y1 + 20 or x1 <= x0 + 20:
        return 0, "UNKNOWN", []

    n_cols = 0
    v_lines_abs: list[int] = []
    body_bw = bw[layout_y1:last_y, x0:x1]
    bh = body_bw.shape[0]
    if bh > 0:
        v_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(bh // 4, 1)))
        vert = cv2.dilate(cv2.erode(body_bw, v_struct), v_struct)
        col_sums = vert.sum(axis=0)
        if col_sums.max() > 0:
            hits = np.where(col_sums > col_sums.max() * 0.35)[0]
            if len(hits) > 0:
                min_col_w = int(20 * dpi / 200.0)
                v_lines = []
                s = prev = hits[0]
                for c in hits[1:]:
                    if c - prev > min_col_w:
                        v_lines.append((s + prev) // 2)
                        s = c
                    prev = c
                v_lines.append((s + prev) // 2)
                v_lines_abs = [x0 + v for v in v_lines]
                n_cols = max(0, len(v_lines) - 1)

    if header_text is None:
        if img_bgr is None:
            return n_cols, f"{n_cols}_COL_UNKNOWN_NO_OCR", v_lines_abs
        header_text = _ocr_header_text(img_bgr, header_y0, layout_y1, x0, x1)

    text = header_text.upper()
    if "CORREO" in text:
        return n_cols, "9_COL_CON_CORREO", v_lines_abs
    if "CALETA" in text:
        return n_cols, "8_COL_SIN_CORREO", v_lines_abs
    if "REGION" in text or "REGIÓN" in text:
        return n_cols, "7_COL_REGION_ONLY", v_lines_abs
    return n_cols, f"{n_cols}_COL_OTRO", v_lines_abs


def _header_band_keyword_score(img_bgr: np.ndarray, y0: int, y1: int, x0: int, x1: int) -> int:
    text, _words = _ocr_header_layout(img_bgr, y0, y1, x0, x1)
    if not text:
        return 0
    return sum(1 for kw in HEADER_BAND_KEYWORDS if kw in text)


def _find_header_band(
    gray: np.ndarray,
    horiz_lines: np.ndarray,
    x0: int,
    x1: int,
    search_from_frac: float = 0.02,
    dark_thresh: int = 165,
    min_band_px: int = 15,
    img_bgr: np.ndarray | None = None,
) -> tuple[int, int] | None:
    """Locate the dark column-header bar, falling back to the horizontal grid band
    whose OCR best matches the configured column-label keywords (printed tables)."""
    h = gray.shape[0]
    band = gray[:, x0:x1]
    row_means = band.mean(axis=1)
    start_y = int(h * search_from_frac)
    is_dark = row_means < dark_thresh
    dark_candidate: tuple[int, int] | None = None
    best_span: tuple[int, int] | None = None
    best_score = 0
    y = start_y
    while y < int(h * 0.45):
        if is_dark[y]:
            run_start = y
            while y < h and is_dark[y]:
                y += 1
            if y - run_start >= min_band_px:
                if img_bgr is None:
                    return run_start, y
                score = _header_band_keyword_score(img_bgr, run_start, y, x0, x1)
                if score > best_score:
                    best_score, best_span = score, (run_start, y)
                if score >= 2:
                    return run_start, y
                if dark_candidate is None:
                    dark_candidate = (run_start, y)
        else:
            y += 1

    top_lines = [ly for ly in horiz_lines if ly >= start_y]
    if len(top_lines) < 2:
        return best_span or dark_candidate

    # Printed/unshaded tables: score candidate bands by the page's own column labels.
    if img_bgr is not None:
        gaps = [top_lines[i + 1] - top_lines[i] for i in range(len(top_lines) - 1)]
        med_gap = float(np.median(gaps)) if gaps else float(min_band_px * 2)
        max_band_h = max(min_band_px * 4, med_gap * 2.5)
        max_candidates = min(len(top_lines) - 1, 8)
        for i in range(max_candidates):
            y0, y1 = top_lines[i], top_lines[i + 1]
            if y1 - y0 < min_band_px or y1 - y0 > max_band_h:
                continue
            score = _header_band_keyword_score(img_bgr, y0, y1, x0, x1)
            if score > best_score:
                best_score, best_span = score, (y0, y1)
                if score >= 2:
                    break
        if best_span is not None:
            return best_span

    if dark_candidate is not None:
        return dark_candidate
    if (top_lines[1] - top_lines[0]) >= min_band_px:
        return top_lines[0], top_lines[1]
    return None


def _detect_text_row_bands(gray: np.ndarray, dpi: int = 300) -> tuple[list[tuple[int, int]], int, int]:
    """Fallback for gridless clipped fragments: detect handwritten text-line bands by
    horizontal ink projection and return (bands, ink_x0, ink_x1)."""
    h, w = gray.shape
    bw = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]
    margin = max(5, int(w * 0.05))
    col_means = gray.mean(axis=0)
    dark_cols = col_means < 110
    for x in range(w):
        if dark_cols[x] and (x < margin or x > w - margin):
            bw[:, x] = 0
    row_sums = bw.sum(axis=1).astype(float)
    if row_sums.max() == 0:
        return [], 0, w
    win = max(3, int(5 * dpi / 200))
    smooth = np.convolve(row_sums, np.ones(win), mode="same")
    thresh = max(smooth.max() * 0.08, w * 255 * 0.002)
    hit = smooth > thresh
    bands: list[tuple[int, int]] = []
    y = 0
    while y < h:
        if hit[y]:
            start = y
            while y < h and hit[y]:
                y += 1
            if y - start >= max(8, int(10 * dpi / 200)):
                bands.append((start, y))
        else:
            y += 1
    merged: list[tuple[int, int]] = []
    min_gap = max(5, int(12 * dpi / 200))
    for b in bands:
        if merged and b[0] - merged[-1][1] <= min_gap:
            merged[-1] = (merged[-1][0], b[1])
        else:
            merged.append(b)
    min_h = max(10, int(15 * dpi / 200))
    max_h = int(h * 0.25)
    bands = [b for b in merged if min_h <= b[1] - b[0] <= max_h]
    ys, xs = np.where(bw > 0)
    if len(xs) == 0:
        return [], 0, w
    x0 = max(0, int(np.percentile(xs, 1)) - 10)
    x1 = min(w, int(np.percentile(xs, 99)) + 10)
    return bands, x0, x1


def find_table(img: np.ndarray, dpi: int = 300) -> TableLayout:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    bw = _binarize(gray)
    horiz, vert = _extract_grid_masks(bw)
    x0, x1 = _vertical_table_extent(vert)

    min_sep = max(20, int(MIN_ROW_HEIGHT_PX_AT_200DPI * dpi / 200.0))
    lines = _horizontal_line_ys_from_mask(horiz, min_sep=min_sep)
    # Camera photos (pp. 60-62) have a dark shadow / table-edge band at the bottom (and top): it shows up as
    # "horizontal lines" far below the real table. Drop lines that sit inside a dark band near the page edge.
    ih = gray.shape[0]
    def _in_dark_edge(y: int) -> bool:
        if y < 0.80 * ih and y > 0.04 * ih:
            return False
        band = gray[max(0, y - 8):y + 9, x0:x1]
        return band.size > 0 and float(band.mean()) < 110
    lines = [y for y in lines if not _in_dark_edge(y)]
    min_band = max(15, int(15 * dpi / 200.0))
    if len(lines) < 2:
        # Gridless clipped fragment: fall back to handwritten text-line bands.
        bands, bx0, bx1 = _detect_text_row_bands(gray, dpi=dpi)
        if not bands:
            return TableLayout(0, 0, [], x0, x1, 0, "UNKNOWN")
        x0, x1 = bx0, bx1
        header_y0 = max(0, bands[0][0] - min_band)
        header_y1 = bands[0][0]
        row_boundaries: list[int] = []
        for i, (by0, by1) in enumerate(bands):
            row_boundaries.append(by0)
            row_boundaries.append(by1)
        header_text, header_words = _ocr_header_layout(img, header_y0, header_y1, x0, x1)
        column_xs = [x0, x1]
        column_labels = _labels_from_words(header_words, column_xs)
        layout = TableLayout(
            header_y0=header_y0, header_y1=header_y1, row_boundaries=row_boundaries,
            table_x0=x0, table_x1=x1, column_count=0, schema_fingerprint="UNKNOWN",
            column_xs=column_xs, column_labels=column_labels, header_text=header_text,
            header_words=header_words, is_partial=True,
        )
        layout.dni_col_span = detect_dni_column_span(layout)
        return layout
    header_span = _find_header_band(gray, lines, x0, x1, min_band_px=min_band, img_bgr=img)
    is_partial = False
    if header_span is None:
        # Clipped fragment (e.g. bottom of a table with no top header): synthesize a
        # partial header from the first detected row line instead of discarding the page.
        header_y0 = max(0, lines[0] - min_band)
        header_y1 = lines[0]
        row_boundaries = list(lines)
        is_partial = True
    else:
        header_y0, header_y1 = header_span
        row_boundaries = [header_y1] + [y for y in lines if y > header_y1 + 5]
        # Trailing tall intervals are the paper/shadow BELOW the last printed row, not merged data rows
        # (pp. 60-62: 230 px of blank paper + dark edge after row 34/50). Drop them; internal tall gaps
        # (lost grid lines between real rows) are still split by cut_rows().
        while len(row_boundaries) >= 6:
            d = np.diff(row_boundaries)
            med = float(np.median(d))
            band = gray[row_boundaries[-2] + 3:row_boundaries[-1] - 3, x0:x1]
            dark_band = band.size > 0 and float(band.mean()) < 120      # shadow / table edge, not paper
            if med > 0 and (d[-1] > 1.7 * med or dark_band):
                row_boundaries = row_boundaries[:-1]
            else:
                break
    last_y = row_boundaries[-1] if row_boundaries else header_y1
    header_text, header_words = _ocr_header_layout(img, header_y0, header_y1, x0, x1)
    n_cols, schema_fp, v_lines_abs = _detect_column_schema(
        bw, header_y1, last_y, x0, x1, dpi=dpi, img_bgr=img, header_y0=header_y0,
        header_text=header_text)
    column_xs = sorted({x0, x1, *[v for v in v_lines_abs if x0 < v < x1]})
    column_labels = _labels_from_words(header_words, column_xs)
    layout = TableLayout(
        header_y0=header_y0,
        header_y1=header_y1,
        row_boundaries=row_boundaries,
        table_x0=x0,
        table_x1=x1,
        column_count=n_cols,
        schema_fingerprint=schema_fp,
        column_xs=column_xs,
        column_labels=column_labels,
        header_text=header_text,
        header_words=header_words,
        is_partial=is_partial,
    )
    layout.dni_col_span = detect_dni_column_span(layout)
    return layout


def crop_event_header(img: np.ndarray, layout: TableLayout) -> np.ndarray:
    """Crop the top institutional block containing Fecha / Lugar / Tema."""
    h, w = img.shape[:2]
    y1 = layout.header_y0 if layout.header_y0 > 40 else int(h * 0.30)
    x0 = max(0, layout.table_x0 - 20)
    x1 = min(w, layout.table_x1 + 20) if layout.table_x1 > layout.table_x0 else w
    return img[0:y1, x0:x1]


def enhance_clahe(img: np.ndarray) -> np.ndarray:
    """CLAHE contrast normalization for Pass B header date extraction."""
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    l_eq = clahe.apply(l)
    return cv2.cvtColor(cv2.merge([l_eq, a, b]), cv2.COLOR_LAB2BGR)


def _stitch_header(header_strip: np.ndarray, row_strip: np.ndarray) -> np.ndarray:
    if row_strip.size == 0:
        return header_strip
    if header_strip.size == 0:
        return row_strip
    if row_strip.shape[1] != header_strip.shape[1] and row_strip.shape[1] > 0:
        row_strip = cv2.resize(row_strip, (header_strip.shape[1], row_strip.shape[0]))
    sep = np.full((4, header_strip.shape[1], 3), 255, dtype=np.uint8)
    return np.vstack([header_strip, sep, row_strip])


def _split_tall_interval(img_crop: np.ndarray, y0: int, y1: int, median_h: float) -> list[tuple[int, int]]:
    """Split a tall interval into k sub-rows using horizontal ink projection valleys."""
    row_h = y1 - y0
    k = max(2, int(round(row_h / median_h)))
    gray = cv2.cvtColor(img_crop, cv2.COLOR_BGR2GRAY)
    bw = _binarize(gray)
    row_sums = bw.sum(axis=1)

    splits = [y0]
    step = row_h / k
    win = max(4, int(step * 0.22))
    for s_idx in range(1, k):
        est = int(round(s_idx * step))
        lo = max(1, est - win)
        hi = min(len(row_sums) - 1, est + win)
        valley = lo + int(np.argmin(row_sums[lo:hi])) if hi > lo else est
        splits.append(y0 + valley)
    splits.append(y1)
    return [(splits[i], splits[i + 1]) for i in range(len(splits) - 1)]




def _merge_subrow_intervals(
    ink_only: np.ndarray,
    nominal_intervals: list[tuple[int, int, str]],
    table_top: int,
    median_h: float,
) -> list[tuple[int, int, str]]:
    """Merge short multi-line sub-rows into the preceding row BEFORE calling the VLM
    when the lower strip lacks correlative/left-margin ink (e.g. a second line of
    organization/email/signature text split by a faint horizontal stroke)."""
    if len(nominal_intervals) < 2 or median_h <= 0:
        return nominal_intervals

    table_w = ink_only.shape[1]
    if table_w < 40:
        return nominal_intervals

    corr_w = max(8, int(table_w * 0.065))
    left_name_w = max(20, int(table_w * 0.25))

    merged: list[tuple[int, int, str]] = [nominal_intervals[0]]
    for y0, y1, flag in nominal_intervals[1:]:
        row_h = y1 - y0
        prev_y0, prev_y1, prev_flag = merged[-1]
        combined_h = y1 - prev_y0

        rel_y0 = max(0, y0 - table_top)
        rel_y1 = min(ink_only.shape[0], y1 - table_top)
        if rel_y1 <= rel_y0:
            merged.append((y0, y1, flag))
            continue

        band = ink_only[rel_y0:rel_y1, :]
        total_ink = float(np.count_nonzero(band)) / max(1, band.size)
        corr_ink = float(np.count_nonzero(band[:, :corr_w])) / max(1, band[:, :corr_w].size)
        left_ink = float(np.count_nonzero(band[:, :left_name_w])) / max(1, band[:, :left_name_w].size)

        is_short = row_h < SHORT_ROW_RATIO * median_h
        has_content = total_ink >= 0.008
        no_left_entry = left_ink < 0.006
        no_correlative_and_fits = (corr_ink < 0.006) and (combined_h <= 1.45 * median_h)

        if is_short and has_content and (no_left_entry or no_correlative_and_fits):
            merged[-1] = (prev_y0, y1, "OK" if prev_flag == "SHORT_SUSPECT_NOISE" else prev_flag)
        else:
            merged.append((y0, y1, flag))
    return merged


def cut_rows(
    img: np.ndarray,
    layout: TableLayout,
    context_pad_frac: float = 0.25,
    empty_ink_thresh: float = 0.004,
) -> list[RowCrop]:
    """
    Recorta filas de la tabla con Set-of-Mark visual (texto primero, grilla después):
    1. Elimina líneas impresas de la grilla para aislar componentes de tinta manuscrita.
    2. Asigna cada trazo a su fila nominal por solapamiento vertical, expandiendo los
       límites para incluir ascendentes/descendentes que sobresalen.
    3. Incluye un halo de contexto del 25% atenuando trazos de filas vecinas y enmarca
       la fila objetivo para que el VLM lea texto desbordado sin robar celdas vecinas.
    R-3: height_flag con umbrales 0.55/2.10 respecto a la mediana de alturas.
    R-7: detecta arrastre vertical en columnas Organización/Ubicación.
    R-9: calcula firma_ink_ratio en la columna FIRMA.
    """
    if len(layout.row_boundaries) < 2:
        return []

    heights = [
        layout.row_boundaries[i + 1] - layout.row_boundaries[i]
        for i in range(len(layout.row_boundaries) - 1)
    ]
    median_h = float(np.median(heights)) if heights else 0.0

    # 1. Build nominal row intervals (splitting merged tall rows first)
    nominal_intervals: list[tuple[int, int, str]] = []
    for i in range(len(layout.row_boundaries) - 1):
        y0, y1 = layout.row_boundaries[i], layout.row_boundaries[i + 1]
        row_h = y1 - y0
        if median_h > 0 and row_h > TALL_SPLIT_RATIO * median_h:
            sub_spans = _split_tall_interval(img[y0:y1, layout.table_x0:layout.table_x1], y0, y1, median_h)
            # R-3: una fila original > 2.10 * mediana se marca TALL_SUSPECT (se conserva el split existente).
            tall_flag = "TALL_SUSPECT" if row_h > TALL_ROW_RATIO * median_h else "OK"
            for sy0, sy1 in sub_spans:
                nominal_intervals.append((sy0, sy1, tall_flag))
        else:
            # R-3: umbral alineado h_i < 0.55 * mediana -> SHORT_SUSPECT_NOISE.
            flag = "SHORT_SUSPECT_NOISE" if (median_h > 0 and row_h < SHORT_ROW_RATIO * median_h) else "OK"
            nominal_intervals.append((y0, y1, flag))

    # 2. Extract grid-free handwriting components across the table body
    x0, x1 = layout.table_x0, layout.table_x1
    table_top = max(0, nominal_intervals[0][0] - int(median_h * 0.4))
    table_bot = min(img.shape[0], nominal_intervals[-1][1] + int(median_h * 0.4))

    body_gray = cv2.cvtColor(img[table_top:table_bot, x0:x1], cv2.COLOR_BGR2GRAY)
    body_bw = _binarize(body_gray)
    horiz, vert = _extract_grid_masks(body_bw)
    grid_mask = cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((3, 3), np.uint8))
    ink_only = cv2.bitwise_and(body_bw, cv2.bitwise_not(grid_mask))

    nominal_intervals = _merge_subrow_intervals(ink_only, nominal_intervals, table_top, median_h)

    num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(ink_only, connectivity=8)

    # Map each connected component to its owner nominal row
    comp_owner = np.full(num_labels, -1, dtype=np.int32)
    text_bounds = [[y0, y1] for y0, y1, _ in nominal_intervals]

    for cid in range(1, num_labels):
        area = stats[cid, cv2.CC_STAT_AREA]
        if area < 6:  # ignore speckle noise
            continue
        c_top = table_top + int(stats[cid, cv2.CC_STAT_TOP])
        c_h = int(stats[cid, cv2.CC_STAT_HEIGHT])
        c_bot = c_top + c_h
        cy = table_top + float(centroids[cid, 1])

        best_row = -1
        best_overlap = 0
        for r_idx, (ry0, ry1, _) in enumerate(nominal_intervals):
            ov = max(0, min(c_bot, ry1) - max(c_top, ry0))
            if ov > best_overlap:
                best_overlap = ov
                best_row = r_idx
        if best_row == -1:
            # Fallback to nearest row centroid
            dists = [abs(cy - 0.5 * (ry0 + ry1)) for ry0, ry1, _ in nominal_intervals]
            best_row = int(np.argmin(dists))

        comp_owner[cid] = best_row
        # Expand target row bounds to cover overflowing strokes (capped at 0.85 * median_h)
        max_overflow = int(median_h * 0.85) if median_h > 0 else 60
        if c_top < text_bounds[best_row][0] and (nominal_intervals[best_row][0] - c_top) <= max_overflow:
            text_bounds[best_row][0] = max(0, c_top - 4)
        if c_bot > text_bounds[best_row][1] and (c_bot - nominal_intervals[best_row][1]) <= max_overflow:
            text_bounds[best_row][1] = min(img.shape[0], c_bot + 4)

    # 3. Render Set-of-Mark row strips. Header is passed as text when labels were
    # detected; otherwise fall back to stitching the header strip so the VLM still
    # has column context on low-contrast printed tables.
    usable_labels = [l for l in layout.column_labels if l and l.strip()]
    use_header_strip = len(usable_labels) < 2 and layout.header_y1 > layout.header_y0
    header_strip = img[layout.header_y0:layout.header_y1, x0:x1] if use_header_strip else None
    body_offset_y = (header_strip.shape[0] + 4) if (header_strip is not None and header_strip.size) else 0
    dni_span = layout.dni_col_span
    dx0 = dx1 = None
    if dni_span is not None:
        dx0 = max(0, int(dni_span[0]) - x0)
        dx1 = min(x1 - x0, int(dni_span[1]) - x0)
        if dx1 <= dx0:
            dx0 = dx1 = None
    ctx_pad = int((median_h if median_h > 0 else 50) * context_pad_frac)
    crops: list[RowCrop] = []
    # R-7/R-9: localizar columnas Organización/Ubicación y FIRMA por etiquetas del layout.
    org_col_spans = _column_spans_for_labels(layout, ORG_UBICACION_KEYWORDS)
    firma_col_spans = _column_spans_for_labels(layout, FIRMA_KEYWORDS)

    for idx, ((_, _, flag), (ty0, ty1)) in enumerate(zip(nominal_intervals, text_bounds)):
        # Compute pure ink density inside the target row's ink-adjusted box
        rel_y0 = max(0, ty0 - table_top)
        rel_y1 = min(ink_only.shape[0], ty1 - table_top)
        row_ink = ink_only[rel_y0:rel_y1, :]
        ink_ratio = float(np.count_nonzero(row_ink)) / max(1, row_ink.size)
        is_empty = ink_ratio < empty_ink_thresh

        # R-7: detectar arrastre vertical (marca de repetición) en Organización/Ubicación.
        possible_arrastre = False
        arrastre_column: str | None = None
        arrastre_field: str | None = None
        for label, cx0, cx1 in org_col_spans:
            rx0 = max(0, int(cx0) - x0)
            rx1 = min(row_ink.shape[1], int(cx1) - x0)
            if rx1 <= rx0:
                continue
            if _looks_like_repetition_mark(row_ink[:, rx0:rx1]):
                possible_arrastre = True
                arrastre_column = label
                arrastre_field = _field_for_org_label(label)
                break

        # R-9: densidad de tinta de la columna FIRMA.
        firma_ink_ratio: float | None = None
        if firma_col_spans:
            _flabel, fx0, fx1 = firma_col_spans[0]
            rx0 = max(0, int(fx0) - x0)
            rx1 = min(row_ink.shape[1], int(fx1) - x0)
            if rx1 > rx0:
                firma_ink_ratio = round(_ink_density(row_ink[:, rx0:rx1]), 5)

        y0_ctx = max(0, ty0 - ctx_pad)
        y1_ctx = min(img.shape[0], ty1 + ctx_pad)
        strip = img[y0_ctx:y1_ctx, x0:x1].copy()

        # Dim foreign-row handwriting components in the context halo so VLM doesn't steal them
        ov_top = max(y0_ctx, table_top)
        ov_bot = min(y1_ctx, table_bot)
        if ov_bot > ov_top:
            sub_labels = labels[ov_top - table_top:ov_bot - table_top, :]
            foreign_mask = (sub_labels > 0) & (comp_owner[sub_labels] != idx) & (comp_owner[sub_labels] != -1)
            s_slice = strip[ov_top - y0_ctx:ov_bot - y0_ctx, :]
            s_slice[foreign_mask] = (s_slice[foreign_mask].astype(np.float32) * 0.22 + 255.0 * 0.78).astype(np.uint8)

        # Draw crisp Set-of-Mark target frame around [ty0, ty1]
        box_top = max(0, ty0 - y0_ctx)
        box_bot = min(strip.shape[0] - 1, ty1 - y0_ctx)
        cv2.rectangle(strip, (1, box_top), (strip.shape[1] - 2, box_bot), (0, 120, 255), 2)

        dni_crop = None
        if dx0 is not None and dx1 is not None and box_bot > box_top:
            dni_crop = strip[box_top:box_bot, dx0:dx1].copy()
        stitched = _stitch_header(header_strip, strip) if header_strip is not None else strip
        final_flag = "EMPTY_ROW" if is_empty else flag
        crops.append(
            RowCrop(
                row_index=idx,
                image=stitched,
                y0=ty0,
                y1=ty1,
                height_flag=final_flag,
                ink_ratio=round(ink_ratio, 5),
                is_empty=is_empty,
                body_offset_y=body_offset_y,
                dni_crop=dni_crop,
                column_labels=list(layout.column_labels),
                possible_arrastre_vertical=possible_arrastre,
                arrastre_vertical_column=arrastre_column,
                arrastre_vertical_field=arrastre_field,
                firma_ink_ratio=firma_ink_ratio,
            )
        )

    return crops