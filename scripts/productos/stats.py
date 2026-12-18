# estadisticas_oaipcs.py
import argparse
import csv
import json
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path

BASE_DIR = Path("salida_oaipcs")
FALLBACK_JSONL = Path("salida_reportes") / "extraccion_total.jsonl"

REGEX_RIESGO = re.compile(
    r"\b(?:NIVEL\s+DE\s+)?RIESGO\s*[:\-]?\s*(CR[IÍ]TICO|INMINENTE|ALTO|INTERMEDIO|MEDIO|BAJO)\b",
    re.IGNORECASE,
)
REGEX_CODIGO_CASO = re.compile(
    r"\bCS-(?:PA|MI)-(?:REG|INF|SOC)-\d+-\d+\b", re.IGNORECASE
)
REGEX_REGIONES = re.compile(
    r"\b(Amazonas|[AÁ]ncash|Apur[ií]mac|Arequipa|Ayacucho|Cajamarca|Callao|Cusco|"
    r"Huancavelica|Hu[aá]nuco|Ica|Jun[ií]n|La Libertad|Lambayeque|Lima|Loreto|"
    r"Madre de Dios|Moquegua|Pasco|Piura|Puno|San Mart[ií]n|Tacna|Tumbes|Ucayali)\b",
    re.IGNORECASE,
)

# Prefijos de entregable al inicio del nombre del archivo
PREFIX_ENTREGABLE_RX = re.compile(
    r"^(?:(?:PRIMER|SEGUNDO|TERCER|CUARTO|QUINTO|SEXTO|S[EÉ]PTIMO|OCTAVO|NOVENO|D[EÉ]CIMO|"
    r"\d+(?:ER|DO|RO|TO|VO|MO|°|º)?)\s+)?(?:ENTREGABLE|INFORME(?:\s+FINAL|\s+MENSUAL)?|PRODUCTO)"
    r"(?:\s*N[°º]?\s*\d+|\s+\d+)?\s*[-–:]?\s*",
    re.IGNORECASE,
)

# Meses al final del nombre (soporta abreviaturas/truncamientos como FEBRE, SET, AGOS, etc.)
MES_TOKEN = (
    r"(?:ENE(?:RO)?|FEB(?:R(?:ERO|E)?)?|MAR(?:ZO)?|ABR(?:IL)?|MAY(?:O)?|JUN(?:IO)?|"
    r"JUL(?:IO)?|AGO(?:S(?:TO)?)?|SEP(?:T(?:IEMBRE)?)?|SET(?:IEMBRE)?|OCT(?:UBRE)?|"
    r"NOV(?:IEMBRE)?|DIC(?:IEMBRE)?)"
)
TRAILING_MES_RX = re.compile(
    rf"\s+(?P<m1>{MES_TOKEN})(?:\s*(?:[-–/]|Y|AL|A)\s*(?P<m2>{MES_TOKEN}))?\s*$",
    re.IGNORECASE,
)
TRAILING_YEAR_RX = re.compile(r"\s+(?P<year>20\d{2})\s*$")

MES_A_NUM = {
    "ENE": 1,
    "FEB": 2,
    "MAR": 3,
    "ABR": 4,
    "MAY": 5,
    "JUN": 6,
    "JUL": 7,
    "AGO": 8,
    "SEP": 9,
    "SET": 9,
    "OCT": 10,
    "NOV": 11,
    "DIC": 12,
}
NUM_A_MES = {
    1: "ENE",
    2: "FEB",
    3: "MAR",
    4: "ABR",
    5: "MAY",
    6: "JUN",
    7: "JUL",
    8: "AGO",
    9: "SET",
    10: "OCT",
    11: "NOV",
    12: "DIC",
}

# Opcional: corrige variantes tipográficas conocidas de sectoristas
# 1. Soporta UNICO, numeración inicial y typos (ENTRAGABLE / ENTEGABLE)
PREFIX_ENTREGABLE_RX = re.compile(
    r"^(?:\d+\s*)?(?:(?:UNICO|PRIMER[OA]?|SEGUND[OA]|TERCER[OA]?|CUART[OA]|QUINT[OA]|SEXT[OA]|"
    r"S[EÉ]PTIM[OA]|OCTAV[OA]|NOVEN[OA]|D[EÉ]CIM[OA]|\d+(?:ER|DO|RO|TO|VO|MO|°|º)?)\s+)?"
    r"(?:ENT[A-Z]{3,8}BLE|INFORME(?:\s+FINAL|\s+MENSUAL)?|PRODUCTO)"
    r"(?:\s*N[°º]?\s*\d+|\s+\d+)?\s*[-–:]?\s*",
    re.IGNORECASE,
)

# 2. Diccionario de unificación de sectoristas
ALIAS_SECTORISTA = {
    "ANA ANGELES ARENAS": "ANA DE LOS ANGELES ARENAS",
    "ANGELES ARENAS": "ANA DE LOS ANGELES ARENAS",
    "ANA DE LOS ANGELE ARENAS": "ANA DE LOS ANGELES ARENAS",
    "ESTEBAN VIDAL O S": "ESTEBAN VIDAL",
    "IVAN ASCURRRA": "IVAN ASCURRA",
    "PEGGY CONTRERAS MONTES": "PEGGY CONTRERAS",
    "PEGGY CONTRERA": "PEGGY CONTRERAS",
}


def normalizar_texto(val: str) -> str:
    tabla = str.maketrans("ÁÉÍÓÚáéíóú", "AEIOUaeiou")
    return val.translate(tabla).upper().strip()


def _parsear_cadena_entregable(raw_name: str) -> tuple[str, int | None, list[int]]:
    texto = Path(raw_name).stem
    texto = re.sub(r"[_\-./]+", " ", texto)
    texto = normalizar_texto(texto)
    texto = re.sub(r"\s+", " ", texto).strip()

    # Quitar prefijo de entregable (incluso si venía precedido por un número)
    texto = PREFIX_ENTREGABLE_RX.sub("", texto).strip()

    # Extraer año al final (si existe)
    anio = None
    m_year = TRAILING_YEAR_RX.search(texto)
    if m_year:
        anio = int(m_year.group("year"))
        texto = texto[: m_year.start()].strip()

    # Extraer mes o rango de meses al final (si existe)
    meses = []
    m_mes = TRAILING_MES_RX.search(texto)
    if m_mes:
        m1 = MES_A_NUM[m_mes.group("m1")[:3]]
        if m_mes.group("m2"):
            m2 = MES_A_NUM[m_mes.group("m2")[:3]]
            if m1 <= m2:
                meses.extend(range(m1, m2 + 1))
            else:
                meses.extend([m1, m2])
        else:
            meses.append(m1)
        texto = texto[: m_mes.start()].strip()

    if anio is None:
        m_year2 = TRAILING_YEAR_RX.search(texto)
        if m_year2:
            anio = int(m_year2.group("year"))
            texto = texto[: m_year2.start()].strip()

    sectorista = re.sub(r"[^A-ZÑ\s]", "", texto).strip()
    sectorista = re.sub(r"\bO\s*S\b.*$", "", sectorista).strip()
    sectorista = re.sub(r"\s+", " ", sectorista)
    sectorista = ALIAS_SECTORISTA.get(sectorista, sectorista)

    return sectorista, anio, sorted(set(meses))


def extraer_info_entregable(pdf_name: str, folder_name: str) -> dict:
    """Intenta extraer sectorista y periodo desde el PDF; si no hay nombre válido, usa la carpeta."""
    sectorista, anio, meses = _parsear_cadena_entregable(pdf_name)
    if len(sectorista) < 4:
        sec_f, anio_f, meses_f = _parsear_cadena_entregable(Path(folder_name).name)
        if len(sec_f) >= 4:
            sectorista = sec_f
            anio = anio or anio_f
            meses = meses or meses_f

    if not sectorista:
        sectorista = "NO_IDENTIFICADO"

    # Construir tuplas (anio, mes) si hay mes detectado
    periodos_ym = [(anio or 0, m) for m in meses]

    if meses and anio:
        if len(meses) == 1:
            etiqueta_periodo = f"{NUM_A_MES[meses[0]]} {anio}"
        else:
            etiqueta_periodo = f"{NUM_A_MES[meses[0]]}-{NUM_A_MES[meses[-1]]} {anio}"
    elif meses:
        etiqueta_periodo = f"{NUM_A_MES[meses[0]]} (sin año)"
    elif anio:
        etiqueta_periodo = f"Sin mes ({anio})"
    else:
        etiqueta_periodo = "Sin mes"

    return {
        "sectorista": sectorista,
        "anio": anio,
        "meses": meses,
        "periodos_ym": periodos_ym,
        "etiqueta_periodo": etiqueta_periodo,
    }


def formatear_rango_meses(
    periodos_set: set[tuple[int, int]], sin_mes_count: int
) -> str:
    """Construye una etiqueta legible del rango de meses de un sectorista."""
    validos = sorted(p for p in periodos_set if p[1] > 0)
    if not validos:
        return f"Sin mes ({sin_mes_count} ent.)" if sin_mes_count else "Sin mes"

    def fmt(ym: tuple[int, int]) -> str:
        y, m = ym
        return f"{NUM_A_MES[m]} {y}" if y > 0 else NUM_A_MES[m]

    rango = (
        fmt(validos[0])
        if validos[0] == validos[-1]
        else f"{fmt(validos[0])} - {fmt(validos[-1])}"
    )
    if sin_mes_count > 0:
        rango += f" (+{sin_mes_count} sin mes)"
    return rango


def pasa_filtro_rango(
    periodos_ym: list[tuple[int, int]],
    desde: tuple[int, int] | None,
    hasta: tuple[int, int] | None,
    incluir_sin_mes: bool,
) -> bool:
    if desde is None and hasta is None:
        return True
    validos = [(y, m) for y, m in periodos_ym if y > 0 and m > 0]
    if not validos:
        return incluir_sin_mes
    for ym in validos:
        if desde and ym < desde:
            continue
        if hasta and ym > hasta:
            continue
        return True
    return False


def cargar_datos():
    docs = []
    if BASE_DIR.exists():
        for json_file in sorted(BASE_DIR.rglob("*.json")):
            if json_file.name in {"estadisticas_globales.json", "dedup_network.json"}:
                continue
            try:
                data = json.loads(json_file.read_text(encoding="utf-8"))
                docs.append(data)
            except Exception as e:
                print(f"[AVISO] No se pudo leer {json_file}: {e}")
    elif FALLBACK_JSONL.exists():
        agrupado = defaultdict(
            lambda: {
                "carpeta": "",
                "pdf": "",
                "paginas_utiles": 0,
                "total_paginas": 0,
                "reportes_extraidos": [],
                "tablas_declaradas": [],
            }
        )
        for line in FALLBACK_JSONL.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            rec = json.loads(line)
            key = (rec.get("carpeta", "sin_carpeta"), rec.get("pdf", "sin_pdf"))
            agrupado[key]["carpeta"] = key[0]
            agrupado[key]["pdf"] = key[1]
            agrupado[key]["reportes_extraidos"].append(
                {
                    "categoria": rec.get("modo", "bloque_reporte"),
                    "encabezado": rec.get("encabezado", ""),
                    "contenido": rec.get("contenido", ""),
                }
            )
        docs = list(agrupado.values())
    else:
        raise FileNotFoundError(
            "No se encontró la carpeta 'salida_oaipcs' ni 'salida_reportes/extraccion_total.jsonl'."
        )
    return docs


def calcular_estadisticas(
    desde: tuple[int, int] | None = None,
    hasta: tuple[int, int] | None = None,
    incluir_sin_mes: bool = False,
):
    docs = cargar_datos()

    total_pdfs = 0
    carpetas = set()
    total_paginas = 0
    paginas_utiles = 0
    total_reportes = 0
    total_tablas = 0
    total_filas_tablas = 0

    cat_counter = Counter()
    cat_palabras = defaultdict(list)

    riesgo_counter = Counter()
    region_counter = Counter()
    codigos_caso = set()

    stats_carpeta = defaultdict(
        lambda: {
            "pdfs": 0,
            "paginas_totales": 0,
            "paginas_utiles": 0,
            "reportes": 0,
            "tablas": 0,
            "filas_tablas": 0,
            "categorias": Counter(),
        }
    )

    stats_sectorista = defaultdict(
        lambda: {
            "pdfs": 0,
            "paginas_totales": 0,
            "paginas_utiles": 0,
            "reportes": 0,
            "tablas": 0,
            "filas_tablas": 0,
            "periodos_ym": set(),
            "sin_mes": 0,
            "por_periodo": Counter(),
            "categorias": Counter(),
        }
    )
    total_reportes_brutos = 0
    total_duplicados = 0

    for d in docs:
        carp = Path(d.get("carpeta", "sin_carpeta")).name
        pdf_name = d.get("pdf", "")
        meta = extraer_info_entregable(pdf_name, carp)

        if not pasa_filtro_rango(meta["periodos_ym"], desde, hasta, incluir_sin_mes):
            continue

        total_pdfs += 1
        carpetas.add(carp)

        p_tot = d.get("total_paginas", 0)
        p_uti = d.get("paginas_utiles", 0)
        reps = d.get("reportes_extraidos", [])
        tabs = d.get("tablas_declaradas", [])

        reps_unicos = [r for r in reps if not r.get("es_duplicado", False)]
        n_brutos = len(reps)
        n_unicos = len(reps_unicos)
        n_dups = n_brutos - n_unicos

        total_paginas += p_tot
        paginas_utiles += p_uti
        total_reportes_brutos += n_brutos
        total_duplicados += n_dups
        total_reportes += n_unicos
        total_tablas += len(tabs)

        # Acumular por carpeta (solo reportes únicos)
        sc = stats_carpeta[carp]
        sc["pdfs"] += 1
        sc["paginas_totales"] += p_tot
        sc["paginas_utiles"] += p_uti
        sc["reportes"] += n_unicos
        sc["tablas"] += len(tabs)

        # Acumular por sectorista (solo reportes únicos)
        sec_nombre = meta["sectorista"]
        ss = stats_sectorista[sec_nombre]
        ss["pdfs"] += 1
        ss["paginas_totales"] += p_tot
        ss["paginas_utiles"] += p_uti
        ss["reportes"] += n_unicos
        ss["tablas"] += len(tabs)
        ss["por_periodo"][meta["etiqueta_periodo"]] += n_unicos

        if meta["periodos_ym"]:
            ss["periodos_ym"].update(meta["periodos_ym"])
        else:
            ss["sin_mes"] += 1

        for r in reps_unicos:
            cat = r.get("categoria", "otro_instrumento")
            texto = r.get("contenido", "")
            encabezado = r.get("encabezado", "")
            words = len(texto.split())

            cat_counter[cat] += 1
            cat_palabras[cat].append(words)
            sc["categorias"][cat] += 1
            ss["categorias"][cat] += 1

            for m_riesgo in REGEX_RIESGO.findall(texto):
                riesgo_counter[normalizar_texto(m_riesgo)] += 1

            for m_cod in REGEX_CODIGO_CASO.findall(texto):
                codigos_caso.add(m_cod.upper())

            regiones_en_rep = {
                normalizar_texto(reg)
                for reg in REGEX_REGIONES.findall(encabezado + "\n" + texto)
            }
            for reg in regiones_en_rep:
                region_counter[reg] += 1

        for t in tabs:
            filas = t.get("filas", [])
            n_filas = max(0, len(filas) - 1)
            total_filas_tablas += n_filas
            sc["filas_tablas"] += n_filas
            ss["filas_tablas"] += n_filas

            plano_tabla = " ".join(
                str(celda) for fila in filas for celda in fila if celda
            )
            for m_cod in REGEX_CODIGO_CASO.findall(plano_tabla):
                codigos_caso.add(m_cod.upper())

    paginas_ruido = max(0, total_paginas - paginas_utiles)
    pct_ruido = (paginas_ruido / total_paginas * 100) if total_paginas else 0.0

    # --- IMPRESIÓN EN CONSOLA ---
    print("=" * 96)
    print("ESTADÍSTICAS GLOBALES DE EXTRACCIÓN - OAIPCS (REPORTES ÚNICOS DEDUPLICADOS)")
    if desde or hasta:
        d_txt = f"{desde[0]}-{desde[1]:02d}" if desde else "inicio"
        h_txt = f"{hasta[0]}-{hasta[1]:02d}" if hasta else "fin"
        print(
            f"Filtro aplicado              : {d_txt} a {h_txt} (incluir_sin_mes={incluir_sin_mes})"
        )
    print("=" * 96)
    print(f"Sectoristas identificados    : {len(stats_sectorista)}")
    print(f"Carpetas con hallazgos       : {len(carpetas)}")
    print(f"PDFs con contenido útil      : {total_pdfs}")
    if total_paginas:
        print(
            f"Páginas analizadas           : {total_paginas} "
            f"(Útiles: {paginas_utiles} | Ruido admin filtrado: {paginas_ruido} [{pct_ruido:.1f}%])"
        )
    print(
        f"Reportes únicos              : {total_reportes} "
        f"(Brutos: {total_reportes_brutos} | Duplicados omitidos: {total_duplicados})"
    )
    print(
        f"Total tablas declaradas      : {total_tablas} ({total_filas_tablas} filas de datos)"
    )
    print(f"Códigos CS-* únicos          : {len(codigos_caso)}")

    print("\n" + "-" * 96)
    print("1. DISTRIBUCIÓN POR CATEGORÍA DE REPORTE (ÚNICOS)")
    print("-" * 96)
    print(f"{'CATEGORÍA':<32} {'CANT':>6} {'%':>7} {'PROM_PAL':>10}")
    for cat, count in cat_counter.most_common():
        pct = (count / total_reportes * 100) if total_reportes else 0.0
        prom_w = statistics.mean(cat_palabras[cat])
        print(f"{cat:<32} {count:>6} {pct:>6.1f}% {prom_w:>10.0f}")

    print("\n" + "-" * 96)
    print("2. RESUMEN Y PROMEDIO MENSUAL POR SECTORISTA (ÚNICOS)")
    print("-" * 96)
    print(
        f"{'SECTORISTA':<28} {'RANGO MESES':<30} {'MES':>4} {'REP':>5} "
        f"{'REP/MES':>8} {'PAG/MES':>8} {'TAB/MES':>8}"
    )
    for sec in sorted(stats_sectorista.keys()):
        ss = stats_sectorista[sec]
        rango_str = formatear_rango_meses(ss["periodos_ym"], ss["sin_mes"])
        meses_comp = len(ss["periodos_ym"]) + ss["sin_mes"]
        denom = meses_comp if meses_comp > 0 else 1

        prom_rep = ss["reportes"] / denom
        prom_pag = ss["paginas_utiles"] / denom
        prom_tab = ss["tablas"] / denom

        print(
            f"{sec[:27]:<28} {rango_str:<30} {meses_comp:>4} {ss['reportes']:>5} "
            f"{prom_rep:>8.1f} {prom_pag:>8.1f} {prom_tab:>8.1f}"
        )

    print("\n" + "-" * 96)
    print("3. NIVELES DE RIESGO DETECTADOS EN REPORTES")
    print("-" * 96)
    for nivel, count in riesgo_counter.most_common():
        print(f"  - {nivel:<15}: {count}")

    print("\n" + "-" * 96)
    print("4. TOP 15 REGIONES MENCIONADAS (PRESENCIA POR REPORTE)")
    print("-" * 96)
    for reg, count in region_counter.most_common(15):
        print(f"  - {reg:<18}: {count} reportes")

    print("\n" + "-" * 96)
    print("5. RESUMEN POR CARPETA / EXPEDIENTE")
    print("-" * 96)
    print(f"{'CARPETA':<32} {'PDFs':>5} {'REPORTES':>9} {'TABLAS':>7}")
    for carp in sorted(stats_carpeta.keys()):
        sc = stats_carpeta[carp]
        print(
            f"{carp[:31]:<32} {sc['pdfs']:>5} "
            f"{sc['reportes']:>9} {sc['tablas']:>7}"
        )

    # 6. Lectura de red de deduplicación (si existe dedup_network.json)
    dedup_file = BASE_DIR / "dedup_network.json"
    if dedup_file.exists():
        dedup_data = json.loads(dedup_file.read_text(encoding="utf-8"))
        clusters = dedup_data.get("clusters", [])
        print("\n" + "-" * 96)
        print(f"6. CLÚSTERES DE DUPLICADOS DETECTADOS ({len(clusters)} grupos repetidos)")
        print("-" * 96)
        for c in clusters[:15]:
            copias = [
                m["pdf"] for m in c.get("members", []) if m["pdf"] != c["canonical_pdf"]
            ]
            print(
                f"  [Cluster {c['cluster_id']:02d} | {c['size']}x] {c['encabezado'][:65]}"
            )
            print(f"     -> Original : {c['canonical_pdf']}")
            print(f"     -> Repetido : {', '.join(copias)}")

    # --- EXPORTACIÓN A JSON Y CSV ---
    BASE_DIR.mkdir(parents=True, exist_ok=True)
    todas_cats = sorted(cat_counter.keys())

    resumen_json = {
        "resumen_general": {
            "sectoristas": len(stats_sectorista),
            "carpetas": len(carpetas),
            "pdfs_utiles": total_pdfs,
            "paginas_totales": total_paginas,
            "paginas_utiles": paginas_utiles,
            "paginas_ruido_filtrado": paginas_ruido,
            "porcentaje_ruido": round(pct_ruido, 2),
            "total_reportes": total_reportes,
            "total_tablas": total_tablas,
            "total_filas_tablas": total_filas_tablas,
            "codigos_caso_unicos": sorted(codigos_caso),
        },
        "por_categoria": {
            cat: {
                "cantidad": count,
                "porcentaje": round((count / total_reportes * 100), 2)
                if total_reportes
                else 0,
                "promedio_palabras": round(statistics.mean(cat_palabras[cat]), 1),
            }
            for cat, count in cat_counter.most_common()
        },
        "por_sectorista": {
            sec: {
                "rango_meses": formatear_rango_meses(ss["periodos_ym"], ss["sin_mes"]),
                "meses_detectados": [
                    f"{y}-{m:02d}" for y, m in sorted(ss["periodos_ym"]) if y > 0
                ],
                "entregables_sin_mes": ss["sin_mes"],
                "meses_computables": (mc := len(ss["periodos_ym"]) + ss["sin_mes"]),
                "entregables": ss["pdfs"],
                "paginas_totales": ss["paginas_totales"],
                "paginas_utiles": ss["paginas_utiles"],
                "total_reportes": ss["reportes"],
                "total_tablas": ss["tablas"],
                "filas_tablas": ss["filas_tablas"],
                "promedio_mensual": {
                    "entregables_por_mes": round(ss["pdfs"] / max(1, mc), 2),
                    "paginas_utiles_por_mes": round(ss["paginas_utiles"] / max(1, mc), 1),
                    "reportes_por_mes": round(ss["reportes"] / max(1, mc), 1),
                    "tablas_por_mes": round(ss["tablas"] / max(1, mc), 1),
                },
                "reportes_por_periodo": dict(ss["por_periodo"]),
                "desglose_categorias": dict(ss["categorias"]),
            }
            for sec, ss in sorted(stats_sectorista.items())
        },
        "niveles_riesgo": dict(riesgo_counter.most_common()),
        "regiones": dict(region_counter.most_common()),
        "por_carpeta": {
            carp: {
                "pdfs": sc["pdfs"],
                "paginas_totales": sc["paginas_totales"],
                "paginas_utiles": sc["paginas_utiles"],
                "reportes": sc["reportes"],
                "tablas": sc["tablas"],
                "filas_tablas": sc["filas_tablas"],
                "desglose_categorias": dict(sc["categorias"]),
            }
            for carp, sc in sorted(stats_carpeta.items())
        },
    }

    out_json = BASE_DIR / "estadisticas_globales.json"
    out_json.write_text(
        json.dumps(resumen_json, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    out_csv_sec = BASE_DIR / "estadisticas_por_sectorista.csv"
    with out_csv_sec.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "sectorista",
                "rango_meses",
                "meses_detectados",
                "entregables_sin_mes",
                "meses_computables",
                "entregables",
                "paginas_totales",
                "paginas_utiles",
                "total_reportes",
                "total_tablas",
                "filas_tablas",
                "prom_reportes_mes",
                "prom_paginas_mes",
                "prom_tablas_mes",
            ]
            + todas_cats
        )
        for sec, ss in sorted(stats_sectorista.items()):
            meses_str = "; ".join(
                f"{y}-{m:02d}" for y, m in sorted(ss["periodos_ym"]) if y > 0
            )
            mc = len(ss["periodos_ym"]) + ss["sin_mes"]
            denom = max(1, mc)
            writer.writerow(
                [
                    sec,
                    formatear_rango_meses(ss["periodos_ym"], ss["sin_mes"]),
                    meses_str,
                    ss["sin_mes"],
                    mc,
                    ss["pdfs"],
                    ss["paginas_totales"],
                    ss["paginas_utiles"],
                    ss["reportes"],
                    ss["tablas"],
                    ss["filas_tablas"],
                    round(ss["reportes"] / denom, 1),
                    round(ss["paginas_utiles"] / denom, 1),
                    round(ss["tablas"] / denom, 1),
                ]
                + [ss["categorias"].get(c, 0) for c in todas_cats]
            )

    out_csv_carp = BASE_DIR / "estadisticas_por_carpeta.csv"
    with out_csv_carp.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "carpeta",
                "pdfs",
                "paginas_totales",
                "paginas_utiles",
                "total_reportes",
                "total_tablas",
                "filas_tablas",
            ]
            + todas_cats
        )
        for carp, sc in sorted(stats_carpeta.items()):
            writer.writerow(
                [
                    carp,
                    sc["pdfs"],
                    sc["paginas_totales"],
                    sc["paginas_utiles"],
                    sc["reportes"],
                    sc["tablas"],
                    sc["filas_tablas"],
                ]
                + [sc["categorias"].get(c, 0) for c in todas_cats]
            )

    print("=" * 84)
    print(f"[OK] JSON guardado en       : {out_json}")
    print(f"[OK] CSV sectoristas en     : {out_csv_sec}")
    print(f"[OK] CSV carpetas en        : {out_csv_carp}")


def parse_ym(val: str) -> tuple[int, int]:
    m = re.match(r"^(20\d{2})-(0[1-9]|1[0-2])$", val.strip())
    if not m:
        raise argparse.ArgumentTypeError("Usa formato YYYY-MM (ej. 2026-02).")
    return int(m.group(1)), int(m.group(2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Estadísticas OAIPCS por categoría y sectorista."
    )
    parser.add_argument(
        "--desde", type=parse_ym, default=None, help="Mes inicial YYYY-MM (ej. 2026-01)"
    )
    parser.add_argument(
        "--hasta", type=parse_ym, default=None, help="Mes final YYYY-MM (ej. 2026-04)"
    )
    parser.add_argument(
        "--incluir-sin-mes",
        action="store_true",
        help="Mantener entregables sin mes al filtrar con --desde / --hasta",
    )
    args = parser.parse_args()
    calcular_estadisticas(
        desde=args.desde, hasta=args.hasta, incluir_sin_mes=args.incluir_sin_mes
    )
