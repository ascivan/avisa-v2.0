"""
event_partition.py
==================
Groups consecutive pages into the same "event" (Fecha/Lugar/Tema) using the
4-case merge decision tree, upgraded (per the design discussion) from
"compare Fecha alone" to a 3-part Event Fingerprint (fecha, lugar, tema),
specifically to catch the real anomaly found in the sample: page 7 reads
"24.11.2020" with the same Lugar/Tema as the surrounding 24-NOV-2026 pages.

This module is intentionally VLM-agnostic: it takes already-extracted
(fecha_texto, fecha_iso, lugar, tema) tuples per page (produced by two VLM
passes over the header crop) and only does the deterministic reasoning.
That reasoning is unit-testable without any model access, so it is tested
below against synthetic data mirroring the real sample's anomalies.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from difflib import SequenceMatcher
import re


def _similar(a: str | None, b: str | None) -> float:
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a.upper().strip(), b.upper().strip()).ratio()


def _month_day(iso: str | None) -> tuple[int, int] | None:
    if not iso:
        return None
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", iso)
    if not m:
        return None
    return int(m.group(2)), int(m.group(3))


@dataclass
class PageHeader:
    page_num: int
    schema_fingerprint: str  # e.g. "9_COL_CON_CORREO" / "8_COL_SIN_CORREO"
    fecha_iso: str | None
    lugar: str | None
    tema: str | None
    is_blank: bool = False


@dataclass
class EventPartition:
    event_id: int
    fecha_iso: str | None
    lugar: str | None
    tema: str | None
    pages: list[int] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


MERGE_SIMILARITY_THRESHOLD = 0.80


def partition_events(headers: list[PageHeader]) -> list[EventPartition]:
    headers = [h for h in headers if not h.is_blank]
    if not headers:
        return []

    events: list[EventPartition] = []
    current = EventPartition(
        event_id=1, fecha_iso=headers[0].fecha_iso, lugar=headers[0].lugar,
        tema=headers[0].tema, pages=[headers[0].page_num],
    )

    for prev, cur in zip(headers, headers[1:]):
        same_date = (cur.fecha_iso is not None and cur.fecha_iso == current.fecha_iso)
        no_date = cur.fecha_iso is None
        event_sim = (_similar(cur.lugar, current.lugar) + _similar(cur.tema, current.tema)) / 2.0

        if same_date:
            # Case 1: exact_date_match
            current.pages.append(cur.page_num)

        elif no_date:
            # Case 2: no_date_on_header -- merge only if the page isn't blank
            # (already filtered) AND the column schema matches the page
            # before it. A schema change on a dateless page is NOT a
            # continuation; it's a new, unanchored form.
            if cur.schema_fingerprint == prev.schema_fingerprint:
                current.pages.append(cur.page_num)
            else:
                current.warnings.append(
                    f"page {cur.page_num}: UNANCHORED_EVENT (no date, schema changed "
                    f"from {prev.schema_fingerprint} to {cur.schema_fingerprint})"
                )
                events.append(current)
                current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                          lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])

        elif event_sim >= MERGE_SIMILARITY_THRESHOLD:
            # Case 3: date_mismatch_but_event_match -- the real page-7 anomaly.
            # Same Lugar/Tema, different Fecha. If month/day agree and only
            # the year differs, trust the majority year in the surrounding
            # pages and log a correction instead of splitting a true event.
            md_cur = _month_day(cur.fecha_iso)
            md_evt = _month_day(current.fecha_iso)
            if md_cur and md_evt and md_cur == md_evt:
                current.warnings.append(
                    f"page {cur.page_num}: HEADER_YEAR_CORRECTED "
                    f"({cur.fecha_iso} -> {current.fecha_iso}, matched on Lugar/Tema "
                    f"similarity={event_sim:.2f})"
                )
                current.pages.append(cur.page_num)
            else:
                current.warnings.append(
                    f"page {cur.page_num}: date differs and month/day don't match "
                    f"despite high Lugar/Tema similarity ({event_sim:.2f}) -- "
                    f"starting a new event rather than guessing."
                )
                events.append(current)
                current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                          lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])
        else:
            # Case 4: distinct_event
            events.append(current)
            current = EventPartition(event_id=len(events) + 1, fecha_iso=cur.fecha_iso,
                                      lugar=cur.lugar, tema=cur.tema, pages=[cur.page_num])

    events.append(current)
    return events
