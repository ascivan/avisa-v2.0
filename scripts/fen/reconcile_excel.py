#!/usr/bin/env python3
"""Reconcilia la base OCR (estándar de oro) con la Matriz Excel DS 149/158.

Toma como base `stage3_distritos_normalized.csv` (datos OCR corregidos) y aplica
una reconciliación manual para los distritos que el OCR no pudo resolver:

- 7 filas con nombre OCR garabateado -> ubigeo correcto.
- 5 distritos ausentes del texto OCR -> se agregan desde el anexo.
- Correcciones de nombre (p. ej. Santa Cruz de Toled -> Santa Cruz de Toledo).

Salidas:
- `Matriz_Declaratorias_Emergencia_DS149_DS158_2026_reconciliada.xlsx`
  (hojas `Matriz Nacional` y `Resumen Departamental`)
- `matriz_distritos_tema_149_158_reconciliada.csv`
- `reconciliation_report.md`
"""

from __future__ import annotations

import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import openpyxl  # noqa: E402
from openpyxl.styles import Alignment, Font, PatternFill  # noqa: E402
from openpyxl.utils import get_column_letter  # noqa: E402

from toponym_matcher import clave  # noqa: E402

STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
OUT_XLSX = BASE_DIR / "Matriz_Declaratorias_Emergencia_DS149_DS158_2026_reconciliada.xlsx"
OUT_CSV = BASE_DIR / "matriz_distritos_tema_149_158_reconciliada.csv"
OUT_MD = BASE_DIR / "reconciliation_report.md"

DS_149 = "149-2026-PCM"
DS_158 = "158-2026-PCM"

# Filas cuyo nombre quedó garabateado por OCR -> ubigeo correcto.
# (numero_ds, distrito_orig) -> (ubigeo, departamento, provincia, distrito)
MANUAL_OCR_FIXES = {
    (DS_158, "AURCCRIA"): ("030604", "Apurímac", "Chincheros", "Huaccana"),
    (DS_158, "EAUNMEREA"): ("090405", "Huancavelica", "Castrovirreyna", "Chupamarca"),
    (DS_158, "CCO"): ("130808", "La Libertad", "Pataz", "Parcoy"),
    (DS_158, "SUN"): ("151016", "Lima", "Yauyos", "Huantan"),
    (DS_158, "MEQUEAU"): ("180101", "Moquegua", "Mariscal Nieto", "Moquegua"),
    (DS_158, "SANTERSONE PAO"): ("190205", "Pasco", "Daniel Alcides Carrión", "San Pedro de Pillao"),
    (DS_158, "CEA"): ("250101", "Ucayali", "Coronel Portillo", "Calleria"),
}

# Distritos ausentes del texto OCR (presentes en el anexo según la auditoría).
MANUAL_MISSING_158 = [
    ("051010", "Ayacucho", "Víctor Fajardo", "Hualla"),
    ("080705", "Cusco", "Chumbivilcas", "Livitaca"),
    ("090204", "Huancavelica", "Acobamba", "Caja"),
    ("090716", "Huancavelica", "Tayacaja", "San Marcos de Rocchac"),
    ("190301", "Pasco", "Oxapampa", "Oxapampa"),
]

# Correcciones de nombre (ubigeo -> nombre canónico correcto).
NAME_FIXES = {
    "060506": "Santa Cruz de Toledo",  # INEI 2025 trae "Santa Cruz de Toled" truncado
}


def _condicion(en149: bool, en158: bool) -> str:
    if en149 and en158:
        return "AMBOS (DS 149 Y DS 158)"
    if en149:
        return "SOLO LLUVIAS (DS 149)"
    if en158:
        return "SOLO DEFICIT HIDRICO (DS 158)"
    return ""


def _tema(en149: bool, en158: bool) -> str:
    temas = []
    if en149:
        temas.append("LLUVIAS INTENSAS")
    if en158:
        temas.append("DÉFICIT HÍDRICO")
    return " + ".join(temas)


def run_reconcile() -> dict:
    with STAGE3_CSV.open(encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))

    distritos: dict[str, dict] = {}
    notas: list[dict] = []
    unresolved: list[dict] = []

    for r in rows:
        ds = r["numero_ds"]
        if ds not in {DS_149, DS_158}:
            continue
        ubi = r["ubigeo"]
        dist_orig = r["distrito_orig"]
        if not ubi:
            fix = MANUAL_OCR_FIXES.get((ds, dist_orig))
            if fix:
                ubi, dep, prov, dist = fix
                notas.append(
                    {
                        "tipo": "ocr_garble",
                        "numero_ds": ds,
                        "orig": f"{r['departamento_orig']} / {r['provincia_orig']} / {dist_orig}",
                        "resuelto": f"{dep} / {prov} / {dist}",
                        "ubigeo": ubi,
                    }
                )
            else:
                unresolved.append(
                    {
                        "numero_ds": ds,
                        "departamento": r["departamento"],
                        "provincia": r["provincia"],
                        "distrito": r["distrito"],
                        "departamento_orig": r["departamento_orig"],
                        "provincia_orig": r["provincia_orig"],
                        "distrito_orig": dist_orig,
                        "motivo": r["motivo"],
                    }
                )
                continue
        dep = r["departamento"]
        prov = r["provincia"]
        dist = NAME_FIXES.get(ubi, r["distrito"])
        entry = distritos.setdefault(
            ubi,
            {
                "ubigeo": ubi,
                "departamento": dep,
                "provincia": prov,
                "distrito": dist,
                "en_149": False,
                "en_158": False,
                "nota": "",
            },
        )
        if ds == DS_149:
            entry["en_149"] = True
        else:
            entry["en_158"] = True

    # Distritos ausentes del OCR: se agregan manualmente al DS 158.
    for ubi, dep, prov, dist in MANUAL_MISSING_158:
        entry = distritos.setdefault(
            ubi,
            {
                "ubigeo": ubi,
                "departamento": dep,
                "provincia": prov,
                "distrito": NAME_FIXES.get(ubi, dist),
                "en_149": False,
                "en_158": False,
                "nota": "",
            },
        )
        entry["en_158"] = True
        entry["nota"] = "reconciliado: ausente del OCR, agregado desde el anexo"
        notas.append(
            {
                "tipo": "ausente_ocr",
                "numero_ds": DS_158,
                "orig": "(no encontrado en OCR)",
                "resuelto": f"{dep} / {prov} / {dist}",
                "ubigeo": ubi,
            }
        )

    # Filas no resueltas (p. ej. SANGANI) se conservan al final con nota.
    for u in unresolved:
        key = f"txt:{clave(u['departamento'])}|{clave(u['provincia'])}|{clave(u['distrito'])}"
        distritos[key] = {
            "ubigeo": "",
            "departamento": u["departamento"],
            "provincia": u["provincia"],
            "distrito": u["distrito"],
            "en_149": u["numero_ds"] == DS_149,
            "en_158": u["numero_ds"] == DS_158,
            "nota": f"sin ubigeo en INEI 2025 ({u['motivo']})",
        }

    matriz = sorted(
        distritos.values(),
        key=lambda x: (
            not x["ubigeo"],
            clave(x["departamento"]),
            clave(x["provincia"]),
            clave(x["distrito"]),
            x["ubigeo"],
        ),
    )

    # CSV reconciliado
    csv_cols = [
        "ubigeo",
        "departamento",
        "provincia",
        "distrito",
        "en_149",
        "en_158",
        "condicion_declaratorias",
        "tema_emergencia",
        "nota",
    ]
    with OUT_CSV.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=csv_cols)
        w.writeheader()
        for m in matriz:
            w.writerow(
                {
                    "ubigeo": m["ubigeo"],
                    "departamento": m["departamento"],
                    "provincia": m["provincia"],
                    "distrito": m["distrito"],
                    "en_149": int(m["en_149"]),
                    "en_158": int(m["en_158"]),
                    "condicion_declaratorias": _condicion(m["en_149"], m["en_158"]),
                    "tema_emergencia": _tema(m["en_149"], m["en_158"]),
                    "nota": m["nota"],
                }
            )

    # Excel
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Matriz Nacional"
    headers = [
        "N°",
        "Departamento",
        "Provincia",
        "Distrito",
        "UBIGEO",
        "DS N° 149-2026-PCM (Lluvias)",
        "DS N° 158-2026-PCM (Déficit Hídrico)",
        "Condición de declaratorias",
        "Tema de emergencia",
        "Nota de reconciliación",
    ]
    ws.append(headers)
    for i, m in enumerate(matriz, start=1):
        ws.append(
            [
                i,
                m["departamento"],
                m["provincia"],
                m["distrito"],
                m["ubigeo"],
                "SI" if m["en_149"] else "NO",
                "SI" if m["en_158"] else "NO",
                _condicion(m["en_149"], m["en_158"]),
                _tema(m["en_149"], m["en_158"]),
                m["nota"],
            ]
        )

    # Resumen departamental
    ws2 = wb.create_sheet("Resumen Departamental")
    ws2.append(
        [
            "Departamento",
            "Total Distritos Declarados",
            "DS N° 149-2026-PCM (Lluvias)",
            "DS N° 158-2026-PCM (Déficit Hídrico)",
            "Solo Lluvias (DS 149)",
            "Solo Déficit Hídrico (DS 158)",
            "Ambos (DS 149 y DS 158)",
        ]
    )
    por_dep: dict[str, Counter] = defaultdict(Counter)
    dep_display: dict[str, str] = {}
    for m in matriz:
        d = m["departamento"]
        k = clave(d)
        if m["ubigeo"] or k not in dep_display:
            dep_display[k] = d
        por_dep[k]["total"] += 1
        por_dep[k]["149"] += m["en_149"]
        por_dep[k]["158"] += m["en_158"]
        por_dep[k]["solo149"] += m["en_149"] and not m["en_158"]
        por_dep[k]["solo158"] += m["en_158"] and not m["en_149"]
        por_dep[k]["ambos"] += m["en_149"] and m["en_158"]
    for k in sorted(por_dep, key=lambda x: x):
        c = por_dep[k]
        ws2.append([dep_display[k], c["total"], c["149"], c["158"], c["solo149"], c["solo158"], c["ambos"]])
    tot = Counter()
    for c in por_dep.values():
        tot.update(c)
    ws2.append(
        [
            "TOTAL NACIONAL",
            tot["total"],
            tot["149"],
            tot["158"],
            tot["solo149"],
            tot["solo158"],
            tot["ambos"],
        ]
    )

    # Hoja de reconciliación
    ws3 = wb.create_sheet("Reconciliación")
    ws3.append(["Tipo", "DS", "Original", "Resuelto", "UBIGEO"])
    for n in notas:
        ws3.append([n["tipo"], n["numero_ds"], n["orig"], n["resuelto"], n["ubigeo"]])

    # Estilo simple
    header_fill = PatternFill("solid", fgColor="1F4E78")
    for sheet in (ws, ws2, ws3):
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = header_fill
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        sheet.freeze_panes = "A2"
    for sheet, widths in (
        (ws, [6, 18, 20, 28, 10, 16, 18, 34, 34, 40]),
        (ws2, [26, 14, 16, 18, 16, 18, 18]),
        (ws3, [14, 16, 46, 46, 10]),
    ):
        for idx, width in enumerate(widths, start=1):
            sheet.column_dimensions[get_column_letter(idx)].width = width

    wb.save(OUT_XLSX)

    resumen = {
        "distritos": len(matriz),
        "con_ubigeo": sum(1 for m in matriz if m["ubigeo"]),
        "sin_ubigeo": sum(1 for m in matriz if not m["ubigeo"]),
        "en_149": sum(1 for m in matriz if m["en_149"]),
        "en_158": sum(1 for m in matriz if m["en_158"]),
        "ambos": sum(1 for m in matriz if m["en_149"] and m["en_158"]),
        "solo_149": sum(1 for m in matriz if m["en_149"] and not m["en_158"]),
        "solo_158": sum(1 for m in matriz if m["en_158"] and not m["en_149"]),
        "notas": notas,
        "unresolved": unresolved,
    }
    _write_md(resumen)
    print(
        f"Reconciliación: {resumen['distritos']} distritos ({resumen['con_ubigeo']} con ubigeo, "
        f"{resumen['sin_ubigeo']} sin ubigeo) | 149={resumen['en_149']} 158={resumen['en_158']} "
        f"ambos={resumen['ambos']} | -> {OUT_XLSX}"
    )
    return resumen


def _write_md(resumen: dict) -> None:
    lines = [
        "# Reconciliación DS 149 / DS 158\n",
        f"- Distritos en la matriz: **{resumen['distritos']}** "
        f"({resumen['con_ubigeo']} con ubigeo, {resumen['sin_ubigeo']} sin ubigeo).\n",
        f"- DS 149: **{resumen['en_149']}** · DS 158: **{resumen['en_158']}** · "
        f"Ambos: **{resumen['ambos']}** · Solo 149: **{resumen['solo_149']}** · "
        f"Solo 158: **{resumen['solo_158']}**.\n",
        "\n## Correcciones manuales aplicadas\n",
        "| Tipo | DS | Original | Resuelto | UBIGEO |\n|---|---|---|---|---|\n",
    ]
    for n in resumen["notas"]:
        lines.append(f"| {n['tipo']} | {n['numero_ds']} | {n['orig']} | {n['resuelto']} | {n['ubigeo']} |\n")
    if resumen["unresolved"]:
        lines.append("\n## Filas sin ubigeo (no existen en INEI 2025)\n")
        lines.append("| DS | Departamento | Provincia | Distrito | Motivo |\n|---|---|---|---|---|\n")
        for u in resumen["unresolved"]:
            lines.append(
                f"| {u['numero_ds']} | {u['departamento']} | {u['provincia']} | {u['distrito']} | {u['motivo']} |\n"
            )
    OUT_MD.write_text("".join(lines), encoding="utf-8")


if __name__ == "__main__":
    run_reconcile()
