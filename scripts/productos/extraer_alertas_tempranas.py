#!/usr/bin/env python3
"""Extrae y estructura las alertas tempranas de los JSON de `salida_oaipcs`.

Contexto
--------
`piki.py` recorre los PDFs de los entregables y deja un JSON por PDF con
`reportes_extraidos`. La categoría `alerta_temprana` incluye reportes reales,
plantillas, diapositivas de capacitación, filas de tablas-resumen y duplicados.
Este script lee esos JSON (nunca los modifica), separa lo aprovechable del
ruido y produce un CSV con los campos que usa `core.alertas_tempranas` en Neon.

Seguridad
---------
- Sólo lectura de archivos locales: no se conecta a la base ni escribe en ella.
- No sobrescribe la salida si ya existe, salvo `--force`.
- No inventa datos: lo que no aparece en el texto queda vacío y se registra en
  `advertencias`.
- Los descartes se guardan aparte (`descartes.csv`) con el motivo, para auditar
  qué se excluyó y por qué.
- Cuando un mismo reporte aparece extraído de texto y de tabla, se conserva la
  versión de tabla (contenido ordenado) y la otra pasa a descartes.
- La deduplicación conserva la fila más completa y no fusiona alertas numeradas
  distintas (N.° 01, N.° 02, ...).
- `--mask-pii` enmascara teléfonos/correos en actores y en el texto de salida.

Uso
---
    python scripts/productos/extraer_alertas_tempranas.py
    python scripts/productos/extraer_alertas_tempranas.py --force
    python scripts/productos/extraer_alertas_tempranas.py --mask-pii
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

# Reutiliza la normalización de sectorista y periodo del pipeline de productos.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import stats as stats_productos  # noqa: E402

RAIZ = Path(__file__).resolve().parent
ENTRADA_DEFECTO = RAIZ / "salida_oaipcs"
SALIDA_DEFECTO = RAIZ / "salida_alertas_tempranas"
METADATA_JSONS = {"estadisticas_globales.json", "dedup_network.json"}

# ── Vocabulario ──────────────────────────────────────────────────────────────

MESES = {
    "ENE": 1,
    "ENERO": 1,
    "FEB": 2,
    "FEBRERO": 2,
    "MAR": 3,
    "MARZO": 3,
    "ABR": 4,
    "ABRIL": 4,
    "MAY": 5,
    "MAYO": 5,
    "JUN": 6,
    "JUNIO": 6,
    "JUL": 7,
    "JULIO": 7,
    "AGO": 8,
    "AGOSTO": 8,
    "SET": 9,
    "SEP": 9,
    "SETIEMBRE": 9,
    "SEPTIEMBRE": 9,
    "OCT": 10,
    "OCTUBRE": 10,
    "NOV": 11,
    "NOVIEMBRE": 11,
    "DIC": 12,
    "DICIEMBRE": 12,
}

REGIONES = [
    "Amazonas",
    "Áncash",
    "Apurímac",
    "Arequipa",
    "Ayacucho",
    "Cajamarca",
    "Callao",
    "Cusco",
    "Huancavelica",
    "Huánuco",
    "Ica",
    "Junín",
    "La Libertad",
    "Lambayeque",
    "Lima",
    "Loreto",
    "Madre de Dios",
    "Moquegua",
    "Pasco",
    "Piura",
    "Puno",
    "San Martín",
    "Tacna",
    "Tumbes",
    "Ucayali",
]

# Los emojis del formato OAIPCS son marcadores de sección muy fiables.
# Se normaliza U+FE0F (variation selector) antes de comparar.
EMOJI_SECCION = {
    "🔍": "situacion_actual",
    "🔎": "situacion_actual",
    "🏗": "hechos_recientes",
    "📰": "hechos_recientes",
    "👥": "actores_clave",
    "📌": "demandas_inmediatas",
    "⚠": "riesgo",
    "🧭": "acciones_sugeridas",
    "🎯": "acciones_sugeridas",
    "📡": "acciones_oaipcs",
}
EMOJI_RIESGO = {"🔴": "ALTO", "🟠": "MEDIO", "🔵": "BAJO", "🟢": "BAJO"}
EMOJI_METADATA = {"📅": "fecha", "🌍": "ambito", "🌎": "ambito"}
EMOJI_ALERTA = {"🔔", "🚨", "📢"}

# Títulos que en realidad son secciones de informes mensuales, índices o
# resúmenes de mapa, no reportes de alerta.
TITULO_NO_ALERTA_RX = [
    r"^Fuente\s*:",
    r"^Puno\s*\.{3,}",
    r"^para\s+la\s+prevenci[oó]n\b",
    r"^para\s+prevenir\b",
    r"^La\s+identificaci[oó]n\s+temprana\b",
    r"^sobre\s+Paro\b",
    r"^Reporte\s+de\s+alerta\s+temprana\s*[–-]\s*Puno\b",
    r"^Alerta\s+Temprana\s+sobre\s+Paro\b",
    r"^Alerta\s+Temprana\s*\(IA\)",
    r"^Alerta\s+Temprana\s+en\s+desarrollo\b",
    r"^Alerta\s+Temprana\s*\)",
    r"^Reporte\s+de\s+clima\s+social\b",
    r"^\d{1,2}-[A-Za-z]{3}-\d{2}\s+",
]

# Marcadores que delatan plantillas, capacitaciones o resúmenes que no son el
# reporte de alerta en sí.
NOISE_MARKERS = [
    r"\[T[ií]tulo\b",
    r"\[DD\.MMM\.AAAA",
    r"\[Local\s*/\s*Regional\s*/\s*Nacional\]",
    r"\[HH:MM",
    r"Estructura\s*-\s*Reporte\s+de\s+ALERTA\s+TEMPRANA",
    r"Redacci[oó]n\s+de\s+ALERTA\s+TEMPRANA",
    r"Eres\s+un\s+analista\s+de\s+la\s+OAIPCS",
    r"Alerta\s+Temprana\s*\(IA\)",
    r"Alerta\s+temprana\s+en\s+desarrollo",
    r"Alerta\s+temprana\s*,\s*PAR\s*,\s*Clima",
    r"Alerta\s+temprana\s+emitidas\s+y\s+registradas",
    r"GU[IÍ]A\s+DE\s+PREVENCI[OÓ]N",
    r"BREVIARIO\s+CONCEPTUAL",
    r"M[oó]dulo\s+IA",
    r"Marco\s+de\s+Trabajo\s+RODES",
    r"D[ií]a\s+[12]\b",
    r"Riesgo\s+identificado\s+que\s+podr[ií]a\s+escalar\s+si\s+no\s+se\s+interviene",
    r"RR-AAAA-NN",
    r"El\s+reporte\s+regional,\s+clima\s+social\s+y\s+reportes\s+de\s+alerta\s+temprana\s+generados\s+se\s+adjuntan",
    r"Sistematizaci[oó]n\s+de\s+gesti[oó]n\s+de\s+espacios\s+de\s+di[aá]logo",
    r"Lista\s+de\s+Anexos",
    r"Mapa\s+Resumen\s+de\s+\d+\s+Casos\s+Urgentes",
    r"Anexo\s+\d+:\s*Matriz\s+de\s+casos\s+urgentes",
    r"Reporte\s+de\s+alerta\s+temprana\s*[–-]\s*Puno\s*\.{5,}",
    r"Alerta\s+Temprana\s+sobre\s+Paro",
    r"La\s+identificaci[oó]n\s+temprana\s+de\s+la\s+protesta",
    r"para\s+la\s+prevenci[oó]n\s+de\s+conflictos\s+sociales\s+en\s+el\s+Sector",
    r"para\s+prevenir\s+conflictos\s+sociales\s+en\s+el\s+sector",
    r"Asimismo,\s+se\s+sistematiza\s+cada\s+caso",
    r"estado\s+a\s+la\s+fecha\s+de\s+corte\s+del\s+presente\s+informe",
]

# Líneas que indican que terminó el reporte de alerta y empieza otro documento.
STOP_MARKERS = [
    r"^REPORTE\s+DE\s+MONITOREO\b",
    r"^REPORTE\s+DE\s+SEGUIMIENTO\b",
    r"^INFORME\s+N[°º]",

    r"^[“\"]Decenio\s+de\s+la\s+Igualdad",
    r"^M[oó]dulo\s+IA\b",
    r"^Marco\s+de\s+Trabajo\s+RODES",
    r"^\d+\.\d+\s+(?:Monitoreo|Reportes|Gesti[oó]n|Actividades|Resultados)\b",
    r"^Se\s+elaboraron\s+y\s+actualizaron\s+los\s+siguientes\s+Reportes",
    r"^Anexo\s+\d+\s*:",
    r"^Anexo\s+N[°º]",
    r"^\d+\.\s*SISTEMATIZACI[OÓ]N\b",
    r"^\d+\.\s*GESTI[OÓ]N\s+Y\s+SISTEMATIZACI[OÓ]N\b",
    r"^\d+\.\s*BUENAS\s+PR[ÁA]CTICAS\b",
    r"^\d+\.\s*LECCIONES\s+APRENDIDAS\b",
    r"^\d+\.\s*CONCLUSIONES\b",
    r"^\d+\.\s*ANEXOS\b",
    r"^Tabla\s+de\s+gesti[oó]n\b",
    r"^Tabla\s+de\s+buenas\s+pr[áa]cticas\b",
    r"^Tabla\s+de\s+lecciones\s+aprendidas\b",
    r"^Regiones\s+Fecha\s+de\s+espacio\s+de\s+di[áa]logo\b",
]

# Encabezados de sección. Se comparan sobre la línea limpia (sin emojis,
# numeración ni markdown) y en mayúsculas sin tildes.
SECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("situacion_actual", re.compile(r"^(?:SITUACION\s+ACTUAL|RESUMEN\s+EJECUTIVO|RESUMEN)\b")),
    (
        "hechos_recientes",
        re.compile(r"^(?:HECHOS\s+RECIENTES|HECHOS\s+PRINCIPALES|PRINCIPALES\s+HECHOS)\b"),
    ),
    (
        "actores_clave",
        re.compile(r"^(?:ACTORES\s+CLAVES?|ACTORES\s+PRINCIPALES|ACTORES\s+INVOLUCRADOS)\b"),
    ),
    (
        "demandas_inmediatas",
        re.compile(
            r"^(?:DEMANDAS\s+INMEDIATAS|DEMANDAS\s*/\s*POSICIONES|"
            r"DEMANDAS\s+Y\s+POSICIONES|PRINCIPALES\s+DEMANDAS|DEMANDAS\s+CENTRALES)\b"
        ),
    ),
    (
        "riesgo",
        re.compile(r"^(?:RIESGOS?|NIVEL\s+DE\s+RIESGO|POSIBLES\s+RIESGOS)\b"),
    ),
    (
        "acciones_sugeridas",
        re.compile(
            r"^(?:ACCIONES\s+SUGERIDAS|RECOMENDACIONES|ACCIONES\s+OAIPCS|"
            r"ACCIONES\s+EN\s+DESARROLLO|SEGUIMIENTO)\b"
        ),
    ),
]

# Palabras que pueden quedar solas en la línea siguiente cuando el PDF corta un
# encabezado en dos líneas.
CONTINUACION_ENCABEZADO = {
    "CURSO",
    "CLAVE",
    "CLAVES",
    "INMEDIATAS",
    "POSICIONES",
    "RIESGO",
    "RIESGOS",
    "SUGERIDAS",
    "RECOMENDACIONES",
    "ACTUAL",
    "EJECUTIVO",
}

BULLET_RX = re.compile(r"^\s*(?:[-–—•·*]||||o\s+)\s*")
DATE_BULLET_RX = re.compile(
    r"^\s*(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s*[A-Za-zÁÉÍÓÚáéíóú]{3,}\s*\d{4}|"
    r"\d{1,2}\s+de\s+[A-Za-zÁÉÍÓÚáéíóú]+\s+de\s+\d{4})\s*[—–-]"
)
URL_RX = re.compile(r"https?://[^\s<>\"']+")
CASO_RX = re.compile(r"\bCS-(?:[A-Z]{2,4}-){0,3}\d{4}-\d+\b", re.IGNORECASE)
CODIGO_AT_RX = re.compile(r"\bAT-\d{4}-\d+(?:-bis)?\b", re.IGNORECASE)
NUMERO_ALERTA_RX = re.compile(r"\bN\.?\s*[°º]?\s*(\d{1,3})\b", re.IGNORECASE)
RIESGO_RX = re.compile(
    r"\b(CR[IÍ]TICO|INMINENTE|ALTO|INTERMEDIO|MEDIO|BAJO)\b", re.IGNORECASE
)
RIESGO_EN_TEXTO_RX = re.compile(
    r"(?:RIESGO(?:\s+IDENTIFICADO)?|NIVEL\s+DE\s+RIESGO|RIESGO\s+NIVEL)"
    r"\s*[:\-]?\s*(CR[IÍ]TICO|INMINENTE|ALTO|INTERMEDIO|MEDIO(?:\s*[-–]\s*ALTO)?|BAJO)",
    re.IGNORECASE,
)

# Líneas de cabecera de tablas que el extractor de PDF deja sueltas.
LINEAS_RUIDO = {
    "TITULO",
    "TITULO DE REPORTE",
    "RESUMEN EJECUTIVO",
    "CONTENIDO",
    "CONCLUSIONES Y RECOMENDACIONES",
    "TIPO",
    "TIPO DE REPORTE",
    "FECHA REGION",
    "FECHA DE EMISION",
    "AMBITO",
    "REGIONES",
    "CASO URGENTE O CASO GENERAL VINCULADO",
    "NIVEL DE RIESGO",
    "RIESGO",
    "RIESGO ACTUAL",
    "RIESGO INICIAL",
    "PAGINA",
}


# ── Utilidades de texto ──────────────────────────────────────────────────────


def sin_acentos(texto: str) -> str:
    normalizado = unicodedata.normalize("NFKD", texto or "")
    return "".join(c for c in normalizado if not unicodedata.combining(c))


def normalizar_espacios(texto: str) -> str:
    texto = (texto or "").replace("\u00a0", " ").replace("\u200b", "")
    texto = texto.replace("\r\n", "\n").replace("\r", "\n")
    return re.sub(r"[ \t]+", " ", texto)


def limpiar_markdown(texto: str) -> str:
    """Quita marcas de markdown que el PDF conserva en títulos y metadatos."""
    return re.sub(r"[*_`]+", "", texto or "")


def limpiar_titulo(texto: str) -> str:
    texto = normalizar_espacios(texto)
    texto = re.sub(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F]", " ", texto)
    texto = re.sub(r"[*_`#>]+", " ", texto)
    texto = re.sub(r"\s+", " ", texto).strip(" -–—:;|")
    return texto


def normalizar_emoji(texto: str) -> str:
    return (texto or "").replace("\ufe0f", "")


def limpiar_linea_encabezado(linea: str) -> str:
    """Quita emojis, markdown y numeración inicial para reconocer encabezados."""
    s = normalizar_emoji(linea.strip())
    s = re.sub(r"^[\s*_#>\-–—•·]+", "", s)
    s = re.sub(r"^[^\wÁÉÍÓÚÜÑáéíóúüñ]+", "", s)
    s = re.sub(r"^\d+\s*[.)\-–—:]\s*", "", s)
    s = re.sub(r"^[\s*_]+", "", s)
    return s.strip(" *_")


def es_linea_metadata(linea: str) -> bool:
    """Detecta líneas de fecha/ámbito aunque vengan precedidas de emoji."""
    raw = limpiar_markdown(normalizar_emoji(linea.strip()))
    if any(emoji in raw[:5] for emoji in EMOJI_METADATA):
        return True
    limpia = limpiar_linea_encabezado(raw)
    norm = sin_acentos(limpia)
    if re.match(
        r"^(?:Fecha(?:\s+de\s+(?:emisi[oó]n|actualizaci[oó]n))?|Ámbito|Ambito|Alcance|Emisi[oó]n)\s*[:：]",
        norm,
        re.IGNORECASE,
    ):
        return True
    if re.match(
        r"^(?:Fecha(?:\s+de\s+(?:emisi[oó]n|actualizaci[oó]n))?|Ámbito|Ambito|Alcance|Emisi[oó]n)\s*$",
        norm,
        re.IGNORECASE,
    ):
        return True
    if re.match(
        r"^(?:Fecha(?:\s+de\s+(?:emisi[oó]n|actualizaci[oó]n))?|Ámbito|Ambito|Alcance|Emisi[oó]n)\b",
        norm,
        re.IGNORECASE,
    ) and re.search(
        r"\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,}\s+\d{4}|\d{1,2}-[A-Za-z]{3}-\d{2,4}",
        norm,
        re.IGNORECASE,
    ):
        return True
    return False


def es_linea_riesgo_simple(linea: str) -> bool:
    """`RIESGO ALTO` o `⚠ RIESGO: MEDIO` sin cuerpo: parte del título o metadato."""
    limpia = sin_acentos(limpiar_linea_encabezado(linea)).upper()
    if not re.match(r"^(?:RIESGOS?|NIVEL\s+DE\s+RIESGO)\b", limpia):
        return False
    return len(limpia) <= 45


def clave_encabezado(linea: str) -> str | None:
    """Devuelve la sección si la línea es un encabezado reconocible."""
    raw = linea.strip()
    if not raw:
        return None
    # Un viñeta no es encabezado, salvo que sea markdown `*` con un título.
    if re.match(r"^[-–—•·]\s+", raw):
        return None
    if len(raw) > 140:
        return None

    # Primero el emoji: es la señal más limpia del formato OAIPCS.
    raw_emoji = normalizar_emoji(raw)
    for emoji, seccion in EMOJI_SECCION.items():
        if emoji in raw_emoji[:6]:
            return seccion

    limpia = limpiar_linea_encabezado(raw)
    if not limpia:
        return None
    palabras_linea = limpia.split()
    # Una línea de prosa en minúsculas que casualmente empieza con una palabra
    # clave («recomendaciones técnicas para...») no es un encabezado.
    if palabras_linea and palabras_linea[0][0].islower() and len(palabras_linea) > 3:
        return None
    clave = sin_acentos(limpia).upper()
    palabras = clave.split()
    if len(palabras) > 16:
        return None

    for seccion, patron in SECTION_PATTERNS:
        if not patron.search(clave):
            continue
        if seccion == "riesgo":
            # "riesgo de movilización" es prosa, no un encabezado. Sólo se
            # acepta si tras RIESGO viene dos puntos, paréntesis, nivel o fin.
            resto = re.sub(
                r"^(?:RIESGOS?|NIVEL\s+DE\s+RIESGO|POSIBLES\s+RIESGOS)\b",
                "",
                clave,
            ).strip()
            primera = resto.split()[0] if resto.split() else ""
            if primera in {
                "DE",
                "QUE",
                "POR",
                "A",
                "EN",
                "CON",
                "PARA",
                "SI",
                "NO",
                "Y",
                "O",
                "LA",
                "EL",
                "LOS",
                "LAS",
                "UN",
                "UNA",
                "DEL",
                "AL",
                "SE",
                "SU",
                "SUS",
                "ESTE",
                "ESTA",
                "ESTO",
                "COMO",
                "CUANDO",
                "DONDE",
                "MIENTRAS",
                "AUNQUE",
                "SIN",
                "SOBRE",
                "ENTRE",
                "HACIA",
                "HASTA",
                "DESDE",
                "DURANTE",
                "MEDIANTE",
                "SEGUN",
                "TRAS",
                "CONTRA",
                "ANTE",
                "BAJO",
                "CABE",
                "DEBIDO",
                "GRACIAS",
                "PUES",
                "PORQUE",
                "YA",
                "TAMBIEN",
                "ADEMAS",
                "ASIMISMO",
                "EMBARGO",
                "OBSTANTE",
                "CASO",
                "FIN",
                "ELLO",
                "ESO",
                "LO",
                "TRAVES",
                "PARTIR",
                "PESAR",
            }:
                continue
        return seccion
    return None


def es_continuacion_encabezado(linea: str, actual: str) -> bool:
    """Detecta la segunda línea de un encabezado partido por el PDF."""
    norm = sin_acentos(limpiar_linea_encabezado(limpiar_markdown(linea))).upper().strip(" :")
    if not norm:
        return False
    if actual == "hechos_recientes" and norm in {
        "ACCIONES EN CURSO",
        "ACCIONES EN",
        "EN CURSO",
        "CURSO",
    }:
        return True
    if actual == "acciones_sugeridas" and norm in {
        "SUGERIDAS",
        "ACCIONES SUGERIDAS",
        "ACTUALIZADAS",
        "ACCIONES SUGERIDAS ACTUALIZADAS",
    }:
        return True
    if actual == "actores_clave" and norm in {"CLAVE", "CLAVES"}:
        return True
    if actual == "demandas_inmediatas" and norm in {"INMEDIATAS"}:
        return True
    if actual == "situacion_actual" and norm in {"ACTUAL"}:
        return True
    if actual == "riesgo" and norm in {"RIESGO", "RIESGOS", "NIVEL DE RIESGO"}:
        return True
    return False


def es_linea_ruido(linea: str) -> bool:
    limpia = sin_acentos(limpiar_linea_encabezado(linea)).upper().strip(" :")
    return limpia in LINEAS_RUIDO


def es_stop_marker(linea: str) -> bool:
    limpia = linea.strip()
    return any(re.search(patron, limpia, re.IGNORECASE) for patron in STOP_MARKERS)


def normalizar_riesgo(texto: str | None) -> str | None:
    if not texto:
        return None
    t = sin_acentos(texto).upper()
    if re.search(r"\b(CRITICO|INMINENTE|ALTO)\b", t):
        return "Alto"
    if re.search(r"\b(INTERMEDIO|MEDIO)\b", t):
        return "Medio"
    if re.search(r"\bBAJO\b", t):
        return "Bajo"
    return None


def extraer_riesgo_de_linea(linea: str) -> str | None:
    m = RIESGO_RX.search(linea)
    if not m:
        return None
    # Si la línea contiene un rango (MEDIO – ALTO), se conserva el texto crudo.
    return m.group(1).upper()


def parsear_fecha(texto: str, anio_archivo: int | None = None) -> str | None:
    """Convierte fechas del tipo 06OCT2026, 31.05.2026 o 19 de enero de 2026."""
    if not texto:
        return None
    t = normalizar_espacios(texto)

    # DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
    m = re.search(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b", t)
    if m:
        dia, mes, anio = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if anio < 100:
            anio += 2000
        return _fecha_iso(anio, mes, dia)

    # 17-Nov-26, 05-MAY-2026, 27.ABR.2026
    m = re.search(
        r"\b(\d{1,2})\s*[./-]\s*([A-Za-zÁÉÍÓÚáéíóú]{3,})\s*[./-]\s*(\d{2,4})\b",
        t,
    )
    if m:
        dia = int(m.group(1))
        mes = MESES.get(sin_acentos(m.group(2)).upper())
        anio = int(m.group(3))
        if anio < 100:
            anio += 2000
        if mes:
            return _fecha_iso(anio, mes, dia)

    # 06OCT2026, 26SET2026, 07OCT2026
    m = re.search(r"\b(\d{1,2})\s*[.]?\s*([A-Za-zÁÉÍÓÚáéíóú]{3,})\s*[.]?\s*(\d{4})\b", t)
    if m:
        dia = int(m.group(1))
        mes = MESES.get(sin_acentos(m.group(2)).upper())
        anio = int(m.group(3))
        if mes:
            return _fecha_iso(anio, mes, dia)

    # 19 de enero de 2026 / 21 enero 2026
    m = re.search(
        r"\b(\d{1,2})\s+(?:de\s+)?([A-Za-zÁÉÍÓÚáéíóú]+)\s+(?:de\s+)?(\d{4})\b", t
    )
    if m:
        dia = int(m.group(1))
        mes = MESES.get(sin_acentos(m.group(2)).upper())
        anio = int(m.group(3))
        if mes:
            return _fecha_iso(anio, mes, dia)

    # DD/MM sin año: se completa con el año del archivo si se conoce.
    m = re.search(r"\b(\d{1,2})[./-](\d{1,2})\b", t)
    if m and anio_archivo:
        return _fecha_iso(anio_archivo, int(m.group(2)), int(m.group(1)))

    return None


def _fecha_iso(anio: int, mes: int, dia: int) -> str | None:
    try:
        return date(anio, mes, dia).isoformat()
    except ValueError:
        return None


def extraer_urls(texto: str) -> str:
    urls: list[str] = []
    for m in URL_RX.finditer(texto or ""):
        url = m.group(0).rstrip(".,;:)]}>\"'")
        if url and url not in urls:
            urls.append(url)
    return "; ".join(urls)


def extraer_casos(texto: str) -> str:
    casos: list[str] = []
    for m in CASO_RX.finditer(texto or ""):
        codigo = m.group(0).upper()
        if codigo not in casos:
            casos.append(codigo)
    return "; ".join(casos)


def extraer_codigo_legado(texto: str) -> str:
    m = CODIGO_AT_RX.search(texto or "")
    if m:
        return m.group(0).upper()
    m = NUMERO_ALERTA_RX.search(texto or "")
    if m:
        return f"N.° {m.group(1)}"
    return ""


def emojis_detectados(texto: str) -> str:
    """Emojis OAIPCS presentes en el texto, en orden de aparición."""
    norm = normalizar_emoji(texto or "")
    encontrados: list[str] = []
    for emoji in (
        list(EMOJI_ALERTA)
        + list(EMOJI_METADATA)
        + list(EMOJI_SECCION)
        + list(EMOJI_RIESGO)
    ):
        if emoji in norm and emoji not in encontrados:
            encontrados.append(emoji)
    return " ".join(encontrados)


def enmascarar_pii(texto: str) -> str:
    """Enmascara teléfonos y correos para compartir el CSV sin PII."""
    texto = re.sub(r"\b(?:\+?51[\s-]?)?9\d{2}[\s-]?\d{3}[\s-]?\d{3}\b", "[TELÉFONO]", texto)
    texto = re.sub(r"\b\d{7,9}\b", "[TELÉFONO]", texto)
    texto = re.sub(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", "[CORREO]", texto)
    return texto


# ── Metadatos y secciones ────────────────────────────────────────────────────


def _limpiar_titulo_final(titulo: str) -> str:
    """Quita glifos raros al inicio/fin y el prefijo «REPORTE DE ALERTA TEMPRANA»."""
    titulo = re.sub(r"^[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+", "", titulo or "")
    titulo = re.sub(
        r"^(?:REPORTE\s+DE\s+)?ALERTA(?:\s+TEMPRANA)?\s*[-–—:]*\s*",
        "",
        titulo,
        flags=re.IGNORECASE,
    )
    titulo = re.sub(r"\s*[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9)\].,;:]+$", "", titulo)
    return titulo.strip()


def extraer_titulo(texto: str, encabezado: str) -> str:
    lineas = [l.strip() for l in normalizar_espacios(texto).splitlines() if l.strip()]
    inicio = None
    for i, linea in enumerate(lineas[:25]):
        if re.search(r"ALERTA\s+TEMPRANA", sin_acentos(linea), re.IGNORECASE):
            inicio = i
            break
        if (
            re.search(r"ALERTA\s*$", sin_acentos(linea), re.IGNORECASE)
            and i + 1 < len(lineas)
            and re.match(r"^\s*TEMPRANA\b", sin_acentos(lineas[i + 1]), re.IGNORECASE)
        ):
            inicio = i
            break
    if inicio is None:
        return _limpiar_titulo_final(limpiar_titulo(encabezado))[:500]

    partes: list[str] = []
    for linea in lineas[inicio : inicio + 14]:
        if es_linea_metadata(linea):
            break
        if es_linea_riesgo_simple(linea):
            # El nivel de riesgo puede ir en la cabecera (🔴 RIESGO ALTO) y
            # forma parte del título; un encabezado de sección lleva «:».
            if re.search(r"[:：]", linea):
                break
            partes.append(linea)
            continue
        if clave_encabezado(linea):
            break
        if es_linea_ruido(linea):
            continue
        partes.append(linea)

    titulo = " ".join(partes)
    titulo = re.sub(
        r"^.*?ALERTA\s+TEMPRANA\s*(?:N[.°º]\s*\d{1,3}\s*)?[-–—:]*\s*",
        "",
        titulo,
        flags=re.IGNORECASE,
    )

    # Si el PDF pegó el título con la primera sección o con la fecha, se corta.
    titulo = re.split(
        r"\s+(?:\d+\.\s*)?(?:SITUACI[OÓ]N\s+ACTUAL|HECHOS\s+RECIENTES|"
        r"ACTORES\s+CLAVES?|DEMANDAS\s+INMEDIATAS|ACCIONES\s+SUGERIDAS|"
        r"RECOMENDACIONES)\b",
        titulo,
        maxsplit=1,
        flags=re.IGNORECASE,
    )[0]
    titulo = re.split(r"\s+\d+\.\s*RIESGOS?\b|\s+RIESGO\s*[:：]", titulo, maxsplit=1, flags=re.IGNORECASE)[0]
    titulo = re.split(
        r"\s+(?:Fecha(?:\s+de\s+emisi[oó]n)?|Ámbito|Ambito|Alcance)\s*[:\-]",
        titulo,
        maxsplit=1,
        flags=re.IGNORECASE,
    )[0]
    titulo = re.sub(r"^N\.?\s*[°º]?\s*\d{1,3}\s*[-–—:]\s*", "", titulo, flags=re.IGNORECASE)
    titulo = _limpiar_titulo_final(limpiar_titulo(titulo))
    if not titulo:
        titulo = _limpiar_titulo_final(limpiar_titulo(encabezado))
    return titulo[:500]


def extraer_metadata(texto: str, anio_archivo: int | None) -> dict[str, str]:
    lineas = [l.strip() for l in normalizar_espacios(texto).splitlines() if l.strip()]
    fecha = ""
    fecha_texto = ""
    ambito = ""

    for i, linea in enumerate(lineas[:45]):
        linea_limpia = limpiar_markdown(linea)
        norm = sin_acentos(linea_limpia)
        es_fecha = bool(
            re.search(
                r"Fecha(?:\s+de\s+(?:emisi[oó]n|actualizaci[oó]n))?\s*[:\-]",
                norm,
                re.IGNORECASE,
            )
            or re.match(
                r"^Fecha(?:\s+de\s+(?:emisi[oó]n|actualizaci[oó]n))?\s*$",
                norm.strip(),
                re.IGNORECASE,
            )
            or re.match(r"^Emisi[oó]n\s*[:\-]", norm.strip(), re.IGNORECASE)
        ) or ("📅" in normalizar_emoji(linea)[:5])
        es_ambito = bool(re.search(r"(?:Ámbito|Ambito|Alcance)\b", norm, re.IGNORECASE)) or any(
            emoji in normalizar_emoji(linea)[:5] for emoji in ("🌍", "🌎")
        )

        if not fecha and es_fecha:
            candidata = linea_limpia
            if i + 1 < len(lineas) and not re.search(r"\d", candidata):
                candidata += " " + limpiar_markdown(lineas[i + 1])
            fecha_texto = candidata.strip()
            fecha_parseada = parsear_fecha(candidata, anio_archivo) or ""
            if fecha_parseada:
                fecha = fecha_parseada

        if not ambito and es_ambito:
            candidata = linea_limpia
            if i + 1 < len(lineas) and not re.search(r"[.)]$", candidata):
                siguiente = limpiar_markdown(lineas[i + 1])
                if not es_linea_metadata(siguiente) and not clave_encabezado(siguiente):
                    candidata += " " + siguiente
            ambito = candidata

        if fecha and ambito:
            break

    if not fecha:
        # Fallback conservador: sólo una línea que empiece con fecha, no una
        # mención suelta en el cuerpo (p. ej. «Con fecha 07 de mayo...»).
        for linea in lineas[:12]:
            limpia = limpiar_linea_encabezado(linea)
            if re.match(r"^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b", limpia) or re.match(
                r"^\d{1,2}\s+[A-Za-zÁÉÍÓÚáéíóú]{3,}\s+\d{4}\b", limpia
            ):
                fecha = parsear_fecha(limpia, anio_archivo) or ""
                if fecha:
                    fecha_texto = limpia
                    break

    if not fecha:
        # «para hoy, 06 de marzo de 2026»: el día del hecho suele ser la fecha
        # de emisión cuando el reporte no trae línea «Fecha:».
        m = re.search(
            r"(?:hoy|para\s+el|el\s+d[ií]a)\s*,?\s*"
            r"(\d{1,2}\s+de\s+[A-Za-zÁÉÍÓÚáéíóú]+\s+de\s+\d{4})",
            texto[:1500],
            re.IGNORECASE,
        )
        if m:
            fecha = parsear_fecha(m.group(1), anio_archivo) or ""
            if fecha:
                fecha_texto = m.group(0).strip()

    return {
        "fecha_reporte": fecha,
        "fecha_texto": fecha_texto,
        "ambito_linea": ambito,
    }


def parsear_ambito(linea: str) -> dict[str, str]:
    linea = limpiar_markdown(linea)
    if not linea:
        return {
            "ambito_texto": "",
            "ambito_nivel": "",
            "ambito_detalle": "",
            "alcance_sugerido": "",
        }
    m = re.search(r"(?:Ámbito|Ambito|Alcance)\s*[:\-]?\s*(.*)$", linea, re.IGNORECASE)
    texto = (m.group(1) if m else linea).strip()
    texto = re.sub(r"\s+", " ", texto).strip(" .;")

    nivel = ""
    m_nivel = re.match(
        r"^(Local|Regional|Nacional|Distrital|Provincial)\b", sin_acentos(texto), re.IGNORECASE
    )
    if m_nivel:
        nivel = m_nivel.group(1).capitalize()
    elif re.search(r"alcance\s+nacional", sin_acentos(linea), re.IGNORECASE) or re.match(
        r"^nacional\b", sin_acentos(texto), re.IGNORECASE
    ):
        nivel = "Nacional"

    detalle = ""
    m_parent = re.search(r"\(([^)]+)\)", texto)
    if m_parent:
        detalle = m_parent.group(1).strip()
    else:
        detalle = re.sub(
            r"^(?:Local|Regional|Nacional|Distrital|Provincial)\b\s*[-–—:]?\s*",
            "",
            texto,
            flags=re.IGNORECASE,
        ).strip()

    alcance = {
        "Local": "Distrito",
        "Distrital": "Distrito",
        "Provincial": "Región",
        "Regional": "Región",
        "Nacional": "Nacional",
    }.get(nivel, "")

    return {
        "ambito_texto": texto,
        "ambito_nivel": nivel,
        "ambito_detalle": detalle,
        "alcance_sugerido": alcance,
    }


def regiones_en_texto(texto: str) -> list[str]:
    """Regiones mencionadas con coincidencia por palabra completa."""
    norm = sin_acentos(texto or "")
    encontradas: list[str] = []
    for nombre in REGIONES:
        patron = r"\b" + re.escape(sin_acentos(nombre)) + r"\b"
        if re.search(patron, norm, re.IGNORECASE) and nombre not in encontradas:
            encontradas.append(nombre)
    return encontradas


def resolver_territorio(
    ambito_detalle: str, ambito_nivel: str, texto_completo: str
) -> dict[str, str]:
    region = ""
    provincia = ""
    distrito = ""
    localidad = ""

    def buscar_region(valor: str) -> str:
        encontradas = regiones_en_texto(valor)
        return encontradas[0] if encontradas else ""

    detalle = (ambito_detalle or "").strip()
    if detalle:
        partes = [p.strip() for p in re.split(r"\s*[,;]\s*", detalle) if p.strip()]
        if len(partes) >= 3:
            distrito, provincia, region = partes[0], partes[1], partes[2]
        elif len(partes) == 2:
            if ambito_nivel == "Provincial":
                provincia, region = partes[0], partes[1]
            elif ambito_nivel == "Distrital":
                distrito, region = partes[0], partes[1]
            else:
                localidad, region = partes[0], partes[1]
        elif len(partes) == 1:
            if buscar_region(partes[0]):
                region = buscar_region(partes[0])
            else:
                localidad = partes[0]

    regiones_mencionadas = regiones_en_texto(texto_completo[:4000])
    if not region:
        region = buscar_region(detalle)
    if not region and len(regiones_mencionadas) == 1:
        region = regiones_mencionadas[0]

    return {
        "region": region,
        "provincia": provincia,
        "distrito": distrito,
        "localidad": localidad,
        "regiones_mencionadas": "; ".join(regiones_mencionadas),
    }


def parsear_items(texto: str) -> list[str]:
    """Convierte un bloque en viñetas/ítems, uniendo líneas partidas por el PDF."""
    lineas = [l.strip() for l in normalizar_espacios(texto).splitlines() if l.strip()]
    items: list[str] = []
    actual: list[str] = []

    def cerrar() -> None:
        if actual:
            item = re.sub(r"\s+", " ", " ".join(actual)).strip(" -–—•·*")
            if item and not es_linea_ruido(item):
                items.append(item)
            actual.clear()

    for linea in lineas:
        if es_linea_ruido(linea):
            continue
        es_inicio = bool(BULLET_RX.match(linea) or DATE_BULLET_RX.match(linea))
        if es_inicio:
            cerrar()
            actual.append(BULLET_RX.sub("", linea, count=1).strip())
        else:
            actual.append(linea)
    cerrar()

    # Si no hubo viñetas y el bloque es una sola línea larga, se conserva.
    return [i for i in items if i]


def parsear_secciones(texto: str) -> tuple[dict[str, str], dict[str, Any]]:
    lineas = normalizar_espacios(texto).splitlines()
    secciones: dict[str, list[str]] = {}
    actual = "preambulo"
    riesgo_linea = ""
    texto_alerta: list[str] = []
    paginas: list[int] = []

    for linea in lineas:
        limpia = linea.strip()
        if not limpia:
            continue
        m_pag = re.search(r"\[\[PAG_(\d+)\]\]", limpia)
        if m_pag:
            paginas.append(int(m_pag.group(1)))
            limpia = re.sub(r"\[\[PAG_\d+\]\]", "", limpia).strip()
            if not limpia:
                continue

        # Cabeceras/pies de página que el PDF intercala en medio del reporte.
        if re.match(
            r"^(?:Oficina\s+de\s+Articulaci[oó]n\s+Intergubernamental|P[aá]g(?:ina)?\.?\s*\d+)",
            sin_acentos(limpia),
            re.IGNORECASE,
        ):
            continue

        if es_stop_marker(limpia):
            break

        # Un segundo reporte dentro del mismo bloque: se corta sólo si la línea
        # parece un encabezado, no si el cuerpo menciona «reporte de alerta
        # temprana» (p. ej. un hecho que cita otro reporte).
        if any(k != "preambulo" for k in secciones) and re.match(
            r"^[^\w\n]{0,5}(?:REPORTE\s+DE\s+)?ALERTA\s+TEMPRANA\b",
            sin_acentos(limpia),
            re.IGNORECASE,
        ):
            break

        if es_linea_metadata(limpia):
            continue

        # «🔴 RIESGO ALTO» en la cabecera del título no es una sección.
        if (
            actual == "preambulo"
            and es_linea_riesgo_simple(limpia)
            and not re.search(r"[:：]", limpia)
        ):
            secciones.setdefault("preambulo", []).append(limpia)
            texto_alerta.append(limpia)
            continue

        # Segunda línea de un encabezado partido (p. ej. «HECHOS RECIENTES Y»
        # + «ACCIONES EN CURSO»): se ignora, no abre otra sección.
        if (
            actual in secciones
            and not secciones[actual]
            and es_continuacion_encabezado(limpia, actual)
        ):
            continue

        # "OAIPCS: continúa monitoreando" es contenido de seguimiento, no un
        # encabezado con cuerpo vacío.
        oaipcs_limpia = limpiar_markdown(limpia).strip()
        if re.match(
            r"^(?:📡\s*)?(?:La\s+)?OAIPCS\b",
            normalizar_emoji(oaipcs_limpia),
            re.IGNORECASE,
        ):
            actual = "acciones_oaipcs"
            secciones.setdefault(actual, []).append(limpia)
            texto_alerta.append(limpia)
            continue

        clave = clave_encabezado(limpia)
        if clave:
            # "Resumen ejecutivo" como cabecera de tabla no es una sección si
            # no trae numeración ni emoji; se descarta como ruido.
            if es_linea_ruido(limpia) and not re.match(r"^\s*\d", limpia) and not any(
                emoji in normalizar_emoji(limpia)[:5] for emoji in EMOJI_SECCION
            ):
                continue
            actual = clave
            secciones.setdefault(actual, [])
            texto_alerta.append(limpia)
            if clave == "riesgo":
                riesgo_linea = limpia
                # Si el encabezado trae el nivel en la misma línea, se guarda
                # como parte del bloque de riesgo.
                if re.search(r"[:：]", limpia):
                    secciones[actual].append(limpia)
            continue

        if es_linea_ruido(limpia):
            continue

        # Línea de continuación de un encabezado cortado por el PDF.
        if actual in secciones and not secciones[actual]:
            if sin_acentos(limpiar_linea_encabezado(limpia)).upper() in CONTINUACION_ENCABEZADO:
                continue

        secciones.setdefault(actual, []).append(limpia)
        texto_alerta.append(limpia)

    resultado: dict[str, str] = {}
    for clave, lineas_sec in secciones.items():
        resultado[clave] = "\n".join(lineas_sec).strip()

    meta = {
        "riesgo_linea": riesgo_linea,
        "pagina_inicio": paginas[0] if paginas else "",
        "pagina_fin": paginas[-1] if paginas else "",
        "texto_alerta": "\n".join(texto_alerta).strip(),
    }
    return resultado, meta


def extraer_riesgo(texto: str, secciones: dict[str, str], riesgo_linea: str) -> tuple[str, str | None]:
    candidatos = [riesgo_linea, secciones.get("riesgo", ""), texto[:4000]]
    for candidato in candidatos:
        if not candidato:
            continue
        m = RIESGO_EN_TEXTO_RX.search(candidato)
        if m:
            crudo = m.group(1).upper()
            return crudo, normalizar_riesgo(crudo)
        m = RIESGO_RX.search(candidato)
        if m:
            crudo = m.group(1).upper()
            return crudo, normalizar_riesgo(crudo)
        # Último recurso: el color del semáforo OAIPCS.
        for emoji, nivel in EMOJI_RIESGO.items():
            if emoji in normalizar_emoji(candidato):
                return nivel, normalizar_riesgo(nivel)
    return "", None


def es_prosa(texto: str) -> bool:
    """Texto narrativo (varias oraciones), no una fila de tabla."""
    limpio = (texto or "").strip()
    if len(limpio) < 200:
        return False
    if sum(1 for c in limpio if c.islower()) < 80:
        return False
    return len(re.findall(r"[.!?](?:\s|$)", limpio)) >= 1


def es_resumen_tabla(texto: str, secciones: dict[str, str]) -> bool:
    """Detecta filas/índices de tabla que no son el reporte completo."""
    t = sin_acentos(texto).upper()
    if "REGIONES" in t and "FECHA DE" in t and "TITULO DE REPORTE" in t:
        return True
    if "ALERTAS TEMPRANAS Y ESCENARIOS DE RIESGO" in t and len(texto) < 2000:
        return True
    if "REPORTE DE MONITOREO" in t and "REPORTE DE CLIMA SOCIAL" in t:
        return True
    if any(secciones.get(k) for k in ("situacion_actual", "hechos_recientes", "riesgo")):
        return False
    # Filas cortas con región/fecha y sin prosa.
    if len(texto) < 700 and not re.search(r"[.;]", texto):
        return True
    return False


def es_ruido(texto: str, secciones: dict[str, str], titulo: str = "") -> tuple[bool, str]:
    t = sin_acentos(texto)
    titulo_norm = sin_acentos(titulo)
    for patron in TITULO_NO_ALERTA_RX:
        if re.search(patron, titulo_norm, re.IGNORECASE):
            return True, "no_es_alerta"
    for patron in NOISE_MARKERS:
        if re.search(patron, t, re.IGNORECASE):
            return True, "plantilla_o_capacitacion"
    if re.search(r"Alerta\s+Temprana\s+en\s+desarrollo", t, re.IGNORECASE):
        return True, "en_desarrollo"
    if es_resumen_tabla(texto, secciones):
        return True, "resumen_tabla"
    if len(texto.strip()) < 80:
        return True, "texto_insuficiente"
    return False, ""


def es_resumen_no_alerta(texto: str) -> bool:
    """Resúmenes que no son una alerta: monitoreo, tablas, informes o plantillas."""
    t = re.sub(r"\s+", " ", sin_acentos(texto or "").upper())
    if "REPORTE DE MONITOREO" in t and "REPORTE DE CLIMA SOCIAL" in t:
        return True
    if "REGIONES" in t and "FECHA DE EMISION" in t and "TITULO DE REPORTE" in t:
        return True
    if "ALERTA TEMPRANA EN DESARROLLO" in t:
        return True
    if "MAPA RESUMEN" in t or "CASOS URGENTES" in t:
        return True
    if "FUENTE: ELABORACION PROPIA" in t:
        return True
    if "ASIMISMO, SE SISTEMATIZA CADA CASO" in t:
        return True
    if "ESTADO A LA FECHA DE CORTE DEL PRESENTE INFORME" in t:
        return True
    if "ALERTA TEMPRANA EMITIDAS Y REGISTRADAS" in t:
        return True
    if "PARA LA PREVENCION DE CONFLICTOS SOCIALES" in t:
        return True
    if "PARA PREVENIR CONFLICTOS SOCIALES" in t:
        return True
    if "LA IDENTIFICACION TEMPRANA DE LA PROTESTA" in t:
        return True
    if "IDENTIFICACION TEMPRANA DE LA PROTESTA" in t:
        return True
    if "REPORTE DE ALERTA TEMPRANA - PUNO" in t and "...." in t:
        return True
    if "ALERTA TEMPRANA SOBRE PARO" in t:
        return True
    if "ALERTA TEMPRANA (IA)" in t:
        return True
    if "DIA 1" in t or "DIA 2" in t or "GUIA DE PREVENCION" in t or "BREVIARIO" in t:
        return True
    if "RIESGO IDENTIFICADO QUE PODRIA ESCALAR" in t or "RR-AAAA-NN" in t:
        return True
    if "REPORTE DE ALERTA TEMPRANA: POSIBLES MEDIDAS" in t:
        return True
    if "TITULO DE REPORTE" in t and "CASO URGENTE O CASO GENERAL VINCULADO" in t:
        return True
    if "REPORTE DE CLIMA SOCIAL" in t:
        return True
    return False


def parsear_tabla_resumen_alerta(texto: str) -> dict[str, str] | None:
    """Extrae la fila de alerta de una tabla con cabecera «Título de Reporte»."""
    t = normalizar_espacios(texto)
    if not re.search(r"T[ií]tulo\s+de\s+Reporte", t, re.IGNORECASE):
        return None
    if not re.search(r"Tipo\s+de\s+reporte", t, re.IGNORECASE):
        return None
    resto = re.split(r"Tipo\s+de\s+reporte", t, maxsplit=1, flags=re.IGNORECASE)[-1]
    resto = re.sub(r"\s+", " ", resto).strip()
    regiones_pat = "|".join(re.escape(r) for r in REGIONES)
    m = re.search(
        rf"^\s*(.+?)\s+(Nacional|{regiones_pat})\s+"
        r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        resto,
        re.IGNORECASE,
    )
    if not m:
        m2 = re.search(r"^\s*(.+?)\s+(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})", resto)
        if not m2:
            return None
        titulo = limpiar_titulo(m2.group(1))
        fecha = parsear_fecha(m2.group(2)) or ""
        if len(titulo) < 10:
            return None
        return {
            "titulo": titulo,
            "fecha": fecha,
            "ambito_texto": "",
            "ambito_nivel": "",
            "alcance_sugerido": "",
            "region": "",
        }

    titulo = limpiar_titulo(m.group(1))
    if len(titulo) < 10:
        return None
    region_txt = m.group(2).strip()
    fecha = parsear_fecha(m.group(3)) or ""
    es_nacional = sin_acentos(region_txt).lower() == "nacional"
    return {
        "titulo": titulo,
        "fecha": fecha,
        "ambito_texto": region_txt,
        "ambito_nivel": "Nacional" if es_nacional else "",
        "alcance_sugerido": "Nacional" if es_nacional else "",
        "region": "" if es_nacional else region_txt,
    }


def parsear_fila_tabla_tipos(contenido: str, anio_archivo: int | None) -> dict[str, str] | None:
    """Parsea una fila de la tabla «Reporte alertas y monitoreos desarrollados».

    El contenido viene como: Tipo de reporte / Región / Fecha / Caso / Título.
    """
    lineas = [l.strip() for l in normalizar_espacios(contenido).splitlines() if l.strip()]
    if len(lineas) < 4:
        return None
    fecha_idx = None
    for i, linea in enumerate(lineas):
        if parsear_fecha(linea, anio_archivo):
            fecha_idx = i
            break
    if fecha_idx is None:
        return None
    fecha = parsear_fecha(lineas[fecha_idx], anio_archivo) or ""
    region = lineas[fecha_idx - 1] if fecha_idx >= 1 else ""
    caso = lineas[fecha_idx + 1] if fecha_idx + 1 < len(lineas) else ""
    titulo = " ".join(lineas[fecha_idx + 2 :]) if fecha_idx + 2 < len(lineas) else ""
    if not titulo:
        titulo = caso
        caso = ""
    titulo = limpiar_titulo(titulo)
    titulo = re.sub(
        r"^(?:REPORTE\s+DE\s+)?ALERTA\s+TEMPRANA\s*[-–—:]*\s*",
        "",
        titulo,
        flags=re.IGNORECASE,
    )
    titulo = re.sub(r"^[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+", "", titulo).strip()
    if len(titulo) < 5:
        return None
    return {
        "titulo": titulo,
        "fecha": fecha,
        "region": region,
        "caso": caso,
    }


def parsear_resumen_alerta(
    contenido: str,
    encabezado: str,
    archivo: Path,
    indice: int,
    input_dir: Path,
    mask_pii: bool,
    carpeta: str,
    pdf: str,
    reporte: dict[str, Any],
) -> dict[str, Any] | None:
    """Convierte una fila-resumen de alerta (sin emojis/secciones) en fila CSV."""
    if es_resumen_no_alerta(contenido) or es_resumen_no_alerta(
        reporte.get("contenido") or ""
    ):
        return None
    info_entregable = stats_productos.extraer_info_entregable(pdf, carpeta)
    anio_archivo = info_entregable.get("anio")
    t = normalizar_espacios(contenido)

    tabla = None
    if reporte.get("origen_extraccion") == "tabla" and reporte.get("tipo_reporte"):
        fila_tabla = parsear_fila_tabla_tipos(contenido, anio_archivo)
        if fila_tabla is not None:
            tabla = {
                "titulo": fila_tabla["titulo"],
                "fecha": fila_tabla["fecha"],
                "ambito_texto": fila_tabla["region"],
                "ambito_nivel": "",
                "alcance_sugerido": "",
                "region": fila_tabla["region"],
            }
    if tabla is None:
        tabla = parsear_tabla_resumen_alerta(contenido)

    if tabla is not None:
        titulo = tabla["titulo"]
        fecha = tabla["fecha"]
        region = tabla["region"]
        regiones = [region] if region else []
        ambito_texto_val = tabla["ambito_texto"]
        ambito_nivel_val = tabla["ambito_nivel"]
        alcance_val = tabla["alcance_sugerido"]
    else:
        # Corta metadatos y el inicio de otras secciones que el PDF pegó al título.
        t_titulo = re.split(
            r"\s+(?:Fecha(?:\s+de\s+emisi[oó]n)?|Ámbito|Ambito|Alcance)\s*[:：]",
            t,
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0]
        t_titulo = re.split(
            r"\s+Reporte\s+de\s+alerta\s+temprana\b",
            t_titulo,
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0]
        t_titulo = re.split(
            r"\s+Alertas\s+tempranas\s+y\s+escenarios\s+de\s+riesgo\b",
            t_titulo,
            maxsplit=1,
            flags=re.IGNORECASE,
        )[0]
        ocurrencias = list(re.finditer(r"Alerta\s+Temprana", t_titulo, re.IGNORECASE))
        if len(ocurrencias) >= 2:
            t_titulo = t_titulo[: ocurrencias[1].start()]

        lineas = [l.strip() for l in t_titulo.splitlines() if l.strip()]
        partes: list[str] = []
        for linea in lineas:
            limpia = limpiar_linea_encabezado(linea)
            if not limpia:
                continue
            if re.match(
                r"^(?:Alerta\s+Temprana|Alerta|Caso\s+General|Caso\s+urgente.*|"
                r"Ninguno(?:\s*[-–—]\s*caso\s+general)?|No\s+vinculado|"
                r"Vinculado|Reuni[oó]n\s+de\s+COPREGESCON|Regiones|Fecha\s+de\s+Emisi[oó]n|"
                r"T[ií]tulo\s+de\s+Reporte|Tipo\s+de\s+reporte|"
                r"A\d(?:,\s*A\d)*\s+y\s+A\d)$",
                sin_acentos(limpia),
                re.IGNORECASE,
            ):
                continue
            if parsear_fecha(limpia, anio_archivo) and len(limpia) < 25:
                continue
            if regiones_en_texto(limpia) and len(limpia) < 30:
                continue
            partes.append(linea)

        titulo = limpiar_titulo(" ".join(partes))
        titulo = re.sub(
            r"^(?:REPORTE\s+DE\s+)?ALERTA\s+TEMPRANA\s*[-–—:]*\s*",
            "",
            titulo,
            flags=re.IGNORECASE,
        )
        titulo = re.sub(r"^[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+", "", titulo).strip()
        if len(titulo) < 10 or titulo.upper() in {"ALERTA TEMPRANA", "ALERTA", "PLANTON DE"}:
            return None
        if titulo.upper().split()[-1] in {
            "DE",
            "DEL",
            "LA",
            "EL",
            "EN",
            "POR",
            "PARA",
            "CON",
            "Y",
            "O",
            "A",
            "AL",
        }:
            return None

        fecha = parsear_fecha(t, anio_archivo) or ""
        regiones = regiones_en_texto(t)
        region = regiones[0] if regiones else ""
        ambito_texto_val = region
        ambito_nivel_val = ""
        alcance_val = ""

    if len(titulo) < 10 or titulo.upper() in {"ALERTA TEMPRANA", "ALERTA", "PLANTON DE"}:
        return None
    if titulo.upper().split()[-1] in {
        "DE",
        "DEL",
        "LA",
        "EL",
        "EN",
        "POR",
        "PARA",
        "CON",
        "Y",
        "O",
        "A",
        "AL",
    }:
        return None

    nivel_riesgo_texto, nivel_riesgo = extraer_riesgo(t, {}, "")

    advertencias = [
        "sin_situacion_actual",
        "sin_hechos_recientes",
        "sin_actores_clave",
        "sin_demandas_inmediatas",
        "sin_acciones_sugeridas",
        "sin_acciones_oaipcs",
    ]
    if not fecha:
        advertencias.insert(0, "sin_fecha")
    if not ambito_texto_val:
        advertencias.insert(0, "sin_ambito")
    if not nivel_riesgo_texto:
        advertencias.append("sin_riesgo")

    campos_clave = [bool(titulo), bool(fecha), bool(ambito_texto_val), bool(nivel_riesgo_texto)]
    confianza = round(sum(campos_clave) / 9, 2)

    id_fuente = "AT-PDF-" + hashlib.sha1(
        f"{archivo.relative_to(input_dir)}|{indice}|{encabezado}".encode("utf-8")
    ).hexdigest()[:12]
    huella = hashlib.sha1(
        f"{sin_acentos(titulo).lower()}|".encode("utf-8")
    ).hexdigest()[:16]
    os_match = re.search(r"(?:O[_ ]?S|OS)\s*(\d{3,4}(?:-\d{4})?)", pdf, re.IGNORECASE)
    fuente_descripcion = (
        f"O/S N.° {os_match.group(1)} · {carpeta} · {pdf}"
        if os_match
        else f"{carpeta} · {pdf}"
    )
    texto_salida = enmascarar_pii(t) if mask_pii else t
    titulo_salida = enmascarar_pii(titulo) if mask_pii else titulo

    return {
        "id_fuente": id_fuente,
        "huella": huella,
        "codigo_legado": extraer_codigo_legado(titulo + "\n" + t[:1200]),
        "titulo": titulo_salida,
        "fecha_reporte": fecha,
        "fecha_texto": "",
        "ambito_texto": ambito_texto_val,
        "ambito_nivel": ambito_nivel_val,
        "ambito_detalle": region or ambito_texto_val,
        "alcance_sugerido": alcance_val,
        "region": region,
        "provincia": "",
        "distrito": "",
        "localidad": "",
        "regiones_mencionadas": "; ".join(regiones) or (ambito_texto_val if ambito_nivel_val == "Nacional" else ""),
        "caso_codigo": extraer_casos(t),
        "sectorista": info_entregable.get("sectorista", ""),
        "periodo_archivo": info_entregable.get("etiqueta_periodo", ""),
        "situacion_actual": "",
        "hechos_recientes": "",
        "actores_clave": "[]",
        "demandas_inmediatas": "[]",
        "nivel_riesgo_texto": nivel_riesgo_texto,
        "nivel_riesgo_normalizado": nivel_riesgo or "",
        "descripcion_riesgo": "",
        "riesgos_json": "[]",
        "acciones_sugeridas_json": "[]",
        "acciones_oaipcs": "",
        "fuente_tipo": "Entregable de locador de servicios",
        "fuente_descripcion": fuente_descripcion,
        "fuente_url": extraer_urls(t),
        "origen_dato": "AVISA_HISTORICO",
        "origen_fuente": "PDF_OAIPCS",
        "visibilidad": "interna",
        "nivel_clasificacion": 2,
        "es_validado_humano": False,
        "confianza_extraccion": confianza,
        "estado_extraccion": "revisar",
        "tipo_extraccion": "resumen",
        "emojis_detectados": emojis_detectados(t),
        "advertencias": "; ".join(advertencias),
        "carpeta": carpeta,
        "archivo_pdf": pdf,
        "reporte_idx": indice,
        "pagina_inicio": "",
        "pagina_fin": "",
        "cluster_id": reporte.get("cluster_id", ""),
        "es_duplicado": bool(reporte.get("es_duplicado", False)),
        "duplicado_de_pdf": reporte.get("duplicado_de_pdf", ""),
        "texto_alerta": texto_salida,
        "_origen_extraccion": reporte.get("origen_extraccion") or "texto",
    }


def _tokens(texto: str) -> set[str]:
    return set(sin_acentos(texto or "").lower().split())


def es_duplicado_de_filas(
    fila: dict[str, Any], filas: list[dict[str, Any]]
) -> dict[str, Any] | None:
    """Busca si la fila ya está en el CSV principal.

    Las alertas completas sólo se comparan por título/fecha muy claros para no
    fusionar alertas distintas del mismo caso. Las filas-resumen admiten
    comparaciones más flexibles (subcadena, tokens y contenido).
    """
    es_resumen = fila.get("tipo_extraccion") == "resumen"
    titulo_fila = fila.get("titulo") or ""
    tn = sin_acentos(titulo_fila).lower()
    tn = re.sub(r"[^a-z0-9]+", " ", tn).strip()
    tn_base = sin_acentos(re.sub(r"\s*\([^)]*\)", "", titulo_fila)).lower()
    tn_base = re.sub(r"[^a-z0-9]+", " ", tn_base).strip()
    tt = _tokens(tn)
    fecha = fila.get("fecha_reporte") or ""
    contenido = sin_acentos(
        (fila.get("situacion_actual") or "") + " " + (fila.get("hechos_recientes") or "")
    ).lower()

    for existente in filas:
        if fila.get("huella") and fila.get("huella") == existente.get("huella"):
            return existente
        titulo_existente = existente.get("titulo") or ""
        en = sin_acentos(titulo_existente).lower()
        en = re.sub(r"[^a-z0-9]+", " ", en).strip()
        en_base = sin_acentos(re.sub(r"\s*\([^)]*\)", "", titulo_existente)).lower()
        en_base = re.sub(r"[^a-z0-9]+", " ", en_base).strip()
        if not tn or not en:
            continue
        # Alertas numeradas distintas (N.° 01, N.° 02, ...) no son duplicados
        # aunque compartan el mismo tema y fechas cercanas.
        codigo_fila = fila.get("codigo_legado") or ""
        codigo_existente = existente.get("codigo_legado") or ""
        if codigo_fila and codigo_existente and codigo_fila != codigo_existente:
            continue
        fecha_e = existente.get("fecha_reporte") or ""
        diff = None
        if fecha and fecha_e:
            try:
                diff = abs((date.fromisoformat(fecha) - date.fromisoformat(fecha_e)).days)
            except ValueError:
                diff = None
        sim = SequenceMatcher(None, tn, en).ratio()
        existente_resumen = existente.get("tipo_extraccion") == "resumen"

        # «Cambio de fecha», «actualización» o «alerta activa» describen un
        # reporte distinto del original aunque compartan casi todo el título.
        frases_actualizacion = ("cambio de fecha", "actualizacion", "alerta activa")
        if any(p in tn for p in frases_actualizacion) != any(
            p in en for p in frases_actualizacion
        ):
            continue

        # Mismo título normalizado: duplicado si la fecha coincide o falta.
        if tn == en and (not fecha or not fecha_e or diff == 0):
            return existente

        if not es_resumen:
            # Título específico contenido en otro (p. ej. una ficha-resumen
            # «Restricciones internacionales a especies de tiburón (Mayo 2026)»
            # frente al reporte completo del mismo tema).
            corto, largo = (tn_base, en_base) if len(tn_base) <= len(en_base) else (en_base, tn_base)
            if len(corto) >= 30 and corto in largo and (diff is None or diff <= 15):
                return existente
            # Una alerta completa reemplaza a un resumen con el mismo título.
            if existente_resumen and (tn == en or (len(tn) > 20 and (tn in en or en in tn))):
                return existente
            if existente_resumen and diff is not None and diff <= 1:
                et = _tokens(en)
                if tt and et:
                    inter = len(et & tt)
                    if inter >= 3 and inter / max(1, len(et)) >= 0.5:
                        return existente
            if existente_resumen and (diff is None or diff == 0):
                et = _tokens(en)
                if tt and et:
                    jaccard = len(tt & et) / len(tt | et)
                    if jaccard >= 0.75:
                        return existente
            if existente_resumen and diff is not None and diff <= 15:
                et = _tokens(en)
                if tt and et:
                    contencion = len(et & tt) / max(1, len(et))
                    if contencion >= 0.9 and len(et) >= 5:
                        return existente
            if sim >= 0.95 and (diff is None or diff <= 1):
                return existente
            if diff is not None and diff <= 1 and len(tn) > 20:
                corto, largo = (tn, en) if len(tn) <= len(en) else (en, tn)
                if corto in largo and len(corto) / max(1, len(largo)) >= 0.7:
                    return existente
            continue

        # Filas-resumen: comparación más flexible.
        # Una alerta de «cambio de fecha», «actualización» o «alerta activa»
        # es distinta del reporte original aunque comparta casi todo el título.
        if es_resumen and any(
            p in tn for p in ("cambio de fecha", "actualizacion", "alerta activa")
        ) and not any(
            p in en for p in ("cambio de fecha", "actualizacion", "alerta activa")
        ):
            continue
        if len(tn) > 20 and (tn in en or en in tn):
            return existente
        if sim >= 0.85 and (diff is None or diff <= 1):
            return existente
        if diff is not None and diff <= 1:
            et = _tokens(en)
            if tt and et:
                inter = len(tt & et)
                if inter >= 3 and inter / max(1, len(tt)) >= 0.5:
                    return existente
        if diff is not None and diff <= 15:
            et = _tokens(en)
            if tt and et:
                contencion = len(tt & et) / max(1, len(tt))
                if contencion >= 0.9 and len(tt) >= 5:
                    return existente
        if diff is None or diff == 0:
            et = _tokens(en)
            if tt and et:
                jaccard = len(tt & et) / len(tt | et)
                if jaccard >= 0.75:
                    return existente
        contenido_e = sin_acentos(
            (existente.get("situacion_actual") or "")
            + " "
            + (existente.get("hechos_recientes") or "")
        ).lower()
        if (
            len(contenido.strip()) > 50
            and len(contenido_e.strip()) > 50
            and SequenceMatcher(None, contenido[:1200], contenido_e[:1200]).ratio() >= 0.8
        ):
            return existente
    return None


# ── Procesamiento ────────────────────────────────────────────────────────────


def procesar_reporte(
    reporte: dict[str, Any],
    archivo: Path,
    indice: int,
    input_dir: Path,
    mask_pii: bool,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    contenido = reporte.get("contenido") or ""
    encabezado = reporte.get("encabezado") or ""
    carpeta = reporte.get("carpeta") or archivo.parent.name
    pdf = reporte.get("archivo_pdf") or archivo.stem

    info_entregable = stats_productos.extraer_info_entregable(pdf, carpeta)
    anio_archivo = info_entregable.get("anio")

    secciones, meta = parsear_secciones(contenido)
    texto_util = meta["texto_alerta"] or contenido
    titulo = extraer_titulo(contenido, encabezado)
    metadata = extraer_metadata(contenido, anio_archivo)

    ruido, motivo = es_ruido(texto_util, secciones, titulo)
    if ruido:
        # Una fila-resumen puede ser una alerta real sin emojis ni secciones.
        # Se intenta parsear antes de descartarla; la deduplicación decide si
        # ya está en el CSV principal.
        if motivo in ("resumen_tabla", "no_es_alerta"):
            resumen = parsear_resumen_alerta(
                texto_util,
                encabezado,
                archivo,
                indice,
                input_dir,
                mask_pii,
                carpeta,
                pdf,
                reporte,
            )
            if resumen is not None:
                return resumen, None
        return None, {
            "carpeta": carpeta,
            "archivo_pdf": pdf,
            "reporte_idx": indice,
            "encabezado": encabezado,
            "motivo": motivo,
            "longitud": len(texto_util),
            "cluster_id": reporte.get("cluster_id", ""),
            "es_duplicado": reporte.get("es_duplicado", False),
            "texto_descartado": enmascarar_pii(contenido) if mask_pii else contenido,
        }

    ambito = parsear_ambito(metadata["ambito_linea"])
    territorio = resolver_territorio(
        ambito["ambito_detalle"], ambito["ambito_nivel"], texto_util
    )

    situacion = secciones.get("situacion_actual", "").strip()
    hechos = secciones.get("hechos_recientes", "").strip()
    actores_texto = secciones.get("actores_clave", "").strip()
    demandas_texto = secciones.get("demandas_inmediatas", "").strip()
    riesgo_texto = secciones.get("riesgo", "").strip()
    acciones_texto = secciones.get("acciones_sugeridas", "").strip()
    acciones_oaipcs = secciones.get("acciones_oaipcs", "").strip()

    # Si el reporte es narrativo y no trae encabezados de sección, el cuerpo
    # posterior a los metadatos se conserva como situación actual. Sólo se
    # acepta si es prosa: una fila de tabla no debe convertirse en narrativa.
    if not situacion:
        cuerpo = secciones.get("preambulo", "").strip()
        if es_prosa(cuerpo):
            # Quita título, metadatos y cabeceras de tabla que quedaron en el
            # preámbulo antes de la primera sección.
            lineas_cuerpo: list[str] = []
            for linea in cuerpo.splitlines():
                limpia = linea.strip()
                if not limpia or es_linea_metadata(limpia) or es_linea_ruido(limpia):
                    continue
                if re.search(r"ALERTA\s+TEMPRANA", sin_acentos(limpia), re.IGNORECASE):
                    continue
                if titulo and sin_acentos(limpia).lower() in sin_acentos(titulo).lower():
                    continue
                lineas_cuerpo.append(limpia)
            situacion = "\n".join(lineas_cuerpo).strip()

    nivel_riesgo_texto, nivel_riesgo = extraer_riesgo(texto_util, secciones, meta["riesgo_linea"])

    actores = parsear_items(actores_texto) if actores_texto else []
    demandas = parsear_items(demandas_texto) if demandas_texto else []
    riesgos = parsear_items(riesgo_texto) if riesgo_texto else []
    acciones = parsear_items(acciones_texto) if acciones_texto else []

    # Limpia el encabezado de riesgo y fragmentos del título que el PDF dejó
    # dentro del bloque de riesgos.
    titulo_norm = sin_acentos(titulo).lower()
    riesgos = [
        r
        for r in riesgos
        if not re.match(
            r"^(?:RIESGOS?|NIVEL\s+DE\s+RIESGO|POSIBLES\s+RIESGOS)\b",
            sin_acentos(limpiar_linea_encabezado(r)).upper(),
        )
        and not (titulo_norm and sin_acentos(r).lower().startswith(titulo_norm))
    ]

    texto_alerta_salida = texto_util
    if mask_pii:
        actores = [enmascarar_pii(a) for a in actores]
        demandas = [enmascarar_pii(d) for d in demandas]
        riesgos = [enmascarar_pii(r) for r in riesgos]
        acciones = [enmascarar_pii(a) for a in acciones]
        situacion = enmascarar_pii(situacion)
        hechos = enmascarar_pii(hechos)
        acciones_oaipcs = enmascarar_pii(acciones_oaipcs)
        texto_alerta_salida = enmascarar_pii(texto_util)

    advertencias: list[str] = []
    if not titulo:
        advertencias.append("sin_titulo")
    if not metadata["fecha_reporte"]:
        advertencias.append("sin_fecha")
    if not ambito["ambito_texto"]:
        advertencias.append("sin_ambito")
    if not situacion:
        advertencias.append("sin_situacion_actual")
    if not hechos:
        advertencias.append("sin_hechos_recientes")
    if not actores:
        advertencias.append("sin_actores_clave")
    if not demandas:
        advertencias.append("sin_demandas_inmediatas")
    if not nivel_riesgo_texto:
        advertencias.append("sin_riesgo")
    if not acciones:
        advertencias.append("sin_acciones_sugeridas")
    if not acciones_oaipcs:
        advertencias.append("sin_acciones_oaipcs")

    campos_clave = [
        bool(titulo),
        bool(metadata["fecha_reporte"]),
        bool(ambito["ambito_texto"]),
        bool(situacion),
        bool(hechos),
        bool(actores),
        bool(demandas),
        bool(nivel_riesgo_texto),
        bool(acciones),
    ]
    confianza = round(sum(campos_clave) / len(campos_clave), 2)
    estado = "ok" if confianza >= 0.65 and titulo and (situacion or hechos) else "revisar"
    secciones_detectadas = sum(
        bool(x)
        for x in [situacion, hechos, actores, demandas, riesgo_texto, acciones_texto]
    )
    if secciones_detectadas >= 3:
        tipo_extraccion = "completo"
    elif situacion and not any([hechos, actores, demandas, riesgo_texto, acciones_texto]):
        tipo_extraccion = "narrativo"
    else:
        tipo_extraccion = "parcial"

    # Si no hay fecha, ámbito, secciones ni riesgo, no es un reporte de alerta
    # aprovechable (es una sección de informe, un índice o una tabla suelta).
    sin_secciones = not any(
        [situacion, hechos, actores, demandas, nivel_riesgo_texto, acciones, acciones_oaipcs]
    )
    if (
        confianza < 0.25
        or (sin_secciones and len(titulo) < 20)
        or not any(
            [
                metadata["fecha_reporte"],
                ambito["ambito_texto"],
                situacion,
                hechos,
                nivel_riesgo_texto,
                actores,
                demandas,
                acciones,
            ]
        )
    ):
        resumen = parsear_resumen_alerta(
            texto_util,
            encabezado,
            archivo,
            indice,
            input_dir,
            mask_pii,
            carpeta,
            pdf,
            reporte,
        )
        if resumen is not None:
            return resumen, None
        return None, {
            "carpeta": carpeta,
            "archivo_pdf": pdf,
            "reporte_idx": indice,
            "encabezado": encabezado,
            "motivo": "no_es_alerta",
            "longitud": len(texto_util),
            "cluster_id": reporte.get("cluster_id", ""),
            "es_duplicado": reporte.get("es_duplicado", False),
            "texto_descartado": enmascarar_pii(contenido) if mask_pii else contenido,
        }

    caso_codigo = extraer_casos(texto_util)
    codigo_legado = extraer_codigo_legado(titulo + "\n" + texto_util[:1200])
    fuente_url = extraer_urls(texto_util)
    os_match = re.search(r"(?:O[_ ]?S|OS)\s*(\d{3,4}(?:-\d{4})?)", pdf, re.IGNORECASE)
    fuente_descripcion = (
        f"O/S N.° {os_match.group(1)} · {carpeta} · {pdf}"
        if os_match
        else f"{carpeta} · {pdf}"
    )

    id_fuente = "AT-PDF-" + hashlib.sha1(
        f"{archivo.relative_to(input_dir)}|{indice}|{encabezado}".encode("utf-8")
    ).hexdigest()[:12]
    huella = hashlib.sha1(
        f"{sin_acentos(titulo).lower()}|{sin_acentos(situacion[:300]).lower()}".encode(
            "utf-8"
        )
    ).hexdigest()[:16]

    fila: dict[str, Any] = {
        "id_fuente": id_fuente,
        "huella": huella,
        "codigo_legado": codigo_legado,
        "titulo": titulo,
        "fecha_reporte": metadata["fecha_reporte"],
        "fecha_texto": metadata.get("fecha_texto", ""),
        "ambito_texto": ambito["ambito_texto"],
        "ambito_nivel": ambito["ambito_nivel"],
        "ambito_detalle": ambito["ambito_detalle"],
        "alcance_sugerido": ambito["alcance_sugerido"],
        "region": territorio["region"],
        "provincia": territorio["provincia"],
        "distrito": territorio["distrito"],
        "localidad": territorio["localidad"],
        "regiones_mencionadas": territorio.get("regiones_mencionadas", ""),
        "caso_codigo": caso_codigo,
        "sectorista": info_entregable.get("sectorista", ""),
        "periodo_archivo": info_entregable.get("etiqueta_periodo", ""),
        "situacion_actual": situacion,
        "hechos_recientes": hechos,
        "actores_clave": json.dumps(actores, ensure_ascii=False),
        "demandas_inmediatas": json.dumps(demandas, ensure_ascii=False),
        "nivel_riesgo_texto": nivel_riesgo_texto,
        "nivel_riesgo_normalizado": nivel_riesgo or "",
        "descripcion_riesgo": "\n".join(riesgos),
        "riesgos_json": json.dumps(
            [
                {"orden": i + 1, "descripcion": r, "nivel_riesgo_codigo": None}
                for i, r in enumerate(riesgos)
            ],
            ensure_ascii=False,
        ),
        "acciones_sugeridas_json": json.dumps(
            [
                {"orden": i + 1, "accion": a, "origen": "EXTRACCION_PDF"}
                for i, a in enumerate(acciones)
            ],
            ensure_ascii=False,
        ),
        "acciones_oaipcs": acciones_oaipcs,
        "fuente_tipo": "Entregable de locador de servicios",
        "fuente_descripcion": fuente_descripcion,
        "fuente_url": fuente_url,
        "origen_dato": "AVISA_HISTORICO",
        "origen_fuente": "PDF_OAIPCS",
        "visibilidad": "interna",
        "nivel_clasificacion": 2,
        "es_validado_humano": False,
        "confianza_extraccion": confianza,
        "estado_extraccion": estado,
        "tipo_extraccion": tipo_extraccion,
        "emojis_detectados": emojis_detectados(texto_util),
        "advertencias": "; ".join(advertencias),
        "carpeta": carpeta,
        "archivo_pdf": pdf,
        "reporte_idx": indice,
        "pagina_inicio": meta["pagina_inicio"],
        "pagina_fin": meta["pagina_fin"],
        "cluster_id": reporte.get("cluster_id", ""),
        "es_duplicado": bool(reporte.get("es_duplicado", False)),
        "duplicado_de_pdf": reporte.get("duplicado_de_pdf", ""),
        "texto_alerta": texto_alerta_salida,
        "_origen_extraccion": reporte.get("origen_extraccion") or "texto",
    }
    return fila, None


TIPO_PRIORIDAD = {"completo": 4, "parcial": 3, "narrativo": 2, "resumen": 1}
ORIGEN_PRIORIDAD = {"tabla": 2, "texto": 1}


def calidad_fila(fila: dict[str, Any]) -> tuple[int, int, float]:
    """Prioriza alertas completas y, a igualdad, las extraídas de tablas."""
    return (
        TIPO_PRIORIDAD.get(fila.get("tipo_extraccion", ""), 0),
        ORIGEN_PRIORIDAD.get(fila.get("_origen_extraccion", "texto"), 1),
        float(fila.get("confianza_extraccion") or 0),
    )


def normalizar_clave_titulo(texto: str) -> str:
    t = sin_acentos(texto or "").lower()
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def cargar_tipos_tabla(input_dir: Path) -> dict[tuple[str, str], str]:
    """Mapa (título normalizado, fecha) -> Tipo de reporte de las tablas.

    Sirve para descartar filas de texto que en realidad son «Reporte rápido»,
    «Clima Social», etc. según la columna Tipo de reporte del PDF.
    """
    tipos: dict[tuple[str, str], str] = {}
    for archivo in sorted(input_dir.rglob("*.json")):
        if archivo.name in METADATA_JSONS:
            continue
        try:
            data = json.loads(archivo.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        for reporte in data.get("reportes_extraidos", []):
            if reporte.get("origen_extraccion") != "tabla":
                continue
            tipo = reporte.get("tipo_reporte") or ""
            if not tipo:
                continue
            titulo = reporte.get("encabezado") or ""
            fecha = parsear_fecha(reporte.get("contenido") or "") or ""
            tipos[(normalizar_clave_titulo(titulo), fecha)] = tipo
    return tipos


def cargar_reportes(input_dir: Path) -> list[tuple[Path, int, dict[str, Any]]]:
    reportes: list[tuple[Path, int, dict[str, Any]]] = []
    for archivo in sorted(input_dir.rglob("*.json")):
        if archivo.name in METADATA_JSONS:
            continue
        try:
            data = json.loads(archivo.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            print(f"[AVISO] No se pudo leer {archivo}: {exc}", file=sys.stderr)
            continue
        for indice, reporte in enumerate(data.get("reportes_extraidos", [])):
            if reporte.get("categoria") == "alerta_temprana":
                reportes.append((archivo, indice, reporte))
    return reportes


def escribir_csv(path: Path, filas: list[dict[str, Any]], columnas: list[str]) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=columnas,
            extrasaction="ignore",
            quoting=csv.QUOTE_ALL,
            lineterminator="\n",
        )
        writer.writeheader()
        writer.writerows(filas)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extrae alertas tempranas de los JSON de salida_oaipcs a CSV."
    )
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=ENTRADA_DEFECTO,
        help=f"Carpeta con los JSON de piki.py (default: {ENTRADA_DEFECTO})",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=SALIDA_DEFECTO,
        help=f"Carpeta de salida (default: {SALIDA_DEFECTO})",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Sobrescribe los CSV existentes en la carpeta de salida.",
    )
    parser.add_argument(
        "--incluir-duplicados",
        action="store_true",
        help="Incluye reportes marcados como duplicados por piki.py.",
    )
    parser.add_argument(
        "--mask-pii",
        action="store_true",
        help="Enmascara teléfonos y correos en actores y texto de salida.",
    )
    args = parser.parse_args()

    input_dir = args.input_dir.resolve()
    out_dir = args.out_dir.resolve()
    if not input_dir.is_dir():
        raise SystemExit(f"No existe la carpeta de entrada: {input_dir}")

    csv_path = out_dir / "alertas_tempranas.csv"
    descartes_path = out_dir / "descartes.csv"
    resumen_path = out_dir / "resumen.json"
    if not args.force and (csv_path.exists() or descartes_path.exists() or resumen_path.exists()):
        raise SystemExit(
            f"La salida ya existe en {out_dir}. Usa --force para sobrescribirla."
        )

    reportes = cargar_reportes(input_dir)
    tipos_tabla = cargar_tipos_tabla(input_dir)
    filas: list[dict[str, Any]] = []
    descartes: list[dict[str, Any]] = []
    motivos = Counter()

    for archivo, indice, reporte in reportes:
        if reporte.get("es_duplicado") and not args.incluir_duplicados:
            descartes.append(
                {
                    "carpeta": reporte.get("carpeta", ""),
                    "archivo_pdf": reporte.get("archivo_pdf", ""),
                    "reporte_idx": indice,
                    "encabezado": reporte.get("encabezado", ""),
                    "motivo": "duplicado_piki",
                    "longitud": len(reporte.get("contenido") or ""),
                    "cluster_id": reporte.get("cluster_id", ""),
                    "es_duplicado": True,
                    "texto_descartado": (
                        enmascarar_pii(reporte.get("contenido") or "")
                        if args.mask_pii
                        else (reporte.get("contenido") or "")
                    ),
                }
            )
            motivos["duplicado_piki"] += 1
            continue

        fila, descarte = procesar_reporte(
            reporte, archivo, indice, input_dir, args.mask_pii
        )
        if descarte:
            descartes.append(descarte)
            motivos[descarte["motivo"]] += 1
            continue
        assert fila is not None

        # Si la fila-resumen coincide con una fila de tabla cuyo Tipo de reporte
        # no es «Alerta temprana» (p. ej. Reporte rápido), no es una alerta.
        if fila.get("tipo_extraccion") == "resumen":
            clave_tabla = (
                normalizar_clave_titulo(fila.get("titulo") or ""),
                fila.get("fecha_reporte") or "",
            )
            tipo_tabla = tipos_tabla.get(clave_tabla)
            if tipo_tabla and "alerta" not in sin_acentos(tipo_tabla).lower():
                descartes.append(
                    {
                        "carpeta": fila["carpeta"],
                        "archivo_pdf": fila["archivo_pdf"],
                        "reporte_idx": fila["reporte_idx"],
                        "encabezado": fila["titulo"],
                        "motivo": "no_es_alerta",
                        "longitud": len(fila["texto_alerta"]),
                        "cluster_id": fila["cluster_id"],
                        "es_duplicado": True,
                        "texto_descartado": fila["texto_alerta"],
                    }
                )
                motivos["no_es_alerta"] += 1
                continue

        # Deduplicación contra el CSV principal: huella, título normalizado,
        # fecha cercana y contenido. Si hay varios duplicados, se conserva la
        # mejor fila (alerta completa y, a igualdad, extraída de tabla).
        duplicados = [f for f in filas if es_duplicado_de_filas(fila, [f]) is not None]
        if duplicados:
            candidatos = duplicados + [fila]
            mejor = max(candidatos, key=calidad_fila)
            for dup in duplicados:
                filas.remove(dup)
                if dup is mejor:
                    continue
                motivo_dup = (
                    "duplicado_resumen"
                    if dup.get("tipo_extraccion") == "resumen"
                    else "duplicado_huella"
                )
                descartes.append(
                    {
                        "carpeta": dup["carpeta"],
                        "archivo_pdf": dup["archivo_pdf"],
                        "reporte_idx": dup["reporte_idx"],
                        "encabezado": dup["titulo"],
                        "motivo": motivo_dup,
                        "longitud": len(dup["texto_alerta"]),
                        "cluster_id": dup["cluster_id"],
                        "es_duplicado": True,
                        "texto_descartado": dup["texto_alerta"],
                    }
                )
                motivos[motivo_dup] += 1
            if mejor is not fila:
                motivo_dup = (
                    "duplicado_resumen"
                    if fila.get("tipo_extraccion") == "resumen"
                    else "duplicado_huella"
                )
                descartes.append(
                    {
                        "carpeta": fila["carpeta"],
                        "archivo_pdf": fila["archivo_pdf"],
                        "reporte_idx": fila["reporte_idx"],
                        "encabezado": fila["titulo"],
                        "motivo": motivo_dup,
                        "longitud": len(fila["texto_alerta"]),
                        "cluster_id": fila["cluster_id"],
                        "es_duplicado": True,
                        "texto_descartado": fila["texto_alerta"],
                    }
                )
                motivos[motivo_dup] += 1
                filas.append(mejor)
                continue
            filas.append(fila)
        else:
            filas.append(fila)

    filas.sort(key=lambda f: (f["fecha_reporte"] or "9999", f["titulo"], f["id_fuente"]))

    columnas = [
        "id_fuente",
        "huella",
        "codigo_legado",
        "titulo",
        "fecha_reporte",
        "fecha_texto",
        "ambito_texto",
        "ambito_nivel",
        "ambito_detalle",
        "alcance_sugerido",
        "region",
        "provincia",
        "distrito",
        "localidad",
        "regiones_mencionadas",
        "caso_codigo",
        "sectorista",
        "periodo_archivo",
        "situacion_actual",
        "hechos_recientes",
        "actores_clave",
        "demandas_inmediatas",
        "nivel_riesgo_texto",
        "nivel_riesgo_normalizado",
        "descripcion_riesgo",
        "riesgos_json",
        "acciones_sugeridas_json",
        "acciones_oaipcs",
        "fuente_tipo",
        "fuente_descripcion",
        "fuente_url",
        "origen_dato",
        "origen_fuente",
        "visibilidad",
        "nivel_clasificacion",
        "es_validado_humano",
        "confianza_extraccion",
        "estado_extraccion",
        "tipo_extraccion",
        "emojis_detectados",
        "advertencias",
        "carpeta",
        "archivo_pdf",
        "reporte_idx",
        "pagina_inicio",
        "pagina_fin",
        "cluster_id",
        "es_duplicado",
        "duplicado_de_pdf",
        "texto_alerta",
    ]
    columnas_descartes = [
        "carpeta",
        "archivo_pdf",
        "reporte_idx",
        "encabezado",
        "motivo",
        "longitud",
        "cluster_id",
        "es_duplicado",
        "texto_descartado",
    ]

    out_dir.mkdir(parents=True, exist_ok=True)
    escribir_csv(csv_path, filas, columnas)
    escribir_csv(descartes_path, descartes, columnas_descartes)

    resumen = {
        "generado_en": date.today().isoformat(),
        "input_dir": str(input_dir),
        "out_dir": str(out_dir),
        "reportes_alerta_temprana": len(reportes),
        "alertas_extraidas": len(filas),
        "alertas_ok": sum(1 for f in filas if f["estado_extraccion"] == "ok"),
        "alertas_revisar": sum(1 for f in filas if f["estado_extraccion"] == "revisar"),
        "descartes": len(descartes),
        "motivos_descarte": dict(sorted(motivos.items())),
        "columnas": columnas,
        "archivos": {
            "alertas": str(csv_path),
            "descartes": str(descartes_path),
            "resumen": str(resumen_path),
        },
    }
    resumen_path.write_text(
        json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print(f"[OK] Reportes alerta_temprana leídos : {len(reportes)}")
    print(f"[OK] Alertas extraídas              : {len(filas)}")
    print(f"     · ok                            : {resumen['alertas_ok']}")
    print(f"     · revisar                       : {resumen['alertas_revisar']}")
    print(f"[OK] Descartes                      : {len(descartes)}")
    for motivo, cantidad in sorted(motivos.items()):
        print(f"     · {motivo:28s}: {cantidad}")
    print(f"[OK] CSV                            : {csv_path}")
    print(f"[OK] Descartes CSV                  : {descartes_path}")
    print(f"[OK] Resumen JSON                   : {resumen_path}")


if __name__ == "__main__":
    main()
