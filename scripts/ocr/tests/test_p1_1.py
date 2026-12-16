import inspect
import os
import sys
import tempfile
import unittest
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import confidence  # noqa: E402
import postprocess as pp  # noqa: E402
import vlm_client  # noqa: E402


class TestP11Scoring(unittest.TestCase):
    def test_clean_row_reaches_verified(self):
        dni_sc, _ = confidence.score_dni(None, "OK_8_DIGITS", True)
        name_sc, _ = confidence.score_name(None, True)
        self.assertGreaterEqual(dni_sc, 0.90)
        self.assertGreaterEqual(name_sc, 0.85)
        conf = confidence.classify(dni_sc, name_sc, 1.0, "OK_8_DIGITS", False, False)
        self.assertEqual(conf.status, "VERIFICADO")

    def test_inconclusive_secondary_is_revision(self):
        dni_sc, _ = confidence.score_dni(None, "OK_8_DIGITS", None)
        name_sc, _ = confidence.score_name(None, True)
        conf = confidence.classify(dni_sc, name_sc, 1.0, "OK_8_DIGITS", False, False)
        self.assertEqual(conf.status, "REVISION_SUGERIDA")

    def test_out_of_lexicon_penalty(self):
        name_sc, reasons = confidence.score_name(None, False)
        self.assertEqual(name_sc, 0.72)
        self.assertTrue(reasons)

    def test_missing_name_is_revision_not_alert(self):
        dni_sc, _ = confidence.score_dni(None, "OK_8_DIGITS", True)
        name_sc, _ = confidence.score_name(None, False, name_present=False)
        conf = confidence.classify(dni_sc, name_sc, 1.0, "OK_8_DIGITS", False, False,
                                   name_present=False)
        self.assertEqual(conf.status, "REVISION_SUGERIDA")

    def test_empty_dni_is_revision(self):
        dni_sc, _ = confidence.score_dni(None, "EMPTY", None)
        name_sc, _ = confidence.score_name(None, True)
        conf = confidence.classify(dni_sc, name_sc, 1.0, "EMPTY", False, False)
        self.assertEqual(conf.status, "REVISION_SUGERIDA")

    def test_no_dni_column_can_verify(self):
        dni_sc, _ = confidence.score_dni(None, "NO_DNI_COLUMN", None, has_dni_column=False)
        name_sc, _ = confidence.score_name(None, True)
        conf = confidence.classify(dni_sc, name_sc, 1.0, "NO_DNI_COLUMN", False, False,
                                   has_dni_column=False)
        self.assertEqual(conf.status, "VERIFICADO")

    def test_strong_conflict_is_alert(self):
        conf = confidence.classify(0.5, 0.85, 1.0, "OK_8_DIGITS", False, True)
        self.assertEqual(conf.status, "ALERTA_CRITICA")

    def test_weak_conflict_is_not_alert(self):
        conf = confidence.classify(0.90, 0.85, 1.0, "OK_8_DIGITS", False, True,
                                   secondary_conflict_strong=False)
        self.assertNotEqual(conf.status, "ALERTA_CRITICA")
        self.assertLessEqual(conf.dni_score, 0.80)

    def test_event_warning_blocks_verified(self):
        dni_sc, _ = confidence.score_dni(None, "OK_8_DIGITS", True)
        name_sc, _ = confidence.score_name(None, True)
        event_sc, _ = confidence.score_event(["UNANCHORED_EVENT"])
        conf = confidence.classify(dni_sc, name_sc, event_sc, "OK_8_DIGITS", False, False)
        self.assertEqual(conf.status, "REVISION_SUGERIDA")

    def test_reniec_bonus(self):
        base, _ = confidence.score_dni(None, "OK_8_DIGITS", None)
        boosted, _ = confidence.score_dni(None, "OK_8_DIGITS", None, reniec_check_digit_valid=True)
        self.assertGreater(boosted, base)


class TestP11LexiconAndVerifier(unittest.TestCase):
    def test_external_lexicon_loaded(self):
        old = os.environ.get("OCR_SURNAME_LEXICON_PATH")
        pp._SURNAME_LEXICON_CACHE = None
        try:
            with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
                f.write("ApellidoNuevo\n")
                path = f.name
            os.environ["OCR_SURNAME_LEXICON_PATH"] = path
            ok, _ = pp.surname_lexicon_check("APELLIDONUEVO")
            self.assertTrue(ok)
        finally:
            if old is None:
                os.environ.pop("OCR_SURNAME_LEXICON_PATH", None)
            else:
                os.environ["OCR_SURNAME_LEXICON_PATH"] = old
            pp._SURNAME_LEXICON_CACHE = None
            try:
                os.unlink(path)
            except OSError:
                pass

    def test_batch_extra_lexicon(self):
        ok, _ = pp.surname_lexicon_check("APELLIDO_RARO", extra_lexicon={"APELLIDO_RARO"})
        self.assertTrue(ok)

    def test_verifier_preflight_disabled_by_default(self):
        sig = inspect.signature(vlm_client.preflight_check_vlm)
        self.assertFalse(sig.parameters["check_verifier"].default)
        self.assertFalse(hasattr(vlm_client, "verify_vlm_structured"))

    def test_credentials_untouched(self):
        self.assertTrue(vlm_client.OPENROUTER_API_KEY)
        self.assertEqual(vlm_client.VLMConfig().api_key, vlm_client.OPENROUTER_API_KEY)


if __name__ == "__main__":
    unittest.main()
