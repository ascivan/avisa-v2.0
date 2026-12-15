"""postprocess.py -- deterministic Peruvian-domain guardrails."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

RENIEC_WEIGHTS = [3, 2, 7, 6, 5, 4, 3, 2]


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
    status: str  # "OK_8_DIGITS" | "ILLEGIBLE_DIGIT" | "NEEDS_REVIEW_7_DIGITS" | "NEEDS_REVIEW_9_DIGITS" | "EMPTY"
    tipo_doc_guess: str | None


def triage_dni(dni_crudo: str | None) -> DniTriageResult:
    if not dni_crudo:
        return DniTriageResult(None, None, "EMPTY", None)
    cleaned = re.sub(r"[^0-9?]", "", dni_crudo)
    if not cleaned:
        return DniTriageResult(None, None, "EMPTY", None)
    if "?" in cleaned:
        return DniTriageResult(cleaned, cleaned, "ILLEGIBLE_DIGIT", "DNI")
    if len(cleaned) == 8:
        return DniTriageResult(cleaned, cleaned, "OK_8_DIGITS", "DNI")
    if len(cleaned) == 7:
        return DniTriageResult(cleaned, "0" + cleaned, "NEEDS_REVIEW_7_DIGITS", "LE_OR_DNI")
    if len(cleaned) == 9:
        return DniTriageResult(cleaned, cleaned[:8], "NEEDS_REVIEW_9_DIGITS", "CE_OR_DNI_PLUS_STRAY_DIGIT")
    return DniTriageResult(cleaned, None, f"NEEDS_REVIEW_{len(cleaned)}_DIGITS", "OTRO")


@dataclass
class DniCelularCrossCheck:
    dni_final: str | None
    celular_final: str | None
    dni_copied_to_phone: bool
    notes: list[str] = field(default_factory=list)


def cross_check_dni_celular(dni_crudo: str | None, celular_crudo: str | None) -> DniCelularCrossCheck:
    dni_clean = re.sub(r"[^0-9?]", "", dni_crudo or "")
    cel_digits = re.sub(r"[^0-9]", "", celular_crudo or "")
    notes = []
    copied = False

    is_plausible_mobile = bool(re.fullmatch(r"9\d{8}", cel_digits))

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
}


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def surname_lexicon_check(
    surname: str | None,
    lexicon: set[str] = SAMPLE_SURNAME_LEXICON,
    max_edit_distance: int = 1,
) -> tuple[bool, str | None]:
    if not surname:
        return False, None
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
