"""confidence.py -- per-row trust scoring, combining VLM token logprobs (when
the backend provides them), deterministic cross-checks from postprocess.py,
and prompt-leakage / digit-conflict guards into the three user-facing tiers:
Verificado / Revisión Sugerida / Alerta Crítica."""
from __future__ import annotations

import os
from dataclasses import dataclass

# Thresholds are configurable so calibration can be tuned against a gold set
# without editing code.
VERIFIED_DNI_THRESHOLD = float(os.environ.get("OCR_VERIFIED_DNI_THRESHOLD", "0.90"))
VERIFIED_NAME_THRESHOLD = float(os.environ.get("OCR_VERIFIED_NAME_THRESHOLD", "0.85"))
VERIFIED_EVENT_THRESHOLD = float(os.environ.get("OCR_VERIFIED_EVENT_THRESHOLD", "0.55"))
REVISION_DNI_THRESHOLD = float(os.environ.get("OCR_REVISION_DNI_THRESHOLD", "0.70"))
REVISION_NAME_THRESHOLD = float(os.environ.get("OCR_REVISION_NAME_THRESHOLD", "0.70"))
REVISION_EVENT_THRESHOLD = float(os.environ.get("OCR_REVISION_EVENT_THRESHOLD", "0.50"))


@dataclass
class RowConfidence:
    dni_score: float
    name_score: float
    event_score: float
    status: str  # "VERIFICADO" | "REVISION_SUGERIDA" | "ALERTA_CRITICA"
    reasons: list[str]


def score_dni(min_digit_prob: float | None, dni_status: str, secondary_recognizer_agrees: bool | None,
              has_dni_column: bool = True, reniec_check_digit_valid: bool | None = None) -> tuple[float, list[str]]:
    reasons: list[str] = []
    if not has_dni_column:
        # template has no DNI column: absence is expected, not an anomaly (pp. 1, 55)
        return 0.85, ["plantilla sin columna DNI"]

    if min_digit_prob is not None:
        score = float(min_digit_prob)
    else:
        # Deterministic prior from structural evidence when logprobs are unavailable.
        score = 0.80 if dni_status == "OK_8_DIGITS" else 0.78

    if dni_status == "EMPTY":
        # blank DNI cell is a legitimate paper state (p13_r01): needs a look, but not a critical alert
        return min(score, 0.70), ["DNI vacío en la hoja"]
    if dni_status != "OK_8_DIGITS":
        score = min(score, 0.60)
        reasons.append(f"formato DNI atípico: {dni_status}")
    if secondary_recognizer_agrees is False:
        score = min(score, 0.50)
        reasons.append("el recognizer secundario de dígitos no coincide")
    elif secondary_recognizer_agrees is True:
        score = min(1.0, score + 0.10)
        reasons.append("verificación secundaria de DNI confirmada")
    if reniec_check_digit_valid is True:
        score = min(1.0, score + 0.05)
        reasons.append("dígito verificador RENIEC coincide")
    elif reniec_check_digit_valid is False:
        score = min(score, 0.55)
        reasons.append("dígito verificador RENIEC no coincide")
    return score, reasons


def score_name(logprob_geomean: float | None, in_lexicon_or_close: bool,
               name_present: bool = True) -> tuple[float, list[str]]:
    reasons: list[str] = []
    if not name_present:
        return 0.60, ["nombre ausente"]
    if logprob_geomean is not None:
        score = float(logprob_geomean)
        if not in_lexicon_or_close:
            score = min(score, 0.72)
            reasons.append("apellido fuera del léxico de referencia (verificar)")
    else:
        score = 0.85 if in_lexicon_or_close else 0.72
        reasons.append("apellido en léxico de referencia" if in_lexicon_or_close
                       else "apellido fuera del léxico de referencia (verificar)")
    return score, reasons


def score_event(partition_warnings: list[str]) -> tuple[float, list[str]]:
    if not partition_warnings:
        return 1.0, []
    # R-6: una inferencia de fecha con alto radio de dependencia pesa más que un YEAR_INFERRED aislado.
    if any("HIGH_FANOUT_INFERENCE" in w for w in partition_warnings):
        return 0.45, ["inferencia de fecha con alto radio de dependencia (verificar)"]
    if any("HEADER_YEAR_CORRECTED" in w for w in partition_warnings):
        return 0.65, ["fecha de cabecera corregida automáticamente (ver advertencia)"]
    if any("YEAR_OUTLIER" in w for w in partition_warnings):
        return 0.60, ["año de la fecha fuera del patrón del lote (verificar)"]
    if any("YEAR_INFERRED" in w for w in partition_warnings):
        return 0.65, ["año inferido desde el lote (verificar)"]
    if any("PARTIAL_TABLE_NO_HEADER" in w for w in partition_warnings):
        return 0.65, ["tabla parcial sin cabecera (verificar)"]
    if any("DATE_FROM_HEADER_TEXT" in w for w in partition_warnings):
        return 0.80, ["fecha recuperada del texto impreso de la hoja"]
    if any("UNANCHORED_EVENT" in w for w in partition_warnings):
        return 0.50, ["evento sin fecha ancla, posible agrupación incorrecta"]
    return 0.85, partition_warnings


def classify(
    dni_score: float,
    name_score: float,
    event_score: float,
    dni_status: str,
    has_illegible_marker: bool,
    dual_ocr_digit_conflict: bool,
    has_prompt_leakage: bool = False,
    has_dni_column: bool = True,
    name_present: bool = True,
    secondary_conflict_strong: bool = True,
) -> RowConfidence:
    """Clasifica una fila en VERIFICADO, REVISION_SUGERIDA o ALERTA_CRITICA.

    R-6: event_score solo controla el paso a VERIFICADO; una advertencia de
    inferencia de fecha (p. ej. HIGH_FANOUT_INFERENCE o UNANCHORED_EVENT) no
    debe convertir una fila con DNI/nombre suficientes en ALERTA_CRITICA.
    ALERTA_CRITICA queda reservada para problemas propios de la fila.
    """
    reasons: list[str] = []
    if dual_ocr_digit_conflict and not secondary_conflict_strong:
        dni_score = min(dni_score, 0.80)
        reasons.append("conflicto OCR secundario débil (revisar)")

    if has_prompt_leakage:
        status = "ALERTA_CRITICA"
        reasons.append("fuga de texto del prompt detectada (campo anulado)")
    elif dual_ocr_digit_conflict and secondary_conflict_strong:
        status = "ALERTA_CRITICA"
        reasons.append("conflicto OCR secundario fuerte en DNI")
    elif has_illegible_marker:
        status = "ALERTA_CRITICA"
        reasons.append("marcador de ilegibilidad '?' en DNI")
    elif dni_status not in ("OK_8_DIGITS", "EMPTY", "NO_DNI_COLUMN"):
        status = "REVISION_SUGERIDA"
        reasons.append(f"formato DNI atípico: {dni_status}")
    else:
        dni_ok = (dni_status == "NO_DNI_COLUMN") or (dni_score >= VERIFIED_DNI_THRESHOLD)
        name_ok = name_present and name_score >= VERIFIED_NAME_THRESHOLD
        event_ok = event_score >= VERIFIED_EVENT_THRESHOLD
        if dni_ok and name_ok and event_ok:
            status = "VERIFICADO"
        elif (
            (dni_status == "NO_DNI_COLUMN" or dni_score >= REVISION_DNI_THRESHOLD)
            and (not name_present or name_score >= REVISION_NAME_THRESHOLD)
        ):
            # R-6: event_score bajo solo impide VERIFICADO; no escala a ALERTA_CRITICA.
            status = "REVISION_SUGERIDA"
        else:
            # R-6: ALERTA_CRITICA reservada a evidencia de fila insuficiente.
            status = "ALERTA_CRITICA"

    if status != "VERIFICADO":
        reasons.append(f"dni_score={dni_score:.2f} name_score={name_score:.2f} event_score={event_score:.2f}")

    return RowConfidence(dni_score=dni_score, name_score=name_score, event_score=event_score,
                          status=status, reasons=reasons)
