# 06 · Patrones de navegación y entrada de la SPA Angular

Corte: **2026-12-30**. Análisis estático del código de `angular/src/app` (AVISA-PRODUCE).
No se modificó código. Cuando este documento y el código discrepen, manda el código.

---

## 1. Método y alcance

- **Raíz analizada:** `angular/src/app` (SPA Angular standalone, todo `loadComponent` perezoso).
- **Fuentes primarias:**
  - `app.routes.ts` (rutas y redirecciones).
  - `layouts/shell/shell.component.ts` (`ENLACES_NAV`, `enlacesVisibles`, `grupos`, `abrirRegistro`, `abrirAltaActor`, `abrirImportacion`, `alternar*`).
  - `layouts/shell/shell.component.html` (cabecera, barra lateral, paneles montados).
  - `layouts/acceso/acceso.page.ts|html` (login y `volver`).
  - `core/auth/sesion.guard.ts`, `core/auth/sesion.store.ts`.
  - `core/permisos/capacidades.service.ts` (matriz de roles/capacidades).
  - `core/atajos/atajos.service.ts` (Ctrl+K, `/`).
  - `features/importacion/importacion.tipos.ts|service.ts` (menú «Importar» y destinos).
  - Páginas y plantillas de los 30 módulos de `features/`.
- **Método:** lectura de rutas, `ENLACES_NAV`, plantillas y consumidores de `queryParamMap`; búsqueda de `routerLink`, `navigate`, `registrar`, `abrir`, `crear`, `Nuevo`, `Registrar`, `button-primary`.
- **Conteo real:** `app.routes.ts` tiene **46 entradas `path:`** (5 de nivel superior + 41 hijas), no 42. De ellas 2 son redirecciones (`''`→`mapa`, `papelera`→`archivo`), 1 es comodín (`**`→`''`) y 1 es el contenedor del shell (`''`). `ENLACES_NAV` tiene **29 entradas** (28 visibles; `reportes` con `oculto: true`).
- **Nota:** el documento `docs/07_frontend/mapa-sitio.md` describe la misma barra; este informe amplía el análisis de **patrones de entrada**, no lo sustituye.

---

## 2. Inventario de rutas (`app.routes.ts`)

### 2.1 Nivel superior (fuera del shell)

| # | `path` | Componente | Lazy | Guard | `data` | Notas |
|---|--------|-----------|------|-------|--------|-------|
| 1 | `acceso` | `AccesoPage` | sí | `visitanteGuard` | — | Login; si ya hay sesión redirige a `/`. |
| 2 | `formulario-compromisos/:token` | `FormularioPublicoPage` | sí | — | — | Público por token; fuera del shell; sin sesión. |
| 3 | `formulario-multisectorial/:token` | `FormularioPublicoPage` | sí | — | — | Alias del anterior; mismo componente. |
| 4 | `''` | `ShellComponent` | sí | `sesionGuard` | — | Contenedor de las 41 rutas hijas. |
| 5 | `**` | — | — | — | — | Redirige a `''` (y por tanto a `/mapa`). |

### 2.2 Hijas del shell (41)

| # | `path` | Componente | Lazy | Guard | `data` | Redirección / notas |
|---|--------|-----------|------|-------|--------|---------------------|
| 1 | `''` | — | — | — | — | `pathMatch: 'full'`, `redirectTo: 'mapa'`. |
| 2 | `resumen` | `ResumenPage` | sí | — | — | |
| 3 | `bandeja` | `BandejaPage` | sí | — | — | |
| 4 | `busqueda` | `BusquedaPage` | sí | — | — | |
| 5 | `notificaciones` | `NotificacionesPage` | sí | — | — | |
| 6 | `casos` | `CasosPage` | sí | — | — | |
| 7 | `casos/sin-caso` | `DemandasSinCasoPage` | sí | — | — | Declarada antes de `casos/:codigo`. |
| 8 | `casos/:codigo` | `CasoDetallePage` | sí | — | — | Detalle del expediente. |
| 9 | `alertas` | `AlertasPage` | sí | — | — | |
| 10 | `clima-social` | `ClimaSocialPage` | sí | — | — | |
| 11 | `reuniones` | `ReunionesPage` | sí | — | — | |
| 12 | `resultados` | `ResultadosPage` | sí | — | — | |
| 13 | `compromisos` | `CompromisosPage` | sí | — | — | |
| 14 | `acciones-sensibles` | `AccionesSensiblesPage` | sí | — | — | |
| 15 | `compromisos-multisectoriales` | `MultisectorialesPage` | sí | — | — | |
| 16 | `compromisos/validacion` | `ValidacionPage` | sí | — | — | |
| 17 | `mesas` | `MesasPage` | sí | — | — | **Fuera del menú.** |
| 18 | `documentos` | `DocumentosPage` | sí | — | — | |
| 19 | `extraccion` | `ExtraccionPage` | sí | — | `titulo: 'Extracción de mensajes'` | |
| 20 | `archivo` | `ArchivoPage` | sí | — | — | |
| 21 | `papelera` | — | — | — | — | `pathMatch: 'full'`, `redirectTo: 'archivo'`. |
| 22 | `reportes` | `ReportesPage` | sí | — | — | **Oculta en el menú** (`oculto: true`). |
| 23 | `mapa` | `MapaPage` | sí | — | `titulo: 'Panorama territorial'` | **Primera vista** (destino del redirect raíz). |
| 24 | `dashboard` | `DashboardPage` | sí | — | `titulo: 'Dashboard analítico'` | |
| 25 | `red-radar` | `RedRadarPage` | sí | — | `titulo: 'Bandeja RED-RADAR'` | |
| 26 | `matriz-conflictividad` | `MatrizConflictividadPage` | sí | — | `titulo: 'Matriz de conflictividad'` | |
| 27 | `gobierno-sugerencias` | `GobiernoSugerenciasPage` | sí | — | `titulo: 'Archivo de sugerencias'` | |
| 28 | `exportaciones` | `ExportacionesPage` | sí | — | `titulo: 'Exportaciones'` | |
| 29 | `anexos` | `AnexosPage` | sí | — | `titulo: 'Anexos'` | |
| 30 | `administracion/etl` | `EtlPage` | sí | — | `titulo: 'Consola ETL'` | **Sin guard ni chequeo de rol en el componente.** |
| 31 | `administracion` | `AdministracionPage` | sí | — | `titulo: 'Administración'` | Chequeo de rol en el componente (`esAdmin`). |
| 32 | `directorio` | `DirectorioPage` | sí | — | — | **Fuera del menú** (portada visual). |
| 33 | `directorio/personas` | `ActoresPage` | sí | — | `naturalezaFija: 'persona'` | Destino del enlace «Actores». |
| 34 | `directorio/actores` | `ActoresPage` | sí | — | — | **Fuera del menú**; misma vista sin filtro fijo. |
| 35 | `directorio/organizaciones` | `OrganizacionesPage` | sí | — | — | |
| 36 | `directorio/instituciones` | `InstitucionesPage` | sí | — | — | |
| 37 | `directorio/locales` | `LocalesPage` | sí | — | — | |
| 38 | `directorio/autoridades` | `AutoridadesPage` | sí | — | — | |
| 39 | `direccion` | `DireccionPage` | sí | — | — | **Fuera del menú**; se llega desde `/resumen`. |
| 40 | `ayuda` | `AyudaPage` | sí | — | — | **Fuera del menú**; menú de perfil. |
| 41 | `preferencias` | `PreferenciasPage` | sí | — | — | **Fuera del menú**; menú de perfil. |

**Observaciones de rutas:**

- **Ninguna ruta hija tiene guard de rol.** El único guard es `sesionGuard` en el contenedor `''`. El control de acceso por rol es **solo de UI** (visibilidad en `ENLACES_NAV` + chequeos en el componente). `/administracion/etl` no tiene chequeo de rol en el componente: un usuario autenticado puede abrirla por URL.
- `data.titulo` se declara en 10 rutas pero **no se consume** en ningún componente (no hay `Title` service ni lectura de `route.data` en el shell). Es metadato muerto.
- `casos/sin-caso` está antes de `casos/:codigo`, por lo que el orden de rutas es correcto.
- `compromisos/validacion` convive con `compromisos`; el enlace de `compromisos` usa `exacto: true` para no quedar activo en la subruta.

---

## 3. Inventario de la barra lateral (`ENLACES_NAV`)

`ENLACES_NAV` es un arreglo plano; los grupos se forman **por contigüidad** (`grupos()` en `shell.component.ts`). El orden del arreglo es el orden de la barra. La visibilidad se filtra en `enlacesVisibles()`:

```ts
!enlace.oculto &&
(!enlace.soloSiPuedeEliminar || capacidades.puedeEliminar()) &&
(!enlace.soloSiPuedeEditar   || capacidades.puedeEditar()) &&
(!enlace.soloSiEsAdmin       || capacidades.esAdmin())
```

| # | Grupo | Etiqueta | Ruta | Icono | Condición | Visible por defecto |
|---|-------|----------|------|-------|-----------|---------------------|
| 1 | PANORAMA TERRITORIAL | Panorama territorial | `/mapa` | `mapa` | `oculto: false` | sí |
| 2 | PANORAMA TERRITORIAL | Dashboard analítico | `/dashboard` | `analisis` | `oculto: false` | sí |
| 3 | PREVENCIÓN | Casos | `/casos` | `casos` | — | sí |
| 4 | PREVENCIÓN | Alertas tempranas | `/alertas` | `alertas` | — | sí |
| 5 | PREVENCIÓN | Bandeja RED-RADAR | `/red-radar` | `alertas` | `oculto: false` | sí |
| 6 | PREVENCIÓN | Matriz de conflictividad | `/matriz-conflictividad` | `casos` | `oculto: false` | sí |
| 7 | PREVENCIÓN | Clima social | `/clima-social` | `analisis` | `oculto: false` | sí |
| 8 | INTERVENCIÓN | Reporte de actividad | `/reportes` | `actividad` | `oculto: true` | **no** |
| 9 | INTERVENCIÓN | Actores | `/directorio/personas` | `actores` | — | sí |
| 10 | INTERVENCIÓN | Organizaciones | `/directorio/organizaciones` | `organizaciones` | — | sí |
| 11 | INTERVENCIÓN | Instituciones | `/directorio/instituciones` | `instituciones` | — | sí |
| 12 | INTERVENCIÓN | Autoridades y agentes | `/directorio/autoridades` | `instituciones` | — | sí |
| 13 | INTERVENCIÓN | Locales | `/directorio/locales` | `mapa` | `oculto: false` | sí |
| 14 | INTERVENCIÓN | Reuniones | `/reuniones` | `reloj` | `oculto: false` | sí |
| 15 | INTERVENCIÓN | Productos del diálogo | `/resultados` | `check` | `oculto: false` | sí |
| 16 | SEGUIMIENTO | Compromisos | `/compromisos` | `compromisos` | `exacto: true` | sí |
| 17 | SEGUIMIENTO | Acciones sensibles | `/acciones-sensibles` | `alertas` | `exacto: true` | sí |
| 18 | SEGUIMIENTO | Compromisos multisectoriales | `/compromisos-multisectoriales` | `organizaciones` | `exacto: true` | sí |
| 19 | SEGUIMIENTO | Validación de compromisos | `/compromisos/validacion` | `check` | `exacto: true` | sí |
| 20 | GESTIÓN DE IYC | Documentos | `/documentos` | `documentos` | `oculto: false` | sí |
| 21 | GESTIÓN DE IYC | Extracción de mensajes | `/extraccion` | `bandeja` | `soloSiPuedeEditar: true` | según rol |
| 22 | GESTIÓN DE IYC | Archivo de sugerencias | `/gobierno-sugerencias` | `analisis` | — | sí |
| 23 | GESTIÓN DE IYC | Plantillas | `/exportaciones` | `documentos` | — | sí |
| 24 | GESTIÓN DE IYC | Anexos | `/anexos` | `documentos` | — | sí |
| 25 | MI ESPACIO | Resumen operativo | `/resumen` | `cuadricula` | — | sí |
| 26 | MI ESPACIO | Bandeja de trabajo | `/bandeja` | `bandeja` | — | sí |
| 27 | MI ESPACIO | Archivo | `/archivo` | `archivo` | `soloSiPuedeEliminar: true` | según rol |
| 28 | ADMINISTRACIÓN | Administración | `/administracion` | `ajustes` | `soloSiEsAdmin: true` | según rol |
| 29 | ADMINISTRACIÓN | Consola ETL | `/administracion/etl` | `actividad` | `soloSiEsAdmin: true` | según rol |

**Cómo se renderiza (`shell.component.html`):**

- `@for (grupo of grupos())` → `<div class="sidebar-label">` + `<nav>` con un `<a class="side-nav" [routerLink]="enlace.ruta" routerLinkActive="selected" [routerLinkActiveOptions]="{ exact: enlace.exacto ?? false }">`.
- Todos los enlaces de la barra son **navegación directa** (`routerLink`), sin submenús ni paneles.
- La cabecera (`.avisa-header`) es independiente de la barra y contiene: marca (`/mapa`), selector de **Ámbito**, búsqueda (`/busqueda`), `+ Nuevo`, `Importar`, notificaciones (`/notificaciones`) y menú de perfil.

**Banderas de visibilidad:** `oculto`, `exacto`, `soloSiPuedeEditar`, `soloSiPuedeEliminar`, `soloSiEsAdmin`. No existe `soloSiEsDireccion` ni `soloSiEsAltaDireccion` en `ENLACES_NAV`.

---

## 4. Hallazgos de entrada / launcher

### 4.1 Primera vista tras el login

- `sesionGuard` guarda `volver` (`estado.url`) y redirige a `/acceso?volver=…`.
- `AccesoPage.enviar()` navega a `volver` (si empieza por `/`) o a `/`.
- `/` redirige a `/mapa` (`{ path: '', pathMatch: 'full', redirectTo: 'mapa' }`).
- **Primera vista = `/mapa` (Panorama territorial) para todos los roles.** No hay home dependiente de rol.

### 4.2 ¿Existe una «página principal con botones grandes»?

**No.** La primera vista (`/mapa`) es un **tablero/mapa**, no un launcher:

- Cabecera con «Aplicar ámbito» / «Recargar».
- 4 KPIs (`executive-kpis`).
- Mapa Leaflet con capas y coropletas.
- Tabla de «Casos priorizados» con enlace a `/casos/:codigo`.
- Drawer de ficha de distrito.

Su única navegación es a `/casos/:codigo` (casos priorizados). **No enlaza a `/casos` filtrado por región**, aunque `docs/07_frontend/mapa-sitio.md` afirma que «el panorama abre el listado de casos ya filtrado por región»: en el código actual no existe ese enlace.

La única página con **tarjetas grandes tipo launcher** es `/directorio` (`DirectorioPage`): 3 tarjetas (`Actores`, `Organizaciones`, `Locales`) con icono, descripción y botón «Abrir matriz». Pero:

- **No está en `ENLACES_NAV`**; solo se alcanza por URL (`/directorio`).
- No es la primera vista.
- Sus tarjetas apuntan a `/directorio/personas`, `/directorio/organizaciones` y `/directorio/locales` (no a `/directorio/instituciones` ni `/directorio/autoridades`).

### 4.3 Páginas de aterrizaje por sección

No hay una convención única; conviven varias superficies «tipo portada»:

| Superficie | Tipo | Enlaces que ofrece |
|-----------|------|--------------------|
| `/mapa` | Tablero + mapa | Solo `/casos/:codigo` (priorizados). |
| `/dashboard` | Tablero analítico | **Ninguno** (solo impresión). |
| `/resumen` | Resumen operativo con 3 etapas | `acciones` por etapa: Prevención → `/alertas`, `/clima-social`, `/reuniones`; Gestión → `/casos`, `/bandeja`, `/compromisos`; Seguimiento → `/reportes`, `/documentos`, `/direccion`. Además «Ver todas/todos» → `/alertas`, `/compromisos`. |
| `/direccion` | Resumen de Dirección | `stat-card` → `/casos`, `/alertas`, `/compromisos`; enlaces de desglose → `/casos?region=…`. |
| `/bandeja` | Tablero Kanban | Toolbar «Pantallas completas» → `/alertas`, `/compromisos`, `/casos/sin-caso`; tarjetas → `rutaEntidad` (`/alertas`, `/compromisos`, `/casos/sin-caso`, `/casos/:codigo`). |
| `/reuniones` | Listado | «Ver resultados» → `/resultados`. |
| `/resultados` | Listado | «Cargar lista de asistencia» → `/directorio/actores`; «Ver todos los documentos» → `/documentos`; filas → `/casos/:codigo`. |
| `/directorio` | Launcher (3 tarjetas) | `/directorio/personas`, `/directorio/organizaciones`, `/directorio/locales`. |
| `/busqueda` | Búsqueda global | Resultados → ficha o listado filtrado (`/casos/:codigo`, `/alertas?abrir=`, `/compromisos?abrir=`, `/documentos?abrir=`, `/directorio/actores?abrir=`, `/casos/sin-caso?q=`). |
| `/notificaciones` | Bandeja de avisos | Enlace por fila → `/casos/:codigo` o sección (`/alertas`, `/compromisos`, `/documentos`, `/casos`). |

### 4.4 Comportamiento de los botones principales del shell

| Botón | Patrón | Destino / efecto |
|-------|--------|------------------|
| Enlaces de la barra lateral | **Navegación directa** (`routerLink`) | Ruta del enlace. |
| Marca «AVISA» | Navegación directa | `/mapa`. |
| Búsqueda (lupa) | Navegación directa | `/busqueda` (también Ctrl+K). |
| Notificaciones (campana) | Navegación directa | `/notificaciones`. |
| Selector de **Ámbito** | **Dropdown** (menú `role="menu"`) | No navega; fija `SectorService.fijar(id)` y las vistas reaccionan. |
| `+ Nuevo` | **Dropdown** | Navega con `?registrar=` **o** abre un panel montado en el shell (`ActorPanelAltaComponent`). |
| `Importar` | **Dropdown** | Abre un panel montado en el shell (`ImportarPanelComponent`); la estrategia `delegar` navega a `/compromisos`. |
| Perfil (avatar) | **Dropdown** | `/preferencias`, `/ayuda`, «Cerrar sesión» → `/acceso`. |

**Conclusión:** el comportamiento **no es homogéneo**. Conviven tres patrones en la misma cabecera: enlace directo, dropdown que navega y dropdown que abre un panel montado. La barra lateral sí es homogénea (todo enlace directo).

---

## 5. Mapa de entrada de creación / registro

### 5.1 Disparadores del shell

| Disparador | Mecanismo | Destino / efecto |
|-----------|-----------|------------------|
| `+ Nuevo` → **Caso** | `abrirRegistro('caso')` → `router.navigate(['/casos'], { queryParams: { registrar: 'caso' } })` | `/casos?registrar=caso`; `CasosPage` abre el panel de alta y limpia el query param. |
| `+ Nuevo` → **Demanda** | `abrirRegistro('demanda')` → `router.navigate(['/casos', codigo], { queryParams: { registrar: 'demanda' } })` | Solo habilitado si `codigoCasoActual()` (ruta `/casos/:codigo`); si no, `disabled` con título «requiere caso». `CasoDetallePage` abre `altaDemanda()`. |
| `+ Nuevo` → **Compromiso** | `abrirRegistro('compromiso')` → `/compromisos?registrar=compromiso` | `CompromisosPage` abre el panel de alta. |
| `+ Nuevo` → **Alerta temprana** | `abrirRegistro('alerta')` → `/alertas?registrar=alerta` | `AlertasPage` abre el panel de alta. |
| `+ Nuevo` → **Clima social** | `abrirRegistro('clima')` → `router.navigateByUrl('/clima-social')` | **Sin query param**; la vista no abre nada automáticamente. |
| `+ Nuevo` → **Actor** (persona) | `abrirAltaActor('persona')` → `altaActor.set('persona')` | Monta `ActorPanelAltaComponent` en el shell (sin navegar). |
| `+ Nuevo` → **Organización** (razón social) | `abrirAltaActor('organizacion')` | Monta `ActorPanelAltaComponent` (naturaleza organización). |
| `+ Nuevo` → **Institución** (entidad pública) | `abrirAltaActor('institucion')` | Monta `ActorPanelAltaComponent` con `tipoInicial = TIPO_ACTOR_PUBLICO`. |
| `+ Nuevo` → **Lista de asistencia** (padrón) | `abrirImportacion('asistencia')` | Monta `ImportarPanelComponent` (estrategia `padron`). |
| `+ Nuevo` → **Boletín** | `disabled` | «Requiere tabla y endpoint de boletines». |
| `Importar` → tipo | `abrirImportacion(tipo)` | Monta `ImportarPanelComponent`; `api`/`padron` se resuelven en el panel; `delegar` (matriz) navega a `/compromisos`. |

> `puedeRegistrar = capacidades.puedeEditar`. Si el rol no escribe, `+ Nuevo` e `Importar` no se renderizan y los métodos `abrirRegistro`/`abrirAltaActor`/`abrirImportacion` retornan sin hacer nada.

### 5.2 Botones «Nuevo/Registrar» por página

| Página | Botón | Mecanismo | Destino / efecto |
|--------|-------|-----------|------------------|
| `/compromisos` | «Registrar compromiso» (`button-primary`) | `abrirAlta()` | Panel lateral de alta. |
| `/documentos` | «Registrar documento» (`button-primary`) | `abrirAlta()` | Panel lateral de alta. |
| `/gobierno-sugerencias` | «Registrar sugerencia» (`button-primary`) | `abrirAlta()` | Panel/formulario de alta. |
| `/clima-social` | «Nuevo clima social» (`button-primary`) | `abrirCrear()` | Modal de creación. |
| `/acciones-sensibles` | «Nueva acción sensible» (`button-primary`) | `altaAbierta.set(true)` | Drawer `app-alta-seguimiento`. |
| `/compromisos-multisectoriales` | «Nuevo compromiso multisectorial» (`button-primary`) | `altaAbierta.set(true)` | Drawer `app-alta-seguimiento`. |
| `/casos` | **No hay botón** | — | Solo por `+ Nuevo` o `?registrar=caso`. |
| `/alertas` | **No hay botón** | — | Solo por `+ Nuevo` o `?registrar=alerta`. |
| `/directorio/personas` y `/directorio/actores` | **No hay botón** (comentario explícito: «El alta se ofrece desde el encabezado del shell») | — | Solo por `+ Nuevo` → Actor/Organización/Institución. |
| `/reuniones` | **No hay botón de alta en cabecera** | `abrirModalReunion()` desde fila/evento | Modal `app-reunion-modal`. |
| `/mesas` | «Abrir reunión» | `abrirReunion()` | Modal `app-reunion-modal`. |
| `/resultados` | «Cargar lista de asistencia» / «Procesar con IA» | `abrirLista()` / `procesarConIa()` | Modal / acción. |
| `/administracion` | «Nuevo parámetro», «Nuevo tipo de archivo», «Crear cuenta» | `abrirNuevo()` / `abrirFormulario()` | Formularios inline. |

### 5.3 Query params como mecanismo de entrada

| Query param | Consumidores | Origen típico |
|-------------|--------------|---------------|
| `?registrar=` | `casos` (`caso`), `alertas` (`alerta`), `compromisos` (`compromiso`), `caso-detalle` (`demanda`), `documentos` (`documento`) | `+ Nuevo` del shell. |
| `?abrir=` | `alertas` (código), `compromisos` (id/código), `documentos` (id), `directorio/actores` (uid) | Búsqueda global, notificaciones, enlaces de duplicados. |
| `?crear=1` | `clima-social` | Botón «Crear nuevo Clima Social» del panel de compromiso. |
| `?q=` | `casos`, `alertas`, `busqueda`, `directorio/actores`, `documentos`, `casos/sin-caso`, etc. | Búsqueda global y enlaces de relación. |
| `?alcance=`, `?regiones=`, `?region=`, `?sinregion=`, `?ver=anulados`, `?espacio=mesas`, `?tipo=`, `?estado=`, `?abiertos=`, `?sinCaso=`, `?caso=`, `?pagina=`, `?tamano=`, `?sort=`, `?orden=` | Listados | Filtros y enlaces cruzados. |

### 5.4 Formularios públicos por token

- `/formulario-compromisos/:token` y `/formulario-multisectorial/:token` → `FormularioPublicoPage` (mismo componente).
- Fuera del shell, sin `sesionGuard`, la única credencial es el token del enlace.
- No tienen enlace desde la navegación interna; se distribuyen por enlace externo.

### 5.5 Enlaces profundos (deep links) relevantes

- `/casos/:codigo` (expediente).
- `/alertas?abrir=CODIGO`, `/compromisos?abrir=id`, `/documentos?abrir=id`, `/directorio/actores?abrir=uid`.
- `/directorio/actores?q=…` (desde la ficha del caso).
- `/clima-social?crear=1` (desde el panel de compromiso).
- `/casos?espacio=mesas` (switch Casos/Mesas).

### 5.6 Puntos de entrada alternativos

- `/bandeja` (toolbar «Pantallas completas» y tarjetas).
- `/resumen` (acciones por etapa).
- `/direccion` (stat-cards).
- `/dashboard` (sin enlaces salientes).
- `/busqueda` (resultados enlazados).
- `/notificaciones` (enlace por fila).
- `/directorio` (launcher de 3 tarjetas).

---

## 6. Inconsistencias de navegación

| # | Inconsistencia | Evidencia | Impacto |
|---|----------------|-----------|---------|
| 1 | **Primera vista no es un launcher** | `/` → `/mapa`; `/mapa` es tablero/mapa sin botones de sección. | No hay «página principal con botones grandes»; el usuario aterriza en un tablero. |
| 2 | **La única portada tipo launcher está oculta** | `/directorio` tiene 3 tarjetas grandes pero no está en `ENLACES_NAV`. | Patrón de launcher existe pero es inalcanzable desde el menú. |
| 3 | **Botones del shell con 3 comportamientos distintos** | Barra = enlace directo; `+ Nuevo`/`Importar` = dropdown que navega o monta panel; Ámbito = dropdown que filtra. | Comportamiento no homogéneo; el usuario no puede predecir si un botón navega, abre menú o abre panel. |
| 4 | **`+ Nuevo` → Clima social no usa `?registrar=`** | `abrirRegistro('clima')` hace `navigateByUrl('/clima-social')` sin query param; el resto sí usa `?registrar=`. | Inconsistencia; la vista no abre el formulario automáticamente. |
| 5 | **`?registrar=documento` sin disparador en el shell** | `DocumentosPage` consume `registrar=documento`, pero `abrirRegistro` solo emite `caso/alerta/compromiso/demanda/clima`. | Query param huérfano; solo se usa si alguien construye la URL. |
| 6 | **Creación repartida entre shell y páginas** | Casos/Alertas/Actores solo por shell; Compromisos/Documentos/Sugerencias/Clima/Acciones/Multisectoriales tienen botón propio. | Dos modelos de creación conviven; el usuario debe saber dónde buscar «Nuevo». |
| 7 | **Rutas duplicadas de actores** | `/directorio/personas` (ActoresPage con `naturalezaFija: 'persona'`) y `/directorio/actores` (ActoresPage sin filtro). | Dos URLs para la misma vista; el menú usa `personas`, la búsqueda y la ficha del caso usan `actores`. |
| 8 | **Organizaciones vs Instituciones** | `/directorio/organizaciones` (`OrganizacionesPage`) y `/directorio/instituciones` (`InstitucionesPage`) conviven; el catálogo de importación mapea `actores-instituciones` a `/directorio/organizaciones`. | Tres representaciones del mismo concepto (organización pública) en rutas, menú e importación. |
| 9 | **Alias de formulario público** | `/formulario-compromisos/:token` y `/formulario-multisectorial/:token` → mismo componente. | Dos URLs públicas equivalentes. |
| 10 | **Ruta oculta en el menú** | `/reportes` con `oculto: true`; sigue viva por URL y enlazada desde `/resumen`. | Pantalla «fantasma»: accesible por enlace pero no por barra. |
| 11 | **Rutas fuera del menú sin entrada visible** | `/mesas`, `/direccion`, `/directorio`, `/directorio/actores`, `/casos/sin-caso`, `/casos/:codigo`, `/busqueda`, `/notificaciones`, `/ayuda`, `/preferencias`. | Dependen de enlaces contextuales; algunas solo se alcanzan desde una vista concreta. |
| 12 | **Etiqueta ≠ título de página** | «Plantillas» → `/exportaciones` (título «Exportaciones»); «Archivo de sugerencias» → `/gobierno-sugerencias`; «Productos del diálogo» → `/resultados` (título «Resultados»); «Actores» → `/directorio/personas`. | Fricción de orientación; el usuario lee un nombre en el menú y otro en la página. |
| 13 | **`/administracion/etl` sin control de rol en el componente** | `EtlPage` no usa `CapacidadesService`; solo está oculta en el menú (`soloSiEsAdmin`). | Un usuario autenticado puede abrirla por URL. |
| 14 | **`data.titulo` no se consume** | 10 rutas declaran `data: { titulo }`; ningún componente lo lee. | Metadato muerto; no hay título de pestaña ni breadcrumb automático. |
| 15 | **El mapa no enlaza al listado filtrado** | `mapa.page.html` solo enlaza a `/casos/:codigo`; `mapa-sitio.md` afirma que abre `/casos` filtrado por región. | Documentación y código discrepan; el «panorama» no es puerta de entrada al listado. |
| 16 | **Módulos fuera de alcance visibles en la barra** | «Bandeja RED-RADAR» (el propio texto dice que el conector no existe), «Matriz de conflictividad» (Anexo 15), «Archivo de sugerencias», «Plantillas», «Anexos», «Consola ETL». | Ruido en la navegación principal; módulos experimentales o de soporte compiten con el flujo operativo. |
| 17 | **`exacto` solo en 4 enlaces** | `compromisos`, `acciones-sensibles`, `compromisos-multisectoriales`, `compromisos/validacion`. | Necesario por el solapamiento `/compromisos` vs `/compromisos/validacion`; el resto usa el comportamiento por defecto. |
| 18 | **Menú de perfil con enlaces fuera de la barra** | `/preferencias` y `/ayuda` solo están en el dropdown de perfil. | Navegación «transversal» separada de la barra. |
| 19 | **Búsqueda y notificaciones fuera de la barra** | Iconos en la cabecera (`/busqueda`, `/notificaciones`). | Correcto como accesos globales, pero no forman parte del modelo de grupos. |
| 20 | **`/casos/sin-caso` sin entrada en la barra** | Solo se llega desde `/bandeja` (toolbar y tarjetas) y desde búsqueda. | Pantalla operativa sin acceso directo desde el menú. |

---

## 7. Agrupación de la IA por intención

### 7.1 Taxonomía actual (7 grupos, 29 entradas)

| Grupo actual | Entradas |
|--------------|----------|
| PANORAMA TERRITORIAL | Panorama territorial, Dashboard analítico |
| PREVENCIÓN | Casos, Alertas tempranas, Bandeja RED-RADAR, Matriz de conflictividad, Clima social |
| INTERVENCIÓN | Reporte de actividad (oculto), Actores, Organizaciones, Instituciones, Autoridades y agentes, Locales, Reuniones, Productos del diálogo |
| SEGUIMIENTO | Compromisos, Acciones sensibles, Compromisos multisectoriales, Validación de compromisos |
| GESTIÓN DE IYC | Documentos, Extracción de mensajes, Archivo de sugerencias, Plantillas, Anexos |
| MI ESPACIO | Resumen operativo, Bandeja de trabajo, Archivo |
| ADMINISTRACIÓN | Administración, Consola ETL |

### 7.2 Taxonomía propuesta (Entrada / Repositorios / Análisis / Productos)

| Intención propuesta | Qué debería contener (según el código actual) |
|---------------------|-----------------------------------------------|
| **Entrada** (ingesta y registro) | `+ Nuevo` (Caso, Demanda, Compromiso, Alerta, Clima social, Actor/Organización/Institución), `Importar` (Casos, Directorio, Asistencia, Compromisos, Matriz), `/extraccion` (WhatsApp/correo), `/documentos` (carga documental), formularios públicos por token. |
| **Repositorios** (consulta y custodia) | `/casos`, `/alertas`, `/compromisos`, `/acciones-sensibles`, `/compromisos-multisectoriales`, `/compromisos/validacion`, `/clima-social`, `/reuniones`, `/mesas`, `/resultados`, `/directorio/*` (personas, organizaciones, instituciones, autoridades, locales), `/documentos`, `/archivo`, `/anexos`, `/gobierno-sugerencias`. |
| **Análisis** (lectura y síntesis) | `/mapa`, `/dashboard`, `/resumen`, `/direccion`, `/red-radar`, `/matriz-conflictividad`, `/busqueda`, `/notificaciones`. |
| **Productos** (salidas y artefactos) | `/exportaciones` (Plantillas), `/reportes`, `/anexos`, `/resultados` (productos del diálogo), `/clima-social` (reporte), `/gobierno-sugerencias` (sugerencias), `/direccion` (hoja imprimible). |
| **Transversal** (soporte) | `/preferencias`, `/ayuda`, `/administracion`, `/administracion/etl`, `/acceso`. |

### 7.3 Distancia entre la IA actual y la propuesta

| Grupo actual | Intención(es) que mezcla | Observación |
|--------------|--------------------------|-------------|
| PANORAMA TERRITORIAL | Análisis | Coherente con «Análisis». |
| PREVENCIÓN | Repositorios + Análisis | Mezcla listados operativos (`/casos`, `/alertas`) con tableros (`/red-radar`, `/matriz-conflictividad`) y un reporte (`/clima-social`). |
| INTERVENCIÓN | Repositorios + Productos | Mezcla directorio (repositorio) con `/resultados` (producto) y `/reportes` (producto, oculto). |
| SEGUIMIENTO | Repositorios | Coherente con «Repositorios», pero es un subdominio del ciclo de compromisos. |
| GESTIÓN DE IYC | Entrada + Repositorios + Productos | Mezcla `/extraccion` (entrada), `/documentos` (repositorio), `/gobierno-sugerencias` (producto), `/exportaciones` (producto), `/anexos` (producto). |
| MI ESPACIO | Análisis + Repositorios + Transversal | Mezcla `/resumen` (análisis), `/bandeja` (repositorio operativo), `/archivo` (repositorio). |
| ADMINISTRACIÓN | Transversal | Coherente con «Transversal». |

**Conclusión de IA:** la taxonomía actual está organizada por **etapa del ciclo de conflicto** (prevención → intervención → seguimiento) y por **área de trabajo** (gestión de IyC, mi espacio), no por **intención funcional** (entrada / repositorio / análisis / producto). La propuesta exige:

1. Sacar la **creación** (`+ Nuevo`, `Importar`, `/extraccion`) de la barra y llevarla a una **Entrada** única.
2. Separar **listados/repositorios** de **tableros analíticos** (hoy conviven en PREVENCIÓN y PANORAMA).
3. Mover **salidas** (`/exportaciones`, `/reportes`, `/anexos`, `/resultados`) a **Productos**.
4. Dejar **Transversal** para preferencias, ayuda y administración.
5. Resolver duplicados de directorio (`personas`/`actores`, `organizaciones`/`instituciones`) antes de fijar el grupo «Repositorios».

---

## 8. Navegación por rol

### 8.1 Fuente de verdad de capacidades

`CapacidadesService` (`core/permisos/capacidades.service.ts`) replica la matriz de `core.roles`:

- `esAdmin` → rol `administrador`.
- `puedeEditar` → `administrador`, `direccion_oaipcs`, `sectorista`, `servicio_agente`, `analista_cualitativo`, `curador_politica`.
- `puedeEliminar` → `administrador`, `sectorista`.
- `puedeAnularAlertas` → `puedeEliminar` **o** `direccion_oaipcs`.
- `esDireccion` / `esDirectora` → `administrador`, `direccion_oaipcs`, `alta_direccion`.
- `esAltaDireccion` → `alta_direccion`.
- `puedeVerSeguimiento` → todos los roles internos (no `externo_publico`).
- `puedeEscribirSeguimiento` → `administrador`, `direccion_oaipcs`, `sectorista`.
- `puedeGenerarPropuestaIA` → `administrador`, `direccion_oaipcs`, `sectorista`, `analista_cualitativo`.
- `puedeVerTableroPolitico` → `administrador`, `direccion_oaipcs`, `alta_direccion`, `sectorista`.
- `puedeReabrirTerminal` / `puedeMarcarPriorizado` → `administrador`, `direccion_oaipcs`.
- `puedeVerPii` → `true` (protección desactivada temporalmente).
- `formatosExportacion` → sectorista sin perfil de dirección: `excel`, `pdf`; resto: `json`, `excel`, `pdf`.
- `maxClasificacion` → por rol (1…3).

### 8.2 Cómo se aplica a la navegación

| Mecanismo | Dónde | Efecto |
|-----------|-------|--------|
| `ENLACES_NAV` + `enlacesVisibles()` | `shell.component.ts` | Oculta enlaces según `soloSiPuedeEditar`, `soloSiPuedeEliminar`, `soloSiEsAdmin`, `oculto`. |
| `puedeRegistrar = capacidades.puedeEditar` | `shell.component.html` | Oculta `+ Nuevo` e `Importar` completos si el rol no escribe. |
| Chequeos en componentes | `AdministracionPage` (`esAdmin`), `ArchivoPage` (`puedeAnularAlertas`), `ExtraccionPage` (`puedeExtraer`), `CasosPage`/`AlertasPage`/`CompromisosPage` (`puedeEditar`), etc. | Muestran «Acceso restringido» o deshabilitan acciones. |
| `puedeVerPapelera` | `shell.component.ts` | Señal expuesta; el enlace «Archivo» ya usa `soloSiPuedeEliminar`. |
| `esDireccion` / `esAltaDireccion` | Vistas de alertas, tablero político, etc. | No afectan la visibilidad de `ENLACES_NAV`. |

### 8.3 ¿El home/menú se adapta por rol?

- **Home:** no. Todos los roles aterrizan en `/mapa`. No hay redirección por rol.
- **Menú:** solo se **ocultan** enlaces; no se **reordenan** ni se **sustituyen** por un home distinto. Los grupos son fijos.
- **Rutas:** no hay guards de rol; la protección es de UI + RLS del backend. `/administracion/etl` no tiene chequeo en el componente.
- **Efecto práctico por rol:**
  - `externo_publico`: no debería entrar al shell (solo formulario público por token), pero `sesionGuard` solo exige sesión; si tuviera sesión, vería la barra completa salvo `extraccion`/`archivo`/`administracion`.
  - `consulta_lectura` / `auditor`: ven toda la barra excepto `extraccion`, `archivo`, `administracion`; no ven `+ Nuevo`/`Importar`.
  - `sectorista`: ve `extraccion` y `archivo`; ve `+ Nuevo`/`Importar`; no ve `administracion`.
  - `direccion_oaipcs`: ve `+ Nuevo`/`Importar`; no ve `archivo` (porque `puedeEliminar` es false, aunque `puedeAnularAlertas` es true); no ve `administracion`.
  - `alta_direccion`: solo lectura; no ve `+ Nuevo`/`Importar`, `extraccion`, `archivo`, `administracion`.
  - `administrador`: ve todo.

---

## 9. Preguntas abiertas

1. **¿La «página principal con botones grandes» es un requisito nuevo o debe reemplazar a `/mapa` como primera vista?** Hoy `/mapa` es tablero/mapa y no tiene botones de sección. ¿Se crea un launcher nuevo en `/` o se convierte `/mapa` en launcher?
2. **¿Qué pasa con `/directorio`?** Es el único launcher existente (3 tarjetas) pero está fuera del menú. ¿Se promueve a entrada de «Repositorios» o se elimina en favor de enlaces directos?
3. **¿Se unifican `/directorio/personas` y `/directorio/actores`?** ¿Cuál es la URL canónica? ¿Y `/directorio/organizaciones` vs `/directorio/instituciones`?
4. **¿La creación debe vivir solo en el shell (`+ Nuevo`) o también en cada página?** Hoy conviven ambos modelos (Casos/Alertas solo shell; Compromisos/Documentos/Sugerencias/Clima/Acciones/Multisectoriales con botón propio).
5. **¿Se estandariza `?registrar=` para todos los tipos?** Falta `clima` (navega sin param) y `documento` (consumidor sin disparador).
6. **¿`/administracion/etl` debe tener guard/chequeo de rol?** Hoy solo está oculta en el menú.
7. **¿Qué módulos fuera de alcance deben seguir en la barra?** RED-RADAR (sin conector), Matriz de conflictividad (Anexo 15), Archivo de sugerencias, Plantillas, Anexos, Consola ETL.
8. **¿`/reportes` vuelve al menú o se retira definitivamente?** Está `oculto: true` pero enlazado desde `/resumen`.
9. **¿`/mesas` debe estar en el menú?** Hoy solo se alcanza desde `/casos/:codigo` y desde el switch `espacio=mesas`.
10. **¿`/casos/sin-caso` debe tener entrada propia?** Hoy solo desde `/bandeja` y búsqueda.
11. **¿Se usa `data.titulo` para título de pestaña/breadcrumb o se elimina?** Hoy es metadato muerto.
12. **¿El menú debe adaptarse por rol (reordenar/secciones propias) o basta con ocultar enlaces?** Hoy solo oculta.
13. **¿`/mapa` debe enlazar a `/casos` filtrado por región?** `mapa-sitio.md` lo afirma, pero el código no lo implementa.
14. **¿Cómo se mapea la taxonomía propuesta a los grupos actuales?** ¿Se mantienen los 7 grupos como subgrupos de Entrada/Repositorios/Análisis/Productos o se reemplazan por 4 grupos raíz?
15. **¿Los formularios públicos por token (`/formulario-compromisos/:token`, `/formulario-multisectorial/:token`) deben unificarse en una sola URL?**

> **Decisiones 2026-12-30 relacionadas:** el **nuevo shell reemplaza al actual** (no convivencia por feature flag); D-05 (un rol por sesión); D-10 (TAB-03/04/05 fuera de scope por ahora); D-11 (login institucional SVC-09 para después); D-09 (clasificación 1–3 como está).

---

## 10. Oportunidades derivadas

Mapeo de los hallazgos F3 de este documento a las oportunidades de `00_diagnostics.md` §8.

| Hallazgo (06) | Oportunidad (00 §8) |
|---|---|
| Primera vista no es launcher | C-01 |
| Único launcher (`/directorio`) oculto | C-04 |
| Botones del shell con 3 comportamientos | C-02 |
| Creación repartida shell/página | C-23 |
| `+ Nuevo` → Clima social sin `?registrar=` | C-10 |
| `?registrar=documento` sin disparador | C-09 |
| Rutas duplicadas `personas`/`actores` | C-05 |
| `organizaciones` vs `instituciones` | C-06 |
| Alias de formulario público | C-07 |
| `/reportes` oculta | C-19 |
| Rutas fuera del menú | C-19, C-29 |
| Etiqueta ≠ título | C-20 |
| `/administracion/etl` sin guard | C-15 |
| `data.titulo` no consumido | C-13 |
| `/mapa` no enlaza a `/casos` filtrado | C-21 |
| Módulos fuera de alcance visibles | C-18, C-31 |
| `exacto` solo en 4 enlaces | C-14 |
| Perfil/búsqueda/notificaciones fuera de la barra | C-30 |
| `/casos/sin-caso` sin entrada | C-29 |
| IA por etapa vs por intención | C-03 |
| Home/menú no dependiente del rol | C-16, C-17, C-33 |
| `?abrir=` parcial | C-11 |
| `?q=` | C-12 |
| `?alta=` | C-24 |
| Breadcrumbs / back navigation | C-25 |
| Enlace «Inicio»/launcher en shell | C-26 |
| Launcher por rol | C-27 |
