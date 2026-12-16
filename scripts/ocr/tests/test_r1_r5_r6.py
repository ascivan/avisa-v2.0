import os
import sys
import unittest
from pathlib import Path
from unittest import mock

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import confidence  # noqa: E402
import event_partition  # noqa: E402
import robust_layout  # noqa: E402
from event_partition import (  # noqa: E402
    EventPartition,
    PageHeader,
    compute_inference_fanout,
    consolidate_adjacent_runs,
    detect_correlative_anomalies,
    partition_events,
)


def _hdr(page, fecha=None, lugar=None, tema=None, schema="X", **kwargs):
    return PageHeader(page, schema, fecha, lugar, tema, **kwargs)


class TestR1CrossRunConsolidation(unittest.TestCase):
    def _real_corpus_events_and_headers(self):
        """Réplica del corte real: evento 14 (pp. 22-23), huérfano p.24 y evento 16 (pp. 25-35)."""
        events = [
            EventPartition(i, None, None, None, pages=[i]) for i in range(1, 14)
        ]
        events.append(EventPartition(
            14, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", pages=[22, 23],
        ))
        events.append(EventPartition(
            15, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", pages=[24],
        ))
        events.append(EventPartition(
            16, "2026-04-30", "ISLAY MATARANI",
            "RELACIÓN DE PARTICIPANTES DE LAS DIFERENTES OSPAS DE LA MACROSUR TACNA, "
            "MOQUEGUA y AREQUIPA (REUNIÓN 30 DE ABRIL - ISLAY MATARANI)",
            pages=list(range(25, 36)),
        ))

        headers = {
            22: _hdr(22, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", schema="RUN9"),
            23: _hdr(23, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", schema="RUN9"),
            24: _hdr(24, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", schema="RUN10"),
        }
        for page in range(25, 36):
            headers[page] = _hdr(
                page, "2026-04-30", "ISLAY MATARANI",
                "RELACIÓN DE PARTICIPANTES DE LAS DIFERENTES OSPAS DE LA MACROSUR TACNA, "
                "MOQUEGUA y AREQUIPA (REUNIÓN 30 DE ABRIL - ISLAY MATARANI)",
                schema="RUN11",
            )
        return events, headers

    def test_pages_24_to_35_share_event_id_and_event_14_unchanged(self):
        events, headers = self._real_corpus_events_and_headers()
        result = consolidate_adjacent_runs(events, headers, low_confidence_pages={24})

        by_page = {page: ev for ev in result for page in ev.pages}
        self.assertEqual(by_page[24].event_id, by_page[35].event_id)
        for page in range(24, 36):
            self.assertEqual(by_page[page].event_id, by_page[24].event_id)
        self.assertEqual(by_page[22].event_id, 14)
        self.assertEqual(by_page[23].event_id, 14)
        self.assertEqual(by_page[22].pages, [22, 23])

        merged = by_page[24]
        self.assertTrue(any("CROSS_RUN_MERGE: event 15 + event 16" in w for w in merged.warnings))
        # Renumeración consecutiva 1..N
        self.assertEqual([ev.event_id for ev in result], list(range(1, len(result) + 1)))

    def test_low_confidence_single_page_signal_allows_merge(self):
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, None, None, None, pages=[2])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema", schema="SAME"),
            2: _hdr(2, None, None, None, schema="SAME"),
        }
        # Sin señal de continuidad no debe fusionar entre runs.
        no_merge = consolidate_adjacent_runs(
            [EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1]),
             EventPartition(2, None, None, None, pages=[2])],
            headers,
        )
        self.assertEqual(len(no_merge), 2)

        merged = consolidate_adjacent_runs([ev_a, ev_b], headers, low_confidence_pages={2})
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0].pages, [1, 2])
        self.assertTrue(any("CROSS_RUN_MERGE" in w for w in merged[0].warnings))

    def test_correlative_continuity_signal_allows_merge(self):
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, None, None, None, pages=[2])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema", schema="A", last_row_num=20),
            2: _hdr(2, None, None, None, schema="A", first_row_num=21),
        }
        merged = consolidate_adjacent_runs([ev_a, ev_b], headers)
        self.assertEqual(len(merged), 1)
        self.assertTrue(any("correlativo continuo" in w for w in merged[0].warnings))

    def test_spurious_correlative_one_to_one_does_not_activate_signal(self):
        """R-1: correlativos espurios 1→1 del OCR no deben fusionar pp. 20-21 con 22-23."""
        ev_a = EventPartition(14, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", pages=[20, 21])
        ev_b = EventPartition(15, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", pages=[22, 23])
        headers = {
            20: _hdr(20, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", schema="RUN9"),
            21: _hdr(21, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", schema="RUN9", last_row_num=1),
            22: _hdr(22, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", schema="RUN10", first_row_num=1),
            23: _hdr(23, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", schema="RUN10"),
        }
        self.assertFalse(event_partition._correlative_continuous(ev_a, ev_b, headers))
        result = consolidate_adjacent_runs([ev_a, ev_b], headers)
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0].pages, [20, 21])
        self.assertEqual(result[1].pages, [22, 23])
        self.assertFalse(any("correlativo continuo" in w for ev in result for w in ev.warnings))

    def test_real_correlative_14_to_15_activates_signal(self):
        """R-1: un correlativo real continuo (14→15) sí activa la señal de continuidad."""
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, None, None, None, pages=[2])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema", schema="A", last_row_num=14),
            2: _hdr(2, None, None, None, schema="A", first_row_num=15),
        }
        self.assertTrue(event_partition._correlative_continuous(ev_a, ev_b, headers))
        merged = consolidate_adjacent_runs([ev_a, ev_b], headers)
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0].pages, [1, 2])
        self.assertTrue(any("correlativo continuo" in w for w in merged[0].warnings))

    def test_pages_24_to_35_still_merge_without_correlative_signal(self):
        """R-1: la fusión 24-35 se mantiene por fecha idéntica/low_confidence, no por correlativo."""
        events, headers = self._real_corpus_events_and_headers()
        # Correlativos espurios en 22/23 y 24 no deben alterar la fusión objetivo.
        headers[23].last_row_num = 1
        headers[24].first_row_num = 1
        result = consolidate_adjacent_runs(events, headers, low_confidence_pages={24})
        by_page = {page: ev for ev in result for page in ev.pages}
        for page in range(24, 36):
            self.assertEqual(by_page[page].event_id, by_page[24].event_id)
        self.assertEqual(by_page[22].pages, [22, 23])
        merged = by_page[24]
        self.assertTrue(any("fecha idéntica" in w for w in merged.warnings))
        self.assertFalse(any("correlativo continuo" in w for w in merged.warnings))

    def test_low_confidence_boundary_pages_helper(self):
        runs = [
            robust_layout.TableTypeRun(1, pages=[1, 2], low_confidence_boundaries=[2]),
            robust_layout.TableTypeRun(2, pages=[3], low_confidence_boundaries=[3]),
        ]
        self.assertEqual(robust_layout.low_confidence_boundary_pages(runs), {2, 3})

    def test_group_table_type_runs_marks_single_page_run_low_confidence(self):
        """Caso real pág. 24: run 10 de una sola página (etiqueta FIRMA) debe quedar
        marcado en low_confidence_boundaries para habilitar la señal (c) de R-1."""
        def vec(**flags):
            base = {k: False for k in robust_layout.SCHEMA_KEYWORDS}
            base.update(flags)
            return base

        full = vec(FIRMA=True, DNI=True, CARGO=True, CELULAR=True, REGION=True,
                   APELLIDOS_NOMBRES_ORDER=True, NOMBRES_APELLIDOS_ORDER=True)
        firma_only = vec(FIRMA=True)
        vectors = [(22, full), (23, full), (24, firma_only)] + [
            (page, full) for page in range(25, 36)
        ]
        runs = robust_layout.group_table_type_runs(vectors)
        run24 = next(r for r in runs if 24 in r.pages)
        self.assertEqual(run24.pages, [24])
        self.assertIn(24, run24.low_confidence_boundaries)
        self.assertIn(24, robust_layout.low_confidence_boundary_pages(runs))

    def test_no_merge_when_pages_not_physically_consecutive(self):
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, "2025-01-01", "Local", "Tema", pages=[3])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema"),
            3: _hdr(3, "2025-01-01", "Local", "Tema"),
        }
        result = consolidate_adjacent_runs([ev_a, ev_b], headers)
        self.assertEqual(len(result), 2)

    def test_identical_date_signal_allows_merge(self):
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, "2025-01-01", "Local", "Tema", pages=[2])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema"),
            2: _hdr(2, "2025-01-01", "Local", "Tema"),
        }
        result = consolidate_adjacent_runs([ev_a, ev_b], headers)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0].pages, [1, 2])
        self.assertTrue(any("fecha idéntica" in w for w in result[0].warnings))

    def test_cross_run_case3_low_similarity_merges_with_signal(self):
        ev_a = EventPartition(1, "2025-07-09", "Centro Cultural Maldondo", "Maldondo", pages=[1])
        ev_b = EventPartition(2, "2024-07-09", "C25° Cultural Mollendo", "Mollendo", pages=[2])
        headers = {
            1: _hdr(1, "2025-07-09", "Centro Cultural Maldondo", "Maldondo"),
            2: _hdr(2, "2024-07-09", "C25° Cultural Mollendo", "Mollendo"),
        }
        result = consolidate_adjacent_runs([ev_a, ev_b], headers, low_confidence_pages={2})
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0].pages, [1, 2])
        self.assertTrue(any("HEADER_YEAR_CORRECTED_LOW_SIMILARITY" in w for w in result[0].warnings))
        self.assertTrue(any("CROSS_RUN_MERGE" in w for w in result[0].warnings))

    def test_cross_run_row_number_reset_blocks_merge_even_with_low_confidence(self):
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, None, None, None, pages=[2])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema", schema="S", last_row_num=14),
            2: _hdr(2, None, None, None, schema="S", first_row_num=1),
        }
        result = consolidate_adjacent_runs([ev_a, ev_b], headers, low_confidence_pages={2})
        self.assertEqual(len(result), 2)

    def test_low_confidence_signal_requires_single_page_ev_b(self):
        ev_a = EventPartition(1, "2025-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, None, None, None, pages=[2, 3])
        headers = {
            1: _hdr(1, "2025-01-01", "Local", "Tema", schema="S"),
            2: _hdr(2, None, None, None, schema="S"),
            3: _hdr(3, None, None, None, schema="S"),
        }
        result = consolidate_adjacent_runs([ev_a, ev_b], headers, low_confidence_pages={2})
        self.assertEqual(len(result), 2)


class TestR5RobustSimilarity(unittest.TestCase):
    def test_similar_normalizes_accents_and_uses_token_set(self):
        self.assertAlmostEqual(event_partition._similar("Reunión", "REUNION"), 1.0)
        self.assertGreater(event_partition._similar("Centro Cultural Maldondo", "C25° Cultural Mollendo"), 0.55)

    def test_maldondo_mollendo_merges_under_case3_low_similarity(self):
        h1 = _hdr(1, "2025-07-09", "Centro Cultural Maldondo", "Maldondo", schema="S")
        h2 = _hdr(2, "2024-07-09", "C25° Cultural Mollendo", "Mollendo", schema="S")
        events = partition_events([h1, h2])
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].pages, [1, 2])
        self.assertEqual(events[0].fecha_iso, "2025-07-09")
        self.assertTrue(any(
            "HEADER_YEAR_CORRECTED_LOW_SIMILARITY" in w for w in events[0].warnings
        ))

    def test_low_similarity_threshold_is_configurable(self):
        h1 = _hdr(1, "2025-07-09", "Centro Cultural Maldondo", "Maldondo", schema="S")
        h2 = _hdr(2, "2024-07-09", "C25° Cultural Mollendo", "Mollendo", schema="S")
        with mock.patch.dict(os.environ, {"OCR_LOW_SIMILARITY_THRESHOLD": "0.90"}):
            events = partition_events([h1, h2])
        self.assertEqual(len(events), 2)

    def test_similar_falls_back_to_sequence_matcher_without_rapidfuzz(self):
        with mock.patch.dict(sys.modules, {"rapidfuzz": None}):
            sim = event_partition._similar("Centro Cultural Maldondo", "C25° Cultural Mollendo")
        self.assertGreater(sim, 0.55)
        self.assertAlmostEqual(event_partition._similar("Reunión", "REUNION"), 1.0)

    def test_low_similarity_not_relaxed_when_month_day_differs(self):
        h1 = _hdr(1, "2025-07-09", "Centro Cultural Maldondo", "Maldondo", schema="S")
        h2 = _hdr(2, "2024-08-10", "C25° Cultural Mollendo", "Mollendo", schema="S")
        events = partition_events([h1, h2])
        self.assertEqual(len(events), 2)

    def test_low_similarity_not_relaxed_when_pages_not_consecutive(self):
        h1 = _hdr(1, "2025-07-09", "Centro Cultural Maldondo", "Maldondo", schema="S")
        h2 = _hdr(3, "2024-07-09", "C25° Cultural Mollendo", "Mollendo", schema="S")
        events = partition_events([h1, h2])
        self.assertEqual(len(events), 2)


class TestR6InferenceFanout(unittest.TestCase):
    def test_default_fanout_is_zero(self):
        ev = EventPartition(1, "2025-01-01", "L", "T", pages=[1])
        self.assertEqual(ev.inference_fanout, 0)

    def test_high_fanout_warning_and_confidence_penalty(self):
        pages = list(range(24, 36))
        ev = EventPartition(15, "2026-04-30", "ISLAY MATARANI", "REUNIÓN", pages=pages)
        headers = {
            page: _hdr(page, "2026-04-30", "ISLAY MATARANI", "REUNIÓN", warnings=["YEAR_INFERRED"])
            for page in pages
        }
        compute_inference_fanout([ev], headers)
        self.assertEqual(ev.inference_fanout, 12)
        self.assertTrue(any("HIGH_FANOUT_INFERENCE: 12 páginas" in w for w in ev.warnings))
        self.assertEqual(ev.pages, pages)  # no cambia la agrupación

        high_score, high_reasons = confidence.score_event(ev.warnings)
        low_score, _ = confidence.score_event(["page 1: YEAR_INFERRED"])
        self.assertEqual(high_score, 0.45)
        self.assertEqual(low_score, 0.65)
        self.assertLess(high_score, low_score)
        self.assertTrue(high_reasons)

    def test_missing_header_date_counts_as_propagated(self):
        ev = EventPartition(1, "2025-01-01", "L", "T", pages=[1, 2])
        headers = {
            1: _hdr(1, "2025-01-01", "L", "T"),
            2: _hdr(2, None, None, None),
        }
        compute_inference_fanout([ev], headers)
        self.assertEqual(ev.inference_fanout, 1)
        self.assertFalse(any("HIGH_FANOUT_INFERENCE" in w for w in ev.warnings))

    def test_fanout_threshold_is_configurable(self):
        ev = EventPartition(1, "2025-01-01", "L", "T", pages=[1, 2])
        headers = {
            1: _hdr(1, "2025-01-01", "L", "T", warnings=["YEAR_INFERRED"]),
            2: _hdr(2, "2025-01-01", "L", "T", warnings=["YEAR_INFERRED"]),
        }
        with mock.patch.dict(os.environ, {"OCR_INFERENCE_FANOUT_THRESHOLD": "2"}):
            compute_inference_fanout([ev], headers)
        self.assertEqual(ev.inference_fanout, 2)
        self.assertTrue(any("HIGH_FANOUT_INFERENCE" in w for w in ev.warnings))

    def test_fanout_threshold_boundary(self):
        pages = [1, 2, 3, 4]
        headers = {
            page: _hdr(page, "2025-01-01", "L", "T", warnings=["YEAR_INFERRED"])
            for page in pages
        }
        ev_below = EventPartition(1, "2025-01-01", "L", "T", pages=list(pages))
        compute_inference_fanout([ev_below], headers)
        self.assertEqual(ev_below.inference_fanout, 4)
        self.assertFalse(any("HIGH_FANOUT_INFERENCE" in w for w in ev_below.warnings))

        ev_at = EventPartition(2, "2025-01-01", "L", "T", pages=list(pages))
        with mock.patch.dict(os.environ, {"OCR_INFERENCE_FANOUT_THRESHOLD": "4"}):
            compute_inference_fanout([ev_at], headers)
        self.assertEqual(ev_at.inference_fanout, 4)
        self.assertTrue(any("HIGH_FANOUT_INFERENCE: 4 páginas" in w for w in ev_at.warnings))

    def test_fanout_recompute_is_idempotent(self):
        ev = EventPartition(1, "2025-01-01", "L", "T", pages=[1, 2])
        headers = {
            1: _hdr(1, "2025-01-01", "L", "T", warnings=["YEAR_INFERRED"]),
            2: _hdr(2, "2025-01-01", "L", "T", warnings=["YEAR_INFERRED"]),
        }
        with mock.patch.dict(os.environ, {"OCR_INFERENCE_FANOUT_THRESHOLD": "2"}):
            compute_inference_fanout([ev], headers)
        self.assertTrue(any("HIGH_FANOUT_INFERENCE" in w for w in ev.warnings))

        headers[1].warnings = []
        headers[2].warnings = []
        compute_inference_fanout([ev], headers)
        self.assertEqual(ev.inference_fanout, 0)
        self.assertFalse(any("HIGH_FANOUT_INFERENCE" in w for w in ev.warnings))


class TestP2CorrelativeMonotonicity(unittest.TestCase):
    def test_isolated_out_of_order_reading(self):
        anomalies = detect_correlative_anomalies({1: [1, 2, 7, 4, 5]})
        self.assertEqual(len(anomalies), 1)
        self.assertIn("7", anomalies[0])
        self.assertIn("3", anomalies[0])
        self.assertIn("fuera de orden", anomalies[0])

    def test_forward_jump_suggests_missing_page(self):
        anomalies = detect_correlative_anomalies({1: [18, 19, 20], 2: [41, 42]})
        self.assertEqual(len(anomalies), 1)
        self.assertIn("20", anomalies[0])
        self.assertIn("41", anomalies[0])
        self.assertIn("página faltante", anomalies[0])

    def test_clean_sequence_has_no_anomalies(self):
        self.assertEqual(detect_correlative_anomalies({1: [1, 2, 3], 2: [4, 5, 6]}), [])
        self.assertEqual(detect_correlative_anomalies({1: [7, 8]}), [])
        self.assertEqual(detect_correlative_anomalies({1: [1, None, 2, 3]}), [])

    def test_out_of_order_reading_at_page_edges(self):
        start = detect_correlative_anomalies({1: [7, 1, 2, 3]})
        self.assertEqual(len(start), 1)
        self.assertIn("fuera de orden", start[0])
        self.assertIn("inicio", start[0])

        end = detect_correlative_anomalies({1: [1, 2, 3, 2]})
        self.assertEqual(len(end), 1)
        self.assertIn("fuera de orden", end[0])
        self.assertIn("final", end[0])

        two_rows = detect_correlative_anomalies({1: [7, 4]})
        self.assertEqual(len(two_rows), 1)
        self.assertIn("fuera de orden", two_rows[0])

    def test_duplicate_reading_not_double_reported(self):
        anomalies = detect_correlative_anomalies({1: [1, 2, 3, 3]})
        self.assertEqual(len(anomalies), 1)
        self.assertIn("fuera de orden", anomalies[0])


if __name__ == "__main__":
    unittest.main()
