# Pipeline de OCR para listas de asistencia (PRODUCE / OAIPCS)

Pipeline para convertir las "Listas de Asistencia" manuscritas (PDF escaneado)
en un CSV estructurado, usando **`qwen/qwen3-vl-30b-a3b-instruct`** como VLM
de lectura por fila, con preprocesamiento robusto por página (cascada de
rotación + fingerprint de esquema difuso agrupado en table-type runs),
partición de eventos, guardrails peruanos (DNI/celular/RENIEC) y
deduplicación por embeddings — corrido y depurado contra el PDF de muestra
real de 15 páginas, con la última ronda de robustez (`robust_layout.py`,
ahora integrada en `pipeline.py`) validada con un lote sintético.

---

## 1. Crítica del diseño original (conversación con Gemini)

Lo que el diseño previo acertó y se mantiene:
- La arquitectura general en 3 etapas (layout/recorte determinístico →
  reconocimiento VLM con esquema estructurado → post-procesamiento
  determinístico) es la correcta para este dominio. No hay razón para
  cambiarla.
- Pegar el encabezado de columnas impreso encima de cada fila recortada (en
  vez de enviar celdas aisladas) sigue siendo la decisión correcta: evita que
  el VLM pierda la alineación cuando un nombre invade la columna vecina.
- Los guardrails de dominio peruano (DNI de 7/8/9 dígitos, dígito
  verificador RENIEC, DNI escrito por error en la celda de CELULAR, léxico
  de apellidos) son acertados y se implementaron tal cual, con una corrección
  de enfoque (ver más abajo).
- El árbol de decisión de 4 casos para fusionar tablas por fecha/lugar/tema
  (incluida la fusión "año corregido" para el caso página 7) es correcto y
  **se confirmó exactamente** contra la anomalía real del documento.

Lo que se cambió, y por qué:

| Idea original | Problema | Cambio |
|---|---|---|
| Detectar rotación por página con OSD genérico (Tesseract OSD / clasificador de orientación) | **Falso.** Al correrlo contra las 15 páginas reales, Tesseract OSD dio confianzas de 0.38–6.3 (inservibles) y osciló entre 90°/270° en páginas que son visualmente idénticas en orientación. El documento es >90% manuscrito: el OSD depende de estructura de texto impreso, que aquí es minoritaria. Además, la hipótesis "páginas 1-4 rotadas, 5-13 no" resultó **falsa**: las 15 páginas tienen la misma rotación. | Detección por anclaje: recortar solo la franja superior (donde siempre va el logo/título impreso), probar las 4 rotaciones de esa franja, puntuar por palabras clave OCR. Confirmado: rotación=90° CCW en las 15 páginas, con score de anclaje estable (2-3), vs. el ruido del OSD. |
| Umbral de "página casi en blanco" sobre la tinta de toda la página | **Falso.** La plantilla vacía (logo + título + rejilla impresa) tiene casi la misma relación de tinta que una página llena (~0.09–0.12 en ambos casos). La página 15, realmente en blanco, no se distinguía. | Medir tinta solo en el cuerpo de la tabla (debajo del encabezado) y **restando la máscara de líneas de rejilla** antes de medir. Con eso, la página 15 cae a 0.004 vs. un mínimo de 0.013 en páginas llenas — margen 3x, umbral seguro en 0.007. |
| "Las dos primeras líneas detectadas delimitan la franja de encabezado" | **Falso.** La franja de encabezado es un rectángulo sólido; su borde superior no siempre genera una línea nítida detectable por morfología de líneas finas, así que el recorte terminaba pegando el bloque Fecha/Lugar/Tema a la fila de datos. | Detectar la franja oscura **por intensidad de fila** (gris promedio bajo, de forma continua), no por líneas. Confirmado visualmente: el recorte de fila ahora muestra exactamente la cabecera de columnas pegada sobre la fila de datos correspondiente. |
| Binarización para detectar líneas de rejilla | Con umbral de Otsu global, el rectángulo oscuro del encabezado domina el histograma y las líneas delgadas de rejilla casi desaparecen (de 10 líneas reales a 2 detectadas). | Umbral adaptativo (`adaptiveThreshold`), que sí recupera las 10 líneas reales, igual que la inspección manual. |
| Fusionar duplicados por una sola cadena de texto (nombre+DNI+organización) en un embedding | Cuando el DNI tiene un dígito ilegible (`?`) o falta la organización, la cadena concatenada diluye la señal: un caso real (mismo nombre con una letra de diferencia, mismo DNI salvo un dígito ilegible) dio similitud coseno 0.67 — por debajo de cualquier umbral razonable. | Separar la señal de **nombre** (embedding) de la señal de **DNI** (similitud por posición con comodín `?`) y combinarlas con un peso, exigiendo un piso mínimo en cada una. El mismo caso de prueba ahora da 0.92. |
| OpenCV: agrupar líneas horizontales por proximidad de 5px únicamente | Dos detecciones de la misma línea física separadas por ~13px sobrevivían como "línea" aparte, inflando el conteo de filas y arrastrando la mediana de alturas usada para el guardrail de "fila fusionada". | Segunda pasada de fusión con separación mínima configurable (40px a 200 DPI) **antes** de aplicar el guardrail de altura 1.7×mediana. |

### Segunda ronda de robustez: `robust_layout.py` (ahora integrado en `pipeline.py`)

Al inspeccionar las 15 páginas reales completas aparecieron dos problemas que
la primera ronda (tabla de arriba) no cubría, porque asumía implícitamente
"una sola rotación por lote" y "un solo fingerprint de esquema por keyword
exacta":

1. **Rotación por página, no por lote.** `preprocess.anchor_based_orientation`
   detecta bien la rotación de la franja superior, pero `process_batch` solo
   la usa como *advertencia* cuando difiere de `batch_fixed_rotation`: nunca
   prueba una rotación distinta para esa página. Si una página suelta del
   lote viene rotada distinto al resto (encuadernado al revés, hoja repuesta,
   etc.), `batch_fixed_rotation` la fuerza igual y la tabla sale ilegible.
2. **3 variantes reales de columnas, no 2.** Páginas 1–4 usan 9 columnas (con
   `CORREO`), páginas 5–13 usan 8 columnas (`CARGO`/`INSTITUCIÓN`, sin
   `CORREO`), y páginas 14–15 renombran `CALETA-REGIÓN` a solo `REGIÓN`. El
   fingerprint de una sola keyword exacta de `segment.py` ya resuelve
   `CORREO` vs. `CALETA`, pero no distingue la tercera variante, y además el
   score difuso (`rapidfuzz`) **oscila** entre páginas de la *misma* plantilla
   real (ej. 71.0 vs. 73.3 en el mismo keyword, páginas 5 y 8) — una
   comparación por igualdad exacta entre fingerprints consecutivos
   "parpadearía" un cambio de plantilla falso en casi cada página.

`robust_layout.py` resuelve ambos puntos y **ya está integrado en
`pipeline.py`** (antes vivía como módulo aparte, sin usarse en `run()`):

- `resolve_page_orientation`: cascada que prueba rotaciones en orden de
  probabilidad y exige **dos señales independientes** (keyword de anclaje +
  estructura de tabla detectada) antes de aceptar una; si ninguna de las 4
  rotaciones produce ninguna señal, la página se marca `UNRESOLVED_PASS`
  (se salta de la extracción y queda señalada para revisión manual, nunca se
  fuerza una rotación adivinada).
- `compute_schema_vector` / `group_table_type_runs`: fingerprint
  multi-keyword difuso (diccionario `SCHEMA_KEYWORDS`, fácil de extender) más
  comparación por **distancia de Hamming tolerante** (umbral 2 de 12
  keywords) en vez de igualdad exacta — absorbe el "parpadeo" de OCR entre
  páginas de la misma plantilla real sin dejar de detectar un cambio
  genuino, y agrupa el lote en *table-type runs* (qué tipo de tabla y por
  cuántas páginas se extiende).
- En `pipeline.run()`, `partition_events` ahora se llama **una vez por cada
  table-type run** (no una vez para todo el lote), con los `event_id`
  renumerados con un offset acumulado entre runs, para que la partición de
  eventos por fecha nunca fusione páginas a través de un cambio real de
  plantilla.
- El `audit.json` ahora incluye `unresolved_pages` y `table_type_runs`
  (run_id, label, páginas, fronteras de baja confianza) además de los campos
  ya existentes.

Esta integración se probó con un lote sintético (`--mock`, varias rotaciones
y esquemas de columna simulados) para confirmar que el cableado end-to-end no
rompe nada: la cascada de rotación corrige correctamente una página rotada
distinto al resto del lote, las páginas en blanco siguen sin disparar
`UNRESOLVED_PASS`, y la numeración de `event_id` entre runs no choca. No se
pudo re-ejecutar contra el PDF real de 15 páginas en este entorno (no está
disponible aquí); antes de usar esto en producción, correr de nuevo
`--mock` contra ese PDF y confirmar que `table_type_runs` reproduce las 3
plantillas documentadas arriba (páginas 1-4 / 5-13 / 14-15).

### Elección de modelo: `qwen/qwen3-vl-30b-a3b-instruct`
Es un VLM MoE disperso (30B totales / ~3B activos por token): más capacidad
de seguimiento de instrucciones y de grounding visual que los modelos densos
7-8B discutidos antes, sigue siendo *open-weight* y auto-hospedable (vLLM /
Ollama / SGLang lo soportan), por lo que se mantiene en el "Tier 2" de la
taxonomía usada en la conversación previa (no es un modelo Tier 1 cerrado vía
API). Soporta system prompt libre, JSON-schema guiado y ejemplos few-shot —
justo la capacidad que la conversación previa identificó como imprescindible
y que modelos "Tier 3" especializados (Chandra, DeepSeek-OCR2, CHURRO) **no**
tienen.

---

## 2. Qué se validó contra el PDF real (no solo en el papel)

Todo lo siguiente se ejecutó contra `doc03927020261211092041.pdf` (15
páginas reales) dentro de este entorno:

1. **Rotación**: las 15 páginas tienen metadato PDF `/Rotate = 0` (inútil) y
   son visualmente idénticas en orientación (90° CCW para quedar verticales).
   Confirmado por inspección visual y por el detector de anclaje.
2. **Página en blanco**: la página 15 (plantilla vacía) se detecta
   correctamente tras excluir la rejilla impresa de la medición de tinta.
3. **Segmentación de filas**: conteos de fila por página (6, 7, 9, 9, 12×10,
   en blanco) coinciden con el conteo visual manual en las páginas
   verificadas (p. ej. 6 nombres en la página 1).
4. **Recorte fila+encabezado**: verificado visualmente — el recorte final
   muestra la cabecera de columnas correcta pegada sobre los datos de la fila
   (ver sección de debugging arriba).
5. **Partición de eventos**: probado con los valores reales transcritos de
   las páginas 1-14, incluida la anomalía real de la página 7
   (`24.11.2020` vs. el evento circundante `24-NOV-2026`, mismo
   Lugar/Tema) → se fusiona correctamente con advertencia
   `HEADER_YEAR_CORRECTED`, sin perder los casos "sin fecha" (páginas 2-4).
6. **Guardrails DNI/celular**: probado con el caso real resaltado en amarillo
   en la página 14 (mismo número `15713527` en las columnas DNI y CELULAR) →
   se marca `DNI_COPIED_TO_PHONE` y se limpia la celda de celular.
7. **Dígito verificador RENIEC**: función pura, probada con valores
   sintéticos (no depende de ningún dato ambiguo).
8. **Léxico de apellidos**: probado con errores de transcripción plausibles
   (`TOLLEDO`→`TOLEDO`, `HVAMAN`→`HUAMAN`), distancia de edición 1.
9. **Deduplicación por embeddings**: probado con 3 escenarios —
   mismo DNI/orden de nombre invertido (coincide por `EXACT_DNI`), mismo
   nombre con 1 dígito de DNI ilegible (coincide por `FUZZY_NAME_DNI`,
   score 0.92), y un *false positive trap* (nombre parecido, DNI distinto, no
   debe coincidir) → el sistema NO lo marca como duplicado.
10. **Guardrail de páginas casi en blanco**: el mismo umbral de tinta de (2)
    cubre tanto el caso "100% blanco" como "casi blanco" (p. ej. un escaneo
    mayormente en blanco por error) porque es un umbral continuo, no una
    detección binaria de "ceros exactos".
11. **Pipeline end-to-end**: corrido en modo `--mock` (sin llamadas de red)
    contra las 15 páginas reales → 151 filas extraídas de 14 páginas no
    vacías, CSV y JSON de auditoría generados sin errores, tras corregir dos
    bugs de robustez encontrados en el camino (ver abajo).

12. **Integración de `robust_layout.py` en `pipeline.py`**: probada en modo
    `--mock` contra un lote sintético con una página rotada distinto al resto
    y una página en blanco intercalada → la cascada de rotación recupera la
    orientación correcta de la página suelta, las páginas en blanco y
    `UNRESOLVED_PASS` se excluyen correctamente de la extracción y los
    eventos, y los `event_id` de runs sucesivos quedan numerados sin choques
    (ver sección "Segunda ronda de robustez" arriba). Pendiente: re-confirmar
    contra el PDF real de 15 páginas.

### Bugs de robustez encontrados solo al correr el pipeline completo
- **Inconsistencia de variable de entorno entre `vlm_client.py` y
  `dedup.py` al usar OpenRouter**: `vlm_client.VLMConfig` ya apuntaba a
  OpenRouter por defecto y leía `OPENROUTER_API_KEY`, pero
  `dedup._try_remote_embeddings` solo miraba `OPENAI_BASE_URL`/
  `OPENAI_API_KEY` — con solo `OPENROUTER_API_KEY` exportada (el caso de uso
  más directo), la extracción por fila funcionaba pero la deduplicación caía
  siempre al fallback TF-IDF local sin avisar por qué. Se corrigió para que
  `dedup.py` siga exactamente el mismo orden de variables que
  `vlm_client.py` (ver sección 4, Opción A).
- `TfidfVectorizer` lanza `ValueError: empty vocabulary` si **todas** las
  filas del lote llegan con nombre vacío (no solo un artefacto del modo
  mock: un lote real lleno de filas "solo firma, sin nombre" cae en el mismo
  camino). Se blindó para devolver una matriz de ceros en ese caso en lugar
  de abortar el lote completo.

---

## 3. Arquitectura final

```
PDF
 │
 ▼
[preprocess.py]   render a imagen (pdf_to_raw_images)
 │
 ▼
[robust_layout.py]  POR PÁGINA: cascada de rotación (anclaje + tabla, 2
                  señales independientes) con fallback UNRESOLVED_PASS →
                  gate de página en blanco → fingerprint de esquema
                  multi-keyword difuso + agrupación en table-type runs
                  (Hamming-tolerante) → resolve_batch_layout()
 │
 ▼
[segment.py]      (usado dentro de robust_layout.py y por cut_rows) franja de
                  encabezado por intensidad → líneas de rejilla (umbral
                  adaptativo + fusión min-altura) → recorte de fila con
                  header pegado encima + padding vertical 12% → re-split de
                  filas sospechosas de estar fusionadas
 │
 ▼
[vlm_client.py]   qwen/qwen3-vl-30b-a3b-instruct, JSON guiado por schema.py,
                  temperature=0, logprobs activados
 │
 ▼
[event_partition] Pass A (literal) + Pass B (normalizado) del encabezado →
                  árbol de 4 casos (fecha exacta / sin fecha+mismo schema /
                  fecha distinta+mismo lugar-tema → año corregido / evento
                  distinto), llamado UNA VEZ POR table-type run (pipeline.py),
                  con event_id renumerado por offset acumulado entre runs
 │
 ▼
[postprocess.py]  triage DNI 7/8/9 dígitos, cruce DNI↔celular, dígito
                  verificador RENIEC, léxico de apellidos
 │
 ▼
[confidence.py]   score por fila → VERIFICADO / REVISION_SUGERIDA /
                  ALERTA_CRITICA
 │
 ▼
[dedup.py]        bloqueo por DNI exacto + similitud de embeddings de
                  nombre (orden-invariante) combinada con similitud de DNI
                  con comodín → columna `posibles_duplicados`
 │
 ▼
[pipeline.py]     CSV final + audit.json
```

---

## 4. Uso

```bash
pip install -r requirements.txt

# Prueba de plumbing sin ningún modelo (recomendado primero):
python src/pipeline.py entrada.pdf --out salida.csv --mock --batch-rotation 90
```

**Opción A — OpenRouter (por defecto, solo necesitas una API key):**
`vlm_client.VLMConfig` ya apunta a `https://openrouter.ai/api/v1` por
defecto, así que no hace falta tocar `OPENAI_BASE_URL`:

```bash
export OPENROUTER_API_KEY="sk-or-v1-..."
python src/pipeline.py entrada.pdf --out salida.csv --batch-rotation 90
```

`dedup.py` también detecta `OPENROUTER_API_KEY` automáticamente y usa
embeddings reales (`qwen/qwen3-embedding-0.6b` vía el endpoint
`/embeddings` de OpenRouter) en vez del fallback TF-IDF local — no hace
falta configurar nada aparte. Para usar otro modelo servido en OpenRouter
(debe soportar imagen + `response_format` JSON-schema):

```bash
export OCR_VLM_MODEL="otro/modelo-vision-en-openrouter"
```

**Opción B — servidor propio (vLLM/Ollama sirviendo
`qwen/qwen3-vl-30b-a3b-instruct`):**

```bash
export OPENAI_BASE_URL="http://localhost:8000/v1"
export OCR_VLM_MODEL="qwen/qwen3-vl-30b-a3b-instruct"
export OCR_EMBEDDING_MODEL="qwen/qwen3-embedding-0.6b"
python src/pipeline.py entrada.pdf --out salida.csv --batch-rotation 90
```

`--batch-rotation 90` ya **no fuerza** la rotación de todo el lote: ahora es
solo la rotación *preferida* que la cascada de `robust_layout.py` prueba
primero por página (más rápido cuando acierta), pero si una página puntual no
valida con esa rotación (sin anclaje + sin tabla), se siguen probando las
otras 3 automáticamente antes de marcarla `UNRESOLVED_PASS`. Si se omite
(`None`), cada página prueba las 4 rotaciones en el orden por defecto
0/90/180/270.

## 5. Lo que falta para producción (no se puede simular en este sandbox)

- **Llamadas VLM reales**: este entorno no tiene salida de red hacia ningún
  servidor de inferencia, así que `vlm_client.py` y el modo real de
  `pipeline.py` no se pudieron ejecutar aquí — sí se probó toda la lógica
  determinística que los rodea.
- **Léxico de apellidos real**: el incluido en `postprocess.py` es una
  muestra ilustrativa de ~20 apellidos. Reemplazar con una lista real
  RENIEC/INEI de frecuencia de apellidos peruanos.
- **Recognizer secundario de dígitos** (PaddleOCR u otro) para el consenso
  dual mencionado en el diseño original — el gancho existe en
  `confidence.classify(dual_ocr_digit_conflict=...)` pero no está conectado.
- **Conjunto gold-standard** de 50-100 filas verificadas a mano para calibrar
  los umbrales de confianza contra error real, no solo contra casos
  sintéticos.
- **Extracción real de encabezado (Pass A/B)**: en `pipeline.py` está
  estructurado pero usa valores `None` en modo mock; en producción debe
  llamar al VLM con `HeaderExtractionLiteral`/`HeaderExtractionNormalized`
  de `schema.py`.
- **Re-validar `robust_layout.py` contra el PDF real de 15 páginas**: la
  integración de la cascada de rotación y los table-type runs en
  `pipeline.py` solo se probó aquí con un lote sintético (ver "Segunda ronda
  de robustez" arriba); falta confirmar contra el documento real que
  `table_type_runs` reproduce exactamente las 3 plantillas documentadas
  (páginas 1-4 / 5-13 / 14-15) y que ninguna página real queda
  `UNRESOLVED_PASS` de forma inesperada.
