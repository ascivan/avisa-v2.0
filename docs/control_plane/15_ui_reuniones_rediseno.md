# 15 · UI de Reuniones · rediseño de la vista y del modal

## 1. Objetivo y alcance

Rediseñar la vista de **Reuniones** (`/reuniones`) y el modal compartido de reunión para que:

- El switch muestre primero **Eventos** y luego **Espacios de diálogo**.
- La tabla de **Eventos** use la misma estructura visual e interacción que la tabla de
  **Espacios de diálogo** (clase `.reuniones-tabla`, fila clicable, hover, foco y chevron).
- El modal de reunión tenga el orden pedido: carga/preview de la lista de asistencia →
  local, región, fecha de inicio y caso relacionado → participantes con buscador, tabla y
  acciones.
- «Programar reunión» abra un modal propio con ruedas de día, mes, hora y duración.
- «Iniciar reunión ahora» dispare el correo automático y muestre/abra el enlace de Google Meet.
- El modal se abra desde **Espacios de diálogo** (`/mesas`) y desde **Eventos**
  (`/reuniones`, pestaña Eventos).

El alcance de código se limita a:

- `angular/src/app/features/reuniones/**`
- `angular/src/app/features/mesas/**`
- `angular/src/app/features/resultados/**`
- Componentes compartidos nuevos: `angular/src/app/shared/ui/rueda-selector.component.ts`

No se modifican los specs en conflicto preexistentes (`seguimiento/*.spec.ts`,
`lib/db/repos/commitments-extensiones-reglas.spec.ts`).

## 2. Referencias

- `docs/01_requisitos/ERS_AVISA_PRODUCE_v0.6.md`: preparación de reuniones, fichas de actor,
  listas de asistencia e historial por actor.
- `docs/Documento de Modificaciones - Proyecto AVISA.md`, RF-01: alta rápida, listas de
  asistencia, historial y módulo de reuniones.
- `docs/control_plane/13_ui_resultados_reuniones.md`: diseño previo del modal y de la lista.
- `docs/control_plane/11_decisiones_cerradas_workflow.md`: una subida = una reunión;
  propuesta-first y revisión humana.
- `docs/07_frontend/REDISENO_MODALS_LEAN.md`: patrones de modal, foco, cierre y formularios.

## 3. Componentes nuevos y modificados

### 3.1 Nuevos

| Componente / servicio | Ruta | Responsabilidad |
| --- | --- | --- |
| `RuedaSelectorComponent` (`app-rueda-selector`) | `shared/ui/rueda-selector.component.ts` | Rueda reutilizable de números con arrastre vertical (pointer/touch), rueda del ratón, clic y teclado. Emite `valorCambio`; no conoce reglas de negocio. |
| `ProgramarReunionComponent` (`app-programar-reunion`) | `features/reuniones/programar-reunion.component.{ts,html,css}` | Modal de programación: botón atrás, ruedas de día/mes/hora/duración, toggle de aviso, canal correo/WhatsApp y texto por defecto. |
| `ReunionesBorradorService` | `features/reuniones/reuniones-borrador.service.ts` | Caché en memoria del borrador de reunión nueva: ficha, participantes, archivo PDF/imagen (data URL), extracción y programación. |

### 3.2 Modificados

| Archivo | Cambio |
| --- | --- |
| `features/reuniones/reuniones.page.{ts,html,css}` | Switch con etiquetas «Eventos» y «Espacios de diálogo», en ese orden; vista inicial `eventos`; tabla de Eventos unificada con `.reuniones-tabla`, fila clicable, hover y chevron; `abrirEvento()` abre el modal de reunión. |
| `features/reuniones/reunion-modal.component.{ts,html,css}` | Nuevo orden del modal; carga/preview de lista; local/región/fecha/caso; participantes con buscador, tabla y acciones; eliminación de «Avisar a todos» y «Revisar lista / foto»; apertura de programar; inicio con correo y Meet; alta de actor encima. |
| `features/resultados/resultados.mapeo.ts` | Campos opcionales `region`, `localId`, `localNombre`, `enlaceMeet`, `correo` y cabecera opcional de `Extraccion`; se añaden sólo si la API los trae para no romper consumidores ni specs. |
| `features/resultados/resultados.service.ts` | `listarLocales`, `buscarCasos`, `obtenerCorreoActor`, `enviarCorreoInstitucional`; contratos TODO `crearReunion`, `actualizarReunion`, `programarReunion`. |
| `features/mesas/mesas.page.{ts,html}` | Guarda el caso espejo de la mesa y lo pasa como `casoInicial` al modal de reunión. |
| `features/mesas/mesa-panel.component.ts` | `abrirReunion` emite el `casoCodigo` de la mesa (o `null`) en lugar de `void`. |

`ListaAsistenciaComponent` (`features/resultados/lista-asistencia.component.ts`) **no se usa**
dentro del modal de reunión. Se conserva porque `/resultados` todavía lo abre desde su botón
«Tomar foto de la lista de asistencia»; el rediseño de `/resultados` queda fuera de este
alcance.

## 4. Modal de reunión

### 4.1 Modos

| Modo | Condición | Comportamiento |
| --- | --- | --- |
| Crear | Sin `[reunion]` ni `[reunionId]` | Formulario vacío con defaults; restaura el borrador cacheado si existe; permite cargar PDF/imagen y elegir caso manualmente. |
| Ver / editar | Con `[reunion]` o `[reunionId]` | Carga `GET /v1/reuniones/{id}/participantes`; rellena ficha y lista; todos los campos quedan editables. |

### 4.2 Orden visual

1. **Lista de asistencia** (sección superior)
   - Input de archivo oculto `accept="image/*,application/pdf"`, sin prompt de texto.
   - Botón «Cargar lista de asistencia (PDF o imagen)»; máximo 20 MB.
   - Vista previa: miniatura si es imagen; ficha con icono y nombre si es PDF.
   - Estado de subida y extracción; nota ámbar cuando el motor no está configurado.
   - Preview de datos leídos por el pipeline: asistentes y cabecera opcional
     (título, fecha, lugar, región, caso). El preview rellena los campos del modal, que
     siguen siendo editables.
   - Aviso de decisiones: filas marcadas como «Actor nuevo» o «Posible duplicado», con
     coincidencias clicables para vincular y botón «Crear actor/autoridad».
2. **Datos de la reunión**
   - Local (`select` desde `GET /v1/locales`).
   - Región deducida del local (sólo lectura).
   - Fecha de inicio (`input type="date"`).
   - Caso relacionado (buscador `GET /v1/cases`, opcional; se puede quitar).
3. **Participantes**
   - Buscador de actores (`GET /v1/actors?q=`).
   - Tabla editable si hay participantes: nombre, cargo, estado de vínculo, asistencia,
     coincidencias y acciones (crear actor / quitar).
   - Fila única de acciones: **Programar reunión** e **Iniciar reunión ahora**.

El pie del drawer contiene «Cerrar» y «Crear reunión» / «Guardar cambios».

### 4.3 Estados del modal

| Estado | Señal / condición | UI |
| --- | --- | --- |
| Cargando reunión | `cargando()` | Nota «Cargando la reunión…» |
| Error de carga | `error()` | Mensaje y botón Cerrar |
| Archivo seleccionado | `archivoLista()` | Preview de imagen/PDF y nombre/tamaño |
| Subiendo archivo | `subiendoArchivo()` | «Guardando archivo…» |
| Extrayendo | `extrayendo()` | «Leyendo la lista…» |
| Extracción disponible | `extraccion().disponible === true` | Nota verde con cantidad y motor |
| Extracción no disponible | `extraccion().disponible === false` | Nota ámbar con `nota` del backend |
| Actores nuevos / duplicados | `participantesNuevos()`, `participantesDuplicados()` | Bloque ámbar de advertencia y badges por fila |
| Alta de actor abierta | `mostrandoAltaActor()` | `app-actor-panel-alta` encima del modal |
| Programar abierto | `mostrandoProgramar()` | `app-programar-reunion` encima del modal |
| Guardando | `guardando()` | Botón «Guardando…» |
| Aviso | `aviso()` / `avisoTipo()` | Nota verde, ámbar o roja |
| Confirmando inicio | `confirmandoInicio()` | Confirmación en la fila de acciones |
| Iniciando | `iniciando()` | «Iniciando…» |
| Meet listo | `enlaceMeet()` | Enlace y botón «Abrir Google Meet» |
| Mensaje WhatsApp abierto | `mensajeAbierto()` | `app-mensaje-panel` encima |

### 4.4 Carga de archivo y extracción

- **Edición de reunión existente**: el archivo se sube con `POST /v1/adjuntos`
  (`entidadTipo="reunion"`, `entidadId=reunion.id`), luego se llama
  `POST /v1/resultados/extraccion` con `{ reunionId, adjuntoId }`. La respuesta rellena
  la lista y, si viene `cabecera`, los campos de ficha.
- **Creación de reunión nueva**: no existe todavía `POST /v1/reuniones`; el archivo queda
  en caché (data URL) y visible en el modal. Al existir el endpoint, `guardarNueva()`
  sube el archivo pendiente y dispara la extracción (`subirArchivoPendiente`).
- **PDF**: la UI acepta `application/pdf` y lo envía igual que una imagen. El endpoint
  actual de extracción pasa `mime` al motor, pero el contrato y el pipeline de PDF quedan
  pendientes de backend (ver §6).
- **Verificación de actores**: al aplicar una extracción se contrastan hasta 30 nombres
  contra `GET /v1/actors?q=` (tope `MAX_VERIFICACION`). Coincidencia exacta → existente;
  varias coincidencias parciales → posible duplicado; sin coincidencias → actor nuevo.
  El contraste es una ayuda: ninguna fila se vincula sin revisión humana.

### 4.5 Alta de actor / autoridad

- Las filas nuevas o duplicadas ofrecen «Crear actor/autoridad».
- Se monta `app-actor-panel-alta` encima del modal con `regionCaso` de la reunión.
- Al emitir `creado`, la fila objetivo se vincula con el nuevo actor y se cierra el alta.
- Antes de abrir el alta se guarda el borrador en `ReunionesBorradorService`; al volver,
  el modal conserva ficha, participantes, archivo y preview.
- Supuesto: `ActorPanelAltaComponent` no acepta un nombre inicial como input; el nombre
  se escribe en el alta. La fila propuesta permanece visible para no perder el contexto.

## 5. Modal «Programar reunión»

- Se monta como modal centrado (`.modal-scrim` + `.modal`) encima del drawer.
- Cabecera con botón **Atrás** y cierre; Escape y clic en el fondo vuelven al modal de
  reunión. Foco inicial en el panel y trampa de Tab.
- Ruedas `app-rueda-selector`:
  - Día: 1–31.
  - Mes: 1–12 con etiquetas de mes.
  - Hora de inicio: 0–23.
  - Duración: 15, 30, 45, 60, 90, 120, 180, 240 minutos.
- El año se resuelve en el componente: el año actual y, si el día/mes ya pasó, el siguiente.
  Si el día no existe en el mes elegido se muestra error y se deshabilita confirmar.
- Toggle «Enviar aviso a todos» y selector de canal **Correo / WhatsApp**.
- Texto por defecto editable (asunto y cuerpo) con botón «Restablecer texto por defecto».
- Al confirmar emite `ProgramacionReunion` al modal de reunión; éste llama a
  `ResultadosService.programarReunion` y, si el toggle está activo, envía el aviso.

## 6. Flujos de apertura

```mermaid
flowchart TD
    E["/reuniones · pestaña Eventos (inicial)"] -->|clic en fila o botón Abrir reunión| N["app-reunion-modal · modo crear"]
    S["/reuniones · pestaña Espacios de diálogo"] -->|clic en fila| D["app-reunion-modal · modo editar"]
    M["/mesas · cabecera"] -->|Abrir reunión| N
    P["/mesas · ficha de mesa"] -->|Abrir reunión + casoInicial| N
    N -->|Programar reunión| PR["app-programar-reunion"]
    N -->|Iniciar reunión ahora| INI["PATCH /v1/reuniones/{id} + correo + Meet"]
    D -->|Programar reunión| PR
    D -->|Iniciar reunión ahora| INI
    N -->|Crear actor/autoridad| AA["app-actor-panel-alta (encima)"]
    D -->|Crear actor/autoridad| AA
```

- **Desde Mesas**: el botón de cabecera abre en modo crear sin caso; el botón de la ficha
  de mesa emite el `casoCodigo` y el modal lo preselecciona en «Caso relacionado».
- **Desde Eventos**: el botón «Abrir reunión» y el clic en una fila abren en modo crear.
  No se asocia el evento a una reunión porque `GET /v1/eventos` no expone esa relación.
- **Desde Espacios de diálogo**: el clic en una fila abre en modo editar con la reunión
  preseleccionada.

## 7. Contrato con el backend

### 7.1 Endpoints existentes usados

| Uso | Endpoint |
| --- | --- |
| Listar espacios de diálogo (reuniones) | `GET /v1/resultados/reuniones` |
| Participantes y detalle | `GET /v1/reuniones/{id}/participantes` |
| Vincular asistentes | `POST /v1/resultados/asistentes` |
| Adjuntar lista | `POST /v1/adjuntos` (`entidadTipo="reunion"`) |
| Extraer lista | `POST /v1/resultados/extraccion` |
| Buscar / crear actores | `GET /v1/actors`, `POST /v1/actors` |
| Correo público del actor | `GET /v1/actors/{uid}` |
| Locales | `GET /v1/locales` |
| Casos | `GET /v1/cases` |
| Iniciar reunión | `PATCH /v1/reuniones/{id}` |
| Correo institucional | `POST /v1/mensajes/correo` |
| Eventos e historial | `GET /v1/eventos`, `GET /v1/eventos/asistencia` |

### 7.2 Endpoints faltantes (TODO documentado en `ResultadosService`)

1. **Crear reunión** — `POST /v1/reuniones`
   ```json
   {
     "titulo": "Reunión de diálogo",
     "localId": "uuid|null",
     "localNombre": "Sala 1",
     "region": "Lima",
     "fechaInicio": "2026-12-10",
     "casoCodigo": "CS-...",
     "participantes": [
       { "actorId": "uuid", "nombre": "Nombre", "cargo": "Cargo", "asistencia": true }
     ]
   }
   ```
   Respuesta esperada: `ReunionDetalle`.
2. **Actualizar ficha** — `PATCH /v1/reuniones/{id}` con campos de ficha. El handler actual
   sólo implementa «iniciar» (mueve `fecha` a `now()` y marca `programada=false`) e ignora
   el cuerpo; no se reutiliza para no alterar la fecha por accidente.
3. **Programar** — `PATCH /v1/reuniones/{id}/programar` (o ampliación del PATCH anterior)
   con `fecha`, `horaInicio`, `duracionMinutos`, `notificar`, `canal`, `asunto`, `mensaje`.
4. **Extracción en borrador / PDF** — permitir `POST /v1/resultados/extraccion` con un
   archivo temporal (base64 o adjunto de borrador) antes de crear la reunión, y soportar
   PDF además de imagen.
5. **Correo de participantes** — `GET /v1/reuniones/{id}/participantes` sólo devuelve
   `tieneTelefono`; no expone correo. Para el envío automático a personas se requiere
   exponer un correo autorizado o un endpoint de aviso masivo. Hoy se usa `GET /v1/actors/{uid}`
   (`email_contacto`, público en organizaciones) y se informa cuántos quedaron sin correo.
6. **Enlace de Google Meet** — `PATCH /v1/reuniones/{id}` puede devolver `enlaceMeet`; mientras
   no lo haga, la UI usa `https://meet.google.com/new` como enlace real de Google Meet.
7. **WhatsApp masivo** — el toggle de WhatsApp abre `app-mensaje-panel` con los participantes
   para revisar teléfonos PII y abrir los enlaces `wa.me`; no se simula un envío masivo.
8. **Baja de participante** — sigue sin existir `DELETE` de `core.reunion_participantes`;
   quitar una fila sólo la excluye del envío local, como ya documentaba el diseño 13.

## 8. Caché del PDF/imagen y del borrador

- `ReunionesBorradorService` guarda en señales de sesión:
  - `archivo`: nombre, MIME, tamaño, data URL y si es imagen;
  - `extraccion`: última lectura del pipeline;
  - ficha (local, región, fecha, caso, título), participantes y programación.
- El archivo se lee con `FileReader` y se muestra de inmediato (imagen en `<img>`, PDF con
  icono/nombre). No se usa `localStorage` por tamaño y porque el borrador es de sesión.
- Al abrir el alta de actor se guarda el borrador; al volver, el modal restaura el estado
  y el archivo sigue visible.
- En modo edición el archivo se sube a la reunión existente y se procesa de inmediato; en
  modo creación se conserva en caché hasta que exista `POST /v1/reuniones`.

## 9. Supuestos y decisiones

1. **Año de programación**: las ruedas piden día y mes, no año; se usa el año actual y se
   pasa al siguiente si la fecha ya pasó.
2. **Hora de inicio**: se elige la hora en punto (0–23); los minutos quedan en `:00`.
3. **Caso desde Mesas**: se usa `mesa.casoCodigo` como `casoInicial`; no se inventa local.
4. **Eventos sin relación de reunión**: el clic en Eventos abre el modal en modo crear.
5. **Preview de extracción**: para reunión existente es real; para reunión nueva queda el
   archivo cacheado y visible con aviso de que la lectura se ejecuta al crear (backend TODO).
6. **Iniciar reunión**: el correo automático intenta obtener el correo público del actor y
   usa `POST /v1/mensajes/correo`; si no hay correo disponible, se informa sin simular envío.
   El enlace de Meet se muestra y se ofrece «Abrir Google Meet».
7. **Alta de actor**: se reutiliza `ActorPanelAltaComponent` sin modificarlo; no hay input
   de nombre inicial, por lo que el nombre se escribe en el alta.
8. **Lista de asistencia legada**: `ListaAsistenciaComponent` deja de usarse en el modal de
   reunión, pero se conserva para `/resultados` hasta que esa vista se rediseñe.

## 10. Validación

- `npm --prefix angular run typecheck`
- `npm --prefix angular run test:ci`
- `npm --prefix angular run build`
