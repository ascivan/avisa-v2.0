import os
import sys
import unittest
from pathlib import Path
from unittest import mock

import cv2
import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import preprocess  # noqa: E402


def _sharp_image() -> np.ndarray:
    """Imagen sintética nítida con texto y líneas de alto contraste."""
    img = np.full((400, 400, 3), 255, dtype=np.uint8)
    for y in range(40, 360, 40):
        cv2.line(img, (20, y), (380, y), (0, 0, 0), 2)
    for x in range(40, 360, 60):
        cv2.line(img, (x, 20), (x, 380), (0, 0, 0), 2)
    cv2.putText(img, "TEXTO NITIDO 12345", (30, 200),
                cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2, cv2.LINE_AA)
    return img


def _blurry_image() -> np.ndarray:
    """Versión desenfocada de la imagen nítida."""
    return cv2.GaussianBlur(_sharp_image(), (31, 31), 0)


def _sparse_page() -> np.ndarray:
    """Página casi vacía con poco texto manuscrito en una esquina."""
    img = np.full((1200, 1600, 3), 255, dtype=np.uint8)
    cv2.putText(img, "Juan Perez", (80, 140), cv2.FONT_HERSHEY_SIMPLEX,
                0.9, (0, 0, 0), 2, cv2.LINE_AA)
    cv2.putText(img, "Maria Lopez", (80, 200), cv2.FONT_HERSHEY_SIMPLEX,
                0.9, (0, 0, 0), 2, cv2.LINE_AA)
    return img


def _template_page(lines: list[str]) -> np.ndarray:
    """Página sintética con plantilla de tabla común y texto variable."""
    img = np.full((600, 500, 3), 255, dtype=np.uint8)
    for y in range(40, 560, 40):
        cv2.line(img, (20, y), (480, y), (0, 0, 0), 1)
    for x in range(40, 480, 80):
        cv2.line(img, (x, 20), (x, 560), (0, 0, 0), 1)
    for i, text in enumerate(lines):
        cv2.putText(img, text, (30, 70 + i * 40), cv2.FONT_HERSHEY_SIMPLEX,
                    0.6, (0, 0, 0), 1, cv2.LINE_AA)
    return img


def _noisy_copy(img: np.ndarray) -> np.ndarray:
    """Copia con ruido leve de escaneo."""
    noise = img.copy()
    cv2.randn(noise, 0, 3)
    return cv2.addWeighted(img, 0.9, noise, 0.1, 0)


def _jpeg_copy(img: np.ndarray, quality: int = 70) -> np.ndarray:
    """Copia recomprimida como JPEG para simular compresión de escaneo."""
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, quality])
    assert ok
    return cv2.imdecode(buf, cv2.IMREAD_COLOR)


class TestP2OpticalQuality(unittest.TestCase):
    def test_sharp_vs_blurry_laplacian_variance(self):
        sharp = preprocess.assess_optical_quality(_sharp_image())
        blurry = preprocess.assess_optical_quality(_blurry_image())
        self.assertGreater(sharp["laplacian_var"], blurry["laplacian_var"])
        self.assertFalse(sharp["is_blurry"])
        self.assertTrue(blurry["is_blurry"])

    def test_threshold_configurable_by_env(self):
        img = _blurry_image()
        with mock.patch.dict(os.environ, {"OCR_OPTICAL_BLUR_THRESHOLD": "0.0"}):
            info = preprocess.assess_optical_quality(img)
        self.assertFalse(info["is_blurry"])
        self.assertEqual(info["threshold"], 0.0)

    def test_maybe_enhance_applies_clahe_only_when_blurry(self):
        sharp = _sharp_image()
        out_sharp, info_sharp = preprocess.maybe_enhance_optical_quality(sharp)
        self.assertFalse(info_sharp["clahe_applied"])
        self.assertIs(out_sharp, sharp)

        blurry = _blurry_image()
        out_blurry, info_blurry = preprocess.maybe_enhance_optical_quality(blurry)
        self.assertTrue(info_blurry["clahe_applied"])
        self.assertEqual(out_blurry.shape, blurry.shape)
        self.assertEqual(out_blurry.dtype, blurry.dtype)
        self.assertIsNot(out_blurry, blurry)

    def test_maybe_enhance_handles_grayscale(self):
        gray = cv2.cvtColor(_blurry_image(), cv2.COLOR_BGR2GRAY)
        out, info = preprocess.maybe_enhance_optical_quality(gray)
        self.assertTrue(info["clahe_applied"])
        self.assertEqual(out.ndim, 2)
        self.assertEqual(out.shape, gray.shape)

    def test_sparse_page_is_not_blurry(self):
        """P2: página dispersa no debe marcarse borrosa por el fondo vacío."""
        img = _sparse_page()
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        full_page_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        self.assertLess(full_page_var, 100.0)

        info = preprocess.assess_optical_quality(img)
        self.assertGreater(info["laplacian_var"], 100.0)
        self.assertFalse(info["is_blurry"])

        out, enh = preprocess.maybe_enhance_optical_quality(img)
        self.assertFalse(enh["clahe_applied"])
        self.assertIs(out, img)

    def test_blank_page_without_ink_is_not_blurry(self):
        """P2: página en blanco sin tinta no debe disparar CLAHE."""
        img = np.full((800, 600, 3), 255, dtype=np.uint8)
        info = preprocess.assess_optical_quality(img)
        self.assertFalse(info["is_blurry"])
        self.assertEqual(info["laplacian_var"], 0.0)
        out, enh = preprocess.maybe_enhance_optical_quality(img)
        self.assertFalse(enh["clahe_applied"])
        self.assertIs(out, img)

    def test_empty_or_none_image_is_blurry(self):
        for img in (None, np.zeros((0, 0, 3), dtype=np.uint8)):
            info = preprocess.assess_optical_quality(img)
            self.assertTrue(info["is_blurry"])
            self.assertEqual(info["laplacian_var"], 0.0)
            self.assertEqual(info["width"], 0)
            self.assertEqual(info["height"], 0)
            out, enh = preprocess.maybe_enhance_optical_quality(img)
            self.assertIs(out, img)
            self.assertFalse(enh["clahe_applied"])

    def test_threshold_boundary_uses_strict_less_than(self):
        img = _sharp_image()
        lap = preprocess.assess_optical_quality(img)["laplacian_var"]
        with mock.patch.dict(os.environ, {"OCR_OPTICAL_BLUR_THRESHOLD": repr(lap)}):
            info = preprocess.assess_optical_quality(img)
        self.assertEqual(info["threshold"], lap)
        self.assertFalse(info["is_blurry"])
        with mock.patch.dict(os.environ, {"OCR_OPTICAL_BLUR_THRESHOLD": repr(lap + 1.0)}):
            info = preprocess.assess_optical_quality(img)
        self.assertTrue(info["is_blurry"])

    def test_invalid_env_threshold_falls_back(self):
        img = _blurry_image()
        for raw in ("no-numero", "nan", "inf", ""):
            with mock.patch.dict(os.environ, {"OCR_OPTICAL_BLUR_THRESHOLD": raw}):
                info = preprocess.assess_optical_quality(img)
            self.assertEqual(info["threshold"], preprocess.DEFAULT_OPTICAL_BLUR_THRESHOLD)

    def test_maybe_enhance_handles_bgra_and_preserves_alpha(self):
        bgra = cv2.cvtColor(_blurry_image(), cv2.COLOR_BGR2BGRA)
        bgra[:, :, 3] = 123
        out, info = preprocess.maybe_enhance_optical_quality(bgra)
        self.assertTrue(info["clahe_applied"])
        self.assertEqual(out.shape, bgra.shape)
        self.assertEqual(out.dtype, bgra.dtype)
        self.assertTrue(np.array_equal(out[:, :, 3], bgra[:, :, 3]))

    def test_maybe_enhance_handles_float_dtypes(self):
        blurry = _blurry_image()
        for img in (blurry.astype(np.float32) / 255.0,
                    blurry.astype(np.float64) / 255.0):
            out, info = preprocess.maybe_enhance_optical_quality(img)
            self.assertTrue(info["clahe_applied"])
            self.assertEqual(out.shape, img.shape)
            self.assertEqual(out.dtype, img.dtype)

    def test_maybe_enhance_handles_uint16(self):
        img = _blurry_image().astype(np.uint16) * 257
        with mock.patch.dict(os.environ, {"OCR_OPTICAL_BLUR_THRESHOLD": "1e9"}):
            out, info = preprocess.maybe_enhance_optical_quality(img)
        self.assertTrue(info["clahe_applied"])
        self.assertEqual(out.shape, img.shape)
        self.assertEqual(out.dtype, np.uint16)

    def test_maybe_enhance_uses_env_clahe_params(self):
        blurry = _blurry_image()
        with mock.patch.dict(os.environ, {
            "OCR_CLAHE_CLIP_LIMIT": "3.5",
            "OCR_CLAHE_TILE_GRID": "4",
        }):
            _out, info = preprocess.maybe_enhance_optical_quality(blurry)
        self.assertTrue(info["clahe_applied"])
        self.assertEqual(info["clahe_clip_limit"], 3.5)
        self.assertEqual(info["clahe_tile_grid"], 4)

    def test_maybe_enhance_does_not_mutate_input(self):
        blurry = _blurry_image()
        before = blurry.copy()
        out, info = preprocess.maybe_enhance_optical_quality(blurry)
        self.assertTrue(info["clahe_applied"])
        self.assertTrue(np.array_equal(blurry, before))
        self.assertFalse(np.array_equal(out, blurry))


class TestP2Resolution(unittest.TestCase):
    def test_low_resolution_returns_warnings(self):
        img = np.zeros((600, 800, 3), dtype=np.uint8)
        warnings = preprocess.validate_page_resolution(img, dpi=150)
        self.assertTrue(any("LOW_RESOLUTION_PX" in w for w in warnings))
        self.assertTrue(any("LOW_RESOLUTION_DPI" in w for w in warnings))

    def test_high_resolution_returns_no_warnings(self):
        img = np.zeros((2000, 1600, 3), dtype=np.uint8)
        warnings = preprocess.validate_page_resolution(img, dpi=300)
        self.assertEqual(warnings, [])

    def test_custom_thresholds(self):
        img = np.zeros((1000, 1000, 3), dtype=np.uint8)
        warnings = preprocess.validate_page_resolution(
            img, dpi=300, min_px=1600, min_dpi=200)
        self.assertTrue(any("LOW_RESOLUTION_PX" in w for w in warnings))
        self.assertFalse(any("LOW_RESOLUTION_DPI" in w for w in warnings))

    def test_empty_image_returns_warning_without_raising(self):
        for img in (None, np.zeros((0, 0, 3), dtype=np.uint8)):
            warnings = preprocess.validate_page_resolution(img, dpi=300)
            self.assertTrue(any("RESOLUTION_EMPTY_IMAGE" in w for w in warnings))

    def test_invalid_dpi_returns_warning_without_raising(self):
        img = np.zeros((2000, 1600, 3), dtype=np.uint8)
        for dpi in (None, "bad", float("nan"), float("inf"), -1):
            warnings = preprocess.validate_page_resolution(img, dpi=dpi)
            self.assertTrue(any("LOW_RESOLUTION_DPI" in w for w in warnings), dpi)

    def test_boundary_values(self):
        ok = np.zeros((1600, 1600, 3), dtype=np.uint8)
        self.assertEqual(preprocess.validate_page_resolution(ok, dpi=200), [])
        low_px = np.zeros((1599, 1600, 3), dtype=np.uint8)
        warnings = preprocess.validate_page_resolution(low_px, dpi=200)
        self.assertTrue(any("LOW_RESOLUTION_PX" in w for w in warnings))
        self.assertFalse(any("LOW_RESOLUTION_DPI" in w for w in warnings))
        low_dpi = preprocess.validate_page_resolution(ok, dpi=199.9)
        self.assertTrue(any("LOW_RESOLUTION_DPI" in w for w in low_dpi))
        self.assertFalse(any("LOW_RESOLUTION_PX" in w for w in low_dpi))

    def test_strict_mode_raises_only_when_requested(self):
        img = np.zeros((600, 800, 3), dtype=np.uint8)
        warnings = preprocess.validate_page_resolution(img, dpi=150)
        self.assertTrue(warnings)
        with self.assertRaises(ValueError):
            preprocess.validate_page_resolution(img, dpi=150, strict=True)
        high = np.zeros((2000, 1600, 3), dtype=np.uint8)
        self.assertEqual(
            preprocess.validate_page_resolution(high, dpi=300, strict=True), [])


class TestP2PerceptualHash(unittest.TestCase):
    def test_equal_images_same_hash(self):
        img = _sharp_image()
        self.assertEqual(preprocess.perceptual_hash(img), preprocess.perceptual_hash(img.copy()))

    def test_distinct_images_different_hash(self):
        img_a = _sharp_image()
        img_b = np.full((400, 400, 3), 255, dtype=np.uint8)
        cv2.rectangle(img_b, (50, 50), (350, 350), (0, 0, 0), -1)
        self.assertNotEqual(preprocess.perceptual_hash(img_a), preprocess.perceptual_hash(img_b))

    def test_find_duplicate_pages(self):
        img_a = _sharp_image()
        img_b = np.full((400, 400, 3), 255, dtype=np.uint8)
        cv2.rectangle(img_b, (50, 50), (350, 350), (0, 0, 0), -1)
        hashes = {
            1: preprocess.perceptual_hash(img_a),
            2: preprocess.perceptual_hash(img_a.copy()),
            3: preprocess.perceptual_hash(img_b),
        }
        dups = preprocess.find_duplicate_pages(hashes)
        self.assertEqual(dups, [(1, 2)])

    def test_find_duplicate_pages_no_duplicates(self):
        hashes = {1: "0000000000000000", 2: "ffffffffffffffff"}
        self.assertEqual(preprocess.find_duplicate_pages(hashes), [])

    def test_hash_format_and_empty(self):
        h = preprocess.perceptual_hash(_sharp_image())
        self.assertEqual(len(h), 16)
        self.assertTrue(all(c in "0123456789abcdef" for c in h))
        self.assertEqual(preprocess.perceptual_hash(None), "0" * 16)
        self.assertEqual(
            preprocess.perceptual_hash(np.zeros((0, 0, 3), dtype=np.uint8)),
            "0" * 16,
        )

    def test_grayscale_bgr_bgra_same_hash(self):
        bgr = _sharp_image()
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        bgra = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
        self.assertEqual(preprocess.perceptual_hash(bgr), preprocess.perceptual_hash(gray))
        self.assertEqual(preprocess.perceptual_hash(bgr), preprocess.perceptual_hash(bgra))

    def test_similar_templates_are_not_duplicates(self):
        page_a = _template_page([
            "JUAN PEREZ 12345678", "MARIA LOPEZ 87654321", "CARLOS DIAZ 11223344"])
        page_b = _template_page([
            "PEDRO GOMEZ 99999999", "ANA TORRES 55555555", "LUIS RAMOS 44444444"])
        self.assertNotEqual(
            preprocess.perceptual_hash(page_a), preprocess.perceptual_hash(page_b))
        hashes = {
            1: preprocess.perceptual_hash(page_a),
            2: preprocess.perceptual_hash(page_b),
        }
        self.assertEqual(preprocess.find_duplicate_pages(hashes), [])

    def test_scan_duplicate_with_noise_and_jpeg_is_detected(self):
        page = _template_page(["JUAN PEREZ 12345678", "MARIA LOPEZ 87654321"])
        hashes = {
            1: preprocess.perceptual_hash(page),
            2: preprocess.perceptual_hash(_noisy_copy(page)),
            3: preprocess.perceptual_hash(_jpeg_copy(page)),
        }
        dups = preprocess.find_duplicate_pages(hashes)
        self.assertIn((1, 2), dups)
        self.assertIn((1, 3), dups)

    def test_zero_and_invalid_hashes_are_ignored(self):
        self.assertEqual(
            preprocess.find_duplicate_pages({1: "0" * 16, 2: "0" * 16}), [])
        self.assertEqual(preprocess.find_duplicate_pages({1: "zz", 2: "zz"}), [])
        self.assertEqual(
            preprocess.find_duplicate_pages(
                {1: "0" * 16, 2: "zz", 3: "ffffffffffffffff"}),
            [],
        )

    def test_max_hamming_configurable_by_env_and_argument(self):
        hashes = {1: "8000000000000000", 2: "8000000000000001"}
        self.assertEqual(preprocess.find_duplicate_pages(hashes), [(1, 2)])
        with mock.patch.dict(os.environ, {"OCR_PHASH_MAX_HAMMING": "0"}):
            self.assertEqual(preprocess.find_duplicate_pages(hashes), [])
        self.assertEqual(
            preprocess.find_duplicate_pages(hashes, max_hamming=0), [])
        self.assertEqual(
            preprocess.find_duplicate_pages(hashes, max_hamming=1), [(1, 2)])

    def test_find_duplicate_pages_sorted_and_multiple(self):
        h = "8000000000000000"
        dups = preprocess.find_duplicate_pages({3: h, 1: h, 2: h})
        self.assertEqual(dups, [(1, 2), (1, 3), (2, 3)])

    def test_hamming_distance_hex(self):
        self.assertEqual(preprocess._hamming_distance_hex("0", "1"), 1)
        self.assertEqual(preprocess._hamming_distance_hex("0", "f"), 4)
        self.assertEqual(preprocess._hamming_distance_hex("zz", "0"), 64)


if __name__ == "__main__":
    unittest.main()
