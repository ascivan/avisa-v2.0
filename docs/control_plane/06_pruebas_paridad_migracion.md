# 06 · Pruebas de paridad y migración Python → .NET

> **Estado:** propuesta de diseño · **Fecha:** 2026-12-28  
> **Ámbito:** pipeline OCR (`scripts/ocr/src/`, stages 0–3), ETL post-OCR (`pipeline_integrado_avisa.py`, fases 0–7), artefactos CSV/audit/eventos/Excel y persistencia PostgreSQL.  
> **Regla de este documento:** no modifica código de aplicación. Las rutas marcadas `[propuesto]` son destino de implementación, no archivos existentes.

---

## 0. Línea base verificada

### 0.1 Componentes y artefactos actuales

| Componente | Ubicación verificada | Hecho relevante para la paridad |
|---|---|---|
| Pipeline OCR Python | `scripts/ocr/src/` | Stages 0–3: `preprocess.py` (render, calidad óptica, resolución, phash), `robust_layout.py` (cascada de orientación, fingerprint de esquema, table-type runs), `segment.py` (tabla, encabezado, corte de filas, flags de altura, DNI, firma), `vlm_client.py` (Qwen3-VL, JSON schema estricto, WebP, logprobs, reintento con reasoning), `event_partition.py`, `postprocess.py`, `confidence.py`, `dedup.py`, `pipeline.py`, `cache.py`, `runlog.py`, `schema.py`. |
| Pruebas Python | `scripts/ocr/tests/test_*.py` | **11 archivos, 193 tests** (`unittest`): `test_confidence_event` (4), `test_p0_1` (13), `test_p0_2` (18), `test_p1_1` (14), `test_p2_1` (6), `test_p2_2` (8), `test_p2_preprocess` (33), `test_r1_r5_r6` (30), `test_r2` (9), `test_r3_r7_r8_r9_r10` (39), `test_r4_pipeline` (19). |
| ETL post-OCR | `pipeline_integrado_avisa.py` | ~5.448 líneas; fases 0–4 (limpieza/HITL), fases 5–7 (Gold), benchmarks A1/A2/B1, resolución colectiva Track A/B, correlación con PostgreSQL, Excel de 13 pestañas. Usa `scipy.optimize.milp` (HiGHS), `linear_sum_assignment`, `sklearn` (`TfidfVectorizer`, `LogisticRegression`, `roc_auc_score`), `openpyxl`. |
| Salidas OCR de referencia | `scripts/ocr/salida.csv`, `salida.audit.json`, `salida_pdf24.csv`, `salida_pdf24.audit.json` | `salida.csv`: 620 filas de datos (621 líneas con cabecera); `salida.audit.json`: 596 filas exportadas, 31 eventos, 27 table-type runs, contrato `OK`. `salida_pdf24.csv`: 2.562 filas; `salida_pdf24.audit.json`: 2.450 filas exportadas, 231 eventos, 191 runs, contrato `OK`. `salida.anterior.csv` es histórico, no línea base primaria. |
| Contrato CSV OCR | `pipeline.py:CSV_FIELDS` | 28 columnas en orden fijo: `row_id, page, event_id, fecha_evento, lugar_evento, tema_evento, numero_fila, apellido_paterno, apellido_materno, nombres, texto_crudo, dni_final, dni_status, tipo_doc, cargo, organizacion_ospa, institucion, ubicacion, correo, celular_final, tiene_firma, dni_copiado_a_celular, observacion_visual, estado_confianza, dni_score, name_score, posibles_duplicados, advertencias`. |
| Contrato audit | `pipeline.py` | Claves: `run_id, log_dir, blank_pages, unresolved_pages, no_table_pages, partial_pages, rotation_applied, schemas_detected, table_type_runs, quality_metrics, events, data_contract, correlative_anomalies, preprocess, warnings, cache`. `data_contract.ok` exige `total_filas_detectadas == filas_exportadas + filas_vacias_omitidas + filas_descartadas_auditadas`. |
| RunLogger | `scripts/ocr/src/runlog.py` | Por ejecución: `<log_dir>/<run_id>/run.log`, `events.jsonl`, `results.jsonl`, `summary.json`. Contrato: ≥1 `page_result` por página y `run_end` con estado explícito; cero filas ⇒ `NO_ROWS`, no `SUCCESS`. |
| ETL: entradas/salidas | `pipeline_integrado_avisa.py` | Entradas: `salida_pdf24.csv`, `validacion_eventos*.csv`, `validacion_actores*.csv`, `validacion_ospas*.csv`, `actores_pii_final.csv`, `organizaciones_pii.csv`. Salidas: `validacion_eventos.csv`, `validacion_actores_ambiguos.csv`, `validacion_ospas.csv`, `quarantine_inicial.csv`; `dim_eventos.csv`, `dim_ospas.csv`, `dim_actores.csv`, `fact_asistencias.csv`, `quarantine_registros.csv`; `base_integrada_gold_avisa-v2.xlsx` (13 pestañas). |
| Corpus PDF | `scripts/ocr/listas/` | 19 PDFs + `Listas de asistencia.pdf` (352 páginas). `7. Pota.pdf` tiene 73 páginas y coincide con las 73 páginas de `salida.audit.json` (`rotation_applied` 1..73). `Listas de asistencia.pdf` es el corpus grande de referencia para PDF24. |

### 0.2 Entorno verificado

| Elemento | Versión / estado |
|---|---|
| SO | Arch Linux |
| .NET | Runtime **10.0.14** instalado; **sin SDK**. Instalar `extra/dotnet-sdk-10.0` para compilar y ejecutar `dotnet test`. |
| Contenedores | Docker Compose **5.8.1**; Podman **6.2.1**. |
| Tesseract | **5.5.5** (CLI; `OCR_TESSERACT_BIN`, `OCR_TESSERACT_LANG`). |
| OpenCV Python | **5.1.0** (`cv2`). |
| NuGet | Accesible. |

### 0.3 Paquetes verificados para la migración

| Uso | Paquete | Versión verificada |
|---|---|---|
| Pruebas base | xUnit, FluentAssertions | Disponibles; fijar versión en `Directory.Packages.props` al crear la solución. |
| Integración | Testcontainers (PostgreSQL / MinIO) | Disponible; fijar versión. |
| Mock VLM | WireMock.Net | Disponible; fijar versión. |
| Rendimiento | BenchmarkDotNet | Disponible; fijar versión. |
| Snapshots | Verify | Disponible; fijar versión. |
| Render PDF | PDFtoImage | **6.1.0** |
| Visión | OpenCvSharp4 | **4.14.0.20261127** |
| OCR | TesseractOCR | **5.5.11** |
| Fuzzy matching | FuzzySharp / F23.StringSimilarity / Fastenshtein | **2.0.2** / **7.0.1** / **1.1.1** |
| MILP | Highs.Native / Google.OrTools | **1.16.1** / **9.15.6755** |
| ML runtime | Microsoft.ML.OnnxRuntime | **1.32.0** |
| Datos tabulares | DuckDB.NET.Data / Polars.NET | **2.0.1** / **1.2.1** |
| Excel | ClosedXML / MiniExcel | **0.105.1** / **2.0.2-preview.2** |

> **Nota de versiones:** `MiniExcel 2.0.2-preview.2` es prerelease; no usarlo como dependencia crítica sin plan de reemplazo. Las versiones de xUnit/Testcontainers/WireMock.Net/BenchmarkDotNet/Verify/FluentAssertions no fueron suministradas; se fijan al crear la solución y se registran en el manifiesto de fixtures.

---

## 1. Harness diferencial Python ↔ .NET

### 1.1 Objetivo y principios

El harness debe demostrar que, para las mismas entradas y configuración, ambos motores producen artefactos equivalentes según el contrato de cada etapa. No se compara "a ojo": se compara **campo a campo** con claves estables, tolerancias explícitas y clasificación de diferencias.

Principios:

1. **Mismos bytes de entrada:** mismo PDF, mismo `dpi`, misma rotación preferida, mismos umbrales de entorno (`OCR_*`), mismo modelo y mismo modo (`mock` / `replay` / `live`).
2. **Aislamiento:** directorios de salida, caché y logs separados por motor. Nunca compartir `.ocr_cache` entre Python y .NET; la caché es content-addressed y su reutilización enmascararía diferencias.
3. **Determinismo primero:** las puertas de paridad se ejecutan en `mock` y `replay` (respuestas VLM grabadas). `live` se reserva para nightly/canary y se evalúa con tolerancias estadísticas, no con igualdad exacta.
4. **Canonicalización antes de comparar:** se eliminan campos volátiles (`run_id`, timestamps, rutas absolutas, duraciones, orden de claves JSON) y se normaliza Unicode/espacios/saltos de línea.
5. **Trazabilidad:** cada reporte de paridad registra hashes de PDF, versiones de motores, flags y manifiesto de fixtures.

### 1.2 Arquitectura del harness

```mermaid
flowchart LR
    M[Manifiesto de fixtures<br/>pdf_sha256, modo, versiones] --> PY[Runner Python<br/>pipeline.py / pipeline_integrado_avisa.py]
    M --> NET[Runner .NET<br/>CLI OCR / ETL]
    PY --> A1[Artefactos Python<br/>CSV · audit.json · events.jsonl · results.jsonl · summary.json · XLSX]
    NET --> A2[Artefactos .NET<br/>mismos contratos]
    A1 --> CAN[Canonicalizador]
    A2 --> CAN
    CAN --> CMP[Comparador campo a campo]
    CMP --> REP[Reporte de paridad<br/>JSON + Markdown]
    REP --> GATE{¿Diferencias bloqueantes?}
    GATE -->|Sí| FAIL[Falla CI / alerta / no cutover]
    GATE -->|No| PASS[Aprobado para la fase]
    CASS[(Cassettes VLM<br/>MinIO / fixtures)] --> NET
    PY --> CASS
```

### 1.3 Modos de ejecución

| Modo | VLM | Uso | Determinismo |
|---|---|---|---|
| `mock` | `mock_row_extractor` / `--mock` | Etapas 0–1, postproceso, confianza, dedup, contrato CSV/audit/eventos. | Exacto; no requiere red. |
| `replay` | Respuestas HTTP grabadas (cassettes) | Paridad completa del pipeline, incluida extracción VLM. | Determinista si la clave de cassette coincide. |
| `live` | Endpoint real (OpenRouter/vLLM) | Nightly, canary, medición de deriva del modelo. | No determinista; comparar distribuciones y métricas de negocio. |

**Clave de cassette VLM:** `sha256(pdf_sha256 + page_num + row_id + prompt_hash + schema_hash + model + image_ext + image_quality + imagen_decodificada_hash)`. Se guarda la petición canónica (sin base64 si es posible) y la respuesta; si el hash de imagen cambia por diferencias de renderer/encoder, el cassette debe registrar `image_ssim` y permitir *fallback* controlado, nunca silencioso.

### 1.4 Contrato de ejecución

**Python OCR (propuesto, respetando la CLI actual):**

```bash
python scripts/ocr/src/pipeline.py \
  scripts/ocr/listas/7.\ Pota.pdf \
  --out out/py/salida.csv \
  --mock \
  --no-cache \
  --log-dir out/py/logs
```

**Python ETL:** `pipeline_integrado_avisa.py` es un script de nivel superior (sin `main`). Mientras siga así, el harness lo ejecuta como proceso en un directorio temporal con copias de `salida_pdf24.csv`, `validacion_*`, `actores_pii_final.csv` y `organizaciones_pii.csv`, y captura los artefactos finales. Para comparar fase por fase se propone `[propuesto]` extraer las funciones puras a un módulo importable sin ejecutar el bloque final, sin cambiar su lógica.

**Runner .NET `[propuesto]`:** misma interfaz lógica (`--pdf`, `--out`, `--mock|--replay|--live`, `--no-cache`, `--log-dir`, `--dpi`, `--batch-rotation`, `--workers`, `--empty-ink-thresh`). El runner .NET debe aceptar los mismos nombres de variables de entorno `OCR_*` para que la configuración sea idéntica.

### 1.5 Canonicalización de artefactos

| Artefacto | Regla de canonicalización | Campos excluidos de la comparación |
|---|---|---|
| CSV OCR | UTF-8, cabecera exacta `CSV_FIELDS` en orden; clave `row_id`; orden de filas preservado. | — |
| `audit.json` | JSON con claves ordenadas; listas semánticas ordenadas cuando el orden no es contractual (`warnings`, `blank_pages`, etc.). | `run_id`, `log_dir`, `cache`, duraciones, rutas absolutas. |
| `events.jsonl` | Filtrar por `event`; clave estable por evento (`page_result` por `page`, `row_*` por `row_id`, `stage_*` por `stage`); excluir `ts`, `t`, `run_id`. | Timestamps y `run_id`. |
| `results.jsonl` | Una fila final por `row_id`; excluir `run_id`. | `run_id`. |
| `summary.json` | Excluir `run_id`, `log_dir`, `seconds`, `cache`; comparar `status`, `rows_out`, `trust_tiers`, `data_contract`, `blank_pages`, `unresolved_pages`, `no_table_pages`, `partial_pages`, `events`, `pages`, `warnings`, `inference_fanout`, `correlative_anomalies`. | Tiempos, rutas, caché. |
| CSV ETL | UTF-8 con BOM (`utf-8-sig`) según el script actual; normalizar BOM al comparar. Cabeceras exactas por archivo. | — |
| XLSX | Comparar nombres/orden de hojas, valores y fórmulas por celda, tipos, estilos normalizados, anchos, rangos combinados, gráficos/formatos condicionales. | Metadatos ZIP, `calcChain`, timestamps, IDs internos. |
| PostgreSQL | Snapshot por tabla y clave natural; excluir `id` serial, `created_at`/`updated_at` salvo que sean contractuales. | IDs y timestamps no contractuales. |

### 1.6 Comparación campo a campo

La comparación se hace por **clase de campo**, no con una única tolerancia global.

| Clase | Campos representativos | Regla | Tolerancia | Severidad si difiere |
|---|---|---|---|---|
| Claves y geometría | `row_id`, `page`, `event_id`, `numero_fila` | Igualdad exacta. | 0 | **Bloqueante** |
| Identidad | `dni_final`, `dni_status`, `tipo_doc`, `celular_final`, `correo` | Normalizar (NFC, trim, dígitos, minúsculas de correo) y exigir igualdad exacta. | 0 | **Bloqueante** |
| Enums / booleanos | `estado_confianza`, `observacion_visual`, `tiene_firma`, `dni_copiado_a_celular` | Igualdad exacta. | 0 | **Bloqueante** |
| Fechas | `fecha_evento`, `fecha_iso` | Parsear a ISO `YYYY-MM-DD`; igualdad exacta. | 0 | **Bloqueante** |
| Texto libre | `nombres`, `apellidos`, `texto_crudo`, `cargo`, `organizacion_ospa`, `institucion`, `ubicacion`, `lugar_evento`, `tema_evento` | NFC + colapso de espacios + comparación exacta; si difiere, similitud Levenshtein normalizada. | Exacto; diferencia de texto solo aceptable si similitud ≥ 0.98 y misma cantidad de tokens, y nunca en campos de identidad. | **Bloqueante** si afecta identidad; **aceptable** si es ruido OCR documentado. |
| Scores | `dni_score`, `name_score`, medias de audit | Diferencia absoluta. | CSV redondeado a 2 decimales: ±0.005; audit a 3 decimales: ±1e-6. | **Aceptable** dentro de tolerancia; **bloqueante** fuera. |
| Listas de advertencias | `advertencias`, `warnings` | Comparar como conjunto normalizado (orden irrelevante). | Igualdad de conjunto; orden distinto = aceptable. | **Bloqueante** si falta/sobra una advertencia. |
| Duplicados | `posibles_duplicados` | Parsear `otro_row_id:match_type:scope:similarity`; comparar conjunto de tuplas. | `similarity` ±0.01; orden irrelevante. | **Bloqueante** si cambia el conjunto. |
| Contrato de datos | `data_contract` | Igualdad exacta de todos los contadores y `ok == true`. | 0 | **Bloqueante** |
| Eventos | `event_id`, `pages`, `fecha_iso`, `lugar`, `tema`, `warnings`, `inference_fanout` | Igualdad exacta; `pages` como lista ordenada. | 0 | **Bloqueante** |
| BBox / filas | `row_boundaries`, `table_x0/x1`, `dni_col_span` | Diferencia en píxeles o IoU. | ±2 px o IoU ≥ 0.98. | **Aceptable** dentro de tolerancia; **bloqueante** si cambia el número de filas o el recorte. |
| Ink ratio | `ink_ratio`, `firma_ink_ratio` | Diferencia absoluta o relativa. | ±0.002 absoluto o 5 % relativo. | **Aceptable** dentro de tolerancia. |
| TSV Tesseract | Palabras, bbox, confianza | Texto exacto para `conf ≥ 60`; bbox ±2 px; conf ±5; número de palabras exacto. | Según tabla. | **Bloqueante** si cambia el texto de una etiqueta de columna o el número de palabras. |
| MILP | Objetivo, estado, partición | Objetivo relativo; partición como conjunto canónico de clústeres. | Objetivo ≤1e-6 relativo; partición exacta en instancias golden. | **Bloqueante** si empeora el objetivo o cambia la partición contractual. |
| ML | Vocabulario/IDF, coseno, probabilidad, AUC | Diferencia absoluta. | 1e-6 para vectores/coseno; 1e-5 para probabilidad; 1e-6 para AUC. | **Bloqueante** fuera de tolerancia. |
| Excel | Valores, fórmulas, estilos | Valores exactos; fórmulas exactas; estilos normalizados. | Numérico 1e-9; estilos normalizados. | **Bloqueante** si falta hoja/columna/fórmula; **aceptable** si solo cambia metadato de estilo no contractual. |

### 1.7 Clasificación de diferencias

| Clase | Definición | Ejemplos | Acción |
|---|---|---|---|
| **Bloqueante (P0)** | Rompe contrato, identidad, conservación de filas, esquema o reproducibilidad. | Falta/sobra fila; `row_id` distinto; DNI/correo/fecha distinto; `data_contract.ok=false`; `event_id` distinto; `status` distinto; CSV sin columna; XLSX sin pestaña; crash; payload VLM con schema/prompt distinto; MILP peor objetivo. | Falla CI; no se promueve. |
| **Aceptable (P1)** | Diferencia numérica o de representación dentro de tolerancia, sin cambio semántico. | Score ±0.005; bbox ±2 px; ink ratio ±0.002; orden de `warnings`; orden de claves JSON; BOM; redondeo de float; `similarity` ±0.01. | Se registra en el reporte; no bloquea. |
| **Divergencia conocida (P2)** | Diferencia esperada y documentada por una causa técnica concreta (p. ej. PDFium vs PyMuPDF, OpenCV 4.14 vs 5.1, Tesseract wrapper vs CLI). | Pixel diff dentro de SSIM; texto OCR de baja confianza; tie-break MILP con igual objetivo. | Requiere ticket, alcance, responsable y fecha de expiración; se revisa en cada release. |
| **Regresión** | Aumento de diferencias aceptables o conocidas respecto al baseline. | `field_exact_rate` cae >0.1 pp; `blocking_diffs` >0; latencia >1.2× baseline. | Alerta; bloquear release si cruza umbral. |

**Regla de oro:** una divergencia conocida nunca puede tapar una diferencia bloqueante. Si un cambio de versión convierte una diferencia aceptable en bloqueante, se elimina la allowlist.

### 1.8 Fixtures y versionado

**Niveles de corpus:**

| Nivel | Contenido | Uso |
|---|---|---|
| `T0` sintético | PDFs mínimos generados por test (1–2 páginas, rotaciones, tabla parcial, página en blanco, ruido). | Unitarias, golden image, CI rápido. |
| `T1` real acotado | `7. Pota.pdf` (73 páginas) y páginas seleccionadas de `Listas de asistencia.pdf`. | Paridad mock/replay, golden de layout/TSV. |
| `T2` real completo | `Listas de asistencia.pdf` (352 páginas), `salida_pdf24.csv` y ETL completo. | Nightly, benchmarks, shadow. |

**Manifiesto de fixture `[propuesto]`:** `tests/fixtures/ocr/manifest.json`

```json
{
  "manifest_version": 1,
  "fixture_id": "pota_73p_v1",
  "pdf_path": "scripts/ocr/listas/7. Pota.pdf",
  "pdf_sha256": "<sha256>",
  "pages": 73,
  "dpi": 300,
  "modes": ["mock", "replay"],
  "python_env": {
    "python": "<version>",
    "opencv": "5.1.0",
    "tesseract": "5.5.5",
    "pymupdf": "<version>",
    "rapidfuzz": "<version>",
    "sklearn": "<version>"
  },
  "dotnet_env": {
    "runtime": "10.0.14",
    "sdk": "10.0.x",
    "pdftoimage": "6.1.0",
    "opencvsharp": "4.14.0.20261127",
    "tesseractocr": "5.5.11",
    "fuzzysharp": "2.0.2",
    "f23": "7.0.1",
    "fastenshtein": "1.1.1",
    "highs": "1.16.1",
    "ortools": "9.15.6755",
    "onnxruntime": "1.32.0",
    "closedxml": "0.105.1",
    "miniexcel": "2.0.2-preview.2"
  },
  "vlm": {
    "model": "qwen/qwen3-vl-30b-a3b-instruct",
    "temperature": 0.0,
    "image_ext": ".webp",
    "image_quality": 85,
    "prompt_hash": "<sha256>",
    "schema_hash": "<sha256>"
  },
  "golden": {
    "csv_sha256": "<sha256>",
    "audit_sha256": "<sha256>",
    "events_sha256": "<sha256>",
    "results_sha256": "<sha256>",
    "summary_sha256": "<sha256>"
  },
  "approved_diffs": [
    {
      "id": "D-001",
      "scope": "renderer_pixel_diff",
      "reason": "PDFium vs PyMuPDF anti-aliasing",
      "ticket": "AVISA-xxx",
      "expires": "2027-03-31"
    }
  ]
}
```

**Versionado:**

- Los PDFs grandes no se duplican en Git: se referencian por ruta + `sha256`; si se mueven, el manifiesto falla.
- Los golden se regeneran solo mediante PR explícito; un cambio de golden debe indicar qué versión de motor/entorno lo motivó.
- Los cassettes VLM se guardan sin imágenes base64 si es posible; si se requiere la imagen, se almacena en MinIO con control de acceso y retención, nunca en Git.
- `approved_diffs` tiene `ticket` y `expires`; el comparador falla si una entrada está vencida.
- Cambios de `CSV_FIELDS`, claves de audit, nombres de hojas Excel o columnas ETL incrementan `manifest_version` o el hash de contrato correspondiente.

### 1.9 Reporte de paridad

Salida `[propuesto]`: `out/parity/parity-report.json` + `parity-report.md`.

| Métrica | Fórmula | Gate inicial |
|---|---|---|
| `rows_total` | Filas de la salida de referencia. | Debe coincidir. |
| `rows_matched` / `rows_missing` / `rows_extra` | Por `row_id`. | `missing = extra = 0` en mock/replay. |
| `field_exact_rate` | Campos exactos / campos comparados. | ≥ 99.9 % en mock; ≥ 99.5 % en replay. |
| `blocking_diffs` | Conteo por severidad. | **0** para promover. |
| `acceptable_diffs` | Conteo y desglose por clase. | Presupuesto por fase; tendencia no creciente. |
| `known_diffs` | Allowlist vigente. | 0 vencidas; revisión obligatoria. |
| `page_status_accuracy` | Páginas con mismo `status` y `rotation`. | 100 % en mock/replay. |
| `event_partition_accuracy` | Páginas con mismo `event_id` y `pages`. | 100 % en mock/replay. |
| `confidence_tier_agreement` | Matriz de confusión 3×3. | Sin cambios de tier en filas golden. |
| `duplicate_f1` | F1 de pares duplicados. | ≥ 0.99. |
| `data_contract_ok` | Booleano. | `true`. |
| `latency_ratio` / `memory_ratio` / `vlm_cost_ratio` | .NET / Python. | Ver §5. |

---

## 2. Pirámide de pruebas

### 2.1 Niveles y proyectos

```mermaid
flowchart TB
    E2E["E2E / Shadow parity<br/>PDF real, replay/live, cutover"]
    INT["Integración<br/>Testcontainers Postgres/MinIO + WireMock.Net"]
    GOLD["Golden image / snapshots<br/>bbox, row count, ink ratio, TSV, XLSX"]
    UNIT["Unitarias xUnit<br/>193 tests portados de Python"]
    PROP["Property-based<br/>invariantes y generadores"]
    CONTRACT["Contrato<br/>OpenAPI + CSV/audit/events/Excel"]
    E2E --> INT --> GOLD --> UNIT --> PROP
    CONTRACT --> INT
```

| Proyecto `[propuesto]` | Responsabilidad | Dependencias principales |
|---|---|---|
| `tests/Avisa.Ocr.UnitTests` | Portar los 11 archivos Python (193 tests) y añadir unitarias de ETL. | xUnit, FluentAssertions. |
| `tests/Avisa.Ocr.GoldenTests` | Render, layout, segmentación, TSV, phash, WebP, Excel. | PDFtoImage, OpenCvSharp4, TesseractOCR, Verify. |
| `tests/Avisa.Ocr.IntegrationTests` | Postgres/MinIO, migraciones, idempotencia, RLS, artefactos. | Testcontainers. |
| `tests/Avisa.Ocr.ContractTests` | OpenAPI, CSV/audit/events/summary, Excel. | xUnit, Verify, `WebApplicationFactory`. |
| `tests/Avisa.Ocr.PropertyTests` | Invariantes de DNI, fechas, similitud, dedup, contrato, MILP. | xUnit `[Theory]` + generadores deterministas. |
| `tests/Avisa.Ocr.ParityTests` | Orquestación diferencial Python↔.NET y reporte. | Todos los anteriores. |
| `tests/Avisa.Ocr.Benchmarks` | BenchmarkDotNet por etapa y E2E. | BenchmarkDotNet. |

### 2.2 Unitarias xUnit: port de los 11 archivos Python

La paridad de unitarias es **1:1 en comportamiento**, no solo en nombre. Cada test Python debe tener un equivalente .NET con los mismos datos de entrada y las mismas aserciones; los helpers de test (`_hdr`, `_layout`, `_crop`, `_run_pipeline`) se portan como *test fixtures* reutilizables.

| Archivo Python | Tests | Módulos ejercitados | Clases .NET `[propuesto]` | Casos clave que deben conservarse |
|---|---:|---|---|---|
| `test_confidence_event.py` | 4 | `confidence.py`, `event_partition.py` | `ConfidenceEventTests` | `HIGH_FANOUT_INFERENCE` y `UNANCHORED_EVENT` ⇒ `REVISION_SUGERIDA`, no `ALERTA_CRITICA`; evidencia insuficiente ⇒ `ALERTA_CRITICA`; fanout bloquea `VERIFICADO`. |
| `test_p0_1.py` | 13 | `vlm_client.py`, `postprocess.py`, `pipeline.py`, `schema.py` | `P01ConfigTests`, `P01DateTests`, `P01HeaderExtractionTests` | Defaults de generación (`reasoning=false`, `max_tokens=512`, `frequency_penalty=0`, `.webp`, calidad 85); payload sin `logprobs`; WebP y clamp; reintento con `reasoning=true`; formatos de fecha; metadatos de banner; extracción de encabezado de una pasada, reintento con CLAHE, salvataje y año alucinado diferido al lote. |
| `test_p0_2.py` | 18 | `segment.py`, `postprocess.py`, `pipeline.py`, `robust_layout.py`, `schema.py` | `P02GeometryTests`, `P02DniCandidatesTests`, `P02SecondaryVerificationTests`, `P02BlankAndSchemaTests` | Span de columna DNI por etiquetas y palabras; `cut_rows` con `dni_crop`/`column_labels`; candidatos DNI excluyendo celular; cruce DNI↔celular; conflicto fuerte/débil; `is_blank_extraction`; `_page_has_dni_column`; `schema_has_keyword`; dígito verificador RENIEC en 9 dígitos. |
| `test_p1_1.py` | 14 | `confidence.py`, `postprocess.py`, `vlm_client.py` | `P11ScoringTests`, `P11LexiconTests` | Fila limpia ⇒ `VERIFICADO`; secundario inconcluso ⇒ `REVISION_SUGERIDA`; penalización fuera de léxico (0.72); nombre ausente; DNI vacío; sin columna DNI; conflicto fuerte/débil; advertencia de evento bloquea `VERIFICADO`; bonus RENIEC; léxico externo; verifier deshabilitado por defecto; credenciales intactas. |
| `test_p2_1.py` | 6 | `pipeline.py`, `segment.py`, `event_partition.py`, `dedup.py` | `P21PayloadTests`, `P21HeaderBandTests`, `P21SalvageTests`, `P21DedupScopeTests` | Instrucción de fila con/sin etiquetas; banda de encabezado por keyword; salvataje de encabezado; propagación de warnings; alcance `SAME_EVENT_DUPLICATE` / `CROSS_EVENT_ATTENDEE`. |
| `test_p2_2.py` | 8 | `preprocess.py`, `robust_layout.py`, `segment.py`, `pipeline.py` | `P22OrientationTests`, `P22PartialTableTests` | Ranking de rotaciones CV horizontal/vertical; `anchor_score` por confianza OCR; layout parcial sin banda de encabezado; `usable` acepta parcial; `resolve_page_orientation` ⇒ `OK_PARTIAL_TABLE`; warning `PARTIAL_TABLE_NO_HEADER`. |
| `test_p2_preprocess.py` | 33 | `preprocess.py` | `P2PreprocessTests` | Varianza Laplaciana nítida/borrosa; umbral configurable por env; CLAHE solo si borroso; gris/BGRA/float/uint16; no mutación; resolución baja/alta/límites; `strict`; phash igual/distinto; duplicados por Hamming; formatos de hash; gris/BGR/BGRA mismo hash; plantillas similares no duplicadas; ruido/JPEG; hash inválido; `max_hamming` configurable. |
| `test_r1_r5_r6.py` | 30 | `event_partition.py`, `robust_layout.py`, `confidence.py` | `R1CrossRunConsolidationTests`, `R5RobustSimilarityTests`, `R6InferenceFanoutTests`, `P2CorrelativeMonotonicityTests` | Fusión de runs adyacentes con señales (baja confianza, correlativo continuo, fecha idéntica); bloqueo por reset de `N°`; no fusión si no son consecutivas; `token_set_ratio` con/sin rapidfuzz; umbral de baja similitud configurable; fanout por defecto 0, umbral, idempotencia; anomalías de correlativo. |
| `test_r2.py` | 9 | `schema.py` | `R2ScrubberTests` | `organizacion_ospa` real no se anula; fuga de identidad se anula y audita; campos de catálogo fuera de `leak_check_fields`; todos los campos de identidad; prompts personalizados; valor real no se anula. |
| `test_r3_r7_r8_r9_r10.py` | 39 | `segment.py`, `postprocess.py`, `dedup.py` | `R3HeightFlagsTests`, `R3SplitRowTests`, `R3MergeSplitRowsTests`, `R7ArrastreTests`, `R8CeNineDigitsTests`, `R9SignatureTests`, `R10EmailTests` | Flags `SHORT_SUSPECT_NOISE`/`TALL_SUSPECT`; `flag_possible_split_row`; fusión de fragmentos (incluido `p16_r04`/`p16_r05`); no fusión no adyacente/página distinta/DNI conflictivo; arrastre vertical y mapeo de campo; CE de 9 dígitos con prefijo `00`; guardia visual de firma; normalización de dominios de correo (`hotmal`, `gmai`, TLD). |
| `test_r4_pipeline.py` | 19 | `pipeline.py`, `cache.py`, `event_partition.py`, `robust_layout.py`, `schema.py`, `segment.py` | `R4SanitizationTests`, `R4DataContractTests`, `PipelineIntegrationTests`, `R2PipelineScrubTests`, `R8CePipelineTests`, `R7PipelineArrastreTests`, `R1PipelineIntegrationTests`, `R6PipelineFanoutTests`, `P2PipelineCorrelativeTests`, `R4ContractViolationWiringTests` | Prefijo `'` en celdas de fórmula; contrato de datos OK/violación; integración con mocks de R-3/R-4/R-9/R-10; scrub R-2 en evento y CSV; CE de 9 dígitos en pipeline; herencia de arrastre; fusión cross-run en filas/audit; fanout en audit/summary; anomalías de correlativo; violación de contrato en audit y eventos. |

**Reglas de port:**

- Mantener los mismos nombres de casos y datos de entrada; no "mejorar" expectativas durante el port.
- Los tests que dependen de `unittest.mock` se traducen a dobles de prueba explícitos (interfaces `IVlmClient`, `IRowExtractor`, `IClock`, `IFileSystem`) en lugar de mocks estáticos.
- Los tests de `pipeline.run` que escriben archivos usan un directorio temporal por test y verifican `events.jsonl`, `results.jsonl`, `summary.json` y `audit.json`; no basta con comprobar el CSV.
- Los tests de `pipeline_integrado_avisa.py` se agrupan por fase (0–1, 2, 3, 4, 5–7) con fixtures CSV mínimos; no ejecutar el script completo en cada test unitario.

### 2.3 Integración con Testcontainers (PostgreSQL / MinIO)

| Área | Contenedor | Qué probar | Criterio de aceptación |
|---|---|---|---|
| PostgreSQL | `avisa/postgres:16` (o imagen compatible con pgvector + PostGIS) | Migraciones/DDL, escritura idempotente de `dim_*`/`fact_*`/`quarantine_*`, restricciones, RLS por rol, transacciones y rollback, conservación `fact + quarantine == bronze`. | Mismo esquema y extensiones que `compose.yaml`; dos ejecuciones con mismo `run_id`/hash no duplican filas; RLS impide lectura/escritura fuera de alcance; fallo a mitad de transacción no deja estado parcial. |
| MinIO | Bucket de artefactos | Subida/descarga de PDFs, páginas renderizadas, cassettes VLM, reportes de paridad; checksums; aislamiento por `run_id`; retención. | Objeto recuperado byte a byte igual (o mismo `sha256`); claves por `run_id`; sin acceso anónimo; política de retención verificada. |
| Orquestación | Testcontainers | Arranque limpio, puertos dinámicos, espera de healthcheck, limpieza de contenedores. | Tests repetibles en CI y en local con Docker/Podman; sin dependencia de puertos fijos. |

**Notas de entorno:** Docker Compose 5.8.1 y Podman 6.2.1 están verificados; Testcontainers debe funcionar con el socket de Docker. En CI se usa Docker; en local con Podman se documenta la configuración del socket y se prueba al menos una vez por release. No se asume que `localhost:5432` esté libre: usar puertos mapeados dinámicamente.

### 2.4 WireMock.Net para VLM

| Escenario | Stub / aserción | Resultado esperado |
|---|---|---|
| Petición feliz de fila | `POST /chat/completions` con `response_format` `json_schema` estricto, `temperature=0`, `max_tokens=512`, `frequency_penalty=0`, imagen `data:image/webp;base64,...`, `reasoning.enabled=false`, `provider` según configuración. | Respuesta JSON válida contra `AttendanceRowExtraction`; `meta` con `min_dni_prob`/`name_geomean` cuando hay logprobs. |
| Petición de encabezado | Mismo endpoint con `HeaderExtraction`; verificar prompt de sistema y user instruction. | `fecha_iso`, `lugar`, `tema`, `confianza_fecha`; reintento con CLAHE si faltan campos. |
| Parse failure | Primera respuesta con JSON malformado; segunda con `reasoning.enabled=true` y `max_tokens>=1024`. | Un solo reintento; `retry_reason=parse_error_with_reasoning`; no bucle infinito. |
| Errores HTTP | 401/402/403 auth/credits; 404 modelo; 400 parámetro; 429/5xx transitorios. | Errores de configuración no se reintentan como transitorios; 429/5xx respetan la política de reintentos (3 intentos, backoff 0.6 en Python). |
| Embeddings | `POST /embeddings` con modelo `qwen/qwen3-embedding-0.6b`; fallback a TF-IDF local si no hay endpoint. | Vector normalizado L2; similitud coseno; fallback determinista y registrado. |
| Verificación de payload | Capturar el cuerpo recibido y compararlo con el payload canónico de Python (modelo, mensajes, schema, parámetros, headers). | Igualdad campo a campo; la imagen se compara por mime, hash y SSIM, no por base64 literal si el encoder difiere. |

**Regla:** WireMock.Net se usa para pruebas de contrato y errores; las pruebas de paridad de salida usan cassettes (no stubs escritos a mano) para no confundir "respuesta simulada" con "respuesta real grabada".

### 2.5 Pruebas de imagen dorada

| Métrica | Cómo se mide | Tolerancia | Bloqueante si |
|---|---|---|---|
| Dimensiones de página | `width`, `height` tras render a 300 DPI. | Exactas. | Cambia. |
| Orientación | `rotation` aplicada y `status`. | Exactos. | Cambia. |
| Página en blanco | `ink_ratio` vs `OCR_BLANK_INK_THRESHOLD` (0.0055 por defecto). | Decisión booleana exacta. | Cambia. |
| Tabla | `table_x0/x1`, `header_y0/y1`, `row_boundaries`. | ±2 px o IoU ≥ 0.98. | Cambia el número de filas o el recorte. |
| Esquema | `schema_fingerprint` y `column_labels`. | Exactos. | Cambia. |
| Columna DNI | `dni_col_span`. | ±2 px. | Cambia el recorte de DNI. |
| Fila | `height_flag`, `ink_ratio`, `is_empty`, `body_offset_y`, `possible_arrastre_vertical`, `firma_ink_ratio`. | Flags exactos; `ink_ratio` ±0.002; `firma_ink_ratio` ±0.002. | Cambia flag o recorte. |
| TSV Tesseract | Número de palabras, texto, bbox, conf. | Texto exacto para `conf ≥ 60`; bbox ±2 px; conf ±5. | Cambia texto de etiqueta o número de palabras. |
| Render vs PyMuPDF | SSIM / MAE / diff de píxeles; `phash` Hamming. | SSIM ≥ 0.98 o MAE ≤ 2/255; Hamming ≤ 1. | Cambia la decisión de duplicado. |

**Herramientas:** PDFtoImage 6.1.0 para render; OpenCvSharp4 4.14.0.20261127 para operaciones; TesseractOCR 5.5.11 para TSV; Verify para snapshots de JSON/TSV. Las imágenes golden se guardan en `tests/fixtures/ocr/golden/` con `sha256` en el manifiesto.

### 2.6 Property-based tests

No se añade un framework nuevo sin verificar: se implementan con xUnit `[Theory]` y generadores deterministas con semilla registrada. Si se aprueba FsCheck, se incorpora como dependencia adicional y se fija versión.

| Propiedad | Enunciado | Generador / oráculo |
|---|---|---|
| DNI | `triage_dni` conserva longitud/estado; `cross_check` no convierte un DNI de 8 dígitos en celular ni viceversa; `reniec_check_digit` es función de 8 dígitos. | Cadenas de 0–12 dígitos con `?`, espacios y prefijos `00`/`9`. |
| Fechas | `parse_spanish_date` devuelve ISO válido o `null`; nunca una fecha inválida (p. ej. 30 feb). | Formatos `dd/mm/yyyy`, `dd de mes`, ISO, años de 2/4 dígitos, basura. |
| Normalización | `strip_accents`/`norm_ascii` son idempotentes; `normalize_name_only` es invariante al orden de tokens. | Cadenas Unicode con acentos, mayúsculas, separadores. |
| Similitud | `token_set_ratio`/`partial_ratio` en [0,100]; simétrica; idéntica = 100; `dni_wildcard_similarity` en [0,1]. | Pares de cadenas con `?` y longitudes distintas. |
| Esquema | `schema_hamming_distance` es métrica; `schema_has_keyword` coincide con el vector; tolerancia 2 separa ruido de cambio real. | Vectores booleanos de 12 keywords. |
| Partición de eventos | `partition_events` es monótona en páginas consecutivas; `consolidate_adjacent_runs` conserva el conjunto de páginas; `inference_fanout` es idempotente. | Listas de `PageHeader` con fechas nulas/iguales/distintas y resets de `N°`. |
| Dedup | `find_duplicates` es simétrico; DNI exacto ⇒ match; `combined` respeta pisos; `merge_split_rows` conserva `row_id` y datos. | Filas con DNI/nombre/evento variados. |
| Contrato | `_build_data_contract` es `ok` sii se cumple la igualdad; `_sanitize_formula_cell` neutraliza prefijos de fórmula sin alterar texto normal. | Contadores y celdas con `=`, `+`, `-`, `@`. |
| MILP | Para grafos pequeños, `exact_milp_cc` coincide con fuerza bruta; el objetivo no empeora al añadir aristas; la partición es válida. | Grafos de ≤8 nodos con pesos variados. |
| ML | `TfidfVectorizer` + coseno: vectores L2, coseno en [-1,1], idéntico = 1; `roc_auc_score` en [0,1]. | Documentos con vocabulario controlado. |
| Excel | `xl_safe`/`parse_dec` preservan valores; fórmulas generadas son cadenas válidas. | Valores numéricos, fechas, `NA`, texto. |

### 2.7 Pruebas de contrato OpenAPI

**Alcance:** actualmente no existe un documento OpenAPI en el repo. Se propone `[propuesto]` un contrato para la API .NET de OCR/ETL y para los artefactos de archivo.

| Nivel | Contrato | Prueba |
|---|---|---|
| HTTP | OpenAPI 3.1 versionado (`docs/control_plane/openapi/ocr.yaml` `[propuesto]`) | Snapshot con Verify; validar que cada operación declarada responde con el código, `Content-Type` y esquema; validar errores 400/401/403/404/409/422/500 con el sobre común. |
| Implementación | `WebApplicationFactory<Program>` + `HttpClient` | Cada ruta del documento tiene al menos un test de éxito y uno de error; no hay rutas implementadas fuera del documento sin justificación. |
| Compatibilidad | Cambios de contrato | El test de snapshot falla si cambia un campo, tipo o enum sin incrementar la versión del documento. |
| Artefactos | CSV OCR (`CSV_FIELDS`), `audit.json`, `events.jsonl`, `results.jsonl`, `summary.json`, CSV ETL, XLSX | Validación de cabeceras, claves obligatorias, tipos y enums; los tests de contrato leen los artefactos reales y fallan si falta una clave o aparece una desconocida. |
| Referencia existente | `docs/07_frontend/angular/CONTRATO_API_SPA.md` | La API .NET debe preservar lo que la SPA consume; los tests de contrato de la API nueva se alinean con ese inventario y no introducen una segunda grafía de campos. |

**Nota:** si la API .NET no se expone como HTTP (solo CLI/batch), las pruebas de contrato OpenAPI se posponen y se mantienen las de artefactos; no se inventa una API solo para tener OpenAPI.

### 2.8 Matriz de ejecución

| Tier | Cuándo | Contenido | Tiempo objetivo |
|---|---|---|---|
| PR | Cada cambio | Unitarias + property (rápidas) + golden sintético + WireMock + contract snapshots; sin VLM real. | < 10 min |
| Nightly | Diario | Corpus `T1`/`T2` en mock/replay, Testcontainers, benchmarks, reporte de paridad, muestra VLM live con presupuesto. | < 2 h |
| Release | Antes de cutover | Paridad completa, shadow, rollback drill, revisión de allowlist, seguridad/PII. | Manual |

---

## 3. Riesgos de paridad por módulo y cómo medirlos

### 3.1 Resumen

| Módulo | Baseline Python | Candidato .NET | Riesgo | Métrica principal | Gate |
|---|---|---|---|---|---|
| Renderer PDF | PyMuPDF (`page.get_pixmap(dpi)`) con fallback pypdfium2 | PDFtoImage 6.1.0 (PDFium) | Alto: motor distinto, antialiasing, DPI, espacio de color, rotación de página | Dimensiones, SSIM/MAE, `ink_ratio`, `phash`, filas/bbox aguas abajo | Dimensiones exactas; SSIM ≥ 0.98; filas y bbox sin cambio. |
| OpenCV | OpenCV 5.1.0 | OpenCvSharp4 4.14.0.20261127 | **Muy alto**: versión mayor distinta (5.x vs 4.x) | Máscaras intermedias, `row_boundaries`, `table_x0/x1`, `ink_ratio`, `phash` | Row count exacto; bbox ±2 px / IoU ≥ 0.98; ink ±0.002; flags exactos. |
| Tesseract | CLI 5.5.5 (`--psm 6/7`, `-l eng`, whitelist) | TesseractOCR 5.5.11 | Alto: wrapper vs CLI, tessdata, OEM, psm, encoding PNG, confianza | Texto TSV, bbox, conf; `column_labels`; dígitos secundarios | Texto exacto para conf ≥ 60; bbox ±2 px; conf ±5; etiquetas exactas. |
| Fuzzy matching | rapidfuzz (`token_set_ratio`, `partial_ratio`, `Levenshtein`) con fallback `SequenceMatcher` | FuzzySharp 2.0.2 / F23 7.0.1 / Fastenshtein 1.1.1 | Alto: definiciones distintas de ratio, normalización, redondeo 0–100 vs 0–1 | Scores en pares golden; decisión en cada umbral (72, 80, 84, 0.80/0.85) | Paridad de decisión 100 % en pares golden; score ±1.0 (escala 0–100) o ±1e-6 si se porta el algoritmo. |
| VLM | Qwen3-VL vía OpenRouter; JSON schema estricto; WebP 85; logprobs; reintento reasoning | Cliente HTTP + WireMock/cassettes | Alto: prompt/schema, encoding WebP, headers, routing, logprobs, no determinismo | Hash de prompt/schema; mime/hash/SSIM de imagen; payload canónico; paridad replay; deriva live | Prompt/schema exactos; mime exacto; SSIM ≥ 0.99; replay ≥ 99.5 %; live con tolerancia acordada. |
| MILP | `scipy.optimize.milp` (HiGHS), `milp_limit=24`; `linear_sum_assignment` | Highs.Native 1.16.1 / Google.OrTools 9.15.6755 | Medio: tie-break, tolerancias, presolve, múltiples óptimos | Objetivo relativo, estado, partición canónica, tiempo | Objetivo ≤1e-6 relativo; partición exacta en golden; factibilidad. |
| ML | sklearn `TfidfVectorizer(char_wb, 2–4)` + coseno; `LogisticRegression`; `roc_auc_score` | Microsoft.ML.OnnxRuntime 1.32.0 (export ONNX) o reimplementación | Medio: tokenización, IDF, float32/64, calibración | Vocabulario/IDF, coseno, probabilidad, AUC | Coseno ±1e-6; probabilidad ±1e-5; AUC ±1e-6; decisiones de dedup exactas. |
| Excel | openpyxl (13 hojas, estilos, fórmulas, gráficos) | ClosedXML 0.105.1 / MiniExcel 2.0.2-preview.2 | Medio: tipos de celda, fórmulas, estilos, orden de hojas, formatos | Nombres/orden de hojas, valores/fórmulas, estilos normalizados, rangos, gráficos | Hojas exactas; valores/fórmulas exactos; estilos normalizados; numérico ±1e-9. |

### 3.2 Renderer PDF

**Riesgo:** PyMuPDF y PDFium no producen exactamente los mismos píxeles (antialiasing, redondeo de DPI, manejo de transparencia, espacio de color, rotación embebida). Una diferencia de 1–2 px en `row_boundaries` puede cambiar el número de filas o el recorte de una celda.

**Cómo medirlo:**

1. Renderizar las mismas páginas con Python (PyMuPDF y, si está disponible, el fallback pypdfium2) y con PDFtoImage 6.1.0.
2. Comparar `width`, `height` exactos; `MAE`/`SSIM`; `ink_ratio`; `phash` Hamming; y las decisiones aguas abajo (`table_x0/x1`, `row_boundaries`, `cut_rows`).
3. Medir memoria y tiempo de render para páginas grandes (p. ej. `Listas de asistencia.pdf`, 352 páginas, 315 MB).

**Gate:** dimensiones exactas; SSIM ≥ 0.98 o MAE ≤ 2/255; `ink_ratio` ±0.002; `phash` Hamming ≤ 1; mismas filas y bbox. Si el renderer difiere pero el layout aguas abajo es idéntico, se registra como divergencia conocida; si cambia el número de filas o el recorte, es bloqueante.

**Mitigación:** fijar PDFtoImage 6.1.0 y su runtime PDFium; renderizar siempre a 300 DPI; normalizar a BGR de 8 bits; no depender de metadatos de rotación del PDF sin resolverlos antes; comparar contra PyMuPDF en el harness, no asumir equivalencia.

### 3.3 OpenCV

**Riesgo:** OpenCV 5.1.0 (Python) y OpenCvSharp4 4.14.0.20261127 (probablemente OpenCV 4.14 nativo) pueden diferir en `adaptiveThreshold`, morfología, `HoughLinesP`, Otsu, `resize`, `warpAffine` y redondeos. Los umbrales de `segment.py` (`SHORT_ROW_RATIO=0.55`, `TALL_ROW_RATIO=2.10`, `TALL_SPLIT_RATIO=1.7`, `MIN_ROW_HEIGHT_PX_AT_200DPI=40`) son sensibles a cambios de 1 px.

**Cómo medirlo:**

1. Exportar máscaras intermedias en puntos de control: binarizada, máscara de rejilla, líneas horizontales/verticales, bandas de texto, `row_boundaries`, `column_xs`, `dni_col_span`, `firma_ink_ratio`.
2. Comparar por IoU/píxeles; registrar la versión nativa de OpenCV usada por OpenCvSharp4.
3. Ejecutar los tests de `test_p2_preprocess` y `test_r3_*` portados con las mismas imágenes sintéticas; añadir páginas reales con tablas inclinadas y parciales.

**Gate:** `row_boundaries` ±2 px; `table_x0/x1` ±2 px; `dni_col_span` ±2 px; `ink_ratio` ±0.002; flags de altura exactos; `phash` Hamming ≤ 1. Si una operación difiere pero la decisión final (fila, DNI, firma) es idéntica, es aceptable; si cambia una decisión, es bloqueante.

**Mitigación:** fijar el paquete nativo de OpenCvSharp4 y verificar su versión de OpenCV; declarar todos los parámetros numéricos (kernel, umbral, interpolación) de forma explícita; evitar valores por defecto de la librería; si la diferencia 5.1 vs 4.14 es bloqueante, evaluar alinear la línea base Python a OpenCV 4.x o portar las operaciones críticas a una implementación determinista. No mezclar `Cv2` con otras librerías de imagen para la misma operación.

### 3.4 Tesseract

**Riesgo:** el wrapper TesseractOCR 5.5.11 puede usar un motor/binario y `tessdata` distintos del CLI 5.5.5; además, `--psm 6` (encabezado), `--psm 7` + whitelist (dígitos), `-l eng` vs `eng+spa`, y el PNG temporal pueden cambiar el texto, los bboxes y la confianza.

**Cómo medirlo:**

1. Ejecutar el mismo conjunto de imágenes PNG (encabezados, filas, recortes de DNI) con CLI y wrapper.
2. Comparar TSV campo a campo: `text`, `left/top/width/height`, `conf`, número de palabras y orden.
3. Verificar `_tesseract_lang()` (si existe `spa`, Python usa `eng+spa`; `segment.py` usa `OCR_TESSERACT_LANG` con default `eng`).
4. Medir el impacto aguas abajo: `column_labels`, `schema_fingerprint`, `dni_col_span`, `verify_dni_secondary`.

**Gate:** número de palabras exacto; texto exacto para `conf ≥ 60`; bbox ±2 px; conf ±5; `column_labels` y `schema_fingerprint` exactos; acuerdo del reconocedor secundario exacto. Si el wrapper no puede igualar al CLI, se usa el CLI desde .NET (proceso) o se documenta la divergencia con impacto medido.

**Mitigación:** fijar `tessdata` versionado; usar los mismos parámetros (`psm`, `lang`, `oem`, whitelist); normalizar la imagen de entrada (escala, gris, contraste) antes de llamar; probar concurrencia del wrapper (estado interno/thread-local) y no compartir `TesseractEngine` entre hilos sin verificar.

### 3.5 Fuzzy matching

**Riesgo:** `rapidfuzz.fuzz.token_set_ratio` y `partial_ratio` no tienen una definición idéntica garantizada en FuzzySharp/F23; además, `rapidfuzz.distance.Levenshtein` devuelve distancia entera, mientras otras librerías devuelven similitud normalizada. Un cambio de 1 punto cerca de un umbral (72, 80, 84, 0.80, 0.85) cambia decisiones de esquema, evento, entidad o duplicado.

**Cómo medirlo:**

1. Construir un corpus de pares golden representativos del repo: variantes OCR de encabezados (`INSTITUCION`/`ONE SHTUCIONU`, `DNI`/`BNI`), lugares (`MALDONDO`/`MOLLENDO`), nombres con/sin acentos y orden invertido, correos con dominios erróneos (`hotmal`, `gmai`), cadenas vacías.
2. Para cada par, registrar el score de Python y el de .NET; comparar la **decisión** en cada umbral, no solo el número.
3. Medir el impacto en `schema_fingerprint`, `event_id`, `posibles_duplicados` y `CORREO_DOMINIO_CORREGIDO`.

**Gate:** 100 % de paridad de decisión en el corpus golden; si se exige paridad numérica, diferencia ≤ 1.0 en escala 0–100 (o ≤ 1e-6 si se porta el algoritmo exacto). Cualquier flip de umbral en datos reales es bloqueante hasta justificarlo.

**Mitigación:** centralizar las funciones de similitud en un único módulo .NET; portar `token_set_ratio`/`partial_ratio` con la misma normalización (NFC, mayúsculas, tokens, separadores) o usar FuzzySharp con `PreprocessMode` verificado; usar Fastenshtein solo para distancia exacta; añadir tests de pares golden por cada umbral; no sustituir una librería por otra sin repetir la medición.

### 3.6 VLM

**Riesgo:** el payload es un contrato externo. Cambios en prompt, schema JSON, orden de mensajes, `temperature`, `max_tokens`, `frequency_penalty`, `reasoning`, `provider`, `response_format`, `logprobs`/`top_logprobs`, cabeceras (`HTTP-Referer`, `X-Title`, `Authorization`) o codificación de imagen (WebP 85 vs otra) cambian la respuesta del modelo. Además, el modelo puede no ser determinista incluso con `temperature=0`.

**Cómo medirlo:**

1. Capturar la petición canónica (sin base64 de imagen) y compararla campo a campo con la de Python; para la imagen, comparar `mime`, `sha256` del buffer, tamaño y SSIM tras decodificar.
2. Ejecutar el mismo cassette contra ambos clientes y comparar la salida estructurada (`AttendanceRowExtraction`, `HeaderExtraction`) y los metadatos (`min_dni_prob`, `name_geomean`, `usage`).
3. En `live`, comparar distribuciones por página/fila (no igualdad exacta): tasa de campos idénticos, similitud de nombres, DNI, fechas, tiers de confianza; presupuesto de tokens/costo.

**Gate:** schema/prompt exactos; `mime` exacto; imagen SSIM ≥ 0.99 y tamaño ±5 %; replay con paridad de filas ≥ 99.5 % y cero bloqueantes; live con umbrales acordados (p. ej. identidad ≥ 99.5 %, nombres ≥ 98 %, tiers ≥ 99 %). Un cambio de prompt/schema sin versión es bloqueante.

**Mitigación:** una única fuente de verdad para prompts y schemas (archivos versionados o generación desde el mismo origen); usar OpenCvSharp4 para WebP si se busca paridad de bytes; fijar modelo/proveedor; grabar cassettes con clave estable; no registrar base64 ni PII en logs; medir costo y reintentos.

### 3.7 MILP

**Riesgo:** `scipy.optimize.milp` usa HiGHS; HiGHS.Native 1.16.1 debería ser el mismo solver, pero la versión, tolerancias (`mip_rel_gap`), presolve, hilos, orden de variables y desempates pueden cambiar la solución cuando hay múltiples óptimos. Google.OrTools 9.15.6755 es otro solver con otro comportamiento de desempate.

**Cómo medirlo:**

1. Exportar las instancias reales de componentes (≤24 nodos, `milp_limit=24`) y sus matrices de adyacencia/objetivo.
2. Comparar estado (`optimal`/`infeasible`), objetivo, número de clústeres y partición canónica (conjunto de conjuntos de nodos, sin orden interno).
3. Medir tiempo de resolución y uso de memoria.
4. Verificar `linear_sum_assignment` (Hungarian) por separado: asignación óptima, costo total y empates.

**Gate:** estado factible; objetivo relativo ≤ 1e-6; partición exacta en instancias golden; si hay múltiples óptimos, el objetivo y el número de clústeres deben coincidir; diferencias de partición solo aceptables si las métricas aguas abajo no cambian. Tiempo dentro del presupuesto.

**Mitigación:** preferir HiGHS.Native para calcar el backend de SciPy; fijar versión y parámetros (`mip_rel_gap`, `presolve`, `threads`, `random_seed`); canonicalizar la salida (ordenar nodos dentro de cada clúster y ordenar clústeres); si se usa OR-Tools, documentar la política de desempate y validar contra HiGHS en el corpus golden.

### 3.8 ML

**Riesgo:** `sklearn.feature_extraction.text.TfidfVectorizer(analyzer="char_wb", ngram_range=(2,4), min_df=1)` y `cosine_similarity` dependen de tokenización, normalización Unicode, IDF y precisión. `LogisticRegression` y `roc_auc_score` dependen de solver, regularización, escala y versión. ONNX Runtime puede diferir en float32/float64 y en el orden de operaciones.

**Cómo medirlo:**

1. Exportar vocabulario, vector IDF y matriz de coseno para un corpus golden; comparar tamaño, valores y similitud.
2. Exportar coeficientes/intercepto del modelo; comparar probabilidades y AUC en el mismo conjunto.
3. Medir decisiones de dedup y métricas de benchmark A1/A2/B1.

**Gate:** vocabulario exacto; IDF/coseno ±1e-6; probabilidad ±1e-5; AUC ±1e-6; decisiones de duplicado exactas en golden. Si ONNX no puede reproducir, se documenta y se ajusta el umbral o se mantiene la implementación nativa.

**Mitigación:** exportar el pipeline completo a ONNX (vectorizador + modelo) o fijar vocabulario/IDF/coeficientes en JSON y reproducir la misma aritmética; fijar versión de sklearn usada para entrenar; registrar `model_sha256`; probar ambos backends de embeddings (remoto y TF-IDF local) con el mismo corpus.

### 3.9 Excel

**Riesgo:** openpyxl y ClosedXML no tienen necesariamente el mismo soporte de tipos, fórmulas, estilos, gráficos y formatos condicionales; además, el orden de hojas, los nombres, los rangos combinados, los anchos y los formatos numéricos/fecha pueden diferir. `MiniExcel` no soporta estilos avanzados.

**Cómo medirlo:**

1. Leer el XLSX generado por Python con openpyxl y el generado por .NET con ClosedXML (y, si se usa, con openpyxl como lector independiente).
2. Comparar: nombres y orden de hojas; valores y tipos por celda; fórmulas exactas; estilos normalizados (relleno, fuente, borde, alineación, formato numérico); anchos; rangos combinados; presencia/rango de gráficos y formato condicional.
3. Verificar apertura en Excel/LibreOffice y tiempo de generación.

**Gate:** mismas hojas en mismo orden; valores/fórmulas exactos; estilos normalizados equivalentes; numérico ±1e-9; gráficos/formatos condicionales presentes con los mismos rangos. Si se usa MiniExcel para datos masivos, las hojas de datos deben coincidir exactamente y las hojas con estilo deben conservar su contrato.

**Mitigación:** usar ClosedXML 0.105.1 para el libro con estilo; usar MiniExcel 2.0.2-preview.2 solo para exportaciones planas de gran volumen y documentar la pérdida de estilo; fijar formatos numéricos y de fecha explícitos; evitar fórmulas dependientes de la configuración regional; validar con un lector independiente (openpyxl) en el harness.

---

## 4. Shadow mode, cutover y rollback

### 4.1 Modos y feature flags

| Flag `[propuesto]` | Valores | Default | Alcance | Efecto |
|---|---|---|---|---|
| `ocr.engine` | `python` \| `shadow` \| `dotnet_canary` \| `dotnet` | `python` | Global / tenant / región | Motor que produce los artefactos visibles. |
| `ocr.shadow.sample_rate` | `0.0`–`1.0` | `0.0` | Global | Fracción de ejecuciones que se duplican en shadow. |
| `ocr.shadow.vlm_mode` | `replay` \| `live` \| `off` | `replay` | Global | Cómo obtiene respuestas VLM el shadow (replay evita doble costo). |
| `ocr.vlm.mode` | `live` \| `replay` \| `mock` | `live` | Global | Modo del cliente VLM en el motor activo. |
| `ocr.etl.engine` | `python` \| `shadow` \| `dotnet` | `python` | Global | Motor del ETL post-OCR. |
| `ocr.write.target` | `csv` \| `db` \| `both` | `csv` | Global | Destino de escritura; en shadow nunca escribe producción. |
| `ocr.canary.tenants` | lista de IDs | vacío | Global | Tenants/regiones en canary. |
| `ocr.kill_switch` | `false` \| `true` | `false` | Global | Fuerza `python` y detiene shadow/canary. |
| `ocr.vlm.budget_usd_per_day` | número | según operación | Global | Tope de gasto VLM; al excederse, `live` pasa a `replay` o falla. |
| `ocr.parity.max_blocking` | entero | `0` | Global | Número de diferencias bloqueantes toleradas antes de alertar. |

**Reglas de flags:**

- Evaluación en servidor; el cliente no puede forzar el motor.
- Cada ejecución registra el snapshot de flags en `summary.json`/audit para que el reporte de paridad sea reproducible.
- Los flags tienen dueño y fecha de revisión; los de canary se eliminan al completar el cutover.
- `ocr.kill_switch=true` tiene prioridad sobre cualquier otro flag y debe probarse en el runbook.

### 4.2 Shadow mode

```mermaid
flowchart LR
    PDF[PDF entrante] --> PY[Python primario<br/>escribe producción]
    PDF --> NET[.NET shadow<br/>sin escritura de producción]
    PY --> CASS[(Cassette VLM<br/>MinIO)]
    CASS --> NET
    PY --> OUT1[Artefactos primarios]
    NET --> OUT2[Artefactos shadow]
    OUT1 --> CMP[Comparador de paridad]
    OUT2 --> CMP
    CMP --> MET[(Métricas / Postgres)]
    CMP --> ALERT[Alerta si blocking > umbral]
    OUT1 --> PROD[CSV / DB / Excel / API]
```

**Diseño operativo:**

1. **Disparo:** el mismo lote/PDF se envía a Python y a .NET; el shadow usa un `run_id` propio y un bucket/prefijo propio (`shadow/`), con rol de solo lectura sobre producción.
2. **VLM sin doble costo:** por defecto el shadow consume el cassette grabado por Python (`ocr.shadow.vlm_mode=replay`). Si no hay cassette, se marca `vlm_cache_miss` y se decide entre omitir la comparación VLM o gastar presupuesto con tope; nunca se llama en silencio dos veces.
3. **Aislamiento de escritura:** el shadow no escribe en tablas de producción, CSV canónicos ni Excel final; solo escribe en su prefijo y en el reporte de paridad.
4. **Comparación asíncrona:** el comparador puede ejecutarse después de la ingesta; no bloquea la respuesta al usuario salvo que el flag exija sincronía.
5. **Muestreo:** `ocr.shadow.sample_rate` permite empezar con un subconjunto (p. ej. 5–10 %) y subir a 100 % antes del cutover.
6. **Observabilidad:** cada ejecución shadow emite `parity_run` con `pdf_sha256`, versiones, flags, `blocking_diffs`, `acceptable_diffs`, `latency_ratio`, `memory_ratio`, `vlm_cost_ratio`; se agregan por día y por tenant.

**Criterios de salida de shadow:**

| Criterio | Umbral |
|---|---|
| Cobertura | ≥ 100 PDFs o ≥ 10.000 filas comparadas (lo que ocurra primero), incluyendo `7. Pota.pdf` y una muestra de `Listas de asistencia.pdf`. |
| Bloqueantes | 0 en las últimas N ejecuciones (p. ej. 20) y 0 acumulados en la ventana. |
| Aceptables | Dentro del presupuesto acordado; sin tendencia creciente. |
| Contrato de datos | `data_contract.ok=true` en 100 % de las ejecuciones. |
| Rendimiento | p95 latencia ≤ 1.5× Python; memoria pico ≤ 1.5×; costo VLM ≤ 1.05×. |
| Rollback | Simulacro ejecutado con éxito (ver §4.4). |

### 4.3 Cutover

**Estrategia:** por etapa y por tenant, no "big bang".

| Etapa | Qué se corta | Precondición | Canary | Criterio de avance |
|---|---|---|---|---|
| 0. Render/preprocess | Render PDF + calidad óptica + phash | Golden image y paridad de dimensiones/ink/phash | 1 % de tenants/regiones | Sin bloqueantes; métricas de imagen estables. |
| 1. Layout/segment | Orientación, esquema, `row_boundaries`, `dni_col_span`, flags | Paridad de `row_boundaries`/`table_x0/x1`/`column_labels` | 5 % | Sin cambios de filas/recortes; `schema_fingerprint` exacto. |
| 2. VLM | Extracción de encabezado/fila | Paridad de payload/schema/prompt; replay ≥ 99.5 %; costo controlado | 10 % | Sin bloqueantes; errores HTTP equivalentes. |
| 3. Postproceso/confianza/dedup | DNI, celular, correo, firma, tiers, duplicados | Paridad de campos de identidad y `posibles_duplicados` | 25 % | Sin cambios de DNI/tier/duplicados. |
| 4. ETL 0–4 | HITL, cuarentena, actores/eventos/OSPA | Paridad CSV ETL y conservación | 50 % | Mismos conteos y cuarentena; sin filas perdidas. |
| 5. ETL 5–7 | Gold, MILP, ML, Excel, PostgreSQL | Paridad de dims/facts, objetivo MILP, ML, 13 hojas | 100 % | Sin bloqueantes; conservación `fact + quarantine == bronze`; Excel abre y coincide. |
| 6. API/DB | Escritura de producción | Contrato OpenAPI, RLS, idempotencia | 100 % | Sin 5xx; RLS verificada; rollback probado. |

**Reglas de canary:**

- Cada escalón requiere una ventana mínima (p. ej. 24 h o N ejecuciones) con cero bloqueantes y métricas dentro de umbral.
- El canary se define por tenant/región, no por usuario, para que un mismo tenant no vea dos motores en la misma operación.
- La asignación es determinista por hash de tenant para que la misma entidad permanezca en el mismo brazo.
- Si un tenant tiene datos mixtos (lotes antiguos en Python y nuevos en .NET), el linaje se registra por `run_id` y `engine_version`; no se mezclan artefactos sin esa marca.

### 4.4 Rollback

| Disparador | Acción inmediata | Verificación |
|---|---|---|
| Diferencia bloqueante en producción | `ocr.engine=python` o `ocr.kill_switch=true`; detener promoción; conservar artefactos y logs del run fallido. | El siguiente run usa Python; el reporte queda adjunto al incidente. |
| Violación de `data_contract` | Igual que arriba; no promover CSV/DB/Excel; reprocesar el lote con Python. | `data_contract.ok=true` en el reproceso. |
| Error 5xx/crash > umbral | Revertir flag; revisar logs; no reintentar en bucle. | Tasa de error vuelve al baseline. |
| Latencia/memoria/costo > umbral | Revertir flag; comparar benchmark; abrir ticket de rendimiento. | p95 y costo dentro de umbral. |
| Inconsistencia DB/RLS | Revertir flag; restaurar desde backup/snapshot; reconciliar con claves idempotentes. | Conteos y permisos verificados. |
| Excel corrupto/incompleto | Revertir flag; regenerar con Python; comparar celdas/hojas. | Libro abre y coincide con golden. |

**Requisitos de rollback:**

- El cambio de flag debe ser rápido (< 5 min) y no requerir despliegue.
- No se hacen migraciones destructivas durante el canary; los cambios de esquema son aditivos y compatibles hacia atrás hasta completar el cutover.
- Se conservan los binarios/entornos Python y los artefactos de referencia durante al menos dos ciclos de release.
- Las escrituras en DB usan claves de idempotencia (`run_id`, `pdf_sha256`) para que un reintento no duplique; el rollback de una promoción usa staging + promoción, no borrado in-place.
- Se prueba el rollback al menos una vez antes de cada cutover y se registra el tiempo real de recuperación.

---

## 5. Benchmarks y umbrales

### 5.1 Metodología

| Elemento | Regla |
|---|---|
| Herramienta | BenchmarkDotNet para micro/mesobenchmarks; harness de proceso para E2E. |
| Configuración | Release, mismo host, CPU governor fijo si es posible, sin contenedores de otros trabajos; reportar CPU/RAM/OS/runtime. |
| Calentamiento | Warmup suficiente para JIT y caché; medir en frío (sin caché) y en caliente (con caché) por separado. |
| Estadística | Reportar mediana, p95, desviación; no solo media. |
| Memoria | `[MemoryDiagnoser]` para asignaciones; para E2E, muestreo de RSS y `GC.GetTotalAllocatedBytes`. |
| Baseline Python | Medir con el mismo corpus y host; guardar `benchmarks/baseline.json` con versiones y hashes. |
| Regresión | Comparar contra baseline; un cambio > 10 % en p95 o > 20 % en memoria abre alerta; > 2× es bloqueante. |

### 5.2 Suites y métricas

| Suite | Qué mide | Métricas |
|---|---|---|
| Render | PDFtoImage 6.1.0 sobre páginas de 1, 73 y 352 páginas; frío/caliente. | ms/página, pico MB, asignaciones/página. |
| Preprocess | Calidad óptica, resolución, phash, duplicados. | ms/página, MB/página. |
| Layout/segment | `find_table`, `cut_rows`, `_ocr_header_layout`, `_detect_column_schema`. | ms/página, ms/fila, número de filas, bbox. |
| Tesseract | Encabezado (`psm 6`) y dígitos (`psm 7` + whitelist). | ms/llamada, palabras, confianza. |
| Fuzzy | `token_set_ratio`, `partial_ratio`, `Levenshtein` sobre pares golden. | ns/par, score. |
| VLM encode | WebP 85 y construcción de payload. | ms/imagen, bytes, SSIM. |
| Dedup/ML | TF-IDF + coseno; `LogisticRegression`; `roc_auc_score`. | ms/lote, MB, métricas de calidad. |
| MILP | Componentes ≤24 nodos; HiGHS/OR-Tools. | ms/instancia, objetivo, nodos, memoria. |
| ETL | Fases 0–4 y 5–7 sobre `salida_pdf24.csv`. | s/fase, MB, filas/s. |
| Excel | Generación de 13 hojas con ClosedXML/MiniExcel. | s/libro, tamaño, celdas. |
| E2E | Pipeline completo en `mock`/`replay`/`live`. | s/PDF, s/página, s/fila, pico MB, costo VLM. |

### 5.3 Fórmulas de latencia y costo

| Métrica | Fórmula | Nota |
|---|---|---|
| Latencia por página | `total_ms / pages` | Incluye render, layout, OCR, VLM y escritura; reportar por etapa. |
| Latencia por fila | `total_ms / rows_out` | Usar `rows_out` del `summary.json`; si es 0, reportar `N/A`. |
| Throughput | `pages / (total_s / 60)` | Páginas por minuto. |
| Memoria pico | `max RSS` del proceso; para .NET, `GC.GetTotalMemory` y contadores de asignación. | Medir antes/después de cada etapa para detectar fugas. |
| Llamadas VLM | `vlm_calls / pages`, `vlm_calls / rows` | Contar también reintentos y errores. |
| Costo VLM | `Σ(tokens_in * price_in + tokens_out * price_out) / pages` | Usar `usage` de la respuesta; versionar la tabla de precios. |
| Costo por 1.000 páginas | `cost_per_page * 1000` | Métrica de presupuesto. |
| Tasa de caché | `hits / (hits + misses)` | En reruns; si baja, el costo sube. |
| Tasa de reintento | `retries / requests` | Debe permanecer bajo; picos indican inestabilidad del proveedor. |

### 5.4 Umbrales

Los valores absolutos son **provisionales** hasta medir la línea base Python en el mismo host; los relativos son contractuales.

| Métrica | Advertencia | Bloqueante | Nota |
|---|---|---|---|
| Render ms/página (300 DPI) | > 1.2× Python | > 2.0× Python | Medir en frío y caliente; páginas grandes pueden requerir más. |
| Preprocess ms/página | > 1.3× | > 2.0× | Incluye CLAHE, resolución, phash. |
| Layout/segment ms/página | > 1.5× | > 2.5× | `find_table` + `cut_rows`; reportar por página. |
| Tesseract ms/llamada | > 1.2× | > 2.0× | Encabezado y dígitos por separado. |
| Fuzzy ns/par | > 1.5× | > 3.0× | Sobre pares golden. |
| VLM encode ms/imagen | > 1.2× | > 2.0× | WebP 85; comparar tamaño y SSIM. |
| Dedup/ML ms/lote | > 1.5× | > 2.5× | TF-IDF + coseno; reportar tamaño del lote. |
| MILP ms/instancia | > 1.5× | > 3.0× | Componentes ≤24 nodos; reportar objetivo y nodos. |
| ETL s/fase | > 1.5× | > 2.5× | Sobre `salida_pdf24.csv`; medir pico de memoria. |
| Excel s/libro | > 1.5× | > 2.5× | 13 hojas; comparar tamaño y apertura. |
| E2E mock s/página | > 1.5× | > 2.5× | Incluye render, layout, OCR, postproceso, dedup, escritura. |
| E2E replay s/página | > 1.5× | > 2.5× | Incluye lectura de cassette y VLM simulado. |
| E2E live s/página | > 1.5× | > 2.5× | Depende del proveedor; separar latencia de red. |
| Memoria pico | > 1.5× Python | > 2.0× Python | Medir RSS y heap gestionado; páginas grandes. |
| Asignaciones/página | > 1.5× | > 2.0× | `GC.GetTotalAllocatedBytes`; detectar fugas. |
| Costo VLM/página | > 1.05× Python | > 1.2× Python | Tokens de entrada/salida; incluir reintentos. |
| Costo VLM/1.000 páginas | > presupuesto diario | > 2× presupuesto | Presupuesto versionado; alerta al 80 %. |
| Tasa de caché | < 90 % en reruns | < 70 % | Si baja, revisar clave de caché y versiones. |
| Tasa de reintento | > 2 % | > 5 % | 429/5xx; backoff y límite de intentos. |

**Nota sobre páginas grandes:** `Listas de asistencia.pdf` tiene 352 páginas y 315 MB; el render y la memoria pueden dominar el benchmark. Medir por separado y no extrapolar linealmente desde páginas pequeñas.

### 5.5 Medición de costo VLM

1. **Fuente de tokens:** `usage` de la respuesta del proveedor (`prompt_tokens`, `completion_tokens`, total) y `model`/`provider`; si no viene, estimar por longitud de prompt/imagen y marcarlo como estimado.
2. **Tabla de precios versionada:** `pricing.json` con `model`, `input_usd_per_1m`, `output_usd_per_1m`, `effective_from`; el reporte incluye la versión usada.
3. **Costo por página/fila:** `Σ(tokens_in * price_in + tokens_out * price_out) / pages` y `/ rows_out`.
4. **Reintentos:** cada reintento cuenta como llamada y costo; separar `first_attempt` de `retry`.
5. **Shadow:** en `replay` el costo debe ser 0 (sin llamada externa); si hay `cache_miss`, se reporta y se decide si se permite `live` con tope.
6. **Presupuesto:** `ocr.vlm.budget_usd_per_day`; al 80 % alerta, al 100 % bloquea `live` o exige aprobación; nunca se excede en silencio.
7. **Costo por 1.000 páginas:** métrica de comparación entre motores; incluir también costo de embeddings si `dedup` usa el endpoint remoto.

---

## 6. Plan de migración por fases

```mermaid
flowchart LR
    P0[Fase 0<br/>Base y harness] --> P1[Fase 1<br/>Núcleo determinista]
    P1 --> P2[Fase 2<br/>VLM + replay]
    P1 --> P3[Fase 3<br/>ETL 0–4]
    P2 --> P4[Fase 4<br/>ETL 5–7 + MILP/ML/Excel]
    P3 --> P4
    P4 --> P5[Fase 5<br/>Shadow]
    P5 --> P6[Fase 6<br/>Canary y cutover]
    P6 --> P7[Fase 7<br/>Retiro de Python]
```

| Fase | Duración indicativa | Entregables | Criterios de aceptación | Dependencias |
|---|---|---|---|---|
| **0. Preparación y línea base** | 1–2 semanas | SDK .NET 10 instalado (`extra/dotnet-sdk-10.0`); solución `[propuesto]`; `Directory.Packages.props` con versiones fijadas; entorno Python reproducible (lock); manifiesto de fixtures; harness diferencial mínimo; baseline de `7. Pota.pdf` en `mock`; CI que ejecuta unitarias Python y comparador. | `dotnet test` corre en CI; el harness produce reporte para `7. Pota.pdf`; hashes de baseline registrados; no se tocó código de aplicación. | — |
| **1. Núcleo determinista** | 2–3 semanas | Port de `preprocess`, `robust_layout`, `segment`, `schema`, `event_partition`, `postprocess`, `confidence`, `dedup`, `pipeline` en modo `mock`; 193 tests portados; golden image sintético; paridad `mock` sobre `7. Pota.pdf`. | 193/193 tests .NET pasan; `blocking_diffs=0`; `field_exact_rate ≥ 99.9 %`; `data_contract.ok=true`; golden de imagen dentro de tolerancia; `summary.status` y `events` equivalentes. | Fase 0. |
| **2. Cliente VLM y replay** | 2 semanas | Cliente VLM .NET; prompts/schemas con hash; WebP 85; logprobs; reintento con reasoning; WireMock.Net; grabador/lector de cassettes; paridad `replay` sobre `7. Pota.pdf`. | Payload/schema/prompt exactos; `mime` exacto; imagen SSIM ≥ 0.99; `replay` con `blocking_diffs=0` y `field_exact_rate ≥ 99.5 %`; escenarios de error HTTP y parseo cubiertos. | Fase 1. |
| **3. ETL 0–4** | 2–3 semanas | Port de `phase0_1_silver_base`, `phase2_build_hitl_eventos`, `phase3_build_hitl_actores`, `phase4_build_hitl_ospas`; CSV ETL; Testcontainers PostgreSQL/MinIO; idempotencia y RLS. | CSVs ETL equivalentes campo a campo; `fact + quarantine == bronze`; dos ejecuciones con misma clave no duplican; RLS verificada; contenedores limpios. | Fase 1. |
| **4. ETL 5–7, MILP, ML, Excel** | 3–4 semanas | Port de `run_champion_pipeline`, `run_gold_fases_5_a_7`; MILP (HiGHS/OR-Tools); ML (ONNX/TF-IDF); Excel 13 hojas; correlación PostgreSQL. | `dim_*`/`fact_*`/`quarantine_*` equivalentes; objetivo MILP ≤1e-6 relativo; partición golden exacta; ML coseno/probabilidad/AUC dentro de tolerancia; XLSX con mismas hojas/valores/fórmulas/estilos; conservación verificada. | Fase 3. |
| **5. Shadow** | 2–4 semanas | Despliegue shadow con flags; comparación asíncrona; métricas; presupuesto VLM; simulacro de rollback. | Cobertura ≥100 PDFs o ≥10.000 filas; `blocking_diffs=0`; p95 latencia ≤1.5×; memoria ≤1.5×; costo VLM ≤1.05×; rollback probado. | Fase 2 y 4. |
| **6. Canary y cutover** | 2–3 semanas | Canary por tenant/región; promoción escalonada; reconciliación; checklist de cutover; aprobación. | Cero bloqueantes en cada escalón; errores ≤ baseline; métricas de negocio estables; rollback disponible; aprobación formal. | Fase 5. |
| **7. Retiro de Python** | 1 semana | Archivo/etiquetado del pipeline Python; eliminación de flags temporales; actualización de runbooks; postmortem. | Sin tráfico Python; artefactos retenidos; documentación actualizada; flags de canary retirados; aprobación. | Fase 6. |

**Dependencias críticas:**

- La Fase 2 (VLM) puede ejecutarse en paralelo con la Fase 3 (ETL 0–4) si el equipo separa ambos frentes; la Fase 4 depende de ambas.
- La Fase 5 (shadow) no debe empezar hasta que `mock` y `replay` tengan `blocking_diffs=0` en el corpus acordado.
- La Fase 6 no debe empezar hasta que el simulacro de rollback y el presupuesto VLM estén aprobados.

---

## 7. Registro de riesgos y preguntas abiertas

### 7.1 Riesgos

| ID | Riesgo | Prob. | Impacto | Mitigación | Disparador / métrica | Dueño |
|---|---|---|---|---|---|---|
| R-01 | PDFium vs PyMuPDF cambia píxeles y altera `row_boundaries`/filas. | Media | Alto | Comparar dimensiones, SSIM/MAE, `ink_ratio`, `phash` y filas aguas abajo; fijar DPI y normalización BGR; no asumir equivalencia. | SSIM < 0.98 o filas distintas. | OCR |
| R-02 | OpenCV 5.1.0 vs OpenCvSharp4 4.14.0.20261127 difiere en máscaras, umbrales y redondeos. | Alta | Alto | Exportar máscaras intermedias; fijar parámetros explícitos; probar `test_p2_preprocess`/`test_r3_*` con imágenes reales; si es bloqueante, alinear baseline o portar operaciones. | `row_boundaries` > ±2 px, `ink_ratio` > 0.002, flags distintos. | OCR |
| R-03 | TesseractOCR 5.5.11 no reproduce el CLI 5.5.5 (`psm`, `lang`, `tessdata`, `oem`, whitelist). | Alta | Alto | Comparar TSV campo a campo; fijar `tessdata` y parámetros; probar concurrencia; si no alcanza, invocar CLI desde .NET o documentar divergencia. | Texto distinto para `conf ≥ 60`; bbox > ±2 px; conf > ±5; etiquetas/número de palabras distintos. | OCR |
| R-04 | FuzzySharp/F23/Fastenshtein no reproducen `rapidfuzz` en los umbrales 72/80/84/0.80/0.85. | Alta | Alto | Corpus de pares golden; comparar decisión en cada umbral; portar `token_set_ratio`/`partial_ratio` o fijar `PreprocessMode`; no mezclar librerías. | Cualquier flip de decisión en pares golden. | OCR |
| R-05 | VLM no determinista o cambio de modelo/proveedor altera extracciones. | Media | Alto | `replay` para puertas; `live` con tolerancias estadísticas; fijar modelo/proveedor; registrar `model`/`provider`; presupuesto y alertas. | Identidad < 99.5 %, nombres < 98 %, tiers < 99 % en live. | OCR |
| R-06 | Shadow duplica costo VLM. | Media | Medio | `ocr.shadow.vlm_mode=replay` por defecto; cassette obligatorio; `cache_miss` visible; presupuesto diario; nunca llamar dos veces en silencio. | `vlm_calls` > esperado; costo > 1.05×. | Plataforma |
| R-07 | PII en fixtures, cassettes, logs o reportes. | Media | Crítico | Sanitizar; no guardar base64 ni texto crudo en Git; control de acceso a MinIO; retención; revisión de logs; pruebas con datos sintéticos. | Hallazgo en escaneo de secretos/PII. | Seguridad |
| R-08 | MILP con múltiples óptimos produce particiones distintas. | Media | Medio | Comparar objetivo y número de clústeres; canonicalizar partición; fijar `mip_rel_gap`/presolve/threads/seed; si se usa OR-Tools, documentar desempate. | Objetivo > 1e-6 o partición distinta en golden. | ETL |
| R-09 | ONNX/ML difiere de sklearn en vectorización, IDF, coseno, probabilidad o AUC. | Media | Medio | Exportar vocabulario/IDF/coeficientes; comparar con tolerancias; fijar versión de sklearn; registrar `model_sha256`; probar ambos backends de embeddings. | Coseno > 1e-6; probabilidad > 1e-5; AUC > 1e-6; decisiones de dedup distintas. | ML |
| R-10 | ClosedXML/MiniExcel no reproduce estilos, fórmulas, gráficos o formatos de openpyxl. | Media | Medio | Leer el XLSX con openpyxl como oráculo; comparar hojas/orden/valores/fórmulas/estilos; usar MiniExcel solo para datos planos y documentar pérdida de estilo. | Hoja faltante, fórmula distinta, estilo normalizado distinto, gráfico/rango distinto. | Excel |
| R-11 | Falta de SDK .NET en el entorno local/CI. | Alta | Medio | Instalar `extra/dotnet-sdk-10.0`; verificar `dotnet --info`; fijar SDK en CI; documentar versión. | `dotnet` no encontrado o versión distinta. | Plataforma |
| R-12 | Testcontainers no funciona con Podman o puertos fijos. | Media | Medio | Usar puertos dinámicos; probar Docker y Podman; documentar socket; CI con Docker; no asumir `localhost:5432`. | Fallo de arranque o colisión de puertos. | Plataforma |
| R-13 | Fixtures/referencias quedan obsoletos. | Media | Medio | `pdf_sha256` y hashes de golden en manifiesto; regeneración solo por PR; `approved_diffs` con expiración; CI falla si el hash no coincide. | Hash distinto o allowlist vencida. | Calidad |
| R-14 | Regresión de rendimiento/memoria. | Media | Medio | Baseline por release; BenchmarkDotNet; umbrales relativos; alerta >1.2×; bloqueo >2×; medir páginas grandes por separado. | p95 > 1.5×; memoria > 1.5×; costo > 1.05×. | Rendimiento |
| R-15 | Rollback deja datos inconsistentes. | Baja | Crítico | Flags rápidos; staging + promoción; claves de idempotencia; backups; no migraciones destructivas; simulacro obligatorio. | Rollback > 5 min o datos duplicados/perdidos. | Plataforma |
| R-16 | Paquete prerelease o licencia de solver. | Media | Medio | `MiniExcel 2.0.2-preview.2` no crítico; evaluar licencia de HiGHS/OR-Tools antes de distribución; registrar decisión. | Uso de paquete preview en ruta crítica o restricción legal. | Arquitectura |
| R-17 | Extensiones PostgreSQL/versión de imagen distintas. | Media | Medio | Fijar imagen `avisa/postgres:16` y extensiones; probar migraciones en Testcontainers; no asumir `pgvector`/PostGIS disponibles. | Error de extensión o migración. | Datos |
| R-18 | Contrato OpenAPI/API diverge de la SPA. | Media | Medio | Snapshot OpenAPI con Verify; pruebas de contrato contra `CONTRATO_API_SPA.md`; no introducir segunda grafía. | Ruta/campo distinto o respuesta fuera de esquema. | API |

### 7.2 Preguntas abiertas

| ID | Pregunta | Impacto | Propuesta por defecto | Dueño / fecha |
|---|---|---|---|---|
| Q-01 | ¿La paridad VLM debe ser exacta o semántica? ¿Qué modelo/proveedor es autoritativo y cuál es el fallback? | Define el diseño de cassettes y las tolerancias live. | Paridad exacta en `replay`; semántica con umbrales en `live`; modelo/proveedor fijado por configuración y registrado por ejecución. | OCR / Arquitectura |
| Q-02 | ¿Se permite usar cassettes grabados en producción/shadow? ¿Cómo se sanitizan y retienen? | Afecta costo, PII y reproducibilidad. | Sí, con cassette por `pdf_sha256`; imágenes en MinIO con acceso restringido; nunca base64 en Git. | Seguridad / Plataforma |
| Q-03 | ¿Cuál es el renderer autoritativo: PyMuPDF o PDFium? ¿Se alinea la línea base Python a PDFium? | Determina si las diferencias de render son bloqueantes o aceptables. | Comparar ambos; si PDFium vs PyMuPDF cambia filas, bloquear; si solo píxeles, aceptar con SSIM. | OCR |
| Q-04 | ¿Se acepta OpenCV 4.14 vs 5.1 o se fija la línea base Python a 4.x? | Afecta umbrales de segmentación y phash. | Medir primero; si hay flips de filas/flags, alinear versión o portar operaciones críticas. | OCR |
| Q-05 | ¿Qué librería fuzzy es autoritativa y se exige paridad numérica o solo de decisión? | Define tests y port. | Paridad de decisión en umbrales; paridad numérica solo si se porta `rapidfuzz` exactamente. | OCR |
| Q-06 | ¿HiGHS.Native o Google.OrTools? ¿Qué política de desempate se acepta? | Afecta particiones y reproducibilidad. | HiGHS.Native para calcar SciPy; OR-Tools solo con validación de objetivo/partición y desempate documentado. | ETL |
| Q-07 | ¿ONNX o reimplementación de TF-IDF? ¿Se permite ML.NET? | Afecta dependencias y precisión numérica. | ONNX Runtime 1.32.0 con pipeline exportado; ML.NET solo si se verifica versión y se aprueba. | ML |
| Q-08 | ¿ClosedXML o MiniExcel? ¿Se requieren estilos/gráficos o solo datos? | Define alcance de la paridad Excel. | ClosedXML para libro con estilo; MiniExcel para datos masivos con pérdida de estilo documentada. | Excel |
| Q-09 | ¿Qué endpoints y auth tendrá la API OpenAPI? ¿Se expone descarga de artefactos? | Define pruebas de contrato y seguridad. | API mínima de job/status/resultados/descarga; auth por rol; sin rutas no documentadas. | API |
| Q-10 | ¿Dónde viven los fixtures grandes: Git LFS o MinIO? ¿Cuál es la política de PII? | Afecta CI, clonado y cumplimiento. | Referencias por ruta+hash en Git; binarios en MinIO; datos sintéticos en tests; PII fuera de logs. | Calidad / Seguridad |
| Q-11 | ¿Docker o Podman en CI/local? ¿Cómo se configura Testcontainers? | Afecta reproducibilidad local. | Docker en CI; Podman documentado y probado por release; puertos dinámicos. | Plataforma |
| Q-12 | ¿Quién aprueba el cutover y cuál es el SLA/presupuesto? | Define criterios de salida y rollback. | Aprobación conjunta OCR/Operaciones; SLA y presupuesto versionados; rollback < 5 min. | Dirección |
| Q-13 | ¿Qué versión exacta de Python se fija para reproducir `salida*.csv`? | Afecta comparabilidad de la línea base. | Fijar versión y dependencias en el manifiesto; regenerar baseline si cambia. | Calidad |
| Q-14 | ¿`salida_pdf24.csv` es la única entrada canónica del ETL o hay otros lotes? | Define el corpus de paridad. | `salida_pdf24.csv` como Bronze canónico; otros lotes se registran con su propio manifiesto. | ETL |
| Q-15 | ¿Se exige paridad píxel a píxel o estructural/semántica? | Define tolerancias de imagen y render. | Estructural/semántica con SSIM/MAE; píxel exacto solo si se fija el renderer y se acepta costo. | OCR |

---

## 8. Anexos

### 8.1 Estructura propuesta `[propuesto]`

```text
tests/
├── Avisa.Ocr.UnitTests/          # 193 tests portados + unitarias ETL
├── Avisa.Ocr.GoldenTests/        # render, layout, segment, TSV, phash, Excel
├── Avisa.Ocr.IntegrationTests/   # Testcontainers Postgres/MinIO, WireMock.Net
├── Avisa.Ocr.ContractTests/      # OpenAPI + CSV/audit/events/summary/XLSX
├── Avisa.Ocr.PropertyTests/      # invariantes con generadores deterministas
├── Avisa.Ocr.ParityTests/        # orquestación Python↔.NET y reporte
├── Avisa.Ocr.Benchmarks/         # BenchmarkDotNet
└── fixtures/
    └── ocr/
        ├── manifest.json
        ├── pdf/                  # PDFs pequeños o referencias por hash
        ├── golden/               # snapshots CSV/JSON/TSV/PNG/WebP/XLSX
        └── cassettes/            # respuestas VLM grabadas (sin PII)
```

### 8.2 Checklist de paridad por release

- [ ] `dotnet --info` muestra SDK 10.0.x y runtime 10.0.14.
- [ ] `manifest.json` válido; `pdf_sha256` coincide con el archivo real.
- [ ] `blocking_diffs = 0` en `mock` y `replay` para el corpus acordado.
- [ ] `data_contract.ok = true` en todas las ejecuciones.
- [ ] `summary.status` y `events.jsonl` cumplen el contrato de `RunLogger` (≥1 `page_result`/página, `run_end`).
- [ ] Golden de imagen dentro de tolerancias (dimensiones, SSIM, ink ratio, TSV, phash).
- [ ] MILP: objetivo y partición dentro de tolerancia; ML: coseno/probabilidad/AUC dentro de tolerancia.
- [ ] Excel: hojas, valores, fórmulas y estilos equivalentes.
- [ ] Benchmarks: p95 latencia/memoria/costo dentro de umbrales.
- [ ] Allowlist `approved_diffs` sin entradas vencidas.
- [ ] Rollback probado y documentado.

### 8.3 Referencias verificadas en el repo

| Tema | Archivo |
|---|---|
| Pipeline OCR | `scripts/ocr/src/pipeline.py`, `preprocess.py`, `robust_layout.py`, `segment.py`, `vlm_client.py`, `event_partition.py`, `postprocess.py`, `confidence.py`, `dedup.py`, `schema.py`, `cache.py`, `runlog.py` |
| Pruebas Python | `scripts/ocr/tests/test_*.py` (11 archivos, 193 tests) |
| ETL | `pipeline_integrado_avisa.py` |
| Salidas de referencia | `scripts/ocr/salida.csv`, `salida.audit.json`, `salida_pdf24.csv`, `salida_pdf24.audit.json` |
| Entorno de contenedores | `compose.yaml` (PostgreSQL 16 con pgvector/PostGIS) |
| Contrato API existente | `docs/07_frontend/angular/CONTRATO_API_SPA.md` |
| Destino .NET | `docs/06_operacion/DESPLIEGUE_VERCEL_NEON.md` §8 |

---

## 9. Resumen de decisiones clave

1. **Paridad por contrato, no por ojo:** el harness compara CSV, `audit.json`, `events.jsonl`, `results.jsonl`, `summary.json` y XLSX campo a campo, con claves estables y tolerancias explícitas; los campos volátiles se excluyen antes de comparar.
2. **Tres modos:** `mock` para etapas deterministas, `replay` con cassettes VLM para paridad reproducible y `live` solo para nightly/canary con tolerancias estadísticas.
3. **Puertas de paridad:** `blocking_diffs = 0`; `data_contract.ok = true`; `field_exact_rate ≥ 99.9 %` en mock y ≥ 99.5 % en replay; `summary.status` y `events` cumplen el contrato de `RunLogger`.
4. **Riesgos de módulo con medición explícita:** renderer (SSIM/MAE/ink/phash), OpenCV (máscaras/IoU/row boundaries), Tesseract (TSV/confianza), fuzzy (decisión en umbrales), VLM (payload/schema/SSIM/costo), MILP (objetivo/partición), ML (coseno/probabilidad/AUC), Excel (hojas/valores/fórmulas/estilos).
5. **Shadow sin doble costo:** por defecto consume cassettes VLM; `cache_miss` visible; presupuesto diario; nunca se llama dos veces en silencio.
6. **Cutover por etapa y por tenant:** canary escalonado con ventana mínima; rollback por flag en < 5 min; sin migraciones destructivas; staging + promoción para DB.
7. **Versiones fijadas:** .NET 10.0.14 + SDK `extra/dotnet-sdk-10.0`; PDFtoImage 6.1.0; OpenCvSharp4 4.14.0.20261127; TesseractOCR 5.5.11; HiGHS.Native 1.16.1; OR-Tools 9.15.6755; ONNX Runtime 1.32.0; ClosedXML 0.105.1; MiniExcel 2.0.2-preview.2 (prerelease, no crítico).
8. **Pendientes abiertos:** modelo/proveedor VLM, renderer autoritativo, versión Python exacta, librería fuzzy, solver MILP, ONNX vs TF-IDF, alcance Excel y política de fixtures/PII; cada uno tiene propuesta por defecto y dueño en §7.2.
