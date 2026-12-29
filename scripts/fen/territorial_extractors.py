# territorial_extractors.py
import hashlib
import io
import logging
import os
import re
import time
import unicodedata
from typing import Optional

import httpx
import pdfplumber
from bs4 import BeautifulSoup

from config import HTTP_HEADERS, RAW_DIR
from models import DistritoEmergencia, NormaEmergencia, RawNormDocument
from toponym_matcher import clave

logger = logging.getLogger(__name__)

HEADER_TOKENS = {"departamento", "departamentos", "provincia", "provincias", "distrito", "distritos", "n°", "nº", "n.°", "item", "nro"}
SUMMARY_COL_TOKENS = {"n° de distritos", "nº de distritos", "total", "cantidad"}

PERU_DEPARTMENTS = {
    "AMAZONAS", "ANCASH", "APURIMAC", "AREQUIPA", "AYACUCHO", "CAJAMARCA", "CALLAO",
    "CUSCO", "HUANCAVELICA", "HUANUCO", "ICA", "JUNIN", "LA LIBERTAD", "LAMBAYEQUE",
    "LIMA", "LORETO", "MADRE DE DIOS", "MOQUEGUA", "PASCO", "PIURA", "PUNO",
    "SAN MARTIN", "TACNA", "TUMBES", "UCAYALI",
}


def _ascii_upper(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", norm).strip().upper()


def clean_geo_name(raw: Optional[str]) -> str:
    """Limpia saltos de línea, guiones de corte silábico y notas al pie sin alterar el nombre real."""
    if not raw:
        return ""
    s = str(raw)
    # Reparar cortes silábicos de PDF: "HUANCA-\nVELICA" -> "HUANCAVELICA"
    s = re.sub(r"-\s*\n\s*", "", s)
    s = s.replace("\n", " ")
    # Eliminar llamadas de nota al pie al final (*, (1))
    s = re.sub(r"[\*†]+$|\(\d+\)$", "", s.strip())
    s = re.sub(r"\s+", " ", s).strip(" .;:-")
    return s.upper()


def _is_header_or_total_row(cells: list[str]) -> bool:
    joined = " ".join(c.lower() for c in cells if c)
    if not joined:
        return True
    if any(tok in joined for tok in ("total general", "total distritos", "resumen", "página ")):
        return True
    clean_set = {c.lower().strip(" .:") for c in cells if c}
    return len(clean_set & HEADER_TOKENS) >= 2


def _best_geo_shift(data_rows: list[list[str]], base: tuple[int, int, int]) -> tuple[int, int, int]:
    """
    Alinea los índices del encabezado con las filas de datos evaluando
    desplazamientos en {-2,-1,0,1,2} y maximizando celdas no vacías.
    """
    best = base
    best_score = -1
    for shift in (0, -1, 1, -2, 2):
        cand = tuple(i + shift for i in base)
        if min(cand) < 0:
            continue
        score = 0
        for row in data_rows:
            if _is_header_or_total_row(row):
                continue
            for i in cand:
                if i < len(row):
                    val = clean_geo_name(row[i])
                    if val and not val.isdigit():
                        score += 1
        if score > best_score:
            best_score = score
            best = cand
    return best  # type: ignore[return-value]


def _identify_geo_columns(rows: list[list[str]]) -> Optional[tuple[int, int, int, int]]:
    """
    Ubica índices (col_dep, col_prov, col_dist, fila_encabezado).
    Rechaza tablas resumen tipo 'DEPARTAMENTO | PROVINCIAS | N° DE DISTRITOS'.
    Ajusta el desplazamiento de columnas para alinear el encabezado con las filas
    de datos (algunos anexos traen una celda vacía extra al inicio del encabezado).
    """
    for row_idx, row in enumerate(rows):
        low = [re.sub(r"\s+", " ", (c or "")).strip().lower() for c in row]
        if any(any(st in cell for st in SUMMARY_COL_TOKENS) for cell in low):
            continue
        dep_idx = next((i for i, c in enumerate(low) if c.startswith("departament")), None)
        prov_idx = next((i for i, c in enumerate(low) if c.startswith("provinc")), None)
        dist_idx = next(
            (i for i, c in enumerate(low) if c.startswith("distrit") and "n°" not in c and "nº" not in c),
            None,
        )
        if dep_idx is not None and prov_idx is not None and dist_idx is not None:
            base = (dep_idx, prov_idx, dist_idx)
            aligned = _best_geo_shift(rows[row_idx + 1:], base)
            return aligned[0], aligned[1], aligned[2], row_idx
    return None


def _rows_to_distritos(rows: list[list[str]], norma: NormaEmergencia) -> list[DistritoEmergencia]:
    col_map = _identify_geo_columns(rows)
    if not col_map:
        return []
    dep_i, prov_i, dist_i, header_idx = col_map

    results: list[DistritoEmergencia] = []
    last_dep = ""
    last_prov = ""

    for row in rows[header_idx + 1:]:
        if len(row) <= max(dep_i, prov_i, dist_i):
            continue
        if _is_header_or_total_row(row):
            continue

        dep = clean_geo_name(row[dep_i])
        prov = clean_geo_name(row[prov_i])
        dist = clean_geo_name(row[dist_i])

        # Forward-fill para celdas combinadas verticalmente (muy frecuente en El Peruano)
        if dep:
            if dep != last_dep:
                last_dep = dep
                if not prov:
                    last_prov = ""
            if prov:
                last_prov = prov
        elif prov:
            last_prov = prov

        if not dist or dist.isdigit():
            continue

        # Algunos anexos agrupan varios distritos en una sola celda separados por coma
        for single_dist in re.split(r"[,;]\s*", dist):
            single_dist = single_dist.strip()
            if not single_dist or single_dist.isdigit():
                continue
            results.append(
                DistritoEmergencia(
                    numero_ds=norma.numero_ds,
                    fecha_publicacion=norma.fecha_publicacion,
                    fecha_inicio_vigencia=norma.fecha_inicio_vigencia,
                    fecha_fin_vigencia=norma.fecha_fin_vigencia,
                    departamento=last_dep,
                    provincia=last_prov,
                    distrito=single_dist,
                    alcance_subdistrital="",
                    url_norma=norma.url_norma,
                )
            )
    return results


def _rows_to_distritos_normalized(
    rows: list[list[str]],
    norma: NormaEmergencia,
    page_text_map: Optional[dict[int, str]] = None,
) -> list[DistritoEmergencia]:
    """
    Extrae distritos de filas de tabla con columnas heterogéneas entre páginas.
    Normaliza cada fila eliminando celdas vacías y usa la columna numérica (ítem)
    para ubicar departamento/provincia a la izquierda y distrito a la derecha.
    """
    records: list[tuple[int, str, str, str]] = []
    last_dep = ""
    last_prov = ""
    last_dist = ""
    seen_nums: set[int] = set()

    for row in rows:
        if _is_header_or_total_row(row):
            continue
        cells = [clean_geo_name(c) for c in row if clean_geo_name(c)]
        if not cells:
            continue

        num_idx = None
        for i, c in enumerate(cells):
            if c.isdigit():
                num_idx = i

        if num_idx is not None and num_idx < len(cells) - 1:
            num = int(cells[num_idx])
            dist = " ".join(cells[num_idx + 1:]).strip()
            pre = cells[:num_idx]
            if len(pre) >= 2:
                last_dep = pre[0]
                last_prov = " ".join(pre[1:])
            elif len(pre) == 1:
                last_prov = pre[0]
            if not dist or dist.isdigit():
                continue
            records.append((num, last_dep, last_prov, dist))
            seen_nums.add(num)
            last_dist = dist
        elif len(cells) == 1:
            cell = cells[0]
            if _ascii_upper(cell) in PERU_DEPARTMENTS:
                last_dep = cell
                last_prov = ""
            elif last_dist and _OCR_CONNECTORS.search(last_dist) and records:
                prev = records[-1]
                records[-1] = (prev[0], prev[1], prev[2], f"{prev[3]} {cell}")
                last_dist = records[-1][3]
            elif len(row) > 1 and row[-1].strip():
                # Fila con número ausente pero distrito en la última columna
                records.append((0, last_dep, last_prov, cell))
                last_dist = cell
            else:
                last_prov = cell

    # Completar números faltantes usando el texto de la página (celdas vacías por pdfplumber)
    if page_text_map and records:
        # Asignar número a filas sin número cuyo distrito coincide con el texto de la página
        dist_to_num: dict[str, int] = {}
        for n, d in page_text_map.items():
            dist_to_num.setdefault(d, n)
        updated: list[tuple[int, str, str, str]] = []
        for num, dep, prov, dist in records:
            if num == 0 and dist in dist_to_num:
                cand = dist_to_num[dist]
                if cand not in seen_nums:
                    num = cand
                    seen_nums.add(num)
            updated.append((num, dep, prov, dist))
        records = updated

        nums = [r[0] for r in records if r[0] > 0]
        if nums:
            min_num, max_num = min(nums), max(nums)
            by_num = {r[0]: r for r in records if r[0] > 0}
            existing_dists = {r[3] for r in records}
            for num, dist in sorted(page_text_map.items()):
                if num < min_num or num > max_num or num in seen_nums:
                    continue
                if dist in existing_dists:
                    continue
                prev = None
                for n in range(num - 1, min_num - 1, -1):
                    if n in by_num:
                        prev = by_num[n]
                        break
                if prev is None:
                    continue
                rec = (num, prev[1], prev[2], dist)
                records.append(rec)
                by_num[num] = rec
                seen_nums.add(num)
                existing_dists.add(dist)

    if records and all(r[0] > 0 for r in records):
        records.sort(key=lambda r: r[0])

    results: list[DistritoEmergencia] = []
    for _, dep, prov, dist in records:
        if not dist or dist.isdigit():
            continue
        for single_dist in re.split(r"[,;]\s*", dist):
            single_dist = single_dist.strip()
            if not single_dist or single_dist.isdigit():
                continue
            results.append(
                DistritoEmergencia(
                    numero_ds=norma.numero_ds,
                    fecha_publicacion=norma.fecha_publicacion,
                    fecha_inicio_vigencia=norma.fecha_inicio_vigencia,
                    fecha_fin_vigencia=norma.fecha_fin_vigencia,
                    departamento=dep,
                    provincia=prov,
                    distrito=single_dist,
                    alcance_subdistrital="",
                    url_norma=norma.url_norma,
                )
            )
    return results


def extract_from_html_tables(html_body: str, norma: NormaEmergencia) -> list[DistritoEmergencia]:
    """Nivel 1: Extrae tablas HTML del cuerpo de El Peruano expandiendo rowspan."""
    if not html_body:
        return []
    soup = BeautifulSoup(html_body, "lxml")
    extracted: list[DistritoEmergencia] = []

    for table in soup.find_all("table"):
        grid: list[list[str]] = []
        rowspans: dict[int, tuple[str, int]] = {}

        for tr in table.find_all("tr"):
            cells = tr.find_all(["th", "td"])
            row_vals: list[str] = []
            col_idx = 0
            cell_iter = iter(cells)

            while True:
                if col_idx in rowspans:
                    val, rem = rowspans[col_idx]
                    row_vals.append(val)
                    if rem <= 1:
                        del rowspans[col_idx]
                    else:
                        rowspans[col_idx] = (val, rem - 1)
                    col_idx += 1
                    continue

                cell = next(cell_iter, None)
                if cell is None:
                    break
                val = cell.get_text(" ", strip=True)
                rs = int(cell.get("rowspan", 1) or 1)
                cs = int(cell.get("colspan", 1) or 1)
                for _ in range(cs):
                    row_vals.append(val)
                    if rs > 1:
                        rowspans[col_idx] = (val, rs - 1)
                    col_idx += 1

            if row_vals:
                grid.append(row_vals)

        extracted.extend(_rows_to_distritos(grid, norma))
    return extracted


def download_pdf(pdf_url: str) -> tuple[Optional[bytes], dict]:
    """Descarga un PDF y devuelve (bytes|None, metadatos de descarga)."""
    info = {
        "url": pdf_url,
        "status": "failed",
        "http_status": None,
        "bytes": 0,
        "content_type": "",
        "error": "",
        "cached": False,
    }
    cache_dir = RAW_DIR / "pdfs"
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_file = cache_dir / f"{hashlib.sha1(pdf_url.encode()).hexdigest()}.pdf"
    if cache_file.exists() and cache_file.stat().st_size > 0:
        content = cache_file.read_bytes()
        info.update(
            status="ok",
            http_status=200,
            bytes=len(content),
            content_type="application/pdf",
            cached=True,
        )
        return content, info

    last_exc: Optional[Exception] = None
    for attempt in range(2):
        try:
            with httpx.Client() as client:
                resp = client.get(pdf_url, headers=HTTP_HEADERS, timeout=60.0, follow_redirects=True)
                info["http_status"] = resp.status_code
                info["content_type"] = resp.headers.get("content-type", "")
                resp.raise_for_status()
                content = resp.content
                info["bytes"] = len(content)
                info["status"] = "ok"
                info["error"] = ""
                cache_file.write_bytes(content)
                return content, info
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            info["error"] = f"{type(exc).__name__}: {exc}"
            if attempt == 0:
                time.sleep(1.0)
    logger.warning("Fallo al descargar PDF %s: %s", pdf_url, last_exc)
    return None, info


def _download_pdf_bytes(pdf_url: str) -> bytes:
    content, info = download_pdf(pdf_url)
    if content is None:
        raise RuntimeError(f"No se pudo descargar {pdf_url}: {info.get('error')}")
    return content


def _ocr_pdf_text(pdf_bytes: bytes) -> str:
    """Renderiza cada página con pypdfium2 y aplica pytesseract (spa)."""
    import pypdfium2 as pdfium
    import pytesseract

    # Evita contención de hilos de OpenMP en tesseract (mucho más rápido en este entorno).
    os.environ.setdefault("OMP_THREAD_LIMIT", "1")
    pdf_doc = pdfium.PdfDocument(pdf_bytes)
    pages: list[str] = []
    for page_idx in range(len(pdf_doc)):
        bitmap = pdf_doc[page_idx].render(scale=2.0)
        pil_img = bitmap.to_pil()
        ocr_text = pytesseract.image_to_string(pil_img, lang="spa", config="--psm 3")
        pages.append(f"===== PAGE {page_idx + 1} =====\n{ocr_text}")
    return "\n".join(pages)


def extract_pdf_text(pdf_bytes: bytes) -> tuple[str, bool]:
    """
    Extrae texto de un PDF. Si no tiene capa de texto (escaneado), aplica OCR.
    Devuelve (texto, ocr_usado).
    """
    texts: list[str] = []
    total_chars = 0
    num_pages = 0
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        num_pages = len(pdf.pages)
        for page in pdf.pages:
            page_text = page.extract_text() or ""
            total_chars += len(page_text.strip())
            texts.append(page_text)
    is_scanned = num_pages > 0 and (total_chars / num_pages) < 40
    if is_scanned:
        cache_dir = RAW_DIR / "ocr"
        cache_dir.mkdir(parents=True, exist_ok=True)
        cache_file = cache_dir / f"{hashlib.sha1(pdf_bytes).hexdigest()}.txt"
        if cache_file.exists():
            return cache_file.read_text(encoding="utf-8"), True
        ocr_text = _ocr_pdf_text(pdf_bytes)
        cache_file.write_text(ocr_text, encoding="utf-8")
        return ocr_text, True
    return "\n".join(texts), False


def extract_from_pdf_native(pdf_bytes: bytes, norma: NormaEmergencia) -> tuple[list[DistritoEmergencia], bool]:
    """
    Nivel 2: Extrae tablas multipágina de PDF nativo con pdfplumber.
    Devuelve (distritos, es_pdf_escaneado).
    """
    all_rows: list[list[str]] = []
    page_text_map: dict[int, str] = {}
    total_chars = 0
    num_pages = 0

    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        num_pages = len(pdf.pages)
        for page in pdf.pages:
            page_text = page.extract_text() or ""
            total_chars += len(page_text.strip())
            if not page_text.strip():
                # Página sin capa de texto: no hay tabla nativa que extraer.
                continue

            for line in page_text.splitlines():
                m = re.match(
                    r"^\s*(\d{1,4})\s+([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s\.\-']+)$",
                    line.strip(),
                )
                if m:
                    page_text_map.setdefault(int(m.group(1)), clean_geo_name(m.group(2)))

            # Estrategia 1: bordes explícitos; Estrategia 2: alineación por texto si no hay grillas
            tables = page.extract_tables({"vertical_strategy": "lines", "horizontal_strategy": "lines"})
            if not tables:
                tables = page.extract_tables({"vertical_strategy": "text", "horizontal_strategy": "text"})

            for tbl in tables:
                cleaned_tbl = [[(c or "").strip() for c in r] for r in tbl if any(r)]
                all_rows.extend(cleaned_tbl)

    is_scanned = num_pages > 0 and (total_chars / num_pages) < 40
    if not all_rows:
        return [], is_scanned

    # Ubicar el primer encabezado geográfico y procesar solo las filas posteriores.
    col_map = _identify_geo_columns(all_rows)
    if not col_map:
        return [], is_scanned
    header_idx = col_map[3]

    return _rows_to_distritos_normalized(all_rows[header_idx + 1:], norma, page_text_map), is_scanned


_OCR_SKIP_TOKENS = (
    "ANEXO",
    "DISTRITOS CONSIDERADOS",
    "POR PELIGRO",
    "DEPARTAMENTO",
    "PROVINCIA",
    "N° DE",
    "Nº DE",
    "PAGINA",
    "PÁGINA",
)
_OCR_UPPER = r"A-ZÁÉÍÓÚÑÜ"
_OCR_CONNECTORS = re.compile(r"\b(DE|DEL|LA|LAS|LOS|SAN|SANTA|EL)$")
_OCR_NUM_STOPWORDS = {
    "DE", "DEL", "LA", "LAS", "LOS", "SAN", "SANTA", "EL", "Y", "E",
    "EN", "POR", "CON", "UN", "UNA",
}

_MATCHER = None
_VOCAB = None


def _get_matcher():
    global _MATCHER
    if _MATCHER is None:
        from toponym_matcher import ToponymMatcher

        _MATCHER = ToponymMatcher()
    return _MATCHER


def _get_vocab(matcher) -> set[str]:
    """Vocabulario de palabras que aparecen en nombres geográficos del ubigeo."""
    global _VOCAB
    if _VOCAB is None:
        vocab: set[str] = set()
        for c in matcher.distritos_global:
            vocab.update(c.split())
        for c in matcher.provincias_base:
            vocab.update(c.split())
        for c in matcher.departamentos_base:
            vocab.update(c.split())
        _VOCAB = vocab
    return _VOCAB


def _is_num_token(tok: str, vocab: set[str] | None = None) -> bool:
    """True si el token parece un número de ítem (aunque venga garabateado)."""
    if any(ch.isdigit() for ch in tok):
        return True
    if tok == "Y":
        return False
    if len(tok) == 1:
        return True
    if len(tok) <= 4 and tok not in _OCR_NUM_STOPWORDS:
        if vocab is not None and tok in vocab:
            return False
        return True
    return False


def _is_alpha_phrase(text: str) -> bool:
    return bool(text) and all(ch.isalpha() or ch == " " for ch in text)


def _split_hint(text: str, matcher) -> tuple[str, str, str]:
    """Separa un prefijo de departamento/provincia del resto de la línea."""
    tokens = text.split()
    dep = prov = ""
    for n in range(len(tokens), 0, -1):
        c = clave(" ".join(tokens[:n]))
        if c in matcher.departamentos_base:
            dep = matcher.departamentos_base[c]
            tokens = tokens[n:]
            break
    if tokens:
        for n in range(len(tokens), 0, -1):
            prefix = " ".join(tokens[:n])
            c = clave(prefix)
            if c in matcher.provincias_base:
                prov = matcher.provincias_base[c]
                tokens = tokens[n:]
                break
            p, motivo, _ = matcher._resolver_provincia(prefix)
            if motivo in {"exacto", "alias", "parecido"} and p:
                prov = p
                tokens = tokens[n:]
                break
    return dep, prov, " ".join(tokens)


def _parse_ocr_table_text(ocr_text: str, matcher=None) -> list[list[str]]:
    """
    Convierte el texto OCR de un anexo tabular en filas [dep, prov, dist].
    Heurística tolerante a celdas combinadas y ruido OCR.
    """
    matcher = matcher or _get_matcher()
    # Recortar a la sección del Anexo si existe: evita que el bloque de firmas
    # (nombres de ministros) se interprete como provincias/distritos.
    anexo_start = None
    for m in re.finditer(r"(?im)^\s*(?:ANEXO|DISTRITOS\s+CONSIDERADOS)\b", ocr_text):
        anexo_start = m.start()
    if anexo_start is not None:
        ocr_text = ocr_text[anexo_start:]

    rows: list[list[str]] = []
    last_dep = ""
    last_prov = ""
    last_dist = ""
    pending_num: Optional[int] = None

    lines = ocr_text.splitlines()
    start_idx = 0
    for i, raw in enumerate(lines):
        if re.search(r"DEPARTAMENTO.*PROVINCIA.*DISTRITO", raw.upper()):
            start_idx = i
            break

    for raw in lines[start_idx:]:
        line = re.sub(r"\s+", " ", raw).strip()
        if not line:
            continue
        if line.startswith("====="):
            pending_num = None
            continue
        up = line.upper()
        if any(tok in up for tok in _OCR_SKIP_TOKENS):
            pending_num = None
            continue

        if re.fullmatch(r"\d{1,3}", up):
            pending_num = int(up)
            continue

        tokens = up.split()
        vocab = _get_vocab(matcher)
        num_idx = None
        for i, tok in enumerate(tokens[:-1]):
            if _is_num_token(tok, vocab):
                num_idx = i

        if num_idx is not None:
            prefix = " ".join(tokens[:num_idx])
            dist = " ".join(tokens[num_idx + 1:])
            if not dist or len(dist) <= 2 or dist.isdigit():
                # Encabezado con número garabateado: actualizar pistas y seguir.
                dep_h, prov_h, rest = _split_hint(prefix, matcher)
                if dep_h:
                    last_dep = dep_h
                if prov_h:
                    last_prov = prov_h
                elif _is_alpha_phrase(rest):
                    last_prov = rest
                continue
            dep_h, prov_h, rest = _split_hint(prefix, matcher)
            if dep_h:
                last_dep = dep_h
            if prov_h:
                last_prov = prov_h
            elif _is_alpha_phrase(rest):
                last_prov = rest
            rows.append([last_dep, last_prov, dist])
            last_dist = dist
            pending_num = None
        elif pending_num is not None and re.fullmatch(
            rf"[{_OCR_UPPER}][{_OCR_UPPER}\s\.\-\'\(\)]*", up
        ):
            rows.append([last_dep, last_prov, up])
            last_dist = up
            pending_num = None
        elif re.fullmatch(rf"[{_OCR_UPPER}][{_OCR_UPPER}\s\.\-\'\(\)]*", up):
            dep_h, prov_h, rest = _split_hint(up, matcher)
            if dep_h:
                last_dep = dep_h
            if prov_h:
                last_prov = prov_h
            if not rest:
                continue
            cont = None
            if last_dist and _OCR_CONNECTORS.search(last_dist):
                cont = rest
            elif last_dist and (
                matcher.canonicalizar("", "", f"{last_dist} {rest}")[3]
                or matcher.canonicalizar(last_dep, last_prov, f"{last_dist} {rest}")[3]
            ):
                cont = rest
            if cont is not None and rows:
                rows[-1][2] = f"{rows[-1][2]} {cont}"
                last_dist = rows[-1][2]
            else:
                last_prov = rest
    return rows


def extract_from_pdf_ocr(
    pdf_bytes: bytes, norma: NormaEmergencia, ocr_text: Optional[str] = None
) -> list[DistritoEmergencia]:
    """
    Nivel 3 (fallback): OCR para anexos publicados como imagen escaneada.
    """
    text = ocr_text if ocr_text is not None else _ocr_pdf_text(pdf_bytes)
    parsed_rows = _parse_ocr_table_text(text)
    if not parsed_rows:
        return []
    pseudo_rows: list[list[str]] = [["DEPARTAMENTO", "PROVINCIA", "DISTRITO"]] + parsed_rows
    return _rows_to_distritos(pseudo_rows, norma)


def extract_inline_from_article1(text_body: str, norma: NormaEmergencia) -> list[DistritoEmergencia]:
    """
    Nivel 4: Para DS sin Anexo que listan distritos directo en el Artículo 1.
    Soporta:
      - 'en el distrito de Encañada de la provincia de Cajamarca del departamento de Cajamarca'
      - 'en los distritos de X, Y y Z de la provincia de W del departamento de V'
      - Menciones a centros poblados en alcance_subdistrital.
    """
    # Aislar Artículo 1 (hasta Artículo 2) para evitar ruido de los considerandos
    m_art1 = re.search(r"Art[íi]culo\s+1[\.\-:\s]+(.*?)(?:Art[íi]culo\s+2|$)", text_body, re.I | re.S)
    scope_text = m_art1.group(1) if m_art1 else text_body

    # Capturar posible alcance subdistrital (centro poblado, cuenca, tramo)
    sub_match = re.search(r"(centros?\s+poblados?\s+de\s+[^,.;]+|cuenca\s+de\s+[^,.;]+)", scope_text, re.I)
    alcance_sub = clean_geo_name(sub_match.group(1)) if sub_match else ""

    pattern = re.compile(
        r"(?:en\s+(?:el|los)\s+distritos?\s+de\s+)(?P<dists>[^.;]+?)"
        r"\s+de\s+la\s+provincia\s+de\s+(?P<prov>[^,.;]+?)"
        r"(?:,?\s+del\s+departamento\s+de\s+(?P<dep>[^,.;]+))?(?=[.;,]|$)",
        re.I,
    )

    results: list[DistritoEmergencia] = []
    # A veces el departamento se menciona una sola vez al final de la oración
    fallback_dep_m = re.search(r"del\s+departamento\s+de\s+([A-ZÁÉÍÓÚÑa-záéíóúñ\s]+?)(?=[,.;]|\s+por\s+)", scope_text)
    fallback_dep = clean_geo_name(fallback_dep_m.group(1)) if fallback_dep_m else ""

    for m in pattern.finditer(scope_text):
        dep = clean_geo_name(m.group("dep")) or fallback_dep
        prov = clean_geo_name(m.group("prov"))
        raw_dists = re.split(r",\s*|\s+y\s+|\s+e\s+", m.group("dists"))
        for d in raw_dists:
            dist = clean_geo_name(d)
            if not dist:
                continue
            results.append(
                DistritoEmergencia(
                    numero_ds=norma.numero_ds,
                    fecha_publicacion=norma.fecha_publicacion,
                    fecha_inicio_vigencia=norma.fecha_inicio_vigencia,
                    fecha_fin_vigencia=norma.fecha_fin_vigencia,
                    departamento=dep,
                    provincia=prov,
                    distrito=dist,
                    alcance_subdistrital=alcance_sub,
                    url_norma=norma.url_norma,
                )
            )
    return results


def extract_distritos_cascade(
    doc: RawNormDocument,
    norma: NormaEmergencia,
    extra_pdf_urls: Optional[list[str]] = None,
    pdf_cache: Optional[dict[str, bytes]] = None,
    pdf_download_log: Optional[list[dict]] = None,
    ocr_text_cache: Optional[dict[str, str]] = None,
) -> tuple[list[DistritoEmergencia], str]:
    """Ejecuta la cascada completa de extractores y devuelve (distritos, metodo_usado)."""
    if norma.tipo_acto == "fe_de_erratas":
        return [], "fe_de_erratas_manual"

    # 1) Tabla HTML en El Peruano
    html_res = extract_from_html_tables(doc.html_body, norma)
    if html_res:
        return html_res, "html_table"

    # 2) PDF nativo (El Peruano o rescatado de Gob.pe) + 3) Fallback OCR si viene escaneado
    pdf_candidates = list(dict.fromkeys(doc.pdf_urls + (extra_pdf_urls or [])))
    for pdf_url in pdf_candidates:
        try:
            if pdf_cache is not None and pdf_url in pdf_cache:
                pdf_bytes = pdf_cache[pdf_url]
            else:
                pdf_bytes, info = download_pdf(pdf_url)
                if pdf_download_log is not None:
                    pdf_download_log.append(info)
                if pdf_bytes is None:
                    continue
                if pdf_cache is not None:
                    pdf_cache[pdf_url] = pdf_bytes

            pdf_res, is_scanned = extract_from_pdf_native(pdf_bytes, norma)
            if pdf_res:
                norma.url_pdf_anexo = pdf_url
                return pdf_res, "pdf_table"
            if is_scanned:
                ocr_text = ocr_text_cache.get(pdf_url) if ocr_text_cache else None
                ocr_res = extract_from_pdf_ocr(pdf_bytes, norma, ocr_text=ocr_text)
                if ocr_res:
                    norma.url_pdf_anexo = pdf_url
                    return ocr_res, "pdf_ocr"
        except Exception as exc:
            logger.warning("Fallo al procesar PDF %s para %s: %s", pdf_url, norma.numero_ds, exc)

    # 4) Texto inline en Artículo 1 (normas sin Anexo)
    inline_res = extract_inline_from_article1(doc.text_body, norma)
    if inline_res:
        return inline_res, "inline_art1"

    return [], "ninguno"