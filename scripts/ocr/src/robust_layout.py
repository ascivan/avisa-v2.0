"""
robust_layout.py
=================
Two robustness upgrades requested on top of the existing pipeline:

(a) ORIENTATION CASCADE: instead of trusting one rotation (batch-fixed or
    single-best anchor score), try rotations in order of likelihood,
    validate each with TWO independent signals (printed-anchor keywords +
    an actual table structure being found), and only give up ("pass") once
    every rotation has been tried and none produced a usable page. This
    also naturally handles "page has no data" (a genuinely blank templated
    page still has a legible printed anchor/logo + a detectable empty
    table, so it resolves normally) vs. "page is unreadable in any
    rotation" (truly pass/skip, flagged for manual review, nothing forced).

(b) MULTI-COLUMN FUZZY SCHEMA FINGERPRINT: generalizes the earlier
    single-keyword ("does CORREO appear?") schema check into a configurable
    dictionary of column keywords (easy to extend with new column types --
    e.g. a "RECURSO" / resource-extracted column, or dropping the
    organization-name column -- without touching the detection logic), each
    tested with FUZZY matching rather than exact substring matching.

    DEBUGGED FINDING (tested against the real sample's own OCR output,
    not idealized text): exact keyword matching is too brittle for this
    document. Tesseract (eng-only pack, no spa) reads "INSTITUCION" as
    "ONE SHTUCIONU" / "ORC IGONU" / "ONC TSRTUCONU" -- wildly different
    each time -- and even "DNI" comes back as "BNI" on page 8. A fuzzy
    partial-ratio match (rapidfuzz) against each keyword recovers the
    correct presence/absence on every real page tested.

    SECOND DEBUGGED FINDING: fuzzy OCR scores "flicker" near the match
    threshold even across pages that use the IDENTICAL real template --
    e.g. the "APELLIDOS Y NOMBRES"-order keyword scored 71.0 (just under
    the 72-point cutoff) on page 5 and 73.3 (just over it) on page 8, two
    pages that are otherwise structurally identical. A naive "schema
    fingerprint must match EXACTLY between consecutive pages" rule would
    therefore flicker a false schema-change on essentially every page
    boundary. Fixed by comparing schema vectors with a tolerant HAMMING
    DISTANCE (allow a couple of single-keyword flips before declaring a
    real schema change) instead of exact equality -- verified against the
    real sample: page5-vs-page8 (same real template) differ in only 1 of 12
    keyword flags; page8-vs-page14 (genuinely different real template)
    differ in 3 of 12, and page1-vs-page5 (genuinely different) differ in
    8 of 12. A tolerance of 2 cleanly separates noise from real change on
    this document.
"""
from __future__ import annotations

import logging
import re
import time
import unicodedata
from dataclasses import asdict, dataclass, field

import numpy as np
try:
    from rapidfuzz import fuzz as _rf_fuzz
    def _partial_ratio(a: str, b: str) -> float:
        return float(_rf_fuzz.partial_ratio(a, b))
except ImportError:
    from difflib import SequenceMatcher
    def _partial_ratio(a: str, b: str) -> float:
        if not a or not b:
            return 0.0
        if len(a) > len(b):
            a, b = b, a
        la, lb = len(a), len(b)
        best = 0.0
        for i in range(lb - la + 1):
            r = SequenceMatcher(None, a, b[i:i + la]).ratio() * 100.0
            if r > best:
                best = r
        return best

from preprocess import (
    rotate_ccw, table_body_ink_ratio, _tesseract_text, deskew, apply_skew,
    anchor_score_for_rotation, rank_rotations_cv, DEFAULT_BLANK_INK_THRESHOLD,
)
from segment import find_table, _ocr_header_text, TableLayout

_LOG = logging.getLogger("ocr.layout")

# --- (a) Orientation cascade ------------------------------------------------


@dataclass
class PageResolution:
    page_num: int
    rotation: int
    image: np.ndarray
    anchor_score: float
    has_table: bool
    is_blank: bool
    status: str  # "OK" | "BLANK" | "OK_NO_TABLE_DETECTED" | "UNRESOLVED_PASS"
    tried_rotations: list[int] = field(default_factory=list)
    layout: TableLayout | None = None
    skew_deg: float = 0.0                          # tilt removed after rotation (camera photos)
    schema_vector: dict | None = None              # keyword-presence vector (e.g. DNI column present?)
    header_ocr_text: str = ""                      # raw OCR of the header band (for metadata salvage)

    @property
    def usable(self) -> bool:
        """True only if a real table was found (not the TableLayout(0,0,[],...) 'UNKNOWN' fallback)."""
        lay = self.layout
        if self.status not in ("OK", "OK_PARTIAL_TABLE") or lay is None:
            return False
        has_header = lay.header_y1 > lay.header_y0 or lay.is_partial
        return has_header and len(lay.row_boundaries) >= 2 and lay.table_x1 > lay.table_x0


def _anchor_score_for_rotation(img: np.ndarray, band_frac: float = 0.30) -> float:
    return anchor_score_for_rotation(img, band_frac=band_frac)


def resolve_page_orientation(
    raw_img: np.ndarray,
    page_num: int,
    dpi: int = 300,
    preferred_rotation: int | None = None,
    blank_ink_threshold: float = DEFAULT_BLANK_INK_THRESHOLD,
) -> PageResolution:
    """
    Try rotations in order [preferred_rotation (if given), then the other
    three], stopping at the first rotation where BOTH an anchor keyword is
    found AND a table structure is detected. If a rotation finds the anchor
    but no table (e.g. a genuinely different/damaged page), it's kept as a
    fallback candidate but the cascade keeps trying other rotations first.
    Only if NOTHING across all 4 rotations shows an anchor or a table does
    the page get marked UNRESOLVED_PASS -- skipped from extraction, not
    forced into a guessed rotation.
    """
    cv_order = rank_rotations_cv(raw_img)
    order = [preferred_rotation] if preferred_rotation is not None else []
    order += [r for r in cv_order if r != preferred_rotation]
    order += [r for r in (0, 90, 180, 270) if r not in order]

    best_fallback: PageResolution | None = None
    tried = []

    for rot in order:
        tried.append(rot)
        upright = rotate_ccw(raw_img, rot)
        anchor_score = _anchor_score_for_rotation(upright)
        upright, skew = deskew(upright)
        layout = find_table(upright, dpi=dpi)
        has_table = (
            len(layout.row_boundaries) >= 2
            and (layout.header_y1 > layout.header_y0 or layout.is_partial)
            and layout.table_x1 > layout.table_x0
        )

        if anchor_score >= 1.0 and has_table:
            if layout.is_partial:
                # A clipped fragment can have very low ink ratio yet contain real rows;
                # never blank-gate a partial table.
                status = "OK_PARTIAL_TABLE"
            else:
                ink = table_body_ink_ratio(upright)
                status = "BLANK" if ink < blank_ink_threshold else "OK"
            return PageResolution(page_num, rot, upright, anchor_score, has_table,
                                   status == "BLANK", status, list(tried), layout, skew_deg=skew)

        # Keep the best partial match seen so far as a fallback, but keep
        # trying other rotations first -- this is the "sigue volteando"
        # requirement: don't settle for a weak signal if a later rotation
        # might be fully valid.
        if anchor_score >= 1.0 or has_table:
            cand_status = "OK_NO_TABLE_DETECTED" if not has_table else (
                "OK_PARTIAL_TABLE" if layout.is_partial else "OK")
            candidate = PageResolution(page_num, rot, upright, anchor_score, has_table,
                                        False, cand_status, list(tried), layout, skew_deg=skew)
            if best_fallback is None or (anchor_score, has_table) > (best_fallback.anchor_score, best_fallback.has_table):
                best_fallback = candidate

    if best_fallback is not None:
        best_fallback.tried_rotations = list(tried)
        return best_fallback

    # Nothing usable in any of the 4 rotations: pass, don't guess.
    fallback_img = rotate_ccw(raw_img, order[0])
    return PageResolution(page_num, order[0], fallback_img, 0.0, False, False,
                           "UNRESOLVED_PASS", list(tried), None)


# --- (b) Fuzzy multi-column schema fingerprint ------------------------------

# Extend this dict for new column types (e.g. a future "resource extracted"
# column, or a template missing the organization-name column) without
# touching any detection logic below.
SCHEMA_KEYWORDS: dict[str, str] = {
    "CORREO": "CORREO",
    "CALETA": "CALETA",
    "REGION": "REGION",
    "DISTRITO": "DISTRITO",
    "ORGANIZACION": "ORGANIZACION",
    "INSTITUCION": "INSTITUCION",
    "FIRMA": "FIRMA",
    "CELULAR": "CELULAR",
    "CARGO": "CARGO",
    "DNI": "DNI",
    "APELLIDOS_NOMBRES_ORDER": "APELLIDOS Y NOMBRES",
    "NOMBRES_APELLIDOS_ORDER": "NOMBRES Y APELLIDOS",
}

FUZZY_MATCH_THRESHOLD = 72
HAMMING_TOLERANCE = 2  # max differing keyword-flags before declaring a real schema change


def _norm_ocr_text(text: str) -> str:
    no_acc = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", no_acc.upper()).strip()


def _fuzzy_present(text: str, keyword: str, threshold: int = FUZZY_MATCH_THRESHOLD) -> bool:
    """Word-aware fuzzy keyword presence: compares whole words / word n-grams so a
    short keyword like DNI cannot match across unrelated words (e.g. APELLIDOS DIRECCION)."""
    words = re.findall(r"[A-Z0-9]+", _norm_ocr_text(text))
    kw_tokens = re.findall(r"[A-Z0-9]+", _norm_ocr_text(keyword))
    if not words or not kw_tokens:
        return False
    if len(kw_tokens) == 1:
        kw = kw_tokens[0]
        for w in words:
            if w == kw:
                return True
            if abs(len(w) - len(kw)) <= 1:
                if _partial_ratio(kw, w) >= threshold or _partial_ratio(w, kw) >= threshold:
                    return True
        return False
    n = len(kw_tokens)
    kw_phrase = " ".join(kw_tokens)
    for i in range(0, len(words) - n + 1):
        phrase = " ".join(words[i:i + n])
        if _partial_ratio(kw_phrase, phrase) >= threshold:
            return True
    return False


def compute_schema_vector(header_text: str, keywords: dict[str, str] = SCHEMA_KEYWORDS) -> dict[str, bool]:
    text = header_text.upper()
    return {name: _fuzzy_present(text, kw) for name, kw in keywords.items()}


def schema_has_keyword(vec: dict[str, bool] | None, keyword: str) -> bool:
    """Look up a schema keyword by its configured label (e.g. 'DNI') without hardcoding the key name."""
    if not vec:
        return False
    target = keyword.upper()
    for key, label in SCHEMA_KEYWORDS.items():
        if label.upper() == target:
            return bool(vec.get(key, False))
    return False


def schema_hamming_distance(a: dict[str, bool], b: dict[str, bool]) -> int:
    keys = set(a) | set(b)
    return sum(1 for k in keys if a.get(k, False) != b.get(k, False))


def schema_label(vec: dict[str, bool]) -> str:
    present = sorted(k for k, v in vec.items() if v)
    return "+".join(present) if present else "NO_KEYWORDS_DETECTED"


@dataclass
class TableTypeRun:
    run_id: int
    pages: list[int] = field(default_factory=list)
    representative_vector: dict[str, bool] = field(default_factory=dict)
    label: str = ""
    low_confidence_boundaries: list[int] = field(default_factory=list)  # pages where the split was a close call


def group_table_type_runs(
    page_schema_vectors: list[tuple[int, dict[str, bool] | None]],  # (page_num, vector or None if blank/unresolved)
    tolerance: int = HAMMING_TOLERANCE,
) -> list[TableTypeRun]:
    """
    Answers "identificar el tipo de tabla y por cuántas páginas se extiende
    el mismo tipo" directly: groups consecutive pages into runs of the same
    table template using a NOISE-TOLERANT comparison (Hamming distance, see
    module docstring) instead of exact fingerprint equality, which would
    flicker on OCR noise between pages of the identical real template.

    Blank/unresolved pages (vector=None) do not break a run by themselves --
    they're skipped when comparing neighbors (a blank page between two pages
    of the same template is not a template change) but ARE recorded inside
    whichever run they fall into, for downstream bookkeeping.
    """
    runs: list[TableTypeRun] = []
    real_pages_by_run: list[list[int]] = []
    current: TableTypeRun | None = None
    current_real_pages: list[int] = []
    last_real_vector: dict[str, bool] | None = None

    for page_num, vec in page_schema_vectors:
        if vec is None:
            if current is not None:
                current.pages.append(page_num)
            continue

        if current is None:
            current = TableTypeRun(run_id=1, pages=[page_num], representative_vector=vec, label=schema_label(vec))
            current_real_pages = [page_num]
            last_real_vector = vec
            continue

        dist = schema_hamming_distance(last_real_vector, vec) if last_real_vector else 0
        if dist <= tolerance:
            current.pages.append(page_num)
            current_real_pages.append(page_num)
            if tolerance // 2 < dist <= tolerance:
                current.low_confidence_boundaries.append(page_num)
            last_real_vector = vec
        else:
            runs.append(current)
            real_pages_by_run.append(current_real_pages)
            current = TableTypeRun(run_id=len(runs) + 1, pages=[page_num], representative_vector=vec,
                                    label=schema_label(vec))
            current_real_pages = [page_num]
            last_real_vector = vec

    if current is not None:
        runs.append(current)
        real_pages_by_run.append(current_real_pages)

    # R-1: un run con una sola página real es un corte dudoso del detector de esquema;
    # se registra esa página en low_confidence_boundaries para habilitar la consolidación
    # entre runs adyacentes (caso real: pág. 24, run 10 etiqueta FIRMA).
    for run, real_pages in zip(runs, real_pages_by_run):
        if len(real_pages) == 1 and real_pages[0] not in run.low_confidence_boundaries:
            run.low_confidence_boundaries.append(real_pages[0])

    return runs


def low_confidence_boundary_pages(type_runs: list[TableTypeRun]) -> set[int]:
    """Devuelve las páginas marcadas como frontera de baja confianza por
    group_table_type_runs() (R-1: señal de continuidad para consolidar eventos entre runs)."""
    pages: set[int] = set()
    for run in type_runs:
        pages.update(run.low_confidence_boundaries)
    return pages


# --- Integration point for pipeline.py --------------------------------------

def _res_to_payload(res: "PageResolution", vec: dict | None, header_text: str) -> dict:
    """JSON-safe snapshot of everything except the image (re-derived by re-rotating the raw page)."""
    return {
        "rotation": res.rotation, "anchor_score": res.anchor_score, "has_table": res.has_table,
        "is_blank": res.is_blank, "status": res.status, "tried_rotations": res.tried_rotations,
        "layout": asdict(res.layout) if res.layout is not None else None,
        "skew_deg": res.skew_deg,
        "schema_vector": vec, "header_ocr_text": header_text,
    }


def _payload_to_res(page_num: int, raw_img: np.ndarray, p: dict) -> "PageResolution":
    lay = TableLayout(**p["layout"]) if p["layout"] is not None else None
    skew = float(p.get("skew_deg", 0.0))
    return PageResolution(page_num, p["rotation"], apply_skew(rotate_ccw(raw_img, p["rotation"]), skew),
                          p["anchor_score"], p["has_table"], p["is_blank"], p["status"],
                          p["tried_rotations"], lay, skew_deg=skew, schema_vector=p.get("schema_vector"),
                          header_ocr_text=p.get("header_ocr_text", ""))


def resolve_batch_layout(
    raw_pages: list[tuple[int, np.ndarray]],
    dpi: int = 300,
    batch_preferred_rotation: int | None = 90,
    cache=None,
    page_hashes: dict[int, str] | None = None,
    log=None,
) -> tuple[list[PageResolution], list[TableTypeRun]]:
    """
    Orientation cascade + schema vector per page, then grouping into table-type runs.

    Idempotency: the expensive per-page work (rotation cascade -> Tesseract anchor
    OCR, table search, header-band OCR) is cached by the page's PIXEL hash plus a
    fingerprint of dpi / preferred rotation / keyword table / the source of the
    layout modules. Re-running costs only re-rotating the cached pages. Run
    grouping is recomputed every time (cheap and deterministic).

    Pages are never silently dropped: UNRESOLVED_PASS, BLANK and
    OK_NO_TABLE_DETECTED pages are all logged and get a `None` schema vector.
    """
    from cache import hash_image, code_version, fingerprint
    fp = fingerprint(dpi=dpi, pref=batch_preferred_rotation, kw=SCHEMA_KEYWORDS,
                     thr=FUZZY_MATCH_THRESHOLD,
                     code=code_version("segment.py", "robust_layout.py", "preprocess.py"))
    resolutions: list[PageResolution] = []
    page_vectors: list[tuple[int, dict[str, bool] | None]] = []

    for page_num, img in raw_pages:
        t = time.perf_counter()
        key = f"{(page_hashes or {}).get(page_num) or hash_image(img)}-{fp}"
        payload = cache.get("layout", key) if cache is not None else None
        source = "cache" if payload is not None else "computed"

        if payload is not None:
            res = _payload_to_res(page_num, img, payload)
            vec = payload["schema_vector"]
        else:
            res = resolve_page_orientation(img, page_num, dpi=dpi, preferred_rotation=batch_preferred_rotation)
            vec, text = None, ""
            if res.usable:
                text = res.layout.header_text or _ocr_header_text(
                    res.image, res.layout.header_y0, res.layout.header_y1,
                    res.layout.table_x0, res.layout.table_x1)
                vec = compute_schema_vector(text)
            res.header_ocr_text = text
            if cache is not None:
                cache.put("layout", key, _res_to_payload(res, vec, text))

        res.schema_vector = vec
        resolutions.append(res)
        page_vectors.append((res.page_num, vec if res.usable else None))

        msg = (f"page {res.page_num}: status={res.status} rot={res.rotation} usable={res.usable} "
               f"anchor={res.anchor_score} tried={res.tried_rotations} source={source}")
        if res.status == "UNRESOLVED_PASS":
            _LOG.warning("%s -- no anchor text or table in any orientation; skipped, flagged for manual review", msg)
        elif res.status == "OK_NO_TABLE_DETECTED":
            _LOG.warning("%s -- anchor text found but no table; skipped, flagged for manual review", msg)
        else:
            _LOG.info(msg)
        if log is not None:
            lay = res.layout
            log.event("layout_page", page=res.page_num, status=res.status, rotation=res.rotation,
                      usable=res.usable, anchor_score=res.anchor_score, tried_rotations=res.tried_rotations,
                      is_blank=res.is_blank, source=source, seconds=round(time.perf_counter() - t, 3),
                      schema_fingerprint=lay.schema_fingerprint if lay else None,
                      column_count=lay.column_count if lay else None,
                      header_band=[lay.header_y0, lay.header_y1] if lay else None,
                      n_row_boundaries=len(lay.row_boundaries) if lay else 0,
                      schema_vector=vec)

    type_runs = group_table_type_runs(page_vectors)
    if log is not None:
        for tr in type_runs:
            log.event("table_type_run", run_id=tr.run_id, label=tr.label, pages=tr.pages,
                      low_confidence_boundaries=tr.low_confidence_boundaries)
    _LOG.info("table-type runs: %s", [(tr.label, tr.pages) for tr in type_runs])
    return resolutions, type_runs
