import sys
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import dedup  # noqa: E402
import event_partition  # noqa: E402
import pipeline  # noqa: E402
import segment  # noqa: E402
from segment import RowCrop  # noqa: E402


class TestP21Payload(unittest.TestCase):
    def test_row_user_instruction_includes_labels(self):
        crop = RowCrop(row_index=0, image=np.zeros((10, 10, 3), dtype=np.uint8),
                       y0=0, y1=10, height_flag="OK", column_labels=["N", "NOMBRE", "DNI", "FIRMA"])
        instr = pipeline._row_user_instruction(crop)
        self.assertIn("<column_headers>", instr)
        self.assertIn("3. DNI", instr)

    def test_row_user_instruction_without_labels(self):
        crop = RowCrop(row_index=0, image=np.zeros((10, 10, 3), dtype=np.uint8),
                       y0=0, y1=10, height_flag="OK")
        self.assertEqual(pipeline._row_user_instruction(crop), pipeline.ROW_USER_INSTRUCTION_NO_HEADERS)


class TestP21HeaderBand(unittest.TestCase):
    def test_keyword_band_selected_over_first_two_lines(self):
        gray = np.full((300, 300), 255, dtype=np.uint8)
        lines = [40, 80, 120, 160, 200]
        img = np.zeros((300, 300, 3), dtype=np.uint8)

        def fake_ocr(_img, y0, y1, x0, x1):
            if (y0, y1) == (120, 160):
                return "NOMBRES Y APELLIDOS DNI FIRMA", []
            return "", []

        with mock.patch.object(segment, "_ocr_header_layout", side_effect=fake_ocr):
            span = segment._find_header_band(gray, lines, 0, 300, min_band_px=15, img_bgr=img)
        self.assertEqual(span, (120, 160))


class TestP21Salvage(unittest.TestCase):
    def test_salvage_header_fills_missing_fields(self):
        hdr = event_partition.PageHeader(1, "X", None, None, None)
        pipeline._salvage_header(hdr, "REUNION DIA 15 DE ABRIL DEL 2025")
        self.assertEqual(hdr.fecha_iso, "2025-04-15")
        self.assertIn("DATE_FROM_HEADER_TEXT", hdr.warnings)

    def test_partition_propagates_page_warnings(self):
        h1 = event_partition.PageHeader(1, "X", "2025-04-15", None, None,
                                        warnings=["DATE_FROM_HEADER_TEXT"])
        h2 = event_partition.PageHeader(2, "X", "2025-04-15", None, None)
        events = event_partition.partition_events([h1, h2])
        self.assertEqual(len(events), 1)
        self.assertTrue(any("DATE_FROM_HEADER_TEXT" in w for w in events[0].warnings))


class TestP21DedupScope(unittest.TestCase):
    def test_same_and_cross_event_scope(self):
        rows = [
            dedup.RowForDedup("p1_r0", "JUAN PEREZ", "12345678", event_id=1),
            dedup.RowForDedup("p2_r0", "JUAN PEREZ", "12345678", event_id=1),
            dedup.RowForDedup("p3_r0", "JUAN PEREZ", "12345678", event_id=2),
        ]
        dup = dedup.find_duplicates(rows)
        scopes_p1 = {m.scope for m in dup["p1_r0"]}
        self.assertIn("SAME_EVENT_DUPLICATE", scopes_p1)
        self.assertIn("CROSS_EVENT_ATTENDEE", scopes_p1)
        col = dedup.duplicates_column("p1_r0", dup)
        self.assertIn("SAME_EVENT_DUPLICATE", col)
        self.assertIn("CROSS_EVENT_ATTENDEE", col)


if __name__ == "__main__":
    unittest.main()
