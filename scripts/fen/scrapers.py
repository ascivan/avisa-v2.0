# scrapers.py
import logging
import re
from datetime import date, datetime
from typing import Optional
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup, Tag
from tenacity import retry, stop_after_attempt, wait_exponential

from config import (
    ELPERUANO_API,
    ELPERUANO_BASE,
    GOBPE_PCM_DS_URL,
    HTTP_HEADERS,
    MESES_ES,
)
from models import RawNormDocument

logger = logging.getLogger(__name__)


def parse_spanish_date(raw: str) -> Optional[date]:
    """Parsea '03/11/2026', '2026-11-03' o '3 de noviembre de 2026'."""
    if not raw:
        return None
    clean = raw.strip().lower()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(clean[:10], fmt).date()
        except ValueError:
            pass
    m = re.search(r"(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})", clean)
    if m:
        day, month_name, year = int(m.group(1)), m.group(2), int(m.group(3))
        month = MESES_ES.get(month_name)
        if month:
            return date(year, month, day)
    return None


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1.5, min=2, max=12))
def fetch_url(client: httpx.Client, url: str, params: Optional[dict] = None) -> httpx.Response:
    resp = client.get(url, params=params, headers=HTTP_HEADERS, timeout=30.0, follow_redirects=True)
    resp.raise_for_status()
    return resp


def _extract_pdf_links(soup: BeautifulSoup, base_url: str) -> list[str]:
    pdfs = []
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if ".pdf" in href.lower() or "descargar" in a.get_text(" ", strip=True).lower():
            full = urljoin(base_url, href)
            if full not in pdfs:
                pdfs.append(full)
    return pdfs


def _hydrate_elperuano_dispositivo(
    client: httpx.Client, url_norma: str, cuadernillo: str, titulo: str, pub_date: Optional[date]
) -> RawNormDocument:
    resp = fetch_url(client, url_norma)
    soup = BeautifulSoup(resp.text, "lxml")

    # Contenedor principal típico de El Peruano; fallback al body completo
    main = (
        soup.select_one("article")
        or soup.select_one("#contenido-norma")
        or soup.select_one(".story-content")
        or soup.body
    )
    html_body = str(main) if main else resp.text
    text_body = main.get_text("\n", strip=True) if main else soup.get_text("\n", strip=True)

    # Si el API no trajo fecha, intentar extraerla del encabezado del dispositivo
    if not pub_date:
        date_node = soup.select_one("time") or soup.find(string=re.compile(r"\d{1,2}\s+de\s+[a-z]+\s+de\s+\d{4}", re.I))
        if date_node:
            pub_date = parse_spanish_date(date_node.get_text() if hasattr(date_node, "get_text") else str(date_node))

    pdf_urls = _extract_pdf_links(soup, url_norma)
    return RawNormDocument(
        fuente="elperuano_api",
        cuadernillo=cuadernillo,
        titulo=titulo,
        url_norma=url_norma,
        fecha_publicacion=pub_date,
        fecha_verificada_elperuano=pub_date is not None,
        html_body=html_body,
        text_body=text_body,
        pdf_urls=pdf_urls,
    )


def scrape_elperuano_api(from_date: date, to_date: date) -> list[RawNormDocument]:
    """
    Flujo A: Consulta directa al backend de búsqueda de El Peruano (NL y EX).
    Nota: los parámetros de elvis pueden cambiar; si falla, el orquestador activa Flujo B.
    """
    docs: list[RawNormDocument] = []
    seen_urls: set[str] = set()

    queries = ["Estado de Emergencia", "Fe de Erratas Decreto Supremo PCM"]
    scopes = ["NL", "EX"]  # Crítico: incluye Ediciones Extraordinarias

    with httpx.Client() as client:
        for scope in scopes:
            for query in queries:
                page = 1
                while page <= 20:
                    params = {
                        "from_date": from_date.strftime("%d/%m/%Y"),
                        "to_date": to_date.strftime("%d/%m/%Y"),
                        "scope": scope,
                        "query": query,
                        "page": page,
                    }
                    resp = fetch_url(client, ELPERUANO_API, params=params)
                    payload = resp.json()

                    # Adaptación a variantes de esquema JSON de El Peruano
                    hits = payload.get("hits") or payload.get("data") or payload.get("results") or []
                    if not hits:
                        break

                    for item in hits:
                        entidad = str(item.get("industry") or item.get("entidad") or "").upper()
                        titulo = str(item.get("title") or item.get("sumilla") or item.get("nombre") or "")
                        # Solo PCM o Fe de Erratas que cite PCM
                        if "PRESIDENCIA DEL CONSEJO DE MINISTROS" not in entidad and "PCM" not in titulo.upper():
                            continue

                        raw_url = item.get("url") or item.get("link") or ""
                        doc_id = item.get("id") or item.get("codigo")
                        if not raw_url and doc_id:
                            raw_url = f"{ELPERUANO_BASE}/dispositivo/{scope}/{doc_id}"
                        url_norma = urljoin(ELPERUANO_BASE, raw_url)

                        if not url_norma or url_norma in seen_urls:
                            continue
                        seen_urls.add(url_norma)

                        pub_date = parse_spanish_date(
                            str(item.get("publicationDate") or item.get("fechaPublicacion") or "")
                        )
                        try:
                            doc = _hydrate_elperuano_dispositivo(client, url_norma, scope, titulo, pub_date)
                            # Conservar PDF reportado directamente por el API si existe
                            api_pdf = item.get("pdfUrl") or item.get("urlPdf")
                            if api_pdf:
                                full_pdf = urljoin(ELPERUANO_BASE, str(api_pdf))
                                if full_pdf not in doc.pdf_urls:
                                    doc.pdf_urls.insert(0, full_pdf)
                            docs.append(doc)
                        except Exception as exc:
                            logger.warning("No se pudo hidratar %s: %s", url_norma, exc)

                    if len(hits) < 10:
                        break
                    page += 1
    return docs


def scrape_elperuano_playwright(from_date: date, to_date: date) -> list[RawNormDocument]:
    """
    Flujo B (fallback): Usa navegador real si el API directo cambia de path o aplica WAF.
    Intercepta respuestas JSON de red y cae a lectura DOM de enlaces /dispositivo/(NL|EX)/.
    """
    from playwright.sync_api import sync_playwright

    discovered: dict[str, tuple[str, str, Optional[date]]] = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(locale="es-PE")
        page = context.new_page()

        def handle_response(response):
            if "api/" in response.url and response.status == 200:
                try:
                    data = response.json()
                    for item in data.get("hits", []) or data.get("data", []):
                        raw_url = item.get("url") or ""
                        if "/dispositivo/" in raw_url:
                            full = urljoin(ELPERUANO_BASE, raw_url)
                            cuad = "EX" if "/EX/" in full else "NL"
                            pub = parse_spanish_date(str(item.get("publicationDate", "")))
                            discovered[full] = (cuad, str(item.get("title", "")), pub)
                except Exception:
                    pass

        page.on("response", handle_response)
        search_url = (
            f"{ELPERUANO_BASE}/?q=%22Estado+de+Emergencia%22+PCM"
            f"&from={from_date.isoformat()}&to={to_date.isoformat()}"
        )
        page.goto(search_url, wait_until="networkidle", timeout=60000)
        page.wait_for_timeout(3000)

        # Fallback DOM por si el front cambió formato de respuesta
        for a in page.locator("a[href*='/dispositivo/']").all():
            href = a.get_attribute("href")
            if not href:
                continue
            full = urljoin(ELPERUANO_BASE, href)
            if full not in discovered:
                cuad = "EX" if "/EX/" in full else "NL"
                discovered[full] = (cuad, a.inner_text().strip(), None)

        browser.close()

    docs: list[RawNormDocument] = []
    with httpx.Client() as client:
        for url_norma, (cuad, titulo, pub_date) in discovered.items():
            try:
                doc = _hydrate_elperuano_dispositivo(client, url_norma, cuad, titulo, pub_date)
                doc.fuente = "elperuano_pw"
                docs.append(doc)
            except Exception as exc:
                logger.warning("Playwright fallback falló al hidratar %s: %s", url_norma, exc)
    return docs


def scrape_gobpe_pcm_fallback(from_date: date, to_date: date, max_pages: int = 8) -> list[RawNormDocument]:
    """
    Flujo C (respaldo y rescate de PDFs): Scraping SSR de Decretos Supremos de PCM en Gob.pe.
    Advertencia: Gob.pe a veces muestra la fecha de firma y no la de publicación en El Peruano;
    se marca fecha_verificada_elperuano=False para revisión o cruce.
    """
    docs: list[RawNormDocument] = []
    seen_urls: set[str] = set()
    with httpx.Client() as client:
        for page_num in range(1, max_pages + 1):
            resp = fetch_url(client, GOBPE_PCM_DS_URL, params={"sheet": page_num})
            soup = BeautifulSoup(resp.text, "lxml")

            # Enlaces a normas individuales; excluye navegación (/tipos) y agrupa
            # los enlaces duplicados de cada tarjeta (título + "Leer más").
            by_href: dict[str, tuple[str, Tag]] = {}
            for a in soup.select("a[href*='/institucion/pcm/normas-legales/']"):
                raw_href = str(a["href"])
                if "/tipos" in raw_href or not re.search(r"/normas-legales/\d+-", raw_href):
                    continue
                full_href = urljoin("https://www.gob.pe", raw_href)
                link_text = a.get_text(" ", strip=True)
                prev = by_href.get(full_href)
                if prev is None or len(link_text) > len(prev[0]):
                    by_href[full_href] = (link_text, a)

            if not by_href:
                break

            stop_paging = False
            for href, (link_text, a) in by_href.items():
                if href in seen_urls:
                    continue

                # La tarjeta es el <li>; el <div> interno solo contiene el título.
                container = a.find_parent("li") or a.find_parent(["article", "div"])
                snippet = container.get_text(" ", strip=True) if container else link_text

                if "emergencia" not in snippet.lower() and "erratas" not in snippet.lower():
                    continue

                # Preferir el <time datetime> de la tarjeta para evitar fechas del sumilla.
                pub_date = None
                if container:
                    time_el = container.find("time")
                    if time_el:
                        pub_date = parse_spanish_date(str(time_el.get("datetime") or ""))
                        if not pub_date:
                            pub_date = parse_spanish_date(time_el.get_text(" ", strip=True))
                if not pub_date:
                    pub_date = parse_spanish_date(snippet)

                if pub_date and pub_date < from_date:
                    stop_paging = True
                    continue
                if pub_date and pub_date > to_date:
                    continue

                seen_urls.add(href)
                detail_resp = fetch_url(client, href)
                detail_soup = BeautifulSoup(detail_resp.text, "lxml")
                # El <h1> del detalle es la entidad (PCM); el título del DS está en la tarjeta.
                title = link_text or (
                    detail_soup.title.get_text(" ", strip=True) if detail_soup.title else snippet
                )
                text_body = detail_soup.get_text("\n", strip=True)
                pdf_urls = _extract_pdf_links(detail_soup, href)

                docs.append(
                    RawNormDocument(
                        fuente="gobpe_fallback",
                        cuadernillo="GOBPE",
                        titulo=title,
                        url_norma=href,
                        fecha_publicacion=pub_date,
                        fecha_verificada_elperuano=False,
                        html_body=detail_resp.text,
                        text_body=text_body,
                        pdf_urls=pdf_urls,
                    )
                )
            if stop_paging:
                break
    return docs


def find_gobpe_pdf_for_ds(numero_ds: str) -> list[str]:
    """Flujo auxiliar: busca el PDF del anexo de un DS específico en Gob.pe cuando El Peruano no lo adjunta."""
    slug_query = numero_ds.lower()
    with httpx.Client() as client:
        for page_num in range(1, 6):
            resp = fetch_url(client, GOBPE_PCM_DS_URL, params={"sheet": page_num})
            soup = BeautifulSoup(resp.text, "lxml")
            for a in soup.select("a[href*='/institucion/pcm/normas-legales/']"):
                if slug_query in a["href"].lower() or slug_query in a.get_text(" ", strip=True).lower():
                    detail_url = urljoin("https://www.gob.pe", a["href"])
                    detail = fetch_url(client, detail_url)
                    return _extract_pdf_links(BeautifulSoup(detail.text, "lxml"), detail_url)
    return []