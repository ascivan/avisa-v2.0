"""
pipeline.py
===========
End-to-end PRODUCE / OAIPCS handwritten attendance sheet OCR pipeline.
"""
from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import sys
import time
import traceback
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))

from preprocess import (
    pdf_to_raw_images,
    maybe_enhance_optical_quality,
    validate_page_resolution,
    perceptual_hash,
    find_duplicate_pages,
)
from robust_layout import (
    resolve_batch_layout,
    PageResolution,
    TableTypeRun,
    schema_has_keyword,
    low_confidence_boundary_pages,
)
from segment import cut_rows, crop_event_header, enhance_clahe, TableLayout, RowCrop
from schema import (
    AttendanceRowExtraction,
    HeaderExtraction,
    ROW_SYSTEM_PROMPT,
    HEADER_SYSTEM_PROMPT,
    scrub_row_prompt_leakage,
    scrub_header_prompt_leakage,
)
from postprocess import (
    triage_dni,
    cross_check_dni_celular,
    verify_dni_secondary,
    recognize_dni_batch,
    classify_organization_vs_institution,
    surname_lexicon_check,
    strip_accents,
    is_header_noise_row,
    is_blank_extraction,
    parse_spanish_date,
    parse_spanish_month_day,
    is_valid_iso_date,
    extract_header_metadata_from_text,
    flag_possible_split_row,
    check_signature_visual_consistency,
    normalize_email,
    POSIBLE_RENGLON_PARTIDO,
    FIRMA_DISCREPANCIA_VISUAL,
)
from confidence import score_dni, score_name, score_event, classify
from dedup import RowForDedup, normalize_name_only, find_duplicates, duplicates_column, merge_split_rows
from event_partition import (
    PageHeader,
    EventPartition,
    partition_events,
    flag_year_outliers,
    consolidate_adjacent_runs,
    compute_inference_fanout,
    detect_correlative_anomalies,
)
from cache import Cache, hash_image, hash_file, code_version, fingerprint
from runlog import RunLogger

_LOG = logging.getLogger("ocr.pipeline")

CSV_FIELDS = [
    "row_id", "page", "event_id", "fecha_evento", "lugar_evento", "tema_evento",
    "numero_fila", "apellido_paterno", "apellido_materno", "nombres", "texto_crudo",
    "dni_final", "dni_status", "tipo_doc", "cargo", "organizacion_ospa", "institucion",
    "ubicacion", "correo", "celular_final", "tiene_firma", "dni_copiado_a_celular",
    "observacion_visual", "estado_confianza", "dni_score", "name_score",
    "posibles_duplicados", "advertencias",
]


def mock_row_extractor(
    row_crop: RowCrop, extra_instruction: str | None = None
) -> tuple[AttendanceRowExtraction, dict]:
    """Extractor simulado para pruebas; acepta instrucción extra de R-7 sin usarla."""
    obj = AttendanceRowExtraction(tiene_firma=False, observacion_visual="FILA_VACIA")
    return obj, {"mock": True, "min_dni_prob": None, "name_geomean": None}


ROW_USER_INSTRUCTION = "Transcribe esta fila según el esquema JSON indicado."
ROW_USER_INSTRUCTION_NO_HEADERS = (
    "Transcribe esta fila según el esquema JSON indicado. "
    "Si la imagen incluye una franja superior con encabezados impresos, úsalos para alinear las columnas."
)


def _row_cfg():
    from vlm_client import VLMConfig
    return VLMConfig(temperature=0.0)


def _row_user_instruction(row_crop: RowCrop, extra_instruction: str | None = None) -> str:
    """Construye la instrucción de usuario de una fila; R-7 añade contexto solo aquí."""
    cols = [c for c in (row_crop.column_labels or []) if c and c.strip()]
    if len(cols) < 2:
        base = ROW_USER_INSTRUCTION_NO_HEADERS
    else:
        header = " | ".join(f"{i + 1}. {c}" for i, c in enumerate(cols))
        base = f"<column_headers>{header}</column_headers>\n{ROW_USER_INSTRUCTION}"
    if extra_instruction:
        return f"{base}\n{extra_instruction}"
    return base


def real_row_extractor(
    row_crop: RowCrop, extra_instruction: str | None = None
) -> tuple[AttendanceRowExtraction | None, dict]:
    """Extractor VLM real; R-7 inyecta contexto en user_instruction, nunca en system_prompt."""
    from vlm_client import call_vlm_structured
    return call_vlm_structured(
        image=row_crop.image,
        system_prompt=ROW_SYSTEM_PROMPT,
        user_instruction=_row_user_instruction(row_crop, extra_instruction),
        schema=AttendanceRowExtraction,
        cfg=_row_cfg(),
    )


HEADER_MAX_TOKENS = int(os.environ.get("OCR_HEADER_MAX_TOKENS", "512"))
HEADER_USER_INSTRUCTION = "Extrae Fecha, Lugar y Tema según el esquema JSON indicado."


def _header_cfg():
    from vlm_client import VLMConfig
    return VLMConfig(temperature=0.0, max_tokens=HEADER_MAX_TOKENS, logprobs=False)


def extract_page_header(
    page_num: int, image, is_blank: bool, layout: TableLayout, mock: bool, debug: dict | None = None
) -> PageHeader:
    """Single-pass header extraction (temp=0) with a CLAHE retry only when critical fields are missing."""
    if is_blank or mock:
        return PageHeader(
            page_num=page_num,
            schema_fingerprint=layout.schema_fingerprint,
            fecha_iso=None,
            lugar=None,
            tema=None,
            is_blank=is_blank,
        )

    from vlm_client import call_vlm_structured
    header_img = crop_event_header(image, layout)
    cfg = _header_cfg()

    primary, meta = call_vlm_structured(
        image=header_img,
        system_prompt=HEADER_SYSTEM_PROMPT,
        user_instruction=HEADER_USER_INSTRUCTION,
        schema=HeaderExtraction,
        cfg=cfg,
    )
    if debug is not None:
        debug["primary"] = primary.model_dump() if primary else None
        debug["primary_meta"] = {k: meta.get(k) for k in ("finish_reason", "parse_error", "usage")}

    result = primary
    needs_retry = (
        result is None
        or (result.fecha_iso is None and result.fecha_texto is None)
        or (result.tema is None and result.lugar is None)
    )
    if needs_retry:
        header_clahe = enhance_clahe(header_img)
        retry, retry_meta = call_vlm_structured(
            image=header_clahe,
            system_prompt=HEADER_SYSTEM_PROMPT,
            user_instruction=HEADER_USER_INSTRUCTION,
            schema=HeaderExtraction,
            cfg=cfg,
        )
        if debug is not None:
            debug["retry"] = retry.model_dump() if retry else None
            debug["retry_reason"] = "missing_critical_fields"
            debug["retry_meta"] = {k: retry_meta.get(k) for k in ("finish_reason", "parse_error", "usage")}
        if retry is not None:
            def _pick(a, b):
                return a if a not in (None, "") else b
            result = HeaderExtraction(
                fecha_texto=_pick(retry.fecha_texto, primary.fecha_texto if primary else None),
                fecha_iso=_pick(retry.fecha_iso, primary.fecha_iso if primary else None),
                lugar=_pick(retry.lugar, primary.lugar if primary else None),
                tema=_pick(retry.tema, primary.tema if primary else None),
                confianza_fecha=retry.confianza_fecha or (primary.confianza_fecha if primary else "media"),
            )

    fecha_texto = result.fecha_texto if result else None
    fecha_iso = result.fecha_iso if result else None
    fecha_md = None
    if fecha_iso and not is_valid_iso_date(fecha_iso):
        fecha_iso = None
    if fecha_iso is not None:
        # Never trust a year the model invented when the source text has no year.
        has_year = bool(re.search(r"\b(19|20)\d{2}\b", fecha_texto or ""))
        if not has_year:
            fecha_md = fecha_iso[5:]
            fecha_iso = None
            if debug is not None:
                debug["year_inferred_from_vlm"] = True
    if fecha_iso is None and fecha_texto:
        parsed = parse_spanish_date(fecha_texto)
        if parsed:
            fecha_iso = parsed
        else:
            fecha_md = fecha_md or parse_spanish_month_day(fecha_texto)
    lugar = result.lugar if result else None
    tema = result.tema if result else None

    lugar, tema, leaked_hdr = scrub_header_prompt_leakage(lugar, tema)
    if leaked_hdr and debug is not None:
        debug["prompt_leakage_scrubbed"] = leaked_hdr

    return PageHeader(
        page_num=page_num,
        schema_fingerprint=layout.schema_fingerprint,
        fecha_iso=fecha_iso,
        lugar=lugar,
        tema=tema,
        is_blank=False,
        fecha_md=fecha_md,
    )


def extract_page_header_dual_pass(*args, **kwargs) -> PageHeader:
    """Deprecated alias kept for backward compatibility."""
    return extract_page_header(*args, **kwargs)


def _header_fp() -> str:
    c = _header_cfg()
    return fingerprint(model=c.model, prompts=[HEADER_SYSTEM_PROMPT],
                       schemas=[HeaderExtraction.model_json_schema()],
                       passes=[dict(t=c.temperature, max_tokens=c.max_tokens,
                                    reasoning=c.enable_reasoning, retry_clahe=True)],
                       image_ext=c.image_ext, image_quality=c.image_quality,
                       code=code_version("vlm_client.py", "schema.py", "segment.py", "robust_layout.py",
                                         "preprocess.py", "postprocess.py"))


def _row_fp(mock: bool) -> str:
    if mock:
        return fingerprint(mock=True, code=code_version("pipeline.py"))
    c = _row_cfg()
    return fingerprint(mock=False, model=c.model, temperature=c.temperature, freq=c.frequency_penalty,
                       max_tokens=c.max_tokens, logprobs=c.logprobs, top=c.top_logprobs,
                       reasoning=c.enable_reasoning, system=ROW_SYSTEM_PROMPT,
                       schema=AttendanceRowExtraction.model_json_schema(),
                       image_ext=c.image_ext, image_quality=c.image_quality,
                       code=code_version("vlm_client.py", "schema.py", "segment.py"))


def _salvage_header(hdr: PageHeader, text: str | None, default_year: int | None = None) -> PageHeader:
    meta = extract_header_metadata_from_text(text, default_year=default_year)
    if hdr.fecha_iso is None and meta.get("fecha_iso"):
        hdr.fecha_iso = meta["fecha_iso"]
    if hdr.fecha_md is None and meta.get("fecha_md"):
        hdr.fecha_md = meta["fecha_md"]
    if hdr.lugar is None and meta.get("lugar"):
        hdr.lugar = meta["lugar"]
    if hdr.tema is None and meta.get("tema"):
        hdr.tema = meta["tema"]
    for w in meta.get("warnings", []):
        if w not in hdr.warnings:
            hdr.warnings.append(w)
    return hdr


def _compute_header_for_page(
    page_num: int, res: PageResolution, cache: Cache, page_hashes: dict, hfp: str | None, mock: bool
) -> tuple[PageHeader, str, dict, float]:
    """Compute or load one page header. Raises VLMConfigurationError upward for circuit-breaking."""
    t = time.perf_counter()
    debug: dict = {}
    src = "computed"
    hkey = None if mock else f"{page_hashes[page_num]}-{hfp}"
    cached = cache.get("header", hkey) if hkey else None
    if cached is not None:
        hdr = PageHeader(page_num=page_num, **cached["header"])
        hdr.lugar, hdr.tema, _ = scrub_header_prompt_leakage(hdr.lugar, hdr.tema)
        debug, src = cached.get("debug", {}), "cache"
    else:
        hdr = extract_page_header(page_num, res.image, False, res.layout, mock=mock, debug=debug)
        _salvage_header(hdr, res.header_ocr_text)
        if res.layout is not None and res.layout.is_partial and "PARTIAL_TABLE_NO_HEADER" not in hdr.warnings:
            hdr.warnings.append("PARTIAL_TABLE_NO_HEADER")
        if hkey and (debug.get("primary") or debug.get("retry") or debug.get("pass_a") or debug.get("pass_b")):
            cache.put("header", hkey, {
                "header": {"schema_fingerprint": hdr.schema_fingerprint,
                           "fecha_iso": hdr.fecha_iso, "lugar": hdr.lugar,
                           "tema": hdr.tema, "is_blank": hdr.is_blank,
                           "fecha_md": hdr.fecha_md},
                "debug": debug})
    if cached is not None:
        _salvage_header(hdr, res.header_ocr_text)
        if res.layout is not None and res.layout.is_partial and "PARTIAL_TABLE_NO_HEADER" not in hdr.warnings:
            hdr.warnings.append("PARTIAL_TABLE_NO_HEADER")
    return hdr, src, debug, round(time.perf_counter() - t, 3)


def _call_extractor(extractor, r: RowCrop, extra_instruction: str | None = None) -> tuple:
    """Invoca el extractor con contexto R-7 si lo admite; mantiene compatibilidad con extractores de 1 argumento."""
    if extra_instruction is None:
        return extractor(r)
    try:
        return extractor(r, extra_instruction=extra_instruction)
    except TypeError as exc:
        if "unexpected keyword" in str(exc) or "positional argument" in str(exc):
            return extractor(r)
        raise


def _extract_row(
    p: PageResolution,
    r: RowCrop,
    extractor,
    cache: Cache,
    row_fp: str,
    mock: bool,
    rl: RunLogger,
    extra_instruction: str | None = None,
    cache_context: str | None = None,
):
    """One row -> (extraction, meta, status). Never raises.
    status: SKIPPED_EMPTY | CACHE_HIT | COMPUTED | ERROR.  Only COMPUTED results are written to the cache.
    R-7: `cache_context` se incorpora a la clave para no contaminar la caché base con contexto distinto."""
    row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
    t = time.perf_counter()
    meta: dict = {}
    ext = None
    status = "ERROR"
    try:
        if r.is_empty:
            ext = AttendanceRowExtraction(tiene_firma=False, observacion_visual="FILA_VACIA")
            meta, status = {"skipped": "empty_row (no ink after grid removal): VLM not called"}, "SKIPPED_EMPTY"
        else:
            label_fp = fingerprint(columns=r.column_labels)
            key = f"{hash_image(r.image)}-{row_fp}-{label_fp}"
            if cache_context:
                # R-7: el contexto de herencia forma parte de la clave de caché.
                key = f"{key}-{fingerprint(context=cache_context)}"
            hit = cache.get("rows", key)
            if hit is not None:
                try:
                    ext = AttendanceRowExtraction.model_validate(hit["extraction"]) if hit["extraction"] else None
                    meta, status = hit["meta"], "CACHE_HIT"
                except Exception as exc:          # schema drifted under a stale entry -> recompute
                    _LOG.warning("%s: cached entry failed validation (%r); recomputing", row_id, exc)
                    ext, hit = None, None
            if hit is None:
                ext, meta = _call_extractor(extractor, r, extra_instruction)
                meta = meta or {}
                if ext is None or meta.get("error"):
                    status = "ERROR"
                    meta.setdefault("error", "extractor returned no valid object")
                else:
                    status = "COMPUTED"
                    cache.put("rows", key, {"extraction": ext.model_dump(), "meta": meta})
    except Exception as exc:
        from vlm_client import VLMConfigurationError
        if isinstance(exc, VLMConfigurationError):
            raise
        ext, meta, status = None, {"error": repr(exc), "traceback": traceback.format_exc()}, "ERROR"
        _LOG.error("%s: extractor raised %r", row_id, exc)
    ms = round((time.perf_counter() - t) * 1000)
    rl.event("row_extracted", row_id=row_id, page=p.page_num, row_index=r.row_index, status=status, ms=ms,
             y0=r.y0, y1=r.y1, height_flag=r.height_flag, ink_ratio=r.ink_ratio, is_empty=r.is_empty,
             extraction=ext.model_dump() if ext else None, meta=meta)
    _LOG.debug("%s [%s %dms] flag=%s ink=%.4f", row_id, status, ms, r.height_flag, r.ink_ratio)
    return ext, meta, status, ms


def _cross_check_for_page(has_dni_col: bool, dni_crudo: str | None, celular_crudo: str | None):
    """On templates without a DNI column, ignore dni_crudo (phone overflow) and use it
    only as a phone fallback when the phone cell is empty.

    R-8: excepción explícita para un CE de 9 dígitos con prefijo 00, que nunca debe
    tratarse como celular ni como desborde telefónico."""
    if has_dni_col:
        return cross_check_dni_celular(dni_crudo, celular_crudo)
    dni_digits = re.sub(r"[^0-9?]", "", dni_crudo or "")
    if re.fullmatch(r"00\d{7}", dni_digits):
        return cross_check_dni_celular(dni_crudo, celular_crudo)
    return cross_check_dni_celular(None, celular_crudo or dni_crudo)


def _page_has_dni_column(res: PageResolution) -> bool:
    """Derive whether the page template has a DNI column from its schema vector.

    A vector with fewer than two detected keywords is treated as weak OCR evidence
    (unknown) rather than proof that the DNI column is absent."""
    vec = res.schema_vector
    if not vec:
        return True
    if schema_has_keyword(vec, "DNI"):
        return True
    if sum(1 for v in vec.values() if v) >= 2:
        return False
    return True  # weak/NO_KEYWORDS_DETECTED: unknown, preserve legacy behavior


def _parse_correlative(val: str | None) -> int | None:
    if not val:
        return None
    m = re.search(r"\d{1,3}", val.strip())
    if not m:
        return None
    n = int(m.group(0))
    return n if 1 <= n <= 200 else None


def _corroborate(rows_out: list[dict], dup_map: dict, row_meta: dict) -> None:
    """Independent evidence of correctness without logprobs: the SAME 8-digit DNI with a near-identical
    NAME read on a DIFFERENT page (separate handwriting samples, separate crops). Two independent reads
    agreeing is much stronger than a neutral 0.75 prior, so those rows may reach VERIFICADO.
    Rows with atypical DNI format / illegible digits / prompt leakage are never upgraded."""
    from difflib import SequenceMatcher
    by_id = {r["row_id"]: r for r in rows_out}
    for row in rows_out:
        m = row_meta.get(row["row_id"])
        if (
            not m
            or m["dni_status"] != "OK_8_DIGITS"
            or m["illegible"]
            or m.get("prompt_leaked")
            or m.get("digit_conflict")
            or row["estado_confianza"] == "VERIFICADO"
        ):
            continue
        for d in dup_map.get(row["row_id"], []):
            if d.match_type != "EXACT_DNI":
                continue
            other = by_id.get(d.other_row_id)
            om = row_meta.get(d.other_row_id)
            if not other or not om or other["page"] == row["page"] or om["dni_status"] != "OK_8_DIGITS":
                continue
            if not m["name_text"] or SequenceMatcher(None, m["name_text"], om["name_text"]).ratio() < 0.85:
                continue
            dni_sc, name_sc = max(m["dni_sc"], 0.92), max(m["name_sc"], 0.88)
            conf = classify(dni_sc, name_sc, m["event_sc"], m["dni_status"], False, False, False)
            row["estado_confianza"] = conf.status
            row["dni_score"], row["name_score"] = round(dni_sc, 2), round(name_sc, 2)
            row["advertencias"] = "; ".join(x for x in [row["advertencias"], f"corroborado: mismo DNI y nombre en p.{other['page']}"] if x)
            break


def _atomic_write_text(path: str, writer) -> None:
    tmp = f"{path}.tmp{os.getpid()}"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        writer(f)
    os.replace(tmp, path)


# R-4: campos de texto libre sujetos a neutralización de inyección de fórmulas al exportar CSV.
FORMULA_SANITIZE_FIELDS = (
    "cargo",
    "organizacion_ospa",
    "institucion",
    "ubicacion",
    "correo",
    "observacion_visual",
    "advertencias",
)


def _sanitize_formula_cell(value: str | None) -> str | None:
    """R-4: antepone apóstrofe a celdas de texto que empiezan con =, +, - o @."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@"):
        return "'" + value
    return value


def _sanitize_row_for_csv(row: dict) -> dict:
    """R-4: devuelve una copia de la fila con los campos de texto libre sanitizados para CSV."""
    sanitized = dict(row)
    for field in FORMULA_SANITIZE_FIELDS:
        if field in sanitized:
            sanitized[field] = _sanitize_formula_cell(sanitized[field])
    return sanitized


def _build_data_contract(
    total_detected: int,
    exported: int,
    skipped_empty: int,
    skipped_header: int,
    merged_fragments: int,
) -> dict:
    """R-4: construye y valida el contrato de datos de filas detectadas vs. exportadas/descartadas."""
    discarded_audited = skipped_header + merged_fragments
    ok = total_detected == exported + skipped_empty + discarded_audited
    return {
        "total_filas_detectadas": total_detected,
        "filas_exportadas": exported,
        "filas_vacias_omitidas": skipped_empty,
        "filas_descartadas_auditadas": discarded_audited,
        "filas_cabecera_descartadas": skipped_header,
        "fragmentos_fusionados": merged_fragments,
        "ok": ok,
        "status": "OK" if ok else "DATA_CONTRACT_VIOLATION",
    }


def _consolidate_events(
    events: list[EventPartition],
    headers_by_run: list[tuple[TableTypeRun, list[PageHeader]]],
    type_runs: list[TableTypeRun],
) -> tuple[list[EventPartition], dict[int, PageHeader]]:
    """R-1/R-6: consolida eventos entre runs, renumera consecutivamente y calcula inference_fanout."""
    headers_by_page = {
        hdr.page_num: hdr for _tr, run_headers in headers_by_run for hdr in run_headers
    }
    low_conf_pages = low_confidence_boundary_pages(type_runs)
    events = consolidate_adjacent_runs(events, headers_by_page, low_confidence_pages=low_conf_pages)
    for idx, ev in enumerate(events, start=1):
        ev.event_id = idx
    flag_year_outliers(events)
    compute_inference_fanout(events, headers_by_page)
    return events, headers_by_page


def _arrastre_extra_instruction(value: str) -> str:
    """R-7: instrucción condicional de herencia para una celda con marca de repetición."""
    return (
        "si la celda de Organización/Ubicación de esta fila solo tiene una marca de repetición, "
        f"usa el mismo valor de la fila anterior: '{value}'."
    )


def _reextract_arrastre_rows(
    work_items: list[tuple[PageResolution, RowCrop]],
    extracted: dict[str, tuple],
    extractor,
    cache: Cache,
    row_fp: str,
    mock: bool,
    rl: RunLogger,
) -> int:
    """R-7: segunda pasada para filas con posible arrastre vertical.

    La extracción inicial es paralela; esta pasada corre en orden por página para que la fila
    anterior ya esté extraída. Inyecta el valor heredado solo en user_instruction y marca el
    meta con `arrastre_inherited` para que postprocess agregue la nota correspondiente.
    Devuelve el número de filas re-extraídas.
    """
    by_page: dict[int, list[tuple[PageResolution, RowCrop]]] = {}
    for p, r in work_items:
        by_page.setdefault(p.page_num, []).append((p, r))
    reextracted = 0
    for page_num, items in by_page.items():
        items.sort(key=lambda pr: pr[1].row_index)
        for idx, (p, r) in enumerate(items):
            # R-7: una fila vacía no tiene celda que heredar; no cuenta como re-extracción.
            if r.is_empty or not r.possible_arrastre_vertical or idx == 0:
                continue
            prev_p, prev_r = items[idx - 1]
            prev_id = f"p{prev_p.page_num:02d}_r{prev_r.row_index:02d}"
            prev_entry = extracted.get(prev_id)
            prev_ext = prev_entry[0] if prev_entry else None
            if prev_ext is None:
                continue
            fields: list[str] = []
            if r.arrastre_vertical_field:
                fields.append(r.arrastre_vertical_field)
            for f in ("organizacion_ospa", "ubicacion_caleta_region"):
                if f not in fields:
                    fields.append(f)
            inherited_field = None
            inherited_value = None
            for f in fields:
                val = getattr(prev_ext, f, None)
                if val is not None and str(val).strip():
                    inherited_field = f
                    inherited_value = str(val).strip()
                    break
            if not inherited_value:
                continue
            row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
            extra = _arrastre_extra_instruction(inherited_value)
            new_ext, new_meta, new_status, new_ms = _extract_row(
                p, r, extractor, cache, row_fp, mock, rl,
                extra_instruction=extra,
                cache_context=f"arrastre:{inherited_field}:{inherited_value}",
            )
            if new_ext is None:
                continue
            new_meta = dict(new_meta or {})
            new_meta["arrastre_inherited"] = {"field": inherited_field, "value": inherited_value}
            extracted[row_id] = (new_ext, new_meta, new_status, new_ms)
            reextracted += 1
            rl.event("row_arrastre_reextracted", row_id=row_id, page=p.page_num,
                     field=inherited_field, inherited_value=inherited_value, status=new_status)
    return reextracted


def run(
    pdf_path: str,
    out_csv: str,
    mock: bool = True,
    dpi: int = 300,
    batch_fixed_rotation: int | None = None,
    max_workers: int = 8,
    header_workers: int = 16,
    cache_dir: str | None = None,
    use_cache: bool = True,
    refresh: bool = False,
    log_dir: str | None = None,
    keep_empty_rows: bool = False,
    verbose: bool = False,
    empty_ink_thresh: float = 0.028,
    interactive: bool | None = None,
) -> dict:
    """Run the pipeline. Returns the run summary dict (also written to <log_dir>/<run_id>/summary.json)."""
    out_dir = Path(out_csv).parent
    out_dir.mkdir(parents=True, exist_ok=True)
    rl = RunLogger(log_dir or out_dir / "logs", verbose=verbose)
    cache = Cache(cache_dir or out_dir / ".ocr_cache", enabled=use_cache, refresh=refresh,
                  namespace="mock" if mock else "real")
    summary: dict = {"status": "FAILED", "pdf": str(pdf_path), "out_csv": str(out_csv), "mock": mock,
                     "rows_out": 0}
    try:
        _LOG.info("run %s | pdf=%s | mock=%s dpi=%s workers=%s cache=%s refresh=%s",
                  rl.run_id, pdf_path, mock, dpi, max_workers, use_cache, refresh)
        rl.event("run_start", pdf=str(pdf_path), pdf_sha256=hash_file(pdf_path),
                 pdf_bytes=os.path.getsize(pdf_path), out_csv=str(out_csv), mock=mock, dpi=dpi,
                 batch_fixed_rotation=batch_fixed_rotation, max_workers=max_workers,
                 cache_dir=str(cache.root), use_cache=use_cache, refresh=refresh,
                 keep_empty_rows=keep_empty_rows, empty_ink_thresh=empty_ink_thresh,
                 environment=rl.environment(),
                 model=None if mock else os.environ.get("OCR_VLM_MODEL"))
        extractor = mock_row_extractor if mock else real_row_extractor

        # ---- Stage 0: render (P2: calidad óptica, resolución, hash perceptual y duplicados)
        page_quality: dict[int, dict] = {}
        page_resolution_warnings: dict[int, list[str]] = {}
        page_phash: dict[int, str] = {}
        duplicate_pages: list[tuple[int, int]] = []
        with rl.stage("render", dpi=dpi):
            raw_pages = pdf_to_raw_images(pdf_path, dpi=dpi)
            processed_pages: list[tuple[int, np.ndarray]] = []
            page_hashes: dict[int, str] = {}
            for pn, img in raw_pages:
                try:
                    enhanced_img, qinfo = maybe_enhance_optical_quality(img)
                except Exception as exc:
                    _LOG.warning("page %d: optical quality check failed: %r", pn, exc)
                    enhanced_img, qinfo = img, {"error": repr(exc), "clahe_applied": False}
                try:
                    res_warnings = validate_page_resolution(enhanced_img, dpi)
                except Exception as exc:
                    res_warnings = [f"RESOLUTION_CHECK_ERROR: {exc!r}"]
                try:
                    phash = perceptual_hash(enhanced_img)
                except Exception as exc:
                    _LOG.warning("page %d: perceptual hash failed: %r", pn, exc)
                    phash = "0" * 16
                page_hashes[pn] = hash_image(enhanced_img)
                page_quality[pn] = qinfo
                page_resolution_warnings[pn] = res_warnings
                page_phash[pn] = phash
                processed_pages.append((pn, enhanced_img))
                rl.event("page_rendered", page=pn, shape=list(enhanced_img.shape),
                         pixel_hash=page_hashes[pn], optical_quality=qinfo,
                         resolution_warnings=res_warnings, perceptual_hash=phash)
            raw_pages = processed_pages
            try:
                duplicate_pages = find_duplicate_pages(page_phash)
            except Exception as exc:
                _LOG.warning("duplicate page detection failed: %r", exc)
                duplicate_pages = []
            if duplicate_pages:
                rl.event("duplicate_pages_detected", pairs=[list(p) for p in duplicate_pages])
            _LOG.info("rendered %d pages (duplicate pairs=%s)", len(raw_pages), duplicate_pages)
        summary["pages_total"] = len(raw_pages)
        summary["duplicate_pages"] = [list(p) for p in duplicate_pages]

        # ---- Stage 1: orientation cascade + schema fingerprint + table-type runs (cached per page)
        with rl.stage("layout"):
            resolutions, type_runs = resolve_batch_layout(
                raw_pages, dpi=dpi, batch_preferred_rotation=batch_fixed_rotation,
                cache=cache, page_hashes=page_hashes, log=rl)
        res_by_page: dict[int, PageResolution] = {r.page_num: r for r in resolutions}

        is_interactive = sys.stdin.isatty() if interactive is None else bool(interactive)
        if not mock:
            from vlm_client import preflight_check_vlm, resolve_vlm_config_interactively, VLMConfigurationError
            with rl.stage("vlm_preflight"):
                active_cfg = preflight_check_vlm(interactive=is_interactive)
                _LOG.info("VLM preflight OK: model=%s provider_only=%s allow_fallbacks=%s",
                          active_cfg.model, active_cfg.provider_only, active_cfg.allow_fallbacks)

        # ---- Stage 1A: single-pass header extraction, parallelized across pages (cached per page)
        headers_by_run: list[tuple[TableTypeRun, list[PageHeader]]] = []
        page_notes: dict[int, str] = {}
        with rl.stage("headers"):
            hfp = None if mock else _header_fp()
            static_headers: dict[int, PageHeader] = {}
            header_jobs: list[tuple[int, PageResolution]] = []
            for type_run in type_runs:
                for page_num in type_run.pages:
                    res = res_by_page[page_num]
                    if not res.usable and not res.is_blank:
                        page_notes[page_num] = f"skipped: {res.status}"
                        continue
                    if res.is_blank or not res.usable:
                        static_headers[page_num] = PageHeader(page_num, "BLANK", None, None, None, is_blank=True)
                        page_notes[page_num] = "blank"
                        rl.event("header_result", page=page_num, source="n/a", blank=True)
                        continue
                    header_jobs.append((page_num, res))

            header_results: dict[int, tuple[PageHeader, str, dict, float]] = {}
            pending = list(header_jobs)
            while pending:
                cfg_err: Exception | None = None
                if mock or header_workers <= 1:
                    for page_num, res in pending:
                        try:
                            header_results[page_num] = _compute_header_for_page(
                                page_num, res, cache, page_hashes, hfp, mock)
                        except Exception as exc:
                            if not mock and isinstance(exc, VLMConfigurationError):
                                cfg_err = exc
                                break
                            rl.exception(f"header page {page_num}", exc)
                            header_results[page_num] = (
                                PageHeader(page_num, res.layout.schema_fingerprint, None, None, None),
                                "error", {}, 0.0)
                else:
                    pool = ThreadPoolExecutor(max_workers=min(header_workers, len(pending)))
                    try:
                        futs = {
                            pool.submit(_compute_header_for_page, page_num, res, cache, page_hashes, hfp, mock):
                                (page_num, res)
                            for page_num, res in pending
                        }
                        for fut in as_completed(futs):
                            page_num, res = futs[fut]
                            try:
                                header_results[page_num] = fut.result()
                            except Exception as exc:
                                if not mock and isinstance(exc, VLMConfigurationError):
                                    cfg_err = exc
                                    break
                                rl.exception(f"header page {page_num}", exc)
                                header_results[page_num] = (
                                    PageHeader(page_num, res.layout.schema_fingerprint, None, None, None),
                                    "error", {}, 0.0)
                    finally:
                        pool.shutdown(wait=False, cancel_futures=True)

                if cfg_err is not None:
                    rl.exception("header config error", cfg_err)
                    resolve_vlm_config_interactively(cfg_err, interactive=is_interactive)
                    hfp = _header_fp()
                    pending = [(pn, res) for pn, res in pending if pn not in header_results]
                else:
                    pending = []

            for page_num, _res in header_jobs:
                hdr, src, debug, secs = header_results[page_num]
                _LOG.info("page %d header [%s]: fecha=%s lugar=%r tema=%r", page_num, src,
                          hdr.fecha_iso, hdr.lugar, hdr.tema)
                rl.event("header_result", page=page_num, source=src, fecha_iso=hdr.fecha_iso,
                         lugar=hdr.lugar, tema=hdr.tema, schema=hdr.schema_fingerprint,
                         raw_passes=debug, seconds=secs)

            for type_run in type_runs:
                run_headers: list[PageHeader] = []
                for page_num in type_run.pages:
                    if page_num in static_headers:
                        run_headers.append(static_headers[page_num])
                    elif page_num in header_results:
                        run_headers.append(header_results[page_num][0])
                headers_by_run.append((type_run, run_headers))

        # ---- Stage 1B: row segmentation
        work_items: list[tuple[PageResolution, RowCrop]] = []
        page_rows: dict[int, dict] = {}
        with rl.stage("segment"):
            for res in resolutions:
                if res.is_blank or not res.usable:
                    continue
                crops = cut_rows(res.image, res.layout, empty_ink_thresh=empty_ink_thresh)
                page_rows[res.page_num] = {"cut": len(crops), "empty": sum(c.is_empty for c in crops)}
                for r in crops:
                    work_items.append((res, r))
                    rl.event("row_cut", page=res.page_num, row_index=r.row_index, y0=r.y0, y1=r.y1,
                             height_flag=r.height_flag, ink_ratio=r.ink_ratio, is_empty=r.is_empty)
                _LOG.info("page %d: %d rows cut (%d empty)", res.page_num, len(crops),
                          page_rows[res.page_num]["empty"])
            summary["rows_cut"] = len(work_items)

        # ---- Stage 2: row extraction (cached per row crop; config errors trigger circuit-breaker)
        row_fp = _row_fp(mock)
        extracted: dict[str, tuple] = {}
        with rl.stage("extract", rows=len(work_items), workers=1 if mock else max_workers):
            def _job(item):
                p, r = item
                return f"p{p.page_num:02d}_r{r.row_index:02d}", _extract_row(p, r, extractor, cache, row_fp, mock, rl)

            while len(extracted) < len(work_items):
                pending = [
                    it for it in work_items
                    if f"p{it[0].page_num:02d}_r{it[1].row_index:02d}" not in extracted
                ]
                cfg_err: Exception | None = None
                if mock or max_workers <= 1:
                    for item in pending:
                        try:
                            k, v = _job(item)
                            extracted[k] = v
                        except Exception as exc:
                            from vlm_client import VLMConfigurationError
                            if isinstance(exc, VLMConfigurationError):
                                cfg_err = exc
                                break
                            raise
                else:
                    pool = ThreadPoolExecutor(max_workers=max_workers)
                    try:
                        futs = [pool.submit(_job, it) for it in pending]
                        for fut in as_completed(futs):
                            try:
                                k, v = fut.result()
                                extracted[k] = v
                            except Exception as exc:
                                from vlm_client import VLMConfigurationError
                                if isinstance(exc, VLMConfigurationError):
                                    cfg_err = exc
                                    break
                                raise
                    finally:
                        pool.shutdown(wait=False, cancel_futures=True)

                if cfg_err is not None:
                    from vlm_client import resolve_vlm_config_interactively
                    rl.exception("row extraction config error", cfg_err)
                    resolve_vlm_config_interactively(cfg_err, interactive=is_interactive)
                    row_fp = _row_fp(mock)
            # R-7: segunda pasada secuencial para filas con posible arrastre vertical.
            n_arrastre = _reextract_arrastre_rows(work_items, extracted, extractor, cache, row_fp, mock, rl)
            summary["rows_arrastre_reextracted"] = n_arrastre
            st = {}
            for ext, meta, status, ms in extracted.values():
                st[status] = st.get(status, 0) + 1
            summary["row_status"] = st
            _LOG.info("row extraction status counts: %s (arrastre reextraidas=%d)", st, n_arrastre)

        # ---- Stage 2B: enrich PageHeaders with per-page correlative N° bounds & partition events
        page_row_nums: dict[int, list[int]] = {}
        for p, r in work_items:
            row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
            ext, _, _, _ = extracted[row_id]
            if ext is not None:
                n_val = _parse_correlative(ext.numero_fila)
                if n_val is not None:
                    page_row_nums.setdefault(p.page_num, []).append(n_val)
        # P2: anomalías de monotonicidad de correlativos por página.
        correlative_warnings = detect_correlative_anomalies(page_row_nums)
        if correlative_warnings:
            rl.event("correlative_anomalies", warnings=correlative_warnings)
            _LOG.warning("correlative anomalies: %s", correlative_warnings)

        # Salvage missing header metadata from the page's own OCR text and header-noise rows,
        # inferring a missing year from the batch's modal year (never silently guessing a year).
        all_headers = [hdr for _tr, run_headers in headers_by_run for hdr in run_headers]
        years = [h.fecha_iso[:4] for h in all_headers if h.fecha_iso]
        modal_year = int(Counter(years).most_common(1)[0][0]) if years else None
        for hdr in all_headers:
            res = res_by_page.get(hdr.page_num)
            if res is not None and res.header_ocr_text:
                _salvage_header(hdr, res.header_ocr_text, default_year=modal_year)
        noise_by_page: dict[int, list[str]] = {}
        for p, r in work_items:
            row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
            ext, _, _, _ = extracted[row_id]
            if ext is None:
                continue
            if is_header_noise_row(ext.texto_crudo, ext.dni_crudo, ext.celular_crudo, ext.correo):
                noise_by_page.setdefault(p.page_num, []).append(ext.texto_crudo or "")
        for hdr in all_headers:
            for txt in noise_by_page.get(hdr.page_num, []):
                _salvage_header(hdr, txt, default_year=modal_year)
        for hdr in all_headers:
            if hdr.fecha_iso is None and hdr.fecha_md and modal_year is not None:
                hdr.fecha_iso = f"{modal_year:04d}-{hdr.fecha_md}"
                if "YEAR_INFERRED" not in hdr.warnings:
                    hdr.warnings.append("YEAR_INFERRED")

        events: list[EventPartition] = []
        with rl.stage("event_partition"):
            event_id_offset = 0
            for type_run, run_headers in headers_by_run:
                for hdr in run_headers:
                    nums = page_row_nums.get(hdr.page_num, [])
                    if nums:
                        hdr.first_row_num = nums[0]
                        hdr.last_row_num = nums[-1]
                run_events = partition_events(run_headers)
                for ev in run_events:
                    ev.event_id += event_id_offset
                    _LOG.info("event %d: fecha=%s lugar=%r pages=%s warnings=%s", ev.event_id, ev.fecha_iso,
                              ev.lugar, ev.pages, ev.warnings)
                    rl.event("event_partition", event_id=ev.event_id, fecha_iso=ev.fecha_iso, lugar=ev.lugar,
                             tema=ev.tema, pages=ev.pages, warnings=ev.warnings, table_run=type_run.run_id)
                events.extend(run_events)
                event_id_offset += len(run_events)
            # R-1/R-6: consolidar eventos entre TableTypeRuns, renumerar y calcular fanout.
            events, headers_by_page = _consolidate_events(events, headers_by_run, type_runs)
            for ev in events:
                _LOG.info("event %d (consolidated): fecha=%s lugar=%r pages=%s fanout=%d warnings=%s",
                          ev.event_id, ev.fecha_iso, ev.lugar, ev.pages, ev.inference_fanout, ev.warnings)
                rl.event("event_partition_consolidated", event_id=ev.event_id, fecha_iso=ev.fecha_iso,
                         lugar=ev.lugar, tema=ev.tema, pages=ev.pages, warnings=ev.warnings,
                         inference_fanout=ev.inference_fanout)
        page_to_event = {pg: ev for ev in events for pg in ev.pages}

        # ---- Stage 3: post-processing, entity disambiguation, secondary DNI check, confidence, dedup
        all_rows_out = []
        dedup_inputs: list[RowForDedup] = []
        skipped_empty = 0
        skipped_header = 0
        page_out: dict[int, int] = {}
        row_meta: dict[str, dict] = {}
        with rl.stage("postprocess"):
            # Data-driven batch lexicon: surnames repeated across pages are likely real.
            surname_counts: Counter = Counter()
            for p, r in work_items:
                row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
                ext, _, _, _ = extracted[row_id]
                if ext is not None and ext.apellido_paterno:
                    norm = strip_accents(ext.apellido_paterno).upper().strip()
                    if norm:
                        surname_counts[norm] += 1
            batch_lexicon = {s for s, c in surname_counts.items() if c >= 2}

            # Phase A: deterministic per-row preparation (no OCR subprocesses).
            prepared: list[dict] = []
            for p, r in work_items:
                row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
                extraction, meta, row_status, _ms = extracted[row_id]
                if r.is_empty and not keep_empty_rows:
                    skipped_empty += 1
                    rl.result(row_id=row_id, page=p.page_num, row_index=r.row_index, written_to_csv=False,
                              reason="empty row (no ink)", row_status=row_status)
                    continue
                if extraction is None:
                    extraction = AttendanceRowExtraction(tiene_firma=False, observacion_visual="ILEGIBLE")
                else:
                    # Copy before mutating in-place so cached objects stay clean
                    extraction = extraction.model_copy(deep=True)

                # R-2: auditar valores anulados por fuga de prompt sin alterar el CSV.
                scrub_debug: dict = {}
                leaked_fields = scrub_row_prompt_leakage(extraction, debug=scrub_debug)
                if scrub_debug.get("scrubbed_values"):
                    rl.event("row_scrubbed", row_id=row_id,
                             scrubbed_values=scrub_debug["scrubbed_values"])
                has_prompt_leak = len(leaked_fields) > 0

                if is_header_noise_row(extraction.texto_crudo, extraction.dni_crudo,
                                       extraction.celular_crudo, extraction.correo):
                    skipped_header += 1
                    rl.result(row_id=row_id, page=p.page_num, row_index=r.row_index, written_to_csv=False,
                              reason="title/header line leaked into table body", row_status=row_status)
                    continue

                if not mock and not keep_empty_rows and is_blank_extraction(extraction):
                    skipped_empty += 1
                    rl.result(row_id=row_id, page=p.page_num, row_index=r.row_index, written_to_csv=False,
                              reason="empty row (VLM FILA_VACIA, no data fields)", row_status=row_status)
                    continue

                event = page_to_event.get(p.page_num)
                has_dni_col = _page_has_dni_column(p)

                cross = _cross_check_for_page(has_dni_col, extraction.dni_crudo, extraction.celular_crudo)
                if not has_dni_col:
                    # R-8: un CE de 9 dígitos con prefijo 00 se conserva aunque la plantilla
                    # no tenga columna DNI detectada; el resto sigue en NO_DNI_COLUMN.
                    if cross.dni_final and re.fullmatch(r"00\d{7}", cross.dni_final):
                        dni_triage = triage_dni(cross.dni_final)
                        final_dni_display = dni_triage.dni_raw
                    else:
                        dni_triage = triage_dni(None)
                        dni_triage.status = "NO_DNI_COLUMN"
                        final_dni_display = None
                else:
                    dni_triage = triage_dni(cross.dni_final)
                    # R-8: el CE de 9 dígitos conserva su valor completo y no se trunca como celular.
                    if dni_triage.status == "OK_CE_9_DIGITS":
                        final_dni_display = dni_triage.dni_raw
                    else:
                        final_dni_display = dni_triage.dni_padded_candidate or dni_triage.dni_raw

                if final_dni_display is not None:
                    final_dni_display = str(final_dni_display).strip()
                final_cel_display = str(cross.celular_final).strip() if cross.celular_final is not None else None

                ent_cls = classify_organization_vs_institution(
                    organizacion_ospa=extraction.organizacion_ospa,
                    institucion=extraction.institucion,
                    cargo=extraction.cargo,
                    correo=extraction.correo,
                )
                surname_ok, surname_suggestion = surname_lexicon_check(
                    extraction.apellido_paterno, extra_lexicon=batch_lexicon)

                prepared.append({
                    "p": p, "r": r, "row_id": row_id, "extraction": extraction, "meta": meta,
                    "row_status": row_status, "leaked_fields": leaked_fields,
                    "has_prompt_leak": has_prompt_leak, "event": event, "has_dni_col": has_dni_col,
                    "cross": cross, "dni_triage": dni_triage, "final_dni_display": final_dni_display,
                    "final_cel_display": final_cel_display, "ent_cls": ent_cls,
                    "surname_ok": surname_ok, "surname_suggestion": surname_suggestion,
                })

            # Phase B: batch secondary OCR over cropped DNI cells.
            tokens_map: dict[str, list[str]] = {}
            if not mock:
                ocr_ids: list[str] = []
                ocr_crops: list[np.ndarray] = []
                for item in prepared:
                    dni = item["final_dni_display"]
                    if not dni or not re.fullmatch(r"\d{8}", dni):
                        continue
                    crop = item["r"].dni_crop
                    if crop is not None and crop.size > 0:
                        ocr_ids.append(item["row_id"])
                        ocr_crops.append(crop)
                if ocr_crops:
                    batch = recognize_dni_batch(ocr_crops, max_workers=max_workers)
                    tokens_map = dict(zip(ocr_ids, batch))

            # Phase C: secondary verification, confidence, and row assembly in original order.
            for item in prepared:
                p, r = item["p"], item["r"]
                row_id = item["row_id"]
                extraction = item["extraction"]
                meta = item["meta"]
                row_status = item["row_status"]
                leaked_fields = item["leaked_fields"]
                has_prompt_leak = item["has_prompt_leak"]
                event = item["event"]
                has_dni_col = item["has_dni_col"]
                cross = item["cross"]
                dni_triage = item["dni_triage"]
                final_dni_display = item["final_dni_display"]
                final_cel_display = item["final_cel_display"]
                ent_cls = item["ent_cls"]
                surname_ok = item["surname_ok"]
                surname_suggestion = item["surname_suggestion"]

                sec_ver = verify_dni_secondary(
                    row_image=r.image if (not mock and r.dni_crop is not None) else None,
                    dni_final=final_dni_display,
                    texto_crudo=extraction.texto_crudo,
                    celular_final=final_cel_display,
                    use_tesseract=not mock,
                    dni_crop=r.dni_crop,
                    tess_tokens=tokens_map.get(row_id),
                )

                extra_notes = list(cross.notes) + list(sec_ver.notes) + list(ent_cls.notes)
                if leaked_fields:
                    extra_notes.append(f"PROMPT_LEAK_DETECTED:{','.join(leaked_fields)}")
                if surname_suggestion:
                    extra_notes.append(f"apellido sugerido: {surname_suggestion}")
                if row_status == "ERROR":
                    extra_notes.append(f"extraccion fallida: {str(meta.get('error'))[:120]}")
                # R-3: marcar filas con un solo token de nombre como posible renglón partido.
                split_flag = flag_possible_split_row(
                    extraction.apellido_paterno, extraction.apellido_materno, extraction.nombres
                )
                if split_flag:
                    extra_notes.append(POSIBLE_RENGLON_PARTIDO)
                # R-9: cruzar firma declarada por el VLM con densidad de tinta de la celda FIRMA.
                sig_warn = check_signature_visual_consistency(
                    extraction.tiene_firma, r.firma_ink_ratio
                )
                if sig_warn:
                    extra_notes.append(sig_warn)
                # R-10: normalizar correo y registrar la nota correspondiente.
                correo_norm, correo_note = normalize_email(extraction.correo)
                if correo_note:
                    extra_notes.append(correo_note)
                # R-7: nota cuando el valor heredado de la fila anterior fue efectivamente usado.
                arrastre_info = meta.get("arrastre_inherited") if isinstance(meta, dict) else None
                if isinstance(arrastre_info, dict):
                    arr_field = arrastre_info.get("field")
                    arr_value = arrastre_info.get("value")
                    if arr_field and arr_value:
                        # R-7: comparar normalizado (sin acentos/mayúsculas/espacios) para no perder la nota
                        # por diferencias triviales de transcripción del VLM.
                        actual = strip_accents(str(getattr(extraction, arr_field, None) or "")).upper().strip()
                        expected = strip_accents(str(arr_value)).upper().strip()
                        if actual and actual == expected:
                            extra_notes.append("ORGANIZACION_HEREDADA_DE_FILA_ANTERIOR")

                dni_sc, dni_reasons = score_dni(
                    meta.get("min_dni_prob"),
                    dni_triage.status,
                    sec_ver.secondary_recognizer_agrees,
                    has_dni_column=has_dni_col,
                    reniec_check_digit_valid=dni_triage.check_digit_valid,
                )
                if sec_ver.conflict_strength == "weak":
                    dni_sc = min(dni_sc, 0.80)
                    dni_reasons.append("conflicto OCR secundario débil (revisar)")
                name_present = bool(extraction.apellido_paterno or extraction.apellido_materno or extraction.nombres)
                name_sc, name_reasons = score_name(meta.get("name_geomean"), surname_ok,
                                                   name_present=name_present)
                event_sc, event_reasons = score_event(event.warnings if event else [])
                conf = classify(
                    dni_score=dni_sc,
                    name_score=name_sc,
                    event_score=event_sc,
                    dni_status=dni_triage.status,
                    has_illegible_marker="?" in (final_dni_display or ""),
                    dual_ocr_digit_conflict=sec_ver.dual_ocr_digit_conflict,
                    has_prompt_leakage=has_prompt_leak,
                    has_dni_column=has_dni_col,
                    name_present=name_present,
                    secondary_conflict_strong=(sec_ver.conflict_strength != "weak"),
                )

                name_text = normalize_name_only(
                    extraction.apellido_paterno,
                    extraction.apellido_materno,
                    extraction.nombres,
                )

                row_out = {
                    "row_id": row_id,
                    "page": p.page_num,
                    "event_id": event.event_id if event else -1,
                    "fecha_evento": event.fecha_iso if event else None,
                    "lugar_evento": event.lugar if event else None,
                    "tema_evento": event.tema if event else None,
                    "numero_fila": extraction.numero_fila,
                    "apellido_paterno": extraction.apellido_paterno,
                    "apellido_materno": extraction.apellido_materno,
                    "nombres": extraction.nombres,
                    "texto_crudo": extraction.texto_crudo,
                    "dni_final": final_dni_display,
                    "dni_status": dni_triage.status,
                    # R-8: un CE de 9 dígitos con prefijo 00 se clasifica siempre como CE,
                    # aunque el VLM haya sugerido otro tipo de documento.
                    "tipo_doc": (
                        dni_triage.tipo_doc_guess
                        if dni_triage.status == "OK_CE_9_DIGITS"
                        else (extraction.tipo_doc or dni_triage.tipo_doc_guess)
                    ),
                    "cargo": ent_cls.cargo,
                    "organizacion_ospa": ent_cls.organizacion_ospa,
                    "institucion": ent_cls.institucion,
                    "ubicacion": extraction.ubicacion_caleta_region,
                    "correo": correo_norm,
                    "celular_final": final_cel_display,
                    "tiene_firma": extraction.tiene_firma,
                    "dni_copiado_a_celular": cross.dni_copied_to_phone,
                    "observacion_visual": extraction.observacion_visual,
                    "estado_confianza": conf.status,
                    "dni_score": round(conf.dni_score, 2),
                    "name_score": round(conf.name_score, 2),
                    "posibles_duplicados": "",
                    "advertencias": "; ".join(dni_reasons + name_reasons + event_reasons + extra_notes),
                }
                all_rows_out.append(row_out)
                row_meta[row_id] = {
                    "name_text": name_text,
                    "dni_sc": dni_sc,
                    "name_sc": name_sc,
                    "event_sc": event_sc,
                    "illegible": "?" in (final_dni_display or ""),
                    "dni_status": dni_triage.status,
                    "prompt_leaked": has_prompt_leak,
                    "digit_conflict": sec_ver.dual_ocr_digit_conflict,
                    "conflict_strength": sec_ver.conflict_strength,
                    "possible_split_row": split_flag,
                }
                page_out[p.page_num] = page_out.get(p.page_num, 0) + 1

        # R-3: fusionar filas fragmentadas adyacentes antes de deduplicar/exportar.
        n_rows_before_merge = len(all_rows_out)
        all_rows_out = merge_split_rows(all_rows_out, row_meta)
        merged_fragments = n_rows_before_merge - len(all_rows_out)
        # Reconstruir dedup_inputs y contadores para que la fusión no deje dos filas.
        dedup_inputs = []
        page_out = {}
        for row in all_rows_out:
            dedup_inputs.append(RowForDedup(
                row_id=row["row_id"],
                name_text=normalize_name_only(
                    row["apellido_paterno"], row["apellido_materno"], row["nombres"]
                ),
                dni_final=row["dni_final"],
                event_id=row["event_id"] if row["event_id"] != -1 else None,
            ))
            page_out[row["page"]] = page_out.get(row["page"], 0) + 1
            meta_row = row_meta.get(row["row_id"])
            if meta_row is not None:
                meta_row["name_text"] = dedup_inputs[-1].name_text

        dup_map = find_duplicates(dedup_inputs)
        n_same_event_dup = sum(
            1 for row in all_rows_out
            if any(m.scope == "SAME_EVENT_DUPLICATE" for m in dup_map.get(row["row_id"], [])))
        n_cross_event_attendee = sum(
            1 for row in all_rows_out
            if any(m.scope == "CROSS_EVENT_ATTENDEE" for m in dup_map.get(row["row_id"], [])))
        _corroborate(all_rows_out, dup_map, row_meta)
        for row in all_rows_out:
            row["posibles_duplicados"] = duplicates_column(row["row_id"], dup_map)
            rl.result(written_to_csv=True, row_status=extracted[row["row_id"]][2], **row)
            _LOG.info("%s -> dni=%s (%s) conf=%s nombre=%r cel=%s | %s", row["row_id"], row["dni_final"],
                      row["dni_status"], row["estado_confianza"],
                      row["texto_crudo"] or f'{row["apellido_paterno"]} {row["apellido_materno"]} {row["nombres"]}',
                      row["celular_final"], row["advertencias"] or "-")

        n_total = len(all_rows_out)
        # R-4: contrato de datos total detectado == exportadas + vacías omitidas + descartadas auditadas.
        total_detected = len(work_items)
        data_contract = _build_data_contract(
            total_detected, n_total, skipped_empty, skipped_header, merged_fragments
        )
        contract_ok = data_contract["ok"]
        if not contract_ok:
            _LOG.error(
                "DATA_CONTRACT_VIOLATION: detectadas=%d exportadas=%d vacias=%d descartadas=%d "
                "(cabecera=%d fusionadas=%d)",
                total_detected, n_total, skipped_empty,
                data_contract["filas_descartadas_auditadas"], skipped_header, merged_fragments,
            )
            rl.event("data_contract_violation", **data_contract)
        n_ver = sum(1 for r in all_rows_out if r["estado_confianza"] == "VERIFICADO")
        n_rev = sum(1 for r in all_rows_out if r["estado_confianza"] == "REVISION_SUGERIDA")
        n_alt = sum(1 for r in all_rows_out if r["estado_confianza"] == "ALERTA_CRITICA")
        n_dup = sum(1 for r in all_rows_out if r["posibles_duplicados"])
        mean_dni_sc = round(sum(r["dni_score"] for r in all_rows_out) / max(n_total, 1), 3)
        mean_name_sc = round(sum(r["name_score"] for r in all_rows_out) / max(n_total, 1), 3)

        unresolved_pages = [r.page_num for r in resolutions if r.status == "UNRESOLVED_PASS"]
        no_table_pages = [r.page_num for r in resolutions if r.status == "OK_NO_TABLE_DETECTED"]
        partial_pages = [r.page_num for r in resolutions
                         if r.layout is not None and r.layout.is_partial]

        pages_summary = []
        for r in resolutions:
            ev = page_to_event.get(r.page_num)
            info = {"page": r.page_num, "status": r.status, "rotation": r.rotation, "usable": r.usable,
                    "is_blank": r.is_blank, "note": page_notes.get(r.page_num),
                    "event_id": ev.event_id if ev else None,
                    "rows_cut": page_rows.get(r.page_num, {}).get("cut", 0),
                    "rows_empty": page_rows.get(r.page_num, {}).get("empty", 0),
                    "rows_written": page_out.get(r.page_num, 0)}
            pages_summary.append(info)
            rl.event("page_result", **info)
            _LOG.info("page %d result: %s", r.page_num, info)

        audit_log = {
            "run_id": rl.run_id,
            "log_dir": str(rl.dir),
            "blank_pages": [r.page_num for r in resolutions if r.is_blank],
            "unresolved_pages": unresolved_pages,
            "no_table_pages": no_table_pages,
            "partial_pages": partial_pages,
            "rotation_applied": {r.page_num: r.rotation for r in resolutions},
            "schemas_detected": {
                r.page_num: r.layout.schema_fingerprint for r in resolutions if r.layout is not None
            },
            "table_type_runs": [
                {"run_id": tr.run_id, "label": tr.label, "pages": tr.pages,
                 "low_confidence_boundaries": tr.low_confidence_boundaries}
                for tr in type_runs
            ],
            "quality_metrics": {
                "total_rows": n_total,
                "verificado": n_ver,
                "revision_sugerida": n_rev,
                "alerta_critica": n_alt,
                "pct_auto_verificado": round(100.0 * n_ver / max(n_total, 1), 1),
                "mean_dni_confidence": mean_dni_sc,
                "mean_name_confidence": mean_name_sc,
                "rows_with_duplicates": n_dup,
                "same_event_duplicates": n_same_event_dup,
                "cross_event_attendees": n_cross_event_attendee,
                "empty_rows_skipped": skipped_empty,
                "header_rows_skipped": skipped_header,
                "merged_fragments": merged_fragments,
                "rows_arrastre_reextracted": summary.get("rows_arrastre_reextracted", 0),
                "rows_corroborated": sum(1 for r in all_rows_out if "corroborado" in (r["advertencias"] or "")),
            },
            "events": [
                {"event_id": e.event_id, "fecha_iso": e.fecha_iso, "lugar": e.lugar, "tema": e.tema,
                 "pages": e.pages, "warnings": e.warnings, "inference_fanout": e.inference_fanout}
                for e in events
            ],
            "data_contract": data_contract,
            "correlative_anomalies": correlative_warnings,
            "preprocess": {
                "page_quality": {str(pn): q for pn, q in page_quality.items()},
                "page_resolution_warnings": {
                    str(pn): ws for pn, ws in page_resolution_warnings.items() if ws
                },
                "page_perceptual_hashes": {str(pn): h for pn, h in page_phash.items()},
                "duplicate_pages": [list(pair) for pair in duplicate_pages],
            },
            "warnings": ["DATA_CONTRACT_VIOLATION"] if not contract_ok else [],
        }

        with rl.stage("write_outputs"):
            def _w_csv(f):
                writer = csv.DictWriter(f, fieldnames=CSV_FIELDS)
                writer.writeheader()
                # R-4: neutralizar inyección de fórmulas en celdas de texto libre al exportar.
                writer.writerows(_sanitize_row_for_csv(row) for row in all_rows_out)
            _atomic_write_text(out_csv, _w_csv)
            audit_path = str(Path(out_csv).with_suffix(".audit.json"))
            audit_log["cache"] = cache.summary()
            _atomic_write_text(audit_path, lambda f: json.dump(audit_log, f, ensure_ascii=False, indent=2, default=str))

        summary.update({
            "status": "SUCCESS" if n_total >= 1 else "NO_ROWS",
            "rows_out": n_total, "empty_rows_skipped": skipped_empty, "audit_json": audit_path,
            "trust_tiers": {"VERIFICADO": n_ver, "REVISION_SUGERIDA": n_rev, "ALERTA_CRITICA": n_alt},
            "mean_dni_confidence": mean_dni_sc, "mean_name_confidence": mean_name_sc,
            "duplicates": n_dup, "same_event_duplicates": n_same_event_dup,
            "cross_event_attendees": n_cross_event_attendee,
            "blank_pages": audit_log["blank_pages"], "unresolved_pages": unresolved_pages,
            "no_table_pages": no_table_pages, "partial_pages": partial_pages,
            "events": len(events), "pages": pages_summary,
            "data_contract": data_contract,
            "correlative_anomalies": correlative_warnings,
            "merged_fragments": merged_fragments,
            "inference_fanout": {str(e.event_id): e.inference_fanout for e in events},
            "warnings": audit_log["warnings"],
        })
        if n_total == 0:
            _LOG.warning("run finished but produced ZERO rows -> status NO_ROWS (not a successful run)")

        print(f"Wrote {n_total} rows -> {out_csv}")
        print(f"Audit log -> {audit_path}")
        print(f"Trust tiers: VERIFICADO={n_ver} | REVISION_SUGERIDA={n_rev} | ALERTA_CRITICA={n_alt}")
        print(f"Mean confidence: DNI={mean_dni_sc:.3f} | Name={mean_name_sc:.3f} | Duplicates={n_dup}")
        if unresolved_pages or no_table_pages:
            print(f"Pages skipped for manual review: unresolved={unresolved_pages} no_table={no_table_pages}")
        print(f"Table-type runs detected: {[(tr.label, tr.pages) for tr in type_runs]}")
        print(f"Cache: {cache.summary()}")
        print(f"Run log: {rl.dir}")
        return summary
    except BaseException as exc:
        summary["status"] = "INTERRUPTED" if isinstance(exc, KeyboardInterrupt) else "FAILED"
        summary["error"] = repr(exc)
        rl.exception("run", exc)
        raise
    finally:
        summary["cache"] = cache.summary()
        rl.finish(summary)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf_path")
    ap.add_argument("--out", default="data/output.csv")
    ap.add_argument("--mock", action="store_true", help="run without any VLM calls (plumbing test)")
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--batch-rotation", type=int, default=90)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--header-workers", type=int, default=16)
    ap.add_argument("--cache-dir", default=None, help="default: <out dir>/.ocr_cache")
    ap.add_argument("--no-cache", action="store_true", help="bypass the cache entirely")
    ap.add_argument("--refresh", action="store_true", help="ignore cached results and recompute (rewrites cache)")
    ap.add_argument("--log-dir", default=None, help="default: <out dir>/logs")
    ap.add_argument("--keep-empty-rows", action="store_true", help="also write rows with no ink to the CSV")
    ap.add_argument("--empty-ink-thresh", type=float, default=0.028,
                    help="rows with ink_ratio below this are treated as empty (VLM not called). Sample scans: blank rows <=0.019, filled rows >=0.038")
    ap.add_argument("--verbose", action="store_true", help="DEBUG-level console output (run.log is always DEBUG)")
    ap.add_argument("--non-interactive", action="store_true", help="Fail immediately on VLM config/routing errors without prompting")
    args = ap.parse_args()
    summary = run(
        args.pdf_path,
        args.out,
        mock=args.mock,
        dpi=args.dpi,
        batch_fixed_rotation=args.batch_rotation,
        max_workers=args.workers,
        header_workers=args.header_workers,
        cache_dir=args.cache_dir,
        use_cache=not args.no_cache,
        refresh=args.refresh,
        log_dir=args.log_dir,
        keep_empty_rows=args.keep_empty_rows,
        verbose=args.verbose,
        empty_ink_thresh=args.empty_ink_thresh,
        interactive=(not args.non_interactive) and sys.stdin.isatty(),
    )
    sys.exit(0 if summary["status"] == "SUCCESS" else 2)
