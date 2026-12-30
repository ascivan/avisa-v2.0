# 05 · Patrones de modales y formularios reutilizables (UI)

> Análisis de solo lectura sobre `angular/src/app`. No se modificó código.
> Objetivo: inventariar todos los formularios/paneles/modales de alta, edición y consulta, detectar duplicaciones por entidad y localizar dónde falta un modal canónico reutilizable.

---

## 1. Método y alcance

- **Ámbito**: todo el SPA Angular (`angular/src/app`), features `administracion`, `alertas`, `archivo`, `casos`, `clima-social`, `compromisos`, `directorio`, `documentos`, `extraccion`, `gobierno-sugerencias`, `importacion`, `mesas`, `resultados`, `reuniones`, `seguimiento`, más `layouts/shell` y `shared/ui`.
- **Búsqueda**: archivos `*panel*`, `*modal*`, `*dialog*`, `*form*`, `*alta*`, `*edicion*`, `*nuevo*`; selectores `app-*`; inputs/outputs `input()/output()/model()`; plantillas inline (`template:`) y externas (`templateUrl`); usos de selectores en `.html` y `.ts`; parámetros de URL (`?registrar=`, `?alta=`, `?crear=`, `?abrir=`); botones/acciones de alta (`Nuevo`, `Nueva`, `Registrar`, `Agregar`, `Vincular`, `Alta rápida`, `Crear`).
- **Criterio de “canónico”**: componente standalone reutilizable, con contrato `input/output`, montado por `@if` desde el contenedor, que centraliza el formulario de una entidad y es reutilizado en más de un punto de entrada.
- **Criterio de “duplicado”**: segunda implementación del mismo alta/edición (otro componente, formulario inline en página o panel) que no reutiliza el canónico.

> Nota: el ejemplo del enunciado (“al crear un actor se abre un modal nuevo en vez del modal de alta de actor existente”) se confirma en dos sitios concretos: `vincular-actor.component.ts` (formulario inline “Alta rápida de actor”) y `resultados/lista-asistencia.component.ts` (alta mínima inline por fila). Ver §3 y §6.

---

## 2. Inventario completo de componentes de formulario/panel/modal

### 2.1 Directorio (actores, organizaciones, autoridades, locales, instituciones)

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/directorio/actor-panel.component.ts` | `app-actor-panel` | Actor (persona/organización) — ficha y edición | Standalone (`templateUrl`) | `actores.page.html`, `organizaciones.page.html`, `autoridades.page.html` |
| `features/directorio/actor-panel-alta.component.ts` | `app-actor-panel-alta` | Actor — **alta** (persona/organización) | Standalone (`templateUrl`) | `layouts/shell/shell.component.html`, `actores.page.html`, `organizaciones.page.html`, `compromisos/compromiso-panel.component.html`, `reuniones/reunion-modal.component.html`, `seguimiento/vinculo-actores.component.ts` |
| `features/directorio/actor-panel-fusion.component.ts` | `app-actor-panel-fusion` | Actor — fusión de duplicados | Standalone (`templateUrl`) | `actores.page.html` |
| `features/directorio/lista-asistencia.component.ts` | `app-lista-asistencia` | Lista de asistencia (selección de sesión) | Standalone (inline `template`) | `actores.page.html`, `organizaciones.page.html` |
| `features/directorio/enviar-mensaje.component.ts` | `app-enviar-mensaje` | Mensaje a actores | Standalone (inline) | `actores.page.html`, `autoridades.page.html`, `organizaciones.page.html` |
| `features/directorio/locales.page.ts` | (página) | Local — ficha + modal de mensaje inline | Inline en página | Ruta `/directorio/locales` |
| `features/directorio/autoridades.page.ts` | (página) | Autoridad — consulta; edición vía `app-actor-panel` | Inline en página | Ruta `/directorio/autoridades` |
| `features/directorio/instituciones.page.ts` | (página) | Institución — solo lectura | Inline en página | Ruta `/directorio/instituciones` |

### 2.2 Casos

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/casos/caso-panel.component.ts` | `app-caso-panel` | Caso — **alta** (con duplicados) | Standalone (`templateUrl`) | `casos.page.html` |
| `features/casos/demanda-panel.component.ts` | `app-demanda-panel` | Demanda — alta/edición | Standalone (`templateUrl`) | `caso-detalle.page.html` |
| `features/casos/evento-panel.component.ts` | `app-evento-panel` | Evento/hecho — alta/edición | Standalone (`templateUrl`) | `caso-detalle.page.html` |
| `features/casos/vincular-actor.component.ts` | `app-vincular-actor` | Vínculo caso↔actor — alta | Standalone (`templateUrl`) | `caso-detalle.page.html` |
| `features/casos/caso-vista-previa.component.ts` | `app-caso-vista-previa` | Caso — vista previa | Standalone (`templateUrl`) | `casos.page.html` |
| `features/casos/extraccion-ia.component.ts` | `app-extraccion-ia` | Extracción IA de documentos del caso | Standalone (`templateUrl`) | `caso-detalle.page.html` |
| `features/casos/caso-detalle.page.ts` | (página) | Caso — edición inline de campos (`abrirEdicion`) y de posición (`abrirEdicionPosicion`) | Inline en página | Ruta `/casos/:codigo` |
| `features/casos/demandas-sin-caso.page.ts` | (página) | Demanda sin caso — modal inline “Vincular a un caso” | Inline en página | Ruta `/casos/demandas-sin-caso` |

### 2.3 Alertas

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/alertas/alerta-panel.component.ts` | `app-alerta-panel` | Alerta — **alta/edición/consulta** | Standalone (`templateUrl`) | `alertas.page.html`, `caso-detalle.page.html` (solo lectura) |
| `features/alertas/alerta-modificacion.component.ts` | `app-alerta-modificacion` | Alerta — solicitud de modificación | Standalone (`templateUrl`) | `alertas.page.html` |
| `features/alertas/alerta-whatsapp.component.ts` | `app-alerta-whatsapp` | Alerta — mensaje WhatsApp | Standalone (`templateUrl`) | `alertas.page.html` |
| `features/alertas/alerta-triaje.component.ts` | `app-alerta-triaje` | Alerta — triaje/descarte | Standalone (`templateUrl`) | `alertas.page.html` |
| `features/alertas/alerta-archivo.component.ts` | `app-alerta-archivo` | Alerta — archivar/desarchivar | Standalone (`templateUrl`) | `alertas.page.html` |

### 2.4 Compromisos

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/compromisos/compromiso-panel.component.ts` | `app-compromiso-panel` | Compromiso — **alta/edición/consulta** (modo alta y modo ficha) | Standalone (`templateUrl`) | `compromisos.page.html` (alta + edición), `caso-detalle.page.html` (alta con `casoInicial`) |
| `features/compromisos/compartir-formulario.component.ts` | `app-compartir-formulario` | Compartir compromisos | Standalone (`templateUrl`) | `compromisos.page.html` |
| `features/compromisos/formulario-publico.page.ts` | `app-formulario-publico` | Actualización pública de compromiso | Página (inline) | Ruta pública |
| `features/compromisos/validacion.page.ts` | `app-validacion-page` | Validación de compromiso | Página (inline) | Ruta `/compromisos/validacion` |
| `features/compromisos/matriz-importar.component.ts` | `app-matriz-importar` | Importar matriz de equipo | Standalone (`templateUrl`) | `matriz-equipo.component.html` |
| `features/compromisos/matriz-equipo.component.ts` | `app-matriz-equipo` | Matriz de equipo | Standalone (`templateUrl`) | Sin uso en plantillas (posible código muerto) |
| `features/compromisos/ia-documento.component.ts` | `app-ia-documento` | IA sobre documento | Standalone (inline) | Sin uso en plantillas (posible código muerto) |
| `features/compromisos/clima-reportes-historial.component.ts` | `app-clima-reportes-historial` | Historial de reportes de clima social | Standalone (inline) | `compromiso-panel.component.html` |
| `features/compromisos/historial-puntos.component.ts` | `app-historial-puntos` | Historial de puntos | Standalone (inline) | `compromiso-panel.component.html` |

### 2.5 Documentos

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/documentos/documento-panel.component.ts` | `app-documento-panel` | Documento — **alta/edición/consulta** | Standalone (`templateUrl`) | `documentos.page.html` (alta y edición) |

### 2.6 Reuniones y Mesas

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/reuniones/reunion-modal.component.ts` | `app-reunion-modal` | Reunión — **alta/edición/consulta** (crea si `reunion` es null) | Standalone (`templateUrl`) | `reuniones.page.html`, `mesas.page.html` |
| `features/reuniones/programar-reunion.component.ts` | `app-programar-reunion` | Programación de reunión (fecha/hora/aviso) | Standalone (`templateUrl`) | `reunion-modal.component.html` |
| `features/mesas/mesa-panel.component.ts` | `app-mesa-panel` | Mesa/espacio de diálogo — consulta | Standalone (`templateUrl`) | `mesas.page.html` |

### 2.7 Resultados

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/resultados/producto-panel.component.ts` | `app-producto-panel` | Producto/resultado — consulta y flujo | Standalone (inline) | `resultados.page.ts` |
| `features/resultados/lista-asistencia.component.ts` | `app-lista-asistencia` | Lista de asistencia — captura/revisión + alta mínima de actor | Standalone (inline) | `resultados.page.ts` |

### 2.8 Seguimiento

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/seguimiento/alta-seguimiento.component.ts` | `app-alta-seguimiento` | Acción sensible / compromiso multisectorial — **alta** | Standalone (inline) | `acciones-sensibles.page.ts`, `multisectoriales.page.ts` |
| `features/seguimiento/actualizacion-form.component.ts` | `app-actualizacion-form` | Actualización de compromiso | Standalone (inline) | `compromiso-panel.component.html`, `formulario-publico.page.html`, `acciones-sensibles.page.ts`, `multisectoriales.page.ts` |
| `features/seguimiento/hitos-panel.component.ts` | `app-hitos-panel` | Hito — alta/edición inline | Standalone (inline) | `compromiso-panel.component.html`, `acciones-sensibles.page.ts`, `actualizacion-form.component.ts` |
| `features/seguimiento/mediacion-panel.component.ts` | `app-mediacion-panel` | Mediación | Standalone (inline) | `multisectoriales.page.ts` |
| `features/seguimiento/sensemaking-panel.component.ts` | `app-sensemaking-panel` | Nota de entendimiento (sensemaking) | Standalone (inline) | `acciones-sensibles.page.ts`, `multisectoriales.page.ts` |
| `features/seguimiento/vinculos-panel.component.ts` | `app-vinculos-panel` | Vínculo suave entre compromisos | Standalone (inline) | `compromiso-panel.component.html`, `acciones-sensibles.page.ts`, `multisectoriales.page.ts`, `actualizacion-form.component.ts` |
| `features/seguimiento/escalamiento-modal.component.ts` | `app-escalamiento-modal` | Escalamiento a Alta Dirección | Standalone (inline) | `compromiso-panel.component.html`, `acciones-sensibles.page.ts` |
| `features/seguimiento/sesion-mediacion.component.ts` | `app-sesion-mediacion` | Sesión de mediación | Standalone (inline) | `mediacion-panel.component.ts`, `compromiso-panel.component.html`, `acciones-sensibles.page.ts` |
| `features/seguimiento/percepcion-actores.component.ts` | `app-percepcion-actores` | Percepción de actores | Standalone (inline) | `acciones-sensibles.page.ts`, `multisectoriales.page.ts` |
| `features/seguimiento/devolucion-actores.component.ts` | `app-devolucion-actores` | Devolución a actores | Standalone (inline) | `compromiso-panel.component.html`, `acciones-sensibles.page.ts`, `multisectoriales.page.ts` |
| `features/seguimiento/vinculo-actores.component.ts` | `app-vinculo-actores` | Vínculo compromiso↔actores | Standalone (inline) | `compromiso-panel.component.html`, `acciones-sensibles.page.ts`, `multisectoriales.page.ts` |
| `features/seguimiento/ia-alta.component.ts` | `app-ia-alta` | Extracción IA para alta | Standalone (inline) | `alta-seguimiento.component.ts` |
| `features/seguimiento/ia-chat.component.ts` | `app-ia-chat` | Chat IA | Standalone (inline) | `compromiso-panel.component.html`, `acciones-sensibles.page.ts` |
| `features/seguimiento/tablero-politico.component.ts` | `app-tablero-politico` | Tablero político | Standalone (inline) | `compromisos.page.html` |
| `features/seguimiento/acciones-sensibles.page.ts` | (página) | Acción sensible — drawer inline con subpaneles | Inline en página | Ruta `/seguimiento/acciones-sensibles` |
| `features/seguimiento/multisectoriales.page.ts` | (página) | Compromiso multisectorial — drawer inline con subpaneles | Inline en página | Ruta `/seguimiento/multisectoriales` |

### 2.9 Clima social y Gobierno/Sugerencias

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/clima-social/clima-social-crear.component.ts` | `app-clima-social-crear` | Reporte de clima social — **alta** | Standalone (inline) | `clima-social.page.ts` |
| `features/gobierno-sugerencias/sugerencia-form.component.ts` | `app-sugerencia-form` | Sugerencia — **alta/edición** | Standalone (`templateUrl`) | `gobierno-sugerencias.page.html` |

### 2.10 Extracción, Archivo, Importación y Administración

| Archivo | Selector | Entidad | Standalone / inline | Usado por |
|---|---|---|---|---|
| `features/extraccion/extraccion-config-modal.component.ts` | `app-extraccion-config-modal` | Configuración de extracción | Standalone (`templateUrl`) | `extraccion.page.html` |
| `features/extraccion/extraccion-importar-modal.component.ts` | `app-extraccion-importar-modal` | Importar mensajes WhatsApp/correo | Standalone (`templateUrl`) | `extraccion.page.html` |
| `features/archivo/archivo-panel.component.ts` | `app-archivo-panel` | Fila de archivo — consulta/restaurar | Standalone (`templateUrl`) | `archivo.page.html` |
| `features/importacion/importar-panel.component.ts` | `app-importar-panel` | Importación — asistente | Standalone (`templateUrl`) | `layouts/shell/shell.component.html` |
| `features/administracion/catalogos-panel.component.ts` | `app-admin-catalogos-panel` | Catálogos | Standalone (`templateUrl`) | `administracion.page.html` |
| `features/administracion/configuracion-panel.component.ts` | `app-admin-configuracion-panel` | Configuración | Standalone (`templateUrl`) | `administracion.page.html` |
| `features/administracion/lista-blanca-panel.component.ts` | `app-admin-lista-blanca-panel` | Lista blanca de documentos | Standalone (`templateUrl`) | `administracion.page.html` |
| `features/administracion/migraciones-panel.component.ts` | `app-admin-migraciones-panel` | Migraciones (solo lectura) | Standalone (`templateUrl`) | `administracion.page.html` |
| `features/administracion/sectores-panel.component.ts` | `app-admin-sectores-panel` | Sectores/regiones | Standalone (`templateUrl`) | `administracion.page.html` |
| `features/administracion/usuarios-panel.component.ts` | `app-admin-usuarios-panel` | Usuarios y roles | Standalone (`templateUrl`) | `administracion.page.html` |

---

## 3. Análisis de duplicación por entidad

| Entidad | Implementaciones de alta/edición | Canónico | Huecos / duplicaciones |
|---|---|---|---|
| **Actor (persona/organización)** | 1) `app-actor-panel-alta` (canónico, con modo `compacto`); 2) **inline “Alta rápida de actor”** en `casos/vincular-actor.component.ts`; 3) **alta mínima inline por fila** en `resultados/lista-asistencia.component.ts` (`POST /v1/actors`); 4) edición vía `app-actor-panel` | `app-actor-panel-alta` | **Duplicado real**: dos formularios inline crean actores con campos y validación distintos (sin DNI/RUC/OSPA/contacto, sin aviso de duplicados, `porCompletar: true`). No reutilizan el canónico. Además `actores.page.ts` define `abrirAlta()` pero **no está cableado a ningún botón** (el alta solo entra por el shell). |
| **Organización / Institución** | `app-actor-panel-alta` (naturaleza `organizacion`, `tipoInicial` para institución) | `app-actor-panel-alta` | Sin duplicado de formulario. El alta de organización desde `actor-panel` navega a `/directorio/organizaciones?alta=organizacion` (pierde el contexto del actor que se estaba editando). |
| **Caso** | `app-caso-panel` (alta); edición inline de campos en `caso-detalle.page.ts` (`abrirEdicion`) | `app-caso-panel` (alta) | Alta única y reutilizada vía `?registrar=caso`. La edición de la ficha es inline (recuadros por campo), no modal; es un patrón distinto y deliberado. |
| **Demanda** | `app-demanda-panel` (alta/edición en `caso-detalle`); modal inline “Vincular a un caso” en `demandas-sin-caso.page.ts` | `app-demanda-panel` | El modal de vinculación de demanda sin caso es un formulario inline propio (no reutiliza `app-demanda-panel`). |
| **Evento / hecho** | `app-evento-panel` (alta/edición) | `app-evento-panel` | Único. |
| **Compromiso** | 1) `app-compromiso-panel` modo alta (`modoAlta()`); 2) `app-alta-seguimiento` (acción sensible / multisectorial, mismo `POST /v1/commitments`); 3) edición vía `app-compromiso-panel` | `app-compromiso-panel` (compromiso genérico) | **Duplicación de alta**: dos formularios distintos para el mismo endpoint con campos/validación/UX diferentes (`alta-seguimiento` usa campos de clase y `app-ia-alta`; `compromiso-panel` usa bloques de espacio/compromisos). |
| **Documento** | `app-documento-panel` (alta/edición); `app-clima-social-crear` (crea documento de tipo reporte de clima); “Cargar un resultado” inline en `resultados.page.ts` | `app-documento-panel` | El reporte de clima social y la carga de resultados son altas de documento con formularios propios; no reutilizan `app-documento-panel`. |
| **Alerta** | `app-alerta-panel` (alta/edición/consulta) | `app-alerta-panel` | Único para alta/edición. Los demás (`modificacion`, `whatsapp`, `triaje`, `archivo`) son acciones, no altas. |
| **Reunión** | `app-reunion-modal` (crea si `reunion` null) | `app-reunion-modal` | Bien reutilizado en `reuniones` y `mesas`. `app-programar-reunion` es submodal anidado. |
| **Mesa** | `app-mesa-panel` (solo consulta) | — | **No existe alta/edición de mesa** en la UI; solo consulta y “Abrir reunión”. |
| **Producto / resultado** | `app-producto-panel` (consulta/flujo); carga inline en `resultados.page.ts` | — | No hay alta de producto como modal; la carga es un formulario inline en la página. |
| **Hito** | `app-hitos-panel` (alta/edición inline dentro del panel) | `app-hitos-panel` | Único, pero el formulario de alta de hito vive inline dentro del panel (no es modal). |
| **Seguimiento (mediación, sensemaking, vínculos, escalamiento, sesión, percepción, devolución, vínculo actores)** | Cada uno es un componente con su propio formulario inline “Nueva …” | Cada componente es su propio canónico | No hay un patrón de modal común; cada subpanel gestiona su alta inline. Reutilizados en varios contenedores (compromiso-panel, acciones-sensibles, multisectoriales). |
| **Local** | `locales.page.ts` (ficha + modal de mensaje inline) | — | **No existe alta/edición de local** en la UI. |
| **Autoridad** | Edición vía `app-actor-panel`; sin alta | — | **No existe alta de autoridad**; solo edición de la persona. |
| **Institución** | `instituciones.page.ts` (solo lectura) | — | Sin alta/edición. |
| **Sugerencia** | `app-sugerencia-form` (alta/edición) | `app-sugerencia-form` | Único. |
| **Clima social** | `app-clima-social-crear` (alta) | `app-clima-social-crear` | Único, pero el shell no lo abre directamente (ver §4). |
| **Importación / Extracción / Archivo / Administración** | Paneles propios | Cada uno | Sin duplicación relevante. |

---

## 4. Mapa de puntos de entrada “crear”

### 4.1 Menú `+ Nuevo` del shell (`layouts/shell/shell.component.ts`)

| Disparador | Ubicación | Qué abre |
|---|---|---|
| `+ Nuevo` → **Caso** | `shell.component.html` → `abrirRegistro('caso')` | Navega a `/casos?registrar=caso`; `casos.page.ts` abre `app-caso-panel` |
| `+ Nuevo` → **Demanda** | `abrirRegistro('demanda')` | Navega a `/casos/:codigo?registrar=demanda`; `caso-detalle.page.ts` abre `app-demanda-panel` (requiere caso actual) |
| `+ Nuevo` → **Compromiso** | `abrirRegistro('compromiso')` | Navega a `/compromisos?registrar=compromiso`; `compromisos.page.ts` abre `app-compromiso-panel` (modo alta) |
| `+ Nuevo` → **Alerta temprana** | `abrirRegistro('alerta')` | Navega a `/alertas?registrar=alerta`; `alertas.page.ts` abre `app-alerta-panel` (alta) |
| `+ Nuevo` → **Actor** (persona) | `abrirAltaActor('persona')` | Monta `app-actor-panel-alta` en el shell (`altaActor` signal) |
| `+ Nuevo` → **Organización** | `abrirAltaActor('organizacion')` | Monta `app-actor-panel-alta` en el shell con `naturalezaInicial='organizacion'` |
| `+ Nuevo` → **Institución** | `abrirAltaActor('institucion')` | Monta `app-actor-panel-alta` en el shell con `tipoInicial=TIPO_ACTOR_PUBLICO` |
| `+ Nuevo` → **Lista de asistencia** | `abrirImportacion('asistencia')` | Abre `app-importar-panel` (shell) |
| `+ Nuevo` → **Clima social** | `abrirRegistro('clima')` | Navega a `/clima-social` **sin** `?crear=1` → **no abre** `app-clima-social-crear` (inconsistencia) |
| `+ Nuevo` → **Boletín** | botón deshabilitado | — |
| Menú **Importar** | `abrirImportacion(tipo)` | Abre `app-importar-panel` (shell) |

### 4.2 Puntos de entrada por página

| Disparador | Ubicación | Qué abre |
|---|---|---|
| `Registrar compromiso` | `compromisos.page.html` → `abrirAlta()` | `app-compromiso-panel` (modo alta) |
| `Registrar documento` | `documentos.page.html` → `abrirAlta()` | `app-documento-panel` (alta) |
| `Registrar sugerencia` | `gobierno-sugerencias.page.html` → `abrirAlta()` | `app-sugerencia-form` (alta) |
| `Nuevo clima social` | `clima-social.page.ts` → `abrirCrear()` | `app-clima-social-crear` |
| `Nueva acción sensible` | `acciones-sensibles.page.ts` → `altaAbierta.set(true)` | `app-alta-seguimiento` (`clase="accion_sensible"`) |
| `Nuevo compromiso multisectorial` | `multisectoriales.page.ts` → `altaAbierta.set(true)` | `app-alta-seguimiento` (`clase="multisectorial"`) |
| `Abrir reunión` | `reuniones.page.html` → `abrirModalReunion()` | `app-reunion-modal` (sin reunión → crea) |
| `Abrir reunión` | `mesas.page.html` → `abrirReunion()` | `app-reunion-modal` (con `casoInicial`) |
| `Tomar foto de la lista de asistencia` | `resultados.page.ts` → `abrirLista()` | `app-lista-asistencia` (resultados) |
| `Vincular actor` | `caso-detalle.page.html` → `abrirVincularActor()` | `app-vincular-actor` |
| `Registrar hecho` | `caso-detalle.page.html` → `registrarHecho()` | `app-evento-panel` (alta) |
| `Registrar demanda` | `caso-detalle.page.html` → `altaDemanda()` | `app-demanda-panel` (alta) |
| `Registrar compromiso` | `caso-detalle.page.html` → `abrirAltaCompromiso()` | `app-compromiso-panel` (con `casoInicial`) |
| `Nuevo actor` (dentro del panel) | `compromiso-panel.component.html` → `abrirNuevoActor()` | `app-actor-panel-alta` (`compacto`) |
| `Nuevo actor` (lista de asistencia de reunión) | `reunion-modal.component.html` → `abrirAltaActor()` | `app-actor-panel-alta` |
| `Nuevo actor` (vínculo de actores) | `vinculo-actores.component.ts` → `abrirAltaActor()` | `app-actor-panel-alta` (`compacto`) |
| `Alta rápida de actor` | `vincular-actor.component.html` → `abrirAltaRapida()` | **Formulario inline propio** (no `app-actor-panel-alta`) |
| `Nuevo actor` (fila de lista de asistencia) | `resultados/lista-asistencia.component.ts` → `abrirAlta(id)` | **Formulario inline propio** (no `app-actor-panel-alta`) |
| `＋ Añadir nueva organización` | `actor-panel.component.html` → `irNuevaOrganizacion()` | Navega a `/directorio/organizaciones?alta=organizacion` → `app-actor-panel-alta` |
| `Crear nuevo Clima Social` (desde compromiso) | `compromiso-panel.component.ts` → `crearClimaSocial()` | Navega a `/clima-social?crear=1` → `app-clima-social-crear` |
| `Nuevo` en `administracion` | `configuracion-panel`, `lista-blanca-panel`, `usuarios-panel` | Formularios inline dentro de cada panel |

### 4.3 Formularios dirigidos por query-param

| Query param | Página que lo atiende | Acción |
|---|---|---|
| `?registrar=caso` | `casos.page.ts` | Abre `app-caso-panel` |
| `?registrar=alerta` | `alertas.page.ts` | Abre `app-alerta-panel` (alta) |
| `?registrar=compromiso` | `compromisos.page.ts` | Abre `app-compromiso-panel` (alta) |
| `?registrar=demanda` | `caso-detalle.page.ts` | Abre `app-demanda-panel` |
| `?registrar=documento` | `documentos.page.ts` | Abre `app-documento-panel` (alta) — **sin llamador en el shell** (solo la página) |
| `?alta=organizacion\|institucion` | `organizaciones.page.ts` | Abre `app-actor-panel-alta` |
| `?crear=1` | `clima-social.page.ts` | Abre `app-clima-social-crear` |
| `?abrir=<id/código>` | `alertas`, `compromisos`, `documentos`, `actores` | Abre el registro existente (no es alta) |

---

## 5. Herencia de contexto

| Flujo | Hereda contexto | Evidencia |
|---|---|---|
| Alta de actor desde shell | No (sin región/caso) | `shell.component.html` monta `app-actor-panel-alta` sin `regionCaso` |
| Alta de actor desde `actores.page` | Región del filtro (`[regionCaso]="filtros().region"`) | `actores.page.html` |
| Alta de actor desde `organizaciones.page` | Región del filtro + `tipoInicial` | `organizaciones.page.html` |
| Alta de actor desde `compromiso-panel` | Región del espacio/caso (`formularioEspacio().region \|\| casoElegido()?.region`) | `compromiso-panel.component.html` |
| Alta de actor desde `reunion-modal` | Región visible (`regionVisible()`) | `reunion-modal.component.html` |
| Alta de actor desde `vinculo-actores` | `regionCaso` | `vinculo-actores.component.ts` |
| **Alta rápida de actor en `vincular-actor`** | Región del caso (solo lectura) | `vincular-actor.component.html` — pero **no** hereda organización/caso al canónico |
| Alta de compromiso desde `caso-detalle` | `casoInicial` (caso completo) | `caso-detalle.page.html` |
| Alta de compromiso desde `compromisos.page` | Sin caso | `compromisos.page.html` |
| Alta de demanda desde shell | Caso actual (`codigoCasoActual()`) | `shell.component.ts` |
| Alta de demanda desde `caso-detalle` | `codigoCaso` | `caso-detalle.page.html` |
| Alta de alerta desde shell | Sin caso inicial | `alertas.page.html` |
| Alta de reunión desde `mesas` | `casoInicial` (caso espejo de la mesa) | `mesas.page.html` |
| Alta de reunión desde `reuniones` | Sin caso | `reuniones.page.html` |
| Alta de clima social desde shell | **No abre el modal** (navega sin `?crear=1`) | `shell.component.ts` |
| Alta de clima social desde compromiso | Abre con `?crear=1` | `compromiso-panel.component.ts` |
| Alta de actor desde `actor-panel` (nueva organización) | Navega a `organizaciones?alta=organizacion` — **pierde** el actor en edición | `actor-panel.component.ts` |

**Hallazgo**: la herencia de contexto es heterogénea. El canónico `app-actor-panel-alta` acepta `regionCaso`, `tipoInicial`, `nivelGobiernoInicial`, pero los formularios inline duplicados (`vincular-actor`, `lista-asistencia`) heredan solo parte (región) o nada, y no pasan por el canónico.

---

## 6. Hallazgos de patrón

### 6.1 Dónde existe el patrón de modal canónico

- **Actor**: `app-actor-panel-alta` es el canónico y está bien reutilizado en 6 contenedores (shell, actores, organizaciones, compromiso-panel, reunion-modal, vinculo-actores), con variante `compacto`.
- **Caso**: `app-caso-panel` único, abierto por `?registrar=caso`.
- **Alerta**: `app-alerta-panel` único para alta/edición/consulta (reutilizado en `caso-detalle` en solo lectura).
- **Compromiso**: `app-compromiso-panel` único para alta/edición/consulta, reutilizado en `compromisos` y `caso-detalle`.
- **Documento**: `app-documento-panel` único para alta/edición.
- **Reunión**: `app-reunion-modal` único, reutilizado en `reuniones` y `mesas`.
- **Sugerencia**: `app-sugerencia-form` único.
- **Clima social**: `app-clima-social-crear` único.
- **Anulación/restauración**: `app-anular-panel` (shared/ui) reutilizado en 8 sitios.
- **Adjuntos**: `app-adjuntos-panel` (shared/ui) reutilizado en 4 sitios.
- **Mensaje**: `app-mensaje-panel` (shared/ui) reutilizado en 4 sitios.

### 6.2 Dónde está duplicado

1. **Alta de actor** — dos formularios inline que no usan `app-actor-panel-alta`:
   - `features/casos/vincular-actor.component.ts` → “Alta rápida de actor” (nombre, naturaleza, organización, tipología; `porCompletar: true`; `POST /v1/actors`).
   - `features/resultados/lista-asistencia.component.ts` → alta mínima por fila (nombre + naturaleza; `POST /v1/actors`).
   - Consecuencia: campos, validación y aviso de duplicados distintos; el actor creado queda “Por completar” y no pasa por el flujo canónico.
2. **Alta de compromiso** — `app-compromiso-panel` (modo alta) vs `app-alta-seguimiento` (acción sensible / multisectorial), ambos contra `POST /v1/commitments` con campos y UX distintos.
3. **Alta de documento** — `app-documento-panel` vs `app-clima-social-crear` vs carga inline de resultados; tres formularios que crean documentos.
4. **Vinculación de demanda sin caso** — modal inline en `demandas-sin-caso.page.ts` vs `app-demanda-panel`.
5. **Edición de ficha de caso** — recuadros inline por campo (`abrirEdicion`) y de posición (`abrirEdicionPosicion`) en `caso-detalle.page.ts`; patrón distinto al de paneles modales.

### 6.3 Dónde falta el modal canónico

- **Mesa**: no hay alta/edición; solo `app-mesa-panel` de consulta.
- **Local**: no hay alta/edición; solo ficha + modal de mensaje.
- **Autoridad**: no hay alta; solo edición vía `app-actor-panel`.
- **Institución**: solo lectura.
- **Producto/resultado**: no hay alta como modal; carga inline en `resultados.page.ts`.
- **Hito / mediación / sensemaking / vínculos / escalamiento / sesión / percepción / devolución / vínculo actores**: cada uno tiene su formulario inline dentro de un panel; no existe un patrón común de “modal de alta” para estas subentidades.
- **Actor en `actores.page`**: `abrirAlta()` existe pero no está conectado a ningún botón; el alta solo entra por el shell (o por `?alta=` en organizaciones).

### 6.4 Inconsistencias de UX / contrato

- **Shell “Clima social”** navega a `/clima-social` sin `?crear=1`, por lo que no abre el modal (a diferencia de caso/alerta/compromiso que sí abren su panel).
- **`?registrar=documento`** está soportado por `documentos.page.ts` pero el shell no ofrece “Documento” en `+ Nuevo`; no hay llamador que lo use.
- **`app-actor-panel-alta`** tiene dos modos (`compacto` y completo) con campos distintos; los duplicados inline replican solo el modo mínimo.
- **`app-actor-panel`** al pulsar “Añadir nueva organización” navega fuera y pierde el contexto del actor en edición.
- **Paneles de seguimiento** usan `template:` inline (no `templateUrl`), a diferencia de la mayoría de paneles de entidades principales; esto dificulta su reutilización como base canónica.
- **`app-anular-panel`** es el mejor ejemplo de primitiva compartida; `app-adjuntos-panel` y `app-mensaje-panel` también. No existe una primitiva compartida de “modal de alta” (scrim + drawer + cabecera + pie + `salirModal` + `esDialogoSuperior`) que unifique a los paneles.

---

## 7. Primitivas UI compartidas (`shared/ui`)

| Componente | Selector | Rol | Usos (aprox.) |
|---|---|---|---|
| `anular-panel.component.ts` | `app-anular-panel` | Anular/restaurar con motivo | 8 |
| `adjuntos-panel.component.ts` | `app-adjuntos-panel` | Adjuntos por entidad | 4 |
| `mensaje-panel.component.ts` | `app-mensaje-panel` | Compositor de mensajes (WhatsApp/correo/institucional) | 4 |
| `tabla.component.ts` | `app-tabla` | Tabla con celdas proyectadas | 21 |
| `barra-seleccion.component.ts` | `app-barra-seleccion` | Barra de selección/exportación/anulación | 11 |
| `boton-accion.component.ts` | `app-boton-accion` | Botón de acción con icono | 13 |
| `exportar-menu.component.ts` | `app-exportar-menu` | Menú de exportación | 6 |
| `territorio-buscador.component.ts` | `app-territorio-buscador` | Buscador de territorio INEI | 8 |
| `rueda-selector.component.ts` | `app-rueda-selector` | Selector tipo rueda (fecha/hora) | 2 |
| `glosario.component.ts` | `app-glosario` | Glosario de términos | 6 |
| `ayuda-columna.component.ts` | `app-ayuda-columna` | Ayuda de columna | 1 |
| `paginacion.component.ts` | `app-paginacion` | Paginación | 25 |
| `rango-fechas.component.ts` | `app-rango-fechas` | Rango de fechas | 2 |
| `modal-salida.ts` | (helper) | `salirModal`, `esDialogoSuperior` (animación de salida y pila de diálogos) | transversal |
| `avisos.component.ts` / `avisos.service.ts` | `app-avisos` | Avisos globales | transversal |
| `icono.component.ts` | `app-icono` | Iconografía | transversal |
| `foto-ficha.component.ts`, `galeria-fotos.component.ts`, `mapa-local.component.ts` | — | Foto, galería, mapa | — |

**Base candidata para un modal canónico**: `modal-salida.ts` (salida animada + pila) + el patrón `drawer-scrim`/`drawer` + `anular-panel` como referencia de contrato (`input` de estado, `output` de intención, sin HTTP). Falta extraer un `app-modal-panel`/`app-drawer-panel` común (scrim, cabecera, cuerpo, pie, foco atrapado, Escape, `salirModal`) que hoy está copiado en cada panel.

---

## 8. Preguntas abiertas

1. ¿El alta de actor debe ser siempre `app-actor-panel-alta` (incluido `compacto`) y eliminar los formularios inline de `vincular-actor` y `lista-asistencia`, o estos necesitan un modo aún más reducido que convenga formalizar como `compacto`?
2. ¿`app-alta-seguimiento` debe converger en `app-compromiso-panel` (un solo formulario de compromiso con clase) o son flujos deliberadamente distintos?
3. ¿El shell debe ofrecer “Documento” en `+ Nuevo` (ya existe `?registrar=documento`) y “Clima social” con `?crear=1`?
4. ¿Se desea un modal canónico de alta para las subentidades de seguimiento (hito, mediación, sensemaking, vínculos, escalamiento, sesión, percepción, devolución) o se mantienen como formularios inline dentro de sus paneles?
5. ¿Mesa, Local, Autoridad e Institución requieren alta/edición en la UI o son de solo lectura por diseño?
6. ¿`abrirAlta()` en `actores.page.ts` es código muerto o falta cablear un botón de alta en la página?
7. ¿La edición inline de la ficha de caso (`abrirEdicion`) debe mantenerse como patrón distinto o unificarse con un panel de edición?
8. ¿Se quiere extraer una primitiva `shared/ui` de modal/drawer para eliminar la duplicación de scrim/cabecera/foco/Escape entre paneles?

> **Decisiones 2026-12-30 relacionadas:** D-04 (PII queda como deuda: no reactivar enmascarado/auditoría en modales), D-05 (un rol por sesión), D-12 (campo «Naturaleza» se deja de lado). El nuevo shell reemplaza al actual (sin feature flag).

---

## 9. Oportunidades derivadas

Mapeo de los hallazgos F2 de este documento a las oportunidades de `00_diagnostics.md` §8.

| Hallazgo (05) | Oportunidad (00 §8) |
|---|---|
| Alta inline de actor en `vincular-actor` | B-01 |
| Alta inline de actor en `lista-asistencia` | B-02 |
| `app-alta-seguimiento` duplica `app-compromiso-panel` | B-03 |
| `clima-social-crear` / inline resultados duplican `app-documento-panel` | B-04 |
| `demandas-sin-caso` inline duplica `app-demanda-panel` | B-05 |
| Edición inline de caso | B-06 |
| Sin modal canónico: Mesa, Local, Autoridad, Institución, Producto | B-07…B-11 |
| Subentidades de seguimiento con inline | B-12, B-30 |
| `abrirAlta()` sin cablear | B-13 |
| Falta primitiva común de modal/drawer | B-14 |
| Herencia de contexto heterogénea | B-15, B-16 |
| `app-exportar-menu` vs `exportar-alertas-menu` | B-17 |
| `app-tabla` vs `<table>` | B-18 |
| `app-anular-panel` parcial | B-19 |
| `app-adjuntos-panel` parcial | B-20 |
| `app-mensaje-panel` parcial | B-21 |
| `app-territorio-buscador` parcial | B-22 |
| `app-glosario` parcial | B-23 |
| `app-rango-fechas` parcial | B-24 |
| `app-ayuda-columna` parcial | B-25 |
| `app-barra-seleccion` parcial | B-26 |
| `app-paginacion` parcial | B-27 |
| `app-avisos`/`app-icono` | B-28 |
| `app-ia-documento`/`app-matriz-equipo` sin cablear | B-29 |
