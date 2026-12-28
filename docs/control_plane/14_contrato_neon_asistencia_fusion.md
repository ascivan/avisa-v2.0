# 14 — Contrato Neon: asistencia, instituciones, eventos y fusión de actores

Investigación en solo lectura sobre Neon (PostgreSQL 18.7) el 28-dic-2026.

---

## 1. `core.reunion_participantes` — contrato de asistencia de reuniones

### Columnas

| Columna | Tipo | Null | Default |
|---|---|---|---|
| `reunion_id` | uuid | NO | — |
| `actor_uid` | uuid | NO | — |
| `institucion_uid` | uuid | SÍ | — |
| `cargo` | varchar | SÍ | — |
| `asistio` | boolean | NO | `true` |

### Constraints

- PK `(reunion_id, actor_uid)`.
- FK `reunion_id` → `core.reuniones_dialogo(id)` **ON DELETE CASCADE**.
- FK `actor_uid` → `core.actores(actor_uid)`.
- FK `institucion_uid` → `core.actores(actor_uid)`.
- Sin triggers.

### RLS (políticas activas)

| Operación | Condición |
|---|---|
| SELECT | `actor.nivel_clasificacion <= core.clasificacion_max()` y `reunion.nivel_clasificacion <= core.clasificacion_max()` |
| INSERT | `core.clasificacion_max() >= 2` + niveles + `core.puede_crear()` |
| UPDATE | `core.clasificacion_max() >= 2` + niveles + `core.puede_editar()` |
| DELETE | `core.clasificacion_max() >= 3` + niveles + `core.puede_eliminar()` |

### Roles relevantes (`core.roles`)

| Rol | max_clasificacion | crear | editar | eliminar |
|---|---|---|---|---|
| `sectorista` | 3 | sí | sí | **sí** |
| `administrador` | 3 | sí | sí | **sí** |
| `servicio_agente` | 3 | sí | sí | no |
| `auditor` | 3 | sí | sí | no |
| `analista_cualitativo` | 3 | sí | sí | no |
| `direccion_oaipcs` | 3 | sí | sí | no |
| `consulta_lectura` | 2 | no | no | no |
| `externo_publico` | 1 | no | no | no |

**Conclusión:** el `sectorista` puede crear, actualizar y **eliminar** participantes. El endpoint de baja debe exigir `core.puede_eliminar()` y nivel 3; el de actualización, `core.puede_editar()` y nivel ≥2.

### Endpoints propuestos

```http
PATCH /api/v1/reuniones/{reunionId}/participantes/{actorUid}
Body: { "cargo"?: string, "institucion_uid"?: uuid|null, "asistio"?: boolean }
→ 200 { reunionId, actorUid, cargo, institucionUid, asistio }

DELETE /api/v1/reuniones/{reunionId}/participantes/{actorUid}
→ 204

PUT /api/v1/reuniones/{reunionId}/participantes
Body: { "asistentes": [{ "actorUid": uuid, "cargo"?: string, "institucionUid"?: uuid|null, "asistio"?: boolean }] }
→ 200 { reunionId, total, vinculados, actualizados, eliminados, errores[] }
```

Reglas:
- `reunionId` debe existir en `core.reuniones_dialogo`.
- `actorUid` debe existir en `core.actores`.
- `institucion_uid` debe ser `null` o un `actor_uid` existente (organización/institución).
- `cargo` se recorta a 100 caracteres (como hace `vincularAsistentes`).
- `PUT` hace upsert + delete de los que ya no están, en una transacción; exige permiso de eliminación si hay bajas.
- Actualizar `core.reuniones_dialogo.asistencia_registrada = true` cuando hay participantes; `false`/`null` cuando queda vacío (hoy está `NULL` en las 36 reuniones).
- Auditar en `audit.cambios` (la tabla no tiene trigger de auditoría).
- La sesión debe fijar `app.rol_codigo` para que `core.rol_actual()`/`core.clasificacion_max()` funcionen.

---

## 2. `core.evento` y `core.evento_asistencia` — contrato de asistencia de eventos

### `core.evento` (126 filas)

PK `evento_canonico_id` (text). Columnas: `event_ids_origen`, `id_evento_pagina`, `paginas`, `fecha_evento`, `lugar_evento`, `tema_evento`, `local_codigo`, `local_nombre`, `vlm_recomendacion`, `vlm_confianza`, `alerta_origen`, `total_asistencias`, `actores_unicos`, `total_firmas`, `ospas_distintas`, `fechas_detectadas_origen`, `lugares_detectados_origen`, `temas_detectados_origen`, `creado_en`.

Sin RLS; `avisa_app` tiene SELECT/INSERT/UPDATE/DELETE.

### `core.evento_asistencia` (0 filas)

| Columna | Tipo | Null | Default |
|---|---|---|---|
| `evento_canonico_id` | text | NO | — |
| `actor_uid` | uuid | NO | — |
| `asistio` | boolean | NO | `true` |
| `organizacion_id` | text | SÍ | — |
| `cargo` | text | SÍ | — |
| `nombre_original` | text | SÍ | — |
| `dni` | text | SÍ | — |
| `fuente` | text | SÍ | — |
| `creado_en` | timestamptz | NO | `now()` |

- PK `(evento_canonico_id, actor_uid)`.
- FK `evento_canonico_id` → `core.evento(evento_canonico_id)` **ON DELETE CASCADE**.
- FK `actor_uid` → `core.actores(actor_uid)` **ON DELETE CASCADE**.
- Sin RLS; `avisa_app` tiene SELECT/INSERT/UPDATE/DELETE.

**Alertas:**
- `dni` es **texto plano**; si se guarda DNI ahí, queda sin cifrar. Para PII usar `core.actor_datos_personales` (`dni_cifrado` + `dni_hmac`).
- `organizacion_id` es text, no FK; no es `institucion_uid`.
- No hay endpoint de asistencia de eventos en `lib/db/repos/resultados.ts`; solo existe para `core.reunion_participantes`.

**Pregunta bloqueante:** ¿el workflow de listas de asistencia debe escribir en `core.reuniones_dialogo` + `core.reunion_participantes`, en `core.evento` + `core.evento_asistencia`, o en ambos? La UI tiene "Reuniones" (`reuniones_dialogo`) y "Eventos y asistencia" (`evento`/`evento_asistencia`).

---

## 3. `core.institucion` y contactos de entidades

### `core.institucion` (157 filas)

| Columna | Tipo | Null | Notas |
|---|---|---|---|
| `id` | uuid | NO | PK |
| `clave` | text | NO | UNIQUE (`entidad:<id>` / `unidad:<id>`) |
| `entidad_id` | integer | SÍ | FK `core.entidades(id)` ON DELETE SET NULL |
| `unidad_organica_id` | integer | SÍ | FK `core.cat_unidades_organicas(id)` ON DELETE SET NULL |
| `siglas` | text | NO | — |
| `nombre` | text | NO | — |
| `tipo` | text | NO | CHECK `entidad` \| `unidad` |
| `padre_id` | uuid | SÍ | FK `core.institucion(id)` ON DELETE SET NULL |
| `estado` | text | SÍ | datos: `Activo` / `Inactivo` |
| `creado_en` | timestamptz | NO | `now()` |

Sin RLS; `avisa_app` tiene SELECT/INSERT/UPDATE/DELETE.

### `core.vw_institucion_contactos` (115 filas)

View que une `core.institucion` (`tipo='entidad'`) con `core.entidades` y `core.actores` (`tipo_actor_id` = `Actor público`) cuyo `email_contacto` termina en `<siglas>.gob.pe`.

Columnas: `institucion_id`, `institucion_siglas`, `institucion_nombre`, `actor_uid`, `nombre_actual`, `cargo_actual`, `email_contacto`, `telefono_contacto`, `activo`.

**Uso en el workflow:**
- Match de institución contra `core.institucion` (`clave`, `siglas`, `nombre`, `entidad_id`, `unidad_organica_id`) y contra `core.entidades`/`core.cat_unidades_organicas`.
- Contactos existentes: `core.vw_institucion_contactos` (actores públicos con dominio de la entidad).
- Contactos que no están en `core.actores`: proponer actor nuevo y vincular vía `core.actor_membresia` a la entidad/organización; si la entidad no existe, proponer crearla según el tipo detectado.

---

## 4. `core.documentos` — contrato para el PDF de asistencia

Columnas relevantes: `id`, `tipo_id` (FK `core.cat_tipos_documento`), `codigo` (UNIQUE), `caso_id`, `reunion_id` (FK `core.reuniones_dialogo`), `titulo` (NOT NULL), `fecha` (NOT NULL), `resumen_ejecutivo`, `contenido_json` (NOT NULL default `{}`), `url_pdf`, `responsable_usuario_id`, `origen_dato` (CHECK: `MANUAL|KAG|WORKFLOW|AVISA_HISTORICO|WHATSAPP`), `confidence` (0..1), `es_validado_humano` (NOT NULL), `nivel_clasificacion` (NOT NULL, FK `cat_clasificacion`), `estado`, `distrito_id`, `url_lista`, `url_foto`, `contenido` (bytea), `mime`, `tamano_bytes`, `hash_sha256`, `region_id`, `region_heredada` (NOT NULL default true).

- RLS: INSERT exige `clasificacion_max() >= 2` y `nivel_clasificacion <= max`; UPDATE exige `puede_editar()`; DELETE exige `puede_eliminar()` y `clasificacion_max() >= 3`.
- `reunion_id` apunta a `core.reuniones_dialogo`; **no hay FK a `core.evento`**.
- No existe un `cat_tipos_documento` "lista_asistencia". Los documentos con `url_lista` usan:
  - `tipo_id=10` (`ayuda_memoria`): 12 filas.
  - `tipo_id=11` (`relatoria`): 2 filas.
- `estado` en datos: `NULL` (98), `Activo` (55), `Emitido` (17), `Cargado` (1). No hay CHECK.
- `nivel_clasificacion` de los documentos con `url_lista`: 2.
- `origen_dato` de esos documentos: `AVISA_HISTORICO`.

**Decisión del usuario:** PDF en `core.documentos` → **nivel 2**.
**Pendiente:** confirmar `tipo_id` (¿`10` ayuda_memoria, `15` otro, o crear un tipo nuevo `lista_asistencia`?) y si el PDF se enlaza por `reunion_id` (reuniones) o por `contenido_json`/otro campo si es evento.

---

## 5. `core.reuniones_dialogo` — contrato de reunión

Columnas: `id`, `codigo_reunion` (**UNIQUE**, nullable), `caso_id` (FK `casos`), `convocante_unidad_id` (FK `cat_unidades_organicas`), `tipo_id` (FK `cat_tipos_reunion`), `programada` (NOT NULL), `titulo`, `fecha` (NOT NULL), `lugar`, `responsable_usuario_id`, `nota_publicacion_url`, `origen_dato` (CHECK), `confidence` (0..1), `es_validado_humano` (NOT NULL), `nivel_clasificacion` (NOT NULL), `asistencia_registrada`, `acta_am`, `relatoria_registrada`, `publicacion_registrada`, `region_texto`, `codigo_legado`, `archivado_en`, `archivado_por`, `motivo_archivo`.

**Hallazgo:** en Neon **sí existe** `UNIQUE (codigo_reunion)` (`reuniones_dialogo_codigo_reunion_key`), aunque es nullable (permite múltiples `NULL`). Si el workflow no envía código, queda `NULL`; si lo genera, debe ser único.

**Valores de `tipo_id` (`core.cat_tipos_reunion`):**
1. `Asistencia_Tecnica`
2. `Reunion_Preparatoria`
3. `Reunion_Ordinaria_Plenaria`
4. `Otra`

---

## 6. Valores permitidos (catálogos y CHECK)

| Campo | Valores |
|---|---|
| `core.actor_alias.tipo` | `ALIAS`, `ABREVIATURA`, `CARGO`, `NOMBRE_HISTORICO`, `SOBRENOMBRE` |
| `core.entidades.nivel` | `Nacional`, `Regional`, `Local` (sin CHECK; convención de datos) |
| `core.entidades.estado` | `Activo`, `Inactivo` |
| `core.institucion.tipo` | `entidad`, `unidad` |
| `core.cat_tipos_actor` | 1 `Actor público`, 2 `Actor social`, 3 `Actor privado` |
| `core.cat_roles_actor` | 1 `Principal`, 2 `Secundario`, 3 `Tercero imparcial`, 7 `No determinado` |
| `core.cat_tipos_reunion` | 1 `Asistencia_Tecnica`, 2 `Reunion_Preparatoria`, 3 `Reunion_Ordinaria_Plenaria`, 4 `Otra` |
| `core.cat_clasificacion` | 1 `Público`, 2 `Reservado`, 3 `Confidencial` |
| `core.documentos.origen_dato` / `reuniones_dialogo.origen_dato` | `MANUAL`, `KAG`, `WORKFLOW`, `AVISA_HISTORICO`, `WHATSAPP` |
| `core.documentos.estado` | datos: `NULL`, `Activo`, `Emitido`, `Cargado` (sin CHECK) |
| `core.actor_alias` unicidad | `UNIQUE (actor_uid, alias)` |
| `core.actor_datos_personales` | `nivel_clasificacion=3`; `dni_hmac = hmac(dni, app.crypto_key, 'sha256')` |

---

## 7. `core.actor_fusion` y fusión de actores

### Lo que existe hoy en Neon

- Tabla `core.actor_fusion` (134 filas): `id`, `actor_origen_id`, `actor_destino_id`, `detalle` (jsonb), `fusionado_por`, `created_at`.
- CHECK `actor_origen_id <> actor_destino_id`.
- FKs `actor_origen_id` y `actor_destino_id` → `core.actores(actor_uid)` **sin ON DELETE** (NO ACTION).
- Sin RLS.
- **No existe ningún `PROCEDURE`/`FUNCTION` de fusión en Neon** (`pg_proc` no devuelve nada con `fusion`/`fusionar`).
- La fusión actual la hace `lib/db/repos/actors.ts::fusionarActor` en TypeScript:
  - Reasigna 4 puentes (`casos_actores`, `demandas_actores`, `alertas_actores`, `documento_actores`) y `actor_membresia` (si misma naturaleza).
  - Inserta en `core.actor_fusion`.
  - Marca `core.actores.activo=false` en el origen (no lo borra).
  - Audita en `audit.cambios`.

### Lo que implica un procedimiento con DELETE de duplicados

Hay ~40 FKs que apuntan a `core.actores(actor_uid)` en varios esquemas. Muchas son `NO ACTION` y **bloquean el DELETE** del actor origen si no se reasignan antes. Ejemplos: `core.reunion_participantes` (actor_uid e institucion_uid), `core.evento_asistencia` (CASCADE), `core.actor_alias` (CASCADE), `core.actor_datos_personales` (CASCADE), `core.organizaciones` (CASCADE), `core.actor_membresia`, `core.actor_fusion` (NO ACTION), `core.casos_actores`, `core.demandas_actores`, `core.alertas_actores`, `core.documento_actores`, `core.mesa_miembros`, `core.compromiso_*`, `kag.*`, `territorio.*`, etc.

Un procedimiento `core.fusionar_actor(p_origen uuid, p_destino uuid, p_motivo text, p_parametros jsonb)` debe:
1. Validar origen/destino distintos, existentes, y permisos (`core.puede_eliminar()` + nivel 3).
2. Reasignar todas las FKs del origen al destino, resolviendo conflictos de PK/UNIQUE (p. ej. `reunion_participantes`, `evento_asistencia`, `actor_alias`, `actor_membresia`, `organizaciones`).
3. Fusionar PII (`actor_datos_personales`), alias, membresías y organización según los parámetros de usuario.
4. Actualizar la fila destino con los campos elegidos por el usuario (nombre, abreviatura, cargo, email, teléfono, región, etc.).
5. Insertar `core.actor_fusion` con `detalle` (motivo, reasignados, campos actualizados, parámetros).
6. Eliminar el actor origen (o desactivarlo si `p_parametros->>'modo' = 'baja'`).
7. Auditar en `audit.cambios`.
8. Resolver `core.actor_fusion` FK NO ACTION: si se elimina el origen, hay que borrar/actualizar las filas de `actor_fusion` que lo referencian o cambiar la FK a `ON DELETE SET NULL` y hacer `actor_origen_id` nullable. Esto es un punto de diseño obligatorio.

**Pregunta:** ¿quieres que la migración cree ese procedimiento `core.fusionar_actor(...)` con DELETE real del origen, o se mantiene la baja lógica (`activo=false`) como hoy? Si es DELETE, hay que decidir cómo tratar `core.actor_fusion` y las FKs NO ACTION.

---

## 8. Preguntas bloqueantes

1. **Tabla de asistencia:** ¿el workflow escribe en `core.reunion_participantes` (reuniones), en `core.evento_asistencia` (eventos), o en ambas? La UI tiene "Reuniones" y "Eventos y asistencia".
2. **PDF en `core.documentos`:** ¿`tipo_id=10` (ayuda_memoria), `15` (otro), o se crea un tipo `lista_asistencia`? ¿Se enlaza por `reunion_id` o por `contenido_json` si es evento?
3. **Fusión:** ¿se crea el procedimiento `core.fusionar_actor(...)` con DELETE real del origen? ¿Cómo se resuelve `core.actor_fusion` (FK NO ACTION) y las ~40 FKs a `core.actores`?
4. **`core.evento_asistencia.dni`:** es texto plano; ¿se permite guardar DNI ahí o se usa solo `core.actor_datos_personales` cifrado?
5. **`codigo_reunion`:** en Neon sí hay `UNIQUE (codigo_reunion)` (nullable). ¿Se genera código único o se deja `NULL`?
