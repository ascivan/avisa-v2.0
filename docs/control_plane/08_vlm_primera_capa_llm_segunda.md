# 08 — VLM primera capa, LLM segunda capa: regla única de verdad

> **Este documento reemplaza el criterio de `07_impreso_vs_manuscrito.md`.**
> En 07 se proponía usar Tesseract/OpenCV como “verdad” para lo impreso y VLM solo para lo manuscrito. Eso crea **dos criterios de verdad** y no es lo que queremos.
> Aquí hay **un solo extractor** (VLM) y **un solo evaluador** (LLM).

---

## 1. Regla única de verdad

1. **Capa 1 — VLM (extracción):** lee la imagen (cabecera, fila, página) y produce la extracción estructurada. Es el **único** extractor. Lee tanto texto impreso como manuscrito; no hay un “extractor paralelo” de Tesseract compitiendo con él.
2. **Capa 2 — LLM (confianza):** recibe **todos los datos** —la extracción del VLM, sus metadatos (logprobs, finish reason, uso), la evidencia auxiliar de Tesseract/OpenCV, los chequeos determinísticos y el contexto de plantilla— y produce una **nota de confianza** sobre la extracción. **No re-extrae**; evalúa.
3. **Tesseract/OpenCV y las reglas determinísticas son evidencia, no verdad.** Si contradicen al VLM, esa contradicción se pasa al LLM como señal para bajar la confianza y marcar flags. No se sustituye silenciosamente un campo del VLM por el de Tesseract.
4. **Las correcciones determinísticas** (padding de DNI, dígito RENIEC, dominio de correo, cruce DNI↔celular, sanitización de fórmulas) son **transformaciones explícitas y auditadas** posteriores, no “criterios de verdad” alternativos.
5. **Un solo resultado por campo:** el valor final es el del VLM (posiblemente normalizado de forma explícita), acompañado de la nota de confianza del LLM. Nunca hay dos valores “verdaderos” en paralelo.

```mermaid
flowchart LR
    IMG["Imagen / crop"] --> VLM["Capa 1: VLM<br/>extracción estructurada"]
    IMG --> AUX["Evidencia auxiliar<br/>Tesseract + OpenCV + reglas"]
    VLM --> BUNDLE["EvidenceBundle<br/>extracción + logprobs + evidencia + contexto"]
    AUX --> BUNDLE
    BUNDLE --> LLM["Capa 2: LLM<br/>evaluador de confianza"]
    LLM --> NOTE["ConfidenceNote<br/>score + flags + razón + acción"]
    NOTE --> OUT["Fila final + nota de confianza"]
```

---

## 2. Contratos de las dos capas

### 2.1 Capa 1 — extracción (VLM)

```csharp
public sealed record ExtractionResult<T>(
    T Value,                       // AttendanceRowExtraction / HeaderExtraction
    string Model,                  // modelo VLM usado
    string PromptVersion,
    string? FinishReason,
    double? MeanLogprob,           // resumen de logprobs
    IReadOnlyDictionary<string, double>? FieldLogprobs,
    TokenUsage Usage,
    string RawJson,
    DateTimeOffset CreatedAt);
```

- `IVlmExtractor`:
  - `ExtractHeaderAsync(HeaderExtractionInput, ct)` → `ExtractionResult<HeaderExtraction>`
  - `ExtractRowAsync(RowExtractionInput, ct)` → `ExtractionResult<AttendanceRowExtraction>`
- `VlmExtractor` usa `IVlmClient` (multimodal), `ExtractionPromptBuilder` y `NJsonSchemaValidator`.
- El VLM recibe la imagen y el contexto de plantilla (p. ej. `<column_headers>`); no se le pide que “adivine” la estructura: se le da como contexto, pero la lectura sigue siendo suya.

### 2.2 Evidencia auxiliar (no es verdad, es insumo del LLM)

```csharp
public sealed record EvidenceBundle(
    string PageId,
    string? RowId,
    ExtractionResult<object> Extraction,       // salida cruda del VLM + metadatos
    PageEvidence Page,                         // layout, columnas, spans, ink, pHash, blank/dup
    RowEvidence? Row,                          // dni_crop, firma_ink, repetición, ink de fila
    OcrEvidence Ocr,                           // texto/TSV de Tesseract (cabecera, dígitos)
    DeterministicEvidence Deterministic,       // DNI triage, RENIEC, email, léxico, split-row...
    SchemaContext Schema,                      // columnas esperadas, orden, plantilla
    string? ImageRef);                         // opcional: ruta/URI del crop si el LLM es multimodal
```

`EvidenceBundle` es **todo lo que el LLM debe ver**. No se le manda un resumen parcial: se le manda la extracción completa, sus metadatos y la evidencia auxiliar.

### 2.3 Capa 2 — nota de confianza (LLM)

```csharp
public enum ConfidenceLevel { Alta, Media, Baja }

public sealed record FieldConfidence(
    ConfidenceLevel Level,
    double Score,                  // 0..1
    string Reason);

public sealed record ConfidenceFlag(
    string Code,                   // p. ej. OCR_CONFLICT, LOW_LOGPROB, HEADER_MISMATCH
    string Severity,               // info | warning | critical
    string Message,
    IReadOnlyList<string> Fields);

public sealed record ConfidenceNote(
    ConfidenceLevel Overall,
    double OverallScore,           // 0..1
    IReadOnlyDictionary<string, FieldConfidence> Fields,
    IReadOnlyList<ConfidenceFlag> Flags,
    string Rationale,              // explicación breve en lenguaje natural
    string RecommendedAction,      // ACCEPT | REVIEW | REJECT
    IReadOnlyList<string> EvidenceUsed,
    string Model,
    string PromptVersion,
    DateTimeOffset CreatedAt);
```

- `IConfidenceAssessor`:
  - `AssessHeaderAsync(EvidenceBundle, ct)` → `ConfidenceNote`
  - `AssessRowsAsync(IReadOnlyList<EvidenceBundle>, ct)` → `IReadOnlyList<ConfidenceNote>`
- `LlmConfidenceAssessor` usa `ILlmClient` (texto/razonamiento), `ConfidencePromptBuilder` y `NJsonSchemaValidator`.
- **Prompt de la capa 2 (regla dura):**
  > “Eres un auditor. NO re-extraigas ni reescribas valores. Evalúa la extracción recibida contra toda la evidencia. Si hay conflicto, baja la confianza y marca el flag. Devuelve solo el JSON del esquema `ConfidenceNote`.”
- El LLM puede ser texto puro (recibe `EvidenceBundle` serializado) o multimodal (si además se le pasa `ImageRef`). El contrato no cambia: `EvidenceBundle` es la entrada.

---

## 3. Workflow optimizado (orden para <5 páginas)

| # | Etapa | Qué hace | Capa |
|---|---|---|---|
| 0 | **Ingest & validate** | MIME, tamaño, PDF válido, `pageCount <= 5`, SHA-256, idempotencia | Infra |
| 1 | **Render** | MuPDF.NET: `Document.Open` → `LoadPage` → `GetPixmap(Matrix, RGB, false)` → `Pixmap.Samples` → `Mat` BGR | Infra |
| 2 | **Extracción de cabecera (VLM)** | `VlmExtractor.ExtractHeaderAsync` sobre el crop de cabecera | **Capa 1** |
| 3 | **Evidencia de página** (paralelo a 2) | OpenCV: tabla, columnas, spans, ink, pHash de cuerpo, blank/dup; Tesseract: texto impreso de cabecera; reglas: fecha/lugar/tema, ruido | Auxiliar |
| 4 | **Confianza de cabecera (LLM)** | `EvidenceBundle(header)` → `AssessHeaderAsync` → `ConfidenceNote` | **Capa 2** |
| 5 | **Event partition** | Agrupa páginas en eventos usando `PageHeader` + su nota de confianza | Pipeline |
| 6 | **Row segmentation** | OpenCV `cut_rows` → `RowCrop` (DNI crop, firma ink, repetición, gate de fila vacía) | Auxiliar |
| 7 | **Extracción de filas (VLM)** | `VlmExtractor.ExtractRowAsync` por fila, con concurrencia acotada; `NJsonSchema` valida | **Capa 1** |
| 8 | **Evidencia de fila** (paralelo a 7) | Tesseract digits-only en `dni_crop`; OpenCV `firma_ink_ratio`, repetición, ink; reglas: DNI triage, RENIEC, cruce DNI↔celular, email, léxico, split-row, prompt leakage | Auxiliar |
| 9 | **Confianza de filas (LLM)** | `EvidenceBundle(row)` por fila (o lote por página) → `AssessRowsAsync` → `ConfidenceNote[]` | **Capa 2** |
| 10 | **Normalización explícita** | Aplica correcciones determinísticas auditadas (padding DNI, RENIEC, dominio correo, cruce DNI↔celular, sanitización) | Pipeline |
| 11 | **Dedup / corroboración** | DNI exacto + similitud de nombre (`F23`/`Fastenshtein`) + DNI comodín; fusión de renglones partidos | Pipeline |
| 12 | **Bronze output** | CSV + `audit.json` + `events.jsonl`; `data_contract`; incluye `ConfidenceNote` por fila | Salida |
| 13 | **HITL / Gold** | `staging`/`core`, `ONNX Runtime`, Excel | ETL |

### Por qué este orden

- **La capa 1 y la evidencia auxiliar corren en paralelo** sobre el mismo crop: el VLM no espera a Tesseract/OpenCV y viceversa.
- **La capa 2 se ejecuta después de tener ambas**: necesita la extracción y toda la evidencia junta.
- **La normalización va después de la nota de confianza**: el LLM evalúa la extracción cruda; las correcciones determinísticas quedan auditadas aparte y no contaminan el juicio del LLM.
- **Event partition antes de filas**: solo necesita cabeceras + notas; las filas ya nacen con `event_id`.
- **Gates baratos antes de VLM**: página en blanco, fila vacía y cache-hit se resuelven sin llamada al modelo.

---

## 4. Clases y funciones necesarias

### 4.1 Capa 1 — extracción

| Clase | Responsabilidad | Métodos clave |
|---|---|---|
| `IVlmExtractor` / `VlmExtractor` | Extracción multimodal | `ExtractHeaderAsync`, `ExtractRowAsync` |
| `IVlmClient` / `OpenAiVlmClient` | Llamada HTTP al VLM | `CompleteStructuredAsync<T>(VlmRequest)` |
| `ExtractionPromptBuilder` | Prompt de extracción (system + user con imagen y contexto) | `BuildHeaderPrompt`, `BuildRowPrompt` |
| `ExtractionResult<T>` | Resultado + metadatos del VLM | — |
| `NJsonSchemaValidator` | Validar la salida del VLM contra el schema | `Validate<T>(json)` |

### 4.2 Evidencia auxiliar

| Clase | Responsabilidad | Métodos clave |
|---|---|---|
| `IAuxiliaryEvidenceCollector` / `AuxiliaryEvidenceCollector` | Reunir toda la evidencia no-VLM | `CollectPageEvidenceAsync`, `CollectRowEvidenceAsync` |
| `PageEvidence` | Layout, columnas, spans, ink, pHash de cuerpo, blank/dup | — |
| `RowEvidence` | `dni_crop`, `firma_ink_ratio`, repetición, ink de fila, `height_flag` | — |
| `OcrEvidence` | Texto/TSV de Tesseract (cabecera, dígitos) | — |
| `DeterministicEvidence` | DNI triage, RENIEC, cruce DNI↔celular, email, léxico, split-row, prompt leakage, header noise | — |
| `TesseractOcrService` | Envolver `TesseractOCR.EnginePool` y `Engine` TSV | `OcrTextAsync`, `OcrTsvAsync`, `OcrDigitsAsync` |
| `OpenCvImageOps` | Rejilla, tabla, filas, tinta, firma, repetición, pHash | `RemoveGrid`, `FindTable`, `CutRows`, `MeasureInk`, `MeasureFirmaInk`, `DetectRepetitionMark`, `ComputeBodyPHash` |
| `MuPdfRenderer` | Render PDF con MuPDF.NET | `RenderPagesAsync` |
| `PixmapToMatConverter` | `Pixmap.Samples/Stride/N` → `Mat` sin PNG | `Convert(Pixmap)` |
| `FuzzyMatcher` | `F23.StringSimilarity` + `Fastenshtein` | `Ratio`, `PartialRatio`, `TokenSetRatio`, `Distance` |

### 4.3 Capa 2 — confianza

| Clase | Responsabilidad | Métodos clave |
|---|---|---|
| `IConfidenceAssessor` / `LlmConfidenceAssessor` | Evaluar la extracción con todos los datos | `AssessHeaderAsync`, `AssessRowsAsync` |
| `ILlmClient` / `OpenAiLlmClient` | Llamada HTTP al LLM de confianza | `CompleteStructuredAsync<T>(LlmRequest)` |
| `ConfidencePromptBuilder` | Prompt de auditoría (no re-extraer) | `BuildHeaderPrompt`, `BuildRowsPrompt` |
| `EvidenceBundle` | Todo lo que ve el LLM | — |
| `ConfidenceNote` | Nota de confianza estructurada | — |
| `ConfidenceNoteValidator` | Validar la nota del LLM con NJsonSchema | `Validate(json)` |
| `ConfidencePolicy` | Mapear `ConfidenceNote` a `estado_confianza`/HITL y aplicar guardrails duros | `MapToEstado`, `ApplyHardGates` |
| `ConfidenceBatchAssessor` | Agrupar filas por página para reducir llamadas | `AssessPageRowsAsync` |
| `ConfidenceCache` | Cachear notas por hash del `EvidenceBundle` + prompt + modelo | `TryGet`, `Put` |

### 4.4 Orquestación y salida

| Clase | Responsabilidad | Métodos clave |
|---|---|---|
| `OcrPipeline` | Orquesta render → capa 1 → evidencia → capa 2 → normalización → salida | `RunAsync(OcrJob, ct)` |
| `EventPartitioner` | Agrupa páginas en eventos | `Partition` |
| `DniTriage` / `DniCelularCrossChecker` / `ReniecCheckDigit` | Normalización determinística auditada | `Triage`, `CrossCheck`, `Compute` |
| `DuplicateFinder` / `SplitRowMerger` / `Corroborator` | Dedup y fusión | `FindDuplicates`, `Merge`, `Corroborate` |
| `BronzeCsvWriter` / `AuditJsonWriter` / `DataContractValidator` | Salida CSV/audit/eventos | `WriteAsync`, `Build` |
| `ModelRouter` / `ModelOptions` | Configurar por separado VLM y LLM (endpoint, modelo, key, temperatura, tokens) | `GetVlmOptions`, `GetLlmOptions` |
| `JobWorker` / `ChannelJobQueue` / `JobRepository` | Ejecución in-process para <5 páginas | `EnqueueAsync`, `DequeueAsync`, `UpdateStatusAsync` |

---

## 5. Prompt de la capa 2: qué debe y qué no debe hacer

**Debe:**
- Recibir `EvidenceBundle` completo (extracción VLM + logprobs + evidencia Tesseract/OpenCV + chequeos determinísticos + contexto de plantilla).
- Evaluar campo por campo y globalmente.
- Producir `ConfidenceNote` con `Overall`, `Fields`, `Flags`, `Rationale`, `RecommendedAction`.
- Citar qué evidencia usó (`EvidenceUsed`).
- Bajar la confianza cuando hay conflicto entre VLM y evidencia; subirla cuando hay corroboración independiente.

**No debe:**
- Re-extraer valores de la imagen.
- Inventar campos ausentes.
- Cambiar valores del VLM (si detecta un error, lo marca en `Flags` y baja la confianza; la corrección es una etapa explícita posterior).
- Devolver texto libre fuera del JSON Schema.

**Esquema de salida (NJsonSchema):**
```json
{
  "overall": "ALTA",
  "overall_score": 0.93,
  "fields": {
    "dni_crudo": { "level": "ALTA", "score": 0.96, "reason": "logprob alto y dígito RENIEC válido" },
    "apellido_paterno": { "level": "MEDIA", "score": 0.71, "reason": "conflicto con OCR de cabecera" }
  },
  "flags": [
    { "code": "OCR_CONFLICT", "severity": "warning", "message": "...", "fields": ["dni_crudo"] }
  ],
  "rationale": "La extracción es consistente con la evidencia; un campo tiene conflicto leve.",
  "recommended_action": "REVIEW",
  "evidence_used": ["vlm_logprobs", "tesseract_digits", "reniec_check", "layout_spans"]
}
```

---

## 6. Batching, caché y coste (caso <5 páginas)

- **Capa 1:** una llamada VLM por cabecera y una por fila; concurrencia acotada (`SemaphoreSlim`, p. ej. 4).
- **Capa 2:** agrupar filas por página (`ConfidenceBatchAssessor`, p. ej. hasta 20 filas por llamada) para reducir coste; incluir la evidencia de página una sola vez y la evidencia por fila en un array. Si un lote falla, fallback a evaluación por fila o a confianza determinística.
- **Caché de extracción:** clave = hash del crop + prompt + schema + modelo VLM.
- **Caché de confianza:** clave = hash del `EvidenceBundle` + prompt + modelo LLM.
- **Presupuesto:** `max_tokens` acotado; truncar textos OCR largos con resumen + hash; no mandar la imagen completa al LLM si es texto puro (solo `ImageRef` si el modelo es multimodal).

---

## 7. Fallback y errores

| Situación | Comportamiento |
|---|---|
| VLM falla o devuelve JSON inválido | Reintento con prompt de reparación; si persiste, job `FAILED` (no hay extracción que evaluar). |
| LLM de confianza falla / timeout / JSON inválido | Reintento; si persiste, **no se pierde la extracción**: se genera una `ConfidenceNote` de fallback determinística (logprobs + chequeos) con `model="deterministic_fallback"` y `recommended_action="REVIEW"`. |
| Conflicto VLM vs Tesseract/OpenCV | No se sobrescribe; se marca `OCR_CONFLICT` en la nota y se baja la confianza. |
| Guardrail duro (prompt leakage, DNI ilegible `?`, RENIEC inválido) | `ConfidencePolicy.ApplyHardGates` fuerza `ALERTA_CRITICA`/`REVIEW` aunque el LLM haya dado alta confianza. |
| LLM intenta re-extraer o devuelve campos extra | `NJsonSchema` con `additionalProperties: false` lo rechaza; se reintenta con corrección. |

---

## 8. Secuencia general

```mermaid
sequenceDiagram
    autonumber
    participant ANG as Angular externo
    participant API as API .NET
    participant W as JobWorker
    participant PDF as MuPDF.NET
    participant CV as OpenCvSharp
    participant TESS as TesseractOCR
    participant VLM as VLM (capa 1)
    participant LLM as LLM (capa 2)
    participant SCH as NJsonSchema
    participant DB as PostgreSQL
    participant FS as ArtifactStore
    participant RT as SignalR/SSE

    ANG->>API: POST /api/v1/ocr/jobs (PDF <= 5 paginas)
    API->>API: Validar MIME, tamano, pageCount <= 5, SHA-256
    API->>FS: Guardar input.pdf
    API->>DB: Crear job (QUEUED)
    API-->>ANG: 202 Accepted {jobId}

    W->>DB: Job -> RUNNING
    W->>PDF: Render paginas (Pixmap.Samples -> Mat)
    PDF-->>W: PageImage[]

    par Por pagina (<= 5)
        W->>VLM: Extraer cabecera (capa 1)
        VLM-->>W: ExtractionResult<HeaderExtraction> + logprobs
        W->>CV: Layout, columnas, spans, ink, body pHash
        CV-->>W: PageEvidence
        W->>TESS: Texto impreso de cabecera / ancla
        TESS-->>W: OcrEvidence
        W->>W: DeterministicEvidence (fecha, ruido, etc.)
        W->>W: EvidenceBundle(header)
        W->>LLM: Evaluar confianza (capa 2)
        LLM-->>W: ConfidenceNote(header)
        W->>SCH: Validar ConfidenceNote
        SCH-->>W: OK / errores
    end

    W->>W: EventPartitioner (headers + notas)
    W->>CV: cut_rows -> RowCrop (DNI crop, firma ink, repeticion, empty gate)
    CV-->>W: RowCrop[]

    par Filas con concurrencia acotada
        W->>VLM: Extraer fila (capa 1)
        VLM-->>W: ExtractionResult<AttendanceRowExtraction> + logprobs
        W->>TESS: OCR digits-only en dni_crop
        TESS-->>W: tokens DNI
        W->>CV: firma_ink_ratio + repeticion + ink
        CV-->>W: RowEvidence
        W->>W: DeterministicEvidence (DNI triage, RENIEC, email, lexico, split-row)
        W->>W: EvidenceBundle(row)
    end

    W->>LLM: Evaluar confianza por lote de filas (capa 2)
    LLM-->>W: ConfidenceNote[]
    W->>SCH: Validar ConfidenceNote[]
    SCH-->>W: OK / errores

    W->>W: Normalizacion explicita + ConfidencePolicy + Dedup
    W->>FS: bronze.csv + audit.json + events.jsonl (con notas)
    W->>DB: Job -> SUCCEEDED + metricas
    W->>RT: Progreso / completed
    RT-->>ANG: Resultado
```

---

## 9. Criterios de aceptación

1. Existe **un solo extractor** (VLM) y **un solo evaluador** (LLM); ningún componente de Tesseract/OpenCV escribe valores finales por su cuenta.
2. Toda fila/cabecera extraída tiene una `ConfidenceNote` validada por NJsonSchema, con `overall`, `fields`, `flags`, `rationale` y `recommended_action`.
3. El prompt de la capa 2 prohíbe re-extraer y exige citar la evidencia usada; un intento de re-extracción se detecta por schema (`additionalProperties: false`) y se rechaza.
4. Si la capa 2 falla, la extracción del VLM se conserva y se marca `confidence_source = deterministic_fallback`; el job no se pierde.
5. Los conflictos VLM↔Tesseract/OpenCV aparecen como `flags` y reducen la confianza; nunca se resuelven silenciosamente.
6. Las correcciones determinísticas (DNI, RENIEC, correo, cruce DNI↔celular) quedan auditadas como transformaciones posteriores, separadas de la nota de confianza.
7. El `data_contract` sigue cerrando: `total_detectadas == exportadas + vacías + descartadas`.
