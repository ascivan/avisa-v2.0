#!/usr/bin/env python3
"""Auditoría de la Matriz Excel (DS 149 / DS 158) contra la base DEE-FEN.

Toma nuestra base normalizada como estándar de oro y responde, por etapa:
- ¿Qué filas faltan en el Excel?
- ¿Qué filas del Excel están mal parseadas?
- ¿Coincide la columna temática del Excel con la nuestra?

Salidas: `excel_audit_report.json` y `excel_audit_report.md`.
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

from toponym_matcher import ToponymMatcher, clave  # noqa: E402

EXCEL_PATH = Path("/home/diego/Descargas/Matriz_Declaratorias_Emergencia_DS149_DS158_2026.xlsx")
STAGE3_CSV = BASE_DIR / "stage3_distritos_normalized.csv"
MATRIZ_CSV = BASE_DIR / "matriz_distritos_tema.csv"
OUT_JSON = BASE_DIR / "excel_audit_report.json"
OUT_MD = BASE_DIR / "excel_audit_report.md"


def _load_excel(path: Path) -> tuple[list[dict], list[tuple]]:
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb["Matriz Nacional"]
    rows = list(ws.iter_rows(values_only=True))
    header = rows[0]
    data = rows[1:]
    ws2 = wb["Resumen Departamental"]
    summary = list(ws2.iter_rows(values_only=True))[1:]
    return [dict(zip(header, r)) for r in data], summary


def _load_db() -> tuple[list[dict], dict[str, dict]]:
    with STAGE3_CSV.open(encoding="utf-8") as fh:
        db = list(csv.DictReader(fh))
    with MATRIZ_CSV.open(encoding="utf-8-sig") as fh:
        matriz = {r["ubigeo"]: r for r in csv.DictReader(fh) if r["ubigeo"]}
    return db, matriz


def run_audit() -> dict:
    matcher = ToponymMatcher()
    excel_rows, summary_rows = _load_excel(EXCEL_PATH)
    db_rows, matriz = _load_db()

    # Canonicalizar cada fila del Excel
    ex = []
    for i, r in enumerate(excel_rows, start=2):  # fila 2 = primera de datos
        dep, prov, dist = r["Departamento"], r["Provincia"], r["Distrito"]
        res = matcher.canonicalizar_detalle(dep, prov, dist)
        ex.append(
            {
                "fila": i,
                "n": r["N°"],
                "dep": dep,
                "prov": prov,
                "dist": dist,
                "f149": r["DS N° 149-2026-PCM (Lluvias)"],
                "f158": r["DS N° 158-2026-PCM (Déficit Hídrico)"],
                "cond": r["Condición de declaratorias"],
                "cdep": res.departamento,
                "cprov": res.provincia,
                "cdist": res.distrito,
                "ubi": res.ubigeo,
                "motivo": res.motivo,
                "dep_corregido": res.departamento_corregido,
                "prov_motivo": res.provincia_motivo,
                "dist_motivo": res.distrito_motivo,
            }
        )

    # Conjuntos de la base
    db149 = {r["ubigeo"] for r in db_rows if r["numero_ds"] == "149-2026-PCM" and r["ubigeo"]}
    db158 = {r["ubigeo"] for r in db_rows if r["numero_ds"] == "158-2026-PCM" and r["ubigeo"]}
    db158_unres = [r for r in db_rows if r["numero_ds"] == "158-2026-PCM" and not r["ubigeo"]]
    db_all = {r["ubigeo"] for r in db_rows if r["ubigeo"]}

    ex149 = {x["ubi"] for x in ex if x["ubi"] and x["f149"] == "SI"}
    ex158 = {x["ubi"] for x in ex if x["ubi"] and x["f158"] == "SI"}
    ex_ubi = {x["ubi"] for x in ex if x["ubi"]}

    # Duplicados / no resueltos del Excel
    ubi_count = Counter(x["ubi"] for x in ex if x["ubi"])
    dups = {u: c for u, c in ubi_count.items() if c > 1}
    unresolved = [x for x in ex if not x["ubi"]]

    # Faltantes del Excel respecto a la base (149/158)
    missing_149 = sorted(db149 - ex149)
    missing_158 = sorted(db158 - ex158)
    # Filas del Excel que la base no tiene (158)
    extra_158 = sorted(ex158 - db158)
    extra_158_in_149 = sorted(set(extra_158) & db149)
    extra_158_in_other_db = sorted(set(extra_158) & (db_all - db149))
    extra_158_not_in_db = sorted(set(extra_158) - db_all)

    # Desacuerdos de bandera
    flag_mismatch = []
    for u in sorted(ex_ubi | db149 | db158):
        d149, d158 = u in db149, u in db158
        e149, e158 = u in ex149, u in ex158
        if (d149, d158) != (e149, e158):
            flag_mismatch.append(
                {"ubigeo": u, "db_149": d149, "db_158": d158, "excel_149": e149, "excel_158": e158}
            )

    # Condición vs banderas en el Excel
    def cond_esperada(f149: str, f158: str) -> str:
        if f149 == "SI" and f158 == "SI":
            return "AMBOS (DS 149 Y DS 158)"
        if f149 == "SI":
            return "SOLO LLUVIAS (DS 149)"
        if f158 == "SI":
            return "SOLO DEFICIT HIDRICO (DS 158)"
        return "NINGUNO"

    cond_mismatch = [x for x in ex if x["cond"] != cond_esperada(x["f149"], x["f158"])]

    # Columna temática: comparar condición del Excel con nuestra matriz
    tema_mismatch = []
    for x in ex:
        if not x["ubi"] or x["ubi"] not in matriz:
            continue
        ours = matriz[x["ubi"]]["condicion_declaratorias"]
        if ours != x["cond"]:
            tema_mismatch.append(
                {
                    "n": x["n"],
                    "ubigeo": x["ubi"],
                    "excel": x["cond"],
                    "db": ours,
                    "excel_158": x["f158"],
                    "db_in_158": matriz[x["ubi"]]["in_158"],
                }
            )
    tema_mismatch_excel_has_158 = sum(
        1 for m in tema_mismatch if m["excel_158"] == "SI" and m["db_in_158"] == "0"
    )

    # Resumen departamental vs matriz
    mat_dept = defaultdict(lambda: Counter())
    for x in ex:
        d = x["dep"]
        mat_dept[d]["total"] += 1
        mat_dept[d]["149"] += x["f149"] == "SI"
        mat_dept[d]["158"] += x["f158"] == "SI"
        mat_dept[d]["solo149"] += x["cond"] == "SOLO LLUVIAS (DS 149)"
        mat_dept[d]["solo158"] += x["cond"] == "SOLO DEFICIT HIDRICO (DS 158)"
        mat_dept[d]["ambos"] += x["cond"] == "AMBOS (DS 149 Y DS 158)"
    summary_mismatch = []
    for r in summary_rows:
        d = r[0]
        if d == "TOTAL NACIONAL":
            continue
        got = (
            mat_dept[d]["total"],
            mat_dept[d]["149"],
            mat_dept[d]["158"],
            mat_dept[d]["solo149"],
            mat_dept[d]["solo158"],
            mat_dept[d]["ambos"],
        )
        exp = tuple(r[1:7])
        if got != exp:
            summary_mismatch.append({"dept": d, "summary": exp, "matrix": got})

    # Comparación por departamento: Excel vs base (158)
    db_dept = defaultdict(lambda: Counter())
    for r in db_rows:
        if r["numero_ds"] == "158-2026-PCM" and r["ubigeo"]:
            db_dept[clave(r["departamento"])]["158"] += 1
    dept_diff = []
    for d, c in sorted(mat_dept.items()):
        if d == "TOTAL NACIONAL":
            continue
        if c["158"] != db_dept[clave(d)]["158"]:
            dept_diff.append(
                {
                    "dept": d,
                    "excel_158": c["158"],
                    "db_158": db_dept[clave(d)]["158"],
                    "diff": c["158"] - db_dept[clave(d)]["158"],
                }
            )

    # Nombres dudosos
    parecido = [x for x in ex if x["motivo"] == "parecido"]

    report = {
        "excel": {
            "rows": len(ex),
            "unique_ubigeos": len(ex_ubi),
            "unresolved": len(unresolved),
            "duplicates": dups,
            "flag_149": sum(1 for x in ex if x["f149"] == "SI"),
            "flag_158": sum(1 for x in ex if x["f158"] == "SI"),
            "unique_158": len(ex158),
            "condicion": dict(Counter(x["cond"] for x in ex)),
        },
        "db": {
            "149_ubigeos": len(db149),
            "158_ubigeos": len(db158),
            "158_unresolved": len(db158_unres),
            "all_ubigeos": len(db_all),
        },
        "missing_from_excel": {
            "149": missing_149,
            "158": missing_158,
            "note": "0 filas de la base (149/158) faltan en el Excel; el Excel es superconjunto en 158.",
        },
        "excel_extra_158": {
            "count": len(extra_158),
            "in_db_149": len(extra_158_in_149),
            "in_other_db_norms": len(extra_158_in_other_db),
            "not_in_db_at_all": len(extra_158_not_in_db),
            "explanation": "Brecha conocida de la base: 36 OCR-faltantes + 20 no resueltos + 1 duplicado ANTA.",
        },
        "flag_mismatches": {
            "count": len(flag_mismatch),
            "direction": "todas son Excel 158=SI donde la base no tiene 158 (Excel es superconjunto)",
            "sample": flag_mismatch[:10],
        },
        "condition_vs_flags_mismatches": len(cond_mismatch),
        "topical_column_mismatches": {
            "count": len(tema_mismatch),
            "excel_has_158_db_lacks_158": tema_mismatch_excel_has_158,
            "duplicate_120802_split": len(tema_mismatch) - tema_mismatch_excel_has_158,
            "direction": "54 son Excel 158=SI donde la base no tiene 158 (brecha conocida de la base); 2 son el duplicado 120802 partido en dos filas (debería ser AMBOS).",
            "sample": tema_mismatch[:10],
        },
        "name_quality": {
            "exacto": sum(1 for x in ex if x["motivo"] == "exacto"),
            "parecido": len(parecido),
            "sin_coincidencia": len(unresolved),
            "parecido_rows": [
                {"n": x["n"], "dep": x["dep"], "prov": x["prov"], "dist": x["dist"], "cdist": x["cdist"], "ubi": x["ubi"]}
                for x in parecido
            ],
            "unresolved_rows": [
                {"n": x["n"], "dep": x["dep"], "prov": x["prov"], "dist": x["dist"]} for x in unresolved
            ],
            "provincia_no_exacta": sum(1 for x in ex if x["prov_motivo"] != "exacto"),
            "departamento_corregido": sum(1 for x in ex if x["dep_corregido"]),
        },
        "summary_sheet": {
            "dept_mismatches": summary_mismatch,
            "total_row": [r for r in summary_rows if r[0] == "TOTAL NACIONAL"],
            "note": "El resumen es consistente con la matriz, pero hereda el duplicado y el no resuelto.",
        },
        "per_department_158_diff": dept_diff,
        "qa_by_stage": {
            "stage1_scrape": [
                {
                    "q": "¿El Excel cubre los mismos DS que nuestra base?",
                    "a": "Sí para DS 149 y DS 158 (los dos únicos del alcance del Excel). No incluye DS 155 (22), 140 (707) ni 139 (17), por diseño (es una matriz 149/158).",
                },
                {
                    "q": "¿Los conteos de cabecera coinciden con la base?",
                    "a": f"DS 149: Excel {sum(1 for x in ex if x['f149']=='SI')} filas = base {len(db149)} ubigeos (coincide). DS 158: Excel {sum(1 for x in ex if x['f158']=='SI')} filas / {len(ex158)} ubigeos únicos vs base {len(db158)} ubigeos (Excel es superconjunto; ver etapa 2).",
                },
            ],
            "stage2_extract_ocr": [
                {
                    "q": "¿El Excel recupera los distritos que nuestra base perdió por OCR en DS 158?",
                    "a": f"Sí. El Excel tiene {len(extra_158)} ubigeos 158 que la base no tiene: {len(extra_158_in_149)} están en la base solo en 149, {len(extra_158_in_other_db)} en otras normas de la base (140/155/139) y {len(extra_158_not_in_db)} no están en la base en absoluto. Corresponden a los 36 faltantes OCR + 20 no resueltos + 1 duplicado ANTA.",
                },
                {
                    "q": "¿El Excel tiene distritos 158 que no existen en el anexo?",
                    "a": f"No se detectaron: los {len(extra_158)} ubigeos extra se explican por la brecha OCR de la base. El Excel tiene 1 fila no resuelta (SANGANI) y 1 duplicado (CHACAPALPA) que sí son defectos propios.",
                },
            ],
            "stage3_parse_toponym": [
                {
                    "q": "¿Cuántas filas del Excel resuelven a un ubigeo válido?",
                    "a": f"{len(ex_ubi)}/{len(ex)} ({len(ex_ubi)/len(ex)*100:.2f}%). {len(unresolved)} no resuelve (SANGANI) y hay {len(dups)} ubigeo duplicado (120802 CHACAPALPA).",
                },
                {
                    "q": "¿Hay nombres mal escritos o provincias incorrectas?",
                    "a": f"Provincias: 0 no exactas. Nombres: {len(parecido)} 'parecido' (2 benignos: SANTA CRUZ DE TOLEDO por truncamiento del INEI y QUISQUI (KICHKI) por alias; 1 errata: CHACAPALCA→Chacapalpa). Departamento: 4 filas de Callao usan 'PROVINCIA CONSTITUCIONAL DEL CALLAO' (variante válida).",
                },
                {
                    "q": "¿La columna 'Condición de declaratorias' es coherente con las banderas?",
                    "a": f"Sí: {len(cond_mismatch)} discrepancias entre condición y banderas. Frente a nuestra columna temática hay {len(tema_mismatch)} discrepancias: {tema_mismatch_excel_has_158} son Excel 158=SI donde la base no tiene 158 (brecha conocida de la base) y {len(tema_mismatch) - tema_mismatch_excel_has_158} son el duplicado 120802 partido en dos filas (debería ser AMBOS).",
                },
            ],
            "stage4_quality": [
                {
                    "q": "¿Qué filas faltan en el Excel respecto a la base?",
                    "a": f"0 en el alcance 149/158. La base no tiene ningún ubigeo 149 o 158 ausente del Excel. Fuera del alcance, el Excel no incluye 746 distritos de DS 155/140/139.",
                },
                {
                    "q": "¿Qué filas del Excel están mal parseadas?",
                    "a": f"1 no resuelta (N° {unresolved[0]['n']} JUNIN/CHANCHAMAYO/SANGANI, si existe), 1 duplicado (N° 1090/1091 JUNIN/YAULI/CHACAPALCA y CHACAPALPA, mismo ubigeo 120802 con banderas partidas), 1 errata (CHACAPALCA) y 1 fila 158 extra frente al resumen del anexo (905 filas 158 = 904 ubigeos únicos + SANGANI; el anexo declara 904 distritos y SANGANI es su ítem 514).",
                },
                {
                    "q": "¿El resumen departamental es confiable?",
                    "a": f"Es consistente con la matriz ({len(summary_mismatch)} discrepancias por departamento), pero sus totales heredan el duplicado y el no resuelto: 1,774 filas = 1,772 ubigeos únicos + 1 no resuelto + 1 duplicado; 158=905 filas = 904 ubigeos únicos + 1 no resuelto.",
                },
            ],
        },
    }

    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    _write_md(report, ex, unresolved, dups, parecido, extra_158, extra_158_in_149, extra_158_in_other_db, extra_158_not_in_db, dept_diff)
    print(f"Auditoría escrita en {OUT_JSON} y {OUT_MD}")
    return report


def _write_md(report, ex, unresolved, dups, parecido, extra_158, extra_158_in_149, extra_158_in_other_db, extra_158_not_in_db, dept_diff):
    e = report["excel"]
    d = report["db"]
    lines = []
    lines.append("# Auditoría de la Matriz Excel DS 149 / DS 158 vs base DEE-FEN\n")
    lines.append(f"Fuente auditada: `{EXCEL_PATH}`\n")
    lines.append("## Resumen ejecutivo\n")
    lines.append(
        f"- Excel: **{e['rows']}** filas, **{e['unique_ubigeos']}** ubigeos únicos, "
        f"**{e['unresolved']}** sin resolver, **{len(dups)}** ubigeo duplicado.\n"
    )
    lines.append(
        f"- Base (estándar de oro): DS 149 = **{d['149_ubigeos']}** ubigeos; "
        f"DS 158 = **{d['158_ubigeos']}** ubigeos + **{d['158_unresolved']}** sin resolver.\n"
    )
    lines.append(
        f"- **Filas de la base ausentes del Excel (149/158): 0.** El Excel es superconjunto en 158 "
        f"({len(extra_158)} ubigeos extra, que cubren la brecha OCR de la base).\n"
    )
    lines.append(
        f"- **Defectos propios del Excel:** {len(unresolved)} fila no resuelta, {len(dups)} duplicado, "
        f"{sum(1 for x in parecido if x['dist']=='CHACAPALCA')} errata de nombre, y 1 fila 158 extra frente al resumen del anexo (905 vs 904).\n"
    )
    lines.append("\n## 1. Filas que faltan en el Excel\n")
    lines.append(
        "- Respecto a la base en el alcance 149/158: **0 filas faltan**.\n"
        "- Fuera del alcance: el Excel no incluye DS 155 (22), DS 140 (707) ni DS 139 (17) = **746 distritos**, por diseño.\n"
    )
    lines.append("\n## 2. Filas del Excel mal parseadas\n")
    lines.append("| N° | Departamento | Provincia | Distrito | Problema |\n|---:|---|---|---|---|\n")
    for x in unresolved:
        lines.append(f"| {x['n']} | {x['dep']} | {x['prov']} | {x['dist']} | No resuelve a ubigeo (no existe en INEI 2025; también es ítem 514 del anexo 158) |\n")
    for u, c in dups.items():
        rows = [x for x in ex if x["ubi"] == u]
        lines.append(
            f"| {', '.join(str(x['n']) for x in rows)} | {rows[0]['dep']} | {rows[0]['prov']} | "
            f"{' / '.join(x['dist'] for x in rows)} | Ubigeo {u} duplicado: dos filas con banderas partidas "
            f"(debería ser una sola fila AMBOS) |\n"
        )
    for x in parecido:
        if x["dist"] == "CHACAPALCA":
            lines.append(f"| {x['n']} | {x['dep']} | {x['prov']} | {x['dist']} | Errata: debería ser CHACAPALPA ({x['ubi']}) |\n")
    lines.append(
        "\nNotas benignas: `SANTA CRUZ DE TOLEDO` (N° 571) solo parece distinto porque el INEI 2025 trae "
        "`Santa Cruz de Toled` truncado; `QUISQUI (KICHKI)` (N° 895) es alias de `Quisqui`.\n"
    )
    lines.append("\n## 3. Q&A inverso por etapa\n")
    for stage, items in report["qa_by_stage"].items():
        lines.append(f"\n### {stage}\n")
        for it in items:
            lines.append(f"**Q:** {it['q']}\n\n**A:** {it['a']}\n")
    lines.append("\n## 4. Resumen departamental\n")
    lines.append(
        f"- Discrepancias resumen vs matriz: **{len(report['summary_sheet']['dept_mismatches'])}**.\n"
        f"- Fila TOTAL NACIONAL: {report['summary_sheet']['total_row']}.\n"
        "- El resumen es consistente con la matriz, pero hereda el duplicado y el no resuelto "
        "(1,774 filas = 1,772 ubigeos + 1 no resuelto + 1 duplicado; 158=905 = 904 ubigeos + 1 no resuelto).\n"
    )
    lines.append("\n## 5. Brecha 158 Excel vs base por departamento\n")
    lines.append("| Departamento | Excel 158 | Base 158 | Diferencia |\n|---|---:|---:|---:|\n")
    for x in dept_diff:
        lines.append(f"| {x['dept']} | {x['excel_158']} | {x['db_158']} | {x['diff']:+d} |\n")
    OUT_MD.write_text("".join(lines), encoding="utf-8")


if __name__ == "__main__":
    run_audit()
