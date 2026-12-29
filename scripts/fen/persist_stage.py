#!/usr/bin/env python3
"""Stage 5: persist the normalized DEE-FEN results into the pipeline's
SQLite database and CSV exports (same structures as pipeline.py)."""

from __future__ import annotations

import csv
import json
import sqlite3
import sys
from datetime import date, datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from config import CSV_DISTRITOS, CSV_NORMAS, DB_PATH  # noqa: E402
from models import DistritoEmergencia, NormaEmergencia  # noqa: E402
from pipeline import export_csvs, init_db, persist  # noqa: E402

STAGE2_PATH = BASE_DIR / "stage2_extractions.json"
STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
ALL_DISTRITOS_CSV = BASE_DIR / "distritos_dee_fen_todos.csv"


def _d(raw: str | None) -> date | None:
    return datetime.strptime(raw, "%Y-%m-%d").date() if raw else None


def run_persist() -> None:
    s2 = json.loads(STAGE2_PATH.read_text(encoding="utf-8"))

    normas: list[NormaEmergencia] = []
    for r in s2["results"]:
        if not r.get("es_fen") or not r.get("norma"):
            continue
        n = r["norma"]
        normas.append(
            NormaEmergencia(
                numero_ds=n["numero_ds"],
                tipo_acto=n["tipo_acto"],
                ds_referenciado=n.get("ds_referenciado"),
                causal=n["causal"],
                peligro=n["peligro"],
                fecha_publicacion=_d(n.get("fecha_publicacion")),
                fecha_inicio_vigencia=_d(n.get("fecha_inicio_vigencia")),
                plazo_dias=n.get("plazo_dias"),
                fecha_fin_vigencia=_d(n.get("fecha_fin_vigencia")),
                cuadernillo=n.get("cuadernillo", ""),
                url_norma=n.get("url_norma", ""),
                url_pdf_anexo=n.get("url_pdf_anexo"),
                conteo_esperado_texto=n.get("conteo_esperado_texto"),
                conteo_extraido=n.get("conteo_extraido", 0),
                metodo_extraccion=n.get("metodo_extraccion", "ninguno"),
                requiere_revision=bool(n.get("requiere_revision")),
                motivo_revision=n.get("motivo_revision", ""),
            )
        )

    distritos_por_ds: dict[str, list[DistritoEmergencia]] = {}
    with STAGE3_CSV.open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            ds = row["numero_ds"]
            distritos_por_ds.setdefault(ds, []).append(
                DistritoEmergencia(
                    numero_ds=ds,
                    fecha_publicacion=_d(row.get("fecha_publicacion")),
                    fecha_inicio_vigencia=_d(row.get("fecha_inicio_vigencia")),
                    fecha_fin_vigencia=_d(row.get("fecha_fin_vigencia")),
                    departamento=row.get("departamento", ""),
                    provincia=row.get("provincia", ""),
                    distrito=row.get("distrito", ""),
                    alcance_subdistrital=row.get("alcance_subdistrital", ""),
                    url_norma=row.get("url_norma", ""),
                )
            )

    conn = sqlite3.connect(DB_PATH)
    init_db(conn)
    for norma in normas:
        persist(conn, norma, distritos_por_ds.get(norma.numero_ds, []))
    conn.commit()
    export_csvs(conn)

    # Exportación completa (todas las filas, no solo la vista de vigentes).
    cur = conn.execute("SELECT * FROM distritos_emergencia")
    headers = [col[0] for col in cur.description]
    with ALL_DISTRITOS_CSV.open("w", newline="", encoding="utf-8-sig") as fh:
        writer = csv.writer(fh)
        writer.writerow(headers)
        writer.writerows(cur.fetchall())

    total = conn.execute("SELECT COUNT(*) FROM distritos_emergencia").fetchone()[0]
    conn.close()
    print(
        f"Persistidas {len(normas)} normas y {total} distritos únicos | "
        f"SQLite={DB_PATH} | CSVs={CSV_NORMAS}, {CSV_DISTRITOS}, {ALL_DISTRITOS_CSV}"
    )


if __name__ == "__main__":
    run_persist()
