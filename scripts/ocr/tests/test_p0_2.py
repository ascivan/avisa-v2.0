import sys
import unittest
from pathlib import Path

import cv2
import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import postprocess as pp  # noqa: E402
import segment  # noqa: E402
import pipeline  # noqa: E402
from robust_layout import PageResolution, compute_schema_vector, schema_has_keyword  # noqa: E402
from schema import AttendanceRowExtraction  # noqa: E402


class TestP02Geometry(unittest.TestCase):
    def test_detect_dni_column_span_from_labels(self):
        layout = segment.TableLayout(
            header_y0=0, header_y1=20, row_boundaries=[20, 40], table_x0=0, table_x1=300,
            column_count=4, schema_fingerprint="X",
            column_xs=[0, 60, 180, 240, 300],
            column_labels=["N", "NOMBRES Y APELLIDOS", "DNI", "FIRMA"],
        )
        self.assertEqual(segment.detect_dni_column_span(layout), (180, 240))

    def test_detect_dni_column_span_from_words(self):
        layout = segment.TableLayout(
            header_y0=0, header_y1=20, row_boundaries=[20, 40], table_x0=0, table_x1=300,
            column_count=3, schema_fingerprint="X",
            column_xs=[0, 100, 200, 300],
            column_labels=["", "", ""],
            header_words=[{"text": "DNI", "left": 210, "top": 2, "width": 30, "height": 10, "conf": 90}],
        )
        self.assertEqual(segment.detect_dni_column_span(layout), (200, 300))

    def test_cut_rows_produces_dni_crop_and_labels(self):
        img = np.full((160, 320, 3), 255, dtype=np.uint8)
        for y in (20, 60, 100, 140):
            cv2.line(img, (20, y), (300, y), (0, 0, 0), 2)
        for x in (20, 100, 200, 300):
            cv2.line(img, (x, 20), (x, 140), (0, 0, 0), 2)
        # handwriting-like ink in both rows
        cv2.rectangle(img, (30, 70), (90, 85), (0, 0, 0), -1)
        cv2.rectangle(img, (210, 70), (270, 85), (0, 0, 0), -1)
        cv2.rectangle(img, (30, 110), (90, 125), (0, 0, 0), -1)
        cv2.rectangle(img, (210, 110), (270, 125), (0, 0, 0), -1)
        layout = segment.TableLayout(
            header_y0=20, header_y1=60, row_boundaries=[60, 100, 140],
            table_x0=20, table_x1=300, column_count=4, schema_fingerprint="X",
            column_xs=[20, 100, 200, 300],
            column_labels=["N", "NOMBRE", "DNI", "FIRMA"],
            dni_col_span=(200, 300),
        )
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertEqual(len(crops), 2)
        for c in crops:
            self.assertIsNotNone(c.dni_crop)
            self.assertEqual(c.column_labels, ["N", "NOMBRE", "DNI", "FIRMA"])
            self.assertEqual(c.body_offset_y, 0)

    def test_cut_rows_falls_back_to_header_strip_without_labels(self):
        img = np.full((160, 320, 3), 255, dtype=np.uint8)
        for y in (20, 60, 100, 140):
            cv2.line(img, (20, y), (300, y), (0, 0, 0), 2)
        for x in (20, 100, 200, 300):
            cv2.line(img, (x, 20), (x, 140), (0, 0, 0), 2)
        cv2.rectangle(img, (30, 70), (90, 85), (0, 0, 0), -1)
        layout = segment.TableLayout(
            header_y0=20, header_y1=60, row_boundaries=[60, 100, 140],
            table_x0=20, table_x1=300, column_count=4, schema_fingerprint="X",
            column_xs=[20, 100, 200, 300], column_labels=[],
        )
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertEqual(len(crops), 2)
        self.assertGreater(crops[0].body_offset_y, 0)


class TestP02DniCandidates(unittest.TestCase):
    def test_extract_candidates_excludes_phone_overflow(self):
        text = "Juan Perez 48264573 91497044 968218378"
        self.assertEqual(pp._extract_dni_candidates(text, ""), ["48264573"])

    def test_extract_candidates_excludes_celular(self):
        text = "48264573 48264573"
        self.assertEqual(pp._extract_dni_candidates(text, "48264573"), [])

    def test_cross_check_truncated_mobile_kept(self):
        res = pp.cross_check_dni_celular("48264573", "91497044")
        self.assertEqual(res.dni_final, "48264573")
        self.assertEqual(res.celular_final, "91497044")
        self.assertFalse(res.dni_copied_to_phone)
        self.assertTrue(any("TRUNCADO" in n for n in res.notes))

    def test_cross_check_mobile_in_dni_cell(self):
        res = pp.cross_check_dni_celular("914970441", "914970441")
        self.assertIsNone(res.dni_final)
        self.assertEqual(res.celular_final, "914970441")

    def test_no_dni_column_keeps_phone(self):
        res = pipeline._cross_check_for_page(False, "96605199", "96605199")
        self.assertIsNone(res.dni_final)
        self.assertEqual(res.celular_final, "96605199")
        self.assertFalse(res.dni_copied_to_phone)
        res2 = pipeline._cross_check_for_page(False, "96605199", None)
        self.assertEqual(res2.celular_final, "96605199")


class TestP02SecondaryVerification(unittest.TestCase):
    def test_phone_overflow_does_not_conflict(self):
        res = pp.verify_dni_secondary(
            dni_final="48264573",
            texto_crudo="Juan Paul Mogollon Vivas 48264573 dirigente 91497044",
            celular_final=None,
            use_tesseract=False,
        )
        self.assertFalse(res.dual_ocr_digit_conflict)
        self.assertTrue(res.secondary_recognizer_agrees)

    def test_tokens_confirm(self):
        res = pp.verify_dni_secondary(
            dni_final="48264573", texto_crudo="", celular_final=None,
            use_tesseract=True, tess_tokens=["48264573"],
        )
        self.assertTrue(res.secondary_recognizer_agrees)
        self.assertFalse(res.dual_ocr_digit_conflict)

    def test_strong_conflict_one_digit(self):
        res = pp.verify_dni_secondary(
            dni_final="48264573", texto_crudo="", celular_final=None,
            use_tesseract=True, tess_tokens=["48264574"],
        )
        self.assertFalse(res.secondary_recognizer_agrees)
        self.assertTrue(res.dual_ocr_digit_conflict)
        self.assertEqual(res.conflict_strength, "strong")

    def test_weak_conflict_two_digits(self):
        res = pp.verify_dni_secondary(
            dni_final="48264573", texto_crudo="", celular_final=None,
            use_tesseract=True, tess_tokens=["48264599"],
        )
        self.assertIsNone(res.secondary_recognizer_agrees)
        self.assertFalse(res.dual_ocr_digit_conflict)
        self.assertEqual(res.conflict_strength, "weak")

    def test_batch_with_fake_recognizer(self):
        class FakeRec:
            def read_digits(self, crop):
                return ["12345678"]
        crops = [np.zeros((10, 10, 3), dtype=np.uint8), None]
        out = pp.recognize_dni_batch(crops, max_workers=2, recognizer=FakeRec())
        self.assertEqual(out[0], ["12345678"])
        self.assertEqual(out[1], [])


class TestP02BlankAndSchema(unittest.TestCase):
    def test_is_blank_extraction(self):
        blank = AttendanceRowExtraction(tiene_firma=False, observacion_visual="FILA_VACIA")
        self.assertTrue(pp.is_blank_extraction(blank))
        with_name = AttendanceRowExtraction(tiene_firma=False, observacion_visual="FILA_VACIA",
                                            nombres="Juan")
        self.assertFalse(pp.is_blank_extraction(with_name))
        with_sig = AttendanceRowExtraction(tiene_firma=True, observacion_visual="FILA_VACIA")
        self.assertFalse(pp.is_blank_extraction(with_sig))

    def test_page_has_dni_column(self):
        img = np.zeros((10, 10, 3), dtype=np.uint8)
        def res(vec):
            return PageResolution(1, 0, img, 1.0, True, False, "OK", schema_vector=vec)
        self.assertFalse(pipeline._page_has_dni_column(res({"DNI": False, "CORREO": True, "FIRMA": True})))
        self.assertTrue(pipeline._page_has_dni_column(res({"DNI": True, "CORREO": True})))
        self.assertTrue(pipeline._page_has_dni_column(res({"DNI": False, "FIRMA": True})))
        self.assertTrue(pipeline._page_has_dni_column(res({"DNI": False, "CORREO": False})))
        self.assertTrue(pipeline._page_has_dni_column(res(None)))

    def test_schema_keyword_word_aware(self):
        vec = compute_schema_vector("N° NOMBRES Y APELLIDOS DIRECCION TELEFONO CORREO")
        self.assertFalse(schema_has_keyword(vec, "DNI"))
        vec2 = compute_schema_vector("NOMBRES Y APELLIDOS DNI CARGO")
        self.assertTrue(schema_has_keyword(vec2, "DNI"))
        vec3 = compute_schema_vector("BNI CARGO")
        self.assertTrue(schema_has_keyword(vec3, "DNI"))

    def test_reniec_check_digit_on_9_digit(self):
        # 8-digit DNI + valid check digit should be flagged valid.
        dni8 = "48264573"
        expected = pp.reniec_check_digit(dni8)
        r = pp.triage_dni(dni8 + expected)
        self.assertEqual(r.dni_padded_candidate, dni8)
        self.assertTrue(r.check_digit_valid)


if __name__ == "__main__":
    unittest.main()
