# 04 · Interrelaciones de la base viva (AVISA-PRODUCE)

> Análisis de solo lectura sobre la base Neon viva `avisa` (PostgreSQL 18.7).
> Fecha de corte: 2026-12-30. No se modificó código, migraciones ni objetos de base de datos.
> Este documento describe el **estado real del catálogo**, no solo lo que declaran las migraciones.

---

## 1. Método y estado de conexión

- **Fuente de conexión:** `NEON_OWNER_URL` leído programáticamente desde `/home/diego/Projects/projects_arch/avisa/.env` y pasado a `psql` (`/usr/bin/psql`). La URL y la contraseña nunca se imprimieron.
- **Base:** `avisa`; usuario de sesión: `neondb_owner`; motor: PostgreSQL 18.7.
- **Tipo de consultas:** exclusivamente `SELECT` sobre `information_schema`, `pg_catalog`, `pg_constraint`, `pg_class`, `pg_attribute`, `pg_description`, `pg_indexes` y conteos agregados de solo lectura.
- **Cobertura:** todos los esquemas de usuario. Se inspeccionaron las relaciones base y se contabilizaron **842 restricciones `FOREIGN KEY`** en 25 esquemas.
- **Esquemas con FKs:** `core` (436), `ctx` (67), `kag` (61), `chat` (48), `agent` (31), `qda` (25), `avisa` (21), `ind` (21), `territorio` (20), `lex` (18), `domain` (16), `policy` (16), `pesca` (10), `analisis` (8), `impact` (7), `consultation` (6), `staging` (6), `config` (5), `proteccion` (4), `mype` (4), `economic` (3), `ref` (3), `model` (2), `forecast` (2), `community` (2).
- **Advertencia de vigencia:** el catálogo vivo puede diferir del árbol de migraciones. Se verificó `core.migracion_log` (84 claves). Algunas migraciones no están aplicadas (p. ej. `93_documento_vinculo_2026_11_30.sql`: la tabla `core.documento_vinculo` **no existe** en la base viva) y algunas migraciones aplicadas no crean la tabla que su nombre sugiere (p. ej. `120_reuniones_asistencia.sql`: no crea `core.reuniones_asistencia`; agrega `duracion_minutos` y la función de código de reunión).
- **Snapshot de datos usado para interpretar el patrón:** `core.casos` 92; `core.actores` 1 658; `core.organizaciones` 341; `core.compromisos` 56; `core.reuniones_dialogo` 36; `core.mesas_dialogo` 21; `core.documentos` 174; `core.demandas` 231; `core.alertas_tempranas` 90; `core.evento` 126; `core.medios` 145; `core.adjunto` 5; `core.anulaciones` 6; `core.integraciones` 20; `core.proceso_instancia` 156.

---

## 2. Inventario de FKs

### 2.1 Resumen por esquema

| Esquema | FKs | Tablas hijas con FK | FKs con columna nullable |
|---|---:|---:|---:|
| `core` | 436 | 110 | 264 |
| `ctx` | 67 | 12 | 46 |
| `kag` | 61 | 27 | 19 |
| `chat` | 48 | 14 | 12 |
| `agent` | 31 | 14 | 12 |
| `qda` | 25 | 10 | 9 |
| `avisa` | 21 | 8 | 14 |
| `ind` | 21 | 8 | 10 |
| `territorio` | 20 | 16 | 6 |
| `lex` | 18 | 10 | 4 |
| `domain` | 16 | 3 | 11 |
| `policy` | 16 | 6 | 9 |
| `pesca` | 10 | 4 | 4 |
| `analisis` | 8 | 2 | 6 |
| `impact` | 7 | 4 | 1 |
| `consultation` | 6 | 4 | 0 |
| `staging` | 6 | 2 | 3 |
| `config` | 5 | 3 | 4 |
| `proteccion` | 4 | 1 | 2 |
| `mype` | 4 | 1 | 1 |
| `economic` | 3 | 3 | 1 |
| `ref` | 3 | 2 | 1 |
| `model` | 2 | 1 | 2 |
| `forecast` | 2 | 2 | 0 |
| `community` | 2 | 1 | 1 |
| **Total** | **842** | — | — |

### 2.2 Padres más referenciados (top 20)

| Tabla padre | FKs entrantes |
|---|---:|
| `core.usuarios` | 171 |
| `core.cat_clasificacion` | 87 |
| `core.casos` | 55 |
| `core.actores` | 43 |
| `core.compromisos` | 22 |
| `core.distritos` | 21 |
| `territorio.lugares` | 20 |
| `policy.snapshot` | 18 |
| `core.regiones` | 17 |
| `core.cat_unidades_organicas` | 16 |
| `core.documentos` | 15 |
| `chat.commit` | 12 |
| `core.provincias` | 12 |
| `kag.documento_fuente` | 12 |
| `core.cat_especies` | 11 |
| `core.alertas_tempranas` | 11 |
| `core.anulaciones` | 11 |
| `ctx.cat_variables` | 11 |
| `kag.documento_fragmento` | 9 |
| `ctx.cat_fuentes` | 8 |

> El inventario completo (842 filas) está en el **Apéndice A**.

---

## 3. Tablas con padre nullable (patrón “optional parent”)

Se listan las FKs **nullable** de `core` hacia entidades padre relevantes (caso, reunión, mesa, alerta, compromiso, actor, organización, documento, evento, demanda, anulación, entidad, local, medio, normativa, institución, sugerencia, plan). La columna `Nullable` del apéndice permite reconstruir el resto.

| Tabla hija | Columna | Padre | ON DELETE |
|---|---|---|---|
| `core.actores` | `caso_ancla_id` | `core.casos` | SET NULL |
| `core.actores` | `organizacion_ancla_uid` | `core.actores` | SET NULL |
| `core.acuerdo_ospa_sni` | `caso_id` | `core.casos` | NO ACTION |
| `core.alertas_tempranas` | `caso_id` | `core.casos` | CASCADE |
| `core.alertas_tempranas` | `mesa_id` | `core.mesas_dialogo` | NO ACTION |
| `core.compromisos` | `caso_id` | `core.casos` | CASCADE |
| `core.compromisos` | `reunion_id` | `core.reuniones_dialogo` | NO ACTION |
| `core.compromisos` | `mesa_id` | `core.mesas_dialogo` | SET NULL |
| `core.compromisos` | `demanda_id` | `core.demandas` | NO ACTION |
| `core.compromisos` | `documento_origen_id` | `core.documentos` | NO ACTION |
| `core.compromisos` | `documento_fuente_id` | `core.documentos` | SET NULL |
| `core.compromisos` | `redefinido_de_id` | `core.compromisos` | NO ACTION |
| `core.demandas` | `caso_id` | `core.casos` | CASCADE |
| `core.demandas` | `alerta_id` | `core.alertas_tempranas` | SET NULL |
| `core.demandas` | `documento_origen_id` | `core.documentos` | NO ACTION |
| `core.documentos` | `caso_id` | `core.casos` | SET NULL |
| `core.documentos` | `reunion_id` | `core.reuniones_dialogo` | NO ACTION |
| `core.mesas_dialogo` | `caso_id` | `core.casos` | SET NULL |
| `core.mesas_dialogo` | `caso_conflicto_id` | `core.casos` | SET NULL |
| `core.mesas_dialogo` | `documento_respaldo_id` | `core.documentos` | SET NULL |
| `core.reuniones_dialogo` | `caso_id` | `core.casos` | NO ACTION |
| `core.caso_nudo_critico` | `compromiso_id` | `core.compromisos` | NO ACTION |
| `core.caso_cronologia` | `actor_uid` | `core.actores` | NO ACTION |
| `core.compromiso_devoluciones` | `actor_id` | `core.actores` | SET NULL |
| `core.compromiso_percepciones` | `actor_id` | `core.actores` | SET NULL |
| `core.mesa_miembros` | `actor_uid` | `core.actores` | NO ACTION |
| `core.organizaciones` | `representante_uid` | `core.actores` | NO ACTION |
| `core.plan_acciones` | `responsable_uid` | `core.actores` | NO ACTION |
| `core.reunion_participantes` | `institucion_uid` | `core.actores` | NO ACTION |
| `core.alerta_triaje` | `duplicada_de` | `core.alertas_tempranas` | SET NULL |
| `core.cronologia_vinculos` | `alerta_id` | `core.alertas_tempranas` | CASCADE |
| `core.cronologia_vinculos` | `documento_id` | `core.documentos` | NO ACTION |
| `core.proceso_instancia` | `alerta_id` | `core.alertas_tempranas` | CASCADE |
| `core.proceso_instancia` | `caso_id` | `core.casos` | CASCADE |
| `core.sugerencia` | `caso_id` | `core.casos` | NO ACTION |
| `core.institucion` | `entidad_id` | `core.entidades` | SET NULL |
| `core.institucion` | `padre_id` | `core.institucion` | SET NULL |
| `core.consulta_reniec` | `caso_id` | `core.casos` | NO ACTION |
| `core.output_contracts` | `caso_id` | `core.casos` | NO ACTION |
| `core.compromiso_actualizaciones` | `documento_fuente_id` | `core.documentos` | SET NULL |
| `core.compromiso_avance_reportes` | `documento_fuente_id` | `core.documentos` | SET NULL |
| `core.hitos_compromiso` | `documento_fuente_id` | `core.documentos` | SET NULL |
| `core.hitos_compromiso_estado_historico` | `documento_fuente_id` | `core.documentos` | SET NULL |
| `core.compromiso_formularios` | `mesa_id` | `core.mesas_dialogo` | SET NULL |

**Lectura del patrón:** las entidades “hoja” (`compromisos`, `documentos`, `demandas`, `alertas_tempranas`, `reuniones_dialogo`, `mesas_dialogo`) aceptan uno o varios padres opcionales mediante FKs tipadas. No hay una regla uniforme de `ON DELETE`: convive `CASCADE`, `SET NULL` y `NO ACTION` para el mismo tipo de relación (p. ej. `caso_id` es `CASCADE` en `compromisos`/`demandas`/`alertas_tempranas`, `SET NULL` en `documentos`/`mesas_dialogo`, y `NO ACTION` en `reuniones_dialogo`).

---

## 4. Tablas de vínculo genérico / polimórfico

### 4.1 Patrón `entidad_tipo` + `entidad_id` (sin FK)

| Tabla | Columnas exactas | CHECK de tipo | Integridad | Datos |
|---|---|---|---|---|
| `core.adjunto` | `entidad_tipo varchar(30) NOT NULL`, `entidad_id uuid NOT NULL` | `alerta`, `caso`, `compromiso`, `demanda`, `documento`, `hito`, `reunion` | Sin FK; índice `(entidad_tipo, entidad_id) WHERE anulado_en IS NULL` | 5 (`alerta` 4, `documento` 1) |
| `core.anulaciones` | `entidad_tipo varchar(30) NOT NULL`, `entidad_id uuid NOT NULL` | **Sin CHECK** | Sin FK, sin UNIQUE | 6 (`alerta` 1, `caso` 1, `cronologia` 1, `demanda` 2, `documento` 1) |
| `core.notificaciones` | `entidad_tipo varchar(30) NULL`, `entidad_id uuid NULL` | `actor`, `alerta`, `caso`, `documento`, `local`, `organizacion` | Sin FK | 0 |
| `core.envios_comunicacion` | `entidad_tipo varchar(30) NULL`, `entidad_id uuid NULL` | `NULL` o `caso` | Sin FK | 17 (`caso` 17) |
| `core.medios` | `entidad_tipo varchar(24) NOT NULL`, `entidad_id text NOT NULL` | `actor`, `caso`, `documento`, `local`, `organizacion`, `reunion` | Sin FK; `entidad_id` es **texto** (no UUID) | 145 (`actor` 98, `local` 27, `organizacion` 20) |
| `core.tablero_tarjeta` | `entidad_tipo varchar(20) NOT NULL`, `entidad_id uuid NOT NULL` | `actor`, `alerta`, `caso`, `compromiso`, `demanda`, `documento`, `local`, `organizacion` | Sin FK; `UNIQUE (entidad_tipo, entidad_id)` | 0 |

### 4.2 Otros vínculos genéricos / “soft links”

| Tabla | Columnas | Constraint / nota | Datos |
|---|---|---|---|
| `core.integraciones` | `entidad_origen_tipo varchar NOT NULL`, `entidad_origen_id uuid NOT NULL`, `entidad_destino_ref varchar NULL` | Sin FK; `UNIQUE (sistema_destino, entidad_origen_tipo, entidad_origen_id)` | 20 |
| `core.sugerencia` | `entidad_tipo varchar NOT NULL` + `caso_id uuid NULL` (FK) | No tiene `entidad_id`; el destino real es `caso_id` | — |
| `core.compromiso_vinculos` | `origen_id uuid NOT NULL`, `destino_id uuid NOT NULL`, `tipo varchar NOT NULL` | **Ambos extremos son FK a `core.compromisos(id)` CASCADE**; `CHECK (origen_id <> destino_id)`; `CHECK tipo IN ('deriva_de','vinculado_a')`; índice único activo `(origen_id, destino_id, tipo)` | 0 |
| `core.actor_fusion` | `actor_origen_id uuid NOT NULL`, `actor_destino_id uuid NOT NULL` | Ambos FK a `core.actores(actor_uid)`; `CHECK (origen <> destino)` | 134 |
| `core.caso_duplicado_descartado` | `caso_a_id uuid NOT NULL`, `caso_b_id uuid NOT NULL` | Ambos FK a `core.casos(id)` CASCADE; `CHECK (a <> b)`; `UNIQUE (a,b)` | 5 |
| `core.cronologia_vinculos` | `cronologia_id uuid NOT NULL`, `alerta_id uuid NULL`, `documento_id uuid NULL` | FKs tipadas; `CHECK (num_nonnulls(alerta_id, documento_id) = 1)` | 0 |
| `audit.cambios` | `tabla text NOT NULL`, `registro_id text NOT NULL` | Sin FK; auditoría genérica | — |
| `audit.descargas` | `entidad text NOT NULL` | Sin FK | — |
| `kag.nodos` / `kag.aristas` | `nodos.tipo` + `nodos.ref_id`; `aristas.origen_id`/`destino_id` → `kag.nodos(id)` | Grafo polimórfico con `caso_id` opcional | — |
| `forecast.predictions` | `target_type varchar NOT NULL`, `target_id uuid NOT NULL` | Sin FK | — |
| `qda.memo` | `ambito varchar NOT NULL`, `objeto_id uuid NULL` | Sin FK | — |
| `avisa.extraccion_mensaje` | `origen_id text NOT NULL` | Sin FK | — |

**Conclusión de la sección:** el polimorfismo real (sin FK) convive con FKs tipadas. `core.adjunto` es el caso más “limpio” (CHECK de 7 tipos + índice), mientras `core.anulaciones` no valida ni tipo ni existencia del destino. `core.compromiso_vinculos` **no es genérico**: solo conecta compromisos entre sí.

---

## 5. Tablas puente / many-to-many

| Tabla puente | Lado A | Lado B | Atributos extra | Datos |
|---|---|---|---|---|
| `core.casos_actores` | `caso_id` NOT NULL → `casos` CASCADE | `actor_id` NOT NULL → `actores` | `nivel_influencia`, `posicion`, `rol_en_caso`, `vigente_desde/hasta`, `anulado_*`, `region`, `agenda`, `institucion_sesion`, `cargo_sesion` | 288 |
| `core.compromiso_actor_vinculo` | `compromiso_id` NOT NULL → `compromisos` CASCADE | `actor_id` NOT NULL → `actores` CASCADE | `rol`, `expectativa_confianza`, `nota`, `posicion`, `es_punto_focal`, `anulado_*` | 1 |
| `core.compromiso_colaboradores` | `compromiso_id` NOT NULL → `compromisos` CASCADE | `actor_uid` NOT NULL → `actores` | — | 0 |
| `core.compromiso_demandas` | `compromiso_id` NOT NULL → `compromisos` CASCADE | `demanda_id` NOT NULL → `demandas` CASCADE | `es_principal`, `orden`, `created_at` | 18 |
| `core.compromiso_distritos` | `compromiso_id` NOT NULL → `compromisos` CASCADE | `distrito_id` NOT NULL → `distritos` | — | 0 |
| `core.caso_distritos` | `caso_id` NOT NULL → `casos` CASCADE | `distrito_id` NOT NULL → `distritos` | — | 23 |
| `core.caso_regiones` | `caso_id` NOT NULL → `casos` CASCADE | `region_id` NOT NULL → `regiones` | — | 129 |
| `core.caso_lugares` | `caso_id` NOT NULL → `casos` CASCADE | `lugar_id` NOT NULL → `lugares` | — | 0 |
| `core.caso_factores` | `caso_id` NOT NULL → `casos` | `factor_id` NOT NULL → `cat_factores_contexto` | — | — |
| `core.alertas_actores` | `alerta_id` NOT NULL → `alertas_tempranas` CASCADE | `actor_id` NOT NULL → `actores` | — | 211 |
| `core.alerta_especies` | `alerta_id` NOT NULL → `alertas_tempranas` CASCADE | `especie_id` NOT NULL → `cat_especies` | — | — |
| `core.demandas_actores` | `demanda_id` NOT NULL → `demandas` CASCADE | `actor_id` NOT NULL → `actores` | `rol_en_demanda` | 141 |
| `core.documento_actores` | `documento_id` NOT NULL → `documentos` CASCADE | `actor_uid` NOT NULL → `actores` | `rol`, `es_principal` | 70 |
| `core.reunion_participantes` | `reunion_id` NOT NULL → `reuniones_dialogo` CASCADE | `actor_uid` NOT NULL → `actores`; `institucion_uid` NULL → `actores` | `cargo`, `asistio` | 15 |
| `core.mesa_miembros` | `mesa_id` NOT NULL → `mesas_dialogo` CASCADE | `actor_uid` NULL → `actores` | `rol`, `nombre_texto`, `doc_designacion`, `valid_from/to`, `contacto` | 62 (todos `actor_uid` NULL) |
| `core.local_responsables` | `local_id` NOT NULL → `locales` CASCADE | — (nombre/correo/teléfono, sin FK a actor) | — | 0 |
| `core.actor_membresia` | `persona_uid` NOT NULL → `actores` | `organizacion_uid` NOT NULL → `actores` | `cargo`, `valid_from/to` | 321 |
| `core.actor_fusion` | `actor_origen_id` NOT NULL → `actores` | `actor_destino_id` NOT NULL → `actores` | `detalle`, `fusionado_por` | 134 |
| `core.caso_duplicado_descartado` | `caso_a_id` NOT NULL → `casos` CASCADE | `caso_b_id` NOT NULL → `casos` CASCADE | `motivo`, `descartado_por` | 5 |
| `core.evento_asistencia` | `evento_canonico_id` NOT NULL → `evento` CASCADE | `actor_uid` NOT NULL → `actores` CASCADE | `asistio`, `organizacion_id` (texto), `cargo`, `nombre_original`, `dni`, `fuente` | 0 |
| `core.cronologia_vinculos` | `cronologia_id` NOT NULL → `caso_cronologia` CASCADE | `alerta_id` NULL → `alertas_tempranas` CASCADE **o** `documento_id` NULL → `documentos` | `CHECK num_nonnulls(...) = 1` | 0 |
| `core.compromiso_evento` | `compromiso_id` NOT NULL → `compromisos` CASCADE | `usuario_id` NULL → `usuarios` | `tipo`, `detalle`; **no enlaza a `core.evento`** | 0 |
| `core.mesa_ficha` | `mesa_id` NOT NULL → `mesas_dialogo` CASCADE | `caso_id` NOT NULL → `casos` CASCADE | Ficha 1:1 de mesa | 21 |

**Nota:** `core.compromiso_conflictos` no es un puente a otra entidad: cuelga de `compromisos` y guarda `propuesta_ids uuid[]`, `tipo`, `estado`, etc. (0 filas).

---

## 6. Grafo de entidades

### 6.1 Diagrama de alto nivel

```mermaid
flowchart TD
  CASO[core.casos]
  MESA[core.mesas_dialogo]
  REUNION[core.reuniones_dialogo]
  COMP[core.compromisos]
  DOC[core.documentos]
  DEM[core.demandas]
  ALERTA[core.alertas_tempranas]
  ACTOR[core.actores]
  ORG[core.organizaciones]
  EVENTO[core.evento]
  HITO[core.hitos_compromiso]
  CRON[core.caso_cronologia]
  ANUL[core.anulaciones]
  ADJ[core.adjunto]
  MEDIOS[core.medios]

  CASO -->|caso_id nullable| MESA
  CASO -->|caso_id nullable| REUNION
  CASO -->|caso_id nullable| COMP
  CASO -->|caso_id nullable| DOC
  CASO -->|caso_id nullable| DEM
  CASO -->|caso_id nullable| ALERTA
  CASO -->|caso_id NOT NULL| CRON
  MESA -->|caso_id nullable| CASO
  MESA -->|mesa_id nullable| COMP
  MESA -->|mesa_id nullable| ALERTA
  REUNION -->|reunion_id nullable| COMP
  REUNION -->|reunion_id nullable| DOC
  COMP -->|compromiso_id| HITO
  COMP -->|compromiso_id| DOC
  COMP -->|demanda_id nullable| DEM
  COMP -->|compromiso_id| DEM
  ALERTA -->|alerta_id nullable| DEM
  DEM -->|documento_origen_id nullable| DOC
  ACTOR -->|actor_uid| ORG
  ACTOR -->|actor_id| CASO
  ACTOR -->|actor_id| COMP
  ACTOR -->|actor_id| ALERTA
  ACTOR -->|actor_id| DEM
  ACTOR -->|actor_uid| DOC
  ACTOR -->|actor_uid| REUNION
  ACTOR -->|actor_uid nullable| MESA
  ACTOR -->|actor_uid| EVENTO
  ADJ -.->|entidad_tipo/entidad_id| CASO
  ADJ -.->|entidad_tipo/entidad_id| COMP
  ADJ -.->|entidad_tipo/entidad_id| DOC
  ADJ -.->|entidad_tipo/entidad_id| REUNION
  MEDIOS -.->|entidad_tipo/entidad_id text| ACTOR
  MEDIOS -.->|entidad_tipo/entidad_id text| ORG
  MEDIOS -.->|entidad_tipo/entidad_id text| REUNION
  ANUL -.->|entidad_tipo/entidad_id| CASO
  ANUL -.->|entidad_tipo/entidad_id| DOC
```

> Las líneas punteadas representan vínculos polimórficos sin FK (`adjunto`, `medios`, `anulaciones`). Las líneas continuas representan FKs reales.

### 6.2 Verificación por entidad

#### `core.compromisos`

- **Padres tipados:** `caso_id` (nullable, FK `casos` CASCADE), `reunion_id` (nullable, FK `reuniones_dialogo` NO ACTION), `mesa_id` (nullable, FK `mesas_dialogo` SET NULL), `demanda_id` (nullable, FK `demandas` NO ACTION), `documento_origen_id` (nullable, FK `documentos` NO ACTION), `documento_fuente_id` (nullable, FK `documentos` SET NULL).
- **Discriminador:** `clase` (`compromiso`, `accion_sensible`, `multisectorial`), con CHECKs: `clase='compromiso' ⇒ caso_id IS NOT NULL`; `clase='multisectorial' ⇒ mesa_id IS NOT NULL`.
- **Estado:** `estado_id` (legado, NOT NULL, FK `cat_estados_compromiso`), `estado_seguimiento_id` (nullable, FK `cat_estados_seguimiento`).
- **¿Existe `reunion_id`?** Sí, columna nullable con FK. **Pero 0 de 56 filas la usan.** No hay puente `compromiso_reunion` ni FK inversa `reuniones_dialogo.compromiso_id`.
- **¿Existe vínculo genérico?** No. `core.compromiso_vinculos` solo conecta compromiso↔compromiso (`origen_id`/`destino_id` ambos a `compromisos`). `core.compromiso_actor_vinculo` conecta compromiso↔actor. `core.compromiso_demandas` conecta compromiso↔demanda. No hay vínculo genérico a caso/reunión/mesa/alerta/documento.
- **Hijos:** `hitos_compromiso`, `compromiso_actualizaciones`, `compromiso_avance_reportes`, `compromiso_clima_reportes`, `compromiso_devoluciones`, `compromiso_percepciones`, `compromiso_escalamientos`, `compromiso_sesiones_mediacion`, `compromiso_sensemaking`, `compromiso_propuestas`, `compromiso_ia_propuestas`, `compromiso_conflictos`, `compromiso_pip`, `compromiso_evento`, `compromiso_distritos`, `compromiso_colaboradores`, `compromiso_actor_vinculo`, `compromiso_demandas`, `compromiso_vinculos`, `caso_nudo_critico.compromiso_id`.
- **Padre auxiliar:** `compromisos.ia_extraccion_id` → `core.compromiso_ia_extracciones(id)` (nullable, ON DELETE SET NULL). `core.compromiso_formularios` no es hijo de `compromisos`: cuelga de `mesa_id`/`area_id` y es padre de `compromiso_avance_reportes` y `compromiso_propuestas`.
- **Datos:** 56 filas: `compromiso` 20, `accion_sensible` 36, `multisectorial` 0; `caso_id` 56/56; `reunion_id` 0; `mesa_id` 0; `demanda_id` 10; `documento_origen_id` 0.

#### `core.reuniones_dialogo`

- **Padres:** `caso_id` nullable (FK `casos` NO ACTION), `convocante_unidad_id` nullable (FK `cat_unidades_organicas`), `tipo_id` nullable (FK `cat_tipos_reunion`), `responsable_usuario_id` nullable.
- **¿Tiene `mesa_id`?** **No.** No existe columna `mesa_id` en `reuniones_dialogo`.
- **¿Tiene `compromiso_id`?** **No.** La relación solo existe en sentido inverso: `compromisos.reunion_id`.
- **Hijos:** `reunion_participantes` (reunión↔actor + institución), `documentos.reunion_id`, `compromisos.reunion_id`.
- **Datos:** 36 filas; `caso_id` 0/36; `tipo_id` 0/36 (todas NULL). Es el caso más claro de entidad “huérfana” de caso.

#### `core.mesas_dialogo`

- **Padres:** `caso_id` nullable (FK `casos` SET NULL; caso espejo), `caso_conflicto_id` nullable (FK `casos` SET NULL), `documento_respaldo_id` nullable (FK `documentos` SET NULL), `tipo_espacio_id`, `sectorista_usuario_id`, `alcance_id`, `region_id`, `provincia_id`, `distrito_id`, `tipo_documento_id`.
- **Satélite:** `core.mesa_ficha` (1:1: `caso_id` PK/FK CASCADE, `mesa_id` UNIQUE/FK CASCADE) con los campos de ficha.
- **Hijos:** `mesa_miembros`, `compromisos.mesa_id`, `alertas_tempranas.mesa_id`, `compromiso_formularios.mesa_id`, `mesa_ficha`.
- **Datos:** 21 filas; `caso_id` 21/21 (todas tienen caso espejo); `caso_conflicto_id` 0/21. `mesa_ficha` 21 filas.
- **¿Tiene `reunion_id`?** **No.** No hay vínculo mesa↔reunión.

#### `core.documentos`

- **Padres tipados:** `caso_id` nullable (FK `casos` SET NULL), `reunion_id` nullable (FK `reuniones_dialogo` NO ACTION). **No tiene** `mesa_id`, `compromiso_id`, `alerta_id`, `demanda_id`, `actor_id`, `hito_id`.
- **¿Es polimórfico?** **No.** Tiene dos FKs tipadas y un `tipo_id` de catálogo. El polimorfismo aparece en `core.adjunto` (que puede colgar de `documento`) y en `core.medios` (que incluye `documento`).
- **Hijos:** `documento_actores`, `documento_version`, `documento_extraccion`, `planes_accion` (1:1), `compromisos.documento_origen_id`, `compromisos.documento_fuente_id`, `demandas.documento_origen_id`, `mesas_dialogo.documento_respaldo_id`, `hitos_compromiso.documento_fuente_id`, `hitos_compromiso_estado_historico.documento_fuente_id`, `compromiso_actualizaciones.documento_fuente_id`, `compromiso_avance_reportes.documento_fuente_id`, `compromiso_clima_reportes.documento_id`, `cronologia_vinculos.documento_id`, `kag.documento_fuente.core_documento_id`.
- **Planificado no aplicado:** `core.documento_vinculo` (documento ↔ caso/alerta) de la migración 93 no existe en la base viva.
- **Datos:** 174 filas; `caso_id` 96; `reunion_id` 4.

#### `core.adjunto`

- **Vínculo:** `entidad_tipo` + `entidad_id` (UUID), CHECK de 7 tipos (`alerta`, `caso`, `compromiso`, `demanda`, `documento`, `hito`, `reunion`), sin FK.
- **Índice:** `(entidad_tipo, entidad_id) WHERE anulado_en IS NULL`.
- **Datos:** 5 filas (`alerta` 4, `documento` 1).
- **Observación:** es el polimórfico más “limpio” en tipos y en índice, pero no tiene integridad referencial ni `anulacion_id`.

#### `core.evento` / `core.evento_asistencia`

- `core.evento`: **sin ninguna FK**. Tiene `evento_canonico_id` PK, `event_ids_origen`, `fechas_detectadas_origen`, `lugares_detectados_origen`, `temas_detectados_origen` (texto), `local_codigo`/`local_nombre` (texto), `alerta_origen` (texto). No tiene `caso_id`, `reunion_id`, `mesa_id`, `compromiso_id`.
- `core.evento_asistencia`: PK `(evento_canonico_id, actor_uid)`; FKs a `core.evento` y `core.actores` (ambas CASCADE); `organizacion_id` es **texto**, no FK; `nombre_original`, `dni`, `fuente` texto.
- **Datos:** `evento` 126; `evento_asistencia` 0.
- **Observación:** el evento es una entidad aislada del grafo de casos/reuniones; solo se conecta a actores vía asistencia.

#### `core.demandas`

- **Padres:** `caso_id` nullable (FK `casos` CASCADE), `alerta_id` nullable (FK `alertas_tempranas` SET NULL), `documento_origen_id` nullable (FK `documentos` NO ACTION), `tematica_id` nullable.
- **¿Tiene `reunion_id` / `mesa_id` / `compromiso_id`?** **No.** La relación con compromiso es por `core.compromiso_demandas` (m:n) y por `compromisos.demanda_id` (principal). No hay vínculo demanda↔reunión ni demanda↔mesa.
- **Hijos:** `demandas_actores`, `demandas_evidencias`, `compromiso_demandas`, `compromisos.demanda_id`.
- **Datos:** 231 filas; `caso_id` 61; `alerta_id` 131; `documento_origen_id` 52; 170 sin caso.

#### `core.alertas_tempranas`

- **Padres:** `caso_id` nullable (FK `casos` CASCADE), `mesa_id` nullable (FK `mesas_dialogo` NO ACTION), `prioridad_id`, `nivel_alerta_id`, `nivel_riesgo_id`, `alcance_id`, `distrito_id`, `provincia_id`, `region_id`, `subsector_id`, `sectorista_usuario_id`.
- **¿Tiene `reunion_id` / `compromiso_id` / `documento_id`?** **No.** No hay FK directa a reunión, compromiso ni documento.
- **Hijos:** `alertas_actores`, `alerta_especies`, `alerta_hechos`, `alerta_destinatario`, `alerta_revision`, `alerta_triaje` (con `duplicada_de` auto-FK), `derivaciones_alerta`, `cronologia_vinculos.alerta_id`, `demandas.alerta_id`, `proceso_instancia.alerta_id`.
- **Soft links:** `actores_clave jsonb`, `demandas_inmediatas jsonb`.
- **Datos:** 90 filas; `caso_id` 51; `mesa_id` 0.

#### `core.actor_*` y organizaciones

- `core.actores`: PK `actor_uid`; `caso_ancla_id` nullable → `casos`; `organizacion_ancla_uid` nullable → `actores` (self); `tipo_actor_id`, `rol_actor_id`, `perfil_id`, `rol_funcional_id`, `distrito_id`, `region_id`.
- `core.organizaciones`: `actor_uid` PK/FK → `actores` (subtipo 1:1); `representante_uid` nullable → `actores`; `region_id`, `tipo_organizacion_id`.
- `core.actor_membresia`: puente persona↔organización (ambos `actores`), con `cargo`, `valid_from`, `valid_to`; sin UNIQUE.
- `core.actor_fusion`: log de fusión actor↔actor; sin UNIQUE.
- `core.actor_alias`: `actor_uid` FK CASCADE; alias, tipo, fuente, confianza.
- `core.actor_datos_personales`: `actor_uid` PK/FK CASCADE; PII (teléfono, género, etnia, DNI, email, cifrados/HMAC, base legal).
- **Puentes actor↔entidad:** `casos_actores`, `alertas_actores`, `demandas_actores`, `documento_actores`, `compromiso_actor_vinculo`, `compromiso_colaboradores`, `reunion_participantes`, `mesa_miembros`, `evento_asistencia`, `medios` (polimórfico), `caso_cronologia.actor_uid`, `compromiso_devoluciones.actor_id`, `compromiso_percepciones.actor_id`, `plan_acciones.responsable_uid`, `territorio.lugares.administrador_uid`, `chat.repositorio.sujeto_actor_uid`, `domain.artefacto.sujeto_actor_uid`, `acuerdo_ospa_sni.ospa_actor_uid`/`planta_actor_uid`, `consulta_reniec.actor_uid`.
- **No existe** `core.actor_organizacion`; el puente real es `core.actor_membresia`.
- **Datos:** `actores` 1 658; `organizaciones` 341; `actor_membresia` 321; `actor_fusion` 134; `actor_alias` 272; `actor_datos_personales` 816; `casos_actores` 288; `alertas_actores` 211; `demandas_actores` 141; `documento_actores` 70; `compromiso_actor_vinculo` 1; `compromiso_colaboradores` 0; `reunion_participantes` 15; `mesa_miembros` 62 (todos `actor_uid` NULL); `evento_asistencia` 0.

#### `core.anulaciones`

- **Vínculo:** `entidad_tipo` + `entidad_id` (UUID), **sin CHECK, sin FK, sin UNIQUE**.
- **Relación inversa:** 11 tablas tienen `anulacion_id` FK → `core.anulaciones(id)` (`alertas_tempranas`, `caso_cronologia`, `caso_nudo_critico`, `casos`, `compromisos`, `demandas`, `documentos`, `hitos_compromiso`, `medios`, `normativas`, `otros_documentos`).
- **Datos:** 6 filas (`alerta` 1, `caso` 1, `cronologia` 1, `demanda` 2, `documento` 1).
- **Observación:** es un “target genérico” de anulación, pero no valida el tipo ni la existencia del destino. No hay función que consulte `core.anulaciones`; las funciones de anulación escriben `anulacion_id` en las entidades.

---

## 7. Hallazgos de patrón

### 7.1 Patrones que ya existen

1. **Multi-padre tipado con padres opcionales** en `core.compromisos` (`caso_id`, `reunion_id`, `mesa_id`, `demanda_id`, `documento_origen_id`, `documento_fuente_id`), `core.documentos` (`caso_id`, `reunion_id`), `core.demandas` (`caso_id`, `alerta_id`, `documento_origen_id`), `core.alertas_tempranas` (`caso_id`, `mesa_id`), `core.mesas_dialogo` (`caso_id`, `caso_conflicto_id`, `documento_respaldo_id`), `core.caso_nudo_critico` (`caso_id`, `compromiso_id`, `hito_id`), `core.actores` (`caso_ancla_id`, `organizacion_ancla_uid`), `core.acuerdo_ospa_sni` (`ospa_actor_uid`, `planta_actor_uid`, `caso_id`, `fuente_documento_id`), `core.consulta_reniec` (`actor_uid`, `caso_id`, `integracion_id`), `core.output_contracts` (`caso_id`, `policy_snapshot_id`, `chat_commit_id`, `snapshot_id`).
2. **Polimórfico genérico `entidad_tipo` + `entidad_id`** en `core.adjunto`, `core.anulaciones`, `core.notificaciones`, `core.envios_comunicacion`, `core.medios`, `core.tablero_tarjeta`.
3. **Union discriminado con columnas tipadas** en `core.proceso_instancia` (`tipo_origen` + `caso_id`/`alerta_id`), `core.sugerencia` (`entidad_tipo` + `caso_id`/territorio), `core.cronologia_vinculos` (`num_nonnulls(alerta_id, documento_id)=1`).
4. **Puentes m:n** en `casos_actores`, `compromiso_actor_vinculo`, `compromiso_colaboradores`, `compromiso_demandas`, `compromiso_distritos`, `caso_distritos`, `caso_regiones`, `caso_lugares`, `caso_factores`, `alerta_especies`, `alertas_actores`, `demandas_actores`, `documento_actores`, `reunion_participantes`, `mesa_miembros`, `local_responsables`, `actor_membresia`, `actor_fusion`, `caso_duplicado_descartado`, `compromiso_vinculos`, `cronologia_vinculos`, `evento_asistencia`, `mesa_ficha`.
5. **Vínculos suaves tipados** en `core.compromiso_vinculos` (compromiso↔compromiso, `deriva_de`/`vinculado_a`), `core.actor_fusion`, `core.caso_duplicado_descartado`.
6. **Vínculos suaves por array/JSON/texto** en `core.compromiso_conflictos.propuesta_ids`, `core.alertas_tempranas.actores_clave`/`demandas_inmediatas`, `core.evento.*_origen`, `core.integraciones.entidad_destino_ref`, `core.medios.entidad_id` (texto), `core.evento_asistencia.organizacion_id` (texto).
7. **Grafo polimórfico** en `kag.nodos` (`tipo` + `ref_id`) y `kag.aristas` (`origen_id`/`destino_id` → `kag.nodos`), con `caso_id` opcional.
8. **Auditoría genérica** en `audit.cambios` (`tabla` + `registro_id` texto) y `core.cambio_normativo` (`tabla_objetivo` + `fila_id` smallint).
9. **Predicción polimórfica** en `forecast.predictions` (`target_type` + `target_id`).
10. **Memo polimórfico** en `qda.memo` (`ambito` + `objeto_id`).

### 7.2 Brechas explícitas

#### Brecha principal: `compromiso ↔ reunión`

- **Sí existe** `core.compromisos.reunion_id` (nullable, FK `core.reuniones_dialogo(id)` ON DELETE NO ACTION) y el índice `ix_compromisos_reunion_id`.
- **Pero:**
  - 0 de 56 compromisos tienen `reunion_id`.
  - No existe `core.reuniones_dialogo.compromiso_id`.
  - No existe tabla puente `compromiso_reunion`.
  - `core.compromiso_vinculos` no sirve: ambos extremos son `core.compromisos`.
  - `core.reuniones_dialogo` no tiene `mesa_id` ni `compromiso_id`; solo `caso_id` (0/36).
  - `core.documentos` sí tiene `reunion_id` (4/174), pero `core.compromisos` no tiene un puente a `documentos` de reunión más que `documento_origen_id`/`documento_fuente_id` (0/56).
- **Conclusión:** el modelo permite un compromiso con una reunión, pero en la práctica la relación está **sin poblar y sin navegación inversa**. Si un compromiso puede nacer de varias reuniones o una reunión de varios compromisos, el `reunion_id` único no alcanza.

#### Brechas análogas

| Relación faltante | Estado actual | Evidencia |
|---|---|---|
| `reunión ↔ mesa` | `reuniones_dialogo` no tiene `mesa_id`; `mesas_dialogo` no tiene `reunion_id` | columnas de ambas tablas |
| `reunión ↔ compromiso` (inversa / m:n) | solo `compromisos.reunion_id` nullable; 0 filas | §6.2 |
| `documento ↔ compromiso` | no hay FK directa; solo `compromisos.documento_origen_id`/`documento_fuente_id` (0 filas) | §6.2 |
| `documento ↔ alerta` | no hay FK directa; `core.documento_vinculo` (migración 93) no existe | §6.2 |
| `documento ↔ actor` | puente `documento_actores` (sí existe) | §5 |
| `evento ↔ caso/reunión/mesa/compromiso` | `core.evento` sin FKs; solo `evento_asistencia` a actores | §6.2 |
| `demanda ↔ reunión/mesa` | `demandas` solo tiene `caso_id`, `alerta_id`, `documento_origen_id` | §6.2 |
| `alerta ↔ reunión/compromiso/documento` | `alertas_tempranas` solo tiene `caso_id`, `mesa_id` | §6.2 |
| `mesa ↔ reunión` | sin columna ni puente | §6.2 |
| `compromiso ↔ evento` | `compromiso_evento` no referencia `core.evento` (solo `usuario_id`) | §5 |
| `actor ↔ organización` | existe `actor_membresia`; no existe `actor_organizacion` | §6.2 |
| `anulación` genérica | `anulaciones.entidad_tipo/entidad_id` sin CHECK ni FK | §4.1 |

### 7.3 Inconsistencias de patrón

1. **Dos mecanismos para “vincular cualquier entidad”**: FKs tipadas nullable (`compromisos.caso_id`, `documentos.caso_id`, etc.) y tablas polimórficas sin FK (`adjunto`, `medios`, `anulaciones`, `notificaciones`, `tablero_tarjeta`). No hay una regla única.
2. **`ON DELETE` heterogéneo** para el mismo padre: `caso_id` es `CASCADE` en `compromisos`/`demandas`/`alertas_tempranas`, `SET NULL` en `documentos`/`mesas_dialogo`, `NO ACTION` en `reuniones_dialogo`.
3. **`entidad_id` con tipos distintos**: UUID en `adjunto`/`anulaciones`/`notificaciones`/`tablero_tarjeta`, pero **texto** en `medios` y `evento_asistencia.organizacion_id`.
4. **CHECK de tipos incompleto o ausente**: `anulaciones` no valida `entidad_tipo`; `notificaciones` incluye `actor`/`local`/`organizacion` pero no `compromiso`/`reunion`; `adjunto` incluye `reunion` pero no `actor`/`organizacion`.
5. **`compromiso_vinculos` parece genérico pero no lo es**: `origen_id`/`destino_id` son FK a `compromisos`, no a una tabla genérica.
6. **`core.compromisos` tiene `reunion_id` pero `core.reuniones_dialogo` no tiene `mesa_id`**: la cadena caso→mesa→reunión→compromiso está incompleta.
7. **`core.evento` está aislado** del grafo principal (sin FKs a caso/reunión/mesa/compromiso), pese a tener `alerta_origen` y `local_codigo` como texto.
8. **`core.documentos` no es polimórfico** aunque `core.adjunto` y `core.medios` sí lo son; documentos solo admite `caso_id` y `reunion_id`.
9. **`core.compromiso_evento` no enlaza a `core.evento`**: el nombre sugiere puente, pero solo tiene `compromiso_id` + `usuario_id`.
10. **`core.mesa_miembros.actor_uid` es nullable** y las 62 filas lo tienen NULL: el puente mesa↔actor está sin poblar.

---

## 8. Preguntas abiertas

1. ~~¿La relación `compromiso ↔ reunión` debe ser 1:N (`compromisos.reunion_id`) o N:M (tabla puente `compromiso_reunion`)? Hoy el esquema solo soporta 1:N y está sin poblar.~~ **Resuelta (D-03): N:1 (un compromiso por reunión) — se mantiene `core.compromisos.reunion_id`; no se crea puente N:M.**
2. ¿Debe `reuniones_dialogo` tener `mesa_id` (y/o `compromiso_id`) para cerrar la cadena caso→mesa→reunión→compromiso?
3. ¿`core.documentos` debe seguir con FKs tipadas (`caso_id`, `reunion_id`) o migrar a un vínculo polimórfico tipo `documento_vinculo` (migración 93, no aplicada)?
4. ¿`core.anulaciones` debe validar `entidad_tipo` con un CHECK y/o una FK lógica? Hoy acepta cualquier texto.
5. ¿`core.medios.entidad_id` debe ser UUID (como `adjunto`) o se mantiene texto por compatibilidad?
6. ¿`core.evento` debe enlazarse a `caso`/`reunión`/`mesa`/`compromiso`, o es deliberadamente una entidad externa (fuente de eventos) que solo se conecta a actores?
7. ¿`core.compromiso_evento` debe referenciar `core.evento` o es solo un log de eventos del compromiso?
8. ¿`core.mesa_miembros.actor_uid` debe ser NOT NULL o se mantiene nullable para miembros solo con `nombre_texto`?
9. ¿`core.actor_organizacion` debe existir como alias de `core.actor_membresia`, o se mantiene `actor_membresia`?
10. ¿Qué política de `ON DELETE` debe prevalecer para `caso_id` en entidades hijas (`CASCADE` vs `SET NULL` vs `NO ACTION`)?

> **Decisiones 2026-12-30 relacionadas:** D-03 (compromiso↔reunión N:1), D-07 (`alcance_id`/`alcance_override` como está), D-08 (`gis.infraestructuras_puntos` como está), D-01/D-02 (catálogos de estados sin cambios), D-13 (migración nula de compromisos históricos adecuada).

---

## 9. Evidencia de migraciones

> La base viva es la fuente de verdad; las migraciones se citan como evidencia de creación/evolución. Algunas tablas nacen en el esquema base `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql`.

| Tabla / columna | Evidencia |
|---|---|
| `core.compromisos` (base, incl. `caso_id`, `reunion_id`) | `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` (L783–801, L4987–4990) |
| `core.compromisos.clase`, `mesa_id`, `estado_seguimiento_id`; `caso_id` nullable | `migration/114_compromisos_tres_clases.sql` (L82–107, L247–272) |
| `core.compromiso_vinculos` | `migration/114_compromisos_tres_clases.sql` (L518–545) |
| `core.reuniones_dialogo.caso_id` nullable; señales de matriz | `migration/42_reuniones_sin_caso.sql` |
| `core.documentos.reunion_id` | `migration/42_reuniones_sin_caso.sql`; base `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` (L714, L725) |
| `core.documentos.caso_id` | `migration/66_fk_borrado_cascada_2026_11_26.sql`; `migration/93_documento_vinculo_2026_11_30.sql` (no aplicada) |
| `core.mesas_dialogo.caso_id` | `migration/81_mesas_como_casos_2026_11_27.sql`; `migration/82_porteo_campos_mesas.sql`; `migration/90_trigger_mesa_nacional_2026_11_29.sql` |
| `core.adjunto` (`entidad_tipo`/`entidad_id`) | `migration/49_soportes_interfaz_2026_11_24.sql` (L27–49) |
| `core.tablero_tarjeta` (`entidad_tipo`/`entidad_id`) | `migration/49_soportes_interfaz_2026_11_24.sql` (L147–171) |
| `core.actor_fusion` | `migration/49_soportes_interfaz_2026_11_24.sql` (L205) |
| `core.caso_duplicado_descartado` | `migration/49_soportes_interfaz_2026_11_24.sql` (L215) |
| `core.medios` (`entidad_tipo`/`entidad_id` texto) | `migration/41_medios_fotografias.sql` (L61–65) |
| `core.evento` / `core.evento_asistencia` | `migration/49_soportes_interfaz_2026_11_24.sql`; `migration/105_eventos_asistencia.sql` |
| `core.demandas` | `migration/65_compromiso_demandas_2026_11_26.sql`; base `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` |
| `core.notificaciones` (`entidad_tipo`/`entidad_id`) | `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` (L1006, L5210) |
| `core.envios_comunicacion` (`entidad_tipo`/`entidad_id`) | `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` (L9277–9283) |
| `core.integraciones` (`entidad_origen_tipo`/`entidad_origen_id`) | `docs/AVISA_V10_ESQUEMA_UNIFICADO.sql` |
| `core.anulaciones` | No se encontró `CREATE TABLE core.anulaciones` en `migration/*.sql` ni en `docs/neon/AVISA_V10_ESQUEMA_UNIFICADO.sql`; la tabla existe en la base viva y se menciona en `docs/08_requisitos_avanzado/01_db_diff.md`. Las migraciones `12_anulacion_y_secuencia.sql` y `13_anulacion_segura.sql` agregan `anulacion_id`/`motivo_anulacion` a las entidades, no crean la tabla. |
| `core.compromiso_actor_vinculo` (`posicion`, `es_punto_focal`) | `migration/118_compromiso_actor_vinculo_posicion_punto_focal.sql` |
| `core.reuniones_dialogo.duracion_minutos` | `migration/120_reuniones_asistencia.sql` (no crea `core.reuniones_asistencia`) |
| `core.compromisos` tipología/clima | `migration/121_compromisos_tipologia_clima.sql` |

---

## Apéndice A · Inventario completo de FKs

> Generado desde `pg_constraint` sobre la base viva. `ON UPDATE`/`ON DELETE` se muestran como `NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL` o `SET DEFAULT`. `Nullable` indica si la columna hija admite NULL.


### A.agent (31 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `feedback_log` | `revisado_por` | `feedback_log_revisado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `lessons_learned` | `aprobado_por` | `lessons_learned_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `lessons_learned` | `feedback_id` | `lessons_learned_feedback_id_fkey` | `agent.feedback_log` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_202611` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call_202611` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_202612` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call_202612` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_202701` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call_202701` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_202702` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call_202702` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_202703` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call_202703` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_default` | `nivel_clasificacion` | `llm_call_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `llm_call_default` | `policy_snapshot_id` | `llm_call_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey` | `agent.llm_call` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey_1` | `agent.llm_call_202611` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey_2` | `agent.llm_call_202612` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey_3` | `agent.llm_call_202701` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey_4` | `agent.llm_call_202702` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey_5` | `agent.llm_call_202703` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `call_id` | `llm_call_fragmento_call_id_call_ts_fkey_6` | `agent.llm_call_default` | `id` | NO | NO ACTION | NO ACTION |
| `llm_call_fragmento` | `fragmento_id` | `llm_call_fragmento_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | NO | NO ACTION | NO ACTION |
| `plantilla_prompt` | `supersedes_id` | `plantilla_prompt_supersedes_id_fkey` | `agent.plantilla_prompt` | `id` | YES | NO ACTION | NO ACTION |
| `sesion` | `nivel_clasificacion` | `sesion_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `sesion` | `plan_id` | `sesion_plan_id_fkey` | `analisis.plan` | `id` | YES | NO ACTION | NO ACTION |
| `sesion` | `usuario_id` | `sesion_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `sesion_paso` | `sesion_id` | `sesion_paso_sesion_id_fkey` | `agent.sesion` | `id` | NO | NO ACTION | CASCADE |
| `synthetic_test_cases` | `caso_semilla_id` | `synthetic_test_cases_caso_semilla_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |

### A.analisis (8 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `plan` | `aprobado_por` | `plan_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `plan` | `caso_id` | `plan_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `plan` | `creado_por` | `plan_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `plan` | `nivel_clasificacion` | `plan_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `plan_paso` | `depende_de` | `plan_paso_depende_de_fkey` | `analisis.plan_paso` | `id` | YES | NO ACTION | NO ACTION |
| `plan_paso` | `herramienta_id` | `plan_paso_herramienta_id_fkey` | `analisis.cat_herramientas` | `id` | YES | NO ACTION | NO ACTION |
| `plan_paso` | `plan_id` | `plan_paso_plan_id_fkey` | `analisis.plan` | `id` | NO | NO ACTION | CASCADE |
| `plan_paso` | `punto_ingesta_id` | `plan_paso_punto_ingesta_id_fkey` | `analisis.punto_ingesta` | `id` | YES | NO ACTION | NO ACTION |

### A.avisa (21 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `raw_ingest` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202611` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202611` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202612` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202612` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202701` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202701` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202702` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202702` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202703` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_202703` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_default` | `caso_id` | `raw_ingest_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_default` | `policy_snapshot_id` | `raw_ingest_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey` | `avisa.raw_ingest` | `id` | NO | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey_1` | `avisa.raw_ingest_202611` | `id` | NO | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey_2` | `avisa.raw_ingest_202612` | `id` | NO | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey_3` | `avisa.raw_ingest_202701` | `id` | NO | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey_4` | `avisa.raw_ingest_202702` | `id` | NO | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey_5` | `avisa.raw_ingest_202703` | `id` | NO | NO ACTION | NO ACTION |
| `raw_ingest_rejected` | `raw_id` | `raw_ingest_rejected_raw_id_raw_received_at_fkey_6` | `avisa.raw_ingest_default` | `id` | NO | NO ACTION | NO ACTION |

### A.chat (48 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `blame` | `commit_id` | `blame_commit_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `blame` | `origen_commit_id` | `blame_origen_commit_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `blame` | `origen_turno_id` | `blame_origen_turno_id_fkey` | `chat.turno` | `id` | NO | NO ACTION | NO ACTION |
| `blame` | `turno_id` | `blame_turno_id_fkey` | `chat.turno` | `id` | NO | NO ACTION | NO ACTION |
| `blob` | `nivel_clasificacion` | `blob_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `cherry_pick` | `aplicado_por` | `cherry_pick_aplicado_por_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `cherry_pick` | `commit_destino_id` | `cherry_pick_commit_destino_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `cherry_pick` | `commit_origen_id` | `cherry_pick_commit_origen_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `cherry_pick` | `rama_destino_id` | `cherry_pick_rama_destino_id_fkey` | `chat.rama` | `id` | NO | NO ACTION | NO ACTION |
| `commit` | `aplicacion_id` | `commit_aplicacion_id_fkey` | `config.aplicacion` | `id` | NO | NO ACTION | NO ACTION |
| `commit` | `artefacto_id` | `commit_artefacto_id_fkey` | `domain.artefacto` | `id` | YES | NO ACTION | NO ACTION |
| `commit` | `modelo_card_id` | `commit_modelo_card_id_fkey` | `model.model_card` | `id` | NO | NO ACTION | NO ACTION |
| `commit` | `nivel_clasificacion` | `commit_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `commit` | `politica_snapshot_id` | `commit_politica_snapshot_id_fkey` | `policy.snapshot` | `id` | NO | NO ACTION | NO ACTION |
| `commit` | `repositorio_id` | `commit_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `diff` | `commit_a_id` | `diff_commit_a_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `diff` | `commit_b_id` | `diff_commit_b_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `hook` | `repositorio_id` | `hook_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `merge` | `commit_id` | `merge_commit_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `merge` | `merge_base_id` | `merge_merge_base_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `merge` | `rama_destino_id` | `merge_rama_destino_id_fkey` | `chat.rama` | `id` | NO | NO ACTION | NO ACTION |
| `merge` | `rama_origen_id` | `merge_rama_origen_id_fkey` | `chat.rama` | `id` | NO | NO ACTION | NO ACTION |
| `rama` | `creado_por` | `rama_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `rama` | `head_commit_id` | `rama_head_commit_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `rama` | `rama_padre_id` | `rama_rama_padre_id_fkey` | `chat.rama` | `id` | YES | NO ACTION | NO ACTION |
| `rama` | `repositorio_id` | `rama_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `ref` | `commit_id` | `ref_commit_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | NO ACTION |
| `ref` | `repositorio_id` | `ref_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `ref` | `tag_autor_id` | `ref_tag_autor_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `reflog` | `autor_id` | `reflog_autor_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `reflog` | `repositorio_id` | `reflog_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `remote` | `nivel_clasificacion` | `remote_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `remote` | `repositorio_id` | `remote_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `repositorio` | `caso_id` | `repositorio_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `repositorio` | `creado_por` | `repositorio_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `repositorio` | `default_branch_id` | `fk_repo_default_branch` | `chat.rama` | `id` | YES | NO ACTION | NO ACTION |
| `repositorio` | `nivel_clasificacion` | `repositorio_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `repositorio` | `sujeto_actor_uid` | `repositorio_sujeto_actor_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `repositorio` | `territorio_lugar_id` | `repositorio_territorio_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `stash` | `creado_por` | `stash_creado_por_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `stash` | `nivel_clasificacion` | `stash_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `stash` | `rama_origen_id` | `stash_rama_origen_id_fkey` | `chat.rama` | `id` | NO | NO ACTION | NO ACTION |
| `stash` | `repositorio_id` | `stash_repositorio_id_fkey` | `chat.repositorio` | `id` | NO | NO ACTION | NO ACTION |
| `turno` | `blob_ref` | `turno_blob_ref_fkey` | `chat.blob` | `hash` | YES | NO ACTION | NO ACTION |
| `turno` | `commit_id` | `turno_commit_id_fkey` | `chat.commit` | `id` | NO | NO ACTION | CASCADE |
| `turno` | `modelo_id` | `turno_modelo_id_fkey` | `model.model_card` | `id` | YES | NO ACTION | NO ACTION |
| `turno` | `nivel_clasificacion` | `turno_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `turno` | `politica_snapshot_id` | `turno_politica_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |

### A.community (2 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `encuestas_percepcion` | `caleta_id` | `encuestas_percepcion_caleta_id_fkey` | `territorio.caleta_detalle` | `lugar_id` | NO | NO ACTION | NO ACTION |
| `encuestas_percepcion` | `encuestador_id` | `encuestas_percepcion_encuestador_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |

### A.config (5 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `aplicacion` | `modelo_card_id` | `aplicacion_modelo_card_id_fkey` | `model.model_card` | `id` | YES | NO ACTION | NO ACTION |
| `parametro` | `aprobado_por` | `parametro_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `parametro` | `fuente_normativa_id` | `parametro_fuente_normativa_id_fkey` | `policy.regla` | `id` | YES | NO ACTION | NO ACTION |
| `parametro` | `supersedes_id` | `parametro_supersedes_id_fkey` | `config.parametro` | `id` | YES | NO ACTION | NO ACTION |
| `tope_gasto` | `servicio_codigo` | `tope_gasto_servicio_codigo_fkey` | `config.servicio_externo` | `codigo` | NO | NO ACTION | NO ACTION |

### A.consultation (6 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `actores` | `actor_id` | `actores_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `actores` | `proceso_id` | `actores_proceso_id_fkey` | `consultation.procesos` | `id` | NO | NO ACTION | NO ACTION |
| `etapas` | `proceso_id` | `etapas_proceso_id_fkey` | `consultation.procesos` | `id` | NO | NO ACTION | NO ACTION |
| `procesos` | `caso_id` | `procesos_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `procesos` | `nivel_clasificacion` | `procesos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `resultados` | `proceso_id` | `resultados_proceso_id_fkey` | `consultation.procesos` | `id` | NO | NO ACTION | NO ACTION |

### A.core (436 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `actor_alias` | `actor_uid` | `actor_alias_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `actor_datos_personales` | `actor_uid` | `actor_datos_personales_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `actor_datos_personales` | `base_legal_id` | `actor_datos_personales_base_legal_id_fkey` | `ref.base_legal_tratamiento` | `id` | YES | NO ACTION | NO ACTION |
| `actor_datos_personales` | `nivel_clasificacion` | `actor_datos_personales_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `actor_fusion` | `actor_destino_id` | `actor_fusion_actor_destino_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `actor_fusion` | `actor_origen_id` | `actor_fusion_actor_origen_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `actor_fusion` | `fusionado_por` | `fk_actor_fusion_fusionado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `actor_membresia` | `organizacion_uid` | `actor_membresia_organizacion_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `actor_membresia` | `persona_uid` | `actor_membresia_persona_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `actores` | `caso_ancla_id` | `actores_caso_ancla_id_fkey` | `core.casos` | `id` | YES | NO ACTION | SET NULL |
| `actores` | `created_by` | `actores_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `actores` | `distrito_id` | `actores_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `actores` | `nivel_clasificacion` | `actores_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `actores` | `nivel_identificacion_id` | `actores_nivel_identificacion_id_fkey` | `core.cat_nivel_identificacion` | `id` | NO | NO ACTION | NO ACTION |
| `actores` | `organizacion_ancla_uid` | `actores_organizacion_ancla_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | SET NULL |
| `actores` | `perfil_id` | `actores_perfil_id_fkey` | `core.cat_perfiles_actor` | `id` | YES | NO ACTION | NO ACTION |
| `actores` | `region_id` | `actores_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `actores` | `rol_actor_id` | `actores_rol_actor_id_fkey` | `core.cat_roles_actor` | `id` | NO | NO ACTION | NO ACTION |
| `actores` | `rol_funcional_id` | `actores_rol_funcional_id_fkey` | `core.cat_roles_funcionales` | `id` | YES | NO ACTION | NO ACTION |
| `actores` | `tipo_actor_id` | `actores_tipo_actor_id_fkey` | `core.cat_tipos_actor` | `id` | NO | NO ACTION | NO ACTION |
| `actores` | `updated_by` | `actores_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `acuerdo_ospa_sni` | `caso_id` | `acuerdo_ospa_sni_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `acuerdo_ospa_sni` | `fuente_documento_id` | `acuerdo_ospa_sni_fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `acuerdo_ospa_sni` | `nivel_clasificacion` | `acuerdo_ospa_sni_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `acuerdo_ospa_sni` | `ospa_actor_uid` | `acuerdo_ospa_sni_ospa_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `acuerdo_ospa_sni` | `planta_actor_uid` | `acuerdo_ospa_sni_planta_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `adjunto` | `anulado_por` | `fk_adjunto_anulado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `adjunto` | `subido_por` | `fk_adjunto_subido_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `alerta_destinatario` | `alerta_id` | `alerta_destinatario_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `alerta_destinatario` | `created_by` | `alerta_destinatario_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alerta_destinatario` | `updated_by` | `alerta_destinatario_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alerta_destinatario` | `usuario_id` | `alerta_destinatario_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | RESTRICT |
| `alerta_especies` | `alerta_id` | `alerta_especies_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `alerta_especies` | `especie_id` | `alerta_especies_especie_id_fkey` | `core.cat_especies` | `id` | NO | NO ACTION | NO ACTION |
| `alerta_hechos` | `alerta_id` | `alerta_hechos_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `alerta_hechos` | `created_by` | `fk_alerta_hechos_created_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `alerta_revision` | `alerta_id` | `alerta_revision_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `alerta_revision` | `usuario_id` | `fk_alerta_revision_usuario_id` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alerta_triaje` | `alerta_id` | `alerta_triaje_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `alerta_triaje` | `created_by` | `alerta_triaje_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alerta_triaje` | `duplicada_de` | `alerta_triaje_duplicada_de_fkey` | `core.alertas_tempranas` | `id` | YES | NO ACTION | SET NULL |
| `alerta_triaje` | `nivel_clasificacion` | `alerta_triaje_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `alerta_triaje` | `triado_por` | `alerta_triaje_triado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alerta_triaje` | `updated_by` | `alerta_triaje_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_actores` | `actor_id` | `alertas_actores_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `alertas_actores` | `alerta_id` | `alertas_actores_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `alertas_tempranas` | `alcance_id` | `alertas_tempranas_alcance_id_fkey` | `core.cat_alcances_alerta` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `anulacion_id` | `fk_alertas_tempranas_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `anulado_por` | `alertas_tempranas_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `alertas_tempranas` | `aprobada_por` | `alertas_tempranas_aprobada_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | RESTRICT |
| `alertas_tempranas` | `archivado_por` | `fk_alertas_tempranas_archivado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `alertas_tempranas` | `caso_id` | `alertas_tempranas_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | CASCADE |
| `alertas_tempranas` | `created_by` | `alertas_tempranas_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `distrito_id` | `alertas_tempranas_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `mesa_id` | `alertas_tempranas_mesa_id_fkey` | `core.mesas_dialogo` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `nivel_alerta_id` | `alertas_tempranas_nivel_alerta_id_fkey` | `core.cat_niveles_alerta` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `nivel_clasificacion` | `alertas_tempranas_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `alertas_tempranas` | `nivel_riesgo_id` | `alertas_tempranas_nivel_riesgo_id_fkey` | `core.cat_niveles_riesgo` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `prioridad_id` | `alertas_tempranas_prioridad_id_fkey` | `core.cat_prioridades_alerta` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `provincia_id` | `alertas_tempranas_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `region_id` | `alertas_tempranas_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `sectorista_usuario_id` | `alertas_tempranas_sectorista_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `subsector_id` | `alertas_tempranas_subsector_id_fkey` | `core.cat_subsectores` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `updated_by` | `alertas_tempranas_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `alertas_tempranas` | `validada_por` | `alertas_tempranas_validada_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | RESTRICT |
| `banco_datos_tratamiento` | `nivel_clasificacion` | `banco_datos_tratamiento_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `banco_datos_tratamiento` | `oficial_datos_usuario_id` | `banco_datos_tratamiento_oficial_datos_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `cambio_normativo` | `aprobado_por` | `cambio_normativo_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `cambio_normativo` | `revertido_por` | `cambio_normativo_revertido_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `cambio_normativo` | `solicitado_por` | `cambio_normativo_solicitado_por_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `capacidad_campo` | `usuario_id` | `capacidad_campo_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `capacitacion_participantes` | `actor_uid` | `capacitacion_participantes_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `capacitacion_participantes` | `capacitacion_id` | `capacitacion_participantes_capacitacion_id_fkey` | `core.capacitaciones` | `id` | NO | NO ACTION | CASCADE |
| `capacitaciones` | `distrito_id` | `capacitaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `capacitaciones` | `nivel_clasificacion` | `capacitaciones_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `capacitaciones` | `tipo_id` | `capacitaciones_tipo_id_fkey` | `core.cat_tipos_capacitacion` | `id` | YES | NO ACTION | NO ACTION |
| `caso_cronologia` | `actor_uid` | `caso_cronologia_actor_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `caso_cronologia` | `anulacion_id` | `fk_caso_cronologia_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `caso_cronologia` | `anulado_por` | `caso_cronologia_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `caso_cronologia` | `caso_id` | `caso_cronologia_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_cronologia` | `created_by` | `caso_cronologia_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `caso_cronologia` | `nivel_clasificacion` | `caso_cronologia_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `caso_cronologia` | `sectorista_usuario_id` | `caso_cronologia_sectorista_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `caso_cronologia` | `tipo_hecho_id` | `caso_cronologia_tipo_hecho_id_fkey` | `core.cat_tipos_hecho` | `id` | YES | NO ACTION | NO ACTION |
| `caso_cronologia` | `updated_by` | `caso_cronologia_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `caso_distritos` | `caso_id` | `caso_distritos_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_distritos` | `distrito_id` | `caso_distritos_distrito_id_fkey` | `core.distritos` | `id` | NO | NO ACTION | NO ACTION |
| `caso_duplicado_descartado` | `caso_a_id` | `caso_duplicado_descartado_caso_a_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_duplicado_descartado` | `caso_b_id` | `caso_duplicado_descartado_caso_b_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_duplicado_descartado` | `descartado_por` | `fk_caso_duplicado_descartado_descartado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `caso_estado_historial` | `caso_id` | `caso_estado_historial_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_estado_historial` | `estado_id` | `caso_estado_historial_estado_id_fkey` | `core.cat_estados_caso` | `id` | NO | NO ACTION | NO ACTION |
| `caso_estado_historial` | `nivel_conflicto_id` | `caso_estado_historial_nivel_conflicto_id_fkey` | `core.cat_niveles_conflicto` | `id` | YES | NO ACTION | NO ACTION |
| `caso_estado_historial` | `nivel_riesgo_id` | `caso_estado_historial_nivel_riesgo_id_fkey` | `core.cat_niveles_riesgo` | `id` | NO | NO ACTION | NO ACTION |
| `caso_estado_historial` | `tipo_cambio_id` | `caso_estado_historial_tipo_cambio_id_fkey` | `core.cat_tipos_cambio_caso` | `id` | YES | NO ACTION | NO ACTION |
| `caso_estado_historial` | `usuario_id` | `caso_estado_historial_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `caso_factores` | `caso_id` | `caso_factores_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_factores` | `factor_id` | `caso_factores_factor_id_fkey` | `core.cat_factores_contexto` | `id` | NO | NO ACTION | NO ACTION |
| `caso_lugares` | `caso_id` | `caso_lugares_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_lugares` | `lugar_id` | `caso_lugares_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `anulacion_id` | `fk_caso_nudo_critico_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `anulado_por` | `fk_caso_nudo_critico_anulado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `caso_nudo_critico` | `autor_usuario_id` | `caso_nudo_critico_autor_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `caso_id` | `caso_nudo_critico_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `compromiso_id` | `caso_nudo_critico_compromiso_id_fkey` | `core.compromisos` | `id` | YES | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `created_by` | `fk_caso_nudo_critico_created_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `caso_nudo_critico` | `estado_id` | `caso_nudo_critico_estado_id_fkey` | `core.cat_estados_hito` | `id` | YES | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `hito_id` | `caso_nudo_critico_hito_id_fkey` | `core.hitos_compromiso` | `id` | YES | NO ACTION | NO ACTION |
| `caso_nudo_critico` | `validado_por_usuario_id` | `caso_nudo_critico_validado_por_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `caso_regiones` | `caso_id` | `caso_regiones_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `caso_regiones` | `region_id` | `caso_regiones_region_id_fkey` | `core.regiones` | `id` | NO | NO ACTION | NO ACTION |
| `casos` | `alcance_override` | `casos_alcance_override_fkey` | `core.cat_alcances_geograficos` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `anulacion_id` | `fk_casos_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `anulado_por` | `casos_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `casos` | `ciclo_intervencion_id` | `casos_ciclo_intervencion_id_fkey` | `core.cat_ciclos_intervencion` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `created_by` | `casos_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `distrito_principal_id` | `casos_distrito_principal_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `entidad_id` | `casos_entidad_id_fkey` | `core.entidades` | `id` | NO | NO ACTION | NO ACTION |
| `casos` | `estado_id` | `casos_estado_id_fkey` | `core.cat_estados_caso` | `id` | NO | NO ACTION | NO ACTION |
| `casos` | `nivel_clasificacion` | `casos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `casos` | `nivel_conflicto_id` | `casos_nivel_conflicto_id_fkey` | `core.cat_niveles_conflicto` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `nivel_riesgo_id` | `casos_nivel_riesgo_id_fkey` | `core.cat_niveles_riesgo` | `id` | NO | NO ACTION | NO ACTION |
| `casos` | `nivel_riesgo_inicial_id` | `casos_nivel_riesgo_inicial_id_fkey` | `core.cat_niveles_riesgo` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `prioridad_id` | `casos_prioridad_id_fkey` | `core.cat_prioridades_atencion` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `provincia_principal_id` | `casos_provincia_principal_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `punto_focal_usuario_id` | `casos_punto_focal_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `region_principal_id` | `casos_region_principal_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `subsector_id` | `casos_subsector_id_fkey` | `core.cat_subsectores` | `id` | NO | NO ACTION | NO ACTION |
| `casos` | `tematica_id` | `casos_tematica_id_fkey` | `core.cat_tematicas` | `id` | YES | NO ACTION | NO ACTION |
| `casos` | `unidad_responsable_id` | `casos_unidad_responsable_id_fkey` | `core.cat_unidades_organicas` | `id` | NO | NO ACTION | NO ACTION |
| `casos` | `updated_by` | `casos_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `casos_actores` | `actor_id` | `casos_actores_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `casos_actores` | `anulado_por` | `fk_casos_actores_anulado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `casos_actores` | `caso_id` | `casos_actores_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `casos_actores` | `created_by` | `fk_casos_actores_created_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `cat_pip_etapas` | `fase_id` | `cat_pip_etapas_fase_id_fkey` | `core.cat_pip_fases` | `id` | NO | NO ACTION | NO ACTION |
| `cat_unidades_organicas` | `entidad_id` | `cat_unidades_organicas_entidad_id_fkey` | `core.entidades` | `id` | NO | NO ACTION | NO ACTION |
| `cat_unidades_organicas` | `padre_id` | `cat_unidades_organicas_padre_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | NO ACTION |
| `compromiso_actor_vinculo` | `actor_id` | `compromiso_actor_vinculo_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `compromiso_actor_vinculo` | `anulado_por` | `compromiso_actor_vinculo_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_actor_vinculo` | `compromiso_id` | `compromiso_actor_vinculo_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_actor_vinculo` | `creado_por` | `compromiso_actor_vinculo_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_actor_vinculo` | `nivel_clasificacion` | `compromiso_actor_vinculo_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_actualizaciones` | `compromiso_id` | `compromiso_actualizaciones_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_actualizaciones` | `creado_por` | `compromiso_actualizaciones_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_actualizaciones` | `documento_fuente_id` | `compromiso_actualizaciones_documento_fuente_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_actualizaciones` | `estado_seguimiento_id` | `compromiso_actualizaciones_estado_seguimiento_id_fkey` | `core.cat_estados_seguimiento` | `id` | NO | NO ACTION | NO ACTION |
| `compromiso_actualizaciones` | `nivel_clasificacion` | `compromiso_actualizaciones_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_actualizaciones` | `propuesta_id` | `compromiso_actualizaciones_propuesta_id_fkey` | `core.compromiso_propuestas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_avance_reportes` | `area_id` | `compromiso_avance_reportes_area_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_avance_reportes` | `compromiso_id` | `compromiso_avance_reportes_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_avance_reportes` | `corte_id` | `compromiso_avance_reportes_corte_id_fkey` | `core.compromiso_actualizaciones` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_avance_reportes` | `documento_fuente_id` | `compromiso_avance_reportes_documento_fuente_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_avance_reportes` | `formulario_id` | `compromiso_avance_reportes_formulario_id_fkey` | `core.compromiso_formularios` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_avance_reportes` | `hito_id` | `compromiso_avance_reportes_hito_id_fkey` | `core.hitos_compromiso` | `id` | YES | NO ACTION | CASCADE |
| `compromiso_avance_reportes` | `nivel_clasificacion` | `compromiso_avance_reportes_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_avance_reportes` | `propuesta_id` | `compromiso_avance_reportes_propuesta_id_fkey` | `core.compromiso_propuestas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_clima_reportes` | `anulado_por` | `compromiso_clima_reportes_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_clima_reportes` | `compromiso_id` | `compromiso_clima_reportes_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_clima_reportes` | `creado_por` | `compromiso_clima_reportes_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_clima_reportes` | `documento_id` | `compromiso_clima_reportes_documento_id_fkey` | `core.documentos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_clima_reportes` | `nivel_clasificacion` | `compromiso_clima_reportes_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_colaboradores` | `actor_uid` | `compromiso_colaboradores_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `compromiso_colaboradores` | `compromiso_id` | `compromiso_colaboradores_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_conflictos` | `compromiso_id` | `compromiso_conflictos_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_conflictos` | `corte_id` | `compromiso_conflictos_corte_id_fkey` | `core.compromiso_actualizaciones` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_conflictos` | `creado_por` | `compromiso_conflictos_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_conflictos` | `nivel_clasificacion` | `compromiso_conflictos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_conflictos` | `resuelto_por` | `compromiso_conflictos_resuelto_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_demandas` | `compromiso_id` | `compromiso_demandas_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_demandas` | `demanda_id` | `compromiso_demandas_demanda_id_fkey` | `core.demandas` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_devoluciones` | `actor_id` | `compromiso_devoluciones_actor_id_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | SET NULL |
| `compromiso_devoluciones` | `compromiso_id` | `compromiso_devoluciones_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_devoluciones` | `corte_id` | `compromiso_devoluciones_corte_id_fkey` | `core.compromiso_actualizaciones` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_devoluciones` | `creado_por` | `compromiso_devoluciones_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_devoluciones` | `nivel_clasificacion` | `compromiso_devoluciones_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_distritos` | `compromiso_id` | `compromiso_distritos_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_distritos` | `distrito_id` | `compromiso_distritos_distrito_id_fkey` | `core.distritos` | `id` | NO | NO ACTION | NO ACTION |
| `compromiso_escalamientos` | `compromiso_id` | `compromiso_escalamientos_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_escalamientos` | `escalado_por` | `compromiso_escalamientos_escalado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_escalamientos` | `nivel_clasificacion` | `compromiso_escalamientos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_evento` | `compromiso_id` | `compromiso_evento_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_evento` | `usuario_id` | `fk_compromiso_evento_usuario_id` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `compromiso_formularios` | `area_id` | `compromiso_formularios_area_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_formularios` | `creado_por` | `compromiso_formularios_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_formularios` | `mesa_id` | `compromiso_formularios_mesa_id_fkey` | `core.mesas_dialogo` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_formularios` | `nivel_clasificacion` | `compromiso_formularios_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_ia_extracciones` | `aprobado_por` | `compromiso_ia_extracciones_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_ia_extracciones` | `creado_por` | `compromiso_ia_extracciones_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_ia_extracciones` | `nivel_clasificacion` | `compromiso_ia_extracciones_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_ia_propuestas` | `aprobado_por` | `compromiso_ia_propuestas_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_ia_propuestas` | `compromiso_id` | `compromiso_ia_propuestas_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_ia_propuestas` | `conflicto_id` | `compromiso_ia_propuestas_conflicto_id_fkey` | `core.compromiso_conflictos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_ia_propuestas` | `creado_por` | `compromiso_ia_propuestas_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_ia_propuestas` | `hito_id` | `compromiso_ia_propuestas_hito_id_fkey` | `core.hitos_compromiso` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_ia_propuestas` | `nivel_clasificacion` | `compromiso_ia_propuestas_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_percepciones` | `actor_id` | `compromiso_percepciones_actor_id_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | SET NULL |
| `compromiso_percepciones` | `compromiso_id` | `compromiso_percepciones_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_percepciones` | `nivel_clasificacion` | `compromiso_percepciones_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_percepciones` | `registrado_por` | `compromiso_percepciones_registrado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_pip` | `compromiso_id` | `compromiso_pip_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_pip` | `etapa_id` | `compromiso_pip_etapa_id_fkey` | `core.cat_pip_etapas` | `id` | YES | NO ACTION | NO ACTION |
| `compromiso_propuestas` | `area_id` | `compromiso_propuestas_area_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_propuestas` | `compromiso_id` | `compromiso_propuestas_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_propuestas` | `conflicto_id` | `compromiso_propuestas_conflicto_id_fkey` | `core.compromiso_conflictos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_propuestas` | `corte_id` | `compromiso_propuestas_corte_id_fkey` | `core.compromiso_actualizaciones` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_propuestas` | `formulario_id` | `compromiso_propuestas_formulario_id_fkey` | `core.compromiso_formularios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_propuestas` | `nivel_clasificacion` | `compromiso_propuestas_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_propuestas` | `resuelto_por` | `compromiso_propuestas_resuelto_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sensemaking` | `acuse_por` | `compromiso_sensemaking_acuse_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sensemaking` | `area_id` | `compromiso_sensemaking_area_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sensemaking` | `compromiso_id` | `compromiso_sensemaking_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_sensemaking` | `conflicto_id` | `compromiso_sensemaking_conflicto_id_fkey` | `core.compromiso_conflictos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sensemaking` | `creado_por` | `compromiso_sensemaking_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sensemaking` | `nivel_clasificacion` | `compromiso_sensemaking_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_sesion_acuerdos` | `conflicto_id` | `compromiso_sesion_acuerdos_conflicto_id_fkey` | `core.compromiso_conflictos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesion_acuerdos` | `nivel_clasificacion` | `compromiso_sesion_acuerdos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_sesion_acuerdos` | `registrado_por` | `compromiso_sesion_acuerdos_registrado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesion_acuerdos` | `sesion_id` | `compromiso_sesion_acuerdos_sesion_id_fkey` | `core.compromiso_sesiones_mediacion` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_sesion_consentimientos` | `area_id` | `compromiso_sesion_consentimientos_area_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesion_consentimientos` | `confirmado_por` | `compromiso_sesion_consentimientos_confirmado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesion_consentimientos` | `nivel_clasificacion` | `compromiso_sesion_consentimientos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_sesion_consentimientos` | `sesion_id` | `compromiso_sesion_consentimientos_sesion_id_fkey` | `core.compromiso_sesiones_mediacion` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_sesion_posiciones` | `area_id` | `compromiso_sesion_posiciones_area_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesion_posiciones` | `nivel_clasificacion` | `compromiso_sesion_posiciones_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_sesion_posiciones` | `registrado_por` | `compromiso_sesion_posiciones_registrado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesion_posiciones` | `sesion_id` | `compromiso_sesion_posiciones_sesion_id_fkey` | `core.compromiso_sesiones_mediacion` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_sesiones_mediacion` | `compromiso_id` | `compromiso_sesiones_mediacion_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_sesiones_mediacion` | `conflicto_id` | `compromiso_sesiones_mediacion_conflicto_id_fkey` | `core.compromiso_conflictos` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesiones_mediacion` | `convocada_por` | `compromiso_sesiones_mediacion_convocada_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_sesiones_mediacion` | `nivel_clasificacion` | `compromiso_sesiones_mediacion_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_vinculos` | `anulado_por` | `compromiso_vinculos_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_vinculos` | `creado_por` | `compromiso_vinculos_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromiso_vinculos` | `destino_id` | `compromiso_vinculos_destino_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromiso_vinculos` | `nivel_clasificacion` | `compromiso_vinculos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromiso_vinculos` | `origen_id` | `compromiso_vinculos_origen_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `compromisos` | `alcance_id` | `compromisos_alcance_id_fkey` | `core.cat_alcances_geograficos` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `anulacion_id` | `fk_compromisos_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `anulado_por` | `compromisos_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `compromisos` | `caso_id` | `compromisos_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | CASCADE |
| `compromisos` | `created_by` | `compromisos_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `demanda_id` | `compromisos_demanda_id_fkey` | `core.demandas` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `documento_fuente_id` | `compromisos_documento_fuente_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | SET NULL |
| `compromisos` | `documento_origen_id` | `compromisos_documento_origen_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `estado_id` | `compromisos_estado_id_fkey` | `core.cat_estados_compromiso` | `id` | NO | NO ACTION | NO ACTION |
| `compromisos` | `estado_seguimiento_id` | `compromisos_estado_seguimiento_id_fkey` | `core.cat_estados_seguimiento` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `ia_extraccion_id` | `compromisos_ia_extraccion_id_fkey` | `core.compromiso_ia_extracciones` | `id` | YES | NO ACTION | SET NULL |
| `compromisos` | `mesa_id` | `compromisos_mesa_id_fkey` | `core.mesas_dialogo` | `id` | YES | NO ACTION | SET NULL |
| `compromisos` | `nivel_clasificacion` | `compromisos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `compromisos` | `punto_focal_usuario_id` | `compromisos_punto_focal_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `redefinido_de_id` | `compromisos_redefinido_de_id_fkey` | `core.compromisos` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `reunion_id` | `compromisos_reunion_id_fkey` | `core.reuniones_dialogo` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `tematica_id` | `compromisos_tematica_id_fkey` | `core.cat_tematicas` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `unidad_responsable_id` | `compromisos_unidad_responsable_id_fkey` | `core.cat_unidades_organicas` | `id` | NO | NO ACTION | NO ACTION |
| `compromisos` | `updated_by` | `compromisos_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `compromisos` | `validacion_usuario_id` | `compromisos_validacion_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `configuracion` | `updated_by` | `fk_configuracion_updated_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `consulta_reniec` | `actor_uid` | `consulta_reniec_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `consulta_reniec` | `caso_id` | `consulta_reniec_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `consulta_reniec` | `consultado_por_usuario_id` | `consulta_reniec_consultado_por_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `consulta_reniec` | `integracion_id` | `consulta_reniec_integracion_id_fkey` | `core.integraciones` | `id` | YES | NO ACTION | NO ACTION |
| `consulta_reniec` | `nivel_clasificacion` | `consulta_reniec_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `cronologia_vinculos` | `alerta_id` | `cronologia_vinculos_alerta_id_fkey` | `core.alertas_tempranas` | `id` | YES | NO ACTION | CASCADE |
| `cronologia_vinculos` | `cronologia_id` | `cronologia_vinculos_cronologia_id_fkey` | `core.caso_cronologia` | `id` | NO | NO ACTION | CASCADE |
| `cronologia_vinculos` | `documento_id` | `cronologia_vinculos_documento_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | NO ACTION |
| `demandas` | `alerta_id` | `demandas_alerta_id_fkey` | `core.alertas_tempranas` | `id` | YES | NO ACTION | SET NULL |
| `demandas` | `anulacion_id` | `fk_demandas_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `demandas` | `anulado_por` | `demandas_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `demandas` | `caso_id` | `demandas_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | CASCADE |
| `demandas` | `created_by` | `demandas_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `demandas` | `documento_origen_id` | `demandas_documento_origen_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | NO ACTION |
| `demandas` | `nivel_clasificacion` | `demandas_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `demandas` | `tematica_id` | `demandas_tematica_id_fkey` | `core.cat_tematicas` | `id` | YES | NO ACTION | NO ACTION |
| `demandas` | `updated_by` | `demandas_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `demandas_actores` | `actor_id` | `demandas_actores_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `demandas_actores` | `demanda_id` | `demandas_actores_demanda_id_fkey` | `core.demandas` | `id` | NO | NO ACTION | CASCADE |
| `demandas_evidencias` | `demanda_id` | `demandas_evidencias_demanda_id_fkey` | `core.demandas` | `id` | NO | NO ACTION | CASCADE |
| `derivaciones_alerta` | `alerta_id` | `derivaciones_alerta_alerta_id_fkey` | `core.alertas_tempranas` | `id` | NO | NO ACTION | CASCADE |
| `derivaciones_alerta` | `area_destino_id` | `derivaciones_alerta_area_destino_id_fkey` | `core.cat_unidades_organicas` | `id` | NO | NO ACTION | NO ACTION |
| `distritos` | `provincia_id` | `distritos_provincia_id_fkey` | `core.provincias` | `id` | NO | NO ACTION | NO ACTION |
| `documento_actores` | `actor_uid` | `documento_actores_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `documento_actores` | `documento_id` | `documento_actores_documento_id_fkey` | `core.documentos` | `id` | NO | NO ACTION | CASCADE |
| `documento_extraccion` | `created_by` | `fk_documento_extraccion_created_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `documento_extraccion` | `documento_id` | `documento_extraccion_documento_id_fkey` | `core.documentos` | `id` | NO | NO ACTION | CASCADE |
| `documento_version` | `creado_por` | `fk_documento_version_creado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `documento_version` | `documento_id` | `documento_version_documento_id_fkey` | `core.documentos` | `id` | NO | NO ACTION | CASCADE |
| `documentos` | `anulacion_id` | `fk_documentos_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `documentos` | `anulado_por` | `documentos_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `documentos` | `autor_usuario_id` | `documentos_autor_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `documentos` | `caso_id` | `documentos_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | SET NULL |
| `documentos` | `created_by` | `documentos_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `documentos` | `distrito_id` | `documentos_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `documentos` | `nivel_clasificacion` | `documentos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `documentos` | `responsable_usuario_id` | `documentos_responsable_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `documentos` | `reunion_id` | `documentos_reunion_id_fkey` | `core.reuniones_dialogo` | `id` | YES | NO ACTION | NO ACTION |
| `documentos` | `tipo_id` | `documentos_tipo_id_fkey` | `core.cat_tipos_documento` | `id` | NO | NO ACTION | NO ACTION |
| `documentos` | `updated_by` | `documentos_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `envios_comunicacion` | `remitente_usuario_id` | `envios_comunicacion_remitente_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `evento_asistencia` | `actor_uid` | `evento_asistencia_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `evento_asistencia` | `evento_canonico_id` | `evento_asistencia_evento_canonico_id_fkey` | `core.evento` | `evento_canonico_id` | NO | NO ACTION | CASCADE |
| `feature_flags` | `activado_por` | `feature_flags_activado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `feature_flags` | `actualizado_por` | `feature_flags_actualizado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `fuentes_evidencia` | `cronologia_id` | `fuentes_evidencia_cronologia_id_fkey` | `core.caso_cronologia` | `id` | NO | NO ACTION | CASCADE |
| `hitos_compromiso` | `actualizado_por` | `hitos_compromiso_actualizado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `hitos_compromiso` | `anulacion_id` | `fk_hitos_compromiso_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `hitos_compromiso` | `anulado_por` | `hitos_compromiso_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `hitos_compromiso` | `compromiso_id` | `hitos_compromiso_compromiso_id_fkey` | `core.compromisos` | `id` | NO | NO ACTION | CASCADE |
| `hitos_compromiso` | `created_by` | `hitos_compromiso_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `hitos_compromiso` | `documento_fuente_id` | `hitos_compromiso_documento_fuente_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | SET NULL |
| `hitos_compromiso` | `estado_id` | `hitos_compromiso_estado_id_fkey` | `core.cat_estados_hito` | `id` | NO | NO ACTION | NO ACTION |
| `hitos_compromiso` | `nivel_clasificacion` | `hitos_compromiso_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `hitos_compromiso` | `responsable_usuario_id` | `hitos_compromiso_responsable_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `hitos_compromiso` | `unidad_responsable_id` | `hitos_compromiso_unidad_responsable_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | NO ACTION |
| `hitos_compromiso` | `updated_by` | `hitos_compromiso_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `hitos_compromiso_estado_historico` | `documento_fuente_id` | `hitos_compromiso_estado_historico_documento_fuente_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | SET NULL |
| `hitos_compromiso_estado_historico` | `estado_id` | `hitos_compromiso_estado_historico_estado_id_fkey` | `core.cat_estados_hito` | `id` | NO | NO ACTION | NO ACTION |
| `hitos_compromiso_estado_historico` | `hito_id` | `hitos_compromiso_estado_historico_hito_id_fkey` | `core.hitos_compromiso` | `id` | NO | NO ACTION | CASCADE |
| `hitos_compromiso_estado_historico` | `registrado_por` | `hitos_compromiso_estado_historico_registrado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `institucion` | `entidad_id` | `institucion_entidad_id_fkey` | `core.entidades` | `id` | YES | NO ACTION | SET NULL |
| `institucion` | `padre_id` | `institucion_padre_id_fkey` | `core.institucion` | `id` | YES | NO ACTION | SET NULL |
| `institucion` | `unidad_organica_id` | `institucion_unidad_organica_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | SET NULL |
| `integraciones` | `tipo_fuente_id` | `integraciones_tipo_fuente_id_fkey` | `core.cat_tipos_fuente_integracion` | `id` | YES | NO ACTION | NO ACTION |
| `local_responsables` | `local_id` | `local_responsables_local_id_fkey` | `core.locales` | `id` | NO | NO ACTION | CASCADE |
| `locales` | `distrito_id` | `locales_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `log_accesos` | `nivel_clasificacion` | `log_accesos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `log_accesos` | `usuario_id` | `log_accesos_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `mapa_matriz_excel` | `caso_id` | `mapa_matriz_excel_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `medios` | `anulacion_id` | `fk_medios_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `medios` | `anulado_por` | `medios_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `medios` | `created_by` | `medios_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `medios` | `nivel_clasificacion` | `medios_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `medios` | `updated_by` | `medios_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `mesa_ficha` | `caso_id` | `mesa_ficha_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `mesa_ficha` | `created_by` | `mesa_ficha_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `mesa_ficha` | `mesa_id` | `mesa_ficha_mesa_id_fkey` | `core.mesas_dialogo` | `id` | NO | NO ACTION | CASCADE |
| `mesa_ficha` | `nivel_clasificacion` | `mesa_ficha_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `mesa_ficha` | `sectorista_usuario_id` | `mesa_ficha_sectorista_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `mesa_ficha` | `tipo_espacio_id` | `mesa_ficha_tipo_espacio_id_fkey` | `core.cat_tipos_espacio_dialogo` | `id` | YES | NO ACTION | NO ACTION |
| `mesa_ficha` | `updated_by` | `mesa_ficha_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `mesa_miembros` | `actor_uid` | `mesa_miembros_actor_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `mesa_miembros` | `mesa_id` | `mesa_miembros_mesa_id_fkey` | `core.mesas_dialogo` | `id` | NO | NO ACTION | CASCADE |
| `mesas_dialogo` | `alcance_id` | `mesas_dialogo_alcance_id_fkey` | `core.cat_alcances_geograficos` | `id` | YES | NO ACTION | NO ACTION |
| `mesas_dialogo` | `caso_conflicto_id` | `mesas_dialogo_caso_conflicto_id_fkey` | `core.casos` | `id` | YES | NO ACTION | SET NULL |
| `mesas_dialogo` | `caso_id` | `mesas_dialogo_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | SET NULL |
| `mesas_dialogo` | `distrito_id` | `mesas_dialogo_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `mesas_dialogo` | `documento_respaldo_id` | `mesas_dialogo_documento_respaldo_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | SET NULL |
| `mesas_dialogo` | `nivel_clasificacion` | `mesas_dialogo_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `mesas_dialogo` | `provincia_id` | `mesas_dialogo_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `mesas_dialogo` | `region_id` | `mesas_dialogo_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `mesas_dialogo` | `sectorista_usuario_id` | `mesas_dialogo_sectorista_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `mesas_dialogo` | `tipo_documento_id` | `mesas_dialogo_tipo_documento_id_fkey` | `core.cat_tipos_documento` | `id` | YES | NO ACTION | NO ACTION |
| `mesas_dialogo` | `tipo_espacio_id` | `mesas_dialogo_tipo_espacio_id_fkey` | `core.cat_tipos_espacio_dialogo` | `id` | YES | NO ACTION | NO ACTION |
| `migracion_conflicto` | `resuelto_por` | `migracion_conflicto_resuelto_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `normativas` | `anulacion_id` | `fk_normativas_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `normativas` | `anulado_por` | `normativas_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `normativas` | `created_by` | `normativas_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `normativas` | `nivel_clasificacion` | `normativas_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `normativas` | `updated_by` | `normativas_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `notificaciones` | `usuario_id` | `notificaciones_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `organizaciones` | `actor_uid` | `organizaciones_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `organizaciones` | `region_id` | `organizaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `organizaciones` | `representante_uid` | `organizaciones_representante_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `organizaciones` | `tipo_organizacion_id` | `organizaciones_tipo_organizacion_id_fkey` | `core.cat_tipos_organizacion` | `id` | YES | NO ACTION | NO ACTION |
| `otros_documentos` | `anulacion_id` | `fk_otros_documentos_anulacion_id` | `core.anulaciones` | `id` | YES | NO ACTION | NO ACTION |
| `otros_documentos` | `anulado_por` | `otros_documentos_anulado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `otros_documentos` | `created_by` | `otros_documentos_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `otros_documentos` | `nivel_clasificacion` | `otros_documentos_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `otros_documentos` | `updated_by` | `otros_documentos_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `outbox_integracion` | `aprobado_por` | `outbox_integracion_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `outbox_integracion` | `estado_id` | `outbox_integracion_estado_id_fkey` | `core.cat_estados_integracion` | `id` | NO | NO ACTION | NO ACTION |
| `outbox_integracion` | `integracion_id` | `outbox_integracion_integracion_id_fkey` | `core.integraciones` | `id` | NO | NO ACTION | NO ACTION |
| `output_contracts` | `caso_id` | `output_contracts_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `output_contracts` | `chat_commit_id` | `output_contracts_chat_commit_id_fkey` | `chat.commit` | `id` | YES | NO ACTION | NO ACTION |
| `output_contracts` | `nivel_clasificacion` | `output_contracts_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `output_contracts` | `policy_snapshot_id` | `output_contracts_policy_snapshot_id_fkey` | `policy.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `output_contracts` | `snapshot_id` | `output_contracts_snapshot_id_fkey` | `ctx.snapshot` | `id` | YES | NO ACTION | NO ACTION |
| `output_contracts` | `usuario_id` | `output_contracts_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `permiso_aprobacion` | `otorgado_por` | `permiso_aprobacion_otorgado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `permiso_aprobacion` | `usuario_id` | `permiso_aprobacion_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `plan_acciones` | `plan_id` | `plan_acciones_plan_id_fkey` | `core.planes_accion` | `documento_id` | NO | NO ACTION | CASCADE |
| `plan_acciones` | `responsable_uid` | `plan_acciones_responsable_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `planes_accion` | `documento_id` | `planes_accion_documento_id_fkey` | `core.documentos` | `id` | NO | NO ACTION | CASCADE |
| `privilegio_usuario` | `otorgado_por_usuario_id` | `privilegio_usuario_otorgado_por_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `privilegio_usuario` | `privilegio_id` | `privilegio_usuario_privilegio_id_fkey` | `core.cat_privilegio` | `id` | NO | NO ACTION | NO ACTION |
| `privilegio_usuario` | `usuario_id` | `privilegio_usuario_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `proceso_instancia` | `alerta_id` | `proceso_instancia_alerta_id_fkey` | `core.alertas_tempranas` | `id` | YES | NO ACTION | CASCADE |
| `proceso_instancia` | `caso_id` | `proceso_instancia_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | CASCADE |
| `proceso_instancia` | `created_by` | `proceso_instancia_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `proceso_instancia` | `estado_id` | `proceso_instancia_estado_id_fkey` | `core.flujo_estado` | `id` | YES | NO ACTION | NO ACTION |
| `proceso_instancia` | `flujo_definicion_id` | `proceso_instancia_flujo_definicion_id_fkey` | `core.flujo_definicion` | `id` | YES | NO ACTION | NO ACTION |
| `proceso_instancia` | `nivel_clasificacion` | `proceso_instancia_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `proceso_instancia` | `updated_by` | `proceso_instancia_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `proceso_instancia` | `usuario_id` | `proceso_instancia_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `provincias` | `region_id` | `provincias_region_id_fkey` | `core.regiones` | `id` | NO | NO ACTION | NO ACTION |
| `query_cache` | `clasificacion_max` | `query_cache_clasificacion_max_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `regiones` | `alcance_id` | `regiones_alcance_id_fkey` | `core.cat_alcances_geograficos` | `id` | YES | NO ACTION | NO ACTION |
| `reunion_participantes` | `actor_uid` | `reunion_participantes_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `reunion_participantes` | `institucion_uid` | `reunion_participantes_institucion_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `reunion_participantes` | `reunion_id` | `reunion_participantes_reunion_id_fkey` | `core.reuniones_dialogo` | `id` | NO | NO ACTION | CASCADE |
| `reuniones_dialogo` | `archivado_por` | `fk_reuniones_dialogo_archivado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `reuniones_dialogo` | `caso_id` | `reuniones_dialogo_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `reuniones_dialogo` | `convocante_unidad_id` | `reuniones_dialogo_convocante_unidad_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | NO ACTION |
| `reuniones_dialogo` | `created_by` | `reuniones_dialogo_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `reuniones_dialogo` | `nivel_clasificacion` | `reuniones_dialogo_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `reuniones_dialogo` | `responsable_usuario_id` | `reuniones_dialogo_responsable_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `reuniones_dialogo` | `tipo_id` | `reuniones_dialogo_tipo_id_fkey` | `core.cat_tipos_reunion` | `id` | YES | NO ACTION | NO ACTION |
| `reuniones_dialogo` | `updated_by` | `reuniones_dialogo_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `riesgo_social_ordinal` | `lugar_id` | `riesgo_social_ordinal_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | NO ACTION |
| `riesgo_social_ordinal` | `nivel_clasificacion` | `riesgo_social_ordinal_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `roles` | `max_clasificacion` | `roles_max_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `sugerencia` | `anulado_por` | `fk_sugerencia_anulado_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `sugerencia` | `caso_id` | `sugerencia_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `sugerencia` | `created_by` | `fk_sugerencia_created_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `sugerencia` | `decidido_por` | `fk_sugerencia_decidido_por` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `sugerencia` | `distrito_id` | `sugerencia_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `sugerencia` | `estado_id` | `sugerencia_estado_id_fkey` | `core.cat_estados_sugerencia` | `id` | NO | NO ACTION | NO ACTION |
| `sugerencia` | `nivel_clasificacion` | `sugerencia_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `sugerencia` | `prioridad_id` | `sugerencia_prioridad_id_fkey` | `core.cat_prioridades_atencion` | `id` | NO | NO ACTION | NO ACTION |
| `sugerencia` | `provincia_id` | `sugerencia_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `sugerencia` | `region_id` | `sugerencia_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `sugerencia` | `responsable_usuario_id` | `fk_sugerencia_responsable_usuario_id` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `sugerencia` | `tipo_id` | `sugerencia_tipo_id_fkey` | `core.cat_tipos_sugerencia` | `id` | NO | NO ACTION | NO ACTION |
| `sugerencia` | `unidad_responsable_id` | `sugerencia_unidad_responsable_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | NO ACTION |
| `sugerencia` | `updated_by` | `fk_sugerencia_updated_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `suscripcion_notificacion` | `unidad_id` | `suscripcion_notificacion_unidad_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | NO ACTION |
| `tablero_tarjeta` | `created_by` | `fk_tablero_tarjeta_created_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `tablero_tarjeta` | `responsable_usuario_id` | `fk_tablero_tarjeta_responsable_usuario_id` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `tablero_tarjeta` | `updated_by` | `fk_tablero_tarjeta_updated_by` | `core.usuarios` | `id` | YES | NO ACTION | SET NULL |
| `tablero_tarjeta_evento` | `tarjeta_id` | `tablero_tarjeta_evento_tarjeta_id_fkey` | `core.tablero_tarjeta` | `id` | NO | NO ACTION | CASCADE |
| `tablero_tarjeta_evento` | `usuario_id` | `fk_tablero_tarjeta_evento_usuario_id` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `usuario_preferencia` | `usuario_id` | `usuario_preferencia_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | CASCADE |
| `usuario_roles` | `rol_id` | `usuario_roles_rol_id_fkey` | `core.roles` | `id` | NO | NO ACTION | NO ACTION |
| `usuario_roles` | `usuario_id` | `usuario_roles_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `usuario_territorio` | `region_id` | `usuario_territorio_region_id_fkey` | `core.regiones` | `id` | NO | NO ACTION | NO ACTION |
| `usuario_territorio` | `usuario_id` | `usuario_territorio_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | CASCADE |
| `usuarios` | `unidad_id` | `usuarios_unidad_id_fkey` | `core.cat_unidades_organicas` | `id` | YES | NO ACTION | NO ACTION |

### A.ctx (67 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `captura` | `corpus_id` | `captura_corpus_id_fkey` | `kag.cat_corpus` | `id` | YES | NO ACTION | NO ACTION |
| `captura` | `nivel_clasificacion` | `captura_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `captura` | `trabajo_id` | `captura_trabajo_id_fkey` | `ctx.trabajo_recoleccion` | `id` | NO | NO ACTION | NO ACTION |
| `cat_variables` | `dominio_id` | `cat_variables_dominio_id_fkey` | `ctx.cat_dominios` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2026` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2026` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2026` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2026` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2026` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2026` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2026` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2026` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2027` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2027` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2027` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2027` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2027` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2027` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2027` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2027` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2028` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2028` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2028` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2028` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2028` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2028` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2028` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2028` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2029` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2029` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2029` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2029` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2029` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2029` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2029` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2029` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2030` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2030` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2030` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2030` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2030` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2030` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_2030` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_2030` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_default` | `distrito_id` | `observaciones_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_default` | `especie_id` | `observaciones_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_default` | `fuente_id` | `observaciones_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_default` | `lugar_id` | `observaciones_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_default` | `provincia_id` | `observaciones_provincia_id_fkey` | `core.provincias` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_default` | `region_id` | `observaciones_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `observaciones_default` | `variable_id` | `observaciones_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |
| `observaciones_default` | `zona_maritima_id` | `observaciones_zona_maritima_id_fkey` | `ctx.zonas_maritimas` | `id` | YES | NO ACTION | NO ACTION |
| `snapshot` | `caso_id` | `snapshot_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `snapshot` | `creado_por` | `snapshot_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `trabajo_recoleccion` | `herramienta_id` | `trabajo_recoleccion_herramienta_id_fkey` | `ctx.herramienta` | `id` | NO | NO ACTION | NO ACTION |
| `trabajo_recoleccion` | `indicador_id` | `trabajo_recoleccion_indicador_id_fkey` | `ind.indicador` | `id` | YES | NO ACTION | NO ACTION |
| `trabajo_recoleccion` | `variable_id` | `trabajo_recoleccion_variable_id_fkey` | `ctx.cat_variables` | `id` | YES | NO ACTION | NO ACTION |
| `variable_fuentes` | `fuente_id` | `variable_fuentes_fuente_id_fkey` | `ctx.cat_fuentes` | `id` | NO | NO ACTION | NO ACTION |
| `variable_fuentes` | `variable_id` | `variable_fuentes_variable_id_fkey` | `ctx.cat_variables` | `id` | NO | NO ACTION | NO ACTION |

### A.domain (16 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `artefacto` | `caso_id` | `artefacto_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `artefacto` | `created_by` | `artefacto_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `artefacto` | `estado_id` | `artefacto_estado_id_fkey` | `domain.cat_estados_artefacto` | `id` | NO | NO ACTION | NO ACTION |
| `artefacto` | `nivel_clasificacion` | `artefacto_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `artefacto` | `sujeto_actor_uid` | `artefacto_sujeto_actor_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `artefacto` | `sujeto_documento_id` | `artefacto_sujeto_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `artefacto` | `sujeto_especie_id` | `artefacto_sujeto_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |
| `artefacto` | `sujeto_lugar_id` | `artefacto_sujeto_lugar_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `artefacto` | `supersedes_id` | `artefacto_supersedes_id_fkey` | `domain.artefacto` | `id` | YES | NO ACTION | NO ACTION |
| `artefacto` | `tipo_id` | `artefacto_tipo_id_fkey` | `domain.tipo_artefacto` | `id` | NO | NO ACTION | NO ACTION |
| `artefacto` | `updated_by` | `artefacto_updated_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `regla_negocio` | `estado_desde_id` | `regla_negocio_estado_desde_id_fkey` | `domain.cat_estados_artefacto` | `id` | YES | NO ACTION | NO ACTION |
| `regla_negocio` | `estado_hasta_id` | `regla_negocio_estado_hasta_id_fkey` | `domain.cat_estados_artefacto` | `id` | YES | NO ACTION | NO ACTION |
| `regla_negocio` | `nivel_clasificacion` | `regla_negocio_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `regla_negocio` | `tipo_artefacto_id` | `regla_negocio_tipo_artefacto_id_fkey` | `domain.tipo_artefacto` | `id` | NO | NO ACTION | NO ACTION |
| `tipo_artefacto` | `model_card_id` | `tipo_artefacto_model_card_id_fkey` | `model.model_card` | `id` | YES | NO ACTION | NO ACTION |

### A.economic (3 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `anexo_metodologico` | `approved_by` | `anexo_metodologico_approved_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `counterfactual_analysis` | `caso_resuelto_id` | `counterfactual_analysis_caso_resuelto_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `impact_scenarios` | `caso_id` | `impact_scenarios_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |

### A.forecast (2 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `model_drift_log` | `model_id` | `model_drift_log_model_id_fkey` | `forecast.model_registry` | `id` | NO | NO ACTION | NO ACTION |
| `predictions` | `model_id` | `predictions_model_id_fkey` | `forecast.model_registry` | `id` | NO | NO ACTION | NO ACTION |

### A.impact (7 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `analisis_recurrencia` | `caso_recurrente_id` | `analisis_recurrencia_caso_recurrente_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `analisis_recurrencia` | `caso_resuelto_id` | `analisis_recurrencia_caso_resuelto_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `encuestas_post_resolucion` | `actor_id` | `encuestas_post_resolucion_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `encuestas_post_resolucion` | `caso_id` | `encuestas_post_resolucion_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `indicadores_bienestar` | `actor_id` | `indicadores_bienestar_actor_id_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `indicadores_bienestar` | `caso_id` | `indicadores_bienestar_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `lecciones_aprendidas_automaticas` | `caso_id` | `lecciones_aprendidas_automaticas_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |

### A.ind (21 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `brecha` | `decidido_por` | `brecha_decidido_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `brecha` | `indicador_id` | `brecha_indicador_id_fkey` | `ind.indicador` | `id` | NO | NO ACTION | NO ACTION |
| `plantilla` | `tipo_documento_id` | `plantilla_tipo_documento_id_fkey` | `core.cat_tipos_documento` | `id` | YES | NO ACTION | NO ACTION |
| `plantilla_slot` | `indicador_id` | `plantilla_slot_indicador_id_fkey` | `ind.indicador` | `id` | NO | NO ACTION | NO ACTION |
| `plantilla_slot` | `plantilla_id` | `plantilla_slot_plantilla_id_fkey` | `ind.plantilla` | `id` | NO | NO ACTION | CASCADE |
| `proxy_justificacion` | `fuente_validez_id` | `proxy_justificacion_fuente_validez_id_fkey` | `kag.documento_fuente` | `id` | NO | NO ACTION | NO ACTION |
| `proxy_justificacion` | `variante_id` | `proxy_justificacion_variante_id_fkey` | `ind.variante` | `id` | NO | NO ACTION | CASCADE |
| `relacion_dependencia` | `depende_de_indicador_id` | `relacion_dependencia_depende_de_indicador_id_fkey` | `ind.indicador` | `id` | YES | NO ACTION | NO ACTION |
| `relacion_dependencia` | `depende_de_variable_id` | `relacion_dependencia_depende_de_variable_id_fkey` | `ctx.cat_variables` | `id` | YES | NO ACTION | NO ACTION |
| `relacion_dependencia` | `indicador_id` | `relacion_dependencia_indicador_id_fkey` | `ind.indicador` | `id` | NO | NO ACTION | NO ACTION |
| `resultado` | `distrito_id` | `resultado_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `resultado` | `variante_id` | `resultado_variante_id_fkey` | `ind.variante` | `id` | NO | NO ACTION | NO ACTION |
| `seleccion` | `caso_id` | `seleccion_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `seleccion` | `distrito_id` | `seleccion_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `seleccion` | `seleccionada_por` | `seleccion_seleccionada_por_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `seleccion` | `slot_id` | `seleccion_slot_id_fkey` | `ind.plantilla_slot` | `id` | NO | NO ACTION | NO ACTION |
| `seleccion` | `supersedes_id` | `seleccion_supersedes_id_fkey` | `ind.seleccion` | `id` | YES | NO ACTION | NO ACTION |
| `seleccion` | `variante_id` | `seleccion_variante_id_fkey` | `ind.variante` | `id` | NO | NO ACTION | NO ACTION |
| `variante` | `created_by` | `variante_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `variante` | `indicador_id` | `variante_indicador_id_fkey` | `ind.indicador` | `id` | NO | NO ACTION | NO ACTION |
| `variante` | `variable_id` | `variante_variable_id_fkey` | `ctx.cat_variables` | `id` | YES | NO ACTION | NO ACTION |

### A.kag (61 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `actor_name_history` | `actor_uid` | `actor_name_history_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `actor_profile` | `actor_uid` | `actor_profile_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `actor_profile_attribute` | `actor_uid` | `actor_profile_attribute_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | CASCADE |
| `actor_profile_attribute` | `nivel_clasificacion` | `actor_profile_attribute_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `actor_profile_attribute` | `supersedes_id` | `actor_profile_attribute_supersedes_id_fkey` | `kag.actor_profile_attribute` | `id` | YES | NO ACTION | NO ACTION |
| `anomalia_contextual` | `caso_id` | `anomalia_contextual_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `arista_evidencia` | `arista_id` | `arista_evidencia_arista_id_fkey` | `kag.aristas` | `id` | NO | NO ACTION | CASCADE |
| `arista_evidencia` | `fragmento_id` | `arista_evidencia_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | NO | NO ACTION | NO ACTION |
| `aristas` | `caso_id` | `aristas_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | CASCADE |
| `aristas` | `destino_id` | `aristas_destino_id_fkey` | `kag.nodos` | `id` | NO | NO ACTION | NO ACTION |
| `aristas` | `nivel_clasificacion` | `aristas_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `aristas` | `origen_id` | `aristas_origen_id_fkey` | `kag.nodos` | `id` | NO | NO ACTION | NO ACTION |
| `aristas` | `split_from_id` | `aristas_split_from_id_fkey` | `kag.aristas` | `id` | YES | NO ACTION | NO ACTION |
| `aristas` | `supersedes_id` | `aristas_supersedes_id_fkey` | `kag.aristas` | `id` | YES | NO ACTION | NO ACTION |
| `aristas` | `tipo_id` | `aristas_tipo_id_fkey` | `kag.cat_tipos_arista` | `id` | NO | NO ACTION | NO ACTION |
| `atributo_evidencia` | `atributo_id` | `atributo_evidencia_atributo_id_fkey` | `kag.actor_profile_attribute` | `id` | NO | NO ACTION | CASCADE |
| `atributo_evidencia` | `fragmento_id` | `atributo_evidencia_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | NO | NO ACTION | NO ACTION |
| `cat_tipos_arista` | `clase` | `cat_tipos_arista_clase_fk` | `kag.cat_clases_arista` | `codigo` | NO | NO ACTION | NO ACTION |
| `comunidad` | `corrida_id` | `comunidad_corrida_id_fkey` | `kag.comunidad_corrida` | `id` | NO | NO ACTION | CASCADE |
| `comunidad` | `nivel_clasificacion` | `comunidad_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `comunidad` | `padre_id` | `comunidad_padre_id_fkey` | `kag.comunidad` | `id` | YES | NO ACTION | NO ACTION |
| `comunidad_corrida` | `nivel_clasificacion` | `comunidad_corrida_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `comunidad_miembro` | `comunidad_id` | `comunidad_miembro_comunidad_id_fkey` | `kag.comunidad` | `id` | NO | NO ACTION | CASCADE |
| `comunidad_miembro` | `nivel_clasificacion` | `comunidad_miembro_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `comunidad_miembro` | `nodo_id` | `comunidad_miembro_nodo_id_fkey` | `kag.nodos` | `id` | NO | NO ACTION | NO ACTION |
| `comunidad_resumen` | `comunidad_id` | `comunidad_resumen_comunidad_id_fkey` | `kag.comunidad` | `id` | NO | NO ACTION | CASCADE |
| `comunidad_resumen` | `nivel_clasificacion` | `comunidad_resumen_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `contraste` | `calificado_por` | `contraste_calificado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `contraste` | `caso_id` | `contraste_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `contraste` | `fragmento_a_id` | `contraste_fragmento_a_id_fkey` | `kag.documento_fragmento` | `id` | YES | NO ACTION | NO ACTION |
| `contraste` | `fragmento_b_id` | `contraste_fragmento_b_id_fkey` | `kag.documento_fragmento` | `id` | YES | NO ACTION | NO ACTION |
| `contraste` | `nivel_clasificacion` | `contraste_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `contraste` | `supersedes_id` | `contraste_supersedes_id_fkey` | `kag.contraste` | `id` | YES | NO ACTION | NO ACTION |
| `documento_fragmento` | `documento_id` | `documento_fragmento_documento_id_fkey` | `kag.documento_fuente` | `id` | NO | NO ACTION | CASCADE |
| `documento_fragmento` | `nivel_clasificacion` | `documento_fragmento_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `documento_fuente` | `core_documento_id` | `documento_fuente_core_documento_id_fkey` | `core.documentos` | `id` | YES | NO ACTION | NO ACTION |
| `documento_fuente` | `corpus_id` | `documento_fuente_corpus_id_fkey` | `kag.cat_corpus` | `id` | YES | NO ACTION | NO ACTION |
| `documento_fuente` | `nivel_clasificacion` | `documento_fuente_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `embedding` | `atributo_id` | `embedding_atributo_id_fkey` | `kag.actor_profile_attribute` | `id` | YES | NO ACTION | CASCADE |
| `embedding` | `fragmento_id` | `embedding_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | YES | NO ACTION | CASCADE |
| `embedding` | `nivel_clasificacion` | `embedding_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `entity_merge_log` | `resultante_uid` | `entity_merge_log_resultante_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `entity_merge_log` | `usuario_id` | `entity_merge_log_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `entity_merge_members` | `actor_uid` | `entity_merge_members_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `entity_merge_members` | `merge_log_id` | `entity_merge_members_merge_log_id_fkey` | `kag.entity_merge_log` | `id` | NO | NO ACTION | CASCADE |
| `hipotesis` | `caso_id` | `hipotesis_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `hipotesis` | `created_by` | `hipotesis_created_by_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `hipotesis` | `nivel_clasificacion` | `hipotesis_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `hipotesis_en_salida` | `hipotesis_id` | `hipotesis_en_salida_hipotesis_id_fkey` | `kag.hipotesis` | `id` | NO | NO ACTION | NO ACTION |
| `hipotesis_en_salida` | `output_id` | `hipotesis_en_salida_output_id_fkey` | `core.output_contracts` | `id` | NO | NO ACTION | NO ACTION |
| `hipotesis_evidencia` | `fragmento_id` | `hipotesis_evidencia_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | NO | NO ACTION | NO ACTION |
| `hipotesis_evidencia` | `hipotesis_id` | `hipotesis_evidencia_hipotesis_id_fkey` | `kag.hipotesis` | `id` | NO | NO ACTION | CASCADE |
| `metrica_nodo` | `nodo_id` | `metrica_nodo_nodo_id_fkey` | `kag.nodos` | `id` | NO | NO ACTION | NO ACTION |
| `nodos` | `tipo` | `nodos_tipo_fk` | `kag.cat_tipos_nodo` | `codigo` | NO | NO ACTION | NO ACTION |
| `objetivo` | `caso_id` | `objetivo_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | CASCADE |
| `saturacion` | `caso_id` | `saturacion_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `saturacion` | `decidido_por` | `saturacion_decidido_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `vacio_informacion` | `brecha_id` | `vacio_informacion_brecha_id_fkey` | `ind.brecha` | `id` | YES | NO ACTION | NO ACTION |
| `vacio_informacion` | `indicador_id` | `vacio_informacion_indicador_id_fkey` | `ind.indicador` | `id` | YES | NO ACTION | NO ACTION |
| `validacion_hallazgo` | `caso_id` | `validacion_hallazgo_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `validacion_hallazgo` | `decidido_por` | `validacion_hallazgo_decidido_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |

### A.lex (18 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `clase` | `corrida_id` | `clase_corrida_id_fkey` | `lex.corrida` | `id` | NO | NO ACTION | CASCADE |
| `clase_termino` | `clase_id` | `clase_termino_clase_id_fkey` | `lex.clase` | `id` | NO | NO ACTION | CASCADE |
| `clase_termino` | `termino_id` | `clase_termino_termino_id_fkey` | `lex.termino` | `id` | NO | NO ACTION | NO ACTION |
| `coocurrencia` | `corrida_id` | `coocurrencia_corrida_id_fkey` | `lex.corrida` | `id` | NO | NO ACTION | CASCADE |
| `coocurrencia` | `termino_a` | `coocurrencia_termino_a_fkey` | `lex.termino` | `id` | NO | NO ACTION | NO ACTION |
| `coocurrencia` | `termino_b` | `coocurrencia_termino_b_fkey` | `lex.termino` | `id` | NO | NO ACTION | NO ACTION |
| `corpus` | `nivel_clasificacion` | `corpus_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `corpus_documento` | `corpus_id` | `corpus_documento_corpus_id_fkey` | `lex.corpus` | `id` | NO | NO ACTION | CASCADE |
| `corpus_documento` | `fuente_id` | `corpus_documento_fuente_id_fkey` | `kag.documento_fuente` | `id` | NO | NO ACTION | NO ACTION |
| `corrida` | `corpus_id` | `corrida_corpus_id_fkey` | `lex.corpus` | `id` | NO | NO ACTION | NO ACTION |
| `corrida` | `nivel_clasificacion` | `corrida_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `corrida` | `plan_paso_id` | `corrida_plan_paso_id_fkey` | `analisis.plan_paso` | `id` | YES | NO ACTION | NO ACTION |
| `diccionario` | `autor` | `diccionario_autor_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `diccionario_entrada` | `diccionario_id` | `diccionario_entrada_diccionario_id_fkey` | `lex.diccionario` | `id` | NO | NO ACTION | CASCADE |
| `serie` | `diccionario_id` | `serie_diccionario_id_fkey` | `lex.diccionario` | `id` | YES | NO ACTION | NO ACTION |
| `serie` | `termino_id` | `serie_termino_id_fkey` | `lex.termino` | `id` | YES | NO ACTION | NO ACTION |
| `uce` | `corrida_id` | `uce_corrida_id_fkey` | `lex.corrida` | `id` | NO | NO ACTION | CASCADE |
| `uce` | `fuente_id` | `uce_fuente_id_fkey` | `kag.documento_fuente` | `id` | NO | NO ACTION | NO ACTION |

### A.model (2 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `model_card` | `aplicacion_id` | `fk_model_card_aplicacion` | `config.aplicacion` | `id` | YES | NO ACTION | NO ACTION |
| `model_card` | `libreria_id` | `model_card_libreria_id_fkey` | `config.libreria` | `id` | YES | NO ACTION | NO ACTION |

### A.mype (4 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `ejecucion_nec` | `fuente_documento_id` | `ejecucion_nec_fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `ejecucion_nec` | `mype_actor_uid` | `ejecucion_nec_mype_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `ejecucion_nec` | `nivel_clasificacion` | `ejecucion_nec_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `ejecucion_nec` | `tipo_artefacto_id` | `ejecucion_nec_tipo_artefacto_id_fkey` | `domain.tipo_artefacto` | `id` | NO | NO ACTION | NO ACTION |

### A.pesca (10 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `licencia_cites_denp` | `especie_id` | `licencia_cites_denp_especie_id_fkey` | `core.cat_especies` | `id` | NO | NO ACTION | NO ACTION |
| `licencia_cites_denp` | `exportador_actor_uid` | `licencia_cites_denp_exportador_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `licencia_cites_denp` | `fuente_documento_id` | `licencia_cites_denp_fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `licencia_cites_denp` | `nivel_clasificacion` | `licencia_cites_denp_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `licencia_cites_denp` | `tipo_artefacto_id` | `licencia_cites_denp_tipo_artefacto_id_fkey` | `domain.tipo_artefacto` | `id` | NO | NO ACTION | NO ACTION |
| `mayorista_mensual` | `region_ubigeo` | `mayorista_mensual_region_fk` | `territorio.region` | `ubigeo` | YES | NO ACTION | NO ACTION |
| `mayorista_mercado_mensual` | `region_ubigeo` | `mayorista_mercado_region_fk` | `territorio.region` | `ubigeo` | YES | NO ACTION | NO ACTION |
| `trazabilidad_qr` | `licencia_id` | `trazabilidad_qr_licencia_id_fkey` | `pesca.licencia_cites_denp` | `id` | NO | NO ACTION | CASCADE |
| `trazabilidad_qr` | `lugar_desembarque_id` | `trazabilidad_qr_lugar_desembarque_id_fkey` | `territorio.lugares` | `id` | YES | NO ACTION | NO ACTION |
| `trazabilidad_qr` | `nivel_clasificacion` | `trazabilidad_qr_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |

### A.policy (16 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `escenario` | `creado_por` | `escenario_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `escenario_regla` | `escenario_id` | `escenario_regla_escenario_id_fkey` | `policy.escenario` | `id` | NO | NO ACTION | CASCADE |
| `escenario_regla` | `regla_id` | `escenario_regla_regla_id_fkey` | `policy.regla` | `id` | NO | NO ACTION | NO ACTION |
| `regla` | `aprobado_por` | `regla_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `regla` | `aprobado_por_2` | `regla_aprobado_por_2_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `regla` | `fuente_documento_id` | `regla_fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `regla` | `gobierno_id` | `regla_gobierno_id_fkey` | `policy.gobierno` | `id` | YES | NO ACTION | NO ACTION |
| `regla` | `nivel_clasificacion` | `regla_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `regla` | `propuesto_por` | `regla_propuesto_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `regla` | `supersedes_id` | `regla_supersedes_id_fkey` | `policy.regla` | `id` | YES | NO ACTION | NO ACTION |
| `regla` | `tipo_regla_id` | `regla_tipo_regla_id_fkey` | `policy.cat_tipos_regla` | `id` | NO | NO ACTION | NO ACTION |
| `regla` | `titular_id` | `regla_titular_id_fkey` | `policy.titular` | `id` | YES | NO ACTION | NO ACTION |
| `snapshot` | `creado_por` | `snapshot_creado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `snapshot_regla` | `regla_id` | `snapshot_regla_regla_id_fkey` | `policy.regla` | `id` | NO | NO ACTION | NO ACTION |
| `snapshot_regla` | `snapshot_id` | `snapshot_regla_snapshot_id_fkey` | `policy.snapshot` | `id` | NO | NO ACTION | CASCADE |
| `titular` | `gobierno_id` | `titular_gobierno_id_fkey` | `policy.gobierno` | `id` | NO | NO ACTION | NO ACTION |

### A.proteccion (4 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `registro_parametrico` | `actor_uid` | `registro_parametrico_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `registro_parametrico` | `caso_id` | `registro_parametrico_caso_id_fkey` | `core.casos` | `id` | YES | NO ACTION | NO ACTION |
| `registro_parametrico` | `fuente_documento_id` | `registro_parametrico_fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `registro_parametrico` | `nivel_clasificacion` | `registro_parametrico_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |

### A.qda (25 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `codigo` | `libro_id` | `codigo_libro_id_fkey` | `qda.libro_codigos` | `id` | NO | NO ACTION | CASCADE |
| `codigo` | `padre_id` | `codigo_padre_id_fkey` | `qda.codigo` | `id` | YES | NO ACTION | NO ACTION |
| `exportacion` | `excepcion_aprobada_por` | `exportacion_excepcion_aprobada_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `exportacion` | `proyecto_id` | `exportacion_proyecto_id_fkey` | `qda.proyecto` | `id` | YES | NO ACTION | NO ACTION |
| `exportacion` | `usuario_id` | `exportacion_usuario_id_fkey` | `core.usuarios` | `id` | NO | NO ACTION | NO ACTION |
| `fuente` | `documento_id` | `fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | NO | NO ACTION | NO ACTION |
| `fuente` | `proyecto_id` | `fuente_proyecto_id_fkey` | `qda.proyecto` | `id` | NO | NO ACTION | CASCADE |
| `libro_codigos` | `proyecto_id` | `libro_codigos_proyecto_id_fkey` | `qda.proyecto` | `id` | YES | NO ACTION | NO ACTION |
| `mapeo_pseudonimo` | `actor_uid` | `mapeo_pseudonimo_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `mapeo_pseudonimo` | `nivel_clasificacion` | `mapeo_pseudonimo_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `mapeo_pseudonimo` | `proyecto_id` | `mapeo_pseudonimo_proyecto_id_fkey` | `qda.proyecto` | `id` | NO | NO ACTION | CASCADE |
| `memo` | `autor` | `memo_autor_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `memo` | `nivel_clasificacion` | `memo_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `memo` | `proyecto_id` | `memo_proyecto_id_fkey` | `qda.proyecto` | `id` | NO | NO ACTION | CASCADE |
| `perdida_roundtrip` | `proyecto_id` | `perdida_roundtrip_proyecto_id_fkey` | `qda.proyecto` | `id` | NO | NO ACTION | CASCADE |
| `proyecto` | `importado_por` | `proyecto_importado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `proyecto` | `nivel_clasificacion` | `proyecto_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `proyecto` | `plan_paso_id` | `proyecto_plan_paso_id_fkey` | `analisis.plan_paso` | `id` | YES | NO ACTION | NO ACTION |
| `segmento` | `codificador_usuario_id` | `segmento_codificador_usuario_id_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `segmento` | `codigo_id` | `segmento_codigo_id_fkey` | `qda.codigo` | `id` | NO | NO ACTION | NO ACTION |
| `segmento` | `fuente_id` | `segmento_fuente_id_fkey` | `qda.fuente` | `id` | NO | NO ACTION | CASCADE |
| `segmento` | `nivel_clasificacion` | `segmento_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `segmento` | `supersedes_id` | `segmento_supersedes_id_fkey` | `qda.segmento` | `id` | YES | NO ACTION | NO ACTION |
| `segmento_fragmento` | `fragmento_id` | `segmento_fragmento_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | NO | NO ACTION | NO ACTION |
| `segmento_fragmento` | `segmento_id` | `segmento_fragmento_segmento_id_fkey` | `qda.segmento` | `id` | NO | NO ACTION | CASCADE |

### A.ref (3 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `base_legal_evidencia` | `base_legal_id` | `base_legal_evidencia_base_legal_id_fkey` | `ref.base_legal_tratamiento` | `id` | NO | NO ACTION | CASCADE |
| `base_legal_evidencia` | `fragmento_id` | `base_legal_evidencia_fragmento_id_fkey` | `kag.documento_fragmento` | `id` | NO | NO ACTION | CASCADE |
| `base_legal_tratamiento` | `banco_datos_id` | `base_legal_tratamiento_banco_datos_id_fkey` | `core.banco_datos_tratamiento` | `id` | YES | NO ACTION | NO ACTION |

### A.staging (6 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `lote` | `aprobado_por` | `lote_aprobado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `lote` | `cargado_por` | `lote_cargado_por_fkey` | `core.usuarios` | `id` | YES | NO ACTION | NO ACTION |
| `lote` | `nivel_clasificacion` | `lote_nivel_clasificacion_fkey` | `core.cat_clasificacion` | `nivel` | NO | NO ACTION | NO ACTION |
| `lote` | `plan_paso_id` | `lote_plan_paso_id_fkey` | `analisis.plan_paso` | `id` | YES | NO ACTION | NO ACTION |
| `lote` | `punto_ingesta_id` | `lote_punto_ingesta_id_fkey` | `analisis.punto_ingesta` | `id` | NO | NO ACTION | NO ACTION |
| `registro` | `lote_id` | `registro_lote_id_fkey` | `staging.lote` | `id` | NO | NO ACTION | CASCADE |

### A.territorio (20 FKs)

| Tabla hija | Columna hija | FK | Tabla padre | Columna padre | Nullable | ON UPDATE | ON DELETE |
|---|---|---|---|---|---:|---|---|
| `caleta_detalle` | `lugar_id` | `caleta_detalle_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | CASCADE |
| `certificaciones_planta` | `planta_id` | `certificaciones_planta_planta_id_fkey` | `territorio.planta_detalle` | `lugar_id` | NO | NO ACTION | NO ACTION |
| `cuadricula_sismica` | `fuente_documento_id` | `cuadricula_sismica_fuente_documento_id_fkey` | `kag.documento_fuente` | `id` | YES | NO ACTION | NO ACTION |
| `desembarcadero_detalle` | `lugar_id` | `desembarcadero_detalle_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | CASCADE |
| `estacion_hidrica_detalle` | `lugar_id` | `estacion_hidrica_detalle_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | CASCADE |
| `expansion_informal` | `lugar_id` | `expansion_informal_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | NO ACTION |
| `impacto_conflicto_planta` | `caso_id` | `impacto_conflicto_planta_caso_id_fkey` | `core.casos` | `id` | NO | NO ACTION | NO ACTION |
| `impacto_conflicto_planta` | `planta_id` | `impacto_conflicto_planta_planta_id_fkey` | `territorio.planta_detalle` | `lugar_id` | YES | NO ACTION | NO ACTION |
| `infraestructura_punto` | `distrito_id` | `infraestructuras_puntos_distrito_id_fkey` | `core.distritos` | `id` | YES | NO ACTION | NO ACTION |
| `lugar_actores` | `actor_uid` | `lugar_actores_actor_uid_fkey` | `core.actores` | `actor_uid` | NO | NO ACTION | NO ACTION |
| `lugar_actores` | `lugar_id` | `lugar_actores_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | NO ACTION |
| `lugares` | `administrador_uid` | `lugares_administrador_uid_fkey` | `core.actores` | `actor_uid` | YES | NO ACTION | NO ACTION |
| `lugares` | `distrito_id` | `lugares_distrito_id_fkey` | `core.distritos` | `id` | NO | NO ACTION | NO ACTION |
| `lugares` | `tipo_id` | `lugares_tipo_id_fkey` | `territorio.cat_tipos_lugar` | `id` | NO | NO ACTION | NO ACTION |
| `parque_industrial` | `lugar_id` | `parque_industrial_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | CASCADE |
| `patrones_seguridad_caleta` | `caleta_id` | `patrones_seguridad_caleta_caleta_id_fkey` | `territorio.caleta_detalle` | `lugar_id` | NO | NO ACTION | NO ACTION |
| `planta_detalle` | `lugar_id` | `planta_detalle_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | CASCADE |
| `region` | `region_id` | `region_region_id_fkey` | `core.regiones` | `id` | YES | NO ACTION | NO ACTION |
| `terminal_detalle` | `lugar_id` | `terminal_detalle_lugar_id_fkey` | `territorio.lugares` | `id` | NO | NO ACTION | CASCADE |
| `zona_pesca` | `especie_id` | `zona_pesca_especie_id_fkey` | `core.cat_especies` | `id` | YES | NO ACTION | NO ACTION |

---

## 10. Oportunidades derivadas

Mapeo de los hallazgos F1 de este documento a las oportunidades de `00_diagnostics.md` §8.

| Hallazgo (04) | Oportunidad (00 §8) |
|---|---|
| `compromiso ↔ reunión` N:M / 1:N | A-01, A-18, E-35 |
| Cadena `caso → mesa → reunión → compromiso` | A-02, A-17, E-34 |
| Unificar mecanismos de vínculo | A-03 |
| `ON DELETE` heterogéneo | A-04, E-29 |
| `entidad_tipo`/`entidad_id` sin estandarizar | A-05, E-30, E-31 |
| `core.documentos` no polimórfico | A-06, E-33 |
| `core.evento` aislado | A-07, E-25 |
| `compromiso_evento` no enlaza evento | A-08, E-26 |
| `core.medios.entidad_id` texto | A-09, E-24 |
| `mesa_miembros.actor_uid` NULL | A-10, E-27 |
| `core.anulaciones` sin validación | A-11, E-23 |
| `compromiso_vinculos` no genérico | A-12, E-32 |
| `actor_membresia` vs `actor_organizacion` | A-13, E-28 |
| `demandas` ↔ reunión/mesa | A-14 |
| `alertas_tempranas` ↔ reunión/compromiso/documento | A-15 |
| `compromisos` ↔ documento directo | A-16, A-21 |
| Poblar FKs nullable | A-18…A-25 |
| `compromisos.clase` / `estado_id` legado | A-26, A-27 |
