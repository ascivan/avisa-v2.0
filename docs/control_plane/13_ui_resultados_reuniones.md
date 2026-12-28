# 13 · UI de Resultados y modal de reuniones (lista de asistencia)

## 1. Objetivo y alcance

Este documento diseña la UI de la lista de asistencia de reuniones y el modal de reunión
compartido. El objetivo es que la opción **«Tomar foto de la lista de asistencia»** viva en el
modal de reuniones, que ese modal se pueda abrir desde **Espacios de diálogo** (`/mesas`) y desde
**Eventos** (`/reuniones`, vista `eventos`), y que cada apertura permita revisar, agregar, quitar
o editar asistentes con el contador actualizado.

El alcance de implementación se limita a:

- `angular/src/app/features/resultados/**`
- `angular/src/app/features/reuniones/**`
- `angular/src/app/features/mesas/**`

No se agregan rutas ni endpoints. Se reutilizan los contratos existentes:

- `GET /v1/resultados/reuniones`
- `GET /v1/reuniones/{id}/participantes`
- `POST /v1/resultados/asistentes`
- `POST /v1/resultados/extraccion`
- `POST /v1/adjuntos` (foto como adjunto `entidadTipo="reunion"`)
- `GET /v1/actors` y `POST /v1/actors` (búsqueda y alta rápida)
- `PATCH /v1/reuniones/{id}` («Iniciar la reunión ahora»)
- `GET /v1/eventos` y `GET /v1/eventos/asistencia` (vista de Eventos)

## 2. Referencias de requerimiento

- `docs/Documento de Modificaciones - Proyecto AVISA.md`, RF-01:
  - **Lista Temporal y Generar Listado Temporal**: la lista de asistencia se revisa y se depura
    individualmente (Quitar) o de forma masiva.
  - **Historial de asistencia por actor**: cada lista se persiste vinculada al evento y a los
    actores, para consultar desde la ficha del actor los eventos a los que asistió.
  - **Alta rápida**: desde una ventana emergente se puede crear un actor u organización con datos
    mínimos y vincularlo sin salir del flujo.
- `docs/01_requisitos/ERS_AVISA_PRODUCE_v0.6.md`, HU-02: la lista de asistencia devuelve nombre,
  cargo, organización y contacto autorizado.
- `docs/control_plane/11_decisiones_cerradas_workflow.md`:
  - una subida = una reunión;
  - si hay reunión preseleccionada se valida contra ella; si no, se propone una nueva;
  - todo match/no-match pasa por revisión humana (propuesta-first);
  - la UI de HITL edita la propuesta, no el CSV.
- `docs/control_plane/10_workflow_contraste_core.md`: el vínculo del participante se resuelve
  contra `core.reunion_participantes` (`reunion_id`, `actor_uid`, `cargo`, `asistio`).

## 3. Componentes

### 3.1 `ReunionModalComponent` (`app-reunion-modal`)

Modal lateral compartido (`drawer`) que concentra la ficha de una reunión de diálogo y su lista
de asistentes.

Responsabilidades:

- Recibir una reunión preseleccionada (`[reunion]` o `[reunionId]`) o abrir en modo selector.
- Cargar la cabecera y los participantes con `GET /v1/reuniones/{id}/participantes`.
- Mostrar la ficha: fecha, lugar, caso, asistentes.
- Permitir **agregar** participantes desde el directorio (`GET /v1/actors?q=`), **editar** el
  cargo de cada fila y **quitar** filas de la lista.
- Mantener el contador de participantes y de asistentes actualizado en cada cambio.
- Guardar los cambios con `POST /v1/resultados/asistentes` (UPSERT por `actorId`).
- Ofrecer el botón **«Tomar foto de la lista de asistencia»**, que abre
  `ListaAsistenciaComponent` con la reunión ya seleccionada.
- Conservar las acciones existentes de la reunión: «Iniciar la reunión ahora»
  (`PATCH /v1/reuniones/{id}`) y «Avisar a todos» (`app-mensaje-panel`).
- Emitir `cerrado` y `actualizado` para que el contenedor recargue su listado.

### 3.2 `ListaAsistenciaComponent` (`app-lista-asistencia`)

Se adapta el componente existente para recibir una reunión preseleccionada:

- `reunionInicial: ReunionResumen | null`
- `reunionId: string | null`

Cuando recibe una de las dos, carga los participantes actuales con
`GET /v1/reuniones/{id}/participantes` y los convierte en filas editables (`estado: vinculado`,
`origen: directorio`). Así el modal de foto abre con la lista real y el contador real, no con una
lista vacía.

El flujo de dos pasos se conserva:

1. **Paso 1 · Foto**: tomar/elegir imagen (`input type="file" accept="image/*"
   capture="environment"`), vista previa, o «Continuar sin foto».
2. **Paso 2 · Revisión**: filas editables (nombre, cargo), búsqueda en el directorio, alta rápida
   (`POST /v1/actors`), omitir/quitar, agregar a mano, y «Confirmar y vincular»
   (`POST /v1/resultados/asistentes`).

La foto se sube como adjunto de la reunión (`AdjuntosService.subir('reunion', ...)`) y luego se
invoca `POST /v1/resultados/extraccion` con `{ reunionId, adjuntoId }`.

### 3.3 `ResultadosService` y `resultados.mapeo.ts`

Se agregan al servicio:

- `listarParticipantes(reunionId)` → `GET /v1/reuniones/{id}/participantes`.
- `iniciarReunion(reunionId)` → `PATCH /v1/reuniones/{id}`.

Y al mapeo:

- `ReunionDetalle` (`ReunionResumen & { programada: boolean | null }`).
- `ParticipanteReunion` (`actorId`, `nombre`, `cargo`, `organizacion`, `asistencia`,
  `tieneTelefono`).
- `ParticipantesReunion` (`items`, `reunion`).
- `aReunionDetalle`, `aParticipanteReunion`, `aParticipantesReunion`.
- `ActorOpcion.cargo` para mostrar el cargo en la búsqueda de participantes.

### 3.4 Contenedores

- `ReunionesPage` (`/reuniones`):
  - En la vista `reuniones`, clic en una fila abre `app-reunion-modal` con la reunión
    preseleccionada.
  - En la vista `eventos`, el botón **«Abrir reunión»** abre `app-reunion-modal` en modo selector.
- `MesasPage` (`/mesas`):
  - Botón **«Abrir reunión»** en la cabecera de la página.
  - Botón **«Abrir reunión»** en la cabecera de `app-mesa-panel` (ficha de la mesa), que emite
    `abrirReunion` al contenedor.
  - Ambos abren `app-reunion-modal` en modo selector.

## 4. Estados

### 4.1 Modal de reunión

| Estado | Señal / condición | UI |
| --- | --- | --- |
| Selector | `reunionActual() === null`, sin error, sin carga | Buscador de reuniones + lista de opciones |
| Cargando | `cargando()` | Nota «Cargando la reunión…» |
| Error de carga | `error()` sin reunión | Mensaje + «Reintentar» |
| Listo | `reunionActual()` | Ficha, botón de foto, inicio, participantes editables, añadir |
| Guardando | `guardando()` | Botón «Guardando…» deshabilitado |
| Guardado | `aviso()` | Nota verde con el resumen de `vincular` |
| Error de guardado | `errorGuardado()` | Mensaje de error |
| Iniciando | `iniciando()` | Confirmación y botón «Iniciando…» |
| Lista/foto abierta | `mostrandoLista()` | `app-lista-asistencia` apilado encima |
| Mensaje abierto | `mensajeAbierto()` | `app-mensaje-panel` apilado encima |

### 4.2 Lista de asistencia

| Estado | Señal | UI |
| --- | --- | --- |
| Captura | `paso() === 'captura'` | Botón de cámara/archivo, vista previa o «Continuar sin foto» |
| Subiendo foto | `subiendo()` | «Guardando…» |
| Extrayendo | `extrayendo()` | «Procesando…» |
| Revisión | `paso() === 'revision'` | Filas editables, notas de extracción, adjunto |
| OCR no disponible | `extraccion().disponible === false` | Nota ámbar: la lista arranca vacía y se escribe a mano |
| Confirmando | `confirmando()` | «Vinculando…» |
| Resultado | `resultado()` | Nota verde con vinculados/omitidos/errores |

## 5. Flujos de apertura

```mermaid
flowchart TD
    A["/reuniones · vista reuniones"] -->|clic en fila| M["app-reunion-modal (reunión preseleccionada)"]
    B["/reuniones · vista eventos"] -->|botón Abrir reunión| S["app-reunion-modal (selector)"]
    C["/mesas · cabecera o ficha de mesa"] -->|botón Abrir reunión| S
    S -->|elegir reunión| M
    M -->|GET /v1/reuniones/{id}/participantes| P["Lista editable + contador"]
    P -->|agregar / editar / quitar| P
    P -->|Guardar cambios| V["POST /v1/resultados/asistentes"]
    M -->|Tomar foto de la lista de asistencia| L["app-lista-asistencia (reunión preseleccionada)"]
    L -->|foto o Continuar sin foto| R["Revisión de asistentes"]
    R -->|Confirmar y vincular| V
    L -->|cerrar| M
```

### 5.1 Desde Espacios de diálogo (`/mesas`)

1. La persona usuaria pulsa «Abrir reunión» en la cabecera de `/mesas` o en la ficha de una mesa.
2. Se abre `app-reunion-modal` sin reunión preseleccionada.
3. El modal consulta `GET /v1/resultados/reuniones` y muestra el selector.
4. Al elegir una reunión, carga `GET /v1/reuniones/{id}/participantes`.
5. Ya en la ficha, puede editar la lista, guardar cambios o pulsar «Tomar foto de la lista de
   asistencia».

### 5.2 Desde Eventos (`/reuniones`, vista `eventos`)

1. La persona usuaria cambia el segmented a «Eventos y asistencia».
2. Pulsa «Abrir reunión» en la cabecera de la sección Eventos.
3. Se abre `app-reunion-modal` en modo selector y sigue el mismo flujo que desde Mesas.

### 5.3 Desde el listado de reuniones

1. Clic en una fila de la tabla de reuniones.
2. Se abre `app-reunion-modal` con la reunión preseleccionada; no se muestra el selector.
3. Se cargan los participantes y se muestra la ficha editable.

## 6. Contrato con el backend

### 6.1 Listar reuniones

`GET /v1/resultados/reuniones?q=&regiones=&tamano=&pageSize=`

Respuesta normalizada a `ReunionResumen[]`:

```ts
type ReunionResumen = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string; // YYYY-MM-DD
  lugar: string | null;
  casoCodigo: string | null;
  casoNombre: string | null;
  asistentes: number;
};
```

### 6.2 Participantes de una reunión

`GET /v1/reuniones/{id}/participantes`

Respuesta normalizada:

```ts
type ParticipantesReunion = {
  items: {
    actorId: string;
    nombre: string;
    cargo: string | null;
    organizacion: string | null;
    asistencia: boolean;
    tieneTelefono: boolean; // metadato, nunca el número
  }[];
  reunion: ReunionResumen & { programada: boolean | null };
};
```

### 6.3 Guardar asistentes

`POST /v1/resultados/asistentes`

```json
{
  "reunionId": "uuid",
  "asistentes": [
    { "nombre": "Quispe Ramos, Juan Carlos", "cargo": "Presidente", "actorId": "uuid" },
    { "nombre": "Sin coincidencia", "omitido": true }
  ]
}
```

El backend hace UPSERT en `core.reunion_participantes` por `(reunion_id, actor_uid)` y devuelve
`{ reunionId, items, resumen: { total, vinculados, omitidos, errores } }`.

### 6.4 Foto y extracción

1. `POST /v1/adjuntos` con `entidadTipo: "reunion"`, `entidadId`, `nombre`, `mime`,
   `descripcion`, `contenidoBase64`.
2. `POST /v1/resultados/extraccion` con `{ reunionId, adjuntoId }`.
3. Respuesta:

```ts
type Extraccion = {
  disponible: boolean;
  motor: string | null;
  asistentes: { nombre: string; cargo: string | null }[];
  nota: string | null;
};
```

Si `AVISA_EXTRACCION_URL` no está configurada, el endpoint devuelve `disponible: false` y
`asistentes: []`. La UI muestra la nota ámbar y permite escribir la lista a mano. Cuando el motor
esté conectado, los nombres propuestos se agregan a las filas existentes y se revisan antes de
confirmar.

### 6.5 Búsqueda y alta rápida de actores

- `GET /v1/actors?q=&pageSize=` para candidatos.
- `POST /v1/actors` con `{ nombre, naturaleza, porCompletar: true }` para alta rápida.

### 6.6 Iniciar reunión

`PATCH /v1/reuniones/{id}` con cuerpo `{}`. El backend mueve `fecha` al instante actual y marca
`programada = false`.

## 7. Conteo y edición de asistentes

### 7.1 Modal de reunión

- `conteoParticipantes`: filas activas (`!omitido`). Se muestra en la cabecera de la sección
  «Participantes» y en el badge del modal.
- `conteoAsistentes`: filas activas con `asistencia = true`. Se muestra en el dato «Asistentes».
- Al **agregar** desde el directorio se añade una fila con `asistencia = true`; ambos contadores
  suben.
- Al **quitar** una fila se elimina de la lista local; ambos contadores bajan.
- Al **editar** el cargo se marca `hayCambios` y se habilita «Guardar cambios».
- «Guardar cambios» envía solo las filas activas a `POST /v1/resultados/asistentes` y luego
  recarga los participantes para reflejar el estado del servidor.
- Al cerrar `app-lista-asistencia` se recargan los participantes y se emite `actualizado`.
- Si hay cambios sin guardar, los botones «Tomar foto de la lista de asistencia» y «Revisar
  lista / foto» se deshabilitan para no perder la edición local.

### 7.2 Lista de asistencia

- `conteoFilas` es el número de filas de la lista editable (incluye las cargadas de la reunión y
  las agregadas por extracción o a mano).
- Al abrir con reunión preseleccionada se cargan los participantes existentes en `filas`.
- Agregar, quitar, omitir o editar filas actualiza `conteoFilas` y `resumenFilas` de inmediato.
- «Confirmar y vincular» envía todas las filas; las filas sin `actorId` o marcadas como omitidas
  se reportan como omitidas.

### 7.3 Limitación conocida del contrato actual

No existe un endpoint `DELETE` para `core.reunion_participantes` ni un endpoint para marcar
`asistio = false`. El contrato `POST /v1/resultados/asistentes` solo hace UPSERT con
`asistio = true`.

Por eso, «quitar» en la UI:

- elimina la fila de la lista editable y actualiza el contador;
- excluye la fila del envío actual;
- **no borra** el registro histórico del servidor.

Si se guarda y se vuelve a abrir la reunión, el participante quitado puede reaparecer porque el
servidor sigue teniendo su fila. Esta limitación se documenta como supuesto y no se inventa un
endpoint nuevo. Cuando exista un contrato de baja/actualización de asistencia, el modal podrá
llamarlo desde `quitarParticipante` sin cambiar la UI.

## 8. Supuestos y decisiones

1. **Modal único**: se extrae `ReunionModalComponent` como modal compartido. El antiguo drawer
   inline de `ReunionesPage` se reemplaza por este componente para evitar dos modales de reunión
   con comportamientos distintos.
2. **Apertura desde Mesas y Eventos sin reunión preseleccionada**: ni `/mesas` ni `/v1/eventos`
   exponen una relación directa con una fila de `core.reuniones_dialogo`. Para no inventar
   endpoints, el modal abre en modo selector y la persona usuaria elige la reunión.
3. **`/resultados` conserva su acceso directo**: el botón existente de `/resultados` sigue
   abriendo `ListaAsistenciaComponent`; el modal de reuniones es el nuevo punto de entrada
   compartido desde `/reuniones` y `/mesas`. `ListaAsistenciaComponent` ahora acepta
   `reunionInicial`/`reunionId`, por lo que puede reutilizarse sin cambios de contrato.
4. **Edición local + guardado explícito** en el modal de reunión: los cambios de la lista se
   acumulan en memoria y se persisten con «Guardar cambios». El flujo de foto conserva su
   confirmación transaccional propia.
5. **OCR no conectado**: la UI ya consume `POST /v1/resultados/extraccion` y muestra el estado
   `disponible: false`; no se simulan nombres ni se inventa un motor.
6. **Alta rápida**: se mantiene en `ListaAsistenciaComponent` con `POST /v1/actors` y
   `porCompletar: true`, conforme al RF-01.
7. **Conteo**: se distingue «participantes» (filas activas) de «asistentes» (`asistencia = true`)
   para no confundir invitados con asistentes confirmados.
8. **Sin cambios de rutas**: `/resultados`, `/reuniones` y `/mesas` mantienen sus rutas y
   componentes existentes.

## 9. Validación

- `npm --prefix angular run typecheck`
- `npm --prefix angular run build`
- `npm --prefix angular run test:ci` (o los specs afectados)

Los resultados reales de estas ejecuciones se reportan en la entrega.
