"""schema.py -- structured-output contracts, Qwen3-VL prompts, and dynamic prompt-leakage guardrails."""
from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher
from typing import Literal, Optional, Sequence
from pydantic import BaseModel, Field


class AttendanceRowExtraction(BaseModel):
    numero_fila: Optional[str] = Field(
        None,
        description="Correlativo escrito en la primera columna ('#' o 'N°'), si existe en la hoja.",
    )
    texto_crudo: Optional[str] = Field(
        None,
        description="Transcripción literal exacta de la celda de nombre dentro del marco naranja, sin reordenar.",
    )
    apellido_paterno: Optional[str] = Field(
        None,
        description="Primer apellido (paterno) del asistente, incluso si la plantilla coloca primero los nombres.",
    )
    apellido_materno: Optional[str] = Field(
        None,
        description="Segundo apellido (materno) del asistente, si está escrito.",
    )
    nombres: Optional[str] = Field(
        None,
        description="Nombre(s) de pila del asistente.",
    )
    dni_crudo: Optional[str] = Field(
        None,
        description="Solo dígitos visibles (y '/' o '?' si hay trazo dudoso). Nunca inventar un dígito faltante.",
    )
    tipo_doc: Optional[Literal["DNI", "LE", "CE", "OTRO"]] = None
    cargo: Optional[str] = Field(
        None,
        description="Cargo o función declarada por el participante, si está escrito.",
    )
    organizacion_ospa: Optional[str] = Field(
        None,
        description="Nombre de OSPA, asociación, gremio, sindicato, cooperativa o empresa pesquera (si no es entidad pública).",
    )
    institucion: Optional[str] = Field(
        None,
        description="Nombre o sigla de entidad pública o institución estatal (ministerio, dirección regional, organismo técnico o municipalidad).",
    )
    ubicacion_caleta_region: Optional[str] = Field(
        None,
        description="Caleta, puerto, distrito, provincia o región declarada, si existe esa columna.",
    )
    correo: Optional[str] = Field(
        None,
        description="Correo electrónico manuscrito, o null si está vacío o la plantilla no tiene columna de correo.",
    )
    celular_crudo: Optional[str] = Field(
        None,
        description="Número telefónico/celular manuscrito tal como aparece en la celda.",
    )
    tiene_firma: bool = Field(
        ...,
        description="True si existe firma, rúbrica o huella dentro de la celda FIRMA de la fila enmarcada.",
    )
    dni_en_celular: bool = Field(
        False,
        description="True si el número escrito en CELULAR tiene 8 dígitos (no inicia en 9) o repite el DNI.",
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
        description="Fecha normalizada a formato ISO <YYYY-MM-DD> a partir de lo escrito, o null si está en blanco/ilegible.",
    )
    lugar_normalizado: Optional[str] = Field(
        None,
        description="Lugar leído en la imagen con ortografía clara; null si está en blanco. Prohibido completar o inferir.",
    )
    tema_normalizado: Optional[str] = Field(
        None,
        description="Tema leído en la imagen con ortografía clara; null si está en blanco. Prohibido completar o inferir.",
    )
    confianza_fecha: Literal["alta", "media", "baja"] = "media"


class HeaderExtraction(BaseModel):
    """Single-pass header extraction: literal transcription + ISO normalization."""
    fecha_texto: Optional[str] = Field(
        None,
        description="Texto literal exacto escrito junto a 'Fecha:', o null si está en blanco.",
    )
    fecha_iso: Optional[str] = Field(
        None,
        description="Fecha normalizada a formato ISO <YYYY-MM-DD> a partir de lo escrito, o null si está en blanco/ilegible.",
    )
    lugar: Optional[str] = Field(
        None,
        description="Lugar leído en la imagen con ortografía clara; null si está en blanco. Prohibido completar o inferir.",
    )
    tema: Optional[str] = Field(
        None,
        description="Tema leído en la imagen con ortografía clara; null si está en blanco. Prohibido completar o inferir.",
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


# Qwen3-VL structured prompt:
# - Explicit XML boundaries (<role>, <visual_grounding>, <field_rules>, <abstention_policy>)
# - Zero concrete proper-noun/entity/number instances (only abstract <PLACEHOLDERS>) to eliminate prompt leakage
# - Explicit abstention & boundary-truncation handling
ROW_SYSTEM_PROMPT = """<role>
Eres un extractor paleográfico de precisión para registros manuscritos de asistencia en el Perú.
Devuelve EXCLUSIVAMENTE un objeto JSON válido que cumpla el esquema proporcionado.
</role>

<visual_grounding>
1. La imagen contiene la FILA OBJETIVO delimitada por un MARCO NARANJA. Si existe una franja superior con encabezados impresos, úsala para alinear las columnas.
2. Los encabezados de columna de esta hoja también pueden proporcionarse en el mensaje del usuario dentro de `<column_headers>...</column_headers>`, en orden de izquierda a derecha. Alinea cada celda con su encabezado correspondiente.
3. Ignora por completo cualquier trazo tenue o atenuado fuera del marco naranja; nunca tomes datos de filas vecinas.
4. Si dentro del marco naranja el texto ocupa dos renglones o cruza una línea impresa interna, transcríbelo como un único registro y marca `texto_desbordado=true`.
</visual_grounding>

<field_rules>
1. NOMBRE Y APELLIDOS:
   - Copia en `texto_crudo` exactamente los caracteres visibles en la celda de nombre, sin reordenar.
   - Verifica en `<column_headers>` si la columna indica `<APELLIDOS> Y <NOMBRES>` o `<NOMBRES> Y <APELLIDOS>`, y separa en `apellido_paterno`, `apellido_materno` y `nombres`.
   - Conserva partículas de apellidos compuestos (preposiciones/artículos como `DE`, `DEL`, `DE LA`, `DE LOS`) unidas al apellido correspondiente.
   - Si el margen izquierdo de la imagen amputó el inicio de la celda de nombre, transcribe solo los caracteres visibles y nunca inventes sílabas faltantes.
2. DOCUMENTO DE IDENTIDAD (`dni_crudo` y `tipo_doc`):
   - Un DNI estándar tiene `<8_DIGITOS>` (puede iniciar con `0`). Si hay un dígito dudoso, usa `?` en esa posición.
   - Si solo hay `<7_DIGITOS>` visibles, transcríbelos sin añadir un octavo dígito, asigna `tipo_doc="LE"` o `"DNI"` y marca `observacion_visual="DNI_ANOMALO"`.
   - Si hay `<9_DIGITOS>` o una barra `/` por corrección manuscrita, transcríbelo tal cual y marca `observacion_visual="DNI_ANOMALO"`.
   - Si `<column_headers>` NO incluye una columna de DNI/Documento, devuelve `dni_crudo=null` y `tipo_doc=null`.
3. ENTIDAD (`institucion` vs. `organizacion_ospa`):
   - Entidades del Estado (ministerios, direcciones regionales, organismos públicos, gobiernos regionales o municipalidades) van en `institucion` con `organizacion_ospa=null`.
   - Asociaciones de pescadores, OSPAs, gremios, sindicatos, cooperativas o empresas privadas van en `organizacion_ospa` con `institucion=null`.
   - Nunca dupliques el mismo texto en ambos campos.
4. TELÉFONO Y CORREO:
   - Un celular estándar tiene `<9_DIGITOS_INICIADO_EN_9>`. Si en la celda de celular aparece un número de `<8_DIGITOS>` o se repite el DNI, transcríbelo en `celular_crudo` y marca `dni_en_celular=true`.
   - Si `<column_headers>` no incluye una columna de correo electrónico, devuelve `correo=null`.
</field_rules>

<abstention_policy>
- Transcribe únicamente trazos visibles en la imagen; prohibido adivinar, completar por plausibilidad o copiar texto de estas instrucciones.
- Si la celda de nombre está vacía, `apellido_paterno`, `apellido_materno` y `nombres` deben ser `null` (nunca coloques ahí cargos, entidades, fechas ni títulos).
- Si toda la fila dentro del marco naranja carece de texto y números (o solo tiene firma aislada sin datos), usa `observacion_visual="FILA_VACIA"`.
- Si faltan datos en columnas que SÍ existen en `<column_headers>` de esa hoja, extrae lo visible y marca `observacion_visual="FILA_PARCIAL"`.
- Si la fila tiene todos los campos correspondientes a las columnas visibles de esa plantilla, marca `observacion_visual="OK"`.
</abstention_policy>
"""

HEADER_SYSTEM_PROMPT = """<role>
Eres un transcriptor y normalizador estricto de encabezados administrativos de listas de asistencia.
</role>

<rules>
1. Lee los campos `'Fecha:'`, `'Lugar:'` y `'Tema:'` en la imagen. Si la hoja no tiene esos rótulos, extrae la fecha, lugar y tema del título o banner impreso/manuscrito visible en la cabecera.
2. Copia en `fecha_texto` el texto EXACTO escrito junto a `'Fecha:'` (o la fecha visible en el banner), conservando ortografía, abreviaturas y puntuación originales.
3. Convierte únicamente fechas explícitamente escritas al formato ISO `<YYYY-MM-DD>` en `fecha_iso` (por ejemplo, `<DD.MM.YYYY> -> <YYYY-MM-DD>` o `<DD MES YYYY> -> <YYYY-MM-DD>`). Si no hay fecha escrita, devuelve `null`.
4. Copia en `lugar` y `tema` el texto leído en la imagen con ortografía clara; si están en blanco o ilegibles, devuelve `null`. Prohibido completar, deducir o inventar un lugar o tema ausente. Si la cabecera muestra un título o banner con el patrón `<título> - <lugar>`, usa el texto posterior al guion como `lugar` y el título completo como `tema`.
5. Corrige únicamente errores tipográficos evidentes en `<SIGLA_INSTITUCIONAL_VISIBLE>` o palabras que SÍ estén escritas en la imagen.
</rules>
"""

HEADER_PASS_A_PROMPT = """<role>
Eres un transcriptor literal de encabezados de listas de asistencia administrativas.
</role>

<rules>
1. Extrae el texto EXACTO escrito junto a los rótulos `'Fecha:'`, `'Lugar:'` y `'Tema:'`.
2. Conserva la ortografía, abreviaturas y puntuación originales sin normalizar.
3. Si un campo está vacío, en blanco o ilegible, devuelve `null`. Prohibido inferir o completar texto ausente.
</rules>
"""

HEADER_PASS_B_PROMPT = """<role>
Eres un normalizador estricto de encabezados administrativos de listas de asistencia.
</role>

<rules>
1. Lee los campos `'Fecha:'`, `'Lugar:'` y `'Tema:'` en la imagen con contraste mejorado.
2. Convierte únicamente fechas explícitamente escritas al formato ISO `<YYYY-MM-DD>` (por ejemplo, `<DD.MM.YYYY> -> <YYYY-MM-DD>` o `<DD MES YYYY> -> <YYYY-MM-DD>`). Si no hay fecha escrita, devuelve `null`.
3. Corrige únicamente errores tipográficos evidentes en `<SIGLA_INSTITUCIONAL_VISIBLE>` o palabras que SÍ estén escritas en la imagen.
4. Prohibido completar, deducir o inventar un lugar o tema ausente: si está en blanco o ilegible, devuelve `null`.
</rules>
"""


# ---------------------------------------------------------------------------
# Dynamic N-Gram Prompt-Leakage Detector & Scrubber (zero hardcoded names)
# ---------------------------------------------------------------------------

def _norm_leak_text(text: str) -> str:
    no_acc = "".join(
        c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn"
    )
    cleaned = re.sub(r"[^A-Z0-9\s]", " ", no_acc.upper())
    return re.sub(r"\s+", " ", cleaned).strip()


# Neutral column-header phrases that are already filtered by is_header_noise_row
_NEUTRAL_HEADER_PHRASES = {
    "NOMBRES Y APELLIDOS",
    "APELLIDOS Y NOMBRES",
    "APELLIDO PATERNO",
    "APELLIDO MATERNO",
}


def build_prompt_ngrams(prompts: Sequence[str], min_n: int = 3, max_n: int = 5) -> set[str]:
    """Extract normalized word n-grams dynamically from system prompts."""
    ngrams: set[str] = set()
    for p in prompts:
        # Strip XML tags and <PLACEHOLDERS> before tokenizing
        stripped = re.sub(r"<[^>]+>", " ", p)
        norm = _norm_leak_text(stripped)
        words = norm.split()
        for n in range(min_n, max_n + 1):
            for i in range(len(words) - n + 1):
                gram = " ".join(words[i : i + n])
                if gram not in _NEUTRAL_HEADER_PHRASES:
                    ngrams.add(gram)
    return ngrams


_DEFAULT_ROW_NGRAMS = build_prompt_ngrams([ROW_SYSTEM_PROMPT])
_DEFAULT_HEADER_NGRAMS = build_prompt_ngrams(
    [HEADER_SYSTEM_PROMPT, HEADER_PASS_A_PROMPT, HEADER_PASS_B_PROMPT]
)


def is_prompt_leaked_value(
    value: str | None,
    prompt_ngrams: set[str] | None = None,
    prompts: Sequence[str] | None = None,
) -> bool:
    """Return True if an extracted string echoes a multi-word phrase from the system prompt."""
    if not value or not value.strip():
        return False
    norm_val = _norm_leak_text(value)
    if len(norm_val) < 10 or norm_val in _NEUTRAL_HEADER_PHRASES:
        return False

    grams = prompt_ngrams if prompt_ngrams is not None else (
        build_prompt_ngrams(prompts) if prompts is not None else _DEFAULT_ROW_NGRAMS
    )
    words = norm_val.split()
    if len(words) >= 3:
        for n in range(3, min(6, len(words) + 1)):
            for i in range(len(words) - n + 1):
                if " ".join(words[i : i + n]) in grams:
                    return True

    # Also catch near-exact echoes of any prompt sentence fragment
    for g in grams:
        if abs(len(g) - len(norm_val)) <= 6 and SequenceMatcher(None, norm_val, g).ratio() >= 0.88:
            return True
    return False


# R-2: solo se auditan campos de identidad de persona (nombre propio). Los campos de
# catálogo (cargo, organizacion_ospa, institucion, ubicacion_caleta_region, correo)
# quedan fuera porque su vocabulario se superpone estructuralmente con el prompt.
# Ticket pendiente: chequeo separado de campos de catálogo contra n-gramas puramente
# instructivos y sin fallback de similitud difusa (SequenceMatcher >= 0.88).
_ROW_LEAK_CHECK_FIELDS = (
    "texto_crudo",
    "apellido_paterno",
    "apellido_materno",
    "nombres",
)


def scrub_row_prompt_leakage(
    extraction: AttendanceRowExtraction,
    prompts: Sequence[str] | None = None,
    debug: dict | None = None,
) -> list[str]:
    """Anula los campos de identidad de AttendanceRowExtraction que filtraron texto del prompt.

    R-2: solo revisa campos de identidad de persona. Si se anula un campo y ``debug``
    no es None, guarda el valor original en ``debug["scrubbed_values"][fname]`` para
    auditoría. Devuelve la lista de nombres de campos anulados (vacía si no hubo fuga).
    """
    grams = build_prompt_ngrams(prompts) if prompts is not None else _DEFAULT_ROW_NGRAMS
    leaked_fields: list[str] = []
    for fname in _ROW_LEAK_CHECK_FIELDS:
        val = getattr(extraction, fname, None)
        if isinstance(val, str) and is_prompt_leaked_value(val, prompt_ngrams=grams):
            if debug is not None:
                debug.setdefault("scrubbed_values", {})[fname] = val
            setattr(extraction, fname, None)
            leaked_fields.append(fname)
    return leaked_fields


def scrub_header_prompt_leakage(
    lugar: str | None,
    tema: str | None,
    prompts: Sequence[str] | None = None,
) -> tuple[str | None, str | None, list[str]]:
    """Nullify header lugar/tema if they echoed system prompt text."""
    grams = build_prompt_ngrams(prompts) if prompts is not None else _DEFAULT_HEADER_NGRAMS
    leaked: list[str] = []
    if is_prompt_leaked_value(lugar, prompt_ngrams=grams):
        lugar = None
        leaked.append("lugar")
    if is_prompt_leaked_value(tema, prompt_ngrams=grams):
        tema = None
        leaked.append("tema")
    return lugar, tema, leaked
