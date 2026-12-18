#!/usr/bin/env python3
"""Audita duplicados dentro de `core.alertas_tempranas` en Neon (solo lectura).

No modifica la base. Agrupa alertas por:
- título normalizado
- situación actual normalizada
- hechos recientes normalizados
- similitud textual entre pares

Genera un CSV con una fila por alerta candidata y un veredicto por grupo.

Uso:
    python scripts/productos/auditar_duplicados_alertas.py \
        --dsn "postgresql://..." \
        --out scripts/productos/salida_alertas_tempranas/duplicados_neon.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import unicodedata
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

import psycopg2

RAIZ = Path(__file__).resolve().parent
OUT_DEFECTO = RAIZ / "salida_alertas_tempranas" / "duplicados_neon.csv"
UMBRAL_DEFECTO = 0.82


def norm(texto: str | None) -> str:
    s = unicodedata.normalize("NFKD", texto or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def mask_pii(texto: str | None) -> str:
    t = texto or ""
    t = re.sub(r"\b(?:\+?51[\s-]?)?9\d{2}[\s-]?\d{3}[\s-]?\d{3}\b", "[TELÉFONO]", t)
    t = re.sub(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", "[CORREO]", t)
    return t


def resumen(texto: str | None, n: int = 220) -> str:
    t = re.sub(r"\s+", " ", mask_pii(texto or "")).strip()
    return t[:n] + ("…" if len(t) > n else "")


def conectar(dsn: str | None):
    if not dsn:
        dsn = os.environ.get("NEON_OWNER_URL") or os.environ.get("DATABASE_URL")
    if not dsn:
        raise SystemExit("Falta --dsn o variable NEON_OWNER_URL / DATABASE_URL.")
    conn = psycopg2.connect(dsn, connect_timeout=15)
    conn.set_session(readonly=True, autocommit=True)
    return conn


def cargar_alertas(cur) -> list[dict[str, Any]]:
    cur.execute(
        """
        select a.codigo_alerta,
               a.codigo_legado,
               a.titulo,
               a.fecha_reporte,
               a.caso_id::text,
               c.codigo_caso,
               c.nombre_caso,
               nr.codigo as nivel_riesgo,
               ag.codigo as alcance,
               rg.nombre as region,
               pr.nombre as provincia,
               d.nombre as distrito,
               a.fuente_tipo,
               a.fuente_descripcion,
               a.fuente_url,
               a.origen_dato,
               a.anulado_en,
               a.archivado_en,
               a.situacion_actual,
               a.hechos_recientes
          from core.alertas_tempranas a
          left join core.casos c on c.id = a.caso_id
          left join core.cat_niveles_riesgo nr on nr.id = a.nivel_riesgo_id
          left join core.cat_alcances_alerta ag on ag.id = a.alcance_id
          left join core.regiones rg on rg.id = a.region_id
          left join core.provincias pr on pr.id = a.provincia_id
          left join core.distritos d on d.id = a.distrito_id
         order by a.codigo_alerta
        """
    )
    cols = [
        "codigo_alerta",
        "codigo_legado",
        "titulo",
        "fecha_reporte",
        "caso_id",
        "caso_codigo",
        "caso_nombre",
        "nivel_riesgo",
        "alcance",
        "region",
        "provincia",
        "distrito",
        "fuente_tipo",
        "fuente_descripcion",
        "fuente_url",
        "origen_dato",
        "anulado_en",
        "archivado_en",
        "situacion_actual",
        "hechos_recientes",
    ]
    return [dict(zip(cols, row)) for row in cur.fetchall()]


class UnionFind:
    def __init__(self, n: int):
        self.parent = list(range(n))

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[rb] = ra


def similitud(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()


def construir_grupos(alertas: list[dict[str, Any]], umbral: float):
    n = len(alertas)
    uf = UnionFind(n)
    evidencias: dict[tuple[int, int], dict[str, Any]] = {}

    norm_t = [norm(a["titulo"]) for a in alertas]
    norm_s = [norm(a["situacion_actual"]) for a in alertas]
    norm_h = [norm(a["hechos_recientes"]) for a in alertas]

    for i in range(n):
        for j in range(i + 1, n):
            st = similitud(norm_t[i], norm_t[j])
            ss = similitud(norm_s[i], norm_s[j]) if norm_s[i] and norm_s[j] else 0.0
            sh = similitud(norm_h[i], norm_h[j]) if norm_h[i] and norm_h[j] else 0.0
            mismo_titulo = bool(norm_t[i]) and norm_t[i] == norm_t[j]
            misma_situacion = bool(norm_s[i]) and len(norm_s[i]) > 40 and norm_s[i] == norm_s[j]
            mismos_hechos = bool(norm_h[i]) and len(norm_h[i]) > 40 and norm_h[i] == norm_h[j]
            score = max(st, (ss + sh) / 2 if ss and sh else max(ss, sh))
            if mismo_titulo or misma_situacion or mismos_hechos or score >= umbral:
                uf.union(i, j)
                evidencias[(i, j)] = {
                    "titulo": st,
                    "situacion": ss,
                    "hechos": sh,
                    "mismo_titulo": mismo_titulo,
                    "misma_situacion": misma_situacion,
                    "mismos_hechos": mismos_hechos,
                }

    grupos: dict[int, list[int]] = defaultdict(list)
    for i in range(n):
        grupos[uf.find(i)].append(i)
    return [g for g in grupos.values() if len(g) > 1], evidencias


# Veredictos manuales para los grupos ya revisados.
VEREDICTOS_MANUALES = {
    ("AT-2026-25", "AT-2026-87"): {
        "veredicto": "duplicado_probable",
        "recomendacion": "Conservar AT-2026-87 (caso CS-2025-0001, fecha 2026-04-22) y archivar/mergear AT-2026-25, que tiene caso CS-2022-0001 y fecha 2026-07-20.",
        "evidencia": "Título, situación y hechos idénticos; distinto caso y fecha.",
    },
    ("AT-2026-12", "AT-2026-47"): {
        "veredicto": "duplicado_probable",
        "recomendacion": "Revisar cuál fecha/fuente conservar (2026-01-22 vs 2026-01-28); el contenido narrativo es idéntico.",
        "evidencia": "Mismo título, situación y hechos; misma caso; fechas distintas.",
    },
    ("AT-2026-12", "AT-2026-48"): {
        "veredicto": "contenido_duplicado_alerta_distinta",
        "recomendacion": "AT-2026-48 es otra alerta (CAMBIO DE FECHA..., 2026-03-10) pero su situación/hechos fueron copiados de AT-2026-12/47; corregir su narrativa desde la fuente correcta.",
        "evidencia": "Título y fecha distintos; situación y hechos idénticos a AT-2026-12/47.",
    },
    ("AT-2026-47", "AT-2026-48"): {
        "veredicto": "contenido_duplicado_alerta_distinta",
        "recomendacion": "AT-2026-48 es otra alerta (CAMBIO DE FECHA..., 2026-03-10) pero su situación/hechos fueron copiados de AT-2026-12/47; corregir su narrativa desde la fuente correcta.",
        "evidencia": "Título y fecha distintos; situación y hechos idénticos a AT-2026-12/47.",
    },
    ("AT-2026-20", "AT-2026-22"): {
        "veredicto": "relacionada_no_duplicado",
        "recomendacion": "Son alertas distintas del mismo caso/territorio (silo vs infraestructura de concreto/metal). Revisar la fecha de AT-2026-20 (2025-04-17) frente al contenido de 2026.",
        "evidencia": "Título casi idéntico; situación y hechos distintos; mismo caso y distrito.",
    },
    ("AT-2026-63", "AT-2026-64"): {
        "veredicto": "relacionada_no_duplicado",
        "recomendacion": "AT-2026-63 es alcance Macro Sur (Arequipa) y AT-2026-64 es Ilo/Moquegua; son relacionadas, no duplicadas.",
        "evidencia": "Título similar; situación/hechos distintos; distinta región/provincia/distrito.",
    },
    ("AT-2026-38", "AT-2026-84"): {
        "veredicto": "revisar",
        "recomendacion": "Mismo caso (CS-2026-0003), fechas consecutivas (11 y 12 jun 2026) y evento muy parecido. Revisar si son dos alertas o versiones de la misma.",
        "evidencia": "Título similar; situación/hechos parcialmente similares; mismo caso.",
    },
}


def veredicto_grupo(codes: list[str], evidencias: dict[tuple[int, int], dict[str, Any]], idxs: list[int]):
    manuales = []
    for a in range(len(idxs)):
        for b in range(a + 1, len(idxs)):
            i, j = idxs[a], idxs[b]
            clave = tuple(sorted((codes[i], codes[j])))
            if clave in VEREDICTOS_MANUALES:
                manuales.append(VEREDICTOS_MANUALES[clave])
    if manuales:
        veredictos = {m["veredicto"] for m in manuales}
        if len(veredictos) == 1:
            return manuales[0]
        recomendaciones = []
        evidencias_txt = []
        for m in manuales:
            if m["recomendacion"] not in recomendaciones:
                recomendaciones.append(m["recomendacion"])
            if m["evidencia"] not in evidencias_txt:
                evidencias_txt.append(m["evidencia"])
        return {
            "veredicto": "mixto",
            "recomendacion": " | ".join(recomendaciones),
            "evidencia": " | ".join(evidencias_txt),
        }
    # Automático
    max_t = max_s = max_h = 0.0
    for a in range(len(idxs)):
        for b in range(a + 1, len(idxs)):
            i, j = idxs[a], idxs[b]
            ev = evidencias.get((i, j)) or evidencias.get((j, i)) or {}
            max_t = max(max_t, ev.get("titulo", 0.0))
            max_s = max(max_s, ev.get("situacion", 0.0))
            max_h = max(max_h, ev.get("hechos", 0.0))
    if max_t >= 0.95 and max(max_s, max_h) >= 0.9:
        return {
            "veredicto": "duplicado_probable",
            "recomendacion": "Revisar y conservar una sola alerta; el contenido narrativo es casi idéntico.",
            "evidencia": f"Similitud título={max_t:.2f}, situación={max_s:.2f}, hechos={max_h:.2f}.",
        }
    if max_t >= 0.95 and max(max_s, max_h) < 0.6:
        return {
            "veredicto": "titulos_iguales_contenido_distinto",
            "recomendacion": "Títulos iguales pero contenido distinto; probablemente alertas relacionadas. Revisar si el título debe diferenciarse.",
            "evidencia": f"Similitud título={max_t:.2f}, situación={max_s:.2f}, hechos={max_h:.2f}.",
        }
    if max(max_s, max_h) >= 0.9 and max_t < 0.8:
        return {
            "veredicto": "contenido_duplicado_alerta_distinta",
            "recomendacion": "Contenido narrativo duplicado en alertas con distinto título; revisar copy-paste.",
            "evidencia": f"Similitud título={max_t:.2f}, situación={max_s:.2f}, hechos={max_h:.2f}.",
        }
    return {
        "veredicto": "revisar",
        "recomendacion": "Revisar manualmente.",
        "evidencia": f"Similitud título={max_t:.2f}, situación={max_s:.2f}, hechos={max_h:.2f}.",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Audita duplicados en core.alertas_tempranas (solo lectura).")
    parser.add_argument("--dsn", help="Cadena de conexión PostgreSQL/Neon.")
    parser.add_argument("--out", type=Path, default=OUT_DEFECTO, help=f"CSV de salida (default: {OUT_DEFECTO})")
    parser.add_argument("--umbral", type=float, default=UMBRAL_DEFECTO, help="Umbral de similitud (default: 0.82)")
    args = parser.parse_args()

    conn = conectar(args.dsn)
    cur = conn.cursor()
    alertas = cargar_alertas(cur)
    grupos, evidencias = construir_grupos(alertas, args.umbral)

    filas: list[dict[str, Any]] = []
    resumen_grupos: list[dict[str, Any]] = []
    codes_global = [a["codigo_alerta"] for a in alertas]
    for gid, idxs in enumerate(sorted(grupos, key=lambda g: min(g)), start=1):
        codes = [alertas[i]["codigo_alerta"] for i in idxs]
        ver = veredicto_grupo(codes_global, evidencias, idxs)
        resumen_grupos.append(
            {
                "grupo": gid,
                "codigos": codes,
                "veredicto": ver["veredicto"],
                "recomendacion": ver["recomendacion"],
                "evidencia": ver["evidencia"],
            }
        )
        for i in idxs:
            a = alertas[i]
            max_t = max_s = max_h = 0.0
            for j in idxs:
                if i == j:
                    continue
                ev = evidencias.get((i, j)) or evidencias.get((j, i)) or {}
                max_t = max(max_t, ev.get("titulo", 0.0))
                max_s = max(max_s, ev.get("situacion", 0.0))
                max_h = max(max_h, ev.get("hechos", 0.0))
            filas.append(
                {
                    "grupo": gid,
                    "codigo_alerta": a["codigo_alerta"],
                    "codigo_legado": a["codigo_legado"],
                    "titulo": a["titulo"],
                    "fecha_reporte": a["fecha_reporte"],
                    "caso_codigo": a["caso_codigo"],
                    "caso_nombre": a["caso_nombre"],
                    "nivel_riesgo": a["nivel_riesgo"],
                    "alcance": a["alcance"],
                    "region": a["region"],
                    "provincia": a["provincia"],
                    "distrito": a["distrito"],
                    "fuente_tipo": a["fuente_tipo"],
                    "fuente_descripcion": a["fuente_descripcion"],
                    "fuente_url": a["fuente_url"],
                    "origen_dato": a["origen_dato"],
                    "anulado_en": a["anulado_en"],
                    "archivado_en": a["archivado_en"],
                    "similitud_max_titulo": round(max_t, 3),
                    "similitud_max_situacion": round(max_s, 3),
                    "similitud_max_hechos": round(max_h, 3),
                    "veredicto": ver["veredicto"],
                    "recomendacion": ver["recomendacion"],
                    "evidencia": ver["evidencia"],
                    "situacion_resumen": resumen(a["situacion_actual"]),
                    "hechos_resumen": resumen(a["hechos_recientes"]),
                }
            )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    columnas = list(filas[0].keys()) if filas else [
        "grupo", "codigo_alerta", "codigo_legado", "titulo", "fecha_reporte",
        "caso_codigo", "caso_nombre", "nivel_riesgo", "alcance", "region",
        "provincia", "distrito", "fuente_tipo", "fuente_descripcion", "fuente_url",
        "origen_dato", "anulado_en", "archivado_en", "similitud_max_titulo",
        "similitud_max_situacion", "similitud_max_hechos", "veredicto",
        "recomendacion", "evidencia", "situacion_resumen", "hechos_resumen",
    ]
    with args.out.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=columnas, quoting=csv.QUOTE_ALL, lineterminator="\n")
        writer.writeheader()
        writer.writerows(filas)

    resumen_path = args.out.with_suffix(".resumen.json")
    resumen_path.write_text(
        json.dumps(
            {
                "total_alertas": len(alertas),
                "grupos_candidatos": len(resumen_grupos),
                "alertas_en_grupos": len(filas),
                "grupos": resumen_grupos,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print(f"Alertas analizadas: {len(alertas)}")
    print(f"Grupos candidatos: {len(resumen_grupos)} | alertas en grupos: {len(filas)}")
    for g in resumen_grupos:
        print(f"\n[Grupo {g['grupo']}] {g['veredicto']}: {' / '.join(g['codigos'])}")
        print(f"  {g['evidencia']}")
        print(f"  {g['recomendacion']}")
    print(f"\n[OK] CSV: {args.out}")
    print(f"[OK] Resumen: {resumen_path}")


if __name__ == "__main__":
    main()
