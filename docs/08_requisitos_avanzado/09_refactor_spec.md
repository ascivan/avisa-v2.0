# 09 — Especificación de arranque del refactoring (branch `avisa-diego`)

**Fecha:** 2026-12-30
**Rama:** `avisa-diego` (actualizada a `edbc0bd`, base `ascivan-main`)
**Insumos:** `00_diagnostics.md` (§4 cuadro actualizado, §8 oportunidades), `04_db_interrelationships.md`, `05_ui_modal_patterns.md`, `06_ui_navigation_patterns.md`, `07_patterns_synthesis.md`.

---

## 1. Objetivo y principios

Aplicar de forma incremental los tres patrones deducidos:

- **F1 — asignación multi-padre / polimórfica** (datos): compromisos, documentos, demandas, alertas, eventos y reuniones pueden colgar de varios padres opcionales.
- **F2 — modal canónico único por entidad** (UI): un solo componente de alta/edición reutilizado desde cualquier punto, con herencia de contexto.
- **F3 — navegación/entrada homogénea** (UI): launcher de botones grandes + shell por intención (Entrada / Repositorios / Análisis / Productos).

**Principios de ejecución:**
1. **Incremental, no big-bang:** cada corte deja el sistema funcionando.
2. **Migraciones aditivas e idempotentes:** `migration/NNN_*.sql`, registradas en `core.migracion_log`, con rollback documentado.
3. **Compatibilidad hacia atrás:** primero nullable/columna nueva, luego backfill, luego `NOT NULL`/CHECK.
4. **Feature flags** para cambios de UI que alteren flujos (excepción: el nuevo shell reemplaza al actual, sin feature flag).
5. **Sin regresiones:** typecheck + tests + migración aplicada en copia antes de mergear.
6. **No mezclar** cambios de datos, UI y API en un mismo commit.

---

## 2. Decisiones cerradas (2026-12-30)

Todas las decisiones D-01…D-15 quedaron **resueltas** por el usuario el 2026-12-30. La columna «Decisión» es la fuente de verdad para los slices.

| # | Decisión | Opciones evaluadas | Decisión definitiva | Impacto | Fuente |
|---|---|---|---|---|---|
| D-01 | Estados del caso (H-43) | `Activo` vs `Abierto`; agregar `En seguimiento`; ¿`Anulado` es estado o anulación lógica? | **Resuelta:** quedan como en la versión vigente (no cambiar `cat_estados_caso`) | `cat_estados_caso`, máquina de estados, UI | 00 §6, 01 §3.4.1 |
| D-02 | Modelo de compromisos | 4 estados (base viva / `COMPROMISOS_TRES_CLASES.md`) vs 5 (v10 §20.1) | **Resuelta:** quedan como en la versión vigente (4 estados; no migrar a 5) | `cat_estados_compromiso`, `cat_estados_hito`, UI | 00 §6, 01 §3.4.2 |
| D-03 | `compromiso ↔ reunión` | 1:N (`compromisos.reunion_id`) vs N:M (puente `compromiso_reunion`) | **Resuelta:** N:1 (un compromiso por reunión) → mantener `core.compromisos.reunion_id`; **no** crear puente N:M | DDL, API, selector de destino | 04 §8 |
| D-04 | PII desactivada | ¿Decisión vigente de producto o deuda técnica? | **Resuelta:** PII queda como deuda (no reactivar enmascarado/auditoría ahora) | `puedeVerPii`, enmascarado, auditoría | 00 §6, 02 §3.5 |
| D-05 | Rol único vs unión de roles | ERS §6.1 «un rol por sesión» vs `roles().some(...)` | **Resuelta:** un rol por sesión; `direccion_oaipcs` puede anular alertas | `CapacidadesService`, RLS | 00 §6, 02 §3.5 |
| D-06 | `direccion_oaipcs` anula alertas | ¿Se mantiene la excepción de la migración 78? | **Resuelta:** se mantiene la excepción de `direccion_oaipcs` para anular alertas | `puedeAnularAlertas` | 00 §6, 02 §3.5 |
| D-07 | `alcance_id` vs `alcance_override` | Renombrar o documentar | **Resuelta:** se deja como está (estandarizar a lo actual si hay pendiente) | `core.casos`, `core.alcance_caso` | 00 §6, 01 §3.1.3 |
| D-08 | `gis.infraestructuras_puntos` | Tabla (Anexo F) vs vista (base viva) | **Resuelta:** se deja como está | Anexo F, migración 39 | 00 §6, 01 §3.1.2 |
| D-09 | Clasificación 1–3 vs 0–5 | Aclarar eje (clasificación vs nivel de identificación del actor) | **Resuelta:** clasificación 1–3 se deja como está | `maxClasificacion`, UI | 00 §6, 02 §3.5 |
| D-10 | Tableros Power BI vs SPA | ¿TAB-03/04/05 se replican en SPA o se enlazan? | **Resuelta:** TAB-03/04/05 fuera de scope por ahora (posible réplica futura en SPA; no se decide ahora) | Alcance UI | 00 §6, 02 §3.2 |
| D-11 | Login institucional (SVC-09) | Proveedor de identidad no confirmado | **Resuelta:** se deja para después | `/acceso`, RA-01 | 00 §6 |
| D-12 | Campo «Naturaleza» | Confirmar con OAIPCS | **Resuelta:** se deja de lado | Formulario/schema de compromisos | 00 §4 V-1 |
| D-13 | Compromisos históricos sin espacio | ¿Relación nula solo en migrados? | **Resuelta:** la migración nula es adecuada | `compromisos.mesa_id`/`reunion_id` | 00 §4 V-2 |
| D-14 | Propagación inversa de estados | Validar en QA | **Resuelta:** solo las acciones sensibles de seguimiento tienen hitos; los estados se propagan de forma segura al estado de la acción y del caso (como ya debe hacer la aplicación) | `hitos_compromiso`/`compromisos` | 00 §4 V-3 |
| D-15 | Taxonomía de estados y SESIGUE | Dejar constancia de la decisión | **Resuelta:** la taxonomía actual de estados es la correcta y adecuada | Documentación | 00 §4 V-4 |
| Shell | Nuevo shell vs actual | Convivencia por feature flag vs reemplazo | **Resuelta:** el nuevo shell reemplaza al actual (no convivencia por feature flag) | `ENLACES_NAV`, rutas, redirects | 00 §6 |

> **Regla:** ninguna migración que dependa de una decisión abierta se aplica hasta que la decisión esté firmada en este documento o en `00_diagnostics.md` §6. Las decisiones D-01…D-15 ya están firmadas (2026-12-30).

---

## 3. Especificación de datos (F1)

### 3.1 Convenciones

- **Nombre de migración:** `migration/122_<tema>_<fecha>.sql` (siguiente número libre).
- **Idempotencia:** `IF NOT EXISTS`, `DO $$ ... $$`, `INSERT ... ON CONFLICT DO NOTHING`, registro en `core.migracion_log`.
- **Aditivo primero:** columna nullable → backfill → `NOT NULL`/CHECK en migración posterior.
- **RLS:** toda tabla nueva con `nivel_clasificacion` o PII debe nacer con RLS y políticas; usar `avisa_api` (sin `BYPASSRLS`) para probar.
- **`ON DELETE`:** definir una política única por tipo de relación (propuesta: `CASCADE` para hijos dependientes, `SET NULL` para vínculos opcionales, `NO ACTION` solo si hay regla de negocio que lo exija).
- **Vínculo genérico:** `entidad_tipo varchar(30) NOT NULL` + `entidad_id uuid NOT NULL` + `CHECK` de tipos + índice `(entidad_tipo, entidad_id)`; sin FK física (documentar FK lógica).
- **Auditoría:** toda tabla nueva con `created_at`, `updated_at`, `created_by`, `updated_by` y trigger de auditoría si aplica.

### 3.2 Primer corte de datos (propuesto, tras cerrar D-01…D-15)

| Orden | Cambio | DDL / acción | Backfill | Rollback |
|---|---|---|---|---|
| 1 | `compromiso ↔ reunión` | **D-03 = N:1:** mantener `compromisos.reunion_id`; **no** crear puente N:M | Poblar desde datos existentes si hay | `DROP COLUMN` |
| 2 | `reunión ↔ mesa` | `ALTER TABLE core.reuniones_dialogo ADD COLUMN mesa_id uuid REFERENCES core.mesas_dialogo(id) ON DELETE SET NULL` | Backfill desde `caso_id`/mesa espejo si aplica | `DROP COLUMN` |
| 3 | `hitos_compromiso.fecha_vencimiento` | `ADD COLUMN fecha_vencimiento date` + índice parcial `ix_hitos_por_vencer` | `NULL` documentado o derivado del compromiso | `DROP COLUMN` |
| 4 | `core.casos` NOT NULL | `distrito_principal_id`, `tematica_id`, `nivel_conflicto_id` | Backfill antes de `SET NOT NULL` | `DROP NOT NULL` |
| 5 | `core.alertas_tempranas` NOT NULL | `caso_id`, `prioridad_id`; deprecar `nivel_riesgo_id` | Backfill | `DROP NOT NULL` |
| 6 | Catálogos | **D-01/D-02:** no tocar `cat_estados_caso`, `cat_estados_compromiso` ni `cat_estados_hito`; reconciliar solo `cat_niveles_riesgo`, `cat_prioridades_atencion` | `UPDATE`/`INSERT` | Script inverso |
| 7 | `core.anulaciones` | `CHECK` de `entidad_tipo` + índice; evaluar FK lógica | Limpiar tipos inválidos | `DROP CONSTRAINT` |
| 8 | `core.adjunto` | Ampliar `CHECK` de tipos (actor/organizacion) | — | `DROP CONSTRAINT` |
| 9 | `core.medios.entidad_id` | Migrar `text` → `uuid` (o documentar excepción) | Cast/validación | `ALTER TYPE` inverso |
| 10 | `core.evento` | Añadir FKs opcionales a caso/reunión/mesa/compromiso (si D-08/D-03 lo confirman) | Backfill desde `alerta_origen`/texto | `DROP COLUMN` |
| 11 | `core.compromiso_evento` | Añadir `evento_id` FK a `core.evento` | — | `DROP COLUMN` |
| 12 | RLS gaps | Habilitar RLS + políticas en `core.evento_asistencia`, `core.local_responsables`, `core.locales`, `territorio.infraestructura_punto`, `consultation.procesos`, `core.caso_nudo_critico`, `domain.regla_negocio`, particiones `agent.llm_call_*` | — | `DISABLE RLS` |
| 13 | G23 / `base_legal` | **D-04:** PII queda como deuda → no bloquear columnas PII en claro en este refactor; solo trigger de consentimiento/base legal y catálogo art. 14 | Migrar `LEGADO_AVISA_2026` | `DROP TRIGGER` |
| 14 | Consolidación | Incorporar 28 tablas Anexo F + 39 de deriva al unificado; regenerar SQL Server | — | — |

### 3.3 Calidad de datos a resolver en el mismo corte

- 83 alertas `estado_legado = 'Archivado'` → `Atendida`.
- 45 DNI duplicados / 606 teléfonos sin normalizar.
- 170 demandas sin caso; 0/36 reuniones con caso; 0/56 compromisos con `reunion_id`/`mesa_id`.
- 9 `reporte` sin `flujo_definicion_id`.
- 6 tablas del Anexo F sin `COMMENT ON`.

---

## 4. Especificación de UI (F2/F3)

### 4.1 F3 — Launcher + shell por intención

**Ruta raíz:** `/` deja de redirigir a `/mapa` y pasa a ser el **launcher** (botones grandes).

**Mapa de modos propuesto:**

| Modo | Ruta base | Contenido |
|---|---|---|
| **Entrada** | `/entrada` | Reuniones (tipos), Procesar documentos (tipos), Seguimiento de Acuerdos → Acciones sensibles / Compromisos PRODUCE / Multisectorial |
| **Repositorios** | `/repositorios` | Casos, Reuniones, Actores, Organizaciones, Instituciones, Autoridades, Locales, Mesas, Documentos, Productos del diálogo, Matriz de conflictividad, Anexos/Plantillas |
| **Análisis** | `/analisis` | Gestión territorial, Dashboard, Casos (3 vistas; «Análisis de casos» solo prioritarios), Resumen de Dirección, Resumen operativo, RED-RADAR |
| **Productos** | `/productos` | Clima Social, Alertas tempranas, Reportes, Exportaciones |
| **Transversal** | — | Mi espacio (bandeja, archivo, notificaciones), Búsqueda, Ayuda, Preferencias, Administración |

**Contrato del shell:**
- Los botones principales del shell se comportan igual: cada uno abre su vista de aterrizaje (mismo patrón de cabecera + botones grandes/tarjetas).
- `ENLACES_NAV` se reorganiza en 4 modos + transversal; se conservan las banderas de visibilidad (`soloSiEsAdmin`, `soloSiPuedeEditar`, `soloSiPuedeEliminar`).
- **Redirecciones/alias** para no romper enlaces existentes (`/casos` → `/repositorios/casos`, etc.).
- **`data.titulo`** se consume para título de pestaña/breadcrumb.
- **Guards de rol** en rutas sensibles (`/administracion/etl`).
- **Reemplazo directo:** el nuevo shell reemplaza al actual (decisión 2026-12-30); **no** convivencia por feature flag.

**Decisiones aplicadas:** D-01 (estados sin cambios), D-10 (TAB-03/04/05 fuera de scope), D-11 (login para después).

### 4.2 F2 — Modal canónico

**Primitiva compartida:** extraer `app-modal-panel` / `app-drawer-panel` en `shared/ui` con:
- scrim, cabecera (título + cerrar), cuerpo, pie, foco atrapado, `Escape`, `salirModal`, `esDialogoSuperior`.
- Contrato: `input` de estado/contexto, `output` de intención; sin HTTP dentro del componente.

**Registro canónico por entidad (propuesto):**

| Entidad | Componente canónico | Acción |
|---|---|---|
| Actor / Organización / Institución | `app-actor-panel-alta` | Eliminar inline de `vincular-actor` y `lista-asistencia`; formalizar modo `compacto` |
| Caso | `app-caso-panel` | Mantener; evaluar edición inline vs panel |
| Alerta | `app-alerta-panel` | Mantener |
| Compromiso | `app-compromiso-panel` | Converger `app-alta-seguimiento`; añadir selector de destino (F1) |
| Documento | `app-documento-panel` | Converger `app-clima-social-crear` y carga inline de resultados |
| Demanda | `app-demanda-panel` | Converger modal inline de `demandas-sin-caso` |
| Reunión | `app-reunion-modal` | Mantener |
| Mesa | **nuevo** | Alta/edición |
| Local | **nuevo** | Alta/edición |
| Autoridad | **nuevo** | Alta |
| Institución | **nuevo** (o unificar con Organización) | Alta/edición |
| Producto / resultado | **nuevo** | Alta/edición |
| Seguimiento (hito, mediación, sensemaking, vínculos, escalamiento, sesión, percepción, devolución) | **nuevo** por subentidad | Unificar patrón |

**Herencia de contexto:** todo modal canónico acepta `regionCaso`, `caso`, `reunion`, `organizacion` como entradas y precarga valores editables; no navega fuera perdiendo contexto.

**Decisiones aplicadas:** D-04 (PII como deuda), D-05 (un rol por sesión), D-12 (Naturaleza de lado).

### 4.3 F1 — UI de asignación multi-padre

- **Selector de destino** en el modal de compromiso: tipo (Caso / Reunión / Mesa) + entidad; permite reunión vinculada o no a caso.
- **Cadena de pertenencia** en la ficha: compromiso → reunión → caso (cuando exista), con navegación a cada eslabón.
- **Multi-padre visible** en documentos, demandas, alertas y eventos (no solo compromisos).
- **Contexto heredado** al crear desde un caso/reunión/mesa.

---

## 5. Contratos API

- **Compromisos:** `POST/PATCH /api/v1/commitments` acepta `casoId`, `reunionId`, `mesaId`, `demandaId`; `GET /api/v1/commitments/:id` devuelve la cadena de pertenencia.
- **Reuniones:** `GET /api/v1/reuniones/:id/compromisos`; `POST /api/v1/reuniones/:id/compromisos` **no aplica** (D-03 = N:1: un compromiso por reunión vía `compromisos.reunion_id`).
- **Documentos:** `POST /api/v1/documents` con `casoId`/`reunionId`/`compromisoId`/`alertaId` (según D-03/D-08).
- **Query params:** estandarizar `?registrar=`, `?abrir=`, `?q=`, `?crear=1`, `?alta=`.
- **Errores:** contrato único de validación (400/403/404/409) y mensajes en español.
- **RLS:** toda ruta nueva debe respetar `avisa_api` y las políticas vigentes.

---

## 6. Criterios de aceptación y pruebas

- `npm run typecheck` (raíz + Angular) OK.
- `npm run test` (Angular) y `npm run test:lib` OK.
- Migración aplicada en copia de Neon: idempotente (2 pasadas) y reversible.
- Pruebas de RLS con `avisa_api` (no `neondb_owner`).
- Prueba manual de cada flujo canónico (alta/edición/consulta) y de la cadena de pertenencia.
- Sin regresiones en rutas existentes (redirects/alias funcionando).
- Nuevo shell reemplaza al actual (sin feature flag); redirects/alias de rutas existentes funcionando.

---

## 7. Orden de ejecución (vertical slices)

| Slice | Contenido | Patrón | Depende de |
|---|---|---|---|
| **0** | D-01…D-15 cerradas (2026-12-30) y spec firmada | — | — |
| **1** | Launcher + shell de 4 modos (**reemplaza al actual, sin feature flag**) + redirects | F3 | D-01, D-10 |
| **2** | Primitiva `app-modal-panel` + consolidación de actor (eliminar inline) | F2 | D-05 |
| **3** | `compromiso ↔ reunión` **N:1** (`compromisos.reunion_id`, sin puente N:M) + selector de destino + cadena de pertenencia | F1 | D-03 |
| **4** | Modales canónicos faltantes (Mesa, Local, Autoridad, Institución, Producto, seguimiento) | F2 | Slice 2 |
| **5** | Resto de vínculos F1 (`reuniones_dialogo.mesa_id`, `documentos` polimórfico, `evento`, `compromiso_evento`) | F1 | D-03, D-08 |
| **6** | Endurecimiento de datos (NOT NULL, RLS, G23, `fecha_vencimiento`) — **sin catálogos de estados (D-01/D-02) ni PII (D-04)** | F1/transversal | D-01, D-02, D-04 |
| **7** | Transversales (AUD-01, PAN-09, roles, `data.titulo`, guards) — **sin PII (D-04)** | transversal | D-05, D-11 |

---

## 8. Estrategia de rama y commits

- Rama: `avisa-diego` (ya activa).
- Un commit por slice o por cambio atómico; mensaje en español con prefijo (`refactor(db):`, `refactor(ui):`, `refactor(api):`).
- Migraciones en `migration/` con número correlativo; no editar migraciones ya aplicadas.
- Feature flags en `core.feature_flags` para UI (el nuevo shell no usa flag: reemplaza al actual).
- Antes de mergear: typecheck + tests + migración en copia.

---

## 9. Preguntas para arrancar

1. ¿Qué slice se ejecuta primero: **F3 (shell/launcher)** o **F2 (modal canónico)** o **F1 (datos)**? *(abierta)*
2. ~~¿Cuáles de D-01…D-15 ya están decididas y cuáles quedan abiertas?~~ **Resuelta:** D-01…D-15 cerradas el 2026-12-30.
3. ~~¿Se mantiene el modelo de 4 estados de compromiso (base viva) o se migra a 5 (v10)?~~ **Resuelta (D-02):** se mantienen los 4 estados vigentes.
4. ~~¿`compromiso ↔ reunión` será 1:N o N:M?~~ **Resuelta (D-03):** N:1 — se mantiene `compromisos.reunion_id`.
5. ~~¿La PII se reactiva en este refactor o se deja como deuda?~~ **Resuelta (D-04):** queda como deuda.
6. ~~¿El nuevo shell convive con el actual mediante feature flag o se reemplaza?~~ **Resuelta:** el nuevo shell reemplaza al actual.
