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

from toponym_matcher import (
    MOTIVO_DISTRITO_UNICO,
    MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS,
    MOTIVOS_RESUELTOS,
    ToponymMatcher,
    clave,
)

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
    "confianza",
]

# Máximo de filas no resueltas que se incluyen en el reporte (el conteo total
# siempre se informa completo).
_MAX_MUESTRA_NO_RESUELTAS = 200


def _confianza(res) -> str:
    """Clasifica la confianza de una fila normalizada."""
    if res.motivo in {"exacto", "alias", "parecido", "truncado", "nombre contenido"}:
        return "alta"
    if res.motivo in {MOTIVO_DISTRITO_UNICO, MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS}:
        return "alta" if res.fallback_tipo == "global" else "media"
    return "baja"


def _rango_motivo(motivo: str) -> int:
    orden = {
        "exacto": 0,
        "alias": 1,
        "truncado": 2,
        "nombre contenido": 3,
        "parecido": 4,
        MOTIVO_DISTRITO_UNICO: 5,
        MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS: 6,
    }
    return orden.get(motivo, 99)


def _resolver_secuencia(distritos: list[dict], matcher: ToponymMatcher) -> list:
    """Resuelve cada distrito; si falla o es un fallback dudoso, reintenta con
    los vecinos ya resueltos.

    El anexo está ordenado por departamento/provincia/distrito, así que un
    distrito cuyo encabezado de provincia quedó desalineado por OCR puede
    resolverse usando el departamento/provincia de un vecino resuelto cercano.
    Devuelve una lista de ResultadoCanonizacion alineada con `distritos`.
    """
    resultados = [
        matcher.canonicalizar_detalle(
            d.get("departamento", "") or "",
            d.get("provincia", "") or "",
            d.get("distrito", "") or "",
        )
        for d in distritos
    ]
    for i, res in enumerate(resultados):
        es_fallback = res.motivo in {
            MOTIVO_DISTRITO_UNICO,
            MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS,
        }
        if res.motivo in MOTIVOS_RESUELTOS and not es_fallback:
            continue
        dist_orig = distritos[i].get("distrito", "") or ""
        prov_orig = distritos[i].get("provincia", "") or ""
        vecinos = []
        for j in range(i - 1, max(-1, i - 4), -1):
            if resultados[j].motivo in MOTIVOS_RESUELTOS:
                vecinos.append(resultados[j])
        for j in range(i + 1, min(len(resultados), i + 4)):
            if resultados[j].motivo in MOTIVOS_RESUELTOS:
                vecinos.append(resultados[j])
        mejor = res
        for nb in vecinos:
            pares = [(nb.departamento, nb.provincia)]
            if prov_orig:
                pares.append((nb.departamento, prov_orig))
            for dep_c, prov_c in pares:
                cand = matcher.canonicalizar_detalle(dep_c, prov_c, dist_orig)
                if cand.motivo in MOTIVOS_RESUELTOS and _rango_motivo(cand.motivo) < _rango_motivo(mejor.motivo):
                    mejor = cand
        resultados[i] = mejor
    return resultados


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
    toponimos_reglas_provincia: Counter = Counter()
    toponimos_reglas_distrito: Counter = Counter()
    fallback_tipos: Counter = Counter()
    fallback_por_ds: Counter = Counter()
    fallback_filas: list[dict] = []
    conteo_confianza: Counter = Counter()
    espacio_filas: list[dict] = []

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
            MOTIVO_DISTRITO_UNICO: 0,
            MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS: 0,
            "truncado": 0,
            "parecido": 0,
            "nombre contenido": 0,
            "unresolved": 0,
            "ambiguo": 0,
            "confianza_alta": 0,
            "confianza_media": 0,
            "confianza_baja": 0,
            "empty_dep_before": 0,
            "empty_prov_before": 0,
            "empty_dep_after": 0,
            "empty_prov_after": 0,
            "metodo": entrada.get("metodo", ""),
        }

        for d, res in zip(distritos, _resolver_secuencia(distritos, matcher)):
            dep_orig = d.get("departamento", "") or ""
            prov_orig = d.get("provincia", "") or ""
            dist_orig = d.get("distrito", "") or ""

            if not dep_orig.strip():
                stats["empty_dep_before"] += 1
            if not prov_orig.strip():
                stats["empty_prov_before"] += 1

            conteo_motivos[res.motivo] += 1
            confianza = _confianza(res)
            conteo_confianza[confianza] += 1
            stats[f"confianza_{confianza}"] += 1

            if res.motivo in MOTIVOS_RESUELTOS:
                stats["resolved"] += 1
                stats[res.motivo] = stats.get(res.motivo, 0) + 1
                if res.motivo in {
                    MOTIVO_DISTRITO_UNICO,
                    MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS,
                }:
                    fallback_tipos[res.fallback_tipo or "desconocido"] += 1
                    fallback_por_ds[numero_ds] += 1
                    fallback_filas.append(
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
                            "fallback_tipo": res.fallback_tipo,
                            "provincia_motivo": res.provincia_motivo,
                            "distrito_motivo": res.distrito_motivo,
                        }
                    )
                    if res.motivo == MOTIVO_DISTRITO_UNICO_SIN_ESPACIOS:
                        espacio_filas.append(
                            {
                                "numero_ds": numero_ds,
                                "departamento_orig": dep_orig,
                                "provincia_orig": prov_orig,
                                "distrito_orig": dist_orig,
                                "departamento": res.departamento,
                                "provincia": res.provincia,
                                "distrito": res.distrito,
                                "ubigeo": res.ubigeo,
                                "fallback_tipo": res.fallback_tipo,
                            }
                        )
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

            # Reglas de toponimos.json que coinciden con el texto de entrada,
            # aunque la coincidencia exacta con el ubigeo ya las hubiera resuelto.
            if prov_orig:
                cp = clave(prov_orig)
                if cp in matcher.toponimos.provincias:
                    toponimos_reglas_provincia[
                        f"{prov_orig} -> {matcher.toponimos.provincias[cp]}"
                    ] += 1
            if dist_orig:
                cd = clave(dist_orig)
                for alcance in (clave(prov_orig), "*"):
                    reglas = matcher.toponimos.distritos.get(alcance)
                    if reglas and cd in reglas:
                        toponimos_reglas_distrito[
                            f"{prov_orig} | {dist_orig} -> {reglas[cd]}"
                        ] += 1
                        break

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
                    "confianza": confianza,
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
        "counts_by_confianza": dict(conteo_confianza.most_common()),
        "per_ds": por_ds,
        "unresolved": {
            "count": len(no_resueltas),
            "sample": no_resueltas[:_MAX_MUESTRA_NO_RESUELTAS],
        },
        "fallback_recovered": {
            "count": len(fallback_filas),
            "by_tipo": dict(fallback_tipos.most_common()),
            "by_ds": dict(fallback_por_ds.most_common()),
            "sample": fallback_filas[:_MAX_MUESTRA_NO_RESUELTAS],
        },
        "corrections_applied": {
            "departamento_rellenado": dep_rellenado,
            "departamento_corregido": dep_corregido,
            "toponimo_provincia": dict(toponimos_provincia.most_common()),
            "toponimo_distrito": dict(toponimos_distrito.most_common()),
            "toponimos_reglas_provincia_coincidentes": dict(
                toponimos_reglas_provincia.most_common()
            ),
            "toponimos_reglas_distrito_coincidentes": dict(
                toponimos_reglas_distrito.most_common()
            ),
        },
        "notas_calidad": {
            "anexo_158": {
                "departamentos": 19,
                "provincias": 122,
                "distritos": 904,
                "extraidos": 868,
                "faltantes": 36,
                "porcentaje_faltante": 4.0,
                "evidencia": "última línea OCR: '19 122 904'",
            },
            "unresolved_rows": no_resueltas,
            "resueltos_por_espacios": espacio_filas,
        },
    }
    STAGE3_REPORT.write_text(
        json.dumps(reporte, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    logger.info("Stage 3: %d distritos normalizados -> %s", total, STAGE3_CSV)
    return reporte
