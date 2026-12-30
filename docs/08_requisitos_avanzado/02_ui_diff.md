# 02 — Diferencias entre la UI actual (SPA Angular) y las especificaciones ERS v0.6 / v10

**Fecha del análisis:** 2026-12-30
**Alcance:** **solo análisis**. No se modificó código, rutas ni configuración.
**Objetivo:** extraer la UI vigente (orientada a frontend) y contrastarla con:

- `docs/01_requisitos/ERS_AVISA_PRODUCE_v0.6.md` — §3.4 casos de uso, §6 roles y permisos, §7 pantallas y tableros, §10 historias de usuario, §21 catálogo de vistas y tableros.
- `docs/02_arquitectura/AVISA_PRODUCE_v10.md` — §10 salida dual, §11 requisitos por rol / RBAC / perfiles A-B-C, §13.6.ter seguridad de nivel alto sobre datos personales, §16 guardrails.
- Apoyo: `docs/07_frontend/` (`frontend.md`, `mapa-sitio.md`, `COMPROMISOS_GAP_ANALISIS.md`, etc.).

> **Fuente de verdad:** cuando `docs/07_frontend/frontend.md` o `mapa-sitio.md` discrepan del código, manda el código. Este informe cita rutas y archivos verificados directamente.

---

## 1. Método y alcance

### 1.1 Qué se inspeccionó

| Capa | Archivos leídos |
| --- | --- |
| Rutas y arranque | `angular/src/app/app.routes.ts`, `app.config.ts`, `app.ts` |
| Shell y navegación | `layouts/shell/shell.component.ts` (const `ENLACES_NAV`, `enlacesVisibles`), `shell.component.html` |
| Acceso | `layouts/acceso/acceso.page.ts` / `.html` |
| Permisos | `core/permisos/capacidades.service.ts` |
| Sesión / auth | `core/auth/sesion.model.ts`, `sesion.store.ts`, `sesion.guard.ts`, `sesion.interceptor.ts` |
| Transversal | `core/feature-flags/feature-flags.service.ts`, `core/sector/sector-filtro.ts`, `core/sector/sector.service.ts`, `core/alcance/alcance.service.ts`, `core/http/descargas.ts`, `core/tema/tema.service.ts`, `core/ayudas/ayudas.service.ts` |
| Compartido | `shared/ui/*` (tabla, paginación, exportar-menu, glosario, rango-fechas, icono, etc.), `shared/formulario-*` |
| Features | `features/*` (30 carpetas): `administracion`, `alertas`, `anexos`, `archivo`, `ayuda`, `bandeja`, `busqueda`, `casos`, `clima-social`, `compromisos`, `dashboard`, `direccion`, `directorio`, `documentos`, `etl`, `exportaciones`, `extraccion`, `gobierno-sugerencias`, `importacion`, `mapa`, `matriz-conflictividad`, `mesas`, `notificaciones`, `preferencias`, `red-radar`, `reportes`, `resultados`, `resumen`, `reuniones`, `seguimiento` |
| API (solo superficie) | `app/api/v1/**/route.ts` (201 `route.ts`) para saber qué puede invocar la UI |
| Documentación de apoyo | `docs/07_frontend/frontend.md`, `mapa-sitio.md`, `COMPROMISOS_GAP_ANALISIS.md` |

### 1.2 Cómo se clasifica cada brecha

- **Faltante** — pantalla/vista requerida por ERS §7/§21 o v10 y ausente en la UI.
- **Extra** — pantalla de la UI que no está en ERS §7/§21 (legado, ampliación o adelanto).
- **Incompleta** — pantalla existente pero parcial o simulada respecto de la especificación.
- **Roles/permisos** — diferencias en el modelo de `CapacidadesService` vs ERS §6 / v10 §11.
- **Navegación** — menú, rutas ocultas, entradas fuera de alcance.
- **UX/transversal** — sistema de diseño, modo dual, PII, auditoría, ayuda, etc.

### 1.3 Nota de madurez

La SPA **no está en estado de mockup**: no quedan pantallas montadas con `<app-en-migracion>` (`shared/ui/en-migracion.component.ts` existe pero **no se usa en ningún feature**). La mayoría de las vistas son implementaciones reales contra `app/api/v1`. Las brechas dominantes son de **alcance** (vistas del ERS que no existen o están a medias) y de **gobierno de permisos/PII**, no de maquetación vacía.

---

## 2. Inventario de rutas y features

### 2.1 Rutas (`app.routes.ts`)

**Total: 42 rutas con componente** (39 hijas del shell + `/acceso` + 2 alias públicos), más 3 redirecciones (`'' → /mapa`, `/papelera → /archivo`, `/** → ''`).

| # | Ruta | Componente | Feature | Grupo de menú | Guard / condición | Real vs parcial |
| --- | --- | --- | --- | --- | --- | --- |
| — | `/acceso` | `AccesoPage` | `layouts/acceso` | fuera del shell | `visitanteGuard` | Real (DNI+clave) |
| — | `/formulario-compromisos/:token` | `FormularioPublicoPage` | `compromisos` | fuera del shell | token | Real |
| — | `/formulario-multisectorial/:token` | `FormularioPublicoPage` | `compromisos` | fuera del shell | token | Real (alias) |
| 1 | `/resumen` | `ResumenPage` | `resumen` | MI ESPACIO | sesión | Real |
| 2 | `/bandeja` | `BandejaPage` | `bandeja` | MI ESPACIO | sesión | Real (parcial) |
| 3 | `/busqueda` | `BusquedaPage` | `busqueda` | cabecera (lupa) | sesión | Real |
| 4 | `/notificaciones` | `NotificacionesPage` | `notificaciones` | cabecera (campana) | sesión | Real |
| 5 | `/casos` | `CasosPage` | `casos` | PREVENCIÓN | sesión | Real |
| 6 | `/casos/sin-caso` | `DemandasSinCasoPage` | `casos` | fuera del menú | sesión | Real |
| 7 | `/casos/:codigo` | `CasoDetallePage` | `casos` | fuera del menú | sesión | Real (parcial) |
| 8 | `/alertas` | `AlertasPage` | `alertas` | PREVENCIÓN | sesión | Real (parcial) |
| 9 | `/clima-social` | `ClimaSocialPage` | `clima-social` | PREVENCIÓN | sesión | Real (parcial) |
| 10 | `/reuniones` | `ReunionesPage` | `reuniones` | INTERVENCIÓN | sesión | Real en evolución |
| 11 | `/resultados` | `ResultadosPage` | `resultados` | INTERVENCIÓN | sesión | Real (parcial) |
| 12 | `/compromisos` | `CompromisosPage` | `compromisos` | SEGUIMIENTO | sesión | Real (parcial) |
| 13 | `/acciones-sensibles` | `AccionesSensiblesPage` | `seguimiento` | SEGUIMIENTO | sesión | Real |
| 14 | `/compromisos-multisectoriales` | `MultisectorialesPage` | `seguimiento` | SEGUIMIENTO | sesión | Real |
| 15 | `/compromisos/validacion` | `ValidacionPage` | `compromisos` | SEGUIMIENTO | sesión | Real |
| 16 | `/mesas` | `MesasPage` | `mesas` | fuera del menú | sesión | Real |
| 17 | `/documentos` | `DocumentosPage` | `documentos` | GESTIÓN DE IYC | sesión | Real (parcial) |
| 18 | `/extraccion` | `ExtraccionPage` | `extraccion` | GESTIÓN DE IYC | `soloSiPuedeEditar` | Real (parcial) |
| 19 | `/archivo` | `ArchivoPage` | `archivo` | MI ESPACIO | `soloSiPuedeEliminar` | Real |
| — | `/papelera` | redirect → `/archivo` | — | — | — | Redirección |
| 20 | `/reportes` | `ReportesPage` | `reportes` | INTERVENCIÓN (`oculto: true`) | sesión | Real |
| 21 | `/mapa` | `MapaPage` | `mapa` | PANORAMA TERRITORIAL | sesión | Real (parcial) |
| 22 | `/dashboard` | `DashboardPage` | `dashboard` | PANORAMA TERRITORIAL | sesión | Real (parcial) |
| 23 | `/red-radar` | `RedRadarPage` | `red-radar` | PREVENCIÓN | sesión | Real (parcial) |
| 24 | `/matriz-conflictividad` | `MatrizConflictividadPage` | `matriz-conflictividad` | PREVENCIÓN | sesión | Real |
| 25 | `/gobierno-sugerencias` | `GobiernoSugerenciasPage` | `gobierno-sugerencias` | GESTIÓN DE IYC | sesión | Real |
| 26 | `/exportaciones` | `ExportacionesPage` | `exportaciones` | GESTIÓN DE IYC (rótulo «Plantillas») | sesión | Real |
| 27 | `/anexos` | `AnexosPage` | `anexos` | GESTIÓN DE IYC | sesión | Real |
| 28 | `/administracion/etl` | `EtlPage` | `etl` | ADMINISTRACIÓN | `soloSiEsAdmin` | Real (diagnóstico) |
| 29 | `/administracion` | `AdministracionPage` | `administracion` | ADMINISTRACIÓN | `soloSiEsAdmin` | Real |
| 30 | `/directorio` | `DirectorioPage` | `directorio` | fuera del menú | sesión | Real |
| 31 | `/directorio/personas` | `ActoresPage` (`naturalezaFija: persona`) | `directorio` | INTERVENCIÓN («Actores») | sesión | Real |
| 32 | `/directorio/actores` | `ActoresPage` | `directorio` | fuera del menú | sesión | Real |
| 33 | `/directorio/organizaciones` | `OrganizacionesPage` | `directorio` | INTERVENCIÓN | sesión | Real |
| 34 | `/directorio/instituciones` | `InstitucionesPage` | `directorio` | INTERVENCIÓN | sesión | Real (duplica Organizaciones) |
| 35 | `/directorio/locales` | `LocalesPage` | `directorio` | INTERVENCIÓN | sesión | Real (parcial) |
| 36 | `/directorio/autoridades` | `AutoridadesPage` | `directorio` | INTERVENCIÓN | sesión | Real (parcial) |
| 37 | `/direccion` | `DireccionPage` | `direccion` | fuera del menú | sesión | Real |
| 38 | `/ayuda` | `AyudaPage` | `ayuda` | menú de perfil | sesión | Real |
| 39 | `/preferencias` | `PreferenciasPage` | `preferencias` | menú de perfil | sesión | Real (parcial) |

### 2.2 Navegación (`ENLACES_NAV`, shell)

**7 grupos, 29 entradas, 28 visibles.** `shell.component.ts:59-249`. Filtros de visibilidad (`shell.component.ts:703-711`): `oculto`, `soloSiPuedeEliminar`, `soloSiPuedeEditar`, `soloSiEsAdmin`.

| Grupo | Entradas |
| --- | --- |
| PANORAMA TERRITORIAL | Panorama territorial (`/mapa`), Dashboard analítico (`/dashboard`) |
| PREVENCIÓN | Casos, Alertas tempranas, Bandeja RED-RADAR, Matriz de conflictividad, Clima social |
| INTERVENCIÓN | Reporte de actividad (`oculto:true`), Actores, Organizaciones, Instituciones, Autoridades y agentes, Locales, Reuniones, Productos del diálogo |
| SEGUIMIENTO | Compromisos, Acciones sensibles, Compromisos multisectoriales, Validación de compromisos |
| GESTIÓN DE IYC | Documentos, Extracción de mensajes (`soloSiPuedeEditar`), Archivo de sugerencias, Plantillas (`/exportaciones`), Anexos |
| MI ESPACIO | Resumen operativo, Bandeja de trabajo, Archivo (`soloSiPuedeEliminar`) |
| ADMINISTRACIÓN | Administración (`soloSiEsAdmin`), Consola ETL (`soloSiEsAdmin`) |

**Fuera del menú (accesibles por URL o cabecera):** `/directorio`, `/directorio/actores`, `/mesas`, `/direccion`, `/busqueda` (lupa), `/notificaciones` (campana), `/ayuda`, `/preferencias` (menú de perfil), `/casos/sin-caso`, `/casos/:codigo`, `/reportes` (oculta), `/acceso`, y los dos formularios públicos.

### 2.3 Features sin ruta propia

- `features/importacion/` — no tiene ruta: es el panel `app-importar-panel` que el shell abre desde «Importar» (`shell.component.html:375-377`). Catálogo de tipos de importación en `shell.component.ts` (`gruposImportacion`).

### 2.4 Modelo de roles/permisos en la UI (`CapacidadesService`)

`core/permisos/capacidades.service.ts`.

**Roles reconocidos (`ROL`, 10):** `sectorista`, `administrador`, `consulta_lectura`, `alta_direccion`, `servicio_agente`, `auditor`, `externo_publico`, `analista_cualitativo`, `curador_politica`, `direccion_oaipcs`.

**Conjuntos de capacidad (hardcodeados, réplica de `core.roles`):**

| Capacidad | Conjunto / regla | Archivo:línea |
| --- | --- | --- |
| `esAdmin` | `administrador` | `capacidades.service.ts:155` |
| `esDireccion` / `esDirectora` | `administrador`, `direccion_oaipcs`, `alta_direccion` | `:87,168,175` |
| `puedeEditar` (`puedeExtraer`) | `ESCRIBEN`: admin, direccion_oaipcs, sectorista, servicio_agente, analista_cualitativo, curador_politica | `:33-40,177` |
| `puedeEliminar` | `ANULAN`: admin, sectorista | `:49,182` |
| `puedeAnularAlertas` | `puedeEliminar` **o** `direccion_oaipcs` | `:209-211` |
| `puedeEscribirHitos` / `puedeEscribirSeguimiento` (y alias: actualizar, hitos, vínculos, enlace externo, consolidar, resolver conflicto, aplicar IA, mensaje retorno, inbox acciones sensibles) | `ESCRIBEN_SEGUIMIENTO`: admin, direccion_oaipcs, sectorista | `:98-102,189,229-269` |
| `puedeAdjuntarCompromiso` | `puedeEditar` **o** `consulta_lectura` | `:198-200` |
| `puedeGenerarPropuestaIA` | `GENERAN_IA`: admin, direccion_oaipcs, sectorista, analista_cualitativo | `:105-110,250` |
| `puedeVerTableroPolitico` | `VEN_TABLERO_POLITICO`: admin, direccion_oaipcs, alta_direccion, sectorista | `:113-118,254` |
| `puedeReabrirTerminal` / `puedeMarcarPriorizado` | `REABREN_TERMINAL`: admin, direccion_oaipcs | `:121,258-264` |
| `puedeVerSeguimiento` | todos los roles **excepto** `externo_publico` | `:224-226` |
| **`puedeVerPii`** | **`computed(() => true)` — siempre verdadero** | `:271-273` |
| `formatosExportacion` | sectorista sin perfil de dirección → `['excel','pdf']`; resto → `['json','excel','pdf']` | `:123-126,282-286` |
| `maxClasificacion` | mapa por rol (1–3): `curador_politica`=2, `consulta_lectura`=2, `externo_publico`=1; resto=3 | `:136-147,288-293` |
| `puedeModificar(clasificacion)` | `puedeEditar && (esAdmin || clasificacion <= maxClasificacion)` | `:296-300` |
| `etiquetasRoles()` | etiquetas legibles | `:303-317` |

**Cómo se controla visibilidad/edición:**

- Menú: `ENLACES_NAV` con banderas `soloSiEsAdmin` / `soloSiPuedeEditar` / `soloSiPuedeEliminar` (`shell.component.ts:40-45,703-711`).
- Pantallas: gate por `capacidades.esAdmin()` (Administración, ETL), `puedeVerPii()` (paneles PII), `puedeEliminar()` (Archivo), `puedeEscribirSeguimiento()` (acciones de seguimiento), etc.
- Edición por clasificación: `puedeModificar(alerta.clasificacion)` en `features/alertas/alertas.page.ts:739-776`.
- **No hay una capa de "rol único por sesión"**: el servicio evalúa `roles().some(...)` (unión de permisos sobre el arreglo `roles[]` de la sesión).

---

## 3. Tablas de brechas

### 3.1 Pantallas/vistas FALTANTES (requeridas por ERS §7/§21 y v10)

| ID | Requisito | Esperado | Estado actual | Evidencia | Gravedad |
| --- | --- | --- | --- | --- | --- |
| **AUD-01** | ERS §7.1 / §21.1 (CU-17, RF-X01) — Bitácora de accesos y auditoría (quién consultó/editó datos personales y consultas RENIEC) | Pantalla de solo lectura sobre `audit.datos_personales_acceso`, `audit.descargas`/`audit.exportacion` | **No existe ruta ni componente.** No hay `route.ts` de auditoría en `app/api/v1`. La Administración solo muestra bitácora de `core.migracion_log` (`features/administracion/migraciones-panel.component.*`) y auditoría de configuración | `app.routes.ts` (sin ruta), `features/administracion/administracion.page.html` | **P0 (Must)** |
| **PAN-09** | ERS §7.1 — Envíos y comunicaciones (preparar y registrar envíos por correo según prioridad) | Vista de envíos con registro (canal, destinatario, documento, resultado) | **No existe pantalla.** Hay envío puntual desde alertas (`POST /v1/mensajes/correo`, `alerts/[id]/whatsapp`) y `mensaje-retorno.component.ts`, pero sin bandeja/registro de envíos. `frontend.md` lo lista como «Envíos y auditoría — sin ruta» (item 55) | `app.routes.ts`, `docs/07_frontend/frontend.md:996` | **P0/P1** |
| **TAB-03** | ERS §7.2 / §21.1 #4 — Casos estancados (`vw_casos_estancados`) | Tablero/lista de casos sin avance | No hay vista dedicada; el dashboard no tiene *aging* (item 57 `Dato`) | `features/dashboard/dashboard.page.ts`, `frontend.md:797-799` | P1 |
| **TAB-04** | ERS §7.2 / §21.1 #3 — Foto para la Alta Dirección (`mv_dashboard_alta_direccion`) | Pantalla ejecutiva (agregados por región) | No hay pantalla explícita; `/direccion` (desglose regional) y `/resumen` se aproximan, pero no es la vista ejecutiva | `features/direccion/direccion.page.ts`, `features/resumen/resumen.page.ts` | P1 |
| **TAB-05** | ERS §7.2 / §21.1 #2 — Alertas por estado y prioridad (`core.vw_alerta_estado`) | Tablero de conteos | No hay tablero dedicado (la lista `/alertas` y el `/dashboard` no lo replican con esa pregunta) | `features/alertas/alertas.page.ts` | P2 (fuera de 20 días según ERS) |
| **PAN-11** | ERS §7.1 — Ficha de zona y directorio de autoridades | Ficha por zona + directorio | `/directorio/autoridades` existe parcial (sin universo fuera de PRODUCE ni agenda). Ficha de zona **no existe** (2027 según ERS) | `features/directorio/autoridades.page.ts`, `frontend.md:877-895` | P2 (2027) |
| **Perfil territorial** | `frontend.md:995` items 119–124 | Catálogo de artes, OSPA por caleta, etc. | **Sin ruta** (bloqueado por dato) | `docs/07_frontend/frontend.md:993-1000` | P2 (bloqueado) |
| **Red de actores** | ERS §21.2 #9 (2027) | Diagrama interactivo | No existe | — | P2 (2027) |
| **Explicación de riesgo / resumen ejecutivo 1 página / tiempo de atención / polarización** | ERS §21.2 #14–#18 (2027) | Vistas analíticas | No existen | — | P2 (2027) |
| **Simulador / tendencia / condiciones de diálogo / interministerial / panel actor externo / panel RENIEC** | ERS §21.3 #19–#28 (2027) | Vistas | No existen (algunas ya construidas: matriz conflictividad) | — | P2 (2027) |

> **Matiz:** la ERS §7.2 asigna los tableros TAB-01…TAB-05 a **Power BI** (Analítico Especial / Estratégico), no a la SPA. Por tanto, la ausencia de un tablero *como pantalla Angular* no es necesariamente un incumplimiento si el tablero vive en Power BI. Lo que sí falta en la SPA es la **bandeja de envíos** (PAN-09) y la **bitácora de auditoría** (AUD-01), que la ERS declara núcleo Must dentro de la propia aplicación.

### 3.2 Pantallas EXTRA (en la UI pero no en ERS §7/§21)

| Ruta / pantalla | Componente | Motivo de la clasificación |
| --- | --- | --- |
| `/dashboard` (Dashboard analítico) | `features/dashboard` | No figura en ERS §7/§21; ERS usa Power BI para tableros. Ampliación propia de la SPA |
| `/red-radar` (Bandeja RED-RADAR) | `features/red-radar` | No está en ERS §7. Referida en v10 §24 (RM 242-2026-PCM) pero como red instalada; aquí triasea `core.alerta_triaje` |
| `/mesas` | `features/mesas` | No en ERS §7; parte del modelo v10 |
| `/resultados` (Productos del diálogo) | `features/resultados` | No en ERS §7 |
| `/reuniones` | `features/reuniones` | No en ERS §7 (ERS §10 HU-08 habla de relatorías, no de pantalla de reuniones) |
| `/compromisos/validacion`, `/acciones-sensibles`, `/compromisos-multisectoriales`, pestaña «Tablero político» | `features/compromisos`, `features/seguimiento` | Modelo de tres clases (v10/COMPROMISOS_TRES_CLASES, migración 114/115); no está en ERS v0.6 |
| `/gobierno-sugerencias` | `features/gobierno-sugerencias` | No en ERS §7 |
| `/exportaciones` (rótulo «Plantillas») y `/anexos` | `features/exportaciones`, `features/anexos` | No en ERS §7 (galería de anexos) |
| `/direccion` (Resumen de Dirección) | `features/direccion` | No en ERS §7; cercano a TAB-03/TAB-04 |
| `/clima-social` | `features/clima-social` | ERS §21 #10 lo ubica en 2027 («Clima social por zona»); aquí es lista de reportes |
| `/matriz-conflictividad` | `features/matriz-conflictividad` | ERS §21 #21 lo ubica en 2027 tramo 2; ya construido |
| `/bandeja` (Bandeja de trabajo) | `features/bandeja` | No en ERS §7 (tablero kanban de trabajo) |
| `/resumen` (Resumen operativo) | `features/resumen` | No en ERS §7; se aproxima a PAN-02 «Inicio» |
| `/reportes` (Reporte de actividad, Anexo 17, oculto) | `features/reportes` | No en ERS §7 |
| `/archivo`, `/papelera` | `features/archivo` | No en ERS §7 (papelera/restauración) |
| `/busqueda`, `/notificaciones`, `/ayuda`, `/preferencias` | features varias | Soporte, no en ERS §7 |
| `/directorio`, `/directorio/actores`, `/directorio/instituciones`, `/directorio/locales` | `features/directorio` | `instituciones` duplica `organizaciones`; `locales` y `actores` (matriz) no en ERS §7 |
| `/administracion/etl` | `features/etl` | Equivale a ETL-01 (sí en ERS §7.1) |

> **Lectura:** muchas «extra» son ampliaciones razonables del modelo v10 (tres clases de seguimiento, mesas, resultados). El riesgo de refactor no es que existan, sino que **no están alineadas con la nomenclatura y el recorte de la ERS** (ver §3.5).

### 3.3 Pantallas INCOMPLETAS / parciales o simuladas

| Pantalla | Qué falta vs spec | Evidencia | Motivo |
| --- | --- | --- | --- |
| `/reuniones` | Registro real de reuniones con banderas (asistencia, AM, relatoría, publicación), reuniones sin caso, editor de ayuda memoria, archivo con motivo. `ReunionesPage` ya tiene modal/programar y `GET /v1/resultados/reuniones`, pero `frontend.md` la describe como compositor de mensajes que «declara Sin reuniones registradas» | `features/reuniones/reuniones.page.ts:170-178`, `frontend.md:478-494` | API/dato (banderas en migración 42 no ejecutada) |
| `/resultados` | «Procesar con IA» es simulado (`setTimeout`) | `frontend.md:505` | Implementar |
| `/alertas` | «Enviar por WhatsApp» solo copia al portapapeles (no envío real) | `frontend.md:448` | API (`alerts/[id]/whatsapp` existe) |
| `/documentos` | Validación por fragmento; lista blanca **por fuente** (hoy por MIME); página/offset por fragmento | `features/administracion/lista-blanca-panel.component.ts:28`, `frontend.md:674-678` | API/dato |
| `/casos` | Vincular duplicado al registro existente; matriz XLSX 4 hojas e importación definitiva; selector de sectorista (solo admin ve `/v1/admin/usuarios`); franja de hitos en tarjeta | `frontend.md:308-366` | API |
| `/casos/:codigo` | Recalcular riesgo; apellidos/nombres separados; categoría AT/RR/PAR; clasificación de compromisos; pestañas Reuniones y Productos; autor de documentos; export PDF de actores; bloques Reportes/Documentos | `frontend.md:384-393` | API/dato/diseño |
| `/compromisos` | Recordatorios; `avisoSinVencimiento` calculado no renderizado; historial de nudos críticos; validación del punto focal | `frontend.md:519-561` | Implementar/API |
| `/dashboard` | Aging / antigüedad de casos | `frontend.md:797-799` | Dato |
| `/red-radar` | Conector de señales y «convertir en alerta» (hoy triasea alertas existentes) | `frontend.md:811-813` | Dato |
| `/clima-social` | Campo región y carga desde la pantalla | `frontend.md:468-474` | Dato |
| `/directorio/locales` | Editar distrito (API solo `GET`); coordenadas reales | `frontend.md:771-776` | API/dato |
| `/directorio/autoridades` | Universo fuera de PRODUCE y agenda | `frontend.md:883-885` | Dato |
| `/gobierno-sugerencias` | Registro automático en `agent.run_log`/`lessons_learned` | `frontend.md:837-839` | Dato |
| `/administracion/etl` | Acciones deshabilitadas (Analizar, Agregar propuesta, Editar/Suspender fuente, Reejecutar); pestañas ERS (ingesta en vivo / migración y calidad / respaldos y modelo) no coinciden con las actuales (Extracción / Fuentes / Historial) | `frontend.md:861-873`, `features/etl/etl.page.ts` | API |
| `/administracion` | Tabs actuales: usuarios, catálogos, lista blanca, configuración, migraciones. ERS PAN-10 pide además catálogos de prioridad/plazos/destinatarios (cubierto por «catálogos» genérico). Roles y usuarios sí están | `features/administracion/administracion.page.html:1-120` | Parcial/ok |
| `/acceso` | Segundo factor (CU-32, RA-01 login institucional SVC-09). Hoy login DNI+clave contra la base | `layouts/acceso/acceso.page.ts`, `frontend.md:898-908` | Bloqueado (SVC-09) |
| `/preferencias` | Tamaño de página efectivo y ámbito/avisos persistidos en servidor | `frontend.md:936-942` | Dato |
| `/mapa` | Leyenda de coropleta, casos sin distrito, tasa por 100k en tabla de regiones; recorte territorial de `/mapa` es en cliente | `frontend.md:241-247,971` | Implementar/bloqueado |
| `/bandeja` | Indicador de completitud (`expediente-completitud.component.ts` existe sin montar) | `frontend.md:291-292` | API |
| Shell | «Registrar» abre formulario sin cambiar de pantalla (item 65) | `frontend.md:954-959` | Implementar |
| Transversal | `rango-fechas.component.ts` existe sin consumidores (item 29); un solo componente de tabla (69) parcial; descriptor único de formulario (66) pendiente | `shared/ui/rango-fechas.component.ts`, `frontend.md:967-977` | Implementar |

### 3.4 Roles y permisos — brechas vs ERS §6 / v10 §11

| # | Brecha | Evidencia | Impacto |
| --- | --- | --- | --- |
| R-01 | **`puedeVerPii` devuelve `true` para todos los roles** (protección de PII «desactivada temporalmente», migración 101) | `core/permisos/capacidades.service.ts:271-273` | Contradice ERS §6.1/§6.3 (solo roles Confidencial: sectorista, admin, alta_direccion, auditor, analista_cualitativo, servicio_agente, direccion_oaipcs), RA-04/RA-05/RN-15 y v10 §13.6.ter/G24. La UI ofrece el panel PII a `consulta_lectura` y `externo_publico` (el backend rechazará por `clasificacion_max>=3`, pero la UI no enmascara) |
| R-02 | **Unión de roles en la UI** (`roles().some(...)`) frente a ERS §6.1 «la sesión aplica un solo rol… no hay suma de permisos» (H-79) | `capacidades.service.ts:155-269` | Si un usuario acumula roles, la UI concede la unión; la base fija `app.rol_codigo` con el rol de mayor jerarquía (v10 §11.8.v10.bis). Posible sobre‑exposición de UI vs RLS |
| R-03 | **`auditor` sin capacidad de edición en la UI**, cuando ERS §6.1 y v10 §11.8 dicen que `auditor` crea y edita (no borra) | `ESCRIBEN` (`capacidades.service.ts:33-40`) no incluye `auditor` | Sub‑otorga al rol auditor; además no tiene pantalla de auditoría (AUD-01) |
| R-04 | `auditor` no está en `VEN_TABLERO_POLITICO` ni `ESCRIBEN_SEGUIMIENTO` | `capacidades.service.ts:98-118` | Consistente con el diseño de seguimiento, pero a validar frente a ERS §11.12.bis |
| R-05 | **`puedeAnularAlertas` permite a `direccion_oaipcs` anular**, aunque ERS §6.1 dice Borrar = **No** y `ANULAN` lo excluye | `capacidades.service.ts:202-211` | Excepción documentada (migración 78), pero contradice la tabla de §6.1. Confirmar si se mantiene |
| R-06 | **`alta_direccion` no tiene gate explícito de «alertas solo aprobadas»** en la UI | `capacidades.service.ts:224-226` (`puedeVerSeguimiento` = todos menos externo) | La ERS §6.3/RA-02 exige que Alta Dirección nunca vea alertas sin aprobar. Lo impone el trigger G21 `alertas_g21_visibilidad` y `visibilidad`; la UI confía en el backend. Sin gate visual ni filtro de `visibilidad` |
| R-07 | **Sin rol de viceministerio / ámbito de subsector** (X6, item 113) | `capacidades.service.ts` (sin rol) | Pendiente/bloqueado; ERS §6 no lo exige para diciembre |
| R-08 | **Perfil C / `externo_publico` sin UI** (Extranet) | Solo existe el formulario público por token; `puedeVerSeguimiento` excluye `externo_publico` | ERS §21 #27 lo ubica en 2027 (H-54); aceptable hoy |
| R-09 | **Nivel de clasificación UI = 1–3** (`maxClasificacion`), no 0–5 | `capacidades.service.ts:136-147`, `catalogos-panel.component.ts:218` («va de 1 a 3») | La ERS §6.1 usa Público/Reservado/Confidencial (1/2/3). El «1–5» existe aparte como **nivel de identificación del actor** (v10 §3.6.v10), no como clasificación. No confundir ambos ejes |
| R-10 | **`puedeModificar(clasificacion)` solo se usa en `/alertas`** (y `archivo`); el resto de entidades no aplica la comprobación de clasificación en cliente | `features/alertas/alertas.page.ts:739-776` | Coherencia dependiente del backend; el resto de la UI no atenúa por clasificación |
| R-11 | **No hay superficie para `permiso_aprobacion`** (v10 §11.11) ni para exportar sin pseudonimizar | `app/api/v1` sin endpoints de `permiso_aprobacion`; UI sin pantalla | v10 §11.8: `core.vw_permiso_aprobacion` debe exponerse a la administración. Falta |
| R-12 | **`formatosExportacion` recorta JSON a sectorista** (item 107) | `capacidades.service.ts:123-126,282-286` | No está en ERS §6; decisión propia. Documentar/validar |

### 3.5 Navegación — brechas

| # | Brecha | Evidencia |
| --- | --- | --- |
| N-01 | **Módulos fuera del alcance de ERS §7 visibles en el menú** (dashboard, red-radar, matriz-conflictividad, clima-social, reuniones, resultados, gobierno-sugerencias, exportaciones, anexos, bandeja, resumen) | `shell.component.ts:59-249` |
| N-02 | **Faltan entradas de menú para vistas núcleo del ERS:** PAN-09 (envíos) y AUD-01 (auditoría) no tienen ruta ni enlace | `app.routes.ts`, `shell.component.ts` |
| N-03 | **Rótulo «Plantillas» apunta a `/exportaciones`** (etiqueta ≠ ruta) | `shell.component.ts:205-209` |
| N-04 | **`/directorio/instituciones` duplica `/directorio/organizaciones`** en el menú; `frontend.md` dice que instituciones es alias de organizaciones, pero el código carga `InstitucionesPage` | `app.routes.ts:227-231`, `frontend.md:748-752` |
| N-05 | **`/reportes` oculta (`oculto: true`)** sigue viva por URL | `shell.component.ts:104-108` |
| N-06 | **Inconsistencia de vocabulario «Locales» vs «Auditorios»**: `mapa-sitio.md` declara la inconsistencia pendiente de unificar; la ruta es `/directorio/locales` y la vista usa «local» | `docs/07_frontend/mapa-sitio.md:143-146` |
| N-07 | **`/casos/sin-caso` fuera del menú** por decisión (X5) | `frontend.md:1035-1044` |
| N-08 | **Home no es dependiente del rol**: la raíz redirige a `/mapa` para todos. ERS §7.1 PAN-02 pide «menú y accesos según el rol» y §6.1 que Alta Dirección inicie en el Dashboard Estratégico | `app.routes.ts:41`, `shell.component.html:13-23` |
| N-09 | **`/busqueda` y `/notificaciones` solo en cabecera**, no en el menú lateral (intencional, pero a documentar) | `shell.component.html:88-97,254-267` |

### 3.6 UX / sistema de diseño / transversales

| # | Brecha | Evidencia | Referencia |
| --- | --- | --- | --- |
| X-01 | **Modo dual (trabajo vs ejecutivo) no implementado.** No hay conmutador ni vista ejecutiva «≤ 7 elementos / ≤ 3 clics»; el shell es único | `shell.component.*`, `features/dashboard`, `features/direccion` | ERS §7.6, v10 §10 (Office/Minister View) |
| X-02 | **Salida dual (Office JSON vs Minister narrativa + 3 viñetas)** no existe en la UI | Sin componentes de salida dual | v10 §10, §10.4.bis |
| X-03 | **Cinco estados (normal, cargando, sin datos, error, sin permiso) solo parciales.** Hay patrón `sin-dato`/`empty-state` y gates de permiso, pero no hay estado «sin permiso» uniforme | `shared/ui/*`, `features/administracion/administracion.page.html:24-31` | ERS RD-03 |
| X-04 | **Un solo componente de tabla no está unificado** (casos, documentos, actores, demandas mantienen su tabla; `shared/ui/tabla.component.ts` sirve a alertas/compromisos/notificaciones/reportes) | `frontend.md:976` | ERS RD-04/RD-05, P-6 |
| X-05 | **Descriptor único de formularios y lectura de catálogos desde API** pendiente (item 66) | `frontend.md:975` | ERS §7.6 |
| X-06 | **`rango-fechas.component.ts` sin consumidores** (item 29) | `shared/ui/rango-fechas.component.ts` | ERS RD-05 |
| X-07 | **Títulos como rótulo, no como conclusión** (P-2). Ej.: «Casos», «Alertas tempranas», «Administración» | `features/*/*.page.html` (encabezados `h1`) | ERS §7.6 P-2 |
| X-08 | **PII enmascarada ausente** (ver R-01): la UI no oculta DNI/teléfono/correo por rol; el panel PII se ofrece a todos | `capacidades.service.ts:271-273`, `features/directorio/actor-panel.component.ts` | ERS §6, v10 §13.6.ter, G24 |
| X-09 | **Auditoría de accesos/exportaciones sin pantalla**: `audit.descargas` (migración 88) y `audit.datos_personales_acceso` existen en base, pero no se exponen | `app/api/v1` (sin ruta de auditoría) | ERS §7.1 AUD-01, CU-17, RF-X01 |
| X-10 | **Ayuda contextual parcial**: `app-glosario` se usa en caso-detalle, compromisos y gobierno-sugerencias; no en el resto. `ayudas.service.ts` aplica atributos globales | `features/casos/caso-detalle.page.html:305`, `features/compromisos/compromisos.page.html:37,63`, `core/ayudas/ayudas.service.ts` | ERS §7.6 |
| X-11 | **Guardrails G19–G25 y visibilidad G21 no se muestran en UI** (solo los impone la base). No hay reason codes visibles ni insignia «pendiente de revisión» para datos sincronizados por IA (sí existe «Sin respaldo documental» en `ia-chat`) | `features/seguimiento/ia-chat.component.ts`, `docs/02_arquitectura/AVISA_PRODUCE_v10.md` §16.1.quater–quinquies | v10 §16 |
| X-12 | **Recorte territorial por región en `/mapa` es en cliente**; falta política RLS por región (item 35, bloqueado) | `frontend.md:971` | ERS RA-03 |
| X-13 | **Sin notificación de lectura de PII auditada en UI** (el aviso existe en texto en `actor-panel.component.html:930` y `autoridades.page.html:444`, pero no hay confirmación de auditoría visible) | `features/directorio/actor-panel.component.html:930` | ERS RA-04, v10 §13.6.ter |
| X-14 | **Contraste AA en tema oscuro** pendiente de verificar (item 32) | `docs/07_frontend/auditoria-tema-oscuro.md` | ERS RD-02 |

**Controles transversales que SÍ están y funcionan (no son brecha):**

- **Ámbito/región**: `core/sector/sector-filtro.ts` (`regiones`, `regionesEfectivas`, `parametroRegiones`), `SectorService`, `AlcanceService`; selector «Ámbito» en el shell (`shell.component.html:27-87`). El sectorista ve por defecto sus regiones (`core.usuario_territorio`).
- **Insignia «Priorizado»**: `features/alertas/alerta-panel.component.html:28-29`, `alertas.page.html:332-333`, y `core.casos.priorizado` en `caso-detalle.page.html:463-483` (PATCH `priorizado`).
- **Herencia del caso vinculado**: `features/alertas/alerta-panel.component.ts:545` (resumen, actores y demandas heredados del caso).
- **Cascada de anulación**: `core.fn_cascada_anulacion_hijos` (base); `features/archivo`.
- **Política documental**: `features/documentos` (árbol RAG con ramas Normativas / Otros documentos, versiones, hash SHA-256, OCR, reextracción) y `features/anexos`; API `/v1/documents/arbol`, `/v1/documents/[id]/extraccion`, `/v1/documents/[id]/versiones`.
- **Extracción IA**: `features/casos/extraccion-ia.component.ts`, `features/compromisos/ia-documento.component.ts`, `features/seguimiento/ia-chat.component.ts`, `features/extraccion` (WhatsApp/correo keywords); API `/v1/commitments/ia/*`, `/v1/documents/[id]/extraccion-propuestas`, `/v1/extraccion/*`.
- **Auditoría de descargas**: `audit.descargas` (migración 88, aplicada según `frontend.md:1093`); `core/http/descargas.ts` arma la exportación con filtros vigentes.
- **Feature flags**: `core/feature-flags/feature-flags.service.ts` (`core.feature_flags`, `/v1/feature-flags`, alias `compromisos.*`).
- **Vocabulario**: latente/manifiesto, GORE, «sin dato»/«—» aplicados (`mapa-sitio.md:156-162`).
- **Tema/densidad**: `core/tema/tema.service.ts` + `data-theme`/`data-density`.

---

## 4. Lista priorizada de acciones de refactor UI

### P0 — Núcleo Must y gobierno de datos (bloquea cumplimiento ERS/v10)

| # | Acción | Mapeo | Archivos/objetivo |
| --- | --- | --- | --- |
| P0-1 | **Restaurar el enmascarado de PII por rol** (`puedeVerPii` según `VEN_PII`/`maxClasificacion>=3`) y ocultar DNI/teléfono/correo en listas, fichas y exportaciones a roles no Confidencial | ERS §6.1/§6.3, RA-04/RA-05/RN-15, v10 §13.6.ter, G24 | `core/permisos/capacidades.service.ts:271-273`; `features/directorio/actor-panel.component.ts`, `lista-asistencia.component.ts`, `autoridades.page.ts`, `features/casos/caso-detalle.page.ts` |
| P0-2 | **Construir AUD-01 (bitácora de accesos y auditoría)** — solo lectura sobre `audit.datos_personales_acceso`, `audit.descargas`/`audit.exportacion`, consultas RENIEC (si se activan); roles Dirección/Admin/Legal | ERS §7.1 AUD-01, CU-17, RF-X01 | Nueva ruta + componente + endpoint en `app/api/v1`; menú ADMINISTRACIÓN/MI ESPACIO |
| P0-3 | **Construir PAN-09 (Envíos y comunicaciones)** — registro de envíos con canal, destinatarios, documento y resultado; integrar `POST /v1/mensajes/correo` y `alerts/[id]/whatsapp` | ERS §7.1 PAN-09, §10 HU-05, RF-D06–D10 | Nueva ruta + componente; reutilizar `shared/ui/exportar-menu` y `seguimiento/mensaje-retorno` |
| P0-4 | **Alinear el modelo de roles con el backend de rol único** (o documentar explícitamente la unión) y corregir `auditor` (crear/editar, no borrar) | ERS §6.1 (H-79), v10 §11.8/§11.8.v10.bis | `core/permisos/capacidades.service.ts` (`ESCRIBEN`, `esDireccion`) |
| P0-5 | **Gate visual de «alertas aprobadas» para Alta Dirección** y filtro por `visibilidad` en listas/fichas | ERS §6.3, RA-02, v10 §11.8.v10, G21 | `features/alertas/alertas.page.ts`, `alerta.mapeo.ts`; `features/casos/caso-detalle.page.html` |

### P1 — Coherencia con ERS §7/§21 y sistema de diseño

| # | Acción | Mapeo | Archivos/objetivo |
| --- | --- | --- | --- |
| P1-1 | **Definir y construir los tableros núcleo de la SPA o declararlos explícitamente en Power BI**: TAB-03 (casos estancados), TAB-04 (foto Alta Dirección), TAB-05 (alertas por estado/prioridad) | ERS §7.2, §21.1 | `features/dashboard`, `features/direccion`; o documentar en `docs/07_frontend/` |
| P1-2 | **Implementar el modo dual (trabajo/ejecutivo)** o declarar su alcance: vista ejecutiva con ≤7 elementos/≤3 clics y home por rol (Alta Dirección → ejecutivo) | ERS §7.6, §6.2, v10 §10 | `layouts/shell`, `features/dashboard`, `app.routes.ts` |
| P1-3 | **Unificar el sistema de diseño**: componente de tabla único, descriptor de formulario y consumo de `rango-fechas` | ERS §7.6 RD-04/RD-05, P-6 | `shared/ui/tabla.component.ts`, `shared/ui/rango-fechas.component.ts`, features de casos/documentos/actores/demandas |
| P1-4 | **Cerrar las pantallas incompletas de mayor uso**: `/reuniones` (registro con banderas), `/alertas` (WhatsApp real), `/resultados` (IA real), `/documentos` (validación por fragmento) | ERS §10 HU-03–HU-08, §7.1 | `features/reuniones`, `features/alertas`, `features/resultados`, `features/documentos` |
| P1-5 | **Añadir las vistas de paneles del ERS**: PAN-10 catálogos de prioridad/plazos/destinatarios (verificar si «catálogos» los cubre) y panel de `permiso_aprobacion` | ERS §7.1 PAN-10, v10 §11.8/§11.11 | `features/administracion/*`, endpoint `core.vw_permiso_aprobacion` |
| P1-6 | **Mostrar guardrails/estado de revisión en UI** (reason codes G19–G25, «pendiente de revisión» en datos sincronizados por IA) | v10 §16.1.quater–quinquies, ERS RN-19 | `features/seguimiento/ia-chat.component.ts`, `features/casos/extraccion-ia.component.ts`, `features/documentos` |
| P1-7 | **Completar `puedeModificar(clasificacion)` en el resto de entidades** (no solo alertas) y mostrar nivel de clasificación | ERS §6.1, RD-04 | `features/*` (casos, compromisos, documentos, actores) |
| P1-8 | **Corregir la nomenclatura del menú**: «Plantillas»→«Exportaciones» (o viceversa), unificar «Locales/Auditorios», resolver duplicado `instituciones` | ERS §7.6 (vocabulario único) | `layouts/shell/shell.component.ts`, `features/directorio` |

### P2 — Evolución 2027 y deuda de UX

| # | Acción | Mapeo | Archivos/objetivo |
| --- | --- | --- | --- |
| P2-1 | **Vistas 2027 tramo 1**: red de actores, clima social por zona, explicación de riesgo, resumen ejecutivo 1 página, tiempo de atención, cumplimiento de compromisos (índice), polarización | ERS §21.2 #9–#18, §10 HU-01/HU-10 | Nuevas features/rutas |
| P2-2 | **Vistas 2027 tramo 2**: análisis de pota, perfiles de pescadores, análisis Anexo 8, simulador, tendencia, condiciones de diálogo, interministerial, panel actor externo (Perfil C), panel RENIEC | ERS §21.3 #19–#28, v10 §11.8.v10 | Nuevas features/rutas |
| P2-3 | **Perfil C / Extranet** y RLS por sujeto | ERS §21 #27, v10 §11.10.bis | `capacidades.service.ts`, nuevo layout |
| P2-4 | **Ámbito de subsector por rol** (viceministerio) | X6, item 113 | Modelo de permisos + RLS |
| P2-5 | **Segundo factor / login institucional** (SVC-09) | ERS §6.5, CU-32, RA-01 | `layouts/acceso` |
| P2-6 | **Perfil territorial** (catálogo de artes, OSPA por caleta, etc.) | `frontend.md` items 119–124 | Bloqueado por dato |
| P2-7 | **Accesibilidad y contraste AA**, estados de permiso uniformes, títulos-conclusión (P-2) | ERS RD-02/RD-03, P-2, §7.7 | `shared/ui/*`, features |
| P2-8 | **Cerrar pendientes de datos/API** (aging, completitud en bandeja, región en clima social, distrito en locales, autor en documentos, etc.) | `frontend.md` (items 11–131) | Según tabla §3.3 |

---

## 5. Bloqueos e incertidumbres

| # | Tema | Descripción |
| --- | --- | --- |
| B-01 | **Discrepancia de documentos** | `docs/07_frontend/frontend.md` (corte 2026-11-28) y `mapa-sitio.md` (corte 2026-12-28) no coinciden en varios puntos (p. ej. `/directorio/instituciones` como alias vs `InstitucionesPage`; `/reuniones` como compositor de mensajes vs `ReunionesPage` con modal/programar; `audit.descargas` «hecho sin aplicar» vs «aplicada el 28/11»). Se tomó el **código** como fuente; conviene actualizar la documentación |
| B-02 | **Alcance de PII** | `puedeVerPii = true` está documentado como decisión temporal («protección de PII desactivada temporalmente, migración 101»). No queda claro si es una decisión vigente de producto o una deuda técnica. Bloquea P0-1 hasta confirmarlo |
| B-03 | **Tableros en Power BI vs SPA** | La ERS §7.2 asigna TAB-01…TAB-05 a Power BI (Analítico Especial / Estratégico). No está decidido si la SPA debe replicarlos o solo enlazarlos; esto define si TAB-03/04/05 son «faltantes» o «fuera de la SPA» |
| B-04 | **Rol único vs unión de roles** | ERS §6.1 (H-79) dice un rol por sesión; el backend devuelve `roles[]` y la UI une. Hay que confirmar el contrato real de `/v1/session` y `core.autenticar_usuario()` |
| B-05 | **`direccion_oaipcs` y anulación de alertas** | ERS §6.1 dice Borrar = No; la UI permite anular alertas (`puedeAnularAlertas`, migración 78). Confirmar si la excepción se mantiene o se corrige |
| B-06 | **Nivel de clasificación 0–5 vs 1–3** | La ERS maneja 1–3 (Público/Reservado/Confidencial); el prompt de análisis menciona «0–5». En el código la clasificación es 1–3 y existe un eje distinto de **nivel de identificación del actor** (1–5, v10 §3.6.v10) usado en `actor-panel-alta`/`actor-panel-fusion`. Aclarar cuál es el eje objetivo del refactor |
| B-07 | **Login institucional (SVC-09)** | `H-52`/`H-23` abiertos: el proveedor de identidad no está confirmado; hoy el login es DNI+clave contra la base. Afecta RA-01, CU-32 y la asignación de roles desde grupos |
| B-08 | **Permisos de la base vs UI** | Varias restricciones (G21 visibilidad, clasificación, `puede_editar`) se aplican en la base; la UI las replica solo parcialmente. Sin acceso a la base viva en este análisis, la validación final de la matriz de permisos debe hacerse contra `core.roles` y las políticas RLS (ver `docs/refactor/01_db_diff.md`) |
| B-09 | **Datos incompletos de origen** | Varias pantallas «reales» muestran vacío por falta de carga (compromisos sin fecha de vencimiento, clima social sin región, locales sin coordenadas, autoridades fuera de PRODUCE, `dim_autoridades` con 2 filas). Son brechas de **dato**, no de UI, y no deben «rellenarse» (regla: el dato ausente se declara) |
| B-10 | **Módulos v10 (C4–C6, política, KAG, QDA) sin UI** | La arquitectura v10 describe módulos (MYPE, acuicultura, CITES, `policy`, `qda`, `lex`, `agent`) con vistas asociadas que no tienen pantalla en la SPA. Están fuera del horizonte de diciembre y no se listan como faltantes P0; a considerar en el roadmap 2027+ |

---

## Anexo — Evidencia clave por archivo

| Archivo | Qué aporta |
| --- | --- |
| `angular/src/app/app.routes.ts` | Inventario completo de rutas (42 con componente + 3 redirects) |
| `angular/src/app/layouts/shell/shell.component.ts` | `ENLACES_NAV` (29 entradas), filtros de visibilidad, grupos, menú «Nuevo»/«Importar» |
| `angular/src/app/layouts/shell/shell.component.html` | Cabecera, ámbito, búsqueda, campana, perfil, paneles de alta/importación |
| `angular/src/app/core/permisos/capacidades.service.ts` | Modelo de roles y capacidades (incl. `puedeVerPii = true`) |
| `angular/src/app/core/auth/sesion.model.ts` | `Usuario` con `roles[]`, `regiones[]` |
| `angular/src/app/layouts/acceso/acceso.page.ts` | Login DNI+clave (sin SSO/2FA) |
| `angular/src/app/core/feature-flags/feature-flags.service.ts` | Flags de extensiones (`core.feature_flags`) |
| `angular/src/app/core/sector/sector-filtro.ts` | Filtro de ámbito/región por sectorista |
| `angular/src/app/core/http/descargas.ts` | Exportación con filtros vigentes (`audit.descargas`) |
| `angular/src/app/shared/ui/*` | Sistema de UI compartido (tabla, paginación, glosario, rango-fechas, exportar-menu) |
| `angular/src/app/features/alertas/alertas.page.ts` | Flujo de dos pasos (`pasoActual`, `PASO_APROBACION_DEFINITIVA`), `puedeModificar(clasificacion)` |
| `angular/src/app/features/directorio/actor-panel.component.ts` | PII bajo demanda con motivo auditado (`/pii`) |
| `angular/src/app/features/seguimiento/*` | Tres clases de seguimiento (migración 114/115), IA, mediación, mensaje de retorno |
| `docs/07_frontend/frontend.md` | Estado pantalla por pantalla y pendientes (items 1–131) |
| `docs/07_frontend/mapa-sitio.md` | Organización de la barra lateral y rutas fuera de menú |
| `docs/refactor/01_db_diff.md` | Diferencias base viva vs v10/ERS (contexto de permisos y RLS) |

---

## 6. Oportunidades derivadas

Mapeo de los hallazgos de este documento a las oportunidades de `00_diagnostics.md` §8.

| Hallazgo (02) | Oportunidad (00 §8) |
|---|---|
| AUD-01 bitácora de auditoría | D-02 |
| PAN-09 envíos y comunicaciones | D-03 |
| TAB-03 casos estancados | F-01 |
| TAB-04 foto Alta Dirección | F-02 |
| TAB-05 alertas por estado/prioridad | F-03 |
| PAN-11 ficha de zona y autoridades | F-04 |
| Perfil territorial | F-05 |
| Vistas 2027 | F-06 |
| Pantallas extra / IA por etapa | C-03 |
| Pantallas incompletas | F-07…F-27 |
| R-01 `puedeVerPii = true` | D-01 |
| R-02 unión de roles | D-04 |
| R-03 `auditor` sin edición | D-05 |
| R-04 `auditor` fuera de tablero político/seguimiento | D-31 |
| R-05 `direccion_oaipcs` anula alertas | D-07 |
| R-06 `alta_direccion` sin gate | D-06 |
| R-07 rol viceministerio/subsector | D-32 |
| R-08 Perfil C / `externo_publico` | D-33 |
| R-09 clasificación 1–3 vs 0–5 | D-34 |
| R-10 `puedeModificar(clasificacion)` parcial | D-09 |
| R-11 `permiso_aprobacion` | D-08 |
| R-12 `formatosExportacion` | D-10 |
| N-01 módulos fuera de alcance visibles | C-31 |
| N-02 faltan AUD-01/PAN-09 en menú | C-32 |
| N-03 «Plantillas» → `/exportaciones` | C-20 |
| N-04 instituciones duplica organizaciones | C-06 |
| N-05 `/reportes` oculta | C-19 |
| N-06 «Locales» vs «Auditorios» | C-28 |
| N-07 `/casos/sin-caso` fuera del menú | C-29 |
| N-08 home no dependiente del rol | C-16, C-33 |
| N-09 búsqueda/notificaciones solo en cabecera | C-30 |
| X-01 modo dual | D-26 |
| X-02 salida dual | D-27 |
| X-03 cinco estados parciales | D-40 |
| X-04 tabla no unificada | B-18 |
| X-05 descriptor de formularios | F-26 |
| X-06 `rango-fechas` sin consumidores | B-24, D-29 |
| X-07 títulos-conclusión | D-25 |
| X-08 PII enmascarada ausente | D-01 |
| X-09 auditoría sin pantalla | D-02, D-21 |
| X-10 ayuda contextual parcial | D-37 |
| X-11 guardrails G19–G25 | D-38 |
| X-12 recorte territorial en cliente | D-35 |
| X-13 notificación de lectura PII | D-36 |
| X-14 contraste AA | D-39 |
