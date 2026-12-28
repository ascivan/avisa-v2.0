# 01 · Arquitectura del Control Plane OCR (.NET) y Worker Python

**Estado:** propuesta de diseño para implementación  
**Fecha:** 2026-12-28  
**Alcance:** control plane de trabajos OCR, persistencia, API, tiempo real, artefactos, migración y operación.  
**Restricción de esta entrega:** no se modifica código de aplicación; este documento es la única escritura.

---

## 0. Resumen ejecutivo

La arquitectura separa dos responsabilidades:

1. **Control plane en .NET 10**: API REST, máquina de estados, cola persistente, autenticación/autorización, HITL, auditoría, webhooks y tiempo real (SignalR/SSE).
2. **Worker de cómputo en Python 3.14.10**: ejecuta el pipeline OCR existente (`scripts/ocr/src/pipeline.py`) y sube artefactos. En una fase posterior, el cómputo podrá portarse a .NET usando `PDFtoImage 6.1.0`, `OpenCvSharp4 4.14.0.20261127`, `TesseractOCR 5.5.11`, `OpenAI 2.15.0` y `Microsoft.Extensions.AI 11.1.0`.

Decisiones clave:

| Decisión | Elección | Motivo |
|---|---|---|
| Runtime del control plane | ASP.NET Core sobre .NET 10 | Runtime 10.0.14 ya instalado; instalar `extra/dotnet-sdk-10.0` sólo para compilar |
| Acceso a datos | `Npgsql 11.0.0` + `Dapper 2.1.100` | SQL explícito, transacciones y `FOR UPDATE SKIP LOCKED` sin ORM pesado |
| Cola API↔worker | PostgreSQL con `SKIP LOCKED` + lease/heartbeat | Sin broker adicional, transaccional con el estado del job, soporta worker Python vía API interna |
| Almacenamiento de artefactos | `IArtifactStore` con MinIO/S3 y `LocalArtifactStore` para desarrollo | Mismo contrato en local y producción; objetos content-addressed para caché |
| Tiempo real | SignalR para la SPA + SSE para clientes simples + webhooks firmados | Cobertura de navegador, servidor Angular externo y consumidores externos |
| Motor de cómputo fase 1 | Worker Python que envuelve `pipeline.run()` | Reutiliza el pipeline validado sin reescribirlo; el contrato permite portarlo a .NET |
| Esquemas de datos | `ocr` (control plane), `staging` (ETL), `core` (dominio existente), `audit` (trazabilidad) | Separa estado operativo, bronce/ETL, dominio y auditoría |
| Migración | Estrangulamiento por reverse proxy y feature flag | Next.js y Angular siguen funcionando; el tráfico OCR se enruta gradualmente a .NET |

---

## 1. Límites de servicios y topología de despliegue

### 1.1 Límites de responsabilidad

| Servicio | Runtime | Hace | No hace |
|---|---|---|---|
| **Control Plane API** | ASP.NET Core / .NET 10 | CRUD de jobs, máquina de estados, leasing, auth, HITL, auditoría, outbox, webhooks, SignalR/SSE, health checks | No ejecuta OCR, no renderiza PDF, no llama al VLM |
| **Worker OCR** | Python 3.14.10 | Reclama jobs, ejecuta `pipeline.run()`, reporta progreso, sube CSV/audit/logs/crops/renders, responde cancelación | No decide estados terminales, no escribe en `core`, no expone API pública |
| **PostgreSQL** | PostgreSQL 16 (local vía `compose.yaml` o Neon) | Estado de jobs, runs, filas, eventos, staging, auditoría, outbox, idempotencia | No almacena binarios grandes de PDF/renders/crops |
| **MinIO / S3** | MinIO o S3 compatible | PDFs fuente, renders, crops, CSV, audit JSON, logs, caché content-addressed | No es fuente de verdad del estado del job |
| **Volumen local** | `/var/lib/avisa/ocr` | Modo desarrollo y caché local del worker; espejo opcional de artefactos | No se usa como único almacén en producción multi-host |
| **Reverse proxy** | Caddy/nginx/Traefik (a definir por operación) | Enrutar `/api/v1/ocr/*`, `/hubs/ocr`, `/health/*` a .NET; `/api/v1/*` legacy a Next.js; TLS y límites de tamaño | No contiene lógica de negocio |
| **Next.js legacy** | Next.js 16 | API legacy `app/api/v1/*`, sesión y pantallas existentes | No debe ser el nuevo control plane OCR |
| **Servidor Angular externo** | Angular + BFF | UI, interacción, llamadas al control plane, consumo de SSE/SignalR/webhooks | No ejecuta OCR ni accede directamente a Postgres/MinIO |

### 1.2 Topología

```mermaid
flowchart TB
    subgraph EXT["Servidor Angular externo"]
        ANG["Angular UI y BFF"]
    end

    subgraph HOST["Máquina de procesamiento Arch Linux"]
        RP["Reverse proxy TLS"]
        API["Control Plane API ASP.NET Core .NET 10"]
        WRK["Worker OCR Python 3.14.10"]
        NEXT["Next.js legacy app/api/v1"]
        DB[("PostgreSQL 16 local o Neon")]
        S3[("MinIO o S3 artefactos")]
        VOL[("Volumen local /var/lib/avisa/ocr")]
    end

    ANG -->|"HTTPS REST SSE SignalR webhook"| RP
    RP -->|"/api/v1/ocr /hubs/ocr /health"| API
    RP -->|"/api/v1 legacy"| NEXT
    API -->|"Npgsql 11.0.0 Dapper 2.1.100"| DB
    API -->|"IArtifactStore"| S3
    API -->|"IArtifactStore dev"| VOL
    WRK -->|"lease heartbeat events complete"| API
    WRK -->|"pipeline.run CSV audit logs cache"| VOL
    WRK -->|"upload artifacts"| S3
    API -->|"outbox webhooks"| ANG
    NEXT -->|"APP_DATABASE_URL"| DB
```

### 1.3 Clases y proyectos propuestos

| Proyecto / módulo | Clases principales | Responsabilidad |
|---|---|---|
| `Avisa.ControlPlane.Api` | `Program`, `JobsEndpoints`, `RunsEndpoints`, `ArtifactsEndpoints`, `WebhooksEndpoints`, `WorkerEndpoints`, `HealthEndpoints` | Composición ASP.NET Core, endpoints REST, auth, validación de contratos |
| `Avisa.ControlPlane.Application` | `JobService`, `JobStateMachine`, `JobLeaseService`, `RunService`, `ReviewService`, `PromotionService`, `WebhookService`, `IdempotencyService` | Casos de uso, transiciones, reglas de negocio |
| `Avisa.ControlPlane.Infrastructure` | `NpgsqlConnectionFactory`, `JobRepository`, `RunRepository`, `ArtifactRepository`, `OutboxRepository`, `S3ArtifactStore`, `LocalArtifactStore` | Dapper/Npgsql, almacenamiento de artefactos, outbox |
| `Avisa.ControlPlane.HostedServices` | `JobLeaseReaperService`, `OutboxPublisherService`, `WebhookDispatcherService`, `ArtifactRetentionService` | Reaper de leases, publicación de outbox, reintentos de webhooks, retención |
| `Avisa.ControlPlane.Realtime` | `OcrJobsHub`, `JobEventStream`, `JobEventBroadcaster` | SignalR, SSE, replay por `seq` |
| `scripts/ocr/worker/` (Python) | `OcrWorker`, `ControlPlaneClient`, `PipelineRunner`, `ArtifactUploader`, `HeartbeatLoop`, `CancellationWatcher` | Lease, ejecución de `pipeline.run()`, heartbeat, subida de artefactos, cancelación cooperativa |

### 1.4 Despliegue local y contenedores

El entorno verificado es Arch Linux con Docker CLI + Docker Compose 5.8.1, Podman 6.2.1, Tesseract 5.5.5 (`/usr/share/tessdata` con `eng/spa/osd/lat/por/fra`), OpenCV 5.1.0 de sistema, Python 3.14.10 y NuGet accesible (HTTP 200). El runtime .NET 10.0.14 está instalado, pero **no el SDK**; para compilar hay que instalar `extra/dotnet-sdk-10.0`. El runtime basta para ejecutar una publicación self-contained o framework-dependent ya compilada.

| Servicio Compose | Imagen / build | Puerto host | Volumen | Depende de |
|---|---|---|---|---|
| `db` | `avisa/postgres:16` (existente en `compose.yaml`) | `${POSTGRES_PORT:-55433}` | `avisa_pgdata` | — |
| `minio` | MinIO/S3 compatible | `9000`, `9001` | `avisa_minio_data` | — |
| `control-plane` | build `docker/control-plane/Dockerfile` (.NET 10) | `5080` | — | `db`, `minio` |
| `ocr-worker` | build `docker/ocr-worker/Dockerfile` (Python 3.14.10 + Tesseract 5.5.5 + OpenCV) | — | `avisa_ocr_work` | `control-plane`, `minio` |
| `proxy` | reverse proxy a definir | `443`/`8080` | — | `control-plane`, `ui`/Angular externo |
| `ui` | Next.js legacy existente | `3000` | `avisa_node_modules`, `avisa_next_cache` | `db` |

Notas de despliegue:

- El worker Python necesita `TESSDATA_PREFIX=/usr/share/tessdata`, `OCR_VLM_*`, `CONTROL_PLANE_URL`, `WORKER_ID` y `WORKER_TOKEN`.
- El control plane no necesita Tesseract ni OpenCV en fase 1; sólo el worker.
- El servidor Angular externo puede llamar al control plane directamente o a través del reverse proxy; se recomienda que el BFF Angular sea el único que conozca el token de servicio y que el navegador use sesión del BFF.
- En desarrollo sin MinIO, `Storage__Provider=Local` usa `/var/lib/avisa/ocr` con el mismo layout de claves que S3.
- El `compose.yaml` actual monta el esquema PostgreSQL v9/v10 y parches; las migraciones del control plane deben vivir en `db/control_plane/migrations/*.sql` y aplicarse de forma idempotente, sin mezclarlas con los parches históricos.

---

## 2. Máquina de estados de un job

### 2.1 Estados

| Estado | Significado | Terminal | Quién lo escribe |
|---|---|---|---|
| `QUEUED` | Job persistido y elegible para lease | No | API al crear, reaper al reintentar, worker al fallar reintentable |
| `RUNNING` | Un worker tiene lease vigente | No | API al hacer lease |
| `CANCEL_REQUESTED` | Se pidió cancelar mientras estaba `RUNNING` | No | API en `POST /cancel` |
| `CANCELLED` | Cancelación confirmada o job cancelado antes de lease | Sí | API/reaper/worker |
| `SUCCEEDED` | Pipeline terminó con `status=SUCCESS` y `rows_out >= 1` | Sí | API al recibir `complete` |
| `NO_ROWS` | Pipeline terminó con `status=NO_ROWS` (`rows_out = 0`) | Sí | API al recibir `complete` |
| `FAILED` | Error no reintentable | Sí | API al recibir `fail` no reintentable |
| `DEAD_LETTERED` | Se agotaron `max_attempts` o leases | Sí | API/reaper |

`NO_ROWS` es terminal y **no** se considera éxito, siguiendo el contrato actual de `pipeline.py` (`status=NO_ROWS` cuando `n_total == 0`).

### 2.2 Diagrama de estados

```mermaid
stateDiagram-v2
    [*] --> QUEUED: create job
    QUEUED --> RUNNING: lease con SKIP LOCKED
    QUEUED --> CANCELLED: cancel antes de lease
    RUNNING --> SUCCEEDED: complete con rows mayor o igual a 1
    RUNNING --> NO_ROWS: complete con rows igual a 0
    RUNNING --> QUEUED: fallo reintentable con intentos disponibles
    RUNNING --> FAILED: fallo no reintentable
    RUNNING --> DEAD_LETTERED: intentos agotados o lease expirado
    RUNNING --> CANCEL_REQUESTED: cancel API
    CANCEL_REQUESTED --> CANCELLED: worker confirma o reaper
    CANCEL_REQUESTED --> SUCCEEDED: complete gana la carrera
    CANCEL_REQUESTED --> NO_ROWS: complete gana la carrera
    FAILED --> [*]
    DEAD_LETTERED --> [*]
    CANCELLED --> [*]
    SUCCEEDED --> [*]
    NO_ROWS --> [*]
```

### 2.3 Transiciones, guardas y acciones

| Desde | Hasta | Guarda | Acción / evento |
|---|---|---|---|
| `[*]` | `QUEUED` | `idempotency_key` nuevo o reutilizado | Insertar `ocr.jobs`, `ocr.job_events(job.queued)`, outbox `job.queued` |
| `QUEUED` | `RUNNING` | `status='QUEUED'`, `next_attempt_at <= now()`, lease libre | `FOR UPDATE SKIP LOCKED`, asignar `lease_owner`, `lease_token`, `lease_expires_at`, `attempt_count += 1`, evento `job.leased` |
| `QUEUED` | `CANCELLED` | `status='QUEUED'` | `cancel_requested_at`, evento `job.cancelled` |
| `RUNNING` | `SUCCEEDED` | `lease_token` válido, `summary.status='SUCCESS'`, `rows_out >= 1` | Crear `ocr.runs`, `ocr.pages`, `ocr.run_events`, `ocr.rows`, `ocr.artifacts`; evento `job.succeeded` |
| `RUNNING` | `NO_ROWS` | `lease_token` válido, `summary.status='NO_ROWS'` | Igual que `SUCCEEDED` pero estado terminal `NO_ROWS`; evento `job.no_rows` |
| `RUNNING` | `QUEUED` | `retryable=true`, `attempt_count < max_attempts` | `next_attempt_at = now() + backoff`, `last_error`, evento `job.retry_scheduled` |
| `RUNNING` | `FAILED` | `retryable=false` | `error_code`, `error_message`, evento `job.failed` |
| `RUNNING` | `DEAD_LETTERED` | `attempt_count >= max_attempts` o lease expirado sin reintentos | `error_code='ATTEMPTS_EXHAUSTED'` o `LEASE_EXPIRED`, evento `job.dead_lettered` |
| `RUNNING` | `CANCEL_REQUESTED` | `status='RUNNING'` | `cancel_requested_at`, evento `job.cancel_requested` |
| `CANCEL_REQUESTED` | `CANCELLED` | worker reporta `cancelled` o reaper detecta lease expirado | Limpiar lease, evento `job.cancelled` |
| `CANCEL_REQUESTED` | `SUCCEEDED` / `NO_ROWS` | `complete` llega antes de que el worker observe cancelación | `complete` gana; `POST /cancel` responde `409 CONFLICT` con estado actual |

### 2.4 Idempotencia

| Nivel | Mecanismo |
|---|---|
| Creación de job | `Idempotency-Key` en header o `idempotencyKey` en body; único por `(tenant_id, idempotency_key)` en `audit.idempotency_keys`; se guarda hash del request y la respuesta para devolver la misma respuesta |
| Lease | `lease_token` UUID por intento; `UPDATE ... WHERE job_id=@id AND status='QUEUED'`; un job sólo puede tener un lease vigente |
| Heartbeat | Idempotente por `(job_id, lease_token)`; si el token no coincide, `409 LEASE_LOST` |
| Eventos | `UNIQUE (job_id, seq)`; `INSERT ... ON CONFLICT DO NOTHING`; el worker puede reenviar lotes |
| Completado | `complete` con `(job_id, lease_token, run_id)`; si el job ya está `SUCCEEDED`/`NO_ROWS` con el mismo `run_id`, responde `200`; con otro `run_id`, `409` |
| Fallo | `fail` con `(job_id, lease_token, attempt_no)`; si el intento ya fue cerrado, `200` idempotente |
| Artefactos | Claves content-addressed para fuente/caché; `ocr.artifacts` único por `(run_id, kind, sha256)` |
| ETL | `staging.etl_runs` único por `(source_run_id, pipeline_version, config_hash)`; carga `UPSERT` por claves naturales |

### 2.5 Reintentos y backoff

- `max_attempts` por defecto: `3` (configurable `Jobs__MaxAttempts`).
- Backoff: `min(300s, 10s * 2^(attempt-1)) + jitter(0..5s)`; se persiste en `ocr.jobs.next_attempt_at`.
- Errores reintentables: `VLM_TIMEOUT`, `VLM_RATE_LIMIT`, `VLM_UPSTREAM_5XX`, `WORKER_CRASH`, `LEASE_EXPIRED`, `ARTIFACT_UPLOAD_FAILED`, `DB_TRANSIENT`.
- Errores no reintentables: `PDF_INVALID`, `PDF_ENCRYPTED`, `VLM_CONFIG_ERROR`, `VLM_SCHEMA_ERROR` persistente, `VALIDATION_ERROR`, `AUTH_ERROR`, `DATA_CONTRACT_VIOLATION` (se marca para revisión, no se reintenta automáticamente).
- El reaper (`JobLeaseReaperService`, `IHostedService`) corre cada `Worker__ReaperIntervalSeconds` (por defecto 15 s):
  - `RUNNING` con `lease_expires_at < now()`: si `attempt_count < max_attempts`, pasa a `QUEUED` con backoff; si no, `DEAD_LETTERED`.
  - `CANCEL_REQUESTED` con `lease_expires_at < now()`: pasa a `CANCELLED`.
- Un job `DEAD_LETTERED` puede reencolarse manualmente con `POST /api/v1/ocr/jobs/{jobId}/retry`, que crea un nuevo intento y limpia `next_attempt_at`.

### 2.6 Cancelación

1. `POST /api/v1/ocr/jobs/{jobId}/cancel` con `Idempotency-Key`.
2. Si `QUEUED`: pasa directo a `CANCELLED`; no se leasea.
3. Si `RUNNING`: pasa a `CANCEL_REQUESTED` y se marca `cancel_requested_at`.
4. El worker consulta `cancelRequested` en cada heartbeat (cada `Worker__HeartbeatSeconds`, por defecto 10 s). Si es `true`, envía `SIGTERM` al subproceso del pipeline, espera `Worker__CancelGraceSeconds` (por defecto 30 s) y luego `SIGKILL`; reporta `cancelled`.
5. El worker puede subir artefactos parciales con `partial=true`, pero **no** se promueven a `staging`/`core`.
6. Si el `complete` del worker llega antes de que observe la cancelación, el completado gana y la cancelación responde `409` con el estado actual. Esto evita perder un resultado ya persistido.

### 2.7 Eventos de progreso

Los eventos del pipeline actual (`RunLogger`: `run_start`, `stage_start`, `stage_end`, `page_rendered`, `page_result`, `data_contract_violation`, `error`, `run_end`) se traducen a eventos del control plane:

| Evento control plane | Origen Python | Payload mínimo |
|---|---|---|
| `job.queued` | API | `jobId`, `priority`, `createdAt` |
| `job.leased` | API | `workerId`, `attemptNo`, `leaseExpiresAt` |
| `job.started` | `run_start` | `runId`, `pdfSha256`, `dpi`, `model`, `environment` |
| `stage.started` / `stage.finished` | `stage_start` / `stage_end` | `stage`, `seconds`, `ok` |
| `page.rendered` | `page_rendered` | `page`, `pixelHash`, `opticalQuality`, `resolutionWarnings` |
| `page.completed` | `page_result` | `page`, `status`, `rowsWritten`, `eventId`, `note` |
| `warning` | `data_contract_violation`, `duplicate_pages_detected`, `row_arrastre_reextracted` | `code`, `details` |
| `job.succeeded` / `job.no_rows` | `run_end` | `runId`, `rowsOut`, `trustTiers`, `dataContract`, `auditUri` |
| `job.failed` / `job.dead_lettered` | `error` / API | `errorCode`, `message`, `retryable` |
| `job.cancel_requested` / `job.cancelled` | API / worker | `reason`, `cancelledAt` |

Envelope de evento:

```json
{
  "seq": 42,
  "jobId": "6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f",
  "runId": "20261228T153000_a1b2c3",
  "type": "page.completed",
  "occurredAt": "2026-12-28T15:31:12.345Z",
  "payload": {
    "page": 3,
    "status": "OK",
    "rowsWritten": 12,
    "eventId": 1
  }
}
```

`seq` es monótono por job y se usa como `id` de SSE y para `afterSeq` en REST.

---

## 3. Esquemas de base de datos

### 3.1 Fronteras de esquemas

| Esquema | Propósito | Escritor principal | Retención |
|---|---|---|---|
| `ocr` | Estado operativo del control plane: jobs, intentos, runs, páginas, eventos, filas, revisión, artefactos, workers | API .NET | Según política de la sección 6 |
| `staging` | Bronce y ETL post-OCR: lotes, filas crudas, dimensiones, hechos, cuarentena, validaciones HITL | Servicio de ETL / worker ETL | 90 días o hasta promoción |
| `core` | Dominio AVISA existente: `core.documentos`, `core.evento`, `core.evento_asistencia`, `core.actores`, `core.organizaciones` | Servicio de promoción | Política documental existente |
| `audit` | Auditoría append-only, outbox, idempotencia, acceso a PII | API .NET y triggers | Larga duración; no se borra por retención operativa |

### 3.2 Esquema `ocr`

#### `ocr.jobs`

| Columna | Tipo | Notas |
|---|---|---|
| `job_id` | `uuid PK` | `gen_random_uuid()` |
| `tenant_id` | `uuid NOT NULL` | Aislación multi-tenant |
| `source_document_id` | `uuid NULL` | FK lógica a `core.documentos(id)` |
| `source_kind` | `text NOT NULL` | `upload`, `document`, `s3` |
| `source_uri` | `text NOT NULL` | `s3://...` o `local://...` |
| `source_sha256` | `char(64) NOT NULL` | Hash del PDF |
| `status` | `text NOT NULL` | `QUEUED`, `RUNNING`, `CANCEL_REQUESTED`, `CANCELLED`, `SUCCEEDED`, `NO_ROWS`, `FAILED`, `DEAD_LETTERED` |
| `priority` | `int NOT NULL DEFAULT 100` | Mayor primero |
| `idempotency_key` | `text NULL` | Único por `(tenant_id, idempotency_key)` |
| `request_json` | `jsonb NOT NULL` | Opciones del pipeline |
| `pipeline_version` | `text NOT NULL` | Versión del contrato de cómputo |
| `config_hash` | `char(16) NOT NULL` | Hash de opciones normalizadas |
| `attempt_count` | `int NOT NULL DEFAULT 0` | Incrementa al leasear |
| `max_attempts` | `int NOT NULL DEFAULT 3` | |
| `next_attempt_at` | `timestamptz NOT NULL DEFAULT now()` | Backoff |
| `lease_owner` | `text NULL` | `worker_id` |
| `lease_token` | `uuid NULL` | Token del intento vigente |
| `lease_expires_at` | `timestamptz NULL` | |
| `heartbeat_at` | `timestamptz NULL` | |
| `cancel_requested_at` | `timestamptz NULL` | |
| `run_id` | `text NULL` | `run_id` del pipeline Python |
| `progress_json` | `jsonb NOT NULL DEFAULT '{}'` | `stage`, `pagesDone`, `pagesTotal`, `rowsExtracted` |
| `error_code` | `text NULL` | Taxonomía de la sección 7 |
| `error_message` | `text NULL` | Sin PII |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `started_at` | `timestamptz NULL` | |
| `finished_at` | `timestamptz NULL` | |
| `version` | `int NOT NULL DEFAULT 1` | Concurrencia optimista |

Índices: `(status, next_attempt_at, priority DESC, created_at)` parcial `WHERE status='QUEUED'`; `(tenant_id, created_at DESC)`; `(source_document_id)`; `UNIQUE (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL`.

#### `ocr.job_attempts`

`attempt_id uuid PK`, `job_id uuid FK`, `attempt_no int`, `worker_id text`, `lease_token uuid`, `status text` (`RUNNING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `LEASE_EXPIRED`), `started_at`, `finished_at`, `error_code`, `error_message`, `metrics_json jsonb`. `UNIQUE (job_id, attempt_no)`.

#### `ocr.workers`

`worker_id text PK`, `hostname text`, `version text`, `capabilities jsonb` (por ejemplo `{"pipeline":"ocr","vlm":true,"tesseract":"5.5.5"}`), `last_heartbeat_at timestamptz`, `status text` (`IDLE`, `BUSY`, `DRAINING`, `OFFLINE`), `current_job_id uuid NULL`.

#### `ocr.job_events`

`event_id bigserial PK`, `job_id uuid FK`, `seq bigint NOT NULL`, `run_id text NULL`, `type text NOT NULL`, `occurred_at timestamptz NOT NULL`, `payload jsonb NOT NULL`, `created_at timestamptz NOT NULL DEFAULT now()`. `UNIQUE (job_id, seq)`. Índice `(job_id, seq)`.

#### `ocr.runs`

`run_id text PK` (formato `YYYYMMDDTHHMMSS_xxxxxx` de `RunLogger`), `job_id uuid FK`, `source_document_id uuid NULL`, `pipeline_version text`, `pdf_sha256 char(64)`, `status text` (`SUCCESS`, `NO_ROWS`, `FAILED`, `INTERRUPTED`), `rows_out int`, `trust_tiers jsonb`, `data_contract jsonb`, `summary_json jsonb`, `csv_artifact_id uuid NULL`, `audit_artifact_id uuid NULL`, `created_at timestamptz`, `finished_at timestamptz`. `UNIQUE (job_id, run_id)`.

#### `ocr.pages`

`run_id text FK`, `page int`, `status text`, `rotation int`, `usable boolean`, `is_blank boolean`, `schema_fingerprint text`, `event_id int NULL`, `rows_cut int`, `rows_empty int`, `rows_written int`, `note text`, `warnings jsonb`, `pixel_hash text`, `perceptual_hash text`, `PRIMARY KEY (run_id, page)`. FK `(run_id, event_id)` a `ocr.run_events` cuando `event_id` no es nulo.

#### `ocr.run_events`

`run_id text FK`, `event_id int`, `fecha_iso date NULL`, `lugar text`, `tema text`, `pages int[]`, `warnings jsonb`, `inference_fanout int`, `PRIMARY KEY (run_id, event_id)`. `event_id` es el identificador de partición de evento dentro del run; no es global.

#### `ocr.rows`

Columnas de trazabilidad: `run_id text FK`, `row_id text`, `source_row_id text`, `page int`, `event_id int NULL`, `version int NOT NULL DEFAULT 1`, `raw_json jsonb NOT NULL`, `created_at timestamptz`, `updated_at timestamptz`. `PRIMARY KEY (run_id, row_id)`, `UNIQUE (run_id, source_row_id)`, FK `(run_id, event_id)` a `ocr.run_events`.

Columnas de negocio alineadas a `CSV_FIELDS` de `scripts/ocr/src/pipeline.py`:

`fecha_evento`, `lugar_evento`, `tema_evento`, `numero_fila`, `apellido_paterno`, `apellido_materno`, `nombres`, `texto_crudo`, `dni_final`, `dni_status`, `tipo_doc`, `cargo`, `organizacion_ospa`, `institucion`, `ubicacion`, `correo`, `celular_final`, `tiene_firma`, `dni_copiado_a_celular`, `observacion_visual`, `estado_confianza`, `dni_score`, `name_score`, `posibles_duplicados`, `advertencias`.

Reglas de PII:

- Las columnas anteriores son el contrato lógico; en el DDL, `dni_final`, `celular_final`, `correo` y `texto_crudo` se implementan como `*_cifrado bytea` con `pgcrypto` usando `APP_CRYPTO_KEY` (patrón existente de `core.actor_datos_personales`), más `dni_hmac bytea` para búsqueda/deduplicación sin descifrar.
- La API expone estos campos enmascarados por defecto; `includePii=true` exige permiso y registra `audit.datos_personales_acceso`.
- El CSV y el `audit.json` son artefactos restringidos; su descarga usa URL firmada de corta duración y queda auditada.

`source_row_id` se define como `p{page:04d}:r{row_index:04d}` dentro del run (por ejemplo `p0003:r0007`). `row_id` es el identificador que emite el pipeline; ambos se conservan para trazabilidad.

#### `ocr.review_items`

`review_id uuid PK`, `run_id text FK`, `row_id text`, `reason text` (`ALERTA_CRITICA`, `REVISION_SUGERIDA`, `DATA_CONTRACT_VIOLATION`, `NO_ROWS`, `DUPLICADO`), `status text` (`OPEN`, `IN_REVIEW`, `RESOLVED`, `DISCARDED`), `assigned_to uuid NULL`, `decision text NULL`, `corrected_json jsonb NULL`, `version int NOT NULL DEFAULT 1`, `created_at`, `updated_at`. `UNIQUE (run_id, row_id, reason)`.

#### `ocr.artifacts`

`artifact_id uuid PK`, `job_id uuid NULL`, `run_id text NULL`, `etl_run_id uuid NULL`, `kind text` (`source_pdf`, `render`, `crop`, `rows_csv`, `audit_json`, `run_log`, `events_jsonl`, `results_jsonl`, `summary_json`, `cache_entry`, `etl_output`), `bucket text`, `object_key text`, `sha256 char(64)`, `bytes bigint`, `content_type text`, `retention_class text`, `expires_at timestamptz NULL`, `legal_hold boolean NOT NULL DEFAULT false`, `partial boolean NOT NULL DEFAULT false`, `created_at`, `deleted_at timestamptz NULL`. `UNIQUE (run_id, kind, sha256)` donde `run_id` no es nulo.

### 3.3 Esquema `staging`

| Tabla | Columnas clave | Origen |
|---|---|---|
| `staging.import_batches` | `batch_id uuid PK`, `source_run_id text`, `source_kind text`, `created_by uuid`, `created_at`, `row_count int`, `checksum text` | Carga de CSV/audit o promoción de run |
| `staging.raw_rows` | `batch_id uuid`, `run_id text`, `source_row_id text`, `row_id text`, `page int`, `event_id int`, las 28 columnas de `CSV_FIELDS` como `text`, `raw_json jsonb`, `ingested_at` | CSV de `pipeline.py` |
| `staging.etl_runs` | `etl_run_id uuid PK`, `source_run_id text`, `pipeline_version text`, `config_hash char(16)`, `status text`, `started_at`, `finished_at`, `input_artifact_id uuid`, `output_manifest jsonb`, `error_code text` | Servicio ETL |
| `staging.dim_eventos` | `evento_canonico_id text PK`, `fecha_evento date`, `lugar_evento text`, `tema_evento text`, `paginas text`, `total_asistencias int`, `actores_unicos int`, `total_firmas int`, `ospas_distintas int`, `origen_run_id text` | `pipeline_integrado_avisa.py` |
| `staging.dim_ospas` | `ospa_id text PK`, `nombre text`, `nivel text`, `siglas text`, `origen_run_id text` | ETL |
| `staging.dim_actores` | `actor_uid uuid PK`, `dni_hmac bytea`, `nombres text`, `apellidos text`, `organizacion text`, `cargo text`, `alta_participacion boolean`, `origen_run_id text` | ETL |
| `staging.fact_asistencias` | `evento_canonico_id text`, `actor_uid uuid`, `asistio boolean`, `fuente text`, `origen_run_id text`, `PRIMARY KEY (evento_canonico_id, actor_uid)` | ETL |
| `staging.quarantine_registros` | `quarantine_id uuid PK`, `run_id text`, `source_row_id text`, `motivo text`, `payload jsonb` | ETL |
| `staging.validacion_eventos` | `evento_canonico_id text`, `estado text`, `decision_json jsonb`, `revisor uuid`, `revisado_en` | HITL |
| `staging.validacion_actores` | `actor_uid uuid`, `estado text`, `decision_json jsonb`, `revisor uuid`, `revisado_en` | HITL |
| `staging.validacion_ospas` | `ospa_id text`, `estado text`, `decision_json jsonb`, `revisor uuid`, `revisado_en` | HITL |

`staging` es la zona de aterrizaje del ETL; no se expone directamente a la UI. La promoción a `core` se hace por un servicio explícito y auditado.

### 3.4 Integración con `core`

No se duplican entidades de dominio. El control plane referencia y promueve hacia las tablas existentes:

| Tabla `core` existente | Uso desde OCR |
|---|---|
| `core.documentos` | Documento fuente (`source_document_id`); `origen_dato='WORKFLOW'` es válido en el CHECK existente |
| `core.evento` | Evento canónico promovido desde `staging.dim_eventos`; `evento_canonico_id` |
| `core.evento_asistencia` | Asistencia promovida desde `staging.fact_asistencias` |
| `core.actores` | Actor resuelto por el ETL; `actor_uid` |
| `core.organizaciones` | OSPA/organización resuelta por el ETL |

La promoción escribe en una transacción y registra `audit.control_plane_audit` con `action='promote_run'`, `run_id`, `etl_run_id` y conteos. Si falla, no deja filas parciales en `core`.

### 3.5 Esquema `audit`

| Tabla | Columnas clave | Notas |
|---|---|---|
| `audit.datos_personales_acceso` | Existente en el esquema v10: `id`, `ocurrido_en`, `usuario`, `operacion`, `actor_uid`, `motivo`, `filas_afectadas`, `contexto` | Append-only con triggers; se reutiliza |
| `audit.control_plane_audit` | `id bigserial PK`, `occurred_at`, `tenant_id`, `actor_user_id`, `action`, `resource_type`, `resource_id`, `job_id`, `run_id`, `request_id`, `trace_id`, `ip`, `user_agent`, `outcome`, `details jsonb` | Append-only; acciones `create_job`, `cancel_job`, `retry_job`, `download_artifact`, `update_row`, `promote_run`, `delete_artifact` |
| `audit.outbox` | `id uuid PK`, `aggregate_type`, `aggregate_id`, `event_type`, `payload jsonb`, `status` (`PENDING`, `PUBLISHED`, `FAILED`), `attempts int`, `available_at`, `locked_by`, `locked_until`, `created_at`, `published_at` | Outbox transaccional para webhooks y eventos de dominio |
| `audit.idempotency_keys` | `scope text`, `key text`, `request_hash char(64)`, `response_status int`, `response_body jsonb`, `created_at`, `expires_at`, `PRIMARY KEY (scope, key)` | TTL configurable, por defecto 24 h |
| `audit.webhook_deliveries` | `delivery_id uuid PK`, `webhook_id uuid`, `event_type`, `payload jsonb`, `status`, `attempts`, `last_status_code int`, `last_error text`, `next_attempt_at`, `delivered_at` | Reintentos con backoff |

Nota: `core.outbox_integracion` existente es el outbox de integraciones externas con gate HITL; no se reutiliza para los webhooks del control plane. `audit.outbox` es el outbox transaccional propio del control plane.

### 3.6 Trazabilidad extremo a extremo

```mermaid
flowchart LR
    DOC["core.documentos.id"] --> JOB["ocr.jobs.job_id"]
    JOB --> ATT["ocr.job_attempts.attempt_no"]
    JOB --> RUN["ocr.runs.run_id"]
    RUN --> PAGE["ocr.pages.run_id page"]
    RUN --> EVT["ocr.run_events.run_id event_id"]
    RUN --> ROW["ocr.rows.run_id row_id source_row_id"]
    EVT --> ROW
    PAGE --> ROW
    RUN --> ART["ocr.artifacts.artifact_id"]
    ROW --> REV["ocr.review_items.review_id"]
    RUN --> STG["staging.raw_rows.run_id source_row_id"]
    STG --> ETL["staging.etl_runs.etl_run_id"]
    ETL --> CORE["core.evento y core.evento_asistencia"]
    JOB --> AUD["audit.control_plane_audit"]
    RUN --> AUD
```

Cadena de trazabilidad mínima:

`source_document_id → job_id → attempt_no → run_id → page + source_row_id + event_id → row_id → artifact_id → etl_run_id → core.evento.evento_canonico_id / core.evento_asistencia.actor_uid`.

### 3.7 Concurrencia optimista

- `ocr.jobs.version`, `ocr.rows.version` y `ocr.review_items.version` se incrementan en cada escritura.
- La API acepta `If-Match: "v{version}"` o `expectedVersion` en el body para `PATCH`/`POST` de revisión.
- SQL típico con Dapper:

```sql
UPDATE ocr.rows
SET estado_confianza = @estadoConfianza,
    advertencias = @advertencias,
    corrected_json = @correctedJson,
    version = version + 1,
    updated_at = now()
WHERE run_id = @runId
  AND row_id = @rowId
  AND version = @expectedVersion
RETURNING version;
```

Si `RETURNING` no devuelve fila, la API responde `409 CONFLICT` con `code='VERSION_CONFLICT'` y el `version` actual. Para el lease se usa bloqueo pesimista sólo en la selección (`FOR UPDATE SKIP LOCKED`); el resto de escrituras usa `version`.

### 3.8 Índices y particionado

- `ocr.job_events` y `ocr.rows` pueden particionarse por rango mensual de `created_at` cuando superen ~10M filas; la clave primaria incluye la columna de partición.
- Índices mínimos: `ocr.jobs(status, next_attempt_at, priority DESC, created_at)`, `ocr.job_events(job_id, seq)`, `ocr.rows(run_id, page)`, `ocr.rows(run_id, event_id)`, `ocr.rows(run_id, estado_confianza)`, `ocr.artifacts(run_id, kind)`, `audit.control_plane_audit(occurred_at DESC)`, `audit.outbox(status, available_at)`.
- Las migraciones son SQL versionado e idempotente (`CREATE SCHEMA IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`), siguiendo el patrón de `migration/` y `docs/PARCHE_*.sql`.

---

## 4. Superficie de API REST y tiempo real

### 4.1 Convenciones

- Base pública: `/api/v1/ocr`.
- Base interna worker: `/internal/v1/worker`.
- JSON `camelCase`; fechas ISO-8601 UTC.
- Autenticación pública: `Authorization: Bearer <JWT>` emitido por el servidor Angular/BFF; claims mínimos `sub`, `tenant_id`, `roles`, `exp`. El control plane valida firma, audiencia y expiración.
- Autenticación interna: `Authorization: Bearer <worker-token>` + `X-Worker-Id`; opcional mTLS en producción.
- Idempotencia: header `Idempotency-Key` obligatorio en `POST /jobs` y recomendado en `cancel`/`retry`.
- Paginación: `page` (1-based), `pageSize` (máx. 200), respuesta `{ "items": [], "total": 0, "page": 1, "pageSize": 50 }`.
- Errores: envelope uniforme con `traceId`; nunca incluir PII ni secretos.

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "La fila fue modificada por otro usuario.",
    "details": { "currentVersion": 4 },
    "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    "retryable": false
  }
}
```

### 4.2 Endpoints públicos

| Método | Ruta | Propósito | Respuesta |
|---|---|---|---|
| `POST` | `/api/v1/ocr/uploads` | Subir PDF fuente y obtener `uploadId`/`sha256` | `201 { uploadId, sha256, sourceUri }` |
| `POST` | `/api/v1/ocr/jobs` | Crear job OCR | `202 Accepted` con `OcrJobResponse` |
| `GET` | `/api/v1/ocr/jobs` | Listar jobs con filtros `status`, `documentId`, `createdFrom`, `createdTo`, `page`, `pageSize` | `200` paginado |
| `GET` | `/api/v1/ocr/jobs/{jobId}` | Detalle y progreso | `200 OcrJobResponse` |
| `GET` | `/api/v1/ocr/jobs/{jobId}/events` | Eventos desde `afterSeq` | `200 { items, nextSeq }` |
| `GET` | `/api/v1/ocr/jobs/{jobId}/events/stream` | SSE de eventos | `text/event-stream` |
| `POST` | `/api/v1/ocr/jobs/{jobId}/cancel` | Solicitar cancelación | `202` o `409` |
| `POST` | `/api/v1/ocr/jobs/{jobId}/retry` | Reencolar job fallido/dead-letter | `202` o `409` |
| `GET` | `/api/v1/ocr/jobs/{jobId}/result` | Resumen del run y enlaces | `200 OcrJobResultResponse` |
| `GET` | `/api/v1/ocr/runs/{runId}` | Detalle de run | `200 OcrRunResponse` |
| `GET` | `/api/v1/ocr/runs/{runId}/pages` | Páginas y estado | `200` paginado |
| `GET` | `/api/v1/ocr/runs/{runId}/events` | Eventos de sesión (`event_id`) | `200` paginado |
| `GET` | `/api/v1/ocr/runs/{runId}/rows` | Filas OCR con filtros `page`, `eventId`, `estadoConfianza`, `q`, `includePii` | `200` paginado |
| `PATCH` | `/api/v1/ocr/runs/{runId}/rows/{rowId}` | Corrección HITL con `If-Match` | `200 OcrRowResponse` o `409` |
| `POST` | `/api/v1/ocr/runs/{runId}/rows/{rowId}/review` | Decisión de revisión | `200 ReviewItemResponse` |
| `GET` | `/api/v1/ocr/runs/{runId}/artifacts` | Manifiesto de artefactos | `200` |
| `GET` | `/api/v1/ocr/artifacts/{artifactId}/download` | URL firmada de descarga | `302` o `200 { url, expiresAt }` |
| `POST` | `/api/v1/ocr/runs/{runId}/promote` | Promover a `staging`/`core` | `202 EtlRunResponse` |
| `POST` | `/api/v1/ocr/etl/runs` | Ejecutar ETL sobre un run | `202 EtlRunResponse` |
| `GET` | `/api/v1/ocr/etl/runs/{etlRunId}` | Estado del ETL | `200 EtlRunResponse` |
| `GET/POST/DELETE` | `/api/v1/ocr/webhooks` | Gestionar webhooks | `200/201/204` |

### 4.3 Contratos principales

#### Crear job

```http
POST /api/v1/ocr/jobs
Authorization: Bearer <jwt>
Idempotency-Key: 7d3f0c2e-...
Content-Type: application/json
```

```json
{
  "documentId": "0b6f1c2a-8e5f-4f0e-9d6e-2a1b3c4d5e6f",
  "source": {
    "kind": "document",
    "documentId": "0b6f1c2a-8e5f-4f0e-9d6e-2a1b3c4d5e6f"
  },
  "options": {
    "dpi": 300,
    "mock": false,
    "useCache": true,
    "refresh": false,
    "keepEmptyRows": false,
    "maxWorkers": 8,
    "headerWorkers": 16,
    "batchRotation": 90,
    "emptyInkThresh": 0.028
  },
  "priority": 100,
  "callbackUrl": "https://angular.example/api/ocr/webhook"
}
```

Para `source.kind="upload"`, el cliente primero sube el PDF con `POST /api/v1/ocr/uploads` (multipart, máx. configurable) y recibe `{ "uploadId", "sha256", "sourceUri" }`; luego crea el job con `source.kind="s3"` y `source.uri`. Para `source.kind="document"`, el control plane resuelve el PDF desde `core.documentos.url_pdf` o desde el artefacto asociado.

Respuesta `202`:

```json
{
  "jobId": "6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f",
  "status": "QUEUED",
  "documentId": "0b6f1c2a-8e5f-4f0e-9d6e-2a1b3c4d5e6f",
  "sourceSha256": "9f2c...",
  "priority": 100,
  "attemptCount": 0,
  "maxAttempts": 3,
  "createdAt": "2026-12-28T15:30:00Z",
  "version": 1,
  "links": {
    "self": "/api/v1/ocr/jobs/6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f",
    "events": "/api/v1/ocr/jobs/6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f/events",
    "stream": "/api/v1/ocr/jobs/6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f/events/stream",
    "result": "/api/v1/ocr/jobs/6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f/result"
  }
}
```

#### Detalle de job

```json
{
  "jobId": "6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f",
  "status": "RUNNING",
  "runId": "20261228T153000_a1b2c3",
  "progress": {
    "stage": "extract_rows",
    "pagesDone": 7,
    "pagesTotal": 15,
    "rowsExtracted": 84,
    "percent": 46.7
  },
  "attemptCount": 1,
  "maxAttempts": 3,
  "leaseExpiresAt": "2026-12-28T15:32:00Z",
  "cancelRequested": false,
  "error": null,
  "version": 4
}
```

#### Eventos y SSE

`GET /api/v1/ocr/jobs/{jobId}/events?afterSeq=41&limit=100` devuelve `{ "items": [ ... ], "nextSeq": 42 }`.

SSE:

```http
GET /api/v1/ocr/jobs/{jobId}/events/stream
Accept: text/event-stream
Last-Event-ID: 41
```

```text
id: 42
event: page.completed
data: {"seq":42,"jobId":"6f1c2a8e-...","runId":"20261228T153000_a1b2c3","type":"page.completed","occurredAt":"2026-12-28T15:31:12.345Z","payload":{"page":3,"status":"OK","rowsWritten":12,"eventId":1}}

```

El servidor mantiene un buffer por job en memoria y hace replay desde `ocr.job_events` si `Last-Event-ID` es anterior al buffer. Si el cliente se reconecta, no pierde eventos.

#### Fila OCR

```json
{
  "runId": "20261228T153000_a1b2c3",
  "rowId": "r_000123",
  "sourceRowId": "p0003:r0007",
  "page": 3,
  "eventId": 1,
  "fechaEvento": "2026-12-10",
  "lugarEvento": "Sala de reuniones",
  "temaEvento": "Pesca artesanal",
  "numeroFila": "7",
  "apellidoPaterno": "PEREZ",
  "apellidoMaterno": "GOMEZ",
  "nombres": "JUAN",
  "dniFinal": "****1234",
  "dniStatus": "OK_8_DIGITS",
  "tipoDoc": "DNI",
  "cargo": "Presidente",
  "organizacionOspa": "OSPA ...",
  "institucion": "",
  "ubicacion": "Lima",
  "correo": "j***@example.com",
  "celularFinal": "9******12",
  "tieneFirma": true,
  "dniCopiadoACelular": false,
  "observacionVisual": "OK",
  "estadoConfianza": "REVISION_SUGERIDA",
  "dniScore": 0.82,
  "nameScore": 0.91,
  "posiblesDuplicados": "",
  "advertencias": "POSIBLE_RENGLON_PARTIDO",
  "version": 1
}
```

`PATCH` acepta `{ "expectedVersion": 1, "estadoConfianza": "VERIFICADO", "advertencias": "", "corrected": { ... } }` y devuelve la fila actualizada con `version: 2`.

#### Resultado y ETL

`GET /api/v1/ocr/jobs/{jobId}/result`:

```json
{
  "jobId": "6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f",
  "runId": "20261228T153000_a1b2c3",
  "status": "SUCCEEDED",
  "rowsOut": 126,
  "trustTiers": {
    "VERIFICADO": 80,
    "REVISION_SUGERIDA": 40,
    "ALERTA_CRITICA": 6
  },
  "dataContract": {
    "ok": true,
    "total_detectado": 140,
    "exportadas": 126,
    "vacias_omitidas": 10,
    "filas_descartadas_auditadas": 4
  },
  "artifacts": {
    "rowsCsv": "/api/v1/ocr/artifacts/.../download",
    "auditJson": "/api/v1/ocr/artifacts/.../download",
    "summaryJson": "/api/v1/ocr/artifacts/.../download"
  }
}
```

`POST /api/v1/ocr/runs/{runId}/promote` crea un `staging.etl_runs` y encola el ETL; responde `202` con `etlRunId`, `status: "QUEUED"`.

### 4.4 Endpoints internos del worker

| Método | Ruta | Request | Response |
|---|---|---|---|
| `POST` | `/internal/v1/worker/lease` | `{ "workerId", "capabilities", "leaseSeconds" }` | `200 LeaseResponse` o `204 No Content` |
| `POST` | `/internal/v1/worker/jobs/{jobId}/heartbeat` | `{ "leaseToken", "progress": { "stage", "pagesDone", "pagesTotal", "rowsExtracted" } }` | `200 { "cancelRequested", "leaseExpiresAt", "serverTime" }` |
| `POST` | `/internal/v1/worker/jobs/{jobId}/events` | `{ "leaseToken", "events": [ { "seq", "type", "occurredAt", "payload" } ] }` | `202 { "accepted": n, "nextSeq": n }` |
| `POST` | `/internal/v1/worker/jobs/{jobId}/complete` | `{ "leaseToken", "runId", "summary", "artifacts": [ { "kind", "sha256", "bytes", "contentType", "objectKey" } ] }` | `200 { "status", "runId" }` |
| `POST` | `/internal/v1/worker/jobs/{jobId}/fail` | `{ "leaseToken", "attemptNo", "errorCode", "message", "retryable", "details" }` | `200 { "status", "nextAttemptAt" }` |
| `POST` | `/internal/v1/worker/jobs/{jobId}/cancelled` | `{ "leaseToken", "reason" }` | `200 { "status": "CANCELLED" }` |
| `GET` | `/internal/v1/worker/jobs/{jobId}/input` | — | `200 { "sourceUri", "downloadUrl", "expiresAt", "options", "pipelineVersion" }` |
| `POST` | `/internal/v1/worker/jobs/{jobId}/artifacts/presign` | `{ "kind", "sha256", "bytes", "contentType" }` | `200 { "uploadUrl", "objectKey", "expiresAt" }` |

`LeaseResponse`:

```json
{
  "jobId": "6f1c2a8e-5f5e-4f0e-9d6e-2a1b3c4d5e6f",
  "leaseToken": "c1f2e3d4-...",
  "leaseExpiresAt": "2026-12-28T15:32:00Z",
  "attemptNo": 1,
  "pipelineVersion": "ocr-pipeline-2026.12",
  "input": {
    "sourceUri": "s3://avisa-ocr/source/tenant/9f2c....pdf",
    "downloadUrl": "https://minio.../presigned",
    "expiresAt": "2026-12-28T15:31:00Z"
  },
  "options": {
    "dpi": 300,
    "mock": false,
    "useCache": true,
    "refresh": false,
    "keepEmptyRows": false,
    "maxWorkers": 8,
    "headerWorkers": 16,
    "batchRotation": 90,
    "emptyInkThresh": 0.028
  }
}
```

### 4.5 Tiempo real y webhooks

| Canal | Uso | Contrato |
|---|---|---|
| **SignalR** | SPA Angular y BFF con conexión persistente | Hub `/hubs/ocr`; métodos `SubscribeJob(jobId)`, `UnsubscribeJob(jobId)`; eventos servidor `JobProgress`, `JobStateChanged`, `JobEvent`; grupos `job:{jobId}` y `tenant:{tenantId}` |
| **SSE** | Clientes simples, servidor Angular externo, curl | `GET /api/v1/ocr/jobs/{jobId}/events/stream`; `id: seq`, `event: type`, `data: envelope`; `Last-Event-ID` para replay |
| **Webhooks** | Integraciones externas y BFF | `POST /api/v1/ocr/webhooks` con `{ "url", "events": ["job.succeeded","job.failed","job.cancelled","run.completed","etl.completed"], "secret" }`; entrega desde `audit.outbox` con reintentos y firma HMAC-SHA256 |

Cabeceras de webhook:

```text
X-Avisa-Event: job.succeeded
X-Avisa-Delivery: 5b2f...
X-Avisa-Timestamp: 1766936000
X-Avisa-Signature: sha256=<hex hmac de timestamp + "." + body>
```

El receptor debe validar firma y timestamp (ventana de 5 minutos) y responder `2xx`; si no, el outbox reintenta con backoff hasta `Webhooks__MaxAttempts` (por defecto 8) y luego marca `FAILED` con alerta.

---

## 5. Comunicación API ↔ worker

### 5.1 Comparación

| Criterio | PostgreSQL `SKIP LOCKED` | Hangfire.Core 1.8.25 | MassTransit 9.3.2-develop + RabbitMQ |
|---|---|---|---|
| Infraestructura adicional | Ninguna; usa la misma PostgreSQL | Ninguna adicional (tablas propias) | RabbitMQ o transporte adicional |
| Transaccionalidad con el estado del job | Total: el lease y el estado viven en la misma transacción | Parcial: Hangfire gestiona su propio almacenamiento | Requiere outbox/saga para consistencia |
| Worker Python | Natural vía API interna de lease/heartbeat | Incómodo: Hangfire es .NET; habría que exponer un puente HTTP | Posible con cliente AMQP, pero añade otro contrato |
| Reintentos y backoff | Explícitos en `ocr.jobs` (`attempt_count`, `next_attempt_at`) | Integrados, pero con semántica propia | Integrados con políticas y dead-letter exchanges |
| Cancelación cooperativa | `cancel_requested_at` + heartbeat | Limitada; el job en ejecución no coopera fácilmente | Posible con mensajes de control, más complejo |
| Observabilidad | SQL y eventos propios; fácil de auditar | Dashboard integrado, pero otra fuente de verdad | Excelente con broker, pero más piezas |
| Licencia | PostgreSQL (sin costo) | LGPL/comercial; revisar uso | MassTransit 9.3.2-develop es pre-release; no recomendado para producción |
| Operación en esta máquina | Muy simple; ya hay PostgreSQL | Simple, pero duplica estado | Requiere broker, contenedores y configuración |
| Escalabilidad | Buena para decenas de workers; `SKIP LOCKED` evita contención | Buena en .NET | Muy buena para alto throughput |
| Acoplamiento futuro a .NET | Bajo: el contrato de lease es agnóstico | Alto: atado a Hangfire | Medio: atado a MassTransit/RabbitMQ |

### 5.2 Recomendación

**Usar PostgreSQL con `FOR UPDATE SKIP LOCKED` como cola persistente y fuente de verdad del estado, expuesta al worker Python mediante la API interna de lease/heartbeat.** Complementar con un **outbox transaccional** (`audit.outbox`) para webhooks y eventos de dominio.

Justificación:

1. **Una sola fuente de verdad**: el estado del job, el lease, los intentos y los eventos están en `ocr.*`; no hay que sincronizar Hangfire o RabbitMQ con PostgreSQL.
2. **Sin infraestructura nueva**: el entorno ya tiene PostgreSQL 16 local y Neon; no hay RabbitMQ instalado. Docker Compose 5.8.1 y Podman 6.2.1 permiten añadir MinIO, pero cada pieza extra es costo operativo.
3. **Worker Python desacoplado**: el worker no necesita credenciales de base de datos ni conocer el esquema; sólo habla HTTP con el control plane. Esto facilita portar el cómputo a .NET más adelante sin cambiar la cola.
4. **Cancelación y progreso**: el heartbeat devuelve `cancelRequested` y recibe progreso; es más simple y explícito que integrar cancelación en Hangfire o MassTransit.
5. **Licencias y madurez**: Hangfire.Core 1.8.25 tiene licencia LGPL/comercial y MassTransit 9.3.2-develop es pre-release. Para el volumen esperado (listas de asistencia, no millones de mensajes por segundo), PostgreSQL es suficiente y maduro.
6. **Reintentos controlados**: `attempt_count`, `max_attempts`, `next_attempt_at` y `lease_expires_at` son columnas auditables; el reaper es un `IHostedService` pequeño.

Hangfire.Core 1.8.25 y Quartz 4.10.1 quedan como opciones para tareas programadas internas (por ejemplo, limpieza de retención o reportes periódicos), pero **no** para la cola principal de OCR. MassTransit 9.3.2-develop no se recomienda en producción mientras sea pre-release.

### 5.3 Consulta de lease

```sql
WITH candidate AS (
    SELECT job_id
    FROM ocr.jobs
    WHERE status = 'QUEUED'
      AND next_attempt_at <= now()
      AND (lease_expires_at IS NULL OR lease_expires_at < now())
    ORDER BY priority DESC, created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1
)
UPDATE ocr.jobs j
SET status = 'RUNNING',
    lease_owner = @workerId,
    lease_token = @leaseToken,
    lease_expires_at = now() + make_interval(secs => @leaseSeconds),
    heartbeat_at = now(),
    attempt_count = j.attempt_count + 1,
    started_at = COALESCE(j.started_at, now()),
    version = j.version + 1
FROM candidate c
WHERE j.job_id = c.job_id
RETURNING j.*;
```

La transacción inserta además `ocr.job_attempts` y `ocr.job_events(job.leased)` y confirma antes de responder al worker. Si el worker muere después del commit y antes de empezar, el lease expira y el reaper lo reencola.

### 5.4 Secuencia de ejecución

```mermaid
sequenceDiagram
    participant W as Worker Python
    participant API as Control Plane API
    participant DB as PostgreSQL
    participant S3 as MinIO o S3
    participant VLM as VLM externo

    W->>API: POST /internal/v1/worker/lease
    API->>DB: SELECT FOR UPDATE SKIP LOCKED y UPDATE a RUNNING
    DB-->>API: job y leaseToken
    API-->>W: LeaseResponse con input y options
    W->>S3: descarga PDF fuente
    W->>W: pipeline.run con RunLogger y Cache
    loop cada heartbeat
        W->>API: POST heartbeat con progreso
        API-->>W: cancelRequested y leaseExpiresAt
    end
    W->>VLM: llamadas VLM por fila y encabezado
    W->>S3: sube renders crops CSV audit logs
    W->>API: POST events en lote
    W->>API: POST complete con runId y manifiesto
    API->>DB: transacción ocr.runs pages run_events rows artifacts
    API-->>W: 200 status SUCCEEDED o NO_ROWS
    API->>DB: inserta audit.outbox
```

---

## 6. Almacenamiento de artefactos y retención

### 6.1 Contrato `IArtifactStore`

```csharp
public interface IArtifactStore
{
    Task<PresignedUrl> CreateUploadUrlAsync(ArtifactUploadRequest request, CancellationToken ct);
    Task<PresignedUrl> CreateDownloadUrlAsync(string objectKey, TimeSpan ttl, CancellationToken ct);
    Task<ArtifactMetadata> HeadAsync(string objectKey, CancellationToken ct);
    Task DeleteAsync(string objectKey, CancellationToken ct);
}
```

Implementaciones:

- `S3ArtifactStore`: MinIO/S3 compatible, bucket privado, cifrado en reposo, URLs firmadas de 5 minutos.
- `LocalArtifactStore`: volumen `/var/lib/avisa/ocr`, para desarrollo y pruebas; misma estructura de claves.

### 6.2 Layout de objetos

| Tipo | Clave S3 / ruta local | Content-addressed | Retención inicial |
|---|---|---|---|
| PDF fuente | `source/{tenantId}/{sha256}.pdf` | Sí | Mientras exista `core.documentos` o `legal_hold` |
| Render de página | `runs/{runId}/renders/page-{page:04d}.png` | No | 7 días o hasta cerrar revisión |
| Crop de fila | `runs/{runId}/crops/page-{page:04d}/row-{row:04d}.png` | No | 7 días o hasta cerrar revisión |
| CSV de filas | `runs/{runId}/output/rows.csv` | No | 1 año o política documental |
| Audit JSON | `runs/{runId}/output/audit.json` | No | 1 año o política documental; inmutable |
| Logs del run | `runs/{runId}/logs/run.log` | No | 30 días |
| Eventos y resultados | `runs/{runId}/logs/events.jsonl`, `results.jsonl` | No | 30 días |
| Resumen | `runs/{runId}/logs/summary.json` | No | 1 año |
| Caché OCR | `cache/{namespace}/{stage}/{key[:2]}/{key}.json` | Sí | 90 días LRU; borrable sin impacto |
| Salidas ETL | `etl/{etlRunId}/...` | No | 90 días o hasta promoción |

La caché conserva la semántica actual de `scripts/ocr/src/cache.py`: clave derivada de píxeles + fingerprint de DPI, modelo, temperatura, prompts, esquema JSON y código de los módulos; sólo se guardan resultados exitosos; escritura atómica. El worker puede usar caché local y sincronizar entradas a S3 para reutilizarlas entre hosts.

### 6.3 Manifiesto y descarga

- Cada artefacto se registra en `ocr.artifacts` con `sha256`, `bytes`, `content_type`, `retention_class` y `legal_hold`.
- La descarga pasa por `GET /api/v1/ocr/artifacts/{artifactId}/download`, que valida permisos, registra `audit.control_plane_audit(action='download_artifact')` y devuelve una URL firmada de corta duración.
- Los artefactos con PII (`rows.csv`, `audit.json`, crops, renders) requieren rol con permiso de acceso a PII; el acceso queda en `audit.datos_personales_acceso`.
- `partial=true` identifica artefactos de runs cancelados o fallidos; no se promueven.

### 6.4 Retención y borrado

`ArtifactRetentionService` (`IHostedService`) corre diariamente:

1. Selecciona `ocr.artifacts` con `expires_at < now()` y `legal_hold = false`.
2. Marca `deleted_at` (soft delete) y encola borrado de objeto.
3. Tras `Retention__GraceDays` (por defecto 7), borra el objeto y deja la fila con `deleted_at` para auditoría.
4. Registra el borrado en `audit.control_plane_audit`.
5. Los artefactos con `legal_hold=true` nunca se borran; el hold se gestiona por API administrativa auditada.

La retención de `ocr.rows`, `ocr.job_events` y `audit.*` se configura por separado; los valores de la tabla son una propuesta inicial sujeta a revisión legal (Ley 29733 y política documental de la entidad).

---

## 7. Modelo de errores, observabilidad, health checks y configuración

### 7.1 Taxonomía de errores

| Código | HTTP | Reintentable | Origen | Acción |
|---|---|---|---|---|
| `VALIDATION_ERROR` | 400 | No | API | Corregir request |
| `UNAUTHORIZED` | 401 | No | Auth | Renovar token |
| `FORBIDDEN` | 403 | No | Authz | Solicitar permiso |
| `NOT_FOUND` | 404 | No | API | Verificar ID |
| `VERSION_CONFLICT` | 409 | No | Concurrencia optimista | Releer y reintentar |
| `INVALID_STATE` | 409 | No | Máquina de estados | Consultar estado actual |
| `IDEMPOTENCY_CONFLICT` | 409 | No | Misma clave, distinto request | Usar nueva clave |
| `LEASE_LOST` | 409 | No | Worker con token vencido | Detener y reportar |
| `RATE_LIMITED` | 429 | Sí | API | Backoff |
| `PDF_INVALID` | 422 | No | Worker | Revisar PDF |
| `PDF_ENCRYPTED` | 422 | No | Worker | Proveer PDF sin cifrado |
| `VLM_CONFIG_ERROR` | 503 | No | Worker | Corregir credenciales/modelo |
| `VLM_TIMEOUT` | 504 | Sí | Worker | Reintentar |
| `VLM_RATE_LIMIT` | 429 | Sí | Worker | Backoff |
| `VLM_UPSTREAM_5XX` | 502 | Sí | Worker | Reintentar |
| `VLM_SCHEMA_ERROR` | 422 | No | Worker | Revisar esquema/prompt |
| `DATA_CONTRACT_VIOLATION` | 422 | No | Worker | Revisión HITL |
| `WORKER_CRASH` | 500 | Sí | Reaper | Reencolar |
| `LEASE_EXPIRED` | 500 | Sí | Reaper | Reencolar si quedan intentos |
| `ARTIFACT_UPLOAD_FAILED` | 502 | Sí | Worker | Reintentar |
| `DB_TRANSIENT` | 503 | Sí | API | Reintentar |
| `ATTEMPTS_EXHAUSTED` | 500 | No | API | Dead letter; revisión manual |
| `CANCELLED` | 409 | No | API/worker | Estado terminal |

El worker mapea excepciones del pipeline a estos códigos; el mensaje nunca incluye PII ni contenido de filas. `data_contract_violation` se conserva como advertencia y se crea un `ocr.review_items` con `reason='DATA_CONTRACT_VIOLATION'`.

### 7.2 Observabilidad

| Señal | Implementación |
|---|---|
| Trazas | OpenTelemetry; actividades `ocr.job.create`, `ocr.job.lease`, `ocr.job.run`, `ocr.stage`, `ocr.page`, `ocr.vlm.call`, `ocr.etl.run`; propagar `traceparent` en headers y en `LeaseResponse` |
| Métricas | `ocr_jobs_queued`, `ocr_jobs_running`, `ocr_jobs_succeeded_total`, `ocr_jobs_failed_total`, `ocr_lease_age_seconds`, `ocr_stage_duration_seconds`, `ocr_pages_total`, `ocr_rows_total{estado_confianza}`, `ocr_vlm_calls_total`, `ocr_vlm_tokens_total`, `ocr_cache_hits_total`, `ocr_cache_misses_total`, `ocr_data_contract_violations_total`, `ocr_artifact_bytes`, `ocr_webhook_failures_total` |
| Logs | Serilog estructurado JSON a consola y archivo; campos `traceId`, `jobId`, `runId`, `workerId`, `attemptNo`, `stage`; sin PII |
| Logs Python | `RunLogger` sigue escribiendo `run.log`, `events.jsonl`, `results.jsonl`, `summary.json`; el worker reenvía eventos a `ocr.job_events` y sube los archivos como artefactos |
| Alertas | Cola `QUEUED` > umbral, jobs `RUNNING` con lease vencido, tasa de `DEAD_LETTERED`, `DATA_CONTRACT_VIOLATION`, fallos de webhook, errores `VLM_*` |

### 7.3 Health checks

| Endpoint | Servicio | Verifica |
|---|---|---|
| `GET /health/live` | API | Proceso vivo; no toca dependencias |
| `GET /health/ready` | API | Conexión PostgreSQL, migraciones aplicadas, `IArtifactStore` accesible, outbox operativo |
| `GET /health/deps` | API | Detalle de PostgreSQL, MinIO/S3, workers con heartbeat reciente, configuración VLM presente |
| `GET /healthz` | Worker | Proceso vivo |
| `GET /readyz` | Worker | `CONTROL_PLANE_URL` alcanzable, token válido, Tesseract disponible, directorio de trabajo escribible |
| `GET /health` | Next.js legacy | Existente o a definir; no bloquea el control plane |

El worker se registra en `ocr.workers` al arrancar y actualiza `last_heartbeat_at` cada `Worker__HeartbeatSeconds`. `/health/deps` considera `OFFLINE` si no hay heartbeat en `3 * HeartbeatSeconds`.

### 7.4 Configuración

| Variable | Servicio | Default | Notas |
|---|---|---|---|
| `ConnectionStrings__ControlPlane` | API | — | Cadena Npgsql a PostgreSQL/Neon |
| `Storage__Provider` | API/worker | `Local` | `Local` o `S3` |
| `Storage__Endpoint` | API/worker | — | MinIO/S3 endpoint |
| `Storage__Bucket` | API/worker | `avisa-ocr` | Bucket privado |
| `Storage__AccessKey` / `Storage__SecretKey` | API/worker | — | Secretos; no versionar |
| `Worker__LeaseSeconds` | API | `120` | Debe ser mayor que `HeartbeatSeconds * 3` |
| `Worker__HeartbeatSeconds` | API/worker | `10` | |
| `Worker__ReaperIntervalSeconds` | API | `15` | |
| `Worker__CancelGraceSeconds` | worker | `30` | SIGTERM a SIGKILL |
| `Jobs__MaxAttempts` | API | `3` | |
| `Jobs__BackoffBaseSeconds` | API | `10` | |
| `Auth__Authority` / `Auth__Audience` | API | — | Validación JWT del BFF Angular |
| `Auth__WorkerToken` | API/worker | — | Token de servicio del worker |
| `Webhooks__SigningKey` | API | — | HMAC de webhooks |
| `Webhooks__MaxAttempts` | API | `8` | |
| `Ocr__PipelineVersion` | API/worker | `ocr-pipeline-2026.12` | Se registra en `ocr.runs` |
| `Ocr__VlmModel` | worker | — | Modelo VLM |
| `Ocr__VlmBaseUrl` | worker | — | Endpoint compatible OpenAI |
| `Ocr__VlmApiKey` | worker | — | Secreto |
| `Ocr__CacheEnabled` | worker | `true` | |
| `Ocr__Dpi` | worker | `300` | |
| `Ocr__MaxWorkers` / `Ocr__HeaderWorkers` | worker | `8` / `16` | |
| `Retention__RendersDays` | API | `7` | |
| `Retention__LogsDays` | API | `30` | |
| `Retention__OutputsDays` | API | `365` | |
| `Retention__CacheDays` | API | `90` | |
| `Retention__GraceDays` | API | `7` | |
| `TESSDATA_PREFIX` | worker | `/usr/share/tessdata` | Tesseract 5.5.5 |
| `APP_CRYPTO_KEY` | API | — | Cifrado PII; misma clave institucional existente |

Los secretos se inyectan por variables de entorno o gestor de secretos; nunca se escriben en `appsettings.json`, logs ni `ocr.jobs.request_json`.

---

## 8. Estrategia de migración desde CSV/Next.js hacia .NET

### 8.1 Punto de partida verificado

- `scripts/ocr/src/pipeline.py` produce CSV con `CSV_FIELDS` (28 columnas), `<out>.audit.json`, logs por `run_id` (`run.log`, `events.jsonl`, `results.jsonl`, `summary.json`) y caché content-addressed.
- `pipeline_integrado_avisa.py` (~5.4k líneas) se ejecuta al importarse y usa rutas hardcodeadas (`salida_pdf24.csv`, `DEFAULT_PATHS`), con salidas `dim_eventos.csv`, `dim_ospas.csv`, `dim_actores.csv`, `fact_asistencias.csv`, `quarantine_registros.csv` y Excel.
- La API Next.js legacy vive en `app/api/v1/*`; el frontend Angular está en `angular/` y su `proxy.conf.json` apunta a `http://localhost:3000`.
- El servidor Angular externo gestionará llamadas e interacción; el procesamiento corre en esta máquina.

### 8.2 Fases

| Fase | Objetivo | Cambios | Criterio de salida |
|---|---|---|---|
| **F0 · Congelar contrato** | Documentar y testear el contrato actual | Tests de paridad sobre `salida_pdf24.csv` y `salida_pdf24.audit.json`; inventario de columnas y estados | Baseline reproducible con `--mock` y con PDF de muestra |
| **F1 · Control plane en paralelo** | Levantar API .NET, PostgreSQL `ocr.*`, MinIO y worker Python | Nuevos servicios; sin tocar Next.js ni Angular; feature flag `ocr.control_plane.enabled=false` | Job de prueba end-to-end con `mock=true`; CSV/audit equivalentes al pipeline actual |
| **F2 · Proxy y lectura dual** | Enrutar `/api/v1/ocr/*` y `/hubs/ocr` al control plane | Reverse proxy; el servidor Angular externo apunta a `/api/v1/ocr`; Next.js sigue sirviendo el resto | Angular crea job, recibe SSE/SignalR y descarga CSV/audit |
| **F3 · ETL en staging** | Ejecutar el ETL actual desde un worker/CLI y cargar `staging.*` | Envolver `pipeline_integrado_avisa.py` en un runner CLI con `--input-csv`, `--output-dir`, `--excel-filename`; preservar `DEFAULT_PATHS` para compatibilidad | `staging.dim_eventos`, `dim_ospas`, `dim_actores`, `fact_asistencias`, `quarantine_registros` con paridad de conteos y checksums |
| **F4 · Promoción a core** | Promover `staging` a `core.evento` y `core.evento_asistencia` | Servicio `PromotionService` transaccional y auditado; HITL en `ocr.review_items` | Promoción idempotente; rollback por `etl_run_id` |
| **F5 · Cutover** | Tráfico OCR principal al control plane | Activar feature flag; Angular externo usa .NET; Next.js legacy queda para otros dominios | Sin regresiones; métricas y alertas activas |
| **F6 · Retiro gradual** | Deprecar rutas legacy de OCR/ETL en Next.js | Redirecciones o `410` controlado; conservar export CSV por compatibilidad | Aprobación de operación y negocio |

### 8.3 Compatibilidad del flujo actual

1. **CSV**: el endpoint de descarga de `rows.csv` debe conservar exactamente el orden y nombres de `CSV_FIELDS`. La exportación se genera desde `ocr.rows` o se sirve el artefacto original; ambas rutas deben producir el mismo contenido para un run dado.
2. **Audit JSON**: conservar las claves actuales (`run_id`, `blank_pages`, `unresolved_pages`, `no_table_pages`, `partial_pages`, `rotation_applied`, `schemas_detected`, `table_type_runs`, `quality_metrics`, `events`, `data_contract`, `correlative_anomalies`, `preprocess`, `warnings`, `cache`). El control plane puede añadir claves, pero no eliminar ni renombrar las existentes.
3. **`run_id`**: se conserva el `run_id` generado por `RunLogger`; `ocr.runs.run_id` es la clave de trazabilidad. Si un run se reejecuta, se crea un nuevo `run_id` y se mantiene el anterior.
4. **Estados**: `summary.status` (`SUCCESS`, `NO_ROWS`, `FAILED`, `INTERRUPTED`) se mapea a estados de job; `NO_ROWS` no se convierte en `SUCCEEDED`.
5. **ETL**: el runner CLI debe aceptar las mismas entradas y producir los mismos nombres de archivo; la carga a `staging` es adicional. No se importa `pipeline_integrado_avisa.py` dentro del proceso .NET ni del API; se ejecuta como subproceso/worker aislado.
6. **Next.js**: las rutas `/api/v1/etl`, `/api/v1/documents`, etc. siguen funcionando. El control plane no reemplaza la API de dominio; sólo el flujo OCR/ETL.

### 8.4 Backfill de datos existentes

- Importar `salida_pdf24.csv` y `salida_pdf24.audit.json` como un run legacy:
  - `ocr.runs.run_id` = `run_id` del audit (o `legacy-<sha256>` si no existe).
  - `staging.raw_rows` con las 28 columnas y `source_row_id` generado `p{page}:r{row_index}`.
  - `ocr.rows` con `raw_json` y columnas de negocio; PII cifrada.
  - `ocr.artifacts` apuntando a los archivos existentes en `scripts/ocr/` o al volumen.
- Cargar `dim_eventos.csv`, `dim_ospas.csv`, `dim_actores.csv`, `fact_asistencias.csv`, `quarantine_registros.csv` en `staging.*` con un `etl_run_id` legacy.
- Validar conteos y checksums contra los CSV originales antes de habilitar la UI.

### 8.5 Rollback

- Feature flag `ocr.control_plane.enabled` en el servidor Angular/BFF y en el reverse proxy.
- Si el control plane falla, el proxy puede volver a enrutar `/api/v1/ocr/*` al flujo legacy o el BFF puede usar el endpoint CSV existente.
- Los runs ya creados en `ocr.*` no se borran; se pueden exportar a CSV/audit para continuar el flujo legacy.
- El ETL legacy sigue disponible hasta F6; no se elimina `pipeline_integrado_avisa.py` hasta que la promoción a `core` esté validada.

---

## 9. Criterios de aceptación y preguntas abiertas

### 9.1 Criterios de aceptación

| ID | Criterio | Verificación |
|---|---|---|
| AC-01 | Crear job con `Idempotency-Key` repetida devuelve el mismo `jobId` y no duplica trabajo | Test de integración con dos `POST` idénticos |
| AC-02 | Varios workers no obtienen el mismo job | Test con 4 workers concurrentes y 100 jobs; cada job tiene un solo lease vigente |
| AC-03 | Un worker caído no bloquea el job | Matar worker durante `RUNNING`; el reaper reencola y el job termina en `SUCCEEDED` o `DEAD_LETTERED` según intentos |
| AC-04 | Cancelación funciona en `QUEUED` y `RUNNING` | `POST /cancel`; verificar `CANCELLED`, sin promoción y con artefactos `partial=true` |
| AC-05 | Reintentos con backoff y dead letter | Forzar `VLM_TIMEOUT`; verificar `attempt_count`, `next_attempt_at` y `DEAD_LETTERED` al agotar intentos |
| AC-06 | Concurrencia optimista | Dos `PATCH` con la misma `version`; el segundo recibe `409 VERSION_CONFLICT` |
| AC-07 | Eventos ordenados y replay SSE | `seq` monótono; reconexión con `Last-Event-ID` no pierde eventos |
| AC-08 | Artefactos y retención | Manifiesto completo; URL firmada expira; `ArtifactRetentionService` borra según política y respeta `legal_hold` |
| AC-09 | PII auditada | Descarga de CSV/audit y `includePii=true` generan fila en `audit.datos_personales_acceso` |
| AC-10 | Paridad CSV/audit con pipeline actual | Run `--mock` produce exactamente las mismas 28 columnas, orden y valores; `audit.json` conserva claves |
| AC-11 | Paridad ETL | `staging.dim_eventos`, `dim_ospas`, `dim_actores`, `fact_asistencias`, `quarantine_registros` coinciden en conteos y checksums con la salida legacy sobre el PDF de muestra |
| AC-12 | Promoción idempotente a `core` | Repetir `POST /promote` no duplica `core.evento` ni `core.evento_asistencia`; rollback por `etl_run_id` |
| AC-13 | Salud y despliegue | `docker compose up` levanta `db`, `minio`, `control-plane`, `ocr-worker`; `/health/ready` y `/readyz` en verde |
| AC-14 | Observabilidad | Un job genera traza correlacionada API→worker, métricas de stages/páginas y logs sin PII |
| AC-15 | Seguridad | Sin token no hay acceso; worker token inválido rechazado; CORS restringido; secretos fuera de logs |
| AC-16 | Rendimiento inicial | PDF de 15 páginas con caché caliente termina en menos de 30 s; sin caché, overhead del control plane menor al 10% sobre el pipeline actual |
| AC-17 | Migración sin ruptura | Angular externo crea job y descarga CSV/audit; Next.js legacy sigue respondiendo; rollback por feature flag probado |

### 9.2 Preguntas abiertas

| # | Pregunta | Impacto | Responsable sugerido |
|---|---|---|---|
| 1 | ¿El servidor Angular externo emite JWT propio o reutiliza la sesión Next.js? ¿Cuál es el emisor/audiencia y el modelo de roles? | Auth y autorización | Arquitectura + Angular |
| 2 | ¿Neon es la base de producción o sólo una réplica? ¿Quién es la fuente de verdad: PostgreSQL local o Neon? | Topología, latencia, backups | Operación |
| 3 | ¿MinIO en la misma máquina o S3 externo? ¿Hay requisito de residencia de datos? | Almacenamiento y cumplimiento | Operación + legal |
| 4 | ¿Qué proveedor VLM y credenciales se usan? ¿Hay límites de tasa, costo o datos que no pueden salir? | Worker, reintentos, costos | Negocio + seguridad |
| 5 | ¿La retención de CSV/audit/renders/crops debe alinearse a una norma documental específica? | Política de retención | Legal |
| 6 | ¿Quién opera el HITL: Angular, Next.js o un módulo nuevo? ¿Qué roles pueden corregir filas y promover? | `ocr.review_items`, API | Negocio + Angular |
| 7 | ¿El ETL se queda en Python o se porta a .NET? ¿Se ejecuta por job, por lote o programado? | Fase 3-6, Quartz/Hangfire | Arquitectura |
| 8 | ¿Qué consumidores externos usarán webhooks y qué eventos necesitan? | Outbox y contratos | Integraciones |
| 9 | ¿Se requiere multi-tenant real o un solo tenant institucional? | `tenant_id`, RLS, auth | Arquitectura |
| 10 | ¿Cuál es el límite de tamaño de PDF, páginas y tiempo máximo por job? | Límites de API, lease, timeouts | Operación |
| 11 | ¿Se acepta la licencia de `JsonSchema.Net 9.7.3` (OSMFEULA con maintenance fee si ingresos >= US$10k) o se busca alternativa? | Porte del esquema a .NET | Legal + arquitectura |
| 12 | ¿Se acepta `Hangfire.Core 1.8.25` (LGPL/comercial) para tareas programadas o se evita? | Mantenimiento y licencias | Legal + arquitectura |
| 13 | ¿Qué reverse proxy y certificados se usarán? | Despliegue y TLS | Operación |
| 14 | ¿Cómo se gestionan backups y recuperación de PostgreSQL y MinIO? | Continuidad | Operación |
| 15 | ¿La cancelación debe conservar resultados parciales o descartarlos siempre? | Semántica de `CANCELLED` | Negocio |

---

## Anexo A · Mapeo de artefactos y estados actuales

| Actual (`scripts/ocr/src/`) | Control plane |
|---|---|
| `pipeline.run()` devuelve `summary` con `status`, `rows_out`, `trust_tiers`, `data_contract`, `pages`, `events` | `ocr.runs.summary_json`, `ocr.runs.status`, `ocr.runs.rows_out`, `ocr.runs.trust_tiers`, `ocr.runs.data_contract` |
| `RunLogger.run_id` | `ocr.runs.run_id`, `ocr.jobs.run_id` |
| `RunLogger` `events.jsonl` | `ocr.job_events` (traducido) + artefacto `events_jsonl` |
| `RunLogger` `results.jsonl` | artefacto `results_jsonl`; filas en `ocr.rows` |
| `RunLogger` `summary.json` | artefacto `summary_json`; `ocr.runs.summary_json` |
| `audit.json` | artefacto `audit_json`; `ocr.pages`, `ocr.run_events`, `ocr.runs.data_contract` |
| `CSV_FIELDS` | `ocr.rows` + `staging.raw_rows` + artefacto `rows_csv` |
| `Cache` content-addressed | `IArtifactStore` prefijo `cache/` + caché local del worker |
| `pipeline_integrado_avisa.py` salidas `dim_*`, `fact_*`, `quarantine_*` | `staging.dim_*`, `staging.fact_asistencias`, `staging.quarantine_registros` |

## Anexo B · Dependencias verificadas y uso previsto

| Dependencia | Versión verificada | Uso previsto |
|---|---|---|
| .NET runtime | 10.0.14 | Ejecutar API publicada; instalar `extra/dotnet-sdk-10.0` para compilar |
| Npgsql | 11.0.0 | Acceso PostgreSQL/Neon |
| Dapper | 2.1.100 | SQL explícito y mapeo |
| Hangfire.Core | 1.8.25 (LGPL/comercial) | No usado en cola principal; opcional para tareas programadas |
| Quartz | 4.10.1 | Opcional para scheduling interno |
| MassTransit | 9.3.2-develop (pre-release) | No recomendado en producción |
| OpenAI | 2.15.0 (MIT) | Cliente VLM si el cómputo se porta a .NET |
| Microsoft.Extensions.AI | 11.1.0 (MIT) | Abstracción de modelos en .NET |
| JsonSchema.Net | 9.7.3 (OSMFEULA) | Validación de esquemas en .NET; revisar licencia |
| Serilog | Verificado | Logs estructurados |
| OpenTelemetry | Verificado | Trazas y métricas |
| Microsoft.Extensions.Http.Resilience / Polly | Verificado | Reintentos y circuit breaker HTTP |
| SignalR / SSE | Incluido en ASP.NET Core | Tiempo real |
| MinIO / S3 | Verificado | Artefactos |
| PDFtoImage | 6.1.0 (MIT) | Render PDF en futuro worker .NET |
| OpenCvSharp4 | 4.14.0.20261127 (Apache-2.0) | Procesamiento de imagen en futuro worker .NET |
| TesseractOCR | 5.5.11 (Apache-2.0) | OCR auxiliar en futuro worker .NET |
| Tesseract | 5.5.5 | Disponible en el host con `/usr/share/tessdata` |
| OpenCV | 5.1.0 | Disponible en el host |
| Python | 3.14.10 | Worker OCR fase 1 |
| Docker CLI + Docker Compose | 5.8.1 | Despliegue local |
| Podman | 6.2.1 | Alternativa de contenedores |
| NuGet | HTTP 200 | Restauración de paquetes |
