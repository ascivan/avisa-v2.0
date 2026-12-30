# Diagnóstico integral AVISA — base viva (Neon) vs. UI vs. especificaciones

**Fecha:** 2026-12-30
**Alcance:** diagnóstico únicamente. No es un plan de ejecución ni una lista de cambios a aplicar.
**Fuentes:**
- `docs/refactor/01_db_diff.md` — base viva Neon vs. `ERS_AVISA_PRODUCE_v0.6.md` y `AVISA_PRODUCE_v10.md`.
- `docs/refactor/02_ui_diff.md` — SPA Angular vs. `ERS_AVISA_PRODUCE_v0.6.md` y `AVISA_PRODUCE_v10.md`.
- `docs/Documento de Modificaciones - Proyecto AVISA.md` (V1.2) — RFs y requerimientos transversales pendientes (ítems no tachados, excluyendo 🔮).

> Criterio de lectura: este documento describe **qué hay, qué difiere y qué queda abierto**. No decide qué se implementa.

---

## 1. Resumen ejecutivo

| Eje | Estado general | Hallazgo dominante |
|---|---|---|
| **Base de datos (Neon)** | Madura y más amplia que el esquema consolidado | No faltan tablas lógicas de v10; sobran **179 tablas** respecto del unificado (87 `legacy.*`, 20 particiones, 4 backups, 28 del Anexo F, 1 PostGIS, **39 de deriva posterior**). La brecha de integridad más grave es `core.hitos_compromiso` sin `fecha_vencimiento`. |
| **UI (SPA Angular)** | Madura, no es maqueta | 42 rutas con componente, 29 entradas de navegación, 30 features. Faltan pantallas núcleo del ERS (**AUD-01** bitácora de auditoría, **PAN-09** envíos) y el **enmascarado de PII está desactivado** (`puedeVerPii = true`). |
| **RFs / transversales pendientes** | Documento V1.2 con ítems no tachados | Pendientes complejos: PII/auditoría, alias, historial de asistencia, cargas masivas, entidades orgánicas, política documental única, herencia en cascada, Matriz de Conflictos por API, y el modelo completo de Compromisos (hitos/estados/ficha/indicadores/validación). |

**Convergencia principal:** los tres ejes apuntan a los mismos focos: **protección de PII y auditoría**, **modelo de Compromisos (4 estados + hitos)**, **política documental única**, **herencia territorial en cascada** y **control de roles/clasificación**.

---

## 2. Base de datos viva (Neon) — diagnóstico

### 2.1 Inventario

- **31 esquemas, 449 tablas** en vivo; el esquema unificado declara **273**.
- **122 tablas con RLS** y **738 políticas**; sin tablas con RLS y cero políticas.
- **45 vistas** en vivo vs. **37** declaradas en ERS §12.1.
- **Sin enums** (`typtype='e'` = 0); v10 usa catálogos lookup `core.cat_*`.
- Extensiones: `pgcrypto` presente; **`pgaudit` no instalada**.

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

- **42 rutas con componente** (39 hijas del shell + `/acceso` + 2 formularios públicos por token).
- **29 entradas de navegación** en 7 grupos (28 visibles; `/reportes` oculta).
- **30 features**; sin placeholders `<app-en-migracion>`.
- La mayoría de pantallas llaman a endpoints reales `app/api/v1`.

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

## 4. RFs y requerimientos transversales pendientes (Documento de Modificaciones V1.2)

Ítems **no tachados** y **no 🔮** (según la convención del documento: tachado = cerrado; 🔮 = futuro).

### 4.1 RF-01 — Actores y Listas de Asistencia
- 🔧 **Protección reforzada de PII** — correo, teléfono y DNI cifrados y enmascarados según rol; auditoría de accesos y exportaciones.
- 🔧 **Auditoría** — usuario/fecha/hora en alta/edición y registro de consulta/exportación de datos personales descifrados.
- ➕ **Seguimiento de alias** — múltiples alias por actor (texto, tipo, vigencia).
- ➕ **Historial de asistencia por actor** — persistir cada lista de asistencia (evento + relación N:M) y consultarla desde la ficha.
- ➕ **Carga masiva de actores y organizaciones** — desde el caso, plantilla + vista previa + validación, con región/provincia/distrito por defecto del caso.
- ➕ **Entidades orgánicas y responsables por local** — catálogo institucional y alta de contactos asociados.

### 4.2 RF-02 — Alertas Tempranas
- ➕ **Política documental única en adjuntos** — adjunto como documento tipado con clasificación y auditoría.
- 🔧 **Aprobar alerta** — modal con código/título/etapa; confirmar cambia estado a Atendida.
- 🔧 **Solicitar modificación** — modal remitente/destinatario, motivo (≤500), estado → En modificación, notifica al sectorista.

### 4.3 RF-03 — Casos y Expediente Integral
- 🔧 **Datos generales del expediente** — actualizar Título, Región, Nivel de riesgo, Estado, Nivel de conflictividad, Resumen, Riesgo concreto, Temática, Subsector, Fecha de inicio, Sectorista y marca «Priorizado».
- ➕ **Política documental única** — documentos/evidencias del expediente como documento tipado con clasificación heredada.
- 🔧 **Archivar caso / Reabrir caso** — máquina Abierto → Archivado → Anulado con retorno Archivado → Abierto.

### 4.4 RF-05 — Compromisos
- 🔧 **Listado (vista Lista lineal)** — columnas Código, Región, Compromiso, Tipo, Estado (calculado + avance + hitos vencidos), Área responsable, Compartir; orden en servidor.
- 🔧➕ **Navegación, franja de resumen y filtros** — vistas Lista/Calendario/Indicadores, pestañas Vigentes·Cumplidos·Desestimados·Todos, selector Casos/Espacios, franja Vigentes·Cerrado·Establecidos, filtros combinables.
- 🔧 **Registrar y Editar compromisos** — tres bloques secuenciales (espacio de diálogo, actores participantes, compromisos asumidos).
- 🔧 **Exportar** — PDF con código legible; Reporte Mensual; Matriz Anexo 14 retirada del menú (centralizada en `/anexos`).
- ➕ **Modelo del compromiso** — ciclo de vida, hitos sin plazo y 4 estados calculados.
- ➕ **Gestión de hitos** — código `<comp>_H00#`, texto/área/estado/fecha/usuario, fórmula de avance, permisos por rol.
- ➕ **Ficha del Compromiso** — cabecera, metadatos, datos, adjuntos, hitos e historial.
- ➕ **Política documental única** en adjuntos del compromiso.
- ➕ **Vista de Indicadores** — tarjetas, ranking por área, situación de plazo, hitos/compromisos por estado, exportar CSV.
- ➕ **Bandeja de validación, alertas operativas y reportes** — plazo 24 h, recordatorios, reporte mensual, fórmula de cumplimiento.
- ➕ **Control de acceso por roles en Compromisos**.
- ➕ **Modelo de datos** — relación con espacio de diálogo, demanda, tipo, origen y auditoría.

### 4.5 Requerimientos Transversales
- ➕ **Herencia territorial en cascada** — región, ubicación y clasificación 0–5 hacia actores, organizaciones, compromisos, hitos y alertas; ediciones manuales, confirmaciones y aviso transitorio de 4 s.
- ➕ **Marca «Priorizado» unificada** — badge, filtro y orden en todos los listados; distinción automática/manual.
- ➕ **Sugerencias de coincidencia** — acotadas al ámbito territorial del caso; participantes previos del mismo espacio primero.
- ➕ **Importación y exportación automática de la Matriz de Conflictos** — endpoint dedicado, 25 columnas estandarizadas, código de caso reimportable.
- ➕ **Vista propia de los 17 anexos** (`/anexos`) — secciones con descarga Excel y retiro de botones de matrices de las vistas existentes.
- ➕ **Módulos fuera de alcance y estándar documental** — menú lateral depurado y estándar editorial/ortográfico.
- ➕ **Política documental única transversal** — todo adjunto de AACC como documento tipado con clasificación y auditoría.

### 4.6 Puntos pendientes de validación (sección 4 del documento)
- Campo **«Naturaleza»** en el registro de compromisos (confirmar con OAIPCS).
- Tratamiento de **compromisos históricos sin espacio de diálogo**.
- Validación de **propagación inversa** de estados en compromisos.
- Constancia de decisión sobre **taxonomía de estados y descarte de SESIGUE**.

---

## 5. Convergencias entre ejes (mismo foco visto desde DB, UI y RF)

| Foco | Base de datos | UI | RF / transversal |
|---|---|---|---|
| **PII y auditoría** | RLS deshabilitado en 4 tablas PII; columnas en claro escribibles; G23 ausente; `base_legal` único | `puedeVerPii = true`; sin pantalla AUD-01; sin notificación de lectura auditada | RF-01 PII + auditoría; AUD-01; G24 |
| **Compromisos (4 estados + hitos)** | `hitos_compromiso` sin `fecha_vencimiento`; catálogos 4 vs 5; 39 tablas de deriva del modelo de tres clases | `/compromisos` parcial (recordatorios, aviso sin vencimiento) | RF-05 modelo, hitos, ficha, indicadores, validación |
| **Política documental única** | Adjuntos en `core.adjunto` vs. `core.documentos`; 39 tablas de deriva | `/documentos` con validación por fragmento y lista blanca por MIME | RF-02/03/05 + transversal |
| **Herencia territorial en cascada** | Migración 107 (`herencia_cascada`) y columnas `region_heredada` presentes | Herencia parcial (alertas, casos) | T-C1 |
| **Máquina de estados del caso** | `cat_estados_caso` 3 filas; `Anulado` ortogonal; cascada y restauración OK | `/casos` parcial | RF-03 archivar/reabrir; H-43 |
| **Roles y clasificación** | `core.roles` 10 roles con `max_clasificacion`; RLS 122 tablas | Unión de roles; `auditor` sin edición; clasificación 1–3 | RF-05 control de acceso; ERS §6 |
| **Cargas masivas** | Tablas de importación/deriva | `features/importacion` existe (global) | RF-01/05 cargas masivas |
| **Entidades orgánicas / responsables** | `core.local_responsables`, `core.institucion` (deriva) | `/directorio/locales` solo lectura | RF-01 A-S17 |
| **Alias e historial de asistencia** | `core.evento_asistencia` (migración 105); sin tabla de alias | Sin UI de alias; historial no persistido | RF-01 A-C1 / A-S15 |
| **Matriz de Conflictos por API** | Tablas de matriz/deriva | `/matriz-conflictividad` | T-C2 |
| **17 anexos** | Vistas analíticas | `/anexos` existe | Transversal (verificar) |
| **Priorizado / filtro Región** | Columnas `priorizado`, `region_heredada` | Badge y filtro parciales | T-S1/T-S2 |

---

## 6. Decisiones abiertas / bloqueadores (no resueltos por el diagnóstico)

1. **H-43 — estados del caso:** `Activo` vs `Abierto`, y si `Anulado` es estado o solo anulación lógica.
2. **Modelo de compromisos:** 4 estados (base viva / `COMPROMISOS_TRES_CLASES.md`) vs. 5 (v10 §20.1). Fijar versión canónica.
3. **`gis.infraestructuras_puntos`:** tabla (Anexo F) vs. vista (base viva).
4. **`alcance_id` vs `alcance_override`:** renombrar o documentar.
5. **RLS y usuario de conexión:** confirmar que la app use `avisa_api` (sin `BYPASSRLS`) y no `neondb_owner`.
6. **PII desactivada:** ¿decisión vigente de producto o deuda técnica? (bloquea el diagnóstico de PII).
7. **Tableros Power BI vs. SPA:** define si TAB-03/04/05 son «faltantes» o «fuera de la SPA».
8. **Rol único vs. unión de roles:** contrato real de `/v1/session` y `core.autenticar_usuario()`.
9. **`direccion_oaipcs` y anulación de alertas:** ¿se mantiene la excepción de la migración 78?
10. **Clasificación 0–5 vs. 1–3:** aclarar el eje objetivo (clasificación vs. nivel de identificación del actor).
11. **Login institucional (SVC-09):** proveedor de identidad no confirmado.
12. **Consolidación del unificado:** 449 tablas vivas vs. 273 declaradas; mientras no se incorporen las 28 del Anexo F y las 39 de deriva, el unificado y los artefactos SQL Server describen un esquema incompleto.
13. **`pgaudit` y TLS:** pendientes de infraestructura, no verificables desde catálogo.
14. **H-51 / H-82 / H-04:** decisiones de negocio sobre datos personales a precargar, `ref.base_legal_evidencia` y dictamen legal.

---

## 7. Nota de método

- El diagnóstico de base de datos se hizo contra la **base viva Neon** (PostgreSQL 18.7) con consultas de solo lectura a `information_schema`, `pg_catalog`, `pg_policies`, `pg_indexes`, `pg_proc`, `pg_views`, `pg_matviews`, `pg_trigger`, `pg_type`.
- El diagnóstico de UI se hizo sobre el **código Angular** (`angular/src/app`) y la documentación `docs/07_frontend/`, tomando el código como fuente cuando hay discrepancia documental.
- No se modificó código, migraciones ni objetos de base de datos.
- Los informes de detalle están en `docs/refactor/01_db_diff.md` y `docs/refactor/02_ui_diff.md`.
