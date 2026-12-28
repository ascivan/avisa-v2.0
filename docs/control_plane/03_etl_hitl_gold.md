# AVISA · Control Plane .NET — ETL HITL, Resolución de Entidades y Gold

**Estado:** diseño propuesto (documento de arquitectura; no modifica código de aplicación).
**Fecha:** 2026-12-28
**Alcance:** migración del ETL post-OCR de `pipeline_integrado_avisa.py` a módulos .NET 10, con HITL persistente, resolución de actores/OSPAs, benchmarks, Gold, Excel y publicación a PostgreSQL/Neon.
**Base verificada del repo:** `pipeline_integrado_avisa.py` (5 448 líneas), `scripts/ocr/src/pipeline.py` (`CSV_FIELDS`, líneas 84-91), `migration/105_eventos_asistencia.sql`, `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql`, `docs/control_plane/04_seguridad_observabilidad_deploy.md`, CSV de validación resueltos en `scripts/ocr/`.

> **Regla de evidencia:** lo que existe en el repo se cita con archivo y línea. Lo que es una propuesta de este documento se marca como **propuesto**. En particular, el script verificado **no abre una conexión a PostgreSQL**: correlaciona contra dumps CSV (`actores_pii_final.csv`, `organizaciones_pii.csv`) y deja columnas de correlación; la publicación a `core.*` es un módulo nuevo que este documento define.

---

## 0. Resumen ejecutivo y hechos verificados

### 0.1 Qué hace hoy `pipeline_integrado_avisa.py`

El script es un ejecutable de principio a fin (no tiene `main`; las llamadas están al final, líneas 5403-5448). Su flujo real es:

```mermaid
flowchart TD
    A["salida_pdf24.csv<br/>28 columnas CSV_FIELDS"] --> B["Fases 0-4 HITL<br/>phase0_1_silver_base<br/>lexicones + actores provisionales<br/>phase2/3/4 propuestas"]
    B --> C["validacion_eventos.csv<br/>validacion_actores_ambiguos.csv<br/>validacion_ospas.csv"]
    A --> D["Arquitectura campeona<br/>run_champion_pipeline<br/>Track A/B, 2 pasadas"]
    D --> E["validacion_actores_campeon.csv<br/>validacion_ospas_campeon.csv"]
    E --> F["Resolución VLM externa<br/>(archivos *_resuelto.csv)"]
    F --> G["Gold fases 5-7<br/>run_gold_fases_5_a_7"]
    A --> H["Benchmarks A1/A2/B1<br/>auditoría DNI<br/>costos OCR empíricos"]
    P["actores_pii_final.csv (22 cols)<br/>organizaciones_pii.csv (48 cols)"] --> G
    G --> I["dim_eventos.csv / dim_actores.csv / dim_ospas.csv<br/>fact_asistencias.csv / quarantine_registros.csv"]
    G --> J["base_integrada_gold_avisa-v2.xlsx<br/>13 hojas"]
    G --> K["columnas pg_correlacion_estado<br/>pg_actor_uid / pg_org_actor_uid"]
    K -.->|publicación no implementada en el script verificado| L[("core.evento / core.evento_asistencia<br/>core.actores / core.organizaciones")]
```

Hechos relevantes:

| Tema | Evidencia verificada | Consecuencia de diseño |
|---|---|---|
| Entrada | `salida_pdf24.csv` con 28 columnas definidas en `scripts/ocr/src/pipeline.py:84-91` (`row_id`, `page`, `event_id`, `fecha_evento`, `lugar_evento`, `tema_evento`, `numero_fila`, `apellido_paterno`, `apellido_materno`, `nombres`, `texto_crudo`, `dni_final`, `dni_status`, `tipo_doc`, `cargo`, `organizacion_ospa`, `institucion`, `ubicacion`, `correo`, `celular_final`, `tiene_firma`, `dni_copiado_a_celular`, `observacion_visual`, `estado_confianza`, `dni_score`, `name_score`, `posibles_duplicados`, `advertencias`). | El contrato de entrada es estable; el ETL no debe reinterpretar columnas ni convertir vacíos a `NA`. |
| Fases HITL | `phase0_1_silver_base` (288-339), `phase2_build_hitl_eventos` (341-475), `build_onomastic_lexicons` (477-495), `detect_row_name_anomalies` (497-535), `assign_provisional_actors` (537-582), `phase3_build_hitl_actores` (597-712), `phase4_build_hitl_ospas` (714-924). | Son reglas determinísticas y reutilizables 1:1; la persistencia CSV debe reemplazarse por cola HITL en BD. |
| Arquitectura campeona | `run_champion_pipeline` (2780-3686): Track A (actores) y Track B (OSPAs), dos pasadas A1 → B1 → A2 → B2, `exact_milp_cc` con `milp_limit=24`. | El núcleo de scoring y MILP se porta 1:1; la orquestación y persistencia se rediseñan. |
| Benchmarks | `run_benchmark_A1` (1700-1773), `run_benchmark_A2` (1904-2135), `run_benchmark_B1` (2137-2380); auditoría DNI (1397-1431); costos OCR empíricos (1433-1483, 2450-2496). | Se portan como CLI de evaluación y se conservan como oráculo de regresión. |
| Parsers | `BaseSemiMarkovParser` (1485-1626), `DiscriminativeSemiMarkovParser` (1628-1698), `DiscriminativeSemiMarkovParserCampeon` (2625-2778), usando `TfidfVectorizer(analyzer="char_wb", ngram_range=(2,5), sublinear_tf=True, min_df=1)` y `LogisticRegression(C=2.5, max_iter=500, class_weight="balanced")`. | La parte logística se exporta a ONNX; el resto de puntajes se porta en C# con `double`. |
| MILP | `solve_milp_cc` (1775-1823) y `solve_milp_component` (2529-2577) son duplicados; `exact_cc` (1861-1902) y `exact_milp_cc` (2579-2623) usan `scipy.optimize.milp`, `Bounds(0,1)`, `LinearConstraint` y `csc_matrix`. | Se unifica en un solo componente; `Highs.Native` es la vía de paridad. |
| Gold | `run_gold_fases_5_a_7` (3906-5397): fases 5 (UBIGEO), 6 (dim_actores/dim_ospas), 7A (participatividad EB + Otsu 1D), 7B (correlación 3 pasadas Gold ↔ PostgreSQL), auditoría cero pérdida y Excel. | Se divide en `Gold.Fase5`, `Gold.Fase6`, `Gold.Fase7`, `Gold.Correlacion`, `Gold.Excel`, `Gold.Invariantes`. |
| Gold legado | `run_stage_gold` (951-1271) no es llamado por el bloque principal (5403-5448); el flujo principal usa `run_gold_fases_5_a_7`. | No portar `run_stage_gold`; congelarlo como referencia/oráculo. |
| HITL actual | `run_stage_hitl` (1273-1299) genera `validacion_eventos.csv`, `validacion_actores_ambiguos.csv`, `validacion_ospas.csv`; `run_champion_pipeline` genera `validacion_*_campeon.csv`; Gold consume `validacion_*_campeon_resuelto.csv`. | Hay tres generaciones de CSV HITL. El diseño .NET debe unificarlas en una sola cola y mantener un adaptador de importación/exportación. |
| PostgreSQL | El script lee `actores_pii_final.csv` (22 columnas) y `organizaciones_pii.csv` (48 columnas) y calcula correlación; no hay `psycopg`, `sqlalchemy`, `Npgsql` ni `INSERT`/`ON CONFLICT` en el script. | La carga a `core.*` es un publicador nuevo; no asumir que el script actual ya escribe la base. |
| Esquema core | `migration/105_eventos_asistencia.sql` crea `core.evento` y `core.evento_asistencia`; `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql:528-561` define `core.actores`, `core.actor_datos_personales`, `core.organizaciones`, `core.actor_membresia`. `core.evento_asistencia` tiene `nombre_original` y `dni` en claro. | La publicación debe mapear a estas tablas y resolver el riesgo PII de `evento_asistencia`; ver §6 y `04_seguridad_observabilidad_deploy.md`. |
| Excel | `openpyxl` con 13 hojas: `Resumen_Integracion` + 12 hojas de datos (5219-5389); estilos, formato condicional `CellIsRule`, autofiltro, freeze panes, un `BarChart`. | `ClosedXML` cubre 12 hojas + estilos/fórmulas; el gráfico requiere `DocumentFormat.OpenXml` o un paso Python/openpyxl. |
| Entorno | Arch Linux, .NET runtime 10.0.14 sin SDK, NuGet accesible. | Instalar `extra/dotnet-sdk-10.0` o compilar en contenedor; fijar `packages.lock.json`. |

### 0.2 Decisiones de arquitectura

| # | Decisión | Motivo |
|---|---|---|
| D1 | **Worker Python para OCR/VLM; .NET 10 para ETL, HITL, resolución, Gold, Excel y publicación.** | El OCR/VLM ya vive en `scripts/ocr/src/`; reescribirlo no aporta a este objetivo. |
| D2 | **HITL en base de datos (`hitl.*`), no en CSV.** El CSV queda como formato de importación/exportación compatible. | Elimina carreras, permite concurrencia optimista, auditoría y cola de revisión. |
| D3 | **Staging `etl.*` + publicación transaccional a `core.*` con Npgsql/Dapper.** | Permite validar, reintentar y auditar sin escribir parcialmente el núcleo. |
| D4 | **`Highs.Native 1.16.1` para el MILP existente (paridad con `scipy.optimize.milp`); `Google.OrTools 9.15.6755` para diseños nuevos.** | El MILP actual ya usa HiGHS a través de SciPy; no mezclar motores en una misma corrida. |
| D5 | **ONNX Runtime para inferencia sklearn; Python queda para entrenamiento/exportación.** | `TfidfVectorizer` + `LogisticRegression` se exportan con `skl2onnx`; ML.NET solo si se reentrena. |
| D6 | **LINQ/records para lógica de dominio; DuckDB.NET para tablas/joins/agregaciones; Polars.NET opcional.** | El volumen actual es manejable; LINQ es determinista y depurable; DuckDB evita emular pandas. |
| D7 | **ClosedXML para el libro; `DocumentFormat.OpenXml` (o Python/openpyxl) solo para el gráfico.** | ClosedXML cubre estilos, fórmulas, formato condicional, autofiltro y freeze panes; sus gráficos son limitados. |
| D8 | **Trazabilidad `run_id` + `source_row_id` + `decision_id` en todas las capas.** | Permite reconstruir cualquier fila Gold hasta `salida_pdf24.csv` y la decisión humana. |
| D9 | **PII separada y cifrada; nunca en logs ni en auditoría en claro.** | Alineado con `04_seguridad_observabilidad_deploy.md` y la Ley N.° 29733. |
| D10 | **Migración en sombra: Python y .NET comparados sobre los mismos insumos antes del corte.** | El pipeline actual es el oráculo de paridad numérica y funcional. |

---

## 1. Mapeo de bloques a módulos .NET

### 1.1 Estructura propuesta de la solución

```text
src/
  Avisa.Etl.Domain/          # records, enums, constantes, catálogos, contratos CSV
  Avisa.Etl.Text/            # clean_ws, norm_ascii, norm_alpha, regex, ubigeo, emails/teléfonos
  Avisa.Etl.Onomastics/      # lexicones, anomalías, reparación, parser semi-Markov, ONNX
  Avisa.Etl.Hitl/            # propuestas eventos/actores/OSPAs, cola, decisiones, CSV adapter
  Avisa.Etl.Resolution/      # Track A/B, features, EM/PAVA, greedy, MILP, Hungarian
  Avisa.Etl.Benchmarks/      # A1, A2, B1, auditoría DNI, costos OCR, métricas
  Avisa.Etl.Gold/            # fases 5-7, correlación PG, invariantes, auditoría cero pérdida
  Avisa.Etl.Excel/           # libro de 13 hojas, estilos, fórmulas, formato condicional, gráfico
  Avisa.Etl.Persistence/     # staging etl.*, publicación core.*, Npgsql/Dapper, COPY/upsert
  Avisa.Etl.Cli/             # comandos: hitl, champion, bench, gold, publish, verify
  Avisa.Etl.Tests/           # unitarias, integración, paridad contra Python
tools/
  oracle/                    # ejecuta pipeline_integrado_avisa.py en directorio aislado
  onnx-export/               # entrenamiento/exportación sklearn -> ONNX (Python)
```

### 1.2 Tabla de mapeo bloque por bloque

| Bloque Python (líneas) | Responsabilidad | Módulo .NET propuesto | Estrategia |
|---|---|---|---|
| Constantes 46-133 (`LITERAL_NULLS`, `DUMMY_DNIS`, `PUBLIC_ENTITY_RE`, `RENIEC_GEO_PATTERNS`, `BASE_OCR_COST`, `GEO_TABLE`, etc.) | Catálogos y reglas de dominio | `Avisa.Etl.Domain.Catalogs` / `Constants` | **1:1**. Generar pruebas que comparen cada conjunto/patrón contra el Python; no transcribir a mano sin test. |
| `sha256_file` 135-140 | Hash de entrada | `Avisa.Etl.Domain.Hashing` | 1:1; `SHA256.HashData` en streaming. |
| `clean_ws`, `norm_ascii`, `norm_alpha` 142-162 | Normalización Unicode/ASCII | `Avisa.Etl.Text.Normalizer` | 1:1; cuidar `NormalizationForm.FormC/FormD`, `\s` y mayúsculas con `InvariantCulture`. |
| `seq_sim`, `token_sim` 164-175 | Similitud `SequenceMatcher` | `Avisa.Etl.Text.SequenceSimilarity` | 1:1; portar Ratcliff/Obershelp de `difflib` y probar contra Python. |
| `sanitize_email`, `sanitize_phone` 177-197 | Limpieza de contacto | `Avisa.Etl.Text.ContactSanitizer` | 1:1. |
| `infer_reniec_ubigeo`, `ubigeo_specificity` 199-215 | UBIGEO RENIEC | `Avisa.Etl.Text.Ubigeo` | 1:1; orden de patrones importa. |
| `expand_ospa_text`, `classify_ospa_level`, `extract_acronym`, `distinctive_core`, `has_ocr_gibberish` 217-286 | Normalización/clasificación OSPA | `Avisa.Etl.Onomastics.OspaText` | 1:1. |
| `phase0_1_silver_base` 288-339 | Cuarentena `FILA_VACIA`/`ILEGIBLE`, higiene y rescate entre campos | `Avisa.Etl.Hitl.SilverBase` | 1:1 en reglas; salida a `etl.source_row`/`etl.quarantine_row`. |
| `phase2_build_hitl_eventos` 341-475 | Agrupa `event_id`, union-find por similitud, propuesta canónica y alertas | `Avisa.Etl.Hitl.EventProposalBuilder` | 1:1 en algoritmo; persistir en `hitl.event_proposal` + `hitl.review_item`. |
| `build_onomastic_lexicons` 477-495 | Léxicos empíricos nombres/apellidos | `Avisa.Etl.Onomastics.OnomasticLexicon` | 1:1; `Counter` con orden de inserción. |
| `detect_row_name_anomalies` 497-535 | Anomalías de nombre por fila | `Avisa.Etl.Onomastics.NameAnomalyDetector` | 1:1. |
| `assign_provisional_actors` 537-582 | `actor_key`, DNI confiable/mutado/atípico/dummy, rescate por nombre | `Avisa.Etl.Onomastics.ProvisionalActorAssigner` | 1:1. |
| `smart_repair_name` 584-595 | Reparación de nombres | `Avisa.Etl.Onomastics.NameRepair` | 1:1. |
| `phase3_build_hitl_actores` 597-712 | Agrupa por `actor_key`, score, prioridad, propuesta | `Avisa.Etl.Hitl.ActorProposalBuilder` | 1:1 en scoring/orden; persistir propuesta. |
| `phase4_build_hitl_ospas` 714-924 | Agrupa OSPAs, capas exacta/sigla/TF-IDF/grafo DNI, prioridad | `Avisa.Etl.Hitl.OspaProposalBuilder` | 1:1 en algoritmo; TF-IDF se puede hacer con DuckDB/ONNX o portar vectorizador. |
| `run_stage_hitl` 1273-1299 | Orquestación HITL v1 y CSV | `Avisa.Etl.Hitl.HitlJob` + `CsvAdapter` | **Repensar** orquestación; conservar export CSV. |
| `run_stage_gold` 951-1271 | Gold alternativo/legado | No portar | Congelar como oráculo; no está en el flujo principal. |
| `tokenize_name`, `repair_basic`, `make_ocr_sim`, `pava_increasing`, `spanish_phonetic`, `sunat_ruc_valid`, `reniec_check_digit` 1301-1395 | Primitivas de texto/OCR/DNI | `Avisa.Etl.Text` / `Avisa.Etl.Onomastics` | 1:1. |
| `run_structural_dni_audit` 1397-1431 | Auditoría estructural DNI 7/9/10-17 | `Avisa.Etl.Benchmarks.DniAudit` | 1:1; salida a log/JSON de auditoría. |
| `learn_empirical_ocr_costs` 1433-1483, `learn_ocr_costs` 2450-2496 | Matriz empírica de confusiones OCR | `Avisa.Etl.Text.OcrCostLearner` | 1:1; unificar duplicados. |
| `BaseSemiMarkovParser` 1485-1626, `DiscriminativeSemiMarkovParser` 1628-1698, `DiscriminativeSemiMarkovParserCampeon` 2625-2778 | Parseo onomástico y scoring | `Avisa.Etl.Onomastics.SemiMarkovParser` | 1:1 en matemática; `LogisticRegression` vía ONNX. |
| `run_benchmark_A1` 1700-1773, `run_benchmark_A2` 1904-2135, `run_benchmark_B1` 2137-2380 | Evaluación de algoritmos | `Avisa.Etl.Benchmarks` | 1:1 en métricas y datos sintéticos (semillas fijas). |
| `solve_milp_cc` 1775-1823, `greedy_cc` 1825-1859, `exact_cc` 1861-1902, `solve_milp_component` 2529-2577, `exact_milp_cc` 2579-2623 | Clustering exacto/heurístico | `Avisa.Etl.Resolution.Milp.ExactMilpClusterer` | 1:1; unificar `solve_milp_cc`/`solve_milp_component`; `Highs.Native`. |
| `run_champion_pipeline` 2780-3686 | Track A/B, features, EM/PAVA, 2 pasadas, CSV campeón | `Avisa.Etl.Resolution.ChampionPipeline` | 1:1 en scoring/MILP; **repensar** persistencia y separación de módulos. |
| `fmt_ep`, `pava_inc`, `get_geo_pair`, `ub_spec`, `expand_ospa`, `make_ocr_lev` 2382-2527 | Helpers de campeón | `Avisa.Etl.Resolution` / `Text` | 1:1; unificar `pava_increasing`/`pava_inc`. |
| `parse_dec` 3688-3695, `xl_safe` 3697-3700 | Parseo decisión VLM, limpieza Excel | `Avisa.Etl.Hitl.DecisionParser` / `Excel.XlsxSanitizer` | 1:1. |
| `infer_reniec_ubigeo_gold`, `geo_from_text_and_inei`, `best_ubigeo`, `clean_email`, `clean_mobile`, `clean_cargo_v2`, `clean_inst`, `valid_max_len` 3702-3783 | Limpieza/UBIGEO Gold | `Avisa.Etl.Gold.Preprocessing` | 1:1. |
| `align_pair_subs` 3785-3811, `OCRSimilarity` 3813-3859 | Similitud OCR aprendida | `Avisa.Etl.Text.OcrSimilarity` | 1:1; caché por par ordenado. |
| `expand_org_cross`, `is_true_acronym_tok`, `detect_acros_strict` 3861-3904 | Expansión/cruce OSPA | `Avisa.Etl.Gold.OrgExpansion` | 1:1. |
| `run_gold_fases_5_a_7` 3906-5397 | Gold fases 5-7, correlación PG, auditoría, CSV/Excel | `Avisa.Etl.Gold.*` (dividido) | 1:1 en matemática; **repensar** correlación directa y publicación. |
| Bloque Excel 5219-5389 | Libro de 13 hojas | `Avisa.Etl.Excel.GoldWorkbookWriter` | **Repensar** con ClosedXML/OpenXml. |
| Bloque correlación PG 4472-5083 | Matching Gold ↔ dumps PG | `Avisa.Etl.Gold.PgCorrelation` | **Repensar** consultas SQL + scoring C#. |
| Main 5403-5448 | Ejecución completa | `Avisa.Etl.Cli` | **Repensar** como comandos explícitos e idempotentes. |

### 1.3 Comandos propuestos

```text
avisa-etl hitl      --input salida_pdf24.csv --run-id <uuid>
avisa-etl champion  --input salida_pdf24.csv --run-id <uuid>
avisa-etl bench     --input salida_pdf24.csv
avisa-etl gold      --input salida_pdf24.csv --decisions <run-id> --run-id <uuid>
avisa-etl publish   --run-id <uuid> --target core
avisa-etl verify    --run-id <uuid> --against-python <dir>
```

Cada comando registra `etl.run` con `input_sha256`, versión del pipeline, versión de modelos y estado. El comando `gold` debe aceptar decisiones HITL desde BD; el adaptador CSV permite importar los `*_resuelto.csv` existentes durante la transición.

---

## 2. Modelo de datos HITL

### 2.1 Artefactos actuales y contrato de decisión

Hoy las propuestas se exportan a CSV y la decisión humana/VLM viaja en una columna `decision_humana` con JSON. En los archivos resueltos verificados (`scripts/ocr/validacion_*_campeon_resuelto.csv`) el JSON contiene, como mínimo:

| Campo JSON | Uso actual |
|---|---|
| `recomendacion` | `auto_ok`, `parcial`, `requiere_humano`. |
| `nivel_revision` | `ninguna`, `parcial`, `total`. |
| `requiere_humano` | Booleano. |
| `motivo_recomendacion` | Motivo principal. |
| `motivos_adicionales` | Lista de motivos. |
| `notas` | Lista de notas. |
| `columnas_resueltas` | Objeto campo → valor corregido (`fecha_propuesta`, `lugar_propuesto`, `tema_propuesto`, `dni_propuesto`, `ap_propuesto`, `am_propuesto`, `nom_propuesto`, `sigla_propuesta`, `nivel_propuesto`, etc.). |
| `estados_por_campo` | Objeto campo → `resuelto` / `no_resuelto` / `no_aplica` / `sin_dato`. |
| `desacuerdos_entre_paginas` | Objeto campo → lista de valores discrepantes. |
| `n_paginas_consultadas`, `n_tokens_consultados` | Telemetría de la revisión VLM. |
| `confianza_promedio` | Confianza numérica. |
| `veredictos`, `metodo` | Evidencia del método. |

Columnas actuales de los CSV de entrada a Gold:

| Archivo | Columnas clave |
|---|---|
| `validacion_eventos_campeon_resuelto.csv` | `evento_canonico_propuesto`, `id_evento_pagina`, `requiere_revision`, `event_ids_origen`, `n_event_ids`, `paginas`, `n_filas`, `n_firmas`, `n_dni_ok`, `fechas_detectadas`, `fecha_propuesta`, `lugares_detectados`, `lugar_propuesto`, `temas_detectados`, `tema_propuesto`, `alerta`, `decision_humana`, `local_codigo`, `local_nombre`, `local_confianza`, `local_metodo`, `local_recomendacion`. |
| `validacion_actores_campeon_resuelto.csv` | `actor_id_propuesto`, `id_evento_pagina`, `requiere_revision`, `prioridad_triage`, `dni_propuesto`, `dni_status_origen`, `ap_propuesto`, `am_propuesto`, `nom_propuesto`, `n_filas`, `n_eventos_estimados`, `confianza_parseo`, `consenso_grupo`, `metodo_resolucion`, `alerta_revision_manual`, `row_ids`, `variantes_nombre_unificadas`, `texto_crudo_muestra`, `decision_humana`. |
| `validacion_ospas_campeon_resuelto.csv` | `ospa_id_propuesto`, `id_evento_pagina`, `requiere_revision`, `estado_triage`, `nivel_propuesto`, `sigla_propuesta`, `nombre_canonico_propuesto`, `n_variantes`, `n_filas`, `n_eventos_estimados`, `ubigeo_reniec_inferido`, `metodo_clustering`, `min_peso_interno`, `max_peso_externo`, `alerta_revision_manual`, `dnis_respaldo`, `variantes_unificadas`, `decision_humana`. |

El diseño .NET debe **importar** estos CSV y **exportar** CSV compatibles, pero la fuente de verdad pasa a ser la BD.

### 2.2 Esquema propuesto (`etl.*` y `hitl.*`)

> Todo lo de esta sección es **propuesto**; requiere migración nueva. Los nombres de tablas existentes de `core.*` son verificados.

```mermaid
erDiagram
    ETL_RUN ||--o{ ETL_SOURCE_ROW : contiene
    ETL_RUN ||--o{ HITL_EVENT_PROPOSAL : genera
    ETL_RUN ||--o{ HITL_ACTOR_PROPOSAL : genera
    ETL_RUN ||--o{ HITL_OSPA_PROPOSAL : genera
    ETL_RUN ||--o{ ETL_QUARANTINE_ROW : aisla
    HITL_EVENT_PROPOSAL ||--o| HITL_REVIEW_ITEM : revisa
    HITL_ACTOR_PROPOSAL ||--o| HITL_REVIEW_ITEM : revisa
    HITL_OSPA_PROPOSAL ||--o| HITL_REVIEW_ITEM : revisa
    HITL_REVIEW_ITEM ||--o{ HITL_REVIEW_DECISION : decide
    HITL_REVIEW_DECISION ||--o{ ETL_GOLD_ATTENDANCE : aplica
    ETL_RUN ||--o{ ETL_GOLD_EVENT : materializa
    ETL_RUN ||--o{ ETL_GOLD_ACTOR : materializa
    ETL_RUN ||--o{ ETL_GOLD_OSPA : materializa
    ETL_RUN ||--o{ ETL_GOLD_ATTENDANCE : materializa
    ETL_RUN ||--o{ ETL_GOLD_AUDIT_DROPPED : audita
    ETL_RUN ||--o{ ETL_PG_CORRELATION : correlaciona
```

Tablas mínimas:

| Tabla | Clave / columnas esenciales | Propósito |
|---|---|---|
| `etl.run` | `run_id uuid pk`, `kind` (`hitl`, `champion`, `gold`, `publish`), `input_sha256`, `pipeline_version`, `model_version`, `config_jsonb`, `status` (`running`, `completed`, `failed`, `published`), `started_at`, `finished_at`. | Identidad de corrida y trazabilidad. |
| `etl.source_row` | `run_id`, `source_file_sha256`, `row_id`, `page`, `event_id`, `raw_jsonb`, `observacion_visual`, `quarantine_reason`, `created_at`; PK `(run_id, row_id)`. | Copia inmutable de `salida_pdf24.csv` por corrida; `row_id` es el `source_row_id`. |
| `hitl.event_proposal` | `proposal_id`, `run_id`, `evento_canonico_propuesto`, `event_ids_origen text[]`, `paginas`, `n_filas`, `n_firmas`, `n_dni_ok`, `fechas_detectadas`, `fecha_propuesta`, `lugares_detectados`, `lugar_propuesto`, `temas_detectados`, `tema_propuesto`, `alerta`, `requiere_revision`, `prioridad`, `status`, `version`. | Propuesta de evento canónico. |
| `hitl.actor_proposal` | `proposal_id`, `run_id`, `actor_id_propuesto`, `actor_key`, `dni_propuesto`, `dni_status_origen`, `ap_propuesto`, `am_propuesto`, `nom_propuesto`, `row_ids text[]`, `n_filas`, `n_eventos_estimados`, `confianza_parseo`, `consenso_grupo`, `metodo_resolucion`, `alerta_revision_manual`, `prioridad_triage`, `status`, `version`. | Propuesta de actor. |
| `hitl.ospa_proposal` | `proposal_id`, `run_id`, `ospa_id_propuesto`, `nombre_canonico_propuesto`, `sigla_propuesta`, `nivel_propuesto`, `ubigeo_reniec_inferido`, `n_variantes`, `n_filas`, `n_eventos_estimados`, `variantes_unificadas`, `metodo_clustering`, `alerta_revision_manual`, `estado_triage`, `status`, `version`. | Propuesta de OSPA/organización. |
| `hitl.review_item` | `id uuid pk`, `run_id`, `entity_type` (`evento`, `actor`, `ospa`), `proposal_id`, `priority`, `state`, `version bigint`, `claimed_by`, `claimed_at`, `lock_expires_at`, `current_decision_id`, `created_at`, `updated_at`; unique `(run_id, entity_type, proposal_id)`. | Cola de revisión y estado actual. |
| `hitl.review_decision` | `id uuid pk`, `item_id`, `item_version`, `decision`, `recommendation`, `resolved_columns jsonb`, `field_states jsonb`, `disagreements jsonb`, `confidence numeric`, `reason`, `raw_decision jsonb`, `decided_by`, `decided_at`, `idempotency_key`, `supersedes_decision_id`; unique `idempotency_key`. | Decisiones humanas/VLM inmutables (append-only). |
| `etl.quarantine_row` | `run_id`, `row_id`, `stage`, `reason`, `payload jsonb`, `created_at`; PK `(run_id, row_id)`. | Cuarentena cero pérdida. |
| `etl.gold_event` | Espejo de `dim_eventos` + `run_id`, `source_row_ids text[]`, `decision_ids uuid[]`. | Staging Gold. |
| `etl.gold_actor` | Espejo de `dim_actores` + `run_id`, `source_row_ids text[]`, `decision_ids uuid[]`. | Staging Gold. |
| `etl.gold_ospa` | Espejo de `dim_ospas` + `run_id`, `source_row_ids text[]`, `decision_ids uuid[]`. | Staging Gold. |
| `etl.gold_attendance` | `run_id`, `source_row_id`, `actor_id`, `evento_canonico_id`, `ospa_id_declarada`, `page`, `event_id_origen`, `numero_fila`, `tiene_firma`; PK `(run_id, source_row_id)`. | Hecho de asistencia con trazabilidad directa. |
| `etl.gold_audit_dropped` | `run_id`, `table_name`, `entity_id`, `source_row_ids text[]`, `gold_field`, `source_field`, `original_value`, `gold_value`, `reason`, `created_at`. | Log celda a celda de valores anulados a `NA`. |
| `etl.pg_correlation` | `run_id`, `entity_type`, `gold_id`, `pg_uid`, `state`, `score`, `evidence jsonb`, `enrichment text[]`, `created_at`. | Correlación Gold ↔ PostgreSQL. |
| `audit.etl_publication` | `run_id`, `table_name`, `rows_inserted`, `rows_updated`, `rows_unchanged`, `rows_skipped`, `checksum`, `published_by`, `published_at`, `status`, `error`; append-only. | Auditoría de publicación a `core.*`. |

Reglas de integridad propuestas:

- `source_row.row_id` es el `row_id` de `salida_pdf24.csv` (p. ej. `p02_r03`); no se renumera.
- `proposal_id` es determinístico por corrida y entidad (`EV_...`, `ACT_...`, `OSPA_...`), pero la PK técnica puede ser UUID.
- `review_decision` es append-only: triggers rechazan `UPDATE`/`DELETE`/`TRUNCATE`.
- `review_item.state` solo cambia en la misma transacción que inserta una decisión o libera un lease.
- Los valores `NA`/vacíos conservan la semántica actual del CSV: no se convierten a `NULL` salvo en columnas tipadas que documenten explícitamente `NULL` (p. ej. `fecha_evento` en `core.evento`).

### 2.3 Flujo de validación humana

```mermaid
sequenceDiagram
    autonumber
    participant JOB as ETL (.NET)
    participant DB as PostgreSQL (etl/hitl)
    participant UI as Consola HITL
    participant REV as Revisor humano
    participant GOLD as Gold/Publicador

    JOB->>DB: Crear etl.run + source_row + propuestas
    JOB->>DB: Crear hitl.review_item (pending) por entidad
    UI->>DB: Listar cola por prioridad (SKIP LOCKED)
    REV->>UI: Abrir ítem y comparar con fila origen
    UI->>DB: Claim optimista (version, lease)
    REV->>UI: Editar campos / aceptar / parcial / rechazar / separar / fusionar
    UI->>DB: POST decisión con If-Match (version)
    alt versión coincide
        DB-->>UI: 200 + nueva versión
    else versión cambió
        DB-->>UI: 409 conflicto (recargar)
    end
    DB->>GOLD: Nuevas decisiones listas
    GOLD->>DB: Recalcular Gold y validar invariantes
    GOLD->>DB: Publicar en core.* en transacción
```

Estados del ítem:

```mermaid
stateDiagram-v2
    [*] --> pending: propuesta generada
    pending --> claimed: revisor toma ítem
    claimed --> pending: lease vencido / liberar
    claimed --> in_review: edición iniciada
    in_review --> decided: decisión guardada
    in_review --> pending: descartar borrador
    pending --> deferred: pospuesto
    deferred --> pending: reabrir
    decided --> superseded: nueva decisión con supersedes_decision_id
    decided --> [*]
    superseded --> [*]
```

### 2.4 Concurrencia optimista

Cada mutación de `review_item` incrementa `version`. La API expone `ETag`/`If-Match` o el campo `version` en el cuerpo; el SQL de cierre es:

```sql
UPDATE hitl.review_item
   SET state = 'decided',
       current_decision_id = @decision_id,
       version = version + 1,
       updated_at = now()
 WHERE id = @item_id
   AND version = @expected_version
RETURNING version;
```

Si el `UPDATE` devuelve 0 filas, la transacción se revierte y la API responde `409 Conflict` con el estado actual. La inserción de la decisión y el cambio de estado van en la **misma transacción**; además, `idempotency_key` evita duplicar decisiones por reintento de red:

```sql
INSERT INTO hitl.review_decision
  (id, item_id, item_version, decision, recommendation, resolved_columns,
   field_states, disagreements, confidence, reason, raw_decision,
   decided_by, decided_at, idempotency_key)
VALUES
  (@id, @item_id, @expected_version, @decision, @recommendation,
   @resolved_columns, @field_states, @disagreements, @confidence, @reason,
   @raw_decision, @decided_by, now(), @idempotency_key)
ON CONFLICT (idempotency_key) DO NOTHING
RETURNING id;
```

Toma de trabajo sin bloquear la cola:

```sql
WITH next_item AS (
  SELECT id
    FROM hitl.review_item
   WHERE run_id = @run_id
     AND state = 'pending'
   ORDER BY priority, created_at
   FOR UPDATE SKIP LOCKED
   LIMIT 1
)
UPDATE hitl.review_item i
   SET state = 'claimed',
       claimed_by = @user_id,
       claimed_at = now(),
       lock_expires_at = now() + interval '15 minutes',
       version = version + 1
  FROM next_item
 WHERE i.id = next_item.id
RETURNING i.*;
```

Un job periódico devuelve a `pending` los ítems con `lock_expires_at < now()` y `state = 'claimed'`. Las decisiones ya guardadas no se borran: una corrección posterior crea otra decisión con `supersedes_decision_id` y permiso explícito.

### 2.5 Auditoría y trazabilidad

Cadena de evidencia propuesta:

```mermaid
flowchart LR
    SF["source_file<br/>sha256"] --> SR["etl.source_row<br/>run_id + row_id"]
    SR --> PROP["propuesta<br/>event/actor/ospa"]
    PROP --> RI["hitl.review_item<br/>version"]
    RI --> DEC["hitl.review_decision<br/>inmutable"]
    DEC --> G["etl.gold_*<br/>run_id + source_row_ids"]
    G --> CORE["core.*<br/>actor_uid / evento_canonico_id"]
    G --> AUD["etl.gold_audit_dropped<br/>valor original -> NA"]
    CORE --> PUB["audit.etl_publication<br/>conteos + checksum"]
```

Campos obligatorios de trazabilidad:

- `run_id`: UUID de la corrida; se propaga a `source_row`, propuestas, Gold y publicación.
- `source_row_id`: `row_id` del CSV de OCR; se conserva en `fact_asistencias`/`etl.gold_attendance`.
- `source_file_sha256`: hash del `salida_pdf24.csv`; evita mezclar corridas.
- `pipeline_version` / `git_sha`: versión del código .NET y de las reglas.
- `model_version`: hash/versión del modelo ONNX y de los catálogos.
- `decision_id`: decisión aplicada a cada entidad Gold.
- `parent_run_id`: si una corrida Gold se recalcula por nuevas decisiones HITL.

Auditoría:

- `etl.source_row` es inmutable; `hitl.review_decision` y `audit.etl_publication` son append-only con triggers.
- No se registran DNI, teléfono ni correo en claro en logs, trazas ni en `audit.*`; si se requiere el valor original para auditoría, se guarda cifrado o con hash y se audita el acceso (ver `04_seguridad_observabilidad_deploy.md`).
- `etl.gold_audit_dropped` documenta cada valor original que termina en `NA`, como ya hace `Auditoria_Valores_Anulados` en el Excel actual.

---

## 3. Estrategia exacta para MILP y ML

### 3.1 Matriz de motores

| Caso | Motor recomendado | Motivo | Paridad |
|---|---|---|---|
| `solve_milp_component` / `solve_milp_cc` / `exact_milp_cc` existentes | **Highs.Native 1.16.1** (MIT) | `scipy.optimize.milp` usa HiGHS; misma formulación y mismas opciones maximizan paridad. | Objetivo y partición equivalentes; ver §3.3. |
| Nuevos modelos MILP/CP-SAT (asignación, horarios, cobertura) | **Google.OrTools 9.15.6755** (Apache-2.0) | `MPSolver` con GLOP/PDLP/CLP/CBC/SCIP/SAT y API mantenida. | No se mezcla con el MILP existente. |
| Asignación bipartita (Hungarian) | **Google.OrTools.Graph.LinearSumAssignment** o Hungarian propio con `double` | OrTools es simple; el costo es `long` y puede perder empates. | Para paridad exacta con SciPy, preferir implementación `double` o validar cuantización. |
| Inferencia `TfidfVectorizer` + `LogisticRegression` | **Microsoft.ML.OnnxRuntime 1.32.0** (MIT) | Ejecuta el modelo exportado por `skl2onnx` con la misma matemática. | `predict_proba` con tolerancia `1e-6`. |
| Reentrenamiento de modelos | **Microsoft.ML 6.0.0** (MIT) | Alternativa si se acepta cambiar el entrenamiento. | No es paridad con sklearn. |
| Benchmark/oráculo | Python + SciPy + scikit-learn | Ya existe y es la referencia. | Oráculo de aceptación. |

### 3.2 Formulación MILP verificada

El MILP de `solve_milp_component`/`solve_milp_cc` es **correlation clustering** sobre el grafo de candidatos de una componente:

- Variables `x_e ∈ {0,1}` para cada par `e=(a,b)` de la componente; `x_e = 1` significa “a y b van a clusters distintos” (corte); `x_e = 0` significa “se unen”.
- Objetivo: minimizar `Σ w_e · x_e`, donde `w_e` es el peso de la arista (`llr - 1`, con recortes posteriores). `scipy.optimize.milp` minimiza por defecto.
- Restricciones de triángulo: para cada terna `a<b<c`, `x_ab ≤ x_ac + x_bc` y sus permutaciones; así la relación “distinto” es transitiva y el resultado define una partición.
- Límites: `0 ≤ x_e ≤ 1`, `integrality = 1`; `milp_limit = 24`; componentes de tamaño 1 o 2 tienen fast-path; si el MILP falla o la componente excede el límite, se usa `greedy_cc`.
- Reconstrucción: se unen con union-find los pares con `x_e == 0` (redondeo de `res.x`).

El código actual construye la matriz dispersa con `csc_matrix((vA, (rA, cA)), shape=(nc, idx))` y `LinearConstraint(..., -np.inf, 0.0)` (líneas 1798-1803 y 2552-2557). En .NET se construye la misma matriz en formato CSC (o CSR) y se pasan los mismos límites.

### 3.3 Cómo envolver `Highs.Native` en C#

`Highs.Native 1.16.1` expone la API C de HiGHS (`Highs_create`, `Highs_passModel`, `Highs_run`, `Highs_getSolution`, entre otras). La firma exacta de `Highs_passModel` debe copiarse del `highs_c_api.h` que acompaña al paquete; el orden semántico es:

```csharp
using System.Runtime.InteropServices;

internal static class HighsNative
{
    // Ajustar al nombre real del asset nativo del paquete:
    // Linux: libhighs.so · Windows: highs.dll · macOS: libhighs.dylib
    private const string Lib = "highs";

    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl, ExactSpelling = true)]
    internal static extern IntPtr Highs_create();

    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl, ExactSpelling = true)]
    internal static extern void Highs_destroy(IntPtr highs);

    // Firma según highs_c_api.h de HiGHS (verificar en el header incluido en
    // Highs.Native 1.16.1; HighsInt suele ser int de 32 bits).
    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl, ExactSpelling = true)]
    internal static extern int Highs_passModel(
        IntPtr highs,
        int numCol,
        int numRow,
        int numNz,
        int aFormat,
        int sense,
        double offset,
        [In] double[] colCost,
        [In] double[] colLower,
        [In] double[] colUpper,
        [In] double[] rowLower,
        [In] double[] rowUpper,
        [In] int[] aStart,
        [In] int[] aIndex,
        [In] double[] aValue,
        [In] int[] integrality);

    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl, ExactSpelling = true)]
    internal static extern int Highs_run(IntPtr highs);

    [DllImport(Lib, CallingConvention = CallingConvention.Cdecl, ExactSpelling = true)]
    internal static extern int Highs_getSolution(
        IntPtr highs,
        [Out] double[] colValue,
        [Out] double[]? colDual,
        [Out] double[]? rowValue,
        [Out] double[]? rowDual);
}
```

Recomendaciones de implementación:

1. **Resolver el nombre nativo** con `NativeLibrary.SetDllImportResolver` según `RuntimeInformation.IsOSPlatform` y la arquitectura; no depender del nombre `highs` en el PATH.
2. **Construir CSC** con `a_start` (longitud `num_col + 1`), `a_index` y `a_value`; usar las constantes del header para `a_format` y `sense` (p. ej. `kHighsMatrixFormatColwise`, `kHighsObjSenseMinimize`), no números mágicos.
3. **Límites**: `col_lower = 0`, `col_upper = 1`, `col_cost = w_e`, `integrality = 1`; `row_lower = -kHighsInf`, `row_upper = 0`. Verificar que `Highs_passModel` acepte `integrality` para MILP; si la versión del paquete exige una función MIP específica, usar la que exponga el header y documentarla.
4. **Opciones**: si el wrapper expone `Highs_setOptionValue`, fijar explícitamente las mismas opciones que usa la llamada Python (`output_flag=false`, `threads=1`, `random_seed=0`, presolve y gaps equivalentes a los defaults de `scipy.optimize.milp`). No asumir que los defaults de HiGHS del paquete son idénticos a los de SciPy: verificar y registrar la versión de HiGHS.
5. **Resultado**: comprobar el estado de ejecución y el estado del modelo; obtener `colValue` con `Highs_getSolution`; redondear con `Math.Round(x, MidpointRounding.AwayFromZero)` o replicar `np.round` (banker's rounding) según la prueba de paridad. En Python `np.round` usa redondeo al par; para valores lejanos a 0.5 no hay diferencia, pero se debe testear.
6. **Liberar** `Highs_destroy` en `Dispose`/`SafeHandle`; no compartir una instancia entre hilos.

Esqueleto de uso:

```csharp
public sealed class HighsMilpSolver : IDisposable
{
    // Constantes de HiGHS: confirmar sus valores en highs_c_api.h.
    private const int AFormatColwise = 1;   // kHighsMatrixFormatColwise
    private const int SenseMinimize = 1;    // kHighsObjSenseMinimize
    private const double HighsInf = 1e30;   // kHighsInf

    private IntPtr _highs = HighsNative.Highs_create();

    public double[] Solve(
        int numCol, int numRow,
        double[] colCost, double[] colLower, double[] colUpper,
        double[] rowLower, double[] rowUpper,
        int[] aStart, int[] aIndex, double[] aValue,
        int[] integrality)
    {
        if (_highs == IntPtr.Zero) throw new InvalidOperationException("Highs_create falló");

        int status = HighsNative.Highs_passModel(
            _highs, numCol, numRow, aValue.Length,
            AFormatColwise, SenseMinimize, 0.0,
            colCost, colLower, colUpper, rowLower, rowUpper,
            aStart, aIndex, aValue, integrality);
        if (status != 0) throw new InvalidOperationException($"Highs_passModel: {status}");

        status = HighsNative.Highs_run(_highs);
        if (status != 0) throw new InvalidOperationException($"Highs_run: {status}");

        var solution = new double[numCol];
        status = HighsNative.Highs_getSolution(_highs, solution, null, null, null);
        if (status != 0) throw new InvalidOperationException($"Highs_getSolution: {status}");
        return solution;
    }

    public void Dispose()
    {
        if (_highs != IntPtr.Zero)
        {
            HighsNative.Highs_destroy(_highs);
            _highs = IntPtr.Zero;
        }
    }
}
```

**Paridad con SciPy:** el objetivo del MILP puede tener múltiples óptimos. Aceptar como criterio:

- Mismo estado (`success`/`optimal`), mismo número de variables/restricciones.
- Mismo valor objetivo dentro de `1e-9` (o `1e-7` si el solver usa tolerancias distintas).
- Partición equivalente (mismos grupos, sin importar orden) en todos los componentes con `k <= 24`.
- Si hay empates que cambian la partición, documentar el desempate. Para forzar determinismo, ordenar variables/restricciones de forma canónica y, si hace falta, usar una segunda pasada con `greedy_cc` o un criterio lexicográfico explícito; no introducir un epsilon oculto sin test.

### 3.4 `Google.OrTools` para nuevos diseños

Para un MILP nuevo, `MPSolver` es más directo que P/Invoke:

```csharp
using Google.OrTools.LinearSolver;

var solver = MPSolver.CreateSolver("SCIP") ?? MPSolver.CreateSolver("CBC")
             ?? throw new InvalidOperationException("Sin solver MILP");
var x = new Variable[edgeCount];
for (int e = 0; e < edgeCount; e++)
    x[e] = solver.MakeBoolVar($"x_{e}");

var objective = solver.Objective();
objective.SetMinimization();
for (int e = 0; e < edgeCount; e++)
    objective.SetCoefficient(x[e], weight[e]);

foreach (var (ab, ac, bc) in triangles)
{
    var c = solver.MakeConstraint(double.NegativeInfinity, 0.0);
    c.SetCoefficient(x[ab], 1.0);
    c.SetCoefficient(x[ac], -1.0);
    c.SetCoefficient(x[bc], -1.0);
}

var status = solver.Solve();
if (status != MPSolver.ResultStatus.OPTIMAL)
    throw new InvalidOperationException($"MILP status={status}");
```

Para asignación bipartita:

```csharp
using Google.OrTools.Graph;

var assignment = new LinearSumAssignment();
for (int i = 0; i < left; i++)
    for (int j = 0; j < right; j++)
        assignment.AddArcWithCost(i, j, (long)Math.Round(-score[i, j] * 1_000_000));

var status = assignment.Solve();
if (status != LinearSumAssignment.Status.OPTIMAL)
    throw new InvalidOperationException($"Assignment status={status}");

int mate = assignment.RightMate(0);
long cost = assignment.OptimalCost();
```

Advertencias de paridad:

- `LinearSumAssignment` usa costos `long`; hay que **cuantizar** la matriz `double`. La cuantización puede cambiar empates y, con ello, el `ms`/`mw` que alimenta el cálculo posterior (`int((ms >= 0.72).sum())`). Para paridad exacta con `scipy.optimize.linear_sum_assignment`, implementar Hungarian con `double` (matrices pequeñas, típicamente tokens de nombres) o mantener el benchmark en Python; para producción nueva, usar OrTools con escala fija y test de empates.
- `MPSolver` con CBC/SCIP puede diferir de HiGHS en tolerancias y empates. No usar OrTools para reemplazar `exact_milp_cc` si se exige paridad; usar `Highs.Native`.
- Fijar `solver.SetTimeLimit(...)` y `solver.SetNumThreads(1)` en pruebas de determinismo si la API de la versión lo permite; verificar nombres exactos en 9.15.6755.

### 3.5 Exportar sklearn a ONNX y ejecutar en .NET

Modelos a exportar:

1. `DiscriminativeSemiMarkovParser` / `DiscriminativeSemiMarkovParserCampeon`: `TfidfVectorizer(analyzer="char_wb", ngram_range=(2,5), sublinear_tf=True, min_df=1)` + `LogisticRegression(C=2.5, max_iter=500, class_weight="balanced")`.
2. Gold fase 7B: `vec_nm` + `clf_nm` (mismos hiperparámetros) para `p_sur_t`.

Exportación offline (Python, en `tools/onnx-export/`):

```python
# Requiere fijar versiones de scikit-learn, skl2onnx y onnxruntime.
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import StringTensorType
from sklearn.pipeline import Pipeline

pipeline = Pipeline([("tfidf", fitted_vec), ("clf", fitted_clf)])
onnx_model = convert_sklearn(
    pipeline,
    initial_types=[("input", StringTensorType([None, 1]))],
    target_opset=17,
    options={id(fitted_clf): {"zipmap": False}},
)
with open("tfidf_lr.onnx", "wb") as f:
    f.write(onnx_model.SerializeToString())
```

Notas:

- El tipo de entrada exacto (`[None, 1]` o `[None]`) y el nombre de salida deben leerse de `onnx_model.graph.input/output`; no asumirlos en C#.
- `class_weight="balanced"` solo afecta el entrenamiento; la inferencia exportada ya lo incorpora.
- El `pcache` y la mezcla `wl * pl + (1 - wl) * p_c` del parser siguen en C#; ONNX solo devuelve `p_c = predict_proba(...)[0,1]`.
- Validar con un corpus de tokens: `max(abs(p_onnx - p_sklearn)) <= 1e-6` y mismo orden de clases.

Inferencia en .NET:

```csharp
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

public sealed class OnnxSurNameScorer : IDisposable
{
    private readonly InferenceSession _session;
    private readonly string _inputName;
    private readonly string _outputName;

    public OnnxSurNameScorer(string modelPath)
    {
        var options = new SessionOptions { IntraOpNumThreads = 1, InterOpNumThreads = 1 };
        _session = new InferenceSession(modelPath, options);
        _inputName = _session.InputMetadata.Keys.First();
        _outputName = _session.OutputMetadata.Keys.First();
    }

    public float Probability(string token)
    {
        var tensor = new DenseTensor<string>(new[] { token }, new[] { 1, 1 });
        using var results = _session.Run(
            new[] { NamedOnnxValue.CreateFromTensor(_inputName, tensor) });
        var output = results.First(r => r.Name == _outputName);
        return output.AsEnumerable<float>().First();
    }

    public void Dispose() => _session.Dispose();
}
```

- `Microsoft.ML.OnnxRuntime 1.32.0` (MIT); usar `SessionOptions` con hilos fijos para determinismo.
- `Microsoft.ML 6.0.0` (MIT) es alternativa si se reentrena; no garantiza paridad con el modelo sklearn actual.
- Empaquetar el `.onnx` como recurso versionado (hash en `etl.run.model_version`), no regenerarlo en cada ejecución.

### 3.6 `roc_auc_score` y métricas

`roc_auc_score` solo se usa en `run_benchmark_B1` (línea 2379), pero la métrica debe portarse con el mismo tratamiento de empates. Implementación por rangos (Mann-Whitney), equivalente a sklearn para etiquetas binarias:

```csharp
public static double RocAuc(IReadOnlyList<int> yTrue, IReadOnlyList<double> scores)
{
    int n = scores.Count;
    var order = Enumerable.Range(0, n)
        .OrderBy(i => scores[i])
        .ThenBy(i => i)
        .ToArray();

    var ranks = new double[n];
    int i0 = 0;
    while (i0 < n)
    {
        int i1 = i0;
        while (i1 + 1 < n && scores[order[i1 + 1]] == scores[order[i0]]) i1++;
        double avgRank = (i0 + i1) / 2.0 + 1.0; // rango 1-based promedio
        for (int k = i0; k <= i1; k++) ranks[order[k]] = avgRank;
        i0 = i1 + 1;
    }

    int nPos = 0, nNeg = 0;
    double sumPosRanks = 0.0;
    for (int k = 0; k < n; k++)
    {
        if (yTrue[k] == 1) { nPos++; sumPosRanks += ranks[k]; }
        else nNeg++;
    }
    if (nPos == 0 || nNeg == 0) return 0.5; // definir según contrato; sklearn lanza error
    return (sumPosRanks - nPos * (nPos + 1) / 2.0) / (nPos * nNeg);
}
```

Métricas a portar 1:1:

| Benchmark | Métricas verificadas en el script |
|---|---|
| A1 | `Exact`, `Comma`, `SelAcc(>=0.85)` con cobertura; `np.random.RandomState(42)`. |
| A2 | `P`, `R`, `F1`, `B3-F1`, `7/9-Rec`, `Coll`; `RandomState(42)`; `exact_cc`/`greedy_cc`. |
| B1 | `P`, `R`, `F1`, `AUC`, `FP/25`, `FN/30`; `B1_POS_PAIRS` y `B1_HARD_NEG_PAIRS`. |
| DNI | Conteos de `NEEDS_REVIEW_9_DIGITS`, `NEEDS_REVIEW_7_DIGITS`, `>=10` dígitos, SUNAT Mod-11, RENIEC Mod-11. |
| OCR | Matriz de confusiones aprendida y top 10. |

Las métricas de B1 usan `b > 0` como predicción positiva; no cambiar el umbral. En A2, la generación sintética depende del orden de iteración y de `RandomState`; portar el generador o, preferiblemente, generar los fixtures de entrada en Python y consumirlos en .NET para comparar solo el algoritmo.

---

## 4. Reemplazo de pandas

### 4.1 Matriz de decisión

| Herramienta | Versión verificada | Uso recomendado | Cuándo **no** usarla |
|---|---|---|---|
| LINQ + `record`/`class` | .NET 10 | Lógica de dominio, propuestas HITL, parser, scoring, construcción de grafos, Gold fila a fila, invariantes. | Joins/agregaciones masivas sobre millones de filas o CSV grandes. |
| **DuckDB.NET.Data** | 2.0.1 (MIT) | Leer CSV/Parquet, staging, joins, `GROUP BY`, `COUNT DISTINCT`, `FILTER`, reconciliación, agregaciones Gold, consultas de candidatos PG. | Lógica con estado por fila o algoritmos de similitud; no reemplaza el parser. |
| **Polars.NET** | 1.2.1 (MIT) | ETL columnar tipado, expresiones vectorizadas, streaming, si el volumen crece o se necesita procesamiento por lotes. | Como primera opción si LINQ/DuckDB ya resuelven; su API debe validarse contra 1.2.1. |
| `Microsoft.Data.Analysis` | — | No recomendado como base. | Menos maduro que las opciones anteriores. |

**Decisión:** LINQ/records para el dominio y DuckDB para tablas/joins/agregaciones. Polars queda como alternativa si el perfilado muestra que DuckDB o LINQ no cumplen el presupuesto; no se porta pandas a C#.

### 4.2 Semántica de entrada/salida

El pipeline actual lee con `pd.read_csv(..., dtype=str, keep_default_na=False)` y escribe con `encoding="utf-8-sig"`. Para conservar el contrato:

- Leer **todo como texto**, sin convertir `""`, `"NA"`, `"null"`, `"NaN"` a `NULL`; el post-proceso decide.
- Preservar `row_id`, `page`, `event_id` como texto; convertir a entero solo en columnas numéricas explícitas (`page`, `n_filas`, etc.).
- Escribir CSV en UTF-8 con BOM (`new UTF8Encoding(encoderShouldEmitUTF8Identifier: true)`) y comillas según RFC 4180; no cambiar el orden de columnas.
- Usar `CultureInfo.InvariantCulture` en todos los `Parse`/`ToString`; nunca la cultura del sistema.
- Para `double`, usar IEEE-754 `double` (equivalente a `numpy.float64`), no `decimal`, salvo columnas monetarias/DB.

Con DuckDB:

```sql
-- Equivalente a pd.read_csv(..., dtype=str, keep_default_na=False)
CREATE TABLE raw AS
SELECT * FROM read_csv_auto('salida_pdf24.csv', header = true, all_varchar = true);
```

### 4.3 Ejemplos de groupby, join y agregación

**Agregados de eventos (equivalente a `fact_asistencias.groupby("evento_canonico_id").agg(...)` en Gold):**

```sql
SELECT
    evento_canonico_id,
    count(*) AS total_asistencias,
    count(DISTINCT actor_id) AS actores_unicos,
    count(*) FILTER (WHERE tiene_firma = 'True') AS total_firmas,
    count(DISTINCT ospa_id_declarada)
        FILTER (WHERE ospa_id_declarada <> 'NA') AS ospas_distintas
FROM etl.gold_attendance
WHERE run_id = @run_id
GROUP BY evento_canonico_id;
```

**Join de actores con sus eventos y OSPAs:**

```sql
SELECT
    a.actor_id,
    a.nombre_completo,
    count(DISTINCT f.evento_canonico_id) AS eventos_asistidos,
    count(DISTINCT f.ospa_id_declarada)
        FILTER (WHERE f.ospa_id_declarada <> 'NA') AS ospas_distintas
FROM etl.gold_actor a
LEFT JOIN etl.gold_attendance f
       ON f.actor_id = a.actor_id
      AND f.run_id = a.run_id
WHERE a.run_id = @run_id
GROUP BY a.actor_id, a.nombre_completo;
```

**Candidatos exactos Gold ↔ PostgreSQL (la parte difusa sigue en C#):**

```sql
SELECT g.actor_id, g.dni_final, p.actor_uid, p.codigo_legado
FROM etl.gold_actor g
JOIN pg_actor_dump p
  ON p.dni = g.dni_final
WHERE g.run_id = @run_id
  AND g.dni_final <> 'NA'
UNION
SELECT g.actor_id, g.dni_final, p.actor_uid, p.codigo_legado
FROM etl.gold_actor g
JOIN pg_actor_dump p
  ON p.telefono = g.celular_final
WHERE g.run_id = @run_id
  AND g.celular_final <> 'NA';
```

**Equivalente LINQ para agregados pequeños:**

```csharp
var evStats = fact
    .GroupBy(f => f.EventoCanonicoId)
    .Select(g => new
    {
        Evento = g.Key,
        TotalAsistencias = g.Count(),
        ActoresUnicos = g.Select(x => x.ActorId).Distinct(StringComparer.Ordinal).Count(),
        TotalFirmas = g.Count(x => x.TieneFirma == "True"),
        OspasDistintas = g.Where(x => x.OspaIdDeclarada != "NA")
                          .Select(x => x.OspaIdDeclarada)
                          .Distinct(StringComparer.Ordinal)
                          .Count()
    })
    .OrderBy(x => x.Evento, StringComparer.Ordinal)
    .ToList();
```

**Propuestas de actores (equivalente a `df.groupby("actor_key", sort=False)` y score):**

```csharp
var proposals = sourceRows
    .GroupBy(r => r.ActorKey, StringComparer.Ordinal) // conservar orden de primera aparición
    .Select(g => BuildActorProposal(g.Key, g.ToList(), firstNames, surnames))
    .OrderBy(p => p.Prioridad, StringComparer.Ordinal)
    .ThenByDescending(p => p.NFilas)
    .ThenBy(p => p.ActorKey, StringComparer.Ordinal)
    .ToList();
```

Nota sobre Polars: si se elige, usar su API de expresiones y validar los nombres exactos de métodos en 1.2.1; este documento no fija una firma concreta para no inventar API. La recomendación base es DuckDB + LINQ.

### 4.4 Diferencias de pandas a vigilar

| Tema | pandas/Python | .NET/DuckDB | Mitigación |
|---|---|---|---|
| Nulos | `NaN`, `None`, `""`, `"NA"` según contexto | `null`/`DBNull`/`""` distintos | Leer todo como texto; decidir `NA` en dominio; tests de CSV. |
| `groupby` | `sort=True` por defecto; `sort=False` en algunos bloques | `GROUP BY` ordena según collation; LINQ `GroupBy` conserva orden de aparición | Ordenar explícitamente con `StringComparer.Ordinal`; replicar `sort`/`sort=False` en cada bloque. |
| `Counter.most_common` | Empates en orden de inserción | `Dictionary` no garantiza orden histórico | Implementar contador estable o `OrderByDescending(count).ThenBy(firstIndex)`. |
| `np.percentile` | Interpolación lineal por defecto | No hay built-in | Implementar interpolación lineal explícita. |
| `np.round` | Banker's rounding | `Math.Round` por defecto `ToEven` | Probar; usar `MidpointRounding` explícito. |
| `SequenceMatcher` | `difflib` | No existe | Portar algoritmo y comparar vectores. |
| Fechas | `pd.to_datetime(..., errors="coerce")` | `DateOnly.TryParseExact` con formatos | Aceptar solo `yyyy-MM-dd`; reproducir `NaT` como `null`. |
| CSV BOM | `utf-8-sig` | `UTF8Encoding(true)` | Test de bytes de salida. |

---

## 5. Excel

### 5.1 Las 13 hojas verificadas

El libro `base_integrada_gold_avisa-v2.xlsx` se construye en `run_gold_fases_5_a_7` (5219-5389). Hojas:

| # | Hoja | Contenido | Estilo / estado |
|---|---|---|---|
| 1 | `Resumen_Integracion` | Título, 18 indicadores con fórmulas (`COUNTA`, `COUNTIF`, `IF`), tabla de distribución de correlación, `BarChart` | `NAVY_HDR`, `FONT_TITLE`, `FONT_SUB`, `OK_FILL` en fila de control, freeze `A5`, anchos 25/56/18/24/34. |
| 2 | `dim_actores` | Actores Gold consolidados | `NAVY_HDR`; `status_col="pg_correlacion_estado"`; formato condicional. |
| 3 | `dim_ospas` | OSPAs Gold | `NAVY_HDR`; `status_col="pg_correlacion_estado"`. |
| 4 | `dim_eventos` | Eventos Gold | `NAVY_HDR`. |
| 5 | `fact_asistencias` | Hecho de asistencia | `NAVY_HDR`, tab `2B547E`. |
| 6 | `quarantine_registros` | Cuarentena | `AMBER_HDR`, tab `B45309`. |
| 7 | `OSPAs_Excluidas_y_No_OSPA` | Exclusión cero pérdida | `AMBER_HDR`. |
| 8 | `Auditoria_Valores_Anulados` | Valores originales anulados a `NA` | `AMBER_HDR`, tab `D97706`. |
| 9 | `Sinonimias_Actores_PG` | Correlación actores ↔ PG | `SLATE_HDR`, tab `2E7D32`; `status_col="estado_correlacion"`. |
| 10 | `Sinonimias_Orgs_PG` | Correlación OSPAs ↔ PG | `SLATE_HDR`, tab `2E7D32`; `status_col="estado_correlacion"`. |
| 11 | `PG_Actores_Sin_Match` | Personas solo en PG | `SLATE_HDR`, tab `475569`. |
| 12 | `PG_Orgs_Sin_Match` | Organizaciones solo en PG | `SLATE_HDR`, tab `475569`. |
| 13 | `Raw_salida_pdf24_Bronze` | Bronze íntegro enlazado a Gold | `BRONZE_HDR`, tab `64748B`; `status_col="destino_gold"`. |

Elementos de formato verificados:

- Colores de cabecera: `1B365D` (navy), `34495E` (slate), `7A5230` (amber), `4A5568` (bronze).
- Zebra `F4F6F9`; OK `E6F4EA`; WARN `FEF7E0`; ALERT `FCE8E6`.
- Fuente Calibri 10/14, bordes `D1D5DB`, `wrap_text` en cabeceras, alto de fila 24.
- `freeze_panes = "A2"` en hojas de datos; `auto_filter` sobre `A1:...`.
- `full_grid` solo si `filas * columnas <= 50000`; si no, se omiten bordes/zebra para no inflar el archivo.
- Formato condicional con `CellIsRule(operator="equal", formula=[...])` para tokens:
  - OK: `MATCH_EXACTO_DNI`, `MATCH_EXACTO_NOMBRE_SIGLA`, `MATCH_GRAFO_REPRESENTANTE`, `FACT_GOLD`.
  - WARN: `POSIBLE_SINONIMO_REVISAR`.
  - ALERT: `COLISION_DNI_CON_PG_REVISAR`, `QUARANTINE`.
- `xl_safe`: elimina caracteres de control `[\x00-\x08\x0b\x0c\x0e-\x1f]`.
- Anchos de columna calculados con una muestra de 120 filas, tope 46.
- Gráfico `BarChart` en `Resumen_Integracion` (`G4`), datos `B25:D27`, categorías `A26:A27`, título, ejes, `width=18`, `height=9.5`.

### 5.2 Comparativa de librerías

| Librería | Versión verificada | Licencia | Fortalezas | Límites |
|---|---|---|---|---|
| **ClosedXML** | 0.105.1 | MIT | Estilos, fórmulas, formato condicional, autofiltro, freeze panes, anchos, tab colors; API cómoda. | Gráficos limitados; libro en memoria; no recalcula fórmulas. |
| **MiniExcel** | 2.0.2-preview.2 | Apache-2.0 | Streaming, bajo consumo, escritura/lectura rápida de hojas grandes. | Sin estilos/fórmulas/formato condicional avanzados; versión preview (no usar en producción sin aprobación). |
| **Sylvan.Data.Excel** | 0.5.8 | — | Lectura rápida de `.xlsx`. | No es escritor; no aplica para generar el libro. |
| **DocumentFormat.OpenXml** | MIT (versión a fijar) | MIT | Control total del OOXML, streaming, gráficos, tablas dinámicas; permite inyectar el `BarChart`. | API verbosa; más código y riesgo de errores de partes/relaciones. |
| **EPPlus** | Comercial desde v5 | Comercial | Gráficos y API madura. | Licencia comercial; evitar salvo licencia explícita. |

### 5.3 Estrategia recomendada

1. **ClosedXML 0.105.1** para las 13 hojas: cabeceras, estilos, fórmulas, formato condicional, autofiltro, freeze panes, anchos y sanitización `xl_safe`.
2. **Gráfico:** ClosedXML no cubre con fidelidad el `BarChart`; dos opciones:
   - **Recomendada para .NET puro:** generar el libro con ClosedXML y añadir el `ChartPart`/`BarChart` con `DocumentFormat.OpenXml` (o construir el gráfico en una plantilla `.xlsx` y copiar el `Drawing`).
   - **Transición:** dejar el gráfico a un paso Python/openpyxl (`tools/`), manteniendo el resto en .NET. Es aceptable si el gráfico es un requisito visual y no se quiere asumir el costo de OpenXml.
3. **Hojas muy grandes:** si `Raw_salida_pdf24_Bronze` o `quarantine_registros` crecen, usar MiniExcel/OpenXml en streaming para esas hojas o exportarlas también a CSV/Parquet; no cargar millones de celdas en ClosedXML. Con el volumen actual, ClosedXML es suficiente.
4. **Fórmulas:** escribir las fórmulas como texto (`FormulaA1`) y no depender de un valor calculado; al abrir en Excel/LibreOffice se recalculan. Si se necesita verificación automática, abrir con LibreOffice headless y comparar valores.
5. **Seguridad:** el libro contiene PII (DNI, celular, correo). Aplicar las reglas de `04_seguridad_observabilidad_deploy.md`: archivo en almacenamiento restringido, cifrado en reposo, retención corta, sin logs con PII.

Ejemplo ClosedXML:

```csharp
using ClosedXML.Excel;

using var wb = new XLWorkbook();
var ws = wb.Worksheets.Add("dim_actores");
ws.TabColor = XLColor.FromHtml("#1B365D");

string[] headers = { "actor_id", "dni_final", "nombre_completo", "pg_correlacion_estado" };
for (int c = 0; c < headers.Length; c++)
{
    var cell = ws.Cell(1, c + 1);
    cell.Value = headers[c];
    cell.Style.Font.Bold = true;
    cell.Style.Font.FontColor = XLColor.White;
    cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#1B365D");
}

int row = 2;
foreach (var a in actors)
{
    ws.Cell(row, 1).Value = a.ActorId;
    ws.Cell(row, 2).Value = a.DniFinal;
    ws.Cell(row, 3).Value = a.NombreCompleto;
    ws.Cell(row, 4).Value = a.PgCorrelacionEstado;
    row++;
}

ws.SheetView.FreezeRows(1);
ws.RangeUsed()!.SetAutoFilter();
ws.Column(1).Width = 18;
ws.Column(2).Width = 14;
ws.Column(3).Width = 40;
ws.Column(4).Width = 30;

ws.Range($"D2:D{row - 1}")
  .AddConditionalFormat()
  .WhenEquals("MATCH_EXACTO_DNI")
  .Fill.SetBackgroundColor(XLColor.FromHtml("#E6F4EA"));

wb.SaveAs("base_integrada_gold_avisa-v2.xlsx");
```

Para el resumen, las fórmulas se escriben con `FormulaA1`, por ejemplo:

```csharp
wsRes.Cell("C6").FormulaA1 = $"=COUNTA(fact_asistencias!A2:A{nFact})";
wsRes.Cell("C8").FormulaA1 = "=C6+C7-C5";
wsRes.Cell("D8").FormulaA1 = "=IF(C8=0,\"OK_CERO_PERDIDA\",\"REVISAR\")";
```

### 5.4 Qué se pierde y cómo se verifica

| Elemento | ClosedXML | OpenXml | MiniExcel | Mitigación |
|---|---|---|---|---|
| Estilos/fuentes/bordes | Sí | Sí (manual) | No | ClosedXML. |
| Fórmulas | Sí (texto, sin cálculo) | Sí | No | Verificar con LibreOffice/Excel. |
| Formato condicional | Sí (`AddConditionalFormat`) | Sí (manual) | No | Reproducir los 7 tokens y rangos. |
| Autofiltro/freeze | Sí | Sí | No | ClosedXML. |
| Gráfico `BarChart` | Limitado | Sí | No | OpenXml o fallback Python. |
| Streaming de hojas enormes | Limitado (memoria) | Sí | Sí | MiniExcel/OpenXml para raw/audit si crece. |
| Recalcular fórmulas | No | No | No | Excel/LibreOffice; no confundir valor en caché con fórmula. |

Validación automática propuesta: descomprimir el `.xlsx` y comparar `xl/workbook.xml` (nombres/orden de hojas), `xl/worksheets/sheet*.xml` (dimensiones, cabeceras, fórmulas), `xl/styles.xml` (fills/fonts), `xl/conditionalFormatting` (rangos/reglas) y `xl/charts/chart*.xml` (si existe). Además, abrir en LibreOffice headless para comprobar que no hay corrupción.

---

## 6. Publicación Gold a `core.*` en PostgreSQL

### 6.1 Estado real y destino

El script verificado **no** escribe PostgreSQL. `run_gold_fases_5_a_7` lee `actores_pii_final.csv` (22 columnas) y `organizaciones_pii.csv` (48 columnas), calcula correlación y deja columnas `pg_correlacion_estado`, `pg_actor_uid`, `pg_org_actor_uid`, `correlacion_postgresql`. La base ya tiene:

- `core.evento` y `core.evento_asistencia` (`migration/105_eventos_asistencia.sql`).
- `core.actores`, `core.actor_datos_personales`, `core.organizaciones`, `core.actor_membresia` (`docs/AVISA_V10_ESQUEMA_UNIFICADO.sql:528-561`).
- `core.evento_asistencia` incluye `nombre_original` y `dni` en claro; `04_seguridad_observabilidad_deploy.md` lo marca como riesgo PII. La publicación **no debe** poblar esas columnas con PII en claro.

Mapeo propuesto:

| Gold | Staging | Destino `core.*` | Clave natural | Observaciones |
|---|---|---|---|---|
| `dim_eventos` | `etl.gold_event` | `core.evento` | `evento_canonico_id` | `NA` → `NULL` en `fecha_evento`; conservar `id_evento_pagina`, `paginas`, `alerta_origen`, `vlm_*`, contadores. |
| `fact_asistencias` | `etl.gold_attendance` | `core.evento_asistencia` | `(evento_canonico_id, actor_uid)` | Requiere resolver `actor_uid`; `organizacion_id` puede ser `ospa_id` o UUID; `nombre_original`/`dni` no se escriben en claro. |
| `dim_actores` | `etl.gold_actor` | `core.actores` + `core.actor_datos_personales` | `actor_uid` | `naturaleza='persona'`; `origen_dato` debe ser un valor permitido (`AVISA_HISTORICO`/`WORKFLOW`); PII cifrada en `actor_datos_personales`. |
| `dim_ospas` | `etl.gold_ospa` | `core.actores` + `core.organizaciones` | `actor_uid` | `naturaleza='organizacion'`; `abreviatura`, `region_id`, `razon_social`; `representante_uid` si se resuelve. |
| `dim_actores` / `dim_ospas` | `etl.gold_actor` / `etl.gold_ospa` | `core.actor_membresia` | `(persona_uid, organizacion_uid, valid_from)` | Proponer índice único; si no existe, `WHERE NOT EXISTS` o migración. |
| `etl.gold_audit_dropped` | `etl.gold_audit_dropped` | No va a `core` | — | Evidencia de cero pérdida; retención/seguridad PII. |
| `pg_correlacion_*` | `etl.pg_correlation` | No sobrescribe `core` automáticamente | — | Enriquecimientos propuestos (`APORTA_DNI`, etc.) requieren HITL antes de aplicar a `core`. |
| `quarantine_registros` | `etl.quarantine_row` | No va a `core` | — | Cuarentena y reproceso. |

### 6.2 Flujo de publicación

```mermaid
flowchart TD
    G["etl.gold_* + hitl.review_decision"] --> S1["Validar invariantes<br/>conteos, unicidad, regex, JSON"]
    S1 --> S2["Resolver actor_uid / org_uid<br/>etl.actor_id_map"]
    S2 --> S3["Cargar staging<br/>Npgsql COPY BINARY"]
    S3 --> S4["Validación SQL<br/>conservación y claves"]
    S4 --> T1["Transacción core<br/>advisory lock + upserts"]
    T1 --> T2["core.evento<br/>core.actores<br/>core.organizaciones<br/>core.evento_asistencia<br/>core.actor_membresia"]
    T2 --> A["audit.etl_publication<br/>conteos + checksum"]
    A --> OK["etl.run.status = published"]
    T1 -.->|error| RB["ROLLBACK core<br/>registrar error en etl.run"]
```

### 6.3 Transacciones, idempotencia y bloqueo

- **Una transacción por publicación a `core.*`**. El staging puede cargarse en una transacción previa (idempotente por `run_id`); si falla la publicación, el staging queda para diagnóstico y `core.*` no se modifica.
- **Lock de publicación:** `SELECT pg_advisory_xact_lock(hashtext('avisa.etl.gold.publish'));` al inicio de la transacción; serializa publicadores y evita carreras entre corridas.
- **Aislamiento:** `ReadCommitted` con advisory lock y upserts explícitos; si se requiere consistencia de lectura entre tablas, `RepeatableRead`/`Serializable` con reintento. Fijar `SET LOCAL lock_timeout` y `statement_timeout`.
- **Idempotencia:**
  - `etl.run` único por `(pipeline_version, input_sha256, config_hash)`; si existe `published`, `publish` devuelve el resultado sin reescribir.
  - `etl.source_row` único `(run_id, row_id)`.
  - `etl.gold_attendance` único `(run_id, source_row_id)`.
  - `etl.actor_id_map` único `(actor_key)` o `(run_id, actor_id_gold)`; el `actor_uid` estable se reutiliza entre corridas.
  - Upserts `ON CONFLICT` en `core.evento`, `core.evento_asistencia`, `core.actores`, `core.organizaciones`, `core.actor_datos_personales`; `WHERE ... IS DISTINCT FROM` para no contar actualizaciones no-op.
- **Conteos:** cada upsert registra `rows_inserted`, `rows_updated`, `rows_unchanged`; una segunda ejecución con el mismo run debe dar `0` cambios en `core.*`.

### 6.4 Carga masiva con Npgsql y upserts

Npgsql 11.0.0 permite `COPY` binario; Dapper 2.1.100 es útil para consultas y upserts pequeños. Para staging:

```csharp
await using var conn = new NpgsqlConnection(connectionString);
await conn.OpenAsync();

await using var tx = await conn.BeginTransactionAsync();
await using (var importer = await conn.BeginBinaryImportAsync(
    "COPY etl.staging_attendance (run_id, source_row_id, actor_id, evento_canonico_id, ospa_id_declarada, page, event_id_origen, numero_fila, tiene_firma) FROM STDIN (FORMAT BINARY)"))
{
    foreach (var r in rows)
    {
        await importer.StartRowAsync();
        await importer.WriteAsync(runId, NpgsqlDbType.Uuid);
        await importer.WriteAsync(r.SourceRowId, NpgsqlDbType.Text);
        await importer.WriteAsync(r.ActorId, NpgsqlDbType.Text);
        await importer.WriteAsync(r.EventoCanonicoId, NpgsqlDbType.Text);
        await importer.WriteAsync(r.OspaIdDeclarada, NpgsqlDbType.Text);
        await importer.WriteAsync(r.Page, NpgsqlDbType.Integer);
        await importer.WriteAsync(r.EventIdOrigen, NpgsqlDbType.Text);
        await importer.WriteAsync(r.NumeroFila, NpgsqlDbType.Text);
        await importer.WriteAsync(r.TieneFirma, NpgsqlDbType.Text);
    }
    await importer.CompleteAsync();
}
await tx.CommitAsync();
```

Upsert de eventos:

```sql
INSERT INTO core.evento (
    evento_canonico_id, event_ids_origen, id_evento_pagina, paginas,
    fecha_evento, lugar_evento, tema_evento, local_codigo, local_nombre,
    vlm_recomendacion, vlm_confianza, alerta_origen,
    total_asistencias, actores_unicos, total_firmas, ospas_distintas,
    fechas_detectadas_origen, lugares_detectados_origen, temas_detectados_origen
)
SELECT
    evento_canonico_id, event_ids_origen, id_evento_pagina, paginas,
    NULLIF(fecha_evento, 'NA')::date, lugar_evento, tema_evento,
    local_codigo, local_nombre, vlm_recomendacion, vlm_confianza, alerta_origen,
    total_asistencias, actores_unicos, total_firmas, ospas_distintas,
    fechas_detectadas_origen, lugares_detectados_origen, temas_detectados_origen
FROM etl.gold_event
WHERE run_id = @run_id
ON CONFLICT (evento_canonico_id) DO UPDATE SET
    event_ids_origen = EXCLUDED.event_ids_origen,
    id_evento_pagina = EXCLUDED.id_evento_pagina,
    paginas = EXCLUDED.paginas,
    fecha_evento = EXCLUDED.fecha_evento,
    lugar_evento = EXCLUDED.lugar_evento,
    tema_evento = EXCLUDED.tema_evento,
    local_codigo = EXCLUDED.local_codigo,
    local_nombre = EXCLUDED.local_nombre,
    vlm_recomendacion = EXCLUDED.vlm_recomendacion,
    vlm_confianza = EXCLUDED.vlm_confianza,
    alerta_origen = EXCLUDED.alerta_origen,
    total_asistencias = EXCLUDED.total_asistencias,
    actores_unicos = EXCLUDED.actores_unicos,
    total_firmas = EXCLUDED.total_firmas,
    ospas_distintas = EXCLUDED.ospas_distintas,
    fechas_detectadas_origen = EXCLUDED.fechas_detectadas_origen,
    lugares_detectados_origen = EXCLUDED.lugares_detectados_origen,
    temas_detectados_origen = EXCLUDED.temas_detectados_origen
WHERE core.evento.evento_canonico_id = EXCLUDED.evento_canonico_id;
```

Upsert de asistencias (con `actor_uid` ya resuelto en el staging):

```sql
INSERT INTO core.evento_asistencia (
    evento_canonico_id, actor_uid, asistio, organizacion_id, cargo, fuente
)
SELECT
    evento_canonico_id, actor_uid, TRUE, organizacion_id, cargo, 'ETL_PDF24'
FROM etl.staging_attendance_uid
WHERE run_id = @run_id
ON CONFLICT (evento_canonico_id, actor_uid) DO UPDATE SET
    asistio = EXCLUDED.asistio,
    organizacion_id = EXCLUDED.organizacion_id,
    cargo = EXCLUDED.cargo,
    fuente = EXCLUDED.fuente;
```

Notas sobre `core.actores`/`core.organizaciones`:

- `core.actores` exige `nombre_actual`, `naturaleza`, `tipo_actor_id`, `rol_actor_id`; `origen_dato` solo admite `MANUAL`, `KAG`, `WORKFLOW`, `AVISA_HISTORICO`, `WHATSAPP`. Usar `AVISA_HISTORICO` o `WORKFLOW`, o proponer migración para `ETL_PDF24`.
- `core.actores.nivel_clasificacion` y `core.actor_datos_personales.nivel_clasificacion` deben respetar la política de clasificación; no bajar niveles por conveniencia.
- `core.organizaciones` es 1:1 con `core.actores` por `actor_uid`; insertar primero el actor y luego la organización.
- `core.actor_datos_personales` usa cifrado pgcrypto (`dni_cifrado`, `email_cifrado`, `telefono_cifrado` según `04_seguridad_observabilidad_deploy.md`). La publicación debe usar una función/rol con acceso controlado a la clave; **nunca** guardar PII en claro en `etl.*` ni en logs. Verificar las columnas exactas de la base viva antes de escribir.
- `core.evento_asistencia.nombre_original` y `dni`: dejarlos `NULL` o migrarlos a cifrado/hash; no poblarlos en claro. Si se requiere trazabilidad, usar `source_row_id` en `etl.gold_attendance` y la referencia `actor_uid`.

### 6.5 Resolución de `actor_uid` e idempotencia

`dim_actores` usa IDs Gold (`ACT_G0001`), no UUID. La publicación necesita una tabla de mapeo:

```sql
CREATE TABLE IF NOT EXISTS etl.actor_id_map (
    run_id uuid NOT NULL,
    actor_id_gold text NOT NULL,
    actor_uid uuid NOT NULL,
    match_method text NOT NULL, -- MATCH_EXACTO_DNI, MATCH_ALTA_CONF, NUEVO, etc.
    confidence numeric(6,4),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (run_id, actor_id_gold)
);
```

Regla:

1. Si `dim_actores.pg_actor_uid` es un UUID válido y el estado es de match, reutilizarlo.
2. Si no hay match, buscar en `etl.actor_id_map` por `actor_key`/DNI normalizado de corridas anteriores.
3. Si sigue sin existir, generar un UUID nuevo, insertar en `core.actores` y registrar el mapeo.
4. Para OSPAs, análogo con `etl.org_id_map` y `core.organizaciones`.

La publicación no debe fusionar actores automáticamente por DNI si hay colisión (`COLISION_DNI_CON_PG_REVISAR`): esos casos van a HITL o quedan como `SIN_MATCH_NUEVO_PARA_PG` hasta revisión.

### 6.6 Auditoría y RLS

- `audit.etl_publication` append-only con conteos, checksum y `published_by`; triggers rechazan `UPDATE`/`DELETE`/`TRUNCATE`.
- `etl.run` cambia a `published` solo si la transacción de `core.*` hizo commit.
- Rol de publicación dedicado (propuesto `etl_publisher`) con permisos mínimos: `INSERT/UPDATE` en las tablas destino y `SELECT` en catálogos; no `SUPERUSER`. Si las políticas RLS de `core.*` lo bloquean, usar funciones `SECURITY DEFINER` acotadas o un rol de migración con `BYPASSRLS` solo para el job, aprobado explícitamente; no reutilizar el rol de la API.
- `migration/105_eventos_asistencia.sql` solo concede `SELECT` a `avisa_app`; la publicación requiere una migración nueva que conceda los privilegios al rol de ETL y, si se decide, añada el índice único de `actor_membresia`.
- Toda lectura/escritura de PII debe registrarse en `audit.datos_personales_acceso` según el contrato existente; no ampliar su `CHECK` sin migración revisada.

---

## 7. Qué portar 1:1, qué repensar y qué dejar en Python

### 7.1 Portar 1:1 (paridad funcional y numérica)

| Bloque | Razón |
|---|---|
| Catálogos y constantes (`DUMMY_DNIS`, `PUBLIC_ENTITY_RE`, `RENIEC_GEO_PATTERNS`, `GEO_TABLE`, `BASE_OCR_COST`, `B1_POS_PAIRS`, `B1_HARD_NEG_PAIRS`, etc.) | Son la memoria del negocio; cualquier cambio altera resultados. |
| Normalización (`clean_ws`, `norm_ascii`, `norm_alpha`), emails/teléfonos, UBIGEO, expansión OSPA. | Reglas determinísticas y probadas contra datos reales. |
| `SequenceMatcher`/`token_sim`, `OCRSimilarity`, `learn_empirical_ocr_costs`, `spanish_phonetic`, `sunat_ruc_valid`, `reniec_check_digit`. | Alimentan scores; deben dar los mismos valores. |
| Parsers semi-Markov (`BaseSemiMarkovParser`, `DiscriminativeSemiMarkovParser`, `DiscriminativeSemiMarkovParserCampeon`). | La matemática de scoring es el núcleo; solo la inferencia LR pasa a ONNX. |
| MILP `solve_milp_component`/`exact_milp_cc`, `greedy_cc`, `milp_limit=24`, fast-path `k<=2`. | Paridad con SciPy/HiGHS y fallback. |
| Track A/B del campeón, features, EM/PAVA, umbrales y orden de pasadas A1→B1→A2→B2. | Es la arquitectura campeona verificada. |
| Benchmarks A1/A2/B1, auditoría DNI, métricas y semillas. | Permiten comparar antes/después. |
| Gold fases 5-7: UBIGEO jerárquico, consolidación, `choose_longest_valid`, EB + Otsu, correlación 3 pasadas, auditoría cero pérdida. | Es el resultado publicado y auditado. |
| Layout Excel: nombres de hojas, orden, columnas, fórmulas, colores, formato condicional, anchos, freeze, autofiltro. | Requisito de entrega y comparabilidad. |

### 7.2 Repensar

| Bloque actual | Diseño nuevo | Motivo |
|---|---|---|
| CSV `validacion_*.csv` como fuente de verdad | `hitl.*` en PostgreSQL + cola + decisiones inmutables + adaptador CSV | Concurrencia, auditoría, trazabilidad, no perder decisiones en archivos. |
| `decision_humana` como JSON opaco | Columnas tipadas + `raw_decision jsonb` para compatibilidad | Consultas, validaciones y UI; el JSON actual se conserva como evidencia. |
| Correlación contra dumps CSV | Staging SQL + consultas de candidatos + scoring C# | Evita desactualización y permite reutilizar `core.actores`/`core.organizaciones`; mantiene scoring difuso en C#. |
| Publicación inexistente | `Avisa.Etl.Persistence` con staging, COPY, upserts, advisory lock, auditoría | Idempotencia y transaccionalidad. |
| pandas | LINQ/records + DuckDB.NET | Menos dependencias, mejor depuración, SQL para agregaciones. |
| Excel con openpyxl | ClosedXML + OpenXml (gráfico) | .NET nativo; se conserva el layout. |
| `run_stage_hitl` + `run_champion_pipeline` + `run_gold_fases_5_a_7` como un solo script | Comandos separados e idempotentes + `etl.run` | Reejecución parcial, observabilidad, menos acoplamiento. |
| Prints de benchmark | Resultados estructurados (JSON/DB) + salida legible | Comparación automática y CI. |

### 7.3 Dejar en Python

| Bloque | Motivo |
|---|---|
| OCR/VLM (`scripts/ocr/src/`) | Ya existe, usa modelos/visión y contratos propios; reescribirlo no es parte de este ETL. |
| Entrenamiento/exportación de modelos sklearn (`tools/onnx-export/`) | `skl2onnx` y scikit-learn son el camino natural; se ejecuta offline y se versiona el `.onnx`. |
| Oráculo de paridad (`pipeline_integrado_avisa.py`) | Se ejecuta en un directorio aislado para generar fixtures y comparar; no se modifica. |
| Experimentación/benchmarks exploratorios | SciPy/sklearn/notebooks son más rápidos para probar nuevas variantes. |
| Gráfico Excel, si se decide no usar OpenXml | Un paso Python/openpyxl puede añadir el `BarChart` sin bloquear el resto. |
| `run_stage_gold` legado | No se porta; se conserva como referencia histórica. |

### 7.4 No vale la pena portar

- `run_stage_gold` (duplicado legado) y `solve_milp_cc`/`solve_milp_component` duplicados: unificar en un solo componente.
- `run_stage_hitl` como generador principal de CSV: conservar solo el adaptador de exportación/importación.
- `pava_increasing` y `pava_inc` duplicados, `learn_empirical_ocr_costs`/`learn_ocr_costs` duplicados, `infer_reniec_ubigeo`/`infer_reniec_ubigeo_gold` con diferencias: unificar con tests que demuestren equivalencia donde corresponda.
- Prints y formateo de consola: reemplazar por `ILogger` y resultados estructurados.

---

## 8. Plan por fases, riesgos y criterios de aceptación

### 8.1 Plan por fases

| Fase | Entregable | Criterio de salida |
|---|---|---|
| **F0 · Oráculo y fixtures** | Ejecutar `pipeline_integrado_avisa.py` en directorio aislado sobre copias de `salida_pdf24.csv`, `*_resuelto.csv`, `actores_pii_final.csv`, `organizaciones_pii.csv`; capturar CSV, Excel, métricas y hashes. | Fixtures reproducibles; SHA-256 de entradas/salidas; línea base de tiempos y memoria. |
| **F1 · Scaffold .NET + dominio** | Solución `net10.0`, proyectos, `packages.lock.json`, CI, tests; catálogos, normalización, UBIGEO, OCRSimilarity, parsers base. | Tests unitarios verdes contra vectores Python; `dotnet test` en CI. |
| **F2 · HITL en BD** | Migración `etl.*`/`hitl.*`; importador/exportador CSV; cola, claim, decisión, concurrencia optimista, auditoría; API/CLI de revisión. | Propuestas y decisiones reproducen los CSV actuales; prueba de conflicto 409 y de idempotencia. |
| **F3 · MILP/ML y benchmarks** | Wrapper `Highs.Native`; `ExactMilpClusterer`; exportación ONNX + runtime; Hungarian; A1/A2/B1 y auditoría DNI. | Objetivo/partición equivalentes; ONNX `max_abs_diff <= 1e-6`; métricas dentro de tolerancia. |
| **F4 · Campeón + Gold + Excel** | Track A/B, fases 5-7, correlación, invariantes, libro de 13 hojas. | CSV Gold equivalentes; Excel con 13 hojas, fórmulas, formato condicional y gráfico. |
| **F5 · Publicación `core.*`** | `GoldPublisher`: staging, COPY, upserts, advisory lock, `audit.etl_publication`, resolución de UUID, PII. | Publicación idempotente; segunda corrida con 0 cambios; rollback probado; auditoría completa. |
| **F6 · Sombra y corte** | Ejecución paralela Python/.NET; comparador; feature flag; rollback; deprecación de CSV como fuente de verdad. | Diferencias dentro de tolerancias acordadas; aprobación operativa; runbook de rollback. |

### 8.2 Riesgos de paridad numérica y operativa

| Riesgo | Dónde aparece | Mitigación | Tolerancia / prueba |
|---|---|---|---|
| Versión de HiGHS distinta a la de SciPy | `Highs.Native 1.16.1` vs `scipy.optimize.milp` | Registrar versión de HiGHS; fijar opciones equivalentes; comparar objetivo/partición; si no hay paridad, mantener MILP en Python o fijar build nativo. | Objetivo `<= 1e-9`; partición equivalente; si hay empate, documentar. |
| Empates en MILP/Hungarian | `exact_milp_cc`, `linear_sum_assignment` | Orden canónico de variables; desempate explícito; Hungarian `double` para paridad o escala fija en OrTools. | Misma partición/asignación en fixtures; test de empates. |
| `skl2onnx`/versión sklearn/opset | Parser y Gold 7B | Fijar versiones; exportar y validar `predict_proba`; leer nombres/tipos de `graph.input/output`. | `max_abs_diff <= 1e-6`. |
| `SequenceMatcher` y regex Unicode | `seq_sim`, `token_sim`, `norm_ascii`, `norm_alpha` | Portar algoritmo; usar `InvariantCulture`; tests con acentos, `ñ`, espacios, mayúsculas. | Igualdad exacta en vectores; `1e-12` en floats. |
| Orden de `groupby`, `Counter.most_common`, `OrderBy` | Propuestas HITL, Gold, benchmark | Orden explícito con `StringComparer.Ordinal`; contador estable; replicar `sort`/`sort=False`. | Mismos IDs/orden en CSV; tests de empates. |
| `np.percentile`, `np.round`, `np.clip` | Otsu, participación, MILP | Implementar interpolación lineal y redondeo explícito; `double`. | `1e-9` en scores; `1e-3` en JSON redondeado. |
| Diferencia de orden de operaciones flotantes | EM/PAVA, scores, Gold | `double`; evitar `decimal`; comparar con tolerancia; no reordenar sumas sin test. | `1e-9` en scores; `1e-6` en probabilidades ONNX. |
| CSV: BOM, comillas, `NA`/vacío | Entrada/salida HITL/Gold | Leer todo como texto; escribir UTF-8 BOM; no convertir `NA` a `null` en CSV. | Diff de bytes/columnas; mismas filas. |
| Fórmulas/gráfico Excel | `Resumen_Integracion` | ClosedXML + OpenXml chart o fallback; verificar OOXML; abrir en LibreOffice. | 13 hojas, fórmulas y chart XML presentes. |
| Idempotencia y concurrencia DB | Publicación `core.*` | Advisory lock, staging único, upserts, `idempotency_key`, auditoría. | Segunda corrida 0 cambios; dos publicadores no se pisan; rollback limpio. |
| PII en staging/Excel/logs | Todo el flujo | Cifrado, redacción, permisos, retención; no poblar `evento_asistencia.nombre_original`/`dni`. | Revisión de seguridad; tests de redacción; `audit.datos_personales_acceso`. |
| Licencias | Paquetes NuGet | Evitar EPPlus comercial; no usar MiniExcel preview sin aprobación; `packages.lock.json`. | Revisión de licencias en CI. |
| Entorno sin SDK | Build local | Instalar `extra/dotnet-sdk-10.0` o compilar en contenedor. | `dotnet --info` y build reproducible. |

### 8.3 Criterios de aceptación verificables

| Área | Criterio |
|---|---|
| **HITL** | Para el mismo `salida_pdf24.csv`, los conjuntos de propuestas de eventos/actores/OSPAs, sus IDs, prioridades, alertas y campos propuestos coinciden con Python (salvo orden de presentación documentado). Una decisión `parcial`/`requiere_humano`/`auto_ok` se guarda, se recupera y se aplica igual que el JSON actual. Un `If-Match` obsoleto devuelve 409 y no modifica datos. `audit` y `review_decision` son append-only. |
| **MILP** | Para cada componente `k <= 24`, el estado es óptimo, el objetivo coincide dentro de `1e-9` y la partición es equivalente; componentes `>24` usan `greedy_cc` y los contadores `milp_cnt`/`greedy_cnt` coinciden. |
| **ML** | `predict_proba` ONNX vs sklearn `max_abs_diff <= 1e-6` en un corpus de tokens de los fixtures; `pcache` y mezcla producen los mismos scores. |
| **Benchmarks** | A1/A2/B1 reproducen las métricas impresas por Python dentro de `1e-6` (o `1e-9` para AUC) usando los mismos fixtures/semillas; la auditoría DNI produce los mismos conteos. |
| **Gold** | Mismos `dim_eventos`, `dim_actores`, `dim_ospas`, `fact_asistencias`, `quarantine_registros`: mismas claves y conteos; `fact + quarantine == raw`; unicidad de IDs; DNI `^\d{8}$`, celular `^9\d{8}$`, ubigeo `^\d{6}$`; JSON de `reuniones`/`participatividad`/`correlacion_postgresql` parseable; scores dentro de `1e-9`. |
| **Excel** | Libro con las 13 hojas en el mismo orden y nombres; cabeceras y filas equivalentes; fórmulas de `Resumen_Integracion` equivalentes; formato condicional en los rangos/tokens verificados; gráfico presente; el archivo abre sin reparaciones en Excel/LibreOffice. |
| **Publicación** | `core.evento`/`core.evento_asistencia`/`core.actores`/`core.organizaciones`/`core.actor_datos_personales`/`core.actor_membresia` con los conteos esperados; una segunda ejecución del mismo `run_id` produce 0 inserciones/actualizaciones; un error a mitad hace rollback de `core.*` y deja `etl.run` en `failed`; `audit.etl_publication` registra el resultado. |
| **Seguridad** | No hay DNI/teléfono/correo en claro en logs, `audit.*` ni staging sin cifrar; `core.evento_asistencia.nombre_original`/`dni` no se poblan en claro; el rol de publicación no es superusuario; las pruebas de RLS/permisos pasan. |
| **Rendimiento** | No regresión superior a 2× frente a la línea base Python en el mismo host para el mismo input, o presupuesto acordado tras F0. |

### 8.4 Decisiones abiertas

1. **Versión exacta de HiGHS** incluida en `Highs.Native 1.16.1` y sus defaults frente a `scipy.optimize.milp`; hay que inspeccionar el header/runtime antes de fijar la tolerancia de paridad.
2. **Correlación directa vs dumps CSV** durante la transición: el diseño recomienda staging SQL + scoring C#, pero el flujo actual usa `actores_pii_final.csv`/`organizaciones_pii.csv`; conviene mantener ambos hasta F6.
3. **PII en `core.evento_asistencia`**: decidir si se migran/eliminan `nombre_original` y `dni` o se cifran; no poblar en claro.
4. **Rol de publicación y RLS**: definir `etl_publisher` y si usa funciones `SECURITY DEFINER` o un rol de migración acotado.
5. **Gráfico Excel**: OpenXml puro vs fallback Python/openpyxl; depende de si el gráfico es requisito bloqueante.
6. **Migración de `actor_membresia`**: agregar índice único `(persona_uid, organizacion_uid, valid_from)` para upsert idempotente.
7. **Número de migración** para `etl.*`/`hitl.*`/`audit.etl_publication`; debe coordinarse con el consecutivo vigente del repo.
8. **Origen de `*_resuelto.csv`**: confirmar si la resolución VLM es un paso externo al script o parte del worker Python, y dónde se registra su versión/modelo.

---

## 9. Referencias verificadas

| Referencia | Ubicación |
|---|---|
| Contrato de entrada OCR (28 columnas) | `scripts/ocr/src/pipeline.py:84-91` |
| Pipeline ETL completo | `pipeline_integrado_avisa.py` (5 448 líneas) |
| Fases HITL 0-4 | `pipeline_integrado_avisa.py:288-924` |
| `run_stage_hitl` | `pipeline_integrado_avisa.py:1273-1299` |
| Primitivas de texto/OCR/DNI | `pipeline_integrado_avisa.py:1301-1483` |
| Parsers semi-Markov | `pipeline_integrado_avisa.py:1485-1698`, `2625-2778` |
| Benchmarks A1/A2/B1 | `pipeline_integrado_avisa.py:1700-2380` |
| MILP y greedy | `pipeline_integrado_avisa.py:1775-1902`, `2529-2623` |
| Arquitectura campeona | `pipeline_integrado_avisa.py:2780-3686` |
| Gold fases 5-7 | `pipeline_integrado_avisa.py:3906-5397` |
| Excel 13 hojas | `pipeline_integrado_avisa.py:5219-5389` |
| Ejecución principal | `pipeline_integrado_avisa.py:5403-5448` |
| Tablas `core.evento` / `core.evento_asistencia` | `migration/105_eventos_asistencia.sql` |
| Tablas `core.actores` / `core.actor_datos_personales` / `core.organizaciones` / `core.actor_membresia` | `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql:528-561` |
| Seguridad, PII, RLS, worker y despliegue | `docs/control_plane/04_seguridad_observabilidad_deploy.md` |
| Dumps PostgreSQL de entrada | `actores_pii_final.csv` (22 columnas), `organizaciones_pii.csv` (48 columnas) |
| CSV HITL resueltos | `scripts/ocr/validacion_eventos_campeon_resuelto.csv`, `validacion_actores_campeon_resuelto.csv`, `validacion_ospas_campeon_resuelto.csv` |

### 9.1 Paquetes NuGet verificados

| Paquete | Versión | Licencia | Uso en este diseño |
|---|---|---|---|
| `Highs.Native` | 1.16.1 | MIT | MILP de paridad con SciPy/HiGHS; wrapper P/Invoke. |
| `Google.OrTools` | 9.15.6755 | Apache-2.0 | MILP nuevo (`MPSolver`), `LinearSumAssignment`. |
| `Microsoft.ML.OnnxRuntime` | 1.32.0 | MIT | Inferencia de `TfidfVectorizer` + `LogisticRegression` exportados. |
| `Microsoft.ML` | 6.0.0 | MIT | Alternativa si se reentrena; no paridad sklearn. |
| `DuckDB.NET.Data` | 2.0.1 | MIT | Lectura CSV/Parquet, joins, groupby, staging. |
| `Polars.NET` | 1.2.1 | MIT | Alternativa columnar opcional. |
| `ClosedXML` | 0.105.1 | MIT | Libro Excel, estilos, fórmulas, formato condicional. |
| `MiniExcel` | 2.0.2-preview.2 | Apache-2.0 | Streaming de hojas grandes; evitar en producción sin aprobar preview. |
| `Sylvan.Data.Excel` | 0.5.8 | — | Lectura rápida; no es escritor. |
| `EPPlus` | Comercial desde v5 | Comercial | Evitar salvo licencia explícita. |
| `DocumentFormat.OpenXml` | MIT (fijar versión) | MIT | Control total OOXML y gráfico. |
| `Npgsql` | 11.0.0 | — | Conexión, `COPY` binario, transacciones. |
| `Dapper` | 2.1.100 | — | Consultas/upserts pequeños. |
| `Microsoft.EntityFrameworkCore` | — | — | Alternativa ORM; no necesaria para el publicador set-based. |
| .NET runtime | 10.0.14 (sin SDK) | — | Instalar `extra/dotnet-sdk-10.0` o compilar en contenedor. |

---

**Resumen de cierre:** el port conserva 1:1 las reglas de negocio y la matemática de paridad (normalización, parsers, MILP, campeón, Gold, benchmarks, layout Excel), pero reemplaza la persistencia CSV por una cola HITL en PostgreSQL con concurrencia optimista y auditoría, usa `Highs.Native` para el MILP existente y ONNX Runtime para la inferencia sklearn, evita emular pandas con LINQ/DuckDB, genera el libro con ClosedXML (gráfico vía OpenXml o fallback) y publica a `core.*` con staging, `COPY`, upserts, advisory lock e idempotencia. La migración se valida en sombra contra `pipeline_integrado_avisa.py` antes de cortar.
