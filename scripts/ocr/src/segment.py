"""
segment.py
==========
Stage 1: locate the table, detect the column-header strip (dark or gridded),
extract the metadata header crop (Fecha/Lugar/Tema), infer template column
schema, and cut ink-aware Set-of-Mark row strips.
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

MIN_ROW_HEIGHT_PX_AT_200DPI = 40


@dataclass
class TableLayout:
    header_y0: int
    header_y1: int
    row_boundaries: list[int]  # y-coordinates, len = n_rows + 1
    table_x0: int
    table_x1: int
    column_count: int
    schema_fingerprint: str    # "9_COL_CON_CORREO" | "8_COL_SIN_CORREO" | "UNKNOWN"


@dataclass
class RowCrop:
    row_index: int
    image: np.ndarray          # header strip stitched above the Set-of-Mark row strip
    y0: int
    y1: int
    height_flag: str           # "OK" | "TALL_SUSPECT_MERGED_ROWS" | "SHORT_SUSPECT_NOISE" | "EMPTY_ROW"
    ink_ratio: float = 1.0
    is_empty: bool = False


def _binarize(gray: np.ndarray) -> np.ndarray:
    return cv2.adaptiveThreshold(~gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)


def _extract_grid_masks(bw: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Separate horizontal and vertical printed table lines from handwriting ink."""
    h, w = bw.shape
    h_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (max(w // 20, 1), 1))
    v_struct = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(h // 25, 1)))
    horiz = cv2.dilate(cv2.erode(bw, h_struct), h_struct)
    vert = cv2.dilate(cv2.erode(bw, v_struct), v_struct)
    return horiz, vert


def _horizontal_line_ys_from_mask(horiz: np.ndarray, min_sep: int) -> list[int]:
    row_sums = horiz.sum(axis=1)
    if row_sums.max() == 0:
        return []
    thresh = row_sums.max() * 0.30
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


def _ocr_header_text(img_bgr: np.ndarray, y0: int, y1: int, x0: int, x1: int) -> str:
    import subprocess, tempfile
    h, w = img_bgr.shape[:2]
    y0, y1 = max(0, y0), min(h, y1)
    x0, x1 = max(0, x0), min(w, x1)
    if y1 - y0 < 5 or x1 - x0 < 5:      # layout fallback (0,0,...) or degenerate band: nothing to OCR
        return ""
    crop = img_bgr[y0:y1, x0:x1]
    with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
        cv2.imwrite(tmp.name, crop)
        try:
            result = subprocess.run(
                ["tesseract", tmp.name, "-", "--psm", "6", "-l", "eng"],
                capture_output=True, text=True, timeout=15,
            )
            return result.stdout.upper()
        except Exception:
            return ""


def _detect_column_schema(bw: np.ndarray, layout_y1: int, last_y: int, x0: int, x1: int, dpi: int,
                           img_bgr: np.ndarray | None = None, header_y0: int = 0) -> tuple[int, str]:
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
        return 0, "UNKNOWN"

    n_cols = 0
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
                n_cols = max(0, len(v_lines) - 1)

    if img_bgr is None:
        return n_cols, f"{n_cols}_COL_UNKNOWN_NO_OCR"

    text = _ocr_header_text(img_bgr, header_y0, layout_y1, x0, x1)
    if "CORREO" in text:
        return n_cols, "9_COL_CON_CORREO"
    if "CALETA" in text:
        return n_cols, "8_COL_SIN_CORREO"
    if "REGION" in text or "REGIÓN" in text:
        return n_cols, "7_COL_REGION_ONLY"
    return n_cols, f"{n_cols}_COL_OTRO"


def _find_header_band(
    gray: np.ndarray,
    horiz_lines: np.ndarray,
    x0: int,
    x1: int,
    search_from_frac: float = 0.12,
    dark_thresh: int = 165,
    min_band_px: int = 15,
) -> tuple[int, int] | None:
    """Locate the dark column-header bar, falling back to the top horizontal
    grid band if the scan is overexposed or unshaded."""
    h = gray.shape[0]
    band = gray[:, x0:x1]
    row_means = band.mean(axis=1)
    start_y = int(h * search_from_frac)
    is_dark = row_means < dark_thresh
    y = start_y
    while y < int(h * 0.45):
        if is_dark[y]:
            run_start = y
            while y < h and is_dark[y]:
                y += 1
            if y - run_start >= min_band_px:
                return run_start, y
        else:
            y += 1

    # Fallback: use the first two horizontal grid lines below the institutional header
    top_lines = [ly for ly in horiz_lines if ly >= start_y]
    if len(top_lines) >= 2 and (top_lines[1] - top_lines[0]) >= min_band_px:
        return top_lines[0], top_lines[1]
    return None


def find_table(img: np.ndarray, dpi: int = 300) -> TableLayout:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    bw = _binarize(gray)
    horiz, vert = _extract_grid_masks(bw)
    x0, x1 = _vertical_table_extent(vert)

    min_sep = max(20, int(MIN_ROW_HEIGHT_PX_AT_200DPI * dpi / 200.0))
    lines = _horizontal_line_ys_from_mask(horiz, min_sep=min_sep)

    min_band = max(15, int(15 * dpi / 200.0))
    header_span = _find_header_band(gray, lines, x0, x1, min_band_px=min_band)
    if header_span is None:
        return TableLayout(0, 0, [], x0, x1, 0, "UNKNOWN")
    header_y0, header_y1 = header_span

    row_boundaries = [header_y1] + [y for y in lines if y > header_y1 + 5]
    last_y = row_boundaries[-1] if row_boundaries else header_y1
    n_cols, schema_fp = _detect_column_schema(bw, header_y1, last_y, x0, x1, dpi=dpi,
                                               img_bgr=img, header_y0=header_y0)

    return TableLayout(
        header_y0=header_y0,
        header_y1=header_y1,
        row_boundaries=row_boundaries,
        table_x0=x0,
        table_x1=x1,
        column_count=n_cols,
        schema_fingerprint=schema_fp,
    )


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


def cut_rows(
    img: np.ndarray,
    layout: TableLayout,
    context_pad_frac: float = 0.25,
    empty_ink_thresh: float = 0.004,
) -> list[RowCrop]:
    """
    Text-first + Grid-second row cutter with Set-of-Mark visual highlighting:
    1. Removes printed grid lines to isolate pure handwriting connected components.
    2. Assigns every handwriting stroke to its nominal row by vertical overlap,
       expanding row bounds dynamically to include overflowing ascenders/descenders.
    3. Includes a 25% context halo while dimming foreign-row strokes and framing
       the target row so the VLM reads overflowing text without stealing neighbor cells.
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
        if median_h > 0 and row_h > 1.7 * median_h:
            sub_spans = _split_tall_interval(img[y0:y1, layout.table_x0:layout.table_x1], y0, y1, median_h)
            for sy0, sy1 in sub_spans:
                nominal_intervals.append((sy0, sy1, "OK"))
        else:
            flag = "SHORT_SUSPECT_NOISE" if (median_h > 0 and row_h < 0.5 * median_h) else "OK"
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

    # 3. Render Set-of-Mark row strips with header stitched on top
    header_strip = img[layout.header_y0:layout.header_y1, x0:x1]
    ctx_pad = int((median_h if median_h > 0 else 50) * context_pad_frac)
    crops: list[RowCrop] = []

    for idx, ((_, _, flag), (ty0, ty1)) in enumerate(zip(nominal_intervals, text_bounds)):
        # Compute pure ink density inside the target row's ink-adjusted box
        rel_y0 = max(0, ty0 - table_top)
        rel_y1 = min(ink_only.shape[0], ty1 - table_top)
        row_ink = ink_only[rel_y0:rel_y1, :]
        ink_ratio = float(np.count_nonzero(row_ink)) / max(1, row_ink.size)
        is_empty = ink_ratio < empty_ink_thresh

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

        stitched = _stitch_header(header_strip, strip)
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
            )
        )

    return crops