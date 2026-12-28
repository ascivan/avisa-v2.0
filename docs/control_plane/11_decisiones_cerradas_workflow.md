# 11 — Decisiones cerradas y workflow de propuesta (contraste con core)

> Reemplaza las preguntas abiertas de `10_workflow_contraste_core.md`.
> Regla central: **todo es propuesta**. Nada se escribe en `core` hasta que el sectorista complete los campos obligatorios y apruebe.

---

## 1. Decisiones cerradas

| Pregunta | Decisión | Impacto en el diseño |
|---|---|---|
| Identidad de reunión | `codigo_reunion` **no es único** y **no viene en la cabecera**. La identidad se deduce: **una subida = una reunión**. | No se busca por `codigo_reunion`. Si hay reunión preseleccionada, se valida contra ella; si no, se propone una reunión nueva. |
| Crear reuniones | **Sí**, el workflow puede crear reuniones (como propuesta). | `core.reuniones_dialogo` entra en el commit aprobado. |
| Asistentes en UI | El usuario ve **textboxes** con los resultados del matching contra actores e instituciones, con sus datos. | La UI de HITL edita la propuesta, no el CSV. |
| Umbrales de matching | **Confirmados** (validados externamente). | Se reutilizan los de `match_actores.py` y `detectar_duplicados.py`. |
| Prioridad DNI | **`dni_hmac` exacto tiene prioridad absoluta**. | Primer paso de la cascada de persona; sin descifrar. |
| Contactos de entidades | Cada entidad tiene nombres de contactos que son sus “actores”, pero **no están en `core.actores`**. | Se proponen como actores nuevos (persona) vinculados a la entidad; no se descartan. |
| No-match | **Todo no-match va a propuesta**. | Nunca se crea nada silenciosamente. |
| Match | **Todo va a propuesta, incluso con match**. | No hay auto-escritura; el match es un candidato que el sectorista confirma. |
| Alcance de escritura | **Todas las tablas relacionadas con actores**, pero solo como propuesta hasta completar obligatorios + aprobación. | Propuesta cubre reunión, actores, organizaciones, PII, alias, membresía y participantes. |
| Varias reuniones por PDF | **Un PDF nunca contiene dos reuniones**. | Se elimina la partición multi-evento; una subida = una reunión. |
| DNI | **Se deben poder guardar**. | La propuesta incluye DNI; al aprobar se escribe `dni_cifrado` + `dni_hmac`. |
| Preselección | Puede activarse desde la vista de reuniones. | Modo `existing` (reunión preseleccionada) o `new` (propuesta de reunión). |
| Vínculo del participante | Un participante tiene **una organización, una institución, o nada**. | `core.reunion_participantes.institucion_uid` = un actor (organización/institución) o `null`. |
| Duplicados | **Se advierten y van a HITL**. | No se fusionan automáticamente; el sectorista decide. |
| Aprobación HITL | **Todo el HITL lo aprueba el sectorista**. | Rol `sectorista` obligatorio para aprobar/commit. |

### Decisiones finales (ronda 2)

| Punto | Decisión |
|---|---|
| Vínculo contacto de entidad | **`core.actor_membresia`**. Si la entidad no existe, **se propone crearla**. |
| Formularios UI | **Separados y ambos visibles**: “Actor de institución” y “Actor de organización”. |
| Organización e institución simultáneas | **Ninguna fila trae ambas**; `institucion_uid` = organización, institución o `null`. |
| `nivel_clasificacion` | Evaluado con data real: **actores/organizaciones/reuniones = 2 (Reservado)**; **`core.actor_datos_personales` = 3 (Confidencial)**. |
| Duplicados | El usuario ve **todas las opciones**: enlazar existente, crear nuevo, fusionar en existente, mantener separado, rechazar. La fusión se **deriva a `fusionarActor`** con parámetros de control de usuario. |
| PDF en `core.documentos` | **Nivel 2 (Reservado)**, siguiendo la convención actual de documentos. |
| Entidad nueva | Se decide **según el tipo detectado**: institución → `core.entidades`/`core.cat_unidades_organicas`; organización → actor + `core.organizaciones`. El formulario correspondiente se muestra según el tipo. |

**Evidencia real de `nivel_clasificacion` (consulta de solo lectura):**

| Tabla | Distribución |
|---|---|
| `core.cat_clasificacion` | 1 Público, 2 Reservado, 3 Confidencial |
| `core.actores` | 1658/1658 en nivel 2 (422 organizaciones, 1236 personas) |
| `core.actor_datos_personales` | 816/816 en nivel 3 |
| `core.reuniones_dialogo` | 36/36 en nivel 2 |
| `core.organizaciones` (join `core.actores`) | 341/341 en nivel 2 |
| `core.documentos` | 171/171 en nivel 2 |
| `core.casos` | 32 en nivel 1, 60 en nivel 2 |

**Decisión:** actores/organizaciones/reuniones nuevos → **2**; `core.actor_datos_personales` → **3**; PDF de asistencia en `core.documentos` → **2** (convención actual de documentos).

---

## 2. Regla única de verdad

1. **VLM (capa 1)** extrae cabecera y filas. Único extractor.
2. **LLM (capa 2)** recibe todos los datos y produce `ConfidenceNote` (estado por campo, recomendación, confianza, nota). No re-extrae.
3. **Tesseract/OpenCV/reglas determinísticas** son evidencia, no verdad paralela.
4. **Contraste contra `core`** es determinístico y posterior: produce candidatos de match, nunca escrituras.
5. **Propuesta + HITL**: el sectorista revisa, completa obligatorios/opcionales y aprueba.
6. **Commit**: solo tras aprobación, en una transacción, a las tablas `core.*`.

---

## 3. Workflow (una subida = una reunión)

```mermaid
flowchart TB
    A["Subida PDF <=5 paginas<br/>opcional: reunion preseleccionada"] --> B["Render MuPDF.NET"]
    B --> C["Capa 1: VLM extrae cabecera + filas"]
    B --> D["Evidencia: Tesseract/OpenCV/reglas"]
    C --> E["Capa 2: LLM ConfidenceNote"]
    D --> E
    E --> F["Contraste contra core<br/>reunion / persona / organizacion / institucion / contacto"]
    F --> G["Construir PROPUESTA<br/>sin escribir en core"]
    G --> H["UI HITL: textboxes + candidatos<br/>obligatorios/opcionales + advertencias duplicado"]
    H --> I{"Sectorista aprueba?"}
    I -->|No| J["Rechazar / devolver a borrador"]
    I -->|Si| K["Commit transaccional a core.*<br/>origen_dato=WORKFLOW, es_validado_humano=true"]
    K --> L["Auditoria + reporte"]
```

### Etapas

| # | Etapa | Salida |
|---|---|---|
| 0 | **Ingest** | `source_sha256`, `page_count <= 5`, `meeting_mode` (`existing`/`new`), `meeting_id` opcional. |
| 1 | **Render** | `PageImage[]` (MuPDF.NET → OpenCV Mat). |
| 2 | **Capa 1 VLM** | `HeaderExtraction` + `AttendanceRowExtraction[]` + logprobs. |
| 3 | **Evidencia** | Tesseract/OpenCV + chequeos determinísticos (DNI triage, RENIEC, email, etc.). |
| 4 | **Capa 2 LLM** | `ConfidenceNote` por cabecera y por fila (o lote por página). |
| 5 | **Contraste** | Candidatos de reunión, persona, organización, institución y contacto. |
| 6 | **Propuesta** | `Proposal` + `ProposalItem[]` persistidos en `ocr`/`staging`; **cero escrituras en `core`**. |
| 7 | **HITL** | UI con textboxes, candidatos, campos obligatorios/opcionales, advertencias de duplicado. |
| 8 | **Aprobación** | Solo `sectorista`; `es_validado_humano=true`. |
| 9 | **Commit** | Transacción a `core.*`; auditoría; idempotencia por `source_sha256` + `proposal_id`. |

---

## 4. Identidad de reunión

- **Una subida = una reunión.** No se parte un PDF en varias reuniones.
- `codigo_reunion` **no** se usa como clave (no es único y no está en la cabecera).
- **Modo `existing`** (preselección desde la vista de reuniones):
  - `meeting_id` viene del contexto de la UI.
  - Se valida que la cabecera extraída (fecha/lugar/tema) sea compatible; si no, se advierte y el sectorista decide.
- **Modo `new`** (sin preselección):
  - Se propone una `core.reuniones_dialogo` nueva con `titulo`, `fecha`, `lugar`, `region_texto`, `tipo_id`, `convocante_unidad_id`, `caso_id` (si se conoce), `origen_dato='WORKFLOW'`, `confidence`, `nivel_clasificacion`.
  - Se pueden sugerir reuniones existentes por `fecha` + `lugar` + `titulo` como candidatos, pero **no** se asume identidad por `codigo_reunion`.
- Si las páginas tienen cabeceras inconsistentes, se marca advertencia y va a HITL.

---

## 5. Matching contra `core`

### 5.1 Persona (`core.actores`, `naturaleza='persona'`)

Cascada (gana la primera que cumple; umbrales confirmados):

1. **DNI exacto vía `dni_hmac`** (prioridad absoluta): `hmac(dni, current_setting('app.crypto_key'), 'sha256')` contra `core.actor_datos_personales.dni_hmac`. Sin descifrar.
2. **Alias exacto** en `core.actor_alias.alias` (normalizado con `core.normalizar_ref`).
3. **Nombre exacto normalizado** en `core.actores.nombre_actual` (`core.normalizar_ref`).
4. **Léxico ≥ 0.90** con respaldo de embedding ≥ 0.78.
5. **Embedding ≥ 0.87**.
6. **Embedding ≥ 0.78 o léxico ≥ 0.72** → candidato dudoso (HITL).
7. **Nada** → propuesta de actor nuevo.

Guardia de tipo: una persona nunca se enlaza contra una organización ni viceversa. Homónimos → HITL. Duplicados → advertencia + HITL.

### 5.2 Organización (`core.organizaciones` + `core.actores`, `naturaleza='organizacion'`)

Cascada:

1. **RUC** exacto.
2. **Abreviatura/siglas** exactas normalizadas.
3. **Razón social / nombre** exacto normalizado.
4. **Fuzzy/embedding** con los umbrales confirmados.
5. **No-match** → propuesta de organización nueva (`core.actores` + `core.organizaciones`).

### 5.3 Institución (`core.entidades` + `core.cat_unidades_organicas`)

- Match por `siglas`, `nombre`, `codigo_legado` y `core.normalizar_ref`.
- Si la institución debe ir en `core.reunion_participantes.institucion_uid` (que es `actor_uid`), se resuelve/crea el actor correspondiente en `core.actores` (`naturaleza='organizacion'`, `tipo_actor_id=1` Actor del Estado) como parte de la propuesta.
- Si no hay match → propuesta de institución/actor nuevo; nunca se inventa un `actor_uid`.

### 5.4 Contactos de entidades

- Los nombres de contacto de una entidad son **actores de esa entidad** y **no están en `core.actores`**.
- Se proponen como **actores nuevos** (`naturaleza='persona'`, `tipo_actor_id=1` si la entidad es pública).
- El vínculo se propone **siempre vía `core.actor_membresia`** (persona↔organización/entidad).
- Si la entidad no existe, **se propone crearla según el tipo detectado**: institución → `core.entidades`/`core.cat_unidades_organicas`; organización → actor + `core.organizaciones`. Luego se vincula el contacto.

### 5.5 Duplicados

- `detectar_duplicados.py` (nombre exacto, siglas, fuzzy ≥0.92, embedding ≥0.90) marca `duplicate_of` en la propuesta.
- **No se fusiona automáticamente**: se advierte y va a HITL. La UI ofrece **todas las opciones**: enlazar a existente, crear nuevo, fusionar en existente, mantener separado o rechazar. El sectorista decide.
- Si elige **fusionar en existente**, la propuesta **deriva a `fusionarActor`** con parámetros de control de usuario (origen, destino, motivo, reasignación de vínculos, confirmación).

---

## 6. Modelo de propuesta (sin escritura en `core`)

### 6.1 Tablas de staging

```text
ocr.proposal
  id uuid PK
  source_sha256 text
  source_filename text
  page_count int
  meeting_mode text            -- 'existing' | 'new'
  meeting_id uuid null         -- si existing
  status text                  -- DRAFT | PENDING_REVIEW | APPROVED | REJECTED
  confidence_note jsonb        -- nota del LLM
  payload jsonb                -- propuesta completa
  created_by uuid
  reviewed_by uuid null
  reviewed_at timestamptz null
  created_at / updated_at

ocr.proposal_item
  id uuid PK
  proposal_id uuid FK
  kind text                    -- meeting | person | organization | institution | contact | participant
  source_row_id text null      -- p01_r00
  status text                  -- PROPOSED | MATCHED | NEW | DUPLICATE | APPROVED | REJECTED
  match_type text null         -- EXACT_DNI | ALIAS | NAME | FUZZY | RUC | SIGLAS | ...
  matched_actor_uid uuid null
  matched_entity_id int null
  confidence numeric null
  duplicate_of uuid null
  payload jsonb                -- datos extraídos + candidatos + campos faltantes
  missing_required_fields text[]
  decided_by uuid null
  decided_at timestamptz null
```

### 6.2 Campos obligatorios/opcionales (propuesta inicial, a confirmar)

| Entidad | Obligatorios | Opcionales |
|---|---|---|
| Reunión | `titulo`, `fecha`, `lugar`, `tipo_id`, `convocante_unidad_id`, `nivel_clasificacion` | `caso_id`, `region_texto`, `responsable_usuario_id`, `codigo_legado` |
| Persona | `nombre_actual`, `naturaleza='persona'`, `tipo_actor_id`, `rol_actor_id`, `nivel_clasificacion` | DNI, email, teléfono, cargo, región, organización/membresía |
| Organización | `nombre_actual`, `naturaleza='organizacion'`, `tipo_actor_id`, `rol_actor_id`, `razon_social`, `tipo_organizacion_id`, `nivel_clasificacion` | RUC, abreviatura, región, dirección, etc. |
| Institución | `core.entidades.id` (o propuesta de entidad nueva) | `cat_unidades_organicas.id` |
| Participante | `reunion_id`, `actor_uid`, `asistio` | `cargo`, `institucion_uid` (una organización/institución o `null`) |

El commit se bloquea si falta algún obligatorio. La UI muestra los faltantes y permite completarlos.

> **UI:** los formularios **“Actor de institución”** y **“Actor de organización”** se muestran **separados y ambos visibles**. Ninguna fila trae ambos: si trae institución se usa el formulario de institución; si trae organización, el de organización; si no trae ninguno, ambos quedan visibles vacíos para que el sectorista complete.

---

## 7. Participante y `institucion_uid`

- `core.reunion_participantes`:
  - `reunion_id`: reunión existente o propuesta aprobada.
  - `actor_uid`: persona (existente o propuesta aprobada).
  - `institucion_uid`: **una** organización o institución (actor en `core.actores`) o `null`.
  - `cargo`: texto opcional.
  - `asistio`: `true` para presentes.
- **Ninguna fila trae organización e institución a la vez**: `institucion_uid` = organización, institución o `null`.
- El payload de salida es compatible con `vincularAsistentes` (`{nombre, cargo, actorId, omitido}`), extendido con `institucionUid` para el commit.

---

## 8. Commit transaccional (solo tras aprobación)

Tablas alcanzadas (todas relacionadas con actores):

1. `core.reuniones_dialogo` (si `meeting_mode='new'`).
2. `core.actores` (personas/organizaciones nuevas o actualizaciones aprobadas).
3. `core.organizaciones` (extensión de organizaciones nuevas).
4. `core.actor_datos_personales` (DNI cifrado + `dni_hmac`, email/teléfono cifrados).
5. `core.actor_alias` (alias propuestos).
6. `core.actor_membresia` (persona↔organización/entidad).
7. `core.reunion_participantes` (vínculo final).
8. `core.entidades` / `core.cat_unidades_organicas` solo si se aprueba una institución nueva (a confirmar).

Reglas del commit:

- `origen_dato='WORKFLOW'`, `confidence` de la nota LLM, `es_validado_humano=true`, `nivel_clasificacion`: **2** para actores/organizaciones/reuniones y PDF en `core.documentos`; **3** para `core.actor_datos_personales`.
- DNI: `pgp_sym_encrypt(dni, app.crypto_key, 'cipher-algo=aes256')` y `hmac(dni, app.crypto_key, 'sha256')`; nunca en claro en logs.
- Idempotencia: `source_sha256` + `proposal_id`; PK `(reunion_id, actor_uid)` evita duplicados.
- Auditoría en `audit.cambios` y `audit.datos_personales_acceso`.
- Si algo falla, rollback completo de la transacción.

---

## 9. HITL y aprobación

- **Todo el HITL lo aprueba el sectorista** (rol `sectorista`).
- La UI muestra:
  - textboxes con los datos extraídos y los candidatos de match;
  - datos de actores/instituciones encontrados;
  - campos obligatorios faltantes;
  - advertencias de duplicado;
  - `ConfidenceNote` (estado por campo, recomendación, confianza, nota).
- Estados: `DRAFT → PENDING_REVIEW → APPROVED | REJECTED`.
- `es_validado_humano=true` solo se escribe en el commit aprobado.
- Rechazo: la propuesta queda en `REJECTED` con motivo; no toca `core`.

---

## 10. Clases/funciones mínimas (.NET)

| Clase | Responsabilidad |
|---|---|
| `ProposalBuilder` | Arma `Proposal` + `ProposalItem[]` desde extracción, evidencia y contraste. |
| `ProposalRepository` | Persiste/lee `ocr.proposal` y `ocr.proposal_item`. |
| `ProposalValidator` | Verifica campos obligatorios/opcionales por entidad. |
| `ProposalCommitter` | Commit transaccional a `core.*` tras aprobación. |
| `MeetingResolver` | Modo `existing`/`new`; valida cabecera; sugiere candidatos. |
| `PersonResolver` | Cascada DNI `dni_hmac` → alias → nombre → membresía → fuzzy. |
| `OrganizationResolver` | RUC → abreviatura → razón social → nombre → fuzzy. |
| `InstitutionResolver` | `core.entidades`/`core.cat_unidades_organicas` → actor. |
| `EntityContactResolver` | Propone contactos de entidad como actores nuevos vinculados. |
| `DuplicateWarner` | Marca `duplicate_of` y envía a HITL. |
| `ParticipantLinker` | Construye `core.reunion_participantes` con `institucion_uid` único o `null`. |
| `PiiWriter` | Cifra DNI/email/teléfono y calcula `dni_hmac`; audita. |
| `HitlApprovalService` | Valida rol `sectorista`, cambia estado y dispara commit. |
| `ProposalReportBuilder` | Conteos por decisión (match/propuesta/duplicado/rechazado). |

---

## 11. Preguntas restantes

Sin preguntas abiertas: las tres últimas quedaron resueltas (PDF nivel 2; fusión derivada a `fusionarActor` con parámetros de usuario; entidad nueva según tipo detectado).

---

## 12. Criterios de aceptación

1. Un PDF de ≤5 páginas produce **una** propuesta; no se escribe nada en `core` hasta aprobación del sectorista.
2. Toda fila tiene `ConfidenceNote` y candidatos de match; los no-match y duplicados quedan como propuesta/HITL.
3. DNI `dni_hmac` exacto es el primer criterio de persona; homónimos y duplicados van a HITL.
4. Un participante tiene como máximo un `institucion_uid` (organización, institución o `null`).
5. La propuesta incluye todos los campos obligatorios/opcionales; el commit se bloquea si falta un obligatorio.
6. El commit es transaccional, idempotente por `source_sha256` + `proposal_id`, y audita PII.
7. `es_validado_humano=true` y `origen_dato='WORKFLOW'` solo se escriben tras aprobación del sectorista.
8. La preselección de reunión desde la vista de reuniones funciona en modo `existing`; sin preselección se propone reunión nueva.
