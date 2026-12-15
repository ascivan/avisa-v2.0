"""confidence.py -- per-row trust scoring, combining VLM token logprobs (when
the backend provides them), the deterministic cross-checks from
postprocess.py, and the dedup signal from dedup.py, into the three
user-facing tiers from the design discussion: Verificado / Revisión
Sugerida / Alerta Crítica."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class RowConfidence:
    dni_score: float
    name_score: float
    event_score: float
    status: str  # "VERIFICADO" | "REVISION_SUGERIDA" | "ALERTA_CRITICA"
    reasons: list[str]


def score_dni(min_digit_prob: float | None, dni_status: str, secondary_recognizer_agrees: bool | None) -> tuple[float, list[str]]:
    reasons = []
    score = min_digit_prob if min_digit_prob is not None else 0.75  # neutral prior if no logprobs available
    if dni_status != "OK_8_DIGITS":
        score = min(score, 0.60)
        reasons.append(f"formato DNI atípico: {dni_status}")
    if secondary_recognizer_agrees is False:
        score = min(score, 0.55)
        reasons.append("el recognizer secundario de dígitos no coincide")
    elif secondary_recognizer_agrees is True:
        score = min(1.0, score + 0.05)
    return score, reasons


def score_name(logprob_geomean: float | None, in_lexicon_or_close: bool) -> tuple[float, list[str]]:
    reasons = []
    score = logprob_geomean if logprob_geomean is not None else 0.75
    if not in_lexicon_or_close:
        reasons.append("apellido fuera del léxico de referencia (verificar)")
    return score, reasons


def score_event(partition_warnings: list[str]) -> tuple[float, list[str]]:
    if not partition_warnings:
        return 1.0, []
    if any("HEADER_YEAR_CORRECTED" in w for w in partition_warnings):
        return 0.70, ["fecha de cabecera corregida automáticamente (ver advertencia)"]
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
) -> RowConfidence:
    reasons = []
    if dual_ocr_digit_conflict or has_illegible_marker or dni_status not in ("OK_8_DIGITS", "EMPTY"):
        status = "ALERTA_CRITICA" if (dual_ocr_digit_conflict or has_illegible_marker) else "REVISION_SUGERIDA"
    elif dni_score >= 0.90 and name_score >= 0.85:
        status = "VERIFICADO"
    elif dni_score >= 0.70 and name_score >= 0.70:
        status = "REVISION_SUGERIDA"
    else:
        status = "ALERTA_CRITICA"

    if status != "VERIFICADO":
        reasons.append(f"dni_score={dni_score:.2f} name_score={name_score:.2f} event_score={event_score:.2f}")

    return RowConfidence(dni_score=dni_score, name_score=name_score, event_score=event_score,
                          status=status, reasons=reasons)
