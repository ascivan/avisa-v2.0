# 03 — Patrones de visualización/UX y diseño: deducción, extrapolación y comparación

> **Nota (2026-12-30):** este documento tomó los ejemplos del usuario como alcance literal. La búsqueda de los patrones subyacentes en toda la app (base viva + SPA) está en `07_patterns_synthesis.md`, que corrige y amplía este análisis.

**Fecha:** 2026-12-30
**Rol:** análisis de diseño (visual/UX). No es un plan de implementación.
**Insumos:** requisitos nuevos del usuario (home de botones grandes + shell Entrada/Repositorios/Análisis/Productos + asignación polimórfica de Compromisos + modal canónico), `docs/refactor/00_diagnostics.md`, `01_db_diff.md`, `02_ui_diff.md`, y el código actual (`angular/src/app/layouts/shell`, `app.routes.ts`, features).

---

## 1. Método

1. **Deducción:** extraer los patrones de interacción y de arquitectura de información implícitos en los requisitos nuevos.
2. **Extrapolación:** contrastarlos con el diseño actual (shell, rutas, modales, relaciones de datos) para ver qué patrones ya existen, cuáles están a medias y cuáles son nuevos.
3. **Comparación de tres estados:** ERS/v10 original → AVISA actual → AVISA futuro.

---

## 2. Patrones deducidos de los requisitos nuevos

### P-01 · Launcher de botones grandes (home = primera vista)
La primera vista tras el login no es un listado ni un mapa, sino un **hub de botones grandes**. Patrón: *launcher / hub-and-spoke*. Cada botón es una entrada de alto nivel que lleva a un modo de trabajo. Implica:
- Home como **ruta raíz** (hoy la raíz redirige a `/mapa`).
- Botones con **jerarquía visual fuerte** (icono + etiqueta + descripción breve), no una barra lateral densa.
- El home es **el mismo lenguaje** que el shell: los botones principales del shell se comportan igual que los del home.

### P-02 · Shell como selector de modo consistente
«Todos los botones principales del shell deben funcionar igual». Patrón: **navegación por modos homogénea**. Cada botón principal (Entrada, Repositorios, Análisis, Productos) abre una **vista de aterrizaje** con el mismo comportamiento: cabecera de modo + sub-opciones en el mismo formato (botones grandes o tarjetas), no una mezcla de enlaces directos, desplegables y paneles. La consistencia es el requisito, no el estilo de cada sección.

### P-03 · Taxonomía de cuatro modos
El shell se organiza en cuatro modos, cada uno con una intención distinta:

| Modo | Intención | Verbo del usuario |
|---|---|---|
| **Entrada** | Ingresar/registrar información del día | «Registrar / procesar» |
| **Repositorios** | Consultar y mantener entidades canónicas | «Buscar / abrir» |
| **Análisis** | Leer, comparar y decidir | «Analizar / monitorear» |
| **Productos** | Consumir salidas y alertas | «Revisar / difundir» |

Patrón: **separación por intención**, no por tipo de dato. Un mismo objeto (p. ej. un caso) puede aparecer en Repositorios (como registro) y en Análisis (como vista analítica), sin duplicar la entidad.

### P-04 · «Entrada» como pipeline de ingesta con tres subflujos
Entrada se subdivide en tres flujos de trabajo, cada uno con sus tipos:

1. **Reuniones** → subdividida por **tipos de reunión** (como hoy).
2. **Procesar documentos** → subdividida por **tipos de documento** (Normativas, listas de asistencia, etc.).
3. **Seguimiento de Acuerdos** → subdividida en:
   - **Seguimiento de Acciones** (título: «Acciones sensibles de seguimiento»),
   - **Compromisos PRODUCE**,
   - **Seguimiento Multisectorial**.

Patrón: **flujo de entrada con sub-tipos como pestañas/filtros** dentro de una misma vista (no como rutas inconexas). El sub-tipo es un eje de filtrado/segmentación, no una pantalla distinta con su propio diseño.

### P-05 · Sub-tipos como pestañas/filtros (type-driven sub-views)
Los «tipos» (de reunión, de documento, de seguimiento) se expresan como **selector de tipo** en la cabecera de la vista, con el mismo componente en los tres subflujos. Patrón: *segmented control / tabs* + tabla/lista filtrada. Esto unifica la experiencia y evita repetir pantallas casi idénticas.

### P-06 · «Repositorios» como almacenes canónicos
Repositorios agrupa las **entidades persistentes** que se consultan y mantienen: **Casos**, **Reuniones**, y las demás que correspondan (ver §5). Patrón: *entity repository* — listado + ficha + acciones CRUD, con el mismo patrón de listado/ficha que el resto. Es el lugar del «expediente», no del flujo del día.

### P-07 · «Análisis» como capa analítica
Análisis agrupa las vistas de lectura y decisión:
- **Gestión territorial** (hoy `/mapa`),
- **Dashboard** (hoy `/dashboard`),
- **Casos** dividido en **tres vistas**, siendo la primera **«Análisis de casos» solo para casos prioritarios** (las otras dos quedan por definir; ver §7).

Patrón: **vistas analíticas derivadas**, no CRUD. La misma entidad «caso» se proyecta en modos de lectura distintos (prioritarios, etc.) sin duplicar datos.

### P-08 · «Productos» como salidas
Productos agrupa lo que el sistema **produce/emite**: **Clima Social**, **Alertas tempranas** (y lo que se decida asimilar). Patrón: *outputs* — vistas de consumo, difusión y seguimiento de productos, separadas de la ingesta (Entrada) y del repositorio (Repositorios).

### P-09 · Modal canónico único por entidad
El requisito «cuando se intenta crear un actor debe abrirse el modal de crear actor ya existente, no uno nuevo» define un patrón: **un único componente canónico de alta/edición por entidad**, reutilizado desde cualquier punto de invocación (shell, caso, reunión, compromiso, seguimiento). Patrón: *single canonical form/modal*.
- Un solo `ActorPanelAlta` (o equivalente) para crear actor, con variantes por **contexto** (herencia de región/organización), no copias.
- El mismo principio aplica a organización, caso, reunión, compromiso, documento, etc.
- El contexto se pasa como **entrada** (props/estado), no se reimplementa el formulario.

### P-10 · Asignación polimórfica de Compromisos
«Compromisos pueden asignarse a casos, pero también a reuniones, pero también a reuniones vinculadas o no a casos». Patrón: **relación polimórfica / asignación múltiple**, no un padre fijo.
- El compromiso tiene un **destino** que puede ser: un caso, una reunión, o una reunión que a su vez puede estar (o no) vinculada a un caso.
- La UI debe expresarlo como **selector de destino** (tipo + entidad) con herencia de contexto, no como un campo `caso_id` obligatorio.
- La ficha del compromiso debe mostrar la **cadena de pertenencia** (compromiso → reunión → caso, cuando exista) y permitir navegar a cada eslabón.
- En datos: hoy `core.compromisos` tiene `caso_id` (nullable) y `mesa_id` (nullable), pero **no** `reunion_id`; `core.reuniones_dialogo.caso_id` es nullable (migración 42). El modelo actual no refleja la relación compromiso↔reunión.

### P-11 · Herencia de contexto al crear desde un contexto
Cuando se crea una entidad desde un contexto (un caso, una reunión, un compromiso), el modal canónico **hereda** los valores del contexto (región, organización, caso, reunión) y los muestra precargados y editables. Patrón: *context inheritance* — ya existe parcialmente (herencia de región del caso en alertas/actores), pero debe ser el comportamiento por defecto del modal canónico.

### P-12 · Divulgación progresiva y consistencia de acciones
Los sub-tipos, filtros y acciones secundarias se revelan progresivamente (pestañas, paneles, acordeones), manteniendo **un mismo patrón de acción** en todas las vistas (crear, editar, consultar, anular, exportar). Patrón ya presente en el diseño actual (paneles laterales, `app-*` components), que el rediseño debe conservar y homogeneizar.

---

## 3. Extrapolación desde el diseño actual

### 3.1 Shell actual
- **7 grupos** en `ENLACES_NAV` (`shell.component.ts:59-249`): `PANORAMA TERRITORIAL`, `PREVENCIÓN`, `INTERVENCIÓN`, `SEGUIMIENTO`, `GESTIÓN DE IYC`, `MI ESPACIO`, `ADMINISTRACIÓN`.
- **29 entradas** (28 visibles; `/reportes` oculta). Es una **lista plana agrupada por tema**, no por intención.
- La raíz redirige a `/mapa` (`app.routes.ts:41`); no hay home/launcher.
- El shell tiene: marca (link a `/mapa`), selector de **Ámbito** (sectorista), búsqueda (`Ctrl+K`), botón **«+ Nuevo»** (menú desplegable), notificaciones, perfil, y un panel de alta de actor (`app-actor-panel-alta` montado en el shell, `shell.component.html:366-370`).

### 3.2 Ausencia de home/launcher
No existe una vista de botones grandes. El «inicio» es el mapa. El patrón P-01 es **nuevo**.

### 3.3 Patrón actual de «+ Nuevo»
`abrirRegistro()` (`shell.component.ts:873-900`) navega a la ruta con `queryParams: { registrar: 'caso'|'alerta'|'compromiso'|'clima' }`; `abrirAltaActor()` abre `app-actor-panel-alta` en el shell. Es decir, hay **dos mecanismos** de alta (navegación con query param vs. panel montado en shell) y **no** un modal canónico único. Esto es exactamente la fricción que el requisito P-09 quiere resolver.

### 3.4 Proliferación de modales/paneles (evidencia)
Componentes de panel/modal existentes (no exhaustivo):
- Actores: `actor-panel.component.ts`, `actor-panel-alta.component.ts`, `actor-panel-fusion.component.ts`, `vincular-actor.component.ts` (con alta embebida).
- Casos: `caso-panel.component.ts`, `demanda-panel.component.ts`, `evento-panel.component.ts`.
- Compromisos/seguimiento: `compromiso-panel.component.ts`, `hitos-panel.component.ts`, `mediacion-panel.component.ts`, `sensemaking-panel.component.ts`, `vinculos-panel.component.ts`, `vinculo-actores.component.ts`, `escalamiento-modal.component.ts`.
- Otros: `alerta-panel`, `reunion-modal`, `mesa-panel`, `producto-panel`, `documento-panel`, `importar-panel`, `adjuntos-panel`, `anular-panel`, `mensaje-panel`, `extraccion-config-modal`, `extraccion-importar-modal`.
- `app-actor-panel-alta` se **instancia embebido** en al menos 6 lugares: shell, `actores.page`, `organizaciones.page`, `compromiso-panel`, `reunion-modal`, `vinculo-actores`. Es el germen del patrón canónico, pero convive con `vincular-actor` y `actor-panel` (alta/edición/consulta) sin una única puerta.

### 3.5 Modelo actual de relaciones (lo que el diseño debe reflejar)
- `core.compromisos`: `caso_id` **nullable** (migración 114), `mesa_id` **nullable**, `clase` (`compromiso`, `accion_sensible`, `multisectorial`), `estado_seguimiento_id` (5 estados de seguimiento). **No hay `reunion_id`.**
- `core.reuniones_dialogo`: `caso_id` **nullable** (migración 42, «reuniones sin caso»).
- `core.mesas_dialogo`: espacio de diálogo; `core.mesa_ficha.mesa_id` 1:1; `core.crear_caso_de_mesa`.
- Conclusión: la relación **compromiso ↔ reunión** (y reunión ↔ caso opcional) **no está modelada**; el diseño futuro (P-10) exige un vínculo polimórfico o una tabla puente.

### 3.6 Patrones visuales existentes que se conservan
- Tema/densidad (`core/tema/tema.service.ts`, `data-theme`/`data-density`).
- Paneles laterales (`app-*panel`) y modales (`app-*modal`) como patrón de edición.
- Componentes compartidos (`shared/ui/tabla`, `exportar-menu`, `barra-seleccion`, `rango-fechas`, `adjuntos-panel`, `anular-panel`).
- Vocabulario y estados (`sin dato`, «Priorizado», latente/manifiesto, GORE).
- Ayudas contextuales (`core/ayudas/ayudas.service.ts`).
- Selector de ámbito y búsqueda transversal en cabecera.

---

## 4. Comparación de tres estados

| Dimensión | ERS/v10 original | AVISA actual | AVISA futuro (este análisis) |
|---|---|---|---|
| **Punto de entrada** | Pantallas priorizadas (§7.1) y tableros (§7.2); inicio según rol (PAN-02) | Raíz → `/mapa`; sin home | **Home de botones grandes** (launcher) como primera vista |
| **Navegación** | Menú y accesos según rol; modo dual trabajo/ejecutivo (§7.6) | 7 grupos temáticos, 29 enlaces, lista plana | **4 modos por intención**: Entrada / Repositorios / Análisis / Productos; botones homogéneos |
| **Organización de la información** | Por módulos RF (Actores, Alertas, Casos, Compromisos) | Por tema (Panorama, Prevención, Intervención, Seguimiento, IYC, Mi espacio, Admin) | Por **intención de uso** (ingresar, consultar, analizar, consumir) |
| **Ingesta** | Reuniones, documentos, compromisos como módulos separados | `/reuniones`, `/documentos`, `/compromisos`, `/acciones-sensibles`, `/compromisos-multisectoriales`, `/compromisos/validacion` dispersos | **Entrada** con 3 subflujos y sub-tipos como pestañas/filtros |
| **Repositorio de entidades** | Casos, actores, organizaciones, reuniones | `/casos`, `/directorio/*`, `/reuniones`, `/mesas`, `/documentos` | **Repositorios** (Casos, Reuniones, …) como almacenes canónicos |
| **Análisis** | Tableros Power BI + vistas analíticas | `/mapa`, `/dashboard`, `/casos`, `/direccion`, `/resumen`, `/matriz-conflictividad`, `/clima-social` | **Análisis** (Gestión territorial, Dashboard, Casos en 3 vistas, con «Análisis de casos» solo prioritarios) |
| **Productos** | Alertas tempranas, clima social, reportes | `/alertas`, `/clima-social`, `/reportes`, `/resultados` | **Productos** (Clima Social, Alertas tempranas, …) |
| **Alta/edición** | Formularios por entidad | Múltiples paneles/modales; `+ Nuevo` con query param; alta de actor embebida en 6 sitios | **Modal canónico único por entidad**, reutilizado con herencia de contexto |
| **Relación Compromiso** | Compromiso ligado a caso/espacio de diálogo (v10 §20.10) | `caso_id` nullable + `mesa_id` nullable; sin `reunion_id` | **Asignación polimórfica**: caso, reunión, o reunión (vinculada o no a caso) |
| **Reunión** | Reunión ligada a caso | `caso_id` nullable (reuniones sin caso) | Reunión como entidad de primera clase, con o sin caso, asignable a compromisos |
| **Roles/visibilidad** | Rol único por sesión; PII enmascarada por rol; clasificación 1–3 | Unión de roles; `puedeVerPii = true`; clasificación 1–3 | Debe conservar el modelo de roles/clasificación; el rediseño no lo relaja |
| **Diseño visual** | Sistema de diseño unificado, modo dual, vocabulario único | Tema/densidad, paneles, componentes compartidos; modo dual ausente | Conservar tokens/componentes; añadir launcher y navegación por modos |

---

## 5. Organización propuesta de todo el inventario actual en el nuevo shell

> El usuario pidió «organizar todo lo que no mencioné en las subsecciones del shell». Esta es una **propuesta de ubicación** (no una decisión cerrada). Cada fila indica el destino natural y, cuando hay duda, se marca.

### 5.1 Entrada
| Subflujo | Sub-tipo / vista | Origen actual |
|---|---|---|
| **Reuniones** | Tipos de reunión (como hoy) | `/reuniones`, `reunion-modal` |
| **Procesar documentos** | Normativas, listas de asistencia, otros tipos | `/documentos`, `/extraccion`, `/importacion` |
| **Seguimiento de Acuerdos** → Seguimiento de Acciones | «Acciones sensibles de seguimiento» | `/acciones-sensibles` |
| **Seguimiento de Acuerdos** → Compromisos PRODUCE | Compromisos | `/compromisos`, `/compromisos/validacion` |
| **Seguimiento de Acuerdos** → Seguimiento Multisectorial | Multisectorial | `/compromisos-multisectoriales` |

### 5.2 Repositorios
| Entidad | Origen actual |
|---|---|
| **Casos** | `/casos`, `/casos/:codigo`, `/casos/sin-caso` |
| **Reuniones** | `/reuniones` (repositorio, distinto del flujo de Entrada) |
| **Actores / Organizaciones / Instituciones / Autoridades** | `/directorio/*` |
| **Locales** | `/directorio/locales` |
| **Mesas / Espacios de diálogo** | `/mesas` |
| **Documentos** | `/documentos` |
| **Productos del diálogo** | `/resultados` |
| **Matriz de conflictividad** | `/matriz-conflictividad` |
| **Anexos / Plantillas** | `/anexos`, `/exportaciones` |

### 5.3 Análisis
| Vista | Origen actual |
|---|---|
| **Gestión territorial** | `/mapa` |
| **Dashboard** | `/dashboard` |
| **Casos → Análisis de casos (solo prioritarios)** | `/casos` (filtro priorizado) |
| **Casos → (2 vistas por definir)** | — (ver §7) |
| **Resumen de Dirección** | `/direccion` |
| **Resumen operativo** | `/resumen` |
| **Bandeja RED-RADAR** | `/red-radar` |
| **Clima social (analítico)** | `/clima-social` (si se separa de Productos) |

### 5.4 Productos
| Producto | Origen actual |
|---|---|
| **Clima Social** | `/clima-social` |
| **Alertas tempranas** | `/alertas` |
| **Reportes** | `/reportes` |
| **Exportaciones / Anexos** | `/exportaciones`, `/anexos` (si se consideran salidas) |

### 5.5 Transversales (fuera de los 4 modos)
| Ámbito | Origen actual |
|---|---|
| **Mi espacio** | `/bandeja`, `/resumen`, `/archivo`, `/notificaciones` |
| **Búsqueda** | `/busqueda` (cabecera, `Ctrl+K`) |
| **Ayuda / Preferencias** | `/ayuda`, `/preferencias` |
| **Administración** | `/administracion`, `/administracion/etl` |
| **Gobierno / sugerencias** | `/gobierno-sugerencias` |
| **Archivo / papelera** | `/archivo` |

> Nota: la asignación de **Actores/Organizaciones** a Repositorios, **Documentos** a Repositorios vs. Entrada, y **Clima Social** a Productos vs. Análisis son decisiones abiertas (ver §7).

---

## 6. Brechas de patrón (qué separa el diseño actual del futuro)

| Patrón | Estado actual | Brecha |
|---|---|---|
| P-01 Launcher | No existe | Crear home de botones grandes como raíz |
| P-02 Shell homogéneo | 7 grupos, lista plana | Reagrupar en 4 modos y homogeneizar el comportamiento de los botones |
| P-03 Taxonomía por intención | Agrupación por tema | Reclasificar las 29 entradas |
| P-04 Entrada con 3 subflujos | Rutas dispersas | Unificar en una vista de Entrada con sub-tipos |
| P-05 Sub-tipos como pestañas | No uniforme | Componente de selector de tipo reutilizable |
| P-06 Repositorios | Disperso en `/casos`, `/directorio`, `/reuniones` | Agrupar y unificar listado/ficha |
| P-07 Análisis (Casos en 3 vistas) | `/casos` único | Definir las 3 vistas; «Análisis de casos» solo prioritarios |
| P-08 Productos | `/alertas`, `/clima-social` | Agrupar como salidas |
| P-09 Modal canónico | Múltiples paneles; alta de actor embebida en 6 sitios | Unificar en un componente canónico por entidad |
| P-10 Compromiso polimórfico | `caso_id`/`mesa_id` nullable; sin `reunion_id` | Modelar y mostrar destino caso/reunión/reunión-caso |
| P-11 Herencia de contexto | Parcial (región del caso) | Generalizar en el modal canónico |

---

## 7. Preguntas abiertas / ambigüedades

1. **Las tres vistas de «Casos» en Análisis:** el requisito menciona «Análisis de casos (solo prioritarios)» y deja las otras dos sin nombrar. ¿Cuáles son? (candidatas: «Todos los casos», «Casos sin caso / demandas sin caso», «Seguimiento»).
2. **Ubicación de Actores/Organizaciones/Instituciones/Autoridades:** ¿Repositorios o un modo propio de directorio?
3. **Documentos:** ¿Entrada (procesar) y Repositorios (consultar) a la vez, o solo uno?
4. **Clima Social:** ¿Producto o Análisis?
5. **Matriz de conflictividad / Anexos / Exportaciones:** ¿Repositorios, Productos o Análisis?
6. **Mesas / Espacios de diálogo:** ¿Repositorios o parte de Casos?
7. **Relación Compromiso ↔ Reunión:** ¿tabla puente (`compromiso_reunion`) o vínculo polimórfico (`compromiso_vinculos`)? ¿La reunión puede estar sin caso y aun así recibir compromisos? (el requisito dice que sí).
8. **Reunión ↔ Caso:** ya es nullable (migración 42); confirmar que el diseño futuro lo mantiene y lo expone en la UI.
9. **Modo dual (trabajo/ejecutivo):** ¿se mantiene como capa del shell o se sustituye por la taxonomía de 4 modos?
10. **Home por rol:** ¿el launcher muestra los mismos botones para todos los roles o se filtra por capacidades (como hoy `ENLACES_NAV` con `soloSiEsAdmin`, `soloSiPuedeEditar`, etc.)?
11. **«Todos los botones principales del shell funcionan igual»:** ¿significa que cada modo abre una vista de aterrizaje con botones grandes, o que todos navegan directamente a su vista principal con el mismo patrón de cabecera?

---

## 8. Nota de método

- Análisis sobre el código actual (`angular/src/app/layouts/shell/shell.component.ts`, `app.routes.ts`, features y componentes de panel/modal) y sobre las migraciones que definen las relaciones (`114_compromisos_tres_clases.sql`, `42_reuniones_sin_caso.sql`, `81_mesas_como_casos_2026_11_27.sql`, `109_espacio_dialogo_registro.sql`).
- No se modificó código ni base de datos.
- Este documento complementa `00_diagnostics.md` (diagnóstico) y no reemplaza los informes `01_db_diff.md` / `02_ui_diff.md`.

---

## 9. Oportunidades derivadas

Este documento deduce los patrones F1/F2/F3; la lista completa de oportunidades está en `00_diagnostics.md` §8:

| Patrón | Oportunidades |
|---|---|
| F1 — asignación multi-padre / polimórfica | A-01…A-27, E-23…E-38 |
| F2 — modal canónico / formularios | B-01…B-30 |
| F3 — navegación / entrada homogénea | C-01…C-33 |
| Transversales (roles, PII, auditoría, UX) | D-01…D-40 |
| Pantallas y UX (de `02_ui_diff.md`) | F-01…F-27 |
| Datos / DB compatibles faltantes | E-01…E-38 |

> La lectura literal de los ejemplos en este documento queda superada por `07_patterns_synthesis.md`.
