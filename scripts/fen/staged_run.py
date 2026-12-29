#!/usr/bin/env python3
"""Staged runner for the DEE-FEN pipeline.

Each stage writes an inspectable artifact so the orchestrator can Q&A the
result of every step before moving on.

Stages
------
1. scrape    -> stage1_raw_docs.json
2. extract   -> stage2_extractions.json
3. normalize -> stage3_distritos_normalized.csv + stage3_report.json
4. quality   -> quality_report.json + quality_report.md

Run from scripts/fen with the venv python:

    .venv/bin/python staged_run.py scrape --from 2026-09-30 --to 2026-12-29
    .venv/bin/python staged_run.py extract
    .venv/bin/python staged_run.py normalize
    .venv/bin/python staged_run.py quality
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from dataclasses import asdict, replace
from datetime import date, datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from config import RAW_DIR  # noqa: E402
from metadata_parser import is_fen_or_disaster_dee, parse_norma_metadata  # noqa: E402
from models import DistritoEmergencia, NormaEmergencia, RawNormDocument  # noqa: E402
from pipeline import acquire_documents, _save_quarantine  # noqa: E402
from scrapers import find_gobpe_pdf_for_ds  # noqa: E402
from territorial_extractors import (  # noqa: E402
    download_pdf,
    extract_distritos_cascade,
    extract_pdf_text,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

STAGE1_PATH = BASE_DIR / "stage1_raw_docs.json"
STAGE2_PATH = BASE_DIR / "stage2_extractions.json"
STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
STAGE3_REPORT = BASE_DIR / "stage3_report.json"
QUALITY_JSON = BASE_DIR / "quality_report.json"
QUALITY_MD = BASE_DIR / "quality_report.md"


def _iso(d: date | None) -> str | None:
    return d.isoformat() if d else None


def _parse_date(raw: str | None) -> date | None:
    if not raw:
        return None
    return datetime.strptime(raw, "%Y-%m-%d").date()


def _doc_to_dict(doc: RawNormDocument) -> dict:
    return {
        "fuente": doc.fuente,
        "cuadernillo": doc.cuadernillo,
        "titulo": doc.titulo,
        "url_norma": doc.url_norma,
        "fecha_publicacion": _iso(doc.fecha_publicacion),
        "fecha_verificada_elperuano": doc.fecha_verificada_elperuano,
        "html_body": doc.html_body,
        "text_body": doc.text_body,
        "pdf_urls": list(doc.pdf_urls),
    }


def _dict_to_doc(raw: dict) -> RawNormDocument:
    return RawNormDocument(
        fuente=raw.get("fuente", ""),
        cuadernillo=raw.get("cuadernillo", ""),
        titulo=raw.get("titulo", ""),
        url_norma=raw.get("url_norma", ""),
        fecha_publicacion=_parse_date(raw.get("fecha_publicacion")),
        fecha_verificada_elperuano=bool(raw.get("fecha_verificada_elperuano")),
        html_body=raw.get("html_body", ""),
        text_body=raw.get("text_body", ""),
        pdf_urls=list(raw.get("pdf_urls") or []),
    )


def _norma_to_dict(n: NormaEmergencia) -> dict:
    return {
        "numero_ds": n.numero_ds,
        "tipo_acto": n.tipo_acto,
        "ds_referenciado": n.ds_referenciado,
        "causal": n.causal,
        "peligro": n.peligro,
        "fecha_publicacion": _iso(n.fecha_publicacion),
        "fecha_inicio_vigencia": _iso(n.fecha_inicio_vigencia),
        "plazo_dias": n.plazo_dias,
        "fecha_fin_vigencia": _iso(n.fecha_fin_vigencia),
        "cuadernillo": n.cuadernillo,
        "url_norma": n.url_norma,
        "url_pdf_anexo": n.url_pdf_anexo,
        "conteo_esperado_texto": n.conteo_esperado_texto,
        "conteo_extraido": n.conteo_extraido,
        "metodo_extraccion": n.metodo_extraccion,
        "requiere_revision": n.requiere_revision,
        "motivo_revision": n.motivo_revision,
    }


def _distrito_to_dict(d: DistritoEmergencia) -> dict:
    return {
        "numero_ds": d.numero_ds,
        "fecha_publicacion": _iso(d.fecha_publicacion),
        "fecha_inicio_vigencia": _iso(d.fecha_inicio_vigencia),
        "fecha_fin_vigencia": _iso(d.fecha_fin_vigencia),
        "departamento": d.departamento,
        "provincia": d.provincia,
        "distrito": d.distrito,
        "alcance_subdistrital": d.alcance_subdistrital,
        "url_norma": d.url_norma,
    }


# ---------------------------------------------------------------------------
# Stage 1: scrape
# ---------------------------------------------------------------------------
def stage_scrape(from_date: date, to_date: date) -> list[dict]:
    docs = acquire_documents(from_date, to_date)
    payload = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "from_date": from_date.isoformat(),
        "to_date": to_date.isoformat(),
        "count": len(docs),
        "docs": [_doc_to_dict(d) for d in docs],
    }
    STAGE1_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("Stage 1: %d documentos -> %s", len(docs), STAGE1_PATH)
    return payload["docs"]


# ---------------------------------------------------------------------------
# Stage 2: extract
# ---------------------------------------------------------------------------
def stage_extract() -> list[dict]:
    if not STAGE1_PATH.exists():
        raise SystemExit(f"Falta {STAGE1_PATH}; ejecuta primero la etapa scrape.")
    payload = json.loads(STAGE1_PATH.read_text(encoding="utf-8"))
    docs = [_dict_to_doc(d) for d in payload.get("docs", [])]

    results: list[dict] = []
    for doc in docs:
        entry: dict = {
            "url_norma": doc.url_norma,
            "titulo": doc.titulo,
            "fuente": doc.fuente,
            "cuadernillo": doc.cuadernillo,
            "fecha_publicacion": _iso(doc.fecha_publicacion),
            "pdf_urls": list(doc.pdf_urls),
            "es_fen": False,
            "norma": None,
            "distritos": [],
            "metodo": "ninguno",
            "pdf_rescue_urls": [],
            "pdf_download": [],
            "errores": [],
            "ocr_usado": False,
            "requiere_revision": False,
            "motivo_revision": "",
        }
        try:
            # Descargar PDFs y obtener su texto (nativo u OCR) antes de filtrar/parsear.
            pdf_cache: dict[str, bytes] = {}
            ocr_text_cache: dict[str, str] = {}
            pdf_text_parts: list[str] = []
            ocr_usado = False
            for pdf_url in doc.pdf_urls:
                pdf_bytes, info = download_pdf(pdf_url)
                entry["pdf_download"].append(info)
                if pdf_bytes is None:
                    continue
                pdf_cache[pdf_url] = pdf_bytes
                try:
                    pdf_text, used_ocr = extract_pdf_text(pdf_bytes)
                    if used_ocr:
                        ocr_usado = True
                        ocr_text_cache[pdf_url] = pdf_text
                    if pdf_text.strip():
                        pdf_text_parts.append(pdf_text)
                except Exception as exc:  # noqa: BLE001
                    entry["errores"].append(f"PDF text {pdf_url}: {type(exc).__name__}: {exc}")

            combined_text = doc.text_body
            if pdf_text_parts:
                combined_text = f"{combined_text}\n" + "\n".join(pdf_text_parts)
            doc_parse = replace(doc, text_body=combined_text)

            entry["ocr_usado"] = ocr_usado
            entry["pdf_text_chars"] = sum(len(x) for x in pdf_text_parts)
            entry["pdf_text_available"] = bool(pdf_text_parts)
            entry["es_fen"] = is_fen_or_disaster_dee(doc_parse)
            if not entry["es_fen"]:
                results.append(entry)
                continue

            norma = parse_norma_metadata(doc_parse)
            if not norma:
                entry["errores"].append("parse_norma_metadata devolvió None")
                results.append(entry)
                continue

            distritos, metodo = extract_distritos_cascade(
                doc_parse,
                norma,
                pdf_cache=pdf_cache,
                pdf_download_log=entry["pdf_download"],
                ocr_text_cache=ocr_text_cache,
            )

            # Rescate de PDF en Gob.pe si El Peruano no trajo el anexo
            if not distritos and norma.tipo_acto != "fe_de_erratas" and doc.fuente != "gobpe_fallback":
                logger.info("Buscando PDF de anexo en Gob.pe para %s...", norma.numero_ds)
                gobpe_pdfs = find_gobpe_pdf_for_ds(norma.numero_ds)
                entry["pdf_rescue_urls"] = gobpe_pdfs
                if gobpe_pdfs:
                    distritos, metodo = extract_distritos_cascade(
                        doc_parse,
                        norma,
                        extra_pdf_urls=gobpe_pdfs,
                        pdf_cache=pdf_cache,
                        pdf_download_log=entry["pdf_download"],
                        ocr_text_cache=ocr_text_cache,
                    )

            norma.metodo_extraccion = metodo
            norma.conteo_extraido = len(distritos)

            issues = [norma.motivo_revision] if norma.motivo_revision else []
            if norma.tipo_acto != "fe_de_erratas":
                if len(distritos) == 0:
                    issues.append("0 distritos extraídos en todos los flujos")
                elif norma.conteo_esperado_texto and abs(len(distritos) - norma.conteo_esperado_texto) > 0:
                    issues.append(
                        f"Discrepancia de conteo: texto dice {norma.conteo_esperado_texto}, extraídos {len(distritos)}"
                    )
                if metodo == "pdf_ocr":
                    issues.append("Extraído vía OCR: validar ortografía de nombres")
            if issues:
                norma.requiere_revision = True
                norma.motivo_revision = "; ".join(issues)
                _save_quarantine(doc, norma.numero_ds)

            entry["norma"] = _norma_to_dict(norma)
            entry["distritos"] = [_distrito_to_dict(d) for d in distritos]
            entry["metodo"] = metodo
            entry["ocr_usado"] = ocr_usado or metodo == "pdf_ocr"
            entry["requiere_revision"] = norma.requiere_revision
            entry["motivo_revision"] = norma.motivo_revision
        except Exception as exc:  # noqa: BLE001
            logger.exception("Fallo procesando %s", doc.url_norma)
            entry["errores"].append(f"{type(exc).__name__}: {exc}")
        results.append(entry)

    out = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "count": len(results),
        "results": results,
    }
    STAGE2_PATH.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("Stage 2: %d documentos procesados -> %s", len(results), STAGE2_PATH)
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_scrape = sub.add_parser("scrape")
    p_scrape.add_argument("--from", dest="from_date", required=True)
    p_scrape.add_argument("--to", dest="to_date", required=True)

    sub.add_parser("extract")
    sub.add_parser("normalize")
    sub.add_parser("quality")
    sub.add_parser("persist")

    args = parser.parse_args()
    if args.cmd == "scrape":
        stage_scrape(_parse_date(args.from_date), _parse_date(args.to_date))
    elif args.cmd == "extract":
        stage_extract()
    elif args.cmd == "normalize":
        from normalize_stage import run_normalize  # type: ignore

        run_normalize()
    elif args.cmd == "quality":
        from quality_stage import run_quality  # type: ignore

        run_quality()
    elif args.cmd == "persist":
        from persist_stage import run_persist  # type: ignore

        run_persist()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
