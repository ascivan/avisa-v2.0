import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import cv2
import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import preprocess  # noqa: E402
import robust_layout  # noqa: E402
import segment  # noqa: E402
import pipeline  # noqa: E402
from cache import Cache  # noqa: E402
from robust_layout import PageResolution  # noqa: E402


class TestP22Orientation(unittest.TestCase):
    def _hlines_img(self):
        img = np.full((300, 300, 3), 255, dtype=np.uint8)
        for y in (60, 100, 140, 180):
            cv2.line(img, (20, y), (280, y), (0, 0, 0), 2)
        return img

    def _vlines_img(self):
        img = np.full((300, 300, 3), 255, dtype=np.uint8)
        for x in (60, 100, 140, 180):
            cv2.line(img, (x, 20), (x, 280), (0, 0, 0), 2)
        return img

    def test_rank_rotations_cv_horizontal(self):
        order = preprocess.rank_rotations_cv(self._hlines_img())
        self.assertEqual(order[:2], [0, 180])

    def test_rank_rotations_cv_vertical(self):
        order = preprocess.rank_rotations_cv(self._vlines_img())
        self.assertEqual(order[:2], [90, 270])

    def test_anchor_score_uses_ocr_confidence(self):
        img = self._hlines_img()
        with mock.patch.object(preprocess, "_ocr_quality", return_value=("TEXTO", 80.0, 10)):
            score = preprocess.anchor_score_for_rotation(img)
        self.assertGreaterEqual(score, 1.0)

    def test_anchor_score_zero_on_low_confidence(self):
        img = self._hlines_img()
        with mock.patch.object(preprocess, "_ocr_quality", return_value=("", 0.0, 0)):
            score = preprocess.anchor_score_for_rotation(img)
        self.assertEqual(score, 0.0)


class TestP22PartialTable(unittest.TestCase):
    def test_find_table_partial_when_no_header_band(self):
        img = np.full((300, 300, 3), 255, dtype=np.uint8)
        for y in (60, 100, 140, 180):
            cv2.line(img, (20, y), (280, y), (0, 0, 0), 2)
        with mock.patch.object(segment, "_find_header_band", return_value=None), \
             mock.patch.object(segment, "_ocr_header_layout", return_value=("", [])):
            layout = segment.find_table(img, dpi=200)
        self.assertTrue(layout.is_partial)
        self.assertGreaterEqual(len(layout.row_boundaries), 2)

    def test_usable_accepts_partial_layout(self):
        lay = segment.TableLayout(
            header_y0=0, header_y1=0, row_boundaries=[0, 10], table_x0=0, table_x1=100,
            column_count=0, schema_fingerprint="UNKNOWN", is_partial=True,
        )
        res = PageResolution(1, 0, np.zeros((10, 10, 3), dtype=np.uint8), 0.0, True, False,
                             "OK_PARTIAL_TABLE", layout=lay)
        self.assertTrue(res.usable)

    def test_resolve_page_orientation_accepts_partial(self):
        img = np.full((100, 100, 3), 255, dtype=np.uint8)
        lay = segment.TableLayout(
            header_y0=0, header_y1=0, row_boundaries=[0, 10], table_x0=0, table_x1=100,
            column_count=0, schema_fingerprint="UNKNOWN", is_partial=True,
        )
        with mock.patch.object(robust_layout, "rank_rotations_cv", return_value=[90, 0, 180, 270]), \
             mock.patch.object(robust_layout, "anchor_score_for_rotation", return_value=0.0), \
             mock.patch.object(robust_layout, "deskew", side_effect=lambda x: (x, 0.0)), \
             mock.patch.object(robust_layout, "find_table", return_value=lay), \
             mock.patch.object(robust_layout, "table_body_ink_ratio", return_value=0.5):
            res = robust_layout.resolve_page_orientation(img, 65, dpi=200, preferred_rotation=90)
        self.assertEqual(res.status, "OK_PARTIAL_TABLE")
        self.assertTrue(res.usable)

    def test_partial_header_gets_warning(self):
        lay = segment.TableLayout(
            header_y0=0, header_y1=0, row_boundaries=[0, 10], table_x0=0, table_x1=100,
            column_count=0, schema_fingerprint="UNKNOWN", is_partial=True,
        )
        res = PageResolution(65, 0, np.zeros((10, 10, 3), dtype=np.uint8), 0.0, True, False,
                             "OK_PARTIAL_TABLE", layout=lay)
        with tempfile.TemporaryDirectory() as td:
            cache = Cache(td, enabled=False)
            hdr, _src, _dbg, _secs = pipeline._compute_header_for_page(
                65, res, cache, {65: "hash"}, None, mock=True)
        self.assertIn("PARTIAL_TABLE_NO_HEADER", hdr.warnings)


if __name__ == "__main__":
    unittest.main()
