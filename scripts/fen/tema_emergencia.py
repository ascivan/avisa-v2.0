#!/usr/bin/env python3
"""Crea la columna temática «¿para qué es la emergencia?» en la base DEE-FEN.

Salidas
-------
- `matriz_distritos_tema.csv`: una fila por distrito (ubigeo) con el tema
  agregado de todas las normas que lo declaran, la condición estilo Excel para
  DS 149 / DS 158 y las banderas por norma.
- `dee_fen.sqlite`:
  - columna `tema_emergencia` en `distritos_emergencia` (por fila/norma),
  - tabla `matriz_distritos_tema` (vista agregada por distrito),
  - vista `v_distritos_vigentes` actualizada con `tema_emergencia`.
- `distritos_dee_fen.csv` (vigentes) y `distritos_dee_fen_todos.csv` (todas)
  re-exportados con la nueva columna.
"""

from __future__ import annotations

import csv
import json
import sqlite3
import sys
from collections import defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from config import CSV_DISTRITOS, DB_PATH  # noqa: E402
from toponym_matcher import clave  # noqa: E402

STAGE2_PATH = BASE_DIR / "stage2_extractions.json"
STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
MATRIZ_CSV = BASE_DIR / "matriz_distritos_tema.csv"
ALL_DISTRITOS_CSV = BASE_DIR / "distritos_dee_fen_todos.csv"

TEMA_POR_PELIGRO = {
    "lluvias_intensas": "LLUVIAS INTENSAS",
    "deficit_hidrico": "DÉFICIT HÍDRICO",
    "sismo": "SISMO",
    "otro_fen": "OTRO FEN",
}
ORDEN_TEMAS = ["LLUVIAS INTENSAS", "DÉFICIT HÍDRICO", "SISMO", "OTRO FEN"]
DS_ORDEN = ["149-2026-PCM", "158-2026-PCM", "155-2026-PCM", "140-2026-PCM", "139-2026-PCM"]


def _tema_de_peligro(peligro: str) -> str:
    return TEMA_POR_PELIGRO.get(peligro, "OTRO FEN")


def _condicion_149_158(normas: set[str]) -> str:
    en149 = "149-2026-PCM" in normas
    en158 = "158-2026-PCM" in normas
    if en149 and en158:
        return "AMBOS (DS 149 Y DS 158)"
    if en149:
        return "SOLO LLUVIAS (DS 149)"
    if en158:
        return "SOLO DEFICIT HIDRICO (DS 158)"
    return "NO APLICA (DS 149/158)"


def _ordenar_normas(normas: set[str]) -> list[str]:
    return sorted(normas, key=lambda n: (DS_ORDEN.index(n) if n in DS_ORDEN else 99, n))


def _ordenar_temas(temas: set[str]) -> list[str]:
    return sorted(temas, key=lambda t: (ORDEN_TEMAS.index(t) if t in ORDEN_TEMAS else 99, t))


def run_tema() -> None:
    s2 = json.loads(STAGE2_PATH.read_text(encoding="utf-8"))
    peligro_por_ds: dict[str, str] = {}
    for r in s2["results"]:
        if r.get("es_fen") and r.get("norma"):
            peligro_por_ds[r["norma"]["numero_ds"]] = r["norma"].get("peligro", "otro_fen")

    with STAGE3_CSV.open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))

    # 1) tema por fila (norma + distrito)
    for r in rows:
        r["tema_emergencia"] = _tema_de_peligro(peligro_por_ds.get(r["numero_ds"], "otro_fen"))

    # 2) agregación por distrito: ubigeo si existe; si no, (dep, prov, dist)
    grupos: dict[tuple, dict] = {}
    for r in rows:
        if r.get("ubigeo"):
            key = ("ubi", r["ubigeo"])
        else:
            key = ("txt", clave(r["departamento"]), clave(r["provincia"]), clave(r["distrito"]))
        g = grupos.setdefault(
            key,
            {
                "ubigeo": r.get("ubigeo", ""),
                "departamento": r["departamento"],
                "provincia": r["provincia"],
                "distrito": r["distrito"],
                "normas": set(),
                "temas": set(),
                "peligros": set(),
                "confianzas": set(),
            },
        )
        g["normas"].add(r["numero_ds"])
        g["temas"].add(r["tema_emergencia"])
        g["peligros"].add(peligro_por_ds.get(r["numero_ds"], "otro_fen"))
        g["confianzas"].add(r.get("confianza", ""))

    matriz: list[dict] = []
    for g in grupos.values():
        normas = _ordenar_normas(g["normas"])
        temas = _ordenar_temas(g["temas"])
        peligros = sorted(g["peligros"])
        conf = g["confianzas"]
        confianza = "baja" if "baja" in conf else ("media" if "media" in conf else "alta")
        matriz.append(
            {
                "ubigeo": g["ubigeo"],
                "departamento": g["departamento"],
                "provincia": g["provincia"],
                "distrito": g["distrito"],
                "tema_emergencia": " + ".join(temas),
                "condicion_declaratorias": _condicion_149_158(g["normas"]),
                "normas": ", ".join(normas),
                "peligros": ", ".join(peligros),
                "in_149": int("149-2026-PCM" in g["normas"]),
                "in_158": int("158-2026-PCM" in g["normas"]),
                "in_155": int("155-2026-PCM" in g["normas"]),
                "in_140": int("140-2026-PCM" in g["normas"]),
                "in_139": int("139-2026-PCM" in g["normas"]),
                "confianza": confianza,
            }
        )

    matriz.sort(
        key=lambda x: (
            not x["ubigeo"],
            clave(x["departamento"]),
            clave(x["provincia"]),
            clave(x["distrito"]),
            x["ubigeo"],
        )
    )

    cols = [
        "ubigeo",
        "departamento",
        "provincia",
        "distrito",
        "tema_emergencia",
        "condicion_declaratorias",
        "normas",
        "peligros",
        "in_149",
        "in_158",
        "in_155",
        "in_140",
        "in_139",
        "confianza",
    ]
    with MATRIZ_CSV.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        w.writerows(matriz)

    # 3) SQLite: columna por fila + tabla agregada + vista actualizada
    conn = sqlite3.connect(DB_PATH)
    cur = conn.execute("PRAGMA table_info(distritos_emergencia)")
    existing = {c[1] for c in cur.fetchall()}
    if "tema_emergencia" not in existing:
        conn.execute("ALTER TABLE distritos_emergencia ADD COLUMN tema_emergencia TEXT DEFAULT ''")

    for r in rows:
        conn.execute(
            "UPDATE distritos_emergencia SET tema_emergencia = ? "
            "WHERE numero_ds = ? AND departamento = ? AND provincia = ? AND distrito = ? "
            "AND alcance_subdistrital = ?",
            (
                r["tema_emergencia"],
                r["numero_ds"],
                r["departamento"],
                r["provincia"],
                r["distrito"],
                r.get("alcance_subdistrital", ""),
            ),
        )

    conn.execute("DROP TABLE IF EXISTS matriz_distritos_tema")
    conn.execute(
        """
        CREATE TABLE matriz_distritos_tema (
            ubigeo TEXT,
            departamento TEXT,
            provincia TEXT,
            distrito TEXT,
            tema_emergencia TEXT,
            condicion_declaratorias TEXT,
            normas TEXT,
            peligros TEXT,
            in_149 INTEGER,
            in_158 INTEGER,
            in_155 INTEGER,
            in_140 INTEGER,
            in_139 INTEGER,
            confianza TEXT
        )
        """
    )
    conn.executemany(
        "INSERT INTO matriz_distritos_tema VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [tuple(m[c] for c in cols) for m in matriz],
    )

    conn.execute("DROP VIEW IF EXISTS v_distritos_vigentes")
    conn.execute(
        """
        CREATE VIEW v_distritos_vigentes AS
        SELECT
            d.numero_ds,
            n.peligro,
            n.causal,
            d.tema_emergencia,
            d.fecha_publicacion,
            d.fecha_inicio_vigencia,
            d.fecha_fin_vigencia,
            d.departamento,
            d.provincia,
            d.distrito,
            d.alcance_subdistrital,
            d.url_norma
        FROM distritos_emergencia d
        JOIN normas n ON n.numero_ds = d.numero_ds
        WHERE d.fecha_fin_vigencia >= date('now', 'localtime')
        """
    )
    conn.commit()

    # 4) re-exportar CSVs con la nueva columna
    for table, out_path in [("v_distritos_vigentes", CSV_DISTRITOS), ("distritos_emergencia", ALL_DISTRITOS_CSV)]:
        cur = conn.execute(f"SELECT * FROM {table}")
        headers = [col[0] for col in cur.description]
        with out_path.open("w", newline="", encoding="utf-8-sig") as fh:
            w = csv.writer(fh)
            w.writerow(headers)
            w.writerows(cur.fetchall())

    conn.close()
    print(
        f"Tema creado: {len(rows)} filas norma-distrito -> {len(matriz)} distritos en {MATRIZ_CSV}; "
        f"SQLite actualizado ({DB_PATH})."
    )


if __name__ == "__main__":
    run_tema()
