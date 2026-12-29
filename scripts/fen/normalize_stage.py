#!/usr/bin/env python3
"""Stage 3: normalize extracted FEN districts against canonical ubigeo.

Reads ``stage2_extractions.json``, processes only ``es_fen=true`` documents and
their ``distritos``, canonicalizes each triple with :class:`ToponymMatcher`, and
writes:

* ``stage3_distritos_normalized.csv`` — one row per extracted district, with the
  original values preserved alongside the normalized ones.
* ``stage3_report.json`` — totals, counts by motivo, per-DS breakdown, a capped
  sample of unresolved/ambiguous rows, and the corrections applied.
"""

from __future__ import annotations

import csv
import json
import logging
from collections import Counter
from datetime import datetime
from pathlib import Path

from toponym_matcher import MOTIVOS_RESUELTOS, ToponymMatcher

BASE_DIR = Path(__file__).resolve().parent
STAGE2_PATH = BASE_DIR / "stage2_extractions.json"
STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
STAGE3_REPORT = BASE_DIR / "stage3_report.json"

logger = logging.getLogger(__name__)

CSV_COLUMNS = [
    "numero_ds",
    "departamento_orig",
    "provincia_orig",
    "distrito_orig",
    "departamento",
    "provincia",
    "distrito",
    "ubigeo",
    "motivo",
    "alcance_subdistrital",
    "fecha_publicacion",
    "fecha_inicio_vigencia",
    "fecha_fin_vigencia",
    "url_norma",
]

# Máximo de filas no resueltas que se incluyen en el reporte (el conteo total
# siempre se informa completo).
_MAX_MUESTRA_NO_RESUELTAS = 200


def run_normalize() -> dict:
    payload = json.loads(STAGE2_PATH.read_text(encoding="utf-8"))
    matcher = ToponymMatcher()

    filas: list[dict] = []
    por_ds: dict[str, dict] = {}
    conteo_motivos: Counter = Counter()
    no_resueltas: list[dict] = []

    dep_rellenado = 0
    dep_corregido = 0
    toponimos_provincia: Counter = Counter()
    toponimos_distrito: Counter = Counter()

    for entrada in payload.get("results", []):
        if not entrada.get("es_fen"):
            continue
        norma = entrada.get("norma") or {}
        numero_ds = norma.get("numero_ds") or ""
        distritos = entrada.get("distritos") or []

        stats = {
            "total": len(distritos),
            "resolved": 0,
            "exacto": 0,
            "alias": 0,
            "truncado": 0,
            "parecido": 0,
            "nombre contenido": 0,
            "unresolved": 0,
            "ambiguo": 0,
            "empty_dep_before": 0,
            "empty_prov_before": 0,
            "empty_dep_after": 0,
            "empty_prov_after": 0,
            "metodo": entrada.get("metodo", ""),
        }

        for d in distritos:
            dep_orig = d.get("departamento", "") or ""
            prov_orig = d.get("provincia", "") or ""
            dist_orig = d.get("distrito", "") or ""

            if not dep_orig.strip():
                stats["empty_dep_before"] += 1
            if not prov_orig.strip():
                stats["empty_prov_before"] += 1

            res = matcher.canonicalizar_detalle(dep_orig, prov_orig, dist_orig)
            conteo_motivos[res.motivo] += 1

            if res.motivo in MOTIVOS_RESUELTOS:
                stats["resolved"] += 1
                stats[res.motivo] = stats.get(res.motivo, 0) + 1
            else:
                stats["unresolved"] += 1
                if res.motivo == "ambiguo":
                    stats["ambiguo"] += 1
                no_resueltas.append(
                    {
                        "numero_ds": numero_ds,
                        "departamento_orig": dep_orig,
                        "provincia_orig": prov_orig,
                        "distrito_orig": dist_orig,
                        "departamento": res.departamento,
                        "provincia": res.provincia,
                        "distrito": res.distrito,
                        "motivo": res.motivo,
                        "provincia_motivo": res.provincia_motivo,
                        "distrito_motivo": res.distrito_motivo,
                    }
                )

            if not res.departamento.strip():
                stats["empty_dep_after"] += 1
            if not res.provincia.strip():
                stats["empty_prov_after"] += 1

            if res.departamento_rellenado:
                dep_rellenado += 1
            if res.departamento_corregido:
                dep_corregido += 1
            if res.toponimo_provincia:
                toponimos_provincia[res.toponimo_provincia] += 1
            if res.toponimo_distrito:
                toponimos_distrito[res.toponimo_distrito] += 1

            filas.append(
                {
                    "numero_ds": numero_ds,
                    "departamento_orig": dep_orig,
                    "provincia_orig": prov_orig,
                    "distrito_orig": dist_orig,
                    "departamento": res.departamento,
                    "provincia": res.provincia,
                    "distrito": res.distrito,
                    "ubigeo": res.ubigeo,
                    "motivo": res.motivo,
                    "alcance_subdistrital": d.get("alcance_subdistrital", "") or "",
                    "fecha_publicacion": d.get("fecha_publicacion") or "",
                    "fecha_inicio_vigencia": d.get("fecha_inicio_vigencia") or "",
                    "fecha_fin_vigencia": d.get("fecha_fin_vigencia") or "",
                    "url_norma": d.get("url_norma") or "",
                }
            )

        por_ds[numero_ds] = stats

    with STAGE3_CSV.open("w", encoding="utf-8", newline="") as archivo:
        escritor = csv.DictWriter(archivo, fieldnames=CSV_COLUMNS)
        escritor.writeheader()
        escritor.writerows(filas)

    total = len(filas)
    resueltas = sum(1 for f in filas if f["motivo"] in MOTIVOS_RESUELTOS)
    reporte = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "totals": {
            "districts_processed": total,
            "resolved": resueltas,
            "unresolved": total - resueltas,
            "empty_dep_before": sum(1 for f in filas if not f["departamento_orig"].strip()),
            "empty_prov_before": sum(1 for f in filas if not f["provincia_orig"].strip()),
            "empty_dep_after": sum(1 for f in filas if not f["departamento"].strip()),
            "empty_prov_after": sum(1 for f in filas if not f["provincia"].strip()),
        },
        "counts_by_motivo": dict(conteo_motivos.most_common()),
        "per_ds": por_ds,
        "unresolved": {
            "count": len(no_resueltas),
            "sample": no_resueltas[:_MAX_MUESTRA_NO_RESUELTAS],
        },
        "corrections_applied": {
            "departamento_rellenado": dep_rellenado,
            "departamento_corregido": dep_corregido,
            "toponimo_provincia": dict(toponimos_provincia.most_common()),
            "toponimo_distrito": dict(toponimos_distrito.most_common()),
        },
    }
    STAGE3_REPORT.write_text(
        json.dumps(reporte, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    logger.info("Stage 3: %d distritos normalizados -> %s", total, STAGE3_CSV)
    return reporte
