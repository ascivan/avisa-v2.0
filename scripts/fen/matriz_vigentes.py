#!/usr/bin/env python3
"""Matriz de distritos con el tema de emergencia separado por norma vigente.

Una fila por distrito (ubigeo) y una columna `tema_<DS>` por cada norma
actualmente vigente (`fecha_fin_vigencia >= hoy`). Las normas vencidas se
excluyen.

Salidas:
- `matriz_distritos_tema_vigentes.csv`
- tabla `matriz_distritos_tema_vigentes` en `dee_fen.sqlite`
"""

from __future__ import annotations

import csv
import sqlite3
import sys
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from config import DB_PATH  # noqa: E402
from toponym_matcher import clave  # noqa: E402

STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
OUT_CSV = BASE_DIR / "matriz_distritos_tema_vigentes.csv"

TEMA_POR_PELIGRO = {
    "lluvias_intensas": "LLUVIAS INTENSAS",
    "deficit_hidrico": "DÉFICIT HÍDRICO",
    "sismo": "SISMO",
    "otro_fen": "OTRO FEN",
}
ORDEN_TEMAS = ["LLUVIAS INTENSAS", "DÉFICIT HÍDRICO", "SISMO", "OTRO FEN"]


def _col_tema(numero_ds: str) -> str:
    return "tema_" + numero_ds.replace("-", "_")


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


def run_matriz_vigentes() -> None:
    conn = sqlite3.connect(DB_PATH)
    hoy = conn.execute("SELECT date('now','localtime')").fetchone()[0]
    vigentes = [
        r[0]
        for r in conn.execute(
            "SELECT numero_ds FROM normas WHERE fecha_fin_vigencia >= ? ORDER BY numero_ds",
            (hoy,),
        )
    ]
    peligro_por_ds = {
        r[0]: r[1]
        for r in conn.execute("SELECT numero_ds, peligro FROM normas WHERE fecha_fin_vigencia >= ?", (hoy,))
    }
    conn.close()

    with STAGE3_CSV.open(encoding="utf-8") as fh:
        rows = [r for r in csv.DictReader(fh) if r["numero_ds"] in vigentes]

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
                "confianzas": set(),
            },
        )
        g["normas"].add(r["numero_ds"])
        g["temas"].add(TEMA_POR_PELIGRO.get(peligro_por_ds.get(r["numero_ds"], "otro_fen"), "OTRO FEN"))
        g["confianzas"].add(r.get("confianza", ""))

    cols_ds = [_col_tema(ds) for ds in vigentes]
    out_cols = [
        "ubigeo",
        "departamento",
        "provincia",
        "distrito",
        *cols_ds,
        "tema_emergencia",
        "condicion_declaratorias",
        "normas",
        "confianza",
    ]

    matriz: list[dict] = []
    for g in grupos.values():
        normas = sorted(g["normas"])
        temas = sorted(g["temas"], key=lambda t: (ORDEN_TEMAS.index(t) if t in ORDEN_TEMAS else 99, t))
        conf = g["confianzas"]
        confianza = "baja" if "baja" in conf else ("media" if "media" in conf else "alta")
        row = {
            "ubigeo": g["ubigeo"],
            "departamento": g["departamento"],
            "provincia": g["provincia"],
            "distrito": g["distrito"],
            "tema_emergencia": " + ".join(temas),
            "condicion_declaratorias": _condicion_149_158(g["normas"]),
            "normas": ", ".join(normas),
            "confianza": confianza,
        }
        for ds in vigentes:
            row[_col_tema(ds)] = (
                TEMA_POR_PELIGRO.get(peligro_por_ds.get(ds, "otro_fen"), "OTRO FEN")
                if ds in g["normas"]
                else ""
            )
        matriz.append(row)

    matriz.sort(
        key=lambda x: (
            not x["ubigeo"],
            clave(x["departamento"]),
            clave(x["provincia"]),
            clave(x["distrito"]),
            x["ubigeo"],
        )
    )

    with OUT_CSV.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=out_cols)
        w.writeheader()
        w.writerows(matriz)

    conn = sqlite3.connect(DB_PATH)
    conn.execute("DROP TABLE IF EXISTS matriz_distritos_tema_vigentes")
    conn.execute(
        "CREATE TABLE matriz_distritos_tema_vigentes ("
        + ", ".join(f"{c} TEXT" for c in out_cols)
        + ")"
    )
    conn.executemany(
        f"INSERT INTO matriz_distritos_tema_vigentes VALUES ({','.join('?' * len(out_cols))})",
        [tuple(m[c] for c in out_cols) for m in matriz],
    )
    conn.commit()
    conn.close()

    print(
        f"Matriz vigentes: {len(matriz)} distritos | normas vigentes ({hoy}): {', '.join(vigentes)} | "
        f"-> {OUT_CSV}"
    )


if __name__ == "__main__":
    run_matriz_vigentes()
