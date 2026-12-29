# metadata_parser.py
import re
from datetime import date, timedelta
from typing import Optional

from config import NON_DISASTER_KEYWORDS, NUMEROS_LETRAS, SINAGERD_KEYWORDS
from models import NormaEmergencia, RawNormDocument
from scrapers import parse_spanish_date

DS_PATTERN = re.compile(
    r"DECRETO\s+SUPREMO\s+N\.?[º°]?\s*(\d{1,3}\s*-\s*\d{4}\s*-\s*PCM)", re.I
)
RS_PATTERN = re.compile(
    r"RESOLUCI[ÓO]N\s+SUPREMA\s+N\.?[º°]?\s*(\d{1,3}\s*-\s*\d{4}\s*-\s*PCM)", re.I
)


def _normalize_ds_num(raw_num: str) -> str:
    parts = [p.strip() for p in re.sub(r"\s+", "", raw_num).upper().split("-")]
    return f"{parts[0].zfill(3)}-{parts[1]}-{parts[2]}"


def is_fen_or_disaster_dee(doc: RawNormDocument) -> bool:
    """Filtra estrictamente DEE por desastre/FEN y descarta RS u orden interno."""
    haystack = f"{doc.titulo}\n{doc.text_body}".lower()

    # Descartar Resoluciones Supremas (excepto si es Fe de Erratas de un DS)
    if RS_PATTERN.search(doc.titulo) and "fe de erratas" not in haystack:
        return False

    if "fe de erratas" in haystack and DS_PATTERN.search(f"{doc.titulo}\n{doc.text_body}"):
        return True

    if "estado de emergencia" not in haystack:
        return False

    has_sinagerd = any(k in haystack for k in SINAGERD_KEYWORDS)
    has_security = any(k in haystack for k in NON_DISASTER_KEYWORDS)

    # Si menciona PNP/orden interno sin base SINAGERD, es emergencia de seguridad ciudadana
    if has_security and not has_sinagerd:
        return False

    return has_sinagerd


def _extract_plazo_dias(text: str) -> Optional[int]:
    # Ej: "por el plazo de sesenta (60) días calendario" o "plazo de 60 días calendario"
    m_num = re.search(r"plazo\s+de\s+[^(.\n]{0,35}\(?(\d{1,3})\)?\s+d[íi]as\s+calendario", text, re.I)
    if m_num:
        return int(m_num.group(1))
    for palabra, valor in NUMEROS_LETRAS.items():
        if re.search(rf"plazo\s+de\s+{palabra}\s+d[íi]as\s+calendario", text, re.I):
            return valor
    return None


def _extract_fecha_inicio(text: str, fecha_pub: Optional[date]) -> tuple[Optional[date], Optional[str]]:
    """
    Regla general: día siguiente de publicación en El Peruano.
    Excepción en prórrogas: 'a partir del DD de MES de AAAA'.
    """
    m_exp = re.search(
        r"a\s+partir\s+del\s+(\d{1,2}\s+de\s+[a-záéíóú]+\s+de\s+\d{4})",
        text,
        re.I,
    )
    if m_exp:
        explicit_start = parse_spanish_date(m_exp.group(1))
        if explicit_start:
            return explicit_start, None

    if fecha_pub:
        return fecha_pub + timedelta(days=1), None

    return None, "Sin fecha de publicación ni fecha explícita de inicio"


def _extract_conteo_esperado(text: str) -> Optional[int]:
    # Busca frases como "en 1380 distritos", "en 904 distritos" o "en cinco (5) distritos"
    m = re.search(r"\ben\s+(?:[a-záéíóú\s]{0,25}\()?(\d{1,4})\)?\s+distritos\b", text, re.I)
    if m:
        return int(m.group(1))
    # Resumen del Anexo: "191 PROVINCIAS 1380 DISTRITOS"
    m = re.search(r"\b(\d{1,4})\s+distritos\b", text, re.I)
    if m:
        return int(m.group(1))
    return None


def _classify_peligro_y_causal(text: str) -> tuple[str, str]:
    low = text.lower()
    # La causal real está en la sumilla/título; los considerandos repiten la
    # fórmula legal "peligro inminente o la ocurrencia de un desastre".
    title_m = re.search(r"decreto\s+supremo\s+que\s+.{0,700}", low, re.S)
    scope = title_m.group(0) if title_m else low[:900]
    if "impacto de daños" in scope or "impacto de danos" in scope:
        causal = "impacto_danos"
    elif "peligro inminente" in scope:
        causal = "peligro_inminente"
    elif "impacto de daños" in low or "impacto de danos" in low:
        impacto = low.count("impacto de daños") + low.count("impacto de danos")
        causal = "impacto_danos" if impacto > low.count("peligro inminente") else "peligro_inminente"
    elif "peligro inminente" in low:
        causal = "peligro_inminente"
    elif "desastre" in low:
        causal = "impacto_danos"
    else:
        causal = "desconocido"

    if "déficit hídrico" in low or "deficit hidrico" in low or "sequía" in low:
        peligro = "deficit_hidrico"
    elif "precipitaciones pluviales" in low or "lluvias intensas" in low:
        peligro = "lluvias_intensas"
    elif "movimientos sísmicos" in low or "sismo" in low:
        peligro = "sismo"
    else:
        peligro = "otro_fen"
    return causal, peligro


def parse_norma_metadata(doc: RawNormDocument) -> Optional[NormaEmergencia]:
    combined = f"{doc.titulo}\n{doc.text_body}"
    low = combined.lower()

    matches = [_normalize_ds_num(m) for m in DS_PATTERN.findall(combined)]
    if not matches:
        return None

    is_errata = "fe de erratas" in doc.titulo.lower() or low.startswith("fe de erratas")
    is_prorroga = ("prorroga" in doc.titulo.lower() or "prorróguese" in low or "prorrogar" in low) and not is_errata

    if is_errata:
        tipo_acto = "fe_de_erratas"
        ds_ref = matches[0]
        numero_ds = f"ERRATA-{ds_ref}-{doc.fecha_publicacion or 'S_F'}"
    elif is_prorroga:
        tipo_acto = "prorroga"
        numero_ds = matches[0]
        ds_ref = next((m for m in matches[1:] if m != numero_ds), None)
    else:
        tipo_acto = "declaratoria"
        numero_ds = matches[0]
        ds_ref = None

    causal, peligro = _classify_peligro_y_causal(combined)
    plazo_dias = _extract_plazo_dias(combined)
    fecha_inicio, aviso_fecha = _extract_fecha_inicio(combined, doc.fecha_publicacion)

    # Cómputo inclusivo de días calendario: inicio 4-nov + 60 días = 2-ene (inicio + 59 días)
    fecha_fin = (
        fecha_inicio + timedelta(days=plazo_dias - 1)
        if (fecha_inicio and plazo_dias)
        else None
    )

    motivos = []
    if is_errata:
        motivos.append("Fe de Erratas detectada: aplicar corrección manualmente al DS padre")
    if not doc.fecha_verificada_elperuano:
        motivos.append("Fecha proveniente de Gob.pe; verificar fecha exacta en El Peruano")
    if aviso_fecha:
        motivos.append(aviso_fecha)
    if not is_errata and not plazo_dias:
        motivos.append("No se pudo extraer plazo_dias del texto")

    return NormaEmergencia(
        numero_ds=numero_ds,
        tipo_acto=tipo_acto,
        ds_referenciado=ds_ref,
        causal=causal,
        peligro=peligro,
        fecha_publicacion=doc.fecha_publicacion,
        fecha_inicio_vigencia=fecha_inicio,
        plazo_dias=plazo_dias,
        fecha_fin_vigencia=fecha_fin,
        cuadernillo=doc.cuadernillo,
        url_norma=doc.url_norma,
        url_pdf_anexo=doc.pdf_urls[0] if doc.pdf_urls else None,
        conteo_esperado_texto=_extract_conteo_esperado(combined),
        requiere_revision=bool(motivos),
        motivo_revision="; ".join(motivos),
    )