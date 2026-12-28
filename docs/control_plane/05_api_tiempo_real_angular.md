# 05 · API de control, tiempo real y edición HITL para la consola Angular

> **Tipo:** documento de diseño. **No** modifica código de aplicación.
> **Fecha:** 2026-12-28.
> **Alcance:** plano de control .NET (ASP.NET Core 10) para jobs de procesamiento OCR/ETL, artefactos, edición HITL (filas, eventos, actores y OSPA), publicación Gold, auditoría, progreso en tiempo real y consumo desde un servidor Angular externo.
> **Regla de evidencia:** lo que describe el repo se cita por archivo y línea; lo que es una decisión de diseño nueva se marca como **propuesta** o **decisión**. No se inventan rutas existentes: la API legacy Next.js sigue siendo la fuente de verdad para `/api/v1/*` mientras no se migre.

---

## 0 · Resumen de decisiones

| # | Tema | Decisión |
|---|------|----------|
| D-01 | Servicio | Nuevo **control plane .NET / ASP.NET Core 10** en la máquina de procesamiento. Convive con la API legacy Next.js (`app/api/v1`); no la reemplaza en este entregable. |
| D-02 | Namespace | Rutas nuevas bajo `/api/v1/jobs`, `/api/v1/artifacts`, `/api/v1/hitl`, `/api/v1/gold`, `/api/v1/audit`; hub SignalR en `/hubs/jobs`. El proxy inverso debe enrutar esos prefijos al .NET y dejar el resto en Next.js. |
| D-03 | Autenticación | **JWT/OIDC Bearer** para el Angular externo (cross-origin). La cookie firmada `avisa_session` de la API legacy se mantiene solo para el despliegue mismo-origen y como puente de transición. |
| D-04 | Subida | **Presigned MinIO/S3** para archivos grandes (multipart, reanudable, checksum SHA-256); `multipart/form-data` directo solo para archivos pequeños (≤ 25 MiB) y como compatibilidad. Antivirus obligatorio antes de encolar el job. |
| D-05 | Tiempo real | **SignalR** como canal principal; **SSE** como respaldo cuando WebSocket está bloqueado; **polling con `afterSeq`** como último recurso. **Webhooks HMAC** solo para notificación servidor-a-servidor. |
| D-06 | Orden e idempotencia | El `control.job_event` persistido en PostgreSQL es la fuente de verdad; cada evento tiene `seq` monótono por job y `eventId` UUID. La entrega es *at-least-once*; el cliente deduplica por `(jobId, seq)` y reconstruye huecos con `GET /events?afterSeq=`. |
| D-07 | Edición HITL | Concurrencia optimista obligatoria con `ETag`/`If-Match`; `row_version bigint` explícito (con `xmin` como alternativa si no se migra). Conflictos → `412`; falta de `If-Match` → `428`. Sin bloqueo pesimista por defecto; leases cortos opcionales. |
| D-08 | Errores | `ProblemDetails` RFC 9457 (`application/problem+json`) con extensiones `code`, `traceId` y `errors`. Se conserva `detail` y `code` para que el adaptador existente de Angular siga funcionando. |
| D-09 | Contrato | OpenAPI 3.1 generado por ASP.NET Core 10; cliente TypeScript generado en CI; el sobre paginado conserva `items/page/pageSize/total/generatedAt` y añade alias `pagina/tamanoPagina` para la SPA actual. |
| D-10 | Publicación Gold | Gate humano de **dos aprobaciones distintas** antes de publicar; toda escritura y descarga queda en `audit.cambios` / `audit.descargas` y en la bitácora de control. |

---

## 1 · Contexto verificado y límites

### 1.1 · Topología

```mermaid
flowchart LR
    subgraph Externo["Servidor Angular externo"]
        SPA["SPA Angular 22.3.0<br/>TypeScript 6.0.2"]
    end
    subgraph Procesamiento["Máquina de procesamiento (Arch Linux)"]
        API[".NET Control Plane<br/>ASP.NET Core 10"]
        WORK["Worker OCR / ETL<br/>scripts/ocr + pipeline_integrado_avisa.py"]
        MINIO[("MinIO / S3 privado")]
        DB[("PostgreSQL 16 / Neon")]
    end
    IDP["IdP OIDC institucional"]
    LEGACY["API legacy Next.js 16.4.3<br/>app/api/v1"]

    SPA -->|"OIDC Authorization Code + PKCE"| IDP
    SPA -->|"HTTPS + JWT Bearer<br/>REST, SignalR, SSE"| API
    API -->|"SQL parametrizado<br/>Npgsql 11 + Dapper 2.1.100"| DB
    API -->|"presigned URLs<br/>SDK S3/MinIO"| MINIO
    API -->|"encola y supervisa"| WORK
    WORK -->|"lee entrada / escribe CSV, audit.json, JSONL"| MINIO
    WORK -->|"eventos y resultados"| DB
    API -->|"proxy inverso para rutas legacy"| LEGACY
    LEGACY --> DB
```

- La SPA Angular actual llama a `/api` de forma relativa (`angular/src/app/core/config/entorno.ts`, citado en `docs/07_frontend/angular/CONTRATO_API_SPA.md` §2). En el destino externo, el cliente deberá usar la URL absoluta del control plane o un proxy del servidor Angular; **ambas topologías están soportadas** por el contrato.
- El repo contiene hoy `app/api/v1` (API legacy) y `angular/` (SPA). No existe todavía el proyecto .NET ni el servicio MinIO en `compose.yaml` (el compose actual define `db` y `ui`); este documento define el contrato antes de implementarlo.
- La API legacy usa cookie `avisa_session` HMAC-SHA256, `HttpOnly`, `SameSite=Lax`, `Path=/`, `exp` en milisegundos (`lib/db/auth.ts:3-4`, `docs/07_frontend/angular/CONTRATO_API_SPA.md` §2). Esa cookie **no viaja de forma fiable entre orígenes distintos**; por eso el control plane usa Bearer JWT.

### 1.2 · Versiones y entorno verificados

| Componente | Versión / estado | Evidencia / uso |
|---|---|---|
| .NET runtime | **10.0.14** (sin SDK) | Máquina de procesamiento; instalar `extra/dotnet-sdk-10.0` para compilar. |
| ASP.NET Core | **10** | Minimal APIs, OpenAPI, `ProblemDetails`, `RateLimiter`, `OutputCache`, `HealthChecks`, SignalR, SSE. |
| Npgsql | **11.0.0** | Acceso a PostgreSQL 16 / Neon. |
| Dapper | **2.1.100** | Consultas parametrizadas; RLS por transacción. |
| MinIO / S3 | SDK compatible S3 | Almacén privado de entradas y artefactos; presigned URLs. |
| JsonSchema.Net | **9.7.3** | Validación de parches HITL y manifiestos; **caveat OSMFEULA**: revisar licencia antes de distribuir; si no es aceptable, usar validación propia/DataAnnotations. |
| OpenAI | **2.15.0** | Cliente del pipeline VLM existente (no es dependencia del control plane). |
| Microsoft.Extensions.AI | **11.1.0** | Capa de abstracción de IA; no se usa en el plano de control. |
| Serilog / OpenTelemetry | Paquetes verificados | Logs estructurados, trazas y métricas; `traceId` en `ProblemDetails`. |
| Docker Compose | **5.8.1** | Orquestación local del stack. |
| Podman | **6.2.1** | Alternativa de contenedores. |
| Angular | **22.3.0** | `angular/package.json`. |
| TypeScript | **6.0.2** | `angular/package.json`. |
| Angular CLI | **22.3.0** | `angular/package.json` (`@angular/cli`). |
| Next.js legacy | **16.4.3** | `package.json`; API en `app/api/v1`. |
| PostgreSQL | **16** | `compose.yaml` (`avisa/postgres:16`). |
| Node.js | `>=22.12` | `package.json`; Angular 22 exige `^20.19`, `^22.12` o `>=24`. |

> **No verificado en esta máquina:** versión exacta de `@microsoft/signalr`, generador de cliente OpenAPI y antivirus (ClamAV/ICAP). Deben fijarse al implementar; no se citan versiones inventadas.

### 1.3 · Contratos y artefactos existentes que el diseño debe respetar

| Fuente | Hecho verificado | Consecuencia |
|---|---|---|
| `scripts/ocr/src/pipeline.py:84-91` | `CSV_FIELDS` tiene 28 columnas: `row_id`, `page`, `event_id`, `fecha_evento`, `lugar_evento`, `tema_evento`, `numero_fila`, `apellido_paterno`, `apellido_materno`, `nombres`, `texto_crudo`, `dni_final`, `dni_status`, `tipo_doc`, `cargo`, `organizacion_ospa`, `institucion`, `ubicacion`, `correo`, `celular_final`, `tiene_firma`, `dni_copiado_a_celular`, `observacion_visual`, `estado_confianza`, `dni_score`, `name_score`, `posibles_duplicados`, `advertencias`. | La API de filas HITL expone exactamente esas claves; no se renombran en el contrato de control. |
| `scripts/ocr/src/pipeline.py:1283-1343` | Salida: CSV + `<out_csv>.audit.json` con `run_id`, `blank_pages`, `unresolved_pages`, `no_table_pages`, `partial_pages`, `rotation_applied`, `schemas_detected`, `table_type_runs`, `quality_metrics`, `events`, `data_contract`, `correlative_anomalies`, `preprocess`, `warnings`. | El artefacto `audit.json` se registra como artefacto de primera clase y alimenta el resumen del job. |
| `scripts/ocr/src/runlog.py:4-14` | Cada corrida crea `run.log`, `events.jsonl`, `results.jsonl`, `summary.json`; `latest_run.txt` apunta a la última. Contrato: al menos un `page_result` por página y un `run_end` con estado explícito; cero filas ⇒ `NO_ROWS`, no éxito. | El control plane ingiere `events.jsonl`/`results.jsonl`/`summary.json` y normaliza sus eventos; `NO_ROWS` no se marca como `succeeded` silencioso. |
| `scripts/ocr/src/runlog.py:73-81` | Evento JSONL: `{ts, t, run_id, event, ...}`; resultado: `{run_id, ...}`. | Se conserva `source_event` y `source_ts` en el payload normalizado. |
| `scripts/ocr/src/confidence.py:25,113-156` | `estado_confianza` ∈ `VERIFICADO`, `REVISION_SUGERIDA`, `ALERTA_CRITICA`. | Filtros y colas HITL usan esos valores literales; `ALERTA_CRITICA` es prioridad máxima. |
| `pipeline_integrado_avisa.py:341,597,714` | Fases HITL: eventos, actores y OSPA; cada una produce una fila por entidad consolidada con `decision_humana` vacía inicialmente. | Modelo HITL: una entidad por fila, con propuesta y decisión humana separadas. |
| `pipeline_integrado_avisa.py:951-1045,1259-1263` | Gold: `dim_eventos.csv`, `dim_ospas.csv`, `dim_actores.csv`, `fact_asistencias.csv`, `quarantine_registros.csv`; aplica decisiones `SEPARAR`, `CUARENTENA/DESCARTAR/RECHAZAR`, `DESCARTAR/NO_ES_OSPA`. | La publicación Gold valida y congela esos cinco artefactos + manifiesto. |
| `pipeline_integrado_avisa.py:1273-1299` | Salidas HITL: `validacion_eventos.csv`, `validacion_actores_ambiguos.csv`, `validacion_ospas.csv`, `quarantine_inicial.csv`. | Nombres canónicos de artefactos y de los recursos HITL. |
| `pipeline_integrado_avisa.py:3688-3695` | `parse_dec` acepta `decision_humana` como JSON (`recomendacion`, `columnas_resueltas`, `estados_por_campo`, `confianza_promedio`); en otras rutas se usa texto en mayúsculas (`SEPARAR`, etc.). | El parche HITL acepta **decisión escalar o estructurada**; el JSON Schema cubre ambas formas. |
| `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql:1839-1855` | `staging.lote` (`estado` ∈ `recibido`, `validado`, `con_errores`, `promovido`, `rechazado`; `validacion jsonb`; `aprobado_por`) y `staging.registro` (`payload jsonb`, `errores jsonb`); `staging.promover`. | El ETL puede seguir usando `staging.*`; el control plane no duplica esa responsabilidad, solo orquesta y audita. |
| `migration/11_d3_escrituras.sql:15-31` | `audit.cambios` genérica: `tabla`, `registro_id`, `accion`, `usuario_id`, `rol_codigo`, `datos_antes`, `datos_despues`, `created_at`; sin PII descifrada. | Toda edición HITL y publicación Gold se audita en la misma transacción. |
| `migration/88_auditoria_descargas_2026_11_28.sql:34-50` | `audit.descargas`: entidad, formato, filtros, filas, IP, user agent; RLS y sin UPDATE/DELETE. | La descarga de artefactos y manifiestos Gold registra una fila en `audit.descargas`. |
| `lib/db/http.ts:68-106` | Paginación legacy: `pagina/page/tamano/pageSize`, por defecto 25, máximo 100; respuesta `items/total/page/pageSize` + alias `pagina/tamanoPagina`. | El nuevo sobre es compatible; no se rompe `angular/src/app/core/http/coleccion.ts`. |
| `lib/db/errors.ts:20-91` | Errores legacy `{detail, code}`; traducciones PostgreSQL `42501→403`, `22023→422`, `P0002→404`, `22P02/23514→422`, `23502→422`, `23505/23503→409`, `42883/42P01/28P01/28000→503`. | `ProblemDetails` incluye `detail` y `code` con la misma semántica; el adaptador `angular/src/app/core/http/errores.ts` sigue leyendo ambos. |
| `angular/src/app/core/http/coleccion.ts` | Normaliza `items/elementos`, `page/pagina`, `pageSize/tamanoPagina`, `generatedAt/generadoEn`; envía las cuatro claves de paginación. | El contrato nuevo emite inglés + alias español y acepta ambas grafías. |
| `angular/src/app/core/http/errores.ts:25-53` | `aErrorApi` lee `detail`, `code` o `mensaje`; 401 = sesión inexistente. | `ProblemDetails` debe conservar `detail` y `code`; 401 no se convierte en 500. |

### 1.4 · Propuesta de persistencia de control (nueva, requiere migración)

Estas tablas **no existen** en el repo; se proponen en un esquema `control` para no mezclar con `core`, `staging`, `kag` ni `audit`. La migración debe ser aditiva, idempotente y con RLS (`avisa_api` solo ve lo que su rol permite).

```sql
create schema if not exists control;

create table if not exists control.job (
    id uuid primary key default gen_random_uuid(),
    tipo text not null check (tipo in ('ocr', 'etl', 'gold_build', 'gold_publish')),
    estado text not null default 'queued'
        check (estado in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
    prioridad text not null default 'normal' check (prioridad in ('baja', 'normal', 'alta')),
    solicitado_por uuid not null,
    idempotency_key text,
    input jsonb not null default '{}'::jsonb,
    parametros jsonb not null default '{}'::jsonb,
    progreso jsonb not null default '{}'::jsonb,
    error jsonb,
    reintento_de uuid references control.job(id),
    creado_en timestamptz not null default now(),
    iniciado_en timestamptz,
    terminado_en timestamptz,
    unique (solicitado_por, idempotency_key)
);

create table if not exists control.job_event (
    seq bigint generated always as identity,
    job_id uuid not null references control.job(id) on delete cascade,
    event_id uuid not null default gen_random_uuid(),
    tipo text not null,
    payload jsonb not null default '{}'::jsonb,
    ocurrido_en timestamptz not null default now(),
    primary key (job_id, seq),
    unique (event_id)
);

create table if not exists control.artifact (
    id uuid primary key default gen_random_uuid(),
    job_id uuid references control.job(id) on delete set null,
    clase text not null
        check (clase in ('input', 'csv', 'audit_json', 'events_jsonl', 'results_jsonl', 'summary_json', 'gold_csv', 'manifest', 'quarantine')),
    nombre text not null,
    bucket text not null,
    object_key text not null,
    mime text not null,
    bytes bigint not null check (bytes >= 0),
    sha256 char(64) not null,
    estado text not null default 'uploaded'
        check (estado in ('uploaded', 'scanning', 'clean', 'quarantined', 'rejected')),
    creado_por uuid not null,
    creado_en timestamptz not null default now(),
    unique (bucket, object_key)
);

create table if not exists control.hitl_item (
    id uuid primary key default gen_random_uuid(),
    job_id uuid not null references control.job(id) on delete cascade,
    clase text not null check (clase in ('row', 'event', 'actor', 'ospa')),
    natural_key text not null,
    payload jsonb not null default '{}'::jsonb,
    estado text not null default 'pendiente'
        check (estado in ('pendiente', 'revisado', 'cuarentena', 'descartado')),
    prioridad text,
    row_version bigint not null default 1,
    bloqueado_por uuid,
    bloqueado_hasta timestamptz,
    actualizado_por uuid,
    actualizado_en timestamptz not null default now(),
    unique (job_id, clase, natural_key)
);

create table if not exists control.hitl_change (
    id uuid primary key default gen_random_uuid(),
    item_id uuid not null references control.hitl_item(id) on delete cascade,
    job_id uuid not null references control.job(id) on delete cascade,
    usuario_id uuid not null,
    rol_codigo text not null,
    motivo text,
    cambios jsonb not null default '{}'::jsonb,
    antes jsonb,
    despues jsonb,
    ocurrido_en timestamptz not null default now()
);

create table if not exists control.gold_build (
    id uuid primary key default gen_random_uuid(),
    hitl_job_id uuid not null references control.job(id),
    job_id uuid not null references control.job(id),
    version text not null,
    estado text not null default 'queued'
        check (estado in ('queued', 'running', 'succeeded', 'failed')),
    manifiesto jsonb,
    creado_por uuid not null,
    creado_en timestamptz not null default now()
);

create table if not exists control.gold_release (
    id uuid primary key default gen_random_uuid(),
    build_id uuid not null references control.gold_build(id),
    version text not null,
    estado text not null default 'borrador'
        check (estado in ('borrador', 'aprobado', 'publicando', 'publicado', 'rechazado')),
    notas text,
    manifiesto_sha256 char(64),
    creado_por uuid not null,
    creado_en timestamptz not null default now(),
    publicado_en timestamptz
);

create table if not exists control.gold_release_approval (
    release_id uuid not null references control.gold_release(id) on delete cascade,
    usuario_id uuid not null,
    decision text not null check (decision in ('aprobar', 'rechazar')),
    motivo text,
    creado_en timestamptz not null default now(),
    primary key (release_id, usuario_id)
);

create table if not exists control.idempotency (
    scope text not null,
    idempotency_key text not null,
    request_hash char(64) not null,
    estado text not null check (estado in ('en_curso', 'completado')),
    response_status integer,
    response_headers jsonb,
    response_body jsonb,
    expira_en timestamptz not null,
    primary key (scope, idempotency_key)
);
```

**Reglas de integración con el esquema existente:**

- Las decisiones HITL se guardan en `control.hitl_item.payload` (el objeto de la fila de validación) y se auditan en `control.hitl_change` + `audit.cambios` (misma transacción).
- Los lotes ETL siguen en `staging.lote` / `staging.registro`; el control plane solo referencia su `id` y `hash_archivo`, y no reimplementa `staging.promover`.
- Las descargas de artefactos y manifiestos registran `audit.descargas`; las escrituras de Gold registran `audit.cambios` con `tabla='control.gold_release'` y `datos_antes`/`datos_despues` redactados.
- No se almacenan DNI, celular ni correo en claro en `control.hitl_change`, `audit.cambios`, logs ni payloads de SignalR. Los campos sensibles se enmascaran o se referencian por `core.actor_datos_personales`; el acceso a PII usa el patrón existente de `audit.datos_personales_acceso` y motivo obligatorio (`app/api/v1/actors/[uid]/pii/route.ts`).

### 1.5 · Propiedad de rutas y convivencia con la API legacy

| Prefijo | Propietario | Notas |
|---|---|---|
| `/api/v1/jobs`, `/api/v1/artifacts`, `/api/v1/hitl`, `/api/v1/gold`, `/api/v1/audit` | **Control plane .NET** | No existen hoy como `route.ts` en `app/api/v1`; el proxy inverso los envía al .NET. |
| `/hubs/jobs` | **Control plane .NET** | SignalR; CORS y JWT propios. |
| `/health/live`, `/health/ready` | **Control plane .NET** | HealthChecks; fuera de `/api/v1`. |
| Resto de `/api/v1/*` (cases, alerts, actors, documents, etl, export, etc.) | **Next.js legacy** | Sin cambios en este entregable. |
| `/api/auth/*`, `/api/v1/session` | **Next.js legacy** | La sesión legacy no se reutiliza cross-origin; ver §7.2. |

Si el servidor Angular externo usa un proxy propio, el proxy debe reenviar `Authorization`, `If-Match`, `Idempotency-Key`, `X-Request-Id` y `Last-Event-ID`, y no debe cachear respuestas de `/api/v1/jobs`, `/api/v1/hitl` ni `/api/v1/gold`.

---

## 2 · Catálogo de endpoints REST

### 2.1 · Convenciones generales

- **Base:** `https://<control-plane-host>/api/v1`. **Hub:** `wss://<control-plane-host>/hubs/jobs`.
- **Formato:** JSON UTF-8; fechas ISO 8601 UTC (`2026-12-28T15:04:05Z`); fechas de negocio `YYYY-MM-DD`; UUID v4 en IDs.
- **Autenticación:** `Authorization: Bearer <JWT>`. Los roles son los del vocabulario existente (`sectorista`, `direccion_oaipcs`, `administrador`, `alta_direccion`, `analista_cualitativo`, `consulta_lectura`) más el rol técnico interno `servicio_procesamiento` para el worker (no expuesto a la SPA). La autorización se impone en la API **y** en RLS; un registro fuera de alcance responde `404`, no `403` (mismo criterio que `docs/07_frontend/angular/CONTRATO_API_SPA.md` §3.6).
- **Paginación:** `pagina`/`page` y `tamano`/`pageSize` (1–100, por defecto 25). Respuesta:
  ```json
  {
    "items": [],
    "total": 0,
    "page": 1,
    "pageSize": 25,
    "pagina": 1,
    "tamanoPagina": 25,
    "generatedAt": "2026-12-28T15:04:05Z"
  }
  ```
- **Filtros y orden:** solo claves whitelisted; valor desconocido → `422 FILTRO_INVALIDO`; rango invertido → `400 INVALID_DATE_RANGE`; booleanos tolerantes `true/1/si/sí/on` (mismo criterio de `lib/db/http.ts:31-40`); `sort` con valores documentados por recurso.
- **Idempotencia:** `Idempotency-Key` obligatorio en `POST` de creación/efecto y en `PATCH` bulk; opcional en el resto. Ver §6.5.
- **Concurrencia:** `ETag` fuerte en recursos editables; `If-Match` obligatorio en `PATCH`; `If-None-Match` en `GET` devuelve `304`.
- **Errores:** `application/problem+json`; ver §6.1. Todas las respuestas exitosas llevan `X-Request-Id`; los errores llevan `traceId`.

### 2.2 · Jobs

| Método | Path | Auth | Request | Response | Códigos |
|---|---|---|---|---|---|
| `POST` | `/api/v1/jobs` | `sectorista`, `analista_cualitativo`, `direccion_oaipcs`, `administrador`; `Idempotency-Key` obligatorio | `{tipo, input:{artifactId}, parametros?, prioridad?}` | `202` Job (`estado:"queued"`) + `Location` | `202`, `400 INVALID_BODY`, `401`, `403`, `404 ARTIFACT_NOT_FOUND`, `409 IDEMPOTENCY_CONFLICT`, `413`, `415`, `422 INVALID_INPUT`, `429` |
| `GET` | `/api/v1/jobs` | cualquier rol autenticado con lectura; RLS por alcance | query: `estado`, `tipo`, `creadoPor`, `desde`, `hasta`, `q`, `pagina/page`, `tamano/pageSize`, `sort` (`recent`, `estado`, `prioridad`) | `200` sobre paginado de `Job` | `200`, `400 INVALID_DATE_RANGE`, `401`, `403`, `422 FILTRO_INVALIDO`, `429` |
| `GET` | `/api/v1/jobs/{jobId}` | lectura del job | — | `200` Job + `ETag`; `304` con `If-None-Match` | `200`, `304`, `401`, `403`, `404 NOT_FOUND`, `429` |
| `POST` | `/api/v1/jobs/{jobId}/cancel` | creador o `direccion_oaipcs`/`administrador`; `Idempotency-Key` recomendado | `{motivo?}` | `202` Job (`estado:"cancelled"` o `"cancelando"`) | `202`, `400`, `401`, `403`, `404`, `409 JOB_NOT_CANCELLABLE`, `429` |
| `POST` | `/api/v1/jobs/{jobId}/retry` | creador o `direccion_oaipcs`/`administrador`; `Idempotency-Key` obligatorio | `{parametros?}` | `202` Job hijo (`reintentoDe`), `Location` | `202`, `400`, `401`, `403`, `404`, `409 JOB_NOT_RETRYABLE`, `429` |
| `GET` | `/api/v1/jobs/{jobId}/result` | lectura del job | — | `200` `{jobId, estado, resumen, artefactos:[...]}` si `succeeded`; `202` + `Retry-After` si `queued/running`; `409` si `failed/cancelled` | `200`, `202`, `401`, `403`, `404`, `409 JOB_NOT_FINISHED`, `429` |
| `GET` | `/api/v1/jobs/{jobId}/events` | lectura del job | query: `afterSeq` (default 0), `limit` (1–1000, default 200), `tipo` (repetible) | `200` `{items:[JobEvent], nextSeq, hasMore}` | `200`, `400`, `401`, `403`, `404`, `422 FILTRO_INVALIDO`, `429` |
| `GET` | `/api/v1/jobs/{jobId}/artifacts` | lectura del job | query: `clase` | `200` `{items:[Artifact]}` | `200`, `401`, `403`, `404`, `429` |
| `POST` | `/api/v1/jobs/{jobId}/stream-ticket` | lectura del job | `{ttlSegundos?}` (30–300) | `201` `{ticket, expiresAt}` para SSE/EventSource | `201`, `401`, `403`, `404`, `422`, `429` |

**Ejemplo de creación de job (`POST /api/v1/jobs`):**

```json
{
  "tipo": "ocr",
  "input": { "artifactId": "0f0d5a5e-6f6a-4c2c-9a5b-3f7f0f9a8b11" },
  "parametros": {
    "perfil": "asistencia_oaipcs",
    "idioma": "es-PE",
    "ejecutar_hitl": true
  },
  "prioridad": "normal"
}
```

```json
{
  "id": "5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
  "tipo": "ocr",
  "estado": "queued",
  "prioridad": "normal",
  "solicitadoPor": "4b0e2c1a-7f5d-4a11-9a2e-1c3d5e7f9a01",
  "progreso": {
    "fase": "queued",
    "porcentaje": 0,
    "paginasProcesadas": 0,
    "paginasTotales": null,
    "filasProcesadas": 0,
    "filasTotales": null
  },
  "reintentoDe": null,
  "creadoEn": "2026-12-28T15:04:05Z",
  "iniciadoEn": null,
  "terminadoEn": null,
  "error": null,
  "links": {
    "self": "/api/v1/jobs/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
    "events": "/api/v1/jobs/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99/events",
    "artifacts": "/api/v1/jobs/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99/artifacts",
    "streamTicket": "/api/v1/jobs/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99/stream-ticket"
  }
}
```

**Máquina de estados del job:**

```mermaid
stateDiagram-v2
    [*] --> queued: POST /jobs
    queued --> running: worker reclama
    queued --> cancelled: POST /cancel
    running --> succeeded: run_end SUCCESS
    running --> failed: run_end FAILED / NO_ROWS
    running --> cancelled: cancelación cooperativa
    failed --> queued: POST /retry (job hijo)
    cancelled --> queued: POST /retry (job hijo)
    succeeded --> [*]
    failed --> [*]
    cancelled --> [*]
```

> `NO_ROWS` se modela como `failed` con `error.code = "NO_ROWS"` (el pipeline lo documenta como no exitoso en `scripts/ocr/src/runlog.py:12-14`), nunca como `succeeded`.

### 2.3 · Artefactos y subidas

| Método | Path | Auth | Request | Response | Códigos |
|---|---|---|---|---|---|
| `POST` | `/api/v1/artifacts` | roles de escritura; `Idempotency-Key` opcional | `multipart/form-data`: `file` (≤ 25 MiB), `clase` (`input`), `sha256?` | `201` Artifact + `ETag`; `Location` | `201`, `400`, `401`, `403`, `413 PAYLOAD_TOO_LARGE`, `415 UNSUPPORTED_MEDIA_TYPE`, `422 MIME_INVALID` / `CHECKSUM_MISMATCH`, `429` |
| `POST` | `/api/v1/artifacts/uploads` | roles de escritura; `Idempotency-Key` opcional | `{nombre, mime, tamanoBytes, sha256, clase:"input", jobId?}` | `201` `{uploadId, artifactId?, modo:"single" o "multipart", url?, partUrls?, partSize?, expiresAt, requiredHeaders}` | `201`, `400`, `401`, `403`, `413`, `415`, `422`, `429` |
| `POST` | `/api/v1/artifacts/uploads/{uploadId}/complete` | mismo usuario que creó la sesión | `{parts:[{partNumber, etag}], sha256}` | `200` Artifact (`estado:"uploaded"` o `"scanning"`) | `200`, `400`, `401`, `403`, `404`, `409 UPLOAD_INCOMPLETE`, `412 CHECKSUM_MISMATCH`, `422`, `429` |
| `DELETE` | `/api/v1/artifacts/uploads/{uploadId}` | mismo usuario | — | `204` | `204`, `401`, `403`, `404`, `409` |
| `GET` | `/api/v1/artifacts/uploads/{uploadId}` | mismo usuario | — | `200` `{uploadId, estado, partesCompletadas, partesTotales, expiresAt}` | `200`, `401`, `403`, `404` |
| `GET` | `/api/v1/artifacts/{artifactId}` | lectura del job/artefacto | — | `200` Artifact + `ETag`; `304` | `200`, `304`, `401`, `403`, `404`, `429` |
| `POST` | `/api/v1/artifacts/{artifactId}/download-url` | lectura del job/artefacto | `{ttlSegundos?}` (60–900, default 300) | `200` `{url, expiresAt, headers}` | `200`, `401`, `403`, `404`, `429` |
| `GET` | `/api/v1/artifacts/{artifactId}/manifest` | lectura | — | `200` manifiesto JSON (nombre, bytes, sha256, clase, jobId, creadoEn) | `200`, `401`, `403`, `404` |

**Sesión de subida presigned (ejemplo):**

```json
{
  "nombre": "lista_asistencia_2026-12-20.pdf",
  "mime": "application/pdf",
  "tamanoBytes": 48234496,
  "sha256": "9f2c1d4e6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f0a2b4c6d8e0f1a3b5c7d",
  "clase": "input"
}
```

```json
{
  "uploadId": "b1e2d3c4-5f6a-4789-9abc-def012345678",
  "modo": "multipart",
  "partSize": 8388608,
  "partUrls": [
    {
      "partNumber": 1,
      "url": "https://minio.avisa.local/avisa-control/uploads/.../part-1?X-Amz-Algorithm=...",
      "headers": { "Content-Type": "application/pdf" }
    }
  ],
  "expiresAt": "2026-12-28T15:19:05Z",
  "requiredHeaders": {
    "Content-Type": "application/pdf",
    "x-amz-checksum-sha256": "9f2c1d4e6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f0a2b4c6d8e0f1a3b5c7d"
  }
}
```

### 2.4 · HITL: filas, eventos, actores y OSPA

Todas las rutas HITL requieren `jobId` de un job OCR/ETL en estado `hitl_pending` o posterior, y respetan el alcance del usuario. Los campos editables salen de los contratos reales:

- **Filas:** las 28 claves de `CSV_FIELDS` (`scripts/ocr/src/pipeline.py:84-91`). Son de solo lectura: `row_id`, `page`, `event_id`, `fecha_evento`, `lugar_evento`, `tema_evento`, `dni_status`, `estado_confianza`, `dni_score`, `name_score`, `posibles_duplicados`, `advertencias`. Son editables: `numero_fila`, `apellido_paterno`, `apellido_materno`, `nombres`, `texto_crudo`, `dni_final`, `tipo_doc`, `cargo`, `organizacion_ospa`, `institucion`, `ubicacion`, `correo`, `celular_final`, `tiene_firma`, `dni_copiado_a_celular`, `observacion_visual`.
- **Eventos:** columnas de `validacion_eventos.csv` (`evento_canonico_propuesto`, `event_ids_origen`, `paginas`, `n_filas`, `n_firmas`, `n_dni_ok`, `fechas_detectadas`, `fecha_propuesta`, `lugares_detectados`, `lugar_propuesto`, `temas_detectados`, `tema_propuesto`, `alerta`, `decision_humana`, `local_codigo`, `local_nombre`, `local_confianza`, `local_metodo`, `local_recomendacion`). Decisiones: `MANTENER`, `SEPARAR`, `DESCARTAR`, `REVISAR` o JSON estructurado (`recomendacion`, `columnas_resueltas`, `estados_por_campo`, `confianza_promedio`).
- **Actores:** columnas de `validacion_actores_ambiguos.csv` / `validacion_actores_campeon_resuelto.csv` (`actor_key`/`actor_id_propuesto`, `dni_propuesto`, `ap_propuesto`, `am_propuesto`, `nom_propuesto`, `n_filas`, `row_ids`, `variantes_nombre_unificadas`, `texto_crudo_muestra`, `decision_humana`). Decisiones: `MANTENER`, `CUARENTENA`, `DESCARTAR`, `RECHAZAR`.
- **OSPA:** columnas de `validacion_ospas.csv` / `validacion_ospas_campeon_resuelto.csv` (`ospa_id_propuesto`, `nivel_propuesto`, `sigla_propuesta`, `nombre_canonico_propuesto`, `n_variantes`, `n_filas`, `ubigeo_reniec_inferido`, `variantes_unificadas`, `decision_humana`). Decisiones: `MANTENER`, `DESCARTAR`, `NO_ES_OSPA`.

| Método | Path | Auth | Request | Response | Códigos |
|---|---|---|---|---|---|
| `GET` | `/api/v1/hitl/{jobId}/summary` | lectura del job | — | `200` `{jobId, totales:{filas, eventos, actores, ospas}, porEstadoConfianza, porDecision, pendientesCriticos}` | `200`, `401`, `403`, `404` |
| `GET` | `/api/v1/hitl/{jobId}/rows` | lectura | query: `estado_confianza`, `dni_status`, `event_id`, `page`, `q`, `tiene_firma`, `posibles_duplicados`, `sort` (`row_id`, `page`, `estado_confianza`, `dni_score`, `name_score`), paginación | `200` sobre paginado de `Row` | `200`, `401`, `403`, `404`, `422 FILTRO_INVALIDO` |
| `GET` | `/api/v1/hitl/{jobId}/rows/{rowId}` | lectura | — | `200` Row + `ETag`; `304` | `200`, `304`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/hitl/{jobId}/rows/{rowId}` | `analista_cualitativo`, `direccion_oaipcs`, `administrador`; `If-Match` obligatorio; `Idempotency-Key` opcional | `{cambios:{...}, motivo?}` | `200` Row actualizada + nuevo `ETag` | `200`, `400 SIN_CAMBIOS`, `401`, `403`, `404`, `409 LOCKED`, `412 PRECONDITION_FAILED`, `422 INVALID_INPUT`, `428 PRECONDITION_REQUIRED`, `429` |
| `PATCH` | `/api/v1/hitl/{jobId}/rows/bulk` | roles de edición; `Idempotency-Key` obligatorio | `{modo:"parcial" o "atomico", motivo, items:[{rowId, etag, cambios}]}` (≤ 500 items, ≤ 2 MiB) | `200` `{resultados:[...], resumen:{aplicados, conflictos, rechazados}}`; `409` si `atomico` y hay conflicto | `200`, `400`, `401`, `403`, `404`, `409 BULK_CONFLICT`, `412`, `413`, `422`, `428`, `429` |
| `GET` | `/api/v1/hitl/{jobId}/events` | lectura | query: `decision`, `prioridad`, `requiere_revision`, `q`, `sort` (`prioridad`, `fecha`), paginación | `200` sobre paginado de `EventoHITL` | `200`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/hitl/{jobId}/events/{eventId}` | lectura | — | `200` EventoHITL + `ETag`; `304` | `200`, `304`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/hitl/{jobId}/events/{eventId}` | roles de edición; `If-Match` | `{cambios:{...}, motivo?}` | `200` EventoHITL + `ETag` | `200`, `400 SIN_CAMBIOS`, `401`, `403`, `404`, `409`, `412`, `422`, `428` |
| `PATCH` | `/api/v1/hitl/{jobId}/events/bulk` | roles de edición; `Idempotency-Key` | igual que `rows/bulk` | igual que `rows/bulk` | igual que `rows/bulk` |
| `GET` | `/api/v1/hitl/{jobId}/actors` | lectura | query: `prioridad`, `decision`, `dni_status_origen`, `q`, `sort` (`prioridad`, `n_filas`), paginación | `200` sobre paginado de `ActorHITL` | `200`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/hitl/{jobId}/actors/{actorId}` | lectura | — | `200` ActorHITL + `ETag`; `304` | `200`, `304`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/hitl/{jobId}/actors/{actorId}` | roles de edición; `If-Match` | `{cambios:{dni_propuesto?, ap_propuesto?, am_propuesto?, nom_propuesto?, decision_humana?}, motivo?}` | `200` ActorHITL + `ETag` | `200`, `400 SIN_CAMBIOS`, `401`, `403`, `404`, `409`, `412`, `422`, `428` |
| `PATCH` | `/api/v1/hitl/{jobId}/actors/bulk` | roles de edición; `Idempotency-Key` | igual que `rows/bulk` | igual que `rows/bulk` | igual que `rows/bulk` |
| `GET` | `/api/v1/hitl/{jobId}/ospas` | lectura | query: `prioridad`, `decision`, `nivel`, `q`, `sort` (`prioridad`, `n_filas`), paginación | `200` sobre paginado de `OspaHITL` | `200`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/hitl/{jobId}/ospas/{ospaId}` | lectura | — | `200` OspaHITL + `ETag`; `304` | `200`, `304`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/hitl/{jobId}/ospas/{ospaId}` | roles de edición; `If-Match` | `{cambios:{nombre_canonico_propuesto?, sigla_propuesta?, nivel_propuesto?, ubigeo_reniec_inferido?, decision_humana?}, motivo?}` | `200` OspaHITL + `ETag` | `200`, `400 SIN_CAMBIOS`, `401`, `403`, `404`, `409`, `412`, `422`, `428` |
| `PATCH` | `/api/v1/hitl/{jobId}/ospas/bulk` | roles de edición; `Idempotency-Key` | igual que `rows/bulk` | igual que `rows/bulk` | igual que `rows/bulk` |
| `POST` | `/api/v1/hitl/{jobId}/locks` | roles de edición | `{items:[{clase, id}], ttlSegundos?}` (60–900) | `201` `{locks:[{lockId, itemId, expiresAt}]}` | `201`, `401`, `403`, `404`, `409 LOCKED`, `423` |
| `DELETE` | `/api/v1/hitl/{jobId}/locks/{lockId}` | dueño del lock o `administrador` | — | `204` | `204`, `401`, `403`, `404` |
| `POST` | `/api/v1/hitl/{jobId}/complete` | `analista_cualitativo`, `direccion_oaipcs`, `administrador`; `Idempotency-Key` obligatorio | `{confirmar:true, motivo?}` | `202` `{hitlJobId, goldBuildId, estado:"queued"}` | `202`, `400`, `401`, `403`, `404`, `409 HITL_INCOMPLETO`, `422`, `429` |

> `POST /hitl/{jobId}/complete` valida que no queden `ALERTA_CRITICA` ni decisiones obligatorias sin resolver. Un `direccion_oaipcs`/`administrador` puede forzar con `forzar:true` y `motivo` obligatorio; el forzado queda auditado.

### 2.5 · Gold: builds, releases y publicación

| Método | Path | Auth | Request | Response | Códigos |
|---|---|---|---|---|---|
| `POST` | `/api/v1/gold/builds` | `analista_cualitativo`, `direccion_oaipcs`, `administrador`; `Idempotency-Key` obligatorio | `{hitlJobId, version?, notas?}` | `202` `{id, estado:"queued", hitlJobId}` + `Location` | `202`, `400`, `401`, `403`, `404`, `409 HITL_INCOMPLETO`, `422`, `429` |
| `GET` | `/api/v1/gold/builds` | lectura | query: `estado`, `hitlJobId`, paginación | `200` sobre paginado de `GoldBuild` | `200`, `401`, `403`, `422` |
| `GET` | `/api/v1/gold/builds/{buildId}` | lectura | — | `200` GoldBuild (`estado`, `manifiesto`, `artefactos`) | `200`, `401`, `403`, `404` |
| `GET` | `/api/v1/gold/builds/{buildId}/artifacts` | lectura | — | `200` `{items:[Artifact]}` con los cinco CSV Gold + manifiesto | `200`, `401`, `403`, `404` |
| `POST` | `/api/v1/gold/releases` | `direccion_oaipcs`, `administrador`; `Idempotency-Key` obligatorio | `{buildId, version, notas}` | `201` GoldRelease (`estado:"borrador"`) + `Location` | `201`, `400`, `401`, `403`, `404`, `409 RELEASE_DUPLICADA`, `422`, `429` |
| `GET` | `/api/v1/gold/releases` | lectura | query: `estado`, `version`, paginación | `200` sobre paginado de `GoldRelease` | `200`, `401`, `403`, `422` |
| `GET` | `/api/v1/gold/releases/{releaseId}` | lectura | — | `200` GoldRelease + `aprobaciones` + `ETag`; `304` | `200`, `304`, `401`, `403`, `404` |
| `GET` | `/api/v1/gold/releases/{releaseId}/manifest` | lectura | — | `200` manifiesto JSON con conteos y SHA-256 de cada CSV | `200`, `401`, `403`, `404` |
| `POST` | `/api/v1/gold/releases/{releaseId}/approve` | `direccion_oaipcs`, `administrador` | `{decision:"aprobar" o "rechazar", motivo?}` | `200` GoldRelease + `aprobaciones` | `200`, `400`, `401`, `403`, `404`, `409 YA_APROBADO_POR_USUARIO`, `412`, `422` |
| `POST` | `/api/v1/gold/releases/{releaseId}/publish` | `direccion_oaipcs`, `administrador`; `Idempotency-Key` obligatorio | `{motivo?}` | `202` `{releaseId, estado:"publicando"}` o `200` `{releaseId, estado:"publicado", publicadoEn, manifiestoSha256}` | `202/200`, `401`, `403`, `404`, `409 GOLD_SIN_DOS_APROBACIONES`, `412`, `422`, `429` |

**Gate de publicación:**

- Se exigen **dos aprobaciones de usuarios distintos** con rol `direccion_oaipcs` o `administrador`; el creador de la release no puede ser la única aprobación.
- La publicación materializa los CSV Gold y el manifiesto en el almacén y actualiza las tablas Gold destino dentro de una transacción; si falla, el estado queda `borrador`/`aprobado` y no se marca `publicado`.
- Cada aprobación y publicación escribe `audit.cambios` y `control.gold_release_approval`; la descarga del manifiesto escribe `audit.descargas`.

### 2.6 · Auditoría

| Método | Path | Auth | Request | Response | Códigos |
|---|---|---|---|---|---|
| `GET` | `/api/v1/audit/events` | `direccion_oaipcs`, `administrador` (`core.puede_auditar()`) | query: `jobId`, `entidad`, `entidadId`, `usuarioId`, `accion`, `desde`, `hasta`, `pagina/page`, `tamano/pageSize`, `sort` (`recent`) | `200` sobre paginado de `AuditEvent` | `200`, `400 INVALID_DATE_RANGE`, `401`, `403`, `422`, `429` |
| `GET` | `/api/v1/audit/events/{id}` | igual | — | `200` AuditEvent | `200`, `401`, `403`, `404` |
| `GET` | `/api/v1/audit/jobs/{jobId}` | lectura del job + auditoría | — | `200` `{job, eventos, cambios, descargas}` (timeline) | `200`, `401`, `403`, `404` |
| `GET` | `/api/v1/audit/downloads` | igual | query: `entidad`, `usuarioId`, `desde`, `hasta`, paginación | `200` sobre paginado de `DownloadAudit` (`audit.descargas`) | `200`, `401`, `403`, `422` |

**Reglas de auditoría:**

- La API no expone `POST/PATCH/DELETE` sobre auditoría: la bitácora es inmutable y solo la escriben los casos de uso en la misma transacción del cambio.
- `audit.cambios` no debe contener PII descifrada (`migration/11_d3_escrituras.sql:29-31`); para DNI/celular/correo se guarda hash o referencia y se registra el acceso en `audit.datos_personales_acceso` con motivo.
- Las descargas de artefactos, CSV Gold y manifiestos llaman a `registrarDescarga` equivalente y escriben `audit.descargas` (patrón de `lib/db/auditoria-descargas.ts` y migración 88).

---

## 3 · Subida de archivos

### 3.1 · Multipart directo vs presigned MinIO

| Criterio | Multipart directo (`POST /artifacts`) | Presigned MinIO/S3 (`POST /artifacts/uploads` + PUT + complete) |
|---|---|---|
| Tamaño práctico | ≤ 25 MiB (límite de cuerpo Kestrel/API) | Hasta cientos de MiB; multipart S3 con partes de 8 MiB |
| Carga en la API | Sí; consume memoria/disco del .NET | No; los bytes van directo del navegador al almacén |
| Progreso | `HttpClient`/XHR upload progress | Progreso por parte + reintento de partes fallidas |
| Reanudable | No | Sí (reintentar partes; `ListParts`/completar) |
| Seguridad | La API valida MIME/tamaño y escanea | La API valida metadatos y emite URL firmada de corta vida; el bucket sigue privado |
| Complejidad | Baja | Media (sesión, partes, ETag, checksum, CORS del bucket) |
| Uso recomendado | Imágenes pequeñas, pruebas, compatibilidad | PDFs escaneados y lotes grandes; flujo principal |

**Decisión:** presigned como camino principal para PDFs y lotes; multipart directo para ≤ 25 MiB y como fallback si el bucket no está disponible.

### 3.2 · Límites propuestos (configurables por entorno)

| Límite | Valor propuesto | Dónde se aplica |
|---|---|---|
| Tamaño máximo de entrada (presigned) | 500 MiB | `POST /artifacts/uploads` (`tamanoBytes`) y política de la URL firmada |
| Tamaño máximo multipart directo | 25 MiB | `RequestSizeLimit` / `MultipartBodyLengthLimit` |
| Tamaño de parte S3 | 8 MiB | `partSize` de la sesión; mínimo 5 MiB salvo última parte |
| Número máximo de partes | 10 000 | Límite S3 |
| Páginas máximas por PDF | 300 (configurable) | Validación de metadatos antes de encolar |
| Tamaño máximo de JSON | 1 MiB | `MaxRequestBodySize` y validación de Content-Length |
| Tamaño máximo de bulk HITL | 2 MiB / 500 items | `PATCH .../bulk` |
| TTL de URL de subida | 15 min | `expiresAt` de la sesión |
| TTL de URL de descarga | 5 min (máx. 15 min) | `POST /download-url` |
| Tiempo máximo de escaneo antivirus | 120 s | Estado `scanning`; timeout → `failed` con `ANTIVIRUS_TIMEOUT` |

### 3.3 · Validación MIME, tamaño y checksum

1. **Antes de firmar:** validar `mime` contra allowlist: `application/pdf`, `image/jpeg`, `image/png`, `image/tiff`, `image/webp`. Rechazar `application/octet-stream` salvo que el cliente declare un MIME permitido y la firma mágica lo confirme.
2. **En `complete`:** el servidor hace `HeadObject` y compara `Content-Length` con `tamanoBytes` y `x-amz-checksum-sha256` con `sha256`; si no coincide → `412 CHECKSUM_MISMATCH` y el objeto queda huérfano/marcado para limpieza.
3. **Después de completar:** leer los primeros bytes (firma mágica `%PDF-`, `FF D8 FF`, `89 50 4E 47`, `II*\0`/`MM\0*`, `RIFF....WEBP`) y confirmar que coincide con el MIME declarado. Si no → `422 MIME_INVALID`.
4. **Nombre y path:** se ignora el nombre original para la clave S3; se usa `uploads/{uploadId}/{part}` y luego `jobs/{jobId}/input/{artifactId}`. Se sanea cualquier `../` (el pipeline ya purga artefactos tipo path-traversal en `pipeline_integrado_avisa.py:5145-5147`).
5. **Deduplicación:** `sha256` único por bucket lógico; si ya existe un artefacto `clean` con el mismo hash y el mismo `clase`, se reutiliza y se responde `200`/`201` con el artefacto existente (idempotencia natural).

### 3.4 · Antivirus

- **Decisión:** escaneo obligatorio antes de que un artefacto `input` pueda asociarse a un job. Se implementa con un servicio ClamAV/ICAP o `clamd` en la red interna; **no está verificado como instalado en esta máquina** y debe añadirse al despliegue.
- Flujo: `uploaded → scanning → clean | quarantined | rejected`.
  - `clean`: el artefacto puede usarse en `POST /jobs`.
  - `quarantined`: se mueve a un bucket/prefijo `quarantine/` sin acceso público; `POST /jobs` con ese `artifactId` responde `422 MALWARE_DETECTED`.
  - Timeout/error del escáner: el artefacto queda `scanning`/`rejected` y el job no se encola; se registra `ANTIVIRUS_UNAVAILABLE` en auditoría y logs.
- El escaneo no bloquea la respuesta de `complete` (devuelve `202`/`200` con `estado:"scanning"`); el cliente consulta `GET /artifacts/{id}` o recibe el evento `artifact.clean`/`artifact.rejected` por SignalR.

### 3.5 · Progreso de subida

- **Cliente Angular:** usar `HttpClient` con `reportProgress: true` y `observe: "events"` para `HttpEventType.UploadProgress`; para presigned, subir cada parte con `PUT` y reportar `(partesCompletadas * partSize + bytesParte) / tamanoTotal`.
- **Servidor:** `POST /artifacts/uploads` devuelve `uploadId`; el cliente puede consultar `GET /api/v1/artifacts/uploads/{uploadId}` (propuesta de soporte, no listada en §2.3) o recibir `upload.progress` por SignalR si se suscribe al `uploadId`. Para no ampliar el contrato mínimo, el progreso de subida es **client-side** hasta `complete`; el progreso de procesamiento es server-side (§4).
- **Reintentos:** cada parte es idempotente por `partNumber`; si una parte falla, se reintenta con backoff y se reutiliza la misma URL si no expiró; si expiró, se solicita una nueva sesión o se renueva.

### 3.6 · CORS del bucket MinIO

El bucket debe permitir `PUT`/`GET` desde el origen exacto del Angular externo, con `AllowedHeaders: ["Content-Type","x-amz-checksum-sha256"]`, `ExposeHeaders: ["ETag","x-amz-checksum-sha256"]`, `MaxAgeSeconds: 600` y sin `AllowedOrigins: ["*"]`. Las URLs firmadas no deben incluir credenciales del almacén.

---

## 4 · Progreso en tiempo real

### 4.1 · Comparativa para un servidor Angular externo

| Criterio | SignalR (WebSocket + fallback) | SSE | Webhook | Polling |
|---|---|---|---|---|
| Dirección | Bidireccional (cliente puede suscribirse/cancelar) | Servidor → cliente | Servidor → servidor | Cliente → servidor |
| Autenticación | JWT en `negotiate` y `access_token` para WebSocket; CORS | `Authorization` con `fetch` stream o ticket corto; `EventSource` nativo no admite cabecera | HMAC-SHA256 sobre cuerpo + timestamp; secreto compartido | JWT en cada petición |
| Cliente Angular | `@microsoft/signalr` (no instalado hoy; añadir) | `fetch` + `ReadableStream` o `EventSource` con ticket | Requiere backend del servidor Angular | `HttpClient` |
| Proxy/firewall | WebSocket puede bloquearse; fallback SSE/LongPolling integrado | HTTP/1.1 o HTTP/2; algunos proxies bufferean | HTTP saliente; requiere URL pública del receptor | HTTP normal |
| Reconexión | `withAutomaticReconnect` + re-suscripción con `afterSeq` | `Last-Event-ID` + reintento manual | Reintentos con backoff y firma | Backoff exponencial |
| Orden | Garantizado por `seq` persistido + grupo por job | Garantizado por `seq` y orden de escritura SSE | Orden por `seq` en payload; entrega puede reordenar | Orden por `seq` en la respuesta |
| Fan-out | Grupos `job:{id}`; escala con backplane si hay varias instancias | Una conexión por cliente/job; más coste con muchos clientes | Un webhook por suscriptor; fácil de escalar | Coste proporcional a clientes × frecuencia |
| Complejidad | Media | Baja | Media (reintentos, firma, dead letter) | Muy baja |
| Uso ideal | UI interactiva, HITL, cancelación | Fallback cuando WebSocket está bloqueado | Integración servidor-a-servidor (Angular server/backend) | Último recurso, entornos restringidos |

**Recomendación:**

1. **SignalR** como canal principal para la UI Angular (progreso de job, artefactos listos, cambios HITL, estado Gold).
2. **SSE** como fallback automático si la negociación WebSocket falla o el proxy lo bloquea; el cliente usa `fetch` con `Authorization` y `Last-Event-ID` (o `stream-ticket` de corta vida si necesita `EventSource`).
3. **Polling** con `GET /jobs/{id}/events?afterSeq=` como último recurso y para reconciliación tras reconexión.
4. **Webhooks HMAC** solo si el servidor Angular tiene backend propio que quiera recibir notificaciones sin mantener conexión; no sustituyen al canal de UI.

### 4.2 · Hub SignalR `/hubs/jobs`

**Autenticación:**

- El cliente obtiene el JWT del IdP y lo entrega en `accessTokenFactory`; SignalR lo envía en `negotiate` (header `Authorization`) y en la conexión WebSocket como `?access_token=` (limitación del navegador).
- En el servidor, `JwtBearerEvents.OnMessageReceived` lee `access_token` **solo** para `/hubs/jobs`; valida issuer, audience, firma, expiración y `clockSkew` (60 s). No se aceptan tokens en query para REST.
- `[Authorize]` en el hub; cada método (`SubscribeJob`, `UnsubscribeJob`) valida que el `jobId` pertenezca al alcance del usuario (misma consulta/RLS que `GET /jobs/{id}`). Un `jobId` ajeno responde error de hub, no datos.
- Grupos: `job:{jobId}`. Límite de 100 jobs suscritos por conexión; al cerrar sesión o expirar el token se cierra la conexión.

**Métodos del hub:**

| Dirección | Nombre | Payload | Semántica |
|---|---|---|---|
| Cliente → servidor | `SubscribeJob` | `{jobId, afterSeq}` | Idempotente; devuelve `JobSnapshot` con estado actual y `lastSeq`; el servidor puede reenviar eventos posteriores a `afterSeq` o indicar que el cliente use `GET /events`. |
| Cliente → servidor | `UnsubscribeJob` | `{jobId}` | Sale del grupo. |
| Servidor → cliente | `JobEvent` | `{jobId, seq, eventId, tipo, ocurridoEn, payload}` | Un evento normalizado; orden estricto por `seq`. |
| Servidor → cliente | `JobSnapshot` | `{jobId, estado, progreso, lastSeq}` | Estado completo para reconciliar tras reconexión. |
| Servidor → cliente | `JobCompleted` | `{jobId, estado, lastSeq, resultUrl}` | Atajo para `succeeded`/`failed`/`cancelled`; no sustituye el replay. |

**Reconexión y orden:**

- El servidor persiste primero el evento en `control.job_event` (misma transacción que el cambio de estado) y **después** lo publica en el hub. Si el broadcast falla, el evento sigue disponible en PostgreSQL.
- El cliente mantiene `lastSeq` por `jobId`. En `onreconnected` vuelve a `SubscribeJob` con `lastSeq`; si el servidor responde `hasGap:true`, el cliente llama a `GET /jobs/{jobId}/events?afterSeq=lastSeq&limit=1000` y aplica los eventos en orden antes de continuar.
- Deduplicación: `(jobId, seq)` y `eventId`; un evento con `seq <= lastSeq` se ignora. El cliente nunca genera `seq`.
- Entrega *at-least-once*: si hay duplicados, son inocuos; si hay hueco, se rellena por REST. No se promete *exactly-once* en el transporte.

**Normalización de eventos del pipeline:**

| Evento fuente (`events.jsonl`/`results.jsonl`) | Tipo API | Payload principal |
|---|---|---|
| `run_start` | `job.started` | `pdfSha256`, `pages` (si está disponible), `runId` |
| `stage_start` / `stage_end` | `job.stage.started` / `job.stage.finished` | `stage`, `ok`, `seconds`, `error?` |
| `page_rendered` | `job.page.rendered` | `page`, `shape` |
| `page_result` | `job.page.completed` | `page`, `status`, `rotation`, `usable`, `is_blank`, `event_id`, `rows_cut`, `rows_empty`, `rows_written` |
| `row_extracted` | `job.row.extracted` | `row_id`, `page`, `row_index`, `status`, `ms` |
| `header_result` | `job.header.completed` | `page`, `fecha_iso`, `lugar`, `tema` (sin PII) |
| `event_partition` | `job.event.partitioned` | `event_id`, `fecha_iso`, `lugar`, `tema`, `pages` |
| `data_contract_violation` | `job.warning` | `data_contract` |
| `error` | `job.error` | `where`, `error` (sin trazas con PII) |
| `run_end` | `job.succeeded` / `job.failed` | `status`, `rows_out`, `warnings`, `error?` |
| `results.jsonl` (cada fila) | `job.row.result` | `row_id`, `estado_confianza`, `dni_status`, `advertencias` (sin DNI/celular) |
| `summary.json` | `job.summary` | `trust_tiers`, `rows_out`, `duplicate` counts, `data_contract` |

**Progreso:**

- `progreso.fase`: `queued`, `scanning`, `extracting`, `validating`, `hitl_pending`, `gold_building`, `gold_publishing`, `succeeded`, `failed`, `cancelled`.
- `progreso.porcentaje`: derivado de `page_result` (`paginasProcesadas / paginasTotales`) cuando se conoce el total; si no, `null` y el cliente muestra fase + contador.
- `progreso.filasProcesadas` / `filasTotales`: de `results.jsonl`/`summary.json`; nunca se inventa un porcentaje si falta el total.

### 4.3 · SSE y polling de respaldo

- `GET /api/v1/jobs/{jobId}/events/stream` devuelve `text/event-stream` con:
  - `id: <seq>`, `event: job-event`, `data: {json}` por evento;
  - `event: heartbeat` cada 15 s;
  - `retry: 3000` sugerido;
  - `Last-Event-ID` aceptado para reanudar.
- Autenticación: `Authorization: Bearer` con `fetch` + `ReadableStream` (recomendado); si se usa `EventSource` nativo, se obtiene `POST /jobs/{jobId}/stream-ticket` (TTL 30–300 s) y se pasa `?ticket=`; el ticket es de un solo uso y solo autoriza ese job.
- Polling: `GET /api/v1/jobs/{jobId}/events?afterSeq=<lastSeq>&limit=200`; backoff exponencial con jitter (2 s → 4 s → 8 s → 30 s máx.); si el job termina, detener.
- El cliente debe preferir SignalR → SSE → polling; si SignalR se cae, abrir SSE; si SSE falla, polling. Al recuperar un canal, reconciliar con `afterSeq`.

---

## 5 · Edición HITL

### 5.1 · Concurrencia optimista

- Cada `control.hitl_item` tiene `row_version bigint` que se incrementa en cada `UPDATE` (trigger o `SET row_version = row_version + 1`). El `ETag` es fuerte: `"<row_version>"` (por ejemplo `"7"`).
- `GET` devuelve `ETag`; `PATCH` **exige** `If-Match`. Si falta → `428 PRECONDITION_REQUIRED`; si no coincide → `412 PRECONDITION_FAILED` con `current` y `etag` actuales en las extensiones de `ProblemDetails`.
- Alternativa sin migración: usar `xmin::text` de PostgreSQL como ETag; es válido para detección de cambios, pero se prefiere `row_version` porque no depende del wrap-around de transacciones ni de `VACUUM`. Si se usa `xmin`, documentar que un `VACUUM`/freeze puede cambiarlo sin cambio lógico.
- `If-Match: *` se rechaza para edición normal; solo un rol `administrador` con `forzar:true` y `motivo` puede omitir la comprobación, y queda auditado como `FORCE_UPDATE`.
- No hay bloqueo pesimista por defecto. Para sesiones de edición largas o lotes, se ofrecen leases (`POST /locks`, TTL 60–900 s) con `lockId`; el lock no reemplaza el `If-Match`: si el lock expira o el `ETag` cambia, el `PATCH` falla.

### 5.2 · Validación de parches

- **Estructura:** `cambios` solo admite campos editables de la clase (`row`, `event`, `actor`, `ospa`); campo desconocido o de solo lectura → `422 INVALID_INPUT` con `errors` por campo.
- **Reglas de dominio:**
  - DNI propuesto: `^\d{8}$` o `"NA"`/vacío según el contrato de la clase; no se inventan dígitos.
  - `decision_humana`: enum escalar por clase o JSON estructurado válido según `pipeline_integrado_avisa.py:3688-3695`; `SEPARAR` solo aplica a eventos con más de un `event_id`; `NO_ES_OSPA` solo a OSPA.
  - `fecha_propuesta`: `YYYY-MM-DD` o `"NA"`; no fechas fuera del rango permitido por la regla de negocio.
  - `motivo`: obligatorio para decisiones destructivas (`CUARENTENA`, `DESCARTAR`, `RECHAZAR`, `NO_ES_OSPA`, `SEPARAR`) y para `forzar`.
  - Campos calculados (`estado_confianza`, scores, `posibles_duplicados`, `advertencias`) no se editan por API; se recalculan en el siguiente build.
- **Motor:** `JsonSchema.Net 9.7.3` para validar el JSON de entrada y el `decision_humana` estructurado; **caveat OSMFEULA**: confirmar licencia; si no se acepta, usar validadores propios con `DataAnnotations`/reglas C#. La validación de dominio siempre se repite en C# aunque el JSON Schema pase.
- **Sin cambios:** si el parche no modifica ningún valor efectivo → `400 SIN_CAMBIOS` (código que la SPA ya compara en `docs/07_frontend/angular/CONTRATO_API_SPA.md` §3.5).

### 5.3 · Operaciones masivas

- `PATCH /api/v1/hitl/{jobId}/{rows|events|actors|ospas}/bulk` con `modo`:
  - `parcial` (por defecto): aplica los ítems válidos y devuelve `200` con `resultados` por ítem (`200`, `409`, `412`, `422`); los conflictos no bloquean el resto.
  - `atomico`: todo o nada; si un ítem falla, rollback y `409 BULK_CONFLICT` con `conflicts` en `ProblemDetails.extensions`.
- Límites: 500 ítems y 2 MiB por petición (coherente con `MAX_CUERPO_IMPORTAR = 2 * 1024 * 1024` en `app/api/v1/extraccion/importar/route.ts`); lotes mayores se parten en el cliente.
- Cada ítem lleva su propio `etag`; el `If-Match` global no sustituye el etag por ítem. La respuesta incluye el nuevo `etag` de los aplicados.
- `Idempotency-Key` obligatorio: repetir el mismo bulk devuelve el mismo resultado sin reaplicar.

### 5.4 · Auditoría de edición

En la misma transacción del `UPDATE`:

1. `control.hitl_change`: `item_id`, `job_id`, `usuario_id`, `rol_codigo`, `motivo`, `cambios` (solo campos modificados), `antes`/`despues` **redactados** (sin PII en claro).
2. `audit.cambios`: `tabla='control.hitl_item'`, `registro_id=item.id`, `accion='UPDATE'`, `usuario_id`, `rol_codigo`, `datos_antes`, `datos_despues` (redactados).
3. Si el cambio toca DNI/celular/correo, se registra el acceso en `audit.datos_personales_acceso` con `motivo` y se guarda solo hash/referencia; nunca el valor crudo.
4. La respuesta incluye `auditId` para trazabilidad en la UI.

### 5.5 · Bloqueos y conflictos

| Situación | Respuesta | Comportamiento del cliente |
|---|---|---|
| `PATCH` sin `If-Match` | `428 PRECONDITION_REQUIRED` | Reintentar con el `ETag` obtenido en `GET`. |
| `ETag` obsoleto | `412 PRECONDITION_FAILED` + `current` | Mostrar conflicto, recargar la fila y reintentar; no sobrescribir. |
| Otro usuario tiene lock vigente | `409 LOCKED` o `423` con `lock` | Mostrar quién edita y hasta cuándo; ofrecer solo lectura. |
| Lock expirado | Se ignora; `If-Match` sigue mandando | Reintentar o adquirir lock de nuevo. |
| Conflicto en bulk atómico | `409 BULK_CONFLICT` | Mostrar lista de conflictos; nada se aplicó. |
| Conflicto en bulk parcial | `200` con ítems `412`/`409` | Aplicar los exitosos; revisar conflictos. |
| Recurso fuera de alcance | `404 NOT_FOUND` | No revelar existencia (misma regla que RLS legacy). |

---

## 6 · Errores, paginación, filtros, versionado e idempotencia

### 6.1 · Modelo de errores (`ProblemDetails`)

Respuesta `application/problem+json`:

```json
{
  "type": "https://avisa.produce.gob.pe/problems/precondition-failed",
  "title": "El recurso fue modificado por otro usuario",
  "status": 412,
  "detail": "La fila fue actualizada por otro revisor. Recarga antes de guardar.",
  "instance": "/api/v1/hitl/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99/actors/A-001",
  "code": "PRECONDITION_FAILED",
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
  "etag": "\"8\"",
  "current": {
    "id": "A-001",
    "row_version": 8,
    "nom_propuesto": "MARIA ELENA"
  }
}
```

- `type`, `title`, `status`, `detail`, `instance` son RFC 9457; `code`, `traceId`, `errors`, `etag`, `current`, `conflicts` son extensiones.
- `detail` se escribe en español y es apto para mostrar al usuario; nunca incluye SQL, stack traces ni PII.
- `errors` (validación) es un diccionario campo → lista de mensajes, como `ValidationProblemDetails`.
- **Compatibilidad Angular:** `angular/src/app/core/http/errores.ts:25-53` lee `detail` y `code`; por eso ambos se conservan. El adaptador puede mapear `type`/`title` si falta `detail`, pero el contrato garantiza `detail` en todos los errores de negocio.
- **Traducción PostgreSQL:** se conserva la tabla de `lib/db/errors.ts:35-91`: `42501→403`, `22023→422`, `P0002→404`, `22P02/23514→422`, `23502→422`, `23505/23503→409`, `42883/42P01/28P01/28000→503`, `ECONNREFUSED/ENOTFOUND/57P01→503`.
- **Códigos nuevos del control plane:** `IDEMPOTENCY_CONFLICT`, `IDEMPOTENCY_IN_PROGRESS`, `PRECONDITION_REQUIRED`, `PRECONDITION_FAILED`, `JOB_NOT_CANCELLABLE`, `JOB_NOT_RETRYABLE`, `JOB_NOT_FINISHED`, `ARTIFACT_NOT_FOUND`, `MIME_INVALID`, `CHECKSUM_MISMATCH`, `MALWARE_DETECTED`, `ANTIVIRUS_UNAVAILABLE`, `HITL_INCOMPLETO`, `BULK_CONFLICT`, `LOCKED`, `GOLD_SIN_DOS_APROBACIONES`, `RELEASE_DUPLICADA`, `RATE_LIMITED`.

| HTTP | Uso |
|---|---|
| `400` | Cuerpo mal formado, `SIN_CAMBIOS`, rango de fechas invertido, falta motivo. |
| `401` | JWT ausente/inválido/expirado; no equivale a 500. |
| `403` | Rol sin permiso; alcance RLS fuera de ámbito usa `404`. |
| `404` | Recurso inexistente o fuera de alcance. |
| `409` | Conflicto de estado, idempotencia, lock, unicidad/FK, gate Gold. |
| `412` | `If-Match` no coincide o checksum inválido. |
| `413` | Cuerpo o archivo supera el límite. |
| `415` | `Content-Type` no soportado. |
| `422` | Validación de dominio, MIME, malware, filtro inválido. |
| `423` | Recurso bloqueado por lease. |
| `428` | Falta `If-Match` en edición. |
| `429` | Rate limit; incluir `Retry-After`. |
| `503` | Base/almacén/antivirus no disponible; `Retry-After` si aplica. |

### 6.2 · Paginación

- Listas offset: `pagina`/`page` (mín. 1), `tamano`/`pageSize` (1–100, default 25); si llegan ambas grafías gana la española (mismo criterio `lib/db/http.ts:68-96`). El sobre incluye `items`, `total`, `page`, `pageSize`, `pagina`, `tamanoPagina`, `generatedAt`.
- Eventos: paginación por cursor `afterSeq` + `limit` (máx. 1000); respuesta `{items, nextSeq, hasMore}`. No usar offset para eventos porque los eventos son append-only y el orden es por `seq`.
- `total` puede ser costoso en tablas grandes; se permite `totalEstimado` solo si el endpoint lo documenta; para `/jobs` y `/hitl` se exige `total` exacto con índices adecuados.
- Orden estable: siempre incluir un desempate por `id`/`seq` para evitar páginas duplicadas.

### 6.3 · Filtros y orden

| Recurso | Filtros | `sort` permitido |
|---|---|---|
| `/jobs` | `estado`, `tipo`, `creadoPor`, `desde`, `hasta`, `q` | `recent`, `estado`, `prioridad` |
| `/hitl/{jobId}/rows` | `estado_confianza`, `dni_status`, `event_id`, `page`, `q`, `tiene_firma`, `posibles_duplicados` | `row_id`, `page`, `estado_confianza`, `dni_score`, `name_score` |
| `/hitl/{jobId}/events` | `decision`, `prioridad`, `requiere_revision`, `q` | `prioridad`, `fecha` |
| `/hitl/{jobId}/actors` | `prioridad`, `decision`, `dni_status_origen`, `q` | `prioridad`, `n_filas` |
| `/hitl/{jobId}/ospas` | `prioridad`, `decision`, `nivel`, `q` | `prioridad`, `n_filas` |
| `/gold/builds` | `estado`, `hitlJobId` | `recent` |
| `/gold/releases` | `estado`, `version` | `recent` |
| `/audit/events` | `jobId`, `entidad`, `entidadId`, `usuarioId`, `accion`, `desde`, `hasta` | `recent` |
| `/audit/downloads` | `entidad`, `usuarioId`, `desde`, `hasta` | `recent` |

- Los valores de catálogo viajan como etiquetas exactas (con acentos y espacios), igual que en la API legacy (`docs/07_frontend/angular/CONTRATO_API_SPA.md` §3.4); no se normalizan en el cliente.
- Filtro desconocido o `sort` no permitido → `422 FILTRO_INVALIDO`; no se ignora en silencio.
- `q` busca en campos de texto permitidos; se escapa `%`/`_` en `LIKE` y se usa `ILIKE` con índices trigram si existen; no se permite SQL dinámico sin whitelist.

### 6.4 · Versionado

- Prefijo `/api/v1` en todas las rutas públicas; el hub `/hubs/jobs` no lleva versión de path, pero su contrato de mensajes se versiona en el payload (`schemaVersion: 1`).
- Cambios aditivos (nuevos campos opcionales, nuevos eventos, nuevos filtros) no rompen `v1`; cambios incompatibles crean `/api/v2`.
- Deprecación: cabeceras `Deprecation: true`, `Sunset: <fecha HTTP>`, `Link: <...>; rel="deprecation"` y aviso en OpenAPI; mínimo 2 versiones menores de convivencia.
- El contrato OpenAPI se publica en `/openapi/v1.json`; el cliente TypeScript generado se versiona con el contrato.

### 6.5 · Idempotency keys

- Cabecera `Idempotency-Key`: cadena de 8–128 caracteres (`[A-Za-z0-9._:-]+`); si falta en un endpoint que la exige → `400 IDEMPOTENCY_KEY_REQUIRED`.
- **Ámbito:** `(usuario_id, método, ruta_normalizada, idempotency_key)`. El cuerpo se hashea con SHA-256; no se incluyen tokens ni cabeceras sensibles en el hash.
- **Almacenamiento:** `control.idempotency`; retención 24 h (configurable); `expira_en` índice.
- **Comportamiento:**
  - Primera petición: se registra `en_curso`; si dos peticiones concurrentes usan la misma clave, la segunda recibe `409 IDEMPOTENCY_IN_PROGRESS` con `Retry-After: 1`.
  - Misma clave + mismo hash: se devuelve la respuesta almacenada (mismo status, `Location`, cuerpo) sin reejecutar efectos.
  - Misma clave + hash distinto: `409 IDEMPOTENCY_CONFLICT`.
  - Fallo transitorio antes de completar: se borra el registro `en_curso` para permitir reintento; si el efecto ya se confirmó, se conserva `completado`.
- **Obligatoria en:** `POST /jobs`, `POST /jobs/{id}/retry`, `POST /hitl/{job}/complete`, `PATCH .../bulk`, `POST /gold/builds`, `POST /gold/releases`, `POST /gold/releases/{id}/publish`. Recomendada en `cancel` y `approve`.

---

## 7 · Seguridad de borde

### 7.1 · CORS para Angular externo

- Orígenes permitidos por configuración, nunca `*`:
  ```json
  {
    "Cors": {
      "AllowedOrigins": [
        "https://angular.avisa.produce.gob.pe",
        "http://localhost:4200"
      ]
    }
  }
  ```
- Política:
  - `WithOrigins(...)` exactos; `WithMethods("GET","POST","PATCH","DELETE","OPTIONS")`;
  - `WithHeaders("Authorization","Content-Type","If-Match","If-None-Match","Idempotency-Key","X-Request-Id","X-Lock-Token","Last-Event-ID")`;
  - `WithExposedHeaders("ETag","Location","Retry-After","X-Request-Id","X-RateLimit-Limit","X-RateLimit-Remaining")`;
  - `SetPreflightMaxAge(TimeSpan.FromMinutes(10))`;
  - `AllowCredentials` **solo** si se usa cookie; con JWT Bearer se mantiene en `false`.
- Si el servidor Angular usa proxy propio (mismo origen para el navegador), el CORS del navegador no aplica, pero el proxy debe reenviar `Authorization` y los headers anteriores; el .NET sigue validando JWT.
- El hub SignalR necesita la misma política CORS y `AllowCredentials` si se usan cookies; con JWT Bearer, `Authorization` en negotiate y `access_token` en WebSocket.
- MinIO tiene su propia política CORS para presigned PUT/GET; no se comparte con la API.

### 7.2 · JWT/OIDC y transición desde la cookie legacy

- **Autoridad:** IdP OIDC institucional; `Authority`, `Audience`, `RequireHttpsMetadata=true`, `ValidateIssuer=true`, `ValidateAudience=true`, `ValidateLifetime=true`, `ClockSkew=60s`; algoritmos permitidos `RS256`/`ES256`; nunca `none` ni clave simétrica compartida con la SPA.
- **Claims:** `sub` → `usuario_id`; `roles`/`role` → roles de negocio; `regs` → regiones para alcance; `nom`, `cod`, `dn`, `area`, `cargo` equivalentes al payload legacy `{uid, rol, roles[], nom, cod, dn, area, cargo, regs[], exp}` (`lib/db/auth.ts:6-17`). Si el IdP no entrega `regs`, se resuelven desde `core.usuario_territorio` por `usuario_id`.
- **No confiar en el cliente:** el rol que llega en el JWT se contrasta con la base/RLS; el token no puede elevar permisos. Toda consulta se ejecuta en una transacción con `SET LOCAL app.user_id = @uid; SET LOCAL app.rol_codigo = @rol;` (mismo patrón de `lib/db/tenant.ts`).
- **Transición:** la API legacy sigue aceptando `avisa_session`; el control plane **no** acepta esa cookie cross-origin. Si durante la migración el mismo host sirve ambos, se puede habilitar un esquema de autenticación dual (`JwtBearer` + `LegacySession`) solo para peticiones del mismo origen y con `Origin`/`Referer` verificados; se elimina al cortar la API legacy.
- **Token en WebSocket:** `OnMessageReceived` lee `access_token` solo para `/hubs/jobs`; se registra el `jti`/`sub` en logs, nunca el token.
- **Expiración/renovación:** access token corto (15–60 min) y refresh token en el cliente OIDC; al `401` el interceptor de Angular limpia sesión y no reintenta en bucle (patrón `sesion.interceptor.ts`). En SignalR, al expirar el token se cierra la conexión y se reconecta con token nuevo.

### 7.3 · Rate limiting

ASP.NET Core 10 `AddRateLimiter` con políticas por endpoint; partición por `usuario_id` (claim `sub`) y, si no hay, por IP (`ForwardedHeaders` confiable). Límites propuestos:

| Política | Límite | Ventana | Aplica a |
|---|---|---|---|
| `global-ip` | 600 peticiones | 1 min | Todas las rutas, excepto health |
| `auth` | 20 intentos | 1 min | Login/negociación de token (si el control plane expone login; normalmente lo hace el IdP) |
| `jobs-create` | 10 | 1 min | `POST /jobs` |
| `uploads` | 20 | 1 min | `POST /artifacts`, `POST /artifacts/uploads` |
| `hitl-read` | 300 | 1 min | `GET /hitl/**` |
| `hitl-write` | 120 | 1 min | `PATCH /hitl/**` |
| `hitl-bulk` | 10 | 1 min | `PATCH /hitl/**/bulk` |
| `gold` | 10 | 1 min | `POST /gold/**` |
| `realtime-connect` | 5 conexiones | 1 min | `negotiate` / SSE / stream-ticket |
| `download-url` | 60 | 1 min | `POST /artifacts/{id}/download-url` |

- Respuesta `429` con `Retry-After` y `ProblemDetails` `code:"RATE_LIMITED"`; cabeceras `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
- Cola de espera limitada (p. ej. 100) y `QueueLimit` para no acumular; si se llena, `429`.
- Los límites son configurables y deben medirse; no se aplican a `/health/live` ni `/health/ready`.

### 7.4 · Límites de payload y robustez

- Kestrel: `MaxRequestBodySize` global 1 MiB para JSON; `MultipartBodyLengthLimit` 25 MiB para `POST /artifacts`; `RequestHeadersTimeout` y `KeepAliveTimeout` acotados; `MaxRequestHeaderCount`/`MaxRequestHeadersTotalSize` razonables.
- `FormOptions`: `MultipartBodyLengthLimit = 25 MiB`, `ValueLengthLimit` y `ValueCountLimit` acotados; rechazar formularios con demasiados campos.
- JSON: `MaxDepth = 32`, `PropertyNameCaseInsensitive = false` (contrato exacto), `UnmappedMemberHandling = Disallow` para evitar campos no declarados; `JsonSchema.Net` valida payloads complejos.
- `415` si `Content-Type` no es `application/json`, `application/merge-patch+json`, `multipart/form-data` o `text/event-stream` según el endpoint.
- Timeouts: `RequestTimeouts` (ASP.NET Core 10) con 30 s para REST normal, 120 s para `complete`/antivirus y sin timeout para SSE (heartbeat y cancelación por cliente).
- No se aceptan `Content-Encoding` no soportados; si se habilita compresión de respuesta, no aplicarla a SSE ni a binarios ya comprimidos.

### 7.5 · CSRF

- **Con JWT Bearer en `Authorization`:** no hay CSRF ambientado; no se necesita token CSRF. Aun así, se valida `Origin` en peticiones de navegador cuando el origen está presente y se rechaza un `Origin` no permitido.
- **Si se elige cookie cross-origin** (`SameSite=None; Secure; HttpOnly`): es obligatorio un token CSRF double-submit (`X-CSRF-Token` + cookie `csrf_token`), validación de `Origin`/`Referer` y rotación tras login. El hub SignalR con cookie debe exigir el mismo token en `negotiate`. **Recomendación:** evitar cookie cross-origin y usar Bearer.
- La cookie legacy `avisa_session` (`SameSite=Lax`) no se relaja a `None` para el control plane; si se necesita, se crea una cookie nueva con nombre distinto y política explícita.

### 7.6 · HMAC de webhooks

Si el servidor Angular tiene backend y se suscribe a eventos:

| Método | Path | Auth | Request | Response |
|---|---|---|---|---|
| `POST` | `/api/v1/webhooks` | `administrador` | `{url, eventos:[...], descripcion?}` | `201` `{id, secret, activo, creadoEn}`; `secret` se muestra una sola vez |
| `GET` | `/api/v1/webhooks` | `administrador` | — | `200` `{items}` (sin secreto) |
| `DELETE` | `/api/v1/webhooks/{id}` | `administrador` | — | `204` |
| `POST` | `/api/v1/webhooks/{id}/rotate-secret` | `administrador` | `{motivo}` | `200` `{secret, expiraAnteriorEn}` |

**Entrega:**

- `POST <url>` con `Content-Type: application/json`, TLS obligatorio, timeout 5 s.
- Cabeceras:
  - `X-Avisa-Event-Id: <uuid>`
  - `X-Avisa-Delivery-Id: <uuid>`
  - `X-Avisa-Timestamp: <epoch seconds>`
  - `X-Avisa-Signature: sha256=<hex>` donde `hex = HMAC-SHA256(secret, timestamp + "." + rawBody)`
- Verificación en el receptor: recalcular HMAC con el cuerpo **crudo**; comparar en tiempo constante; rechazar si `abs(now - timestamp) > 300 s`; deduplicar por `X-Avisa-Event-Id` (retención 24 h). Un `2xx` es acuse; cualquier otro se reintenta con backoff exponencial (1 min, 5 min, 30 min, 2 h, 12 h) y luego va a dead-letter.
- El payload del webhook no incluye PII; solo IDs, estado, conteos y `seq`. Si el receptor necesita el detalle, llama a la API con su propio JWT.
- Rotación: dos secretos activos durante la ventana de gracia; el receptor acepta cualquiera de los dos y luego se elimina el anterior.
- Prevención SSRF: solo HTTPS, destinos en allowlist de dominios institucionales, prohibir IPs privadas/loopback/link-local y resolver DNS antes de conectar; no seguir redirecciones.

### 7.7 · Controles adicionales

- TLS 1.2+ en el borde; HSTS; `X-Content-Type-Options: nosniff`; `Referrer-Policy`; CSP para cualquier página servida por el .NET (la SPA la sirve el servidor Angular).
- Secretos en variables de entorno/gestor de secretos; nunca en logs, OpenAPI ni respuestas. `APP_CRYPTO_KEY`, `APP_SESSION_SECRET` y credenciales de MinIO no se exponen a la SPA.
- Serilog con redacción de PII; OpenTelemetry con `traceId` propagado a `ProblemDetails`; no loguear tokens ni cuerpos completos de HITL.
- Bucket MinIO privado, sin listado público; URLs firmadas con TTL corto y `Content-Type` fijado; objetos en cuarentena separados.
- Antivirus obligatorio (§3.4) y validación de firma mágica; no confiar en la extensión del archivo.
- Health checks: `/health/live` (proceso) y `/health/ready` (PostgreSQL, MinIO, antivirus, cola/worker); no exponer detalles internos sin autenticación.

---

## 8 · Contrato OpenAPI, clientes y ejemplos

### 8.1 · OpenAPI 3.1

- Generación: `builder.Services.AddOpenApi("v1", ...)` y `app.MapOpenApi("/openapi/v1.json")` (ASP.NET Core 10). No se necesita Swashbuckle.
- Operaciones con `ProducesProblem(400/401/403/404/409/412/413/415/422/428/429/503)` y esquema `ProblemDetails` con extensiones `code`, `traceId`, `errors`, `etag`, `current`.
- Seguridad: `securitySchemes` `oidc` (authorizationCode + PKCE) y `bearer` (HTTP bearer JWT); requisito global `bearer`; endpoints públicos (health, webhook receptor no) sin seguridad.
- Cabeceras documentadas: `Idempotency-Key`, `If-Match`, `If-None-Match`, `Last-Event-ID`; respuestas `ETag`, `Location`, `Retry-After`.
- Ejemplos embebidos por operación (job create, upload session, HITL patch, problem details, gold release, audit event) y `schemaVersion: 1` en eventos.
- **Contrato de eventos:** `JobEvent` como `oneOf`/discriminator por `tipo`; `payload` documentado por tipo; los campos PII nunca aparecen en el esquema de eventos.
- **CI:** exportar `openapi/v1.json` en cada build y comparar contra el contrato versionado; fallar si cambia un campo obligatorio o un código de estado sin actualizar el documento. Validación con Spectral o equivalente es opcional; la herramienta debe fijarse al implementar.

### 8.2 · Cliente TypeScript generado

- Generador propuesto: `openapi-typescript` (solo tipos) + servicio Angular propio, o `NSwag`/`Kiota` si se prefiere cliente completo. **La versión debe fijarse y verificarse al implementar**; no se cita una versión no comprobada.
- Salida propuesta: `angular/src/app/core/api/generated/` (nuevo, no existe hoy) con tipos `Job`, `JobEvent`, `Artifact`, `Row`, `EventoHITL`, `ActorHITL`, `OspaHITL`, `GoldRelease`, `ProblemDetails`; no editar a mano.
- Integración con lo existente:
  - `urlApi()` de `angular/src/app/core/config/entorno.ts` para construir la URL;
  - `normalizarColeccion` de `angular/src/app/core/http/coleccion.ts` sigue funcionando porque el sobre conserva `items/page/pageSize/total/generatedAt`;
  - `aErrorApi` de `angular/src/app/core/http/errores.ts` sigue funcionando porque `ProblemDetails` conserva `detail` y `code`;
  - interceptor de sesión actual (`sesion.interceptor.ts`) añade `Authorization` cuando el modo es JWT; no se envía cookie cross-origin.
- Ejemplo de tipos y servicio:

```ts
// Generado desde openapi/v1.json (extracto)
export type JobEstado = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export interface Job {
  id: string;
  tipo: "ocr" | "etl" | "gold_build" | "gold_publish";
  estado: JobEstado;
  prioridad: "baja" | "normal" | "alta";
  progreso: {
    fase: string;
    porcentaje: number | null;
    paginasProcesadas: number;
    paginasTotales: number | null;
    filasProcesadas: number;
    filasTotales: number | null;
  };
  creadoEn: string;
  iniciadoEn: string | null;
  terminadoEn: string | null;
  error: ProblemDetails | null;
}
```

```ts
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import type { Job } from "./generated/modelos";

@Injectable({ providedIn: "root" })
export class JobsApi {
  private readonly http = inject(HttpClient);

  crear(payload: { tipo: "ocr"; input: { artifactId: string }; parametros?: Record<string, unknown> }, idempotencyKey: string) {
    return this.http.post<Job>("/api/v1/jobs", payload, {
      headers: new HttpHeaders({ "Idempotency-Key": idempotencyKey }),
    });
  }

  eventos(jobId: string, afterSeq = 0, limit = 200) {
    return this.http.get<{ items: JobEvent[]; nextSeq: number; hasMore: boolean }>(
      `/api/v1/jobs/${jobId}/events`,
      { params: { afterSeq, limit } },
    );
  }
}
```

### 8.3 · Cliente SignalR

`@microsoft/signalr` **no está hoy** en `angular/package.json` (dependencias verificadas: `@angular/*`, `exceljs`, `leaflet`, `rxjs`, `tailwindcss`, `tslib`); se añade al implementar y se fija su versión.

```ts
import * as signalR from "@microsoft/signalr";

export function crearConexionJobs(token: string) {
  return new signalR.HubConnectionBuilder()
    .withUrl("/hubs/jobs", {
      accessTokenFactory: () => token,
      transport: signalR.HttpTransportType.WebSockets,
    })
    .withAutomaticReconnect({
      nextRetryDelayInMilliseconds: (ctx) => {
        const intentos = ctx.previousRetryCount;
        return Math.min(30_000, 1_000 * 2 ** intentos) + Math.random() * 500;
      },
    })
    .configureLogging(signalR.LogLevel.Warning)
    .build();
}
```

- Al conectar: `await conexion.invoke("SubscribeJob", { jobId, afterSeq: lastSeq })`.
- `conexion.on("JobEvent", (ev) => { if (ev.seq <= lastSeq) return; aplicar(ev); lastSeq = ev.seq; })`.
- `conexion.on("JobSnapshot", (snap) => { if (snap.lastSeq > lastSeq) reconciliar(snap); })`.
- `conexion.onreconnected(async () => { await conexion.invoke("SubscribeJob", { jobId, afterSeq: lastSeq }); })`.
- Si `withUrl` falla por WebSocket, reintentar con `transport: HttpTransportType.ServerSentEvents` o abrir SSE/polling; nunca dejar la UI sin actualización.
- **SSE con `fetch`:**

```ts
const resp = await fetch(`/api/v1/jobs/${jobId}/events/stream`, {
  headers: { Authorization: `Bearer ${token}`, "Last-Event-ID": String(lastSeq) },
});
if (!resp.ok || !resp.body) throw new Error("SSE no disponible");
const reader = resp.body.getReader();
// parsear bloques separados por \n\n: id:, event:, data:
```

### 8.4 · Ejemplos JSON reales

**Job en progreso (`GET /api/v1/jobs/{id}`):**

```json
{
  "id": "5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
  "tipo": "ocr",
  "estado": "running",
  "prioridad": "normal",
  "progreso": {
    "fase": "extracting",
    "porcentaje": 42.5,
    "paginasProcesadas": 17,
    "paginasTotales": 40,
    "filasProcesadas": 212,
    "filasTotales": null
  },
  "creadoEn": "2026-12-28T15:04:05Z",
  "iniciadoEn": "2026-12-28T15:04:09Z",
  "terminadoEn": null,
  "error": null
}
```

**Evento de progreso (SignalR `JobEvent` / SSE `data:`):**

```json
{
  "jobId": "5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
  "seq": 37,
  "eventId": "2f1e3d4c-5b6a-4978-8c9d-0e1f2a3b4c5d",
  "tipo": "job.page.completed",
  "ocurridoEn": "2026-12-28T15:05:11Z",
  "schemaVersion": 1,
  "payload": {
    "page": 17,
    "status": "OK",
    "rotation": 0,
    "usable": true,
    "is_blank": false,
    "event_id": 4,
    "rows_cut": 14,
    "rows_empty": 0,
    "rows_written": 14,
    "source_event": "page_result"
  }
}
```

**Resultado de job (`GET /api/v1/jobs/{id}/result`):**

```json
{
  "jobId": "5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
  "estado": "succeeded",
  "resumen": {
    "runId": "20261228T150405_a1b2c3",
    "status": "SUCCESS",
    "rowsOut": 412,
    "trustTiers": {
      "VERIFICADO": 260,
      "REVISION_SUGERIDA": 120,
      "ALERTA_CRITICA": 32
    },
    "dataContract": {
      "total_filas_detectadas": 430,
      "filas_exportadas": 412,
      "filas_vacias_omitidas": 10,
      "filas_descartadas_auditadas": 8,
      "ok": true,
      "status": "OK"
    }
  },
  "artefactos": [
    { "clase": "csv", "artifactId": "a1...", "nombre": "salida.csv", "bytes": 184320, "sha256": "..." },
    { "clase": "audit_json", "artifactId": "a2...", "nombre": "salida.audit.json", "bytes": 40960, "sha256": "..." },
    { "clase": "events_jsonl", "artifactId": "a3...", "nombre": "events.jsonl", "bytes": 92160, "sha256": "..." },
    { "clase": "results_jsonl", "artifactId": "a4...", "nombre": "results.jsonl", "bytes": 140000, "sha256": "..." },
    { "clase": "summary_json", "artifactId": "a5...", "nombre": "summary.json", "bytes": 8192, "sha256": "..." }
  ]
}
```

**Fila HITL (`GET /api/v1/hitl/{jobId}/actors/{actorId}`):**

```json
{
  "id": "A-0007",
  "jobId": "5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
  "clase": "actor",
  "etag": "\"7\"",
  "row_version": 7,
  "prioridad": "1_CRITICA",
  "payload": {
    "actor_key": "A-0007",
    "dni_propuesto": "12345678",
    "dni_status_origen": "NEEDS_REVIEW_7_DIGITS",
    "ap_propuesto": "PEREZ",
    "am_propuesto": "GARCIA",
    "nom_propuesto": "MARIA ELENA",
    "n_filas": 3,
    "row_ids": "r-101 | r-102 | r-103",
    "tipo_anomalia": "DNI_MUTADO_POR_EXTRACTOR(7o9_DIG)",
    "decision_humana": ""
  },
  "actualizadoEn": "2026-12-28T15:10:00Z"
}
```

**Parche HITL (`PATCH /api/v1/hitl/{jobId}/actors/A-0007`):**

```http
PATCH /api/v1/hitl/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99/actors/A-0007 HTTP/1.1
Authorization: Bearer <jwt>
If-Match: "7"
Idempotency-Key: 3f2c1b0a-9e8d-4c7b-8a6f-5e4d3c2b1a09
Content-Type: application/json

{
  "cambios": {
    "dni_propuesto": "12345678",
    "nom_propuesto": "MARIA ELENA",
    "decision_humana": "MANTENER"
  },
  "motivo": "DNI verificado contra ficha de asistencia"
}
```

```json
{
  "id": "A-0007",
  "etag": "\"8\"",
  "row_version": 8,
  "payload": {
    "actor_key": "A-0007",
    "dni_propuesto": "12345678",
    "ap_propuesto": "PEREZ",
    "am_propuesto": "GARCIA",
    "nom_propuesto": "MARIA ELENA",
    "decision_humana": "MANTENER"
  },
  "auditId": "9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c5d"
}
```

**Conflicto de concurrencia (`412`):**

```json
{
  "type": "https://avisa.produce.gob.pe/problems/precondition-failed",
  "title": "El recurso fue modificado por otro usuario",
  "status": 412,
  "detail": "La fila fue actualizada por otro revisor. Recarga antes de guardar.",
  "instance": "/api/v1/hitl/5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99/actors/A-0007",
  "code": "PRECONDITION_FAILED",
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
  "etag": "\"8\"",
  "current": {
    "id": "A-0007",
    "row_version": 8,
    "payload": {
      "nom_propuesto": "MARIA ELENA",
      "decision_humana": "MANTENER"
    }
  }
}
```

**Publicación Gold (`POST /api/v1/gold/releases`):**

```json
{
  "buildId": "7b6a5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d",
  "version": "2026.12.28-r1",
  "notas": "Cierre de actas de diciembre; HITL completo."
}
```

```json
{
  "id": "d4c3b2a1-0f9e-4d8c-9b7a-6e5d4c3b2a1f",
  "buildId": "7b6a5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d",
  "version": "2026.12.28-r1",
  "estado": "borrador",
  "aprobaciones": [],
  "creadoEn": "2026-12-28T16:00:00Z",
  "publicadoEn": null
}
```

**Evento de auditoría:**

```json
{
  "id": "9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c5d",
  "ocurridoEn": "2026-12-28T15:12:00Z",
  "usuarioId": "4b0e2c1a-7f5d-4a11-9a2e-1c3d5e7f9a01",
  "rolCodigo": "analista_cualitativo",
  "accion": "UPDATE",
  "entidad": "control.hitl_item",
  "entidadId": "A-0007",
  "jobId": "5c2b8e1a-9d1f-4e8a-b7c3-2a6f4d1e0b99",
  "motivo": "DNI verificado contra ficha de asistencia",
  "cambios": ["dni_propuesto", "nom_propuesto", "decision_humana"],
  "datosAntes": { "decision_humana": "" },
  "datosDespues": { "decision_humana": "MANTENER" }
}
```

---

## 9 · Diagramas de secuencia

### 9.1 · Subida → job → progreso → resultado

```mermaid
sequenceDiagram
    autonumber
    participant A as Angular externo
    participant IdP as IdP OIDC
    participant API as .NET Control Plane
    participant S3 as MinIO / S3
    participant W as Worker OCR/ETL
    participant DB as PostgreSQL / Neon
    participant H as SignalR / SSE

    A->>IdP: Authorization Code + PKCE
    IdP-->>A: access_token JWT
    A->>API: POST /artifacts/uploads (Bearer, metadatos + sha256)
    API->>DB: crea sesión de subida
    API-->>A: 201 uploadId + partUrls presigned
    A->>S3: PUT partes (progreso XHR, reintentos)
    A->>API: POST /uploads/{uploadId}/complete (parts + sha256)
    API->>S3: HeadObject / CompleteMultipartUpload
    API->>API: valida MIME, tamaño y firma mágica
    API->>API: antivirus (uploaded -> scanning -> clean)
    API-->>A: 200 Artifact
    A->>API: POST /jobs (Idempotency-Key, artifactId)
    API->>DB: INSERT job queued + job_event seq=1 (en transacción)
    API-->>A: 202 Job + Location
    A->>API: POST /hubs/jobs/negotiate + WebSocket (JWT)
    A->>H: SubscribeJob(jobId, afterSeq=0)
    W->>DB: reclama job, estado running
    W->>DB: append job_event (seq=2..n) en cada stage/page
    W->>H: broadcast JobEvent (después del commit)
    H-->>A: job.progress / job.page.completed
    W->>S3: sube CSV, audit.json, events.jsonl, results.jsonl, summary.json
    W->>DB: registra artifacts + job succeeded + job_event final
    API-->>A: job.succeeded + JobCompleted
    A->>API: GET /jobs/{id}/result
    API-->>A: 200 resumen + artefactos
```

### 9.2 · Edición HITL → publicación Gold

```mermaid
sequenceDiagram
    autonumber
    participant A as Angular externo
    participant API as .NET Control Plane
    participant DB as PostgreSQL / Neon
    participant S3 as MinIO / S3
    participant W as Worker ETL/Gold

    A->>API: GET /hitl/{jobId}/actors?prioridad=1_CRITICA
    API->>DB: SELECT con RLS
    API-->>A: 200 items + ETag por ítem
    A->>API: PATCH /hitl/{jobId}/actors/A-0007 (If-Match, Idempotency-Key)
    API->>DB: BEGIN; SELECT ... FOR UPDATE; compara row_version
    alt ETag vigente
        API->>API: valida JSON Schema + reglas de dominio
        API->>DB: UPDATE row_version+1; INSERT control.hitl_change; INSERT audit.cambios; COMMIT
        API-->>A: 200 ActorHITL + ETag nuevo + auditId
    else ETag obsoleto
        API->>DB: ROLLBACK
        API-->>A: 412 ProblemDetails + etag/current
    end
    A->>API: PATCH /hitl/{jobId}/actors/bulk (modo parcial, Idempotency-Key)
    API->>DB: procesa ítems válidos; reporta conflictos
    API-->>A: 200 resultados + resumen
    A->>API: POST /hitl/{jobId}/complete (Idempotency-Key)
    API->>DB: valida pendientes críticos; crea gold_build job
    API-->>A: 202 goldBuildId
    W->>S3: lee CSV/audit; aplica decisiones HITL; escribe dim_* y fact_* Gold
    W->>DB: registra artefactos Gold + manifiesto
    API-->>A: job.succeeded (gold_build)
    A->>API: POST /gold/releases {buildId, version}
    API->>DB: INSERT release borrador + audit.cambios
    API-->>A: 201 release
    A->>API: POST /gold/releases/{id}/approve (aprobador 1)
    API->>DB: INSERT approval + audit
    A->>API: POST /gold/releases/{id}/approve (aprobador 2 distinto)
    API->>DB: INSERT approval + audit
    A->>API: POST /gold/releases/{id}/publish (Idempotency-Key)
    API->>DB: valida 2 aprobaciones distintas; marca publicando
    API->>DB: publica Gold + manifiesto; audit.cambios; estado publicado
    API-->>A: 200 release publicada + manifiestoSha256
```

### 9.3 · Reconexión de tiempo real

```mermaid
sequenceDiagram
    autonumber
    participant A as Angular
    participant H as SignalR Hub
    participant API as REST API
    participant DB as PostgreSQL

    A->>H: WebSocket + JWT
    H-->>A: conectado
    A->>H: SubscribeJob(jobId, afterSeq=37)
    H-->>A: JobSnapshot(lastSeq=40)
    Note over A,H: se corta la red
    A->>H: reconexión con token nuevo
    A->>H: SubscribeJob(jobId, afterSeq=40)
    alt eventos disponibles en memoria
        H-->>A: JobEvent seq=41..43
    else hueco detectado
        H-->>A: hasGap=true
        A->>API: GET /jobs/{id}/events?afterSeq=40&limit=1000
        API->>DB: SELECT ... WHERE seq > 40 ORDER BY seq
        API-->>A: items + nextSeq + hasMore
    end
    A->>A: aplica en orden, deduplica por (jobId, seq)
```

---

## 10 · Criterios de aceptación

| ID | Criterio verificable |
|---|---|
| CA-01 | `GET /openapi/v1.json` devuelve OpenAPI 3.1 válido; todas las rutas de §2 están documentadas con métodos, auth, request, response, códigos y esquemas `ProblemDetails`. |
| CA-02 | El cliente TypeScript generado compila con `npm --prefix angular run typecheck` sin errores; `normalizarColeccion` y `aErrorApi` actuales consumen las respuestas sin cambios de contrato. |
| CA-03 | CORS: preflight desde cada origen permitido devuelve `Access-Control-Allow-Origin` exacto, métodos y headers requeridos; un origen no permitido no recibe `ACAO`; nunca se responde `*` con credenciales. |
| CA-04 | JWT: petición sin token, token expirado, audiencia incorrecta o firma inválida → `401 ProblemDetails`; rol sin permiso → `403`; recurso fuera de alcance RLS → `404`. |
| CA-05 | Subida directa > 25 MiB → `413`; MIME no permitido o firma mágica incoherente → `415`/`422`; checksum SHA-256 incorrecto en `complete` → `412`; archivo infectado → `422 MALWARE_DETECTED` y cuarentena. |
| CA-06 | Presigned: URL de subida expira en el TTL configurado; el bucket no es público; `complete` verifica tamaño, SHA-256 y ETags de partes; el objeto no puede asociarse a un job hasta estar `clean`. |
| CA-07 | `POST /jobs` con la misma `Idempotency-Key` y mismo cuerpo devuelve el mismo job y no crea otro; mismo key con cuerpo distinto → `409 IDEMPOTENCY_CONFLICT`; `retry` y `cancel` son idempotentes. |
| CA-08 | Estado del job: `queued → running → succeeded/failed/cancelled`; `GET /result` responde `202` mientras corre, `200` al terminar con éxito, `409` si falló; `NO_ROWS` se reporta como `failed` con código `NO_ROWS`. |
| CA-09 | Artefactos del job incluyen CSV con las 28 columnas de `CSV_FIELDS`, `audit.json`, `events.jsonl`, `results.jsonl` y `summary.json`; cada uno tiene `sha256`, `bytes` y `clase`. |
| CA-10 | SignalR: eventos de un mismo job llegan en orden estricto de `seq`; duplicados se ignoran; tras reconexión no hay huecos (replay por `afterSeq`); SSE y polling funcionan como fallback. |
| CA-11 | Hub: conexión sin JWT o con job ajeno se rechaza; token en query solo se acepta en `/hubs/jobs`; al expirar el token la conexión se cierra. |
| CA-12 | HITL: `PATCH` sin `If-Match` → `428`; con ETag obsoleto → `412` y no se escribe; con ETag vigente → `200`, `row_version` incrementa y se crea registro en `control.hitl_change` y `audit.cambios`. |
| CA-13 | Bulk HITL: > 500 ítems o > 2 MiB → `413`/`422`; modo `atomico` con un conflicto no aplica ningún ítem y responde `409 BULK_CONFLICT`; modo `parcial` reporta aplicados y conflictos sin perder trazabilidad. |
| CA-14 | Lock: un lock vigente de otro usuario produce `409 LOCKED`/`423`; al expirar el TTL se puede editar; el lock nunca sustituye la comprobación de `If-Match`. |
| CA-15 | Auditoría: toda edición HITL, build, aprobación y publicación Gold genera fila en `audit.cambios` o `audit.descargas`; no se guarda PII en claro en logs, auditoría ni eventos de tiempo real. |
| CA-16 | Gold: publicación sin dos aprobaciones de usuarios distintos → `409 GOLD_SIN_DOS_APROBACIONES`; con dos aprobaciones → estado `publicado`, manifiesto con SHA-256 de los cinco CSV Gold y registro de auditoría. |
| CA-17 | Errores: todas las respuestas de error usan `application/problem+json` con `status`, `detail`, `code`, `traceId`; no se filtra SQL ni stack trace; la traducción de errores PostgreSQL coincide con la tabla de `lib/db/errors.ts`. |
| CA-18 | Límites: cuerpo JSON > 1 MiB → `413`; bulk > 2 MiB → `413`; rate limit excedido → `429` con `Retry-After` y `code:"RATE_LIMITED"`; health checks no se ven afectados. |
| CA-19 | Seguridad de borde: TLS/HSTS activos; cabeceras de seguridad presentes; webhook con firma HMAC válida se acepta y con firma inválida o timestamp > 300 s se rechaza; reintentos con backoff y dead-letter documentados. |
| CA-20 | Observabilidad: cada petición tiene `X-Request-Id`; `ProblemDetails.traceId` coincide con la traza OpenTelemetry; logs Serilog estructurados y redactados; `/health/ready` refleja PostgreSQL, MinIO, antivirus y worker. |
| CA-21 | Rendimiento objetivo medible: `GET /jobs` y `GET /hitl/{jobId}/actors` con 10 000 filas y paginación 25 responden p95 < 300 ms; entrega de evento de progreso p95 < 2 s desde el commit; 100 conexiones SignalR concurrentes sin errores. |
| CA-22 | Pruebas: unitarias de validación/ETag/idempotencia; integración con PostgreSQL y MinIO (Testcontainers o equivalente); contrato OpenAPI en CI; prueba E2E de subida→job→evento→HITL→Gold. |
| CA-23 | No se modifica código de aplicación en este entregable; el único archivo creado es `docs/control_plane/05_api_tiempo_real_angular.md`. |

---

## 11 · Riesgos y decisiones abiertas

| Riesgo / decisión | Impacto | Mitigación / siguiente paso |
|---|---|---|
| `@microsoft/signalr` no está en `angular/package.json` | El cliente Angular no compila hasta añadirlo | Añadir dependencia fijada y verificar compatibilidad con Angular 22.3.0/TS 6.0.2. |
| Licencia OSMFEULA de JsonSchema.Net 9.7.3 | Bloqueo legal si no se acepta | Revisar con OGTI; alternativa: validación C# + DataAnnotations. |
| Antivirus no verificado en la máquina | No se puede prometer escaneo real todavía | Añadir ClamAV/ICAP al despliegue y probar timeout/cuarentena antes de producción. |
| MinIO no está en `compose.yaml` actual | El flujo presigned no arranca en local | Añadir servicio MinIO/S3 y política CORS al compose del control plane. |
| `NO_ROWS` y `DATA_CONTRACT_VIOLATION` | Un job sin filas podría parecer exitoso | Mapear a `failed`/`warning` y exigir revisión antes de Gold (CA-08). |
| Cookie legacy vs JWT cross-origin | Romper el login actual si se mezclan | Mantener cookie solo same-origin; JWT para el Angular externo; retirar el puente al cortar Next. |
| Eventos con PII | Fuga por SignalR/logs | Payloads de eventos solo con IDs y conteos; detalle HITL por REST autenticado; redacción en Serilog. |
| Escalado horizontal de SignalR | Eventos perdidos entre instancias | Backplane (Redis/Azure SignalR) o sticky sessions; el replay por `afterSeq` sigue siendo la fuente de verdad. |
| Publicación Gold parcial | Datos inconsistentes | Transacción + manifiesto + estado `publicando`/`publicado`; idempotencia y auditoría. |

---

**Fin del documento.** Cualquier implementación debe empezar por la migración aditiva de `control.*`, el proyecto ASP.NET Core 10 con OpenAPI/ProblemDetails, y las pruebas de contrato contra `angular/src/app/core/http/coleccion.ts` y `errores.ts`.
