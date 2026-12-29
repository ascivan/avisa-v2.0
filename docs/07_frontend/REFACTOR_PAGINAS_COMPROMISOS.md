# Refactor de páginas y modal de Compromisos, Acciones sensibles y Compromisos multisectoriales

**Proyecto:** AVISA · PRODUCE · OAIPCS
**Fecha:** 2026-12-29
**Estado:** Especificación de diseño para implementación. **No se ha modificado código, migraciones ni otros documentos.**
**Alcance:** vistas `/compromisos`, `/acciones-sensibles`, `/multisectoriales` y el modal/drawer de compromiso (`app-compromiso-panel`).
**Write scope de este entregable:** `docs/07_frontend/REFACTOR_PAGINAS_COMPROMISOS.md` y el enlace de referencia en `docs/07_frontend/REDISENO_MODALS_LEAN.md`.
**Documento relacionado:** [`REDISENO_MODALS_LEAN.md`](./REDISENO_MODALS_LEAN.md) (análisis LEAN de alta/actualización de las tres clases). Este documento concreta la iteración de páginas y modal de compromiso solicitada por el usuario; ambos comparten el principio de deduplicación y el patrón de drawer.

> **Contexto de backend.** El bug de hitos de Acciones sensibles que devolvía error interno ya fue corregido en `lib/db/repos/commitments-hitos.ts` (`HITO_SELECT`: `validacion`, `descripcion_evidencia` y `link_evidencia` no existían en `core.hitos_compromiso`; ahora se proyectan como `null::text`). Se documenta en §4.1. La migración **118** es la siguiente libre (`docs/06_operacion/migraciones-neon-estado.md`: «Siguiente número libre: 118»); este documento la especifica sin crearla.

---

## 0 · Leyenda de archivos y convenciones

### 0.1 Alias de archivos citados

| Alias | Archivo (ruta relativa a la raíz del repo) |
| ----- | ------------------------------------------ |
| CP-PAGE-H | `angular/src/app/features/compromisos/compromisos.page.html` |
| CP-PAGE-T | `angular/src/app/features/compromisos/compromisos.page.ts` |
| CP-PANEL-H | `angular/src/app/features/compromisos/compromiso-panel.component.html` |
| CP-PANEL-T | `angular/src/app/features/compromisos/compromiso-panel.component.ts` |
| CP-MAP | `angular/src/app/features/compromisos/compromiso.mapeo.ts` |
| AS-PAGE | `angular/src/app/features/seguimiento/acciones-sensibles.page.ts` |
| MU-PAGE | `angular/src/app/features/seguimiento/multisectoriales.page.ts` |
| AF | `angular/src/app/features/seguimiento/actualizacion-form.component.ts` |
| HIT | `angular/src/app/features/seguimiento/hitos-panel.component.ts` |
| IA-CHAT | `angular/src/app/features/seguimiento/ia-chat.component.ts` |
| VINC-ACT | `angular/src/app/features/seguimiento/vinculo-actores.component.ts` |
| PERC | `angular/src/app/features/seguimiento/percepcion-actores.component.ts` |
| TEND-CLIMA | `angular/src/app/features/seguimiento/tendencia-clima.component.ts` |
| CLIMA-PAGE | `angular/src/app/features/clima-social/clima-social.page.ts` |
| CLIMA-MAP | `angular/src/app/features/clima-social/clima-social.mapeo.ts` |
| CLIMA-SVC | `angular/src/app/features/clima-social/clima-reporte.service.ts` |
| ACT-ALTA-H | `angular/src/app/features/directorio/actor-panel-alta.component.html` |
| ACT-ALTA-T | `angular/src/app/features/directorio/actor-panel-alta.component.ts` |
| TABLA | `angular/src/app/shared/ui/tabla.component.ts` / `.html` |
| ACC-FILA | `angular/src/app/features/alertas/acciones-fila.component.ts` / `.html` |
| HITOS-REPO | `lib/db/repos/commitments-hitos.ts` |
| COMMIT-REPO | `lib/db/repos/commitments.ts` |
| ACTORES-REPO | `lib/db/repos/commitments-actores.ts` |
| ACTORS-REPO | `lib/db/repos/actors.ts` |
| MIG114 | `migration/114_compromisos_tres_clases.sql` |
| MIG115 | `migration/115_compromisos_extensiones.sql` |
| MIG117 | `migration/117_compromisos_ia_alta.sql` |
| MIG118 | `migration/118_*.sql` (a crear en F1; no existe todavía) |
| FF | `angular/src/app/core/feature-flags/feature-flags.service.ts` |
| GC | `angular/src/styles/global.css` |

### 0.2 Convenciones de lectura

- **Vigente:** compromiso no terminal. En el modelo actual los estados abiertos son `sin_informacion`, `en_proceso` e `incumplido`; los terminales son `cumplido` y `desestimado` (`ESTADOS_SEGUIMIENTO`, `seguimiento.mapeo.ts:54-60`; `ESTADOS_TERMINALES`, `seguimiento.mapeo.ts:87-90`).
- **No vigente:** compromiso terminal (`cumplido` o `desestimado`).
- **Estado (badge de tabla):** etiqueta visual derivada del estado de seguimiento y del vencimiento; ver §2.2.1.
- **Actualizado:** el compromiso tiene `fecha_ultima_actualizacion` (o `fecha_ultima_actualizacion_efectiva`) y está vigente; ver §2.2.2.
- **Punto focal:** actor vinculado con `es_punto_focal = true` en `core.compromiso_actor_vinculo`; ver §3.5.
- **Cadencia:** `cadencia_meses` (compromiso y multisectorial, 1–10) o `cadencia_dias` (acción sensible, 1–21) (`MIG114:94-95`; `commitments-reglas.ts:610-645`).
- **Historial real:** cortes inmutables de `core.compromiso_actualizaciones` (`MIG114:376-424`) y eventos de `core.compromiso_evento` (`/v1/commitments/{id}/historial`). No se inventan versiones: los «puntitos» de §3.3 leen ese historial.

---

## 1 · Resumen ejecutivo

La iteración elimina redundancias de las tres vistas y del modal de compromiso, pero **no borra capacidades**: cada característica que no aparece en la nueva descripción se reubica (búsqueda avanzada, detalle/ficha, menú de fila, pestañas, modales auxiliares) o se declara explícitamente en §5.

| Área | Cambio principal |
| ---- | ---------------- |
| **Filtros de Compromisos** | Una sola fila: búsqueda (solo compromiso), Región, Estado, Área responsable y **Búsqueda avanzada** en un `div` con fondo absoluto que contiene todos los filtros adicionales. |
| **Cabecera de Compromisos** | Se eliminan «Nueva acción sensible» y «Nuevo compromiso multisectorial» de la vista principal; siguen en sus propias vistas. |
| **Tabla de Compromisos** | «Estado de seguimiento» → **Estado** con badges y colores alineados a las tarjetas superiores; código y compromiso unidos (título + código debajo); columnas finales: Compromiso, Priorizado, Estado, Actualizado, Área responsable, Compartir y menú hamburguesa por fila. Se quita el título visible del header. |
| **Modal de compromiso** | Título editable; header de 4 filas antes de **Detalle** (antes «Resumen»); descripciones con historial por puntitos; **Actores vinculados** con búsqueda/creación y tabla; **Clima social** con chevron y tabla de reportes; **Zona de IA** antes de Detalle; se elimina **Percepción de actores**. |
| **Acciones sensibles** | Se documenta el fix de hitos (`commitments-hitos.ts`) y se alinean filtros/tabla/modal con el patrón común. |
| **Preservación** | Todos los filtros actuales pasan a búsqueda avanzada; columnas eliminadas siguen en Detalle/Ficha; exportar, compartir, papelera, calendario, indicadores, tablero político, selección, paginación y modales auxiliares se conservan. |

---

## 2 · Vista Compromisos (`/compromisos`)

### 2.1 Filtros: una fila + búsqueda avanzada absoluta

**Estado actual:** `CP-PAGE-H:92-358` pinta una barra `filter-bar filter-bar-wrap` con 20+ controles (búsqueda, estado, región, unidad, tipo, origen, priorizado, estado de seguimiento, clima, alerta, respaldo, legitimidad, riesgo político, bloqueo, cumplido en papel, riesgo de recurrencia, expectativa, percepción, cadencia, mesa, temática y «Limpiar filtros»). La búsqueda actual busca por código o acción (`CP-PAGE-H:93-102`).

**Nuevo diseño:** una sola fila con exactamente estos controles, en este orden:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [🔍 Buscar compromiso…]  Región ▾  Estado ▾  Área responsable ▾  Búsqueda avanzada │
└──────────────────────────────────────────────────────────────────────────────┘
```

| # | Control | Comportamiento | Parámetro URL |
| - | ------- | -------------- | ------------- |
| 1 | **Búsqueda** | Solo busca en el **compromiso** (título/acción). Placeholder «Buscar compromiso…». No busca por código en esta fila; el código se busca en la búsqueda avanzada. Debounce 300 ms. | `q` |
| 2 | **Región** | Select con «Todas», ámbito del sectorista si aplica, regiones del catálogo INEI y regiones múltiples activas. | `region`, `regiones` |
| 3 | **Estado** | Select con «Todos» + las cinco etiquetas del badge: Pendiente, Vencido, Desestimado, Cumplido, Sin información. Mapea a los códigos canónicos de §2.2.1. | `estadoSeguimiento` |
| 4 | **Área responsable** | Select con «Todas» + unidades del catálogo (`/v1/catalogs`). | `unidad` |
| 5 | **Búsqueda avanzada** | Botón/enlace discreto con `aria-expanded` y `aria-controls`; muestra u oculta el panel de §2.1.1. Indica «· activos» si hay filtros avanzados aplicados. | — |

#### 2.1.1 Panel de búsqueda avanzada (fondo absoluto)

- Es un `div` **posicionado en absoluto** respecto de la barra de filtros (`position: relative` en la barra; `position: absolute; top: 100%; left: 0; right: 0; z-index: 30`), con **fondo opaco** (`background: var(--paper)`), borde, radio y sombra. **No empuja** el contenido de la tabla: se superpone.
- Se cierra con `Escape`, clic fuera o al pulsar de nuevo «Búsqueda avanzada». No es un modal: no atrapa el foco, pero devuelve el foco al disparador al cerrar.
- Contiene **todos** los filtros adicionales actuales, agrupados visualmente (no se elimina ninguno):

| Grupo | Filtros que contiene |
| ----- | -------------------- |
| Clasificación | Tipo de compromiso, Origen (Espacio de Diálogo / Mesa), Priorizado, Estado de seguimiento (5 valores canónicos), Estado legacy (4 valores, solo si se conserva por compatibilidad), Nivel de gobierno, Atiende género |
| Seguimiento | Clima social, Alerta de cadencia, Cadencia (meses), Respaldo directivo, Legitimidad, Riesgo político, Bloqueo crónico, Cumplido en papel, Riesgo de recurrencia, Expectativa / confianza, Percepción de actores (legado; ver §5) |
| Contexto | Espacio de Diálogo (mesa), Temática, Búsqueda por código, Vencidos |
| Acciones | **Limpiar filtros** (limpia todos, incluidos los de la fila principal) |

- Todos los filtros siguen sincronizados con la URL (`CP-PAGE-T:126-180`, `CP-PAGE-T:2317-2330`) y con `filtrosCompartir()` (`CP-PAGE-T:1190-1214`). Los filtros nuevos de la fila principal usan los mismos parámetros existentes para no romper enlaces.
- **Búsqueda por código:** al no estar en la fila principal, se ofrece como campo «Código» dentro de la búsqueda avanzada (parámetro `q` o `codigo`; se recomienda `codigo` para no mezclar con la búsqueda de compromiso).
- **Accesibilidad:** cada control conserva `aria-label`; el panel tiene `role="group"` y `aria-label="Búsqueda avanzada de compromisos"`.

#### 2.1.2 Cabecera de la vista

- Se **eliminan** los botones «Nueva acción sensible» y «Nuevo compromiso multisectorial» de `CP-PAGE-H:11-16`. Esas altas siguen disponibles en `/acciones-sensibles` (`AS-PAGE:147-151`) y `/multisectoriales` (`MU-PAGE:151-155`).
- Se conserva **«Registrar compromiso»** (`button-primary`, `CP-PAGE-H:8-10`), **«Compartir compromisos»** cuando hay selección (`CP-PAGE-H:18-22`) y `app-barra-seleccion` (`CP-PAGE-H:23-34`).
- Se conserva la barra de selección/exportación y la papelera.

### 2.2 Tabla de Compromisos

**Estado actual:** `CP-PAGE-T:1156-1172` define 15 columnas (`codigo`, `priorizado`, `region`, `compromiso`, `tipo`, `estadoSeguimiento`, `clima`, `legitimidad`, `respaldo`, `cumplidoEnPapel`, `alerta`, `ultima`, `fuente`, `area`, `compartir`). La plantilla está en `CP-PAGE-H:448-683`.

**Nuevo diseño:** la tabla queda con las columnas finales de la tabla siguiente. El **título visible del header de la vista** («Compromisos», `CP-PAGE-H:3-5`) se elimina; se conserva un nombre accesible (`aria-label` de la sección o `h1.sr-only`) para lectores de pantalla.

| Orden | Columna | Contenido | Ordenable |
| ----- | ------- | --------- | --------- |
| 1 | **Compromiso** | Título del compromiso (`titulo` o `accion`) en la primera línea y **código** debajo (`codigo`), como enlace que abre el modal. Une las antiguas columnas «Código» y «Compromiso». | Sí |
| 2 | **Priorizado** | Badge «Priorizado» si `priorizado = true`; «—» si no. | Sí |
| 3 | **Estado** | Badge con color y etiqueta según §2.2.1. | Sí |
| 4 | **Actualizado** | «Sí» / «No»; **vacío** si el compromiso no está vigente. Ver §2.2.2. | Sí |
| 5 | **Área responsable** | `unidad` y, debajo, institución (`institucionSiglas` / `institucionNombre`) si existe. | Sí |
| 6 | **Compartir** | Icono `compartir` que abre el modal de compartir; solo si `extEnlacesExternos()`; si no, «—». | No |
| 7 | **Menú** | Botón hamburguesa por fila con las acciones de §2.2.3. | No |

- **Columnas eliminadas de la tabla:** Código (se une a Compromiso), Región, Tipo de compromiso, Estado de seguimiento (pasa a «Estado»), Clima social, Legitimidad, Respaldo directivo, Cumplido en papel, Alerta de cadencia, Última actualización (pasa a «Actualizado» y al header del modal), Fuente. **Su información no se pierde:** sigue en el Detalle/Ficha completa del modal y en los filtros de la búsqueda avanzada (§5).
- Se conservan la selección múltiple (`seleccionable`), el orden en servidor (`ordenServidor`), la paginación (`CP-PAGE-H:684-691`), la papelera (`CP-PAGE-H:417-446`) y el estado vacío.
- Las tarjetas superiores (`reality-strip`, `CP-PAGE-H:39-77`; `CP-PAGE-T:1386-1420`) se conservan y **deben coincidir** con los badges de la tabla: Vigentes = Pendientes + Vencidos; Cerrado = Cumplidos + Desestimados; Establecidos = Vigentes + Cerrado. Se recomienda que cada tarjeta sea clicable para aplicar el filtro correspondiente (sin quitar los filtros de la búsqueda avanzada).

#### 2.2.1 Badges de «Estado» y colores

Los cinco valores visuales se alinean con las tarjetas superiores y con los cinco estados canónicos de `core.cat_estados_seguimiento` (`MIG114:71-79`; `seguimiento.mapeo.ts:54-60`). **No se cambia el contrato de la API**: se mantienen los códigos canónicos y se traducen en la UI.

| Badge visible | Código canónico | Color / estilo | Tarjeta superior | Nota |
| ------------- | --------------- | -------------- | ---------------- | ---- |
| **Pendiente** | `en_proceso` | Verde (fondo verde claro, texto verde oscuro) | Vigentes · Pendientes | Sin `!`. |
| **Vencido** | `incumplido` (o `vencido = true`) | Rojo/ámbar con **`!`** visible | Vigentes · Vencidos | El `!` es parte del badge; `title` «Vencido». |
| **Desestimado** | `desestimado` | Gris | Cerrado · Desestimados | Terminal. |
| **Cumplido** | `cumplido` | Gris más claro | Cerrado · Cumplidos | Terminal. |
| **Sin información** | `sin_informacion` | **Vacío** (sin badge; celda vacía o «—» tenue) | — | No se pinta badge. |

- Regla de precedencia: si `estadoSeguimiento = incumplido` o `vencido = true`, gana **Vencido**; si es terminal, gana **Cumplido** o **Desestimado**; si no, **Pendiente**; si `sin_informacion`, vacío.
- Los colores deben coincidir con las barras de las tarjetas (`resumen-barra .pendientes`, `.vencidos`, `.cumplidos`, `.desestimados`, `CP-PAGE-T:426-435`). Se recomienda una clase única `estado-badge` con modificadores (`estado-pendiente`, `estado-vencido`, `estado-desestimado`, `estado-cumplido`, `estado-sin-informacion`) en `GC` o en un componente `app-estado-badge`.
- El filtro «Estado» de la fila principal usa estas mismas cinco etiquetas y escribe el código canónico en `estadoSeguimiento`.

#### 2.2.2 Columna «Actualizado»

- **Vigente** (no terminal): muestra **«Sí»** si `fechaUltimaActualizacion` (o `fechaUltimaActualizacionEfectiva`) tiene valor; **«No»** si no.
- **No vigente** (terminal: `cumplido` o `desestimado`): celda **vacía** (no «No»), tal como pide el encargo.
- `title` opcional con la fecha exacta de última actualización. La fecha completa también vive en el header del modal (§3.2, fila 1).
- **Decisión abierta D2:** si «Actualizado» debe significar «tiene alguna actualización» (propuesta) o «está al día dentro de su cadencia» (alternativa). La especificación implementa la primera; la segunda reutiliza `alertaActualizacion` invertida.

#### 2.2.3 Menú hamburguesa por fila

- Patrón visual y de accesibilidad tomado de `ACC-FILA` (`acciones-fila.component.ts/html`): botón con icono `menu`, `aria-haspopup="menu"`, `aria-expanded`, panel `role="menu"` con `role="menuitem"`, cierre con `Escape` y clic fuera, y posicionamiento calculado.
- Acciones propuestas (agrupadas como en alertas tempranas):
  1. **Ver registro** — abre el modal en modo lectura.
  2. **Editar** — abre el modal en modo edición (título/datos).
  3. **Registrar actualización** — abre el formulario de actualización del compromiso.
  4. **Compartir** — abre el modal de compartir (si `extEnlacesExternos`).
  5. **Ver historial** — abre la sección Historial del modal.
  6. **Anular** — anulación lógica (papelera), con confirmación; no borrado físico.
- **Nota de evolución:** el menú es la entrada provisional. A futuro se reemplazará por **edición inline** en la propia fila (título, estado, área, etc.). Dejar comentario `TODO(inline-edit)` en el componente de menú y no acoplar la lógica de fila al menú.
- El clic en la fila sigue abriendo el modal; el botón del menú y el de compartir deben hacer `stopPropagation()`.

### 2.3 Toolbar y vistas alternativas (se conservan)

- Segmented **Lista / Calendario / Indicadores / Tablero político** (`CP-PAGE-H:360-392`): se conserva.
- Pestañas **Vigentes / Cumplidos / Desestimados / Todos** (`CP-PAGE-H:393-405`; `CP-PAGE-T:1060-1065`): se conservan. La pestaña y el filtro «Estado» son complementarios; si ambos están activos, se aplican los dos.
- Calendario (`CP-PAGE-H:692-798`), indicadores (`app-estadisticas-compromisos`), tablero político (`app-tablero-politico`), papelera y paginación: se conservan sin cambios funcionales.

---

## 3 · Modal de compromiso (`app-compromiso-panel`)

### 3.1 Estructura general y título editable

**Estado actual:** el drawer tiene cabecera con micro-label «Redacción», `h2` con la acción y código (`CP-PANEL-H:10-59`), y cuerpo con «Resumen» (`CP-PANEL-H:65-159`), formulario de actualización embebido (`CP-PANEL-H:155-172`), gobernanza, hitos, historial, IA, ficha completa y alta (`CP-PANEL-H:751-1369`).

**Nuevo orden del cuerpo (modo detalle):**

```
┌─ drawer ──────────────────────────────────────────────────────┐
│ COMPROMISO · MD-2026-0001                              [✕]    │
│ [Título editable……………………………………]  [Anular] [Compartir]      │
├───────────────────────────────────────────────────────────────┤
│ Header de 4 filas (§3.2)                                      │
│ Zona de IA (§3.7)                                             │
│ Detalle (antes «Resumen») (§3.4)                              │
│ Actores vinculados (§3.5)                                     │
│ Clima social ▸ (chevron) (§3.6)                               │
│ Hitos · Vínculos · Historial · Ficha completa · Gobernanza…   │
└───────────────────────────────────────────────────────────────┘
```

- **Título editable:** el `h2` de la cabecera se convierte en un campo editable en línea (input sin borde visible, o `contenteditable` con `role="textbox"`), con el código como micro-label debajo. Al hacer foco se muestra un borde sutil; `Enter` o `blur` guarda; `Escape` cancela y restaura. Guarda con `PATCH /v1/commitments/{id}` sobre `titulo` (máx. 200 caracteres; `MIG114:86`). Si el campo queda vacío, se restaura el valor anterior y se muestra un aviso; para legados sin `titulo`, se edita `accion`/`titulo` según el contrato existente. Actualización optimista con rollback en error y respeto de `puedeModificar` (`CP-PANEL-T:1018-1023`).
- Se conservan las acciones **Anular** (`puedeAnular`, `CP-PANEL-T:1041-1043`) y **Compartir**, y el botón **Cerrar**.
- El modo alta (`modoAlta`, `CP-PANEL-T:958`) y el formulario de alta de 3 bloques (`CP-PANEL-H:751-1369`) se conservan; el nuevo header de 4 filas y la Zona de IA son del modo detalle/edición.

### 3.2 Header de 4 filas (antes de «Detalle»)

Se coloca **antes** de la sección renombrada «Detalle» y después de la cabecera con el título editable. Es un bloque de solo lectura/edición rápida, con cuatro filas:

```
┌─ header ──────────────────────────────────────────────────────┐
│ 1  Priorizado [Sí/No]   Última actualización 12 dic 2026      │
│    Cadencia 1 mes  [Vencido !]                                │
│ 2  Región Lima          Área responsable OAIPCS               │
│    Tipo de compromiso/acción  Actividad                       │
│ 3  Punto focal  María Pérez (actor vinculado)  [no editable]  │
│    Carácter Formal      Clasificación del alcance Progresivo  │
│ 4  Descripción inicial / actual  ● ● ●  (puntitos de historial)│
└───────────────────────────────────────────────────────────────┘
```

| Fila | Campos | Regla |
| ---- | ------ | ----- |
| **1** | **Priorizado** (Sí/No), **Última actualización** (fecha), **Cadencia** (valor + unidad + badge de vencido) | Priorizado se edita con permiso de Dirección (`puedePriorizar`, `CP-PANEL-H:160`; `capacidades.esDireccion()`). Última actualización = `fechaUltimaActualizacion`/`fechaUltimaActualizacionEfectiva`. Cadencia = `cadencia_meses` (compromiso/multi) o `cadencia_dias` (acción sensible). **Badge «Vencido»** si `hoy - fecha_ultima_actualizacion > cadencia` (equivalente a `cadencia < hoy - fecha_ultima_actualizacion`; se normaliza el signo del encargo). **Cadencia NULL** para no vigentes: se muestra «—». Ver decisión D1 sobre la interpretación de «no vigentes: en proceso o vencido». |
| **2** | **Región**, **Área responsable**, **Tipo de compromiso/acción** | Región = `region` (heredada del caso si falta). Área = `unidad` + institución. Tipo = `tipo` (Actividad/PIP) o el tipo de acción de la clase; se muestra la etiqueta legible. |
| **3** | **Punto focal** (no editable), **Carácter** (Formal/Verbal), **Clasificación del alcance** | Punto focal se **deriva** de los actores vinculados con `es_punto_focal = true` (§3.5); si hay varios, se listan separados por coma; si no hay, «Sin punto focal». No se edita aquí: se edita con el checkbox de la tabla de actores. Carácter = `formal_verbal` (`FORMAS_VERBALES`, `compromiso.mapeo.ts:115-118`). Clasificación = `clasificacion_alcance` (`CLASIFICACIONES_ALCANCE`, `compromiso.mapeo.ts:109-113`). |
| **4** | **Descripción inicial / actual** en un mismo `div`, con **puntitos** para cambiar entre descripciones anteriores | Un solo bloque con dos pestañas/segmentos «Inicial» y «Actual» y una fila de puntitos (`● ● ●`) que recorre el historial real de versiones. Ver §3.3. |

- Los campos editables del header (priorizado, cadencia, carácter, clasificación, etc.) guardan con el mismo `PATCH`/corte idempotente que el resto del modal; no se crea un guardado paralelo. Los de solo lectura muestran `—` o «Sin declarar» cuando faltan (`ETIQUETA_SIN_DECLARAR`, `compromiso.mapeo.ts:123`).
- El header no repite los campos que ya están en «Detalle»: «Detalle» se queda con el resumen operativo (estado, fuente, clima, indicadores, etc.) y el header concentra la ficha rápida de identidad.

### 3.3 Patrón de historial con «puntitos»

- **Qué es:** un control de paginación discreta con un punto por versión (`●`), donde el punto activo corresponde a la versión visible. Al pulsar un punto se muestra esa versión del campo; el último punto es la versión vigente. Se acompaña de las fechas o del número de versión en `title`/`aria-label` («Versión 2 de 4 · 12 dic 2026»).
- **Fuente de datos:** historial real de `core.compromiso_actualizaciones` (`MIG114:376-424`), que guarda `version`, `descripcion_inicial`, `descripcion_actual`, `titulo`, `estado_seguimiento_id`, `fuente_*`, `cadencia_*`, `madurez_probatoria`, `clima_social`, `clima_social_nota`, `hash_contenido`, `origen`, `creado_en` (`MIG114:380-412`). Se ordena por `version` ascendente (o descendente según la UI) y se excluyen cortes sin cambio efectivo. Si el compromiso es legado y no tiene cortes, se muestra un único punto con el valor actual.
- **Reutilización:** el mismo componente (`app-historial-puntos` o directiva) se usa en:
  - Descripción inicial/actual (header, fila 4).
  - Cualquier campo con historial en las secciones siguientes (por ejemplo, cadencia, clima, estado, fuente) cuando el dato exista en los cortes.
- **Comportamiento:** los puntos no editan; solo consultan. Para editar se usa el campo vigente o el formulario de actualización. Si hay una sola versión, se oculta la fila de puntos o se muestra un punto deshabilitado.
- **Accesibilidad:** `role="tablist"` con `role="tab"` por punto, `aria-selected`, navegación con flechas; el contenido asociado usa `role="tabpanel"`.
- **No confundir** con el historial de eventos (`app-historial` / `/historial`), que sigue existiendo como sección propia.

### 3.4 «Detalle» (antes «Resumen»)

- Se renombra el título `Resumen` (`CP-PANEL-H:65-66`) a **«Detalle»**.
- Conserva el contenido operativo actual: estado de seguimiento, fuente, clima social, cadencia, área, región, última actualización, descripción inicial/actual (con el patrón de puntitos de §3.3), indicadores de extensión (respaldo directivo, bloqueo crónico, cumplido en papel, legitimidad, calidad de respuesta) y el botón «Escalar a Alta Dirección» (`CP-PANEL-H:65-159`).
- Se elimina la duplicación con el header: los campos de identidad que ahora están en el header (priorizado, última actualización, cadencia, región, área, tipo, punto focal, carácter, clasificación, descripciones) no se repiten en Detalle; Detalle se queda con el estado, la fuente, el clima, los indicadores y las acciones.
- El formulario de actualización embebido (`app-actualizacion-form`, `CP-PANEL-H:155-172`) y el resto de secciones se conservan según `REDISENO_MODALS_LEAN.md` (modo Detalle/Actualización, un solo guardado). La nueva iteración no elimina el formulario: lo integra debajo de Detalle cuando corresponda.

### 3.5 Actores vinculados

**Estado actual:** `app-vinculo-actores` (`VINC-ACT`) pide un **UUID** del directorio, un rol, expectativa/confianza y nota; la tabla es una lista con «Desvincular». `app-percepcion-actores` (`PERC`) es un panel aparte de captura de percepción (`CP-PANEL-H:174-184`, `CP-PANEL-H:198-210`). El backend expone `GET/POST /v1/commitments/{id}/actores` y `DELETE /v1/commitments/{id}/actores/{actorId}` (`app/api/v1/commitments/[id]/actores/route.ts`; `ACTORES-REPO:89-241`), sobre `core.compromiso_actor_vinculo` (`MIG115:475-507`).

**Nuevo diseño:**

```
┌─ Actores vinculados ──────────────────────────────────────────┐
│ [🔍 Buscar o crear actor…            ] [Crear actor]          │
│ Nombre                  Tipo        Posición     Punto focal  │
│ ─────────────────────── ─────────── ──────────── ───────────  │
│ Asoc. Pescadores…       OSPA        A favor      [✓]          │
│ María Pérez             Actor       Neutral      [ ]          │
│ Municipalidad…          Institución En contra    [ ]          │
└───────────────────────────────────────────────────────────────┘
```

- **Una sola fila de input** (patrón que se repite en las secciones siguientes): un combobox de búsqueda/creación y un botón «Crear actor». No se pide UUID a mano.
- **Búsqueda o creación de actor:** al escribir, se busca por **nombre, organización y/o institución** mediante un **procedimiento almacenado** (nuevo en MIG118, §6.2). La UI permite elegir el criterio (Nombre / Organización / Institución / Todo) o buscar en los tres a la vez; los resultados muestran nombre, tipo, organización e institución. Si no hay resultados, se ofrece «Crear actor…».
- **Tabla:** columnas **Nombre**, **Tipo**, **Posición** y **Punto focal** (checkbox), más una acción de quitar/desvincular. La tabla es editable en línea: el select de posición y el checkbox guardan al cambiar (con idempotencia y rollback en error).
  - **Tipo:** `actor`, `OSPA`, `institución`, `sociedad civil y empresa`. Se propone derivarlo del actor (naturaleza/tipo/OSPA) y permitir ajustarlo; se persiste en `core.compromiso_actor_vinculo.tipo_vinculo` (MIG118).
  - **Posición:** `a favor`, `neutral`, `en contra`. Se persiste en `core.compromiso_actor_vinculo.posicion` (MIG118). Sustituye la captura de percepción como señal principal.
  - **Punto focal:** checkbox que marca `es_punto_focal = true` (MIG118). El campo «Punto focal» del header (§3.2, fila 3) se deriva de esta marca y no es editable allí.
- **Modal único de creación de actor versátil:** un solo modal (`app-actor-alta-modal`, evolución de `ACT-ALTA`) con opciones **Actor / Organización / Autoridad / Agente** (segmented o pestañas). Reutiliza la validación y el `POST /v1/actors` existente (`ACT-ALTA-T:70-71`, `ACT-ALTA-T:631`); para Autoridad/Agente reutiliza los campos y criterios de `/v1/autoridades` (`autoridades.page.ts:50-55`). Al crear, devuelve el actor y lo vincula automáticamente al compromiso. Es el mismo modal para todas las secciones que lo invoquen.
- **Percepción de actores se elimina:** se retira el panel `app-percepcion-actores` del modal (`CP-PANEL-H:174-184`) y su uso en las tres vistas. La percepción queda cubierta por la **posición** y la expectativa/confianza del actor vinculado. Los datos históricos de `core.compromiso_percepciones` y la columna `core.compromisos.percepcion_actores` **no se borran**; se conservan para lectura/exportación y el filtro «Percepción de actores» pasa a la búsqueda avanzada como legado (§5).
- **Permisos:** se mantiene `puedeEscribirSeguimiento` para vincular/editar y `puedeModificar` para el alta de actor según corresponda (`CP-PANEL-T:706`, `CP-PANEL-T:1018-1023`).
- **Feature flag:** `vinculo_actores` sigue gateando la sección (`ACTORES-REPO:93`, `MIG115:595`); si está apagado, la sección se oculta y el header muestra «Sin punto focal».

### 3.6 Clima social (antes «Tendencia de clima social»)

**Estado actual:** `app-tendencia-clima` (`TEND-CLIMA`) muestra el historial y la tendencia del clima por compromiso a partir de los cortes (`CP-PANEL-H:186-196`). El clima del compromiso es un campo ligero (`clima_social` + nota) y el reporte mensual de clima social es otra cosa: documentos `clima_social_general` / `clima_social_focalizado` (`CLIMA-SVC:31-45`; `CLIMA-PAGE:50-55`).

**Nuevo diseño:**

- Se renombra la sección a **«Clima social»** y se presenta como `details.panel-plegable` **con chevron** (plegable). El resumen muestra el clima vigente (badge) y, si existe, la nota; al abrir se ve el contenido.
- Dentro se muestra una **tabla de climas sociales con múltiples columnas** para localizar reportes, replicando el histórico de `CLIMA-PAGE:326-371`:

| Columna | Contenido |
| ------- | --------- |
| **Reporte** | Código y título del documento de clima social |
| **Fecha** | Fecha del reporte |
| **Tipo** | Clima social general / focalizado |
| **Responsable** | Responsable del reporte |
| **Validación** | Estado de validación (badge) |
| **Acción** | «Vigente» o «Ver mes» (navega al mes del reporte) |

- Además de la tabla, se conserva el historial/tendencia del compromiso (`climaHistorial`, `TEND-CLIMA`) y el botón **«Nuevo clima social»**.
- **Crear uno nuevo:** si el alta de reporte de clima social vive en la vista `/clima-social` (no hay formulario de creación dentro del modal), el botón **cierra el modal** y navega a `/clima-social?crear=1` (o abre el flujo de creación de esa vista). Al volver al compromiso, se reabre el modal y se refresca la sección.
- **Idempotencia de caché al volver:** al regresar, invalidar la caché de `ClimaReporteService` (`CLIMA-SVC`) y de la consulta del compromiso; recargar la tabla desde el servidor; deduplicar por `id` de documento para que el reporte recién creado aparezca **una sola vez**; no reenviar la creación si el usuario vuelve atrás o recarga (usar clave de idempotencia o comprobar existencia por código/fecha antes de crear). Ver decisión D6.
- **No confundir** el clima del compromiso (`clima_social` + nota, selector `app-clima-social-selector`) con el reporte mensual: el primero se edita en el formulario de actualización; el segundo se consulta/crea en la vista de clima social. La sección «Clima social» del modal muestra ambos con etiquetas claras.

### 3.7 Zona de IA (antes de «Detalle»)

**Ubicación:** `div` **sin chevron** (siempre visible, no plegable) colocado **antes de «Detalle»** (después del header de 4 filas). Es la entrada principal de la IA en el modal; el chat existente (`IA-CHAT`) se conserva como apoyo opcional.

```
┌─ Zona de IA ──────────────────────────────────────────────────┐
│ ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐ │
│ │  Buscar documento · Soltar documento · Pegar texto        │ │
│ └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘ │
│  [Instrucción orgánica: «Dile a la IA qué quieres cambiar…»]  │
│  ● Procesando… / Cambios propuestos (3)  [Aceptar] [Editar]   │
└───────────────────────────────────────────────────────────────┘
```

- **Borde punteado:** el contenedor tiene `border: 1px dashed var(--line)` y fondo tenue. **Tamaño inicial de una fila** (`min-height` ~44 px); **se amplía solo cuando hay texto o documento** (auto-grow del textarea / altura del bloque de propuestas). Sin texto ni documento, no ocupa más de una fila.
- **Tres formas de entrada:**
  1. **Buscar documento:** combobox que consulta `GET /v1/documents?q=…` y permite elegir un documento existente.
  2. **Soltar documento:** zona de drag & drop; al soltar, sube el archivo con `AdjuntosService` (`adjuntos.service.ts`) o lo vincula como documento fuente, y muestra el estado.
  3. **Pegar texto:** textarea auto-grow; al pegar o escribir, el bloque se expande.
- **Documento ya ligado:** si el compromiso ya tiene documento fuente (`documentoFuenteId`), el borde punteado muestra **nombre + UUID como enlace** (p. ej. `Oficio 123 · 550e8400-…` con enlace al documento) y acciones «Cambiar» / «Quitar». Si no hay documento, muestra las tres opciones de entrada.
- **Procesamiento automático:** cuando hay documento o texto (con debounce; no en cada tecla), la IA procesa y muestra **los cambios que hará antes de aplicarlos**. Se reutiliza el contrato de propuestas existente (`POST /api/v1/commitments/ia/extraer-alta` para alta, `POST /api/v1/commitments/{id}/ia/propuestas` para actualización; `app/api/v1/commitments/ia/**`, `lib/db/repos/commitments-ia.ts`). La IA **nunca escribe el canónico**: solo propone.
- **Diff y aprobación:** lista de campos con valor actual → valor propuesto, botones **Aceptar** y **Editar** por campo, y acciones globales «Aceptar todos» / «Editar». **Solo cuentan los cambios no-whitespace:** antes de comparar se normaliza el texto (trim y colapso de espacios); si la única diferencia es espacio en blanco, el campo no se propone ni se cuenta. Se muestra el contador de cambios reales.
- **Colores según el estado del input:** neutro (vacío), azul (procesando), ámbar (cambios propuestos pendientes), verde (aceptado/aplicado), rojo (error). El borde punteado y el texto de estado usan la misma paleta.
- **Input de instrucción más orgánico:** un textarea auto-grow sin borde duro (fondo sutil, placeholder «Dile a la IA qué quieres cambiar o qué debe extraer…»), `Enter` envía y `Shift+Enter` hace salto de línea; admite instrucciones libres y sugerencias cortas. No es un formulario rígido de campos.
- **Feature flag:** se mantiene el gate `ia` (`FF:33`; `CP-PAGE-T:1148` para `extIa`). Si está apagado, la Zona de IA no se pinta.
- **Permisos:** `puedeGenerarIa` / `puedeAplicarIa` (`CP-PANEL-T:707-708`) siguen gobernando la generación y la aplicación.

### 3.8 Secciones restantes del modal (se conservan)

Se mantienen, con la deduplicación de `REDISENO_MODALS_LEAN.md`:

- **Hitos** (`app-hitos-panel`, `CP-PANEL-H:264-280`): gestión y trazabilidad; en Acciones sensibles es sección de primer nivel.
- **Vínculos** (`app-vinculos-panel`, `CP-PANEL-H:282-292`).
- **Historial** (`CP-PANEL-H:293-495`): eventos, hitos y adjuntos; «Registrar nota» y «Modificaciones sugeridas».
- **Asistente IA** (`CP-PANEL-H:497-535`): chat opcional con selector de hito; se conserva además de la Zona de IA.
- **Mensaje de retorno** (`CP-PANEL-H:536-546`).
- **Ficha completa** (`CP-PANEL-H:547-717`): tipo, nivel, alcance, demanda, punto focal, evidencia, SMART, adjuntos, espacio de diálogo.
- **Adjuntos** (`CP-PANEL-H:735-750`).
- **Gobernanza** (`CP-PANEL-H:174-263`): se elimina **Percepción de actores**; se conservan sensemaking, devolución, rendición de cuentas, sesión de mediación y **Clima social** (renombrado, §3.6). **Vínculo con actores** se reemplaza por **Actores vinculados** (§3.5).
- **Extensiones internas OAIPCS** y **formulario de actualización** (`AF`): se conservan según `REDISENO_MODALS_LEAN.md`.
- **Alta de compromiso** (`CP-PANEL-H:751-1369`): se conserva.

---

## 4 · Acciones sensibles

### 4.1 Bug de hitos bajo las filas (corregido en backend)

**Síntoma:** al expandir una fila de Acciones sensibles para ver sus hitos, la API devolvía error interno (500) y la lista de hitos no cargaba.

**Causa:** `HITO_SELECT` en `lib/db/repos/commitments-hitos.ts` seleccionaba `h.validacion`, `h.descripcion_evidencia` y `h.link_evidencia`, columnas que **no existen** en `core.hitos_compromiso` (la migración 103 retiró las fechas de hito y esas columnas nunca se añadieron). PostgreSQL devolvía `42703` (columna inexistente) y el endpoint `/v1/commitments/{id}/hitos` respondía 500.

**Corrección ya aplicada:** en `HITOS-REPO:141-170`, `HITO_SELECT` proyecta ahora:

```sql
null::text as validacion,
null::text as descripcion_evidencia,
null::text as link_evidencia,
```

El mapeo `mapHitoRow` (`HITOS-REPO:176-180`) ya convertía esos campos a `validacion`, `descripcionEvidencia` y `linkEvidencia`; por eso el contrato de la API no cambia y el frontend sigue funcionando. La corrección es compatible con las filas existentes y no requiere migración. Si en el futuro se añaden esas columnas, se reemplaza `null::text` por las columnas reales.

**Alcance del fix:** aplica a `GET /v1/commitments/{id}/hitos` y a cualquier consulta que use `HITO_SELECT` (lista y detalle de hitos). En la vista de Acciones sensibles, la expansión de fila (`AS-PAGE:300-430`) vuelve a mostrar los hitos. Se añade una prueba de regresión en `lib/db/repos/commitments-hitos.spec.ts` (ver F6).

### 4.2 Alineación de la vista con el patrón común

La vista `/acciones-sensibles` conserva su identidad (inbox con hitos, madurez probatoria, alerta de 21 días, bloqueo crónico) y adopta el mismo patrón de la vista de Compromisos:

- **Filtros:** una fila con búsqueda (solo acción/compromiso), Región, Estado, Área responsable y Búsqueda avanzada (panel absoluto con el resto: clima, madurez, alerta 21 días, priorizado, respaldo, bloqueo, cumplido en papel, riesgo político, legitimidad, riesgo de recurrencia, expectativa, percepción legado, etc.). Se conserva el botón «Nueva acción sensible» en esta vista (`AS-PAGE:147-151`), porque se quitó de Compromisos.
- **Tabla:** mismas columnas finales (Compromiso con título + código, Priorizado, Estado con badges, Actualizado, Área responsable, Compartir, menú hamburguesa). Se conserva la expansión de fila para hitos (`AS-PAGE:300-430`) y la columna de hitos/progreso en el detalle; la información de madurez, clima, alerta, etc. sigue en el detalle y en la búsqueda avanzada.
- **Modal:** mismo header de 4 filas (cadencia en **días**, 1–21), Zona de IA, Actores vinculados, Clima social, Detalle, Hitos como sección de primer nivel, madurez probatoria y alerta de 21 días. Se elimina Percepción de actores.
- **Bug de hitos:** ya corregido (§4.1); la UI no necesita cambios de contrato.

---

## 5 · Compromisos multisectoriales

La vista `/multisectoriales` conserva su agrupación por mesa/espacio de diálogo (`MU-PAGE:230-280`), propuestas con diff, conflictos/mediación, cortes y enlace externo. Adopta el patrón común:

- **Filtros:** una fila con búsqueda (solo compromiso), Región, Estado, Área responsable y Búsqueda avanzada (mesa/espacio, clima, alerta, conflicto abierto, priorizado, etc.). Se conserva «Nuevo compromiso multisectorial» en esta vista (`MU-PAGE:151-155`).
- **Listado:** cada ítem de mesa muestra el mismo badge de Estado y la misma lógica de colores; se conserva el agrupado por mesa y la paginación.
- **Modal:** mismo header de 4 filas (cadencia en meses, 1–10), Zona de IA, Actores vinculados, Clima social, Detalle, propuestas/conflictos, enlace externo y cortes. Se elimina Percepción de actores.
- **IA:** la Zona de IA se habilita también en multisectorial (hoy el drawer no tiene IA, `MU-PAGE:389`), con el mismo gate `ia`.

---

## 6 · Preservación e integración de características existentes

> Instrucción del usuario: «elimina las redundancias posteriores, pero en vez de eliminar características importantes que no están en la siguiente descripción, infórmalas e integralas».

### 6.1 Matriz de preservación

| Característica existente | Dónde está hoy | Nuevo destino / integración |
| ------------------------ | -------------- | --------------------------- |
| Búsqueda por código | `CP-PAGE-H:93-102` | La fila principal busca solo compromiso; la búsqueda por código pasa a **Búsqueda avanzada** (campo «Código»). |
| Filtros: tipo, origen, priorizado, estado de seguimiento, clima, alerta, respaldo, legitimidad, riesgo político, bloqueo, cumplido en papel, riesgo de recurrencia, expectativa, percepción, cadencia, mesa, temática, nivel de gobierno, atiende género, estado legacy | `CP-PAGE-H:104-349` | **Todos** pasan al panel de **Búsqueda avanzada** (§2.1.1). No se elimina ninguno. |
| Pestañas Vigentes / Cumplidos / Desestimados / Todos | `CP-PAGE-H:393-405`; `CP-PAGE-T:1060-1065` | Se conservan; conviven con el filtro «Estado». |
| Tarjetas superiores (Vigentes, Cerrado, Establecidos) | `CP-PAGE-H:39-77`; `CP-PAGE-T:1386-1420` | Se conservan; sus colores y conteos coinciden con los badges de Estado. |
| Segmented Lista / Calendario / Indicadores / Tablero político | `CP-PAGE-H:360-392` | Se conserva. |
| Calendario de vencimientos | `CP-PAGE-H:692-798` | Se conserva. |
| Indicadores / estadísticas | `app-estadisticas-compromisos` | Se conserva. |
| Tablero político | `app-tablero-politico` | Se conserva. |
| Exportar (menú, barra de selección) | `CP-PAGE-H:23-34`; `app-barra-seleccion` | Se conserva. |
| Compartir selección / formulario | `CP-PAGE-H:18-22`, `CP-PAGE-H:614-628` | Se conserva (cabecera, icono de fila y menú). |
| Papelera / anulados / restaurar | `CP-PAGE-H:417-446` | Se conserva. |
| Selección múltiple y anulación en lote | `CP-PAGE-T:1224-1230`; `app-barra-seleccion` | Se conserva. |
| Paginación y orden en servidor | `CP-PAGE-H:684-691`; `CP-PAGE-T:1227-1230` | Se conserva. |
| Columnas eliminadas: Región, Tipo, Clima, Legitimidad, Respaldo, Cumplido en papel, Alerta, Última actualización, Fuente | `CP-PAGE-T:1156-1172` | Su información sigue en **Detalle / Ficha completa** del modal y en los filtros de búsqueda avanzada. «Última actualización» también en el header (fila 1) y «Actualizado» en la tabla. |
| «Resumen» del modal | `CP-PANEL-H:65-159` | Renombrado **«Detalle»**; conserva estado, fuente, clima, indicadores y acciones. |
| Formulario de actualización embebido | `CP-PANEL-H:155-172`; `AF` | Se conserva; se integra bajo Detalle según `REDISENO_MODALS_LEAN.md`. |
| Extensiones internas OAIPCS | `CP-PANEL-H:537-626`; `AF:501-604` | Se conservan (respaldo, requerimiento, causa raíz, intangibles, expectativa). |
| Gobernanza: sensemaking, devolución, rendición, sesión de mediación | `CP-PANEL-H:212-263` | Se conservan. |
| Percepción de actores | `CP-PANEL-H:174-184`; `PERC`; `CP-PAGE-H:294-307` | **Se elimina del modal**; la cubre **Actores vinculados** (posición + expectativa). El dato histórico y el filtro pasan a búsqueda avanzada como legado; no se borra la tabla `core.compromiso_percepciones` ni la columna `percepcion_actores`. |
| Vínculo con actores | `CP-PANEL-H:198-210`; `VINC-ACT` | Se transforma en **Actores vinculados** (§3.5): búsqueda/creación, tabla con tipo, posición y punto focal. |
| Tendencia de clima social | `CP-PANEL-H:186-196`; `TEND-CLIMA` | Renombrada **Clima social** con chevron; añade tabla de reportes y creación (§3.6). |
| Hitos | `CP-PANEL-H:264-280`; `HIT` | Se conservan; en Acciones sensibles son sección de primer nivel. Bug de hitos corregido (§4.1). |
| Vínculos suaves | `CP-PANEL-H:282-292`; `app-vinculos-panel` | Se conservan. |
| Historial, «Registrar nota», «Modificaciones sugeridas» | `CP-PANEL-H:293-495` | Se conservan. |
| Asistente IA (chat) | `CP-PANEL-H:497-535`; `IA-CHAT` | Se conserva; se añade la **Zona de IA** (§3.7). |
| Mensaje de retorno | `CP-PANEL-H:536-546` | Se conserva. |
| Ficha completa | `CP-PANEL-H:547-717` | Se conserva. |
| Adjuntos | `CP-PANEL-H:735-750` | Se conservan. |
| Espacio de diálogo | `CP-PANEL-H:718-734` | Se conserva. |
| Alta de compromiso (3 bloques) | `CP-PANEL-H:751-1369` | Se conserva. |
| Alta de acción sensible / multisectorial | `AS-PAGE:147-151`; `MU-PAGE:151-155` | Se conserva en sus vistas; se quita de la cabecera de Compromisos. |
| Formulario público | `FP` | Se conserva. |
| Feature flags | `FF` | Se conservan; la Zona de IA y Actores vinculados respetan sus flags. |
| Permisos (`puedeModificar`, `puedeEscribirSeguimiento`, `puedeAnular`, `puedePriorizar`) | `CP-PANEL-T:706`, `1018-1043` | Se conservan y se aplican a los nuevos controles. |
| Idempotencia y versión | `AF:1215-1255`; `MIG114:376-424` | Se conserva; las nuevas escrituras (título, actores, clima, IA) usan version/idempotencyKey cuando aplica. |
| Propuestas, conflictos y mediación (multi) | `MU-PAGE:397-487` | Se conservan. |
| Enlace externo (multi) | `MU-PAGE:592-684` | Se conserva. |
| Cortes (multi) | `MU-PAGE:686-739` | Se conservan. |
| Alerta 21 días, madurez, bloqueo crónico (AS) | `AS-PAGE:426-434`; `AF:218-229` | Se conservan. |
| Escalar a Alta Dirección | `CP-PANEL-H:140-150`; `ESC` | Se conserva. |
| Anular / Compartir | `CP-PANEL-H:20-43` | Se conservan. |
| Modales auxiliares (`app-compartir-formulario`, `app-anular-panel`, `app-actor-panel-alta`) | `CP-PAGE-H:823-846`; `CP-PANEL-H:1283` | Se conservan; `app-actor-panel-alta` evoluciona a modal versátil (§3.5). |

### 6.2 Qué añade la migración 118 (especificación, no ejecutada)

La migración 118 es la siguiente libre. Debe ser **aditiva e idempotente** (`if not exists`, guardas en `pg_constraint`, `on conflict do nothing`) y respetar RLS/privilegios como 114/115/117. Contenido propuesto:

1. **Columnas en `core.compromiso_actor_vinculo`:**
   - `posicion varchar(20)` con check `('a_favor', 'neutral', 'en_contra')`.
   - `tipo_vinculo varchar(30)` con check `('actor', 'ospa', 'institucion', 'sociedad_civil_empresa')`.
   - `es_punto_focal boolean not null default false`.
   - Índice parcial `ix_compromiso_actor_vinculo_punto_focal` sobre `(compromiso_id)` donde `es_punto_focal and anulado_en is null`.
   - Comentarios de columna y backfill razonable (por ejemplo, `tipo_vinculo` derivado de `core.actores.naturaleza`/`tipo_actor`/OSPA; `posicion` nulo hasta que el usuario lo complete).
2. **Procedimiento almacenado de búsqueda de actores:**
   - `core.buscar_actores_vinculo(p_texto text, p_organizacion text default null, p_institucion text default null, p_limite int default 20)` (nombre exacto a validar en F1).
   - Devuelve `actor_uid`, `nombre`, `tipo`, `naturaleza`, `organizacion`, `institucion`, `es_ospa`, `activo`.
   - Busca por nombre (`core.actores.nombre_actual`), organización (`core.organizaciones` / `core.actor_membresia` / `organizacion_ancla`) e institución (`core.institucion` / `core.entidades` / `core.vw_institucion_contactos`, `migration/106_instituciones.sql`).
   - `security invoker` o `security definer` con `search_path` fijo y `grant execute` a `avisa_app`/`avisa_api`; RLS de `core.actores` respetada. Se documenta el contrato en el comentario de la función.
3. **Opcional (si se decide persistir el vínculo con reportes de clima):** tabla puente `core.compromiso_clima_reporte` o columna `clima_reporte_id` en `core.compromisos`; si no se persiste, la sección Clima social consulta `core.documentos` por tipo y no requiere tabla nueva. **Decisión D6.**
4. **Sin cambios destructivos:** no se eliminan `core.compromiso_percepciones`, `percepcion_actores` ni columnas existentes. No se toca `core.hitos_compromiso` (el fix de §4.1 es de código, no de esquema).

---

## 7 · Plan por fases y mapa de archivos (sin ejecutar código)

Cada fase es independiente y aprobable por separado. **Este documento no cambia código, migraciones ni otros documentos.**

| Fase | Objetivo | Archivos a tocar | Dependencias |
| ---- | -------- | ---------------- | ------------ |
| **F0 · Especificación** | Aprobar este documento y las decisiones D1–D12. | `docs/07_frontend/REFACTOR_PAGINAS_COMPROMISOS.md`; enlace en `docs/07_frontend/REDISENO_MODALS_LEAN.md`. | Ninguna. |
| **F1 · Migración 118** | Columnas de actores vinculados (`posicion`, `tipo_vinculo`, `es_punto_focal`), procedimiento almacenado de búsqueda, índices, RLS/grants. | `migration/118_*.sql` (nuevo); `migration/tests/test_118_*.sql` (nuevo); actualizar `docs/06_operacion/migraciones-neon-estado.md` **solo cuando se aplique** (fuera de este write scope). | F0; aprobación de la Dirección para aplicar. |
| **F2 · Backend de soporte** | Repos y endpoints: búsqueda de actores por SP, PATCH de vínculo (posición/tipo/punto focal), `titulo` editable, columnas derivadas de lista (`actualizado`, estado), propuestas IA de actualización, fix de hitos ya aplicado + test. | `lib/db/repos/commitments-actores.ts`; `lib/db/repos/commitments.ts`; `lib/db/repos/commitments-hitos.ts` (solo test/regresión; el fix ya está); `lib/db/repos/commitments-ia.ts`; `app/api/v1/commitments/[id]/actores/route.ts`; `app/api/v1/commitments/[id]/actores/[vinculoId]/route.ts`; `app/api/v1/commitments/[id]/route.ts`; `app/api/v1/actors/route.ts` o nuevo `app/api/v1/commitments/actores/buscar/route.ts`; `app/api/v1/commitments/ia/**` (si se añade endpoint de zona). | F1. |
| **F3 · Página de Compromisos** | Fila única de filtros, panel de búsqueda avanzada absoluto, cabecera sin los dos botones, tabla con columnas finales, badges de Estado, columna Actualizado, menú hamburguesa, quitar título visible. | `angular/src/app/features/compromisos/compromisos.page.html`; `compromisos.page.ts`; `compromisos.page.spec.ts`; nuevos componentes `filtros-avanzados.component.ts`, `menu-fila.component.ts`, `estado-badge.component.ts` (o en `shared/ui`); `angular/src/styles/global.css` (estilos de panel absoluto y badges). | F2; D1–D4. |
| **F4 · Modal de compromiso** | Título editable, header de 4 filas, patrón de puntitos, Detalle renombrado, Actores vinculados, Clima social, Zona de IA, eliminación de Percepción de actores. | `angular/src/app/features/compromisos/compromiso-panel.component.html`; `compromiso-panel.component.ts`; `compromiso-panel.component.spec.ts`; `compromiso.mapeo.ts`; `angular/src/app/features/seguimiento/seguimiento.service.ts`; `seguimiento.mapeo.ts`; nuevos componentes `compromiso-header.component.ts`, `historial-puntos.component.ts`, `actores-vinculados.component.ts`, `clima-social-panel.component.ts`, `zona-ia-compromiso.component.ts`; `angular/src/app/features/directorio/actor-panel-alta.component.ts/.html` (modo versátil) o nuevo `actor-alta-modal.component.ts`; `angular/src/app/features/seguimiento/vinculo-actores.component.ts` (reemplazo/deprecación); `percepcion-actores.component.ts` (dejar de usar; no borrar sin decisión). | F2; D1, D2, D5–D9. |
| **F5 · Acciones sensibles y multisectoriales** | Alinear filtros/tabla/modal con el patrón común; conservar hitos, madurez, alerta 21 días, propuestas, conflictos, enlace externo; retirar Percepción de actores; habilitar Zona de IA en multi. | `angular/src/app/features/seguimiento/acciones-sensibles.page.ts`; `multisectoriales.page.ts`; `actualizacion-form.component.ts`; `hitos-panel.component.ts`; `ia-chat.component.ts`; `tendencia-clima.component.ts` (renombrar/refactorizar); `vinculo-actores.component.ts`; `percepcion-actores.component.ts` (retirar uso); specs asociados. | F3, F4. |
| **F6 · Tests y validación** | Cobertura de filtros, tabla, badges, menú, header, puntitos, actores, clima, Zona de IA, fix de hitos, migración 118 y preservación. | `compromisos.page.spec.ts`; `compromiso-panel.component.spec.ts`; `acciones-sensibles.page.spec.ts`; `multisectoriales.page.spec.ts`; `actualizacion-form.component.spec.ts`; `hitos-panel.component.spec.ts`; `vinculo-actores.component.spec.ts`; `percepcion-actores.component.spec.ts`; `tendencia-clima.component.spec.ts`; `seguimiento.service.spec.ts`; `seguimiento.mapeo.spec.ts`; `compromiso.mapeo.spec.ts`; `lib/db/repos/commitments-hitos.spec.ts`; nuevos `lib/db/repos/commitments-actores.spec.ts`, `lib/db/repos/commitments-ia.spec.ts`; `migration/tests/test_118_*.sql`. | F1–F5. |

**Validación prevista (no ejecutada en este entregable):** `ng test` de los specs afectados, type-check del proyecto Angular, `npm test` de `lib/` y `next build`. No se ejecuta la app ni se aplica la migración 118.

### 7.1 Mapa rápido de archivos por capa

| Capa | Archivos |
| ---- | -------- |
| **Página Compromisos** | `angular/src/app/features/compromisos/compromisos.page.html`, `compromisos.page.ts`, `compromisos.page.spec.ts`; nuevos `filtros-avanzados.component.ts`, `menu-fila.component.ts`, `estado-badge.component.ts`; `angular/src/styles/global.css`. |
| **Modal de compromiso** | `angular/src/app/features/compromisos/compromiso-panel.component.html`, `compromiso-panel.component.ts`, `compromiso-panel.component.spec.ts`, `compromiso.mapeo.ts`; nuevos `compromiso-header.component.ts`, `historial-puntos.component.ts`, `actores-vinculados.component.ts`, `clima-social-panel.component.ts`, `zona-ia-compromiso.component.ts`. |
| **Backend / migración 118** | `migration/118_*.sql`; `migration/tests/test_118_*.sql`; `lib/db/repos/commitments-actores.ts`; `lib/db/repos/commitments.ts`; `lib/db/repos/commitments-hitos.ts`; `lib/db/repos/commitments-ia.ts`; `app/api/v1/commitments/[id]/actores/route.ts`; `app/api/v1/commitments/[id]/actores/[vinculoId]/route.ts`; `app/api/v1/commitments/[id]/route.ts`; `app/api/v1/commitments/ia/**`; `app/api/v1/actors/route.ts` o `app/api/v1/commitments/actores/buscar/route.ts`. |
| **Zona IA** | `angular/src/app/features/compromisos/zona-ia-compromiso.component.ts` (nuevo); `angular/src/app/features/seguimiento/ia-chat.component.ts` (reutilización); `angular/src/app/core/http/adjuntos.service.ts` (drop/upload); `app/api/v1/commitments/ia/**`; `lib/db/repos/commitments-ia.ts`; `lib/ia/extraccion-alta.ts` / `lib/ia/extraccion-actualizacion.ts`. |
| **Acciones sensibles** | `angular/src/app/features/seguimiento/acciones-sensibles.page.ts`, `acciones-sensibles.page.spec.ts`, `hitos-panel.component.ts`, `hitos-panel.component.spec.ts`, `actualizacion-form.component.ts`, `actualizacion-form.component.spec.ts`; `lib/db/repos/commitments-hitos.ts` (fix ya aplicado) y `commitments-hitos.spec.ts`. |
| **Multisectoriales** | `angular/src/app/features/seguimiento/multisectoriales.page.ts`, `multisectoriales.page.spec.ts`, `actualizacion-form.component.ts`, `ia-chat.component.ts`. |
| **Actores / clima / gobernanza** | `angular/src/app/features/seguimiento/vinculo-actores.component.ts` (+ spec), `percepcion-actores.component.ts` (+ spec, retirar uso), `tendencia-clima.component.ts` (+ spec), `angular/src/app/features/directorio/actor-panel-alta.component.ts/.html` (+ spec si existe), `angular/src/app/features/clima-social/clima-social.page.ts`, `clima-reporte.service.ts`, `clima-social.mapeo.ts`. |
| **Tests** | Specs listados en F6; `migration/tests/test_118_*.sql`; `lib/db/repos/commitments-hitos.spec.ts`. |

---

## 8 · Decisiones abiertas, riesgos y criterios de aceptación

### 8.1 Decisiones abiertas

| # | Decisión | Propuesta por defecto |
| - | -------- | --------------------- |
| **D1** | **Cadencia NULL:** el encargo dice «NULL para compromisos no vigentes: en proceso o vencido». En el modelo actual `en_proceso` e `incumplido` son estados abiertos (vigentes) y los terminales son `cumplido`/`desestimado`. | Implementar NULL para **terminales** (`cumplido`/`desestimado`) y mostrar cadencia + badge de vencido para los abiertos. Si el usuario confirma que también debe ser NULL para `en_proceso`/`vencido`, se cambia la condición en un solo lugar. |
| **D2** | **«Actualizado»:** ¿tiene alguna actualización o está al día dentro de la cadencia? | «Sí» si `fechaUltimaActualizacion` existe y está vigente; «No» si no; vacío si es terminal. Alternativa: usar `alertaActualizacion` invertida. |
| **D3** | **Búsqueda principal «solo compromiso»:** ¿título/acción solamente, o también código? | Solo título/acción; el código se busca en la búsqueda avanzada. |
| **D4** | **«Estado» en la fila principal:** ¿los 5 códigos canónicos con etiquetas nuevas, o un estado derivado adicional? | Los 5 códigos canónicos (`estadoSeguimiento`) con las etiquetas Pendiente/Vencido/Desestimado/Cumplido/Sin información. El estado legacy de 4 valores queda en búsqueda avanzada. |
| **D5** | **Percepción de actores:** ¿se elimina también el filtro/columna legado o solo el panel? | Se elimina el panel; el dato y el filtro se conservan como legado en búsqueda avanzada y no se borra la tabla. |
| **D6** | **Clima social:** ¿se persiste el vínculo compromiso ↔ reporte de clima o solo se consulta? ¿La creación navega a `/clima-social`? | Consultar reportes por tipo y navegar a `/clima-social?crear=1` si hay que crear; invalidar caché al volver y deduplicar por id. Persistir el vínculo solo si el usuario lo pide. |
| **D7** | **Modal de actor versátil:** ¿se extiende `app-actor-panel-alta` o se crea un componente nuevo? | Extender `app-actor-panel-alta` con un selector Actor/Organización/Autoridad/Agente; si la complejidad crece, extraer `actor-alta-modal`. |
| **D8** | **Procedimiento almacenado:** nombre, firma y seguridad. | `core.buscar_actores_vinculo(p_texto, p_organizacion, p_institucion, p_limite)` con `security invoker`/`search_path` fijo y grants a `avisa_app`/`avisa_api`. |
| **D9** | **Zona de IA:** ¿procesa automáticamente en cada cambio o con debounce/botón? | Debounce (p. ej. 600–800 ms) y procesamiento automático al soltar documento o pegar texto; botón «Reintentar» en error. Respetar flag `ia` y límites de costo. |
| **D10** | **Edición inline futura:** ¿cuándo se reemplaza el menú? | Ahora menú hamburguesa; dejar `TODO(inline-edit)` y no acoplar la lógica. |
| **D11** | **Título del header:** ¿se elimina el `<h1>` visible o solo se oculta visualmente? | Eliminar el título visible; conservar nombre accesible (`aria-label`/`sr-only`). |
| **D12** | **Migración 118:** ¿se aplica en esta iteración o solo se especifica? | Solo se especifica; aplicar requiere autorización explícita de la Dirección (`docs/06_operacion/migraciones-neon-estado.md`). |

### 8.2 Riesgos

| # | Riesgo | Mitigación |
| - | ------ | ---------- |
| R1 | **Pérdida de filtros** al moverlos a búsqueda avanzada. | Inventario completo en §2.1.1 y §6.1; prueba de que cada filtro actual sigue presente y sincronizado con la URL. |
| R2 | **Panel absoluto tapa la tabla** o se recorta en móvil. | `z-index` controlado, fondo opaco, cierre con Escape/clic fuera, y fallback a flujo normal en anchos pequeños (`@media`). |
| R3 | **Badges no coinciden con las tarjetas** por usar otra fuente de estado. | Una sola función derivada (`estadoBadgeDe`) compartida por tarjetas y tabla; pruebas unitarias de los 5 casos. |
| R4 | **Cadencia NULL mal interpretada** (D1). | Documentar la regla y cubrir ambos casos en tests; cambio localizado. |
| R5 | **Actores vinculados:** búsqueda por SP con RLS/permisos. | `security invoker` o `security definer` con `search_path` fijo; pruebas de permisos; fallback a `GET /v1/actors?q=` si el SP falla. |
| R6 | **Punto focal derivado** de actores: si se desvincula el actor, el header queda vacío. | Mostrar «Sin punto focal»; confirmar antes de desvincular si era el único punto focal. |
| R7 | **Clima social:** caché obsoleta al volver de `/clima-social`. | Invalidar `ClimaReporteService` y la consulta del compromiso; deduplicar por id; idempotencia en creación (D6). |
| R8 | **Zona de IA:** costo/latencia y cambios no deseados. | Debounce, gate `ia`, propuestas con aprobación humana, diff no-whitespace, botón «Editar», nunca escribe el canónico. |
| R9 | **Bug de hitos reaparece** si se añaden columnas o se cambia el SELECT. | Test de regresión en `commitments-hitos.spec.ts`; el contrato `HitoSeguimiento` mantiene los campos opcionales. |
| R10 | **Migración 118** no idempotente o sin RLS. | Seguir el patrón de 114/115/117: `if not exists`, guardas, RLS forzada, grants, prueba de re-ejecución. |
| R11 | **Doble creación de actor** desde el modal versátil. | Idempotencia por nombre/documento y aviso de duplicados existente (`ACT-ALTA-T:70-71`); deshabilitar mientras guarda. |
| R12 | **Accesibilidad** del menú, puntitos y panel avanzado. | Roles ARIA, foco visible, Escape, navegación por teclado; pruebas de interacción. |

### 8.3 Criterios de aceptación

1. **Filtros:** la fila principal tiene exactamente búsqueda (solo compromiso), Región, Estado, Área responsable y Búsqueda avanzada; el panel avanzado es un `div` con fondo absoluto que contiene todos los filtros actuales y se cierra con Escape/clic fuera.
2. **Cabecera:** no aparecen «Nueva acción sensible» ni «Nuevo compromiso multisectorial» en `/compromisos`; «Registrar compromiso» y compartir selección siguen.
3. **Tabla:** columnas finales Compromiso (título + código), Priorizado, Estado, Actualizado, Área responsable, Compartir y menú; badges con los 5 estados y colores alineados a las tarjetas; «Actualizado» vacío en no vigentes; título visible del header eliminado; menú hamburguesa con «Ver registro», «Editar», «Registrar actualización», «Compartir», «Ver historial» y «Anular».
4. **Modal:** título editable; header de 4 filas antes de Detalle con los campos y reglas de §3.2; descripciones con puntitos de historial real; Actores vinculados con búsqueda/creación por SP, tabla Nombre/Tipo/Posición/Punto focal y modal versátil; Clima social con chevron, tabla multi-columna y creación con idempotencia; Zona de IA sin chevron, borde punteado, una fila inicial, auto-expansión, procesamiento automático, diff aceptar/editar y colores de estado; Percepción de actores eliminada.
5. **Acciones sensibles:** el bug de hitos está documentado y cubierto por test; la vista conserva hitos, madurez, alerta 21 días y bloqueo crónico.
6. **Preservación:** cada fila de §6.1 tiene destino verificado; no se pierde ninguna capacidad existente.
7. **Calidad:** type-check, tests y build en verde; migración 118 probada en seco y con re-ejecución idempotente (cuando se autorice).

---

## 9 · Anexos

### 9.1 Mapa de filtros actuales → nuevo destino

| Filtro actual (`CP-PAGE-H`) | Nuevo destino |
| --------------------------- | -------------- |
| Búsqueda `q` (código o acción) | Fila principal: solo compromiso (título/acción). Código → búsqueda avanzada. |
| Estado (`estado`, 4 valores legacy) | Búsqueda avanzada (legado). |
| Región | Fila principal. |
| Área responsable (`unidad`) | Fila principal. |
| Tipo de compromiso | Búsqueda avanzada. |
| Origen | Búsqueda avanzada. |
| Priorizado | Búsqueda avanzada. |
| Estado de seguimiento (5) | Fila principal como «Estado» (etiquetas nuevas). |
| Clima social | Búsqueda avanzada. |
| Alerta de cadencia | Búsqueda avanzada. |
| Respaldo directivo | Búsqueda avanzada. |
| Legitimidad | Búsqueda avanzada. |
| Riesgo político | Búsqueda avanzada. |
| Bloqueo crónico | Búsqueda avanzada. |
| Cumplido en papel | Búsqueda avanzada. |
| Riesgo de recurrencia | Búsqueda avanzada. |
| Expectativa / confianza | Búsqueda avanzada. |
| Percepción de actores | Búsqueda avanzada (legado; reemplazado por Actores vinculados). |
| Cadencia (meses) | Búsqueda avanzada. |
| Espacio de Diálogo (mesa) | Búsqueda avanzada. |
| Temática | Búsqueda avanzada. |
| Limpiar filtros | Búsqueda avanzada (y visible cuando hay filtros activos). |

### 9.2 Mapa de columnas actuales → nuevo destino

| Columna actual (`CP-PAGE-T:1156-1172`) | Nuevo destino |
| --------------------------------------- | ------------- |
| Código | Unida a Compromiso (debajo del título). |
| Priorizado | Columna Priorizado. |
| Región | Detalle / Ficha completa + búsqueda avanzada. |
| Compromiso | Columna Compromiso (título + código). |
| Tipo de compromiso | Detalle / Ficha completa + búsqueda avanzada. |
| Estado de seguimiento | Columna Estado (badges). |
| Clima social | Detalle / Ficha completa + búsqueda avanzada. |
| Legitimidad | Detalle / Ficha completa + búsqueda avanzada. |
| Respaldo directivo | Detalle / Ficha completa + búsqueda avanzada. |
| Cumplido en papel | Detalle / Ficha completa + búsqueda avanzada. |
| Alerta de cadencia | Detalle / Ficha completa + búsqueda avanzada. |
| Última actualización | Header del modal (fila 1) + columna Actualizado (sí/no). |
| Fuente | Detalle / Ficha completa. |
| Área responsable | Columna Área responsable. |
| Compartir | Columna Compartir + menú. |

### 9.3 Referencias de código citadas

- Vista Compromisos: `CP-PAGE-H:1-36` (cabecera), `CP-PAGE-H:92-358` (filtros), `CP-PAGE-H:360-406` (toolbar), `CP-PAGE-H:448-683` (tabla), `CP-PAGE-T:1156-1172` (columnas), `CP-PAGE-T:1386-1420` (tarjetas).
- Modal: `CP-PANEL-H:10-59` (cabecera), `CP-PANEL-H:65-159` (Resumen), `CP-PANEL-H:155-172` (form), `CP-PANEL-H:174-263` (gobernanza), `CP-PANEL-H:264-280` (hitos), `CP-PANEL-H:547-717` (ficha), `CP-PANEL-H:751-1369` (alta), `CP-PANEL-T:958-1043` (modos y permisos).
- Actores: `VINC-ACT`; `PERC`; `ACTORES-REPO:89-241`; `MIG115:475-507`; `app/api/v1/commitments/[id]/actores/route.ts`.
- Clima: `TEND-CLIMA`; `CLIMA-PAGE:326-371`; `CLIMA-SVC:31-45`; `CLIMA-MAP:275-310`.
- Hitos: `HITOS-REPO:141-180`; `AS-PAGE:300-430`.
- IA: `IA-CHAT`; `app/api/v1/commitments/ia/**`; `lib/db/repos/commitments-ia.ts`; `lib/ia/extraccion-alta.ts`; `lib/ia/extraccion-actualizacion.ts`.
- Migraciones: `MIG114:71-79`, `MIG114:86-104`, `MIG114:376-424`; `MIG115:475-507`; `MIG117`; `docs/06_operacion/migraciones-neon-estado.md` (siguiente libre: 118).
