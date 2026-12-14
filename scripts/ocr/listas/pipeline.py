"""
pipeline.py
===========
End-to-end PRODUCE / OAIPCS handwritten attendance sheet OCR pipeline.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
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
    page_num: int, image, is_blank: bool, layout: TableLayout, mock: bool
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


def run(
    pdf_path: str,
    out_csv: str,
    mock: bool = True,
    dpi: int = 300,
    batch_fixed_rotation: int | None = None,
    max_workers: int = 8,
):
    extractor = mock_row_extractor if mock else real_row_extractor

    # Stage 0/1: raw render -> per-page orientation cascade (anchor keyword +
    # table structure, cross-validated, trying every rotation before passing
    # on a page) and the fuzzy, Hamming-tolerant multi-column schema
    # fingerprint, grouped into table-type runs. Replaces the older
    # combination of `preprocess.process_batch` (single batch-fixed rotation)
    # + a lone `find_table` call per page -- see robust_layout.py, written to
    # handle the real sample's 3 different column-schema variants across
    # pages 1-15 (9-col-con-correo / 8-col-sin-correo / 8-col renombrado) and
    # pages that need more than one rotation attempt to resolve.
    raw_pages = pdf_to_raw_images(pdf_path, dpi=dpi)
    resolutions, type_runs = resolve_batch_layout(
        raw_pages, dpi=dpi, batch_preferred_rotation=batch_fixed_rotation
    )
    res_by_page: dict[int, PageResolution] = {r.page_num: r for r in resolutions}

    # Stage 1A: Dual-pass header extraction & event partitioning -- run once
    # PER table-type run (not once for the whole batch) so date/event
    # partitioning never merges across a genuine template/schema boundary.
    # Event ids are renumbered across runs with a running offset so they stay
    # unique and sequential in the final output.
    events: list[EventPartition] = []
    event_id_offset = 0
    for type_run in type_runs:
        run_headers: list[PageHeader] = []
        for page_num in type_run.pages:
            res = res_by_page[page_num]
            if res.status == "UNRESOLVED_PASS":
                # No anchor text or table found in any of the 4 rotations --
                # skipped from extraction entirely, flagged in the audit log
                # below instead of being forced into a guessed layout.
                continue
            if res.is_blank or res.layout is None:
                run_headers.append(PageHeader(page_num, "BLANK", None, None, None, is_blank=True))
                continue
            run_headers.append(
                extract_page_header_dual_pass(page_num, res.image, False, res.layout, mock=mock)
            )

        run_events = partition_events(run_headers)
        for ev in run_events:
            ev.event_id += event_id_offset
        events.extend(run_events)
        event_id_offset += len(run_events)

    page_to_event = {pg: ev for ev in events for pg in ev.pages}

    # Stage 1B: Segment all rows across resolved, non-blank pages
    work_items: list[tuple[PageResolution, RowCrop]] = []
    for res in resolutions:
        if res.status == "UNRESOLVED_PASS" or res.is_blank or res.layout is None:
            continue
        crops = cut_rows(res.image, res.layout)
        for r in crops:
            work_items.append((res, r))

    # Stage 2: Parallel VLM row extraction
    extracted_results: dict[str, tuple[AttendanceRowExtraction | None, dict]] = {}
    if mock or max_workers <= 1:
        for p, r in work_items:
            rid = f"p{p.page_num:02d}_r{r.row_index:02d}"
            extracted_results[rid] = extractor(r)
    else:
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            fut_map = {
                pool.submit(extractor, r): f"p{p.page_num:02d}_r{r.row_index:02d}"
                for p, r in work_items
            }
            for fut in as_completed(fut_map):
                rid = fut_map[fut]
                try:
                    extracted_results[rid] = fut.result()
                except Exception as exc:
                    extracted_results[rid] = (
                        AttendanceRowExtraction(tiene_firma=False, observacion_visual="ILEGIBLE"),
                        {"error": str(exc)},
                    )

    # Stage 3: Post-processing, confidence scoring, and batch deduplication
    all_rows_out = []
    dedup_inputs: list[RowForDedup] = []

    for p, r in work_items:
        row_id = f"p{p.page_num:02d}_r{r.row_index:02d}"
        extraction, meta = extracted_results[row_id]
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

        all_rows_out.append({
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
        })

    dup_map = find_duplicates(dedup_inputs)
    for row in all_rows_out:
        row["posibles_duplicados"] = duplicates_column(row["row_id"], dup_map)

    n_total = len(all_rows_out)
    n_ver = sum(1 for r in all_rows_out if r["estado_confianza"] == "VERIFICADO")
    n_rev = sum(1 for r in all_rows_out if r["estado_confianza"] == "REVISION_SUGERIDA")
    n_alt = sum(1 for r in all_rows_out if r["estado_confianza"] == "ALERTA_CRITICA")
    n_dup = sum(1 for r in all_rows_out if r["posibles_duplicados"])
    mean_dni_sc = round(sum(r["dni_score"] for r in all_rows_out) / max(n_total, 1), 3)
    mean_name_sc = round(sum(r["name_score"] for r in all_rows_out) / max(n_total, 1), 3)

    unresolved_pages = [r.page_num for r in resolutions if r.status == "UNRESOLVED_PASS"]

    audit_log = {
        "blank_pages": [r.page_num for r in resolutions if r.is_blank],
        "unresolved_pages": unresolved_pages,
        "rotation_applied": {r.page_num: r.rotation for r in resolutions},
        "schemas_detected": {
            r.page_num: r.layout.schema_fingerprint for r in resolutions if r.layout is not None
        },
        "table_type_runs": [
            {
                "run_id": tr.run_id,
                "label": tr.label,
                "pages": tr.pages,
                "low_confidence_boundaries": tr.low_confidence_boundaries,
            }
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
        },
        "events": [
            {
                "event_id": e.event_id,
                "fecha_iso": e.fecha_iso,
                "lugar": e.lugar,
                "tema": e.tema,
                "pages": e.pages,
                "warnings": e.warnings,
            }
            for e in events
        ],
    }

    Path(out_csv).parent.mkdir(parents=True, exist_ok=True)
    with open(out_csv, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_FIELDS)
        writer.writeheader()
        writer.writerows(all_rows_out)

    audit_path = str(Path(out_csv).with_suffix(".audit.json"))
    with open(audit_path, "w", encoding="utf-8") as f:
        json.dump(audit_log, f, ensure_ascii=False, indent=2, default=str)

    print(f"Wrote {n_total} rows -> {out_csv}")
    print(f"Audit log -> {audit_path}")
    print(f"Trust tiers: VERIFICADO={n_ver} | REVISION_SUGERIDA={n_rev} | ALERTA_CRITICA={n_alt}")
    print(f"Mean confidence: DNI={mean_dni_sc:.3f} | Name={mean_name_sc:.3f} | Duplicates={n_dup}")
    if unresolved_pages:
        print(f"Pages skipped (UNRESOLVED_PASS, flagged for manual review): {unresolved_pages}")
    print(f"Table-type runs detected: {[(tr.label, tr.pages) for tr in type_runs]}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf_path")
    ap.add_argument("--out", default="data/output.csv")
    ap.add_argument("--mock", action="store_true", help="run without any VLM calls (plumbing test)")
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--batch-rotation", type=int, default=90)
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()
    run(
        args.pdf_path,
        args.out,
        mock=args.mock,
        dpi=args.dpi,
        batch_fixed_rotation=args.batch_rotation,
        max_workers=args.workers,
    )
