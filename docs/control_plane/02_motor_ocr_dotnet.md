# 02 — Motor OCR .NET (stages 0–3): diseño de porte y rediseño

> Documento de diseño. No modifica código de aplicación.
> Fuente de verdad del comportamiento actual: `scripts/ocr/src/*.py` y sus pruebas en `scripts/ocr/tests/`.
> Entorno objetivo: Arch Linux, .NET runtime **10.0.14** (instalar SDK con `extra/dotnet-sdk-10.0`), NuGet accesible.

## 0. Contexto verificado y principios de diseño

### 0.1 Entorno y versiones verificadas

| Componente | Versión verificada | Licencia / observación |
|---|---|---|
| .NET runtime / SDK | runtime **10.0.14**; SDK `extra/dotnet-sdk-10.0` | `net10.0` como TFM |
| PDFtoImage | **6.1.0** | MIT, `net10.0`, PDFium + SkiaSharp; render PDF→imagen |
| MuPDF.NET | **4.3.0** | Artifex, **no MIT**; solo si se exige paridad exacta con PyMuPDF |
| OpenCvSharp4 | **4.14.0.20261127** | Apache-2.0; trae OpenCV 4.x nativo; **no mezclar** con OpenCV 5.1.0 del sistema |
| OpenCV Python / sistema | **5.1.0** | Verificado con `cv2.__version__` en Python 3.14.10 |
| TesseractOCR | **5.5.11** | Apache-2.0; envuelve Tesseract 5.5.5 + Leptonica 1.87; datos de idioma aparte |
| Tesseract sistema | **5.5.5** | Leptonica 1.87.0; `/usr/share/tessdata` con `eng`, `spa`, `osd`, `lat`, `por`, `fra` |
| FuzzySharp | **2.0.2** | MIT; API tipo fuzzywuzzy (`Ratio`, `PartialRatio`, `TokenSortRatio`, `TokenSetRatio`, `WeightedRatio`, `Process`) |
| F23.StringSimilarity | **7.0.1** | MIT; Damerau/Jaccard/JaroWinkler/Levenshtein/LCS/NGram/QGram/RatcliffObershelp/SorensenDice/WeightedLevenshtein/Sift4 |
| Fastenshtein | **1.1.1** | MIT; Levenshtein rápido |
| Lucene.Net | **4.8.0-beta00018** | Apache-2.0; búsqueda fuzzy/Levenshtein automata |
| JsonSchema.Net | **9.7.3** | Código MIT, binario OSMFEULA con maintenance fee si ingresos ≥ US$10k |
| OpenAI .NET | **2.15.0** | MIT |
| Microsoft.Extensions.AI | **11.1.0** | MIT |
| Imagen/WebP | SkiaSharp (MIT) o SixLabors.ImageSharp (split license, revisar) | Fijar versión al incorporar; no se asume versión |
| Resiliencia HTTP | HttpClient + Microsoft.Extensions.Http.Resilience / Polly | Fijar versión al incorporar |
| Cache/hash | `System.IO.Hashing.XxHash128`, `SHA256.HashData`, `System.Text.Json` source-gen | Framework/paquetes .NET a fijar por `Directory.Packages.props` |

Verificado además en el intérprete Python consultado: **Python 3.14.10**, **numpy 2.5.5**, **rapidfuzz 3.14.7**, **scikit-learn 1.10.0**, **pydantic 2.14.4**, **Tesseract 5.5.5 / Leptonica 1.87.0**. En ese intérprete `pymupdf`, `pypdfium2` y `openai` no eran importables; el harness de dorados debe fijar un entorno reproducible y registrar explícitamente el renderer PDF y si dedup usó embeddings remotos o el fallback local.

### 0.2 Contrato observable que no se rompe

- CSV con las 29 columnas exactas de `CSV_FIELDS` (`scripts/ocr/src/pipeline.py:84-91`), en ese orden:

```text
row_id, page, event_id, fecha_evento, lugar_evento, tema_evento, numero_fila,
apellido_paterno, apellido_materno, nombres, texto_crudo, dni_final, dni_status,
tipo_doc, cargo, organizacion_ospa, institucion, ubicacion, correo, celular_final,
tiene_firma, dni_copiado_a_celular, observacion_visual, estado_confianza,
dni_score, name_score, posibles_duplicados, advertencias
```

- `row_id = "p{page:02d}_r{row_index:02d}"`.
- `audit.json` con `table_type_runs`, `events`, `quality_metrics`, `data_contract`, y además `blank_pages`, `unresolved_pages`, `no_table_pages`, `partial_pages`, `rotation_applied`, `schemas_detected`, `correlative_anomalies`, `preprocess`, `cache`, `warnings` (`pipeline.py:1283-1332`).
- Contrato de datos (`pipeline.py:503-522`, `1243-1257`): `total_filas_detectadas == filas_exportadas + filas_vacias_omitidas + filas_descartadas_auditadas`, con `filas_descartadas_auditadas = filas_cabecera_descartadas + fragmentos_fusionados`; `status = "OK"` o `"DATA_CONTRACT_VIOLATION"`.
- Run log: `<log_root>/<run_id>/` con `run.log`, `events.jsonl`, `results.jsonl`, `summary.json`, y `latest_run.txt` (`runlog.py:1-15`).

### 0.3 Principios

1. **Paridad observable primero**: algoritmos, umbrales, prompts, esquemas, orden de filas, cadenas de advertencia y contrato CSV/audit se portan 1:1; la implementación interna puede repensarse cuando las pruebas de paridad lo validen.
2. **Aislar las decisiones de runtime**: renderer PDF, binding OpenCV, motor Tesseract, encoder de imagen y transporte VLM se encapsulan detrás de interfaces para poder cambiarlos sin tocar los stages.
3. **Memoria nativa explícita**: todo `Mat`/`Pix`/`Engine` debe tener dueño y liberarse; no se permite depender de finalizers para el ciclo de vida.
4. **Determinismo**: orden de salida, orden de duplicados, redondeo y formateo de números deben replicar Python; las llamadas VLM se aíslan con caché/replay para pruebas.

---

## 1. Estructura de proyectos, clases y contratos internos

### 1.1 Solución y proyectos

```text
src/
  Avisa.Ocr.Contracts/      DTOs, enums, opciones, contratos CSV/audit, constantes de dominio
  Avisa.Ocr.Imaging/        Stage 0: PDF→imagen, calidad óptica, resolución, pHash, duplicados
  Avisa.Ocr.Layout/         Stage 1: orientación, detector de tabla, esquema, segmentación de filas
  Avisa.Ocr.Ocr/            Adaptador TesseractOCR: EnginePool, Engine TSV, parser TSV, dígitos
  Avisa.Ocr.Vlm/            Cliente VLM, payload OpenRouter/OpenAI, schemas estrictos, logprobs, caché
  Avisa.Ocr.Postprocess/    DNI/celular/RENIEC, entidades, léxico, confianza, eventos, dedup
  Avisa.Ocr.Pipeline/       Orquestador, caché content-addressed, runlog, CSV/audit, contrato de datos
  Avisa.Ocr.Cli/            Entrada CLI (flags equivalentes a pipeline.py:1384-1419)
tests/
  Avisa.Ocr.Unit.Tests/     Porte de tests/unitarios y de contrato
  Avisa.Ocr.Parity.Tests/   Dorados, replay VLM, comparación CSV/audit, estrés de memoria
```

Referencias de paquetes por proyecto (versiones verificadas de §0.1):

| Proyecto | Paquetes |
|---|---|
| `Avisa.Ocr.Imaging` | `PDFtoImage 6.1.0`, `OpenCvSharp4 4.14.0.20261127`, `SkiaSharp` (fijar versión; alternativa `MuPDF.NET 4.3.0` solo si se aprueba licencia) |
| `Avisa.Ocr.Layout` | `OpenCvSharp4`, `TesseractOCR 5.5.11`, `FuzzySharp 2.0.2`, `F23.StringSimilarity 7.0.1` o compatibilidad propia de rapidfuzz |
| `Avisa.Ocr.Ocr` | `TesseractOCR 5.5.11` |
| `Avisa.Ocr.Vlm` | `OpenAI 2.15.0` (opcional/alternativo), `Microsoft.Extensions.Http.Resilience`/Polly (fijar), `System.Text.Json`, `SkiaSharp` o `OpenCvSharp4` para WebP |
| `Avisa.Ocr.Postprocess` | `FuzzySharp`, `F23.StringSimilarity`, `Fastenshtein 1.1.1`, `OpenAI 2.15.0` opcional para embeddings; `Lucene.Net 4.8.0-beta00018` solo si se justifica |
| `Avisa.Ocr.Pipeline` | `System.Text.Json` source-gen, `Microsoft.Extensions.*` (fijar), opcional `Npgsql` para COPY downstream |
| Tests | Framework de pruebas .NET a fijar (xUnit/NUnit/MSTest), sin imponer versión hasta crear los proyectos |

Gestión central de versiones con `Directory.Packages.props` y lock file por proyecto; evitar que un paquete transitivo cambie OpenCV nativo o Tesseract.

### 1.2 Mapa Python → .NET

| Módulo Python | Responsabilidad actual | Clases .NET |
|---|---|---|
| `preprocess.py` | `pdf_to_raw_images`, orientación por ancla/ranking CV, `deskew`, blank gate, calidad óptica/CLAHE, resolución, pHash, duplicados | `PdfPageRenderer`, `OrientationRanker`, `SkewCorrector`, `OpticalQualityAnalyzer`, `PageResolutionValidator`, `PerceptualHasher`, `DuplicatePageDetector`, `PreprocessService` |
| `robust_layout.py` | cascada de orientación por página, vector de esquema difuso, `TableTypeRun`, caché de layout | `OrientationCascade`, `PageResolutionResolver`, `SchemaKeywordMatcher`, `SchemaVector`, `TableTypeRunGrouper`, `LayoutCacheService` |
| `segment.py` | `find_table`, banda de encabezado, schema de columnas, `cut_rows`, Set-of-Mark, DNI crop, arrastre/firma | `TableDetector`, `HeaderBandLocator`, `ColumnSchemaDetector`, `RowSegmenter`, `DniColumnLocator`, `RowCropFactory`, `RowArtifactBuilder` |
| `vlm_client.py` | configuración, endpoints, payload, HTTP/openrouter, imagen WebP, logprobs, retry, preflight | `VlmOptions`, `EndpointConfig`, `VlmPayloadBuilder`, `VlmHttpTransport`, `ImageEncoder`, `LogprobConfidenceExtractor`, `VlmStructuredClient`, `VlmPreflight` |
| `schema.py` | modelos Pydantic, prompts, schema estricto, leakage de prompt | DTOs en `Contracts`; `PromptCatalog`, `StrictJsonSchemaEmitter`, `PromptLeakageGuard` |
| `event_partition.py` | partición de eventos, consolidación entre runs, fanout, anomalías de correlativos | `EventPartitionService`, `EventConsolidator`, `InferenceFanoutCalculator`, `CorrelativeAnomalyDetector` |
| `postprocess.py` | fechas, DNI/celular/RENIEC, OCR secundario, léxico, entidades, firma, filtros | `HeaderMetadataSalvager`, `SpanishDateParser`, `DniTriage`, `DniCelularCrossChecker`, `ReniecCheckDigit`, `SecondaryDniVerifier`, `SurnameLexicon`, `EmailNormalizer`, `EntityClassifier`, `SignatureConsistencyChecker`, `RowFilter` |
| `confidence.py` | scores y tiers `VERIFICADO` / `REVISION_SUGERIDA` / `ALERTA_CRITICA` | `ConfidenceScorer`, `ConfidenceResult`, `ConfidenceTier` |
| `dedup.py` | normalización de nombre, similitud DNI con comodín, embeddings, duplicados, fusión de filas partidas | `NameNormalizer`, `DniWildcardSimilarity`, `TextEmbedder`, `DuplicateDetector`, `SplitRowMerger` |
| `cache.py` | caché content-addressed atómica por stage | `ContentAddressedCache`, `FingerprintBuilder`, `ImageHasher` |
| `runlog.py` | eventos JSONL, resultados, resumen, log humano | `RunLogger`, `RunLogEventSink`, `RunSummaryWriter` |
| `pipeline.py` | orquestación de stages, SBOM de contrato, CSV/audit | `OcrPipeline`, `StageContext`, `RowExtractionOrchestrator`, `ArrastreSecondPass`, `CsvWriter`, `AuditWriter`, `OutputContractValidator` |

### 1.3 Contratos e interfaces internas

```csharp
namespace Avisa.Ocr.Contracts;

public interface IOcrPipeline
{
    Task<RunSummary> RunAsync(OcrRunRequest request, CancellationToken ct);
}

public interface IPdfPageRenderer
{
    IAsyncEnumerable<RenderedPage> RenderAsync(string pdfPath, int dpi, CancellationToken ct);
}

public interface ITesseractOcr
{
    Task<OcrTsvResult> RecognizeTsvAsync(IImageInput image, OcrRequest request, CancellationToken ct);
    Task<string> RecognizeTextAsync(IImageInput image, OcrRequest request, CancellationToken ct);
}

public interface IVlmStructuredClient
{
    Task<VlmResult<T>> ExtractAsync<T>(VlmRequest request, CancellationToken ct) where T : class;
}

public interface IContentAddressedCache
{
    ValueTask<T?> GetAsync<T>(string stage, string key, CancellationToken ct);
    ValueTask PutAsync<T>(string stage, string key, T payload, CancellationToken ct);
}

public interface IFuzzyScorer
{
    double Ratio(string a, string b);
    double PartialRatio(string a, string b);
    double TokenSetRatio(string a, string b);
    int LevenshteinDistance(string a, string b);
}

public interface ISecondaryDigitRecognizer
{
    Task<IReadOnlyList<string>> ReadDigitsAsync(OwnedMat cropBgr, CancellationToken ct);
}
```

DTOs principales y mapeo 1:1 con el código actual:

| DTO .NET | Campos / semántica | Referencia Python |
|---|---|---|
| `PageImage` | `PageNum`, `Image` (Mat BGR propio o `OwnedMat`), `RotationApplied`, `AnchorScore`, `IsBlank`, `InkRatio` | `preprocess.py:66-72` |
| `PageResolution` | `PageNum`, `Rotation`, `Image`, `AnchorScore`, `HasTable`, `IsBlank`, `Status`, `TriedRotations`, `Layout?`, `SkewDeg`, `SchemaVector?`, `HeaderOcrText`; propiedad `Usable` con la misma condición de `PageResolution.usable` | `robust_layout.py:87-108` |
| `TableLayout` | `HeaderY0`, `HeaderY1`, `RowBoundaries`, `TableX0`, `TableX1`, `ColumnCount`, `SchemaFingerprint`, `ColumnXs`, `ColumnLabels`, `HeaderText`, `HeaderWords`, `DniColSpan?`, `IsPartial` | `segment.py:49-62` |
| `RowCrop : IDisposable` | `RowIndex`, `Image`, `Y0`, `Y1`, `HeightFlag`, `InkRatio`, `IsEmpty`, `BodyOffsetY`, `DniCrop?`, `ColumnLabels`, `PossibleArrastreVertical`, `ArrastreVerticalColumn`, `ArrastreVerticalField`, `FirmaInkRatio?` | `segment.py:66-82` |
| `AttendanceRowExtraction` | 17 campos exactos, con `[JsonPropertyName]` snake_case y defaults de Pydantic; `tiene_firma` obligatorio sin default | `schema.py:11-81` |
| `HeaderExtraction` | `fecha_texto`, `fecha_iso`, `lugar`, `tema`, `confianza_fecha` (`alta`/`media`/`baja`, default `media`) | `schema.py:117-135` |
| `PageHeader` | `PageNum`, `SchemaFingerprint`, `FechaIso`, `Lugar`, `Tema`, `IsBlank`, `FirstRowNum`, `LastRowNum`, `Warnings`, `FechaMd` | `event_partition.py:75-85` |
| `EventPartition` | `EventId`, `FechaIso`, `Lugar`, `Tema`, `Pages`, `Warnings`, `InferenceFanout` | `event_partition.py:89-96` |
| `TableTypeRun` | `RunId`, `Pages`, `RepresentativeVector`, `Label`, `LowConfidenceBoundaries` | `robust_layout.py:265-271` |
| `RunSummary` / `AuditLog` | Campos de `pipeline.py:1283-1360`; `AuditLog` debe serializar exactamente las claves snake_case | `pipeline.py:1283-1360` |
| `DataContract` | `total_filas_detectadas`, `filas_exportadas`, `filas_vacias_omitidas`, `filas_descartadas_auditadas`, `filas_cabecera_descartadas`, `fragmentos_fusionados`, `ok`, `status` | `pipeline.py:503-522` |

Enums/estados que deben conservar el string exacto:

| Tipo | Valores |
|---|---|
| `PageStatus` | `OK`, `BLANK`, `OK_NO_TABLE_DETECTED`, `OK_PARTIAL_TABLE`, `UNRESOLVED_PASS` |
| `RowExtractionStatus` | `SKIPPED_EMPTY`, `CACHE_HIT`, `COMPUTED`, `ERROR` |
| `HeightFlag` | `OK`, `SHORT_SUSPECT_NOISE`, `TALL_SUSPECT`, `EMPTY_ROW` (y mantener `TALL_SUSPECT_MERGED_ROWS` si aparece en contrato histórico) |
| `ConfidenceTier` | `VERIFICADO`, `REVISION_SUGERIDA`, `ALERTA_CRITICA` |
| `ObservacionVisual` | `OK`, `TACHADO`, `ILEGIBLE`, `DESBORDADO`, `FILA_VACIA`, `FILA_PARCIAL`, `DNI_ANOMALO` |
| `TipoDoc` | `DNI`, `LE`, `CE`, `OTRO` |
| `DniStatus` | `OK_8_DIGITS`, `OK_CE_9_DIGITS`, `PHONE_IN_DNI_CELL`, `ILLEGIBLE_DIGIT`, `NEEDS_REVIEW_7_DIGITS`, `NEEDS_REVIEW_9_DIGITS`, `NEEDS_REVIEW_n_DIGITS`, `EMPTY`, `NO_DNI_COLUMN` |
| `ConfianzaFecha` | `alta`, `media`, `baja` |

Nota de contrato estricto: Python `strict_json_schema` (`schema.py:138-173`) marca `additionalProperties: false` y `required` con **todas** las propiedades, aunque el modelo tenga defaults. La deserialización Pydantic acepta campos omitidos usando defaults; para paridad, el parser .NET debe exigir tipos/enums válidos, aplicar los mismos defaults ante ausencia y tratar valores inválidos como fallo de parseo (equivalente a `ValidationError`), no como default silencioso.

### 1.4 Configuración, defaults y errores

`OcrOptions` debe exponer las mismas variables de entorno que el pipeline Python (precedencia: opciones CLI > variables de entorno > appsettings > defaults):

| Grupo | Variables / defaults relevantes |
|---|---|
| Render/preprocess | `Dpi=300`, `OCR_BLANK_INK_THRESHOLD=0.0055`, `OCR_OPTICAL_BLUR_THRESHOLD=100.0`, `OCR_CLAHE_CLIP_LIMIT=2.0`, `OCR_CLAHE_TILE_GRID=8`, `OCR_MIN_PAGE_PX=1600`, `OCR_MIN_PAGE_DPI=200.0`, `OCR_PHASH_MAX_HAMMING=1` |
| Layout | rotación preferida CLI `--batch-rotation=90`; `FUZZY_MATCH_THRESHOLD=72`; `HAMMING_TOLERANCE=2`; `SCHEMA_KEYWORDS` (12 claves) |
| Segmentación | altura mínima `40 px @ 200 dpi`; `SHORT_ROW_RATIO=0.55`; `TALL_ROW_RATIO=2.10`; `TALL_SPLIT_RATIO=1.7`; `empty_ink_thresh=0.028` (default CLI); `context_pad_frac=0.25`; `OCR_DNI_COLUMN_LABELS`, `OCR_HEADER_BAND_KEYWORDS` |
| Tesseract | `OCR_TESSDATA_DIR`/`TESSDATA_PREFIX`, fallback `/usr/share/tessdata`; `OCR_TESSERACT_LANG`; anchor auto `eng+spa` si existen ambos, si no `eng`; header default `eng`; `OCR_SECONDARY_RECOGNIZER` |
| VLM | `OPENAI_BASE_URL`, `OPENROUTER_API_KEY`, `OCR_VLM_MODEL`, `OCR_VLM_PROVIDERS`, `OCR_HEADER_MAX_TOKENS=512`, `OCR_MAX_TOKENS=512`, `OCR_FREQUENCY_PENALTY=0.0`, `OCR_ENABLE_REASONING=0`, `OCR_LOGPROBS=0` (default del código; el README menciona activarlos, fijarlo explícitamente en dorados), `OCR_IMAGE_EXT=.webp`, `OCR_IMAGE_QUALITY=85`, `timeout=60s` |
| Confianza | `OCR_VERIFIED_DNI_THRESHOLD=0.90`, `OCR_VERIFIED_NAME_THRESHOLD=0.85`, `OCR_VERIFIED_EVENT_THRESHOLD=0.55`, `OCR_REVISION_DNI_THRESHOLD=0.70`, `OCR_REVISION_NAME_THRESHOLD=0.70`, `OCR_REVISION_EVENT_THRESHOLD=0.50` |
| Eventos | `MERGE_SIMILARITY_THRESHOLD=0.80`, `OCR_LOW_SIMILARITY_THRESHOLD=0.55`, `OCR_INFERENCE_FANOUT_THRESHOLD=5`, reset correlativo `last≥4 && first≤2` |
| Dedup | `name_similarity_threshold=0.80`, `dni_similarity_threshold=0.85`, `combined_threshold=0.80`, `name_weight=0.6`, piso interno `name_sim≥0.5`; `OCR_EMBEDDING_MODEL` default `qwen/qwen3-embedding-0.6b` |
| Postprocess | `OCR_MOBILE_PREFIX=9`, `SECONDARY_CONFLICT_STRONG_DIFFS=1`, `SECONDARY_CONFLICT_WEAK_DIFFS=2`, `OCR_SURNAME_LEXICON_PATH` |
| Cache/log | `use_cache`, `refresh`, `cache_dir`, `log_dir`, namespace `mock`/`real`, envelope version 1 |

Errores y aislamiento:

- `VlmConfigurationException` replica `VLMConfigurationError` (`vlm_client.py:46-73`): errores fatales de autenticación/créditos/modelo/routing/parámetros no se reintentan como transitorios; activan el circuit breaker del pipeline. En modo no interactivo se propaga; en CLI interactivo se ofrece resolución (equivalente a `resolve_vlm_config_interactively`).
- `VlmTransientException`: 429/5xx/timeout; se reintenta con backoff.
- `OcrParseException`: JSON inválido o DTO inválido; dispara el retry único con `reasoning` y `max_tokens ≥ 1024` de `call_vlm_structured` (`vlm_client.py:650-697`).
- `StageException`: errores de OpenCV/Tesseract/render con stage y página en contexto; nunca se tragan excepciones de configuración VLM.
- Una violación de contrato de datos **no** aborta: se registra `DATA_CONTRACT_VIOLATION` y `warnings` en audit, igual que `pipeline.py:1244-1257`.

### 1.5 Flujo de stages

```mermaid
flowchart TD
    A["PDF de entrada"] --> B["Stage 0: render 300 DPI"]
    B --> C["Calidad optica, CLAHE condicional, resolucion, pHash, duplicados"]
    C --> D["Stage 1: cascada de orientacion por pagina, deskew, find_table"]
    D --> E["Vector de esquema difuso y TableTypeRuns"]
    E --> F["Header OCR/VLM por pagina y salvage desde texto"]
    F --> G["Stage 1B: cut_rows, Set-of-Mark, DNI crop y artefactos"]
    G --> H["Stage 2: extraccion VLM por fila con cache y segunda pasada arrastre"]
    H --> I["Stage 2B: particion y consolidacion de eventos, fanout y correlativos"]
    I --> J["Stage 3: postprocess, OCR secundario de DNI, confianza"]
    J --> K["Fusion de filas, dedup y corroboracion"]
    K --> L["CSV atomico y audit.json atomico"]
```

El orden lógico debe preservar el de `pipeline.run()` (`pipeline.py:617-1381`): el orden final de filas es el de `work_items`; los resultados paralelos se almacenan por `row_id` y se ensamblan en orden, nunca en orden de finalización.

---

## 2. Render PDF: PDFtoImage vs MuPDF.NET

### 2.1 Decisión

| Criterio | PDFtoImage 6.1.0 | MuPDF.NET 4.3.0 |
|---|---|---|
| Licencia | MIT | Artifex, **no MIT**; revisar licencia comercial |
| Motor | PDFium + SkiaSharp | MuPDF (familia de PyMuPDF) |
| Encaje con `net10.0` | Sí, `net10.0` verificado | Verificar TFM/runtime al fijar |
| Paridad con PyMuPDF | No exacta por motor distinto | Máxima probabilidad de paridad (mismo motor) |
| Uso recomendado | **Default**, salvo requisito contractual de paridad exacta | Solo como implementación alternativa de `IPdfPageRenderer` si PDFtoImage no supera los umbrales de paridad |

Se implementa `PDFtoImagePageRenderer` como default y `MuPdfNetPageRenderer` como adaptador alternativo opcional; el pipeline no conoce el motor. La API concreta de conversión de PDFtoImage 6.1.0 (`Conversion`/overloads de render) debe confirmarse contra el XML doc del paquete al crear el adaptador; el contrato interno es `IPdfPageRenderer`.

### 2.2 Riesgos de paridad de píxeles con PyMuPDF y mitigaciones

| Riesgo | Efecto posible | Mitigación |
|---|---|---|
| Motor PDFium vs MuPDF: antialiasing, hinting de fuentes vectoriales, resampling de imágenes embebidas y decodificación JPEG diferente | Píxeles distintos → cambia umbral adaptativo, Laplaciano, Hough y segmentación | Renderizar a **300 DPI directamente** (no 72 DPI + resize); golden tests de píxeles y, si el delta altera layout, activar MuPDF.NET tras revisión de licencia |
| Manejo de `/Rotate`, `MediaBox` vs `CropBox`, origin, página con crop | Imagen rotada/recortada distinto; la cascada de orientación podría compensar o fallar | Fijar opciones de render (caja de página, rotación, DPI, fondo blanco, alpha=false) y comparar PDFs con `/Rotate` 0/90/180/270 y CropBox distinto; registrar configuración en el fingerprint de render |
| Alpha/premultiplicado y fondo transparente | Colores oscurecidos o canal alfa interpretado como BGR | Renderizar con fondo blanco y sin alpha; si el bitmap llega BGRA, convertir BGRA→BGR según el caso de PyMuPDF (`pix.n == 4` → `COLOR_RGBA2BGR`); verificar con página transparente |
| Escala de grises vs RGB | `pix.n==1` en PyMuPDF se expande a BGR; PDFium puede entregar RGB | Normalizar siempre a BGR `Mat` de 3 canales; conservar el orden de canales esperado por OpenCV |
| Resampling doble (PDFium→Skia→PNG→OpenCV) | Pérdida de nitidez y bytes distintos | Consumir el bitmap renderizado una sola vez; convertir a `Mat` directamente o decodificar PNG sin pérdida; no reescalar; evitar PNG temporal salvo debug/dorado |
| Compresión/encoder al re-codificar (WebP/PNG) | Cambia la imagen que ve el VLM y la caché | La caché se indexa por píxel BGR crudo canónico, no por bytes del archivo; para la codificación WebP usar un único encoder y versionarlo en el fingerprint |
| Metadatos DPI de la imagen renderizada | Tesseract puede estimar resolución distinta | Pasar explícitamente la resolución/DPI esperada al adaptador Tesseract o mantener la misma convención que el CLI; probar TSV contra el CLI |
| Diferencia de versión de MuPDF/PyMuPDF | Cambios de rasterizado entre versiones | Registrar versión de PyMuPDF/renderer en el manifiesto; si se usa MuPDF.NET, fijar versión y probar fixtures |

Mitigación operativa: el `RenderParityProbe` del harness genera, para cada página de fixture, dimensiones, MAE, porcentaje de píxeles con `|diff|>2`, y hashes; si PDFtoImage difiere de PyMuPDF por encima del umbral y el layout cambia, se bloquea la promoción a PDFtoImage hasta decisión explícita (o se cambia el adaptador a MuPDF.NET).

Diseño de memoria/render:

- `IPdfPageRenderer.RenderAsync` entrega `RenderedPage` con página ya convertida a `Mat` BGR y su configuración aplicada; no conserva el bitmap Skia si ya se copió a `Mat`.
- Para PDFs escaneados, el caso esperado es que PDFium decodifique la imagen embebida y la escala al DPI solicitado; verificar que no haya recorte/cambio de orientación.
- La página completa a 300 DPI es ~26 MB (`2480×3507×3` en el audit de muestra); no acumular todas las páginas si el orquestador puede procesarlas en streaming (ver §7.3).

---

## 3. OpenCV con OpenCvSharp4 4.14.0

### 3.1 Mapeo de operaciones Python → OpenCvSharp

Todas las operaciones provienen de `preprocess.py`, `segment.py`, `postprocess.py` y `vlm_client.py`:

| Python | Dónde aparece | Equivalente OpenCvSharp4 | Notas de paridad |
|---|---|---|---|
| `cv2.cvtColor(img, COLOR_BGR2GRAY / RGBA2BGR / RGB2BGR / BGRA2GRAY / BGR2LAB / LAB2BGR / GRAY2BGR)` | preprocess, segment, postprocess | `Cv2.CvtColor(src, dst, ColorConversionCodes.*)` | Mismos códigos; reutilizar `dst`; no convertir float64 directamente (Python reduce a float32) |
| `cv2.rotate(..., ROTATE_90_COUNTERCLOCKWISE / 180 / CLOCKWISE)` | preprocess | `Cv2.Rotate(src, dst, RotateFlags.*)` | Verificar mapeo CCW/CW; cubrir con test de 4 rotaciones |
| `cv2.adaptiveThreshold(~gray, 255, ADAPTIVE_THRESH_MEAN_C, THRESH_BINARY, 15, -2)` | preprocess, segment | `Cv2.BitwiseNot` + `Cv2.AdaptiveThreshold(grayInv, bw, 255, AdaptiveThresholdTypes.MeanC, ThresholdTypes.Binary, 15, -2)` | `~` es invertir uint8; mantener `blockSize=15`, `C=-2`; probar bordes/imagen de baja varianza |
| `cv2.threshold(gray, 0, 255, THRESH_BINARY_INV + THRESH_OTSU)` | preprocess, segment | `Cv2.Threshold(gray, bw, 0, 255, ThresholdTypes.BinaryInv \| ThresholdTypes.Otsu)` | Confirmar overload de flags en la versión fijada |
| `cv2.getStructuringElement(MORPH_RECT, (w, 1))` / `(1, h)` | preprocess, segment | `Cv2.GetStructuringElement(MorphShapes.Rect, new Size(w, 1))` | Liberar kernel (`Mat`) |
| `cv2.erode` / `cv2.dilate` | preprocess, segment | `Cv2.Erode` / `Cv2.Dilate` | Ojo con anchos `max(w//20,1)`; idéntico redondeo entero |
| `cv2.HoughLinesP(hz, 1, np.pi/720, threshold=100, minLineLength=..., maxLineGap=20)` | preprocess | `Cv2.HoughLinesP(...)` | Usar la sobrecarga que devuelva `LineSegmentPoint[]` o `OutputArray`; convertir a `double`; si no hay líneas, devolver vacío como Python (`lines is None`) |
| `cv2.getRotationMatrix2D((w/2, h/2), angle, 1.0)` + `cv2.warpAffine(..., INTER_LINEAR, BORDER_REPLICATE)` | preprocess | `Cv2.GetRotationMatrix2D` + `Cv2.WarpAffine(src, dst, M, new Size(w,h), InterpolationFlags.Linear, BorderTypes.Replicate)` | Ángulo en grados; conservar centro `(w/2.0, h/2.0)` y `dsize=(w,h)` |
| `cv2.createCLAHE(clipLimit, tileGridSize=(t,t))` + `.apply` | preprocess, segment | `Cv2.CreateCLAHE(clipLimit, new Size(t,t))`; `Apply(src, dst)` | `CLAHE` es disposable; separar LAB con `Cv2.Split`/`Cv2.Merge`; conservar alfa en BGRA y columna L |
| `cv2.Laplacian(roi, ddepth)` + `.var()` | preprocess | `Cv2.Laplacian(roi, lap, ddepth)` + cálculo de varianza en `double` sobre el `Mat` | Python usa `CV_32F` si entrada `float32`, si no `CV_64F`; la varianza debe acumularse en `double`; tolerar diferencia mínima por versión |
| `cv2.resize(..., (32,32), INTER_AREA)` y `cv2.resize(..., fx, fy, INTER_CUBIC/LINEAR)` | preprocess, postprocess | `Cv2.Resize(src, dst, dsize, fx, fy, InterpolationFlags.*)` | Default Python `INTER_LINEAR` cuando no se especifica; conservar `INTER_AREA` del pHash y `INTER_CUBIC` del dígito DNI |
| `cv2.dct(small)[:8,:8]` | preprocess pHash | `Cv2.Dct(small32, dct)` sobre `CV_32FC1` y leer bloque 8×8 | DCT 32×32, mediana de los 63 coeficientes excluyendo DC; bits a `ulong`/hex |
| `cv2.connectedComponentsWithStats(ink_only, connectivity=8)` | segment (`cut_rows`, repetición) | `Cv2.ConnectedComponentsWithStats(inkOnly, out labels, out stats, out centroids, ...)` | `labels` `CV_32S`; copiar `stats`/`centroids` a arrays gestionados una vez; área mínima 6; `connectivity=8` |
| `cv2.bitwise_or` / `cv2.bitwise_and` / `cv2.bitwise_not` | preprocess, segment | `Cv2.BitwiseOr` / `Cv2.BitwiseAnd` / `Cv2.BitwiseNot` | Reutilizar `dst`; cuidado con máscara de rejilla (`dilate` de 3×3) |
| `cv2.rectangle(strip, (1,box_top), (w-2,box_bot), (0,120,255), 2)` | segment | `Cv2.Rectangle(strip, new Point(1,boxTop), new Point(w-2,boxBot), new Scalar(0,120,255), 2)` | **Orden BGR**: `(0,120,255)` es naranja; verificar semántica de `Scalar` en OpenCvSharp y comparar píxel del marco |
| `cv2.split` / `cv2.merge` | segment `enhance_clahe`, preprocess LAB | `Cv2.Split` / `Cv2.Merge` | Liberar cada canal devuelto por `Split` |
| `cv2.imencode` / `cv2.imwrite` | vlm_client, preprocess/postprocess | `Cv2.ImEncode`/`Cv2.ImDecode` (o SkiaSharp); **evitar PNG temporal para Tesseract** | Para WebP/JPEG respetar extensión y calidad 1..100; para Tesseract pasar imagen al adaptador in-process |
| `cv2.vstack` / `np.full` | segment `_stitch_header` | `Cv2.VConcat` con `Mat` separador `SetTo(Scalar.All(255))` | El separador es 4 filas×ancho×3 a 255; si no hay header, devolver sólo row strip |
| `img[y0:y1, x0:x1]` / `img[rect]` | preprocess, segment | `Mat.SubMat(rect)` o `new Mat(parent, rect)` (vista ROI) | No disponer el padre antes de terminar; usar `.Clone()` cuando Python hace `.copy()` |
| `np.ascontiguousarray(img).tobytes()` | cache `hash_image` | `ReadOnlySpan<byte>` sobre `Mat.Data`/`Step` si es continuo, o copiar por filas con `ArrayPool<byte>`; hashing incremental | La caché Python usa `str(shape)` + bytes BGR; si se comparte caché con Python hay que replicar exactamente ese texto y orden; recomendado namespace .NET separado |

Operaciones NumPy sin equivalente OpenCV directo (se implementan en C# con `Span`/`double[]`, no se inventa API de OpenCV):

| Python | Dónde | Implementación .NET propuesta |
|---|---|---|
| `np.sum(axis=0/1)`, `np.where`, `np.nonzero`, `np.count_nonzero` | segment, preprocess | Proyecciones/umbrales sobre `Span<byte>` del `Mat` (respetando `Step`), o `Cv2.Reduce` cuando se valide igualdad numérica |
| `np.convolve(row_sums, np.ones(7), mode="same")` | segment | Ventana deslizante sobre `double[]`/`Span<double>`; misma frontera y orden de suma |
| `np.median`, `np.percentile`, `np.argmin`, `np.average(weights=...)` | segment, preprocess | Implementar semántica Python (mediana lineal, percentil con interpolación default “linear”, empates de `argmin` al primero); cubrir con tests |
| `np.hypot`, `np.degrees(np.arctan2(...))` | preprocess | `Math.Sqrt(dx*dx+dy*dy)`, `Math.Atan2`, `* 180/Math.PI`; acumular pesos en `double` |
| indexación booleana `s_slice[foreign_mask] = (v*0.22+0.78*255).astype(uint8)` | segment | Bucle sobre píxeles o máscara con `Span<byte>` aplicando el mismo truncamiento a `uint8` (atención al cast/redondeo) |
| `cv2.resize`/`cv2.addWeighted`/etc. con `float64` | preprocess `_to_gray` | Convertir a `float32` antes de `CvtColor` como Python; o mejor: la entrada real de render es `uint8`, implementar también caso `float32`/`uint16` de la API pública |

### 3.2 Riesgos de versión OpenCV 5.1.0 vs OpenCvSharp4 4.x

| Riesgo | Detalle | Mitigación |
|---|---|---|
| Algoritmos 5.x vs 4.x | El pipeline Python usa OpenCV 5.1.0 de sistema; OpenCvSharp4 4.14.0.20261127 trae OpenCV 4.x nativo. Umbral adaptativo, morfología, HoughLinesP, CLAHE, warpAffine, resize, DCT y WebP pueden variar en bordes/redondeo | No mezclar librerías nativas (`NO` a enlazar OpenCV 5.1.0 del sistema); definir el oráculo dorado con OpenCV 4.x equivalente al nativo de OpenCvSharp para la paridad algorítmica, y medir aparte el delta contra los salidas actuales de Python 5.1.0; si un delta cruza umbrales de layout, recalibrar y documentarlo |
| Carga de librerías nativas | Conflicto de `libopencv_*`/`OpenCvSharpExtern` si el sistema expone OpenCV 5.1.0 | Empaquetar runtime de OpenCvSharp; verificar con `ldd`/inspección de loaded modules que no se carga `libopencv` del sistema; CI sin OpenCV de sistema |
| Hilos internos | OpenCV usa su thread pool; sumado a `Parallel.ForEachAsync` y Tesseract puede sobre-suscribir CPU | Limitar workers por etapa con `SemaphoreSlim`; considerar `Cv2.SetNumThreads(1)` por worker o hilos globales moderados (verificar API exacta en la versión) |
| Determinismo numérico | Sumas/reducciones en paralelo y `float` vs `double` | Conservar `double` donde Python usa float64; no cambiar división entera (`//`) por división double; orden de iteración determinista |
| Encoders de imagen | WebP/JPEG de OpenCV 4 vs 5 puede cambiar bytes | Cachear por píxel canónico; comparar imagen decodificada y extracción VLM; no asumir bytes idénticos |
| Semántica de `Scalar`/canales | Orden BGR y saturación | Test de píxel para marco naranja, CLAHE LAB y conversiones RGBA/BGRA |

### 3.3 Gestión de memoria, `Mat` disposal, ROI y copias

Reglas de ingeniería:

1. **Todo `Mat`, `CLAHE`, kernel, `labels`/`stats`/`centroids` se libera con `using`/`Dispose`** en el mismo ámbito en que se crea. `Mat` envuelve memoria nativa; el GC no la libera de forma oportuna.
2. **Vista vs copia**:
   - `new Mat(parent, rect)` / `parent.SubMat(rect)` es una **vista** (no copia) y comparte el buffer. Úsala sólo para lecturas síncronas mientras el padre esté vivo y sin concurrencia que lo modifique.
   - `mat.Clone()` es la traducción de `img[...].copy()` de Python: úsala para `strip`, `dni_crop`, encabezados que sobrevivan al padre y artefactos que pasen a otro hilo/etapa.
   - No agregues `.Clone()` en bucles de proyección/umbral si sólo se lee y se descarta.
3. **Reutilizar `dst`**: los overloads de OpenCvSharp que reciben `dst` evitan asignar una imagen nueva en cada operación; reutilizar buffers por worker, nunca compartidos entre hilos.
4. **Evitar copias innecesarias**:
   - No convertir BGR→GRAY dos veces para `assess_optical_quality` y `find_table` si se puede compartir un `gray` del `PageWorkspace` (sólo si se tiene cuidado con el orden de mutación; `bw` también puede reutilizarse).
   - No materializar un `byte[]` gigante para hash; hashear por filas con `ArrayPool<byte>` e `IncrementalHash`/`SHA256` sobre span.
   - No pasar por PNG temporal la imagen a Tesseract; entregar al adaptador Tesseract el `Mat`/formato soportado directamente (dejar PNG sólo para dorados/debug).
   - En `cut_rows`, `strip` y `dni_crop` sí son clones (como `.copy()` en Python); el resto de vizs (ROI de fila/columnas) se leen con `Span`/máscara y se liberan al terminar.
5. **Propiedad clara**:
   - `PageResolution.Image` es dueño de su `Mat` y se libera al terminar la página.
   - `RowCrop` es dueño de `Image` y `DniCrop`; se libera cuando el orquestador ya extrajo, ejecutó OCR secundario y postprocesó la fila (o antes si se reemplaza por bytes WebP + crop DNI codificado).
   - Si se representa la página como `OwnedMat`, prohibir devolver `Mat` prestado sin contrato de vida; en APIs públicas usar `ReadOnlySpan`/interfaz `IImageInput` con dueño explícito.
6. **Seguridad ante excepciones**: `try/finally` o `using` en cada etapa; los canales (`Channel<T>`) transfieren propiedad y deben liberar los `Mat` pendientes al cancelar/fallar; no dejar filas sin `Dispose` si el pipeline aborta.
7. **Presión de memoria**: página 300 DPI ≈ 26 MB BGR; 100 páginas retenidas ≈ 2.6 GB. Presupuesto recomendado: no retener la página completa después de segmentar; codificar header/rows a WebP/bytes y liberar la página; DNI crops son pequeños (~decenas de KB) y pueden quedar como `Mat` o byte[] hasta el postprocess. Ver §7.3.
8. **Instrumentación**: envolver `Mat` en `OwnedMat`/contador en Debug para detectar fugas en tests; medir RSS en el test de estrés; no confiar sólo en `GC.Collect()`.

---

## 4. Tesseract con TesseractOCR 5.5.11

### 4.1 Arquitectura de motores

TesseractOCR 5.5.11 (Apache-2.0) envuelve Tesseract 5.5.5 + Leptonica 1.87 con runtimes linux-x64/arm64/musl/osx/win. **Evitar** el paquete antiguo `Tesseract` 5.2.0 de charlesw (2022, sólo DLLs Windows, sin `EnginePool`).

Se distinguen tres caminos:

| Camino | Python actual | Salida necesaria | .NET propuesto |
|---|---|---|---|
| Anchor/orientación y header band | `--psm 6`, TSV, `-l auto(eng+spa)` en preprocess; `-l OCR_TESSERACT_LANG or eng` en segment; `_ocr_quality`/`_ocr_header_layout` | Texto + confianza media + conteo de palabras + words con bbox/conf | **`Engine` + `Result.CreateTsvRenderer`/`RenderFormat.Tsv`**, con pool de instancias `Engine` (una por worker) |
| Texto plano sin confianza | Usos auxiliares/preflight si aplica | Sólo string | **`EnginePool` + `ProcessAsync`** (concurrencia interna del pool) |
| DNI secundario | `--psm 7 -c tessedit_char_whitelist=0123456789`, gray 1.5× `INTER_CUBIC`, regex `\d{7,9}` | Texto/tokens 7–9 dígitos | Pool dedicado de `Engine` configurado psm 7 + whitelist, o `EnginePool` dedicado si su API permite fijar esa configuración; **no** reutilizar el engine TSV con otra psm/whitelist en paralelo |

Motivo: `EnginePool.ProcessAsync` está orientado a texto plano; para `anchor_score_for_rotation`, `_ocr_quality` y `header_words` se requiere confianza por palabra y bbox, por lo que se usa `Engine` + renderer TSV. No se usa Tesseract OSD: el README documenta que OSD osciló 90°/270° con confianzas 0.38–6.3 frente a la señal de anclaje.

`TSV` tiene las columnas de Tesseract (`level`, `page_num`, `block_num`, `par_num`, `line_num`, `word_num`, `left`, `top`, `width`, `height`, `conf`, `text`). El parser .NET:

- Filtra `text` vacío tras trim y `conf < 0` (misma regla que `preprocess.py:188-221` y `segment.py:216-257`).
- Convierte `left + x0`, `top + y0` a coordenadas absolutas en header layout.
- Calcula `text = join(words, " ").ToUpperInvariant()` sólo para el texto de header, preservando el TSV original para labels.
- Usa `ReadOnlySpan<char>`/parser propio de líneas tabuladas y `GeneratedRegex` para el regex de dígitos; no depende de CSV pesado.
- `Result`/renderer se liberan inmediatamente tras leer el TSV.

### 4.2 DataPath, idiomas y preflight

- `TesseractOCR` no incluye `spa` como paquete NuGet (`TesseractOCR.Languages.Spanish` **no existe**). En Arch están `/usr/share/tessdata/{eng,spa,osd,lat,por,fra}.traineddata`.
- Resolución configurable: `Ocr:Tesseract:DataPath` ← `OCR_TESSDATA_DIR` ← `TESSDATA_PREFIX` ← `/usr/share/tessdata`; validar que el directorio exista y tenga los `.traineddata` requeridos. Si falta un idioma configurado explícitamente, **fallar rápido** con mensaje accionable; no caer silenciosamente a `eng` cuando se pidió `spa`.
- Idioma:
  - Anchor/preprocess: `OCR_TESSERACT_LANG` si está; si no, `eng+spa` si ambos `.traineddata` existen, si no `eng` (equivalente a `_tesseract_lang`).
  - Header/segment: `TESSERACT_LANG = OCR_TESSERACT_LANG or "eng"` (no unificar con anchor; conservar el default por etapa para paridad).
  - Secundario DNI: no requiere idioma semántico; usar el configurado o `eng`; con whitelist de dígitos.
- Registrar en el manifiesto de dorados el SHA-256 de cada `.traineddata` usado y la versión de Tesseract/Leptonica; un cambio de traineddata invalida la paridad.
- Para despliegue reproducible, opción de copiar sólo `eng.traineddata`/`spa.traineddata` al `tessdata/` de la aplicación (verificar licencia de los datos y tamaño) o montar `/usr/share/tessdata` read-only; no depender del CLI `tesseract` en producción.

### 4.3 Configuración de motores y concurrencia

| Parámetro | Valor esperado | Observación |
|---|---|---|
| PageSegMode | `6` en anchor/header; `7` en DNI | Equivalente a `--psm`; no usar `Auto` por defecto si Python fijó 6/7 |
| Language | `eng+spa`/`eng`/`eng` según camino | Debe coincidir con el CLI; `+` para combinar |
| Whitelist | `0123456789` sólo en DNI | Equivalente a `tessedit_char_whitelist`; no aplicar a header |
| EngineMode/OEM | Equivalente al default del CLI (Tesseract 5.5.5) | Verificar que TesseractOCR no difiera del CLI en OEM/DPI; probar TSV contra el CLI golden |
| DataPath | `/usr/share/tessdata` o ruta configurada | Resolver una vez al inicio; engines por worker |
| Timeout/cancelación | Referencia Python: 15 s anchor/header, 10 s DNI | TesseractOCR es in-process y no necesariamente cancelable a mitad de llamada nativa; usar `CancellationToken` antes/después y, si se requiere hard timeout, aislar en worker/proceso con circuit breaker |
| Pool | TSV: N engines (una por worker), DNI: M engines, texto plano: `EnginePool` | N/M acotados por CPU y por `max_workers`; no crear engine por llamada |
| Ciclo de vida | Crear al abrir el pipeline/servicio, reusar; disponer al cerrar | `Engine` no es thread-safe entre llamadas concurrentes; `EnginePool` gestiona su propia concurrencia para `ProcessAsync` |

Flujo de pools:

```mermaid
flowchart TD
    A["Mat de pagina o crop"] --> B["Anchor y header: psm 6"]
    A --> C["DNI crop: psm 7, whitelist 0123456789"]
    A --> D["Texto plano auxiliar"]
    B --> E["Pool de Engine con Result.CreateTsvRenderer y RenderFormat.Tsv"]
    C --> F["Pool de Engine psm 7 y whitelist digitos"]
    D --> G["EnginePool.ProcessAsync"]
    E --> H["OcrTsvResult: text, conf media, words"]
    F --> I["Tokens 7 a 9 digitos"]
```

Observaciones de paridad:

- `preprocess._ocr_quality` recibe la banda superior al 30% o, si hay <3 palabras, la página reescalada a ancho ≤1200; `anchor_score_for_rotation` usa `ANCHOR_MIN_CONF=40`, `ANCHOR_MIN_WORDS=3`, `ANCHOR_FULLPAGE_MIN_WORDS=5`, keywords opcionales y boost `0.1*kw_hits`. Todo se conserva.
- `segment._ocr_header_layout` invierte el crop si `crop.mean() < 128` (`255 - crop`), usa psm 6 y offsets `x0,y0`; conservar exactamente la inversión (`BitwiseNot` sobre uint8) y no redondear coordenadas.
- `postprocess._tesseract_digits_only` redimensiona gray a 1.5× con `INTER_CUBIC`, psm 7, whitelist y devuelve `re.findall(r"\d{7,9}", text)`. La resolución de Python usa `TesserOCRRecognizer`/`RapidOCRRecognizer`/CLI según `OCR_SECONDARY_RECOGNIZER=auto`; para comparar con un oráculo reproducible fijar la misma ruta (CLI vs in-process) y registrar los tokens esperados.
- El pipeline Python usaba `ProcessPoolExecutor` para `tesserocr` por el GIL; en .NET no hay razón para procesos por GIL: paralelismo con `Parallel.ForEachAsync` + un `Engine` por worker. No obstante, si un engine nativo se cuelga, se debe poder degradar a modo subproceso con timeout (diseño de aislamiento, no default).

---

## 5. Fuzzy matching: librerías, paridad con rapidfuzz y rendimiento

### 5.1 Comparativa

| Librería | Fortalezas | Limitaciones para este pipeline | Uso recomendado |
|---|---|---|---|
| **FuzzySharp 2.0.2** | MIT; API type fuzzywuzzy (`Ratio`, `PartialRatio`, `TokenSetRatio`, etc.); fácil de usar | No es RapidFuzz; puede diferir en TokenSet/Partial y en redondeo/edge cases; `Process` no necesario | Implementación inicial/cross-check; **no** como única garantía de paridad en decisiones sensibles |
| **F23.StringSimilarity 7.0.1** | MIT; familia completa de distancias/similitudes; RatcliffObershelp para aproximar `SequenceMatcher` | `RatcliffObershelp` no garantiza el ratio exacto de `difflib.SequenceMatcher` (autojunk, matches, bloques) | Primitivas auxiliares, tests de distancia y reemplazo de algoritmos no críticos; validar `SequenceMatcher` exacto |
| **Fastenshtein 1.1.1** | MIT; Levenshtein muy rápido y pequeño | Sólo distancia de edición | Léxico de apellidos (`max_edit_distance=1`), corrección de dominio de correo, `Levenshtein.distance` |
| **Lucene.Net 4.8.0-beta00018** | Apache-2.0; búsqueda/Levenshtein automata a escala | Beta; sobrecarga de índice/analizador; no replica `token_set_ratio` ni `partial_ratio` de rapidfuzz | Sólo si en el futuro se requiere búsqueda masiva/indexación; **no** para las decisiones actuales |
| **RapidFuzz** | Es el oráculo real (Python 3.14.7 instalado); algoritmo de referencia | No hay NuGet oficial | Portar los algoritmos exactos necesarios a `RapidFuzzCompat` (con aviso de licencia MIT y pin de versión) |

### 5.2 Estrategia de paridad

En el intérprete verificado está instalado **rapidfuzz 3.14.7**, por lo que los caminos ráfaga de `robust_layout.py`, `segment.py`, `postprocess.py` y `event_partition.py` usan rapidfuzz, no los fallbacks `SequenceMatcher`. `schema.py` y `pipeline._corroborate` usan `difflib.SequenceMatcher` directamente.

Decisión recomendada: **hybrid con núcleo exacto**:

1. Implementar `RapidFuzzCompat` con los algoritmos portados de rapidfuzz 3.14.7 para:
   - `fuzz.ratio(a, b)` (normalización y redondeo como rapidfuzz, escala 0–100).
   - `fuzz.partial_ratio(a, b)` (usado en `_fuzzy_present` con umbral 72).
   - `fuzz.token_set_ratio(a, b)` (usado en `event_partition._similar`, `postprocess._token_set_similarity`).
   - `Levenshtein.distance` (o Fastenshtein si se valida igualdad exacta; plain Levenshtein coincide).
2. Portar `difflib.SequenceMatcher.ratio` exacto (incluyendo `autojunk` para longitudes ≥200 si aplica y normalización de secuencias) para `schema.py` (fuga de prompt, 0.88) y `pipeline._corroborate` (0.85; `name_text` suele ser corto, pero un test cubre cadenas largas).
3. Usar **FuzzySharp** como oráculo diferencial y en pruebas de mutación; no en los puntos críticos de decisión. Si el equipo decide no portar rapidfuzz y usar FuzzySharp, se debe recalibrar y versionar todos los umbrales y regenerar dorados; es una desviación observable del CSV/audit.

Umbrales sensibles que dependen del scorer (no cambiar sin recalibración + golden):

| Punto | Scorer | Umbral / decisión |
|---|---|---|
| `robust_layout._fuzzy_present` | `partial_ratio` | ≥ 72 |
| `segment._label_matches` | `ratio` | ≥ 70 |
| `event_partition._similar` | `token_set_ratio / 100` | merge `≥0.80`; relajado `≥0.55` con mismo mes/día, páginas consecutivas |
| `postprocess._token_set_similarity` (entidades) | `token_set_ratio` | ≥ 84 para institución; ≥ 88 para deduplicar OSPA/institución |
| `schema.is_prompt_leaked_value` | `SequenceMatcher.ratio` | ≥ 0.88 con `abs(len(g)-len(val)) ≤ 6`, y n-gramas 3..5 de prompt |
| `pipeline._corroborate` | `SequenceMatcher.ratio` | ≥ 0.85 para corroborar nombre |
| `postprocess.surname_lexicon_check` | `Levenshtein.distance` | ≤ 1 |
| `postprocess.normalize_email` | `_levenshtein` | dominio a distancia 1..2 de catálogo |
| `dedup.find_duplicates` | embeddings + `dni_wildcard` | nombre ≥0.80; DNI ≥0.85; combinado ≥0.80; peso 0.6; piso nombre 0.5 |

Rendimiento en bucles O(n²):

- **Dedup** (`dedup.py:181-257`): el bucle de pares es O(n²) sobre similitud de nombre + DNI; el comentario Python señala que es aceptable para cientos de filas. En .NET:
  - Hacer primero el bloqueo exacto de DNI en `Dictionary<string, List<int>>` (sólo DNI sin `?`).
  - Para nombres, precalcular vectores normalizados una vez; evaluar `Parallel.For`/`Parallel.ForEachAsync` por fila `i`, con resultado por fila y fusión ordenada al final. Evitar construir la matriz densa `n×n` completa cuando no haga falta: calcular dot product por par o bloques; si se construye, usar `float[]` y liberar.
  - El loop interno de DNI es de 8 caracteres: implementarlo con `ReadOnlySpan<char>` y comparación sin alocar strings; para 10k filas, 50M pares exigen blocking por prefijo/embedding/LSH antes de generalizar, pero para el lote actual (596 filas en `salida.audit.json`, ~177k pares) O(n²) es trivial. Cualquier cambio de blocking debe validarse contra el golden de duplicados para no perder pares.
  - Mantener orden de `results[row_id]` y de `other_row_id` como Python: filas en orden de `work_items`, `i` creciente, `j>i` creciente, y `ids` en orden de inserción para `EXACT_DNI`.
- **Léxico de apellidos**: `~150-300` entradas; exact-match con `FrozenSet` normalizado; después filtrar por diferencia de longitud ≤1 y recorrer con Fastenshtein/Levenshtein. Python itera un `set` (orden no garantizado) y devuelve el primer candidato a distancia ≤1; para hacer el resultado determinista, ordenar candidatos (por ejemplo, ordinal) y documentar que es una mejora de determinismo (validar si los dorados dependen de `surname_suggestion`). Evitar recorrer el léxico si `norm in lexicon`.
- **Schema keywords y labels**: conjuntos pequeños; precomputar tokens normalizados en `FrozenDictionary<string,string[]>`; no usar Lucene. `SearchValues<char>`/`GeneratedRegex` para tokenizar `[A-Z0-9]+` y normalizar.
- **Prompt leakage**: los n-gramas se construyen una vez al inicio (constante de proceso); comparar longitudes antes de ejecutar `SequenceMatcher` y cachear normalizaciones si se procesan muchas filas con valores repetidos. No recalcular `build_prompt_ngrams` por fila.
- **Normalización Unicode**: replicar NFD + eliminación de categoría `Mn` (`unicodedata`) con `string.Normalize(NormalizationForm.FormD)` y `CharUnicodeInfo`; para operar por code points (Runes) en scorers, evitar diferencias UTF-16 vs Python `str` (Python cuenta code points).

---

## 6. Cliente VLM

### 6.1 Transporte: HttpClient vs OpenAI SDK vs Microsoft.Extensions.AI

| Opción | Ventajas | Riesgos / límites | Decisión |
|---|---|---|---|
| **HttpClient + System.Text.Json** | Control exacto del payload OpenRouter (`provider`, `reasoning`, `logprobs`, `response_format`), headers `HTTP-Referer`/`X-Title`, reintentos/resiliencia con Polly/Microsoft.Extensions.Http.Resilience | Hay que escribir DTOs de request/response y parsing de errores | **Canónico** para paridad con `vlm_client.py` |
| **OpenAI .NET 2.15.0** | Cliente tipado, chat completions, base URL configurable, útil para OpenAI-compatible estándar | Campos específicos de OpenRouter y extensiones de proveedor pueden no estar expuestos o cambiar entre versiones | Adaptador alterno o para embeddings si se valida la representación exacta |
| **Microsoft.Extensions.AI 11.1.0** | Abstracción `IChatClient`/middleware, útil si la app ya usa la pila de AI | Puede ocultar parámetros de proveedor; no imponer como capa obligatoria en el pipeline | Opcional encima del transporte; el pipeline depende de `IVlmStructuredClient` propio |

Todos los clientes HTTP usan `IHttpClientFactory` con handler pool, timeout configurable (60 s), límites de concurrencia y `CancellationToken` desde el pipeline.

### 6.2 Payload, schema estricto y prompts

Debe replicarse `_build_payload` (`vlm_client.py:514-568`) y `call_vlm_structured` (`650-697`):

- `model`, `messages` (system + user con texto y `image_url` data URI), `temperature=0.0`, `frequency_penalty=0.0`, `max_tokens` (512 default; header `OCR_HEADER_MAX_TOKENS`), `response_format = { type: "json_schema", json_schema: { name, strict: true, schema } }`.
- Opcionales: `logprobs=true`, `top_logprobs=5` cuando el perfil lo active; en OpenRouter `reasoning: { enabled: [bool], effort?: ... }` y `provider: { only?: [...], allow_fallbacks: false, require_parameters?: ..., data_collection: "deny" }`.
- Headers: `Authorization: Bearer <key>` si hay key; en OpenRouter `HTTP-Referer: https://produce.gob.pe/oaipcs-ocr`, `X-Title: PRODUCE OAIPCS Attendance OCR`, más `extra_headers`.
- Idiomas de error: clasificar HTTP como en `_classify_http_error` (`vlm_client.py:291-396`): 401/403 auth; 402/quota; provider routing `"Filter by Allowed Providers"`, `"no allowed providers"`, 404 con `available_providers`; modelo no válido 404; 400 con keywords de parámetros; el resto es transitorio.
- Prompt leakage: portar `build_prompt_ngrams`, `is_prompt_leaked_value`, `scrub_row_prompt_leakage` y `scrub_header_prompt_leakage` (`schema.py:279-380`), incluyendo la lista de campos de identidad y `_NEUTRAL_HEADER_PHRASES`. No reescribir ni “mejorar” los prompts sin actualizar schema fingerprint/dorados; `ROW_SYSTEM_PROMPT` y `HEADER_SYSTEM_PROMPT` deben ser idénticos byte a byte (los fingerprints de caché dependen del texto del prompt).

Schema JSON:

- `AttendanceRowExtraction` en orden de campos Pydantic: `numero_fila`, `texto_crudo`, `apellido_paterno`, `apellido_materno`, `nombres`, `dni_crudo`, `tipo_doc`, `cargo`, `organizacion_ospa`, `institucion`, `ubicacion_caleta_region`, `correo`, `celular_crudo`, `tiene_firma`, `dni_en_celular`, `texto_desbordado`, `observacion_visual`.
- `HeaderExtraction`: `fecha_texto`, `fecha_iso`, `lugar`, `tema`, `confianza_fecha`.
- Reglas `strict_json_schema`: en cada objeto `additionalProperties: false` y `required` con todas las propiedades; `anyOf` de tipo `string`/`null` para opcionales; literales/enums exactos. Generar el schema con un emisor determinista (orden y forma estables) o desde un JSON estático versionado; **no** depender de reflexión con orden no garantizado. `JsonSchema.Net 9.7.3` sólo es opcional para validación por su OSMFEULA; preferir validación estricta propia + `System.Text.Json` source-gen y comparar el schema contra `AttendanceRowExtraction.model_json_schema()` en tests.
- Un fallo de parseo (`JsonException`, tipo/enum inválido, campo obligatorio ausente) debe devolver `null` + meta con `parse_error` (equivalente a `call_vlm_structured` cuando Pydantic falla) y disparar el retry único con reasoning y `max_tokens ≥ 1024`; nunca completar valores inventados.

### 6.3 Logprobs y confianza

Portar `extract_field_logprobs` y `compute_field_confidence_priors` (`vlm_client.py:457-511`):

- Reconstruir tokens de `choices[0].logprobs.content`, `prob = clamp(exp(logprob), 0, 1)`, repetir la probabilidad por longitud del token.
- Mapear valores string de claves con regex `"key"\s*:\s*"value"` sobre el texto reconstruido (el texto ya pasó por `_strip_json_fences`).
- Cuidado de **code points**: Python `len(tok)` y los spans de regex cuentan code points; en .NET `string.Length` cuenta unidades UTF-16. Implementar el mapeo sobre `Rune`/code points o una tabla de índices para que nombres con acentos no desalineen las probabilidades.
- Calcular `min_dni_prob` como mínimo de `dni_crudo` y `name_geomean` como geomean de `apellido_paterno/apellido_materno/nombres`; si no hay datos, `null` (en .NET `double?`). En `score_dni`/`score_name` se usan priors deterministas cuando falta logprob (`confidence.py:29-77`).
- Si el backend no soporta logprobs, no se debe reintentar por eso: el clasificador usa los priors 0.80/0.78/0.85/0.72 exactos.

### 6.4 Reintentos, rate limiting y circuit breaker

| Situación | Comportamiento |
|---|---|
| HTTP 429/500/502/503/504, timeout de red | Reintentar hasta 3 intentos, backoff base 0.6 s exponencial con techo; respetar `Retry-After` si está presente; luego `VlmTransientException` |
| Error de configuración 401/403/402/404/400 keywords / routing | `VlmConfigurationException`; **no** reintentar; circuit breaker del pipeline; en no interactivo fallar; en CLI interactivo ofrecer resolución |
| JSON/DTO inválido | Un retry semántico con `reasoning.enabled=true` y `max_tokens >= 1024` (sólo si el endpoint no tenía reasoning); luego devolver `null` + meta (`parse_error`) para que la fila quede `ERROR` y no se escriba en caché |
| Rate limiting propio | `System.Threading.RateLimiting` (p. ej. token bucket/concurrency limiter) + `SemaphoreSlim` por endpoint; `max_workers` filas default 8, `header_workers` default 16; nunca lanzar más requests que el límite configurado |
| Timeout | `HttpClient.Timeout`/`CancellationTokenSource` 60 s default; header probe 25 s y `max_tokens=32` |

No reintentar un parse_error escribiendo en caché: la caché sólo guarda resultados exitosos (`cache.py:14-17` y `_extract_row` en `pipeline.py:334-391`).

### 6.5 Codificación WebP y encuadre de imagen

- Python `_encode_image` (`vlm_client.py:429-446`) soporta `.jpg/.jpeg`, `.webp`, fallback `.png`; clamp de calidad 1..100; `base64.b64encode(...).decode("ascii")`; MIME `image/webp` por defecto (`OCR_IMAGE_EXT=.webp`, calidad 85).
- En .NET:
  - Preferir `Cv2.ImEncode(".webp", mat, out bytes, params)` de OpenCvSharp para acercarse al encoder de Python; alternativa SkiaSharp si se requiere menor dependencia de OpenCV para esta parte o mejor tamaño, pero verificar que el encoder WebP de SkiaSharp esté disponible en el runtime y comparar imágenes decodificadas. SixLabors.ImageSharp tiene licencia split: revisarla antes de adoptar.
  - Calcular el hash/cache key con la imagen **BGR canónica** antes de codificar; incluir `image_ext` y `image_quality` en el fingerprint VLM (Python `_row_fp`/`_header_fp` lo hacen).
  - Usar `Utf8JsonWriter`/pooled buffers para escribir el base64 sin crear strings gigantes innecesarios; limpiar buffers al terminar.
  - El row crop ya incluye el header strip cuando corresponde (`_stitch_header`) y el marco naranja Set-of-Mark; no recortar ni reescalar de nuevo al codificar.
  - Para el probe de preflight: imagen blanca 16×16, PNG, `max_tokens=32`, timeout ≤25 s, schema `{ok: boolean}`; equivale a `_probe_vlm_endpoint` (`vlm_client.py:708-751`).

### 6.6 Caché content-addressed

Contrato de `cache.py` (envelope v1, atómico, sólo éxitos):

- `stage/key` → `<root>/<namespace>/<stage>/<key[:2]>/<key>.json`; namespace `mock`/`real`; `refresh` ignora lecturas pero escribe; entradas corruptas se borran y cuentan como `corrupt`.
- Claves:
  - Layout: hash de píxel de página + fingerprint de `dpi`, rotación preferida, keywords de esquema, umbral fuzzy, versión de código (`robust_layout.resolve_batch_layout`).
  - Header: hash de página + `_header_fp` (modelo, prompt, schema, temperatura, max_tokens, reasoning, retry CLAHE, imagen ext/calidad, versión de código).
  - Rows: `hash_image(row.image)` + `_row_fp` + fingerprint de `column_labels` + contexto R-7 (`arrastre`) si existe; sólo `COMPUTED` se guarda.
- En .NET:
  - Implementar `ContentAddressedCache` con escritura temp + `File.Move(..., overwrite: true)` (o `File.Replace` si existe destino) y `System.Text.Json` source-gen; revalidar el payload al leer (DTO/JSON schema) y tratarlo como miss si no valida.
  - **Interoperabilidad Python/.NET**: para compartir exactamente las claves hay que replicar `hash_image` de Python (`str(img.shape)` en formato Python + bytes contiguos BGR, SHA-256 truncado a 24 hex) y `fingerprint` JSON con `sort_keys` y defaults. Recomendación: mantener namespace/carpeta .NET separada en la primera etapa para no contaminar ni depender de bytes de imagen de otro runtime; si se requiere compartir, dedicar test de colisión/igualdad de hashes y fijar el formato.
  - Para hashes internos no críticos (`XxHash128`) se puede usar `System.IO.Hashing.XxHash128`; para contenido/archivo/auditoría usar `SHA256.HashData`/`IncrementalHash` y no sustituir el hash de contrato si debe ser compatible.
- `cache.summary()` debe reproducir los contadores por stage (`hit`, `miss`, `write`, `write_error`, `corrupt`, `refresh_bypass`, `disabled`).

### 6.7 Secuencia de llamada VLM

```mermaid
sequenceDiagram
    participant P as OcrPipeline
    participant C as ContentAddressedCache
    participant I as ImageEncoder
    participant H as HttpClient
    P->>C: Get rows key
    alt cache hit
        C-->>P: payload validado
    else cache miss
        P->>I: WebP quality 85 con hash BGR
        I-->>P: bytes base64 y mime
        P->>H: POST chat completions con JSON schema
        H-->>P: 200 o error HTTP
        alt error transitorio
            P->>H: reintento backoff
        else parse error
            P->>H: retry con reasoning y max tokens 1024
        else exito
            P->>C: Put solo resultado valido
        end
    end
```

---

## 7. Optimizaciones .NET concretas por etapa

### 7.1 Qué se porta 1:1 y qué se repiensa

| Área | 1:1 (paridad observable) | Repensado en .NET |
|---|---|---|
| Render PDF | Semántica: DPI solicitado, página completa, RGB/BGR, sin alpha | Backend PDFtoImage (PDFium/Skia), conversión directa a `Mat`, sin PNG temporal; MuPDF.NET detrás de interfaz si se exige paridad exacta |
| Preprocess | Umbrales, CLAHE condicional, pHash DCT, Hamming de duplicados, validación de resolución | Compartir `gray`/`bw` por página, streaming/memoria acotada, `ArrayPool` en hashing, `Parallel.ForEachAsync` con backpressure |
| Layout | Cascada de rotaciones, `anchor_score`, `deskew`, `find_table`, `SCHEMA_KEYWORDS`, Hamming tolerante, `TableTypeRun` | Tesseract in-process con TSV (sin subprocess/temp PNG); reutilización de buffers; parser TSV con spans; cache payload source-gen |
| Segmentación | Set-of-Mark, bandas de texto, rejilla, componentes, DNI crop, arrastre/firma, `height_flag` | `Mat` views/clones explícitos, `connectedComponentsWithStats` salida contigua, liberar página tras codificar artefactos; evitar copias |
| Header/VLM | Prompts, schemas, payload, HTTP/openrouter, logprobs, retry, preflight | `HttpClient` + resiliencia + `RateLimiter`, WebP encoder, source-gen JSON, caché content-addressed aislada, extracción en streaming |
| Eventos/Confianza/Postprocess | Árbol de 4 casos, consolidación R-1/R-6, fanout, score/tiers, RENIEC, triage, fórmula sanitize | Puertos de rapidfuzz exactos, `FrozenSet`/`SearchValues`, bloqueo de duplicados, paralelismo controlado, determinismo de orden |
| CSV/Audit/Runlog | Nombres/orden de campos, quoting CSV Python, formateo de floats, sanitización de fórmulas, claves audit | Escritor CSV propio con `Span`/`StreamWriter` UTF-8, `Utf8JsonWriter` + source-gen, `Channels` para logs, escritura atómica |
| Cache | Semántica content-addressed, atómica, sólo éxitos, invalidación por fingerprint | Namespace .NET separado por defecto (o hashes compatibles si se exige compartir), source-gen, envelope versionado |

### 7.2 Tabla de optimizaciones .NET por etapa

| Stage | Optimización concreta | Dónde se gana | Riesgo / control |
|---|---|---|---|
| 0 render | Render directo a bitmap→`Mat`; no PNG temporal; `RecyclableMemoryStream`/`ArrayPool<byte>` para buffers de decodificación; `ValueTask` en renderer | Evita disco y copias; menor latencia y GC | Pixel parity; ver §2 |
| 0 preprocess | `Parallel.ForEachAsync` sobre páginas con grado acotado; `Span<byte>` para proyecciones/varianza; `BitOperations.PopCount` para Hamming; pHash en `ulong` | Aprovecha CPU sin retener páginas | No cambiar orden de detectar duplicados ni tolerancia; `BitOperations` requiere `System.Numerics` |
| 0 procesamiento | `SHA256.HashData`/`IncrementalHash` con buffer pooled para archivo e imagen; `System.IO.Hashing.XxHash128` sólo en claves internas | Menos allocations; hashing rápido | Si se comparte caché con Python, usar SHA-256/formato Python, no XxHash |
| 1 orientación | Precomputar `rank_rotations_cv` y reusar imágenes rotadas sólo mientras se puntúan; pool de Tesseract TSV reutilizado; cancelación por página | Menos overhead de engines/subprocess | Timeouts nativos de Tesseract; probar TSV contra CLI |
| 1 tabla/segmento | Reusar `gray`/`bw`; `Cv2.Reduce` o `Span` para proyecciones; leer `stats`/`centroids` una vez; `Mat` buffers reutilizados; `RowCrop` con WebP bytes y DNI crop pequeño | Menos allocations/copias; menor RSS | No alterar `float64`/redondeo; validar bboxes con golden |
| 1 layout/eventos | `FrozenSet`/`FrozenDictionary` para meses, keywords, patrones, dominios; `GeneratedRegex` para fechas/DNI/email/prompt; `SearchValues<char>` para dígitos/espacios | Parseo y normalización rápidos | Enumeración de `FrozenDictionary` no garantizada: usar arrays/tuplas donde el orden importe (catálogo, keywords de header, `SCHEMA_KEYWORDS` si se serializa texto) |
| 2 VLM | `Channels` bounded para filas; `Parallel.ForEachAsync` + `SemaphoreSlim`/`RateLimiter`; `JsonSerializerContext` para request/response; `Utf8JsonWriter` para base64/JSON; `HttpClient` pool; cache hits antes de codificar | Latencia y CPU; control de caudal | No cambiar orden de filas; no cachear errores; respetar headers OpenRouter |
| 2/3 Tesseract DNI | Pool de `Engine` psm 7/whitelist; `Parallel.ForEachAsync` sobre crops; reutilizar buffers gray/resize; cancelación | Sin GIL/ProcessPool; throughput local | Un engine por worker; límite de concurrencia; controlar memoria de engines |
| 3 postprocess | `FrozenSet` exact-match de apellidos + Fastenshtein con filtro de longitud; `GeneratedRegex`; `Span` para DNI/celular/RENIEC; `Math.Round(..., MidpointRounding.ToEven)` | Rápido y determinista | `surname_suggestion` no determinista en Python por iteración de set; ordenar y documentar |
| 3 dedup | Bloqueo exacto DNI con diccionario; dot products por bloques/paralelos; `ArrayPool<float>`; `ReadOnlySpan<char>` para comodín `?`; ordenar salida por fila | O(n²) manejable en lotes cientos/miles | Matching exacto de umbrales y orden; embeddings remotos/local |
| 3 salida | CSV: writer UTF-8 con `StreamWriter`/span, newline `\r\n`, quoting mínimo, `None`→celda vacía, bool `True`/`False`, float con formato Python; audit: `Utf8JsonWriter` indent=2 con `JavaScriptEncoder`/ensure non-ASCII equivalente; `RunLogger` con `Channel` de un solo escritor y flush | Menos allocations; archivos atómicos | Formato de floats y JSON; diff semántico/byte |
| 3 runlog | `events.jsonl`/`results.jsonl` con `Channel<LogRecord>` single-writer; `summary.json` en `finally` | Evita locks por evento y pérdida de logs | La salida debe conservar claves/estructura de `runlog.py` |
| Downstream | Opcional: `Npgsql` COPY binario (`COPY ... FROM STDIN (FORMAT BINARY)`) con `NpgsqlBinaryImporter` para cargar filas/auditoría en Postgres | Bulk load | Fuera de stages 0–3; fijar versión de `Npgsql` compatible con `net10.0` al implementar; no cambia el contrato CSV/audit |

Notas de APIs .NET a usar:

- **`Span`/`ReadOnlySpan`/`Memory`**: parseo TSV, normalización de texto, proyecciones de máscaras, DNI/celular, escritura CSV; cuidado con `stackalloc` en métodos async (evitar spans sobre stack que crucen `await`) y con `Mat.Step`/`IsContinuous`.
- **`ArrayPool<T>` / `RecyclableMemoryStream`**: buffers de hash/IO, WebP/PDF, JSON grande; siempre devolver en `finally`.
- **`System.Text.Json` source-gen**: `[JsonSerializable]` para cache payloads, `RunSummary`, `AuditLog`, `AttendanceRowExtraction`, `HeaderExtraction`, VLM request/response; opciones `PropertyNamingPolicy`/`[JsonPropertyName]` y `JsonSerializerContext`; evitar reflexión en hot path.
- **`Utf8JsonWriter`**: audit, JSONL, payload VLM; `Indented = true` para audit; controlar `Encoder` para que caracteres no ASCII queden como en `ensure_ascii=False` (semántica; el diff de audit es semántico).
- **`GeneratedRegex`**: fechas españolas, DNI/celular/CE/email, patrón de logprobs, etiquetas; cuidado con semántica Unicode de Python vs .NET (`\d`, `\w`, `\b`, `re.IGNORECASE`); usar clases explícitas `[0-9]` cuando se requiera sólo ASCII y tests con acentos/ñ.
- **`FrozenSet`/`FrozenDictionary`/`SearchValues<char>`**: catálogos inmutables; `FrozenSet`/`FrozenDictionary` sólo cuando no importe orden de enumeración.
- **`Channels`**: `Channel.CreateBounded<PageJob>`/`RowJob` con `FullMode.Wait`, `SingleReader`/`SingleWriter` según diseño; cerrar `Complete()` en `finally`; propagar excepciones de workers al orquestador; cancelar y liberar items pendientes.
- **`Parallel.ForEachAsync`**: páginas/layout, VLM rows, OCR secundario, dedup; siempre `MaxDegreeOfParallelism` acotado y `CancellationToken`; resultados indexados por `row_id`/página para orden estable.
- **`System.Threading.RateLimiting`**: limiter por endpoint VLM y, si aplica, por pool Tesseract; distinguir `RateLimitLease`/reintento.
- **OpenCV nativo**: sin `System.Drawing.Common` (no soportado/deprecado en Linux); mantener `Mat` como tipo de imagen interno y SkiaSharp sólo en frontend PDF; evitar ida y vuelta de codificaciones.
- **`Npgsql COPY`**: optimización de carga posterior; documentar que no forma parte del contrato de stages 0–3.

### 7.3 Presupuesto de memoria y streaming

Con `2480×3507×3` a 300 DPI (audit `preprocess.page_quality`): una página BGR ≈ 26 MB. Estrategia recomendada:

1. Stage 0 renderiza página → `PageWorkspace` (página BGR, hash, calidad, pHash).
2. Stage 1 resuelve layout/caché y segmenta **la misma página**; durante ese ámbito se crean header crop (para VLM/TSV) y `RowCrop`s.
3. Codificar header y row strips a WebP/PNG en memoria (o conservar Mat de filas si el batch es pequeño) y conservar `DniCrop`/bytes; liberar la página completa y sus vistas.
4. Stage 2/3 trabajan con bytes/crops sin necesitar la página completa; opción `--keep-pages` sólo para debug/dorado.
5. Los `PageResolution`/layout/eventos quedan como metadatos; no almacenar `Mat` en caché JSON.

Si se conserva el comportamiento actual de tener todas las páginas en memoria, validar contra presupuesto (`N páginas × 26 MB + overhead`) y documentar el límite; el diseño recomienda streaming para producción.

### 7.4 CSV, audit y determinismo de salida

- **CSV Python-compatible**: `csv.DictWriter` con dialecto excel: delimitador `,`, quote `"`, quote duplicado, `lineterminator="\r\n"`, quoting mínimo; `None` → campo vacío; bool → `True`/`False`; float → formato Python (`1.0` no `1`; usar `ToString("R", InvariantCulture)` y añadir `.0` si falta, o equivalente validado); `row_id`/orden de filas y de `posibles_duplicados` estable.
- **Sanitización de fórmulas** (R-4, `pipeline.py:475-500`): sólo en CSV, sólo campos `cargo`, `organizacion_ospa`, `institucion`, `ubicacion`, `correo`, `observacion_visual`, `advertencias`; anteponer `'` si el primer carácter es `=`, `+`, `-` o `@`.
- **Escritura atómica**: escribir en archivo temporal del mismo directorio y renombrar (equivalente a `os.replace`); auditar el error si falla.
- **Audit**: `data_contract` debe calcularse sobre `total_detected = len(work_items)` y aplicarse la misma ecuación; `quality_metrics` con los mismos 15 campos y redondeos (`pct_auto_verificado` a 1 decimal, medias a 3, scores a 2); `preprocess` con métricas por página; `events` y `table_type_runs` con el mismo orden y claves.
- **Determinismo**: `CultureInfo.InvariantCulture` en todo formateo; no usar `DateTime.Now` dentro de artefactos comparables (sólo `run_id`/timestamps/logs); `Dictionary`/`HashSet` no deben definir orden de salida; ordenar donde Python hereda orden de lista/inserción.

---

## 8. Estrategia de pruebas de paridad y criterios de aceptación

### 8.1 Oráculo Python reproducible

Antes de portar, congelar un entorno Python de referencia y registrar en `tests/golden/manifest.json`:

- Versión de Python (verificado aquí 3.14.10), `numpy` 2.5.5, `cv2` 5.1.0, `rapidfuzz` 3.14.7, `scikit-learn` 1.10.0, `pydantic` 2.14.4.
- Versión de `pymupdf`/`pypdfium2` usada para render (en el intérprete consultado no estaban importables; fijar e instalar una versión concreta o generar dorados desde PNG existentes y un renderer declarado).
- Versión de Tesseract/Leptonica y SHA-256 de `eng.traineddata`/`spa.traineddata` usados; ruta `tessdata`.
- Hash de `scripts/ocr/src/*.py` (equivalente a `code_version`) y hash de los PDFs de entrada.
- Si dedup usó embeddings remotos o sklearn char_wb TF-IDF; modelo de embeddings; `OCR_LOGPROBS`/`OCR_ENABLE_REASONING` y demás flags relevantes.
- Para la comparación algorítmica de OpenCV, idealmente dos oráculos: (a) entorno con OpenCV 4.x equivalente al nativo de OpenCvSharp4, y (b) entorno actual con OpenCV 5.1.0, para medir el delta de migración por separado.

Insumos ya disponibles en el repo: `scripts/ocr/listas/*.pdf`, `scripts/ocr/renders/p-*.png`, `scripts/ocr/salida.csv`, `scripts/ocr/salida.audit.json`. No asumir que esos CSV/audit fueron generados con el entorno actual: el manifiesto debe declarar su procedencia o regenerarlos.

### 8.2 Artefactos dorados

```text
tests/golden/
  manifest.json
  pages/p001.png ...                 # render BGR/PNG y dimensiones esperadas
  layout/p001.json                   # status, rotation, layout, schema_vector, header_ocr_text
  tsv/p001_header.tsv                # TSV de header/anchor
  crops/p001_r00.webp                # row strip / header crop (o hash canónico)
  vlm/header_p001.json               # request/response grabado para replay
  vlm/rows/p001_r00.json             # request/response grabado; incluye logprobs
  post/rows.json                     # extracción + postprocess intermedio
  events/events.json
  expected.csv
  expected.audit.json
```

Reglas:

- Los dorados son inmutables; cualquier cambio de algoritmo/prompt/versión de librería exige regenerar con manifiesto nuevo y revisión explícita.
- Para VLM, el test determinista usa **replay** de respuestas grabadas (guardando request canónico y respuesta cruda); una prueba live separada (no bloqueante) valida preflight y una extracción real con la API configurada.
- Archivos grandes: guardar hashes/crops seleccionados en vez de binarios masivos si el repo se vuelve pesado; mantener al menos una página de muestra por variante de plantilla (con/sin DNI, con correo, parcial, rotada, en blanco, foto de celular).

### 8.3 Matriz de pruebas

| Test | Oráculo / entrada | Comparación | Tolerancia propuesta | Gate |
|---|---|---|---|---|
| `T0 Build/runtime` | `dotnet build`/`dotnet test`, `net10.0` | Compila y ejecuta; runtime 10.0.14 (o superior compatible) | 0 errores | P0 |
| `T1 Preprocess unit` | Tests Python `test_p2_preprocess.py`, `test_p2_2.py` portados | Resultados de funciones (CLAHE, Laplaciano, pHash, duplicados, orientación) | Valores de píxel/varianza: tolerancia definida según oráculo (ideal exacta con OpenCV 4.x; `rel 1e-6` en varianza); pyhash exacto si píxel idéntico | P0 |
| `T2 Render` | PDFs de fixture con `/Rotate` 0/90/180/270, CropBox, página transparente, escaneada | Dimensiones exactas; MAE y `% \|diff\|>2`; hashes; orientación/blank/duplicados posteriores | Dimensiones exactas; MAE ≤ 0.5/255 y diff>2 ≤ 0.1% si se exige pixel-parity; si PDFtoImage supera umbral, fallar y decidir MuPDF | P0 |
| `T3 Layout/segment` | `resolve_batch_layout` + `cut_rows` sobre páginas doradas | `status`, `rotation`, `anchor_score`, `schema_fingerprint`, `table_type_runs` (labels/pages/boundaries), `row_boundaries`, `column_xs`, `column_labels`, row counts, `height_flag`, `is_empty`, arrastre/firma | Estructural exacto; coords ±1 px (±2 px sólo si manifiesto de delta de versión lo aprueba); `firma_ink_ratio`/`ink_ratio` ±1e-4; anchor ±1e-3 | P0 |
| `T4 Tesseract` | TSV/CLI Python vs TesseractOCR in-process sobre mismos crops | Texto, palabras, confianza media, bbox, tokens DNI | Texto exacto; conf ±0.5; bbox ±1 px; tokens DNI exactos; `\d{7,9}` exacto | P0 |
| `T5 VLM schema/payload` | Paquetes `vlm_client`/`schema` y respuestas replay | Payload canónico (sin secretos), schema JSON, parseo DTO, logprobs, errores HTTP/fatal/retry, preflight mock | Schema exacto; payload campo a campo exacto; priors ±1e-6; clasificación de errores exacta | P0 |
| `T6 Postprocess/eventos/confianza` | Tests `test_confidence_event.py`, `test_p0_1.py`, `test_p0_2.py`, `test_p1_1.py`, `test_r1_r5_r6.py`, `test_r3_r7_r8_r9_r10.py` portados | Todas las reglas R-1..R-10, P2, DNI/celular/RENIEC, fechas, entidades, fuga de prompt, fusión partida | Exacto en strings/estados; floats con redondeo Python (`MidpointRounding.ToEven`); `surname_suggestion` ordenado y documentado | P0 |
| `T7 Dedup` | Casos de `dedup.py` + lote real con duplicados | Pares `EXACT_DNI`/`FUZZY_NAME_DNI`, scope, `posibles_duplicados`, corroboración | Pares/scopes exactos; similitud mostrada a 2 decimales exacta; si se cambia embeddings, recalibrar y justificar | P0 |
| `T8 End-to-end mock replay` | Pipeline completo con PDFs de fixture + VLM replay + cache separada | CSV campo a campo, filas y orden; audit semántico en `table_type_runs`, `events`, `quality_metrics`, `data_contract`, `preprocess`, `warnings`, `correlative_anomalies`; `summary.json`/jsonl claves | CSV: 100% filas y 29 campos exactos (o diff documentado y aprobado); audit: claves requeridas exactas ignorando `run_id`, `log_dir`, timings, `cache`, `environment`; `data_contract.ok == true` | P0 |
| `T9 Memoria/dispose` | Estrés con 100 páginas / 5k filas sintéticas, `OwnedMat` en Debug, RSS | Crecimiento de memoria acotado, cero `Mat` no liberados, cancelación limpia | Sin OOM; RSS estable tras warm-up; contador de `Mat` vivos vuelve a base | P1 |
| `T10 Resiliencia` | Mock HTTP handler (429/500/timeout/401/402/404/400) y Tesseract sin `spa` | Reintentos, clasificación fatal, rate limiter, fail-fast | Sin reintentos en fatales; reintentos acotados; error accionable por idioma faltante | P0 |
| `T11 No contaminación nativa` | CI/entorno sin OpenCV de sistema o con `ldd`/inspección | No se carga `libopencv` 5.1.0 del sistema; TesseractOCR usa su runtime/datos configurados | 0 librerías del sistema inesperadas | P0 |

### 8.4 Criterios de aceptación de paridad

1. **Estructural exacto**: por página, `status`, `rotation`, `schema_fingerprint`, `usable`, `is_blank`, `n_rows`, `is_empty`, `height_flag`, `column_labels`, `table_type_runs` (pages/labels/low_confidence_boundaries) y `events` (pages/warnings/fecha/lugar/tema/fanout) deben coincidir con el oráculo. Cualquier diferencia de layout debe quedar explicada por un delta de versión aprobado en manifiesto.
2. **Contrato de salida exacto**: el CSV de replay debe coincidir en orden de filas y los 29 campos; los floats formateados como Python; `audit.json` debe coincidir en todas las claves funcionales de §0.2 y cumplir `data_contract.ok = true`. El diff de audit puede ignorar metadatos de ejecución (`run_id`, `log_dir`, timestamps, `cache`, `environment`), pero no `quality_metrics` ni `data_contract`.
3. **VLM determinista en test**: con respuestas grabadas, la extracción, el mapeo de logprobs y los reintentos son exactos; la prueba live sólo valida conectividad/preflight y no se usa para comparar campos.
4. **Tesseract**: con mismos traineddata y misma versión, el texto/TSV/tokens DNI deben ser exactos; cualquier diferencia de bbox/confianza usa las tolerancias de §8.3 y no puede cambiar `schema_fingerprint` ni conteos de filas.
5. **Dedup**: todos los pares y scopes del conjunto dorado deben reproducirse; si se decide no portar el fallback sklearn o cambiar el modelo de embeddings, se requiere recalibración con conjunto etiquetado y aprobación explícita (afecta `posibles_duplicados` y `quality_metrics.rows_with_duplicates`).
6. **Sin fugas de memoria**: el test de estrés no debe mostrar crecimiento no acotado ni `Mat` vivos al final; las excepciones/cancelaciones deben liberar páginas, crops, engines y canales.
7. **Operación**: sin secretos en logs; `/usr/share/tessdata` o dataPath configurable; no dependencia de OpenCV 5.1.0 del sistema; PDFtoImage por defecto; si se adopta MuPDF.NET o JsonSchema.Net, registrar decisión de licencia.
8. **Documentar desviaciones**: cualquier diferencia aceptada (p. ej. PDFium vs MuPDF, OpenCV 4.x vs 5.1.0, FuzzySharp vs rapidfuzz, orden de `surname_suggestion`) debe quedar en `manifest.json` y en este documento, con prueba que demuestre que no cambia el contrato observable o que el cambio es aprobado.

### 8.5 Riesgos abiertos y orden de resolución

| Prioridad | Riesgo | Decisión/acción temprana |
|---|---|---|
| Alta | OpenCV 5.1.0 (Python) vs OpenCV 4.x (OpenCvSharp4) | Congelar oráculo y medir delta en fixtures reales; aceptar baseline 4.x con pruebas o recalibrar si cruza umbrales |
| Alta | PDFium vs MuPDF en píxeles | Ejecutar `T2` temprano; fallback MuPDF.NET sólo con aprobación de licencia |
| Alta | Dedup local sklearn TF-IDF vs remote embeddings | Confirmar qué camino produjo los dorados; portar char_wb 2–4 exacto y validar vectores, o fijar embeddings remotos/caché en ambos lados |
| Alta | TesseractOCR `Engine` vs CLI: OEM/psm/DPI/config | Comparar TSV CLI vs `Result.CreateTsvRenderer`/`RenderFormat.Tsv` al inicio; fijar parámetros del engine equivalentes |
| Media | Semántica Unicode/Regex Python vs .NET (`unicodedata`, `\d`, SequenceMatcher) | Tests con ñ/acentos/nombres largos y code points en logprobs; usar `Rune`/categorías Unicode |
| Media | Formato CSV/JSON/números y redondeo | Implementar escritores Python-compatible y test byte/semántico temprano |
| Media | Memoria de páginas/engines/in-flight VLM | Adoptar streaming por página y límites de concurrencia; test `T9` |
| Baja | Licencias (MuPDF.NET Artifex, JsonSchema.Net OSMFEULA, ImageSharp split) | Default sin ellas; revisión legal sólo si se activan |

---

## 9. Resumen de decisiones

- Solución .NET 10 modular con `Contracts`, `Imaging`, `Layout`, `Ocr`, `Vlm`, `Postprocess`, `Pipeline` y `Cli`; interfaces propias aíslan renderer, OpenCV, Tesseract, VLM y caché.
- Contrato CSV (`CSV_FIELDS`, 29 columnas) y `audit.json` (`table_type_runs`, `events`, `quality_metrics`, `data_contract`, etc.) se preserva; se mantiene el `data_contract` y el orden de filas.
- Render PDF con **PDFtoImage 6.1.0** (MIT, PDFium+Skia) por defecto; **MuPDF.NET 4.3.0** sólo como adaptador alterno si se exige paridad exacta y se aprueba su licencia no-MIT; golden de píxeles y mitigación de `/Rotate`, CropBox, alpha y resampling.
- OpenCV vía **OpenCvSharp4 4.14.0.20261127** (Apache-2.0, OpenCV 4.x nativo), sin mezclar con OpenCV 5.1.0 del sistema; mapeo explícito de todas las operaciones y reglas estrictas de `Mat`/ROI/Clone/Dispose y memoria acotada.
- Tesseract vía **TesseractOCR 5.5.11** (Apache-2.0, Tesseract 5.5.5+Leptonica 1.87): `Engine` + `Result.CreateTsvRenderer`/`RenderFormat.Tsv` para anchor/header; `EnginePool.ProcessAsync` para texto plano; pool de engines psm 7 + whitelist para DNI; datos desde `/usr/share/tessdata` o dataPath configurable, sin paquete de idioma NuGet.
- Fuzzy: núcleo exacto portado de **rapidfuzz 3.14.7** (`partial_ratio`, `token_set_ratio`, `ratio`, Levenshtein) y `SequenceMatcher` exacto para no alterar umbrales; Fastenshtein para distancias; FuzzySharp/F23 como oráculos auxiliares, Lucene.Net no por defecto.
- VLM con `HttpClient` + resiliencia (Polly/Microsoft.Extensions.Http.Resilience) como transporte canónico; OpenAI 2.15.0/Microsoft.Extensions.AI opcionales; schema estricto, logprobs en code points, reintentos transitorios vs fatales, rate limiting, WebP y caché content-addressed sólo de éxitos.
- Optimizaciones por stage: streams/canales con backpressure, source-gen JSON, `Utf8JsonWriter`, `GeneratedRegex`, `FrozenSet`/`SearchValues`, `ArrayPool`/`RecyclableMemoryStream`, `Parallel.ForEachAsync`, Tesseract in-process y liberación de páginas tras codificar crops.
- Pruebas de paridad con entorno Python congelado, dorados por stage, replay VLM, tests unitarios portados y criterios P0 de estructura/CSV/audit exactos, tolerancias documentadas para render/versiones y test de memoria/resiliencia.

Documento: `docs/control_plane/02_motor_ocr_dotnet.md`