# 10 — Workflow de contraste contra `core` (listas de asistencia ≤5 páginas)

## 1. Confirmación y regla única de verdad

El diseño es coherente: un solo extractor (VLM), un solo evaluador de confianza (LLM) y todo lo demás como evidencia. El contraste contra `core` es una etapa **posterior y determinística** que no compite con la extracción.

| Capa | Rol | No hace |
|---|---|---|
| VLM | Extrae cabecera y filas (único extractor) | No decide identidad ni escribe en `core` |
| LLM | Recibe extracción + logprobs + evidencia Tesseract/OpenCV + chequeos + contexto y emite nota de confianza (`estado`, `recomendacion`, `confianza`, `nota`) | No re-extrae ni reescribe valores |
| Tesseract/OpenCV/reglas | Evidencia para el LLM y normalizaciones explícitas auditadas | No es verdad paralela |
| Contraste `core` | Resuelve reunión/persona/organización/institución y decide escritura | No altera la extracción |

**Regla dura:** el valor final de cada campo es el del VLM (normalizado de forma explícita); el LLM solo lo evalúa; el contraste solo lo enlaza o lo manda a HITL.

---

## 2. Workflow mínimo para ≤5 páginas

| # | Etapa | Entrada | Salida | Paralelismo / caché |
|---|---|---|---|---|
| 0 | Ingesta | PDF | `sha256`, `pageCount<=5`, MIME, `uploadId` | Caché por `sha256`; idempotencia por hash |
| 1 | Render | PDF | PNG/Mat por página (MuPDF.NET) | Paralelo por página |
| 2 | Cabecera VLM | Crop cabecera | `ExtractionResult<HeaderExtraction>` | Paralelo con etapa 3 |
| 3 | Evidencia de página | Página renderizada | `PageEvidence` (OpenCV) + `OcrEvidence` (Tesseract) + reglas | Paralelo con etapa 2 |
| 4 | Confianza cabecera | `EvidenceBundle(header)` | `ConfidenceNote` | Caché por hash de evidencia |
| 5 | Partición de eventos | Cabeceras + notas | 1..N eventos por PDF | Secuencial por página |
| 6 | Segmentación de filas | Cuerpo de página | `RowCrop[]` (DNI, firma, ink, vacía) | Paralelo por página |
| 7 | Filas VLM | `RowCrop` | `ExtractionResult<AttendanceRowExtraction>[]` | Concurrencia acotada; caché por `(sha256,page,row,promptVersion,model)` |
| 8 | Confianza filas | `EvidenceBundle[]` | `ConfidenceNote[]` | 1 request LLM por página (patrón `validacionVLM.ipynb`) |
| 9 | Normalización/derivación | Filas + cabecera | DNI→`dni_hmac`, RUC, fechas, siglas | Determinístico |
| 10 | Contraste `core` | Evento + filas | `ContrastResult` (reunión, personas, orgs, instituciones) | Resolvers en paralelo; catálogos cacheados por lote |
| 11 | Política y salida | `ContrastResult` + notas | Auto-escritura / HITL / propuesta de creación / bloqueo | Transacción por reunión |

```mermaid
flowchart TD
    PDF["PDF <=5 paginas"] --> ING["Ingesta: SHA-256, pageCount"]
    ING --> REN["Render MuPDF.NET"]
    REN --> HVLM["Capa 1: VLM cabecera"]
    REN --> EVID["Evidencia: OpenCV + Tesseract + reglas"]
    HVLM --> HLLM["Capa 2: LLM confianza cabecera"]
    EVID --> HLLM
    HLLM --> PART["Particion de eventos"]
    PART --> SEG["Segmentacion de filas"]
    SEG --> RVLM["Capa 1: VLM filas"]
    SEG --> REVID["Evidencia de fila"]
    RVLM --> RLLM["Capa 2: LLM confianza filas"]
    REVID --> RLLM
    RLLM --> NORM["Normalizacion y derivacion"]
    NORM --> CONT["Contraste core: reunion, persona, organizacion, institucion"]
    CONT --> POL["Politica de escritura"]
    POL --> AUTO["Auto-vinculo: vincularAsistentes + institucion_uid"]
    POL --> HITL["HITL"]
    POL --> PROP["Propuesta de creacion"]
    POL --> BLOCK["Bloqueado"]
```

**Qué se cachea:** render por `sha256+página`; extracción VLM por `(sha256,página,fila,promptVersion,model)`; nota LLM por hash del `EvidenceBundle`; catálogos `core.entidades`, `core.cat_unidades_organicas`, candidatos de actores/organizaciones por lote; prompt de sistema + manual de lectura con `cache_control` (patrón de `09`).

---

## 3. Contraste contra `core`, entidad por entidad

### 3.1 Reunión → `core.reuniones_dialogo.id`

| Orden | Señal | Columnas verificadas | Resultado |
|---|---|---|---|
| 1 | Código exacto | `codigo_reunion` | Match directo |
| 2 | Código legado | `codigo_legado` | Match directo |
| 3 | Compuesto | `fecha` + `lugar` normalizado + `titulo` normalizado (`core.normalizar_ref`) + `convocante_unidad_id` resuelto | Match si todos coinciden |
| 4 | Caso + fecha + título | `caso_id` + `fecha` + `titulo` | Match si es único |

- **Match único y exacto** → `ReunionId`; se continúa.
- **Varios candidatos o coincidencia parcial** → `Ambiguous` → HITL; no se escribe.
- **Sin match** → `NotFound` → propuesta de creación de reunión (o HITL según política). Nunca auto-crear sin aprobación.
- Si existe `archivado_en`, priorizar candidatos no archivados como desempate, sin descartar automáticamente.
- Salida: `ReunionResolution { Status, ReunionId, Candidates, ProposedFields }`.

### 3.2 Persona → `core.actores` (`naturaleza='persona'`)

Cascada (reutiliza la lógica de `scripts/matriz/match_actores.py`):

| Orden | Señal | Tabla/columna | Regla |
|---|---|---|---|
| 1 | DNI | `core.actor_datos_personales.dni_hmac` (índice `ix_actor_datos_personales_dni_hmac`) | Calcular `hmac(dni, current_setting('app.crypto_key'), 'sha256')` en SQL; lookup sin descifrar; guardia `naturaleza='persona'` |
| 2 | Alias | `core.actor_alias.alias` normalizado con `core.normalizar_ref` | Filtrar por `tipo`, `fuente`, `confianza`; guardia de tipo |
| 3 | Nombre exacto | `core.actores.nombre_actual` normalizado | Exacto normalizado; si hay >1 → homónimo |
| 4 | Membresía/contexto | `core.actor_membresia` (`persona_uid`, `organizacion_uid`, `cargo`, `valid_from`, `valid_to`) + `core.actores.cargo_actual` | Desempata homónimos por organización/cargo |
| 5 | Léxico/embedding | `nombre_actual`, `abreviatura` | Léxico ≥0.90 con respaldo embedding ≥0.78; embedding ≥0.87; si no → dudoso/nuevo |

- **DNI exacto único** → auto-vínculo. **Nunca** se descifra para comparar; `core.actor_datos_personales_descifrar(uuid, motivo)` solo para mostrar/verificar con nivel 3 y auditoría en `audit.datos_personales_acceso`.
- **Homónimos:** >1 candidato tras DNI/alias/nombre exacto y sin desempate por membresía/cargo → HITL, sin auto-vínculo.
- **No-match:** propuesta de creación de actor (`naturaleza='persona'`, `tipo_actor_id` según contexto, `rol_actor_id=7` No_determinado si no se determina, `origen_dato`, `confidence`, `es_validado_humano=false`, `nivel_clasificacion`). Si se aprueba, crear también `core.actor_datos_personales` con `dni_hmac`/`dni_cifrado` por ruta segura; nunca loguear DNI en claro.
- Guardia de tipo: rechazar candidatos con `naturaleza='organizacion'`.

### 3.3 Organización → `core.organizaciones` + `core.actores`

Join por `core.organizaciones.actor_uid = core.actores.actor_uid`; guardia `naturaleza='organizacion'` y `tipo_actor_id` en 1/2/3 (o 4–7 sectoriales).

| Orden | Señal | Columnas |
|---|---|---|
| 1 | RUC | `core.organizaciones.ruc` |
| 2 | Abreviatura | `core.organizaciones.abreviatura` / `core.actores.abreviatura` normalizada |
| 3 | Razón social | `core.organizaciones.razon_social` normalizada |
| 4 | Nombre actual | `core.actores.nombre_actual` normalizado |
| 5 | Fuzzy | Léxico/embedding con umbrales de 3.2 |

- **Match exacto único** → auto-vínculo.
- **Ambiguo/fuzzy** → HITL.
- **No-match** → propuesta de creación: actor (`naturaleza='organizacion'`, `tipo_actor_id`, `abreviatura`, `nombre_actual`, `codigo_legado`, `region_id`) + fila en `core.organizaciones` (`actor_uid`, `ruc`, `razon_social`, `representante_uid`, `tipo_organizacion_id`, `abreviatura`, `region_id`). No auto-crear sin política aprobada.

### 3.4 Institución → `core.entidades` / `core.cat_unidades_organicas` → `institucion_uid`

1. Resolver entidad por `core.entidades.siglas`, `nombre` normalizado o `codigo_legado` (filtrar `estado` activo).
2. Resolver unidad por `core.cat_unidades_organicas.siglas` o `nombre_completo` normalizado dentro de `entidad_id`, respetando `padre_id` y `estado`.
3. `core.reunion_participantes.institucion_uid` es FK a `core.actores(actor_uid)`: la institución debe existir como **actor** (`naturaleza='organizacion'`, `tipo_actor_id=1` Actor del Estado para entidad pública; `abreviatura`/`nombre_actual`/`codigo_legado` desde la entidad/unidad).
4. Si no existe actor para la entidad/unidad → propuesta de creación (HITL) y `institucion_uid=null` hasta aprobación.
5. Salida: `InstitucionMapping { EntidadId, UnidadId, ActorUid }`; si hay conflicto entidad/unidad → HITL.

### 3.5 Participante → payload de `vincularAsistentes`

`lib/db/repos/resultados.ts` expone `vincularAsistentes(client, scope, reunionId, asistentes)` con UPSERT en `core.reunion_participantes` (`reunion_id`, `actor_uid`, `cargo`, `asistio=true`) y espera:

```json
[{ "nombre": "...", "cargo": "...", "actorId": "<actor_uid>", "omitido": false }]
```

| Campo | Origen |
|---|---|
| `nombre` | Nombre extraído por VLM (normalizado para presentación) |
| `cargo` | Cargo extraído; si vacío, `core.actor_membresia.cargo` o `core.actores.cargo_actual` como respaldo |
| `actorId` | `actor_uid` resuelto (o creado tras aprobación) |
| `omitido` | `true` para filas ilegibles/rechazadas/duplicadas o no resueltas que van a HITL; `false` para asistentes válidos |

- `asistio=true` para filas presentes; filas marcadas ausentes/ilegibles no se envían como asistente.
- **`institucion_uid`:** `vincularAsistentes` NO lo setea. Tras el UPSERT, `InstitucionLinker` ejecuta `UPDATE core.reunion_participantes SET institucion_uid=@actorUid WHERE reunion_id=@reunionId AND actor_uid=@actorUid` solo si la institución resolvió a un `actor_uid` válido; si no, queda `null` y se marca HITL.
- Si una fila tiene institución de fila y membresía de organización distintas, prioridad: institución de fila → membresía vigente (`valid_from`/`valid_to`) → `null` + flag.
- Duplicados en la misma lista: deduplicar por `actor_uid`, fusionar `cargo`, flag de revisión; la PK `(reunion_id, actor_uid)` garantiza idempotencia.

---

## 4. Política de escritura

| Decisión | Condición | Acción |
|---|---|---|
| **Auto-vínculo** | Reunión exacta (`codigo_reunion`/`codigo_legado` o compuesto completo único) + persona por DNI `dni_hmac` exacto único o nombre/alias exacto único con guardia de tipo + org por RUC/siglas/nombre exacto único + LLM `auto_ok` con `confianza>=0.90` | UPSERT vía `vincularAsistentes`; setear `institucion_uid` si resolvió |
| **HITL** | Reunión ambigua/sin match; homónimos; fuzzy 0.90–0.92; LLM `parcial`/`requiere_humano`; conflicto de institución; descifrado PII | No escribir; encolar en HITL con candidatos y evidencia |
| **Propuesta de creación** | No-match con extracción de alta confianza (`auto_ok`, `>=0.90`) y sin duplicado exacto (`detectar_duplicados.py`: nombre normalizado, siglas, fuzzy ≥0.92, embedding ≥0.90) | Registrar propuesta (actor/organización/reunión); crear solo tras aprobación |
| **Bloqueado** | LLM `bloqueado` o campo crítico `ilegible` | No escribir; reportar |

**Campos de auditoría en escrituras:**
- `origen_dato`: valor explícito del pipeline (p. ej. `ocr_vlm`), consistente en actores/reuniones creados.
- `confidence`: score de la `ConfidenceNote` del LLM (0..1) que respalda la fila/entidad.
- `es_validado_humano`: `false` en auto-vínculo y propuestas; `true` solo tras aprobación HITL.
- `nivel_clasificacion`: heredado de la reunión/actor de contexto o asignado por política; no inventar niveles nuevos.

**Idempotencia:**
- Nivel archivo: `sha256` del PDF + `uploadId`; reprocesar no duplica.
- Nivel reunión: transacción por `reunion_id`; UPSERT por PK `(reunion_id, actor_uid)`.
- Nivel actor/organización: no crear si existe match exacto; propuestas con clave de deduplicación (nombre normalizado/siglas/RUC/`dni_hmac`).
- Nivel caché: claves por hash de evidencia y versión de prompt/modelo.

---

## 5. Clases y funciones mínimas en .NET 10

| Clase / interfaz | Métodos concretos | Responsabilidad |
|---|---|---|
| `IVlmExtractor` / `VlmExtractor` | `ExtractHeaderAsync`, `ExtractRowAsync` | Capa 1 (extracción) |
| `IConfidenceAssessor` / `LlmConfidenceAssessor` | `AssessHeaderAsync`, `AssessRowsAsync` | Capa 2 (nota de confianza, sin re-extraer) |
| `EvidenceBundleBuilder` | `BuildHeader`, `BuildRow` | Ensambla extracción + logprobs + evidencia + contexto |
| `PageEvidenceExtractor` / `TesseractEvidenceExtractor` | `ExtractAsync` | Evidencia OpenCV/Tesseract |
| `EventPartitioner` | `PartitionAsync` | 1..N eventos por PDF |
| `ReunionResolver` | `ResolveAsync(ReunionCandidate, ct)` | Match contra `core.reuniones_dialogo` |
| `PersonaResolver` | `ResolveAsync(PersonaCandidate, ct)` | Cascada DNI `dni_hmac` → alias → nombre → membresía → fuzzy; guardia de tipo |
| `OrganizacionResolver` | `ResolveAsync(OrganizacionCandidate, ct)` | Match contra `core.organizaciones` + `core.actores` |
| `InstitucionResolver` | `ResolveAsync(InstitucionCandidate, ct)` | `core.entidades` + `core.cat_unidades_organicas` → actor |
| `CoreContrastService` | `ContrastAsync(ExtractedEvent, ct)` | Orquesta resolvers y devuelve `ContrastResult` |
| `ParticipantePayloadBuilder` | `Build(ContrastResult)` | Produce `{nombre, cargo, actorId, omitido}[]` |
| `IAsistenciaWriter` / `AsistenciaWriter` | `WriteAsync(reunionId, asistentes)` | Mismo contrato UPSERT que `vincularAsistentes` (o llamada al endpoint de la app) |
| `InstitucionLinker` | `LinkAsync(reunionId, actorUid, institucionActorUid)` | Setea `institucion_uid` tras el UPSERT |
| `ConfidencePolicy` | `Decide(ContrastResult, ConfidenceNote)` | `Auto`, `Hitl`, `ProposeCreate`, `Blocked` |
| `IdempotencyStore` | `TryBegin(sha256)`, `MarkDone` | Evita reprocesos/duplicados |
| `PiiGuard` | `ComputeDniHmacAsync`, `DecryptAuditedAsync` | HMAC en SQL; descifrado nivel 3 auditado; sin PII en logs |
| `ContrastReportWriter` | `WriteAsync` | Salida JSON/CSV + cola HITL + propuestas |

---

## 6. Preguntas abiertas (bloqueantes primero)

1. **Identidad de reunión:** ¿`codigo_reunion` viene siempre en la cabecera y es único? Si no, ¿la identidad es `fecha`+`lugar`+`titulo`+`caso_id`+`convocante_unidad_id`? ¿El workflow puede crear reuniones o solo enlazar?
2. **Precedencia y umbrales de match:** ¿confirmas reutilizar los umbrales de `match_actores.py` (léxico ≥0.90 con respaldo embedding ≥0.78, embedding ≥0.87; duplicados fuzzy ≥0.92/embedding ≥0.90) y que DNI `dni_hmac` exacto tiene prioridad absoluta?
3. **Institución como actor:** ¿confirmas que toda entidad/unidad de `core.entidades`/`core.cat_unidades_organicas` se representa como actor en `core.actores` (`naturaleza='organizacion'`, `tipo_actor_id=1`) para poblar `institucion_uid`? ¿Existe un mapeo ya cargado o se resuelve por `codigo_legado`/`abreviatura`/nombre?
4. **Auto-escritura vs HITL:** ¿qué casos exactos pueden escribir en `core.reunion_participantes` sin revisión humana? ¿Se permite auto-crear actores/organizaciones/reuniones o todo no-match va a propuesta?
5. **Alcance de escrituras:** ¿solo `core.reunion_participantes` (+`institucion_uid`), o también `core.actores`, `core.organizaciones`, `core.reuniones_dialogo`, `core.actor_datos_personales`, `core.actor_alias`, `core.actor_membresia`?
6. **Múltiples eventos por PDF:** ¿un PDF puede contener varias reuniones? ¿La partición es por cabecera de página o por rangos de páginas?
7. **PII:** ¿se permite guardar DNI en `core.actor_datos_personales` (`dni_cifrado`/`dni_hmac`) al crear actores? ¿Quién provee `app.crypto_key` y el nivel 3 para `core.actor_datos_personales_descifrar`? ¿Política de retención/logs?
8. **Selección previa de reunión:** ¿el usuario elige la reunión antes de subir el PDF? Si sí, el resolver pasa a validación; si no, se necesita creación/HITL.
9. **`institucion_uid`:** ¿un participante tiene una sola institución? Si la fila trae varias o ninguna, ¿qué precede: institución de fila, membresía vigente o `null`?
10. **Duplicados y HITL:** cuando `detectar_duplicados.py` marca un posible duplicado de actor/organización, ¿se fusiona, se crea nuevo o va a HITL? ¿Dónde se encolan y quién aprueba las propuestas?

---

## 7. Criterios de aceptación

1. Un PDF de ≤5 páginas se procesa en una corrida; reprocesar el mismo `sha256` no duplica filas en `core.reunion_participantes` (PK `(reunion_id, actor_uid)`).
2. Toda fila extraída tiene `ConfidenceNote` con `estado` por campo, `recomendacion`, `confianza` y `nota`; el LLM no re-extrae valores.
3. Reunión: match exacto único auto-vincula; ambigua o sin match nunca escribe y aparece en el reporte/HITL.
4. Persona: DNI `dni_hmac` exacto único auto-vincula; homónimos van a HITL; la guardia de tipo impide enlazar persona con organización.
5. Organización: RUC/siglas/nombre exacto único auto-vincula; no-match genera propuesta, no creación silenciosa.
6. Institución: entidad/unidad se mapea a `core.entidades`/`core.cat_unidades_organicas`; `institucion_uid` solo se setea con un `actor_uid` válido de `core.actores`; si no, queda `null` + HITL.
7. El payload enviado a `vincularAsistentes` cumple `{nombre, cargo, actorId, omitido}`; `asistio=true` para presentes; `omitido=true` para rechazados/ilegibles.
8. `origen_dato`, `confidence`, `es_validado_humano` y `nivel_clasificacion` se pueblan según la política; `es_validado_humano=true` solo tras aprobación HITL.
9. No hay DNI en claro en logs; el descifrado usa `core.actor_datos_personales_descifrar` con nivel 3 y auditoría en `audit.datos_personales_acceso`.
10. El reporte final incluye conteos por decisión (auto/HITL/propuesta/bloqueado) y pruebas con fixtures de homónimos, no-match, múltiples eventos y filas duplicadas.
