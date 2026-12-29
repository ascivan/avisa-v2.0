# config.py
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
RAW_DIR = BASE_DIR / "raw_cache"
DB_PATH = BASE_DIR / "dee_fen.sqlite"
CSV_NORMAS = BASE_DIR / "normas_dee_fen.csv"
CSV_DISTRITOS = BASE_DIR / "distritos_dee_fen.csv"

RAW_DIR.mkdir(exist_ok=True)

ELPERUANO_API = "https://busquedas.elperuano.pe/api/v1/elvis"
ELPERUANO_BASE = "https://busquedas.elperuano.pe"
GOBPE_PCM_DS_URL = "https://www.gob.pe/institucion/pcm/normas-legales/tipos/9-decreto-supremo"

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "es-PE,es;q=0.9",
}

# Señales positivas de emergencias climáticas/SINAGERD (FEN)
SINAGERD_KEYWORDS = [
    "sinagerd",
    "ley nº 29664",
    "ley n° 29664",
    "ley n.° 29664",
    "peligro inminente",
    "impacto de daños",
    "precipitaciones pluviales",
    "lluvias intensas",
    "déficit hídrico",
    "deficit hidrico",
    "fenómeno el niño",
    "fenomeno el nino",
    "indeci",
    "cenepred",
    "senamhi",
    "enfen",
    "huaico",
    "deslizamiento",
    "inundaciones",
]

# Señales de exclusión (emergencias de orden interno / seguridad ciudadana)
NON_DISASTER_KEYWORDS = [
    "policía nacional del perú",
    "policia nacional del peru",
    "control del orden interno",
    "fuerzas armadas",
    "establecimientos penitenciarios",
    "inseguridad ciudadana",
    "criminalidad organizada",
    "minería ilegal",
    "mineria ilegal",
    "tráfico ilícito de drogas",
    "derechos constitucionales relativos a la inviolabilidad de domicilio",
]

MESES_ES = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4,
    "mayo": 5, "junio": 6, "julio": 7, "agosto": 8,
    "setiembre": 9, "septiembre": 9, "octubre": 10,
    "noviembre": 11, "diciembre": 12,
}

NUMEROS_LETRAS = {
    "quince": 15, "treinta": 30, "cuarenta y cinco": 45,
    "sesenta": 60, "noventa": 90, "ciento veinte": 120,
}