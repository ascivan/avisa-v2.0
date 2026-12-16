"""postprocess.py -- deterministic Peruvian-domain guardrails, entity classification, and secondary digit cross-check."""
from __future__ import annotations

import datetime as _dt
import os
import re
import subprocess
import tempfile
import threading
import unicodedata
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from typing import Protocol

import cv2
import numpy as np

RENIEC_WEIGHTS = [3, 2, 7, 6, 5, 4, 3, 2]
TESSERACT_BIN = os.environ.get("OCR_TESSERACT_BIN", "tesseract")
MOBILE_PREFIX = os.environ.get("OCR_MOBILE_PREFIX", "9")
MOBILE_REGEX = re.compile(rf"^{MOBILE_PREFIX}\d{{8}}$")
TRUNCATED_MOBILE_REGEX = re.compile(rf"^{MOBILE_PREFIX}\d{{7}}$")
DNI_REGEX = re.compile(r"^\d{8}$")
# R-8: Carné de Extranjería de 9 dígitos con prefijo 00.
CE_9_DIGITS_REGEX = re.compile(r"^00\d{7}$")
# R-3/R-9/R-10: constantes de advertencia/nota.
POSIBLE_RENGLON_PARTIDO = "POSIBLE_RENGLON_PARTIDO"
FIRMA_DISCREPANCIA_VISUAL = "FIRMA_DISCREPANCIA_VISUAL"
CORREO_DOMINIO_CORREGIDO = "CORREO_DOMINIO_CORREGIDO"
CORREO_SINTAXIS_INVALIDA = "CORREO_SINTAXIS_INVALIDA"
EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
COMMON_EMAIL_DOMAINS = (
    "gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "yahoo.es",
    "live.com", "icloud.com", "msn.com", "facebook.com",
)
SECONDARY_CONFLICT_STRONG_DIFFS = 1
SECONDARY_CONFLICT_WEAK_DIFFS = 2

# Domain language data (Spanish month names). Kept in one place so it can be
# extended/overridden without touching parsing logic.
SPANISH_MONTHS = {
    "ENERO": 1, "FEBRERO": 2, "MARZO": 3, "ABRIL": 4, "MAYO": 5, "JUNIO": 6,
    "JULIO": 7, "AGOSTO": 8, "SETIEMBRE": 9, "SEPTIEMBRE": 9, "OCTUBRE": 10,
    "NOVIEMBRE": 11, "DICIEMBRE": 12,
}
_MONTH_PATTERN = "|".join(sorted(SPANISH_MONTHS, key=len, reverse=True))

# Header labels are the schema's own field names; keep them in one mapping.
HEADER_FIELD_LABELS = {"fecha": "FECHA", "lugar": "LUGAR", "tema": "TEMA"}


def _norm_date_text(text: str) -> str:
    no_acc = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", no_acc.upper()).strip()


def _expand_year(year: int | None) -> int | None:
    if year is None:
        return None
    if year < 100:
        return 2000 + year if year < 70 else 1900 + year
    return year


def _valid_date(year: int | None, month: int, day: int) -> str | None:
    if year is None:
        return None
    try:
        return _dt.date(int(year), int(month), int(day)).isoformat()
    except (ValueError, TypeError):
        return None


def is_valid_iso_date(value: str | None) -> bool:
    if not value or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return False
    try:
        _dt.date.fromisoformat(value)
        return True
    except ValueError:
        return False


def _find_date_match(t: str, default_year: int | None = None):
    """Return (iso, year_inferred, match) for the first date-like span in normalized text."""
    m = re.search(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", t)
    if m:
        return _valid_date(int(m.group(1)), int(m.group(2)), int(m.group(3))), False, m

    m = re.search(r"\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b", t)
    if m:
        return _valid_date(_expand_year(int(m.group(3))), int(m.group(2)), int(m.group(1))), False, m

    m = re.search(rf"\b(\d{{1,2}})\s*(?:DE\s+)?({_MONTH_PATTERN})\s*(?:DEL?\s+)?(\d{{2,4}})?\b", t)
    if m:
        inferred = m.group(3) is None
        year = _expand_year(int(m.group(3))) if m.group(3) else default_year
        return _valid_date(year, SPANISH_MONTHS[m.group(2)], int(m.group(1))), inferred, m

    m = re.search(rf"\b({_MONTH_PATTERN})\s+(\d{{1,2}})\s*(?:DEL?\s+)?(\d{{2,4}})?\b", t)
    if m:
        inferred = m.group(3) is None
        year = _expand_year(int(m.group(3))) if m.group(3) else default_year
        return _valid_date(year, SPANISH_MONTHS[m.group(1)], int(m.group(2))), inferred, m

    return None, False, None


def parse_spanish_date(text: str | None, default_year: int | None = None) -> str | None:
    """Parse the common Spanish date spellings found on attendance sheets into ISO YYYY-MM-DD."""
    if not text:
        return None
    iso, _inferred, _m = _find_date_match(_norm_date_text(text), default_year=default_year)
    return iso


def parse_spanish_month_day(text: str | None) -> str | None:
    """Return 'MM-DD' for a date-like text even when no year is written."""
    iso = parse_spanish_date(text, default_year=2000)
    return iso[5:] if iso else None


def extract_header_metadata_from_text(text: str | None, default_year: int | None = None) -> dict:
    """Salvage Fecha/Lugar/Tema from printed banners or header-noise rows when the VLM returns null.

    Everything is derived from the text itself (labels, date span, trailing dash location,
    leading title) rather than matching specific document phrases."""
    out: dict = {"fecha_iso": None, "fecha_md": None, "lugar": None, "tema": None, "warnings": []}
    if not text or not text.strip():
        return out
    t = _norm_date_text(text)

    def _label(name: str) -> str | None:
        m = re.search(rf"{name}\s*:?\s*(.+?)(?=\s+(?:{'|'.join(HEADER_FIELD_LABELS.values())})\s*:?|$)", t)
        if not m:
            return None
        val = re.sub(r"\s+", " ", m.group(1)).strip(" -:;")
        return val or None

    fecha_txt = _label(HEADER_FIELD_LABELS["fecha"])
    lugar_txt = _label(HEADER_FIELD_LABELS["lugar"])
    tema_txt = _label(HEADER_FIELD_LABELS["tema"])

    if fecha_txt:
        out["fecha_iso"] = parse_spanish_date(fecha_txt, default_year=default_year)
        if out["fecha_iso"] is None:
            out["fecha_md"] = parse_spanish_month_day(fecha_txt)
    if lugar_txt:
        out["lugar"] = lugar_txt.title()
    if tema_txt:
        out["tema"] = tema_txt.title()

    if out["fecha_iso"] is None:
        iso, year_inferred, m = _find_date_match(t, default_year=default_year)
        if iso:
            out["fecha_iso"] = iso
            out["warnings"].append("DATE_FROM_HEADER_TEXT")
            if year_inferred:
                out["warnings"].append("YEAR_INFERRED")
        elif m is not None:
            out["fecha_md"] = parse_spanish_month_day(t)
            out["warnings"].append("DATE_FROM_HEADER_TEXT")
        if m is not None:
            # Derive a trailing location from "<date> - <place>" without hardcoding any phrase.
            if out["lugar"] is None:
                tail = t[m.end():].strip(" -:;")
                if tail and re.fullmatch(r"[A-Z0-9 .]{3,}", tail):
                    out["lugar"] = tail.title()
            # Derive a topic from the leading banner text before the date span.
            if out["tema"] is None:
                lead = re.sub(r"[^A-Z0-9 ]+", " ", t[:m.start()]).strip()
                lead = re.sub(r"\s+", " ", lead)
                if len(lead) >= 3:
                    out["tema"] = lead.title()
    return out


def reniec_check_digit(dni8: str) -> str | None:
    if not re.fullmatch(r"\d{8}", dni8):
        return None
    total = sum(int(d) * w for d, w in zip(dni8, RENIEC_WEIGHTS))
    remainder = total % 11
    check = 11 - remainder
    if check == 10:
        return "K"
    if check == 11:
        return "0"
    return str(check)


@dataclass
class DniTriageResult:
    dni_raw: str | None
    dni_padded_candidate: str | None
    status: str  # "OK_8_DIGITS" | "OK_CE_9_DIGITS" | "PHONE_IN_DNI_CELL" | "ILLEGIBLE_DIGIT" | "NEEDS_REVIEW_7_DIGITS" | "NEEDS_REVIEW_9_DIGITS" | "EMPTY"
    tipo_doc_guess: str | None
    check_digit_expected: str | None = None
    check_digit_valid: bool | None = None


def triage_dni(dni_crudo: str | None) -> DniTriageResult:
    """R-8: clasifica el DNI crudo, incluyendo la rama determinista de CE de 9 dígitos (prefijo 00)."""
    if not dni_crudo:
        return DniTriageResult(None, None, "EMPTY", None)
    cleaned = re.sub(r"[^0-9?]", "", dni_crudo)
    if not cleaned:
        return DniTriageResult(None, None, "EMPTY", None)
    if "?" in cleaned:
        return DniTriageResult(cleaned, cleaned, "ILLEGIBLE_DIGIT", "DNI")
    # R-8: rama determinista para CE de 9 dígitos con prefijo 00, antes de la lógica de móvil/9 dígitos.
    if CE_9_DIGITS_REGEX.fullmatch(cleaned):
        return DniTriageResult(cleaned, None, "OK_CE_9_DIGITS", "CE")
    if len(cleaned) == 8:
        return DniTriageResult(cleaned, cleaned, "OK_8_DIGITS", "DNI")
    if len(cleaned) == 7:
        return DniTriageResult(cleaned, "0" + cleaned, "NEEDS_REVIEW_7_DIGITS", "LE_OR_DNI")
    if len(cleaned) == 9:
        if cleaned.startswith(MOBILE_PREFIX):
            # A Peruvian mobile (9 digits, starts with 9) sitting in the DNI cell. Do NOT truncate it to a
            # fake 8-digit DNI (that is how phones became DNIs in the first run).
            return DniTriageResult(cleaned, None, "PHONE_IN_DNI_CELL", None)
        expected = reniec_check_digit(cleaned[:8])
        valid = (expected is not None and cleaned[8].upper() == expected)
        return DniTriageResult(cleaned, cleaned[:8], "NEEDS_REVIEW_9_DIGITS",
                               "CE_OR_DNI_PLUS_STRAY_DIGIT", expected, valid)
    return DniTriageResult(cleaned, None, f"NEEDS_REVIEW_{len(cleaned)}_DIGITS", "OTRO")


@dataclass
class DniCelularCrossCheck:
    dni_final: str | None
    celular_final: str | None
    dni_copied_to_phone: bool
    notes: list[str] = field(default_factory=list)


def cross_check_dni_celular(dni_crudo: str | None, celular_crudo: str | None) -> DniCelularCrossCheck:
    """R-8: cruza DNI y celular; un CE de 9 dígitos con prefijo 00 nunca se trata como celular."""
    dni_clean = re.sub(r"[^0-9?]", "", dni_crudo or "")
    cel_digits = re.sub(r"[^0-9]", "", celular_crudo or "")
    notes = []
    copied = False

    is_plausible_mobile = bool(MOBILE_REGEX.fullmatch(cel_digits))
    is_truncated_mobile = bool(TRUNCATED_MOBILE_REGEX.fullmatch(cel_digits)) and cel_digits != dni_clean

    # R-8: un CE de 9 dígitos con prefijo 00 nunca se trata como celular ni se trunca.
    if CE_9_DIGITS_REGEX.fullmatch(dni_clean):
        notes.append(f"DNI ({dni_crudo}) es CE de 9 dígitos (prefijo 00): no se trata como celular")
        cel_final = cel_digits if is_plausible_mobile else (celular_crudo or None)
        if cel_digits and cel_digits == dni_clean:
            cel_final = None
            notes.append(f"CELULAR ({celular_crudo}) == CE ({dni_crudo}): se descarta celular duplicado")
        return DniCelularCrossCheck(
            dni_final=dni_clean,
            celular_final=cel_final,
            dni_copied_to_phone=False,
            notes=notes,
        )

    # Phone written in the DNI cell (multi-line entries / sheets without a DNI column): move it.
    if MOBILE_REGEX.fullmatch(dni_clean):
        if is_plausible_mobile or is_truncated_mobile:
            notes.append(f"DNI ({dni_crudo}) es un celular; celular ya contiene otro número: se conserva celular")
            return DniCelularCrossCheck(dni_final=None, celular_final=cel_digits,
                                        dni_copied_to_phone=False, notes=notes)
        notes.append(f"DNI ({dni_crudo}) es un celular de 9 dígitos: movido a celular (PHONE_IN_DNI_CELL)")
        return DniCelularCrossCheck(dni_final=None, celular_final=dni_clean,
                                    dni_copied_to_phone=False, notes=notes)

    # 8-digit number starting with the mobile prefix: keep it as a (truncated) phone, never as a DNI.
    if is_truncated_mobile:
        notes.append("CELULAR_TRUNCADO_8_DIGITOS_INICIADO_EN_9")
        return DniCelularCrossCheck(dni_final=dni_clean or None, celular_final=cel_digits,
                                    dni_copied_to_phone=False, notes=notes)

    if cel_digits and not is_plausible_mobile:
        if cel_digits == dni_clean and dni_clean:
            copied = True
            notes.append(f"CELULAR ({celular_crudo}) == DNI ({dni_crudo}): DNI_COPIED_TO_PHONE")
        elif len(cel_digits) == 8:
            copied = True
            notes.append(
                f"CELULAR ({celular_crudo}) es un número de 8 dígitos sin prefijo 9 "
                f"(DNI en celda={'vacío' if not dni_clean else dni_clean}): DNI_COPIED_TO_PHONE"
            )
            if not dni_clean:
                return DniCelularCrossCheck(
                    dni_final=cel_digits,
                    celular_final=None,
                    dni_copied_to_phone=True,
                    notes=notes,
                )

    return DniCelularCrossCheck(
        dni_final=dni_clean or None,
        celular_final=cel_digits if is_plausible_mobile else (celular_crudo if not copied else None),
        dni_copied_to_phone=copied,
        notes=notes,
    )


@dataclass
class SecondaryDniVerification:
    secondary_recognizer_agrees: bool | None  # True=confirmed, False=conflict, None=inconclusive
    dual_ocr_digit_conflict: bool
    notes: list[str] = field(default_factory=list)
    conflict_strength: str = "none"  # "strong" | "weak" | "none"


class SecondaryDigitRecognizer(Protocol):
    def read_digits(self, crop_bgr: np.ndarray) -> list[str]: ...


def _tesseract_digits_only(crop_bgr: np.ndarray, psm: int = 7) -> list[str]:
    """Run local Tesseract digits-only OCR on a crop (zero external API cost)."""
    if crop_bgr is None or crop_bgr.size == 0:
        return []
    gray = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2GRAY) if crop_bgr.ndim == 3 else crop_bgr
    up = cv2.resize(gray, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC)
    with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
        cv2.imwrite(tmp.name, up)
        try:
            res = subprocess.run(
                [
                    TESSERACT_BIN, tmp.name, "-",
                    "--psm", str(psm),
                    "-c", "tessedit_char_whitelist=0123456789",
                ],
                capture_output=True, text=True, timeout=10,
            )
            return re.findall(r"\d{7,9}", res.stdout)
        except Exception:
            return []


class TesseractCliRecognizer:
    def __init__(self, psm: int = 7):
        self.psm = psm

    def read_digits(self, crop_bgr: np.ndarray) -> list[str]:
        return _tesseract_digits_only(crop_bgr, psm=self.psm)


def _find_tessdata_dir() -> str | None:
    env = os.environ.get("OCR_TESSDATA_DIR") or os.environ.get("TESSDATA_PREFIX")
    candidates = [env] if env else []
    candidates += [
        "/usr/share/tessdata",
        "/usr/share/tesseract-ocr/5/tessdata",
        "/usr/share/tesseract-ocr/4.00/tessdata",
        "/usr/local/share/tessdata",
    ]
    for path in candidates:
        if path and os.path.isdir(path):
            try:
                if any(f.endswith(".traineddata") for f in os.listdir(path)):
                    return path
            except OSError:
                continue
    return None


class TesserOCRRecognizer:
    """In-process Tesseract via optional `tesserocr` (thread-local API objects)."""

    def __init__(self):
        import tesserocr
        from PIL import Image
        tessdata = _find_tessdata_dir()
        if not tessdata:
            raise RuntimeError("tessdata directory not found for tesserocr")
        self._tesserocr = tesserocr
        self._Image = Image
        self._tessdata = tessdata
        self._local = threading.local()

    def _api(self):
        api = getattr(self._local, "api", None)
        if api is None:
            api = self._tesserocr.PyTessBaseAPI(
                path=self._tessdata,
                lang=os.environ.get("OCR_TESSERACT_LANG", "eng"),
                psm=self._tesserocr.PSM.SINGLE_LINE,
                variables={"tessedit_char_whitelist": "0123456789"},
            )
            self._local.api = api
        return api

    def read_digits(self, crop_bgr: np.ndarray) -> list[str]:
        if crop_bgr is None or crop_bgr.size == 0:
            return []
        rgb = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)
        img = self._Image.fromarray(rgb)
        api = self._api()
        api.SetImage(img)
        text = api.GetUTF8Text()
        return re.findall(r"\d{7,9}", text)


class RapidOCRRecognizer:
    """In-process ONNX recognizer via optional `rapidocr_onnxruntime`."""

    def __init__(self):
        from rapidocr_onnxruntime import RapidOCR
        self._engine = RapidOCR()
        self._local = threading.local()

    def _get_engine(self):
        engine = getattr(self._local, "engine", None)
        if engine is None:
            from rapidocr_onnxruntime import RapidOCR
            engine = RapidOCR()
            self._local.engine = engine
        return engine

    def read_digits(self, crop_bgr: np.ndarray) -> list[str]:
        if crop_bgr is None or crop_bgr.size == 0:
            return []
        result, _ = self._get_engine()(crop_bgr)
        text = " ".join(str(item[1]) for item in (result or []))
        return re.findall(r"\d{7,9}", text)


def get_recognizer(name: str | None = None) -> SecondaryDigitRecognizer | None:
    """Auto-select the best available in-process recognizer; CLI is the last resort."""
    choice = (name or os.environ.get("OCR_SECONDARY_RECOGNIZER", "auto")).strip().lower()
    if choice in ("none", "off", "disabled"):
        return None
    if choice in ("auto", "tesserocr"):
        try:
            return TesserOCRRecognizer()
        except Exception:
            if choice == "tesserocr":
                return None
    if choice in ("auto", "rapidocr"):
        try:
            return RapidOCRRecognizer()
        except Exception:
            if choice == "rapidocr":
                return None
    if choice in ("auto", "tesseract_cli", "cli"):
        return TesseractCliRecognizer()
    return None


_PROCESS_RECOGNIZER: SecondaryDigitRecognizer | None = None


def _process_read_digits(crop: np.ndarray) -> list[str]:
    global _PROCESS_RECOGNIZER
    if _PROCESS_RECOGNIZER is None:
        _PROCESS_RECOGNIZER = TesserOCRRecognizer()
    return _PROCESS_RECOGNIZER.read_digits(crop)


def recognize_dni_batch(crops: list[np.ndarray | None], max_workers: int = 8,
                        recognizer: SecondaryDigitRecognizer | None = None) -> list[list[str]]:
    """Run the secondary recognizer over a batch of DNI crops."""
    rec = recognizer if recognizer is not None else get_recognizer()
    if rec is None:
        return [[] for _ in crops]
    valid = [c for c in crops if c is not None and c.size > 0]
    if not valid:
        return [[] for _ in crops]
    workers = max(1, min(max_workers, len(valid)))
    if isinstance(rec, TesserOCRRecognizer) and len(valid) >= 8:
        # tesserocr's C calls hold the GIL; processes give real parallelism.
        with ProcessPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(_process_read_digits, valid))
    else:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(rec.read_digits, valid))
    it = iter(results)
    return [next(it) if (c is not None and c.size > 0) else [] for c in crops]


def _extract_dni_candidates(text: str | None, cel_clean: str = "") -> list[str]:
    """8-digit DNI candidates in free text, excluding phones and mobile-prefixed overflow."""
    out: list[str] = []
    for tok in re.findall(r"(?<!\d)\d{7,9}(?!\d)", text or ""):
        if cel_clean and tok in cel_clean:
            continue
        if MOBILE_REGEX.fullmatch(tok) or TRUNCATED_MOBILE_REGEX.fullmatch(tok):
            continue
        if len(tok) == 8:
            out.append(tok)
    return out


def verify_dni_secondary(
    row_image: np.ndarray | None = None,
    dni_final: str | None = None,
    texto_crudo: str | None = None,
    celular_final: str | None = None,
    use_tesseract: bool = True,
    dni_crop: np.ndarray | None = None,
    tess_tokens: list[str] | None = None,
    recognizer: SecondaryDigitRecognizer | None = None,
) -> SecondaryDniVerification:
    """Honest, deterministic secondary check for 8-digit DNIs:
    1. Cross-checks against 8-digit DNI candidates leaked into `texto_crudo` (phones excluded).
    2. Runs the secondary recognizer on the cropped DNI cell (or a precomputed token list).
       - agrees=True if the recognizer independently reads the exact 8-digit DNI.
       - agrees=False, conflict=True only for a strong 1-digit conflict.
       - agrees=None, conflict=False when local OCR cannot read the handwriting.
    """
    if not dni_final or not DNI_REGEX.fullmatch(dni_final):
        return SecondaryDniVerification(None, False, [])

    notes: list[str] = []
    cel_clean = re.sub(r"\D", "", celular_final or "")

    # Signal 1: DNI candidates present in `texto_crudo`
    raw_8 = _extract_dni_candidates(texto_crudo, cel_clean)
    for tok in raw_8:
        if tok != dni_final:
            notes.append(f"conflicto numérico: dni={dni_final} vs texto_crudo={tok}")
            return SecondaryDniVerification(False, True, notes, conflict_strength="strong")

    # Signal 2: secondary recognizer on the DNI cell crop
    tokens: list[str] | None = tess_tokens
    if tokens is None and use_tesseract:
        if dni_crop is not None and dni_crop.size > 0:
            rec = recognizer if recognizer is not None else get_recognizer()
            tokens = rec.read_digits(dni_crop) if rec is not None else []
        elif row_image is not None and row_image.size > 0:
            # Deprecated fallback: full row strip below the stitched header.
            h = row_image.shape[0]
            body_strip = row_image[int(h * 0.32):, :] if h > 60 else row_image
            tokens = _tesseract_digits_only(body_strip)
    tokens = tokens or []

    tess_8 = [t for t in tokens if len(t) == 8 and not (cel_clean and t in cel_clean)]
    if dni_crop is None:
        # Full-row fallback can pick up phone overflow; exclude mobile-prefixed tokens there.
        tess_8 = [t for t in tess_8 if not TRUNCATED_MOBILE_REGEX.fullmatch(t)]
    if dni_final in tess_8:
        notes.append("verificación secundaria local confirma DNI")
        return SecondaryDniVerification(True, False, notes)

    weak_conflict = False
    for tok in tess_8:
        diffs = sum(1 for a, b in zip(dni_final, tok) if a != b)
        if diffs == SECONDARY_CONFLICT_STRONG_DIFFS:
            notes.append(f"conflicto OCR secundario: VLM={dni_final} vs reconocedor={tok}")
            return SecondaryDniVerification(False, True, notes, conflict_strength="strong")
        if diffs == SECONDARY_CONFLICT_WEAK_DIFFS:
            weak_conflict = True
            notes.append(f"posible conflicto OCR secundario (2 dígitos): VLM={dni_final} vs reconocedor={tok}")

    if dni_final in raw_8:
        return SecondaryDniVerification(True, False, notes)
    if weak_conflict:
        return SecondaryDniVerification(None, False, notes, conflict_strength="weak")
    return SecondaryDniVerification(None, False, notes)


SAMPLE_SURNAME_LEXICON = {
    "QUISPE", "MAMANI", "HUAMAN", "CCAHUANA", "NAHUI", "GARCIA", "GONZALES",
    "RODRIGUEZ", "DIAZ", "TOLEDO", "VILLANUEVA", "CHACALIAZA", "ALVAREZ",
    "GUTIERREZ", "SANCHEZ", "FERNANDEZ", "CASTILLO", "PECHO", "CRUZ", "DE LA CRUZ",
    "TORRES", "FLORES", "RAMIREZ", "CHAVEZ", "MENDOZA", "VARGAS", "ROJAS",
    "PAREDES", "NAVARRO", "RUIZ", "VIVANCO", "AGUILAR", "RIVERA", "AVALOS",
    "MAGALLANES", "TIZON", "VALDIVIA", "UCHUYA", "ACASIETE", "CAMACHO",
    "HERNANDEZ", "PISCONTE", "CAMASCA", "JIMENEZ", "SOLIS", "TASAYCO",
    "GUEVARA", "GRADOS", "CORONADO", "MUNANTE", "ANCHANTE", "MAYURI",
    "AGUIRRE", "MARTINEZ", "BARRIENTOS", "INFANTE", "SERNA", "CHIRA",
    "VALENZUELA", "GUERRERO", "MORENO", "LOPEZ", "MEDINA", "BARRIOS",
    "AVILA", "JACINTO", "GALAN", "BERNA", "NEIRA", "QUEREVALU", "GORDILLO",
    "ARROYO", "RAMOS", "TAPIA", "CORDOVA", "BAUTISTA", "ASCURRA", "REATEGUI",
    "CULLE", "TUPAYACHI", "MARQUEZ", "CONTRERAS", "MONTES", "GALLEGOS",
    "ALEJOS", "NARRO", "ALBERCA", "RIOS", "ROSADO", "CADILLO", "CABEDUQUE",
    "SANTOS", "CHIPANA", "ROLDAN", "SAAVEDRA", "TAFUR", "ZAMUDIO", "OYOLA",
    "MENA", "CAMPOS", "ESPINOZA", "SOTO", "EYZAGUIRRE",
    # apellidos frecuentes del litoral norte/sur vistos en el lote 7. Pota
    "YENQUE", "PANTA", "PAIVA", "FIESTAS", "CHAPILLIQUEN", "SABA", "RUMICHE", "CHUNGA",
    "ECHE", "PINGO", "PURIZACA", "PAZO", "TEMOCHE", "CHERRE", "VITE", "IPANAQUE",
    "YARLEQUE", "COLLAZOS", "TUME", "BAYONA", "SERNAQUE", "PERICHE", "LACHIRA", "LLONTOP",
    "SIESQUEN", "NUNURA", "ABANTO", "APONTE", "VILCHEZ", "CARRASCO", "BALTODANO", "EFFIO",
    "HUAMANCHUMO", "SANTISTEBAN", "LLENQUE", "ALANOCA", "CUTIPA", "ARANYA", "CHAMBI",
    "CONDORI", "APAZA", "LAYME", "VILCA", "PUESCAS", "QUEREVALU", "YACILA", "GALAN",
    "SUAREZ", "ALVAREZ", "SANDOVAL", "CHAPILLIQUEN", "MOGOLLON", "TAPIA", "MAMANI",
    "QUISPE", "SALAZAR", "HURTADO", "PRADO", "HUANCA", "BLAS", "VASQUEZ", "MACHACA",
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


_SURNAME_LEXICON_CACHE: set[str] | None = None


def _load_surname_lexicon() -> set[str]:
    """Built-in sample plus an optional external lexicon file (one surname per line)."""
    base = set(SAMPLE_SURNAME_LEXICON)
    path = os.environ.get("OCR_SURNAME_LEXICON_PATH")
    if path and os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                for line in f:
                    norm = strip_accents(line).upper().strip()
                    if norm:
                        base.add(norm)
        except Exception:
            pass
    return base


def _get_surname_lexicon() -> set[str]:
    global _SURNAME_LEXICON_CACHE
    if _SURNAME_LEXICON_CACHE is None:
        _SURNAME_LEXICON_CACHE = _load_surname_lexicon()
    return _SURNAME_LEXICON_CACHE


def surname_lexicon_check(
    surname: str | None,
    lexicon: set[str] | None = None,
    max_edit_distance: int = 1,
    extra_lexicon: set[str] | None = None,
) -> tuple[bool, str | None]:
    if not surname:
        return False, None
    lexicon = set(lexicon if lexicon is not None else _get_surname_lexicon())
    if extra_lexicon:
        lexicon |= {strip_accents(s).upper().strip() for s in extra_lexicon if s}
    norm = strip_accents(surname).upper().strip()
    if norm in lexicon:
        return True, None
    try:
        from rapidfuzz.distance import Levenshtein
        for candidate in lexicon:
            if Levenshtein.distance(norm, candidate) <= max_edit_distance:
                return True, candidate
    except ImportError:
        for candidate in lexicon:
            if _levenshtein(norm, candidate) <= max_edit_distance:
                return True, candidate
    return False, None


def _levenshtein(a: str, b: str) -> int:
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb))
        prev = cur
    return prev[-1]


def normalize_email(correo: str | None) -> tuple[str | None, str | None]:
    """R-10: valida sintaxis básica de correo y corrige dominios comunes mal escritos.

    Devuelve (correo_normalizado, nota). Si el dominio está a distancia de edición 1-2
    de un dominio común (p. ej. gmial.com -> gmail.com), lo corrige y deja nota
    CORREO_DOMINIO_CORREGIDO: <original> -> <corregido>. Si la sintaxis no es válida
    y no es corregible, conserva el valor crudo y marca CORREO_SINTAXIS_INVALIDA.
    """
    if correo is None:
        return None, None
    raw = str(correo).strip()
    if not raw:
        return correo, None
    if not EMAIL_REGEX.fullmatch(raw):
        return correo, CORREO_SINTAXIS_INVALIDA
    local, domain = raw.rsplit("@", 1)
    domain_l = domain.lower()
    if domain_l in COMMON_EMAIL_DOMAINS:
        return raw, None
    best_domain = min(COMMON_EMAIL_DOMAINS, key=lambda d: _levenshtein(domain_l, d))
    dist = _levenshtein(domain_l, best_domain)
    if 1 <= dist <= 2:
        corrected = f"{local}@{best_domain}"
        return corrected, f"{CORREO_DOMINIO_CORREGIDO}: {raw} -> {corrected}"
    return raw, None


def flag_possible_split_row(
    apellido_paterno: str | None,
    apellido_materno: str | None,
    nombres: str | None,
) -> bool:
    """R-3: True cuando la fila tiene exactamente un token de nombre no vacío.

    Una fila con un solo token puede ser continuación visual de la fila anterior
    (renglón partido). No marca filas vacías ni valores FILA_VACIA.
    """
    tokens: list[str] = []
    for field in (apellido_paterno, apellido_materno, nombres):
        if field and str(field).strip():
            text = str(field).strip()
            if strip_accents(text).upper() == "FILA_VACIA":
                return False
            tokens.extend(text.split())
    return len(tokens) == 1


def check_signature_visual_consistency(
    tiene_firma: bool,
    firma_ink_ratio: float | None,
    threshold: float = 0.005,
) -> str | None:
    """R-9: cruza la firma declarada por el VLM con la densidad de tinta de la celda FIRMA.

    Devuelve FIRMA_DISCREPANCIA_VISUAL si hay discrepancia (VLM True con densidad
    menor al umbral, o VLM False con densidad igual/superior al umbral). Nunca
    sobrescribe el valor del VLM; solo marca para revisión.
    """
    if firma_ink_ratio is None:
        return None
    if tiene_firma and firma_ink_ratio < threshold:
        return FIRMA_DISCREPANCIA_VISUAL
    if (not tiene_firma) and firma_ink_ratio >= threshold:
        return FIRMA_DISCREPANCIA_VISUAL
    return None


# ---------------------------------------------------------------------------
# Deterministic Fuzzy Entity Disambiguation: `organizacion_ospa` vs `institucion`
# ---------------------------------------------------------------------------

PUBLIC_INSTITUTION_CATALOG = (
    "PRODUCE",
    "MINISTERIO DE LA PRODUCCION",
    "DGPA",
    "DGSFS",
    "DGAAMPA",
    "DGPARPA",
    "DGDE",
    "OAIPCS",
    "SANIPES",
    "IMARPE",
    "FONDEPES",
    "CITEPESQUERO",
    "CITEACUICOLA",
    "DICAPI",
    "CAPITANIA DE PUERTO",
    "OEFA",
    "MINAM",
    "SERNANP",
    "MIDAGRI",
    "SERFOR",
    "GOBIERNO REGIONAL",
    "DIREPRO",
    "GEREPRO",
    "MUNICIPALIDAD",
    "POLICIA NACIONAL",
    "MARINA DE GUERRA",
    "MINSA",
    "DIRESA",
    "ESSALUD",
    "DEFENSORIA DEL PUEBLO",
    "SUNAT",
    "SENASA",
    "INDECOPI",
)

# Short acronyms matched strictly as whole tokens so "ANA" doesn't match "ANCHOA"
PUBLIC_SHORT_ACRONYMS = {"ANA", "ITP", "PCM", "PNP", "GORE", "MUNI", "MIN"}

OSPA_GUILD_KEYWORDS = (
    "OSPA",
    "ASOC",
    "ASOCIACION",
    "COOP",
    "COOPERATIVA",
    "GREMIO",
    "SINDICATO",
    "FEDERACION",
    "FRENTE",
    "COMITE",
    "JUNTA",
    "CONSEJO",
    "PESCADORES",
    "ARTESANALES",
    "ARMADORES",
    "EXTRACTORES",
    "MARISQUEROS",
    "BUZOS",
    "CHALANEROS",
    "BOLICHITOS",
    "EMBARCACION",
    "PESQUERA",
    "APADEXPO",
    "SONAPESCAL",
)

ROLE_TITLE_KEYWORDS = (
    "PRESIDENTE", "VICEPRESIDENTE", "SECRETARIO", "TESORERO", "FISCAL", "VOCAL",
    "DIRIGENTE", "DELEGADO", "REPRESENTANTE", "SOCIO", "PESCADOR", "ARMADOR",
    "PATRON", "MOTORISTA", "TRIPULANTE", "DIRECTOR", "JEFE", "COORDINADOR",
    "ESPECIALISTA", "ANALISTA", "TECNICO", "INSPECTOR", "ASESOR", "CONSULTOR",
    "GERENTE", "ADMINISTRADOR", "SUBGERENTE", "ALCALDE", "REGIDOR", "CAPITAN",
)


def _token_set_similarity(a: str, b: str) -> float:
    try:
        from rapidfuzz import fuzz
        return float(fuzz.token_set_ratio(a, b))
    except ImportError:
        ta = sorted(set(a.split()))
        tb = sorted(set(b.split()))
        if not ta or not tb:
            return 0.0
        inter = sorted(set(ta) & set(tb))
        diff_ab = sorted(set(ta) - set(tb))
        diff_ba = sorted(set(tb) - set(ta))
        s_inter = " ".join(inter)
        s1 = (s_inter + " " + " ".join(diff_ab)).strip()
        s2 = (s_inter + " " + " ".join(diff_ba)).strip()
        r1 = SequenceMatcher(None, s_inter, s1).ratio() * 100.0 if s_inter else 0.0
        r2 = SequenceMatcher(None, s_inter, s2).ratio() * 100.0 if s_inter else 0.0
        r3 = SequenceMatcher(None, s1, s2).ratio() * 100.0
        return max(r1, r2, r3)


def _classify_entity_label(text: str | None, correo: str | None = None) -> str | None:
    """Return 'INSTITUCION', 'OSPA', or None if ambiguous."""
    if not text or not text.strip():
        return None
    norm = re.sub(r"[^A-Z0-9\s]", " ", strip_accents(text).upper())
    norm = re.sub(r"\s+", " ", norm).strip()
    if not norm:
        return None

    tokens = set(norm.split())
    has_ospa_kw = any(kw in tokens or (len(kw) >= 5 and kw in norm) for kw in OSPA_GUILD_KEYWORDS)
    has_corp_suffix = bool(re.search(r"\b(S\s*A\s*C|S\s*R\s*L|E\s*I\s*R\s*L|S\s*A)\b", norm))
    if has_ospa_kw or has_corp_suffix:
        return "OSPA"

    if tokens & PUBLIC_SHORT_ACRONYMS:
        return "INSTITUCION"

    for cat in PUBLIC_INSTITUTION_CATALOG:
        if cat in norm or _token_set_similarity(norm, cat) >= 84.0:
            return "INSTITUCION"

    if correo and ".gob.pe" in correo.lower():
        return "INSTITUCION"

    return None


@dataclass
class EntityClassificationResult:
    organizacion_ospa: str | None
    institucion: str | None
    cargo: str | None
    notes: list[str] = field(default_factory=list)


def classify_organization_vs_institution(
    organizacion_ospa: str | None,
    institucion: str | None,
    cargo: str | None = None,
    correo: str | None = None,
) -> EntityClassificationResult:
    """Deterministically normalize and disambiguate `organizacion_ospa`, `institucion`, and `cargo`."""
    ospa = organizacion_ospa.strip() if isinstance(organizacion_ospa, str) and organizacion_ospa.strip() else None
    inst = institucion.strip() if isinstance(institucion, str) and institucion.strip() else None
    role = cargo.strip() if isinstance(cargo, str) and cargo.strip() else None
    notes: list[str] = []

    # 1. Rescue organization/institution accidentally placed inside `cargo` when both entity fields are empty
    if not ospa and not inst and role:
        norm_role = re.sub(r"[^A-Z0-9\s]", " ", strip_accents(role).upper())
        has_role_title = any(rk in norm_role.split() for rk in ROLE_TITLE_KEYWORDS)
        if not has_role_title:
            role_cls = _classify_entity_label(role, correo=correo)
            if role_cls == "OSPA":
                ospa, role = role, None
                notes.append("ENTITY_EXTRACTED_FROM_CARGO:OSPA")
            elif role_cls == "INSTITUCION":
                inst, role = role, None
                notes.append("ENTITY_EXTRACTED_FROM_CARGO:INSTITUCION")

    # 2. Deduplicate if VLM wrote the same string into both `organizacion_ospa` and `institucion`
    if ospa and inst:
        n_o = _token_set_similarity(strip_accents(ospa).upper(), strip_accents(inst).upper())
        if n_o >= 88.0:
            cls = _classify_entity_label(ospa, correo=correo) or _classify_entity_label(inst, correo=correo)
            if cls == "INSTITUCION":
                ospa = None
            else:
                inst = None
            notes.append("ENTITY_DEDUPLICATED")

    # 3. Reclassify misplaced `organizacion_ospa` -> `institucion`
    if ospa and not inst:
        if _classify_entity_label(ospa, correo=correo) == "INSTITUCION":
            inst, ospa = ospa, None
            notes.append("ENTITY_RECLASSIFIED:OSPA->INSTITUCION")

    # 4. Reclassify misplaced `institucion` -> `organizacion_ospa`
    if inst and not ospa:
        if _classify_entity_label(inst, correo=correo) == "OSPA":
            ospa, inst = inst, None
            notes.append("ENTITY_RECLASSIFIED:INSTITUCION->OSPA")

    return EntityClassificationResult(
        organizacion_ospa=ospa,
        institucion=inst,
        cargo=role,
        notes=notes,
    )


HEADER_NOISE_PATTERNS = (
    "NOMBRES Y APELLIDOS", "APELLIDOS Y NOMBRES", "RELACION DE PARTICIPANTES",
    "REUNION DIA", "LISTA DE ASISTENCIA", "LISTA DE PARTICIPANTES", "SEDE CENTRAL",
)


def is_blank_extraction(extraction) -> bool:
    """True when a VLM row is explicitly FILA_VACIA and carries no data fields at all.

    Data fields are derived from the Pydantic model itself so new schema fields are
    automatically included without maintaining a second hardcoded list."""
    from schema import AttendanceRowExtraction
    meta_fields = {"observacion_visual", "tiene_firma", "dni_en_celular", "texto_desbordado"}
    data_fields = [name for name in AttendanceRowExtraction.model_fields if name not in meta_fields]
    return (
        getattr(extraction, "observacion_visual", None) == "FILA_VACIA"
        and not any(getattr(extraction, f, None) for f in data_fields)
        and not getattr(extraction, "tiene_firma", False)
    )


def is_header_noise_row(texto_crudo: str | None, dni_crudo: str | None = None,
                        celular_crudo: str | None = None, correo: str | None = None) -> bool:
    """True when a 'row' is really a printed/handwritten title or date line that leaked into the table
    body (p01_r01, p33_r00, REUNION DIA ... DEL 2025 on pp. 66-73): no ID/phone/email AND a title pattern,
    or a lone date."""
    if dni_crudo or celular_crudo or correo:
        return False
    t = strip_accents(texto_crudo or "").upper()
    if not t.strip():
        return False
    if re.search(r"\d{7,}", t):
        return False
    if re.fullmatch(r"\s*\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}.*", t) and len(re.sub(r"[^A-Z]", "", t)) < 25:
        return True
    return any(p in t for p in HEADER_NOISE_PATTERNS)
