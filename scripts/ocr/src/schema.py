"""schema.py -- structured-output contracts and prompts for VLM extraction."""
from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class AttendanceRowExtraction(BaseModel):
    numero_fila: Optional[str] = Field(
        None,
        description="Correlativo escrito en la columna '#' o 'N°', si existe.",
    )
    texto_crudo: Optional[str] = Field(
        None,
        description="Transcripción literal completa de la celda de nombre dentro del marco naranja, sin separar.",
    )
    apellido_paterno: Optional[str] = Field(
        None,
        description="Primer apellido (paterno), incluso si en la hoja se escribió después de los nombres.",
    )
    apellido_materno: Optional[str] = Field(
        None,
        description="Segundo apellido (materno), si está escrito.",
    )
    nombres: Optional[str] = Field(
        None,
        description="Nombre(s) de pila del asistente.",
    )
    dni_crudo: Optional[str] = Field(
        None,
        description="Solo dígitos (y '/' o '?' si hay trazo dudoso). Nunca inventar un 8vo dígito.",
    )
    tipo_doc: Optional[Literal["DNI", "LE", "CE", "OTRO"]] = None
    cargo: Optional[str] = None
    organizacion_ospa: Optional[str] = Field(
        None,
        description="OSPA, asociación, gremio, sindicato o empresa pesquera (si no es entidad pública).",
    )
    institucion: Optional[str] = Field(
        None,
        description="Entidad pública o institución estatal (ej. PRODUCE, MINAM, SERNANP, FONDEPES, Municipalidad).",
    )
    ubicacion_caleta_region: Optional[str] = None
    correo: Optional[str] = None
    celular_crudo: Optional[str] = None
    tiene_firma: bool = Field(
        ...,
        description="True si existe firma o rúbrica en la celda FIRMA de la fila enmarcada.",
    )
    dni_en_celular: bool = Field(
        False,
        description="True si el número en CELULAR es un DNI de 8 dígitos (no inicia en 9) o repite el DNI.",
    )
    texto_desbordado: bool = Field(
        False,
        description="True si algún dato de esta fila ocupa dos renglones o cruza una línea impresa dentro del marco.",
    )
    observacion_visual: Literal[
        "OK",
        "TACHADO",
        "ILEGIBLE",
        "DESBORDADO",
        "FILA_VACIA",
        "FILA_PARCIAL",
        "DNI_ANOMALO",
    ] = "OK"


class HeaderExtractionLiteral(BaseModel):
    """Pass A: tight, temperature=0 literal transcription of the header block."""
    fecha_texto: Optional[str] = Field(
        None,
        description="Texto literal exacto escrito junto a 'Fecha:', o null si está en blanco.",
    )
    lugar_texto: Optional[str] = Field(
        None,
        description="Texto literal exacto escrito junto a 'Lugar:', o null si está en blanco.",
    )
    tema_texto: Optional[str] = Field(
        None,
        description="Texto literal exacto escrito junto a 'Tema:', o null si está en blanco.",
    )


class HeaderExtractionNormalized(BaseModel):
    """Pass B: CLAHE-enhanced crop, temperature=0.2 normalization."""
    fecha_iso: Optional[str] = Field(
        None,
        description="Fecha normalizada a YYYY-MM-DD (ej. '24 NOV 2026' -> '2026-11-24'), o null si está en blanco/ilegible.",
    )
    lugar_normalizado: Optional[str] = Field(
        None,
        description="Lugar normalizado (ej. 'Asoc. Bolichitos Víctor Peña Ormeño - San Andrés, Pisco').",
    )
    tema_normalizado: Optional[str] = Field(
        None,
        description="Tema normalizado (ej. 'Reglamento Ley 31749').",
    )
    confianza_fecha: Literal["alta", "media", "baja"] = "media"


def _enforce_strict_schema(node: dict) -> dict:
    """Recursively enforce OpenAI/OpenRouter strict JSON Schema rules:
    - additionalProperties: False on every object
    - required: includes every key in properties (required even for defaulted fields)
    """
    if not isinstance(node, dict):
        return node

    if node.get("type") == "object" or "properties" in node:
        node["additionalProperties"] = False
        props = node.get("properties", {})
        if isinstance(props, dict):
            node["required"] = list(props.keys())
            for prop_schema in props.values():
                _enforce_strict_schema(prop_schema)

    for def_key in ("$defs", "definitions"):
        if def_key in node and isinstance(node[def_key], dict):
            for def_schema in node[def_key].values():
                _enforce_strict_schema(def_schema)

    for branch_key in ("anyOf", "oneOf", "allOf"):
        if branch_key in node and isinstance(node[branch_key], list):
            for branch in node[branch_key]:
                _enforce_strict_schema(branch)

    if "items" in node and isinstance(node["items"], dict):
        _enforce_strict_schema(node["items"])

    return node


def strict_json_schema(model_cls: type[BaseModel]) -> dict:
    """Build an OpenAI/OpenRouter-compatible strict JSON Schema dict."""
    raw = model_cls.model_json_schema()
    return _enforce_strict_schema(raw)


ROW_SYSTEM_PROMPT = """\
Eres un sistema especialista en transcripción paleográfica y administrativa de \
listas de asistencia manuscritas del Perú (Ministerio de la Producción / OAIPCS).

ESTRUCTURA VISUAL DE LA IMAGEN:
- Arriba aparece la barra con los nombres de columnas de esa hoja.
- Debajo aparece la ventana de la tabla con la FILA OBJETIVO encerrada en un \
MARCO NARANJA.
- Fuera del marco naranja pueden verse trazos tenues/difuminados de filas vecinas: \
IGNÓRALOS por completo y nunca tomes celdas de ellos.
- Dentro del marco naranja puede haber texto en dos renglones o trazos que cruzan \
una línea horizontal impresa: transcribe TODO lo contenido dentro del marco naranja \
como un único registro y marca texto_desbordado=true.

REGLAS ESTRICTAS DE EXTRACCIÓN (devuelve ÚNICAMENTE el JSON pedido):
1. FIDELIDAD VISUAL: transcribe solo los trazos visibles. Nunca completes nombres, \
apellidos ni números a partir de lo que "suene plausible". Usa '?' en lugar de un \
dígito ilegible (ej. "2228?945").
2. NOMBRES Y APELLIDOS PERUANOS:
   - En `texto_crudo` copia exactamente lo escrito en la celda de nombre.
   - Luego separa en `apellido_paterno`, `apellido_materno` y `nombres` identificando \
si la hoja usa orden "APELLIDOS Y NOMBRES" (ej. "SOTO YPARRAGUIRRE JULIO CESAR") \
o "NOMBRES Y APELLIDOS" (ej. "KAREM REÁTEGUI DÍAZ").
   - Conserva apellidos compuestos (DE LA CRUZ, DEL ÁGUILA, RÍOS BRAVO DE RUEDA) y \
apellidos peruanos (QUISPE, HUAMÁN, CHACALIAZA, TASAYCO, UCHUYA, ANCHANTE, PISCONTE).
3. DNI / DOCUMENTO:
   - Los DNI peruanos tienen 8 dígitos (pueden iniciar en 0). Si solo hay 7 dígitos \
visibles (Libreta Electoral antigua o cero inicial omitido), transcribe los 7 \
dígitos exactos sin inventar el 8vo, usa tipo_doc="LE" (si parece libreta antigua) o \
"DNI" y marca observacion_visual="DNI_ANOMALO".
   - Si hay 9 dígitos por un trazo extra o una barra "/" (ej. "074518/8"), \
transcribe tal cual y marca observacion_visual="DNI_ANOMALO".
4. ORGANIZACIÓN VS. INSTITUCIÓN:
   - Si el asistente pertenece a una entidad estatal (PRODUCE, MINAM, SERNANP, \
FONDEPES, IMARPE, GORE, Municipalidad), llénalo en `institucion` y deja `organizacion_ospa` en null.
   - Si pertenece a una OSPA, asociación, gremio, sindicato o empresa, llénalo en \
`organizacion_ospa` y deja `institucion` en null. No dupliques el mismo texto en ambos.
5. CELULAR Y CORREO:
   - Los celulares peruanos tienen 9 dígitos e inician en 9. Si en CELULAR aparece un \
DNI de 8 dígitos (no inicia en 9) o se repite el DNI, transcríbelo igual en \
`celular_crudo` y marca `dni_en_celular=true`.
   - Si el encabezado superior no tiene columna CORREO, devuelve `correo=null`.
6. FILAS VACÍAS VS. PARCIALES:
   - Si toda la fila dentro del marco naranja está en blanco (o solo tiene firma sin \
ningún texto ni número), usa observacion_visual="FILA_VACIA".
   - Si tiene algunos datos válidos (ej. nombre y cargo pero sin DNI ni celular, o \
viceversa), extrae lo visible y usa observacion_visual="FILA_PARCIAL".
"""

HEADER_PASS_A_PROMPT = """\
Eres un transcriptor literal de encabezados de listas de asistencia de PRODUCE (Perú).
Extrae el texto EXACTO escrito en los campos 'Fecha:', 'Lugar:' y 'Tema:'.
Si un campo está vacío o en blanco, devuelve null. No corrijas ni normalices nada.
"""

HEADER_PASS_B_PROMPT = """\
Eres un normalizador de encabezados administrativos del sector pesquero del Perú (PRODUCE / OAIPCS).
Lee los campos 'Fecha:', 'Lugar:' y 'Tema:' de la imagen (con contraste mejorado).
- Convierte la fecha a formato ISO YYYY-MM-DD (ej. '03.12.2026' -> '2026-12-03', '24 NOV 2026' -> '2026-11-24', '12/MAY/2026' -> '2026-05-12'). Si el campo Fecha está vacío, devuelve null.
- Corrige errores evidentes de lectura en términos administrativos y geográficos (ej. 'fry 31749' o 'fey 31749' -> 'Reglamento Ley 31749'; 'FONDEPES'; 'PRODUCE'; 'San Andrés, Pisco'; 'Chancay'; 'Ventanilla').
"""