# 16 — Backend pendiente para reuniones y modal

> Documento de trabajo. **No modifica código de aplicación.**
> Fecha: 2026-12-29.
> Alcance: backend necesario para el rediseño de la vista **Reuniones** y su modal:
> crear/ver/editar reunión, lista de asistencia con OCR/preview, programar reunión
> con correo/WhatsApp, iniciar reunión ahora con correo + Google Meet, actualizar/baja
> de asistentes, actores nuevos/duplicados, entidades/instituciones, PDF en
> `core.documentos` y fusión de actores.

## 0. Fuentes verificadas y convenciones

- Contrato de base de datos verificado en Neon (PostgreSQL 18.7):
  `docs/control_plane/14_contrato_neon_asistencia_fusion.md` (en adelante **doc 14**).
- Código revisado:
  - `app/api/v1/reuniones/[id]/route.ts`
  - `app/api/v1/reuniones/[id]/participantes/route.ts`
  - `app/api/v1/resultados/reuniones/route.ts`
  - `app/api/v1/resultados/asistentes/route.ts`
  - `app/api/v1/resultados/extraccion/route.ts`
  - `app/api/v1/eventos/route.ts`
  - `app/api/v1/eventos/asistencia/route.ts`
  - `app/api/v1/actors/**`, `app/api/v1/instituciones/**`, `app/api/v1/organizaciones/route.ts`
  - `app/api/v1/documents/**`, `app/api/v1/adjuntos/**`, `app/api/v1/media/route.ts`
  - `app/api/v1/mensajes/correo/route.ts`
  - `app/api/v1/export/anexos/[numero]/route.ts`
  - `lib/db/repos/resultados.ts`, `actors.ts`, `documents.ts`, `eventos.ts`,
    `instituciones.ts`, `adjuntos.ts`, `pii.ts`, `export-anexos.ts`
  - `lib/db/tenant.ts`
  - `angular/src/app/features/reuniones/**`, `resultados/**`, `directorio/**`
  - `angular/src/app/shared/ui/mensaje-panel.component.ts`
- Migraciones revisadas: `42_reuniones_sin_caso.sql`, `49_soportes_interfaz_2026_11_24.sql`,
  `67_codigo_reunion_ministerial_2026_11_26.sql`, `105_eventos_asistencia.sql`,
  `106_instituciones.sql`, `109_espacio_dialogo_registro.sql`.

Convención de este documento:

- **Verificado**: existe en el código o en el doc 14.
- **Propuesto**: contrato o migración a implementar; no existe todavía.
- No se inventan columnas ni rutas existentes. Cuando una decisión depende de un
  dato no verificado, se marca como **decisión pendiente**.

---

## 1. Inventario de endpoints existentes relevantes

### 1.1 Reuniones y asistencia

| Método | Ruta | Archivo | Qué hace hoy | Qué le falta |
|---|---|---|---|---|
| `GET` | `/api/v1/resultados/reuniones` | `app/api/v1/resultados/reuniones/route.ts` | Lista paginada de `core.reuniones_dialogo` con `q`, `region`, `regiones`, `sort`, `pagina`, `tamano`. Devuelve `id`, `codigo`, `titulo`, `fecha`, `lugar`, `casoCodigo`, `casoNombre`, `asistentes`. | No expone `programada`, `tipo`, `responsable`, `region_texto`, `nivel_clasificacion`, `origen_dato`, `archivado_en`; no crea ni edita. El propio comentario de la ruta reconoce que el alta y la ficha no existen. |
| `GET` | `/api/v1/reuniones/{id}/participantes` | `app/api/v1/reuniones/[id]/participantes/route.ts` | Devuelve `{ items, reunion }`; cada item: `actorId`, `nombre`, `cargo`, `organizacion`, `asistencia`, `tieneTelefono`. `reunion` incluye `programada`. | No devuelve `institucionUid` ni `institucionNombre`; no permite editar `cargo`, `institucion_uid` ni `asistio`; no hay `PATCH`/`DELETE`/`PUT`. |
| `POST` | `/api/v1/resultados/asistentes` | `app/api/v1/resultados/asistentes/route.ts` | UPSERT por `(reunion_id, actor_uid)` en `core.reunion_participantes` con `asistio = true`; devuelve detalle por fila (`vinculado`/`omitido`/`error`). Marca `asistencia_registrada = true` si hubo vinculados. | Solo inserta/actualiza con `asistio = true`; no borra participantes; no acepta `asistio = false`; no acepta `institucion_uid`; no hace reemplazo masivo; no audita en `audit.cambios`; no actualiza `asistencia_registrada` a `false`/`NULL` cuando queda vacío. El comentario del repo dice que `reunion_participantes` no tiene RLS, pero el doc 14 verificó que **sí tiene RLS**; el endpoint solo comprueba un conjunto de roles en TypeScript. |
| `POST` | `/api/v1/resultados/extraccion` | `app/api/v1/resultados/extraccion/route.ts` | Lee un adjunto de la reunión (`core.adjunto`, `entidad_tipo='reunion'`) y, si `AVISA_EXTRACCION_URL` está definido, envía la imagen en base64 y espera `{ asistentes: [{ nombre, cargo? }] }`. Si no hay motor, devuelve `disponible:false`. | No hay pipeline OCR/VLM/LLM; no hay caché; no hay persistencia de la extracción; no hay matching contra `core.actores`/`core.institucion`/`core.organizaciones`; no hay preview editable persistida; no hay decisión nuevo/duplicado; no crea actores ni instituciones; no genera PDF. |
| `PATCH` | `/api/v1/reuniones/{id}` | `app/api/v1/reuniones/[id]/route.ts` | «Iniciar la reunión ahora»: actualiza `fecha = now()`, `programada = false`, `updated_at = now()` y devuelve la reunión. | No acepta campos de edición; no envía correo; no crea Google Meet; no audita; no es idempotente explícitamente; no distingue «programar» de «iniciar». |
| `GET` | `/api/v1/eventos` | `app/api/v1/eventos/route.ts` | Lista `core.evento` con `q`, `desde`, `hasta`, paginación. | Solo lectura; no expone ni escribe `core.evento_asistencia`. |
| `GET` | `/api/v1/eventos/asistencia?actor=` | `app/api/v1/eventos/asistencia/route.ts` | Historial de asistencia de un actor leyendo `core.evento_asistencia` + `core.evento`. | Solo lectura; no hay endpoint de escritura de asistencia de eventos. |

### 1.2 Actores, instituciones, documentos, mensajería y export

| Método | Ruta | Archivo | Qué hace hoy | Qué le falta |
|---|---|---|---|---|
| `GET` | `/api/v1/actors` | `app/api/v1/actors/route.ts` | Listado paginado de actores con filtros (`q`, `naturaleza`, `tipo`, `region`, `organizacion`, `priorizado`, `porCompletar`, `sort`, `regiones`). | No crea ni edita; el alta es `POST /api/v1/actors`. |
| `POST` | `/api/v1/actors` | `app/api/v1/actors/route.ts` + `lib/db/repos/actors.ts::createActor` | Alta de actor persona/organización. Valida DNI (8 dígitos), RUC (11), email, teléfono, OSPA; cifra PII en `core.actor_datos_personales`; crea `core.organizaciones` si es organización; crea membresía si se indica organización; audita. | No crea instituciones (`core.institucion`/`core.entidades`); para personas el `email` va a PII cifrada, no a `email_contacto` (relevante para `vw_institucion_contactos`); no hay endpoint específico de «autoridad» (se hace con `tipo='Actor público'` y `funcion`). |
| `PATCH` | `/api/v1/actors/{uid}` | `app/api/v1/actors/[uid]/route.ts` + `updateActor` | Edición parcial de campos públicos y PII con autorización; valida campos permitidos; audita. | No permite editar `email_contacto` de organización ni datos de institución; no fusiona. |
| `POST` | `/api/v1/actors/{uid}/baja` | `app/api/v1/actors/[uid]/baja/route.ts` | Baja lógica: `core.actores.activo = false`; exige motivo ≥ 10 caracteres; audita. | No borra; no reasigna vínculos. |
| `POST` | `/api/v1/actors/{uid}/restaurar` | `app/api/v1/actors/[uid]/restaurar/route.ts` | Restaura `activo = true`. | — |
| `POST` | `/api/v1/actors/{uid}/fusion` | `app/api/v1/actors/[uid]/fusion/route.ts` + `lib/db/repos/actors.ts::fusionarActor` | Reasigna solo 4 puentes (`casos_actores`, `demandas_actores`, `alertas_actores`, `documento_actores`) y `actor_membresia` si la naturaleza coincide; inserta en `core.actor_fusion`; marca `activo=false` en el origen; audita. | No reasigna las ~40 FKs restantes; no fusiona alias/PII/organización; no borra el origen; no hay procedimiento almacenado; `core.actor_fusion` tiene FKs `NO ACTION` que bloquearían un `DELETE`; no acepta parámetros de control de campos. |
| `GET` | `/api/v1/actors/buscar` | `app/api/v1/actors/buscar/route.ts` | Búsqueda rápida vía `core.buscar_actores` (nombre, abreviatura, organización, institución, tipo, categoría). | Solo lectura. |
| `GET` | `/api/v1/actors/membresias` | `app/api/v1/actors/membresias/route.ts` | Membresías vigentes de un lote de actores. | Solo lectura. |
| `POST` | `/api/v1/actors/pii` | `app/api/v1/actors/pii/route.ts` | Descifrado en lote de DNI/teléfono con motivo obligatorio y auditoría. | No escribe; solo lectura auditada. |
| `GET` | `/api/v1/instituciones` | `app/api/v1/instituciones/route.ts` | Listado paginado de `core.institucion` con `q`, `tipo`, `entidad`, `estado`, `sort`; cuenta contactos. | Solo lectura; no crea/edita/elimina instituciones. |
| `GET` | `/api/v1/instituciones/{id}/contactos` | `app/api/v1/instituciones/[id]/contactos/route.ts` | Contactos de una institución (o de su entidad padre) desde `core.vw_institucion_contactos`. | Solo lectura; no crea contactos; no vincula actores. |
| `GET` | `/api/v1/organizaciones` | `app/api/v1/organizaciones/route.ts` | Listado de organizaciones. | Solo lectura. |
| `GET` | `/api/v1/locales` | `app/api/v1/locales/route.ts` | Listado de locales. | Solo lectura. |
| `GET` | `/api/v1/documents` | `app/api/v1/documents/route.ts` | Listado paginado de `core.documentos` con filtros y papelera. | Solo lectura del listado. |
| `POST` | `/api/v1/documents` | `app/api/v1/documents/route.ts` + `lib/db/repos/documents.ts::createDocument` | Crea documento con `tipo` (código de `cat_tipos_documento`), `titulo`, `casoCode`, `fecha`, `resumen`, `archivo` (`url_pdf`), `urlLista`, `urlFoto`, `estado`, `contenido`, `codigo`. Fija `origen_dato='MANUAL'`. | No acepta `reunionId`, `nivelClasificacion`, `origenDato`, `confidence`, `esValidadoHumano`, `contenidoBase64`/`mime`/`hash`; no inserta binario; no genera PDF; no vincula a reunión. |
| `PATCH` | `/api/v1/documents/{id}` | `app/api/v1/documents/[id]/route.ts` + `updateDocument` | Edición parcial de título, tipo, fecha, resumen, `url_pdf`, estado, caso, `contenido_json`. | No edita `reunion_id`, `nivel_clasificacion`, `origen_dato`, `confidence`, `es_validado_humano`; no sube binario. |
| `GET`/`POST` | `/api/v1/documents/{id}/archivo` | `app/api/v1/documents/[id]/archivo/route.ts` + `saveDocumentArchivo` | Descarga/sube o reemplaza el binario de `core.documentos`; valida lista blanca, calcula SHA-256, versiona el archivo anterior en `core.documento_version`. | No crea el documento; no asigna `reunion_id`/nivel/origen; no genera PDF desde participantes. |
| `GET`/`POST` | `/api/v1/documents/{id}/extraccion` | `app/api/v1/documents/[id]/extraccion/route.ts` + `runDocumentExtraccion` | Extracción `ocr`/`temas` sobre un documento; guarda en `core.documento_extraccion`; sin `AVISA_OCR_ENDPOINT` devuelve `no_disponible`. | Solo OCR de texto y temas por frecuencia; no VLM/LLM; no extracción estructurada de lista de asistencia; no matching. |
| `GET`/`POST` | `/api/v1/adjuntos` | `app/api/v1/adjuntos/route.ts` + `lib/db/repos/adjuntos.ts` | Adjuntos genéricos en `core.adjunto`; `entidad_tipo` incluye `reunion`; binario base64; máximo 20 MB; lista blanca MIME; hash SHA-256. | No procesa OCR; no asocia a `core.documentos`; no genera preview; no cachea extracción. |
| `POST` | `/api/v1/mensajes/correo` | `app/api/v1/mensajes/correo/route.ts` | Envía correo desde Gmail institucional (`GMAIL_USER`/`GMAIL_APP_PASSWORD`); valida destinatario/asunto/cuerpo; límite 10/min por usuario; no guarda el cuerpo. | No envía WhatsApp; no usa plantillas de reunión; no adjunta Meet; no registra envíos en BD; no es idempotente. |
| `GET` | `/api/v1/export/anexos/{numero}` | `app/api/v1/export/anexos/[numero]/route.ts` | Genera anexos (HTML/PDF/XLSX/JSON); el Anexo 16 usa `obtenerReunionFuente` y `construirAnexo16` con datos de `core.reuniones_dialogo` y conteo de `core.reunion_participantes`. | No genera la lista de asistencia nominal como PDF; no guarda el PDF en `core.documentos`; no incluye nombres de participantes. |
| `GET` | `/api/v1/catalogs` | `app/api/v1/catalogs/route.ts` | Devuelve catálogos de referencia. | Solo lectura. |
| `GET` | `/api/v1/session` | `app/api/v1/session/route.ts` | Devuelve usuario, rol, roles, regiones y scope. | — |

### 1.3 Brechas transversales detectadas

1. **No existe CRUD de reuniones.** Solo hay listado (`GET /resultados/reuniones`), participantes (`GET /reuniones/{id}/participantes`) e «iniciar» (`PATCH /reuniones/{id}`).
2. **No existe baja ni actualización de participantes.** `POST /resultados/asistentes` solo hace UPSERT con `asistio = true`.
3. **La lista de asistencia no tiene pipeline real.** `POST /resultados/extraccion` es un adaptador genérico a `AVISA_EXTRACCION_URL`; no hay OCR/VLM/LLM, caché, matching ni persistencia de la revisión.
4. **No hay programación ni notificación de reuniones.** No hay envío de correo/WhatsApp con datos de la reunión ni creación de Google Meet.
5. **El PDF de lista de asistencia no se persiste en `core.documentos`.** `createDocument` no acepta `reunion_id`, nivel 2, origen `WORKFLOW` ni binario.
6. **Instituciones son solo lectura.** No hay alta/edición de `core.institucion` ni de contactos; `core.vw_institucion_contactos` solo lee actores con `email_contacto` de dominio `<siglas>.gob.pe`.
7. **La fusión de actores es parcial.** `fusionarActor` solo mueve 4 puentes y membresías; no cubre las ~40 FKs a `core.actores`; no hay procedimiento almacenado; `core.actor_fusion` tiene FKs `NO ACTION`.
8. **Discrepancias de permisos/grants a verificar en Neon:**
   - El comentario de `lib/db/repos/resultados.ts` dice que `core.reunion_participantes` no tiene RLS; el doc 14 verificó que **sí tiene RLS** (INSERT/UPDATE nivel ≥ 2 + `puede_crear`/`puede_editar`; DELETE nivel ≥ 3 + `puede_eliminar`).
   - `migration/105_eventos_asistencia.sql` solo hace `grant select` sobre `core.evento` y `core.evento_asistencia` a `avisa_app`; el doc 14 indica que `avisa_app` tiene SELECT/INSERT/UPDATE/DELETE. Confirmar si otra migración concedió escritura.
   - `migration/106_instituciones.sql` solo hace `grant select` sobre `core.institucion` y `core.vw_institucion_contactos` a `avisa_app`; el doc 14 indica SELECT/INSERT/UPDATE/DELETE. Confirmar si otra migración concedió escritura.

---

## 2. Endpoints y acciones pendientes

> Todos los contratos de esta sección son **propuestos**. Las rutas nuevas deben
> seguir el patrón existente: `requireSession`, `withSession`, `ApiError`, `jsonOk`,
> auditoría en `audit.cambios` y validación de UUID/roles antes de tocar la base.

### 2.1 Reuniones: crear, ver, editar y archivar

#### 2.1.1 `POST /api/v1/reuniones` — crear reunión

**Request propuesto**

```json
{
  "titulo": "Reunión de coordinación",
  "fecha": "2026-12-30T10:00:00-05:00",
  "lugar": "Sala de reuniones / Zoom",
  "casoId": "uuid | null",
  "casoCodigo": "CS-... | null",
  "convocanteUnidadId": 12,
  "tipoId": 3,
  "programada": true,
  "responsableUsuarioId": "uuid | null",
  "regionTexto": "Lima Metropolitana",
  "codigoReunion": "RE-2026-001 | null",
  "codigoLegado": "MATRIZ-RR-0021 | null",
  "nivelClasificacion": 2,
  "origenDato": "MANUAL",
  "confidence": 1.0,
  "esValidadoHumano": true
}
```

**Response `201`**: detalle de la reunión (mismo shape que `GET /api/v1/reuniones/{id}`).

**Validaciones**

- `titulo` obligatorio, texto no vacío (la columna es `varchar(255)` según `migration/87`).
- `fecha` ISO 8601 válida; se guarda en `core.reuniones_dialogo.fecha` (la API actual usa `now()` y `at time zone 'America/Lima'`, por lo que la columna es timestamp).
- `casoId`/`casoCodigo`: si se envía, debe existir en `core.casos`; `caso_id` es nullable desde `migration/42`.
- `convocanteUnidadId`: si se envía, debe existir en `core.cat_unidades_organicas`; nullable desde `migration/42`.
- `tipoId`: debe existir en `core.cat_tipos_reunion` (valores verificados: 1 `Asistencia_Tecnica`, 2 `Reunion_Preparatoria`, 3 `Reunion_Ordinaria_Plenaria`, 4 `Otra`).
- `programada`: booleano; la columna es `NOT NULL`.
- `nivelClasificacion`: entero 1..3 (`core.cat_clasificacion`: 1 Público, 2 Reservado, 3 Confidencial); la columna es `NOT NULL`.
- `origenDato`: uno de `MANUAL|KAG|WORKFLOW|AVISA_HISTORICO|WHATSAPP` (CHECK verificado en doc 14).
- `confidence`: número 0..1 o `null`.
- `esValidadoHumano`: booleano; la columna es `NOT NULL`.
- `codigoReunion`: si se envía, debe ser único (`reuniones_dialogo_codigo_reunion_key`, UNIQUE nullable verificado en doc 14). Si se omite, queda `NULL`; no se genera automáticamente salvo decisión expresa.
- `codigoLegado`: si se envía, debe respetar el UNIQUE parcial `uq_reuniones_dialogo_codigo_legado` (`migration/42`).

**Permisos / RLS / auditoría / idempotencia**

- Exigir `core.puede_crear()` y nivel suficiente para `nivel_clasificacion` (la RLS de `core.reuniones_dialogo` debe verificarse/definirse; ver §3).
- Auditar en `audit.cambios` (`tabla='core.reuniones_dialogo'`, `accion='INSERT'`).
- Idempotencia: aceptar `Idempotency-Key` o usar `codigoLegado` como clave natural; si ya existe una reunión con el mismo `codigoLegado`, devolver `200` con la existente o `409` según decisión. Para `codigo_reunion` duplicado, `409 CODIGO_REUNION_DUPLICADO`.

#### 2.1.2 `GET /api/v1/reuniones/{id}` — ficha completa

Hoy no existe; `GET /reuniones/{id}/participantes` devuelve un resumen parcial. Se propone:

**Response `200`**

```json
{
  "id": "uuid",
  "codigo": "RE-2026-001 | null",
  "titulo": "string | null",
  "fecha": "2026-12-30T10:00:00-05:00",
  "lugar": "string | null",
  "programada": true,
  "casoId": "uuid | null",
  "casoCodigo": "string | null",
  "casoNombre": "string | null",
  "convocanteUnidadId": 12,
  "tipoId": 3,
  "tipoNombre": "Reunion_Ordinaria_Plenaria",
  "responsableUsuarioId": "uuid | null",
  "regionTexto": "string | null",
  "nivelClasificacion": 2,
  "origenDato": "MANUAL",
  "confidence": 1.0,
  "esValidadoHumano": true,
  "asistenciaRegistrada": true,
  "actaAm": false,
  "relatoriaRegistrada": false,
  "publicacionRegistrada": false,
  "notaPublicacionUrl": "string | null",
  "archivadoEn": "timestamp | null",
  "meetUrl": "string | null"
}
```

- `meetUrl` solo si se aprueba la migración de §3; si no, omitir.
- Permisos: lectura sujeta a la RLS de `core.reuniones_dialogo` y a `core.clasificacion_max()`.
- Sin auditoría de lectura (salvo que se decida auditar accesos a reuniones clasificadas).

#### 2.1.3 `PATCH /api/v1/reuniones/{id}` — editar reunión

**Compatibilidad:** la UI actual llama `PATCH /api/v1/reuniones/{id}` con `{}` para «Iniciar la reunión ahora». Se propone:

- Si el cuerpo está vacío o contiene `{ "iniciarAhora": true }`, conservar el comportamiento actual (`fecha = now()`, `programada = false`, `updated_at = now()`).
- Si el cuerpo trae campos de edición, actualizar solo esos campos.

**Campos editables propuestos**

`titulo`, `fecha`, `lugar`, `casoId`/`casoCodigo`, `convocanteUnidadId`, `tipoId`, `programada`, `responsableUsuarioId`, `regionTexto`, `codigoReunion`, `nivelClasificacion`, `origenDato`, `confidence`, `esValidadoHumano`, `notaPublicacionUrl`.

**Validaciones**

- Al menos un campo editable; rechazar campos desconocidos con `422 FIELD_NOT_EDITABLE` (patrón de `updateActor`).
- `codigoReunion` único si se cambia; `casoId`/`convocanteUnidadId` existentes o `null`.
- `tipoId` en `core.cat_tipos_reunion`; `nivelClasificacion` 1..3; `origenDato` en el CHECK.
- No permitir cambiar `id`, `created_by`, `archivado_*` por esta vía.

**Permisos / RLS / auditoría / idempotencia**

- Exigir `core.puede_editar()` y RLS de UPDATE.
- Auditar `antes`/`despues` en `audit.cambios`.
- `PATCH` es idempotente por naturaleza; opcionalmente aceptar `updatedAt` para control de concurrencia optimista.

#### 2.1.4 `DELETE /api/v1/reuniones/{id}` — archivar (baja lógica)

`core.reuniones_dialogo` tiene `archivado_en`, `archivado_por`, `motivo_archivo` (doc 14). No se propone `DELETE` físico porque `core.reunion_participantes.reunion_id` es `ON DELETE CASCADE` y se perdería la asistencia.

**Request**: `{ "motivo": "texto ≥ 10 caracteres" }` (o `?motivo=`).

**Comportamiento**

- `UPDATE core.reuniones_dialogo SET archivado_en = now(), archivado_por = usuarioId, motivo_archivo = motivo WHERE id = $1 AND archivado_en IS NULL`.
- Si ya estaba archivada, devolver `200` con `yaArchivada: true` (idempotente) o `204`.
- Exigir `core.puede_eliminar()` y nivel 3 (misma regla que el DELETE de participantes; confirmar RLS de `reuniones_dialogo`).
- Auditar en `audit.cambios`.

### 2.2 Participantes: actualizar, baja y reemplazo masivo

La tabla verificada es `core.reunion_participantes`:
`reunion_id`, `actor_uid`, `institucion_uid`, `cargo`, `asistio`;
PK `(reunion_id, actor_uid)`; FKs `reunion_id` → `core.reuniones_dialogo(id)` CASCADE,
`actor_uid` → `core.actores(actor_uid)`, `institucion_uid` → `core.actores(actor_uid)`.
RLS verificada en doc 14: INSERT/UPDATE nivel ≥ 2 + `puede_crear`/`puede_editar`;
DELETE nivel ≥ 3 + `puede_eliminar`; `sectorista` y `administrador` pueden eliminar.

#### 2.2.1 `PATCH /api/v1/reuniones/{reunionId}/participantes/{actorUid}`

**Request**

```json
{
  "cargo": "Presidente | null",
  "institucionUid": "uuid | null",
  "asistio": true
}
```

**Response `200`**

```json
{
  "reunionId": "uuid",
  "actorUid": "uuid",
  "cargo": "string | null",
  "institucionUid": "uuid | null",
  "asistio": true
}
```

**Validaciones**

- `reunionId` y `actorUid` UUID válidos; la reunión y el actor deben existir.
- Al menos un campo; `cargo` se recorta y se limita a 100 caracteres (como hace `vincularAsistentes`).
- `institucionUid` debe ser `null` o un `actor_uid` existente en `core.actores`; **un solo valor por fila** (no se admite lista).
- `asistio` booleano.
- Si no existe la fila `(reunion_id, actor_uid)`, `404 PARTICIPANTE_NO_ENCONTRADO`.

**Permisos / RLS / auditoría / idempotencia**

- Exigir `core.puede_editar()`; la RLS de UPDATE exige nivel ≥ 2.
- Auditar `antes`/`despues` en `audit.cambios`.
- `PATCH` idempotente.

#### 2.2.2 `DELETE /api/v1/reuniones/{reunionId}/participantes/{actorUid}`

**Response `204`** (sin cuerpo).

**Validaciones / permisos**

- Exigir `core.puede_eliminar()` y nivel 3; la RLS de DELETE lo impone.
- Si la fila no existe, devolver `204` idempotente o `404` (recomendado `204` para reintentos).
- Auditar en `audit.cambios`.
- Recalcular `core.reuniones_dialogo.asistencia_registrada`: si no quedan participantes, poner `false` (o `NULL` si se decide conservar el estado «sin dato»); si quedan, `true`.

#### 2.2.3 `PUT /api/v1/reuniones/{reunionId}/participantes` — reemplazo masivo

**Request**

```json
{
  "asistentes": [
    {
      "actorUid": "uuid",
      "cargo": "Presidente | null",
      "institucionUid": "uuid | null",
      "asistio": true
    }
  ]
}
```

**Response `200`**

```json
{
  "reunionId": "uuid",
  "total": 12,
  "vinculados": 10,
  "actualizados": 2,
  "eliminados": 1,
  "errores": []
}
```

**Reglas**

- Máximo 300 asistentes por envío (mismo tope que `vincularAsistentes`).
- Validar todos los `actorUid` e `institucionUid` antes de escribir; si se prefiere tolerancia por fila, usar SAVEPOINT como `vincularAsistentes` y devolver `errores[]`.
- Upsert de los enviados y **delete** de los que ya no están, en una sola transacción.
- Si hay bajas, exigir `core.puede_eliminar()` y nivel 3; si solo hay altas/actualizaciones, `core.puede_editar()`.
- `institucion_uid` es nullable y único por fila; no se impone unicidad entre filas.
- Actualizar `asistencia_registrada = true` si hay participantes; `false`/`NULL` si queda vacío.
- Auditar resumen en `audit.cambios` (o una fila por cambio si se requiere trazabilidad fina).
- Idempotencia: `PUT` es idempotente; aceptar `Idempotency-Key` opcional.

#### 2.2.4 Extensión de `GET /api/v1/reuniones/{id}/participantes`

Agregar a cada item `institucionUid` e `institucionNombre` (hoy solo devuelve `organizacion`, que mezcla `institucion_uid` con la membresía). Mantener `tieneTelefono` como metadato y no exponer el teléfono.

### 2.3 Asistencia de eventos (`core.evento_asistencia`)

**Decisión previa:** el doc 14 deja abierto si el workflow escribe en
`core.reunion_participantes` (reuniones), en `core.evento_asistencia` (eventos) o en
ambos. La UI tiene «Reuniones» y «Eventos y asistencia». Se recomienda **no hacer
doble escritura** sin una regla de negocio explícita.

Si se decide exponer escritura de eventos:

#### 2.3.1 `GET /api/v1/eventos/{eventoCanonicoId}/asistencia`

Lista filas de `core.evento_asistencia` para el evento:
`actorUid`, `asistio`, `organizacionId`, `cargo`, `nombreOriginal`, `fuente`, `creadoEn`.
No devolver `dni` en claro.

#### 2.3.2 `PUT /api/v1/eventos/{eventoCanonicoId}/asistencia`

**Request**

```json
{
  "asistentes": [
    {
      "actorUid": "uuid",
      "asistio": true,
      "organizacionId": "texto | null",
      "cargo": "texto | null",
      "nombreOriginal": "texto | null",
      "fuente": "MANUAL | WORKFLOW | ..."
    }
  ]
}
```

**Validaciones**

- `evento_canonico_id` debe existir en `core.evento`; `actor_uid` en `core.actores`.
- `organizacion_id` es `text` sin FK (doc 14); si se usa, documentar si referencia `core.institucion.clave`, `core.organizaciones.actor_uid` o texto libre. No convertirlo silenciosamente a UUID.
- **DNI:** `core.evento_asistencia.dni` es texto plano (doc 14). El endpoint **no debe aceptar `dni` en claro**. Opciones:
  1. No escribir `dni` en `evento_asistencia`; guardar DNI solo en `core.actor_datos_personales` (`dni_cifrado` + `dni_hmac`).
  2. Si se necesita búsqueda por DNI en eventos, agregar migración con `dni_hmac` (HMAC) y dejar `dni` solo para importación histórica; nunca exponerlo.
- Permisos: la tabla no tiene RLS (doc 14); exigir en la API `core.puede_crear()`/`puede_editar()`/`puede_eliminar()` según operación. Si se expone a más roles, habilitar RLS en migración.
- Auditar en `audit.cambios`.
- Idempotencia: `PUT` reemplaza el conjunto; `PATCH`/`DELETE` por `(evento_canonico_id, actor_uid)`.

#### 2.3.3 `PATCH` / `DELETE /api/v1/eventos/{eventoCanonicoId}/asistencia/{actorUid}`

- `PATCH`: `{ asistio?, organizacionId?, cargo?, nombreOriginal?, fuente? }`.
- `DELETE`: baja de la fila; exigir `puede_eliminar`.
- Mismas reglas de DNI y auditoría.

### 2.4 Lista de asistencia: subida, OCR/VLM/LLM, preview, matching y confirmación

#### 2.4.1 Estado actual y brecha

- La UI sube la foto con `POST /api/v1/adjuntos` (`entidadTipo='reunion'`, `entidadId=reunionId`, base64, máximo 20 MB) y luego llama `POST /api/v1/resultados/extraccion` con `{ reunionId, adjuntoId }`.
- `POST /api/v1/resultados/extraccion` solo lee el adjunto y llama a `AVISA_EXTRACCION_URL`; no persiste el resultado, no cachea, no hace matching, no crea actores/instituciones y no genera PDF.
- `core.documento_extraccion` existe (migración 49) con `tipo` CHECK `('ocr','temas')`, `estado` CHECK `('pendiente','en_proceso','listo','error','no_disponible')`, `resultado_json`, `texto`, `modelo`, `documento_id` FK a `core.documentos`. Sirve como caché si la lista se guarda como documento.

#### 2.4.2 Pipeline propuesto

```mermaid
flowchart TD
    A["Subida de foto/PDF"] --> B["Guardar binario (core.adjunto y/o core.documentos)"]
    B --> C{"¿Hash ya extraído?"}
    C -->|Sí, forzar=false| D["Devolver extracción cacheada"]
    C -->|No| E["OCR: texto y líneas"]
    E --> F["VLM: layout/tabla, columnas nombre/cargo/institución"]
    F --> G["LLM: normalizar nombres, cargos, instituciones y deduplicar"]
    G --> H["Guardar extracción en core.documento_extraccion"]
    H --> I["Matching contra core.actores / core.institucion / core.organizaciones / vw_institucion_contactos"]
    I --> J["Preview editable en el modal"]
    J --> K["Confirmar: crear actores/instituciones, upsert participantes, PDF"]
```

Reglas del pipeline:

- **No inventar datos:** si no hay motor configurado, devolver `disponible:false` y permitir edición manual (como hoy).
- **Trazabilidad:** guardar `motor`, `modelo`, `texto` OCR, `resultado_json` estructurado, `hash_sha256` del binario y `created_by`.
- **Caché:** clave = `hash_sha256` del binario + versión de pipeline/motor. Si `forzar=false` y existe extracción `listo`, devolverla sin reprocesar.
- **PII:** el OCR puede detectar DNI; no devolverlo en claro a la UI sin autorización. Devolver `dniDetectado: true` o enmascarado; si se necesita el valor, usar `POST /api/v1/actors/pii` con motivo auditado.
- **Límites:** máximo 20 MB (lista blanca de `core.documento_lista_blanca`); imágenes `image/jpeg`, `image/png`, `image/webp` y PDF `application/pdf` según la lista blanca existente.

#### 2.4.3 `POST /api/v1/reuniones/{id}/lista-asistencia/archivo` (o reutilizar `/adjuntos`)

**Request** (base64, mismo patrón que `/adjuntos`):

```json
{
  "nombre": "lista-asistencia.jpg",
  "mime": "image/jpeg",
  "descripcion": "Foto de la lista de asistencia",
  "contenidoBase64": "..."
}
```

**Response `201`**

```json
{
  "adjuntoId": "uuid",
  "documentoId": "uuid | null",
  "hashSha256": "hex",
  "mime": "image/jpeg",
  "tamanoBytes": 123456,
  "previewUrl": "/api/v1/adjuntos/{adjuntoId}/contenido"
}
```

- Validar reunión existente, MIME en lista blanca, tamaño ≤ 20 MB, rol con `puede_editar`.
- Si se guarda también como `core.documentos`, usar `reunion_id`, `nivel_clasificacion=2`, `origen_dato='WORKFLOW'` (decisión de `tipo_id` en §4).
- Idempotencia: si el mismo `hash_sha256` ya existe para la reunión, devolver el existente salvo `forzar=true`.

#### 2.4.4 `POST /api/v1/reuniones/{id}/lista-asistencia/extraer`

**Request**

```json
{
  "adjuntoId": "uuid | null",
  "documentoId": "uuid | null",
  "motor": "auto | ocr | vlm | llm",
  "forzar": false
}
```

**Response `200`**

```json
{
  "extraccionId": "uuid",
  "estado": "listo | no_disponible | error",
  "motor": "ocr+vlm+llm | null",
  "modelo": "string | null",
  "asistentes": [
    {
      "filaId": "string",
      "nombreOriginal": "Quispe Ramos, Juan Carlos",
      "cargo": "Presidente | null",
      "institucionTexto": "MINSA | null",
      "dniDetectado": true,
      "confianza": 0.92,
      "pagina": 1,
      "bbox": [0, 0, 0, 0]
    }
  ],
  "textoOcr": "string | null",
  "nota": "string | null"
}
```

- Validar que el adjunto/documento pertenece a la reunión.
- Persistir en `core.documento_extraccion` (requiere ampliar CHECK de `tipo` o usar `tipo='ocr'` con `resultado_json` estructurado; ver §3).
- Permisos: `puede_editar`; auditar ejecución (usuario, motor, hash, duración) si se considera acceso relevante.
- Idempotencia: por hash + motor; `forzar=true` crea nueva fila de extracción.

#### 2.4.5 `POST /api/v1/reuniones/{id}/lista-asistencia/matching`

**Request**

```json
{
  "filas": [
    {
      "filaId": "string",
      "nombreOriginal": "string",
      "cargo": "string | null",
      "institucionTexto": "string | null",
      "dniDetectado": true
    }
  ]
}
```

**Response `200`**

```json
{
  "filas": [
    {
      "filaId": "string",
      "candidatos": [
        {
          "tipo": "actor | organizacion | institucion | contacto",
          "id": "uuid | string",
          "nombre": "string",
          "cargo": "string | null",
          "institucion": "string | null",
          "score": 0.87,
          "motivos": ["nombre_normalizado", "alias"]
        }
      ],
      "decisionSugerida": "existente | nuevo | duplicado | omitido"
    }
  ]
}
```

**Fuentes de matching verificadas**

- `core.actores` (personas y organizaciones; `nombre_actual`, `abreviatura`, `cargo_actual`, `email_contacto`, `activo`).
- `core.actor_alias` (`actor_uid`, `alias`, `tipo` en `ALIAS|ABREVIATURA|CARGO|NOMBRE_HISTORICO|SOBRENOMBRE`; UNIQUE `(actor_uid, alias)`).
- `core.actor_datos_personales` (`dni_hmac` para comparar DNI sin descifrar; `dni_cifrado` solo con autorización PII).
- `core.organizaciones` (`actor_uid`, `razon_social`, `ruc`, OSPA).
- `core.institucion` (`clave`, `siglas`, `nombre`, `tipo`, `entidad_id`, `unidad_organica_id`).
- `core.vw_institucion_contactos` (`institucion_id`, `actor_uid`, `nombre_actual`, `cargo_actual`, `email_contacto`, `telefono_contacto`, `activo`).

**Reglas**

- No escribir en la base; solo propuestas.
- Si hay DNI detectado, comparar por `dni_hmac` (no descifrar) y no devolver el DNI.
- Para instituciones, normalizar siglas/nombre y comparar contra `core.institucion.siglas`/`nombre` y `core.entidades`.
- Devolver candidatos ordenados por `score`; la decisión final es humana.

#### 2.4.6 `POST /api/v1/reuniones/{id}/lista-asistencia/confirmar`

**Request**

```json
{
  "filas": [
    {
      "nombre": "Quispe Ramos, Juan Carlos",
      "cargo": "Presidente",
      "actorId": "uuid | null",
      "institucionUid": "uuid | null",
      "omitido": false,
      "crearActor": {
        "naturaleza": "persona | organizacion",
        "nombre": "string",
        "tipo": "Actor público | Actor social | Actor privado",
        "funcion": "Principal | Secundario | Tercero imparcial | No determinado",
        "cargo": "string | null",
        "dni": "string | null",
        "telefono": "string | null",
        "email": "string | null",
        "region": "string | null",
        "organizacionUid": "uuid | null"
      },
      "crearInstitucion": {
        "tipo": "entidad | unidad",
        "siglas": "string",
        "nombre": "string",
        "nivel": "Nacional | Regional | Local",
        "estado": "Activo | Inactivo",
        "entidadId": 1,
        "unidadOrganicaId": 2,
        "padreId": "uuid | null"
      }
    }
  ],
  "generarPdf": true,
  "tipoDocumento": "lista_asistencia | ayuda_memoria | relatoria"
}
```

**Comportamiento transaccional**

1. Validar reunión, filas y permisos.
2. Para cada fila con `crearActor`, invocar la lógica de `createActor` (misma validación de DNI/RUC/email/teléfono, cifrado PII, auditoría). Para `crearInstitucion`, invocar el alta de §2.8.
3. Upsert en `core.reunion_participantes` (`reunion_id`, `actor_uid`, `cargo`, `institucion_uid`, `asistio`).
4. Si `generarPdf`, generar el PDF y persistirlo en `core.documentos` (§2.7).
5. Actualizar `core.reuniones_dialogo.asistencia_registrada = true`.
6. Auditar resumen en `audit.cambios`.
7. Devolver `{ reunionId, items, resumen: { total, vinculados, creados, omitidos, errores }, documentoId?, pdfUrl? }`.

**Permisos**

- `crearActor`/`crearInstitucion`: `core.puede_crear()`.
- Upsert de participantes: `core.puede_editar()`.
- Si se eliminan participantes existentes: `core.puede_eliminar()` y nivel 3.
- PII (DNI/teléfono/email de persona): autorización `pii` (nivel 3) y cifrado; nunca devolver en claro.

**Idempotencia**

- Aceptar `Idempotency-Key`; guardar la clave en `audit.cambios` o en una tabla de idempotencia (decisión). Evitar crear dos actores por reintento: si `actorId` ya viene resuelto, no crear; si `crearActor` se repite, buscar por DNI HMAC/nombre normalizado antes de crear.

#### 2.4.7 `GET /api/v1/reuniones/{id}/lista-asistencia/preview`

Devuelve el estado actual para reabrir el modal sin reprocesar:
`{ reunion, adjunto, extraccion, filasConMatching, documentoPdf? }`.
Puede componerse en el cliente con los endpoints anteriores; si se implementa, debe ser solo lectura y respetar RLS/PII.

### 2.5 Programar reunión: correo, WhatsApp y Google Meet

#### 2.5.1 Estado actual

- `POST /api/v1/mensajes/correo` envía correo institucional con `destinatario`, `asunto`, `cuerpo`; no usa plantillas ni datos de la reunión; no registra envíos.
- WhatsApp no tiene envío automático: `MensajePanelComponent` genera enlaces `https://wa.me/<telefono>?text=<mensaje>` y `mailto:` en el cliente. El teléfono se obtiene con `POST /api/v1/actors/pii` (motivo «Enviar mensaje»).
- No existe integración con Google Calendar/Meet.

#### 2.5.2 `POST /api/v1/reuniones/{id}/programar`

**Request**

```json
{
  "fecha": "2026-12-30",
  "hora": "10:00",
  "duracionMinutos": 60,
  "lugar": "Sala de reuniones | null",
  "asunto": "Convocatoria: Reunión de coordinación",
  "mensaje": "Texto opcional; si se omite se usa la plantilla por defecto",
  "canales": ["correo", "whatsapp"],
  "destinatarios": ["uuid", "uuid"],
  "crearMeet": true,
  "enviarAhora": true
}
```

**Response `200`**

```json
{
  "reunion": { "id": "uuid", "fecha": "2026-12-30T10:00:00-05:00", "programada": true, "lugar": "..." },
  "meet": { "url": "https://meet.google.com/...", "eventoId": "..." },
  "envios": [
    { "actorId": "uuid", "canal": "correo", "estado": "enviado | error | enlace", "error": null },
    { "actorId": "uuid", "canal": "whatsapp", "estado": "enlace", "url": "https://wa.me/..." }
  ]
}
```

**Validaciones**

- Reunión existente; `fecha`/`hora` futuras en `America/Lima`; `duracionMinutos` entre 15 y 480 (si se agrega la columna; ver §3).
- `destinatarios`: si se omite, usar los participantes de `core.reunion_participantes`; si se envía, validar `actor_uid` existentes.
- `canales`: subconjunto de `correo`, `whatsapp`.
- `crearMeet`: requiere configuración de Google; si no está configurada, devolver `503 CONFIG_MISSING` o `meet: null` con aviso (decisión).
- `lugar`: si se envía, actualizar `core.reuniones_dialogo.lugar`.
- `fecha`: actualizar `core.reuniones_dialogo.fecha`; `programada = true`.
- Si `crearMeet`, guardar `meet_url`/`meet_evento_id` (requiere migración §3).

**Plantilla por defecto propuesta**

```text
Asunto: Convocatoria: {titulo}

Estimado/a {nombre}:

Se le convoca a la reunión «{titulo}» el {fecha} a las {hora} (hora de Lima),
en {lugar}. Duración estimada: {duracionMinutos} minutos.

Enlace de videoconferencia: {meetUrl}

Saludos cordiales,
{convocante}
```

**Correo**

- Reutilizar `enviarCorreoInstitucional` de `lib/mail/gmail.ts` (verificado en `POST /api/v1/mensajes/correo`).
- Enviar uno por destinatario; respetar el límite de 10/min por usuario o mover el límite a un servicio de cola (decisión).
- Registrar resultado por destinatario en la respuesta; si se requiere trazabilidad persistente, crear tabla de envíos (propuesta §3).

**WhatsApp**

- Opción A (recomendada si no hay WhatsApp Business API): devolver enlaces `wa.me` por destinatario con el texto de la plantilla; estado `enlace`; no afirmar «enviado».
- Opción B: integrar WhatsApp Business Cloud API (requiere `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, plantillas aprobadas); enviar y registrar estado. Decisión pendiente.

**Permisos / auditoría / idempotencia**

- Exigir `core.puede_editar()`; auditar cambios de reunión y envíos.
- `Idempotency-Key` para evitar doble envío; opcionalmente guardar `envio_id` y no reenviar si ya existe para la misma reunión/fecha/versión.

#### 2.5.3 Google Meet

- No existe integración en el repositorio. Se propone módulo `lib/google/calendar.ts` con:
  - Credenciales por variables de entorno (OAuth de usuario o service account con delegación; decisión).
  - `crearEventoConMeet({ titulo, inicio, fin, descripcion, invitados })` que llame a Google Calendar API con `conferenceData.createRequest`.
  - Devolver `{ eventoId, meetUrl, htmlLink }`.
- Riesgos: permisos de calendario, cuota, expiración de tokens, privacidad de invitados. No guardar tokens en la base sin cifrado.

### 2.6 Iniciar reunión ahora: correo + Google Meet

#### 2.6.1 `POST /api/v1/reuniones/{id}/iniciar`

**Request**

```json
{
  "crearMeet": true,
  "notificar": true,
  "canales": ["correo", "whatsapp"],
  "asunto": "string | null",
  "mensaje": "string | null"
}
```

**Response `200`**

```json
{
  "reunion": {
    "id": "uuid",
    "fecha": "2026-12-29T15:30:00-05:00",
    "programada": false
  },
  "meet": { "url": "https://meet.google.com/...", "eventoId": "..." },
  "envios": [
    { "actorId": "uuid", "canal": "correo", "estado": "enviado | error", "error": null }
  ]
}
```

**Comportamiento**

1. Validar reunión y permisos (`core.puede_editar()`).
2. Si `crearMeet`, crear evento/Meet con inicio `now()` y duración por defecto (p. ej. 60 min; decisión).
3. Actualizar `core.reuniones_dialogo`: `fecha = now()`, `programada = false`, `updated_at = now()`, y `meet_url` si aplica.
4. Si `notificar`, enviar correo a participantes con el enlace Meet (y WhatsApp según canal).
5. Auditar en `audit.cambios`.
6. Devolver reunión, Meet y resultado de envíos.

**Idempotencia**

- Si la reunión ya tiene `programada = false`, devolver `409 REUNION_YA_INICIADA` o `200` con `yaIniciada: true` y no reenviar correos salvo `forzar=true`.
- Mantener `PATCH /api/v1/reuniones/{id}` con cuerpo vacío como alias compatible de «iniciar» sin Meet/correo, o deprecarlo tras migrar la UI.

### 2.7 PDF en `core.documentos`

#### 2.7.1 Estado actual

- `createDocument` inserta en `core.documentos` solo:
  `tipo_id`, `codigo`, `caso_id`, `titulo`, `fecha`, `resumen_ejecutivo`, `estado`,
  `contenido_json`, `url_pdf`, `url_lista`, `url_foto`, `origen_dato='MANUAL'`.
- No acepta `reunion_id`, `nivel_clasificacion`, `origen_dato`, `confidence`,
  `es_validado_humano`, ni binario (`contenido`, `mime`, `tamano_bytes`, `hash_sha256`).
- `saveDocumentArchivo` sí guarda binario/hash y versiona, pero requiere un documento ya creado.
- No existe `cat_tipos_documento` con código `lista_asistencia`; los documentos con `url_lista` usan `tipo_id=10` (`ayuda_memoria`, 12 filas) y `tipo_id=11` (`relatoria`, 2 filas) (doc 14).

#### 2.7.2 `POST /api/v1/reuniones/{id}/lista-asistencia/pdf`

**Request**

```json
{
  "titulo": "Lista de asistencia — Reunión ...",
  "fecha": "2026-12-30",
  "tipoDocumento": "lista_asistencia | ayuda_memoria | relatoria",
  "nivelClasificacion": 2,
  "origenDato": "WORKFLOW",
  "confidence": 1.0,
  "esValidadoHumano": true,
  "generarDesdeParticipantes": true,
  "contenidoBase64": "opcional, si el PDF ya viene generado"
}
```

**Response `201`**

```json
{
  "documentoId": "uuid",
  "codigo": "RED-2026-001",
  "tipoId": 10,
  "reunionId": "uuid",
  "nivelClasificacion": 2,
  "estado": "Cargado",
  "origenDato": "WORKFLOW",
  "mime": "application/pdf",
  "tamanoBytes": 123456,
  "hashSha256": "hex",
  "urlPdf": "/api/v1/documents/{id}/archivo"
}
```

**Reglas**

- `reunion_id` obligatorio y existente; `nivel_clasificacion = 2` (decisión del usuario en doc 14).
- `tipo_id`: resolver por código en `core.cat_tipos_documento`; si se crea `lista_asistencia`, usar ese; si no, decidir entre 10/11/15 (ver §4).
- `origen_dato`: `WORKFLOW` para generado por el flujo, `MANUAL` si lo sube una persona; respetar CHECK.
- `estado`: usar un literal aceptado por la UI/repositorio (`Cargado`, `Activo`, `Emitido`, etc.; `core.documentos.estado` no tiene CHECK, pero `documents.ts` valida `ESTADOS_DOCUMENTO` en `createDocument`/`updateDocument`).
- `contenido_json`: guardar snapshot de participantes (`actor_uid`, nombre, cargo, institución, asistio) para trazabilidad.
- `contenido`, `mime`, `tamano_bytes`, `hash_sha256`: guardar el PDF en `bytea` y calcular SHA-256; usar `saveDocumentArchivo` o insertar en la misma transacción.
- `url_pdf`/`url_lista`/`url_foto`: si se usa URL en lugar de bytea, documentar; el patrón actual prefiere `bytea` + `/archivo`.
- Permisos: `core.puede_crear()` y RLS INSERT de `core.documentos` (nivel ≥ 2); si se reemplaza, `core.puede_editar()`.
- Auditoría en `audit.cambios`.
- Idempotencia: por `(reunion_id, tipo_id, hash_sha256)`; si ya existe el mismo PDF, devolver el existente salvo `forzar=true`.

#### 2.7.3 Extensión de `POST /api/v1/documents`

Alternativa más general: extender `createDocument` para aceptar opcionalmente
`reunionId`, `nivelClasificacion`, `origenDato`, `confidence`, `esValidadoHumano`,
`contenidoBase64`, `mime`, `nombreArchivo`. Debe ser retrocompatible: si no se envían,
mantener los valores actuales (`origen_dato='MANUAL'`, sin `reunion_id`). Validar que
`reunionId` exista y que `nivelClasificacion` respete la RLS.

### 2.8 Instituciones y contactos

#### 2.8.1 Estado actual

- `core.institucion` (157 filas) tiene: `id`, `clave` UNIQUE, `entidad_id` FK
  `core.entidades`, `unidad_organica_id` FK `core.cat_unidades_organicas`, `siglas`,
  `nombre`, `tipo` CHECK `entidad|unidad`, `padre_id` FK `core.institucion`, `estado`,
  `creado_en` (migración 106 + doc 14).
- `core.vw_institucion_contactos` (115 filas) une `core.institucion` (`tipo='entidad'`)
  con `core.entidades` y `core.actores` (`tipo_actor_id` = `Actor público`) cuyo
  `email_contacto` termina en `<siglas>.gob.pe` (migración 106 + doc 14).
- Solo existen `GET /instituciones` y `GET /instituciones/{id}/contactos`.

#### 2.8.2 `POST /api/v1/instituciones`

**Request**

```json
{
  "tipo": "entidad | unidad",
  "siglas": "MINSA",
  "nombre": "Ministerio de Salud",
  "nivel": "Nacional | Regional | Local",
  "estado": "Activo | Inactivo",
  "entidadId": 1,
  "unidadOrganicaId": 2,
  "padreId": "uuid | null"
}
```

**Comportamiento propuesto**

- Si `tipo='entidad'`: crear fila en `core.entidades` con `siglas`, `nombre`, `nivel`,
  `estado` (columnas verificadas en doc 14 para `nivel`/`estado`; confirmar el resto
  de columnas reales de `core.entidades` antes de implementar) y luego insertar en
  `core.institucion` con `clave = 'entidad:' || id`, `entidad_id = id`, `tipo='entidad'`.
- Si `tipo='unidad'`: crear fila en `core.cat_unidades_organicas` con `entidad_id`,
  `siglas`, `nombre_completo`, `estado`, `padre_id` (columnas usadas en migración 106)
  y luego insertar en `core.institucion` con `clave = 'unidad:' || id`,
  `unidad_organica_id = id`, `tipo='unidad'`, `padre_id` resuelto a la institución
  padre (unidad o entidad).
- Validar `siglas`/`nombre` no vacíos; `clave` única; `padre_id` existente; `entidad_id`
  existente; `nivel` en `Nacional|Regional|Local`; `estado` en `Activo|Inactivo`.
- Permisos: `core.puede_crear()`; auditar en `audit.cambios`.
- Idempotencia: si ya existe `clave` o `(tipo, siglas, entidad_id)`, devolver la
  existente o `409` según decisión.
- **Grant pendiente:** `migration/106` solo concede `SELECT` a `avisa_app` sobre
  `core.institucion`; para escribir se necesita `INSERT/UPDATE/DELETE` o una función
  `SECURITY DEFINER` con control de permisos (ver §3).

#### 2.8.3 `PATCH /api/v1/instituciones/{id}` y baja lógica

- `PATCH`: actualizar `siglas`, `nombre`, `estado`, `padre_id`; sincronizar la fila
  origen en `core.entidades`/`core.cat_unidades_organicas`; validar unicidad; auditar.
- Baja: no hay `anulado_en` en `core.institucion`; usar `estado='Inactivo'` (baja
  lógica) en lugar de `DELETE`, para no romper `vw_institucion_contactos` ni FKs.
  Exigir `core.puede_editar()`; auditar.

#### 2.8.4 `POST /api/v1/instituciones/{id}/contactos`

**Request**

```json
{
  "nombre": "Juan Pérez",
  "cargo": "Director",
  "email": "juan.perez@minsa.gob.pe",
  "telefono": "999999999",
  "dni": "12345678",
  "tipoActor": "Actor público",
  "funcion": "Principal"
}
```

**Comportamiento**

- Crear actor con la lógica de `createActor` (`naturaleza='persona'`, `tipo='Actor público'`,
  `funcion` en `core.cat_roles_actor`: 1 Principal, 2 Secundario, 3 Tercero imparcial,
  7 No determinado).
- **Brecha verificada:** `createActor` guarda el `email` de una persona en
  `core.actor_datos_personales.email_cifrado`, no en `core.actores.email_contacto`.
  `core.vw_institucion_contactos` filtra por `core.actores.email_contacto`. Por tanto,
  un contacto nuevo con email PII **no aparecerá** en la vista de contactos salvo que:
  1. se guarde también `email_contacto` público (decisión de privacidad), o
  2. se ajuste la vista/consulta para considerar el email cifrado (no viable en SQL
     sin descifrar), o
  3. se defina que los contactos institucionales son datos públicos y se escriba
     `email_contacto` explícitamente.
- Validar dominio `<siglas>.gob.pe` si se quiere que aparezca en la vista; si no,
  documentar que el contacto existe pero no se lista por dominio.
- Permisos: `core.puede_crear()` + autorización PII si se envían DNI/teléfono/email
  personales; cifrado y auditoría.

### 2.9 Fusión de actores

#### 2.9.1 Estado actual verificado

- `core.actor_fusion` (134 filas): `id`, `actor_origen_id`, `actor_destino_id`,
  `detalle` jsonb, `fusionado_por`, `created_at`; CHECK `actor_origen_id <> actor_destino_id`;
  FKs a `core.actores(actor_uid)` **sin ON DELETE (NO ACTION)**; sin RLS (doc 14).
- No existe `PROCEDURE`/`FUNCTION` de fusión en Neon (doc 14).
- `fusionarActor` en `lib/db/repos/actors.ts`:
  - Reasigna `core.casos_actores`, `core.demandas_actores`, `core.alertas_actores`,
    `core.documento_actores` y `core.actor_membresia` (si misma naturaleza).
  - Inserta en `core.actor_fusion`.
  - Marca `core.actores.activo = false` en el origen (no borra).
  - Audita en `audit.cambios`.
- Hay ~40 FKs a `core.actores(actor_uid)` en varios esquemas; muchas `NO ACTION`
  bloquearían un `DELETE` (doc 14). Ejemplos: `core.reunion_participantes` (`actor_uid`
  e `institucion_uid`), `core.evento_asistencia` (CASCADE), `core.actor_alias` (CASCADE),
  `core.actor_datos_personales` (CASCADE), `core.organizaciones` (CASCADE),
  `core.actor_membresia`, `core.actor_fusion` (NO ACTION), `core.casos_actores`,
  `core.demandas_actores`, `core.alertas_actores`, `core.documento_actores`,
  `core.mesa_miembros`, `core.compromiso_*`, `kag.*`, `territorio.*`.

#### 2.9.2 Procedimiento propuesto `core.fusionar_actor(...)`

**Firma propuesta**

```sql
core.fusionar_actor(
  p_origen uuid,
  p_destino uuid,
  p_motivo text,
  p_parametros jsonb default '{}'::jsonb
) returns jsonb
```

**Parámetros de control (`p_parametros`)**

```json
{
  "modo": "fusion | baja",
  "campos": {
    "nombre": "destino | origen | <valor>",
    "abreviatura": "destino | origen | <valor>",
    "cargo": "destino | origen | <valor>",
    "email": "destino | origen | <valor>",
    "telefono": "destino | origen | <valor>",
    "region": "destino | origen | <valor>"
  },
  "alias": "copiar | ignorar",
  "pii": "destino | origen | combinar",
  "membresias": "copiar | ignorar",
  "organizacion": "destino | origen | combinar",
  "idempotencyKey": "string | null"
}
```

**Pasos del procedimiento**

1. **Validaciones de entrada**
   - `p_origen` y `p_destino` UUID válidos, distintos, existentes en `core.actores`.
   - `p_motivo` no vacío (mínimo 10 caracteres, como el endpoint actual).
   - Permisos: `core.puede_eliminar()` y nivel 3 (`core.rol_actual()`/`core.clasificacion_max()`);
     solo `sectorista` y `administrador` cumplen (doc 14).
   - Bloquear ambas filas con `SELECT ... FOR UPDATE` para evitar carreras.
2. **Idempotencia**
   - Si `p_parametros->>'idempotencyKey'` ya existe en `core.actor_fusion.detalle`,
     devolver el resumen existente sin reaplicar.
   - Si el origen ya está inactivo y existe una fusión previa con el mismo destino,
     devolver `409` o el resumen existente (decisión).
3. **Reasignación de FKs**
   - Inventariar las FKs reales con `pg_constraint` (no asumir la lista de ~40).
   - Para cada tabla/columna que referencia `core.actores(actor_uid)`:
     - Si no hay conflicto de PK/UNIQUE: `UPDATE ... SET col = p_destino WHERE col = p_origen`.
     - Si hay conflicto (p. ej. `core.reunion_participantes` PK `(reunion_id, actor_uid)`,
       `core.evento_asistencia` PK `(evento_canonico_id, actor_uid)`,
       `core.actor_alias` UNIQUE `(actor_uid, alias)`,
       `core.actor_membresia` unicidad lógica, `core.organizaciones` PK `actor_uid`):
       fusionar la fila del origen en la del destino según reglas de negocio y luego
       borrar la fila del origen.
   - Casos específicos verificados:
     - `core.reunion_participantes`: reasignar `actor_uid` y también `institucion_uid`
       si el origen se usaba como institución; en conflicto de PK, conservar la fila
       del destino y combinar `cargo`/`asistio` (decisión: `asistio = destino.asistio OR origen.asistio`).
     - `core.evento_asistencia`: reasignar `actor_uid`; en conflicto, conservar la fila
       del destino y combinar `asistio`/`cargo`/`nombre_original`/`fuente`; no copiar
       `dni` en claro.
     - `core.actor_alias`: copiar alias del origen al destino con
       `ON CONFLICT (actor_uid, alias) DO NOTHING`; luego borrar los del origen.
     - `core.actor_datos_personales`: fusionar PII según `p_parametros->>'pii'`
       (preferir destino, origen o combinar campos no nulos); mantener `nivel_clasificacion=3`,
       `dni_hmac` coherente con `dni_cifrado`.
     - `core.organizaciones`: si ambos son organizaciones, fusionar RUC/OSPA según
       parámetros; si el destino no es organización, decidir si se rechaza o se
       convierte (no hacerlo implícitamente).
     - `core.actor_membresia`: reasignar `persona_uid`/`organizacion_uid`; evitar
       auto-membresía (`persona_uid = organizacion_uid`) y duplicados.
     - `core.actor_fusion`: ver paso 5.
     - `core.actores.organizacion_ancla_uid` (si es FK a `core.actores`): reasignar
       al destino; verificar en el inventario real.
4. **Actualización de campos del destino**
   - Aplicar `p_parametros->'campos'` sobre `core.actores` (nombre, abreviatura, cargo,
     email, teléfono, región, etc.) con validaciones equivalentes a `updateActor`.
   - Si se actualizan campos PII, cifrar y auditar sin exponer valores.
5. **Registro de fusión y `core.actor_fusion`**
   - Insertar en `core.actor_fusion` con `detalle` que incluya: motivo, parámetros,
     reasignados por tabla, conflictos resueltos, campos actualizados, `idempotencyKey`.
   - **Problema de FK NO ACTION:** si se va a borrar el origen, las filas existentes
     de `core.actor_fusion` que lo referencian bloquean el `DELETE`. Soluciones:
     - (Recomendada) migrar `actor_origen_id`/`actor_destino_id` a nullable con
       `ON DELETE SET NULL` y conservar el id original en `detalle`; o
     - borrar/actualizar las filas de `actor_fusion` antes del `DELETE` (pierde
       trazabilidad); o
     - mantener `modo='baja'` (no borrar) como comportamiento por defecto.
6. **Baja o borrado del origen**
   - `modo='baja'`: `UPDATE core.actores SET activo=false, updated_by=usuario WHERE actor_uid=p_origen`.
   - `modo='fusion'`: `DELETE FROM core.actores WHERE actor_uid=p_origen` solo después
     de reasignar todas las FKs y resolver `actor_fusion`; si queda alguna FK
     `NO ACTION`, el `DELETE` falla y se revierte la transacción.
7. **Auditoría**
   - Insertar en `audit.cambios` (`tabla='core.actores'`, `accion='UPDATE'` o `'DELETE'`,
     `antes`/`despues`, `motivo`, `reasignados`, `modo`).
8. **Retorno**
   - `jsonb` con `{ origenId, destinoId, modo, reasignados: { tabla: n }, conflictos, camposActualizados, fusionId, actorEliminado }`.

**Seguridad del procedimiento**

- `SECURITY DEFINER` con `SET search_path = pg_catalog, core` (patrón de
  `core.siguiente_codigo_reunion_ministerial` en `migration/67`).
- `REVOKE ALL ... FROM PUBLIC; GRANT EXECUTE ... TO avisa_app;`.
- No confiar en parámetros para nombres de tabla/columna; usar SQL estático o
  `format('%I')` con lista blanca.
- Auditar siempre, incluso si falla la validación de permisos (o al menos registrar
  intento si se decide).

#### 2.9.3 Endpoint HTTP

Mantener `POST /api/v1/actors/{uid}/fusion` con el contrato actual
`{ destinoId, motivo }` y extenderlo opcionalmente con `parametros`:

```json
{
  "destinoId": "uuid",
  "motivo": "texto ≥ 10 caracteres",
  "parametros": {
    "modo": "fusion | baja",
    "campos": { "...": "..." },
    "alias": "copiar | ignorar",
    "pii": "destino | origen | combinar"
  }
}
```

- Si `parametros` se omite, conservar el comportamiento actual (`modo='baja'`,
  reasignación de los 4 puentes + membresías) o delegar al procedimiento con
  `modo='baja'` (decisión de compatibilidad).
- La respuesta debe incluir `reasignados` por tabla y `modo`.

---

## 3. Cambios de BD y migraciones necesarios

> Prioridad: **P0** bloquea el flujo principal; **P1** necesario para completar el
> alcance; **P2** mejora/opcional. Todas las migraciones deben ser aditivas e
> idempotentes, con `INSERT INTO core.migracion_log` al final.

| # | Cambio propuesto | Prioridad | Depende de | Detalle |
|---|---|---|---|---|
| M1 | `core.reuniones_dialogo`: agregar `meet_url text`, `meet_evento_id text`, `duracion_minutos integer` (y opcionalmente `modalidad varchar(20)`). | P1 | Decisión Google Meet | Necesario para guardar el enlace de videoconferencia y la duración de la reunión programada/iniciada. Verificar si `updated_at` ya existe (el código lo usa en `iniciarReunion`). |
| M2 | `core.cat_tipos_documento`: insertar tipo `lista_asistencia` (o decidir usar 10/11/15). | P0 | Decisión §4 | No existe tipo `lista_asistencia`; los documentos con `url_lista` usan 10 (`ayuda_memoria`) y 11 (`relatoria`). Insertar con `id = max(id)+1`, `codigo='lista_asistencia'`, `nombre='Lista de asistencia'`, `anexo_numero=null`, `ON CONFLICT DO NOTHING`. |
| M3 | `core.documento_extraccion`: ampliar CHECK de `tipo` para incluir `lista_asistencia` (o usar `ocr` + `resultado_json`). | P1 | M2 | El CHECK actual es `('ocr','temas')` (migración 49). Si se usa un tipo nuevo, migrar el CHECK; si se reutiliza `ocr`, documentar el shape de `resultado_json`. |
| M4 | `core.documentos`: sin cambios de columnas para el PDF; confirmar `reunion_id`, `nivel_clasificacion`, `origen_dato`, `contenido`, `mime`, `tamano_bytes`, `hash_sha256` (ya existen). | P0 | — | Solo se requiere extender la API (`createDocument`) para escribir esos campos; no hace falta migración salvo índices. Opcional: índice `(reunion_id, tipo_id)` para listar PDFs por reunión. |
| M5 | `core.reuniones_dialogo`: verificar/definir RLS y grants de `avisa_app` para INSERT/UPDATE/DELETE. | P0 | Verificación Neon | El doc 14 no documenta RLS de `reuniones_dialogo`; si no existe, crear políticas con `core.puede_crear/editar/eliminar` y `nivel_clasificacion <= core.clasificacion_max()`. |
| M6 | `core.reunion_participantes`: sin cambios de esquema (RLS ya verificada). Opcional: trigger de auditoría o `updated_at`/`updated_by`. | P1 | — | La API puede auditar en `audit.cambios`; un trigger daría trazabilidad también a escrituras fuera de la API. |
| M7 | `core.evento_asistencia`: habilitar RLS y políticas si se expone escritura; revisar `dni` texto plano. | P1 | Decisión eventos | La tabla no tiene RLS (doc 14). Si se escribe desde la API con roles, añadir RLS o mantener control en API. Para DNI: no escribir en claro; opcionalmente agregar `dni_hmac char(64)` y dejar `dni` solo para legado. |
| M8 | `core.evento_asistencia`: verificar grants de `avisa_app` (migración 105 solo concede SELECT; doc 14 dice CRUD). | P0 | Verificación Neon | Si solo hay SELECT, conceder INSERT/UPDATE/DELETE o usar función `SECURITY DEFINER`. |
| M9 | `core.institucion`: conceder INSERT/UPDATE/DELETE a `avisa_app` o crear función `core.crear_institucion(...)`/`core.actualizar_institucion(...)` `SECURITY DEFINER` con `core.puede_crear/editar`. | P1 | Decisión alta instituciones | Migración 106 solo concede SELECT (doc 14 dice CRUD). Además, el alta debe sincronizar `core.entidades`/`core.cat_unidades_organicas`. |
| M10 | `core.vw_institucion_contactos`: revisar si debe considerar contactos con email PII cifrado o si se exige `email_contacto` público. | P1 | Decisión privacidad | La vista usa `core.actores.email_contacto`; `createActor` guarda el email de personas en `core.actor_datos_personales.email_cifrado`. Sin cambio, los contactos nuevos con email PII no aparecen. |
| M11 | `core.actor_fusion`: hacer `actor_origen_id`/`actor_destino_id` nullable y cambiar FKs a `ON DELETE SET NULL` (o decidir no borrar nunca actores fusionados). | P0 | Fusión con DELETE | Las FKs actuales son `NO ACTION` (doc 14) y bloquean el `DELETE` del origen. Si se conserva `modo='baja'`, no es obligatorio; si se quiere `DELETE` real, es obligatorio. |
| M12 | Crear `core.fusionar_actor(p_origen uuid, p_destino uuid, p_motivo text, p_parametros jsonb)` `SECURITY DEFINER`, `search_path` endurecido, con control de `core.puede_eliminar()` y nivel 3. | P0 | M11 + inventario FKs | Implementa la reasignación completa, fusión de alias/PII/membresías/organización, registro en `core.actor_fusion`, baja o delete y auditoría. |
| M13 | Inventario de FKs a `core.actores(actor_uid)` y reglas de conflicto por tabla. | P0 | — | Consultar `pg_constraint` en Neon; documentar tabla/columna/acción (`CASCADE`/`NO ACTION`) y definir merge para PK/UNIQUE. No asumir solo las ~40 citadas en doc 14. |
| M14 | `core.documentos`: opcional `evento_canonico_id` FK a `core.evento` si el PDF de lista de asistencia también debe enlazarse a eventos. | P2 | Decisión eventos | Hoy `reunion_id` apunta a `core.reuniones_dialogo`; no hay FK a `core.evento` (doc 14). Si el workflow escribe eventos, decidir si se agrega columna o se usa `contenido_json`. |
| M15 | `core.adjunto`: verificar RLS/grants de `avisa_app` (migración 49 no muestra RLS). | P2 | — | Si se expone `entidad_tipo='reunion'` a más roles, añadir políticas o mantener control en API. |
| M16 | Tabla de idempotencia/envíos de notificación (opcional): `core.reunion_envio` o similar con `reunion_id`, `canal`, `destinatario`, `estado`, `idempotency_key`, `created_at`. | P2 | Programar/iniciar | No existe hoy; necesaria si se quiere evitar duplicados y auditar envíos más allá de `audit.cambios`. |
| M17 | `core.reuniones_dialogo`: confirmar si `updated_at` existe y es `timestamptz`; si no, agregarlo. | P0 | Verificación Neon | `iniciarReunion` hace `updated_at = now()`; el código asume la columna. |

---

## 4. Riesgos y decisiones pendientes

| Tema | Situación verificada | Riesgo | Decisión recomendada |
|---|---|---|---|
| **Tabla de asistencia: reunión vs evento** | `core.reunion_participantes` (reuniones) y `core.evento_asistencia` (eventos) coexisten; la UI tiene «Reuniones» y «Eventos y asistencia». El doc 14 deja abierta la pregunta. | Doble escritura inconsistente; históricos divididos; matching y reportes duplicados. | Definir una regla única: el modal de **Reuniones** escribe `core.reunion_participantes`; la vista **Eventos** escribe `core.evento_asistencia` solo si el flujo de eventos está en alcance. No hacer doble escritura sin mapeo explícito. |
| **Tipo de documento del PDF** | No existe `lista_asistencia` en `core.cat_tipos_documento`; `url_lista` usa 10 (`ayuda_memoria`) y 11 (`relatoria`). | PDFs mal clasificados; filtros y anexos confunden lista con ayuda memoria. | Crear tipo `lista_asistencia` (M2) o, si no se quiere migrar catálogo, usar 10 y documentar la equivalencia. Recomendado: crear el tipo. |
| **DNI en `core.evento_asistencia`** | `dni` es `text` en claro; PII cifrada vive en `core.actor_datos_personales` (`dni_cifrado` + `dni_hmac`). | Fuga de PII; incumplimiento Ley 29733. | No escribir DNI en claro en `evento_asistencia`; usar `core.actor_datos_personales` y, si se necesita búsqueda, `dni_hmac`. Dejar `evento_asistencia.dni` solo para importación histórica o migrarlo a `NULL`. |
| **Fusión: DELETE vs baja lógica** | `fusionarActor` solo marca `activo=false`; `core.actor_fusion` tiene FKs `NO ACTION`; ~40 FKs a `core.actores`. | Un `DELETE` falla por FKs o borra en cascada datos de asistencia/alias/PII si no se reasigna antes. | Implementar `core.fusionar_actor` con `modo='baja'` por defecto (seguro) y `modo='fusion'` (DELETE) solo tras M11/M13 y con reasignación completa. Decidir si el producto necesita borrado físico o basta baja lógica. |
| **`codigo_reunion` unique** | Existe UNIQUE nullable (`reuniones_dialogo_codigo_reunion_key`); permite múltiples `NULL`. | Si se genera automáticamente sin regla, colisiones o códigos inconsistentes; si se deja `NULL`, búsquedas/exportaciones dependen de `id`. | Decidir formato y generador (no existe función de código de reunión; sí existe `core.siguiente_codigo_reunion_ministerial` para casos `RM-`). Recomendado: dejar `NULL` salvo que el usuario lo ingrese, o crear una función `core.siguiente_codigo_reunion()` con serie propia. |
| **RLS/grants de `core.reuniones_dialogo`** | Doc 14 no documenta RLS de `reuniones_dialogo`; el código asume RLS en otras tablas. | Endpoints nuevos podrían quedar sin control de acceso o fallar por RLS. | Verificar en Neon y, si falta, crear políticas INSERT/UPDATE/DELETE con `core.puede_crear/editar/eliminar` y `nivel_clasificacion`. |
| **Grants de `core.evento_asistencia` e `core.institucion`** | Migraciones 105 y 106 solo conceden `SELECT` a `avisa_app`; doc 14 dice CRUD. | Endpoints de escritura fallarán con `42501` si no se corrige. | Verificar grants reales; conceder solo lo necesario o encapsular en funciones `SECURITY DEFINER` con control de permisos. |
| **Contactos institucionales y email PII** | `vw_institucion_contactos` filtra por `core.actores.email_contacto`; `createActor` guarda email de personas cifrado en `actor_datos_personales`. | Contactos nuevos no aparecen en la vista; o se fuerza a guardar email público sin decisión de privacidad. | Decidir si el email de contacto institucional es dato público (`email_contacto`) o PII. Si es público, extender `createActor`/endpoint de contactos para escribirlo; si es PII, ajustar la vista o el flujo de contactos. |
| **Google Meet** | No hay integración ni credenciales en el repo. | Bloquea «programar» e «iniciar» con Meet; dependencia externa y permisos de Calendar. | Definir proveedor (Google Calendar API con OAuth de usuario o service account), variables de entorno, scopes y política de invitados. Si no se configura, devolver `meet:null` con aviso y no bloquear la reunión. |
| **WhatsApp** | Solo hay enlaces `wa.me` en el cliente; no hay API de envío. | Expectativa de «envío automático» no cumplida; riesgo de bloqueo de cuenta si se automatiza con librerías no oficiales. | Decidir entre enlaces `wa.me` (sin costo, requiere clic) o WhatsApp Business Cloud API (requiere cuenta, plantillas y tokens). Documentar el estado `enlace` vs `enviado`. |
| **`core.documentos` y `createDocument`** | `createDocument` no acepta `reunion_id`, nivel, origen, confidence ni binario; fija `origen_dato='MANUAL'`. | El PDF de lista no se puede guardar con el contrato actual; riesgo de romper la UI de documentos si se cambia sin retrocompatibilidad. | Extender `createDocument` con campos opcionales y mantener defaults actuales; o crear endpoint específico `POST /reuniones/{id}/lista-asistencia/pdf` que reutilice `saveDocumentArchivo`. |
| **`core.documentos.estado`** | Texto libre sin CHECK; datos históricos `NULL`, `Activo`, `Emitido`, `Cargado`; el repo valida `ESTADOS_DOCUMENTO` (`Cargado`, `En análisis`, `Extraído`, `Validado`, `Aprobado`, `Remitido`, `Rechazado`). | Inconsistencia entre datos históricos y validación de API. | Usar los literales del repo para nuevos documentos; no agregar CHECK sin migrar datos históricos. |
| **OCR/VLM/LLM y PII** | El OCR puede leer DNI/teléfonos de la foto; la extracción actual devuelve solo nombre/cargo. | Exposición de PII en logs, respuestas o `resultado_json`. | No devolver DNI en claro; enmascarar o usar `dniDetectado`; cifrar si se persiste; auditar descifrados con `POST /actors/pii`. |
| **Idempotencia de creación de actores** | `core.actores` no tiene UNIQUE por nombre; `core.actor_alias` sí. | Reintentos del modal pueden crear actores duplicados. | Usar `Idempotency-Key`, matching previo por DNI HMAC/alias/nombre normalizado y devolver el actor existente cuando corresponda. |
| **`core.actor_fusion` y trazabilidad** | FKs `NO ACTION`; 134 filas de auditoría. | Si se borra el origen, se pierde la referencia o falla el DELETE; si se pone `SET NULL`, se pierde el id original salvo que quede en `detalle`. | Migrar a `ON DELETE SET NULL` y guardar `origen_id` original en `detalle`; o mantener `modo='baja'` como opción por defecto. |
| **`core.reuniones_dialogo` sin estado** | No hay columna de estado; «iniciar» usa `fecha=now()` + `programada=false` (código actual). | Confusión entre «programada», «iniciada» y «finalizada»; no se puede distinguir cancelada. | Mantener la convención actual o agregar `estado` (migración) si el negocio lo exige. Documentar que `programada=false` significa «ya iniciada» en el contrato actual. |
| **`core.evento_asistencia.organizacion_id`** | Es `text`, no FK; no es `institucion_uid`. | Mapeo ambiguo a `core.institucion`/`core.organizaciones`; datos huérfanos. | Definir si guarda `core.institucion.clave`, `core.organizaciones.actor_uid` o texto libre; validar en API y documentar. Si se necesita integridad, migrar a `institucion_uid uuid` (decisión). |

---

## 5. Orden recomendado de implementación y criterios de aceptación

### Fase 0 — Decisiones y verificación de Neon (1–2 días)

1. Cerrar decisiones de §4: tabla de asistencia (reunión vs evento), tipo de documento,
   DNI en eventos, fusión baja vs delete, `codigo_reunion`, Meet/WhatsApp.
2. Verificar en Neon: RLS/grants de `core.reuniones_dialogo`, `core.evento_asistencia`,
   `core.institucion`, `core.adjunto`; columnas reales de `core.entidades` y
   `core.cat_unidades_organicas`; inventario de FKs a `core.actores`.
3. Confirmar si `core.reuniones_dialogo.updated_at` existe.

**Criterio de aceptación:** documento de decisiones firmado y consultas de verificación
anexadas (sin cambios de esquema todavía).

### Fase 1 — CRUD de reuniones y participantes (P0)

1. `POST /api/v1/reuniones`, `GET /api/v1/reuniones/{id}`, `PATCH /api/v1/reuniones/{id}`
   (edición + compatibilidad con «iniciar»), `DELETE` lógico con `archivado_*`.
2. `PATCH`/`DELETE`/`PUT` de `core.reunion_participantes`; extensión de
   `GET /reuniones/{id}/participantes` con `institucionUid`.
3. Actualización de `asistencia_registrada`; auditoría en `audit.cambios`; pruebas de
   permisos (`sectorista`/`administrador` vs roles sin `puede_eliminar`).

**Criterio de aceptación:**
- Crear/editar/archivar reunión respeta `codigo_reunion` único y `caso_id` nullable.
- `PATCH` de participante actualiza `cargo`/`institucion_uid`/`asistio`.
- `DELETE` de participante exige nivel 3 + `puede_eliminar` y devuelve 403 a roles sin permiso.
- `PUT` reemplaza la lista en una transacción y deja `asistencia_registrada` coherente.
- Cada escritura deja rastro en `audit.cambios`.

### Fase 2 — Lista de asistencia: archivo, extracción, matching y confirmación (P0/P1)

1. Definir y migrar `tipo_id` de lista de asistencia (M2) y, si aplica, tipo de
   extracción (M3).
2. Implementar subida/caché de archivo (`POST /reuniones/{id}/lista-asistencia/archivo`
   o reutilizar `/adjuntos` con hash).
3. Implementar pipeline OCR → VLM → LLM detrás de un orquestador configurable
   (`AVISA_EXTRACCION_URL`/nuevas variables), con caché por hash y estado
   `no_disponible` honesto.
4. Implementar `matching` contra `core.actores`, `core.actor_alias`,
   `core.actor_datos_personales` (HMAC), `core.organizaciones`, `core.institucion` y
   `core.vw_institucion_contactos`.
5. Implementar `confirmar` transaccional: crear actores/instituciones, upsert de
   participantes, PDF en `core.documentos` y retorno al modal.
6. Pruebas: sin motor → `disponible:false`; con motor simulado → filas estructuradas;
   reintento con misma clave → sin duplicados; DNI nunca en claro.

**Criterio de aceptación:**
- La foto/PDF se guarda con hash y se puede recuperar sin reprocesar.
- La extracción devuelve nombres/cargos/instituciones y no inventa filas.
- El matching propone candidatos y decisiones sin escribir en la base.
- La confirmación crea como máximo un actor por fila, vincula participantes y genera
  PDF nivel 2 en `core.documentos` con `reunion_id`, `origen_dato` y hash.
- Los errores por fila no abortan el lote (o se reportan en `errores[]`).

### Fase 3 — Programar e iniciar con correo, WhatsApp y Meet (P1)

1. Implementar `POST /reuniones/{id}/programar` y `POST /reuniones/{id}/iniciar`.
2. Reutilizar `enviarCorreoInstitucional`; agregar plantilla por defecto y registro de
   envíos (tabla o `audit.cambios`).
3. Integrar Google Calendar/Meet si se aprueba; si no, devolver `meet:null` con aviso.
4. WhatsApp: enlaces `wa.me` (estado `enlace`) o Business API (estado `enviado`).
5. Idempotencia por `Idempotency-Key`; no reenviar si la reunión ya fue iniciada.

**Criterio de aceptación:**
- Programar actualiza `fecha`, `programada=true`, `lugar` y (si aplica) `meet_url`.
- Iniciar actualiza `fecha=now()`, `programada=false`, `updated_at=now()` y envía
  correo con Meet a los participantes.
- Sin credenciales de Gmail/Google, la API responde con error explícito (`503
  CONFIG_MISSING`) y no deja la reunión a medio actualizar (transacción).
- Reintentos con la misma clave no duplican correos.

### Fase 4 — Instituciones, contactos y eventos (P1/P2)

1. Implementar alta/edición/baja lógica de `core.institucion` sincronizando
   `core.entidades`/`core.cat_unidades_organicas`; resolver grants/función
   `SECURITY DEFINER`.
2. Implementar `POST /instituciones/{id}/contactos` con la decisión de privacidad
   sobre `email_contacto` vs PII.
3. Si eventos está en alcance: implementar `GET/PUT/PATCH/DELETE` de
   `core.evento_asistencia`, sin DNI en claro y con control de permisos/RLS.

**Criterio de aceptación:**
- Crear una entidad/unidad genera `core.institucion` con `clave` correcta y aparece en
  `GET /instituciones`.
- Un contacto creado con email público aparece en `GET /instituciones/{id}/contactos`;
  si el email es PII, no se filtra ni se expone.
- Escritura de eventos respeta permisos y no persiste DNI en claro.

### Fase 5 — Fusión de actores con procedimiento almacenado (P0/P1)

1. Inventariar FKs a `core.actores` y definir reglas de conflicto por tabla.
2. Migrar `core.actor_fusion` (M11) y crear `core.fusionar_actor` (M12).
3. Extender `POST /actors/{uid}/fusion` con `parametros` opcionales y respuesta
   detallada.
4. Pruebas de fusión: con `modo='baja'` (comportamiento actual) y `modo='fusion'`
   (DELETE real) sobre datos de prueba con `reunion_participantes`, `evento_asistencia`,
   alias, PII, membresías y `actor_fusion`.

**Criterio de aceptación:**
- `core.fusionar_actor` valida permisos (`puede_eliminar` + nivel 3), rechaza
  origen=destino y motivo corto.
- Reasigna todas las FKs inventariadas; resuelve conflictos de PK/UNIQUE sin perder
  asistencia ni alias.
- `modo='baja'` deja `activo=false`; `modo='fusion'` elimina el origen solo si no
  quedan FKs `NO ACTION` y conserva trazabilidad en `core.actor_fusion`/`audit.cambios`.
- La operación es atómica: cualquier fallo revierte todo.

### Fase 6 — Endurecimiento y documentación (P2)

- Añadir pruebas de contrato para cada endpoint nuevo (permisos, RLS, idempotencia,
  auditoría).
- Documentar variables de entorno nuevas (`GOOGLE_*`, `WHATSAPP_*`, motores OCR/VLM/LLM).
- Actualizar `docs/control_plane/14_contrato_neon_asistencia_fusion.md` con las
  decisiones cerradas y los grants verificados.

---

## 6. Anexo — Referencias rápidas de esquema verificado

| Tabla/objeto | Datos verificados (doc 14 / migraciones) |
|---|---|
| `core.reuniones_dialogo` | `id`, `codigo_reunion` UNIQUE nullable, `caso_id` nullable, `convocante_unidad_id` nullable, `tipo_id` FK `cat_tipos_reunion`, `programada` NOT NULL, `titulo`, `fecha` NOT NULL, `lugar`, `responsable_usuario_id`, `origen_dato` CHECK, `confidence`, `es_validado_humano` NOT NULL, `nivel_clasificacion` NOT NULL, `asistencia_registrada`, `acta_am`, `relatoria_registrada`, `publicacion_registrada`, `region_texto`, `codigo_legado`, `archivado_en`, `archivado_por`, `motivo_archivo`, `nota_publicacion_url`. |
| `core.reunion_participantes` | `reunion_id`, `actor_uid`, `institucion_uid` nullable, `cargo`, `asistio` default true; PK `(reunion_id, actor_uid)`; FKs CASCADE/actores; RLS INSERT/UPDATE nivel ≥ 2 + `puede_crear`/`puede_editar`, DELETE nivel ≥ 3 + `puede_eliminar`. |
| `core.evento` | 126 filas; PK `evento_canonico_id` text; `fecha_evento`, `lugar_evento`, `tema_evento`, `total_asistencias`, `actores_unicos`, etc.; sin RLS. |
| `core.evento_asistencia` | 0 filas; PK `(evento_canonico_id, actor_uid)`; `asistio`, `organizacion_id` text, `cargo`, `nombre_original`, `dni` text, `fuente`, `creado_en`; FKs CASCADE; sin RLS. |
| `core.institucion` | 157 filas; `id`, `clave` UNIQUE, `entidad_id`, `unidad_organica_id`, `siglas`, `nombre`, `tipo` CHECK `entidad|unidad`, `padre_id`, `estado`, `creado_en`. |
| `core.vw_institucion_contactos` | 115 filas; `institucion_id`, `institucion_siglas`, `institucion_nombre`, `actor_uid`, `nombre_actual`, `cargo_actual`, `email_contacto`, `telefono_contacto`, `activo`; filtra `Actor público` con `email_contacto` de dominio `<siglas>.gob.pe`. |
| `core.documentos` | `tipo_id` FK `cat_tipos_documento`, `codigo` UNIQUE, `caso_id`, `reunion_id` FK `reuniones_dialogo`, `titulo` NOT NULL, `fecha` NOT NULL, `contenido_json` NOT NULL, `url_pdf`, `url_lista`, `url_foto`, `origen_dato` CHECK, `confidence`, `es_validado_humano` NOT NULL, `nivel_clasificacion` NOT NULL, `estado`, `contenido` bytea, `mime`, `tamano_bytes`, `hash_sha256`; RLS INSERT nivel ≥ 2, UPDATE `puede_editar`, DELETE `puede_eliminar` + nivel ≥ 3. |
| `core.cat_tipos_documento` | `id`, `codigo`, `nombre`, `anexo_numero`; no existe `lista_asistencia`; `url_lista` usa 10 (`ayuda_memoria`) y 11 (`relatoria`). |
| `core.documento_extraccion` | `id`, `documento_id` FK `documentos` CASCADE, `tipo` CHECK `ocr|temas`, `estado` CHECK `pendiente|en_proceso|listo|error|no_disponible`, `resultado_json`, `texto`, `error`, `modelo`, `created_at`, `updated_at`, `created_by`. |
| `core.adjunto` | `id`, `entidad_tipo` CHECK incluye `reunion`, `entidad_id`, `nombre`, `mime`, `tamano_bytes`, `contenido` bytea, `hash_sha256`, `descripcion`, `subido_por`, `created_at`, `anulado_en`, `anulado_por`, `motivo_anulacion`. |
| `core.actor_fusion` | 134 filas; `id`, `actor_origen_id`, `actor_destino_id`, `detalle` jsonb, `fusionado_por`, `created_at`; CHECK origen≠destino; FKs `NO ACTION`; sin RLS; sin procedimiento de fusión. |
| `core.actor_alias` | `actor_uid`, `alias`, `tipo` en `ALIAS|ABREVIATURA|CARGO|NOMBRE_HISTORICO|SOBRENOMBRE`; UNIQUE `(actor_uid, alias)`. |
| `core.actor_datos_personales` | `nivel_clasificacion=3`; `dni_cifrado`, `dni_hmac = hmac(dni, app.crypto_key, 'sha256')`, `email_cifrado`, `telefono_cifrado`, `base_legal`. |
| `core.roles` | `sectorista` y `administrador`: nivel 3, crear/editar/eliminar; otros roles sin eliminar. |
| Catálogos | `cat_tipos_actor`: 1 Actor público, 2 Actor social, 3 Actor privado. `cat_roles_actor`: 1 Principal, 2 Secundario, 3 Tercero imparcial, 7 No determinado. `cat_tipos_reunion`: 1 Asistencia_Tecnica, 2 Reunion_Preparatoria, 3 Reunion_Ordinaria_Plenaria, 4 Otra. `cat_clasificacion`: 1 Público, 2 Reservado, 3 Confidencial. `entidades.nivel`: Nacional, Regional, Local; `estado`: Activo, Inactivo. |

---

## 7. Estado de implementación (2026-12-29)

### Implementado

- **Migración `120_reuniones_asistencia.sql`** (aplicada en Neon):
  - `core.cat_tipos_documento` → `id=18`, `codigo='lista_asistencia'`, `nombre='Lista de asistencia'`.
  - `core.reuniones_dialogo.duracion_minutos integer` + check `> 0`.
  - `core.siguiente_codigo_reunion()` (contador `REUNION-<año>`, prefijo `RD-<año>-`, ancho 3),
    sembrado en `36` para 2026 (siguiente: `RD-2026-037`).
- **Repositorio `lib/db/repos/resultados.ts`**:
  - `crearReunion` (código único con reintento, caso/local/región, participantes en la misma transacción).
  - `actualizarReunion` (ficha sin mover la fecha a `now()`).
  - `programarReunion` (fecha/hora Lima, `programada=true`, `duracion_minutos`, `lugar`).
  - `obtenerReunion` (ficha completa) y `archivarReunion` (baja lógica).
  - `reemplazarParticipantes` (PUT masivo: upsert + delete con `puede_eliminar`).
  - `actualizarParticipante` y `eliminarParticipante` (por `(reunion_id, actor_uid)`).
  - Auditoría en `audit.cambios` para cada escritura de participantes y reunión.
  - `listarParticipantesReunion` expone `institucionUid`.
- **Rutas API**:
  - `GET/POST /api/v1/reuniones`.
  - `GET/PATCH/DELETE /api/v1/reuniones/{id}` (PATCH: iniciar con cuerpo vacío o editar ficha).
  - `GET/PUT /api/v1/reuniones/{id}/participantes`.
  - `PATCH/DELETE /api/v1/reuniones/{id}/participantes/{actorUid}`.
  - `POST/PATCH /api/v1/reuniones/{id}/programar`.
  - `POST /api/v1/reuniones/{id}/iniciar`.
  - `POST /api/v1/reuniones/{id}/lista-asistencia/pdf` (documento `lista_asistencia`, nivel 2, `WORKFLOW`, binario + hash).
  - `POST /api/v1/resultados/extraccion` acepta `{ contenidoBase64, mime, nombre }` sin reunión y devuelve `cabecera`.
- **`createDocument`**: acepta `reunionId`, `nivelClasificacion`, `origenDato`, `esValidadoHumano`, `confidence`, `contenidoBase64`, `mime`; fuerza nivel 2 y origen `WORKFLOW` para `lista_asistencia`.
- **Angular**:
  - `ResultadosService`: `crearReunion`, `actualizarReunion`, `programarReunion`, `reemplazarParticipantes`,
    `eliminarParticipante`, `actualizarParticipante`, `extraerBorrador`, `crearDocumentoLista`.
  - `ReunionModalComponent`: extracción en borrador sin reunión, registro del PDF en documentos,
    guardado con reemplazo masivo (fallback a UPSERT si el rol no puede eliminar), programar crea la reunión si aún no existe.
  - `resultados.mapeo.ts`: `duracionMinutos`, `institucionUid`.
  - Fila de posible duplicado en gris (`reunion-fila-duplicado`) como HITL.

### Pendiente

- **Motor OCR/VLM/LLM**: `AVISA_EXTRACCION_URL` sigue siendo un adaptador externo; el pipeline .NET
  (MuPDF.NET, OpenCvSharp, TesseractOCR, ONNX, OrTools) no está implementado en este repo.
- **Matching en backend**: el contraste contra `core.actores`/`core.institucion`/`core.organizaciones`
  se hace hoy en la SPA con `GET /v1/actors`; falta el endpoint de matching con umbrales y `dni_hmac`.
- **Confirmación transaccional de propuestas**: crear actores/instituciones/membresías desde el preview
  y dejar todo como propuesta hasta la aprobación del sectorista.
- **Google Meet / Google Calendar**: el enlace es `https://meet.google.com/new` como respaldo; falta
  la integración OAuth y el registro de envíos.
- **WhatsApp**: el modal abre el panel de mensaje; falta el envío por Business API o enlace `wa.me`.
- **Fusión de actores con DELETE real**: `core.fusionar_actor` y la migración de `core.actor_fusion`
  quedan para otra fase (hoy `fusionarActor` sólo desactiva).
- **Instituciones/contactos y eventos**: endpoints de `core.institucion`, `core.vw_institucion_contactos`
  y `core.evento_asistencia` sin implementar.
- **Pruebas de contrato** de los endpoints nuevos (permisos/RLS/auditoría) y actualización de
  `docs/control_plane/14_contrato_neon_asistencia_fusion.md` con los valores finales.
