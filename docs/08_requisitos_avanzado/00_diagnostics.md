# Diagnóstico integral AVISA — base viva (Neon) vs. UI vs. especificaciones

**Fecha:** 2026-12-30
**Alcance:** diagnóstico y oportunidades. No es un plan de ejecución; no decide qué se implementa.
**Fuentes:**
- `docs/08_requisitos_avanzado/01_db_diff.md` — base viva Neon vs. `ERS_AVISA_PRODUCE_v0.6.md` y `AVISA_PRODUCE_v10.md`.
- `docs/08_requisitos_avanzado/02_ui_diff.md` — SPA Angular vs. `ERS_AVISA_PRODUCE_v0.6.md` y `AVISA_PRODUCE_v10.md`.
- `docs/08_requisitos_avanzado/03_ux_design_patterns.md` — patrones UX iniciales.
- `docs/08_requisitos_avanzado/04_db_interrelationships.md` — interrelaciones y patrones F1.
- `docs/08_requisitos_avanzado/05_ui_modal_patterns.md` — patrones F2 (modales/formularios).
- `docs/08_requisitos_avanzado/06_ui_navigation_patterns.md` — patrones F3 (navegación/entrada).
- `docs/08_requisitos_avanzado/07_patterns_synthesis.md` — síntesis de patrones.
- `docs/Documento de Modificaciones - Proyecto AVISA.md` (V1.2) — RFs y requerimientos transversales pendientes (ítems no tachados, excluyendo 🔮).

> Criterio de lectura: este documento describe **qué hay, qué difiere y qué queda abierto**. No decide qué se implementa.

---

## 1. Resumen ejecutivo

| Eje | Estado general | Hallazgo dominante |
|---|---|---|
| **Base de datos (Neon)** | Madura y más amplia que el esquema consolidado | No faltan tablas lógicas de v10; sobran **179 tablas** respecto del unificado (87 `legacy.*`, 20 particiones, 4 backups, 28 del Anexo F, 1 PostGIS, **39 de deriva posterior**). La brecha de integridad más grave es `core.hitos_compromiso` sin `fecha_vencimiento`. |
| **UI (SPA Angular)** | Madura, no es maqueta | 42 rutas con componente, 29 entradas de navegación, 30 features. Faltan pantallas núcleo del ERS (**AUD-01** bitácora de auditoría, **PAN-09** envíos) y el **enmascarado de PII está desactivado** (`puedeVerPii = true`). |
| **RFs / transversales pendientes** | Documento V1.2 con ítems no tachados | Pendientes complejos: PII/auditoría, alias, historial de asistencia, cargas masivas, entidades orgánicas, política documental única, herencia en cascada, Matriz de Conflictos por API, y el modelo completo de Compromisos (hitos/estados/ficha/indicadores/validación). |
| **Patrones (F1/F2/F3)** | Tres familias de patrón | **F1** asignación multi-padre/polimórfica (842 FKs; brecha `compromiso↔reunión`); **F2** modal canónico vs. duplicado (actor, compromiso, documento); **F3** navegación/entrada no homogénea (sin launcher, shell con 3 comportamientos). |
| **Oportunidades** | 27 F1 + 30 F2 + 33 F3 + 40 transversales + 38 DB + 27 pantallas | Lista detallada en §8; tabla maestra de pendientes RF/transversales en §9. |

**Convergencia principal:** los tres ejes apuntan a los mismos focos: **protección de PII y auditoría**, **modelo de Compromisos (4 estados + hitos)**, **política documental única**, **herencia territorial en cascada** y **control de roles/clasificación**.

---

## 2. Base de datos viva (Neon) — diagnóstico

### 2.1 Inventario

**Totales (base viva Neon, PostgreSQL 18.7):**

| Objeto | Cantidad |
|---|---:|
| Esquemas | 31 |
| Tablas (`relkind r/p`) | 449 |
| Columnas | 4 716 |
| Restricciones (`pg_constraint`) | 3 928 |
| Índices | 1 100 |
| Vistas + vistas materializadas | 45 (40 vistas + 5 materializadas) |
| Funciones/procedimientos | 1 286 (incluye PostGIS) |
| Triggers de usuario | 86 |
| Políticas RLS | 738 |
| Tablas con RLS habilitado | 122 |
| Enums (`typtype = 'e'`) | 0 |
| Extensiones | 6 |

**Extensiones instaladas:** `btree_gist@1.8`, `pg_trgm@1.6`, `pgcrypto@1.4`, `plpgsql@1.0`, `postgis@3.6.4`, `vector@0.8.7`. **`pgaudit` no instalada.**

**Esquemas y tablas por esquema:**

| Esquema | Tablas | Filas estimadas | Tablas con RLS |
|---|---:|---:|---:|
| `agent` | 23 | 5 | 2 |
| `analisis` | 4 | 14 | 1 |
| `analytics` | 0 (solo vistas/matviews) | — | — |
| `archive` | 4 | 766 | 0 |
| `audit` | 3 | 6 234 | 2 |
| `avisa` | 11 | -3 | 3 |
| `chat` | 14 | 0 | 8 |
| `community` | 1 | 0 | 0 |
| `config` | 8 | 68 | 2 |
| `consultation` | 4 | 0 | 0 |
| `core` | 157 | 10 607 | 79 |
| `ctx` | 16 | 28 | 1 |
| `domain` | 4 | 15 | 1 |
| `economic` | 3 | 0 | 0 |
| `forecast` | 3 | 0 | 0 |
| `impact` | 5 | 0 | 0 |
| `ind` | 9 | 3 | 0 |
| `kag` | 30 | 4 590 | 11 |
| `legacy` | 87 | 4 729 | 0 |
| `lex` | 11 | 0 | 2 |
| `model` | 1 | 12 | 0 |
| `mype` | 1 | 0 | 1 |
| `pesca` | 5 | 110 141 | 2 |
| `policy` | 8 | 15 | 1 |
| `proteccion` | 1 | 0 | 1 |
| `public` | 1 | 8 500 | 0 |
| `qda` | 10 | 0 | 4 |
| `ref` | 2 | 5 | 0 |
| `staging` | 2 | 0 | 1 |
| `territorio` | 21 | 15 620 | 0 |

**Esquemas esperados por v10 (27):** `agent, analisis, analytics, audit, avisa, chat, community, config, consultation, core, ctx, domain, economic, forecast, impact, ind, kag, lex, model, mype, pesca, policy, proteccion, qda, ref, staging, territorio`.

**Esquemas en vivo no declarados en el unificado:** `archive`, `gis`, `legacy`, `public` (`legacy` esperado por v10; `gis` en Anexo F; `archive` copias de trabajo; `public` PostGIS).

**Vistas materializadas (5):** `analytics.mv_compromisos_inter_ministeriales`, `analytics.mv_drift_embeddings`, `analytics.mv_drift_grafo`, `analytics.mv_tablero_decisional`, `mype.mv_concentracion_lotes`.

**Funciones clave presentes:** anulación/restauración (`core.anular_caso`, `core.restaurar_caso`, `core.anular_registro`, `core.restaurar_registro`, `core.exigir_anulacion`, `core.fn_cascada_anulacion_hijos`); seguridad/roles (`core.clasificacion_max`, `core.rol_actual`, `core.puede_crear`, `core.puede_editar`, `core.puede_eliminar`, `core.puede_aprobar`, `core.tiene_privilegio`, `core.puede_consultar_reniec`); PII (`core.actor_datos_personales_descifrar`, `core.tg_audit_datos_personales`, `core.tg_pii_solo_identificados`); alertas (`core.tg_alerta_g21_visibilidad`, `core.tg_alerta_nace`); códigos (`core.siguiente_codigo`, `core.siguiente_codigo_caso`, `core.codigo_subsector`, `core.codigo_tematica`); KAG (`kag.subgrafo`, `kag.nodo_asegura`, `kag.arista_asegura`); política (`policy.reglas_activas`, `policy.crear_snapshot`, `policy.contexto_activo`).

**Triggers clave presentes:** `core.casos :: trg_cascada_anulacion_caso`, `trg_caso_historial`, `trg_casos_touch_actualizacion`; `core.alertas_tempranas :: alertas_g21_visibilidad`, `trg_alerta_nace`; `core.actor_datos_personales :: tg_audit_datos_personales`, `trg_pii_solo_identificados`; `audit.datos_personales_acceso :: tg_append_only_row/stmt/truncate`; `core.consulta_reniec :: tg_reniec_append_only_row/stmt/truncate`; `core.hitos_compromiso :: trg_recalcular_estado_compromiso`; `core.compromisos :: tg_compromisos_seguimiento`, `trg_chk_compromiso`.

### 2.2 Diferencias respecto de v10 / ERS

#### a) Ausencias reales (pocas)

| Objeto | Esperado | En vivo | Nota |
|---|---|---|---|
| `core.hitos_compromiso.fecha_vencimiento` | `DATE` + índice `ix_hitos_por_vencer` | **Ausente** | Brecha de integridad más grave (v10 §20.10; RF-C01/C03). |
| `core.casos.alcance_id` | `SMALLINT` FK | En su lugar `alcance_override` | La función `core.alcance_caso` deriva el alcance. |
| `core.actor_datos_personales.documento_cifrado/hmac` | Nombres v10 | En vivo `dni_cifrado`, `email_cifrado`, `telefono_cifrado`, `dni_hmac` | v10 §13.6.ter pide alinear el DDL. |
| `core.cat_estados_caso` | 4 filas (`Activo`, `En seguimiento`, `Resuelto`, `Archivado`) | 3 filas (`Abierto`, `Resuelto`, `Archivado`) | Falta `En seguimiento`; `Activo` renombrado `Abierto`. |
| `core.cat_estados_compromiso` | 5 filas (v10) | 4 filas (`Vigente_Pendiente`, `Vigente_Vencido`, `Cumplido`, `Desestimado`) | `COMPROMISOS_TRES_CLASES.md` documenta la reconciliación a 4. |
| `core.cat_estados_hito` | 5 filas (v10) | 4 filas (`Pendiente`, `Vencido`, `Cumplido`, `Desestimado`) | Decisión pendiente. |
| `core.cat_niveles_riesgo` / `cat_prioridades_atencion` | `Moderado` | `Medio` | Diferencia de rótulo. |

> Las 3 tablas del unificado ausentes en vivo (`core.actor_datos_personales_bkp_p9`, `core.patch6_documentos_snapshot`, `ctx.observaciones_`) son **artefactos temporales de migración**, no brechas reales.

#### b) Excesos / deriva (dominante)

- **179 tablas** en vivo no están en el unificado: 87 `legacy.*`, 20 particiones declarativas, 4 `archive.*_backup_20261123`, 28 del Anexo F, 1 PostGIS (`public.spatial_ref_sys`) y **39 tablas de deriva posterior**.
- Las **39 de deriva** son, en su mayoría, el modelo de **tres clases de compromiso** (`core.compromiso_*`, `core.compromiso_sesion_*`, `core.compromiso_ia_*`, etc.) y soportes de interfaz (`core.evento`, `core.evento_asistencia`, `core.institucion`, `core.mesa_ficha`, `pesca.*`, `territorio.region/provincia/infraestructura_punto/anp_reserva_nacional`, `audit.descargas`, `avisa.extraccion_*`).
- `gis.infraestructuras_puntos` es **vista** en vivo, pero el Anexo F la declara **tabla**.
- Columnas extra de contrato: `core.casos` (p. ej. `alcance_override`, `priorizado`, `fecha_reapertura`, `n_reaperturas`), `core.alertas_tempranas` (`nivel_riesgo_id`, `region_heredada`, `visibilidad`, `aprobada_por/en`, `validada_por`), `core.compromisos` (79 columnas, modelo de tres clases), `core.hitos_compromiso` (sin `fecha_vencimiento`).

#### c) Restricciones y nulabilidad

- `core.casos`: `distrito_principal_id`, `tematica_id`, `nivel_conflicto_id` son **nullables** (v10 las exige `NOT NULL`).
- `core.alertas_tempranas`: `caso_id` y `prioridad_id` **nullables** (v10 `NOT NULL`).
- `core.caso_estado_historial.nivel_conflicto_id` **nullable**.
- `core.compromisos.tipo_compromiso` CHECK con valores de tres clases (`Articulación y gestión`, `Regulación y normativa`, `Proyectos e intervenciones`) vs. `('Actividad','PIP')` de v10.

#### d) Seguridad y RLS

**Presente y correcto:**
- Cifrado `pgp_sym_encrypt` AES-256 (`dni_cifrado`, `email_cifrado`, `telefono_cifrado`), `dni_hmac` para búsqueda por igualdad.
- Vista `core.v_actor_datos_personales_seguro` (`security_invoker`).
- Función `core.actor_datos_personales_descifrar(uid, motivo)` `SECURITY DEFINER` con `EXECUTE` revocado de `PUBLIC`.
- Bitácora `audit.datos_personales_acceso` con triggers append-only.
- Gate G21 (`alertas_g21_visibilidad`) y flujo de cuatro ojos (`alertas_cuatro_ojos`).
- Rol de aplicación `avisa_api` **sin** `BYPASSRLS`; `neondb_owner` sí lo tiene.

**Brechas:**
- Tablas con `nivel_clasificacion` y **RLS deshabilitado**: particiones `agent.llm_call_*`, `consultation.procesos`, `core.caso_nudo_critico`, `domain.regla_negocio`.
- Tablas con columnas PII y **RLS deshabilitado**: `core.evento_asistencia` (`dni`), `core.local_responsables` (`correo`, `telefono`), `core.locales` (`direccion`, `contacto_email`), `territorio.infraestructura_punto` (`direccion`, `direccion_predio`).
- `core.actor_datos_personales`: columnas en claro (`dni`, `email`, `telefono_contacto`, `telefono_alt`, `telefono_raw`) siguen existiendo y son escribibles.
- **G23** (consentimiento/base legal) sin trigger; `base_legal` con valor único `LEGADO_AVISA_2026`; `fecha_consentimiento` vacía en 847 filas.
- `pgaudit` no instalada; TLS no verificable desde catálogo.

#### e) Integridad y máquina de estados

- **Caso:** `cat_estados_caso` con 3 filas; no existe estado `Anulado` (la anulación es ortogonal: `anulado_en/por`, `core.anulaciones`, `trg_cascada_anulacion_caso`, `core.anular_caso`/`restaurar_caso`). La **anulación en cascada y la restauración sí están implementadas**.
- **Compromisos/hitos:** `cat_estados_compromiso` y `cat_estados_hito` de 4 estados; falta `fecha_vencimiento` en hitos; el modelo de tres clases está implementado con `clase` y tablas `core.compromiso_*`.
- **Alertas:** `nivel_riesgo_id` en `core.alertas_tempranas` contradice v10 §20.7 (el riesgo es del caso); G21 y cuatro ojos presentes.
- **Casos:** `alcance_override` en lugar de `alcance_id`; faltan `NOT NULL`; `anulado_en/por`, `anulacion_id`, `motivo_anulacion`, `nivel_riesgo_inicial_id` presentes.

#### f) Calidad de datos y legado

- 87 tablas `legacy.*` (~4 729 filas), 4 copias `archive.*_backup_20261123`, 20 particiones.
- 45 DNI repetidos (55 filas sobrantes); 606 teléfonos sin normalizar; `base_legal` único; `fecha_consentimiento` vacía en 847 filas.
- 83 alertas con `estado_legado = 'Archivado'` pendientes de migrar a `Atendida`.
- 9 instancias de `reporte` con `flujo_definicion_id` NULL.
- 6 tablas del Anexo F sin `COMMENT ON`.

---

## 3. UI (SPA Angular) — diagnóstico

### 3.1 Inventario

**Rutas:** 42 rutas con componente (39 hijas del shell + `/acceso` + 2 alias públicos por token) + 3 redirecciones (`'' → /mapa`, `/papelera → /archivo`, `/** → ''`). 30 features; sin `<app-en-migracion>`.

**Navegación (`ENLACES_NAV`):** 7 grupos, 29 entradas, 28 visibles (`/reportes` oculta). Filtros de visibilidad: `oculto`, `soloSiPuedeEliminar`, `soloSiPuedeEditar`, `soloSiEsAdmin`.

| Grupo | Entradas |
|---|---|
| PANORAMA TERRITORIAL | Panorama territorial (`/mapa`), Dashboard analítico (`/dashboard`) |
| PREVENCIÓN | Casos, Alertas tempranas, Bandeja RED-RADAR, Matriz de conflictividad, Clima social |
| INTERVENCIÓN | Reporte de actividad (`oculto:true`), Actores, Organizaciones, Instituciones, Autoridades y agentes, Locales, Reuniones, Productos del diálogo |
| SEGUIMIENTO | Compromisos, Acciones sensibles, Compromisos multisectoriales, Validación de compromisos |
| GESTIÓN DE IYC | Documentos, Extracción de mensajes (`soloSiPuedeEditar`), Archivo de sugerencias, Plantillas (`/exportaciones`), Anexos |
| MI ESPACIO | Resumen operativo, Bandeja de trabajo, Archivo (`soloSiPuedeEliminar`) |
| ADMINISTRACIÓN | Administración (`soloSiEsAdmin`), Consola ETL (`soloSiEsAdmin`) |

**Fuera del menú (por URL o cabecera):** `/directorio`, `/directorio/actores`, `/mesas`, `/direccion`, `/busqueda` (lupa), `/notificaciones` (campana), `/ayuda`, `/preferencias` (menú de perfil), `/casos/sin-caso`, `/casos/:codigo`, `/reportes` (oculta), `/acceso`, y los dos formularios públicos.

**Features sin ruta propia:** `features/importacion/` — panel `app-importar-panel` que el shell abre desde «Importar».

**Roles/permisos (`CapacidadesService`):** 10 roles (`sectorista`, `administrador`, `consulta_lectura`, `alta_direccion`, `servicio_agente`, `auditor`, `externo_publico`, `analista_cualitativo`, `curador_politica`, `direccion_oaipcs`). Capacidades clave: `esAdmin`, `esDireccion`, `puedeEditar` (`ESCRIBEN`), `puedeEliminar` (`ANULAN`), `puedeAnularAlertas`, `puedeEscribirHitos`/`puedeEscribirSeguimiento`, `puedeAdjuntarCompromiso`, `puedeGenerarPropuestaIA`, `puedeVerTableroPolitico`, `puedeReabrirTerminal`/`puedeMarcarPriorizado`, `puedeVerSeguimiento`, `puedeVerPii` (siempre `true`), `formatosExportacion`, `maxClasificacion` (1–3), `puedeModificar(clasificacion)`. La UI evalúa `roles().some(...)` (unión de permisos), no rol único por sesión.

### 3.2 Pantallas faltantes (requeridas por ERS §7/§21 y v10)

| ID | Requisito | Estado |
|---|---|---|
| **AUD-01** | Bitácora de accesos y auditoría (solo lectura sobre `audit.datos_personales_acceso`, `audit.descargas`, consultas RENIEC) | **No existe ruta, componente ni endpoint.** Administración solo muestra `core.migracion_log`. |
| **PAN-09** | Envíos y comunicaciones (registro de envíos: canal, destinatario, documento, resultado) | **No existe pantalla.** Hay envío puntual desde alertas y `mensaje-retorno`, sin bandeja/registro. |
| **TAB-03** | Casos estancados (`vw_casos_estancados`) | Sin vista dedicada; el dashboard no tiene *aging*. |
| **TAB-04** | Foto para la Alta Dirección (`mv_dashboard_alta_direccion`) | Sin pantalla explícita; `/direccion` y `/resumen` se aproximan. |
| **TAB-05** | Alertas por estado y prioridad (`core.vw_alerta_estado`) | Sin tablero dedicado. |
| **PAN-11** | Ficha de zona y directorio de autoridades | `/directorio/autoridades` parcial; ficha de zona no existe (2027). |
| **Perfil territorial** | Catálogo de artes, OSPA por caleta, etc. | Sin ruta (bloqueado por dato). |
| **Vistas 2027** | Red de actores, explicación de riesgo, resumen ejecutivo, simulador, etc. | No existen (2027). |

> Matiz: ERS §7.2 asigna TAB-01…TAB-05 a **Power BI**, no a la SPA. La ausencia de un tablero Angular no es incumplimiento si vive en Power BI; lo que sí falta en la SPA es **AUD-01** y **PAN-09**.

### 3.3 Pantallas extra (en la UI, no en ERS §7/§21)

`/dashboard`, `/red-radar`, `/mesas`, `/resultados`, `/reuniones`, `/compromisos/validacion`, `/acciones-sensibles`, `/compromisos-multisectoriales`, `/gobierno-sugerencias`, `/exportaciones`, `/anexos`, `/direccion`, `/clima-social`, `/matriz-conflictividad`, `/bandeja`, `/resumen`, `/reportes`, `/archivo`, `/papelera`, `/busqueda`, `/notificaciones`, `/ayuda`, `/preferencias`, `/directorio/instituciones`, `/directorio/locales`, `/administracion/etl`.

> La mayoría son ampliaciones razonables del modelo v10 (tres clases, mesas, resultados). El riesgo no es que existan, sino la **desalineación de nomenclatura y recorte** frente a la ERS.

### 3.4 Pantallas incompletas / parciales

- `/reuniones` (registro real con banderas), `/resultados` (IA simulada con `setTimeout`), `/alertas` (WhatsApp solo copia al portapapeles), `/documentos` (validación por fragmento, lista blanca por MIME), `/casos` y `/casos/:codigo` (varios pendientes de API/dato), `/compromisos` (recordatorios, `avisoSinVencimiento` no renderizado), `/dashboard` (aging), `/red-radar` (conector de señales), `/clima-social` (región), `/directorio/locales` (editar distrito), `/directorio/autoridades` (universo fuera de PRODUCE), `/gobierno-sugerencias` (registro automático), `/administracion/etl` (acciones deshabilitadas), `/acceso` (sin SSO/2FA), `/preferencias` (persistencia en servidor), `/mapa` (leyenda/coropleta), `/bandeja` (completitud).
- Transversal: `rango-fechas.component.ts` sin consumidores; tabla única parcial; descriptor único de formulario pendiente.

### 3.5 Roles y permisos

| # | Brecha | Evidencia |
|---|---|---|
| R-01 | **`puedeVerPii = true` para todos los roles** (protección PII desactivada temporalmente, migración 101) | `core/permisos/capacidades.service.ts:271-273` |
| R-02 | **Unión de roles** (`roles().some(...)`) vs. ERS §6.1 «un rol por sesión» (H-79) | `capacidades.service.ts:155-269` |
| R-03 | **`auditor` sin capacidad de edición** en UI, cuando ERS/v10 le dan crear+editar (no borrar) | `ESCRIBEN` (`capacidades.service.ts:33-40`) |
| R-04 | `auditor` fuera de `VEN_TABLERO_POLITICO` / `ESCRIBEN_SEGUIMIENTO` | `capacidades.service.ts:98-118` |
| R-05 | **`puedeAnularAlertas` permite a `direccion_oaipcs` anular**, aunque ERS §6.1 dice Borrar = No | `capacidades.service.ts:202-211` |
| R-06 | **`alta_direccion` sin gate explícito de «alertas solo aprobadas»** en UI (lo impone G21 en base) | `capacidades.service.ts:224-226` |
| R-07 | Sin rol de viceministerio / ámbito de subsector | `capacidades.service.ts` |
| R-08 | Perfil C / `externo_publico` sin UI (Extranet) | Solo formulario público por token |
| R-09 | **Clasificación UI = 1–3** (`maxClasificacion`), no 0–5; el eje 1–5 es **nivel de identificación del actor** (v10 §3.6.v10) | `capacidades.service.ts:136-147` |
| R-10 | `puedeModificar(clasificacion)` solo se usa en `/alertas` y `/archivo` | `features/alertas/alertas.page.ts:739-776` |
| R-11 | Sin superficie para `permiso_aprobacion` (v10 §11.11) | `app/api/v1` sin endpoints |
| R-12 | `formatosExportacion` recorta JSON a sectorista | `capacidades.service.ts:123-126,282-286` |

### 3.6 Navegación

- **N-01**: módulos fuera del alcance de ERS §7 visibles en el menú (dashboard, red-radar, matriz-conflictividad, clima-social, reuniones, resultados, gobierno-sugerencias, exportaciones, anexos, bandeja, resumen).
- **N-02**: faltan entradas de menú para PAN-09 (envíos) y AUD-01 (auditoría).
- **N-03**: rótulo «Plantillas» apunta a `/exportaciones`.
- **N-04**: `/directorio/instituciones` duplica `/directorio/organizaciones`.
- **N-05**: `/reportes` oculta pero viva por URL.
- **N-06**: inconsistencia «Locales» vs «Auditorios».
- **N-07**: `/casos/sin-caso` fuera del menú por decisión.
- **N-08**: home no dependiente del rol (raíz redirige a `/mapa` para todos).
- **N-09**: `/busqueda` y `/notificaciones` solo en cabecera.

### 3.7 UX / sistema de diseño / transversales

- **X-01**: modo dual (trabajo vs ejecutivo) no implementado.
- **X-02**: salida dual (Office JSON vs Minister narrativa) no existe en UI.
- **X-03**: cinco estados (normal, cargando, sin datos, error, sin permiso) solo parciales.
- **X-04**: componente de tabla no unificado.
- **X-05**: descriptor único de formularios y lectura de catálogos desde API pendiente.
- **X-06**: `rango-fechas.component.ts` sin consumidores.
- **X-07**: títulos como rótulo, no como conclusión (P-2).
- **X-08**: PII enmascarada ausente (ver R-01).
- **X-09**: auditoría de accesos/exportaciones sin pantalla (ver AUD-01).
- **X-10**: ayuda contextual parcial.
- **X-11**: guardrails G19–G25 y visibilidad G21 no se muestran en UI.
- **X-12**: recorte territorial por región en `/mapa` es en cliente.
- **X-13**: sin notificación de lectura de PII auditada en UI.
- **X-14**: contraste AA en tema oscuro pendiente de verificar.

**Controles transversales que sí funcionan:** ámbito/región (`sector-filtro.ts`, `SectorService`, `AlcanceService`), insignia «Priorizado» (alertas, casos, mapa), herencia del caso vinculado en alertas, cascada de anulación, política documental (`features/documentos`, `/v1/documents/*`), extracción IA (`/v1/commitments/ia/*`, `/v1/documents/[id]/extraccion-propuestas`, `/v1/extraccion/*`), auditoría de descargas (`audit.descargas`), feature flags, vocabulario (latente/manifiesto, GORE, «sin dato»), tema/densidad.

---

## 4. RFs y requerimientos transversales pendientes — cuadro actualizado (Documento de Modificaciones V1.2)

Ítems **no tachados** y **no 🔮** (tachado = cerrado; 🔮 = futuro), con el **estado actual** contrastado contra los cierres (`docs/cierre-*.md`) y el código/DB.

**Leyenda de estado:** `Implementado` = existe en código/DB; `Parcial` = existe una parte; `Pendiente` = no existe; `Por validar` = requiere decisión OAIPCS/QA.

| ID | Tipo | Módulo | Descripción | Prioridad | Estado actual | Evidencia / nota |
|---|---|---|---|---|---|---|
| RF01-1 | 🔧 | RF-01 Actores | Protección reforzada de PII (cifrado/enmascarado por rol, auditoría de accesos/exportaciones) | P0 | **Parcial** | DB cifra/audita; UI `puedeVerPii = true` (enmascarado desactivado); RLS gaps. **D-04:** PII queda como deuda (no se reactiva enmascarado/auditoría ahora) |
| RF01-2 | 🔧 | RF-01 Actores | Auditoría (usuario/fecha/hora + registro de consulta/exportación de PII) | P0 | **Parcial** | `audit.datos_personales_acceso` + triggers en DB; falta pantalla AUD-01 |
| RF01-3 | ➕ | RF-01 Actores | Seguimiento de alias (texto, tipo, vigencia) | P1 | **Parcial** | tabla `core.actor_alias` existe (272 filas); falta UI/API |
| RF01-4 | ➕ | RF-01 Actores | Historial de asistencia por actor (evento + N:M) | P1 | **Parcial** | `core.evento_asistencia` existe (0 filas); falta persistencia/UI |
| RF01-5 | ➕ | RF-01 Actores | Carga masiva de actores y organizaciones (plantilla, vista previa, validación) | P1 | **Parcial** | importación global existe; falta flujo desde el caso y columnas de organización |
| RF01-6 | ➕ | RF-01 Actores | Entidades orgánicas y responsables por local | P1 | **Pendiente** | `core.local_responsables`/`core.institucion` existen; UI solo lectura |
| RF02-1 | ➕ | RF-02 Alertas | Política documental única en adjuntos | P1 | **Pendiente** | `core.adjunto` vs `core.documentos` |
| RF02-2 | 🔧 | RF-02 Alertas | Aprobar alerta (modal, estado → Atendida) | P0 | **Implementado** | `acciones-fila` 'aprobar'; `alertas.page.html` «Confirmar aprobación» |
| RF02-3 | 🔧 | RF-02 Alertas | Solicitar modificación (modal, estado → En modificación, notifica) | P0 | **Implementado** | `alerta-modificacion.component` |
| RF03-1 | 🔧 | RF-03 Casos | Datos generales del expediente (campos + Priorizado) | P1 | **Implementado** | `caso-detalle.page.ts` `abrirEdicion` |
| RF03-2 | ➕ | RF-03 Casos | Política documental única en documentos/evidencias | P1 | **Pendiente** | `core.adjunto` vs `core.documentos` |
| RF03-3 | 🔧 | RF-03 Casos | Archivar caso / Reabrir caso | P1 | **Implementado** | C-S12 «ya estaba»; `caso-edicion.mapeo.ts` |
| RF05-1 | 🔧 | RF-05 Compromisos | Listado (vista Lista lineal) | P1 | **Implementado** | CO-S1…S6 cerrados |
| RF05-2 | 🔧➕ | RF-05 Compromisos | Navegación, franja de resumen y filtros | P1 | **Implementado** | CO-S2…S5 cerrados |
| RF05-3 | 🔧 | RF-05 Compromisos | Registrar y Editar compromisos (3 bloques) | P1 | **Implementado** | `compromiso-panel` Bloques 1/2/3 |
| RF05-4 | 🔧 | RF-05 Compromisos | Exportar (PDF, Reporte Mensual; Anexo 14 retirado) | P1 | **Implementado** | CO-S7/S8 cerrados |
| RF05-5 | ➕ | RF-05 Compromisos | Modelo del compromiso (ciclo de vida, hitos, 4 estados) | P0 | **Parcial** | 4 estados en `cat_estados_compromiso`; falta `fecha_vencimiento` en hitos; **D-02:** se mantienen los 4 estados vigentes (no migrar a 5) |
| RF05-6 | ➕ | RF-05 Compromisos | Gestión de hitos (código, texto, área, estado, fecha, usuario) | P1 | **Parcial** | `hitos-panel` existe; formulario inline; sin `fecha_vencimiento` |
| RF05-7 | ➕ | RF-05 Compromisos | Ficha del Compromiso | P1 | **Parcial** | `compromiso-panel` existe; faltan campos/acciones |
| RF05-8 | ➕ | RF-05 Compromisos | Política documental única en adjuntos | P1 | **Pendiente** | `core.adjunto` vs `core.documentos` |
| RF05-9 | ➕ | RF-05 Compromisos | Vista de Indicadores | P2 | **Parcial** | `estadisticas-compromisos` existe; sin ventana temporal/tabla jerárquica |
| RF05-10 | ➕ | RF-05 Compromisos | Bandeja de validación, alertas operativas y reportes | P1 | **Parcial** | `validacion.page` existe; recordatorios/reporte mensual solo endpoints |
| RF05-11 | ➕ | RF-05 Compromisos | Control de acceso por roles | P1 | **Implementado** | CO-S9 cerrado |
| RF05-12 | ➕ | RF-05 Compromisos | Modelo de datos | P1 | **Parcial** | modelo de tres clases; `reunion_id` 0/56; `mesa_id` 0/56 |
| T-1 | ➕ | Transversal | Herencia territorial en cascada | P1 | **Parcial** | migración 107; UI parcial |
| T-2 | ➕ | Transversal | Marca «Priorizado» unificada | P1 | **Parcial** | T-S2 parcial |
| T-3 | ➕ | Transversal | Sugerencias de coincidencia | P1 | **Parcial** | T-S3 parcial |
| T-4 | ➕ | Transversal | Importación/exportación automática de la Matriz de Conflictos | P1 | **Pendiente** | T-C2 |
| T-5 | ➕ | Transversal | Vista propia de los 17 anexos (`/anexos`) | P2 | **Implementado** | `/anexos` existe; C-S14 cerrado |
| T-6 | ➕ | Transversal | Módulos fuera de alcance y estándar documental | P2 | **Parcial** | T-S5 cerrado (menú); T-C3 estándar documental pendiente |
| T-7 | ➕ | Transversal | Política documental única transversal | P1 | **Pendiente** | T-S6 |
| V-1 | — | Validación | Campo «Naturaleza» en registro de compromisos | — | **Resuelto** | **D-12:** el campo «Naturaleza» se deja de lado |
| V-2 | — | Validación | Compromisos históricos sin espacio de diálogo | — | **Resuelto** | **D-13:** la migración nula es adecuada |
| V-3 | — | Validación | Propagación inversa de estados en compromisos | — | **Resuelto** | **D-14:** solo las acciones sensibles de seguimiento tienen hitos; los estados se propagan de forma segura al estado de la acción y del caso (como ya debe hacer la aplicación) |
| V-4 | — | Validación | Taxonomía de estados y descarte de SESIGUE | — | **Resuelto** | **D-15:** la taxonomía actual de estados es la correcta y adecuada |

**Resumen:** 10 implementados, 15 parciales, 6 pendientes, 4 resueltos por decisión (D-12…D-15) (35 filas).

---

## 5. Convergencias entre ejes (mismo foco visto desde DB, UI y RF)

| Foco | Base de datos | UI | RF / transversal |
|---|---|---|---|
| **PII y auditoría** | RLS deshabilitado en 4 tablas PII; columnas en claro escribibles; G23 ausente; `base_legal` único | `puedeVerPii = true`; sin pantalla AUD-01; sin notificación de lectura auditada | RF-01 PII + auditoría; AUD-01; G24 |
| **Compromisos (4 estados + hitos)** | `hitos_compromiso` sin `fecha_vencimiento`; catálogos 4 vs 5 (**D-02:** se mantienen 4); 39 tablas de deriva del modelo de tres clases | `/compromisos` parcial (recordatorios, aviso sin vencimiento) | RF-05 modelo, hitos, ficha, indicadores, validación |
| **Política documental única** | Adjuntos en `core.adjunto` vs. `core.documentos`; 39 tablas de deriva | `/documentos` con validación por fragmento y lista blanca por MIME | RF-02/03/05 + transversal |
| **Herencia territorial en cascada** | Migración 107 (`herencia_cascada`) y columnas `region_heredada` presentes | Herencia parcial (alertas, casos) | T-C1 |
| **Máquina de estados del caso** | `cat_estados_caso` 3 filas (**D-01:** se mantiene como en la versión vigente); `Anulado` ortogonal; cascada y restauración OK | `/casos` parcial | RF-03 archivar/reabrir; H-43 |
| **Roles y clasificación** | `core.roles` 10 roles con `max_clasificacion`; RLS 122 tablas | Unión de roles (**D-05:** un rol por sesión); `auditor` sin edición; clasificación 1–3 (**D-09:** se mantiene) | RF-05 control de acceso; ERS §6 |
| **Cargas masivas** | Tablas de importación/deriva | `features/importacion` existe (global) | RF-01/05 cargas masivas |
| **Entidades orgánicas / responsables** | `core.local_responsables`, `core.institucion` (deriva) | `/directorio/locales` solo lectura | RF-01 A-S17 |
| **Alias e historial de asistencia** | `core.evento_asistencia` (migración 105); sin tabla de alias | Sin UI de alias; historial no persistido | RF-01 A-C1 / A-S15 |
| **Matriz de Conflictos por API** | Tablas de matriz/deriva | `/matriz-conflictividad` | T-C2 |
| **17 anexos** | Vistas analíticas | `/anexos` existe | Transversal (verificar) |
| **Priorizado / filtro Región** | Columnas `priorizado`, `region_heredada` | Badge y filtro parciales | T-S1/T-S2 |
| **Patrones F1/F2/F3** | FKs nullable + polimórficas + puentes; brecha `compromiso↔reunión` | Modal canónico duplicado; navegación no homogénea | Oportunidades A/B/C |
| **Pantallas faltantes/incompletas** | — | AUD-01, PAN-09, TAB-03/04/05, PAN-11, vistas 2027; ~20 pantallas parciales | Oportunidades D/F |

### 5.1 Convergencia de patrones

| Patrón | DB | UI | Oportunidades |
|---|---|---|---|
| **F1** multi-padre/polimórfica | FKs nullable + tablas polimórficas + puentes; `compromisos.reunion_id` 0/56; `reuniones_dialogo` sin `mesa_id` | Sin selector de destino ni cadena de pertenencia | A-01…A-27, E-23…E-38 |
| **F2** modal canónico | — | `app-actor-panel-alta` en 6 sitios pero 2 inline duplicados; compromiso/documento duplicados; faltan Mesa/Local/Autoridad/Institución/Producto | B-01…B-30 |
| **F3** navegación homogénea | — | Sin launcher; shell con 3 comportamientos; creación repartida; IA por etapa | C-01…C-33 |

---

## 6. Decisiones abiertas / bloqueadores (no resueltos por el diagnóstico)

### 6.0 Decisiones resueltas (2026-12-30)

| ID | Decisión definitiva |
|---|---|
| **D-01** | Los estados del caso quedan **como en la versión vigente** (no cambiar `cat_estados_caso`). |
| **D-02** | Los estados del compromiso/hito quedan **como en la versión vigente** (4 estados; no migrar a 5). |
| **D-03** | La relación `compromiso ↔ reunión` es **N:1** (un compromiso por reunión) → mantener `core.compromisos.reunion_id`; **no** crear puente N:M. |
| **D-04** | **PII queda como deuda** (no reactivar enmascarado/auditoría ahora). |
| **D-05** | **Un rol por sesión**; `direccion_oaipcs` **puede anular alertas**. |
| **D-06** | Se mantiene la excepción de `direccion_oaipcs` para anular alertas. |
| **D-07** | `alcance_id`/`alcance_override` se deja **como está** (estandarizar a lo actual si hay pendiente). |
| **D-08** | `gis.infraestructuras_puntos` se deja **como está**. |
| **D-09** | Clasificación 1–3 se deja **como está**. |
| **D-10** | TAB-03/04/05 quedan **fuera de scope por ahora** (posible réplica futura en SPA; no se decide ahora). |
| **D-11** | Login institucional (SVC-09) se deja **para después**. |
| **D-12** | Campo «Naturaleza» se deja **de lado**. |
| **D-13** | Compromisos históricos sin espacio de diálogo: la **migración nula es adecuada**. |
| **D-14** | La validación inversa de estados: **solo las acciones sensibles de seguimiento tienen hitos**; los estados deben propagarse de forma segura al estado de la acción y del caso (como ya debe hacer la aplicación). |
| **D-15** | La **taxonomía actual de estados es la correcta y adecuada**. |
| **Shell** | El **nuevo shell reemplaza** al actual (no convivencia por feature flag). |

### 6.1 Bloqueadores que permanecen abiertos

1. **RLS y usuario de conexión:** confirmar que la app use `avisa_api` (sin `BYPASSRLS`) y no `neondb_owner`.
2. **Consolidación del unificado:** 449 tablas vivas vs. 273 declaradas; mientras no se incorporen las 28 del Anexo F y las 39 de deriva, el unificado y los artefactos SQL Server describen un esquema incompleto.
3. **`pgaudit` y TLS:** pendientes de infraestructura, no verificables desde catálogo.
4. **H-51 / H-82 / H-04:** decisiones de negocio sobre datos personales a precargar, `ref.base_legal_evidencia` y dictamen legal.

### 6.2 Preguntas abiertas de patrones (04–07)

**F1 — datos (`04_db_interrelationships.md` §8):**
1. ~~¿`compromiso ↔ reunión` es 1:N (`compromisos.reunion_id`) o N:M (puente `compromiso_reunion`)?~~ **Resuelta (D-03): N:1 — se mantiene `compromisos.reunion_id`; no se crea puente N:M.**
2. ¿`reuniones_dialogo` debe tener `mesa_id` (y/o `compromiso_id`) para cerrar caso→mesa→reunión→compromiso?
3. ¿`core.documentos` mantiene FKs tipadas o migra a vínculo polimórfico (`documento_vinculo`, migración 93)?
4. ¿`core.anulaciones` valida `entidad_tipo` con CHECK/FK lógica?
5. ¿`core.medios.entidad_id` pasa a UUID?
6. ¿`core.evento` se enlaza a caso/reunión/mesa/compromiso o es deliberadamente externo?
7. ¿`compromiso_evento` referencia `core.evento` o es solo log?
8. ¿`mesa_miembros.actor_uid` pasa a NOT NULL?
9. ¿`actor_organizacion` existe como alias de `actor_membresia`?
10. ¿Qué política única de `ON DELETE` prevalece para `caso_id`?

**F2 — modales (`05_ui_modal_patterns.md` §8):**
11. ¿El alta de actor siempre pasa por `app-actor-panel-alta` (incluido `compacto`) y se eliminan los inline?
12. ¿`app-alta-seguimiento` converge en `app-compromiso-panel`?
13. ¿El shell ofrece «Documento» en `+ Nuevo` y «Clima social» con `?crear=1`?
14. ¿Se crea modal canónico para subentidades de seguimiento?
15. ¿Mesa/Local/Autoridad/Institución requieren alta/edición?
16. ¿`abrirAlta()` en `actores.page.ts` es código muerto o falta cablear botón?
17. ¿La edición inline de la ficha de caso se mantiene o se unifica con panel?
18. ¿Se extrae una primitiva `shared/ui` de modal/drawer?

**F3 — navegación (`06_ui_navigation_patterns.md` §9):**
19. ¿El launcher reemplaza a `/mapa` como primera vista o se crea en `/`?
20. ¿Qué pasa con `/directorio` (launcher oculto)?
21. ¿Se unifican `/directorio/personas`↔`/actores` y `/organizaciones`↔`/instituciones`?
22. ¿La creación vive solo en el shell o también en cada página?
23. ¿Se estandariza `?registrar=` para todos los tipos?
24. ¿`/administracion/etl` tiene guard de rol?
25. ¿Qué módulos fuera de alcance siguen en la barra?
26. ¿`/reportes` vuelve al menú o se retira?
27. ¿`/mesas` y `/casos/sin-caso` tienen entrada propia?
28. ¿Se usa `data.titulo` o se elimina?
29. ¿El menú se adapta por rol (reordenar/secciones) o basta ocultar?
30. ¿`/mapa` enlaza a `/casos` filtrado por región?
31. ¿Cómo se mapea la taxonomía propuesta a los 7 grupos actuales?
32. ¿Los formularios públicos por token se unifican en una URL?

> La lista completa de 31 preguntas de síntesis está en `07_patterns_synthesis.md` §7.

---

## 7. Nota de método

- El diagnóstico de base de datos se hizo contra la **base viva Neon** (PostgreSQL 18.7) con consultas de solo lectura a `information_schema`, `pg_catalog`, `pg_policies`, `pg_indexes`, `pg_proc`, `pg_views`, `pg_matviews`, `pg_trigger`, `pg_type`.
- El diagnóstico de UI se hizo sobre el **código Angular** (`angular/src/app`) y la documentación `docs/07_frontend/`, tomando el código como fuente cuando hay discrepancia documental.
- No se modificó código, migraciones ni objetos de base de datos.
- Los informes de detalle están en `docs/08_requisitos_avanzado/`: `01_db_diff.md`, `02_ui_diff.md`, `03_ux_design_patterns.md`, `04_db_interrelationships.md`, `05_ui_modal_patterns.md`, `06_ui_navigation_patterns.md`, `07_patterns_synthesis.md`.
- `04` se obtuvo con consultas de solo lectura a `pg_constraint`/`information_schema`/`pg_class`/`pg_attribute` (842 FKs, 25 esquemas).
- `05` y `06` se obtuvieron por inspección del código Angular (`angular/src/app`) y de las migraciones.
- `03` y `07` sintetizan los patrones F1/F2/F3; `07` corrige la lectura literal de `03`.
- No se modificó código, migraciones ni objetos de base de datos.

---

## 8. Oportunidades — informe final

Oportunidades para aplicar los **patrones de buena práctica ya existentes** (usados en alguna parte pero no en todas), los **patrones propuestos** (F1 multi-padre, F2 modal canónico, F3 navegación homogénea) y los **patrones compatibles pero faltantes** (encajan con la arquitectura actual y no existen).

**Leyenda:** `Existente` = buena práctica ya presente en algún punto; `Falta` = dónde no se aplica; `Tipo` = Existente / Propuesto / Compatible-faltante.

### 8.1 F1 — Asignación multi-padre / polimórfica (datos)

| ID | Oportunidad | Evidencia actual | Dónde falta / ramificación | Tipo |
|---|---|---|---|---|
| A-01 | Modelar `compromiso ↔ reunión` como N:M (o 1:N) | `core.compromisos.reunion_id` nullable FK + `ix_compromisos_reunion_id` | 0/56 filas; sin FK inversa; sin puente `compromiso_reunion`; `compromiso_vinculos` no sirve (solo compromiso↔compromiso) | Propuesto |
| A-02 | Cerrar cadena `caso → mesa → reunión → compromiso` | `mesas_dialogo.caso_id` 21/21; `compromisos.caso_id` 56/56 | `reuniones_dialogo` sin `mesa_id`; `reuniones_dialogo.caso_id` 0/36 | Propuesto |
| A-03 | Unificar mecanismos de vínculo | FKs tipadas nullable + tablas polimórficas + puentes | Dos mecanismos conviven; no hay regla única | Compatible-faltante |
| A-04 | Estandarizar `ON DELETE` | — | `caso_id`: CASCADE (compromisos/demandas/alertas), SET NULL (documentos/mesas), NO ACTION (reuniones) | Compatible-faltante |
| A-05 | Estandarizar `entidad_tipo`/`entidad_id` | `adjunto` (CHECK 7 tipos, índice), `tablero_tarjeta` (UNIQUE) | `anulaciones` sin CHECK/FK/UNIQUE; `notificaciones` sin compromiso/reunion; `adjunto` sin actor/organizacion; `medios.entidad_id` texto; `evento_asistencia.organizacion_id` texto | Compatible-faltante |
| A-06 | `core.documentos` polimórfico | `adjunto`/`medios` polimórficos; `documento_vinculo` (migración 93) | `documentos` solo `caso_id`/`reunion_id`; sin `mesa_id`/`compromiso_id`/`alerta_id`/`demanda_id`/`actor_id`/`hito_id` | Propuesto |
| A-07 | Enlazar `core.evento` al grafo | `evento_asistencia` → actores | `evento` sin FKs a caso/reunión/mesa/compromiso; `alerta_origen`/`local_codigo` texto | Compatible-faltante |
| A-08 | `compromiso_evento` → `core.evento` | — | Solo `compromiso_id` + `usuario_id`; no enlaza `core.evento` | Compatible-faltante |
| A-09 | `core.medios.entidad_id` UUID | `adjunto.entidad_id` UUID | `medios.entidad_id` texto | Compatible-faltante |
| A-10 | `mesa_miembros.actor_uid` NOT NULL / poblar | `mesa_miembros` 62 filas | 62/62 `actor_uid` NULL | Compatible-faltante |
| A-11 | Validar `core.anulaciones` | `adjunto` CHECK | `anulaciones` sin CHECK/FK/UNIQUE | Compatible-faltante |
| A-12 | Aclarar `compromiso_vinculos` | — | Parece genérico pero ambos extremos son `compromisos` | Compatible-faltante |
| A-13 | `actor_membresia` vs `actor_organizacion` | `actor_membresia` 321 filas | No existe `actor_organizacion`; confirmar alias | Compatible-faltante |
| A-14 | `demandas` ↔ reunión/mesa | `demandas` caso/alerta/documento | Sin `reunion_id`/`mesa_id` | Propuesto |
| A-15 | `alertas_tempranas` ↔ reunión/compromiso/documento | `alertas_tempranas` caso/mesa | Sin `reunion_id`/`compromiso_id`/`documento_id` | Propuesto |
| A-16 | `compromisos` ↔ documento directo | `documento_origen_id`/`documento_fuente_id` | 0/56; sin FK directa a `documentos` de reunión | Propuesto |
| A-17 | `reuniones_dialogo` ↔ mesa | `mesas_dialogo` 21 | Sin `mesa_id` en reuniones | Propuesto |
| A-18 | Poblar `compromisos.reunion_id` | columna existe | 0/56 | Existente (sin poblar) |
| A-19 | Poblar `compromisos.mesa_id` | columna existe | 0/56 | Existente (sin poblar) |
| A-20 | Poblar `compromisos.demanda_id` | columna existe | 10/56 | Existente (sin poblar) |
| A-21 | Poblar `compromisos.documento_origen_id` | columna existe | 0/56 | Existente (sin poblar) |
| A-22 | Poblar `documentos.reunion_id` | columna existe | 4/174 | Existente (sin poblar) |
| A-23 | Poblar `demandas.caso_id` | columna existe | 61/231; 170 sin caso | Existente (sin poblar) |
| A-24 | Poblar `reuniones_dialogo.caso_id` | columna existe | 0/36 | Existente (sin poblar) |
| A-25 | Poblar `alertas_tempranas.caso_id` | columna existe | 51/90 | Existente (sin poblar) |
| A-26 | Revisar `compromisos.clase` CHECKs | `clase` + CHECKs | `multisectorial` 0 filas; `mesa_id` 0 | Compatible-faltante |
| A-27 | Revisar `estado_id` legado vs `estado_seguimiento_id` | dos columnas | `estado_id` NOT NULL legado; `estado_seguimiento_id` nullable | Compatible-faltante |

### 8.2 F2 — Modal canónico / formularios (UI)

| ID | Oportunidad | Evidencia actual | Dónde falta / ramificación | Tipo |
|---|---|---|---|---|
| B-01 | Eliminar alta inline de actor en `vincular-actor` | `app-actor-panel-alta` canónico (6 usos) | `vincular-actor.component.ts` «Alta rápida» inline | Existente no aplicado |
| B-02 | Eliminar alta inline de actor en `lista-asistencia` | canónico | `resultados/lista-asistencia.component.ts` inline por fila | Existente no aplicado |
| B-03 | Converger `app-alta-seguimiento` en `app-compromiso-panel` | `app-compromiso-panel` canónico | `app-alta-seguimiento` (acción sensible/multisectorial) | Existente no aplicado |
| B-04 | Converger `app-clima-social-crear` / inline resultados en `app-documento-panel` | `app-documento-panel` canónico | `clima-social-crear`, `resultados.page.ts` inline | Existente no aplicado |
| B-05 | `demandas-sin-caso` inline modal → `app-demanda-panel` | `app-demanda-panel` canónico | `demandas-sin-caso.page.ts` inline | Existente no aplicado |
| B-06 | Edición inline de caso → panel o declarar | `app-caso-panel` alta | `caso-detalle.page.ts` `abrirEdicion` inline | Compatible-faltante |
| B-07 | Modal canónico de Mesa | `app-mesa-panel` consulta | Sin alta/edición | Compatible-faltante |
| B-08 | Modal canónico de Local | `locales.page.ts` ficha | Sin alta/edición | Compatible-faltante |
| B-09 | Modal canónico de Autoridad | `app-actor-panel` edición | Sin alta | Compatible-faltante |
| B-10 | Modal canónico de Institución | `instituciones.page.ts` lectura | Sin alta/edición | Compatible-faltante |
| B-11 | Modal canónico de Producto/resultado | `app-producto-panel` consulta | Carga inline en `resultados.page.ts` | Compatible-faltante |
| B-12 | Modales canónicos de seguimiento (hito, mediación, sensemaking, vínculos, escalamiento, sesión, percepción, devolución, vínculo actores) | Cada uno con inline | Sin patrón común | Compatible-faltante |
| B-13 | Cablear `abrirAlta()` en `actores.page` | `abrirAlta()` existe | Sin botón que lo llame | Existente no aplicado |
| B-14 | Extraer primitiva `app-modal-panel`/`app-drawer-panel` | `modal-salida.ts` (`salirModal`, `esDialogoSuperior`) | Scrim/cabecera/foco/Escape copiados por panel | Compatible-faltante |
| B-15 | Generalizar herencia de contexto | `app-actor-panel-alta` acepta `regionCaso`/`tipoInicial` | Shell sin región; inline duplicados parcial/nada; `actor-panel` pierde contexto al navegar | Existente no aplicado |
| B-16 | Formalizar modo `compacto` | `app-actor-panel-alta` modo `compacto` | Duplicados inline replican solo mínimo | Compatible-faltante |
| B-17 | Unificar `app-exportar-menu` vs `exportar-alertas-menu` | `app-exportar-menu` (4) | `exportar-alertas-menu` propio; `descargas` directo en muchas páginas | Existente no aplicado |
| B-18 | Unificar `app-tabla` vs `<table>` | `app-tabla` (12) | 31 archivos con `<table>` crudo | Existente no aplicado |
| B-19 | Aplicar `app-anular-panel` a todas las entidades anulables | 7 páginas | reuniones, mesas, resultados, clima-social, gobierno-sugerencias, seguimiento | Existente no aplicado |
| B-20 | Aplicar `app-adjuntos-panel` a todas las entidades con adjuntos | 3 paneles | caso-detalle, reunion-modal, actor-panel, demanda-panel, evento-panel, mesa-panel | Existente no aplicado |
| B-21 | Aplicar `app-mensaje-panel` a todos los flujos de mensajería | 2 (locales, reunion-modal) | alertas WhatsApp, casos, compromisos | Existente no aplicado |
| B-22 | Aplicar `app-territorio-buscador` a todos los inputs territoriales | 7 | caso-detalle, reunion-modal, mesa-panel, local | Existente no aplicado |
| B-23 | Aplicar `app-glosario` ampliamente | 5 | alertas, casos, compromisos, etc. | Existente no aplicado |
| B-24 | Aplicar `app-rango-fechas` a todos los filtros de rango | 2 (estadisticas-compromisos, dashboard) | alertas, casos, compromisos, documentos | Existente no aplicado |
| B-25 | Aplicar `app-ayuda-columna` a todas las plantillas de importación | 1 (importar-panel) | compromisos, hitos, actores, etc. | Existente no aplicado |
| B-26 | Aplicar `app-barra-seleccion` a todos los listados con selección | 11 | reuniones, mesas, resultados, clima-social, gobierno-sugerencias | Existente no aplicado |
| B-27 | Aplicar `app-paginacion` a los listados restantes | 22 | listados sin paginación | Existente no aplicado |
| B-28 | Aplicar `app-avisos`/`app-icono` consistentemente | transversal | — | Existente no aplicado |
| B-29 | Cablear o retirar `app-ia-documento` y `app-matriz-equipo` | existen | No referenciados en plantillas | Compatible-faltante |
| B-30 | `app-hitos-panel` inline → modal canónico de hito | `app-hitos-panel` (3) | Alta inline dentro del panel | Compatible-faltante |

### 8.3 F3 — Navegación / entrada (UI)

| ID | Oportunidad | Evidencia actual | Dónde falta / ramificación | Tipo |
|---|---|---|---|---|
| C-01 | Crear launcher home de botones grandes como primera vista | `/directorio` (3 tarjetas) es el único launcher y está oculto | `/` → `/mapa`; no hay launcher | Propuesto |
| C-02 | Homogeneizar botones del shell | barra = enlace directo | cabecera mezcla enlace, dropdown filtro, dropdown navegación, dropdown panel | Propuesto |
| C-03 | Reorganizar IA en Entrada/Repositorios/Análisis/Productos | 7 grupos actuales | Organizado por etapa/área, no por intención | Propuesto |
| C-04 | Promover o retirar `/directorio` | 3 tarjetas | Fuera de `ENLACES_NAV` | Compatible-faltante |
| C-05 | Unificar `/directorio/personas` ↔ `/directorio/actores` | mismo `ActoresPage` | Dos URLs | Compatible-faltante |
| C-06 | Unificar `/directorio/organizaciones` ↔ `/directorio/instituciones` | dos páginas | Tres representaciones (ruta, menú, importación) | Compatible-faltante |
| C-07 | Unificar formularios públicos por token | mismo `FormularioPublicoPage` | Dos URLs | Compatible-faltante |
| C-08 | Estandarizar `?registrar=` para todos los tipos | caso/alerta/compromiso/demanda/documento | clima navega sin param; documento sin disparador | Existente no aplicado |
| C-09 | Añadir «Documento» a `+ Nuevo` | `?registrar=documento` existe | Sin entrada en shell | Existente no aplicado |
| C-10 | Corregir `+ Nuevo` → Clima social | `?crear=1` existe | `abrirRegistro('clima')` navega sin param | Existente no aplicado |
| C-11 | Estandarizar `?abrir=` | alertas/compromisos/documentos/actores | casos, reuniones, mesas, resultados, clima-social, gobierno-sugerencias | Existente no aplicado |
| C-12 | Estandarizar `?q=` | 16 consumidores | — | Existente no aplicado |
| C-13 | Consumir `data.titulo` | 10 rutas lo declaran | Ningún componente lo lee | Compatible-faltante |
| C-14 | Estandarizar `exacto` | 4 enlaces | Resto usa comportamiento por defecto | Compatible-faltante |
| C-15 | Añadir guards de rol | solo `sesionGuard`/`visitanteGuard` | `/administracion/etl` sin chequeo | Compatible-faltante |
| C-16 | Home por rol | — | Todos aterrizan en `/mapa` | Propuesto |
| C-17 | Menú por rol (reordenar/secciones) | solo oculta enlaces | No reordena/sustituye | Compatible-faltante |
| C-18 | Gatear módulos fuera de alcance con feature flags | `FeatureFlagsService` existe | RED-RADAR, matriz, etc. visibles | Existente no aplicado |
| C-19 | Decidir `/reportes`, `/casos/sin-caso`, `/mesas` | `/reportes` oculta; otros sin entrada | — | Compatible-faltante |
| C-20 | Corregir etiqueta ≠ título | «Plantillas»→`/exportaciones`, etc. | — | Compatible-faltante |
| C-21 | `/mapa` → `/casos` filtrado por región | `mapa-sitio.md` lo afirma | Código no lo implementa | Compatible-faltante |
| C-22 | Integrar `/resumen`, `/direccion`, `/bandeja` en modos/launcher | puntos de entrada alternativos | — | Propuesto |
| C-23 | Estandarizar ubicación de creación | shell vs página | Dos modelos conviven | Propuesto |
| C-24 | Estandarizar `?alta=` | organizaciones/instituciones | — | Existente no aplicado |
| C-25 | Breadcrumbs / back navigation | — | — | Compatible-faltante |
| C-26 | Enlace «Inicio»/launcher en shell | marca → `/mapa` | — | Propuesto |
| C-27 | Launcher por rol | — | — | Propuesto |
| C-28 | Unificar «Locales» vs «Auditorios» | N-06 | — | Compatible-faltante |
| C-29 | Entrada de menú para `/casos/sin-caso` | N-07 | — | Compatible-faltante |
| C-30 | Decidir/documentar `/busqueda` y `/notificaciones` solo en cabecera | N-09 | — | Compatible-faltante |
| C-31 | Retirar/gatear módulos fuera de alcance de la barra | N-01 | — | Existente no aplicado |
| C-32 | Entradas de menú para AUD-01 y PAN-09 | N-02 | — | Compatible-faltante |
| C-33 | Home dependiente del rol | N-08 | — | Propuesto |

### 8.4 Transversales (roles, PII, auditoría, documental, IA, UX)

| ID | Oportunidad | Evidencia actual | Dónde falta / ramificación | Tipo |
|---|---|---|---|---|
| D-01 | Restaurar enmascarado PII por rol | `puedeVerPii` | `capacidades.service.ts:271-273` = true | Existente no aplicado — **D-04: PII queda como deuda (no se reactiva ahora)** |
| D-02 | Construir AUD-01 bitácora | `audit.datos_personales_acceso`, `audit.descargas` | Sin ruta/componente/endpoint | Compatible-faltante |
| D-03 | Construir PAN-09 envíos | `POST /v1/mensajes/correo`, `alerts/[id]/whatsapp` | Sin bandeja/registro | Compatible-faltante |
| D-04 | Alinear rol único vs unión | `roles().some(...)` | ERS §6.1 H-79 | Compatible-faltante — **D-05: un rol por sesión** |
| D-05 | Corregir `auditor` | `ESCRIBEN` | Sin crear/editar | Compatible-faltante |
| D-06 | Gate «alertas aprobadas» Alta Dirección | G21 en base | Sin gate visual | Compatible-faltante |
| D-07 | Confirmar excepción `direccion_oaipcs` anular alertas | migración 78 | ERS dice Borrar=No | Compatible-faltante — **D-06: se mantiene la excepción** |
| D-08 | Exponer `permiso_aprobacion` | `core.vw_permiso_aprobacion` | Sin endpoint/pantalla | Compatible-faltante |
| D-09 | Aplicar `puedeModificar(clasificacion)` a todas las entidades | solo alertas/archivo | casos, compromisos, documentos, actores | Existente no aplicado |
| D-10 | Documentar/validar `formatosExportacion` | sectorista sin JSON | No está en ERS | Compatible-faltante |
| D-11 | Política documental única | `features/documentos` | Adjuntos en `core.adjunto` vs `core.documentos` | Propuesto |
| D-12 | Mostrar guardrails G19–G25 | base los impone | Sin reason codes/insignia | Compatible-faltante |
| D-13 | Unificar extracción IA | `extraccion-ia`, `ia-documento`, `ia-chat` | Múltiples puntos | Existente no aplicado |
| D-14 | «Priorizado» en todas las entidades | alertas/casos/mapa | compromisos, actores, organizaciones, espacios | Existente no aplicado |
| D-15 | Filtro Región en todos los listados | `sector-filtro`, `SectorService` | Parcial | Existente no aplicado |
| D-16 | Cascada anulación/restauración consistente | `core.anular_caso`/`restaurar_caso` | UI parcial | Existente no aplicado |
| D-17 | Ayuda contextual amplia | `ayudas.service` | Parcial | Existente no aplicado |
| D-18 | Vocabulario consistente | latente/manifiesto, GORE, «sin dato» | Parcial | Existente no aplicado |
| D-19 | Tema/densidad en launcher/modos | `tema.service` | — | Existente no aplicado |
| D-20 | Feature flags para módulos experimentales | `FeatureFlagsService` | No usado en nav | Existente no aplicado |
| D-21 | Auditoría de accesos/exportaciones en UI | `audit.descargas` | Sin pantalla | Compatible-faltante |
| D-22 | Aviso de lectura PII auditada | texto en `actor-panel` | Sin confirmación visible | Compatible-faltante |
| D-23 | Mostrar nivel de clasificación | `maxClasificacion` | Parcial | Existente no aplicado |
| D-24 | Cinco estados uniformes | `sin-dato`/`empty-state` | Sin «sin permiso» uniforme | Compatible-faltante |
| D-25 | Títulos-conclusión (P-2) | — | Títulos son rótulos | Compatible-faltante |
| D-26 | Modo dual trabajo/ejecutivo | — | No implementado | Propuesto |
| D-27 | Salida dual Office/Minister | — | No existe | Propuesto |
| D-28 | Accesibilidad/contraste AA | `auditoria-tema-oscuro.md` | Pendiente | Compatible-faltante |
| D-29 | `rango-fechas` consumidores | 2 | — | Existente no aplicado |
| D-30 | `data.titulo` consumidor | 10 rutas | — | Compatible-faltante |
| D-31 | `auditor` fuera de `VEN_TABLERO_POLITICO`/`ESCRIBEN_SEGUIMIENTO` | R-04 | — | Compatible-faltante |
| D-32 | Rol de viceministerio / ámbito de subsector | R-07 | — | Compatible-faltante |
| D-33 | Perfil C / `externo_publico` sin UI (Extranet) | R-08 | — | Compatible-faltante |
| D-34 | Aclarar clasificación 1–3 vs 0–5 | R-09 | — | Compatible-faltante — **D-09: clasificación 1–3 se mantiene como está** |
| D-35 | Recorte territorial por región en `/mapa` es en cliente | X-12 | — | Compatible-faltante |
| D-36 | Notificación de lectura de PII auditada en UI | X-13 | — | Compatible-faltante |
| D-37 | Ayuda contextual parcial | X-10 | — | Existente no aplicado |
| D-38 | Guardrails G19–G25 no visibles | X-11 | — | Compatible-faltante |
| D-39 | Contraste AA en tema oscuro | X-14 | — | Compatible-faltante |
| D-40 | Cinco estados solo parciales | X-03 | — | Compatible-faltante |

### 8.5 Datos / DB — compatibles faltantes

| ID | Oportunidad | Evidencia actual | Dónde falta / ramificación | Tipo |
|---|---|---|---|---|
| E-01 | `hitos_compromiso.fecha_vencimiento` + índice | v10 §20.10 | Ausente | Compatible-faltante |
| E-02 | Reconciliar `cat_estados_caso` | 3 filas | Falta `En seguimiento`; `Activo` vs `Abierto` | Compatible-faltante — **D-01: no cambiar `cat_estados_caso`** |
| E-03 | Endurecer `core.casos` NOT NULL | v10 §20.6 | Nullables | Compatible-faltante |
| E-04 | Endurecer `core.alertas_tempranas` NOT NULL + deprecar `nivel_riesgo_id` | v10 §20.7 | Nullables; `nivel_riesgo_id` | Compatible-faltante |
| E-05 | Cerrar RLS gaps | 122 tablas con RLS | 4 tablas PII + 4 clasificación sin RLS | Compatible-faltante |
| E-06 | G23 + `base_legal` + columnas PII en claro | §13.6.ter | Sin trigger; `LEGADO_AVISA_2026` | Compatible-faltante |
| E-07 | Consolidar 28 Anexo F + 39 deriva | 449 vs 273 | Unificado incompleto | Compatible-faltante |
| E-08 | Reconciliar catálogos | 4 vs 5 estados; `Medio` vs `Moderado` | — | Compatible-faltante — **D-02: se mantienen los 4 estados vigentes** |
| E-09 | Alinear nombres PII | `dni_cifrado` vs `documento_cifrado` | — | Compatible-faltante |
| E-10 | `gis.infraestructuras_puntos` tabla vs vista | Anexo F | Vista | Compatible-faltante — **D-08: se deja como está** |
| E-11 | Retirar `archive.*` / `legacy.*` | 4 + 87 | — | Compatible-faltante |
| E-12 | Normalizar teléfonos / `dni_hmac` | 606 / 45 duplicados | — | Compatible-faltante |
| E-13 | Migrar 83 alertas `estado_legado` | ERS §12.6 | — | Compatible-faltante |
| E-14 | Documentar 9 `reporte` sin `flujo_definicion_id` | ERS §12.1 | — | Compatible-faltante |
| E-15 | `COMMENT ON` 6 tablas | Anexo F | — | Compatible-faltante |
| E-16 | Verificar `avisa_api` vs `neondb_owner` | §13.6.ter | — | Compatible-faltante |
| E-17 | Retirar artefactos temporales del unificado | 3 tablas | — | Compatible-faltante |
| E-18 | Revisar filas extra de catálogos | subsectores, tipos_documento, tipos_hecho, roles_actor | — | Compatible-faltante |
| E-19 | Clasificar 45 vs 37 vistas | ERS §12.1 | — | Compatible-faltante |
| E-20 | Portabilidad SQL Server | RNF-05 | — | Compatible-faltante |
| E-21 | Reporte de calidad | RF-M01/M02 | — | Compatible-faltante |
| E-22 | `pgaudit` / TLS | §13.6.ter | — | Compatible-faltante |
| E-23 | `core.anulaciones` validación | sin CHECK/FK | — | Compatible-faltante |
| E-24 | `core.medios.entidad_id` UUID | texto | — | Compatible-faltante |
| E-25 | `core.evento` links | sin FKs | — | Compatible-faltante |
| E-26 | `core.compromiso_evento` → evento | sin FK | — | Compatible-faltante |
| E-27 | `core.mesa_miembros.actor_uid` | 62/62 NULL | — | Compatible-faltante |
| E-28 | `actor_membresia` vs `actor_organizacion` | — | — | Compatible-faltante |
| E-29 | Política `ON DELETE` | heterogénea | — | Compatible-faltante |
| E-30 | `entidad_id` types | UUID vs text | — | Compatible-faltante |
| E-31 | CHECK lists | incompletos | — | Compatible-faltante |
| E-32 | `compromiso_vinculos` aclarar | no genérico | — | Compatible-faltante |
| E-33 | `core.documentos` polimórfico | migración 93 | — | Compatible-faltante |
| E-34 | `reuniones_dialogo.mesa_id` | ausente | — | Compatible-faltante |
| E-35 | `compromisos.reunion_id` poblar/modelar | 0/56 | — | Compatible-faltante |
| E-36 | Procedimiento de incidentes ANPDP | §13.6.ter | No implementado | Compatible-faltante |
| E-37 | `alcance_id` vs `alcance_override` | v10 §20.6 | Documentar/renombrar | Compatible-faltante — **D-07: se deja como está** |
| E-38 | `core.casos.alcance_override` | v10 §20.6 | — | Compatible-faltante — **D-07: se deja como está** |

### 8.6 Reutilización de componentes compartidos — uso actual vs faltante

| Componente | Usos actuales | Dónde falta | Oportunidad |
|---|---|---|---|
| `app-anular-panel` | 7 páginas | reuniones, mesas, resultados, clima-social, gobierno-sugerencias, seguimiento | B-19 |
| `app-adjuntos-panel` | 3 paneles | caso-detalle, reunion-modal, actor-panel, demanda-panel, evento-panel, mesa-panel | B-20 |
| `app-mensaje-panel` | 2 | alertas WhatsApp, casos, compromisos | B-21 |
| `app-tabla` | 12 archivos | 31 archivos con `<table>` crudo | B-18 |
| `app-barra-seleccion` | 11 páginas | reuniones, mesas, resultados, clima-social, gobierno-sugerencias | B-26 |
| `app-exportar-menu` | 4 páginas | alertas (menú propio), casos, compromisos, directorio, documentos | B-17 |
| `app-territorio-buscador` | 7 archivos | caso-detalle, reunion-modal, mesa-panel, local | B-22 |
| `app-glosario` | 5 archivos | alertas, casos, compromisos, etc. | B-23 |
| `app-paginacion` | 22 archivos | listados sin paginación | B-27 |
| `app-rango-fechas` | 2 archivos | alertas, casos, compromisos, documentos | B-24 |
| `app-ayuda-columna` | 1 archivo (importar-panel) | compromisos, hitos, actores, etc. | B-25 |
| `app-actor-panel-alta` | 6 contenedores | `vincular-actor`, `lista-asistencia` (inline) | B-01, B-02 |
| `app-compromiso-panel` | 2 | `app-alta-seguimiento` duplica | B-03 |
| `app-documento-panel` | 1 | `clima-social-crear`, `resultados` inline | B-04 |
| `app-demanda-panel` | 1 | `demandas-sin-caso` inline | B-05 |
| `app-reunion-modal` | 2 | — | — |
| `app-mesa-panel` | 1 (consulta) | sin alta/edición | B-07 |
| `app-producto-panel` | 1 (consulta) | sin alta/edición | B-11 |
| `app-hitos-panel` | 3 | alta inline | B-30 |
| `app-sugerencia-form` | 1 | — | — |
| `app-clima-social-crear` | 1 | — | — |
| `app-alta-seguimiento` | 2 | — | B-03 |
| `app-importar-panel` | 1 | — | — |
| `modal-salida.ts` | transversal | falta primitiva común de modal/drawer | B-14 |

### 8.7 Mecanismos de entrada — estandarización

| Mecanismo | Usado en | Faltante | Oportunidad |
|---|---|---|---|
| `?registrar=` | casos, alertas, compromisos, caso-detalle (demanda), documentos | clima (navega sin param), documento (sin disparador en shell) | C-08, C-09, C-10 |
| `?crear=1` | clima-social | — | C-10 |
| `?alta=` | organizaciones, instituciones | — | C-24 |
| `?abrir=` | alertas, compromisos, documentos, actores | casos, reuniones, mesas, resultados, clima-social, gobierno-sugerencias | C-11 |
| `?q=` | 16 consumidores | — | C-12 |
| `data.titulo` | 10 rutas lo declaran | ningún consumidor | C-13 |
| `exacto` | 4 enlaces | resto | C-14 |
| Guards de rol | solo `sesionGuard`/`visitanteGuard` | `/administracion/etl` | C-15 |
| Home por rol | — | todos → `/mapa` | C-16 |
| Launcher | `/directorio` (oculto) | primera vista | C-01 |

### 8.8 Pantallas y UX (de `02_ui_diff.md`)

| ID | Oportunidad | Evidencia | Tipo |
|---|---|---|---|
| F-01 | TAB-03 casos estancados (`vw_casos_estancados`) | §3.2 | Compatible-faltante — **D-10: fuera de scope por ahora** |
| F-02 | TAB-04 foto Alta Dirección (`mv_dashboard_alta_direccion`) | §3.2 | Compatible-faltante — **D-10: fuera de scope por ahora** |
| F-03 | TAB-05 alertas por estado/prioridad (`core.vw_alerta_estado`) | §3.2 | Compatible-faltante — **D-10: fuera de scope por ahora** |
| F-04 | PAN-11 ficha de zona y directorio de autoridades | §3.2 | Compatible-faltante |
| F-05 | Perfil territorial (catálogo artes, OSPA por caleta) | §3.2 | Compatible-faltante |
| F-06 | Vistas 2027 (red de actores, explicación riesgo, resumen ejecutivo, simulador, etc.) | §3.2 | Compatible-faltante |
| F-07 | `/reuniones` registro real con banderas | §3.4 | Compatible-faltante |
| F-08 | `/resultados` IA real (hoy `setTimeout`) | §3.4 | Compatible-faltante |
| F-09 | `/alertas` WhatsApp real (hoy portapapeles) | §3.4 | Compatible-faltante |
| F-10 | `/documentos` validación por fragmento y lista blanca por fuente | §3.4 | Compatible-faltante |
| F-11 | `/casos` pendientes (vincular duplicado, matriz XLSX, selector sectorista, franja hitos) | §3.4 | Compatible-faltante |
| F-12 | `/casos/:codigo` pendientes (recalcular riesgo, apellidos/nombres, categoría AT/RR/PAR, clasificación compromisos, pestañas Reuniones/Productos, autor documentos, export PDF actores, bloques Reportes/Documentos) | §3.4 | Compatible-faltante |
| F-13 | `/compromisos` pendientes (recordatorios, `avisoSinVencimiento`, historial nudos, validación punto focal) | §3.4 | Compatible-faltante |
| F-14 | `/dashboard` aging | §3.4 | Compatible-faltante |
| F-15 | `/red-radar` conector de señales y «convertir en alerta» | §3.4 | Compatible-faltante |
| F-16 | `/clima-social` región y carga desde pantalla | §3.4 | Compatible-faltante |
| F-17 | `/directorio/locales` editar distrito y coordenadas reales | §3.4 | Compatible-faltante |
| F-18 | `/directorio/autoridades` universo fuera de PRODUCE y agenda | §3.4 | Compatible-faltante |
| F-19 | `/gobierno-sugerencias` registro automático en `agent.run_log`/`lessons_learned` | §3.4 | Compatible-faltante |
| F-20 | `/administracion/etl` acciones deshabilitadas y pestañas ERS | §3.4 | Compatible-faltante |
| F-21 | `/acceso` SSO/2FA (SVC-09) | §3.4 | Compatible-faltante — **D-11: se deja para después** |
| F-22 | `/preferencias` persistencia en servidor | §3.4 | Compatible-faltante |
| F-23 | `/mapa` leyenda/coropleta/tasa por 100k | §3.4 | Compatible-faltante |
| F-24 | `/bandeja` indicador de completitud | §3.4 | Compatible-faltante |
| F-25 | Shell «Registrar» sin cambiar de pantalla | §3.4 | Compatible-faltante |
| F-26 | Transversal `rango-fechas`, tabla única, descriptor de formulario | §3.4 | Compatible-faltante |
| F-27 | `/administracion` catálogos de prioridad/plazos/destinatarios | §3.4 | Compatible-faltante |

---

## 9. Tabla maestra de pendientes (RF y transversales) — Documento de Modificaciones V1.2

La tabla maestra actualizada, con **estado actual por ítem** (Implementado / Parcial / Pendiente / Por validar), está en **§4**. Este apartado se conserva como referencia de la numeración.

> Resumen: 10 implementados, 15 parciales, 6 pendientes, 4 resueltos por decisión (D-12…D-15) (35 filas).

---

## 10. Índice maestro de hallazgos

| Documento | Contenido |
|---|---|
| `00_diagnostics.md` (este) | Resumen ejecutivo, diagnóstico DB/UI, **cuadro actualizado de RFs/transversales con estado (§4)**, convergencias, decisiones abiertas, **oportunidades (informe final, §8)** y referencia a la tabla maestra (§9) |
| `01_db_diff.md` | Base viva Neon vs. ERS/v10: inventario, ausencias, deriva, RLS, integridad, calidad de datos |
| `02_ui_diff.md` | SPA Angular vs. ERS/v10: rutas, pantallas faltantes/extra/incompletas, roles, navegación, UX |
| `03_ux_design_patterns.md` | Deducción inicial de patrones UX (lectura literal de ejemplos; superada por 07) |
| `04_db_interrelationships.md` | 842 FKs, 25 esquemas, padres nullable, tablas polimórficas, puentes, grafo de entidades, brechas F1 |
| `05_ui_modal_patterns.md` | Inventario de paneles/modales, duplicación por entidad, puntos de entrada, herencia de contexto, primitivas |
| `06_ui_navigation_patterns.md` | Rutas, `ENLACES_NAV`, launcher/entrada, mecanismos de creación, inconsistencias, IA por intención, roles |
| `07_patterns_synthesis.md` | Síntesis de patrones F1/F2/F3, evidencia en toda la app, ramificaciones y preguntas abiertas |
