"""Tests de integración/coherencia de R-1, R-2, R-3, R-4, R-6, R-7, R-8, R-9, R-10 y P2 en pipeline.py."""
import contextlib
import csv
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import pipeline  # noqa: E402
import vlm_client  # noqa: E402
from cache import Cache  # noqa: E402
from event_partition import EventPartition, PageHeader  # noqa: E402
from robust_layout import PageResolution, TableTypeRun  # noqa: E402
from schema import AttendanceRowExtraction  # noqa: E402
from segment import RowCrop, TableLayout  # noqa: E402


class _DummyRL:
    """RunLogger mínimo para probar helpers sin escribir archivos."""

    def __init__(self):
        self.events = []

    def event(self, kind, **data):
        self.events.append((kind, data))


def _hdr(page, fecha=None, lugar=None, tema=None, schema="X", **kwargs):
    return PageHeader(page, schema, fecha, lugar, tema, **kwargs)


def _layout(fp="X"):
    """Layout mínimo reutilizable para pruebas de integración del pipeline."""
    return TableLayout(
        header_y0=0, header_y1=20, row_boundaries=[20, 40, 60, 80, 100],
        table_x0=0, table_x1=200, column_count=4, schema_fingerprint=fp,
        column_xs=[0, 50, 100, 150, 200],
        column_labels=["N", "NOMBRE", "DNI", "FIRMA"],
    )


def _crop(row_index, img, **kwargs):
    """RowCrop mínimo para pruebas de integración del pipeline."""
    return RowCrop(
        row_index=row_index, image=img, y0=20, y1=40, height_flag="OK",
        column_labels=["N", "NOMBRE", "DNI", "FIRMA"], **kwargs,
    )


def _run_pipeline(td, page_specs, extractor, headers_by_page=None, type_runs=None):
    """Ejecuta pipeline.run en modo mock con páginas/filas controladas.

    Devuelve (rows_csv, audit, events_jsonl, summary).
    """
    resolutions = []
    rows_by_fp = {}
    raw_pages = []
    for spec in page_specs:
        pn = spec["page"]
        layout = spec["layout"]
        img = spec.get("image")
        if img is None:
            img = np.full((120, 200, 3), 255, dtype=np.uint8)
            img[0, 0, 0] = pn % 255
        res = PageResolution(
            pn, 0, img, 1.0, True, False, "OK", layout=layout,
            schema_vector=spec.get("schema_vector", {"DNI": True, "NOMBRE": True}),
        )
        resolutions.append(res)
        rows_by_fp[layout.schema_fingerprint] = spec["rows"]
        raw_pages.append((pn, img))
    if type_runs is None:
        type_runs = [TableTypeRun(1, pages=[s["page"] for s in page_specs], label="X")]

    out_csv = str(Path(td) / "salida.csv")
    dummy_pdf = Path(td) / "dummy.pdf"
    dummy_pdf.write_bytes(b"%PDF-1.4\n")
    patches = [
        mock.patch.object(pipeline, "pdf_to_raw_images", return_value=raw_pages),
        mock.patch.object(pipeline, "resolve_batch_layout", return_value=(resolutions, type_runs)),
        mock.patch.object(
            pipeline, "cut_rows",
            side_effect=lambda image, layout, **kw: rows_by_fp[layout.schema_fingerprint],
        ),
        mock.patch.object(pipeline, "mock_row_extractor", side_effect=extractor),
    ]
    if headers_by_page is not None:
        def fake_header(page_num, res, cache, page_hashes, hfp, mock_flag):
            return headers_by_page[page_num], "test", {}, 0.0
        patches.append(mock.patch.object(pipeline, "_compute_header_for_page", side_effect=fake_header))

    with contextlib.ExitStack() as stack:
        for p in patches:
            stack.enter_context(p)
        with contextlib.redirect_stdout(io.StringIO()):
            summary = pipeline.run(
                pdf_path=str(dummy_pdf), out_csv=out_csv, mock=True,
                cache_dir=str(Path(td) / ".cache"), use_cache=False,
                log_dir=str(Path(td) / "logs"),
            )

    with open(out_csv, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    audit = json.loads(Path(out_csv).with_suffix(".audit.json").read_text(encoding="utf-8"))
    events_path = next((Path(td) / "logs").glob("*/events.jsonl"))
    events = [
        json.loads(line)
        for line in events_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    return rows, audit, events, summary


class TestR4Sanitization(unittest.TestCase):
    def test_formula_cell_prefixed_with_apostrophe(self):
        self.assertEqual(pipeline._sanitize_formula_cell('="cmd|calc"!A1'), '\'="cmd|calc"!A1')
        self.assertEqual(pipeline._sanitize_formula_cell("+SUM(A1)"), "'+SUM(A1)")
        self.assertEqual(pipeline._sanitize_formula_cell("-2+3"), "'-2+3")
        self.assertEqual(pipeline._sanitize_formula_cell("@foo"), "'@foo")
        self.assertEqual(pipeline._sanitize_formula_cell("texto normal"), "texto normal")
        self.assertIsNone(pipeline._sanitize_formula_cell(None))

    def test_row_sanitization_covers_free_text_fields_only(self):
        row = {
            "row_id": "p01_r01",
            "nombres": "=NO_TOCAR",
            "cargo": '="cmd|calc"!A1',
            "organizacion_ospa": "+SUM(A1)",
            "institucion": "-2+3",
            "ubicacion": "@foo",
            "correo": "=correo",
            "observacion_visual": "=obs",
            "advertencias": "=adv",
        }
        sanitized = pipeline._sanitize_row_for_csv(row)
        for field in pipeline.FORMULA_SANITIZE_FIELDS:
            self.assertTrue(sanitized[field].startswith("'"), field)
        self.assertEqual(sanitized["nombres"], "=NO_TOCAR")
        # La fila original no debe mutarse.
        self.assertEqual(row["cargo"], '="cmd|calc"!A1')


class TestR4DataContract(unittest.TestCase):
    def test_contract_ok(self):
        contract = pipeline._build_data_contract(
            total_detected=10, exported=7, skipped_empty=1, skipped_header=1, merged_fragments=1
        )
        self.assertTrue(contract["ok"])
        self.assertEqual(contract["status"], "OK")
        self.assertEqual(contract["filas_descartadas_auditadas"], 2)

    def test_contract_violation(self):
        contract = pipeline._build_data_contract(
            total_detected=10, exported=7, skipped_empty=1, skipped_header=1, merged_fragments=0
        )
        self.assertFalse(contract["ok"])
        self.assertEqual(contract["status"], "DATA_CONTRACT_VIOLATION")


class TestR3MergeSplitRows(unittest.TestCase):
    def test_p16_r04_p16_r05_merge_into_one_row(self):
        row4 = {
            "row_id": "p16_r04", "page": 16, "event_id": 8,
            "apellido_paterno": "JUANEZ", "apellido_materno": "RUIZ", "nombres": "HENRY",
            "texto_crudo": "HENRY JUANEZ RUIZ", "dni_final": "44557328",
            "advertencias": "conflicto OCR secundario",
        }
        row5 = {
            "row_id": "p16_r05", "page": 16, "event_id": 8,
            "apellido_paterno": "RUIZ", "apellido_materno": None, "nombres": None,
            "texto_crudo": "HENRY JUANEZ RUIZ 44557328", "dni_final": "45039208",
            "advertencias": "POSIBLE_RENGLON_PARTIDO",
        }
        row_meta = {
            "p16_r04": {"name_text": "HENRY JUANEZ RUIZ"},
            "p16_r05": {"name_text": "RUIZ", "possible_split_row": True},
        }
        merged = pipeline.merge_split_rows([row4, row5], row_meta)
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["row_id"], "p16_r04")
        self.assertIn("FILAS_FUSIONADAS: p16_r04+p16_r05", merged[0]["advertencias"])
        self.assertNotIn("p16_r05", row_meta)


class TestR7ArrastreInheritance(unittest.TestCase):
    def _crop(self, row_index, arrastre=False):
        return RowCrop(
            row_index=row_index,
            image=np.zeros((10, 10, 3), dtype=np.uint8),
            y0=0, y1=10, height_flag="OK",
            column_labels=["NOMBRE", "ORGANIZACION"],
            possible_arrastre_vertical=arrastre,
            arrastre_vertical_column="ORGANIZACION" if arrastre else None,
            arrastre_vertical_field="organizacion_ospa" if arrastre else None,
        )

    def test_second_pass_injects_previous_value_only_in_user_instruction(self):
        img = np.zeros((10, 10, 3), dtype=np.uint8)
        p = PageResolution(1, 0, img, 1.0, True, False, "OK")
        r0 = self._crop(0)
        r1 = self._crop(1, arrastre=True)
        extracted = {
            "p01_r00": (
                AttendanceRowExtraction(organizacion_ospa="OSPA ANTERIOR", tiene_firma=False),
                {}, "COMPUTED", 0,
            ),
            "p01_r01": (
                AttendanceRowExtraction(organizacion_ospa=None, tiene_firma=False),
                {}, "COMPUTED", 0,
            ),
        }
        calls = []

        def fake_extractor(row_crop, extra_instruction=None):
            calls.append(extra_instruction)
            value = "OSPA ANTERIOR" if extra_instruction else None
            return AttendanceRowExtraction(organizacion_ospa=value, tiene_firma=False), {}

        with tempfile.TemporaryDirectory() as td:
            cache = Cache(td, enabled=False)
            n = pipeline._reextract_arrastre_rows(
                [(p, r0), (p, r1)], extracted, fake_extractor, cache, "fp", True, _DummyRL()
            )
        self.assertEqual(n, 1)
        self.assertEqual(len(calls), 1)
        self.assertIn("marca de repetición", calls[0])
        self.assertIn("OSPA ANTERIOR", calls[0])
        self.assertEqual(extracted["p01_r01"][0].organizacion_ospa, "OSPA ANTERIOR")
        self.assertEqual(
            extracted["p01_r01"][1]["arrastre_inherited"],
            {"field": "organizacion_ospa", "value": "OSPA ANTERIOR"},
        )

    def test_real_extractor_keeps_system_prompt_clean(self):
        crop = self._crop(1, arrastre=True)
        obj = AttendanceRowExtraction(organizacion_ospa="OSPA ANTERIOR", tiene_firma=False)
        with mock.patch.object(vlm_client, "call_vlm_structured", return_value=(obj, {})) as m:
            pipeline.real_row_extractor(crop, extra_instruction="CONTEXTO R7")
        kwargs = m.call_args.kwargs
        self.assertEqual(kwargs["system_prompt"], pipeline.ROW_SYSTEM_PROMPT)
        self.assertIn("CONTEXTO R7", kwargs["user_instruction"])
        self.assertNotIn("CONTEXTO R7", kwargs["system_prompt"])

    def test_cache_key_includes_context(self):
        img = np.zeros((10, 10, 3), dtype=np.uint8)
        p = PageResolution(1, 0, img, 1.0, True, False, "OK")
        r = self._crop(1, arrastre=True)
        calls = []

        def fake_extractor(row_crop, extra_instruction=None):
            calls.append(extra_instruction)
            return AttendanceRowExtraction(
                organizacion_ospa=f"VAL-{extra_instruction}", tiene_firma=False
            ), {}

        with tempfile.TemporaryDirectory() as td:
            cache = Cache(td, enabled=True)
            rl = _DummyRL()
            ext1, _, _, _ = pipeline._extract_row(
                p, r, fake_extractor, cache, "fp", True, rl,
                extra_instruction="CTX-A", cache_context="ctx-a",
            )
            ext2, _, _, _ = pipeline._extract_row(
                p, r, fake_extractor, cache, "fp", True, rl,
                extra_instruction="CTX-B", cache_context="ctx-b",
            )
        self.assertEqual(len(calls), 2)
        self.assertEqual(ext1.organizacion_ospa, "VAL-CTX-A")
        self.assertEqual(ext2.organizacion_ospa, "VAL-CTX-B")


class TestR1Wiring(unittest.TestCase):
    def test_consolidate_events_pages_24_35_and_event_14_unchanged(self):
        events = [EventPartition(i, None, None, None, pages=[i]) for i in range(1, 14)]
        events.append(EventPartition(
            14, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", pages=[22, 23],
        ))
        events.append(EventPartition(
            15, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", pages=[24],
        ))
        events.append(EventPartition(
            16, "2026-04-30", "ISLAY MATARANI", "RELACIÓN DE PARTICIPANTES", pages=list(range(25, 36)),
        ))

        run9 = TableTypeRun(1, pages=[22, 23], label="RUN9")
        run10 = TableTypeRun(2, pages=[24], label="RUN10", low_confidence_boundaries=[24])
        run11 = TableTypeRun(3, pages=list(range(25, 36)), label="RUN11")
        headers_by_run = [
            (run9, [_hdr(22, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", schema="RUN9"),
                    _hdr(23, "2026-07-08", "Auditorio FONDEP", "Balance del Recurso Pota", schema="RUN9")]),
            (run10, [_hdr(24, "2026-04-30", "ISLAY MATARANI", "REUNIÓN 30 DE ABRIL", schema="RUN10")]),
            (run11, [_hdr(pg, "2026-04-30", "ISLAY MATARANI", "RELACIÓN DE PARTICIPANTES",
                          schema="RUN11", warnings=["YEAR_INFERRED"]) for pg in range(25, 36)]),
        ]
        type_runs = [run9, run10, run11]

        result, _headers_by_page = pipeline._consolidate_events(events, headers_by_run, type_runs)
        by_page = {page: ev for ev in result for page in ev.pages}
        self.assertEqual(by_page[24].event_id, by_page[35].event_id)
        for page in range(24, 36):
            self.assertEqual(by_page[page].event_id, by_page[24].event_id)
        self.assertEqual(by_page[22].event_id, 14)
        self.assertEqual(by_page[23].event_id, 14)
        self.assertEqual(by_page[22].pages, [22, 23])
        self.assertEqual([ev.event_id for ev in result], list(range(1, len(result) + 1)))
        # R-6: fanout calculado y advertencia de alto fanout presente.
        merged = by_page[24]
        self.assertGreaterEqual(merged.inference_fanout, 5)
        self.assertTrue(any("HIGH_FANOUT_INFERENCE" in w for w in merged.warnings))

    def test_low_confidence_boundary_pages_are_propagated(self):
        ev_a = EventPartition(1, "2026-01-01", "Local", "Tema", pages=[1])
        ev_b = EventPartition(2, None, None, None, pages=[2])
        run1 = TableTypeRun(1, pages=[1], label="A")
        run2 = TableTypeRun(2, pages=[2], label="A", low_confidence_boundaries=[2])
        headers_by_run = [
            (run1, [_hdr(1, "2026-01-01", "Local", "Tema", schema="A")]),
            (run2, [_hdr(2, None, None, None, schema="A")]),
        ]
        result, _ = pipeline._consolidate_events([ev_a, ev_b], headers_by_run, [run1, run2])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0].pages, [1, 2])
        self.assertTrue(any("CROSS_RUN_MERGE" in w for w in result[0].warnings))


class TestPipelineIntegration(unittest.TestCase):
    def test_r3_r4_r9_r10_end_to_end_with_mocks(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = TableLayout(
            header_y0=0, header_y1=20, row_boundaries=[20, 40, 60, 80, 100],
            table_x0=0, table_x1=200, column_count=4, schema_fingerprint="X",
            column_xs=[0, 50, 100, 150, 200],
            column_labels=["N", "NOMBRE", "DNI", "FIRMA"],
        )
        res = PageResolution(
            16, 0, img, 1.0, True, False, "OK", layout=layout,
            schema_vector={"DNI": True, "NOMBRE": True},
        )
        type_run = TableTypeRun(1, pages=[16], label="X")

        row4 = RowCrop(
            row_index=4, image=img, y0=20, y1=40, height_flag="OK",
            column_labels=layout.column_labels, firma_ink_ratio=0.0,
        )
        row5 = RowCrop(
            row_index=5, image=img, y0=40, y1=60, height_flag="OK",
            column_labels=layout.column_labels, firma_ink_ratio=0.0,
        )

        ext4 = AttendanceRowExtraction(
            apellido_paterno="JUANEZ", apellido_materno="RUIZ", nombres="HENRY",
            texto_crudo="HENRY JUANEZ RUIZ", dni_crudo="44557328",
            cargo='="cmd|calc"!A1', organizacion_ospa="APADEXPO",
            correo="juan@gmial.com", tiene_firma=True,
        )
        ext5 = AttendanceRowExtraction(
            apellido_paterno="RUIZ", apellido_materno=None, nombres=None,
            texto_crudo="HENRY JUANEZ RUIZ 44557328", dni_crudo="45039208",
            cargo="SECRETARIO", organizacion_ospa="GREDEPESARPA",
            correo="roher62@gmail.com", tiene_firma=True,
        )

        def fake_extractor(row_crop, extra_instruction=None):
            if row_crop.row_index == 4:
                return ext4.model_copy(deep=True), {}
            return ext5.model_copy(deep=True), {}

        with tempfile.TemporaryDirectory() as td:
            out_csv = str(Path(td) / "salida.csv")
            dummy_pdf = Path(td) / "dummy.pdf"
            dummy_pdf.write_bytes(b"%PDF-1.4\n")
            with mock.patch.object(pipeline, "pdf_to_raw_images", return_value=[(16, img)]), \
                 mock.patch.object(pipeline, "resolve_batch_layout", return_value=([res], [type_run])), \
                 mock.patch.object(pipeline, "cut_rows", return_value=[row4, row5]), \
                 mock.patch.object(pipeline, "mock_row_extractor", side_effect=fake_extractor), \
                 contextlib.redirect_stdout(io.StringIO()):
                summary = pipeline.run(
                    pdf_path=str(dummy_pdf), out_csv=out_csv, mock=True,
                    cache_dir=str(Path(td) / ".cache"), use_cache=False,
                    log_dir=str(Path(td) / "logs"),
                )

            with open(out_csv, newline="", encoding="utf-8") as f:
                rows = list(csv.DictReader(f))
            audit = json.loads(Path(out_csv).with_suffix(".audit.json").read_text(encoding="utf-8"))

        # R-3: dos fragmentos -> una fila fusionada.
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["row_id"], "p16_r04")
        self.assertIn("FILAS_FUSIONADAS: p16_r04+p16_r05", rows[0]["advertencias"])
        # R-4: sanitización de fórmula y contrato de datos.
        self.assertEqual(rows[0]["cargo"], '\'="cmd|calc"!A1')
        self.assertTrue(audit["data_contract"]["ok"])
        self.assertEqual(audit["data_contract"]["fragmentos_fusionados"], 1)
        self.assertTrue(summary["data_contract"]["ok"])
        # R-9: discrepancia visual de firma.
        self.assertIn("FIRMA_DISCREPANCIA_VISUAL", rows[0]["advertencias"])
        # R-10: correo normalizado y nota.
        self.assertEqual(rows[0]["correo"], "juan@gmail.com")
        self.assertIn("CORREO_DOMINIO_CORREGIDO", rows[0]["advertencias"])
        # R-3: contadores reconstruidos tras la fusión.
        self.assertEqual(audit["quality_metrics"]["total_rows"], 1)
        self.assertEqual(audit["quality_metrics"]["merged_fragments"], 1)
        self.assertEqual(summary["pages"][0]["rows_written"], 1)
        # P2/R-6: audit incluye calidad, hashes, duplicados, fanout y anomalías correlativas.
        self.assertIn("preprocess", audit)
        self.assertIn("page_quality", audit["preprocess"])
        self.assertIn("page_perceptual_hashes", audit["preprocess"])
        self.assertIn("duplicate_pages", audit["preprocess"])
        self.assertIn("correlative_anomalies", audit)
        self.assertIn("inference_fanout", summary)
        self.assertTrue(all("inference_fanout" in ev for ev in audit["events"]))


class TestR2PipelineScrub(unittest.TestCase):
    def test_row_scrubbed_event_and_csv_keeps_scrubbed_value_out(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = _layout("R2")
        crop = _crop(0, img)
        leak = "Asociaciones de pescadores, OSPAs, gremios, sindicatos"
        real_org = "Asociación de Pescadores Artesanales de San José"
        ext = AttendanceRowExtraction(
            nombres=leak, organizacion_ospa=real_org, tiene_firma=False,
        )

        def fake_extractor(row_crop, extra_instruction=None):
            return ext.model_copy(deep=True), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [{"page": 1, "layout": layout, "rows": [crop]}],
                fake_extractor,
                headers_by_page={1: _hdr(1, "2026-01-01", "L", "T", schema="R2")},
            )

        self.assertEqual(len(rows), 1)
        # R-2: el valor filtrado no llega al CSV; el campo de catálogo real sí se conserva.
        self.assertEqual(rows[0]["nombres"], "")
        self.assertNotIn(leak, rows[0]["nombres"])
        self.assertIn("PROMPT_LEAK_DETECTED:nombres", rows[0]["advertencias"])
        self.assertEqual(rows[0]["organizacion_ospa"], real_org)
        scrubbed = [e for e in events if e.get("event") == "row_scrubbed"]
        self.assertEqual(len(scrubbed), 1)
        self.assertEqual(scrubbed[0]["row_id"], "p01_r00")
        self.assertEqual(scrubbed[0]["scrubbed_values"]["nombres"], leak)


class TestR8CePipeline(unittest.TestCase):
    def test_ce_9_digits_preserved_and_tipo_doc_ce(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = _layout("R8")
        crop = _crop(0, img)
        ext = AttendanceRowExtraction(
            apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
            dni_crudo="001234567", tipo_doc="DNI", tiene_firma=False,
        )

        def fake_extractor(row_crop, extra_instruction=None):
            return ext.model_copy(deep=True), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [{"page": 1, "layout": layout, "rows": [crop]}],
                fake_extractor,
                headers_by_page={1: _hdr(1, "2026-01-01", "L", "T", schema="R8")},
            )

        self.assertEqual(len(rows), 1)
        # R-8: CE de 9 dígitos se conserva completo, no se trunca ni pasa a celular.
        self.assertEqual(rows[0]["dni_final"], "001234567")
        self.assertEqual(rows[0]["dni_status"], "OK_CE_9_DIGITS")
        self.assertEqual(rows[0]["tipo_doc"], "CE")
        self.assertEqual(rows[0]["celular_final"], "")
        self.assertNotEqual(rows[0]["celular_final"], "001234567")

    def test_ce_9_digits_preserved_without_dni_column(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = _layout("R8N")
        crop = _crop(0, img)
        ext = AttendanceRowExtraction(
            apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
            dni_crudo="001234567", tiene_firma=False,
        )

        def fake_extractor(row_crop, extra_instruction=None):
            return ext.model_copy(deep=True), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [{"page": 1, "layout": layout, "rows": [crop],
                  "schema_vector": {"DNI": False, "CORREO": True, "FIRMA": True}}],
                fake_extractor,
                headers_by_page={1: _hdr(1, "2026-01-01", "L", "T", schema="R8N")},
            )

        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["dni_final"], "001234567")
        self.assertEqual(rows[0]["dni_status"], "OK_CE_9_DIGITS")
        self.assertEqual(rows[0]["tipo_doc"], "CE")
        self.assertEqual(rows[0]["celular_final"], "")


class TestR7PipelineArrastre(unittest.TestCase):
    def test_arrastre_inherits_previous_value_and_note(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = _layout("R7")
        r0 = _crop(0, img)
        r1 = _crop(
            1, img, possible_arrastre_vertical=True,
            arrastre_vertical_column="ORGANIZACION",
            arrastre_vertical_field="organizacion_ospa",
        )

        def fake_extractor(row_crop, extra_instruction=None):
            if row_crop.row_index == 0:
                return AttendanceRowExtraction(
                    apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
                    organizacion_ospa="OSPA ANTERIOR", tiene_firma=False,
                ), {}
            value = "OSPA ANTERIOR" if extra_instruction and "OSPA ANTERIOR" in extra_instruction else None
            return AttendanceRowExtraction(
                apellido_paterno="LOPEZ", apellido_materno="DIAZ", nombres="ANA",
                organizacion_ospa=value, tiene_firma=False,
            ), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [{"page": 1, "layout": layout, "rows": [r0, r1]}],
                fake_extractor,
                headers_by_page={1: _hdr(1, "2026-01-01", "L", "T", schema="R7")},
            )

        self.assertEqual(len(rows), 2)
        row1 = next(r for r in rows if r["row_id"] == "p01_r01")
        self.assertEqual(row1["organizacion_ospa"], "OSPA ANTERIOR")
        self.assertIn("ORGANIZACION_HEREDADA_DE_FILA_ANTERIOR", row1["advertencias"])
        self.assertEqual(summary["rows_arrastre_reextracted"], 1)
        self.assertTrue(any(e.get("event") == "row_arrastre_reextracted" for e in events))


class TestR1PipelineIntegration(unittest.TestCase):
    def test_cross_run_merge_reflected_in_rows_and_audit(self):
        img1 = np.full((120, 200, 3), 255, dtype=np.uint8)
        img2 = np.full((120, 200, 3), 255, dtype=np.uint8)
        img2[0, 0, 0] = 1
        lay1 = _layout("RUN1")
        lay2 = _layout("RUN2")
        run1 = TableTypeRun(1, pages=[1], label="RUN1")
        run2 = TableTypeRun(2, pages=[2], label="RUN2", low_confidence_boundaries=[2])
        headers = {
            1: _hdr(1, "2026-04-30", "ISLAY MATARANI", "RELACIÓN DE PARTICIPANTES", schema="RUN1"),
            2: _hdr(2, "2026-04-30", "ISLAY MATARANI", "RELACIÓN DE PARTICIPANTES", schema="RUN2"),
        }

        def fake_extractor(row_crop, extra_instruction=None):
            return AttendanceRowExtraction(
                apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
                tiene_firma=False,
            ), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [
                    {"page": 1, "layout": lay1, "rows": [_crop(0, img1)]},
                    {"page": 2, "layout": lay2, "rows": [_crop(0, img2)]},
                ],
                fake_extractor,
                headers_by_page=headers,
                type_runs=[run1, run2],
            )

        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["event_id"], rows[1]["event_id"])
        self.assertEqual(len(audit["events"]), 1)
        self.assertTrue(any("CROSS_RUN_MERGE" in w for w in audit["events"][0]["warnings"]))
        self.assertEqual(summary["events"], 1)


class TestR6PipelineFanout(unittest.TestCase):
    def test_high_fanout_in_audit_and_summary(self):
        layout = _layout("R6")
        pages = [1, 2, 3, 4, 5]
        headers = {
            p: _hdr(p, "2026-04-30", "ISLAY MATARANI", "RELACIÓN", schema="R6",
                    warnings=["YEAR_INFERRED"])
            for p in pages
        }
        rows_by_page = {p: [_crop(0, np.full((120, 200, 3), 255, dtype=np.uint8))] for p in pages}

        def fake_extractor(row_crop, extra_instruction=None):
            return AttendanceRowExtraction(
                apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
                tiene_firma=False,
            ), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [{"page": p, "layout": layout, "rows": rows_by_page[p]} for p in pages],
                fake_extractor,
                headers_by_page=headers,
            )

        self.assertEqual(len(rows), 5)
        self.assertEqual(audit["events"][0]["inference_fanout"], 5)
        self.assertEqual(summary["inference_fanout"]["1"], 5)
        self.assertTrue(any("HIGH_FANOUT_INFERENCE" in w for w in audit["events"][0]["warnings"]))


class TestP2PipelineCorrelative(unittest.TestCase):
    def test_correlative_anomalies_in_audit_and_summary(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = _layout("P2")
        crops = [_crop(i, img) for i in range(5)]
        nums = ["1", "2", "7", "4", "5"]

        def fake_extractor(row_crop, extra_instruction=None):
            return AttendanceRowExtraction(
                numero_fila=nums[row_crop.row_index],
                apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
                tiene_firma=False,
            ), {}

        with tempfile.TemporaryDirectory() as td:
            rows, audit, events, summary = _run_pipeline(
                td,
                [{"page": 1, "layout": layout, "rows": crops}],
                fake_extractor,
                headers_by_page={1: _hdr(1, "2026-01-01", "L", "T", schema="P2")},
            )

        self.assertEqual(len(rows), 5)
        self.assertTrue(audit["correlative_anomalies"])
        self.assertEqual(summary["correlative_anomalies"], audit["correlative_anomalies"])
        self.assertTrue(any(e.get("event") == "correlative_anomalies" for e in events))


class TestR4ContractViolationWiring(unittest.TestCase):
    def test_violation_logged_in_audit_and_events(self):
        img = np.full((120, 200, 3), 255, dtype=np.uint8)
        layout = _layout("R4V")
        crop = _crop(0, img)

        def fake_extractor(row_crop, extra_instruction=None):
            return AttendanceRowExtraction(
                apellido_paterno="PEREZ", apellido_materno="GARCIA", nombres="JUAN",
                tiene_firma=False,
            ), {}

        violation = {
            "total_filas_detectadas": 1,
            "filas_exportadas": 1,
            "filas_vacias_omitidas": 0,
            "filas_descartadas_auditadas": 0,
            "filas_cabecera_descartadas": 0,
            "fragmentos_fusionados": 0,
            "ok": False,
            "status": "DATA_CONTRACT_VIOLATION",
        }
        with tempfile.TemporaryDirectory() as td:
            with mock.patch.object(pipeline, "_build_data_contract", return_value=violation):
                rows, audit, events, summary = _run_pipeline(
                    td,
                    [{"page": 1, "layout": layout, "rows": [crop]}],
                    fake_extractor,
                    headers_by_page={1: _hdr(1, "2026-01-01", "L", "T", schema="R4V")},
                )

        self.assertIn("DATA_CONTRACT_VIOLATION", audit["warnings"])
        self.assertEqual(audit["data_contract"]["status"], "DATA_CONTRACT_VIOLATION")
        self.assertIn("DATA_CONTRACT_VIOLATION", summary["warnings"])
        self.assertTrue(any(e.get("event") == "data_contract_violation" for e in events))


if __name__ == "__main__":
    unittest.main()
