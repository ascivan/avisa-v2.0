# Extracción e importación de mensajes de WhatsApp y correos

Diseño técnico de la funcionalidad que permite buscar, filtrar y seleccionar mensajes de
WhatsApp (WAHA) y correos (Gmail API) desde la SPA Angular, y persistir los seleccionados en
AVISA. Incluye configuración de accesos, listas de keywords por ámbito, contrato de API,
migración de base de datos, UX y plan de pruebas.

> Estado: diseño. No implementa código todavía.

## 1. Objetivo y alcance

- Dos extractores:
  - **WhatsApp** vía WAHA: `GET {base_url}/{session}/groups` y
    `GET {base_url}/{session}/chats/{group_id}@g.us/messages?limit=...&downloadMedia=false`,
    con cabecera `X-Api-Key`.
  - **Correo** vía Gmail API con OAuth2 (refresh token): etiquetas, búsqueda de mensajes y
    lectura de metadatos/cuerpo en texto plano.
- Una vista nueva en el shell, dentro del grupo **GESTIÓN DE IYC**, con dos botones:
  **«Importar datos de WhatsApp»** e **«Importar correos»**. Cada botón abre un modal con
  búsqueda, filtros, selección múltiple e importación.
- Dos listas de keywords guardadas (una por ámbito) que el usuario selecciona a mano para
  filtrar con modo **cualquiera** o **todas**, más sugerencias de palabras repetidas
  calculadas a partir de los mensajes consultados.
- Configuración de accesos (WAHA y Google/Gmail) cifrada en base de datos, con respaldo en
  variables de entorno. `GET` nunca devuelve secretos.
- **No se modifica `avisa.raw_ingest`** en esta iteración.

## 2. Decisiones de arquitectura

| Decisión | Elección | Motivo |
|---|---|---|
| Persistencia de mensajes importados | Tabla dedicada `avisa.extraccion_mensaje` | `avisa.raw_ingest` está particionada por mes, exige `sender_hmac` y modela el pipeline automático (`estado`, `confidence`, `caso_id`). Esta funcionalidad es una selección humana con deduplicación por id del proveedor, metadatos de grupo/etiqueta y trazabilidad de lote. Mezclarlas obligaría a inventar HMAC y a acoplar la UI al contrato de ingesta. |
| Keywords | `avisa.extraccion_keyword` con `ambito` (`whatsapp`/`correo`) y unicidad por término normalizado | Dos listas independientes, deduplicadas sin distinguir tildes ni mayúsculas. |
| Configuración | `avisa.extraccion_config` (fila única) con secretos cifrados con `pgp_sym_encrypt` | Reutiliza `APP_CRYPTO_KEY` y `SQL_CIFRAR` de `lib/db/repos/pii.ts`; permite override por BD y fallback a entorno. |
| Secretos en respuestas | `GET /config` devuelve sólo estado, origen, faltantes y máscara (`••••1234`) | Nunca se serializa `apiKey`, `clientSecret` ni `refreshToken`. |
| Roles | Configurar accesos: sólo `administrador`. Importar/keywords/consultar proveedores: roles con `puede_editar` (`ESCRIBEN` en `CapacidadesService`). | Coherente con `core.roles.puede_editar` y con la matriz de la SPA. La RLS es la última barrera. |
| Algoritmo de keywords | Función pura en `angular/src/app/features/extraccion/extraccion.palabras.ts` | Testeable con Vitest, sin Angular ni HTTP. El backend replica sólo la normalización mínima para deduplicar. |
| Medios/adjuntos | Sólo metadatos (`tieneMedia`, `tipo`, `adjuntos[]`); no se descarga contenido | `downloadMedia=false` en WAHA y sin `attachments.get` en Gmail. Reduce costo, latencia y riesgo de PII. |
| `raw_ingest` | Sin cambios | Se deja un puente futuro documentado en §11. |

## 3. Modelo de datos (migración `migration/113_extraccion_mensajes.sql`)

La migración sigue el patrón idempotente de `migration/112_pesca_mayorista_mercado.sql`:
`create table if not exists`, `create index if not exists`, `do $$` para políticas,
`insert into core.migracion_log ... on conflict do nothing`, privilegios a `avisa_app` y
guardas finales con `to_regclass`.

### 3.1 `avisa.extraccion_config`

Fila única (`id = 1`). Los secretos se guardan como `bytea` cifrado y una pista de 4
caracteres para poder enmascarar sin descifrar en `GET`.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `smallint primary key default 1` | `check (id = 1)` |
| `waha_base_url` | `text` | `http(s)://...`, sin credenciales ni query |
| `waha_session` | `text` | `[A-Za-z0-9_-]{1,64}` |
| `waha_api_key_cifrada` | `bytea` | `pgp_sym_encrypt(..., app.crypto_key, aes256)` |
| `waha_api_key_pista` | `text` | últimos 4 caracteres, no es secreto |
| `google_client_id` | `text` | no es secreto |
| `google_client_secret_cifrado` | `bytea` | cifrado |
| `google_client_secret_pista` | `text` | últimos 4 |
| `google_refresh_token_cifrado` | `bytea` | cifrado |
| `google_refresh_token_pista` | `text` | últimos 4 |
| `google_user_id` | `text not null default 'me'` | `me` o correo |
| `actualizado_por` | `uuid` | `core.usuarios.id` de la sesión |
| `actualizado_en` | `timestamptz not null default now()` | |

### 3.2 `avisa.extraccion_keyword`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid primary key default gen_random_uuid()` | |
| `ambito` | `text not null check (ambito in ('whatsapp','correo'))` | |
| `termino` | `text not null` | texto visible, 1–80 caracteres |
| `termino_normalizado` | `text not null` | sin tildes, minúsculas, espacios colapsados |
| `creado_por` | `uuid` | |
| `creado_en` | `timestamptz not null default now()` | |
| Restricción | `unique (ambito, termino_normalizado)` | evita duplicados por ámbito |

Índice: `(ambito, termino_normalizado)`.

### 3.3 `avisa.extraccion_mensaje`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid primary key default gen_random_uuid()` | |
| `ambito` | `text not null check (ambito in ('whatsapp','correo'))` | |
| `origen_id` | `text not null` | id del mensaje en WAHA o Gmail |
| `lote_id` | `uuid not null` | agrupa una importación |
| `grupo_id` | `text` | JID de WhatsApp o id de etiqueta Gmail |
| `grupo_nombre` | `text` | nombre visible del grupo/etiqueta |
| `fecha_mensaje` | `timestamptz not null` | fecha normalizada |
| `autor` | `text` | participante/remitente |
| `asunto` | `text` | sólo correo |
| `texto` | `text not null default ''` | truncado a 20 000 caracteres |
| `tiene_adjuntos` | `boolean not null default false` | |
| `adjuntos_json` | `jsonb not null default '[]'::jsonb` | metadatos, sin contenido |
| `payload_json` | `jsonb not null default '{}'::jsonb` | normalizado + campos extra del proveedor |
| `importado_por` | `uuid` | |
| `importado_en` | `timestamptz not null default now()` | |
| Restricción | `unique (ambito, origen_id)` | deduplicación entre importaciones |

Índices: `(ambito, fecha_mensaje desc)`, `(ambito, grupo_id, fecha_mensaje desc)`,
`(lote_id)`.

### 3.4 RLS y privilegios

| Tabla | SELECT | INSERT/UPDATE | DELETE |
|---|---|---|---|
| `extraccion_config` | `core.puede_editar()` | `current_setting('app.rol_codigo', true) = 'administrador'` | no aplica |
| `extraccion_keyword` | `core.clasificacion_max() >= 1` | `core.puede_editar()` | `core.puede_editar()` |
| `extraccion_mensaje` | `core.clasificacion_max() >= 2` | `core.puede_editar()` | `core.puede_eliminar()` |

- `enable row level security` y `force row level security` en las tres tablas.
- Políticas creadas con `drop policy if exists` + `create policy` dentro de `do $$`.
- `grant usage on schema avisa to avisa_app` y `grant select, insert, update, delete` sobre
  las tablas a `avisa_app` (si el rol existe), igual que la migración 112.
- `comment on table/column` para documentar cada campo.
- Clave de migración: `113_extraccion_mensajes`.

> **Nota de seguridad:** el `GET /config` selecciona explícitamente sólo columnas no
> secretas y booleanos `is not null`; los secretos cifrados sólo se leen en
> `lib/extraccion/config.ts` al invocar al proveedor. Como endurecimiento opcional se puede
> revocar `select` por columna sobre los `*_cifrado` a `avisa_app` y exponer una función
> `security definer` de lectura para el cliente de proveedores.

## 4. Configuración y secretos

### 4.1 Campos y fallback

Resolución por campo: **BD (si tiene valor) > variable de entorno > ausente**.

| Proveedor | Campo | Variable de entorno | Obligatorio |
|---|---|---|---|
| WAHA | `baseUrl` | `WAHA_URL` | sí |
| WAHA | `session` | `WAHA_SESSION` | sí (default `default` si se define en entorno) |
| WAHA | `apiKey` | `WAHA_API_KEY` | sí |
| Gmail | `clientId` | `GOOGLE_CLIENT_ID` | sí |
| Gmail | `clientSecret` | `GOOGLE_CLIENT_SECRET` | sí |
| Gmail | `refreshToken` | `GOOGLE_REFRESH_TOKEN` | sí |
| Gmail | `userId` | `GOOGLE_USER_ID` | no (default `me`) |

- `GMAIL_USER` y `GMAIL_APP_PASSWORD` existentes son sólo para SMTP (`lib/mail/gmail.ts`) y
  **no** se reutilizan para la Gmail API.
- `origen` por proveedor: `bd` (todo desde BD), `entorno` (todo desde entorno), `mixto`
  (combinación), `ninguno` (faltan obligatorios).
- `faltantes`: lista de nombres de campos/variables que impiden usar el proveedor.

### 4.2 Cifrado

- Al escribir un secreto no vacío:
  `SQL_CIFRAR("$n")` de `lib/db/repos/pii.ts` dentro de `withSession`, que fija
  `app.crypto_key` desde `APP_CRYPTO_KEY`.
- Se guarda también `pista = valor.slice(-4)` (sólo si longitud > 4; si no, `null`).
  El umbral estricto evita que la máscara revele un secreto completo de 4 caracteres.
- Al leer para llamar al proveedor:
  `public.pgp_sym_decrypt(columna, current_setting('app.crypto_key'))`.
- Si `APP_CRYPTO_KEY` falta al escribir o leer secretos: `503 CRYPTO_NO_DISPONIBLE`.
- Nunca se registran secretos en logs ni en mensajes de error.

### 4.3 Semántica de `PUT /config`

- Campo omitido: conserva el valor actual.
- `""` o `null`: borra el override de BD y vuelve al fallback de entorno.
- Secreto con cadena no vacía: reemplaza el cifrado y la pista.
- `userId`: `me` o correo válido; si se omite, conserva; si se borra, `me`.
- Validaciones: `baseUrl` `http:`/`https:` sin usuario/contraseña ni query/hash; `session`
  `[A-Za-z0-9_-]{1,64}`; longitudes máximas: `apiKey` 512, `clientId` 256,
  `clientSecret` 512, `refreshToken` 2048; cuerpo máximo 16 KB.
- Respuesta: mismo sobre que `GET /config`.

### 4.4 Roles

| Acción | Roles autorizados | Comprobación |
|---|---|---|
| `GET /config` | `puede_editar` (`ESCRIBEN`: administrador, direccion_oaipcs, sectorista, servicio_agente, analista_cualitativo, curador_politica) | `session.roles` + RLS select |
| `PUT /config` | sólo `administrador` | `session.roles.includes('administrador')` + RLS admin |
| Listar grupos/mensajes, etiquetas/mensajes | `puede_editar` | `session.roles` |
| `GET /keywords` | cualquier sesión válida | RLS `clasificacion_max >= 1` |
| `POST/DELETE /keywords` | `puede_editar` | `session.roles` + RLS `core.puede_editar()` |
| `POST /importar` | `puede_editar` | `session.roles` + RLS `core.puede_editar()` |

La SPA replica `ESCRIBEN` en `CapacidadesService`; se añade un `puedeExtraer` (alias de
`puedeEditar`) y un `esAdmin` ya existente para mostrar/ocultar botones y el modal de
configuración. El backend siempre vuelve a comprobar.

## 5. Contrato de API

Base: `/api/v1/extraccion`. Todas las rutas usan `requireSession`, `jsonOk`, `jsonError`,
`withSession` y `export const runtime = "nodejs"; export const dynamic = "force-dynamic";`.

### 5.1 Convenciones y errores

Formato de error: `{ "detail": "texto legible", "code": "CODIGO" }` (el mismo de
`lib/db/errors.ts`).

| HTTP | Código | Cuándo |
|---|---|---|
| 400 | `INVALID_BODY` | JSON inválido o no es objeto |
| 400 | `CAMPO_INVALIDO` / `PARAMETRO_INVALIDO` | campo o query inválido |
| 401 | `NO_SESSION` | cookie ausente/expirada |
| 403 | `SIN_PERMISO_CONFIG` | `PUT /config` sin rol administrador |
| 403 | `SIN_PERMISO_IMPORTAR` / `SIN_PERMISO_KEYWORDS` | rol sin `puede_editar` |
| 404 | `KEYWORD_NO_ENCONTRADA` | `DELETE /keywords/:id` inexistente |
| 404 | `GRUPO_NO_ENCONTRADO` | WAHA responde 404 para el chat |
| 409 | `KEYWORD_DUPLICADA` | término ya existe en el ámbito |
| 413 | `LOTE_DEMASIADO_GRANDE` | cuerpo de importación > 2 MB |
| 422 | `LIMITE_MENSAJES` / `LIMITE_KEYWORDS` | supera topes |
| 422 | `FECHA_INVALIDA` / `AMBITO_INVALIDO` | validación de entrada |
| 429 | `WAHA_RATE_LIMIT` / `GMAIL_RATE_LIMIT` | rate limit del proveedor |
| 502 | `WAHA_ERROR` / `WAHA_AUTH` | fallo o credenciales WAHA |
| 502 | `GMAIL_ERROR` / `GMAIL_AUTH` / `GMAIL_SCOPE` | fallo, token inválido o scope insuficiente |
| 503 | `EXTRACCION_NO_CONFIGURADA` | faltan campos obligatorios del proveedor |
| 503 | `CRYPTO_NO_DISPONIBLE` | falta `APP_CRYPTO_KEY` |
| 504 | `WAHA_TIMEOUT` / `GMAIL_TIMEOUT` | timeout de proveedor |

### 5.2 `GET /api/v1/extraccion/config`

Respuesta `200`:

```json
{
  "whatsapp": {
    "configurado": true,
    "origen": "bd",
    "baseUrl": "http://localhost:3000/api",
    "session": "default",
    "apiKey": { "configurada": true, "enmascarada": "••••1234" },
    "faltantes": []
  },
  "correo": {
    "configurado": false,
    "origen": "entorno",
    "clientId": "1234-abc.apps.googleusercontent.com",
    "clientSecret": { "configurado": true, "enmascarado": "••••9f2a" },
    "refreshToken": { "configurado": false, "enmascarado": null },
    "userId": "me",
    "faltantes": ["GOOGLE_REFRESH_TOKEN"]
  }
}
```

- `enmascarada`/`enmascarado`: `••••` + últimos 4 si hay pista (sólo se guarda para
  secretos de más de 4 caracteres); `••••` si hay valor sin pista; `null` si no está
  configurado.
- `clientId` no es secreto y se devuelve completo.

### 5.3 `PUT /api/v1/extraccion/config`

Cuerpo:

```json
{
  "whatsapp": {
    "baseUrl": "http://localhost:3000/api",
    "session": "default",
    "apiKey": "nueva-clave"
  },
  "correo": {
    "clientId": "1234-abc.apps.googleusercontent.com",
    "clientSecret": "GOCSPX-...",
    "refreshToken": "1//0g...",
    "userId": "me"
  }
}
```

- Respuesta `200`: mismo sobre que `GET /config`.
- `403 SIN_PERMISO_CONFIG` si no es administrador.
- `503 CRYPTO_NO_DISPONIBLE` si se intenta guardar un secreto sin `APP_CRYPTO_KEY`.

### 5.4 `GET /api/v1/extraccion/whatsapp/grupos`

Llama a WAHA `GET {baseUrl}/{session}/groups` (timeout 15 s).

Respuesta `200`:

```json
{
  "grupos": [
    { "id": "1203630XXXXXXXXX@g.us", "nombre": "Mesa de diálogo Piura", "participantes": 42 }
  ],
  "origen": "bd"
}
```

- `id` normalizado con sufijo `@g.us`.
- `nombre`: `name` o `subject` o `"Grupo sin nombre"`.
- `participantes`: `participants.length` si viene; si no, `null`.
- Errores: `503 EXTRACCION_NO_CONFIGURADA`, `502 WAHA_AUTH`, `502 WAHA_ERROR`,
  `504 WAHA_TIMEOUT`, `429 WAHA_RATE_LIMIT`.

### 5.5 `GET /api/v1/extraccion/whatsapp/mensajes`

Query params:

| Parámetro | Tipo | Obligatorio | Default | Límite |
|---|---|---|---|---|
| `grupoId` | string | sí | — | JID o número; se añade `@g.us` si falta |
| `desde` | `YYYY-MM-DD` | no | — | fecha local `America/Lima`, inclusiva |
| `hasta` | `YYYY-MM-DD` | no | — | fecha local `America/Lima`, inclusiva |
| `q` | string | no | — | máx. 200 caracteres; búsqueda sin tildes/mayúsculas |
| `limite` | entero | no | 200 | 1–500 |
| `orden` | `asc`/`desc` | no | `desc` | — |

Llama a WAHA
`GET {baseUrl}/{session}/chats/{grupoId}/messages?limit={limite}&downloadMedia=false`
(timeout 20 s). Filtra por fecha y `q` en servidor; `truncado = true` si WAHA devolvió
exactamente `limite` elementos (pueden existir más antiguos).

Respuesta `200`:

```json
{
  "grupo": { "id": "1203630XXXXXXXXX@g.us", "nombre": "Mesa de diálogo Piura" },
  "mensajes": [
    {
      "id": "true_1203630XXXXXXXXX@g.us_3EB0...",
      "fecha": "2026-11-30T15:04:05.000Z",
      "autor": "Juan Pérez",
      "autorId": "51999888777@c.us",
      "texto": "Se confirma la reunión de mañana",
      "tieneMedia": false,
      "tipo": "chat"
    }
  ],
  "total": 1,
  "truncado": false
}
```

- `autor`: `_data.notifyName` o `participant` o `from`; `autorId`: JID original.
- `texto`: `body`; si está vacío y `hasMedia`, `"[media: <type>]"`.
- `fecha`: desde `timestamp` (epoch segundos) a ISO UTC.
- Si `grupoId` no cumple `^[0-9A-Za-z._-]+(@g\.us)?$` o supera 128 caracteres:
  `400 PARAMETRO_INVALIDO`.

### 5.6 `GET /api/v1/extraccion/correo/etiquetas`

Llama a Gmail `users.labels.list` con `userId` configurado.

Respuesta `200`:

```json
{
  "etiquetas": [
    { "id": "INBOX", "nombre": "INBOX", "tipo": "system", "total": 120, "noLeidos": 3 },
    { "id": "Label_123", "nombre": "Alertas tempranas", "tipo": "user", "total": 45, "noLeidos": 0 }
  ],
  "origen": "bd"
}
```

- `tipo`: `system` o `user` según `labels[].type`.
- `total`/`noLeidos`: `messagesTotal`/`messagesUnread` o `null`.
- La UI puede ocultar `SPAM` y `TRASH` por defecto.

### 5.7 `GET /api/v1/extraccion/correo/mensajes`

Query params:

| Parámetro | Tipo | Obligatorio | Default | Límite |
|---|---|---|---|---|
| `etiquetaId` | string | no | `INBOX` | id de etiqueta Gmail; `TODOS` omite `labelIds` |
| `desde` | `YYYY-MM-DD` | no | — | `after:YYYY/MM/DD` |
| `hasta` | `YYYY-MM-DD` | no | — | `before:YYYY/MM/DD` (se suma 1 día para inclusivo) |
| `q` | string | no | — | máx. 200 caracteres; se añade a la query de Gmail |
| `limite` | entero | no | 50 | 1–100 |

Flujo:

1. Obtener `access_token` con refresh token (§6.2).
2. `users.messages.list` con `labelIds` (si aplica), `q` construida y `maxResults=limite`.
3. Para cada id, `users.messages.get?format=full` con concurrencia máxima 5.
4. Normalizar y devolver.

Respuesta `200`:

```json
{
  "etiqueta": { "id": "Label_123", "nombre": "Alertas tempranas" },
  "mensajes": [
    {
      "id": "18c0f...",
      "fecha": "2026-11-30T15:04:05.000Z",
      "autor": "Juan Pérez <juan@ejemplo.gob.pe>",
      "destinatarios": "equipo@ejemplo.gob.pe",
      "asunto": "Reporte de sequía",
      "texto": "Estimados, adjunto el reporte...",
      "tieneAdjuntos": true,
      "adjuntos": [
        { "nombre": "reporte.pdf", "mime": "application/pdf", "tamano": 12345 }
      ],
      "etiquetas": ["INBOX", "Label_123"]
    }
  ],
  "total": 1,
  "truncado": false
}
```

- `texto`: parte `text/plain` decodificada (base64url); si no hay, `text/html` sin etiquetas;
  truncado a 20 000 caracteres.
- `adjuntos`: sólo metadatos (`filename`, `mimeType`, `size`); no se descarga contenido.
- `truncado = true` si `nextPageToken` existe.
- Si un mensaje desaparece entre `list` y `get` (404), se omite y se informa en
  `omitidos` (entero opcional en la respuesta).

### 5.8 Keywords

`GET /api/v1/extraccion/keywords?ambito=whatsapp|correo`

- `ambito` opcional; si se omite, devuelve ambos ámbitos.
- Respuesta `200`:

```json
{
  "keywords": [
    {
      "id": "uuid",
      "ambito": "whatsapp",
      "termino": "sequía",
      "terminoNormalizado": "sequia",
      "creadoEn": "2026-11-30T15:04:05.000Z"
    }
  ]
}
```

`POST /api/v1/extraccion/keywords`

```json
{ "ambito": "whatsapp", "termino": "sequía" }
```

- Valida `ambito` y `termino` (1–80 caracteres tras `trim`).
- Normaliza con la misma regla que la SPA: sin tildes, minúsculas, espacios colapsados.
- `201 { "keyword": { ... } }`.
- `409 KEYWORD_DUPLICADA` si ya existe en ese ámbito.
- `422 LIMITE_KEYWORDS` si el ámbito ya tiene 200 keywords.

`DELETE /api/v1/extraccion/keywords/{id}`

- `204` sin cuerpo.
- `404 KEYWORD_NO_ENCONTRADA` si no existe o no es visible.
- `400 PARAMETRO_INVALIDO` si `id` no es UUID.

### 5.9 `POST /api/v1/extraccion/importar`

Cuerpo:

```json
{
  "ambito": "whatsapp",
  "grupoId": "1203630XXXXXXXXX@g.us",
  "grupoNombre": "Mesa de diálogo Piura",
  "loteId": "uuid-opcional",
  "mensajes": [
    {
      "id": "true_1203630XXXXXXXXX@g.us_3EB0...",
      "fecha": "2026-11-30T15:04:05.000Z",
      "autor": "Juan Pérez",
      "asunto": null,
      "texto": "Se confirma la reunión de mañana",
      "tieneAdjuntos": false,
      "adjuntos": [],
      "payload": {}
    }
  ]
}
```

- `loteId`: si no llega, el servidor genera un UUID y lo devuelve.
- `mensajes`: 1–200 elementos; cuerpo total ≤ 2 MB.
- Validación por mensaje: `id` 1–256, `fecha` ISO válida, `texto` string (se trunca a
  20 000), `adjuntos` ≤ 50 metadatos, `payload` objeto JSON ≤ 16 KB.
- Inserción en una sola transacción `withSession` con
  `insert ... on conflict (ambito, origen_id) do nothing`; se cuentan `importados` y
  `duplicados`.
- Respuesta `200`:

```json
{
  "loteId": "uuid",
  "ambito": "whatsapp",
  "recibidos": 12,
  "importados": 10,
  "duplicados": 2
}
```

- Errores: `400 INVALID_BODY`, `413 LOTE_DEMASIADO_GRANDE`, `422 LIMITE_MENSAJES`,
  `422 AMBITO_INVALIDO`, `403 SIN_PERMISO_IMPORTAR`.

### 5.10 Límites operativos

| Recurso | Límite |
|---|---|
| Timeout WAHA grupos | 15 s |
| Timeout WAHA mensajes | 20 s |
| Timeout Gmail token | 10 s |
| Timeout Gmail list / get | 15 s / 10 s |
| `maxDuration` rutas Gmail | 60 s |
| `maxDuration` rutas WAHA | 30 s |
| WAHA `limit` | default 200, máx. 500 |
| Gmail `maxResults` | default 50, máx. 100 |
| Concurrencia `messages.get` | 5 |
| Reintentos Gmail 429/5xx | 2 (backoff 250 ms, 750 ms) |
| Lote de importación | máx. 200 mensajes / 2 MB |
| Texto por mensaje | 20 000 caracteres |
| Adjuntos por mensaje | 50 metadatos |
| Keywords por ámbito | 200; término 1–80 caracteres |
| Cuerpo `PUT /config` | 16 KB |

## 6. Integraciones externas

### 6.1 WAHA

- Cliente en `lib/extraccion/waha.ts`.
- Construcción de URL: `baseUrl` sin `/` final + `/${encodeURIComponent(session)}` +
  `/groups` o `/chats/${encodeURIComponent(jid)}/messages`.
- Cabeceras: `X-Api-Key: <apiKey>`, `Accept: application/json`.
- `fetch` con `AbortSignal.timeout(ms)`.
- Mapeo de errores:
  - `401`/`403` → `502 WAHA_AUTH` ("La API key de WAHA fue rechazada.").
  - `404` en mensajes → `404 GRUPO_NO_ENCONTRADO`.
  - `429` → `429 WAHA_RATE_LIMIT` (respetar `Retry-After` si viene).
  - `5xx` o error de red → `502 WAHA_ERROR`.
  - `TimeoutError`/`AbortError` → `504 WAHA_TIMEOUT`.
- Normalización de grupos y mensajes según §5.4 y §5.5.
- Seguridad: validar `baseUrl` (`http:`/`https:`, sin credenciales, sin query/hash) para
  evitar SSRF trivial; no seguir redirecciones a otros hosts (usar `redirect: "manual"` o
  validar `Location`).

### 6.2 Gmail API / OAuth2

Cliente en `lib/extraccion/gmail.ts`.

**Refresh token → access token**

```
POST https://oauth2.googleapis.com/token
Content-Type: application/x-www-form-urlencoded

client_id=...&client_secret=...&refresh_token=...&grant_type=refresh_token
```

- Respuesta `200`: `{ access_token, expires_in, scope, token_type }`.
- Caché en memoria por proceso: clave `sha256(clientId + ":" + refreshToken)`, valor
  `{ accessToken, expiraEn }`; se renueva 60 s antes de expirar.
- `invalid_grant` / `invalid_client` → `502 GMAIL_AUTH` ("El refresh token de Google es
  inválido o fue revocado.").
- Si el scope no incluye `gmail.readonly` (o `gmail.modify`): `502 GMAIL_SCOPE`.
- Ante `401` de Gmail: invalidar caché, renovar una vez y reintentar; si persiste,
  `502 GMAIL_AUTH`.

**Endpoints**

Base: `https://gmail.googleapis.com/gmail/v1/users/{encodeURIComponent(userId)}`.

| Operación | Método y ruta | Notas |
|---|---|---|
| Etiquetas | `GET /labels` | `labels[].id,name,type,messagesTotal,messagesUnread` |
| Listar mensajes | `GET /messages?labelIds=...&q=...&maxResults=...` | `labelIds` sólo si hay etiqueta; `q` fechas + búsqueda |
| Leer mensaje | `GET /messages/{id}?format=full` | parsear `payload` recursivamente |

**Construcción de `q`**

- Fechas: `after:YYYY/MM/DD` y `before:YYYY/MM/DD` (para `hasta` inclusivo, sumar 1 día).
- Búsqueda del usuario: se añade tal cual, saneada (sin caracteres de control, máx. 200).
- La etiqueta se pasa por `labelIds`, no por `q`, para usar el id exacto.
- Ejemplo: `after:2026/11/01 before:2026/12/01 sequía OR escasez`.

**Normalización de mensajes**

- `fecha`: `internalDate` (ms) → ISO UTC.
- `autor`: cabecera `From`; `destinatarios`: `To`.
- `asunto`: `Subject`.
- `texto`: recorrer `payload.parts`; preferir `text/plain`; si no, `text/html` sin
  etiquetas; decodificar `body.data` base64url; truncar a 20 000.
- `adjuntos`: partes con `filename` o `body.attachmentId`; guardar `nombre`, `mime`,
  `tamano` (`body.size`); no descargar.
- `etiquetas`: `labelIds`.

**Rate limit y errores**

- `429` o `403` con `rateLimitExceeded`/`userRateLimitExceeded`: reintentar hasta 2 veces
  con backoff exponencial (250 ms, 750 ms) o `Retry-After`; si persiste,
  `429 GMAIL_RATE_LIMIT`.
- `5xx`/red: `502 GMAIL_ERROR`.
- Timeout: `504 GMAIL_TIMEOUT`.
- `404` en `messages.get`: omitir el mensaje y continuar.

**Cómo obtener las credenciales (documentar en operación)**

1. Crear proyecto en Google Cloud y habilitar **Gmail API**.
2. Configurar pantalla de consentimiento OAuth (tipo interno o externo en pruebas).
3. Crear credencial OAuth 2.0 (aplicación web o de escritorio) y obtener `clientId` y
   `clientSecret`.
4. Autorizar con scope `https://www.googleapis.com/auth/gmail.readonly`,
   `access_type=offline` y `prompt=consent` para obtener `refreshToken`.
5. Guardar en `PUT /config` (recomendado) o en `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_USER_ID`.

## 7. Algoritmo de keywords

Archivo: `angular/src/app/features/extraccion/extraccion.palabras.ts`. Funciones puras, sin
dependencias de Angular, exportadas para test y para los componentes.

### 7.1 Normalización y tokenización

```ts
export function normalizarTexto(texto: string): string;
export function tokenizar(texto: string): string[];
```

- `normalizarTexto`: `toLowerCase()`, descomponer Unicode (`NFD`), eliminar diacríticos
  (`[\u0300-\u036f]`), reemplazar todo lo que no sea `[a-z0-9]` por espacio, colapsar
  espacios y recortar.
- `tokenizar`: divide por espacios, descarta tokens de longitud < 3, descarta números
  puros (`/^\d+$/`) y descarta stopwords.
- `normalizarTermino(termino)`: `normalizarTexto` + colapso de espacios; se usa para
  comparar y para enviar `terminoNormalizado` al backend.

### 7.2 Stopwords en español

Conjunto `STOPWORDS_ES` con artículos, preposiciones, conjunciones, pronombres, auxiliares
y muletillas frecuentes de WhatsApp/correo. Incluye, entre otras:

- Gramaticales: `de, la, el, en, y, a, los, las, un, una, por, con, para, del, al, se,
  que, su, sus, lo, como, más, pero, o, este, esta, estos, estas, ese, esa, esos, esas,
  mi, mis, tu, tus, nuestro, nuestra, nos, les, le, ya, sin, sobre, entre, cuando, donde,
  porque, aunque, sino, también, muy, todo, toda, todos, todas, hay, ser, estar, es, son,
  fue, era, ha, han, he, hemos, había, puede, pueden, debe, deben, vamos, va, van`.
- Verbos/frecuentes: `hacer, tiene, tener, decir, dice, ir, ver, dar, saber, querer,
  llegar, pasar, deber, poner, parecer, hablar, encontrar, pedir, seguir, venir, pensar,
  salir, volver, tomar, conocer, vivir, sentir, tratar, mirar, contar, empezar, esperar,
  buscar, existir, entrar, trabajar, escribir, perder, producir, ocurrir, entender,
  recordar, terminar, permitir, aparecer, conseguir, comenzar, suponer, necesitar,
  mantener, crear, leer, cambiar, presentar`.
- Muletillas de mensajería: `hola, buenas, buenos, tardes, noches, gracias, saludos,
  estimado, estimada, estimados, estimadas, señor, señora, favor, ok, okay, listo,
  perfecto, excelente, adjunto, adjunta, imagen, audio, video, mensaje, grupo, reenviado`.

> Es una **aproximación a sustantivos** por frecuencia y lista de palabras vacías, no un
> etiquetador morfológico. Se documenta la limitación en la UI ("sugerencias por
> frecuencia") y el usuario siempre decide qué guardar.

### 7.3 Conteo de palabras repetidas

```ts
export type PalabraSugerida = {
  palabra: string;
  frecuencia: number;
  mensajes: number;
};

export function contarPalabras(
  textos: readonly string[],
  opciones?: { minFrecuencia?: number; limite?: number; excluir?: ReadonlySet<string> },
): PalabraSugerida[];
```

- Normaliza y tokeniza cada texto; cuenta ocurrencias por token y en cuántos mensajes
  aparece.
- `minFrecuencia` por defecto 2; `limite` por defecto 50; `excluir` contiene términos ya
  guardados/seleccionados.
- Ordena por `frecuencia` descendente, luego por `mensajes` descendente, luego alfabético.
- Para correo se concatenan `asunto` y `texto` antes de contar.

### 7.4 Filtrado de mensajes

```ts
export type ModoKeywords = 'cualquiera' | 'todas';

export function contieneKeyword(
  textoNormalizado: string,
  keywordNormalizado: string,
): boolean;

export function filtrarMensajes<T extends { texto: string; asunto?: string | null }>(
  mensajes: readonly T[],
  keywords: readonly string[],
  modo: ModoKeywords,
): T[];
```

- `contieneKeyword`: tokeniza el texto y la keyword; comprueba que la secuencia de tokens
  de la keyword aparezca de forma contigua (evita falsos positivos por subcadenas).
- `filtrarMensajes`: si `keywords` está vacío, devuelve todos. Con `cualquiera`, basta una
  keyword; con `todas`, deben aparecer todas. La comparación usa `normalizarTexto` sobre
  `asunto + " " + texto` (para correo) o `texto` (para WhatsApp).

### 7.5 Backend

`lib/extraccion/keywords.ts` replica `normalizarTermino` para guardar
`termino_normalizado` y detectar duplicados. No importa código de Angular. Las pruebas de
ambos lados comparten los mismos casos de ejemplo.

## 8. UX de la vista y modales

### 8.1 Navegación y ruta

- Ruta nueva en `angular/src/app/app.routes.ts`:
  `{ path: 'extraccion', loadComponent: () => import('./features/extraccion/extraccion.page').then(m => m.ExtraccionPage) }`.
- En `shell.component.ts`, dentro de `ENLACES_NAV` y del grupo `GESTIÓN DE IYC`:

```ts
{
  grupo: 'GESTIÓN DE IYC',
  etiqueta: 'Extracción de mensajes',
  ruta: '/extraccion',
  icono: 'bandeja',
  soloSiPuedeEditar: true,
}
```

- Se añade `soloSiPuedeEditar?: boolean` a `EnlaceNav` y el filtro correspondiente en
  `enlacesVisibles` usando `capacidades.puedeEditar()`.
- Iconos: reutilizar `bandeja`, `documentos`, `buscar`, `ajustes`, `cerrar`, `check`,
  `alerta`, `reloj`; añadir `correo` (sobre) y `whatsapp` (burbuja) a
  `icono.component.ts` si se desea distinguir los botones.

### 8.2 Vista `ExtraccionPage`

Componente standalone, `ChangeDetectionStrategy.OnPush`, signals.

- Cabecera: título «Extracción de mensajes» y texto breve de ayuda.
- Tarjetas de estado de accesos:
  - **WhatsApp**: configurado / no configurado, origen (`BD`, `Entorno`, `Mixto`),
    faltantes. Botón «Configurar accesos» visible sólo para `administrador`.
  - **Correo**: igual.
- Botones principales:
  - **«Importar datos de WhatsApp»** → abre `ExtraccionWhatsappModalComponent`.
  - **«Importar correos»** → abre `ExtraccionCorreoModalComponent`.
  - Deshabilitados si el proveedor no está configurado; al pulsar muestran el modal con
    un aviso y acceso directo a configuración (si es admin).
- Sección **«Keywords guardadas»** con dos columnas/tarjetas (WhatsApp y Correo):
  - Input para agregar término + botón «Agregar».
  - Chips de keywords con botón de eliminar (`×`), confirmación ligera o borrado directo
    con aviso.
  - Estado vacío: «Aún no hay keywords guardadas para este ámbito».
  - Carga inicial con `GET /keywords`; errores con `AvisosService.error`.
- Opcional (fase 2): resumen de últimas importaciones (`loteId`, fecha, cantidad) si se
  añade un endpoint de listado; no es requisito de esta iteración.

### 8.3 Modal de WhatsApp (`ExtraccionWhatsappModalComponent`)

Estructura: `modal-scrim` + `section.modal` con `role="dialog"`, `aria-modal="true"`,
`aria-labelledby`, foco inicial en el diálogo, cierre con Escape (sólo si
`esDialogoSuperior`), clic fuera y botón `×` usando `salirModal()`.

Contenido y estados:

1. **Selector de grupo**
   - Carga `GET /whatsapp/grupos` al abrir.
   - Estados: `cargando` (spinner/texto), `error` (mensaje + «Reintentar»), `vacío`
     («No hay grupos disponibles en esta sesión de WAHA»), `listo`.
   - Búsqueda local por nombre/id; lista seleccionable (radio o lista con selección
     única). Muestra nombre, id abreviado y participantes.
2. **Filtros**
   - Rango de fechas `desde`/`hasta` (`input type="date"`), con validación
     `desde <= hasta`.
   - Búsqueda de texto `q` (máx. 200).
   - Límite: select 100 / 200 / 500 (default 200).
   - Botón «Buscar mensajes»; al cambiar de grupo se limpian mensajes y selección.
3. **Keywords**
   - Chips de la lista guardada de WhatsApp; clic para activar/desactivar.
   - Toggle **«Cualquiera» / «Todas»**.
   - Panel «Palabras repetidas» con `contarPalabras` sobre los mensajes cargados;
     cada sugerencia muestra palabra y frecuencia; botón «+» para añadir a la selección
     y botón «Guardar» para persistirla en la lista del ámbito.
4. **Lista de mensajes**
   - Estados: `cargando`, `error` con reintento, `vacío` («Sin mensajes para los filtros
     seleccionados»), `listo`.
   - Filtrado cliente con `filtrarMensajes` sobre los mensajes devueltos.
   - Cada fila: checkbox, fecha/hora (zona `America/Lima`), autor, texto truncado con
     «Ver más», badge «Media» si `tieneMedia`.
   - Cabecera de lista: «Seleccionar todos los visibles», contador
     «N seleccionados», aviso si `truncado` («Se muestran los últimos N mensajes;
     acote el rango para ver más»).
5. **Pie**
   - Botón primario «Importar N mensajes» (deshabilitado si N = 0, importando o N > 200).
   - Si la selección supera 200 mensajes se muestra el aviso del límite del lote y no se
     permite importar (el backend responde `422 LIMITE_MENSAJES`).
   - Al confirmar: `POST /importar` con los mensajes seleccionados; estado `importando`;
     éxito → `AvisosService.exito` con `importados`/`duplicados`, limpiar selección y
     cerrar (o mostrar resumen); error → `AvisosService.error(detalle, codigo)` sin cerrar.

### 8.4 Modal de correo (`ExtraccionCorreoModalComponent`)

Mismo esqueleto y estados que el de WhatsApp, con estas diferencias:

- Selector de **etiqueta/carpeta** desde `GET /correo/etiquetas` (búsqueda local; opción
  «Todas» que envía `etiquetaId=TODOS`).
- Filtros: rango de fechas, búsqueda `q`, límite 25 / 50 / 100 (default 50).
- Lista de mensajes: fecha, remitente, asunto, extracto de texto, badge «Adjuntos» con
  cantidad.
- Keywords y sugerencias usan la lista de ámbito `correo` y `contarPalabras` sobre
  `asunto + texto`.
- Importación envía `ambito: "correo"`, `grupoId = etiquetaId`, `grupoNombre = nombre`.

### 8.5 Modal de configuración (`ExtraccionConfigModalComponent`)

Visible sólo para `administrador` (el botón no se muestra al resto; el backend responde
403 igualmente).

- Dos secciones:
  - **WAHA**: `baseUrl`, `session`, `apiKey` (`type="password"`, placeholder con la
    máscara actual; vacío = no cambiar). Botón «Quitar override» para volver a entorno.
  - **Google / Gmail**: `clientId`, `clientSecret` (`password`), `refreshToken`
    (`password`), `userId` (default `me`). Botones «Quitar override» por campo o
    sección.
- Muestra `origen` y `faltantes` actuales; nota de que los secretos nunca se vuelven a
  mostrar.
- Validación local (URL, longitudes) y errores del backend inline. Los límites locales
  replican los del backend: `baseUrl` 512, `session` 64, `apiKey` 512, `clientId` 256,
  `clientSecret` 512, `refreshToken` 2048 y `userId` 320; `baseUrl` exige `http(s)` sin
  credenciales/query/hash y `session`/`userId` siguen sus patrones.
- Semántica de campos: los secretos vacíos conservan el valor actual; los campos no
  secretos vacíos envían `""` para quitar el override y volver al entorno (o a `me` en
  `userId`). «Quitar override» limpia la sección completa.
- Guardar: `PUT /config`; éxito → `AvisosService.exito` y refrescar estado de la página.

### 8.6 Accesibilidad y convenciones

- Todos los modales: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, foco inicial,
  Escape cierra sólo el diálogo superior (`esDialogoSuperior`), clic en el scrim cierra,
  `salirModal()` para animación.
- Inputs con `<label>` asociado; checkboxes con etiqueta accesible; contadores y errores
  con `aria-live="polite"`.
- `ChangeDetectionStrategy.OnPush` y signals en todos los componentes.
- HTTP con `urlApi()` y errores con `aErrorApi()`; avisos globales con `AvisosService`.
- Estilos con las clases existentes (`modal-scrim`, `modal`, `modal-head`, `modal-body`,
  `modal-foot`, `button-primary`, `icon-button`, `form-label`) y variables del tema.

## 9. Seguridad y privacidad

- Secretos cifrados con `pgp_sym_encrypt` y `APP_CRYPTO_KEY`; nunca se devuelven ni se
  registran.
- `GET /config` sólo expone estado, origen, faltantes y máscara.
- Rutas de proveedores exigen sesión y rol; `PUT /config` sólo administrador.
- Validación estricta de `baseUrl` (http/https, sin credenciales/query/hash) y de
  `grupoId`/`etiquetaId` para evitar inyección de URL/SSRF.
- No se descargan medios ni adjuntos; sólo metadatos.
- Los mensajes importados pueden contener datos personales: RLS de lectura exige
  `core.clasificacion_max() >= 2` y escritura `core.puede_editar()`.
- Logs: sólo códigos de error y duración; nunca cuerpos de mensajes, tokens ni API keys.
- `raw_ingest` no se toca; si en el futuro se requiere alimentar el pipeline, se hará con
  un puente explícito que calcule `sender_hmac` y respete la partición mensual.

## 10. Plan de pruebas

### 10.1 Backend (`node --experimental-strip-types --test`)

Añadir a `package.json` script `test:lib`:

- `lib/extraccion/waha.spec.ts`
  - Construcción de URL y cabeceras (`X-Api-Key`, `downloadMedia=false`).
  - Normalización de grupos y mensajes (autor, fecha, media, texto vacío).
  - Filtro por fecha en `America/Lima` y por `q` sin tildes.
  - Mapeo de errores: 401/403 → `WAHA_AUTH`, 404 → `GRUPO_NO_ENCONTRADO`, 429, timeout.
  - `fetch` inyectado/mockeado; sin red real.
- `lib/extraccion/gmail.spec.ts`
  - Refresh token: cuerpo `application/x-www-form-urlencoded`, caché y renovación.
  - `invalid_grant` → `GMAIL_AUTH`; scope insuficiente → `GMAIL_SCOPE`.
  - Construcción de `q` con fechas inclusivas y búsqueda saneada.
  - Parseo de `payload` `text/plain`, fallback `text/html`, adjuntos y truncado.
  - Reintento en 429 con backoff y `GMAIL_RATE_LIMIT` al agotar.
  - `fetch` mockeado.
- `lib/extraccion/keywords.spec.ts`
  - `normalizarTermino` (tildes, mayúsculas, espacios, signos).
  - Validación de longitud y ámbito.
- `lib/extraccion/config.spec.ts`
  - Resolución BD > entorno, cálculo de `origen` y `faltantes`.
  - Máscara de secretos y que `GET` no incluya valores completos.
  - Validación de `baseUrl`, `session`, `userId`.

### 10.2 Frontend (Vitest)

- `angular/src/app/features/extraccion/extraccion.palabras.spec.ts`
  - `normalizarTexto` y `tokenizar` (tildes, mayúsculas, signos, números, cortos).
  - Stopwords: no aparecen en sugerencias.
  - `contarPalabras`: frecuencia, orden, `minFrecuencia`, `limite`, `excluir`.
  - `contarPalabras` sobre asunto + texto en correo.
  - `contieneKeyword`: palabra simple, frase de varias palabras, sin falsos positivos por
    subcadena.
  - `filtrarMensajes`: lista vacía de keywords, modo `cualquiera`, modo `todas`, sin
    coincidencias.
- `angular/src/app/features/extraccion/extraccion.service.spec.ts`
  - URLs con `urlApi()`, métodos HTTP, query params, cuerpos y mapeo de errores con
    `aErrorApi()` usando `HttpTestingController`.
- `angular/src/app/features/extraccion/extraccion.config.spec.ts`
  - Límites y patrones de validación locales alineados con `lib/extraccion/config.ts`.
- Componentes: pruebas básicas de estados (cargando/error/vacío) con servicio mockeado si
  el tiempo lo permite; el núcleo de lógica queda cubierto por las funciones puras.

### 10.3 Comandos de verificación

```bash
npm run typecheck
npm --prefix angular run test:ci
npm run test:lib
```

### 10.4 Pruebas manuales / E2E

1. Configurar WAHA y Gmail desde el modal como administrador; verificar que `GET /config`
   devuelve máscaras y `faltantes` correctos.
2. Quitar overrides y comprobar fallback a variables de entorno.
3. Como sectorista: no ve «Configurar accesos»; puede importar y gestionar keywords.
4. Como `consulta_lectura`: no ve la vista/botones; la API responde 403.
5. WAHA: listar grupos, buscar mensajes por rango y texto, seleccionar varios, importar;
   reimportar los mismos y verificar `duplicados`.
6. Gmail: listar etiquetas, buscar por etiqueta/fecha/texto, importar; verificar asunto,
   remitente, texto y adjuntos (sólo metadatos).
7. Keywords: agregar, duplicar (409), eliminar, filtrar con «cualquiera» y «todas»,
   guardar sugerencia.
8. Errores: WAHA caído/timeout, API key inválida, Gmail `invalid_grant`, rate limit,
   falta `APP_CRYPTO_KEY`, lote > 200 mensajes.

## 11. Archivos a crear/modificar

### Backend

| Acción | Archivo |
|---|---|
| Crear | `lib/extraccion/config.ts` — resolución BD/entorno, cifrado/descifrado, máscara, validación |
| Crear | `lib/extraccion/waha.ts` — cliente WAHA, normalización y errores |
| Crear | `lib/extraccion/gmail.ts` — OAuth2 refresh token, Gmail API, query `q`, normalización, reintentos |
| Crear | `lib/extraccion/keywords.ts` — normalización de términos |
| Crear | `lib/db/repos/extraccion.ts` — consultas de config, keywords, mensajes e importación transaccional |
| Crear | `app/api/v1/extraccion/config/route.ts` — `GET`, `PUT` |
| Crear | `app/api/v1/extraccion/whatsapp/grupos/route.ts` — `GET` |
| Crear | `app/api/v1/extraccion/whatsapp/mensajes/route.ts` — `GET` |
| Crear | `app/api/v1/extraccion/correo/etiquetas/route.ts` — `GET` |
| Crear | `app/api/v1/extraccion/correo/mensajes/route.ts` — `GET` |
| Crear | `app/api/v1/extraccion/keywords/route.ts` — `GET`, `POST` |
| Crear | `app/api/v1/extraccion/keywords/[id]/route.ts` — `DELETE` |
| Crear | `app/api/v1/extraccion/importar/route.ts` — `POST` |
| Crear | `lib/extraccion/waha.spec.ts`, `gmail.spec.ts`, `keywords.spec.ts`, `config.spec.ts` |
| Modificar | `package.json` — añadir specs a `test:lib` |
| Modificar | `.env.example` — documentar `WAHA_URL`, `WAHA_SESSION`, `WAHA_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_USER_ID` |

### Base de datos

| Acción | Archivo |
|---|---|
| Crear | `migration/113_extraccion_mensajes.sql` — tablas, índices, RLS, privilegios, comentarios, `migracion_log` |

### Frontend Angular

| Acción | Archivo |
|---|---|
| Crear | `angular/src/app/features/extraccion/extraccion.tipos.ts` — DTOs y tipos |
| Crear | `angular/src/app/features/extraccion/extraccion.palabras.ts` — normalización, stopwords, conteo, filtrado |
| Crear | `angular/src/app/features/extraccion/extraccion.service.ts` — cliente HTTP con `urlApi()`/`aErrorApi()` |
| Crear | `angular/src/app/features/extraccion/extraccion.page.ts` y `.html` — vista principal |
| Crear | `angular/src/app/features/extraccion/extraccion-whatsapp-modal.component.ts` y `.html` |
| Crear | `angular/src/app/features/extraccion/extraccion-correo-modal.component.ts` y `.html` |
| Crear | `angular/src/app/features/extraccion/extraccion-config-modal.component.ts` y `.html` |
| Crear | `angular/src/app/features/extraccion/extraccion-keywords.component.ts` y `.html` — chips, sugerencias, alta/baja |
| Crear | `angular/src/app/features/extraccion/extraccion.palabras.spec.ts` |
| Crear | `angular/src/app/features/extraccion/extraccion.service.spec.ts` (opcional) |
| Modificar | `angular/src/app/app.routes.ts` — ruta `extraccion` |
| Modificar | `angular/src/app/layouts/shell/shell.component.ts` — enlace en `GESTIÓN DE IYC`, flag `soloSiPuedeEditar` y filtro |
| Modificar | `angular/src/app/shared/ui/icono.component.ts` — iconos `correo`/`whatsapp` (opcional) |

### Documentación

| Acción | Archivo |
|---|---|
| Crear | `docs/07_frontend/extraccion-mensajes-diseno.md` — este documento |
| Opcional | `docs/06_operacion/EXTRACCION_CREDENCIALES.md` — guía paso a paso de WAHA y Google Cloud/OAuth |
| Opcional | `docs/07_frontend/mapa-sitio.md` — añadir la ruta `/extraccion` |

## 12. Riesgos y seguimiento

| Riesgo | Mitigación |
|---|---|
| WAHA devuelve historial limitado y sin paginación por fecha | `limite` hasta 500, filtro de fechas y aviso `truncado`; documentar que se acote el rango. |
| Gmail API agota cuota con muchos `messages.get` | `maxResults` 100, concurrencia 5, reintentos acotados y filtros de fecha/etiqueta. |
| Refresh token revocado o sin scope | Error claro `GMAIL_AUTH`/`GMAIL_SCOPE` y guía de reautorización. |
| Secretos filtrados en logs o respuestas | `GET` con máscara, logs sólo con códigos, pruebas que verifican ausencia de secretos. |
| Keywords por frecuencia no son sustantivos exactos | Se presentan como sugerencias; el usuario elige y guarda manualmente. |
| Duplicados al reimportar | `unique (ambito, origen_id)` + `on conflict do nothing` y contador `duplicados`. |
| `raw_ingest` sigue sin recibir estos mensajes | Fuera de alcance; puente futuro con HMAC y partición mensual si se requiere. |
