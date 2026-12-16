"""Tests de R-2: alcance del scrubber de fuga de prompt y auditabilidad."""
import sys
import unittest
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

import schema  # noqa: E402
from schema import AttendanceRowExtraction, scrub_row_prompt_leakage  # noqa: E402


class TestR2ScrubberScope(unittest.TestCase):
    def test_organizacion_ospa_real_no_se_anula(self) -> None:
        """R-2: una organización real no debe ser anulada por el scrubber."""
        valor = "Asociación de Pescadores Artesanales de San José"
        extraction = AttendanceRowExtraction(
            organizacion_ospa=valor,
            tiene_firma=False,
        )
        debug: dict = {}
        leaked = scrub_row_prompt_leakage(extraction, debug=debug)
        self.assertEqual(leaked, [])
        self.assertEqual(extraction.organizacion_ospa, valor)
        self.assertNotIn("scrubbed_values", debug)

    def test_fuga_de_identidad_se_anula_y_registra(self) -> None:
        """R-2: un valor de identidad que copia el prompt se anula y queda auditado."""
        fuga = "Asociaciones de pescadores, OSPAs, gremios, sindicatos"
        extraction = AttendanceRowExtraction(
            nombres=fuga,
            tiene_firma=False,
        )
        debug: dict = {}
        leaked = scrub_row_prompt_leakage(extraction, debug=debug)
        self.assertEqual(leaked, ["nombres"])
        self.assertIsNone(extraction.nombres)
        self.assertEqual(debug["scrubbed_values"]["nombres"], fuga)

    def test_campos_de_catalogo_fuera_de_leak_check_fields(self) -> None:
        """R-2: los campos de catálogo ya no forman parte del chequeo de fuga."""
        prohibidos = {
            "cargo",
            "organizacion_ospa",
            "institucion",
            "ubicacion_caleta_region",
            "correo",
        }
        self.assertEqual(
            schema._ROW_LEAK_CHECK_FIELDS,
            ("texto_crudo", "apellido_paterno", "apellido_materno", "nombres"),
        )
        self.assertTrue(prohibidos.isdisjoint(schema._ROW_LEAK_CHECK_FIELDS))

    def test_todos_los_campos_de_identidad_se_anulan_y_auditan(self) -> None:
        """R-2: los cuatro campos de identidad se revisan, anulan y registran."""
        fuga = "Asociaciones de pescadores, OSPAs, gremios, sindicatos"
        extraction = AttendanceRowExtraction(
            texto_crudo=fuga,
            apellido_paterno=fuga,
            apellido_materno=fuga,
            nombres=fuga,
            tiene_firma=False,
        )
        debug: dict = {}
        leaked = scrub_row_prompt_leakage(extraction, debug=debug)
        self.assertIsInstance(leaked, list)
        self.assertEqual(
            leaked,
            ["texto_crudo", "apellido_paterno", "apellido_materno", "nombres"],
        )
        for fname in leaked:
            self.assertIsNone(getattr(extraction, fname))
            self.assertEqual(debug["scrubbed_values"][fname], fuga)

    def test_campos_de_catalogo_con_texto_del_prompt_no_se_anulan(self) -> None:
        """R-2: ni siquiera una frase literal del prompt anula campos de catálogo."""
        fuga = "Asociaciones de pescadores, OSPAs, gremios, sindicatos"
        extraction = AttendanceRowExtraction(
            cargo=fuga,
            organizacion_ospa=fuga,
            institucion=fuga,
            ubicacion_caleta_region=fuga,
            correo=fuga,
            tiene_firma=False,
        )
        debug: dict = {}
        leaked = scrub_row_prompt_leakage(extraction, debug=debug)
        self.assertEqual(leaked, [])
        self.assertEqual(extraction.cargo, fuga)
        self.assertEqual(extraction.organizacion_ospa, fuga)
        self.assertEqual(extraction.institucion, fuga)
        self.assertEqual(extraction.ubicacion_caleta_region, fuga)
        self.assertEqual(extraction.correo, fuga)
        self.assertEqual(debug, {})

    def test_sin_debug_no_falla_y_anula_igual(self) -> None:
        """R-2: debug es opcional; la anulación y el retorno no dependen de él."""
        fuga = "Asociaciones de pescadores, OSPAs, gremios, sindicatos"
        extraction = AttendanceRowExtraction(nombres=fuga, tiene_firma=False)
        leaked = scrub_row_prompt_leakage(extraction, debug=None)
        self.assertEqual(leaked, ["nombres"])
        self.assertIsNone(extraction.nombres)

    def test_debug_preserva_claves_y_valores_previos(self) -> None:
        """R-2: el registro de auditoría no pisa datos previos de debug."""
        fuga = "Asociaciones de pescadores, OSPAs, gremios, sindicatos"
        extraction = AttendanceRowExtraction(nombres=fuga, tiene_firma=False)
        debug: dict = {"otra_clave": 1, "scrubbed_values": {"previo": "valor"}}
        leaked = scrub_row_prompt_leakage(extraction, debug=debug)
        self.assertEqual(leaked, ["nombres"])
        self.assertEqual(debug["otra_clave"], 1)
        self.assertEqual(debug["scrubbed_values"]["previo"], "valor")
        self.assertEqual(debug["scrubbed_values"]["nombres"], fuga)

    def test_prompts_personalizados_definen_la_deteccion(self) -> None:
        """R-2: la detección usa los n-gramas de los prompts recibidos."""
        frase = "Frase instructiva secreta del prompt de prueba"
        extraction = AttendanceRowExtraction(nombres=frase, tiene_firma=False)
        debug: dict = {}
        leaked = scrub_row_prompt_leakage(
            extraction, prompts=[frase], debug=debug
        )
        self.assertEqual(leaked, ["nombres"])
        self.assertIsNone(extraction.nombres)
        self.assertEqual(debug["scrubbed_values"]["nombres"], frase)

    def test_valor_real_de_identidad_no_se_anula(self) -> None:
        """R-2: un nombre propio real no debe ser anulado por el scrubber."""
        extraction = AttendanceRowExtraction(
            texto_crudo="PEREZ QUISPE JUAN CARLOS",
            apellido_paterno="PEREZ",
            apellido_materno="QUISPE",
            nombres="JUAN CARLOS",
            tiene_firma=False,
        )
        debug: dict = {}
        leaked = scrub_row_prompt_leakage(extraction, debug=debug)
        self.assertEqual(leaked, [])
        self.assertEqual(extraction.texto_crudo, "PEREZ QUISPE JUAN CARLOS")
        self.assertEqual(extraction.apellido_paterno, "PEREZ")
        self.assertEqual(extraction.apellido_materno, "QUISPE")
        self.assertEqual(extraction.nombres, "JUAN CARLOS")
        self.assertEqual(debug, {})


if __name__ == "__main__":
    unittest.main()
