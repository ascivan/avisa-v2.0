import sys
import unittest
from pathlib import Path

import cv2
import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import dedup  # noqa: E402
import postprocess as pp  # noqa: E402
import segment  # noqa: E402


def _draw_table(img: np.ndarray, xs: list[int], ys: list[int]) -> None:
    """Dibuja una grilla simple de tabla (líneas horizontales y verticales)."""
    for y in ys:
        cv2.line(img, (xs[0], y), (xs[-1], y), (0, 0, 0), 2)
    for x in xs:
        cv2.line(img, (x, ys[0]), (x, ys[-1]), (0, 0, 0), 2)


def _blob_ink(img: np.ndarray, x0: int, y0: int, x1: int, y1: int,
              step: int = 8, radius: int = 2) -> None:
    """Dibuja tinta tipo manuscrita con pequeños trazos que no parecen líneas de grilla."""
    for y in range(y0, y1 + 1, step):
        for x in range(x0, x1 + 1, step):
            cv2.circle(img, (x, y), radius, (0, 0, 0), -1)


class TestR3HeightFlags(unittest.TestCase):
    def test_short_and_tall_height_flags(self):
        # Alturas: 80, 80, 80, 30 (corta), 200 (alta). Mediana = 80.
        heights = [80, 80, 80, 30, 200]
        boundaries = [40]
        for h in heights:
            boundaries.append(boundaries[-1] + h)
        img_h = boundaries[-1] + 40
        img = np.full((img_h, 420, 3), 255, dtype=np.uint8)
        _draw_table(img, [20, 400], boundaries)

        # Tinta en cada fila (en la zona izquierda para evitar fusión de subfilas).
        for i in range(len(heights)):
            y0, y1 = boundaries[i], boundaries[i + 1]
            _blob_ink(img, 30, y0 + 8, 80, min(y1 - 6, y0 + 22), step=10, radius=2)
        # Tinta extra en la fila alta para que el split tenga contenido en ambos tramos.
        tall_y0, tall_y1 = boundaries[4], boundaries[5]
        _blob_ink(img, 30, tall_y0 + 90, 80, tall_y1 - 12, step=10, radius=2)

        layout = segment.TableLayout(
            header_y0=0, header_y1=40, row_boundaries=boundaries,
            table_x0=20, table_x1=400, column_count=2, schema_fingerprint="X",
            column_xs=[20, 400], column_labels=["NOMBRE", "OTRO"],
        )
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        flags = [c.height_flag for c in crops]
        self.assertIn("SHORT_SUSPECT_NOISE", flags)
        self.assertIn("TALL_SUSPECT", flags)


class TestR3SplitRowFlag(unittest.TestCase):
    def test_single_token_is_possible_split(self):
        self.assertTrue(pp.flag_possible_split_row("Perez", None, None))
        self.assertTrue(pp.flag_possible_split_row(None, None, "Juan"))
        self.assertTrue(pp.flag_possible_split_row("", "Garcia", ""))

    def test_multiple_tokens_or_empty_is_not_split(self):
        self.assertFalse(pp.flag_possible_split_row("Perez", "Garcia", "Juan"))
        self.assertFalse(pp.flag_possible_split_row(None, None, None))
        self.assertFalse(pp.flag_possible_split_row("", "", ""))
        self.assertFalse(pp.flag_possible_split_row("FILA_VACIA", None, None))


class TestR3MergeSplitRows(unittest.TestCase):
    def _p16_fixture(self):
        # Fixture exacto p16_r04 / p16_r05 (datos reales de la auditoría).
        row4 = {
            "row_id": "p16_r04",
            "page": 16,
            "event_id": 8,
            "fecha_evento": "2016-08-07",
            "lugar_evento": "Sedeno - sele T",
            "tema_evento": "Cooperativo",
            "numero_fila": None,
            "apellido_paterno": "JUANEZ",
            "apellido_materno": "RUIZ",
            "nombres": "HENRY",
            "texto_crudo": "HENRY JUANEZ RUIZ",
            "dni_final": "44557328",
            "dni_status": "OK_8_DIGITS",
            "tipo_doc": "DNI",
            "cargo": "PRESIDENTE",
            "organizacion_ospa": "APADEXPO PANACHIQUE GLEDEPESARPA.",
            "institucion": None,
            "ubicacion": None,
            "correo": "henry17-77@hotmail.com",
            "celular_final": "930445426",
            "tiene_firma": True,
            "dni_copiado_a_celular": False,
            "observacion_visual": "OK",
            "estado_confianza": "ALERTA_CRITICA",
            "dni_score": 0.5,
            "name_score": 0.72,
            "posibles_duplicados": "",
            "advertencias": "conflicto OCR secundario: VLM=44557328 vs reconocedor=44551328",
        }
        row5 = {
            "row_id": "p16_r05",
            "page": 16,
            "event_id": 8,
            "fecha_evento": "2016-08-07",
            "lugar_evento": "Sedeno - sele T",
            "tema_evento": "Cooperativo",
            "numero_fila": "1",
            "apellido_paterno": "RUIZ",
            "apellido_materno": "SANCHEZ",
            "nombres": "HENRY JUANEZ ROBERT",
            "texto_crudo": (
                "HENRY JUANEZ RUIZ ROBERT RUIZ SANCHEZ 44557328. PRESIDENTE "
                "GREDEPESARPA. henry17_77@hotmai.com 930445426 45039208 SECRETARIO "
                "GREDEPESARPA. PAPACHIQUE. roher62@gmail.com 946498826"
            ),
            "dni_final": "45039208",
            "dni_status": "OK_8_DIGITS",
            "tipo_doc": "DNI",
            "cargo": "SECRETARIO",
            "organizacion_ospa": "GREDEPESARPA. PAPACHIQUE.",
            "institucion": None,
            "ubicacion": None,
            "correo": "roher62@gmail.com",
            "celular_final": "946498826",
            "tiene_firma": True,
            "dni_copiado_a_celular": False,
            "observacion_visual": "OK",
            "estado_confianza": "ALERTA_CRITICA",
            "dni_score": 0.5,
            "name_score": 0.85,
            "posibles_duplicados": "",
            "advertencias": (
                "POSIBLE_RENGLON_PARTIDO; conflicto numérico: "
                "dni=45039208 vs texto_crudo=44557328"
            ),
        }
        row_meta = {
            "p16_r04": {"name_text": "HENRY JUANEZ RUIZ", "dni_status": "OK_8_DIGITS"},
            "p16_r05": {"name_text": "HENRY JUANEZ ROBERT RUIZ SANCHEZ",
                        "possible_split_row": True},
        }
        return [row4, row5], row_meta

    def test_p16_r04_p16_r05_merge_into_one_row(self):
        rows, meta = self._p16_fixture()
        merged = dedup.merge_split_rows(rows, meta)
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["row_id"], "p16_r04")
        self.assertIn("FILAS_FUSIONADAS: p16_r04+p16_r05", merged[0]["advertencias"])
        self.assertIn("p16_r04", meta)
        self.assertNotIn("p16_r05", meta)
        self.assertEqual(meta["p16_r04"]["merged_fragments"], ["p16_r04", "p16_r05"])

    def test_non_adjacent_rows_not_merged(self):
        rows, meta = self._p16_fixture()
        rows[1]["row_id"] = "p16_r06"
        rows[1]["page"] = 16
        merged = dedup.merge_split_rows(rows, meta)
        self.assertEqual(len(merged), 2)


class TestR7ArrastreVertical(unittest.TestCase):
    def _two_row_fixture(self):
        img = np.full((220, 420, 3), 255, dtype=np.uint8)
        xs = [20, 120, 200, 300, 400]
        ys = [40, 100, 160]
        _draw_table(img, xs, ys)
        # Fila 1: Organización con texto denso; FIRMA con tinta.
        _blob_ink(img, 30, 55, 100, 80, step=10, radius=2)
        _blob_ink(img, 210, 55, 290, 80, step=8, radius=2)
        _blob_ink(img, 310, 55, 390, 80, step=8, radius=2)
        # Fila 2: Organización casi vacía con una marca vertical centrada; FIRMA en blanco.
        _blob_ink(img, 30, 115, 100, 140, step=10, radius=2)
        for y in (124, 130, 136):
            cv2.circle(img, (250, y), 2, (0, 0, 0), -1)
        layout = segment.TableLayout(
            header_y0=0, header_y1=40, row_boundaries=ys,
            table_x0=20, table_x1=400, column_count=4, schema_fingerprint="X",
            column_xs=xs,
            column_labels=["NOMBRE", "DNI", "ORGANIZACION", "FIRMA"],
        )
        return img, layout

    def test_second_row_flags_possible_arrastre_vertical(self):
        img, layout = self._two_row_fixture()
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertEqual(len(crops), 2)
        self.assertFalse(crops[0].possible_arrastre_vertical)
        self.assertTrue(crops[1].possible_arrastre_vertical)
        self.assertEqual(crops[1].arrastre_vertical_column, "ORGANIZACION")
        self.assertEqual(crops[1].arrastre_vertical_field, "organizacion_ospa")


class TestR8CeNineDigits(unittest.TestCase):
    def test_ce_prefix_00(self):
        res = pp.triage_dni("001234567")
        self.assertEqual(res.tipo_doc_guess, "CE")
        self.assertEqual(res.status, "OK_CE_9_DIGITS")
        self.assertNotEqual(res.dni_padded_candidate, "00123456")
        self.assertIsNone(res.dni_padded_candidate)

    def test_cross_check_does_not_treat_ce_as_mobile(self):
        res = pp.cross_check_dni_celular("001234567", None)
        self.assertEqual(res.dni_final, "001234567")
        self.assertIsNone(res.celular_final)
        self.assertFalse(res.dni_copied_to_phone)


class TestR9SignatureVisualGuard(unittest.TestCase):
    def test_blank_signature_cell_with_vlm_true_warns(self):
        img = np.full((220, 420, 3), 255, dtype=np.uint8)
        xs = [20, 120, 200, 300, 400]
        ys = [40, 100, 160]
        _draw_table(img, xs, ys)
        _blob_ink(img, 30, 55, 100, 80, step=10, radius=2)
        _blob_ink(img, 30, 115, 100, 140, step=10, radius=2)
        # Columna FIRMA (300-400) queda en blanco en ambas filas.
        layout = segment.TableLayout(
            header_y0=0, header_y1=40, row_boundaries=ys,
            table_x0=20, table_x1=400, column_count=4, schema_fingerprint="X",
            column_xs=xs,
            column_labels=["NOMBRE", "DNI", "ORGANIZACION", "FIRMA"],
        )
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertEqual(len(crops), 2)
        for crop in crops:
            self.assertIsNotNone(crop.firma_ink_ratio)
            self.assertLess(crop.firma_ink_ratio, 0.005)
            self.assertEqual(
                pp.check_signature_visual_consistency(True, crop.firma_ink_ratio),
                "FIRMA_DISCREPANCIA_VISUAL",
            )
            self.assertIsNone(pp.check_signature_visual_consistency(False, crop.firma_ink_ratio))

    def test_signature_consistency_edges(self):
        self.assertIsNone(pp.check_signature_visual_consistency(True, None))
        self.assertIsNone(pp.check_signature_visual_consistency(True, 0.02))
        self.assertEqual(
            pp.check_signature_visual_consistency(False, 0.02),
            "FIRMA_DISCREPANCIA_VISUAL",
        )


class TestR10EmailNormalization(unittest.TestCase):
    def test_common_domain_typo_corrected(self):
        value, note = pp.normalize_email("juan@gmial.com")
        self.assertEqual(value, "juan@gmail.com")
        self.assertEqual(note, "CORREO_DOMINIO_CORREGIDO: juan@gmial.com -> juan@gmail.com")

    def test_hotmal_and_gmai_corrected(self):
        value, note = pp.normalize_email("ana@hotmal.com")
        self.assertEqual(value, "ana@hotmail.com")
        self.assertIn("CORREO_DOMINIO_CORREGIDO", note)
        value2, note2 = pp.normalize_email("luis@gmai.com")
        self.assertEqual(value2, "luis@gmail.com")
        self.assertIn("CORREO_DOMINIO_CORREGIDO", note2)

    def test_invalid_email_kept_with_note(self):
        value, note = pp.normalize_email("no es un correo")
        self.assertEqual(value, "no es un correo")
        self.assertEqual(note, "CORREO_SINTAXIS_INVALIDA")

    def test_valid_email_untouched(self):
        value, note = pp.normalize_email("juan@gmail.com")
        self.assertEqual(value, "juan@gmail.com")
        self.assertIsNone(note)
        self.assertEqual(pp.normalize_email(None), (None, None))


class TestR3HeightThresholdBoundaries(unittest.TestCase):
    def _crops_for_heights(self, heights: list[int]) -> list:
        boundaries = [40]
        for h in heights:
            boundaries.append(boundaries[-1] + h)
        img_h = boundaries[-1] + 40
        img = np.full((img_h, 420, 3), 255, dtype=np.uint8)
        _draw_table(img, [20, 400], boundaries)
        for i, h in enumerate(heights):
            y0, y1 = boundaries[i], boundaries[i + 1]
            _blob_ink(img, 30, y0 + 8, 80, min(y1 - 6, y0 + 22), step=10, radius=2)
            if h > 1.7 * 80:
                _blob_ink(img, 30, y0 + 90, 80, y1 - 12, step=10, radius=2)
        layout = segment.TableLayout(
            header_y0=0, header_y1=40, row_boundaries=boundaries,
            table_x0=20, table_x1=400, column_count=2, schema_fingerprint="X",
            column_xs=[20, 400], column_labels=["NOMBRE", "OTRO"],
        )
        return segment.cut_rows(img, layout, empty_ink_thresh=0.001)

    def test_threshold_constants_match_requirement(self):
        self.assertEqual(segment.SHORT_ROW_RATIO, 0.55)
        self.assertEqual(segment.TALL_ROW_RATIO, 2.10)

    def test_short_threshold_is_strict(self):
        # Mediana 80: 43 < 44 -> SHORT; 44 == 0.55*80 -> no SHORT.
        crops_short = self._crops_for_heights([80, 80, 80, 43, 80])
        self.assertIn("SHORT_SUSPECT_NOISE", [c.height_flag for c in crops_short])
        crops_ok = self._crops_for_heights([80, 80, 80, 44, 80])
        self.assertNotIn("SHORT_SUSPECT_NOISE", [c.height_flag for c in crops_ok])

    def test_tall_threshold_is_strict(self):
        # Mediana 80: 168 == 2.10*80 -> no TALL_SUSPECT; 169 > 168 -> TALL_SUSPECT.
        crops_ok = self._crops_for_heights([80, 80, 80, 168, 80])
        self.assertNotIn("TALL_SUSPECT", [c.height_flag for c in crops_ok])
        crops_tall = self._crops_for_heights([80, 80, 80, 169, 80])
        self.assertIn("TALL_SUSPECT", [c.height_flag for c in crops_tall])


class TestR3SplitRowFlagEdges(unittest.TestCase):
    def test_fila_vacia_variants_and_whitespace(self):
        self.assertFalse(pp.flag_possible_split_row("fila_vacía", None, None))
        self.assertFalse(pp.flag_possible_split_row("FILA_VACIA", "Perez", None))
        self.assertTrue(pp.flag_possible_split_row("  Perez  ", " ", ""))


class TestR3MergeSplitRowsEdges(unittest.TestCase):
    def _row(self, row_id, page, paterno, materno, nombres, dni, texto, adv=""):
        return {
            "row_id": row_id,
            "page": page,
            "apellido_paterno": paterno,
            "apellido_materno": materno,
            "nombres": nombres,
            "dni_final": dni,
            "texto_crudo": texto,
            "advertencias": adv,
        }

    def test_three_fragments_keep_all_ids_in_note_and_meta(self):
        rows = [
            self._row("p16_r04", 16, "JUANEZ", "RUIZ", "HENRY", "44557328",
                      "HENRY JUANEZ RUIZ"),
            self._row("p16_r05", 16, "RUIZ", "SANCHEZ", "HENRY JUANEZ ROBERT",
                      "45039208", "HENRY JUANEZ RUIZ 44557328", "POSIBLE_RENGLON_PARTIDO"),
            self._row("p16_r06", 16, "ROBERT", None, None, None, "ROBERT",
                      "POSIBLE_RENGLON_PARTIDO"),
        ]
        meta = {
            "p16_r04": {"name_text": "HENRY JUANEZ RUIZ"},
            "p16_r05": {"name_text": "RUIZ", "possible_split_row": True},
            "p16_r06": {"name_text": "ROBERT", "possible_split_row": True},
        }
        merged = dedup.merge_split_rows(rows, meta)
        self.assertEqual(len(merged), 1)
        self.assertIn("FILAS_FUSIONADAS: p16_r04+p16_r05+p16_r06", merged[0]["advertencias"])
        self.assertEqual(meta["p16_r04"]["merged_fragments"],
                         ["p16_r04", "p16_r05", "p16_r06"])
        self.assertNotIn("p16_r05", meta)
        self.assertNotIn("p16_r06", meta)

    def test_different_page_not_merged(self):
        rows = [
            self._row("p16_r04", 16, "JUANEZ", "RUIZ", "HENRY", "44557328",
                      "HENRY JUANEZ RUIZ"),
            self._row("p17_r05", 17, "RUIZ", None, None, "44557328",
                      "HENRY JUANEZ RUIZ", "POSIBLE_RENGLON_PARTIDO"),
        ]
        merged = dedup.merge_split_rows(rows)
        self.assertEqual(len(merged), 2)

    def test_conflicting_dni_not_merged(self):
        rows = [
            self._row("p16_r04", 16, "JUANEZ", "RUIZ", "HENRY", "11111111",
                      "HENRY JUANEZ RUIZ"),
            self._row("p16_r05", 16, "RUIZ", None, None, "22222222",
                      "HENRY JUANEZ RUIZ", "POSIBLE_RENGLON_PARTIDO"),
        ]
        merged = dedup.merge_split_rows(rows)
        self.assertEqual(len(merged), 2)

    def test_alias_exists(self):
        self.assertIs(dedup.merge_adjacent_split_rows, dedup.merge_split_rows)


class TestR7ArrastreVerticalEdges(unittest.TestCase):
    def _fixture(self, labels: list[str], mark_x: int = 270):
        img = np.full((220, 420, 3), 255, dtype=np.uint8)
        xs = [20, 120, 220, 320, 400]
        ys = [40, 100, 160]
        _draw_table(img, xs, ys)
        # Fila 1: texto denso en NOMBRE y en la columna de organización/ubicación.
        _blob_ink(img, 30, 55, 100, 80, step=10, radius=2)
        _blob_ink(img, 230, 55, 310, 80, step=8, radius=2)
        # Fila 2: NOMBRE con texto y marca vertical en la columna de organización/ubicación.
        _blob_ink(img, 30, 115, 100, 140, step=10, radius=2)
        for y in (124, 130, 136):
            cv2.circle(img, (mark_x, y), 2, (0, 0, 0), -1)
        layout = segment.TableLayout(
            header_y0=0, header_y1=40, row_boundaries=ys,
            table_x0=20, table_x1=400, column_count=4, schema_fingerprint="X",
            column_xs=xs, column_labels=labels,
        )
        return img, layout

    def test_ubicacion_maps_to_ubicacion_field(self):
        img, layout = self._fixture(["NOMBRE", "DNI", "UBICACION", "FIRMA"])
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertEqual(len(crops), 2)
        self.assertFalse(crops[0].possible_arrastre_vertical)
        self.assertTrue(crops[1].possible_arrastre_vertical)
        self.assertEqual(crops[1].arrastre_vertical_column, "UBICACION")
        self.assertEqual(crops[1].arrastre_vertical_field, "ubicacion_caleta_region")

    def test_accented_organizacion_label_detected(self):
        img, layout = self._fixture(["NOMBRE", "DNI", "ORGANIZACIÓN", "FIRMA"])
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertTrue(crops[1].possible_arrastre_vertical)
        self.assertEqual(crops[1].arrastre_vertical_column, "ORGANIZACIÓN")
        self.assertEqual(crops[1].arrastre_vertical_field, "organizacion_ospa")

    def test_empty_org_cell_not_flagged(self):
        img, layout = self._fixture(["NOMBRE", "DNI", "ORGANIZACION", "FIRMA"])
        img[115:145, 225:315] = 255  # borra la marca vertical de la fila 2
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertFalse(crops[1].possible_arrastre_vertical)


class TestR8CeNineDigitsEdges(unittest.TestCase):
    def test_ce_with_punctuation_and_spaces(self):
        res = pp.triage_dni(" 00-123-4567 ")
        self.assertEqual(res.status, "OK_CE_9_DIGITS")
        self.assertEqual(res.tipo_doc_guess, "CE")
        self.assertEqual(res.dni_raw, "001234567")
        self.assertIsNone(res.dni_padded_candidate)

    def test_ce_with_mobile_keeps_mobile(self):
        res = pp.cross_check_dni_celular("001234567", "987654321")
        self.assertEqual(res.dni_final, "001234567")
        self.assertEqual(res.celular_final, "987654321")
        self.assertFalse(res.dni_copied_to_phone)

    def test_ce_not_copied_to_celular_when_same(self):
        res = pp.cross_check_dni_celular("001234567", "001234567")
        self.assertEqual(res.dni_final, "001234567")
        self.assertIsNone(res.celular_final)
        self.assertFalse(res.dni_copied_to_phone)

    def test_mobile_prefix_still_phone(self):
        res = pp.triage_dni("912345678")
        self.assertEqual(res.status, "PHONE_IN_DNI_CELL")
        self.assertIsNone(res.tipo_doc_guess)

    def test_eight_digit_00_is_dni(self):
        res = pp.triage_dni("00123456")
        self.assertEqual(res.status, "OK_8_DIGITS")
        self.assertEqual(res.tipo_doc_guess, "DNI")

    def test_secondary_verification_does_not_truncate_ce(self):
        ver = pp.verify_dni_secondary(
            dni_final="001234567", texto_crudo="001234567", use_tesseract=False
        )
        self.assertIsNone(ver.secondary_recognizer_agrees)
        self.assertFalse(ver.dual_ocr_digit_conflict)
        self.assertEqual(ver.notes, [])


class TestR9SignatureVisualGuardEdges(unittest.TestCase):
    def _fixture(self, labels: list[str], sign_ink: bool = False):
        img = np.full((220, 420, 3), 255, dtype=np.uint8)
        xs = [20, 120, 220, 320, 400]
        ys = [40, 100, 160]
        _draw_table(img, xs, ys)
        _blob_ink(img, 30, 55, 100, 80, step=10, radius=2)
        _blob_ink(img, 30, 115, 100, 140, step=10, radius=2)
        if sign_ink:
            _blob_ink(img, 330, 55, 390, 80, step=8, radius=2)
        layout = segment.TableLayout(
            header_y0=0, header_y1=40, row_boundaries=ys,
            table_x0=20, table_x1=400, column_count=4, schema_fingerprint="X",
            column_xs=xs, column_labels=labels,
        )
        return img, layout

    def test_no_firma_column_returns_none_ratio(self):
        img, layout = self._fixture(["NOMBRE", "DNI", "ORGANIZACION", "OTRO"])
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertIsNone(crops[0].firma_ink_ratio)
        self.assertIsNone(pp.check_signature_visual_consistency(True, crops[0].firma_ink_ratio))

    def test_signature_ink_present_no_warning_for_true(self):
        img, layout = self._fixture(["NOMBRE", "DNI", "ORGANIZACION", "FIRMA"], sign_ink=True)
        crops = segment.cut_rows(img, layout, empty_ink_thresh=0.001)
        self.assertGreaterEqual(crops[0].firma_ink_ratio, 0.005)
        self.assertIsNone(pp.check_signature_visual_consistency(True, crops[0].firma_ink_ratio))
        self.assertLess(crops[1].firma_ink_ratio, 0.005)
        self.assertEqual(pp.check_signature_visual_consistency(True, crops[1].firma_ink_ratio),
                         "FIRMA_DISCREPANCIA_VISUAL")

    def test_threshold_boundary(self):
        self.assertIsNone(pp.check_signature_visual_consistency(True, 0.005))
        self.assertEqual(pp.check_signature_visual_consistency(True, 0.00499),
                         "FIRMA_DISCREPANCIA_VISUAL")
        self.assertIsNone(pp.check_signature_visual_consistency(False, 0.00499))
        self.assertEqual(pp.check_signature_visual_consistency(False, 0.005),
                         "FIRMA_DISCREPANCIA_VISUAL")


class TestR10EmailNormalizationEdges(unittest.TestCase):
    def test_uppercase_domain_typo_corrected(self):
        value, note = pp.normalize_email("Juan@GMIAL.COM")
        self.assertEqual(value, "Juan@gmail.com")
        self.assertIn("CORREO_DOMINIO_CORREGIDO", note)

    def test_unknown_domain_untouched(self):
        value, note = pp.normalize_email("juan@ejemplo.org")
        self.assertEqual(value, "juan@ejemplo.org")
        self.assertIsNone(note)

    def test_invalid_variants(self):
        for bad in ("juan@gmail", "juan@", "@gmail.com", "juan@@gmail.com"):
            value, note = pp.normalize_email(bad)
            self.assertEqual(value, bad)
            self.assertEqual(note, "CORREO_SINTAXIS_INVALIDA")

    def test_tld_typo_corrected(self):
        value, note = pp.normalize_email("juan@gmail.con")
        self.assertEqual(value, "juan@gmail.com")
        self.assertIn("CORREO_DOMINIO_CORREGIDO", note)

    def test_empty_string_no_note(self):
        self.assertEqual(pp.normalize_email(""), ("", None))


if __name__ == "__main__":
    unittest.main()
