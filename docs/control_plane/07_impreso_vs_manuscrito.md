# 07 — Texto impreso vs. texto manuscrito: diseño expandido

> **SUPERSEDIDO por `08_vlm_primera_capa_llm_segunda.md`.**
> Este documento planteaba Tesseract/OpenCV como “verdad” para lo impreso y VLM solo para lo manuscrito, lo que introduce dos criterios de verdad. El criterio vigente es: **VLM = única capa de extracción; LLM = capa de evaluación de confianza; Tesseract/OpenCV = evidencia auxiliar**.

## 1. Principio rector

Las listas de asistencia tienen dos naturalezas de texto muy distintas:

| Naturaleza | Dónde aparece | Lector óptimo | Coste |
|---|---|---|---|
| **Impreso** | Logo, título/banner, rótulos `Fecha:`/`Lugar:`/`Tema:`, cabecera de columnas (`N°`, `NOMBRES Y APELLIDOS`, `DNI`, `FIRMA`, ...), rejilla, pie de página | **TesseractOCR** + OpenCV | Bajo, determinístico |
| **Manuscrito** | Valores de filas (nombre, DNI, cargo, OSPA, caleta, correo, celular, firma), valores manuscritos de cabecera, marcas de repetición | **VLM** (structured output) | Alto, no determinístico |
| **Mixto** | Bloque `Fecha/Lugar/Tema` (rótulo impreso + valor manuscrito), celdas con prellenado impreso + corrección manuscrita | **Híbrido**: Tesseract para el rótulo/estructura + VLM para el valor manuscrito | Medio |

Regla de oro:

> **Nunca mandar al VLM una región que Tesseract puede leer con confianza.**
> **Nunca confiar en el VLM para reconstruir la estructura impresa: la estructura se lee con Tesseract/OpenCV y se le pasa al VLM como contexto.**

Esto ya está implícito en el pipeline Python (`anchor_score_for_rotation`, `_ocr_header_layout`, `_detect_column_schema`, `_find_header_band`, `_labels_from_words`, `cut_rows`), pero el diseño .NET debe hacerlo explícito y explotarlo como optimización de primer nivel.

---

## 2. Taxonomía de regiones y origen de texto

```csharp
public enum TextOrigin { Printed, Handwritten, Mixed, Unknown }

public enum RegionKind
{
    TitleBanner,      // logo + título institucional
    HeaderMetadata,   // bloque Fecha / Lugar / Tema
    ColumnHeader,     // franja de rótulos de columnas
    TableGrid,        // líneas impresas de la tabla
    DataCell,         // celda de fila (mayormente manuscrita)
    SignatureCell,    // celda FIRMA
    Footer            // pie, numeración, texto legal
}

public sealed record PageRegion(
    RegionKind Kind,
    TextOrigin Origin,
    Rect Bounds,
    ReaderChoice Reader,   // Tesseract | OpenCv | Vlm | Hybrid
    double Confidence,
    string Reason);
```

`ReaderChoice` es una decisión auditable: se guarda en `audit.json` para poder explicar por qué una región se leyó con Tesseract o con VLM.

---

## 3. Router de lectores

```mermaid
flowchart LR
    R["Región detectada"] --> O{"¿Origen?"}
    O -->|Printed| T["TesseractOCR<br/>EnginePool / Engine TSV"]
    O -->|Handwritten| V["VLM<br/>NJsonSchema + logprobs"]
    O -->|Mixed| H["Híbrido:<br/>Tesseract rótulo + VLM valor"]
    O -->|Unknown| F["Fallback:<br/>Tesseract primero,<br/>VLM si confianza baja"]
    T --> C["Evidencia impresa:<br/>texto, bbox, confianza"]
    V --> D["Evidencia manuscrita:<br/>campos + logprobs"]
    H --> C
    H --> D
```

### Reglas de decisión

1. **Regiones impresas por construcción** (`TitleBanner`, `ColumnHeader`, `TableGrid`, `Footer`): siempre Tesseract/OpenCV. Nunca VLM.
2. **Regiones manuscritas por construcción** (`DataCell`, `SignatureCell`): VLM, con el contexto impreso (`ColumnHeader`) inyectado como texto.
3. **Regiones mixtas** (`HeaderMetadata`, celdas con prellenado): Tesseract extrae rótulos/estructura; si el valor es legible y válido, se acepta sin VLM; si no, VLM sobre el valor (o sobre la región completa con los rótulos como contexto).
4. **Desconocidas**: Tesseract primero; si la confianza/estructura no alcanza el umbral, VLM.

---

## 4. Workflow expandido (orden optimizado)

| # | Etapa | Camino impreso (barato) | Camino manuscrito (VLM) | Salida |
|---|---|---|---|---|
| 0 | **Ingest & validate** | MIME, tamaño, PDF válido, `pageCount <= 5`, SHA-256, idempotencia | — | `OcrJob` + artefacto |
| 1 | **Render** | MuPDF.NET: `Document.Open` → `LoadPage` → `GetPixmap(Matrix, RGB, false)` → `Pixmap.Samples` → `Mat` BGR | — | `PageImage[]` |
| 2 | **Printed structure pass** | OpenCV: máscara de rejilla, líneas H/V, extensión de tabla, franja de cabecera por intensidad; Tesseract: ancla de orientación (keywords del banner), OCR de cabecera, `column_labels`, `schema_vector`, `dni_col_span`, `firma_col_span` | — | `PageResolution`, `TableLayout`, `PrintedSchema` |
| 3 | **Body-only gates** | OpenCV: `body_ink_ratio` restando rejilla; `pHash`/hash **solo del cuerpo** (sin cabecera ni rejilla) para duplicados y páginas en blanco | — | `isBlank`, `duplicatePages`, `bodyHash` |
| 4 | **Header metadata** | Tesseract lee rótulos `Fecha:`/`Lugar:`/`Tema:` y valores impresos; `SpanishDateParser` valida fecha; si todo válido → aceptar sin VLM | Si hay rótulos pero valores manuscritos/ilegibles, o no hay rótulos: VLM sobre el bloque (o sobre el valor) con los rótulos como contexto; `NJsonSchema` valida `HeaderExtraction` | `PageHeader` |
| 5 | **Event partition** | Solo depende de `PageHeader`; se ejecuta antes de las filas para que cada fila nazca con `event_id` | — | `EventPartition[]` |
| 6 | **Row segmentation** | OpenCV: `cut_rows` usando rejilla impresa; Set-of-Mark; `dni_crop` desde `dni_col_span`; `firma_ink_ratio` desde `firma_col_span`; detección de marca de repetición; gate de fila vacía | — | `RowCrop[]` |
| 7 | **Row extraction** | `PrintedContextPromptBuilder` arma `<column_headers>` desde `PrintedSchema` (texto, no imagen); si faltan etiquetas, fallback a pegar la franja de cabecera | VLM por fila con concurrencia acotada; `NJsonSchema` valida `AttendanceRowExtraction`; logprobs; segunda pasada de arrastre | `AttendanceRowExtraction[]` + `meta` |
| 8 | **Cross-validation impreso↔manuscrito** | Tesseract digits-only sobre `dni_crop`; OpenCV `firma_ink_ratio`; `PrintedOutputValidator` compara campos VLM contra `PrintedSchema` (p. ej. `correo` sin columna CORREO, orden de nombres, ruido de cabecera) | — | flags y notas |
| 9 | **Postprocess / confidence / dedup** | Reglas determinísticas + `F23`/`Fastenshtein`; `Google.OrTools` solo en ETL | — | filas finales |
| 10 | **Bronze output** | CSV + `audit.json` + `events.jsonl`; `data_contract` | — | artefactos |
| 11 | **HITL / Gold** | `staging`/`core`, `ONNX Runtime`, Excel | — | publicación |

### Por qué este orden

- **La estructura impresa se resuelve antes de tocar el VLM**: orientación, tabla, columnas, DNI/FIRMA spans y cabecera salen de Tesseract/OpenCV.
- **El VLM solo recibe lo manuscrito** y recibe la estructura como texto (`<column_headers>`), no como imagen: menos tokens, menos alucinación, más alineación.
- **Event partition antes de row extraction**: no bloquea la extracción y evita recalcular `event_id`.
- **Gates baratos antes de VLM**: página en blanco, fila vacía, cache-hit y duplicado se resuelven sin llamada al modelo.
- **Cross-validation**: el texto impreso actúa como verdad estructural para validar la salida manuscrita.

---

## 5. Optimizaciones específicas (impreso vs. manuscrito)

### 5.1 No gastar VLM en texto impreso
- Orientación: `anchor_score_for_rotation` con Tesseract sobre la franja superior (logo/título).
- Detección de tabla: OpenCV (rejilla, líneas, extensión).
- Esquema de columnas: Tesseract sobre la franja de cabecera + `F23` para keywords difusos (`CORREO`, `CALETA`, `REGION`, `DNI`, `FIRMA`, `APELLIDOS Y NOMBRES`).
- Cabecera `Fecha/Lugar/Tema`: Tesseract primero; VLM solo si el valor es manuscrito o ilegible.
- Ruido de cabecera en el cuerpo: `is_header_noise_row` sobre texto VLM + patrones impresos conocidos.

### 5.2 Pasar la cabecera impresa como texto, no como imagen
- `PrintedContextPromptBuilder.Build(PrintedSchema)` genera:
  ```text
  <column_headers>1. N° | 2. NOMBRES Y APELLIDOS | 3. DNI | 4. CARGO | 5. ORGANIZACION | 6. CALETA-REGION | 7. CORREO | 8. CELULAR | 9. FIRMA</column_headers>
  ```
- El VLM recibe ese texto + el recorte de la fila. Solo si Tesseract no pudo leer al menos 2 etiquetas se pega la franja de cabecera como imagen (fallback del pipeline Python).
- El orden impreso (`APELLIDOS Y NOMBRES` vs `NOMBRES Y APELLIDOS`) se incluye en el prompt para que el VLM sepa cómo separar `apellido_paterno`/`apellido_materno`/`nombres`.

### 5.3 Usar los spans impresos para recortes y verificaciones
- `dni_col_span` (desde la etiqueta impresa `DNI` + líneas verticales) → `dni_crop` → OCR secundario digits-only con Tesseract.
- `firma_col_span` (desde `FIRMA`) → `firma_ink_ratio` → cruce con `tiene_firma` del VLM (R-9).
- `org_col_spans` (desde `ORGANIZACION`/`OSPA`/`INSTITUCION`/`CALETA`/`REGION`) → detección de marca de repetición (R-7) y herencia de fila anterior.
- `correo`/`celular` spans → validación de formato (R-10) y `dni_en_celular`.

### 5.4 Hash y blank gate sobre el cuerpo, no sobre la página completa
- Como la cabecera y la rejilla son **impresas e idénticas entre páginas**, un `pHash` de página completa hace que todas las páginas parezcan duplicadas.
- `BodyContentHasher` calcula el hash y la tinta **después de restar la máscara de rejilla y excluir la franja de cabecera**:
  - `isBlank`: `body_ink_ratio < empty_ink_thresh`.
  - `duplicatePages`: Hamming entre hashes de cuerpo (no de página completa).
- Mantener el `pHash` de página completa solo como métrica de diagnóstico, no como criterio de duplicado.

### 5.5 Validación cruzada impreso→manuscrito
- `PrintedOutputValidator` recibe `AttendanceRowExtraction` + `PrintedSchema`:
  - Si `!HasCorreo` y el VLM devolvió `correo` → marcar `COLUMNA_INEXISTENTE` / anular.
  - Si `!HasDni` y el VLM devolvió `dni_crudo` → aplicar la regla de plantilla sin DNI (mover a celular si aplica).
  - Si `!HasFirma` y `tiene_firma=true` → revisar.
  - Si el texto de nombre coincide con una etiqueta impresa (`NOMBRES Y APELLIDOS`, `LISTA DE ASISTENCIA`, etc.) → `is_header_noise_row`.
  - Si el orden impreso es `NOMBRES Y APELLIDOS`, invertir la asignación de apellidos/nombres si el VLM los devolvió en orden de plantilla.
- `ConfidenceFusion` combina:
  - confianza de Tesseract (impreso),
  - logprobs/priors del VLM (manuscrito),
  - resultado de los cruces (DNI, firma, columnas).

### 5.6 Caché con contexto impreso
- La clave de caché de fila incluye:
  - hash de píxeles del `RowCrop`,
  - `PrintedSchema` (etiquetas y orden),
  - versión del prompt/schema,
  - contexto de arrastre si aplica.
- Si cambia la cabecera impresa (otra plantilla), la caché no se contamina.

### 5.7 Tesseract: `EnginePool` para impreso, `Engine` para TSV
- `EnginePool.ProcessAsync` devuelve texto plano: ideal para ancla, keywords, `body_ink` y validaciones rápidas.
- Para TSV con bbox/confianza (cabecera, columnas, dígitos) usar `Engine` thread-local o `Result.CreateTsvRenderer` / `RenderFormat.Tsv`; el pool no expone `Page`/variables custom.
- `dataPath` = `/usr/share/tessdata` (ya tiene `spa`, `eng`, `osd`); `EngineMode.LstmOnly`; `PageSegMode` según región (`SingleBlock`/`SingleLine` para cabecera y dígitos).

### 5.8 Paralelismo de bajo nivel .NET
- `Parallel.ForEachAsync` por páginas (≤5) y por filas; `SemaphoreSlim`/`RateLimiter` para el VLM; `Channel<T>` para streaming de resultados.
- `ArrayPool<T>`/`RecyclableMemoryStream` para buffers de imagen/JSON; `Span<T>`/`Memory<T>` para conversiones `Pixmap.Samples` → `Mat` y para TSV/CSV.
- `FrozenSet`/`FrozenDictionary`/`SearchValues<char>`/`GeneratedRegex` para keywords, meses, patrones de ruido y validaciones.
- `System.Text.Json` source-gen + `Utf8JsonWriter` para `audit.json`/`events.jsonl`; `XxHash128` para claves de caché.
- `NJsonSchema` genera/valida el schema una vez y lo cachea; no regenerar por fila.

---

## 6. Clases y funciones adicionales (delta sobre el diseño anterior)

| Clase | Responsabilidad | Métodos clave |
|---|---|---|
| `TextOrigin` / `RegionKind` / `PageRegion` | Modelar origen y tipo de cada región | — |
| `RegionPlanner` | Construir el plan de regiones de una página | `Plan(PageImage, TableLayout)` |
| `ReaderRouter` | Elegir lector por región | `Choose(PageRegion)` |
| `PrintedTextReader` | Tesseract sobre regiones impresas | `ReadAsync(Mat, Rect, Psm)`, `ReadTsvAsync(...)` |
| `HandwrittenTextReader` | VLM sobre regiones manuscritas | `ReadRowAsync(RowCrop, PrintedContext)`, `ReadHeaderAsync(...)` |
| `HybridHeaderExtractor` | Tesseract primero, VLM si el valor es manuscrito/ilegible | `ExtractAsync(PageImage, TableLayout)` |
| `PrintedSchemaExtractor` | Etiquetas, orden, presencia y spans de columnas | `Extract(TableLayout)` → `PrintedSchema` |
| `PrintedContextPromptBuilder` | `<column_headers>` desde el schema impreso | `Build(PrintedSchema)` |
| `BodyContentHasher` | Hash/tinta solo del cuerpo sin rejilla/cabecera | `Compute(Mat, TableLayout)` |
| `PrintedOutputValidator` | Validar salida VLM contra el schema impreso | `Validate(AttendanceRowExtraction, PrintedSchema)` |
| `ConfidenceFusion` | Fusionar confianza Tesseract + VLM + cruces | `Fuse(...)` |
| `TesseractEnginePool` | Envolver `EnginePool` y `Engine` TSV | `OcrTextAsync`, `OcrTsvAsync`, `OcrDigitsAsync` |
| `PixmapToMatConverter` | `Pixmap.Samples/Stride/N` → `Mat` sin PNG | `Convert(Pixmap)` |
| `MuPdfRenderer` | Render PDF con MuPDF.NET | `RenderPagesAsync(path, dpi, ct)` |
| `OpenCvImageOps` | Rejilla, tabla, filas, tinta, firma, repetición | `RemoveGrid`, `FindTable`, `CutRows`, `MeasureInk`, `MeasureFirmaInk`, `DetectRepetitionMark` |
| `NJsonSchemaValidator` | Validar JSON del VLM | `Validate<T>(json)` |
| `FuzzyMatcher` | `F23` + `Fastenshtein` | `Ratio`, `PartialRatio`, `TokenSetRatio`, `Distance` |
| `OrToolsSolver` / `OnnxRunner` | ETL: asignación/MILP e inferencia | `SolveAssignment`, `SolveMilp`, `RunAsync` |

---

## 7. Secuencia general actualizada

```mermaid
sequenceDiagram
    autonumber
    participant ANG as Angular externo
    participant API as API .NET
    participant W as JobWorker
    participant PDF as MuPDF.NET
    participant CV as OpenCvSharp
    participant TESS as TesseractOCR
    participant VLM as VLM
    participant SCH as NJsonSchema
    participant FUZ as F23 + Fastenshtein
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
        W->>CV: Rejilla, lineas, extension de tabla
        CV-->>W: TableLayout
        W->>TESS: OCR ancla (banner impreso)
        TESS-->>W: anchor score + texto
        W->>CV: Deskew + body ink + body pHash
        CV-->>W: isBlank, bodyHash
        W->>TESS: OCR franja de cabecera (TSV)
        TESS-->>W: PrintedSchema (labels, orden, spans)
        W->>W: HybridHeaderExtractor
        alt cabecera impresa valida
            W->>W: PageHeader sin VLM
        else valor manuscrito/ilegible
            W->>VLM: Extraer header (con rotulos impresos como contexto)
            VLM-->>W: JSON
            W->>SCH: Validar HeaderExtraction
            SCH-->>W: OK / errores
        end
    end

    W->>W: EventPartitioner (4 casos) + consolidacion
    W->>CV: cut_rows -> RowCrop (DNI crop, firma ink, arrastre, empty gate)
    CV-->>W: RowCrop[]

    par Filas con concurrencia acotada
        W->>FS: Cache lookup (row hash + PrintedSchema + prompt version)
        alt cache hit
            FS-->>W: extraccion cacheada
        else cache miss
            W->>VLM: Extraer fila con <column_headers> impresos
            VLM-->>W: JSON + logprobs
            W->>SCH: Validar AttendanceRowExtraction
            SCH-->>W: OK / errores
            W->>FS: Guardar cache (solo exito)
        end
    end

    W->>TESS: OCR digits-only en dni_crop
    TESS-->>W: tokens DNI
    W->>CV: firma_ink_ratio + marcas de repeticion
    CV-->>W: evidencia visual
    W->>FUZ: Similitud apellidos / entidades / duplicados
    FUZ-->>W: scores
    W->>W: PrintedOutputValidator + Postprocess + Confidence + Dedup
    W->>FS: bronze.csv + audit.json + events.jsonl
    W->>DB: Job -> SUCCEEDED + metricas
    W->>RT: Progreso / completed
    RT-->>ANG: Resultado
```

---

## 8. Edge cases y criterios de aceptación

| Caso | Comportamiento esperado |
|---|---|
| Cabecera 100% impresa | Se acepta con Tesseract; **cero llamadas VLM** para header. |
| Cabecera con rótulos impresos y valores manuscritos | Tesseract lee rótulos; VLM lee solo el valor (o el bloque con rótulos como contexto). |
| Cabecera 100% manuscrita | Tesseract no encuentra rótulos válidos → VLM sobre el bloque completo. |
| Página en blanco (solo plantilla impresa) | `body_ink_ratio` bajo tras restar rejilla → `BLANK`; no se llama al VLM. |
| Dos páginas con la misma plantilla impresa | `bodyHash` distinto si el contenido manuscrito difiere; no se marcan como duplicadas por la cabecera. |
| VLM devuelve texto de la cabecera impresa como dato | `PrintedOutputValidator` / `is_header_noise_row` lo detecta y lo descarta. |
| Plantilla sin columna CORREO/DNI/FIRMA | El schema impreso lo sabe; los campos correspondientes se anulan o redirigen (DNI→celular, etc.). |
| Tesseract falla en la cabecera | Fallback: pegar franja de cabecera al crop de fila y dejar que el VLM lea la cabecera como imagen. |
| Página rotada distinta al lote | La cascada de orientación usa el ancla impresa (Tesseract) + tabla (OpenCV); nunca decide por manuscrito. |
| Foto con sombra/ruido | La rejilla y el ancla impresa siguen siendo la señal; el `body_ink_ratio` se mide tras restar rejilla. |

**Criterios de aceptación:**
1. En una página con cabecera impresa legible, el número de llamadas VLM para header es **0**.
2. El prompt de fila contiene `<column_headers>` derivado de Tesseract; solo se usa imagen de cabecera si Tesseract no detectó ≥2 etiquetas.
3. `duplicatePages` no marca como duplicadas dos páginas con la misma plantilla impresa y distinto contenido manuscrito.
4. `isBlank` no marca como vacía una página con cabecera impresa y sin filas manuscritas.
5. Cada decisión de lector (`Tesseract`/`VLM`/`Hybrid`) queda registrada en `audit.json` con su motivo.
6. El `data_contract` sigue cerrando: `total_detectadas == exportadas + vacías + descartadas`.
