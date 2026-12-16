import sys
import unittest
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import confidence  # noqa: E402


class TestConfidenceEventScore(unittest.TestCase):
    """R-6: event_score solo controla VERIFICADO y no escala a ALERTA_CRITICA."""

    def _good_row_scores(self) -> tuple[float, float]:
        dni_sc, _ = confidence.score_dni(None, "OK_8_DIGITS", True)
        name_sc, _ = confidence.score_name(None, True)
        return dni_sc, name_sc

    def test_high_fanout_inference_is_revision_not_alert(self):
        dni_sc, name_sc = self._good_row_scores()
        event_sc, _ = confidence.score_event(
            ["HIGH_FANOUT_INFERENCE: 12 páginas dependen de una fecha no verificada directamente"]
        )
        self.assertEqual(event_sc, 0.45)
        conf = confidence.classify(dni_sc, name_sc, event_sc, "OK_8_DIGITS", False, False)
        self.assertEqual(conf.status, "REVISION_SUGERIDA")
        self.assertNotEqual(conf.status, "ALERTA_CRITICA")

    def test_unanchored_event_is_revision(self):
        dni_sc, name_sc = self._good_row_scores()
        event_sc, _ = confidence.score_event(["page 3: UNANCHORED_EVENT (no date)"])
        self.assertEqual(event_sc, 0.50)
        conf = confidence.classify(dni_sc, name_sc, event_sc, "OK_8_DIGITS", False, False)
        self.assertEqual(conf.status, "REVISION_SUGERIDA")

    def test_insufficient_row_evidence_is_alert(self):
        conf = confidence.classify(0.50, 0.60, 1.0, "OK_8_DIGITS", False, False)
        self.assertEqual(conf.status, "ALERTA_CRITICA")

    def test_high_fanout_inference_blocks_verified(self):
        dni_sc, name_sc = self._good_row_scores()
        event_sc, _ = confidence.score_event(["HIGH_FANOUT_INFERENCE: 12 páginas"])
        year_sc, _ = confidence.score_event(["page 1: YEAR_INFERRED"])
        self.assertEqual(event_sc, 0.45)
        self.assertLess(event_sc, year_sc)
        conf = confidence.classify(dni_sc, name_sc, event_sc, "OK_8_DIGITS", False, False)
        self.assertNotEqual(conf.status, "VERIFICADO")
        self.assertEqual(conf.status, "REVISION_SUGERIDA")


if __name__ == "__main__":
    unittest.main()
