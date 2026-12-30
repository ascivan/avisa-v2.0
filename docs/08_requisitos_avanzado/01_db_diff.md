# 01 — Diferencias entre la base viva (Neon) y las especificaciones v10 / ERS v0.6

**Fecha del análisis:** 2026-12-30  
**Alcance:** solo análisis. No se modificó código, migraciones ni objetos de base de datos.  
**Fuentes objetivo:**
- `docs/01_requisitos/ERS_AVISA_PRODUCE_v0.6.md` (§4 RFs, §8 datos maestros, §12 requisitos de datos, §14.3.3 base de datos MVP).
- `docs/02_arquitectura/AVISA_PRODUCE_v10.md` (§3 diagramas D1–D12, §3.15 máquina de estados, §3.16 integridad, §13.6.ter seguridad, §16 guardrails, §20 DDL consolidado, Anexo F).

---

## 1. Método y estado de conexión

**Estado:** conexión **viva** exitosa a Neon PostgreSQL.

- Motor: `PostgreSQL 18.7` (aarch64).
- Base: `neondb`; usuario de extracción: `neondb_owner`.
- La cadena se leyó programáticamente desde `.env` (`NEON_OWNER_URL`); no se imprimió ni se escribió en ningún archivo.
- Consultas de solo lectura sobre `pg_catalog`, `information_schema`, `pg_policies`, `pg_indexes`, `pg_proc`, `pg_trigger`, `pg_type`, `pg_extension`.
- **Nota importante:** el usuario de extracción `neondb_owner` tiene `rolbypassrls = true`. Por tanto, las consultas de inventario no están sujetas a RLS; el conteo de políticas sí refleja el estado real del catálogo.

No se usó el fallback estático. El contraste se hizo contra la base viva y contra `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` (273 `CREATE TABLE` únicos) y el Anexo F de v10.

---

## 2. Inventario resumido

### 2.1 Totales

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

**Extensiones instaladas:** `btree_gist@1.8`, `pg_trgm@1.6`, `pgcrypto@1.4`, `plpgsql@1.0`, `postgis@3.6.4`, `vector@0.8.7`.  
Coincide con lo esperado por v10/Anexo F (incluye `postgis` y `vector`).

### 2.2 Esquemas y tablas por esquema

| Esquema | Tablas | Filas estimadas (`reltuples`) | Tablas con RLS |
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

**Esquemas en vivo no declarados en el unificado:** `archive`, `gis`, `legacy`, `public`.
- `legacy` es esperado por v10 (archivo del sistema anterior).
- `gis` aparece en el Anexo F (`gis.infraestructuras_puntos`), pero no está en los `CREATE SCHEMA` del unificado.
- `archive` contiene las 4 copias de trabajo del 23-11-2026.
- `public` contiene `spatial_ref_sys` de PostGIS.

### 2.3 Vistas y vistas materializadas

45 objetos en total. Los 5 materializados son:
- `analytics.mv_compromisos_inter_ministeriales`
- `analytics.mv_drift_embeddings`
- `analytics.mv_drift_grafo`
- `analytics.mv_tablero_decisional`
- `mype.mv_concentracion_lotes`

El ERS §12.1 declara 37 objetos derivados (31 vistas + 6 materializadas). La base viva tiene 45; la diferencia debe revisarse al consolidar (varias vistas son de módulos posteriores: `gis`, `mype`, `pesca`, `territorio`, `config`, `lex`, `ref`).

### 2.4 Funciones y triggers relevantes

Funciones clave presentes y alineadas con el modelo:
- Anulación/restauración: `core.anular_caso`, `core.restaurar_caso`, `core.anular_registro`, `core.restaurar_registro`, `core.exigir_anulacion`, `core.fn_cascada_anulacion_hijos`.
- Seguridad/roles: `core.clasificacion_max`, `core.rol_actual`, `core.puede_crear`, `core.puede_editar`, `core.puede_eliminar`, `core.puede_aprobar`, `core.tiene_privilegio`, `core.puede_consultar_reniec`.
- PII: `core.actor_datos_personales_descifrar`, `core.tg_audit_datos_personales`, `core.tg_pii_solo_identificados`.
- Alertas: `core.tg_alerta_g21_visibilidad`, `core.tg_alerta_nace`.
- Códigos: `core.siguiente_codigo`, `core.siguiente_codigo_caso`, `core.codigo_subsector`, `core.codigo_tematica`.
- KAG: `kag.subgrafo`, `kag.nodo_asegura`, `kag.arista_asegura`.
- Política: `policy.reglas_activas`, `policy.crear_snapshot`, `policy.contexto_activo`.

Triggers clave presentes:
- `core.casos :: trg_cascada_anulacion_caso`, `trg_caso_historial`, `trg_casos_touch_actualizacion`.
- `core.alertas_tempranas :: alertas_g21_visibilidad`, `trg_alerta_nace`.
- `core.actor_datos_personales :: tg_audit_datos_personales`, `trg_pii_solo_identificados`.
- `audit.datos_personales_acceso :: tg_append_only_row/stmt/truncate`.
- `core.consulta_reniec :: tg_reniec_append_only_row/stmt/truncate`.
- `core.hitos_compromiso :: trg_recalcular_estado_compromiso`.
- `core.compromisos :: tg_compromisos_seguimiento`, `trg_chk_compromiso`.

---

## 3. Brechas identificadas

### 3.1 Tablas/columnas presentes en v10/ERS y ausentes en la base viva

#### 3.1.1 Tablas del unificado ausentes en vivo (3)

| Tabla | Evidencia | Clasificación |
|---|---|---|
| `core.actor_datos_personales_bkp_p9` | El unificado la crea y la elimina dentro de la misma migración (`CREATE TABLE ... AS`, luego `DROP TABLE`). | **Artefacto temporal del unificado**, no brecha real. |
| `core.patch6_documentos_snapshot` | El unificado la crea como instantánea de migración y la deja comentada para borrar. | **Artefacto temporal del unificado**, no brecha real. |
| `ctx.observaciones_` | Nombre usado por el SQL dinámico de particiones del unificado; no es una tabla lógica. | **Artefacto de generación**, no brecha real. |

**Conclusión:** no falta ninguna tabla lógica de v10 en la base viva. El problema inverso es el dominante (ver 3.2).

#### 3.1.2 Objeto del Anexo F con tipo distinto

| Objeto | Anexo F | Base viva |
|---|---|---|
| `gis.infraestructuras_puntos` | Tabla (migración 39) | **Vista** (`gis.infraestructuras_puntos(v)`) |

La vista existe, pero el Anexo F la declara como tabla. Hay que decidir si se materializa como tabla o se corrige el Anexo F.

#### 3.1.3 Columnas esperadas por v10 ausentes en vivo

| Tabla | Columna esperada (v10) | Estado en vivo | Evidencia |
|---|---|---|---|
| `core.hitos_compromiso` | `fecha_vencimiento DATE` | **Ausente** | v10 §20.10 línea 7172; la tabla viva tiene 25 columnas y ninguna fecha de vencimiento. Tampoco existe el índice `ix_hitos_por_vencer`. |
| `core.casos` | `alcance_id SMALLINT REFERENCES core.cat_alcances_geograficos(id)` | **Ausente**; en su lugar existe `alcance_override` | v10 §20.6 línea 6943; la tabla viva tiene `alcance_override` (FK a `cat_alcances_geograficos`). |
| `core.actor_datos_personales` | `documento_cifrado`, `documento_hmac` | **Ausentes**; en su lugar `dni_cifrado`, `email_cifrado`, `telefono_cifrado`, `dni_hmac` | v10 §13.6.ter documenta que los nombres reales son los de la base viva y pide alinear el DDL. |
| `core.casos` | `distrito_principal_id NOT NULL`, `tematica_id NOT NULL`, `nivel_conflicto_id NOT NULL` | **Nullables** en vivo | v10 §20.6 líneas 6942–6947; en vivo las tres columnas admiten `NULL`. |
| `core.alertas_tempranas` | `caso_id NOT NULL`, `prioridad_id NOT NULL` | **Nullables** en vivo | v10 §20.7 líneas 7007–7008; en vivo `caso_id` y `prioridad_id` admiten `NULL`. |
| `core.caso_estado_historial` | `nivel_conflicto_id NOT NULL` | **Nullable** en vivo | v10 §20.6 línea 6974; en vivo admite `NULL`. |

#### 3.1.4 Filas de catálogo esperadas y ausentes

| Catálogo | v10 espera | Base viva | Brecha |
|---|---|---|---|
| `core.cat_estados_caso` | `Activo`, `En seguimiento`, `Resuelto`, `Archivado` (ids 1–4) | `Abierto` (1), `Resuelto` (3), `Archivado` (4) | Falta id 2 (`En seguimiento`); `Activo` está renombrado como `Abierto`. |
| `core.cat_estados_compromiso` | `Por iniciar`, `En proceso`, `Cumplido`, `Redefinido`, `Desestimado` (5) | `Vigente_Pendiente`, `Vigente_Vencido`, `Cumplido`, `Desestimado` (4) | Catálogo distinto; ver §3.5. |
| `core.cat_estados_hito` | `Registrado`, `En ejecución`, `Paralizado`, `Cumplido`, `Desestimado` (5) | `Pendiente`, `Vencido`, `Cumplido`, `Desestimado` (4) | Catálogo distinto; `COMPROMISOS_TRES_CLASES.md` documenta que se conserva el de 4 estados. |
| `core.cat_niveles_riesgo` | `Bajo`, `Moderado`, `Alto` | `Bajo`, `Medio`, `Alto` | `Medio` vs `Moderado`. |
| `core.cat_prioridades_atencion` | `Urgente`, `Moderado`, `Bajo` | `Urgente`, `Medio`, `Bajo` | `Medio` vs `Moderado`. |

---

### 3.2 Tablas/columnas presentes en la base viva y no en v10/unificado

El unificado declara 273 tablas; la base viva tiene 449. El diferencial de **179 tablas** se descompone así:

| Categoría | Cantidad | Detalle |
|---|---:|---|
| `legacy.*` | 87 | Archivo del sistema anterior; esperado por v10, pero fuera del modelo. |
| Particiones declarativas | 20 | `agent.llm_call_202611..202703` (5), `agent.run_log_202611..202703` (5), `avisa.raw_ingest_202611..202703` (5), `ctx.observaciones_2026..2030` (5). |
| Copias de trabajo | 4 | `archive.casos_naturaleza_backup_20261123`, `archive.casos_tematica_backup_20261123`, `archive.distritos_backup_20261123`, `archive.provincias_backup_20261123`. |
| Tablas del Anexo F | 28 | Las 29 del Anexo F menos `gis.infraestructuras_puntos` (que es vista). |
| PostGIS | 1 | `public.spatial_ref_sys`. |
| **Deriva posterior al unificado** | **39** | Tablas creadas por migraciones posteriores que no entraron al generador. |

#### 3.2.1 Las 39 tablas de deriva (no están en el unificado ni en el Anexo F)

- `audit.descargas`
- `avisa.extraccion_config`, `avisa.extraccion_keyword`, `avisa.extraccion_mensaje`
- `core.alerta_hechos`
- `core.anulaciones`
- `core.cat_estados_seguimiento`
- `core.cat_niveles_gobierno`
- `core.cat_tipos_compromiso`
- `core.compromiso_actor_vinculo`
- `core.compromiso_actualizaciones`
- `core.compromiso_avance_reportes`
- `core.compromiso_clima_reportes`
- `core.compromiso_conflictos`
- `core.compromiso_demandas`
- `core.compromiso_devoluciones`
- `core.compromiso_escalamientos`
- `core.compromiso_formularios`
- `core.compromiso_ia_extracciones`
- `core.compromiso_ia_propuestas`
- `core.compromiso_percepciones`
- `core.compromiso_propuestas`
- `core.compromiso_sensemaking`
- `core.compromiso_sesion_acuerdos`
- `core.compromiso_sesion_consentimientos`
- `core.compromiso_sesion_posiciones`
- `core.compromiso_sesiones_mediacion`
- `core.compromiso_vinculos`
- `core.evento`
- `core.evento_asistencia`
- `core.institucion`
- `core.mesa_ficha`
- `pesca.mayorista_mensual`, `pesca.mayorista_mercado_mensual`, `pesca.mayorista_sincronizacion`
- `territorio.anp_reserva_nacional`, `territorio.infraestructura_punto`, `territorio.provincia`, `territorio.region`

Estas 39 tablas son, en su mayoría, el modelo de **tres clases de compromiso** (`COMPROMISOS_TRES_CLASES.md`) y soportes de interfaz. Deben incorporarse al consolidado o declararse explícitamente fuera del alcance.

#### 3.2.2 Columnas extra relevantes (drift de contrato)

| Tabla | Columnas extra en vivo | Observación |
|---|---|---|
| `core.casos` | `alcance_override`, `region_principal_id`, `provincia_principal_id`, `fecha_reapertura`, `n_reaperturas`, `motivo_cierre`, `link_reporte_pdf`, `codigo_legado`, `anulado_en/por`, `anulacion_id`, `motivo_anulacion`, `estado_actualizacion`, `nivel_riesgo_inicial_id`, `link_analisis_caso`, `priorizado`, `alcance_override` | La mayoría son de migraciones 12–19; `alcance_override` sustituye al `alcance_id` del DDL. |
| `core.alertas_tempranas` | `nivel_riesgo_id`, `region_heredada`, `archivado_en/por`, `motivo_archivo`, `alcance_id`, `region_id`, `provincia_id`, `actores_clave`, `demandas_inmediatas`, `plantilla_whatsapp`, `aprobada_por/en`, `visibilidad`, `validada_por` | **`nivel_riesgo_id` contradice la nota de v10 §20.7**: el riesgo es atributo del caso, no de la alerta. |
| `core.compromisos` | 79 columnas; incluye `clase`, `titulo`, `descripcion_inicial`, `descripcion_actual`, `cadencia_meses/dias`, `madurez_probatoria`, `clima_social`, `estado_seguimiento_id`, `mesa_id`, `version`, `respaldo_directivo`, `requerimiento_*`, `causa_raiz`, `medida_preventiva`, `riesgo_recurrencia`, `resultados_intangibles`, `evidencia_recepcion_social`, `expectativa_confianza`, `percepcion_actores`, `legitimidad_territorial`, `ia_extraccion_id`, `ia_campos_aprobados` | Modelo de tres clases; el DDL v10 de §20.10 es anterior. |
| `core.actor_datos_personales` | `dni`, `email`, `telefono_contacto`, `telefono_alt`, `telefono_raw` (en claro) | Columnas heredadas; §13.6.ter indica que están en `NULL` pero siguen siendo escribibles. |
| `core.hitos_compromiso` | `responsable_usuario_id`, `responsable_texto`, `unidad_responsable_id`, `actualizado_en/por`, `region_id`, `region_heredada`, `madurez_probatoria`, `fuente_tipo`, `fuente_actualizacion`, `documento_fuente_id` | Sin `fecha_vencimiento`. |

#### 3.2.3 Catálogos con filas extra

- `core.cat_subsectores`: 3 filas; v10 espera 2. Extra: `Gestión y Prevención de Conflictos` (id 4).
- `core.cat_tipos_documento`: 18 filas; v10 declara 17.
- `core.cat_tipos_hecho`: 7 filas con ids discontinuos (`1,2,3,5,6,8,9`).
- `core.cat_roles_actor`: 4 filas con id 7 (`No determinado`).
- `core.cat_estados_seguimiento`, `core.cat_niveles_gobierno`, `core.cat_tipos_compromiso`: catálogos nuevos no presentes en el unificado.

---

### 3.3 Mismatches de tipo, restricción, FK y RLS

#### 3.3.1 Restricciones y nulabilidad

| Tabla | v10 | Base viva | Impacto |
|---|---|---|---|
| `core.casos` | `distrito_principal_id`, `tematica_id`, `nivel_conflicto_id` NOT NULL | Nullables | Permite casos sin distrito/temática/nivel; contradice §20.6 y la máquina de estados. |
| `core.alertas_tempranas` | `caso_id`, `prioridad_id` NOT NULL | Nullables | Permite alertas huérfanas o sin prioridad/SLA. |
| `core.caso_estado_historial` | `nivel_conflicto_id` NOT NULL | Nullable | Historial sin nivel de conflicto. |
| `core.hitos_compromiso` | `fecha_vencimiento DATE` + índice parcial | Ausente | No se puede calcular vencimiento ni alertas de hitos. |
| `core.compromisos` | `tipo_compromiso IN ('Actividad','PIP')` | CHECK con `'Articulación y gestión'`, `'Regulación y normativa'`, `'Proyectos e intervenciones'` | El catálogo de tipos cambió; el DDL v10 está desalineado. |
| `core.compromisos` | `redefinido_de_id UNIQUE` | Presente (`compromisos_redefinido_de_id_key`) | OK. |
| `core.compromisos` | `codigo_compromiso ~ '_COMP[0-9]{3}$'` | Presente | OK. |
| `core.caso_estado_historial` | Índice único parcial `ux_caso_historial_vigente` | Presente | OK. |
| `gis.infraestructuras_puntos` | Tabla | Vista | Ver §3.1.2. |

#### 3.3.2 RLS

- **122 tablas** con RLS habilitado y **738 políticas**. No hay tablas con RLS y cero políticas, ni políticas con RLS deshabilitado.
- El DDL v10 §20.16 declara RLS para 14 tablas del núcleo/KAG; la base viva tiene 79 tablas `core` con RLS, por lo que la cobertura es mayor.
- **Brechas de RLS detectadas:**
  - Tablas con `nivel_clasificacion` y RLS deshabilitado:
    - `agent.llm_call_202611`, `agent.llm_call_202612`, `agent.llm_call_202701`, `agent.llm_call_202702`, `agent.llm_call_202703`, `agent.llm_call_default` (particiones).
    - `consultation.procesos`.
    - `core.caso_nudo_critico`.
    - `domain.regla_negocio`.
  - Tablas con columnas tipo PII y RLS deshabilitado:
    - `core.evento_asistencia` (`dni`).
    - `core.local_responsables` (`correo`, `telefono`).
    - `core.locales` (`direccion`, `contacto_email`).
    - `territorio.infraestructura_punto` (`direccion`, `direccion_predio`).
  - `core.actor_datos_personales`: tiene RLS y 7 políticas, pero las columnas en claro (`dni`, `email`, `telefono_contacto`, `telefono_alt`, `telefono_raw`) siguen existiendo y son escribibles. §13.6.ter lo documenta como riesgo.
  - `base_legal` tiene un único valor (`LEGADO_AVISA_2026`) y `fecha_consentimiento` está vacía; el trigger G23 no existe (§13.6.ter).
  - El rol de aplicación `avisa_api` existe sin `BYPASSRLS`; el usuario de extracción `neondb_owner` sí tiene `BYPASSRLS`. La aplicación debe conectarse con `avisa_api`.
  - `audit.datos_personales_acceso` y `core.consulta_reniec` tienen triggers append-only (`tg_append_only_*`, `tg_reniec_append_only_*`), correcto.

#### 3.3.3 Seguridad de nivel alto (v10 §13.6.ter)

Lo que **sí** está implementado:
- Cifrado `pgp_sym_encrypt` AES-256 en `dni_cifrado`, `email_cifrado`, `telefono_cifrado`.
- `dni_hmac` para búsqueda por igualdad sin descifrar.
- Vista `core.v_actor_datos_personales_seguro` (`security_invoker = true`).
- Función `core.actor_datos_personales_descifrar(uid, motivo)` con `SECURITY DEFINER` y `EXECUTE` revocado de `PUBLIC`.
- Bitácora `audit.datos_personales_acceso` con triggers append-only.

Lo que **falta** (según §13.6.ter y evidencia):
- `pgaudit` no instalado (no aparece en extensiones).
- TLS en tránsito no verificable desde el catálogo; el documento lo declara pendiente.
- Procedimiento de incidentes ANPDP no implementado.
- G23 (consentimiento/base legal) sin trigger.
- `dni_hmac` no es único a propósito: hay 45 DNI repetidos (55 filas sobrantes) según §13.6.ter.

---

### 3.4 Integridad y máquina de estados

#### 3.4.1 Máquina de estados del caso

- `core.cat_estados_caso` tiene **3 filas**: `Abierto` (1), `Resuelto` (3), `Archivado` (4).
- v10 §3.15 y §20.1 esperan **4**: `Activo`, `En seguimiento`, `Resuelto`, `Archivado`.
- No existe un estado `Anulado`. La anulación es ortogonal: columnas `anulado_en`, `anulado_por`, `anulacion_id`, `motivo_anulacion` en `core.casos`, tabla `core.anulaciones`, trigger `trg_cascada_anulacion_caso` y funciones `core.anular_caso` / `core.restaurar_caso`.
- La cascada de anulación **sí está implementada** (caso → alertas, documentos, compromisos, hitos, demandas, cronología) y la restauración también.
- `core.caso_estado_historial` tiene el índice único parcial `ux_caso_historial_vigente` (una fila vigente por caso), correcto.
- `core.cat_niveles_conflicto` tiene los 4 valores de §7.5.1 (`Diferencia`, `Controversia`, `Conflicto social`, `Crisis social`), correcto.

**Brecha:** el catálogo de estados no coincide con v10/ERS y falta `En seguimiento`. La decisión está abierta en **H-43** (ERS §12.5).

#### 3.4.2 Compromisos e hitos

- `core.cat_estados_compromiso` tiene **4 estados**: `Vigente_Pendiente`, `Vigente_Vencido`, `Cumplido`, `Desestimado`.
- v10 §20.1 espera 5 (`Por iniciar`, `En proceso`, `Cumplido`, `Redefinido`, `Desestimado`); `COMPROMISOS_TRES_CLASES.md` §2.2 documenta la reconciliación con el catálogo de **cuatro estados**. Hay que fijar una única versión.
- `core.cat_estados_hito` tiene 4 estados (`Pendiente`, `Vencido`, `Cumplido`, `Desestimado`); `COMPROMISOS_TRES_CLASES.md` §392 dice que se conserva el de 4 estados. v10 §20.1 espera 5. Decisión pendiente.
- **`core.hitos_compromiso` no tiene `fecha_vencimiento`** ni índice `ix_hitos_por_vencer`. Es la brecha de integridad más grave para RF-C01/RF-C03.
- `core.compromisos` tiene `redefinido_de_id UNIQUE`, `codigo_compromiso` con CHECK de formato y `estado_seguimiento_id` (catálogo de 5 estados). El modelo de tres clases está implementado con `clase` y tablas `core.compromiso_*`.

#### 3.4.3 Alertas

- `core.alertas_tempranas` tiene `nivel_riesgo_id` (FK a `cat_niveles_riesgo`), pero v10 §20.7 dice explícitamente que la alerta **no** lleva riesgo; el riesgo es del caso. Es una deriva de contrato.
- El gate G21 (`alertas_g21_visibilidad`) y el flujo de cuatro ojos (`alertas_cuatro_ojos`) están presentes.
- `core.alertas_tempranas` tiene `aprobada_por`, `aprobada_en`, `validada_por`, `visibilidad` y `alerta_destinatario`, alineado con ERS §12.1.

#### 3.4.4 Casos

- `core.casos` tiene `alcance_override` en lugar de `alcance_id`; la función `core.alcance_caso` deriva el alcance. Hay que alinear el DDL o documentar el cambio.
- Faltan `NOT NULL` en `distrito_principal_id`, `tematica_id`, `nivel_conflicto_id`.
- `core.casos` tiene `anulado_en/por`, `anulacion_id`, `motivo_anulacion` y `nivel_riesgo_inicial_id`, correcto para la máquina de estados.

---

### 3.5 Catálogos y enums

- **No hay enums** (`pg_type.typtype = 'e'` = 0). v10 usa catálogos lookup (`core.cat_*`), por lo que no es una brecha.
- Mismatches de catálogo ya listados en §3.1.4 y §3.2.3.
- `core.cat_prioridades_alerta` coincide con ERS §12.6: `Crítica inmediata` (24 h), `Urgente` (48 h), `Temprana` (72 h), `Seguimiento` (sin SLA). Correcto.
- `core.cat_clasificacion` tiene 3 niveles (`Público`, `Reservado`, `Confidencial`), correcto.
- `core.roles` tiene 10 roles con `max_clasificacion` y capacidades (`puede_crear/editar/eliminar`), correcto.

---

### 3.6 Calidad de datos y legado

| Hallazgo | Evidencia |
|---|---|
| 87 tablas `legacy.*` | 4 729 filas estimadas; fuera del modelo v10. |
| 4 copias `archive.*_backup_20261123` | Deben retirarse o archivarse fuera del esquema de entrega (Anexo F F.2). |
| 20 particiones declarativas | `agent.llm_call`, `agent.run_log`, `avisa.raw_ingest`, `ctx.observaciones`; no son tablas lógicas. |
| 39 tablas de deriva | Ver §3.2.1; no están en el unificado. |
| 45 DNI repetidos (55 filas sobrantes) | §13.6.ter; `dni_hmac` no único a propósito. |
| 606 teléfonos no normalizados | 556 con `+51…` y 50 con 9 dígitos crudos (§13.6.ter). |
| `base_legal` único valor `LEGADO_AVISA_2026` | §13.6.ter; no es el catálogo del art. 14. |
| `fecha_consentimiento` vacía en 847 filas | §13.6.ter. |
| 83 alertas con `estado_legado = 'Archivado'` | Pendientes de migrar a `Atendida` (ERS §12.6). |
| 9 instancias de `reporte` con `flujo_definicion_id` NULL | Pasos del sistema anterior sin equivalente (ERS §12.1). |
| `core.actor_datos_personales` con columnas en claro | Aunque en `NULL`, siguen siendo escribibles. |
| 6 tablas del Anexo F sin `COMMENT ON` | `core.actor_fusion`, `core.caso_duplicado_descartado`, `core.compromiso_evento`, `core.documento_lista_blanca`, `core.migracion_log`, `core.tablero_tarjeta_evento`. |

---

## 4. Acciones de refactor de base de datos priorizadas

### P0 — Bloqueantes para la entrega / integridad del MVP

| ID | Acción | Evidencia / sección |
|---|---|---|
| P0-1 | Añadir `fecha_vencimiento DATE` a `core.hitos_compromiso` y el índice parcial `ix_hitos_por_vencer`; migrar los hitos existentes con fecha derivada del compromiso o dejarla `NULL` documentada. | v10 §20.10; ERS RF-C01, RF-C03; §12.6. |
| P0-2 | Reconciliar `core.cat_estados_caso`: decidir `Activo` vs `Abierto`, añadir `En seguimiento` (id 2) y definir si `Anulado` es estado o solo anulación lógica. | v10 §3.15, §20.1; ERS §12.5, H-43. |
| P0-3 | Endurecer `core.casos`: `NOT NULL` en `distrito_principal_id`, `tematica_id`, `nivel_conflicto_id`; decidir `alcance_id` vs `alcance_override` y documentarlo. | v10 §20.6. |
| P0-4 | Endurecer `core.alertas_tempranas`: `NOT NULL` en `caso_id` y `prioridad_id`; retirar o deprecar `nivel_riesgo_id` (el riesgo es del caso). | v10 §20.7 nota. |
| P0-5 | Cerrar brechas de RLS en tablas con PII/clasificación: `core.evento_asistencia`, `core.local_responsables`, `core.locales`, `territorio.infraestructura_punto`, `consultation.procesos`, `core.caso_nudo_critico`, `domain.regla_negocio`, particiones `agent.llm_call_*`. | v10 §20.16, §13.6.ter; ERS RF-A03, RF-A06. |
| P0-6 | Implementar G23 (consentimiento/base legal) y sustituir `base_legal = 'LEGADO_AVISA_2026'` por el catálogo del art. 14; bloquear escritura en columnas PII en claro. | v10 §13.6.ter, §16.1.quinquies; ERS RF-A06. |
| P0-7 | Incorporar al consolidado las 28 tablas del Anexo F y las 39 tablas de deriva (o declararlas fuera de alcance). Regenerar `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` y los artefactos SQL Server. | v10 Anexo F F.4. |
| P0-8 | Reconciliar catálogos: `cat_estados_compromiso` (4 vs 5), `cat_estados_hito` (4 vs 5), `cat_niveles_riesgo` (`Medio` vs `Moderado`), `cat_prioridades_atencion` (`Medio` vs `Moderado`). | v10 §20.1 nota; ERS §12.6; `COMPROMISOS_TRES_CLASES.md`. |

### P1 — Alineación de contrato y seguridad

| ID | Acción | Evidencia / sección |
|---|---|---|
| P1-1 | Alinear nombres de columnas PII: `dni_cifrado`/`dni_hmac` vs `documento_cifrado`/`documento_hmac`; actualizar el DDL v10 o la base, no ambos. | v10 §13.6.ter. |
| P1-2 | Resolver `gis.infraestructuras_puntos`: convertir a tabla o corregir el Anexo F. | Anexo F F.1. |
| P1-3 | Retirar del esquema de entrega las 4 copias `archive.*_backup_20261123` y las 87 `legacy.*` (o archivarlas fuera). | Anexo F F.2. |
| P1-4 | Normalizar teléfonos (606 filas) y decidir política de unicidad de `dni_hmac` (45 duplicados). | v10 §13.6.ter; ERS RF-B03. |
| P1-5 | Migrar las 83 alertas `estado_legado = 'Archivado'` a `Atendida`; documentar las 9 instancias de `reporte` sin `flujo_definicion_id`. | ERS §12.1, §12.6. |
| P1-6 | Añadir `COMMENT ON TABLE/COLUMN` a las 6 tablas del Anexo F que no lo tienen. | Anexo F F.1. |
| P1-7 | Verificar que la aplicación use `avisa_api` (sin `BYPASSRLS`) y no `neondb_owner`; documentar la excepción de operación. | v10 §13.6.ter; ERS RF-A03. |

### P2 — Limpieza y portabilidad

| ID | Acción | Evidencia / sección |
|---|---|---|
| P2-1 | Eliminar del unificado los artefactos temporales `core.actor_datos_personales_bkp_p9`, `core.patch6_documentos_snapshot` y `ctx.observaciones_`. | §3.1.1. |
| P2-2 | Revisar catálogos con filas extra o ids discontinuos: `cat_subsectores` (id 4), `cat_tipos_documento` (18), `cat_tipos_hecho` (ids 1,2,3,5,6,8,9), `cat_roles_actor` (id 7). | §3.2.3. |
| P2-3 | Revisar el diferencial de vistas: 45 en vivo vs 37 declaradas en ERS §12.1; clasificar las vistas de módulos posteriores. | ERS §12.1. |
| P2-4 | Preparar la portabilidad a SQL Server: tipos (`UUID`, `JSONB`, `ARRAY`, `TIMESTAMPTZ`), palabras reservadas (`plan`), RLS y reconciliación RF-M01. | ERS §12.1, RNF-05. |
| P2-5 | Entregar reporte de calidad (completitud, duplicados, pendientes) y reconciliación origen = cargados + fusionados + descartados + pendientes. | ERS RF-M01, RF-M02. |

---

## 5. Bloqueadores y incertidumbres

1. **H-43 (validación de estados de caso):** la OAIPCS debe validar `Activo`/`En seguimiento`/`Resuelto`/`Archivado`. La base viva usa `Abierto` y no tiene `En seguimiento`.
2. **Modelo de compromisos:** v10 §20.1 declara 5 estados; `COMPROMISOS_TRES_CLASES.md` y la base viva usan 4. Hay que fijar la versión canónica antes de migrar.
3. **`Anulado`:** no existe como estado en `cat_estados_caso`; la anulación es lógica (`anulado_en` + `core.anulaciones`). Confirmar si el refactor exige un estado explícito o mantiene el mecanismo actual.
4. **`gis.infraestructuras_puntos`:** el Anexo F la declara tabla y la base la tiene como vista. Definir el contrato.
5. **`alcance_id` vs `alcance_override`:** el DDL v10 y la base viva difieren; la función `core.alcance_caso` ya deriva el alcance. Definir si se renombra o se documenta.
6. **RLS y usuario de conexión:** `neondb_owner` tiene `BYPASSRLS`; cualquier prueba de aislamiento debe hacerse con `avisa_api`. Confirmar que la aplicación no use el owner.
7. **`pgaudit` y TLS:** no verificables desde el catálogo; §13.6.ter los declara pendientes de infraestructura.
8. **H-51 / H-82 / H-04:** decisiones de negocio sobre datos personales a precargar, `ref.base_legal_evidencia` y dictamen legal; afectan el alcance de la migración.
9. **Consolidación del unificado:** la base viva tiene 449 tablas y el unificado 273; mientras no se incorporen las 28 tablas del Anexo F y las 39 de deriva, el unificado y los artefactos SQL Server describen un esquema incompleto (Anexo F F.4).

---

## Anexo — Evidencia de consultas

- Conteo de tablas por esquema: `pg_class` + `pg_namespace` (`relkind IN ('r','p')`).
- Columnas: `information_schema.columns`.
- Restricciones: `pg_constraint` + `pg_get_constraintdef`.
- Índices: `pg_indexes`.
- RLS: `pg_class.relrowsecurity` + `pg_policies`.
- Funciones: `pg_proc` + `pg_language`.
- Triggers: `pg_trigger` (`NOT tgisinternal`).
- Extensiones: `pg_extension`.
- Enums: `pg_type` (`typtype = 'e'`) + `pg_enum`.
- Catálogos: `SELECT * FROM core.cat_*` (solo lectura).

---

## 6. Oportunidades derivadas

Mapeo de los hallazgos de este documento a las oportunidades de `00_diagnostics.md` §8.

| Hallazgo (01) | Oportunidad (00 §8) |
|---|---|
| `hitos_compromiso.fecha_vencimiento` ausente | E-01 |
| `core.casos` NOT NULL | E-03 |
| `core.alertas_tempranas` NOT NULL + `nivel_riesgo_id` | E-04 |
| `cat_estados_caso` 3 vs 4 | E-02 |
| `cat_estados_compromiso`/`cat_estados_hito` 4 vs 5 | E-08 |
| `cat_niveles_riesgo`/`cat_prioridades_atencion` `Medio` vs `Moderado` | E-08 |
| 179 tablas extra / 39 de deriva | E-07 |
| `gis.infraestructuras_puntos` tabla vs vista | E-10 |
| RLS gaps (PII y clasificación) | E-05 |
| G23 / `base_legal` / columnas PII en claro | E-06 |
| `pgaudit` / TLS | E-22 |
| Procedimiento de incidentes ANPDP | E-36 |
| `alcance_id` vs `alcance_override` | E-37, E-38 |
| Nombres PII (`dni_cifrado` vs `documento_cifrado`) | E-09 |
| `archive.*` / `legacy.*` | E-11 |
| Teléfonos / `dni_hmac` duplicados | E-12 |
| 83 alertas `estado_legado` | E-13 |
| 9 `reporte` sin `flujo_definicion_id` | E-14 |
| `COMMENT ON` 6 tablas | E-15 |
| `avisa_api` vs `neondb_owner` | E-16 |
| Artefactos temporales del unificado | E-17 |
| Filas extra de catálogos | E-18 |
| 45 vs 37 vistas | E-19 |
| Portabilidad SQL Server | E-20 |
| Reporte de calidad | E-21 |
| `core.anulaciones` validación | E-23 |
| `core.medios.entidad_id` UUID | E-24 |
| `core.evento` links | E-25 |
| `core.compromiso_evento` → evento | E-26 |
| `core.mesa_miembros.actor_uid` | E-27 |
| `actor_membresia` vs `actor_organizacion` | E-28 |
| Política `ON DELETE` | E-29 |
| `entidad_id` types | E-30 |
| CHECK lists | E-31 |
| `compromiso_vinculos` aclarar | E-32 |
| `core.documentos` polimórfico | E-33 |
| `reuniones_dialogo.mesa_id` | E-34 |
| `compromisos.reunion_id` poblar/modelar | E-35 |
