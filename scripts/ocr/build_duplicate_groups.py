"""build_duplicate_groups.py -- construye comunidades (componentes conexos) del
grafo de posibles duplicados y genera una lista separada por '---'.

Uso:
    .venv/bin/python build_duplicate_groups.py \
        --nodes gephi_nodos.csv --edges gephi_aristas.csv --out duplicate_groups.txt
"""
from __future__ import annotations

import argparse
import csv
from collections import Counter, defaultdict
from pathlib import Path


class UnionFind:
    def __init__(self, items: list[str]):
        self.parent = {x: x for x in items}
        self.rank = {x: 0 for x in items}

    def find(self, x: str) -> str:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return
        if self.rank[ra] < self.rank[rb]:
            ra, rb = rb, ra
        self.parent[rb] = ra
        if self.rank[ra] == self.rank[rb]:
            self.rank[ra] += 1


def _read_csv(path: str | Path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def build_groups(nodes_path: str | Path, edges_path: str | Path):
    nodes = _read_csv(nodes_path)
    edges = _read_csv(edges_path)
    node_by_id = {n["Id"]: n for n in nodes}
    uf = UnionFind(list(node_by_id))
    for e in edges:
        s, t = e["Source"], e["Target"]
        if s in node_by_id and t in node_by_id:
            uf.union(s, t)

    comp_nodes: dict[str, list[str]] = defaultdict(list)
    for nid in node_by_id:
        comp_nodes[uf.find(nid)].append(nid)
    comp_edges: dict[str, list[dict]] = defaultdict(list)
    for e in edges:
        s, t = e["Source"], e["Target"]
        if s in node_by_id and t in node_by_id:
            comp_edges[uf.find(s)].append(e)

    groups = []
    for root, members in comp_nodes.items():
        if len(members) < 2:
            continue
        members = sorted(members)
        es = sorted(comp_edges.get(root, []), key=lambda e: (e["Source"], e["Target"]))
        groups.append((members, es))
    groups.sort(key=lambda g: (-len(g[0]), g[0][0]))
    return nodes, edges, node_by_id, groups


def _node_line(n: dict) -> str:
    name = n.get("nombre_completo") or n.get("Label") or n.get("Id")
    dni = n.get("dni_final") or "—"
    status = n.get("dni_status") or "—"
    event = n.get("event_id") or "—"
    theme = (n.get("tema_evento") or "").replace("\n", " ")
    if len(theme) > 70:
        theme = theme[:67] + "..."
    return (
        f"- {n['Id']} | {name} | DNI={dni} ({status}) | event={event} | "
        f"page={n.get('page','')} | conf={n.get('estado_confianza','')} | tema={theme}"
    )


def _edge_line(e: dict) -> str:
    return (
        f"- {e['Source']} -- {e['Target']} | {e.get('match_type','')} | "
        f"{e.get('scope','')} | sim={e.get('similarity','')}"
    )


def write_groups(out_path: str | Path, nodes: list[dict], edges: list[dict],
                 node_by_id: dict[str, dict], groups: list[tuple[list[str], list[dict]]]) -> dict:
    edge_types = Counter(e.get("match_type", "") for e in edges)
    edge_scopes = Counter(e.get("scope", "") for e in edges)
    isolated = len(node_by_id) - sum(len(m) for m, _ in groups)
    sizes = Counter(len(m) for m, _ in groups)
    multi_dni_groups = 0
    fuzzy_only_groups = 0
    mixed_scope_groups = 0
    for members, es in groups:
        dnis = {node_by_id[m].get("dni_final") for m in members if node_by_id[m].get("dni_final")}
        if len(dnis) > 1:
            multi_dni_groups += 1
        if es and all(e.get("match_type") == "FUZZY_NAME_DNI" for e in es):
            fuzzy_only_groups += 1
        scopes = {e.get("scope") for e in es}
        if len(scopes) > 1:
            mixed_scope_groups += 1

    lines: list[str] = []
    lines.append("=== RESUMEN DE COMUNIDADES DE DUPLICADOS ===")
    lines.append(f"Nodos totales: {len(nodes)}")
    lines.append(f"Aristas totales: {len(edges)}")
    lines.append(f"Grupos (componentes con >=2 nodos): {len(groups)}")
    lines.append(f"Nodos aislados (sin duplicados): {isolated}")
    lines.append(f"Distribución de tamaños: {dict(sorted(sizes.items()))}")
    lines.append(f"Aristas por tipo: {dict(edge_types)}")
    lines.append(f"Aristas por alcance: {dict(edge_scopes)}")
    lines.append(f"Grupos con >1 DNI distinto: {multi_dni_groups}")
    lines.append(f"Grupos solo con aristas FUZZY_NAME_DNI: {fuzzy_only_groups}")
    lines.append(f"Grupos con alcances mixtos (mismo evento + cross-event): {mixed_scope_groups}")
    lines.append("")
    lines.append("Formato: cada grupo se separa con una línea '---'.")
    lines.append("")

    for idx, (members, es) in enumerate(groups, start=1):
        types = Counter(e.get("match_type", "") for e in es)
        scopes = Counter(e.get("scope", "") for e in es)
        dnis = sorted({node_by_id[m].get("dni_final") for m in members if node_by_id[m].get("dni_final")})
        lines.append(
            f"GRUPO {idx} | nodos={len(members)} | aristas={len(es)} | "
            f"tipos={dict(types)} | alcances={dict(scopes)} | DNIs={dnis or ['—']}"
        )
        lines.append("Nodos:")
        for m in members:
            lines.append(_node_line(node_by_id[m]))
        lines.append("Relaciones:")
        for e in es:
            lines.append(_edge_line(e))
        lines.append("---")
        lines.append("")

    Path(out_path).write_text("\n".join(lines), encoding="utf-8")
    return {
        "nodes": len(nodes), "edges": len(edges), "groups": len(groups),
        "isolated": isolated, "sizes": dict(sorted(sizes.items())),
        "edge_types": dict(edge_types), "edge_scopes": dict(edge_scopes),
        "multi_dni_groups": multi_dni_groups, "fuzzy_only_groups": fuzzy_only_groups,
        "mixed_scope_groups": mixed_scope_groups,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--nodes", default="gephi_nodos.csv")
    ap.add_argument("--edges", default="gephi_aristas.csv")
    ap.add_argument("--out", default="duplicate_groups.txt")
    args = ap.parse_args()
    nodes, edges, node_by_id, groups = build_groups(args.nodes, args.edges)
    stats = write_groups(args.out, nodes, edges, node_by_id, groups)
    print(stats)
    print(f"Escrito -> {args.out}")


if __name__ == "__main__":
    main()
