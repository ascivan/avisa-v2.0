# models.py
from dataclasses import dataclass, field
from datetime import date
from typing import Optional


@dataclass
class RawNormDocument:
    fuente: str                         # "elperuano_api" | "elperuano_pw" | "gobpe_fallback"
    cuadernillo: str                    # "NL" | "EX" | "GOBPE"
    titulo: str
    url_norma: str
    fecha_publicacion: Optional[date]   # Fecha oficial de publicación
    fecha_verificada_elperuano: bool
    html_body: str = ""
    text_body: str = ""
    pdf_urls: list[str] = field(default_factory=list)


@dataclass
class NormaEmergencia:
    numero_ds: str                      # Ej. "149-2026-PCM"
    tipo_acto: str                      # "declaratoria" | "prorroga" | "fe_de_erratas"
    ds_referenciado: Optional[str]      # DS padre si es prórroga o Fe de Erratas
    causal: str                         # "peligro_inminente" | "impacto_danos" | "desconocido"
    peligro: str                        # "lluvias_intensas" | "deficit_hidrico" | "sismo" | "otro_fen"
    fecha_publicacion: Optional[date]
    fecha_inicio_vigencia: Optional[date]
    plazo_dias: Optional[int]
    fecha_fin_vigencia: Optional[date]
    cuadernillo: str
    url_norma: str
    url_pdf_anexo: Optional[str]
    conteo_esperado_texto: Optional[int]
    conteo_extraido: int = 0
    metodo_extraccion: str = "ninguno"  # "html_table" | "pdf_table" | "pdf_ocr" | "inline_art1" | "ninguno"
    requiere_revision: bool = False
    motivo_revision: str = ""


@dataclass
class DistritoEmergencia:
    numero_ds: str
    fecha_publicacion: Optional[date]
    fecha_inicio_vigencia: Optional[date]
    fecha_fin_vigencia: Optional[date]
    departamento: str
    provincia: str
    distrito: str
    alcance_subdistrital: str           # Vacío si aplica a todo el distrito; ej. centro poblado / cuenca
    url_norma: str