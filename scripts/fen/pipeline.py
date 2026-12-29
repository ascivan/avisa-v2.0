# pipeline.py
import csv
import logging
import sqlite3
from datetime import date, timedelta

from config import CSV_DISTRITOS, CSV_NORMAS, DB_PATH, RAW_DIR
from metadata_parser import is_fen_or_disaster_dee, parse_norma_metadata
from models import DistritoEmergencia, NormaEmergencia, RawNormDocument
from scrapers import (
    find_gobpe_pdf_for_ds,
    scrape_elperuano_api,
    scrape_elperuano_playwright,
    scrape_gobpe_pcm_fallback,
)
from territorial_extractors import extract_distritos_cascade

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS normas (
            numero_ds TEXT PRIMARY KEY,
            tipo_acto TEXT,
            ds_referenciado TEXT,
            causal TEXT,
            peligro TEXT,
            fecha_publicacion TEXT,
            fecha_inicio_vigencia TEXT,
            plazo_dias INTEGER,
            fecha_fin_vigencia TEXT,
            cuadernillo TEXT,
            url_norma TEXT,
            url_pdf_anexo TEXT,
            conteo_esperado_texto INTEGER,
            conteo_extraido INTEGER,
            metodo_extraccion TEXT,
            requiere_revision INTEGER,
            motivo_revision TEXT
        );

        -- Llave compuesta sin UBIGEO: permite que un mismo distrito esté en 2+ DS simultáneos
        CREATE TABLE IF NOT EXISTS distritos_emergencia (
            numero_ds TEXT NOT NULL,
            fecha_publicacion TEXT,
            fecha_inicio_vigencia TEXT,
            fecha_fin_vigencia TEXT,
            departamento TEXT NOT NULL,
            provincia TEXT NOT NULL,
            distrito TEXT NOT NULL,
            alcance_subdistrital TEXT NOT NULL DEFAULT '',
            url_norma TEXT,
            PRIMARY KEY (numero_ds, departamento, provincia, distrito, alcance_subdistrital),
            FOREIGN KEY (numero_ds) REFERENCES normas(numero_ds)
        );

        CREATE VIEW IF NOT EXISTS v_distritos_vigentes AS
        SELECT
            d.numero_ds,
            n.peligro,
            n.causal,
            d.fecha_publicacion,
            d.fecha_inicio_vigencia,
            d.fecha_fin_vigencia,
            d.departamento,
            d.provincia,
            d.distrito,
            d.alcance_subdistrital,
            d.url_norma
        FROM distritos_emergencia d
        JOIN normas n ON n.numero_ds = d.numero_ds
        WHERE d.fecha_fin_vigencia >= date('now', 'localtime');
        """
    )


def acquire_documents(from_date: date, to_date: date) -> list[RawNormDocument]:
    """Cascada de adquisición: API El Peruano -> Playwright El Peruano -> Gob.pe PCM."""
    try:
        docs = scrape_elperuano_api(from_date, to_date)
        if docs:
            logger.info("Flujo A (El Peruano API) recuperó %d documentos.", len(docs))
            return docs
        logger.warning("Flujo A devolvió 0 resultados; activando Flujo B (Playwright).")
    except Exception as exc:
        logger.warning("Flujo A falló (%s); activando Flujo B (Playwright).", exc)

    try:
        docs = scrape_elperuano_playwright(from_date, to_date)
        if docs:
            logger.info("Flujo B (Playwright) recuperó %d documentos.", len(docs))
            return docs
    except Exception as exc:
        logger.warning("Flujo B falló (%s); activando Flujo C (Gob.pe fallback).", exc)

    docs = scrape_gobpe_pcm_fallback(from_date, to_date)
    logger.info("Flujo C (Gob.pe PCM) recuperó %d documentos.", len(docs))
    return docs


def _save_quarantine(doc: RawNormDocument, numero_ds: str) -> None:
    safe_name = numero_ds.replace("/", "_")
    (RAW_DIR / f"{safe_name}.html").write_text(doc.html_body or doc.text_body, encoding="utf-8")


def persist(conn: sqlite3.Connection, norma: NormaEmergencia, distritos: list[DistritoEmergencia]) -> None:
    conn.execute(
        """
        INSERT INTO normas VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(numero_ds) DO UPDATE SET
            fecha_publicacion=excluded.fecha_publicacion,
            fecha_inicio_vigencia=excluded.fecha_inicio_vigencia,
            fecha_fin_vigencia=excluded.fecha_fin_vigencia,
            url_pdf_anexo=excluded.url_pdf_anexo,
            conteo_extraido=excluded.conteo_extraido,
            metodo_extraccion=excluded.metodo_extraccion,
            requiere_revision=excluded.requiere_revision,
            motivo_revision=excluded.motivo_revision
        """,
        (
            norma.numero_ds,
            norma.tipo_acto,
            norma.ds_referenciado,
            norma.causal,
            norma.peligro,
            norma.fecha_publicacion.isoformat() if norma.fecha_publicacion else None,
            norma.fecha_inicio_vigencia.isoformat() if norma.fecha_inicio_vigencia else None,
            norma.plazo_dias,
            norma.fecha_fin_vigencia.isoformat() if norma.fecha_fin_vigencia else None,
            norma.cuadernillo,
            norma.url_norma,
            norma.url_pdf_anexo,
            norma.conteo_esperado_texto,
            norma.conteo_extraido,
            norma.metodo_extraccion,
            int(norma.requiere_revision),
            norma.motivo_revision,
        ),
    )

    for d in distritos:
        conn.execute(
            """
            INSERT OR IGNORE INTO distritos_emergencia
            (numero_ds, fecha_publicacion, fecha_inicio_vigencia, fecha_fin_vigencia,
             departamento, provincia, distrito, alcance_subdistrital, url_norma)
            VALUES (?,?,?,?,?,?,?,?,?)
            """,
            (
                d.numero_ds,
                d.fecha_publicacion.isoformat() if d.fecha_publicacion else None,
                d.fecha_inicio_vigencia.isoformat() if d.fecha_inicio_vigencia else None,
                d.fecha_fin_vigencia.isoformat() if d.fecha_fin_vigencia else None,
                d.departamento,
                d.provincia,
                d.distrito,
                d.alcance_subdistrital,
                d.url_norma,
            ),
        )


def export_csvs(conn: sqlite3.Connection) -> None:
    for table, out_path in [("normas", CSV_NORMAS), ("v_distritos_vigentes", CSV_DISTRITOS)]:
        cur = conn.execute(f"SELECT * FROM {table}")
        headers = [col[0] for col in cur.description]
        with open(out_path, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.writer(f)
            writer.writerow(headers)
            writer.writerows(cur.fetchall())


def run_pipeline(lookback_days: int = 90) -> None:
    """
    Ventana recomendada: 90 días hacia atrás (cubre holgadamente vigencias de 60 días
    más márgenes de prórrogas recién vencidas o en transición).
    """
    today = date.today()
    from_date = today - timedelta(days=lookback_days)
    raw_docs = acquire_documents(from_date, today)

    conn = sqlite3.connect(DB_PATH)
    init_db(conn)

    for doc in raw_docs:
        if not is_fen_or_disaster_dee(doc):
            continue

        norma = parse_norma_metadata(doc)
        if not norma:
            continue

        distritos, metodo = extract_distritos_cascade(doc, norma)

        # Flujo alternativo de rescate: si El Peruano no trajo el anexo, buscar el PDF del mismo DS en Gob.pe
        if not distritos and norma.tipo_acto != "fe_de_erratas" and doc.fuente != "gobpe_fallback":
            logger.info("Buscando PDF de anexo en Gob.pe para %s...", norma.numero_ds)
            gobpe_pdfs = find_gobpe_pdf_for_ds(norma.numero_ds)
            if gobpe_pdfs:
                distritos, metodo = extract_distritos_cascade(doc, norma, extra_pdf_urls=gobpe_pdfs)

        norma.metodo_extraccion = metodo
        norma.conteo_extraido = len(distritos)

        # Control de calidad automático contra el conteo declarado en el texto
        issues = [norma.motivo_revision] if norma.motivo_revision else []
        if norma.tipo_acto != "fe_de_erratas":
            if len(distritos) == 0:
                issues.append("0 distritos extraídos en todos los flujos")
            elif norma.conteo_esperado_texto and abs(len(distritos) - norma.conteo_esperado_texto) > 0:
                issues.append(
                    f"Discrepancia de conteo: texto dice {norma.conteo_esperado_texto}, extraídos {len(distritos)}"
                )
            if metodo == "pdf_ocr":
                issues.append("Extraído vía OCR: validar ortografía de nombres")

        if issues:
            norma.requiere_revision = True
            norma.motivo_revision = "; ".join(issues)
            _save_quarantine(doc, norma.numero_ds)

        persist(conn, norma, distritos)

    conn.commit()
    export_csvs(conn)
    conn.close()
    logger.info("Pipeline finalizado. SQLite: %s | CSV vigentes: %s", DB_PATH, CSV_DISTRITOS)


if __name__ == "__main__":
    run_pipeline(lookback_days=90)