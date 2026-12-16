"""export_gephi.py -- exporta salida.csv a un Excel de dos hojas (Nodos/Aristas)
para Gephi, con la unión de nombres y apellidos y los posibles duplicados.

Uso:
    .venv/bin/python export_gephi.py --csv salida.csv --out gephi_7_pota.xlsx
"""
from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


NODE_FIELDS = [
    "Id", "Label", "nombre_completo", "nombres", "apellido_paterno", "apellido_materno",
    "event_id", "tema_evento", "tema_evento_original", "fecha_evento", "lugar_evento",
    "page", "row_id", "dni_final", "dni_status", "tipo_doc", "cargo",
    "organizacion_ospa", "institucion", "ubicacion", "correo", "celular_final",
    "tiene_firma", "observacion_visual", "estado_confianza", "dni_score", "name_score",
    "num_duplicados", "posibles_duplicados", "advertencias",
]

EDGE_FIELDS = [
    "Source", "Target", "Type", "Weight", "Label", "relation", "match_type", "scope",
    "similarity", "same_event", "source_event_id", "target_event_id",
    "source_tema_evento", "target_tema_evento", "source_nombre", "target_nombre",
]


def _clean(value: str | None) -> str:
    return (value or "").strip()


def _full_name(row: dict) -> str:
    parts = [
        _clean(row.get("apellido_paterno")),
        _clean(row.get("apellido_materno")),
        _clean(row.get("nombres")),
    ]
    name = " ".join(p for p in parts if p).strip()
    return name or _clean(row.get("texto_crudo")) or _clean(row.get("row_id"))


def _event_theme(row: dict) -> tuple[str, str]:
    original = _clean(row.get("tema_evento"))
    event_id = _clean(row.get("event_id"))
    if original:
        return original, original
    return (event_id or "SIN_EVENTO"), ""


def _parse_duplicates(raw: str | None) -> list[tuple[str, str, str, float]]:
    """Parsea 'other:match_type:scope:similarity; ...'."""
    out: list[tuple[str, str, str, float]] = []
    for token in (raw or "").split(";"):
        token = token.strip()
        if not token:
            continue
        parts = token.split(":")
        if len(parts) < 4:
            continue
        other = parts[0].strip()
        match_type = parts[1].strip()
        scope = parts[2].strip()
        try:
            sim = float(parts[3].strip())
        except ValueError:
            sim = 0.0
        if other:
            out.append((other, match_type, scope, sim))
    return out


def build_tables(csv_path: str | Path) -> tuple[list[dict], list[dict]]:
    rows = list(csv.DictReader(open(csv_path, encoding="utf-8")))
    by_id = {_clean(r.get("row_id")): r for r in rows}
    nodes: list[dict] = []
    edge_acc: dict[tuple[str, str], dict] = {}

    for r in rows:
        row_id = _clean(r.get("row_id"))
        full_name = _full_name(r)
        theme, theme_original = _event_theme(r)
        dups = _parse_duplicates(r.get("posibles_duplicados"))
        nodes.append({
            "Id": row_id,
            "Label": full_name,
            "nombre_completo": full_name,
            "nombres": _clean(r.get("nombres")),
            "apellido_paterno": _clean(r.get("apellido_paterno")),
            "apellido_materno": _clean(r.get("apellido_materno")),
            "event_id": _clean(r.get("event_id")),
            "tema_evento": theme,
            "tema_evento_original": theme_original,
            "fecha_evento": _clean(r.get("fecha_evento")),
            "lugar_evento": _clean(r.get("lugar_evento")),
            "page": _clean(r.get("page")),
            "row_id": row_id,
            "dni_final": _clean(r.get("dni_final")),
            "dni_status": _clean(r.get("dni_status")),
            "tipo_doc": _clean(r.get("tipo_doc")),
            "cargo": _clean(r.get("cargo")),
            "organizacion_ospa": _clean(r.get("organizacion_ospa")),
            "institucion": _clean(r.get("institucion")),
            "ubicacion": _clean(r.get("ubicacion")),
            "correo": _clean(r.get("correo")),
            "celular_final": _clean(r.get("celular_final")),
            "tiene_firma": _clean(r.get("tiene_firma")),
            "observacion_visual": _clean(r.get("observacion_visual")),
            "estado_confianza": _clean(r.get("estado_confianza")),
            "dni_score": _clean(r.get("dni_score")),
            "name_score": _clean(r.get("name_score")),
            "num_duplicados": len(dups),
            "posibles_duplicados": _clean(r.get("posibles_duplicados")),
            "advertencias": _clean(r.get("advertencias")),
        })
        for other, match_type, scope, sim in dups:
            if other not in by_id or other == row_id:
                continue
            a, b = sorted((row_id, other))
            acc = edge_acc.setdefault((a, b), {
                "match_types": set(), "scopes": set(), "similarity": 0.0,
            })
            acc["match_types"].add(match_type)
            acc["scopes"].add(scope)
            acc["similarity"] = max(acc["similarity"], sim)

    edges: list[dict] = []
    for (a, b), acc in sorted(edge_acc.items()):
        ra, rb = by_id[a], by_id[b]
        theme_a, _ = _event_theme(ra)
        theme_b, _ = _event_theme(rb)
        match_types = "|".join(sorted(acc["match_types"]))
        scopes = "|".join(sorted(acc["scopes"]))
        sim = round(acc["similarity"], 4)
        edges.append({
            "Source": a,
            "Target": b,
            "Type": "undirected",
            "Weight": sim,
            "Label": f"{match_types} / {scopes}",
            "relation": "POSIBLE_DUPLICADO",
            "match_type": match_types,
            "scope": scopes,
            "similarity": sim,
            "same_event": "SAME_EVENT_DUPLICATE" in acc["scopes"],
            "source_event_id": _clean(ra.get("event_id")),
            "target_event_id": _clean(rb.get("event_id")),
            "source_tema_evento": theme_a,
            "target_tema_evento": theme_b,
            "source_nombre": _full_name(ra),
            "target_nombre": _full_name(rb),
        })
    return nodes, edges


def _write_sheet(ws, fields: list[str], rows: list[dict]) -> None:
    ws.append(fields)
    for row in rows:
        ws.append([row.get(f, "") for f in fields])
    header_fill = PatternFill("solid", fgColor="D9E1F2")
    for cell in ws[1]:
        cell.font = Font(bold=True)
        cell.fill = header_fill
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    for idx, field in enumerate(fields, start=1):
        max_len = len(str(field))
        for row in rows[:200]:
            max_len = max(max_len, len(str(row.get(field, ""))))
        ws.column_dimensions[get_column_letter(idx)].width = min(max_len + 2, 60)


def export(csv_path: str | Path, out_xlsx: str | Path, out_dir: str | Path | None = None) -> tuple[int, int]:
    nodes, edges = build_tables(csv_path)
    wb = Workbook()
    ws_nodes = wb.active
    ws_nodes.title = "Nodos"
    _write_sheet(ws_nodes, NODE_FIELDS, nodes)
    ws_edges = wb.create_sheet("Aristas")
    _write_sheet(ws_edges, EDGE_FIELDS, edges)
    out_xlsx = Path(out_xlsx)
    out_xlsx.parent.mkdir(parents=True, exist_ok=True)
    wb.save(out_xlsx)

    if out_dir is not None:
        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        with open(out_dir / "gephi_nodos.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=NODE_FIELDS)
            w.writeheader()
            w.writerows(nodes)
        with open(out_dir / "gephi_aristas.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=EDGE_FIELDS)
            w.writeheader()
            w.writerows(edges)
    return len(nodes), len(edges)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default="salida.csv")
    ap.add_argument("--out", default="gephi_7_pota.xlsx")
    ap.add_argument("--csv-out-dir", default=".")
    args = ap.parse_args()
    n_nodes, n_edges = export(args.csv, args.out, args.csv_out_dir)
    print(f"Nodos: {n_nodes} | Aristas: {n_edges} -> {args.out}")


if __name__ == "__main__":
    main()
