import sys
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import vlm_client  # noqa: E402
from schema import HeaderExtraction  # noqa: E402
from postprocess import parse_spanish_date, parse_spanish_month_day, is_valid_iso_date, extract_header_metadata_from_text  # noqa: E402
import pipeline  # noqa: E402
from segment import TableLayout  # noqa: E402


class TestP01Config(unittest.TestCase):
    def test_generation_defaults(self):
        cfg = vlm_client.VLMConfig()
        self.assertFalse(cfg.enable_reasoning)
        self.assertEqual(cfg.max_tokens, 512)
        self.assertEqual(cfg.frequency_penalty, 0.0)
        self.assertEqual(cfg.image_ext, ".webp")
        self.assertEqual(cfg.image_quality, 85)

    def test_payload_disables_reasoning(self):
        cfg = vlm_client.VLMConfig()
        ep = cfg.endpoint_for("primary")
        payload = vlm_client._build_payload(
            messages=[{"role": "user", "content": "x"}],
            schema=HeaderExtraction,
            endpoint=ep,
            cfg=cfg,
        )
        self.assertEqual(payload["reasoning"], {"enabled": False})
        self.assertEqual(payload["max_tokens"], 512)
        self.assertEqual(payload["frequency_penalty"], 0.0)
        self.assertNotIn("logprobs", payload)

    def test_encode_webp_and_clamp(self):
        img = np.full((8, 8, 3), 255, dtype=np.uint8)
        b64, mime = vlm_client._encode_image(img, ext=".webp", quality=999)
        self.assertEqual(mime, "image/webp")
        self.assertTrue(b64)

    def test_parse_failure_retries_with_reasoning(self):
        img = np.full((8, 8, 3), 255, dtype=np.uint8)
        obj = HeaderExtraction(fecha_texto="09/07/2026", fecha_iso="2026-07-09")
        bad_meta = {"parse_error": "bad json", "assistant_message": {"role": "assistant", "content": ""}}
        good_meta = {"assistant_message": {"role": "assistant", "content": "{}"}}
        with mock.patch.object(vlm_client, "_post_chat_completion",
                               side_effect=[(None, bad_meta), (obj, good_meta)]) as m:
            out, meta = vlm_client.call_vlm_structured(
                image=img, system_prompt="sys", user_instruction="u",
                schema=HeaderExtraction, cfg=vlm_client.VLMConfig(enable_reasoning=False))
        self.assertEqual(m.call_count, 2)
        self.assertIs(out, obj)
        self.assertEqual(meta.get("retry_reason"), "parse_error_with_reasoning")
        second_payload = m.call_args_list[1].args[0]
        self.assertEqual(second_payload["reasoning"], {"enabled": True})


class TestP01Dates(unittest.TestCase):
    def test_parse_formats(self):
        self.assertEqual(parse_spanish_date("09/07/2026"), "2026-07-09")
        self.assertEqual(parse_spanish_date("09.07.2026"), "2026-07-09")
        self.assertEqual(parse_spanish_date("15 de abril del 2025"), "2025-04-15")
        self.assertEqual(parse_spanish_date("30 DE ABRIL", default_year=2026), "2026-04-30")
        self.assertEqual(parse_spanish_date("2026-04-30"), "2026-04-30")
        self.assertIsNone(parse_spanish_date("sin fecha"))
        self.assertEqual(parse_spanish_month_day("30 DE ABRIL"), "04-30")
        self.assertTrue(is_valid_iso_date("2026-04-30"))
        self.assertFalse(is_valid_iso_date("2026-02-30"))

    def test_generalized_banner_metadata(self):
        meta = extract_header_metadata_from_text(
            "RELACION DE PARTICIPANTES - REUNION 30 DE ABRIL - ISLAY MATARANI", default_year=2026)
        self.assertEqual(meta["fecha_iso"], "2026-04-30")
        self.assertEqual(meta["lugar"], "Islay Matarani")
        self.assertIn("YEAR_INFERRED", meta["warnings"])
        self.assertIn("DATE_FROM_HEADER_TEXT", meta["warnings"])
        self.assertTrue(meta["tema"])

    def test_noise_row_date_metadata(self):
        meta = extract_header_metadata_from_text("REUNION DIA 15 DE ABRIL DEL 2025")
        self.assertEqual(meta["fecha_iso"], "2025-04-15")
        self.assertNotIn("YEAR_INFERRED", meta["warnings"])

    def test_labeled_header_metadata(self):
        meta = extract_header_metadata_from_text(
            "Fecha: 09/07/2026 Lugar: Direpro Piura Tema: Pota")
        self.assertEqual(meta["fecha_iso"], "2026-07-09")
        self.assertEqual(meta["lugar"], "Direpro Piura")
        self.assertEqual(meta["tema"], "Pota")


class TestP01HeaderExtraction(unittest.TestCase):
    def _layout(self):
        return TableLayout(header_y0=10, header_y1=60, row_boundaries=[60, 100],
                           table_x0=0, table_x1=100, column_count=5, schema_fingerprint="X")

    def test_single_pass_no_retry_when_complete(self):
        img = np.full((200, 200, 3), 255, dtype=np.uint8)
        primary = HeaderExtraction(fecha_texto="09/07/2026", fecha_iso="2026-07-09",
                                   lugar="Piura", tema="Pota", confianza_fecha="alta")
        with mock.patch.object(vlm_client, "call_vlm_structured", return_value=(primary, {})) as m:
            hdr = pipeline.extract_page_header(1, img, False, self._layout(), mock=False)
        self.assertEqual(m.call_count, 1)
        self.assertEqual(hdr.fecha_iso, "2026-07-09")
        self.assertEqual(hdr.lugar, "Piura")

    def test_retry_clahe_when_missing_fields(self):
        img = np.full((200, 200, 3), 255, dtype=np.uint8)
        primary = HeaderExtraction(fecha_texto="09/07/2026", fecha_iso=None, lugar=None, tema=None)
        retry = HeaderExtraction(fecha_texto="09/07/2026", fecha_iso="2026-07-09",
                                 lugar="Piura", tema="Pota", confianza_fecha="alta")
        with mock.patch.object(vlm_client, "call_vlm_structured", side_effect=[(primary, {}), (retry, {})]) as m:
            hdr = pipeline.extract_page_header(1, img, False, self._layout(), mock=False)
        self.assertEqual(m.call_count, 2)
        self.assertEqual(hdr.fecha_iso, "2026-07-09")
        self.assertEqual(hdr.tema, "Pota")

    def test_fecha_texto_salvaged(self):
        img = np.full((200, 200, 3), 255, dtype=np.uint8)
        primary = HeaderExtraction(fecha_texto="09/07/2026", fecha_iso=None, lugar="Piura", tema="Pota")
        with mock.patch.object(vlm_client, "call_vlm_structured", return_value=(primary, {})):
            hdr = pipeline.extract_page_header(1, img, False, self._layout(), mock=False)
        self.assertEqual(hdr.fecha_iso, "2026-07-09")

    def test_hallucinated_year_is_deferred_to_batch(self):
        img = np.full((200, 200, 3), 255, dtype=np.uint8)
        primary = HeaderExtraction(fecha_texto="30 DE ABRIL", fecha_iso="2024-04-30",
                                   lugar=None, tema="REUNIÓN")
        with mock.patch.object(vlm_client, "call_vlm_structured", return_value=(primary, {})):
            hdr = pipeline.extract_page_header(1, img, False, self._layout(), mock=False)
        self.assertIsNone(hdr.fecha_iso)
        self.assertEqual(hdr.fecha_md, "04-30")

    def test_metadata_salvage_infers_year(self):
        meta = extract_header_metadata_from_text("30 DE ABRIL", default_year=2026)
        self.assertEqual(meta["fecha_iso"], "2026-04-30")
        self.assertIn("YEAR_INFERRED", meta["warnings"])


if __name__ == "__main__":
    unittest.main()
