# Credenciales de extracción (WAHA y Gmail API)

Guía breve para configurar los accesos que usa la vista **Extracción** de AVISA.
Los datos se pueden guardar desde la propia vista (como `administrador`) o como
respaldo en `.env`. La base de datos tiene prioridad sobre el entorno.

> Los secretos se cifran con `APP_CRYPTO_KEY` (`pgp_sym_encrypt`). Si falta esa
> variable, guardar o leer secretos responde `503 CRYPTO_NO_DISPONIBLE`. La API
> nunca devuelve ni registra el valor completo de un secreto.

## 1. WhatsApp vía WAHA

1. Levantar WAHA y crear/activar una sesión (por ejemplo `default`).
2. Obtener la URL base de la API, normalmente `http://localhost:3000/api` o la
   URL pública del servidor WAHA. Debe ser `http://` o `https://`, sin usuario,
   contraseña, query ni hash.
3. Obtener la API key de WAHA (cabecera `X-Api-Key`).
4. Ingresar en la vista **Extracción → Configurar accesos → WAHA**:
   - `baseUrl`: URL base de WAHA.
   - `session`: nombre de la sesión (por defecto `default`).
   - `apiKey`: API key de WAHA.
5. Alternativa por entorno (`.env`):
   ```dotenv
   WAHA_URL=http://localhost:3000/api
   WAHA_SESSION=default
   WAHA_API_KEY=...
   ```

La extracción consulta `GET {baseUrl}/{session}/groups` y
`GET {baseUrl}/{session}/chats/{grupoId}@g.us/messages?limit=...&downloadMedia=false`.
No descarga medios: sólo guarda metadatos.

## 2. Correo vía Gmail API (OAuth2)

No confundir con `GMAIL_USER` / `GMAIL_APP_PASSWORD`, que son sólo para el envío
SMTP (`lib/mail/gmail.ts`). La extracción usa OAuth2 con un **refresh token**.

### 2.1 Crear el proyecto y habilitar Gmail API

1. Entrar a [Google Cloud Console](https://console.cloud.google.com/) y crear
   (o seleccionar) un proyecto.
2. En **APIs y servicios → Biblioteca**, buscar **Gmail API** y habilitarla.

### 2.2 Pantalla de consentimiento OAuth

1. Ir a **APIs y servicios → Pantalla de consentimiento OAuth**.
2. Elegir tipo **Interno** (recomendado para cuentas de la organización) o
   **Externo** en pruebas.
3. Completar nombre de la aplicación, correo de soporte y correo del
   desarrollador.
4. Agregar el scope:
   `https://www.googleapis.com/auth/gmail.readonly`
   (también se acepta `https://www.googleapis.com/auth/gmail.modify`).
5. Si la app está en modo prueba, agregar como usuario de prueba la cuenta de
   Gmail que se va a leer.

### 2.3 Crear credenciales OAuth 2.0

1. Ir a **APIs y servicios → Credenciales → Crear credenciales → ID de cliente
   de OAuth**.
2. Elegir **Aplicación web** o **Aplicación de escritorio**.
3. Si es aplicación web, agregar el URI de redirección que se usará para
   autorizar (por ejemplo `http://localhost` o el de OAuth Playground).
4. Copiar `clientId` y `clientSecret`.

### 2.4 Obtener el refresh token

Se necesita autorizar con `access_type=offline` y `prompt=consent` para que
Google entregue un refresh token. Opciones:

- **OAuth 2.0 Playground** (`https://developers.google.com/oauthplayground/`):
  1. En el engranaje, marcar *Use your own OAuth credentials* e ingresar
     `clientId` y `clientSecret`.
  2. En *Step 1*, pegar el scope
     `https://www.googleapis.com/auth/gmail.readonly` y autorizar.
  3. En *Step 2*, canjear el código por tokens y copiar el **Refresh token**.
- **Flujo propio**: construir la URL de autorización con
  `scope=https://www.googleapis.com/auth/gmail.readonly`,
  `access_type=offline`, `prompt=consent` y `response_type=code`; luego canjear
  el código en `https://oauth2.googleapis.com/token`.

Si el refresh token se revoca o cambia la contraseña de la cuenta, hay que
repetir la autorización. La API responderá `502 GMAIL_AUTH`.

### 2.5 Guardar las credenciales

En la vista **Extracción → Configurar accesos → Google / Gmail**:

- `clientId`
- `clientSecret`
- `refreshToken`
- `userId`: `me` (la cuenta autorizada) o un correo electrónico.

Alternativa por entorno (`.env`):

```dotenv
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REFRESH_TOKEN=...
GOOGLE_USER_ID=me
```

## 3. Comprobaciones rápidas

- `GET /api/v1/extraccion/config` debe mostrar `configurado: true`, `origen`
  (`bd`, `entorno` o `mixto`), `faltantes: []` y máscaras `••••1234`.
- `GET /api/v1/extraccion/whatsapp/grupos` debe listar los grupos de la sesión.
- `GET /api/v1/extraccion/correo/etiquetas` debe listar las etiquetas de Gmail.
- Si se borra un campo en la vista (o se envía `null`/`""` en `PUT /config`),
  AVISA vuelve al respaldo de `.env`.
