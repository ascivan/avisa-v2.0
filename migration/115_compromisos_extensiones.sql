-- =============================================================================
-- 115 · Compromisos: extensiones de gobernanza, diálogo y rendición de cuentas
--
-- Fecha: 2026-12-28
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- La migración 114 dejó el modelo de tres clases (compromiso, acción sensible
-- y compromiso multisectorial) con cortes, propuestas, conflictos, vínculos e
-- IA. El análisis de brechas (`docs/07_frontend/COMPROMISOS_GAP_ANALISIS.md`)
-- identificó un conjunto de capacidades pendientes para cerrar la distancia
-- con los requisitos de gobernanza y rendición de cuentas:
--
--   · respaldo directivo y escalamiento a Alta Dirección con bitácora,
--   · bloqueo crónico de acciones sensibles,
--   · sesión de mediación / diálogo simétrico (convocatoria, posiciones,
--     acuerdos y consentimiento por área),
--   · devolución a actores con recepción, comprensión y respuesta,
--   · riesgo político inmediato separado de la legitimidad territorial,
--   · alerta de «cumplido en papel» y gestión de recurrencia (causa raíz,
--     medida preventiva, próxima revisión),
--   · percepción de actores y expectativa/confianza,
--   · notas de sensemaking con acuse de recibo,
--   · feature flags para separar el núcleo interoperable de las extensiones
--     internas y degradarlas con claridad,
--   · requerimiento OAIPCS (oficio, fecha, destinatario),
--   · resultados intangibles y evidencia de recepción social,
--   · vínculo compromiso ↔ actores locales,
--   · modo mínimo del formulario público.
--
-- QUÉ AÑADE
-- ---------
--   1. Columnas nuevas en `core.compromisos` (respaldo, requerimiento,
--      recurrencia, resultados intangibles, expectativa/percepción y
--      legitimidad territorial).
--   2. Tablas nuevas: `compromiso_escalamientos`,
--      `compromiso_sesiones_mediacion`, `compromiso_sesion_posiciones`,
--      `compromiso_sesion_acuerdos`, `compromiso_sesion_consentimientos`,
--      `compromiso_devoluciones`, `compromiso_sensemaking`,
--      `compromiso_percepciones`, `compromiso_actor_vinculo` y
--      `feature_flags`.
--   3. Columna `modo` en `core.compromiso_formularios` (`completo`/`minimo`).
--   4. RLS, privilegios y semillas de feature flags.
--
-- REGLAS
-- ------
-- · Aditiva e idempotente: `if not exists`, guardas en `pg_constraint` y
--   `on conflict do nothing` en las semillas.
-- · No modifica los datos existentes ni el trigger de seguimiento de la 114:
--   las columnas nuevas son metadatos de gobernanza y no mueven `version` ni
--   `fecha_ultima_actualizacion`.
-- · Las tablas de extensión no tienen política DELETE: se anulan o cierran
--   con estado, nunca se borran.
-- =============================================================================

begin;

-- Contexto de sesión para que la RLS no bloquee la siembra si el rol de
-- migración no es superusuario. `true` = SET LOCAL (dura la transacción).
select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 1 · Columnas nuevas en core.compromisos
-- -----------------------------------------------------------------------------
alter table core.compromisos
  add column if not exists respaldo_directivo varchar(20) not null default 'ninguno',
  add column if not exists requerimiento_oficio varchar(120),
  add column if not exists requerimiento_fecha date,
  add column if not exists requerimiento_destinatario varchar(200),
  add column if not exists causa_raiz text,
  add column if not exists medida_preventiva text,
  add column if not exists riesgo_recurrencia varchar(10),
  add column if not exists proxima_revision_recurrencia date,
  add column if not exists resultados_intangibles text,
  add column if not exists evidencia_recepcion_social text,
  add column if not exists expectativa_confianza varchar(10),
  add column if not exists percepcion_actores varchar(15),
  add column if not exists percepcion_actores_nota text,
  add column if not exists legitimidad_territorial varchar(10);

comment on column core.compromisos.respaldo_directivo is
  'Quién respalda la acción: ninguno, sectorista, direccion o alta_direccion.';
comment on column core.compromisos.requerimiento_oficio is
  'Número o referencia del oficio/requerimiento OAIPCS asociado.';
comment on column core.compromisos.requerimiento_fecha is
  'Fecha del oficio/requerimiento OAIPCS.';
comment on column core.compromisos.requerimiento_destinatario is
  'Destinatario del oficio/requerimiento OAIPCS.';
comment on column core.compromisos.causa_raiz is
  'Causa raíz del incumplimiento o de la recurrencia (análisis de apología).';
comment on column core.compromisos.medida_preventiva is
  'Medida preventiva para evitar la recurrencia.';
comment on column core.compromisos.riesgo_recurrencia is
  'Riesgo de recurrencia: bajo, medio o alto.';
comment on column core.compromisos.proxima_revision_recurrencia is
  'Fecha de la próxima revisión de recurrencia.';
comment on column core.compromisos.resultados_intangibles is
  'Resultados intangibles (confianza, legitimidad, percepción) además del avance administrativo.';
comment on column core.compromisos.evidencia_recepcion_social is
  'Evidencia de recepción social (acta, reunión, comunicación con actores).';
comment on column core.compromisos.expectativa_confianza is
  'Nivel de expectativa/confianza de los actores: alta, media o baja.';
comment on column core.compromisos.percepcion_actores is
  'Percepción de actores/OSPAs: favorable, neutra o desfavorable.';
comment on column core.compromisos.percepcion_actores_nota is
  'Nota libre sobre la percepción de actores.';
comment on column core.compromisos.legitimidad_territorial is
  'Semáforo explícito de legitimidad territorial: alta, media o baja. Si falta, la API lo deriva de clima, expectativa y percepción.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_respaldo_directivo'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_respaldo_directivo
      check (respaldo_directivo in
        ('ninguno', 'sectorista', 'direccion', 'alta_direccion'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_riesgo_recurrencia'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_riesgo_recurrencia
      check (
        riesgo_recurrencia is null
        or riesgo_recurrencia in ('bajo', 'medio', 'alto')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_expectativa_confianza'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_expectativa_confianza
      check (
        expectativa_confianza is null
        or expectativa_confianza in ('alta', 'media', 'baja')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_percepcion_actores'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_percepcion_actores
      check (
        percepcion_actores is null
        or percepcion_actores in ('favorable', 'neutra', 'desfavorable')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_legitimidad_territorial'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_legitimidad_territorial
      check (
        legitimidad_territorial is null
        or legitimidad_territorial in ('alta', 'media', 'baja')
      );
  end if;
end $$;

create index if not exists ix_compromisos_respaldo_directivo
  on core.compromisos (respaldo_directivo)
  where anulado_en is null;
create index if not exists ix_compromisos_riesgo_recurrencia
  on core.compromisos (riesgo_recurrencia)
  where anulado_en is null;
create index if not exists ix_compromisos_legitimidad
  on core.compromisos (legitimidad_territorial)
  where anulado_en is null;
create index if not exists ix_compromisos_expectativa
  on core.compromisos (expectativa_confianza)
  where anulado_en is null;

-- -----------------------------------------------------------------------------
-- 2 · Modo del formulario público (variante mínima)
-- -----------------------------------------------------------------------------
alter table core.compromiso_formularios
  add column if not exists modo varchar(20) not null default 'completo';

comment on column core.compromiso_formularios.modo is
  'Variante del formulario público: completo (histórico) o minimo (sólo campos esenciales).';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_formularios_modo'
       and conrelid = 'core.compromiso_formularios'::regclass
  ) then
    alter table core.compromiso_formularios
      add constraint chk_compromiso_formularios_modo
      check (modo in ('completo', 'minimo'));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3 · Tablas nuevas
-- -----------------------------------------------------------------------------

-- 3.1 · Bitácora de escalamientos a Dirección / Alta Dirección
create table if not exists core.compromiso_escalamientos (
  id                  uuid        primary key default gen_random_uuid(),
  compromiso_id       uuid        not null
                      references core.compromisos(id) on delete cascade,
  motivo              text        not null,
  destinatario        varchar(200),
  oficio              varchar(120),
  fecha               date,
  nivel               varchar(20) not null default 'alta_direccion'
                      check (nivel in ('direccion', 'alta_direccion')),
  estado              varchar(20) not null default 'registrado'
                      check (estado in
                        ('registrado', 'en_atencion', 'atendido', 'cerrado')),
  respuesta           text,
  escalado_por        uuid        references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now(),
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_escalamientos is
  'Bitácora de escalamientos de un compromiso o acción sensible a Dirección o Alta Dirección.';

-- Idempotencia para bases donde la tabla ya existía sin la columna.
alter table core.compromiso_escalamientos
  add column if not exists fecha date;

comment on column core.compromiso_escalamientos.fecha is
  'Fecha del escalamiento (distinta de la fecha de registro en la bitácora).';

create index if not exists ix_compromiso_escalamientos_compromiso
  on core.compromiso_escalamientos (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_escalamientos_estado
  on core.compromiso_escalamientos (estado);

-- 3.2 · Sesión de mediación / diálogo simétrico
create table if not exists core.compromiso_sesiones_mediacion (
  id                  uuid        primary key default gen_random_uuid(),
  compromiso_id       uuid        not null
                      references core.compromisos(id) on delete cascade,
  conflicto_id        uuid
                      references core.compromiso_conflictos(id) on delete set null,
  titulo              varchar(200),
  fecha               timestamptz,
  hora                text,
  lugar               text,
  agenda              text,
  enlace_reunion      varchar(500),
  participantes       jsonb,
  estado              varchar(20) not null default 'convocada'
                      check (estado in
                        ('convocada', 'realizada', 'cerrada', 'cancelada')),
  convocada_por       uuid        references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now(),
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_sesiones_mediacion is
  'Convocatoria y sesión de mediación / diálogo simétrico entre áreas para un compromiso o conflicto.';

-- Idempotencia para bases donde la tabla ya existía sin estas columnas.
alter table core.compromiso_sesiones_mediacion
  add column if not exists hora text,
  add column if not exists lugar text;

comment on column core.compromiso_sesiones_mediacion.hora is
  'Hora de la sesión en texto libre (por ejemplo «10:30» o «15:00»).';
comment on column core.compromiso_sesiones_mediacion.lugar is
  'Lugar o modalidad presencial de la sesión de mediación.';

create index if not exists ix_compromiso_sesiones_mediacion_compromiso
  on core.compromiso_sesiones_mediacion (compromiso_id, fecha desc nulls last);
create index if not exists ix_compromiso_sesiones_mediacion_conflicto
  on core.compromiso_sesiones_mediacion (conflicto_id);

-- 3.3 · Posiciones de cada área en la sesión
create table if not exists core.compromiso_sesion_posiciones (
  id                  uuid        primary key default gen_random_uuid(),
  sesion_id           uuid        not null
                      references core.compromiso_sesiones_mediacion(id) on delete cascade,
  area_id             integer
                      references core.cat_unidades_organicas(id) on delete set null,
  area_texto          varchar(200),
  posicion            text        not null,
  restriccion         text,
  fuente              text,
  registrado_por      uuid        references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel),
  constraint chk_compromiso_sesion_posiciones_area
    check (area_id is not null or (area_texto is not null and length(trim(area_texto)) > 0))
);

comment on table core.compromiso_sesion_posiciones is
  'Ronda de posiciones: qué defendió cada área y qué restricción declaró en la sesión de mediación.';

create index if not exists ix_compromiso_sesion_posiciones_sesion
  on core.compromiso_sesion_posiciones (sesion_id, creado_en);

-- 3.4 · Acuerdos de la sesión
create table if not exists core.compromiso_sesion_acuerdos (
  id                  uuid        primary key default gen_random_uuid(),
  sesion_id           uuid        not null
                      references core.compromiso_sesiones_mediacion(id) on delete cascade,
  conflicto_id        uuid
                      references core.compromiso_conflictos(id) on delete set null,
  descripcion         text        not null,
  sintesis            text,
  estado              varchar(20) not null default 'propuesto'
                      check (estado in ('propuesto', 'acordado', 'rechazado')),
  registrado_por      uuid        references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_sesion_acuerdos is
  'Acuerdos alcanzados en una sesión de mediación, vinculados al conflicto y a la síntesis.';

create index if not exists ix_compromiso_sesion_acuerdos_sesion
  on core.compromiso_sesion_acuerdos (sesion_id, creado_en);

-- 3.5 · Consentimiento / validación por área
create table if not exists core.compromiso_sesion_consentimientos (
  id                  uuid        primary key default gen_random_uuid(),
  sesion_id           uuid        not null
                      references core.compromiso_sesiones_mediacion(id) on delete cascade,
  area_id             integer
                      references core.cat_unidades_organicas(id) on delete set null,
  area_texto          varchar(200),
  estado              varchar(20) not null default 'pendiente'
                      check (estado in
                        ('pendiente', 'confirmado', 'con_reservas', 'rechazado')),
  nota                text,
  confirmado_por      uuid        references core.usuarios(id) on delete set null,
  confirmado_en       timestamptz,
  creado_en           timestamptz not null default now(),
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel),
  constraint chk_compromiso_sesion_consentimientos_area
    check (area_id is not null or (area_texto is not null and length(trim(area_texto)) > 0))
);

comment on table core.compromiso_sesion_consentimientos is
  'Consentimiento o validación de cada área antes de consolidar la síntesis de la sesión.';

create index if not exists ix_compromiso_sesion_consentimientos_sesion
  on core.compromiso_sesion_consentimientos (sesion_id, estado);

-- 3.6 · Devolución a actores territoriales
create table if not exists core.compromiso_devoluciones (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  corte_id              uuid
                        references core.compromiso_actualizaciones(id) on delete set null,
  actor_id              uuid
                        references core.actores(actor_uid) on delete set null,
  destinatario          varchar(200),
  canal                 varchar(30) not null default 'reunion'
                        check (canal in
                          ('reunion', 'oficio', 'correo', 'whatsapp', 'telefono', 'otro')),
  mensaje               text,
  estado                varchar(20) not null default 'enviado'
                        check (estado in ('enviado', 'recibido', 'respondido')),
  fecha_envio           timestamptz not null default now(),
  fecha_recepcion       timestamptz,
  recepcion_confirmada  boolean     not null default false,
  comprension_confirmada boolean    not null default false,
  respuesta             text,
  fecha_respuesta       timestamptz,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  actualizado_en        timestamptz not null default now(),
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_devoluciones is
  'Devolución del avance aprobado a actores territoriales, con canal, recepción, comprensión y respuesta.';

create index if not exists ix_compromiso_devoluciones_compromiso
  on core.compromiso_devoluciones (compromiso_id, fecha_envio desc);
create index if not exists ix_compromiso_devoluciones_estado
  on core.compromiso_devoluciones (estado);
create index if not exists ix_compromiso_devoluciones_actor
  on core.compromiso_devoluciones (actor_id);

-- 3.7 · Sensemaking / entendimiento compartido
create table if not exists core.compromiso_sensemaking (
  id                  uuid        primary key default gen_random_uuid(),
  compromiso_id       uuid        not null
                      references core.compromisos(id) on delete cascade,
  conflicto_id        uuid
                      references core.compromiso_conflictos(id) on delete set null,
  area_id             integer
                      references core.cat_unidades_organicas(id) on delete set null,
  area_texto          varchar(200),
  nota                text        not null,
  que_entendio        text,
  que_ambiguo         text,
  que_acuerdo         text,
  estado              varchar(20) not null default 'pendiente'
                      check (estado in ('pendiente', 'confirmado', 'con_reservas')),
  acuse_por           uuid        references core.usuarios(id) on delete set null,
  acuse_en            timestamptz,
  creado_por          uuid        references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now(),
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_sensemaking is
  'Notas de entendimiento compartido (sensemaking) con acuse de recibo por área.';

create index if not exists ix_compromiso_sensemaking_compromiso
  on core.compromiso_sensemaking (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_sensemaking_estado
  on core.compromiso_sensemaking (estado);

-- 3.8 · Percepciones de actores (histórico y captura pública)
create table if not exists core.compromiso_percepciones (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  actor_id              uuid
                        references core.actores(actor_uid) on delete set null,
  actor_nombre          varchar(200),
  origen                varchar(20) not null default 'interno'
                        check (origen in ('interno', 'publico', 'devolucion')),
  percepcion            varchar(15) not null
                        check (percepcion in ('favorable', 'neutra', 'desfavorable')),
  expectativa_confianza varchar(10)
                        check (expectativa_confianza is null
                          or expectativa_confianza in ('alta', 'media', 'baja')),
  nota                  text,
  fuente                varchar(200),
  registrado_por        uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_percepciones is
  'Captura histórica de percepción de actores y expectativa/confianza, interna o desde el formulario público.';

create index if not exists ix_compromiso_percepciones_compromiso
  on core.compromiso_percepciones (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_percepciones_actor
  on core.compromiso_percepciones (actor_id);

-- 3.9 · Vínculo compromiso ↔ actores locales
create table if not exists core.compromiso_actor_vinculo (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  actor_id              uuid        not null
                        references core.actores(actor_uid) on delete cascade,
  rol                   varchar(30) not null default 'actor_local'
                        check (rol in
                          ('actor_local', 'lider', 'ospa', 'autoridad',
                           'espacio_dialogo', 'otro')),
  expectativa_confianza varchar(10)
                        check (expectativa_confianza is null
                          or expectativa_confianza in ('alta', 'media', 'baja')),
  nota                  text,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  anulado_en            timestamptz,
  anulado_por           uuid        references core.usuarios(id) on delete set null,
  motivo_anulacion      text,
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_actor_vinculo is
  'Vínculo suave entre un compromiso y los actores locales / espacios de diálogo relacionados.';

create unique index if not exists ux_compromiso_actor_vinculo_activo
  on core.compromiso_actor_vinculo (compromiso_id, actor_id, rol)
  where anulado_en is null;
create index if not exists ix_compromiso_actor_vinculo_compromiso
  on core.compromiso_actor_vinculo (compromiso_id);
create index if not exists ix_compromiso_actor_vinculo_actor
  on core.compromiso_actor_vinculo (actor_id);

-- 3.10 · Feature flags (núcleo vs. extensiones internas)
-- La tabla canónica (ya existente en Neon) usa `codigo` como PK, no `clave`.
-- El contrato TS (`lib/db/repos/feature-flags.ts`) sigue exponiendo `clave`
-- mediante el alias `codigo as clave`; no hay cambios de contrato.
create table if not exists core.feature_flags (
  codigo            varchar(80) primary key,
  descripcion       text        not null,
  activo            boolean     not null default false,
  activado_en       timestamptz,
  activado_por      uuid,
  metadata_json     jsonb,
  es_extension      boolean     not null default true,
  valor             jsonb,
  actualizado_en    timestamptz not null default now(),
  actualizado_por   uuid        references core.usuarios(id) on delete set null
);

-- Bases donde la tabla ya existía: `create table if not exists` no la altera,
-- así que añadimos las columnas de la capa 115 (y las canónicas ausentes) de
-- forma aditiva e idempotente, sin tocar datos preexistentes.
alter table core.feature_flags
  add column if not exists es_extension    boolean     not null default true,
  add column if not exists valor           jsonb,
  add column if not exists actualizado_en  timestamptz not null default now(),
  add column if not exists actualizado_por uuid references core.usuarios(id) on delete set null,
  add column if not exists activado_en     timestamptz,
  add column if not exists activado_por    uuid,
  add column if not exists metadata_json   jsonb;

-- Compatibilidad con bases creadas con el borrador anterior de 115 (PK `clave`
-- en vez de `codigo`) y con variantes antiguas de `descripcion` (nullable o
-- varchar). Todo condicional: no hace nada sobre el esquema canónico.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'clave'
  ) and not exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'codigo'
  ) then
    alter table core.feature_flags rename column clave to codigo;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'descripcion' and is_nullable = 'YES'
  ) then
    update core.feature_flags set descripcion = '' where descripcion is null;
    alter table core.feature_flags alter column descripcion set not null;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'descripcion' and data_type <> 'text'
  ) then
    alter table core.feature_flags alter column descripcion type text;
  end if;
end $$;

comment on table core.feature_flags is
  'Feature flags de la aplicación (PK `codigo`). `es_extension=false` marca el núcleo interoperable; `true` marca extensiones internas que pueden degradarse.';

-- La tabla preexistente podría tener RLS activado con políticas propias; se
-- desactiva sólo durante la siembra para que el seed sea determinista tanto en
-- primera aplicación como en re-aplicación. La sección 4.4 vuelve a activar
-- RLS (enable + force) con las políticas p_select/p_insert/p_update.
alter table core.feature_flags disable row level security;

insert into core.feature_flags (codigo, descripcion, activo, es_extension)
values
  ('nucleo_compromisos', 'Núcleo interoperable de compromisos', true, false),
  ('nucleo_acciones_sensibles', 'Núcleo interoperable de acciones sensibles', true, false),
  ('nucleo_multisectoriales', 'Núcleo interoperable de compromisos multisectoriales', true, false),
  ('ia_chat', 'Chat IA y propuestas asistidas', true, true),
  ('enlaces_externos', 'Enlaces externos para formularios de áreas', true, true),
  ('alertas_21_dias', 'Alertas de cadencia de 21 días en acciones sensibles', true, true),
  ('escalamientos', 'Escalamientos a Dirección / Alta Dirección y bitácora', true, true),
  ('sesiones_mediacion', 'Sesiones de mediación y diálogo simétrico', true, true),
  ('devolucion_actores', 'Devolución a actores territoriales', true, true),
  ('sensemaking', 'Notas de entendimiento compartido y acuse de recibo', true, true),
  ('percepcion_actores', 'Percepción de actores y expectativa/confianza', true, true),
  ('vinculo_actores', 'Vínculo compromiso ↔ actores locales', true, true),
  ('tendencia_clima', 'Historial y tendencia de clima social', true, true),
  ('rendicion_cuentas', 'Rendición de cuentas y captura de percepción pública', true, true),
  ('descripcion_inicial_ia', 'Auto-generación de descripción inicial', true, true),
  ('formulario_minimo', 'Variante mínima del formulario público', true, true),
  ('flujo_interno', 'Flujo interno y campos de extensión de gobernanza', true, true)
on conflict (codigo) do nothing;

-- 3.11 · Trigger de resumen de percepción/expectativa
-- Al insertar una percepción (interna o pública) se actualiza el resumen del
-- compromiso. SECURITY DEFINER para que el flujo público (`servicio_agente`)
-- pueda reflejar la percepción sin saltarse la RLS restrictiva de
-- `core.compromisos`.
create or replace function core.fn_compromiso_percepcion_resumen()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, core
as $function$
begin
  update core.compromisos
     set percepcion_actores = new.percepcion,
         percepcion_actores_nota = new.nota,
         expectativa_confianza = coalesce(new.expectativa_confianza, expectativa_confianza)
   where id = new.compromiso_id;
  return new;
end
$function$;

comment on function core.fn_compromiso_percepcion_resumen() is
  'Actualiza el resumen de percepción/expectativa del compromiso al insertar una percepción (SECURITY DEFINER para el flujo público).';

drop trigger if exists tg_compromiso_percepcion_resumen on core.compromiso_percepciones;
create trigger tg_compromiso_percepcion_resumen
  after insert on core.compromiso_percepciones
  for each row
  execute function core.fn_compromiso_percepcion_resumen();

-- -----------------------------------------------------------------------------
-- 4 · RLS y privilegios
-- -----------------------------------------------------------------------------

-- 4.1 · Tablas con compromiso_id directo
do $$
declare
  t text;
begin
  foreach t in array array[
    'compromiso_escalamientos',
    'compromiso_sesiones_mediacion',
    'compromiso_devoluciones',
    'compromiso_sensemaking',
    'compromiso_percepciones',
    'compromiso_actor_vinculo'
  ]
  loop
    execute format('alter table core.%I enable row level security', t);
    execute format('alter table core.%I force row level security', t);

    execute format('drop policy if exists p_clasificacion on core.%I', t);
    if t = 'compromiso_actor_vinculo' then
      execute format(
        'create policy p_clasificacion on core.%I as permissive for select to public '
        'using (nivel_clasificacion <= core.clasificacion_max() and anulado_en is null)', t);
    else
      execute format(
        'create policy p_clasificacion on core.%I as permissive for select to public '
        'using (nivel_clasificacion <= core.clasificacion_max())', t);
    end if;

    execute format('drop policy if exists p_insert on core.%I', t);
    execute format(
      'create policy p_insert on core.%I as permissive for insert to public '
      'with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())', t);

    execute format('drop policy if exists p_update on core.%I', t);
    execute format(
      'create policy p_update on core.%I as permissive for update to public '
      'using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max()) '
      'with check (nivel_clasificacion <= core.clasificacion_max())', t);

    execute format('drop policy if exists r_rol_insert on core.%I', t);
    execute format(
      'create policy r_rol_insert on core.%I as restrictive for insert to public '
      'with check (core.puede_crear())', t);

    execute format('drop policy if exists r_rol_update on core.%I', t);
    execute format(
      'create policy r_rol_update on core.%I as restrictive for update to public '
      'using (core.puede_editar()) with check (core.puede_editar())', t);

    execute format('drop policy if exists r_herencia on core.%I', t);
    execute format(
      'create policy r_herencia on core.%I as restrictive '
      'using (exists (select 1 from core.compromisos hp where hp.id = compromiso_id and hp.nivel_clasificacion <= core.clasificacion_max()))', t);
  end loop;
end $$;

-- 4.2 · Tablas hijas de la sesión de mediación
do $$
declare
  t text;
begin
  foreach t in array array[
    'compromiso_sesion_posiciones',
    'compromiso_sesion_acuerdos',
    'compromiso_sesion_consentimientos'
  ]
  loop
    execute format('alter table core.%I enable row level security', t);
    execute format('alter table core.%I force row level security', t);

    execute format('drop policy if exists p_clasificacion on core.%I', t);
    execute format(
      'create policy p_clasificacion on core.%I as permissive for select to public '
      'using (nivel_clasificacion <= core.clasificacion_max())', t);

    execute format('drop policy if exists p_insert on core.%I', t);
    execute format(
      'create policy p_insert on core.%I as permissive for insert to public '
      'with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())', t);

    execute format('drop policy if exists p_update on core.%I', t);
    execute format(
      'create policy p_update on core.%I as permissive for update to public '
      'using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max()) '
      'with check (nivel_clasificacion <= core.clasificacion_max())', t);

    execute format('drop policy if exists r_rol_insert on core.%I', t);
    execute format(
      'create policy r_rol_insert on core.%I as restrictive for insert to public '
      'with check (core.puede_crear())', t);

    execute format('drop policy if exists r_rol_update on core.%I', t);
    execute format(
      'create policy r_rol_update on core.%I as restrictive for update to public '
      'using (core.puede_editar()) with check (core.puede_editar())', t);

    execute format('drop policy if exists r_herencia on core.%I', t);
    execute format(
      'create policy r_herencia on core.%I as restrictive '
      'using (exists ('
      '  select 1 from core.compromiso_sesiones_mediacion s '
      '  join core.compromisos hp on hp.id = s.compromiso_id '
      '  where s.id = sesion_id '
      '    and hp.nivel_clasificacion <= core.clasificacion_max()'
      '))', t);
  end loop;
end $$;

-- 4.3 · El rol público puede insertar percepciones, pero no actualizarlas
drop policy if exists r_sin_update_servicio on core.compromiso_percepciones;
create policy r_sin_update_servicio on core.compromiso_percepciones
  as restrictive for update to public
  using (core.rol_actual() <> 'servicio_agente')
  with check (core.rol_actual() <> 'servicio_agente');

-- 4.4 · Feature flags: lectura abierta, escritura sólo Administrador
alter table core.feature_flags enable row level security;
alter table core.feature_flags force row level security;

drop policy if exists p_select on core.feature_flags;
create policy p_select on core.feature_flags
  as permissive for select to public
  using (true);

drop policy if exists p_insert on core.feature_flags;
create policy p_insert on core.feature_flags
  as permissive for insert to public
  with check (core.rol_actual() = 'administrador');

drop policy if exists p_update on core.feature_flags;
create policy p_update on core.feature_flags
  as permissive for update to public
  using (core.rol_actual() = 'administrador')
  with check (core.rol_actual() = 'administrador');

-- 4.5 · Privilegios para avisa_app
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, insert, update on core.compromiso_escalamientos to avisa_app';
    execute 'grant select, insert, update on core.compromiso_sesiones_mediacion to avisa_app';
    execute 'grant select, insert, update on core.compromiso_sesion_posiciones to avisa_app';
    execute 'grant select, insert, update on core.compromiso_sesion_acuerdos to avisa_app';
    execute 'grant select, insert, update on core.compromiso_sesion_consentimientos to avisa_app';
    execute 'grant select, insert, update on core.compromiso_devoluciones to avisa_app';
    execute 'grant select, insert, update on core.compromiso_sensemaking to avisa_app';
    execute 'grant select, insert, update on core.compromiso_percepciones to avisa_app';
    execute 'grant select, insert, update on core.compromiso_actor_vinculo to avisa_app';
    execute 'grant select, insert, update on core.feature_flags to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 115';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5 · Registro de la migración
-- -----------------------------------------------------------------------------
insert into core.migracion_log (clave)
values ('115_compromisos_extensiones')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- ADVERTENCIA: los datos de gobernanza, sesiones, devoluciones y percepciones
-- no se recuperan si se borran las tablas.
--
-- begin;
-- drop trigger if exists tg_compromiso_percepcion_resumen on core.compromiso_percepciones;
-- drop function if exists core.fn_compromiso_percepcion_resumen();
-- drop table if exists core.feature_flags;
-- drop table if exists core.compromiso_actor_vinculo;
-- drop table if exists core.compromiso_percepciones;
-- drop table if exists core.compromiso_sensemaking;
-- drop table if exists core.compromiso_devoluciones;
-- drop table if exists core.compromiso_sesion_consentimientos;
-- drop table if exists core.compromiso_sesion_acuerdos;
-- drop table if exists core.compromiso_sesion_posiciones;
-- drop table if exists core.compromiso_sesiones_mediacion;
-- drop table if exists core.compromiso_escalamientos;
-- alter table core.compromiso_formularios drop constraint if exists chk_compromiso_formularios_modo;
-- alter table core.compromiso_formularios drop column if exists modo;
-- alter table core.compromisos drop constraint if exists chk_compromisos_respaldo_directivo;
-- alter table core.compromisos drop constraint if exists chk_compromisos_riesgo_recurrencia;
-- alter table core.compromisos drop constraint if exists chk_compromisos_expectativa_confianza;
-- alter table core.compromisos drop constraint if exists chk_compromisos_percepcion_actores;
-- alter table core.compromisos drop constraint if exists chk_compromisos_legitimidad_territorial;
-- alter table core.compromisos
--   drop column if exists respaldo_directivo,
--   drop column if exists requerimiento_oficio,
--   drop column if exists requerimiento_fecha,
--   drop column if exists requerimiento_destinatario,
--   drop column if exists causa_raiz,
--   drop column if exists medida_preventiva,
--   drop column if exists riesgo_recurrencia,
--   drop column if exists proxima_revision_recurrencia,
--   drop column if exists resultados_intangibles,
--   drop column if exists evidencia_recepcion_social,
--   drop column if exists expectativa_confianza,
--   drop column if exists percepcion_actores,
--   drop column if exists percepcion_actores_nota,
--   drop column if exists legitimidad_territorial;
-- delete from core.migracion_log where clave = '115_compromisos_extensiones';
-- commit;
