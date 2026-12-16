"""
event_partition.py
==================
Groups consecutive pages into the same "event" (Fecha/Lugar/Tema) using the
4-case merge decision tree, upgraded with:
- 3-part Event Fingerprint (fecha, lugar, tema)
- Correlative row-number (`N°`) reset detection across dateless sheets
- Bidirectional bridging (`i-1` and `i+1`) for dateless continuation pages
  sandwiched between pages of the same dated session.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from difflib import SequenceMatcher
import os
import re
import unicodedata


def _strip_accents(s: str) -> str:
    """Elimina diacríticos para comparar texto OCR de forma estable (R-5)."""
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def _normalize_text(s: str | None) -> str:
    """Normaliza a mayúsculas sin acentos para la similitud robusta a OCR (R-5)."""
    if not s:
        return ""
    return _strip_accents(s).upper().strip()


def _token_set_ratio_fallback(a: str, b: str) -> float:
    """Fallback de token_set_ratio con SequenceMatcher si rapidfuzz no está disponible (R-5)."""
    ta = sorted(set(a.split()))
    tb = sorted(set(b.split()))
    if not ta or not tb:
        return 0.0
    inter = sorted(set(ta) & set(tb))
    diff_ab = sorted(set(ta) - set(tb))
    diff_ba = sorted(set(tb) - set(ta))
    s_inter = " ".join(inter)
    s1 = (s_inter + " " + " ".join(diff_ab)).strip()
    s2 = (s_inter + " " + " ".join(diff_ba)).strip()
    r1 = SequenceMatcher(None, s_inter, s1).ratio() * 100.0 if s_inter else 0.0
    r2 = SequenceMatcher(None, s_inter, s2).ratio() * 100.0 if s_inter else 0.0
    r3 = SequenceMatcher(None, s1, s2).ratio() * 100.0
    return max(r1, r2, r3)


def _similar(a: str | None, b: str | None) -> float:
    """Similitud robusta a ruido OCR (R-5): rapidfuzz token_set_ratio sobre texto
    normalizado (sin acentos, mayúsculas), con fallback a SequenceMatcher."""
    if not a or not b:
        return 0.0
    na, nb = _normalize_text(a), _normalize_text(b)
    if not na or not nb:
        return 0.0
    try:
        from rapidfuzz import fuzz
        return float(fuzz.token_set_ratio(na, nb)) / 100.0
    except ImportError:
        return _token_set_ratio_fallback(na, nb) / 100.0


def _month_day(iso: str | None) -> tuple[int, int] | None:
    if not iso:
        return None
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", iso)
    if not m:
        return None
    return int(m.group(2)), int(m.group(3))


@dataclass
class PageHeader:
    page_num: int
    schema_fingerprint: str  # e.g. "9_COL_CON_CORREO" / "8_COL_SIN_CORREO"
    fecha_iso: str | None
    lugar: str | None
    tema: str | None
    is_blank: bool = False
    first_row_num: int | None = None
    last_row_num: int | None = None
    warnings: list[str] = field(default_factory=list)
    fecha_md: str | None = None  # "MM-DD" when the sheet has a date but no year


@dataclass
class EventPartition:
    event_id: int
    fecha_iso: str | None
    lugar: str | None
    tema: str | None
    pages: list[int] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    inference_fanout: int = 0  # R-6: páginas que dependen de una fecha no leída directamente por el VLM


MERGE_SIMILARITY_THRESHOLD = 0.80
DEFAULT_LOW_SIMILARITY_THRESHOLD = 0.55
DEFAULT_INFERENCE_FANOUT_THRESHOLD = 5


def _low_similarity_threshold() -> float:
    """Umbral relajado configurable para Caso 3 con mes/día coincidente (R-5)."""
    return float(os.environ.get("OCR_LOW_SIMILARITY_THRESHOLD", str(DEFAULT_LOW_SIMILARITY_THRESHOLD)))


def _inference_fanout_threshold() -> int:
    """Umbral configurable de páginas dependientes de una inferencia de fecha (R-6)."""
    return int(os.environ.get("OCR_INFERENCE_FANOUT_THRESHOLD", str(DEFAULT_INFERENCE_FANOUT_THRESHOLD)))


def _is_row_number_reset(prev: PageHeader, cur: PageHeader) -> bool:
    """True when correlative `N°` restarts at 1..2 after a previous sheet reached >= 4."""
    if prev.last_row_num is None or cur.first_row_num is None:
        return False
    return prev.last_row_num >= 4 and cur.first_row_num <= 2


def _attach_page(event: EventPartition, header: PageHeader) -> None:
    event.pages.append(header.page_num)
    for w in header.warnings:
        event.warnings.append(f"page {header.page_num}: {w}")


def partition_events(headers: list[PageHeader]) -> list[EventPartition]:
    headers = [h for h in headers if not h.is_blank]
    if not headers:
        return []

    events: list[EventPartition] = []
    current = EventPartition(
        event_id=1, fecha_iso=headers[0].fecha_iso, lugar=headers[0].lugar,
        tema=headers[0].tema, pages=[headers[0].page_num],
        warnings=[f"page {headers[0].page_num}: {w}" for w in headers[0].warnings],
    )

    n = len(headers)
    for idx in range(1, n):
        prev = headers[idx - 1]
        cur = headers[idx]
        nxt = headers[idx + 1] if (idx + 1) < n else None

        same_date = (cur.fecha_iso is not None and cur.fecha_iso == current.fecha_iso)
        no_date = cur.fecha_iso is None
        event_sim = (_similar(cur.lugar, current.lugar) + _similar(cur.tema, current.tema)) / 2.0

        if same_date:
            # Case 1: exact_date_match
            _attach_page(current, cur)

        elif no_date:
            # Case 2: no_date_on_header
            # 2a. Explicit correlative `N°` reset (e.g. ...14 -> 1): unambiguously a new sheet/session
            if _is_row_number_reset(prev, cur):
                current.warnings.append(
                    f"page {cur.page_num}: UNANCHORED_EVENT (no date, correlative N° reset "
                    f"from {prev.last_row_num} to {cur.first_row_num})"
                )
                events.append(current)
                current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                          lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])

            # 2b. Bidirectional bridge: dateless page sandwiched between `current` and `nxt`
            # sharing the exact same date (e.g. page 36 between pages 35 and 37) with no N° reset
            elif (
                current.fecha_iso is not None
                and nxt is not None
                and nxt.fecha_iso == current.fecha_iso
                and not _is_row_number_reset(cur, nxt)
            ):
                _attach_page(current, cur)
                current.warnings.append(
                    f"page {cur.page_num}: BRIDGED_DATELESS_PAGE (sin fecha, puenteado entre "
                    f"p.{prev.page_num} y p.{nxt.page_num} con fecha {current.fecha_iso})"
                )

            # 2c. Forward anchor: current event started without a date, and `nxt` supplies the date
            # on the same template without a correlative N° reset
            elif (
                current.fecha_iso is None
                and nxt is not None
                and nxt.fecha_iso is not None
                and cur.schema_fingerprint == nxt.schema_fingerprint
                and not _is_row_number_reset(cur, nxt)
            ):
                current.fecha_iso = nxt.fecha_iso
                current.lugar = current.lugar or nxt.lugar
                current.tema = current.tema or nxt.tema
                _attach_page(current, cur)
                current.warnings.append(
                    f"page {cur.page_num}: FORWARD_ANCHORED_EVENT (fecha heredada de p.{nxt.page_num}: {nxt.fecha_iso})"
                )

            # 2d. Standard same-schema continuation vs. unanchored template change
            elif cur.schema_fingerprint == prev.schema_fingerprint:
                _attach_page(current, cur)
            else:
                current.warnings.append(
                    f"page {cur.page_num}: UNANCHORED_EVENT (no date, schema changed "
                    f"from {prev.schema_fingerprint} to {cur.schema_fingerprint})"
                )
                events.append(current)
                current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                          lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])

        else:
            md_cur = _month_day(cur.fecha_iso)
            md_evt = _month_day(current.fecha_iso)
            md_match = md_cur is not None and md_cur == md_evt
            physically_consecutive = cur.page_num == prev.page_num + 1
            low_threshold = _low_similarity_threshold()
            low_sim_relaxed = (
                event_sim < MERGE_SIMILARITY_THRESHOLD
                and md_match
                and physically_consecutive
                and event_sim >= low_threshold
            )
            if event_sim >= MERGE_SIMILARITY_THRESHOLD or low_sim_relaxed:
                # Case 3: date_mismatch_but_event_match -- conservative year repair only when
                # month/day match AND Lugar/Tema match >= 0.80 (or relaxed threshold R-5).
                if md_match:
                    md_label = f"{md_cur[0]:02d}-{md_cur[1]:02d}" if md_cur is not None else ""
                    if low_sim_relaxed:
                        current.warnings.append(
                            f"page {cur.page_num}: HEADER_YEAR_CORRECTED_LOW_SIMILARITY "
                            f"({cur.fecha_iso} -> {current.fecha_iso}, mes/día "
                            f"{md_label} coincide y páginas consecutivas; "
                            f"Lugar/Tema similarity={event_sim:.2f} < "
                            f"{MERGE_SIMILARITY_THRESHOLD:.2f}, umbral relajado {low_threshold:.2f})"
                        )
                    else:
                        current.warnings.append(
                            f"page {cur.page_num}: HEADER_YEAR_CORRECTED "
                            f"({cur.fecha_iso} -> {current.fecha_iso}, matched on Lugar/Tema "
                            f"similarity={event_sim:.2f})"
                        )
                    _attach_page(current, cur)
                else:
                    current.warnings.append(
                        f"page {cur.page_num}: date differs and month/day don't match "
                        f"despite high Lugar/Tema similarity ({event_sim:.2f}) -- "
                        f"starting a new event rather than guessing."
                    )
                    events.append(current)
                    current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                              lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])
            else:
                # Case 4: distinct_event
                events.append(current)
                current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                          lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])

    events.append(current)
    return events


def flag_year_outliers(events: list[EventPartition], min_events: int = 4) -> None:
    """Flag (never silently correct) events whose year differs from the batch's modal year: the sample
    has 2016/2020/2022/2024 dates inside a 2026 batch, which are most likely misread digits but could
    also be genuine old sheets. Adds a YEAR_OUTLIER warning so score_event() lowers trust."""
    from collections import Counter
    years = [e.fecha_iso[:4] for e in events if e.fecha_iso]
    if len(years) < min_events:
        return
    modal, _ = Counter(years).most_common(1)[0]
    for e in events:
        if e.fecha_iso and e.fecha_iso[:4] != modal:
            e.warnings.append(f"YEAR_OUTLIER: {e.fecha_iso} vs año modal del lote {modal} (verificar contra el papel)")


def _event_edge_header(event: EventPartition, headers_by_page: dict[int, PageHeader],
                       first: bool) -> PageHeader | None:
    """Devuelve la cabecera de la primera o última página de un evento (R-1)."""
    if not event.pages:
        return None
    page = event.pages[0] if first else event.pages[-1]
    return headers_by_page.get(page)


def _correlative_continuous(ev_a: EventPartition, ev_b: EventPartition,
                            headers_by_page: dict[int, PageHeader]) -> bool:
    """Señal (b) de R-1: último last_row_num de ev_a + 1 ≈ primer first_row_num de ev_b.

    Exige correlativos plausibles (ambos >= 2) para no aceptar lecturas OCR espurias
    como `1` en páginas consecutivas (R-1: el evento 14 no debe absorber páginas 22-23
    por un correlativo espurio 1→1). Mantiene la tolerancia ±1 para correlativos reales.
    """
    last_num: int | None = None
    for page in reversed(ev_a.pages):
        hdr = headers_by_page.get(page)
        if hdr is not None and hdr.last_row_num is not None:
            last_num = hdr.last_row_num
            break
    first_num: int | None = None
    for page in ev_b.pages:
        hdr = headers_by_page.get(page)
        if hdr is not None and hdr.first_row_num is not None:
            first_num = hdr.first_row_num
            break
    if last_num is None or first_num is None:
        return False
    # R-1: descartar correlativos implausibles (p. ej. 1→1 devuelto por OCR).
    if last_num < 2 or first_num < 2:
        return False
    return abs((last_num + 1) - first_num) <= 1


def _cross_run_continuity_reason(ev_a: EventPartition, ev_b: EventPartition,
                                 headers_by_page: dict[int, PageHeader],
                                 low_confidence_pages: set[int]) -> str | None:
    """Señales de seguridad de R-1 para fusionar eventos entre TableTypeRuns contiguos."""
    if ev_a.fecha_iso is not None and ev_a.fecha_iso == ev_b.fecha_iso:
        return f"fecha idéntica {ev_a.fecha_iso}"
    if _correlative_continuous(ev_a, ev_b, headers_by_page):
        return "correlativo continuo"
    if len(ev_b.pages) == 1 and ev_b.pages[0] in low_confidence_pages:
        return f"página {ev_b.pages[0]} en low_confidence_boundaries"
    return None


def _decide_cross_run_merge(
    ev_a: EventPartition,
    ev_b: EventPartition,
    headers_by_page: dict[int, PageHeader],
    low_confidence_pages: set[int],
) -> tuple[bool, str, list[str], dict[str, str | None]]:
    """Evalúa el árbol de 4 casos de partition_events() para dos eventos de runs contiguos (R-1).

    Devuelve (fusionar, motivo, warnings_extra, actualizaciones_metadata). No exige que ambos
    eventos pertenezcan al mismo TableTypeRun, pero sí una señal de continuidad de seguridad.
    """
    signal_reason = _cross_run_continuity_reason(ev_a, ev_b, headers_by_page, low_confidence_pages)
    if signal_reason is None:
        return False, "", [], {}

    cur = _event_edge_header(ev_b, headers_by_page, first=True)
    prev = _event_edge_header(ev_a, headers_by_page, first=False)
    if cur is None:
        return False, "", [], {}

    # Página siguiente a cur: si ev_b tiene más de una página, es su segunda página;
    # si no, la página física siguiente en el PDF (si existe en headers_by_page).
    if len(ev_b.pages) > 1:
        nxt = headers_by_page.get(ev_b.pages[1])
    else:
        nxt = headers_by_page.get(cur.page_num + 1)

    same_date = cur.fecha_iso is not None and cur.fecha_iso == ev_a.fecha_iso
    no_date = cur.fecha_iso is None
    event_sim = (_similar(cur.lugar, ev_a.lugar) + _similar(cur.tema, ev_a.tema)) / 2.0

    if same_date:
        # Caso 1: misma fecha exacta
        return True, f"Caso 1 fecha idéntica {cur.fecha_iso}; señal: {signal_reason}", [], {}

    if no_date:
        # Caso 2: página/evento sin fecha en cabecera
        if prev is not None and _is_row_number_reset(prev, cur):
            # 2a. reset explícito de correlativo N°: nuevo evento, no fusionar
            return False, "", [], {}
        if (
            ev_a.fecha_iso is not None
            and nxt is not None
            and nxt.fecha_iso == ev_a.fecha_iso
            and not _is_row_number_reset(cur, nxt)
        ):
            # 2b. puente bidireccional sin fecha entre dos páginas con la misma fecha
            return (
                True,
                f"Caso 2b puente sin fecha con fecha {ev_a.fecha_iso}; señal: {signal_reason}",
                [(
                    f"page {cur.page_num}: BRIDGED_DATELESS_PAGE (sin fecha, puenteado entre "
                    f"p.{prev.page_num if prev else ev_a.pages[-1]} y p.{nxt.page_num} con fecha {ev_a.fecha_iso})"
                )],
                {},
            )
        if (
            ev_a.fecha_iso is None
            and nxt is not None
            and nxt.fecha_iso is not None
            and cur.schema_fingerprint == nxt.schema_fingerprint
            and not _is_row_number_reset(cur, nxt)
        ):
            # 2c. ancla hacia adelante: el evento actual hereda la fecha de la página siguiente
            return (
                True,
                f"Caso 2c ancla hacia adelante con fecha {nxt.fecha_iso}; señal: {signal_reason}",
                [f"page {cur.page_num}: FORWARD_ANCHORED_EVENT (fecha heredada de p.{nxt.page_num}: {nxt.fecha_iso})"],
                {"fecha_iso": nxt.fecha_iso, "lugar": ev_a.lugar or nxt.lugar, "tema": ev_a.tema or nxt.tema},
            )
        if prev is not None and cur.schema_fingerprint == prev.schema_fingerprint:
            # 2d. continuación estándar con la misma plantilla
            return (
                True,
                f"Caso 2d misma plantilla {cur.schema_fingerprint}; señal: {signal_reason}",
                [],
                {},
            )
        return False, "", [], {}

    # Caso 3 / Caso 4: fechas distintas
    md_cur = _month_day(cur.fecha_iso)
    md_evt = _month_day(ev_a.fecha_iso)
    md_match = md_cur is not None and md_cur == md_evt
    physically_consecutive = prev is None or cur.page_num == prev.page_num + 1
    low_threshold = _low_similarity_threshold()
    low_sim_relaxed = (
        event_sim < MERGE_SIMILARITY_THRESHOLD
        and md_match
        and physically_consecutive
        and event_sim >= low_threshold
    )
    if event_sim >= MERGE_SIMILARITY_THRESHOLD or low_sim_relaxed:
        if md_match:
            md_label = f"{md_cur[0]:02d}-{md_cur[1]:02d}" if md_cur is not None else ""
            if low_sim_relaxed:
                warning = (
                    f"page {cur.page_num}: HEADER_YEAR_CORRECTED_LOW_SIMILARITY "
                    f"({cur.fecha_iso} -> {ev_a.fecha_iso}, mes/día "
                    f"{md_label} coincide y páginas consecutivas; "
                    f"Lugar/Tema similarity={event_sim:.2f} < "
                    f"{MERGE_SIMILARITY_THRESHOLD:.2f}, umbral relajado {low_threshold:.2f})"
                )
            else:
                warning = (
                    f"page {cur.page_num}: HEADER_YEAR_CORRECTED "
                    f"({cur.fecha_iso} -> {ev_a.fecha_iso}, matched on Lugar/Tema "
                    f"similarity={event_sim:.2f})"
                )
            return (
                True,
                f"Caso 3 corrección de año {cur.fecha_iso} -> {ev_a.fecha_iso}; señal: {signal_reason}",
                [warning],
                {},
            )
        return False, "", [], {}

    # Caso 4: evento distinto
    return False, "", [], {}


def consolidate_adjacent_runs(
    events: list[EventPartition],
    headers_by_page: dict[int, PageHeader],
    low_confidence_pages: set[int] | None = None,
) -> list[EventPartition]:
    """Puente de eventos entre TableTypeRuns contiguos (R-1).

    Recorre los eventos en orden de página y, para cada par consecutivo cuyas páginas son
    físicamente contiguas (ev_b.pages[0] == ev_a.pages[-1] + 1), evalúa el mismo árbol de
    4 casos de partition_events() sin exigir el mismo TableTypeRun. Solo fusiona si se cumple
    al menos una señal de seguridad: fecha idéntica, correlativo continuo o página única de
    ev_b marcada en low_confidence_boundaries. Al fusionar agrega CROSS_RUN_MERGE y renumera
    los event_id consecutivamente.
    """
    if not events:
        return []
    low_conf = set(low_confidence_pages or ())
    ordered = sorted(events, key=lambda e: (e.pages[0] if e.pages else 10**9))
    consolidated: list[EventPartition] = []

    for ev in ordered:
        if not consolidated:
            consolidated.append(ev)
            continue
        ev_a = consolidated[-1]
        ev_b = ev
        if not ev_a.pages or not ev_b.pages or ev_b.pages[0] != ev_a.pages[-1] + 1:
            consolidated.append(ev_b)
            continue

        merge, reason, extra_warnings, updates = _decide_cross_run_merge(
            ev_a, ev_b, headers_by_page, low_conf)
        if not merge:
            consolidated.append(ev_b)
            continue

        a_id, b_id = ev_a.event_id, ev_b.event_id
        ev_a.pages.extend(ev_b.pages)
        ev_a.warnings.extend(ev_b.warnings)
        ev_a.warnings.extend(extra_warnings)
        ev_a.warnings.append(f"CROSS_RUN_MERGE: event {a_id} + event {b_id} (motivo: {reason})")
        if updates:
            if updates.get("fecha_iso") is not None and ev_a.fecha_iso is None:
                ev_a.fecha_iso = updates["fecha_iso"]
            if updates.get("lugar") is not None and ev_a.lugar is None:
                ev_a.lugar = updates["lugar"]
            if updates.get("tema") is not None and ev_a.tema is None:
                ev_a.tema = updates["tema"]

    for idx, ev in enumerate(consolidated, start=1):
        ev.event_id = idx
    return consolidated


def _page_depends_on_inferred_date(page: int, event: EventPartition,
                                   headers_by_page: dict[int, PageHeader]) -> bool:
    """True si la fecha de esta página no fue leída directamente por el VLM (R-6)."""
    hdr = headers_by_page.get(page)
    if hdr is not None:
        if any("YEAR_INFERRED" in w for w in hdr.warnings):
            return True
        return hdr.fecha_iso is None
    page_prefix = f"page {page}:"
    for w in event.warnings:
        if w.startswith(page_prefix) and "YEAR_INFERRED" in w:
            return True
    return False


def compute_inference_fanout(events: list[EventPartition],
                             headers_by_page: dict[int, PageHeader]) -> None:
    """Calcula el radio de dependencia de la inferencia de fecha por evento (R-6).

    Cuenta cuántas páginas del evento dependen de una fecha no leída directamente por el
    VLM (propagada por fusión de misma fecha o marcada YEAR_INFERRED). Si el fanout alcanza
    OCR_INFERENCE_FANOUT_THRESHOLD (default 5), agrega HIGH_FANOUT_INFERENCE al evento.
    No modifica la agrupación de páginas.
    """
    threshold = _inference_fanout_threshold()
    for ev in events:
        # R-6: recálculo idempotente; descarta una advertencia previa si el fanout cambió.
        ev.warnings[:] = [w for w in ev.warnings if "HIGH_FANOUT_INFERENCE" not in w]
        if not ev.fecha_iso:
            ev.inference_fanout = 0
            continue
        fanout = sum(
            1 for page in ev.pages
            if _page_depends_on_inferred_date(page, ev, headers_by_page)
        )
        ev.inference_fanout = fanout
        if fanout >= threshold:
            msg = (f"HIGH_FANOUT_INFERENCE: {fanout} páginas dependen de una fecha "
                   f"no verificada directamente")
            ev.warnings.append(msg)


def detect_correlative_anomalies(page_row_nums: dict[int, list[int]]) -> list[str]:
    """Detecta anomalías de monotonicidad en los correlativos N° por página (P2).

    - Lecturas aisladas fuera de orden dentro de una página (ej. 1,2,7,4,5 -> 3).
    - Saltos hacia adelante entre páginas consecutivas (ej. 20 -> 41 sugiere página faltante).
    Devuelve una lista de descripciones legibles; no modifica los datos de entrada.
    """
    anomalies: list[str] = []
    pages = sorted(page_row_nums)

    for page in pages:
        nums = [n for n in page_row_nums.get(page, []) if n is not None]
        if len(nums) < 2:
            continue
        flagged: set[int] = set()
        for i in range(1, len(nums) - 1):
            prev, cur, nxt = nums[i - 1], nums[i], nums[i + 1]
            if prev < nxt and not (prev < cur < nxt):
                flagged.add(i)
                if nxt == prev + 2:
                    anomalies.append(
                        f"página {page}: correlativo {cur} fuera de orden entre {prev} y {nxt} "
                        f"(posible lectura errónea de {prev + 1})"
                    )
                else:
                    anomalies.append(
                        f"página {page}: correlativo {cur} fuera de orden entre {prev} y {nxt}"
                    )
        # P2: lecturas fuera de orden en los extremos de la hoja (p. ej. [7,1,2,3] o [1,2,3,2]).
        if nums[0] > nums[1]:
            anomalies.append(
                f"página {page}: correlativo {nums[0]} fuera de orden al inicio "
                f"(siguiente {nums[1]})"
            )
        if len(nums) >= 3 and nums[-1] <= nums[-2]:
            last_idx = len(nums) - 1
            # Evitar duplicar el aviso cuando el interior ya marcó el penúltimo por duplicado.
            duplicate_already_flagged = nums[-1] == nums[-2] and (last_idx - 1) in flagged
            if not duplicate_already_flagged:
                anomalies.append(
                    f"página {page}: correlativo {nums[-1]} fuera de orden al final "
                    f"(anterior {nums[-2]})"
                )

    for idx in range(1, len(pages)):
        prev_page, cur_page = pages[idx - 1], pages[idx]
        prev_nums = [n for n in page_row_nums.get(prev_page, []) if n is not None]
        cur_nums = [n for n in page_row_nums.get(cur_page, []) if n is not None]
        if not prev_nums or not cur_nums:
            continue
        last_prev, first_cur = prev_nums[-1], cur_nums[0]
        if first_cur > last_prev + 1:
            anomalies.append(
                f"página {cur_page}: salto hacia adelante de correlativo {last_prev} -> {first_cur} "
                f"(sugiere página faltante entre p.{prev_page} y p.{cur_page})"
            )

    return anomalies
