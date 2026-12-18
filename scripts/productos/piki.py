# piki.py - Extracción OAIPCS + Deduplicación por Red de Similitud
import argparse
import csv
import json
import re
import subprocess
import sys
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path

import fitz  # PyMuPDF

# 1. Filtro de páginas administrativas (O/S, TDR, RHE, SUNAT)
NOISE_RX = re.compile(
    r"ORDEN DE SERVICIO N°|TERMINOS DE REFERENCIA PARA LA CONTRATACIÓN|"
    r"Total por honorarios:|Suspensiones de 4ta|SUNAT - Consulta RUC|"
    r"CLÁUSULA DE CUMPLIMIENTO DE LA LEY",
    re.IGNORECASE,
)

# 2. Clasificador taxonómico de reportes OAIPCS
TAXONOMY = [
    ("alerta_temprana", re.compile(r"(?:REPORTE DE )?ALERTA TEMPRANA|RAT\b", re.I)),
    ("clima_social", re.compile(r"(?:REPORTE DE )?CLIMA SOCIAL", re.I)),
    (
        "reporte_seguimiento",
        re.compile(r"REPORTE DE SEGUIMIENTO|SEGUIMIENTO DE MANIFESTACI[OÓ]N", re.I),
    ),
    (
        "reporte_rapido_intervencion",
        re.compile(
            r"REPORTE R[AÁ]PIDO|REPORTE DE INTERVENCI[OÓ]N|RELATOR[IÍ]A|"
            r"ACTA DE REUNI[OÓ]N|REUNI[OÓ]N DE (?:DI[AÁ]LOGO|TRABAJO|COORDINACI[OÓ]N)",
            re.I,
        ),
    ),
    ("ayuda_memoria", re.compile(r"AYUDA MEMORIA(?:\s+DETALLADA)?", re.I)),
    (
        "analisis_caso_percepciones",
        re.compile(r"AN[AÁ]LISIS DE CASO|ESTUDIO DE PERCEPCIONES", re.I),
    ),
    (
        "plan_accion_argumentario",
        re.compile(
            r"PLAN DE ACCI[OÓ]N(?:\s+R[AÁ]PIDA)?|ARGUMENTARIO DE GESTI[OÓ]N SOCIAL",
            re.I,
        ),
    ),
    (
        "matriz_o_ficha_caso",
        re.compile(
            r"MATRIZ DE CASOS URGENTES|REPORTE REGIONAL DE CONFLICTIVIDAD|"
            r"REPORTE EJECUTIVO SECTORIAL|CASO\s+\d+\s*-\s*[A-ZÁÉÍÓÚÑ]+:|"
            r"CS-(?:PA|MI)-(?:REG|INF|SOC)-\d+-\d+",
            re.I,
        ),
    ),
]

# 3. Patrón de inicio de bloque de reporte (soporta prefijos con emojis y numeración)
BLOCK_START_RX = re.compile(
    r"(?m)^[^\w\n]{0,5}("
    r"(?:REPORTE DE )?ALERTA TEMPRANA[^\n]{0,100}|"
    r"(?:REPORTE DE )?CLIMA SOCIAL[^\n]{0,100}|"
    r"REPORTE DE SEGUIMIENTO[^\n]{0,100}|"
    r"REPORTE R[AÁ]PIDO[^\n]{0,100}|"
    r"REPORTE DE INTERVENCI[OÓ]N[^\n]{0,100}|"
    r"(?:RELATOR[IÍ]A|ACTA DE REUNI[OÓ]N|REUNI[OÓ]N DE (?:DI[AÁ]LOGO|TRABAJO))[^\n]{0,100}|"
    r"AYUDA MEMORIA(?:\s+DETALLADA)?[^\n]{0,100}|"
    r"AN[AÁ]LISIS DE CASO[^\n]{0,100}|"
    r"ESTUDIO DE PERCEPCIONES[^\n]{0,100}|"
    r"PLAN DE ACCI[OÓ]N(?:\s+R[AÁ]PIDA)?[^\n]{0,100}|"
    r"CASO\s+\d+\s*-\s*[A-ZÁÉÍÓÚÑ]+:[^\n]{0,100}"
    r")$",
    re.IGNORECASE,
)

PAG_TAG_RX = re.compile(r"\[\[PAG_\d+\]\]")
METADATA_JSONS = {"estadisticas_globales.json", "dedup_network.json"}

# Sólo se llama a `page.find_tables()` en páginas que pueden contener una
# tabla de reportes; en PDFs de 100+ páginas esto ahorra decenas de segundos.
TABLE_PAGE_RX = re.compile(
    r"T[ií]tulo\s+de\s+Reporte|Tipo\s+de\s+reporte",
    re.IGNORECASE,
)


def _pagina_candidata_tabla(text: str) -> bool:
    t = (text or "").lower()
    if "resumen ejecutivo" in t and "contenido" in t and "conclusiones" in t:
        return True
    return bool(TABLE_PAGE_RX.search(text or ""))


def classify(header: str) -> str:
    for label, rx in TAXONOMY:
        if rx.search(header):
            return label
    return "otro_instrumento"


def _sin_acentos(texto: str) -> str:
    import unicodedata

    normalizado = unicodedata.normalize("NFKD", texto or "")
    return "".join(c for c in normalizado if not unicodedata.combining(c))


# Glifos que PyMuPDF decodifica mal en fuentes simbólicas/emoji (Hangul, CJK,
# área privada). No son contenido del reporte: se eliminan para no contaminar
# títulos ni secciones.
_GLIFOS_RAROS_RX = re.compile(
    r"[\u1100-\u11FF\u3000-\u303F\u3130-\u318F\u4E00-\u9FFF\uAC00-\uD7AF"
    r"\uF900-\uFAFF\uE000-\uF8FF]"
)


def _sanitizar_texto(texto: str) -> str:
    """Elimina surrogates y glifos mal decodificados por PyMuPDF."""
    limpio = (texto or "").encode("utf-8", "ignore").decode("utf-8")
    return _GLIFOS_RAROS_RX.sub("", limpio)


def _sanitizar_estructura(obj):
    if isinstance(obj, str):
        return _sanitizar_texto(obj)
    if isinstance(obj, list):
        return [_sanitizar_estructura(x) for x in obj]
    if isinstance(obj, dict):
        return {
            _sanitizar_estructura(k): _sanitizar_estructura(v)
            for k, v in obj.items()
        }
    return obj


def _texto_paginas(pdf_path: Path, doc) -> list[str]:
    """Texto por página con pdftotext (mejor codificación que PyMuPDF).

    Si pdftotext no está disponible o devuelve un número de páginas distinto,
    se cae a `page.get_text("text")`.
    """
    try:
        resultado = subprocess.run(
            ["pdftotext", str(pdf_path), "-"],
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        if resultado.returncode == 0 and resultado.stdout:
            paginas = resultado.stdout.split("\f")
            if len(paginas) >= len(doc):
                return [_sanitizar_texto(p) for p in paginas[: len(doc)]]
    except Exception:
        pass
    return [_sanitizar_texto(page.get_text("text")) for page in doc]


def _limpiar_celda(valor) -> str:
    texto = _sanitizar_texto(str(valor or "")).replace("\r\n", "\n").replace("\r", "\n")
    lineas = [re.sub(r"[ \t]+", " ", l).strip() for l in texto.split("\n")]
    return "\n".join(l for l in lineas if l).strip()


def _compactar(texto: str) -> str:
    return re.sub(r"\s+", " ", texto or "").strip()


def _clasificar_tabla(tipo: str, titulo: str) -> str:
    compacto = re.sub(r"\s+", "", _sin_acentos(tipo)).upper()
    if "ALERTA" in compacto and "TEMPRANA" in compacto:
        return "alerta_temprana"
    if "CLIMA" in compacto and "SOCIAL" in compacto:
        return "clima_social"
    if "SEGUIMIENTO" in compacto:
        return "reporte_seguimiento"
    if "RAPIDO" in compacto or "INTERVENCION" in compacto:
        return "reporte_rapido_intervencion"
    return classify(f"{tipo} {titulo}")


def _encabezado_tabla(titulo_celda: str) -> str:
    texto = _compactar(titulo_celda)
    if not texto:
        return ""
    corte = re.split(
        r"\s*(?:📅|🌍|🌎|Fecha\s*(?:de\s+emisi[oó]n)?\s*:|Ámbito\s*:|Ambito\s*:)",
        texto,
        maxsplit=1,
        flags=re.IGNORECASE,
    )[0]
    return (corte or texto).strip()[:300]


def extraer_reportes_de_tablas(
    page_tables: list[tuple[int, list]], folder_name: str, pdf_path: Path
) -> list[dict]:
    """Reconstruye reportes completos desde tablas de anexos.

    Las tablas de anexos tienen columnas Tipo / Fecha / Región / Título /
    Resumen ejecutivo / Contenido / Conclusiones y recomendaciones. Una fila
    puede continuar en la página siguiente con las primeras columnas vacías;
    se fusiona con el reporte anterior.
    """
    reportes: list[dict] = []
    actual: dict | None = None

    def cerrar_actual() -> None:
        nonlocal actual
        if actual is None:
            return
        celdas = actual["celdas"]
        tipo = _compactar(celdas.get("tipo", ""))
        fecha = _compactar(celdas.get("fecha", ""))
        region = _compactar(celdas.get("region", ""))
        titulo_celda = celdas.get("titulo", "")
        resumen = celdas.get("resumen", "")
        contenido = celdas.get("contenido", "")
        conclusiones = celdas.get("conclusiones", "")

        partes = [titulo_celda]
        if fecha and "fecha" not in _sin_acentos(titulo_celda).lower():
            partes.append(f"Fecha: {fecha}")
        if region and "ambito" not in _sin_acentos(titulo_celda).lower():
            partes.append(f"Ámbito: {region}")
        partes.extend([resumen, contenido, conclusiones])
        cuerpo = _sanitizar_texto(
            "\n\n".join(p for p in partes if p and p.strip()).strip()
        )
        if not cuerpo:
            actual = None
            return

        encabezado = _sanitizar_texto(
            _encabezado_tabla(titulo_celda) or _compactar(titulo_celda)[:200]
        )
        reportes.append(
            {
                "carpeta": folder_name,
                "archivo_pdf": pdf_path.name,
                "categoria": _clasificar_tabla(tipo, titulo_celda),
                "encabezado": encabezado,
                "contenido": cuerpo,
                "origen_extraccion": "tabla",
                "pagina_inicio": actual["pagina_inicio"],
                "pagina_fin": actual["pagina_fin"],
                "tabla_idx": actual["tabla_idx"],
            }
        )
        actual = None

    for pno, tables in page_tables:
        for t_idx, tab in enumerate(tables):
            rows = tab.extract()
            if not rows:
                continue
            header = [_compactar(_sin_acentos(str(c or ""))).lower() for c in rows[0]]
            header_flat = " ".join(header)
            if not (
                "resumen ejecutivo" in header_flat
                and "contenido" in header_flat
                and "conclusiones" in header_flat
            ):
                continue

            def indice(*claves: str) -> int | None:
                for i, celda in enumerate(header):
                    if any(clave in celda for clave in claves):
                        return i
                return None

            idx_tipo = indice("tipo")
            idx_fecha = indice("fecha")
            idx_region = indice("regi")
            idx_titulo = indice("título", "titulo")
            idx_resumen = indice("resumen")
            idx_contenido = indice("contenido")
            idx_conclusiones = indice("conclusiones")
            if None in (
                idx_tipo,
                idx_fecha,
                idx_region,
                idx_titulo,
                idx_resumen,
                idx_contenido,
                idx_conclusiones,
            ):
                continue

            for row in rows[1:]:
                celdas = {
                    "tipo": _limpiar_celda(row[idx_tipo]),
                    "fecha": _limpiar_celda(row[idx_fecha]),
                    "region": _limpiar_celda(row[idx_region]),
                    "titulo": _limpiar_celda(row[idx_titulo]),
                    "resumen": _limpiar_celda(row[idx_resumen]),
                    "contenido": _limpiar_celda(row[idx_contenido]),
                    "conclusiones": _limpiar_celda(row[idx_conclusiones]),
                }
                if not any(celdas.values()):
                    continue
                if "tipo" in celdas["tipo"].lower() and "título" in celdas["titulo"].lower():
                    continue

                es_continuacion = (
                    not celdas["tipo"]
                    and not celdas["fecha"]
                    and not celdas["region"]
                    and any(
                        celdas[k]
                        for k in ("titulo", "resumen", "contenido", "conclusiones")
                    )
                )
                if es_continuacion:
                    if actual is None:
                        # Fila huérfana de continuación (p. ej. cabecera de
                        # «Conclusiones y recomendaciones» sin reporte previo).
                        continue
                    for clave, valor in celdas.items():
                        if valor:
                            previo = actual["celdas"].get(clave, "")
                            actual["celdas"][clave] = (
                                f"{previo}\n{valor}" if previo else valor
                            )
                    actual["pagina_fin"] = pno
                    continue

                cerrar_actual()
                actual = {
                    "celdas": celdas,
                    "pagina_inicio": pno,
                    "pagina_fin": pno,
                    "tabla_idx": t_idx,
                }

    cerrar_actual()
    return reportes


def extraer_reportes_de_tabla_tipos(
    page_tables: list[tuple[int, list]], folder_name: str, pdf_path: Path
) -> list[dict]:
    """Extrae las filas de «Reporte alertas y monitoreos desarrollados».

    Estas tablas traen Región / Fecha de Emisión / Caso / Título de Reporte /
    Tipo de reporte. El tipo es la señal fiable para separar alertas tempranas
    de reportes rápidos, clima social, etc. Cada fila se convierte en un
    reporte-resumen con el tipo ya clasificado.
    """
    reportes: list[dict] = []
    for pno, tables in page_tables:
        for t_idx, tab in enumerate(tables):
            rows = tab.extract()
            if not rows:
                continue
            header = [_compactar(_sin_acentos(str(c or ""))).lower() for c in rows[0]]
            header_flat = " ".join(header)
            if "tipo de reporte" not in header_flat or "titulo de reporte" not in header_flat:
                continue

            def indice(*claves: str) -> int | None:
                for i, celda in enumerate(header):
                    if any(clave in celda for clave in claves):
                        return i
                return None

            idx_region = indice("regi")
            idx_fecha = indice("fecha")
            idx_caso = indice("caso")
            idx_titulo = indice("título", "titulo")
            idx_tipo = indice("tipo de reporte")
            if None in (idx_region, idx_fecha, idx_caso, idx_titulo, idx_tipo):
                continue

            for row in rows[1:]:
                celdas = {
                    "region": _limpiar_celda(row[idx_region]),
                    "fecha": _limpiar_celda(row[idx_fecha]),
                    "caso": _limpiar_celda(row[idx_caso]),
                    "titulo": _limpiar_celda(row[idx_titulo]),
                    "tipo": _limpiar_celda(row[idx_tipo]),
                }
                if not any(celdas.values()):
                    continue
                if "tipo de reporte" in celdas["tipo"].lower():
                    continue
                if not celdas["titulo"]:
                    continue
                tipo_norm = _compactar(celdas["tipo"])
                titulo_norm = _compactar(celdas["titulo"])
                partes = [
                    tipo_norm,
                    _compactar(celdas["region"]),
                    _compactar(celdas["fecha"]),
                    _compactar(celdas["caso"]),
                    titulo_norm,
                ]
                cuerpo = _sanitizar_texto("\n".join(p for p in partes if p).strip())
                if not cuerpo:
                    continue
                reportes.append(
                    {
                        "carpeta": folder_name,
                        "archivo_pdf": pdf_path.name,
                        "categoria": _clasificar_tabla(tipo_norm, titulo_norm),
                        "encabezado": _sanitizar_texto(titulo_norm[:300]),
                        "contenido": cuerpo,
                        "origen_extraccion": "tabla",
                        "tipo_reporte": tipo_norm,
                        "pagina_inicio": pno,
                        "pagina_fin": pno,
                        "tabla_idx": t_idx,
                    }
                )
    return reportes


def process_pdf(folder_name: str, pdf_file: str, out_base: Path = Path("salida_oaipcs")) -> None:
    pdf_path = Path(pdf_file)
    doc = fitz.open(pdf_path)

    clean_pages = []
    extracted_tables = []
    page_tables: list[tuple[int, list]] = []
    page_texts = _texto_paginas(pdf_path, doc)

    for idx, text in enumerate(page_texts, start=1):
        if not text.strip() or NOISE_RX.search(text):
            continue
        clean_pages.append((idx, text))

        # Extracción nativa de tablas con PyMuPDF, sólo en páginas candidatas.
        if not _pagina_candidata_tabla(text):
            continue
        page = doc[idx - 1]
        tables = page.find_tables().tables
        page_tables.append((idx, tables))
        for t_idx, tab in enumerate(tables):
            rows = tab.extract()
            if not rows:
                continue
            flat_header = " ".join(str(c or "") for c in rows[0])
            if re.search(
                r"T[ií]tulo de Reporte|Tipo de reporte|Código de Caso|Nivel de Riesgo|Compromiso|Hito",
                flat_header,
                re.I,
            ):
                extracted_tables.append(
                    {
                        "pagina": idx,
                        "tabla_idx": t_idx,
                        "filas": rows,
                    }
                )

    full_text = "\n\n".join(f"[[PAG_{p}]]\n{t}" for p, t in clean_pages)
    matches = list(BLOCK_START_RX.finditer(full_text))

    reports = []
    for i, m in enumerate(matches):
        start = m.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(full_text)
        header = _sanitizar_texto(m.group(1).strip())
        body = _sanitizar_texto(full_text[start:end].strip())
        pagina_match = re.search(r"\[\[PAG_(\d+)\]\]", body)
        reports.append(
            {
                "carpeta": folder_name,
                "archivo_pdf": pdf_path.name,
                "categoria": classify(header),
                "encabezado": header,
                "contenido": body,
                "origen_extraccion": "texto",
                "pagina_inicio": int(pagina_match.group(1)) if pagina_match else None,
            }
        )

    # Las tablas de anexos traen el reporte completo aunque el texto del PDF
    # quede desordenado; se añaden como reportes y la deduplicación decide.
    reports.extend(extraer_reportes_de_tablas(page_tables, folder_name, pdf_path))
    # Tablas de «Reporte alertas y monitoreos desarrollados»: cada fila trae
    # su Tipo de reporte, lo que evita confundir reportes rápidos con alertas.
    reports.extend(extraer_reportes_de_tabla_tipos(page_tables, folder_name, pdf_path))

    out_dir = out_base / Path(folder_name).name
    out_dir.mkdir(parents=True, exist_ok=True)

    if reports or extracted_tables:
        payload = {
            "carpeta": folder_name,
            "pdf": pdf_path.name,
            "paginas_utiles": len(clean_pages),
            "total_paginas": len(doc),
            "reportes_extraidos": reports,
            "tablas_declaradas": extracted_tables,
        }
        out_json = out_dir / f"{pdf_path.stem}.json"
        out_json.write_text(
            json.dumps(_sanitizar_estructura(payload), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    print(
        f"[{folder_name}] {pdf_path.name}: {len(clean_pages)}/{len(doc)} págs útiles | "
        f"{len(reports)} reportes | {len(extracted_tables)} tablas"
    )


def normalize_for_dedup(text: str) -> str:
    """Elimina marcas [[PAG_X]] y colapsa espacios para evitar falsos negativos por paginación."""
    cleaned = PAG_TAG_RX.sub(" ", text)
    return re.sub(r"\s+", " ", cleaned).strip().lower()


def fast_similarity(node_a: dict, node_b: dict, sim_threshold: float) -> float:
    """Calcula similitud secuencial usando cotas rápidas antes de ejecutar el diff completo."""
    sh_a, sh_b = node_a["shingles"], node_b["shingles"]
    if not sh_a or not sh_b:
        return 0.0

    # Filtro lineal O(N) por solapamiento de trigramas de palabras
    overlap = len(sh_a & sh_b)
    dice_shingles = (2.0 * overlap) / (len(sh_a) + len(sh_b))
    if dice_shingles < max(0.0, sim_threshold - 0.15):
        return 0.0

    # Comparación a nivel de palabras (evita el cuello de botella O(L1*L2) por carácter)
    sm = SequenceMatcher(None, node_a["words"], node_b["words"], autojunk=False)
    if sm.quick_ratio() < sim_threshold:
        return 0.0
    return sm.ratio()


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


def run_dedup(
    out_base: Path = Path("salida_oaipcs"),
    len_ratio_threshold: float = 0.85,
    sim_threshold: float = 0.88,
) -> None:
    """Construye la matriz/red de similitud acotada por longitud y marca duplicados en los JSON."""
    if not out_base.exists():
        print(f"[AVISO] No existe '{out_base}' para deduplicar.")
        return

    json_files = sorted(
        p for p in out_base.rglob("*.json") if p.name not in METADATA_JSONS
    )

    loaded_docs = {}
    nodes = []
    for jf in json_files:
        data = json.loads(jf.read_text(encoding="utf-8"))
        loaded_docs[jf] = data
        for idx, rep in enumerate(data.get("reportes_extraidos", [])):
            norm_text = normalize_for_dedup(rep.get("contenido", ""))
            words = norm_text.split()
            shingles = set(zip(words, words[1:], words[2:])) if len(words) >= 3 else set(words)
            nodes.append(
                {
                    "node_id": len(nodes),
                    "file_path": jf,
                    "rep_idx": idx,
                    "carpeta": rep.get("carpeta", ""),
                    "pdf": rep.get("archivo_pdf", ""),
                    "categoria": rep.get("categoria", ""),
                    "encabezado": rep.get("encabezado", ""),
                    "norm_text": norm_text,
                    "norm_len": len(norm_text),
                    "words": words,
                    "shingles": shingles,
                }
            )

    n = len(nodes)
    if n == 0:
        print("[DEDUP] No se encontraron reportes para analizar.")
        return

    sorted_indices = sorted(range(n), key=lambda i: nodes[i]["norm_len"])
    uf = UnionFind(n)
    edges = []

    for pos_a in range(n):
        i = sorted_indices[pos_a]
        len_i = nodes[i]["norm_len"]
        if len_i == 0:
            continue

        max_allowed_len = len_i / len_ratio_threshold

        for pos_b in range(pos_a + 1, n):
            j = sorted_indices[pos_b]
            len_j = nodes[j]["norm_len"]

            if len_j > max_allowed_len:
                break
            
            len_ratio = len_i / len_j
            sim = fast_similarity(nodes[i], nodes[j], sim_threshold)

            if sim >= sim_threshold:
                uf.union(i, j)
                edges.append(
                    {
                        "source": i,
                        "target": j,
                        "similarity": round(sim, 4),
                        "length_ratio": round(len_ratio, 4),
                        "source_pdf": nodes[i]["pdf"],
                        "target_pdf": nodes[j]["pdf"],
                        "source_header": nodes[i]["encabezado"][:90],
                        "target_header": nodes[j]["encabezado"][:90],
                    }
                )

    clusters = defaultdict(list)
    for i in range(n):
        clusters[uf.find(i)].append(i)

    cluster_assignments = {}
    duplicate_clusters = []

    for cid, member_ids in enumerate(sorted(clusters.values(), key=min)):
        canonical_id = max(member_ids, key=lambda idx: (nodes[idx]["norm_len"], -idx))
        for mid in member_ids:
            is_dup = mid != canonical_id
            cluster_assignments[mid] = {
                "cluster_id": cid,
                "es_duplicado": is_dup,
                "duplicado_de_pdf": nodes[canonical_id]["pdf"] if is_dup else None,
            }

        if len(member_ids) > 1:
            duplicate_clusters.append(
                {
                    "cluster_id": cid,
                    "size": len(member_ids),
                    "canonical_node_id": canonical_id,
                    "canonical_pdf": nodes[canonical_id]["pdf"],
                    "encabezado": nodes[canonical_id]["encabezado"],
                    "members": [
                        {
                            "node_id": m,
                            "pdf": nodes[m]["pdf"],
                            "carpeta": nodes[m]["carpeta"],
                            "norm_len": nodes[m]["norm_len"],
                        }
                        for m in member_ids
                    ],
                }
            )

    # Actualizar cada JSON con banderas de deduplicación
    for node in nodes:
        meta = cluster_assignments[node["node_id"]]
        rep_dict = loaded_docs[node["file_path"]]["reportes_extraidos"][node["rep_idx"]]
        rep_dict["cluster_id"] = meta["cluster_id"]
        rep_dict["es_duplicado"] = meta["es_duplicado"]
        if meta["duplicado_de_pdf"]:
            rep_dict["duplicado_de_pdf"] = meta["duplicado_de_pdf"]
        else:
            rep_dict.pop("duplicado_de_pdf", None)

    for jf, data in loaded_docs.items():
        reps = data.get("reportes_extraidos", [])
        data["reportes_unicos"] = sum(1 for r in reps if not r.get("es_duplicado", False))
        data["reportes_duplicados"] = sum(1 for r in reps if r.get("es_duplicado", False))
        jf.write_text(
            json.dumps(_sanitizar_estructura(data), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    # Exportar red de similitud (JSON + CSV)
    network_out = out_base / "dedup_network.json"
    network_payload = {
        "params": {
            "len_ratio_threshold": len_ratio_threshold,
            "sim_threshold": sim_threshold,
        },
        "summary": {
            "total_reports": n,
            "unique_reports": len(clusters),
            "duplicate_reports": n - len(clusters),
            "duplicate_clusters": len(duplicate_clusters),
            "network_edges": len(edges),
        },
        "clusters": duplicate_clusters,
        "edges": edges,
    }
    network_out.write_text(
        json.dumps(_sanitizar_estructura(network_payload), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    edges_csv = out_base / "dedup_edges.csv"
    with edges_csv.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "source", "target", "similarity", "length_ratio",
                "source_pdf", "target_pdf", "source_header", "target_header",
            ],
        )
        writer.writeheader()
        writer.writerows(edges)

    print("-" * 72)
    print(f"[DEDUP] Reportes analizados : {n}")
    print(f"[DEDUP] Reportes únicos     : {len(clusters)}")
    print(f"[DEDUP] Duplicados marcados : {n - len(clusters)} ({len(duplicate_clusters)} clústeres)")
    print(f"[DEDUP] Aristas de red      : {len(edges)}")
    print(f"[OK] Red guardada en        : {network_out}")
    print(f"[OK] Aristas CSV en         : {edges_csv}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extrae reportes OAIPCS desde PDFs y deduplica mediante red de similitud."
    )
    parser.add_argument(
        "targets",
        nargs="*",
        help="Uso: <carpeta_pdfs> (lote) o <nombre_carpeta> <ruta_pdf> (archivo individual)",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("salida_oaipcs"),
        help="Carpeta raíz de salida JSON/CSV (default: salida_oaipcs)",
    )
    parser.add_argument(
        "--len-ratio",
        type=float,
        default=0.85,
        help="Ratio mínimo de longitud entre pares candidatos (default: 0.85)",
    )
    parser.add_argument(
        "--sim",
        type=float,
        default=0.88,
        help="Umbral mínimo de similitud textual para enlazar nodos (default: 0.88)",
    )
    parser.add_argument(
        "--dedup-only",
        action="store_true",
        help="Ejecuta solo la deduplicación sobre los JSON ya extraídos",
    )
    parser.add_argument(
        "--no-dedup",
        action="store_true",
        help="Omite el paso de deduplicación al finalizar la extracción",
    )
    args = parser.parse_args()

    if args.dedup_only:
        run_dedup(args.out_dir, args.len_ratio, args.sim)
        return

    if len(args.targets) == 1:
        root_dir = Path(args.targets[0])
        if not root_dir.is_dir():
            parser.error(f"La ruta '{root_dir}' no es una carpeta válida.")
        pdfs = sorted(root_dir.rglob("*.pdf"))
        if not pdfs:
            print(f"No se encontraron archivos PDF en '{root_dir}'.")
            return
        for pdf in pdfs:
            process_pdf(pdf.parent.name, str(pdf), out_base=args.out_dir)

    elif len(args.targets) == 2:
        folder_name, pdf_file = args.targets
        process_pdf(folder_name, pdf_file, out_base=args.out_dir)

    else:
        parser.error(
            "Indica <carpeta_raiz_pdfs>, <carpeta> <archivo.pdf>, o usa --dedup-only."
        )

    if not args.no_dedup:
        run_dedup(args.out_dir, args.len_ratio, args.sim)


if __name__ == "__main__":
    main()