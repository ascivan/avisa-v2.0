# 09 — Revisión de archivos nuevos y ajustes al diseño

Revisión de `scripts/ocr/` y `scripts/` con foco en los archivos más recientes (28-dic-2026).

---

## 1. Inventario de lo más nuevo

| Archivo | Fecha | ¿Relacionado con el pipeline? | Contenido |
|---|---|---|---|
| `scripts/ocr/nuevo bd.ipynb` | 28-dic 14:27 | **Sí (ETL/Gold/BD)** | Cierre operativo Fases I-III: territorio, homónimos, validación de JSON LLM, saneamiento de estructura, FKs, fusión de actores, `ReadOnlyDB`. |
| `scripts/ocr/antiguo bd.ipynb` | 28-dic 12:28 | **Sí (ETL/Gold/BD)** | Versión anterior del mismo trabajo de cierre de BD. |
| `scripts/ocr/validacionVLM.ipynb` | 20-dic 02:03 | **Sí (capa LLM)** | Pipeline unificado por página con VLM/LLM (Gemini 4 vía OpenRouter Batch API) para resolver decisiones humanas de eventos, actores y OSPAs, con `estado`, `recomendacion`, `confianza`, `nota`. |
| `scripts/ocr/Untitled1.ipynb` | 27-dic 15:32 | **Sí (CLI)** | Comando real de ejecución del pipeline OCR. |
| `scripts/_tmp/oauth_gmail.mjs` | 28-dic 15:59 | No | Helper OAuth de Gmail. |
| `scripts/_respaldo_vistas_neon.json` | 28-dic 15:07 | No | Respaldo de vistas Neon. |
| `scripts/pesca_mayorista_sync.ts` | 27-dic 16:06 | No | Sincronización de pesca mayorista desde Drive. |
| `scripts/ocr/src/*.py` | 27-dic 15:32 | **Sí (núcleo OCR)** | Sin cambios respecto a la revisión anterior: 12 módulos (`pipeline`, `preprocess`, `robust_layout`, `segment`, `vlm_client`, `schema`, `event_partition`, `postprocess`, `confidence`, `dedup`, `cache`, `runlog`). |
| `scripts/ocr/export_gephi.py`, `build_duplicate_groups.py` | 27-dic 15:32 | Sí (analítica) | Export a Gephi y componentes conexos de duplicados. |
| `scripts/ocr/out/cierre_fase1..3`, `cierre_mecanico` | 9-10-dic | Sí (operación BD) | Actas de remediación de Neon; no forman parte del runtime OCR. |

---

## 2. `validacionVLM.ipynb`: el patrón real de la capa LLM

Este notebook es la implementación más cercana a la **capa 2 (LLM evaluador)** que diseñamos. No es un simple validador: es un pipeline unificado por página que recibe pendientes de eventos, actores y OSPAs, adjunta la imagen renderizada y devuelve resoluciones con estado y confianza.

### Funciones y clases

| Función / clase | Qué hace | Equivalente en el diseño .NET |
|---|---|---|
| `calcular_max_tokens_pagina(contexto, techo)` | Estima `max_tokens` según nº de eventos/actores/ospas | `TokenBudgetEstimator.Estimate(EvidenceBundle)` |
| `url_render(page)` | Resuelve URL pública de `renders_urls.json` (`p-{page:03d}.png`) | `IRenderUrlResolver.GetPageImageUrl(page)` |
| `EntitySpec` | Declara entidad (eventos/actores/ospas): CSV, PK, campos a resolver, derivador de tokens, schema | `ConfidenceEntitySpec` |
| `UnifiedPipelineConfig` | Config global: entidades, prompts, `batch_chunk_size`, `reasoning_effort`, `temperature`, `seed`, `max_tokens`, `cache_control`, `state_path` | `ConfidenceLayerOptions` |
| `unified_schema()` | Construye JSON Schema con una lista de resultados por entidad | `ConfidenceBatchSchemaBuilder` |
| `_auth_headers()` | Cabecera `Authorization: Bearer` de OpenRouter | `IOpenRouterAuth` |
| `_limpiar_para_json(valor)` | Convierte NaN/Inf/numpy a JSON válido | `JsonSanitizer` |
| `cargar_pendientes(spec)` | Carga CSV de salida o entrada y filtra `requiere_revision == "SI"` sin `decision_humana` | `PendingDecisionLoader` |
| `construir_mensaje_unificado(...)` | Arma `system` (prompt + manual OCR con `cache_control: ephemeral`), `user` (contexto JSON + imagen URL + TASK al final), `response_format` json_schema strict, `reasoning.effort`, `seed`, `temperature`, `max_tokens` | `ConfidencePromptBuilder.BuildBatchRequest` |
| `construir_requests_unificados(...)` | Agrupa tokens por página y genera **1 request por página** | `PageBatchPlanner.Plan` |
| `enviar_batch(...)` | `POST /api/v1/batches` con reintentos 429/5xx | `IBatchLlmClient.SubmitAsync` |
| `esperar_batches(...)` | Polling de batches con backoff, timeout y progreso | `IBatchLlmClient.WaitAsync` |
| `parsear_resultados_unificados(...)` | Desempaqueta `choices[0].message.content` por `custom_id` | `BatchResultParser` |
| `votar_ponderado(...)` | Voto ponderado por confianza si hay múltiples respuestas | `WeightedVoter` |
| `agregar_por_entidad(...)` | Agrega resoluciones por entidad, detecta desacuerdos, recomendación más conservadora | `ConfidenceAggregator` |
| `_split_pipe`, `_parse_paginas` | Parseo de listas `a|b` y rangos `1-3, 5` | `TokenListParser` |
| `_campo_estado_schema`, `_columnas_resueltas_schema`, `_item_resolucion_schema` | Schemas de `valor/estado`, `columnas_resueltas`, `recomendacion`, `confianza`, `nota` | `ConfidenceNoteSchema` |
| `derivar_tokens_eventos/actores/ospas/lugares` | Derivación de tokens y contexto por página desde `row_id`, `id_evento_pagina`, `paginas` | `EvidenceTokenDeriver` |
| `REGLAS_ESTADO` | Define `confirmado`, `corregido`, `ilegible`, `ausente`, `no_aplica` y `auto_ok`, `parcial`, `requiere_humano`, `bloqueado` | `ConfidenceStateRules` |
| `MANUAL_OCR` | Manual de lectura (fechas, nombres, DNI, OSPA) cacheable | `DomainReadingGuide` |
| `SYSTEM_PROMPT_UNIFICADO`, `TASK_TEMPLATE_UNIFICADO` | Prompts de auditoría | `ConfidencePromptBuilder` |
| `ENTIDADES`, `PIPELINE_CONFIG` | Configuración concreta de eventos/actores/ospas | `ConfidenceLayerOptions` |

### Esquema de salida que ya usa el proyecto

Por campo:
```json
{ "valor": "...", "estado": "confirmado|corregido|ilegible|ausente|no_aplica" }
```
Por ítem:
```json
{
  "columnas_resueltas": { "campo": { "valor": "...", "estado": "..." } },
  "recomendacion": "auto_ok|parcial|requiere_humano|bloqueado",
  "motivo_recomendacion": "...",
  "confianza": 0.0,
  "nota": "..."
}
```

**Implicación para el diseño:** `ConfidenceNote` debe soportar este vocabulario (o mapearlo explícitamente) para no inventar un segundo lenguaje de confianza. Recomendación: conservar `estado` por campo y `recomendacion` global, y añadir `overall_score`/`rationale` como campos derivados.

### Patrones de infraestructura que conviene adoptar

1. **Batch API + polling + estado persistido** (`.batch_state_unificado.json`): reanudar sin duplicar costos.
2. **Prompt caching** (`cache_control: ephemeral`) para system prompt + manual OCR.
3. **`response_format` json_schema strict** con `additionalProperties: false`.
4. **`reasoning.effort`, `seed`, `temperature=0`, `max_tokens` estimado** por carga.
5. **1 request por página** agrupando entidades, en vez de 1 por fila.
6. **Voto ponderado y recomendación más conservadora** cuando hay varias respuestas.
7. **Imagen por URL pública** (`renders_urls.json`) en vez de base64 cuando el proveedor lo permite.

---

## 3. `nuevo bd.ipynb`: validación ETL/Gold que debe reflejarse en .NET

No es OCR, pero define reglas de validación y confianza que el ETL .NET debe replicar.

| Función / clase | Qué hace | Equivalente .NET |
|---|---|---|
| `q_df`, `exec_sql`, `cargar_mapa_catalogo` | Helpers SQL/psycopg2 | `Npgsql`/`Dapper` helpers |
| `CasoTerritorioResolved`, `build_territorio_lookup`, `_extract_bridge_dep_and_flag`, `retarget_fk_rows`, `discover_referencing_fks` | Resolución de territorio y re-apuntado de FKs | `TerritoryResolver`, `ForeignKeyRetargeter` |
| `texto_a_jsonb_lista` | Convierte texto multilínea en JSONB lista | `JsonbListParser` |
| `detectar_nan_en_texto_raw`, `buscar_anomalias_valores`, `auditar_archivo` | Auditoría de JSON LLM (NaN/Inf, valores anómalos) | `LlmOutputAuditor` |
| `sanear_estructura`, `validar_integridad_y_contexto`, `_chequear_fks` | Saneamiento y validación de integridad referencial | `PayloadSanitizer`, `ReferentialIntegrityValidator` |
| `normalizar_texto` | Normalización sin tildes/minúsculas | `TextNormalizer` |
| `UbicacionUbigeo`, `ResultadoTerritorioItem`, `ResultadoHomonimo`, `ResultadoAnomaliaNaturaleza`, `ResultadoAlertaSinTexto`, `ResultadoDemandaHuerfana`, `ResultadoCompromisoSinDemanda`, `ResultadoCasoIncompleto`, `ResultadoOrganizacionIncompleta`, `ResultadoHitoRedaccion` | Modelos Pydantic de salida LLM con `Confianza = Literal["alta","media","baja"]` | `ConfidenceLevel` + records de ETL |
| `validar_ubigeo_item` | Valida jerarquía región→provincia→distrito y manda `confianza=baja` a revisión humana | `UbigeoHierarchyValidator` |
| `fusionar_actor_en_maestro` | Fusión de actores | `ActorMerger` |
| `item_02_reasignar_duplicados_fase52`, `item_05_event_trigger`, `item_07_propagar_caso_demandas_desde_alerta`, `item_08_reenumerar_cronologia`, `item_09_limpiar_alertas_bis_huerfanas`, `item_10a/b`, `item_11`, `item_12`, `item_15`, `item_19_21`, `item_22`, `item_23`, `item_26` | Remediación de BD por ítems | `ClosureTask` por ítem (scripts operativos, no runtime) |
| `ReadOnlyDB` | Acceso de solo lectura con introspección de esquema | `ReadOnlyDbSession` |

**Implicación para el diseño:** unificar el vocabulario de confianza (`alta/media/baja` o `0..1` + `estado`) y reutilizar las validaciones de integridad (UBIGEO, FKs, NaN/Inf) como parte del `ConfidencePolicy`/`GoldPublisher`, no como lógica dispersa.

---

## 4. `Untitled1.ipynb`: CLI real del pipeline

```bash
.venv/bin/python src/pipeline.py "listas/7. Pota.pdf" \
  --refresh --out salida.csv --batch-rotation 90 \
  --workers 8 --header-workers 16 \
  --log-dir logs --cache-dir .ocr_cache --non-interactive
```

**Implicación:** el CLI .NET debe conservar estos flags (`--out`, `--batch-rotation`, `--workers`, `--header-workers`, `--log-dir`, `--cache-dir`, `--refresh`, `--non-interactive`) para no romper scripts/operación existentes.

---

## 5. Hallazgos de seguridad (importante)

Al revisar los notebooks nuevos aparecieron secretos expuestos:

1. **`scripts/ocr/validacionVLM.ipynb`** tiene una **API key de OpenRouter hardcodeada** en la celda 1 (`OPENROUTER_API_KEY = "sk-or-v1-..."`).
2. **`scripts/ocr/nuevo bd.ipynb`** tiene la contraseña de Neon expuesta en la salida de error de una celda (`postgresql://neondb_owner:npg_...@...`), aunque la celda 0 la muestra enmascarada.
3. **`scripts/ocr/.venv/.../deeppresenter/config.yaml`** contiene otra API key de OpenRouter (dependencia de terceros dentro del venv; no es código del repo, pero conviene limpiar/rotar).

**Acciones recomendadas:**
- Rotar la API key de OpenRouter y la contraseña de Neon.
- Mover ambos a variables de entorno / gestor de secretos.
- Limpiar los notebooks (y su historial de ejecución) antes de commitear.
- Añadir un `.gitignore`/pre-commit que bloquee `sk-or-v1-` y `postgresql://` con credenciales.

---

## 6. Ajustes concretos al diseño .NET

1. **Capa 2 con modo batch y modo síncrono:**
   - `IBatchLlmClient` (submit/poll/state) + `ILlmClient` (single call).
   - `BatchConfidenceAssessor` con `state_path` para reanudar sin duplicar costos.
   - `ConfidencePromptBuilder` con `cache_control: ephemeral` para system + manual OCR.
   - `TokenBudgetEstimator` para `max_tokens` por página.
2. **`ConfidenceNote` alineado al vocabulario existente:**
   - `FieldState`: `confirmado | corregido | ilegible | ausente | no_aplica`.
   - `Recommendation`: `auto_ok | parcial | requiere_humano | bloqueado`.
   - `ConfidenceLevel`: `alta | media | baja` + `score` 0..1.
   - `motivo`/`nota`/`rationale`.
3. **`EvidenceBundle` con referencia a imagen pública** (`ImageUrl`/`ImageRef`) y contexto por página, para que el LLM pueda ver la página como en `validacionVLM.ipynb`.
4. **Agregación y voto ponderado** si se piden múltiples muestras por ítem; recomendación más conservadora.
5. **Validación de salida LLM** con `NJsonSchema` (`additionalProperties: false`) y auditoría de NaN/Inf/valores anómalos antes de persistir.
6. **ETL/Gold:** reutilizar `ConfidenceLevel` y las validaciones de integridad (UBIGEO/FK/NaN) del notebook `nuevo bd.ipynb`.
7. **CLI:** mantener los flags actuales del pipeline.

---

## 7. Criterios de aceptación de esta revisión

1. Ningún secreto (`sk-or-v1-`, DSN con contraseña) queda en notebooks o scripts versionados.
2. `ConfidenceNote` usa el mismo vocabulario que `validacionVLM.ipynb` (`estado`, `recomendacion`, `confianza`, `nota`) o un mapeo documentado.
3. La capa 2 soporta batch API con estado persistido y prompt caching.
4. El CLI .NET acepta los mismos flags que `Untitled1.ipynb`.
5. Las validaciones de integridad del ETL (`validar_ubigeo_item`, `sanear_estructura`, `_chequear_fks`) tienen equivalente .NET antes de publicar Gold.
