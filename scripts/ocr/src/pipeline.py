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
import sys
import time
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from preprocess import pdf_to_raw_images
from robust_layout import resolve_batch_layout, PageResolution, TableTypeRun
from segment import cut_rows, crop_event_header, enhance_clahe, TableLayout, RowCrop
from schema import (
    AttendanceRowExtraction,
    HeaderExtractionLiteral,
    HeaderExtractionNormalized,
    ROW_SYSTEM_PROMPT,
    HEADER_PASS_A_PROMPT,
    HEADER_PASS_B_PROMPT,
)
from postprocess import triage_dni, cross_check_dni_celular, surname_lexicon_check
from confidence import score_dni, score_name, score_event, classify
from dedup import RowForDedup, normalize_name_only, find_duplicates, duplicates_column
from event_partition import PageHeader, EventPartition, partition_events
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


def mock_row_extractor(row_crop: RowCrop) -> tuple[AttendanceRowExtraction, dict]:
    obj = AttendanceRowExtraction(tiene_firma=False, observacion_visual="FILA_VACIA")
    return obj, {"mock": True, "min_dni_prob": None, "name_geomean": None}


def real_row_extractor(row_crop: RowCrop) -> tuple[AttendanceRowExtraction | None, dict]:
    from vlm_client import call_vlm_structured, VLMConfig
    return call_vlm_structured(
        image=row_crop.image,
        system_prompt=ROW_SYSTEM_PROMPT,
        user_instruction="Transcribe esta fila según el esquema JSON indicado.",
        schema=AttendanceRowExtraction,
        cfg=VLMConfig(temperature=0.0),
    )


def extract_page_header_dual_pass(
    page_num: int, image, is_blank: bool, layout: TableLayout, mock: bool, debug: dict | None = None
) -> PageHeader:
    """Orthogonal Pass A (literal, temp=0) + Pass B (CLAHE-enhanced, temp=0.2)
    over the top metadata block.

    Takes the resolved page's own fields directly (page_num/image/is_blank)
    rather than a `preprocess.PageImage`, since the page now comes from
    `robust_layout.resolve_batch_layout` (per-page orientation cascade, see
    `run()` below) instead of `preprocess.process_batch`.
    """
    if is_blank or mock:
        return PageHeader(
            page_num=page_num,
            schema_fingerprint=layout.schema_fingerprint,
            fecha_iso=None,
            lugar=None,
            tema=None,
            is_blank=is_blank,
        )

    from vlm_client import call_vlm_structured, VLMConfig
    header_img = crop_event_header(image, layout)
    header_clahe = enhance_clahe(header_img)

    pass_a, _ = call_vlm_structured(
        image=header_img,
        system_prompt=HEADER_PASS_A_PROMPT,
        user_instruction="Extrae literalmente Fecha, Lugar y Tema.",
        schema=HeaderExtractionLiteral,
        cfg=VLMConfig(temperature=0.0, max_tokens=300, logprobs=False),
    )
    pass_b, _ = call_vlm_structured(
        image=header_clahe,
        system_prompt=HEADER_PASS_B_PROMPT,
        user_instruction="Normaliza Fecha (YYYY-MM-DD), Lugar y Tema.",
        schema=HeaderExtractionNormalized,
        cfg=VLMConfig(temperature=0.2, max_tokens=350, logprobs=False),
    )

    if debug is not None:
        debug["pass_a"] = pass_a.model_dump() if pass_a else None
        debug["pass_b"] = pass_b.model_dump() if pass_b else None
    fecha_iso = pass_b.fecha_iso if pass_b else None
    lugar = (pass_b.lugar_normalizado if pass_b and pass_b.lugar_normalizado
             else (pass_a.lugar_texto if pass_a else None))
    tema = (pass_b.tema_normalizado if pass_b and pass_b.tema_normalizado
            else (pass_a.tema_texto if pass_a else None))

    return PageHeader(
        page_num=page_num,
        schema_fingerprint=layout.schema_fingerprint,
        fecha_iso=fecha_iso,
        lugar=lugar,
        tema=tema,
        is_blank=False,
    )


def _header_fp() -> str:
    from vlm_client import VLMConfig
    c = VLMConfig()
    return fingerprint(model=c.model, prompts=[HEADER_PASS_A_PROMPT, HEADER_PASS_B_PROMPT],
                       schemas=[HeaderExtractionLiteral.model_json_schema(),
                                HeaderExtractionNormalized.model_json_schema()],
                       passes=[dict(t=0.0, max_tokens=300), dict(t=0.2, max_tokens=350)],
                       code=code_version("vlm_client.py", "schema.py", "segment.py", "robust_layout.py",
                                         "preprocess.py"))


def _row_fp(mock: bool) -> str:
    if mock:
        return fingerprint(mock=True, code=code_version("pipeline.py"))
    from vlm_client import VLMConfig
    c = VLMConfig()
    return fingerprint(mock=False, model=c.model, temperature=0.0, freq=c.frequency_penalty,
                       max_tokens=c.max_tokens, logprobs=c.logprobs, top=c.top_logprobs,
                       no_reasoning=c.disable_reasoning, system=ROW_SYSTEM_PROMPT,
                       schema=AttendanceRowExtraction.model_json_schema(),
                       code=code_version("vlm_client.py", "schema.py"))


def _extract_row(p: PageResolution, r: RowCrop, extractor, cache: Cache, row_fp: str, mock: bool, rl: RunLogger):
    """One row -> (extraction, meta, status). Never raises.
    status: SKIPPED_EMPTY | CACHE_HIT | COMPUTED | ERROR.  Only COMPUTED results are written to the cache."""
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
            key = f"{hash_image(r.image)}-{row_fp}"
            hit = cache.get("rows", key)
            if hit is not None:
                try:
                    ext = AttendanceRowExtraction.model_validate(hit["extraction"]) if hit["extraction"] else None
                    meta, status = hit["meta"], "CACHE_HIT"
                except Exception as exc:          # schema drifted under a stale entry -> recompute
                    _LOG.warning("%s: cached entry failed validation (%r); recomputing", row_id, exc)
                    ext, hit = None, None
            if hit is None:
                ext, meta = extractor(r)
                meta = meta or {}
                if ext is None or meta.get("error"):
                    status = "ERROR"
                    meta.setdefault("error", "extractor returned no valid object")
                else:
                    status = "COMPUTED"
                    cache.put("rows", key, {"extraction": ext.model_dump(), "meta": meta})
    except Exception as exc:
        ext, meta, status = None, {"error": repr(exc), "traceback": traceback.format_exc()}, "ERROR"
        _LOG.error("%s: extractor raised %r", row_id, exc)
    ms = round((time.perf_counter() - t) * 1000)
    rl.event("row_extracted", row_id=row_id, page=p.page_num, row_index=r.row_index, status=status, ms=ms,
             y0=r.y0, y1=r.y1, height_flag=r.height_flag, ink_ratio=r.ink_ratio, is_empty=r.is_empty,
             extraction=ext.model_dump() if ext else None, meta=meta)
    _LOG.debug("%s [%s %dms] flag=%s ink=%.4f", row_id, status, ms, r.height_flag, r.ink_ratio)
    return ext, meta, status, ms


def _atomic_write_text(path: str, writer) -> None:
    tmp = f"{path}.tmp{os.getpid()}"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        writer(f)
    os.replace(tmp, path)


def run(
    pdf_path: str,
    out_csv: str,
    mock: bool = True,
    dpi: int = 300,
    batch_fixed_rotation: int | None = None,
    max_workers: int = 8,
    cache_dir: str | None = None,
    use_cache: bool = True,
    refresh: bool = False,
    log_dir: str | None = None,
    keep_empty_rows: bool = False,
    verbose: bool = False,
    empty_ink_thresh: float = 0.028,
) -> dict:
    """Run the pipeline. Returns the run summary dict (also written to <log_dir>/<run_id>/summary.json).

    Idempotency: results are cached per page / per row by pixel content + config fingerprint (see cache.py),
    so re-running the same PDF recomputes nothing, an extended PDF computes only the new pages, and an
    interrupted run resumes where it stopped. `refresh=True` ignores cached reads (and rewrites them);
    `use_cache=False` bypasses the cache entirely. Outputs are written atomically.

    Logging: every run writes run.log / events.jsonl / results.jsonl / summary.json (see runlog.py).
    status = SUCCESS only if >=1 row was written; NO_ROWS / FAILED / INTERRUPTED otherwise.
    """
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

        # ---- Stage 0: render
        with rl.stage("render", dpi=dpi):
            raw_pages = pdf_to_raw_images(pdf_path, dpi=dpi)
            page_hashes = {pn: hash_image(img) for pn, img in raw_pages}
            for pn, img in raw_pages:
                rl.event("page_rendered", page=pn, shape=list(img.shape), pixel_hash=page_hashes[pn])
            _LOG.info("rendered %d pages", len(raw_pages))
        summary["pages_total"] = len(raw_pages)

        # ---- Stage 1: orientation cascade + schema fingerprint + table-type runs (cached per page)
        with rl.stage("layout"):
            resolutions, type_runs = resolve_batch_layout(
                raw_pages, dpi=dpi, batch_preferred_rotation=batch_fixed_rotation,
                cache=cache, page_hashes=page_hashes, log=rl)
        res_by_page: dict[int, PageResolution] = {r.page_num: r for r in resolutions}

        # ---- Stage 1A: dual-pass header + event partition, once per table-type run (headers cached per page)
        events: list[EventPartition] = []
        page_notes: dict[int, str] = {}
        with rl.stage("headers_and_events"):
            hfp = None if mock else _header_fp()
            event_id_offset = 0
            for type_run in type_runs:
                run_headers: list[PageHeader] = []
                for page_num in type_run.pages:
                    res = res_by_page[page_num]
                    if not res.usable and not res.is_blank:
                        page_notes[page_num] = f"skipped: {res.status}"
                        continue
                    if res.is_blank or not res.usable:
                        run_headers.append(PageHeader(page_num, "BLANK", None, None, None, is_blank=True))
                        page_notes[page_num] = "blank"
                        rl.event("header_result", page=page_num, source="n/a", blank=True)
                        continue
                    t = time.perf_counter()
                    debug: dict = {}
                    src = "computed"
                    hkey = None if mock else f"{page_hashes[page_num]}-{hfp}"
                    cached = cache.get("header", hkey) if hkey else None
                    try:
                        if cached is not None:
                            hdr = PageHeader(page_num=page_num, **cached["header"])
                            debug, src = cached.get("debug", {}), "cache"
                        else:
                            hdr = extract_page_header_dual_pass(page_num, res.image, False, res.layout,
                                                                mock=mock, debug=debug)
                            if hkey and (debug.get("pass_a") or debug.get("pass_b")):
                                cache.put("header", hkey, {
                                    "header": {"schema_fingerprint": hdr.schema_fingerprint,
                                               "fecha_iso": hdr.fecha_iso, "lugar": hdr.lugar,
                                               "tema": hdr.tema, "is_blank": hdr.is_blank},
                                    "debug": debug})
                    except Exception as exc:
                        rl.exception(f"header page {page_num}", exc)
                        hdr = PageHeader(page_num, res.layout.schema_fingerprint, None, None, None)
                        src = "error"
                    run_headers.append(hdr)
                    _LOG.info("page %d header [%s]: fecha=%s lugar=%r tema=%r", page_num, src,
                              hdr.fecha_iso, hdr.lugar, hdr.tema)
                    rl.event("header_result", page=page_num, source=src, fecha_iso=hdr.fecha_iso,
                             lugar=hdr.lugar, tema=hdr.tema, schema=hdr.schema_fingerprint,
                             raw_passes=debug, seconds=round(time.perf_counter() - t, 3))
                run_events = partition_events(run_headers)
                for ev in run_events:
                    ev.event_id += event_id_offset
                    _LOG.info("event %d: fecha=%s lugar=%r pages=%s warnings=%s", ev.event_id, ev.fecha_iso,
                              ev.lugar, ev.pages, ev.warnings)
                    rl.event("event_partition", event_id=ev.event_id, fecha_iso=ev.fecha_iso, lugar=ev.lugar,
                             tema=ev.tema, pages=ev.pages, warnings=ev.warnings, table_run=type_run.run_id)
                events.extend(run_events)
                event_id_offset += len(run_events)
        page_to_event = {pg: ev for ev in events for pg in ev.pages}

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

        # ---- Stage 2: row extraction (cached per row crop; failures isolated per row, never cached)
        row_fp = _row_fp(mock)
        extracted: dict[str, tuple] = {}
        with rl.stage("extract", rows=len(work_items), workers=1 if mock else max_workers):
            def _job(item):
                p, r = item
                return f"p{p.page_num:02d}_r{r.row_index:02d}", _extract_row(p, r, extractor, cache, row_fp, mock, rl)
            if mock or max_workers <= 1:
                for item in work_items:
                    k, v = _job(item); extracted[k] = v
            else:
                with ThreadPoolExecutor(max_workers=max_workers) as pool:
                    for fut in as_completed([pool.submit(_job, it) for it in work_items]):
                        k, v = fut.result(); extracted[k] = v
            st = {}
            for ext, meta, status, ms in extracted.values():
                st[status] = st.get(status, 0) + 1
            summary["row_status"] = st
            _LOG.info("row extraction status counts: %s", st)

        # ---- Stage 3: post-processing, confidence, dedup (original logic) + one result record per row
        all_rows_out = []
        dedup_inputs: list[RowForDedup] = []
        skipped_empty = 0
        page_out: dict[int, int] = {}
        with rl.stage("postprocess"):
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

                event = page_to_event.get(p.page_num)

                cross = cross_check_dni_celular(extraction.dni_crudo, extraction.celular_crudo)
                dni_triage = triage_dni(cross.dni_final)
                final_dni_display = dni_triage.dni_padded_candidate or dni_triage.dni_raw

                surname_ok, surname_suggestion = surname_lexicon_check(extraction.apellido_paterno)
                extra_notes = list(cross.notes)
                if surname_suggestion:
                    extra_notes.append(f"apellido sugerido: {surname_suggestion}")
                if row_status == "ERROR":
                    extra_notes.append(f"extraccion fallida: {str(meta.get('error'))[:120]}")

                dni_sc, dni_reasons = score_dni(meta.get("min_dni_prob"), dni_triage.status, None)
                name_sc, name_reasons = score_name(meta.get("name_geomean"), surname_ok)
                event_sc, event_reasons = score_event(event.warnings if event else [])
                conf = classify(
                    dni_score=dni_sc,
                    name_score=name_sc,
                    event_score=event_sc,
                    dni_status=dni_triage.status,
                    has_illegible_marker="?" in (final_dni_display or ""),
                    dual_ocr_digit_conflict=False,
                )

                dedup_inputs.append(RowForDedup(
                    row_id=row_id,
                    name_text=normalize_name_only(
                        extraction.apellido_paterno,
                        extraction.apellido_materno,
                        extraction.nombres,
                    ),
                    dni_final=final_dni_display,
                ))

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
                    "tipo_doc": extraction.tipo_doc or dni_triage.tipo_doc_guess,
                    "cargo": extraction.cargo,
                    "organizacion_ospa": extraction.organizacion_ospa,
                    "institucion": extraction.institucion,
                    "ubicacion": extraction.ubicacion_caleta_region,
                    "correo": extraction.correo,
                    "celular_final": cross.celular_final,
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
                page_out[p.page_num] = page_out.get(p.page_num, 0) + 1

        dup_map = find_duplicates(dedup_inputs)
        for row in all_rows_out:
            row["posibles_duplicados"] = duplicates_column(row["row_id"], dup_map)
            rl.result(written_to_csv=True, row_status=extracted[row["row_id"]][2], **row)
            _LOG.info("%s -> dni=%s (%s) conf=%s nombre=%r cel=%s | %s", row["row_id"], row["dni_final"],
                      row["dni_status"], row["estado_confianza"],
                      row["texto_crudo"] or f'{row["apellido_paterno"]} {row["apellido_materno"]} {row["nombres"]}',
                      row["celular_final"], row["advertencias"] or "-")

        n_total = len(all_rows_out)
        n_ver = sum(1 for r in all_rows_out if r["estado_confianza"] == "VERIFICADO")
        n_rev = sum(1 for r in all_rows_out if r["estado_confianza"] == "REVISION_SUGERIDA")
        n_alt = sum(1 for r in all_rows_out if r["estado_confianza"] == "ALERTA_CRITICA")
        n_dup = sum(1 for r in all_rows_out if r["posibles_duplicados"])
        mean_dni_sc = round(sum(r["dni_score"] for r in all_rows_out) / max(n_total, 1), 3)
        mean_name_sc = round(sum(r["name_score"] for r in all_rows_out) / max(n_total, 1), 3)

        unresolved_pages = [r.page_num for r in resolutions if r.status == "UNRESOLVED_PASS"]
        no_table_pages = [r.page_num for r in resolutions if r.status == "OK_NO_TABLE_DETECTED"]

        # one result record per page, always (blank / skipped pages included)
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
                "empty_rows_skipped": skipped_empty,
            },
            "events": [
                {"event_id": e.event_id, "fecha_iso": e.fecha_iso, "lugar": e.lugar, "tema": e.tema,
                 "pages": e.pages, "warnings": e.warnings}
                for e in events
            ],
        }

        with rl.stage("write_outputs"):
            def _w_csv(f):
                writer = csv.DictWriter(f, fieldnames=CSV_FIELDS)
                writer.writeheader()
                writer.writerows(all_rows_out)
            _atomic_write_text(out_csv, _w_csv)
            audit_path = str(Path(out_csv).with_suffix(".audit.json"))
            audit_log["cache"] = cache.summary()
            _atomic_write_text(audit_path, lambda f: json.dump(audit_log, f, ensure_ascii=False, indent=2, default=str))

        summary.update({
            "status": "SUCCESS" if n_total >= 1 else "NO_ROWS",
            "rows_out": n_total, "empty_rows_skipped": skipped_empty, "audit_json": audit_path,
            "trust_tiers": {"VERIFICADO": n_ver, "REVISION_SUGERIDA": n_rev, "ALERTA_CRITICA": n_alt},
            "mean_dni_confidence": mean_dni_sc, "mean_name_confidence": mean_name_sc,
            "duplicates": n_dup, "blank_pages": audit_log["blank_pages"], "unresolved_pages": unresolved_pages,
            "no_table_pages": no_table_pages, "events": len(events), "pages": pages_summary,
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
    ap.add_argument("--cache-dir", default=None, help="default: <out dir>/.ocr_cache")
    ap.add_argument("--no-cache", action="store_true", help="bypass the cache entirely")
    ap.add_argument("--refresh", action="store_true", help="ignore cached results and recompute (rewrites cache)")
    ap.add_argument("--log-dir", default=None, help="default: <out dir>/logs")
    ap.add_argument("--keep-empty-rows", action="store_true", help="also write rows with no ink to the CSV")
    ap.add_argument("--empty-ink-thresh", type=float, default=0.028,
                    help="rows with ink_ratio below this are treated as empty (VLM not called). Sample scans: blank rows <=0.019, filled rows >=0.038")
    ap.add_argument("--verbose", action="store_true", help="DEBUG-level console output (run.log is always DEBUG)")
    args = ap.parse_args()
    summary = run(
        args.pdf_path,
        args.out,
        mock=args.mock,
        dpi=args.dpi,
        batch_fixed_rotation=args.batch_rotation,
        max_workers=args.workers,
        cache_dir=args.cache_dir,
        use_cache=not args.no_cache,
        refresh=args.refresh,
        log_dir=args.log_dir,
        keep_empty_rows=args.keep_empty_rows,
        verbose=args.verbose,
        empty_ink_thresh=args.empty_ink_thresh,
    )
    sys.exit(0 if summary["status"] == "SUCCESS" else 2)
