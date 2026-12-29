# Rediseño LEAN · Modals de crear/actualizar de las tres clases de seguimiento

**Aplicativo de Vigilancia y Sistematización de Información en Prevención y Gestión de Conflictos Sociales** · PRODUCE · OAIPCS
**Estado:** PROPUESTA DE DISEÑO para aprobación del usuario · 28 dic 2026 · **No se ha modificado código.**
**Alcance:** los tres flujos de alta y actualización de `compromiso`, `accion_sensible` y `multisectorial`, sus drawers de detalle y los modals auxiliares que se apilan.
**Write scope de este entregable:** únicamente `docs/07_frontend/REDISENO_MODALS_LEAN.md`.
**Principio rector:** el dato se muestra **una sola vez**; se edita en **un solo flujo**; lo obligatorio por clase no se elimina, se jerarquiza. Lo accesorio vive en paneles plegables bajo demanda.

> **Nota de contexto.** Hay un bug backend en curso (500 en el detalle por una columna de sensemaking) que otro hilo está resolviendo. Este documento es **análisis estático** sobre el código; no ejecuta la app ni toca migraciones, `lib/` ni scripts. El diseño asume que el detalle carga y que las extensiones degradan por feature flags (`FF:143-149`, `FF:91-108`).

> **Iteración posterior (29 dic 2026).** La especificación de las páginas de Compromisos, Acciones sensibles y Compromisos multisectoriales y del modal de compromiso (filtros, tabla, header de 4 filas, actores vinculados, clima social, Zona de IA, preservación y plan por fases) vive en [`REFACTOR_PAGINAS_COMPROMISOS.md`](./REFACTOR_PAGINAS_COMPROMISOS.md). Este documento conserva el análisis LEAN de alta/actualización; ambos comparten el principio de deduplicación y el patrón de drawer.

---

## 0 · Leyenda de archivos citados

Toda afirmación sobre el estado actual cita archivo y línea reales. Alias usados en el documento:

| Alias | Archivo (ruta relativa a la raíz del repo) |
| ----- | ------------------------------------------ |
| CP-H  | `angular/src/app/features/compromisos/compromiso-panel.component.html` |
| CP-T  | `angular/src/app/features/compromisos/compromiso-panel.component.ts` |
| AF    | `angular/src/app/features/seguimiento/actualizacion-form.component.ts` |
| AL    | `angular/src/app/features/seguimiento/alta-seguimiento.component.ts` |
| AS    | `angular/src/app/features/seguimiento/acciones-sensibles.page.ts` |
| MU    | `angular/src/app/features/seguimiento/multisectoriales.page.ts` |
| ESC   | `angular/src/app/features/seguimiento/escalamiento-modal.component.ts` |
| HIT   | `angular/src/app/features/seguimiento/hitos-panel.component.ts` |
| IA    | `angular/src/app/features/seguimiento/ia-chat.component.ts` |
| FP    | `angular/src/app/features/compromisos/formulario-publico.page.html` |
| FF    | `angular/src/app/core/feature-flags/feature-flags.service.ts` |
| SM    | `angular/src/app/features/seguimiento/seguimiento.mapeo.ts` |
| CM    | `angular/src/app/features/compromisos/compromiso.mapeo.ts` |
| SS    | `angular/src/app/features/seguimiento/seguimiento.service.ts` |
| GC    | `angular/src/styles/global.css` |
| PP    | `angular/src/app/features/compromisos/compromisos.page.html` |

---

## 1 · Inventario actual

### 1.1 Piezas que intervienen

| Pieza | Rol | Evidencia |
| ----- | --- | --------- |
| `app-compromiso-panel` | Drawer que hospeda **alta de compromiso** (3 bloques), **detalle**, **form «Modificar compromiso»**, **form de actualización embebido**, extensiones, hitos, historial, IA y «Más datos». | `CP-H:1-1992`; `CP-T:1134-1135` (`modoAlta`, `formularioVisible`) |
| `app-alta-seguimiento` | Drawer de **alta de acción sensible y multisectorial** (no de compromiso). | `AL:67-73`, `AL:492` (`clase: 'accion_sensible' \| 'multisectorial'`) |
| `app-actualizacion-form` | Formulario **reutilizable de actualización** con corte idempotente; modos por clase y `publico`. | `AF:189-195`, `AF:822-844` |
| Drawer de `acciones-sensibles.page` | Detalle inline + form de actualización embebido + hitos + IA + extensiones RO. | `AS:453-825` |
| Drawer de `multisectoriales.page` | Detalle inline + form embebido + propuestas/conflictos + enlace externo + extensiones RO. | `MU:293-753` |
| `app-escalamiento-modal` | Modal centrado (`modal-scrim`) que se **apila** sobre el drawer. | `ESC:27-157`; `CP-H:1984-1992`; `AS:827-837` |
| `app-hitos-panel` | Gestión de hitos con **autoguardado por campo** (`(change)`). | `HIT:64-331`, `HIT:100-154` |
| `app-ia-chat` | Chat IA opcional: fuentes → instrucción → propuestas en diff con citas → aprobación campo por campo. | `IA:55-300` |
| `app-compartir-formulario`, `app-anular-panel`, `app-actor-panel-alta` | Modals auxiliares que se apilan desde el listado/alta. | `PP:833-856`; `CP-H:1976-1982` |

### 1.2 Modal de ALTA de compromiso (`app-compromiso-panel`, `modoAlta`)

Es la **referencia canónica** que el usuario pidió copiar («create new compromisos modal»). Estructura: `drawer-scrim` → `drawer` → `drawer-head` (micro-label + h2) → `drawer-body` con `detail-section.form-alta` y tres `panel-bloque` → `drawer-foot` con `Cancelar` (`button-secondary`) + `Registrar compromiso` (`button-primary`). (`CP-H:1373-1881`, `CP-H:1889-1916`; estilos `form-alta` en `CP-T:487-509`.)

| Bloque | Campos | Evidencia |
| ------ | ------ | --------- |
| Bloque 1 · Espacio de diálogo | Segmented «Crear uno nuevo / Elegir existente»; nombre, fecha sesión, tipo espacio, nivel gobierno, alcance, lugar (territorio), tipo documento, archivo; caso de conflicto relacionado. | `CP-H:1386-1633` |
| Bloque 2 · Actores participantes | Buscar actor del directorio, «Nuevo actor» (apila `app-actor-panel-alta`), institución, cargo, rol, contacto; lista de participantes. | `CP-H:1635-1767`; `CP-H:1976-1982` |
| Bloque 3 · Compromisos asumidos | Por borrador: redacción, descripción inicial (+ «Sugerir descripción inicial» IA), área responsable, tipo, demanda, brecha de género; «+ Agregar compromiso». | `CP-H:1769-1880` |

- **Clics hasta guardar:** 1 (botón «Registrar compromiso» en el listado, `PP:6-16`) + 1 («Registrar compromiso» en el footer, `CP-H:1909-1913`) = **2 clics** + escritura. El guardado crea espacio/caso, vincula actores y registra compromisos uno a uno (`CP-T:1918-2043`, `CP-T:2055-2058`).
- **Modals que se apilan:** `app-actor-panel-alta` (`CP-H:1976-1982`). Desde el listado también pueden apilarse `app-compartir-formulario` y `app-anular-panel` (`PP:833-856`).

### 1.3 Modal de ALTA de acción sensible / multisectorial (`app-alta-seguimiento`)

`drawer-head` (micro-label «Nuevo registro» + h2) → `drawer-body` con `detail-section.form-alta` y cuatro `panel-bloque` → `drawer-foot` `Cancelar` + `Registrar`. (`AL:87-445`.)

| Bloque | Campos | Evidencia |
| ------ | ------ | --------- |
| Datos del compromiso | Acción/compromiso (textarea ancho), título (opcional), descripción inicial (+ IA `app-auto-descripcion-inicial`), descripción actual. | `AL:108-164` |
| Clasificación y seguimiento | Mesa (solo multi), unidad responsable (* en AS), estado de seguimiento (5), tipo, cadencia días 1–21 (AS) + madurez probatoria (AS) / cadencia meses 1–10 (multi), clima social + nota. | `AL:166-283` |
| Extensiones internas OAIPCS (flag `flujo_interno`) | Respaldo directivo, requerimiento OAIPCS (oficio/fecha/destinatario), causa raíz (+ medida preventiva, riesgo recurrencia, próxima revisión), resultados intangibles (+ evidencia recepción social); si flag `percepcion_actores`: expectativa/confianza, percepción de actores, legitimidad territorial, nota de percepción. | `AL:285-384`; flags `AL:504-512` |
| Fuente | Tipo de fuente, fuente (texto/URL), documento fuente (UUID). | `AL:386-428` |

- **Clics hasta guardar:** 1 («Nueva acción sensible» / «Nuevo compromiso multisectorial», `AS:147-151`, `MU:151-155`, `PP:11-15`) + 1 («Registrar», `AL:434-441`) = **2 clics** + escritura. Validaciones: acción obligatoria; unidad obligatoria en AS; mesa obligatoria en multi (`AL:615-629`).
- **Modals que se apilan:** ninguno propio; el alta ya es un drawer. (El chat IA de descripción inicial es un componente inline, no modal: `AL:142-150`.)

### 1.4 Flujo de ACTUALIZACIÓN de compromiso (drawer `app-compromiso-panel`, no-alta)

Hoy el drawer **mezcla lectura y edición** y tiene **tres botones de guardado independientes**:

| Sección | Contenido | Guardado | Evidencia |
| ------- | --------- | -------- | --------- |
| Cabecera | micro-label «Redacción» + h2 (acción) + código; acciones Anular / Modificar / Compartir / Cerrar. **Sin chips ni pestañas.** | — | `CP-H:10-59` |
| Resumen | Estado seguimiento, fuente, clima, cadencia, área, región, última actualización; descripción inicial y actual; indicadores de extensión (respaldo RO, bloqueo crónico, cumplido en papel, legitimidad, calidad) + botón «Escalar a Alta Dirección». | lectura | `CP-H:74-159` |
| «Modificar compromiso» (visible al pulsar **Modificar**) | Acción, descripción inicial (+IA), tipo, clasificación alcance, carácter formal/verbal, asumido Ministro, priorizado (Dirección), nivel gobierno, **Estado (4 estados legacy)**, unidad, punto focal, alcance geográfico, medios de verificación. | **«Guardar cambios»** (footer) → `PATCH /v1/commitments/{id}`; `window.confirm` si cambia estado con hitos. | `CP-H:161-517`; `CP-T:1866-1871`, `CP-T:2045-2200` (confirm `2146-2150`, PATCH `2185-2187`) |
| `app-actualizacion-form` embebido (**siempre visible**) | Título, descripción inicial, acuerdo literal (plegable RO), descripción actual, **estado seguimiento (5)**, cadencia, clima, madurez (solo AS), nota del corte; bloque Fuente; diff; footer. `compacto=true`, `mostrarHitos=false`, `mostrarVinculos=false`, `mostrarIa=false`. | **«Guardar actualización»** → `POST /v1/commitments/{id}/actualizaciones` (version + idempotencyKey). | `CP-H:519-535`; `AF:214-684`; `SS:328-339` |
| Extensiones internas OAIPCS (plegable abierto, **editable**) | Respaldo, requerimiento, causa raíz (+ indicador riesgo), intangibles, expectativa. | **«Guardar extensiones»** (botón dedicado) → `POST actualizaciones` solo extensiones, **sin idempotencyKey**. | `CP-H:537-626`; `CP-T:1741-1761` |
| Gobernanza (plegables por flag) | Percepción de actores, tendencia de clima, vínculo con actores, sensemaking, devolución, rendición de cuentas, sesión de mediación. Cada componente con su propio guardado. | propios | `CP-H:628-717` |
| Hitos | Lista editable inline (texto, área, estado, adjuntos) + template «Nuevo hito». | autoguardado por campo + «Agregar hito». | `CP-H:719-823`, `CP-H:1918-1972` |
| Vínculos / Historial / IA / Mensaje de retorno | Plegables. Historial incluye cortes, «Registrar nota» y «Modificaciones sugeridas por el área». IA con selector de hito + `app-ia-chat`. | propios / «Aplicar aprobados» | `CP-H:825-1084` |
| «Más datos» (plegable) | dl (priorizado, tipo, clasificación, carácter, asumido, nivel, terminal, vencido) + «Metadatos y contexto» + «Datos del compromiso» + «Espacio de Diálogo» + adjuntos. **Repite casi todo el Resumen.** | lectura | `CP-H:1086-1369` |

- **Clics hasta guardar (solo seguimiento):** 1 (fila) + 1 («Guardar actualización») = **2**. El form ya está inline.
- **Clics hasta guardar (datos canónicos):** 1 (fila) + 1 («Modificar») + 1 («Guardar cambios») + 1 (`window.confirm` si aplica) = **3–4**, en un flujo **separado** del de seguimiento.
- **Clics hasta guardar (extensiones):** 1 (fila) + 1 («Guardar extensiones») = **2**, con un **tercer botón** huérfano.
- **Modals que se apilan:** `app-escalamiento-modal` (`CP-H:1984-1992`), `app-actor-panel-alta` (alta), y desde el listado `app-compartir-formulario` / `app-anular-panel` (`PP:833-856`).

### 1.5 Flujo de ACTUALIZACIÓN de acción sensible (drawer `AS`)

| Sección | Contenido | Evidencia |
| ------- | --------- | --------- |
| Cabecera | micro-label (código) + h2 (título/acción) + Cerrar. Sin chips/pestañas. | `AS:456-464` |
| Resumen | Estado, fuente, clima, madurez, cadencia (días), última actualización; descripción inicial/actual; indicadores de extensión (respaldo RO, bloqueo, cumplido en papel, legitimidad, calidad) + «Escalar». | `AS:468-547` |
| Extensiones internas OAIPCS (**solo lectura**, plegable abierto) | Requerimiento, causa raíz (+ indicador riesgo), intangibles, expectativa. **No gated por flag**: siempre se pinta. | `AS:549-595` |
| Gobernanza (plegables por flag) | Percepción, tendencia, vínculo actores, sensemaking, devolución, rendición, sesión mediación. | `AS:597-686` |
| `app-actualizacion-form` embebido (**siempre visible**) | Igual que §1.4 pero **sin `compacto`** → las extensiones internas **editables** se pintan dentro del form (flag `flujo_interno`), `mostrarMadurez=true`, `mostrarHitos=false`, `mostrarIa=false`. | `AS:688-703`; `AF:869-874` |
| `app-hitos-panel` | Hitos con autoguardado por campo, «Proponer con IA», «Anular hito», «Nuevo hito». | `AS:705-712`; `HIT:64-331` |
| Historial / IA / Vínculos / Mensaje de retorno | Plegables. IA con selector de hito + chat. | `AS:714-811` |

- **Clics hasta guardar:** 1 (fila) + 1 («Guardar actualización») = **2**. Hitos: autoguardado por campo (0 clics extra tras editar) o «Agregar hito» (1).
- **Duplicación intra-drawer:** las extensiones aparecen **dos veces**: RO en la sección de página (`AS:549-595`) y editables dentro del form (`AF:501-604`). El respaldo directivo aparece como badge RO en indicadores (`AS:510-513`) y como selector editable en el form (`AF:509-515`).
- **Modals que se apilan:** `app-escalamiento-modal` (`AS:827-837`); alta `app-alta-seguimiento` (`AS:839-845`).

### 1.6 Flujo de ACTUALIZACIÓN de multisectorial (drawer `MU`)

| Sección | Contenido | Evidencia |
| ------- | --------- | --------- |
| Cabecera | micro-label (código) + h2 + Cerrar. Sin chips/pestañas. | `MU:296-304` |
| Resumen | Estado, fuente, clima, cadencia (meses), mesa de origen, área; descripción inicial/actual; indicadores de extensión. | `MU:308-378` |
| `app-actualizacion-form` embebido (**siempre visible**) | Sin `compacto` → extensiones editables dentro del form; `mostrarMadurez=false`, `mostrarHitos=false`, `tieneHitos=false`, `mostrarIa=false`. | `MU:380-395` |
| Propuestas y conflictos | Propuestas de áreas con `app-diff-view`, «Consolidar» / «Rechazar» (`window.prompt` para motivo); conflictos con `app-mediacion-panel`. | `MU:397-487`; `MU:1388-1424` |
| Extensiones internas OAIPCS (**solo lectura**, plegable abierto) | Intangibles, expectativa. Siempre se pinta. | `MU:489-512` |
| Gobernanza (plegables por flag) | Percepción, tendencia, vínculo actores, sensemaking, devolución, rendición. | `MU:514-590` |
| Enlace externo | Título, expira, modo (completo/mínimo si flag), «Crear enlace», copiar/revocar. | `MU:592-684` |
| Cortes / Vínculos / Mensaje de retorno | Plegables. | `MU:686-739` |

- **Clics hasta guardar:** 1 (item de mesa) + 1 («Guardar actualización») = **2**. Consolidar propuesta: 1 (item) + 1 («Consolidar») = **2**; rechazar añade `window.prompt` (`MU:1409-1411`).
- **Duplicación intra-drawer:** intangibles y expectativa se pintan RO en la sección de página (`MU:489-512`) y editables dentro del form (`AF:538-554`).
- **IA ausente:** el drawer multisectorial **no tiene** `app-ia-chat` ni sección «Asistente IA»; `mostrarIa=false` (`MU:389`). El componente reutilizable de IA no está disponible para esta clase.
- **Modals que se apilan:** alta `app-alta-seguimiento` (`MU:755-761`). No hay escalamiento en multi.

### 1.7 Formulario público (`FP`)

Dos modos:
- **Multisectorial** (`FP:35-205`): datos de quien reporta, alcance, **«Información previa (referencia)»** (descripción inicial/actual, fuente, clima, madurez, última actualización) y `app-actualizacion-form modo="publico"` con `camposPermitidos`, `compacto` si modo mínimo, `mostrarHitos=false`. (`FP:142-192`.)
- **Legacy** (`FP:206-365`): descripción en sección **`descripcion-ancha`** (ancho completo), textarea «Nueva actualización», `app-diff-preview-publico`, envío. **Sin hitos.** (`FP:286-314`.)

El form público ya oculta hitos (`mostrarHitos=false`, `FP:180`) y la IA nunca sobrescribe el canónico: registra propuesta (`AF:231-236`, `AF:1285-1382`).

---

## 2 · Mapa de duplicación

### 2.1 Dentro del drawer de compromiso (el caso más grave)

El mismo dato se pinta **hasta tres veces** entre Resumen, «Modificar compromiso», form de actualización y «Más datos»:

| Dato | Resumen | Form «Modificar» | Form actualización | «Más datos» |
| ---- | --------- | ---------------- | ------------------ | ----------- |
| Descripción inicial | `CP-H:112-113` | `CP-H:268-287` | `AF:270-285` | `CP-H:1197-1198` |
| Descripción actual | `CP-H:116-117` | — | `AF:294-306` | `CP-H:1201-1202` |
| Estado | `CP-H:78-79` (5 estados) | `CP-H:393-408` (**4 estados legacy**) | `AF:308-365` (5 estados) | `CP-H:1205-1206` |
| Fuente | `CP-H:82-83` | — | `AF:462-475` | `CP-H:1226-1227` |
| Clima social | `CP-H:86-90` | — | `AF:397-409` | `CP-H:1209-1213` |
| Cadencia | `CP-H:93-96` | — | `AF:367-395` | `CP-H:1220-1223` |
| Área responsable | `CP-H:99-100` | `CP-H:410-440` | — | `CP-H:1176-1177` |
| Tipo | — | `CP-H:290-299` | — | `CP-H:1097-1098`, `1137-1138`, `1298-1299` (**×3**) |
| Nivel de gobierno | — | `CP-H:369-391` | — | `CP-H:1117-1118`, `1302-1303`, `1338-1339` (**×3**) |
| Región | `CP-H:103-104` | — | — | `CP-H:1133-1134`, `1342-1343` |
| Demanda que atiende | — | — | — | `CP-H:1147-1152`, `1312-1313` (**×2**) |
| Última actualización | `CP-H:107-108` | — | — | `CP-H:1141-1142` |
| Redacción (acción) | `CP-H:17` (cabecera) | `CP-H:257-266` | `AF:287-292` (acuerdo literal RO) | `CP-H:1193-1194` |
| Respaldo directivo | `CP-H:122-125` (badge RO) | — | — | `CP-H:552-560` (selector editable) |

**Dos vocabularios de estado simultáneos.** «Modificar» usa `ESTADOS_COMPROMISO_CUATRO` = `Vigente_Pendiente, Vigente_Vencido, Cumplido, Desestimado` (`CM:830-835`; `CP-T:804`), mientras el form de actualización usa `ESTADOS_SEGUIMIENTO` = `sin_informacion, en_proceso, incumplido, cumplido, desestimado` (`SM:54-60`). El usuario ve dos selectores de «estado» con valores distintos en el mismo drawer.

**Tres flujos de guardado.** «Guardar cambios» (`PATCH /commitments/{id}`, `CP-T:2185-2187`), «Guardar actualización» (`POST /actualizaciones`, `AF:1215-1255`, `SS:328-339`) y «Guardar extensiones» (`POST /actualizaciones` sin idempotencyKey, `CP-T:1747-1750`). El contrato `CuerpoActualizacion` **no incluye** los campos canónicos (acción, tipo, unidad, clasificación, etc.) (`SS:56-89`), por eso hoy viven en endpoints separados.

### 2.2 Dentro de los drawers de acción sensible y multisectorial

| Duplicación | Evidencia |
| ----------- | --------- |
| Extensiones internas RO (página) vs editables (form) en AS | `AS:549-595` vs `AF:501-604` (form sin `compacto`, `AS:688-703`) |
| Respaldo directivo badge RO vs selector editable en AS | `AS:510-513` vs `AF:509-515` |
| Intangibles + expectativa RO (página) vs editables (form) en multi | `MU:489-512` vs `AF:538-554` |
| Descripción inicial/actual: Resumen RO vs form pre-llenado | `AS:500-505` / `MU:340-345` vs `AF:270-306` |
| Estado/clima/cadencia/fuente: Resumen RO vs form | `AS:472-496` / `MU:312-325` vs `AF:308-475` |

### 2.3 Entre alta y actualización

Los mismos campos se definen dos veces con señales distintas:

| Campo | Alta (`AL`) | Actualización (`AF`) |
| ----- | ----------- | -------------------- |
| Acción / título / desc inicial / desc actual | `AL:111-162` (signals `accion`, `titulo`, …) | `AF:256-306` (form `titulo`, `descripcionInicial`, …) |
| Estado / tipo / unidad / cadencia / clima / madurez | `AL:166-283` | `AF:308-419` |
| Extensiones (respaldo, requerimiento, causa, intangible, expectativa, percepción) | `AL:285-384` | `AF:501-604` |
| Fuente (tipo, texto, UUID) | `AL:386-428` | `AF:437-499` |

Además, el alta de compromiso (`CP-H:1769-1880`) redefine redacción/desc inicial/área/tipo/demanda/género por borrador, solapándose con el form de actualización y con `AL`.

### 2.4 En el formulario público multisectorial

«Información previa (referencia)» (`FP:142-170`) repite descripción inicial/actual, fuente, clima y madurez que el form público ya muestra pre-llenados como campos editables (`AF:256-306`, `AF:397-419`). El requisito pide información previa **como referencia**; hoy es referencia **y** campo editable a la vez.

### 2.5 Entre secciones del mismo modal (gobernanza)

`percepcionActores` existe como **columna del registro** (selector en el form, `AF:556-575`; `SS:86`) y como **panel independiente** de captura + historial (`app-percepcion-actores`, `CP-H:628-639`, `AS:597-608`, `MU:514-525`). Dos superficies para el mismo concepto, con guardados distintos.

---

## 3 · Propuesta LEAN por modal

### 3.0 Patrón unificado (todas las clases)

Un solo drawer con **dos modos** y **un solo formulario de edición** (`app-actualizacion-form` extendido), calcado del modal canónico de crear compromiso:

- **Modo Detalle (lectura, por defecto):** cabecera con micro-label (clase/código) + h2 (título/acción) + acciones `[Actualizar] [Compartir] [Anular] [✕]`. Cuerpo con secciones `detail-section` deduplicadas y plegables `panel-plegable` bajo demanda. **Sin footer de guardado. Sin chips ni pestañas.**
- **Modo Actualización (edición):** se abre con `[Actualizar]`. Cabecera micro-label «Actualizar» + h2 + `[✕]`. Cuerpo = `detail-section.form-alta` con `panel-bloque` (h4 + `form-grid`) y plegables. **Un solo `drawer-foot`** con `[Cancelar]` (`button-secondary`) + `[Guardar actualización]` (`button-primary`), alineados a la derecha como el alta canónica (`CP-H:1889-1916`; `GC:4146-4153`).

Reglas de jerarquía:
1. **Núcleo por clase** siempre visible en edición (lo obligatorio no se pliega).
2. **Datos canónicos** (tipo, unidad, clasificación, etc.) en plegable **cerrado** por defecto → la actualización de compromiso sigue siendo «página mínima».
3. **Extensiones internas OAIPCS** (columnas migración 115) en plegable cerrado, gated por flag `flujo_interno` (`FF:32`, `AF:869-874`). Se guardan **con el mismo corte**.
4. **Gobernanza** (entidades relacionadas con endpoint propio: percepción-panel, tendencia, vínculo actores, sensemaking, devolución, rendición, mediación) → plegables en **modo Detalle**, con su guardado propio. No entran al form núcleo.
5. **Hitos** → una sola superficie (`app-hitos-panel`), en Detalle como lista RO + gestión, en Edición como plegable. Se elimina la lista de hitos duplicada del panel de compromiso.
6. **IA** → plegable opcional, gated por flag `ia` (`FF:33`), disponible en las **tres** clases (hoy falta en multi). Nunca invasiva: el diff se aprueba campo por campo (`IA:186-222`).
7. **Diff de cambios** del form siempre visible cuando hay cambios (`AF:606-618`), como confirmación previa al guardado.

### 3.1 Compromiso · actualización mínima

**Detalle (lectura):**
```
┌─ drawer ──────────────────────────────────────────┐
│ COMPROMISO · MD-2026-0001                    [✕]  │
│ Título del compromiso                             │
│                 [Actualizar] [Compartir] [Anular] │
├───────────────────────────────────────────────────┤
│ Resumen                                           │
│  Estado · Fuente · Clima · Cadencia (meses)       │
│  Área · Última actualización                      │
│  Descripción inicial  (ancho completo)            │
│  Descripción actual   (ancho completo)            │
│  Indicadores: [respaldo] [bloqueo] [papel]        │
│               [legitimidad] [calidad]             │
│               [Escalar a Alta Dirección]          │
│ ▸ Hitos (n) · progreso % · vencidos               │
│ ▸ Propuestas del área (diff) · Consolidar/Rechazar│
│ ▸ Trazabilidad (historial de cortes, vínculos,    │
│   mensaje de retorno)                             │
│ ▸ Gobernanza (percepción, tendencia, actores,     │
│   sensemaking, devolución, rendición, mediación)  │
│ ▸ Ficha completa (tipo, nivel, alcance, demanda,  │
│   punto focal, evidencia, SMART, adjuntos)        │
└───────────────────────────────────────────────────┘
```
**Edición (un solo form, un solo guardado):**
```
┌─ drawer ──────────────────────────────────────────┐
│ ACTUALIZAR · MD-2026-0001                    [✕]  │
├───────────────────────────────────────────────────┤
│ [alerta de cadencia]                              │
│ Datos básicos                                     │
│  Título (ancho)                                   │
│  Descripción inicial (ancho)   [Sugerir IA]       │
│  Descripción actual (ancho)                       │
│  Estado (5) ▾        Cadencia (meses, 1–10)       │
│  [motivo de reapertura si estado terminal]        │
│  [✓ Aplicar estado a hitos si hay hitos]          │
│ Fuente   «Todo estado sustantivo exige fuente»    │
│  Tipo ▾   Fuente (texto/URL)   Documento (UUID)   │
│ ▸ Datos del compromiso  (canónico, cerrado)       │
│ ▸ Extensiones internas OAIPCS  (flag, cerrado)    │
│ ▸ Hitos  (gestión)                                │
│ ▸ Asistente IA  (opcional, diff con citas)        │
│ Cambios propuestos (diff campo por campo)         │
├───────────────────────────────────────────────────┤
│ «Guardado idempotente…»   [Cancelar] [Guardar ▸]  │
└───────────────────────────────────────────────────┘
```
- **Queda visible (núcleo mínimo):** título, descripción inicial editable, descripción actual, selector de 5 estados (`SM:54-60`), fuente verificable obligatoria en estados sustantivos (`SM:145-165`, `AF:938-951`), cadencia 1–10 meses (`AF:382-392`), idempotencia de fecha (`AF:1257-1267`). Cumple el requisito original de compromiso.
- **Se mueve a plegable cerrado:** datos canónicos (acción, tipo, unidad, clasificación, carácter, asumido, nivel, alcance, punto focal, evidencia, priorizado) — hoy en «Modificar» (`CP-H:256-515`). Extensiones internas — hoy en sección con botón propio (`CP-H:537-626`).
- **Se mueve a Detalle (RO):** «Más datos» deduplicado → «Ficha completa» (`CP-H:1086-1369`); gobernanza; historial; propuestas del área.
- **Se elimina por redundante:** el form «Modificar compromiso» y su footer «Guardar cambios» (`CP-H:161-517`, `CP-H:1900-1914`); la sección «Extensiones» con «Guardar extensiones» (`CP-H:537-626`); el selector de **estado legacy de 4 valores** (`CP-H:393-408`) — el estado canónico de seguimiento es el de 5 valores; las repeticiones de tipo/nivel/región/demanda/desc/estado/clima/cadencia/fuente en «Más datos».
- **Guardado:** un solo botón. Si cambiaron campos canónicos, el frontend orquesta `PATCH /commitments/{id}` (canónico) + `POST /actualizaciones` (seguimiento + extensiones, idempotente). **Ver decisión D1 y riesgo R1.**

### 3.2 Acción sensible · pantalla compleja con hitos y trazabilidad

**Detalle (lectura):** igual que §3.1 pero el Resumen incluye **madurez probatoria** y **cadencia en días**, la alerta de 21 días es prominente (`AS:426-434`, `AF:218-229`), y **Hitos** es sección de primer nivel (lista RO con progreso, vencidos y trazabilidad por hito). Gobernanza y trazabilidad en plegables.

**Edición:**
```
┌─ drawer ──────────────────────────────────────────┐
│ ACTUALIZAR · AS-2026-0001                    [✕]  │
├───────────────────────────────────────────────────┤
│ [alerta 21 días / cadencia]                       │
│ Datos básicos                                     │
│  Título · Descripción inicial [Sugerir IA]        │
│  Descripción actual (ancho)                       │
│  Estado (5) ▾   Cadencia (días, 1–21)             │
│  Madurez probatoria ▾   Clima social ▾ + nota     │
│  [motivo reapertura] [✓ Aplicar estado a hitos]   │
│ Fuente   «Fuente opcional; Con evidencia exige»   │
│  Tipo ▾   Fuente (texto/URL)   Documento (UUID)   │
│ Hitos  (gestión: estado, área, madurez, fuente,   │
│   historial, anular, nuevo hito, Proponer con IA) │
│ ▸ Datos de la acción  (canónico: unidad, tipo)    │
│ ▸ Extensiones internas OAIPCS  (flag, cerrado)    │
│ ▸ Asistente IA  (opcional, diff con citas)        │
│ Cambios propuestos (diff)                         │
├───────────────────────────────────────────────────┤
│ «Guardado idempotente…»   [Cancelar] [Guardar ▸]  │
└───────────────────────────────────────────────────┘
```
- **Queda visible:** hitos y trazabilidad (requisito), alerta 21 días, madurez probatoria, fuentes opcionales (`SM:173-188`). Los hitos son núcleo en AS, no plegable cerrado.
- **Se elimina por redundante:** la sección de extensiones **RO** de la página (`AS:549-595`) que duplica las editables del form; el badge de respaldo RO duplicado (`AS:510-513`). En Detalle, las extensiones se muestran **una vez** (indicadores RO + plegable «Ficha completa»); en Edición, **una vez** (plegable del form).
- **Se unifica:** una sola superficie de hitos (`app-hitos-panel`), eliminando la lista inline propia del panel de compromiso cuando se reutilice para AS.
- **Guardado:** un solo botón para el corte; hitos con autoguardado por campo (ver decisión D3).

### 3.3 Multisectorial · información previa + propuestas con diff

**Detalle (lectura):**
```
┌─ drawer ──────────────────────────────────────────┐
│ MULTISECTORIAL · MS-2026-0001                [✕]  │
│ Título del compromiso                             │
│                 [Actualizar] [Compartir] [Anular] │
├───────────────────────────────────────────────────┤
│ Resumen                                           │
│  Estado · Fuente · Clima · Cadencia (meses)       │
│  Mesa de origen · Área · Última actualización     │
│  Descripción inicial / actual (ancho)             │
│  Indicadores de extensión                         │
│ Propuestas de las áreas                           │
│  [área · estado · fecha · corte base]             │
│  diff (antes/después)   [Consolidar] [Rechazar]   │
│ Conflictos y mediación (preparador, sesión)       │
│ ▸ Información previa (referencia completa)        │
│ ▸ Trazabilidad (cortes, vínculos, mensaje)        │
│ ▸ Gobernanza (percepción, tendencia, actores, …)  │
│ ▸ Enlace externo (crear / copiar / revocar)       │
│ ▸ Ficha completa                                  │
└───────────────────────────────────────────────────┘
```
**Edición:**
```
┌─ drawer ──────────────────────────────────────────┐
│ ACTUALIZAR · MS-2026-0001                    [✕]  │
├───────────────────────────────────────────────────┤
│ [alerta de cadencia]                              │
│ ▸ Información previa (referencia, solo lectura)   │
│ Datos básicos                                     │
│  Título · Descripción inicial [Sugerir IA]        │
│  Descripción actual (ancho)                       │
│  Estado (5) ▾   Cadencia (meses, 1–10)            │
│  Clima social ▾ + nota                            │
│ Fuente   «Todo estado sustantivo exige fuente»    │
│  Tipo ▾   Fuente (texto/URL)   Documento (UUID)   │
│ ▸ Datos del compromiso (canónico: mesa, unidad,   │
│   tipo, acción)                                   │
│ ▸ Extensiones internas OAIPCS (flag, cerrado)     │
│ ▸ Asistente IA  (opcional, diff con citas)        │
│ Cambios propuestos (diff)                         │
├───────────────────────────────────────────────────┤
│ «Guardado idempotente…»   [Cancelar] [Guardar ▸]  │
└───────────────────────────────────────────────────┘
```
- **Queda:** text inputs/textarea con **información previa como referencia** (plegable RO, requisito), propuestas de áreas con diff y consolidación en Detalle (`MU:397-487`).
- **Se elimina por redundante:** la sección de extensiones RO de página (`MU:489-512`) que duplica intangibles/expectativa del form.
- **Se añade (consistencia):** plegable «Asistente IA» hoy ausente en multi (`MU:389`), gated por flag.
- **Se mejora:** «Rechazar» reemplaza `window.prompt` (`MU:1409-1411`) por un campo de motivo inline con `button-secondary`/`button-primary`.
- **Guardado:** un solo botón; consolidar/rechazar propuestas siguen siendo acciones explícitas de revisión (no son el guardado del form).

### 3.4 Alta de las tres clases (consistencia con el canónico)

- **Compromiso:** se mantiene el alta de 3 bloques como **referencia canónica** (`CP-H:1373-1881`). Ajustes lean: el bloque 3 (compromisos asumidos) reutiliza los mismos componentes de campo que el form de actualización para no definir dos veces redacción/desc inicial/área/tipo/demanda/género; «Nuevo actor» sigue apilando `app-actor-panel-alta` (auxiliar legítimo) pero con estilos canónicos.
- **Acción sensible / multisectorial:** `app-alta-seguimiento` ya usa `form-alta` + `panel-bloque` + `drawer-foot` (`AL:87-445`). Ajustes lean: las **extensiones internas** pasan a plegable **cerrado** por defecto (hoy es un bloque abierto más, `AL:285-384`), de modo que el alta por defecto es núcleo + fuente; el bloque «Fuente» se fusiona visualmente con el de actualización (mismos campos, `AL:386-428` ≡ `AF:437-499`).
- **Sin duplicación alta/actualización:** los campos comunes (estado, tipo, unidad, cadencia, clima, madurez, fuente, extensiones) se extraen a sub-componentes/plantillas compartidas para que alta y actualización no mantengan dos copias (hoy `AL` y `AF` los definen por separado, §2.3).

### 3.5 Formulario público

- **Descripción en ancho completo** y **sin hitos** (requisito). El modo legacy ya lo cumple (`FP:286-295`, `FP:180`); el modo multisectorial debe mostrar la descripción de referencia a ancho completo y el form público sin hitos (`FP:172-192`).
- **Deduplicar información previa:** «Información previa (referencia)» (`FP:142-170`) queda como **plegable RO**; los campos del form público son la **propuesta**. Decisión D5: ¿campos pre-llenados editables (hoy) o vacíos con la referencia al lado? Se recomienda **pre-llenados** para minimizar escritura, con la referencia RO plegable para contraste, eliminando la repetición visible simultánea.
- El aviso «modo público: se registra como propuesta» (`AF:231-236`) y el diff de propuesta (`AF:606-618`, `FP:106`) se mantienen.

---

## 4 · Consistencia de patrones

| Patrón | Fuente canónica | Aplicación en el rediseño |
| ------ | --------------- | ------------------------- |
| `drawer-scrim` + `drawer` (panel derecho) | `GC:3945-3966`; alta compromiso `CP-H:1-9` | Todos los modals de crear/actualizar son drawers, no modals centrados. |
| `drawer-head` (micro-label + h2 + icon-button) | `GC:4113-4132`; `CP-H:10-59` | Sin chips ni pestañas. Acciones como `app-boton-accion`/`icon-button`. |
| `drawer-body` con `detail-section` | `GC:4139-4145`, `GC:1610-1612` | Secciones de lectura y de form. |
| `detail-section.form-alta` + `panel-bloque` (h4 + `form-grid`) | `CP-T:487-509`; `AL:446-486` | Inputs estilo subrayado (sin borde/fondo), `form-grid` 2 columnas, `form-campo-ancho` para textos. |
| `form-field` / `form-label` / `form-input` / `form-select` / `form-textarea` | `GC:4154-4177` | Campos idénticos en alta, actualización y público. |
| `panel-plegable` (details/summary) | `CP-T:678-692`; `AS:915-935`; `AF:751-768` (`act-plegable`) | Secciones bajo demanda. **Unificar** en una sola clase global (hoy duplicada en estilos locales). |
| `drawer-foot` derecha: `button-secondary` + `button-primary` | `GC:4146-4153`, `GC:1363-1379`; `CP-H:1889-1916` | **Un solo** footer de guardado por flujo. Cancelar/Cerrar a la izquierda del primario. |
| Diff campo por campo con citas | `AF:606-618`; `IA:215-220`; `app-diff-view` | Confirmación previa al guardado y aprobación IA. Nunca invasivo. |
| Indicadores (badges) | `app-respaldo-directivo`, `app-bloqueo-cronico`, `app-alerta-actualizacion` | Son **indicadores de dato**, no chips de navegación. Se mantienen en Resumen; no se ponen en la cabecera. |

**Sin pestañas ni chips de cabecera.** El estado actual ya no los tiene en los paneles (`CP-H:10-59`, `AS:456-464`, `MU:296-304`); el rediseño lo garantiza. Las pestañas de **listado** (`PP:401-413`) y el segmented de **espacio** en el alta (`CP-H:1390-1405`) son controles de filtro/selección legítimos, no navegación de panel; se conservan.

**Un solo flujo de guardado.** Desaparecen «Guardar cambios» y «Guardar extensiones»; queda «Guardar actualización» (o «Enviar propuesta» en público, `AF:677`). La IA «Aplicar aprobados» (`IA:285-292`) y consolidar/rechazar propuestas (`MU:448-463`) son acciones explícitas distintas, no guardados del form.

**IA accesible pero no invasiva.** Plegable cerrado por defecto, gated por flag `ia` (`FF:33`), en las tres clases. El chat es opcional; las propuestas se muestran en diff con citas y aprobación humana campo por campo (`IA:186-222`); la IA nunca sobrescribe el canónico (`AF:189-195`, `IA:60-62`).

---

## 5 · Antes/después de clics y tabla de decisiones

### 5.1 Clics hasta guardar (flujos típicos)

| Flujo | Antes | Después | Nota |
| ----- | ----- | ------- | ---- |
| Compromiso · actualizar seguimiento | 2 (fila + Guardar actualización) | 3 (fila + Actualizar + Guardar) | +1 clic a cambio de detalle limpio y un solo flujo. |
| Compromiso · editar canónico | 3–4 (fila + Modificar + Guardar cambios + confirm) | 4 (fila + Actualizar + expandir Datos + Guardar) | Unificado; sin `window.confirm`. |
| Compromiso · editar extensiones | 2 (fila + Guardar extensiones) | 4 (fila + Actualizar + expandir Extensiones + Guardar) | Sin botón huérfano; un solo corte. |
| Acción sensible · actualizar | 2 | 3 | +1 clic; sin extensiones duplicadas. |
| Acción sensible · hitos | autoguardado por campo / +1 Agregar | igual | Se mantiene (D3). |
| Multisectorial · actualizar | 2 | 3 | +1 clic; IA ahora disponible. |
| Multisectorial · consolidar propuesta | 2 | 2 | Sin cambio; rechazar sin `window.prompt`. |
| Alta (3 clases) | 2 | 2 | Mismos clics; estilos canónicos; extensiones plegadas. |
| Escalamiento | 4 + modal apilado | 3 (plegable en drawer) | Sin apilamiento (D4). |

**Trade-off explícito:** el modo Detalle/Actualización añade ~1 clic en el caso común a cambio de eliminar duplicación, ruido y botones de guardado huérfanos. Si el usuario prioriza clics mínimos, la alternativa es mantener el form inline (2 clics) pero unificando guardado y deduplicando detalle (ver D2).

### 5.2 Tabla de decisiones (qué se mueve/elimina y por qué)

| # | Elemento hoy | Propuesta | Razón |
| - | ------------ | --------- | ----- |
| M1 | Resumen + «Más datos» repiten tipo/nivel/región/demanda/desc/estado/clima/cadencia/fuente (`CP-H:74-159`, `1086-1369`) | Una «Resumen» + plegable «Ficha completa» deduplicada | Eliminar repetición ×2–×3 (§2.1). |
| M2 | Form «Modificar compromiso» + footer «Guardar cambios» (`CP-H:161-517`, `1900-1914`) | Plegable «Datos del compromiso» dentro del form unificado | Un solo flujo de guardado. |
| M3 | Selector de estado legacy de 4 valores (`CP-H:393-408`, `CM:830-835`) | Eliminar; el estado canónico es el de 5 valores (`SM:54-60`) | Dos vocabularios de estado confunden. |
| M4 | Sección «Extensiones» + «Guardar extensiones» (`CP-H:537-626`, `CP-T:1741-1761`) | Plegable en el form; guardado con el corte idempotente | Un solo guardado; idempotencia también en extensiones. |
| M5 | Extensiones RO de página en AS/multi (`AS:549-595`, `MU:489-512`) | Una sola lectura en Detalle; una sola edición en el form | Eliminar duplicación intra-drawer (§2.2). |
| M6 | Form de actualización siempre inline (`CP-H:519-535`, `AS:688-703`, `MU:380-395`) | Modo Detalle (RO) / Actualización (form) | Lean, foco; patrón del alta canónica. |
| M7 | Lista de hitos propia del panel de compromiso (`CP-H:719-823`) + `app-hitos-panel` | Una sola superficie `app-hitos-panel` | Eliminar doble gestión de hitos. |
| M8 | IA ausente en multi (`MU:389`) | Plegable IA en las 3 clases (flag) | Consistencia del componente reutilizable. |
| M9 | `window.confirm` hitos (`CP-T:2146-2150`) y `window.prompt` rechazo (`MU:1409-1411`) | Confirmación inline / campo motivo inline | Patrones UX consistentes, sin diálogos nativos. |
| M10 | Escalamiento como modal apilado (`ESC:27-157`, `CP-H:1984-1992`) | Plegable en el drawer (o modal con estilos canónicos) | Sin apilamiento (D4). |
| M11 | Información previa RO + form pre-llenado en público multi (`FP:142-192`) | Referencia RO plegable + form propuesta | Eliminar repetición visible (§2.4). |
| M12 | `panel-bloque`/`panel-plegable` duplicados en estilos locales (6+ componentes) | Una sola definición global | Consistencia y mantenimiento. |
| M13 | Campos comunes definidos dos veces en alta y actualización (`AL` vs `AF`, §2.3) | Sub-componentes/plantillas compartidas | Una sola fuente de verdad por campo. |

### 5.3 Riesgos

| # | Riesgo | Mitigación |
| - | ------ | ---------- |
| R1 | **Atomicidad del guardado unificado.** Canónico va por `PATCH /commitments/{id}` y seguimiento por `POST /actualizaciones` (`SS:56-89`, `CP-T:2185-2187`). Orquestar ambos en el frontend puede dejar estado parcial si el segundo falla. | D1: o el backend extiende `actualizaciones` para aceptar canónico (un solo POST), o el frontend orquesta con manejo de error y recarga. No asumir atomicidad sin backend. |
| R2 | **Versionado/idempotencia.** «Guardar extensiones» hoy no envía idempotencyKey (`CP-T:1747-1750`); al unificar, todo el corte debe llevar version + idempotencyKey (`AF:1216-1217`). | Reutilizar la lógica de `AF:1180-1283` (conflicto 409, sinCambios) para todo el guardado. |
| R3 | **Permisos.** «Modificar» usa `puedeModificar` (`CP-T:1207-1212`) y el form usa `puedeEscribirSeguimiento` (`CP-T:828`). El form unificado debe respetar ambos por bloque. | Gate por bloque: canónico requiere `puedeModificar`; seguimiento/extensiones requieren `puedeEscribirSeguimiento`. |
| R4 | **+1 clic en el caso común** (modo explícito). | D2: validar con usuario; alternativa inline. |
| R5 | **Hitos fuera del corte.** El autoguardado por hito no forma parte del guardado del form. | D3: decidir si se mantiene inline (recomendado, son sub-entidades) o se agrupa. |
| R6 | **Flags por defecto activo.** `activo()` devuelve `true` si no cargó (`FF:143-149`); las extensiones se muestran por defecto. | Mantener degradación; el plegable cerrado por defecto evita ruido aun con flag activo. |
| R7 | **Bug backend sensemaking (500).** Otro hilo lo arregla; el detalle puede no cargar mientras tanto. | El diseño no depende de ese fix; los plegables de gobernanza degradan por flag (`FF:91-108`). No se toca backend aquí. |
| R8 | **`percepcionActores` columna vs panel.** Dos superficies para el mismo concepto (§2.5). | D5: aclarar cuál es canónica; el panel es captura+historial, la columna es snapshot del corte. |

### 5.4 Preguntas abiertas para el usuario (visto bueno)

- **D1 · Guardado unificado:** ¿orquestamos `PATCH` canónico + `POST actualizaciones` en el frontend bajo un solo botón, o se extiende el backend para que `actualizaciones` acepte campos canónicos (un solo POST atómico)? Impacta atomicidad y versionado (R1, R2).
- **D2 · Modo de edición:** ¿Detalle/Actualización explícito (+1 clic, más lean, patrón del alta canónica) o form inline siempre visible (2 clics, menos lean)? ¿Híbrido (inline para compromiso mínimo, explícito para AS/multi)?
- **D3 · Hitos:** ¿autoguardado inline por hito (actual, recomendado) o agrupado en el guardado del formulario? Trazabilidad vs «un solo flujo» estricto.
- **D4 · Escalamiento:** ¿plegable dentro del drawer (sin apilar, recomendado) o mantener modal auxiliar con estilos canónicos?
- **D5 · Público multi y percepción:** ¿información previa como referencia RO plegable con campos de propuesta pre-llenados (recomendado) o vacíos? ¿`percepcionActores` columna del corte vs panel de captura: cuál es la superficie canónica?

---

## 6 · Plan de implementación por fases (SIN ejecutar)

Cada fase es independiente y aprobable por separado. **Este documento no cambia código.** Orden propuesto:

| Fase | Objetivo | Archivos a tocar | Dependencias |
| ---- | ---------- | ---------------- | ------------ |
| **F0 · Estilos canónicos globales** | Unificar `form-alta`, `panel-bloque`, `panel-plegable`, `form-campo-ancho` en `global.css`; eliminar copias locales. | `GC`; estilos de `AL`, `CP-T`, `AF`, `AS`, `MU`, `ESC` y componentes de gobernanza que duplican `panel-bloque`. | Ninguna. Base visual para el resto. |
| **F1 · Deduplicar detalle de compromiso** | Fusionar Resumen + «Más datos» en «Ficha completa»; quitar form «Modificar» y footer «Guardar cambios»; quitar sección «Extensiones» + «Guardar extensiones»; eliminar estado legacy de 4 valores. | `CP-H`, `CP-T`. | F0. Requiere D1/D2 para el destino de canónico/extensiones. |
| **F2 · Form unificado de edición** | Extender `app-actualizacion-form`: plegable «Datos del compromiso» (canónico), extensiones ya integradas, hitos/IA plegables, un solo footer; orquestación de guardado (PATCH+POST o POST extendido) con version+idempotencyKey; gate de permisos por bloque. | `AF`, `SS` (si orquesta), `SM` (tipos), `CP-T` (lógica de guardado canónico a reutilizar). | F1; D1, D3, R1–R3. |
| **F3 · Modo Detalle/Actualización en las 3 superficies** | Botón «Actualizar» en cabecera; quitar form inline y extensiones RO duplicadas; detalle RO deduplicado; una sola superficie de hitos. | `CP-H`/`CP-T`, `AS`, `MU`. | F2; D2. |
| **F4 · Alta con estilos canónicos y sin duplicación** | Alinear `modoAlta` de compromiso y `app-alta-seguimiento`; extensiones en plegable cerrado; sub-componentes de campo compartidos alta/actualización. | `AL`, `CP-H`/`CP-T`, `AF` (campos compartidos). | F0, F2; M13. |
| **F5 · Formulario público** | Descripción a ancho completo, sin hitos; deduplicar información previa (plegable RO) vs form propuesta; modo mínimo. | `FP`, `formulario-publico.page.ts`, `AF` (modo publico). | F2; D5. |
| **F6 · Auxiliares** | Escalamiento a plegable (o modal canónico); reemplazar `window.confirm`/`window.prompt` por inline; habilitar IA en multi; unificar `app-hitos-panel`. | `ESC`, `HIT`, `MU`, `AS`, `CP-H`/`CP-T`. | F3; D4, M8, M9. |
| **F7 · Tests y validación** | Actualizar specs existentes y añadir cobertura del guardado unificado, deduplicación y modos. | `actualizacion-form.component.spec.ts`, `alta-seguimiento.component.spec.ts`, `escalamiento-modal.component.spec.ts`, `hitos-panel.component.spec.ts`, `seguimiento.service.spec.ts`, `seguimiento.mapeo.spec.ts` y specs de paneles. | F1–F6. |

**Validación prevista (no ejecutada en este entregable):** `ng test` de los specs afectados y type-check del proyecto Angular. No se ejecuta la app ni se toca el bug backend de sensemaking (otro hilo).

---

## 7 · Resumen ejecutivo

- **Problema:** los drawers de seguimiento mezclan lectura y edición, repiten los mismos campos hasta 3 veces (Resumen / «Modificar» / form actualización / «Más datos»), muestran **dos vocabularios de estado** y tienen **tres botones de guardado** independientes en compromiso; AS y multi duplican extensiones RO vs editables; multi no tiene IA; el público multi repite información previa.
- **Propuesta:** un solo drawer con modo **Detalle (RO)** / **Actualización (form unificado)**, calcado del modal canónico de crear compromiso (`form-alta` + `panel-bloque` + `drawer-foot` derecha). **Un solo guardado idempotente.** Núcleo por clase siempre visible; canónico y extensiones en plegables cerrados; gobernanza en plegables de detalle; hitos en una sola superficie; IA opcional en las 3 clases; diff como confirmación. Sin pestañas ni chips de cabecera.
- **Lo obligatorio se respeta:** fuente verificable en compromisos/multi (`SM:145-165`), hitos+trazabilidad+alerta 21d+madurez en AS, información previa+propuestas con diff+consolidación en multi, descripción ancha y sin hitos en el público.
- **Decisiones que requieren visto bueno:** D1 (orquestación del guardado), D2 (modo explícito vs inline), D3 (hitos), D4 (escalamiento), D5 (público/percepción).
- **Coste:** ~+1 clic en el caso común a cambio de eliminar duplicación, ruido y botones huérfanos. Implementación en 7 fases independientes, sin tocar backend ni migraciones en este entregable.
