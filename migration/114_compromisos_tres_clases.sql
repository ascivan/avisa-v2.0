-- =============================================================================
-- 114 · Compromisos, acciones sensibles y compromisos multisectoriales
--
-- Fecha: 2026-12-28
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- `core.compromisos` mezcla hoy tres objetos de seguimiento distintos:
--   · compromisos formales (relatoría/acta/oficio, cadencia 1–10 meses),
--   · acciones sensibles (responsabilidades de área, cadencia 1–21 días,
--     madurez probatoria verbal/borrador/con_evidencia),
--   · compromisos multisectoriales (originados en `core.mesas_dialogo`).
--
-- Esta migración implementa el diseño aprobado en
-- `docs/02_arquitectura/COMPROMISOS_TRES_CLASES.md`:
--   · discriminador `clase` en `core.compromisos` (supertipo),
--   · catálogo nuevo de 5 estados de seguimiento y espejo legado,
--   · cortes inmutables `core.compromiso_actualizaciones`,
--   · vínculos suaves `core.compromiso_vinculos`,
--   · tablas de extensión interna (propuestas, conflictos, IA),
--   · extensión de hitos e historial (madurez/fuente, sin fechas de hito),
--   · trigger de sincronización de estados e idempotencia de
--     `fecha_ultima_actualizacion` / `version`,
--   · RLS, privilegios y vistas.
--
-- NUMERACIÓN
-- ----------
-- El diseño original hablaba de la migración 113. En el árbol de trabajo existe
-- `migration/113_extraccion_mensajes.sql` (sin seguimiento y no aplicado), por
-- lo que esta migración usa el número 114. No se toca el archivo 113.
--
-- REGLAS
-- ------
-- · Aditiva e idempotente: `if not exists`, `drop ... if exists`, guardas en
--   `pg_constraint`/`pg_trigger` y backfill protegido por `core.migracion_log`.
-- · No se reintroducen las fechas de hito que retiró la migración 103.
-- · Las 56 filas existentes (53 activas + 3 anuladas) se conservan y quedan
--   como `clase='compromiso'`, `es_legado=true`.
-- =============================================================================

begin;

-- Contexto de sesión para que la RLS no bloquee el backfill si el rol de
-- migración no es superusuario. `true` = SET LOCAL (dura la transacción).
select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 1 · Catálogo de estados de seguimiento (5 estados)
-- -----------------------------------------------------------------------------
create table if not exists core.cat_estados_seguimiento (
  id          smallint     primary key,
  codigo      varchar(20)  not null unique,
  nombre      varchar(80)  not null,
  categoria   varchar(10)  not null
              check (categoria in ('Abierto', 'Cerrado')),
  es_terminal boolean      not null default false,
  orden       smallint     not null
);

comment on table core.cat_estados_seguimiento is
  'Catálogo de los cinco estados de seguimiento de compromisos, acciones sensibles y compromisos multisectoriales.';
comment on column core.cat_estados_seguimiento.codigo is
  'Código estable del estado: sin_informacion, en_proceso, incumplido, cumplido, desestimado.';
comment on column core.cat_estados_seguimiento.nombre is
  'Etiqueta editable por el Administrador; el código interno no cambia.';
comment on column core.cat_estados_seguimiento.es_terminal is
  'true para cumplido y desestimado: cierran el ciclo y solo se reabren con motivo y rol autorizado.';

insert into core.cat_estados_seguimiento
  (id, codigo, nombre, categoria, es_terminal, orden)
values
  (1, 'sin_informacion', 'Sin información', 'Abierto', false, 1),
  (2, 'en_proceso',      'En proceso',      'Abierto', false, 2),
  (3, 'incumplido',      'Incumplido',      'Abierto', false, 3),
  (4, 'cumplido',        'Cumplido',        'Cerrado', true,  4),
  (5, 'desestimado',     'Desestimado',     'Cerrado', true,  5)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2 · Columnas nuevas en core.compromisos y caso_id nullable
-- -----------------------------------------------------------------------------
alter table core.compromisos
  add column if not exists clase varchar(20) not null default 'compromiso',
  add column if not exists titulo varchar(200),
  add column if not exists descripcion_inicial text,
  add column if not exists descripcion_actual text,
  add column if not exists fecha_ultima_actualizacion timestamptz,
  add column if not exists fuente_tipo varchar(30),
  add column if not exists fuente_actualizacion text,
  add column if not exists documento_fuente_id uuid
    references core.documentos(id) on delete set null,
  add column if not exists cadencia_meses smallint,
  add column if not exists cadencia_dias smallint,
  add column if not exists madurez_probatoria varchar(20),
  add column if not exists clima_social varchar(20),
  add column if not exists clima_social_nota text,
  add column if not exists estado_seguimiento_id smallint
    references core.cat_estados_seguimiento(id),
  add column if not exists mesa_id uuid
    references core.mesas_dialogo(id) on delete set null,
  add column if not exists es_legado boolean not null default false,
  add column if not exists version integer not null default 1;

alter table core.compromisos
  alter column caso_id drop not null;

comment on column core.compromisos.clase is
  'Clase del registro: compromiso, accion_sensible o multisectorial.';
comment on column core.compromisos.titulo is
  'Título breve editable; el acuerdo literal original vive en accion_compromiso.';
comment on column core.compromisos.descripcion_inicial is
  'Descripción inicial editable por el humano; la IA nunca la sobrescribe.';
comment on column core.compromisos.descripcion_actual is
  'Descripción vigente que edita el formulario y compara el diff.';
comment on column core.compromisos.fecha_ultima_actualizacion is
  'Fecha del último cambio efectivo de seguimiento; no cambia con ediciones no efectivas.';
comment on column core.compromisos.fuente_tipo is
  'Tipo de fuente verificable: relatoria, ayuda_memoria, oficio, acta u otro.';
comment on column core.compromisos.fuente_actualizacion is
  'Referencia verificable de la actualización (texto, URL, número de oficio/acta).';
comment on column core.compromisos.documento_fuente_id is
  'Documento que respalda la actualización (core.documentos).';
comment on column core.compromisos.cadencia_meses is
  'Cadencia de seguimiento en meses (1–10) para compromisos y multisectoriales.';
comment on column core.compromisos.cadencia_dias is
  'Cadencia de seguimiento en días (1–21) para acciones sensibles.';
comment on column core.compromisos.madurez_probatoria is
  'Madurez de la evidencia: verbal, borrador o con_evidencia.';
comment on column core.compromisos.clima_social is
  'Clima social / recepción territorial: alineado, tension_latente o cuestionado.';
comment on column core.compromisos.clima_social_nota is
  'Nota libre del clima social (máximo 500 caracteres, validado en la API).';
comment on column core.compromisos.estado_seguimiento_id is
  'Estado de seguimiento de 5 valores (core.cat_estados_seguimiento).';
comment on column core.compromisos.mesa_id is
  'Espacio de diálogo de origen para compromisos multisectoriales.';
comment on column core.compromisos.es_legado is
  'true en las filas migradas: exime de fuente hasta su primera actualización efectiva.';
comment on column core.compromisos.version is
  'Versión optimista y secuencia de cortes; solo avanza con cambios efectivos.';

-- -----------------------------------------------------------------------------
-- 3 · Backfill de las filas existentes
-- -----------------------------------------------------------------------------
-- Se ejecuta una sola vez (protegido por la clave de migración). Se desactivan
-- temporalmente los triggers de auditoría y de validación de cierre para no
-- alterar `updated_at` ni fallar con filas históricas Cumplido sin evidencia.
do $$
declare
  v_aplicada boolean;
begin
  select exists (
    select 1 from core.migracion_log
     where clave = '114_compromisos_tres_clases'
  ) into v_aplicada;

  if v_aplicada then
    return;
  end if;

  if exists (
    select 1 from pg_trigger
     where tgname = 'trg_chk_compromiso'
       and tgrelid = 'core.compromisos'::regclass
  ) then
    execute 'alter table core.compromisos disable trigger trg_chk_compromiso';
  end if;

  if exists (
    select 1 from pg_trigger
     where tgname = 'trg_audit'
       and tgrelid = 'core.compromisos'::regclass
  ) then
    execute 'alter table core.compromisos disable trigger trg_audit';
  end if;

  update core.compromisos cmp
     set clase = 'compromiso',
         es_legado = true,
         titulo = coalesce(
           nullif(left(cmp.accion_compromiso, 160), ''),
           cmp.codigo_compromiso
         ),
         descripcion_inicial = coalesce(
           cmp.descripcion_inicial,
           cmp.accion_compromiso
         ),
         descripcion_actual = coalesce(
           cmp.descripcion_actual,
           cmp.accion_compromiso
         ),
         fecha_ultima_actualizacion = coalesce(
           cmp.fecha_ultima_actualizacion,
           cmp.updated_at,
           cmp.created_at,
           now()
         ),
         cadencia_meses = coalesce(cmp.cadencia_meses, 1),
         version = coalesce(cmp.version, 1),
         estado_seguimiento_id = coalesce(
           cmp.estado_seguimiento_id,
           (
             select es.id
               from core.cat_estados_seguimiento es
              where es.codigo = case core.normalizar_ref(ec.codigo)
                when core.normalizar_ref('Vigente_Pendiente') then 'sin_informacion'
                when core.normalizar_ref('Por iniciar')       then 'sin_informacion'
                when core.normalizar_ref('En proceso')        then 'en_proceso'
                when core.normalizar_ref('Vigente_Vencido')   then 'incumplido'
                when core.normalizar_ref('Cumplido')          then 'cumplido'
                when core.normalizar_ref('Desestimado')       then 'desestimado'
                when core.normalizar_ref('Redefinido')        then 'desestimado'
                else 'sin_informacion'
              end
              limit 1
           )
         )
    from core.cat_estados_compromiso ec
   where ec.id = cmp.estado_id;

  if exists (
    select 1 from pg_trigger
     where tgname = 'trg_chk_compromiso'
       and tgrelid = 'core.compromisos'::regclass
  ) then
    execute 'alter table core.compromisos enable trigger trg_chk_compromiso';
  end if;

  if exists (
    select 1 from pg_trigger
     where tgname = 'trg_audit'
       and tgrelid = 'core.compromisos'::regclass
  ) then
    execute 'alter table core.compromisos enable trigger trg_audit';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 4 · Restricciones e índices de core.compromisos
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_clase'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_clase
      check (clase in ('compromiso', 'accion_sensible', 'multisectorial'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_caso_por_clase'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_caso_por_clase
      check (clase <> 'compromiso' or caso_id is not null);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_mesa_multisectorial'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_mesa_multisectorial
      check (clase <> 'multisectorial' or mesa_id is not null);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_cadencia_meses'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_cadencia_meses
      check (cadencia_meses is null or cadencia_meses between 1 and 10);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_cadencia_dias'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_cadencia_dias
      check (cadencia_dias is null or cadencia_dias between 1 and 21);
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_cadencia_por_clase'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_cadencia_por_clase
      check (
        (clase <> 'compromiso' or cadencia_meses is not null)
        and (clase <> 'accion_sensible' or cadencia_dias is not null)
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_madurez_probatoria'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_madurez_probatoria
      check (
        madurez_probatoria is null
        or madurez_probatoria in ('verbal', 'borrador', 'con_evidencia')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_clima_social'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_clima_social
      check (
        clima_social is null
        or clima_social in ('alineado', 'tension_latente', 'cuestionado')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_fuente_tipo'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_fuente_tipo
      check (
        fuente_tipo is null
        or fuente_tipo in ('relatoria', 'ayuda_memoria', 'oficio', 'acta', 'otro')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromisos_version_positiva'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint chk_compromisos_version_positiva
      check (version > 0);
  end if;
end $$;

create index if not exists ix_compromisos_clase
  on core.compromisos (clase)
  where anulado_en is null;
create index if not exists ix_compromisos_estado_seguimiento
  on core.compromisos (estado_seguimiento_id);
create index if not exists ix_compromisos_actualizacion
  on core.compromisos (clase, fecha_ultima_actualizacion);
create index if not exists ix_compromisos_mesa
  on core.compromisos (mesa_id);
create index if not exists ix_compromisos_clima
  on core.compromisos (clima_social)
  where anulado_en is null;

-- -----------------------------------------------------------------------------
-- 5 · Tablas nuevas
-- -----------------------------------------------------------------------------

-- 5.1 · Cortes inmutables de actualización
create table if not exists core.compromiso_actualizaciones (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  version               integer     not null check (version > 0),
  estado_seguimiento_id smallint    not null
                        references core.cat_estados_seguimiento(id),
  titulo                varchar(200),
  descripcion_inicial   text,
  descripcion_actual    text,
  fuente_tipo           varchar(30)
                        check (fuente_tipo is null or fuente_tipo in
                          ('relatoria', 'ayuda_memoria', 'oficio', 'acta', 'otro')),
  fuente_actualizacion  text,
  documento_fuente_id   uuid
                        references core.documentos(id) on delete set null,
  cadencia_meses        smallint
                        check (cadencia_meses is null or cadencia_meses between 1 and 10),
  cadencia_dias         smallint
                        check (cadencia_dias is null or cadencia_dias between 1 and 21),
  madurez_probatoria    varchar(20)
                        check (madurez_probatoria is null or madurez_probatoria in
                          ('verbal', 'borrador', 'con_evidencia')),
  clima_social          varchar(20)
                        check (clima_social is null or clima_social in
                          ('alineado', 'tension_latente', 'cuestionado')),
  clima_social_nota     text,
  hash_contenido        text        not null,
  origen                varchar(20) not null
                        check (origen in
                          ('manual', 'ia', 'propuesta_consolidada', 'migracion')),
  propuesta_id          uuid,
  idempotency_key       text,
  nota                  text,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel),
  unique (compromiso_id, version)
);

comment on table core.compromiso_actualizaciones is
  'Cortes inmutables de actualización de un compromiso. Solo SELECT/INSERT: cada cambio efectivo crea una fila con versión y hash del contenido.';

create unique index if not exists ux_compromiso_actualizaciones_idempotency
  on core.compromiso_actualizaciones (compromiso_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists ix_compromiso_actualizaciones_version
  on core.compromiso_actualizaciones (compromiso_id, version desc);
create index if not exists ix_compromiso_actualizaciones_creado
  on core.compromiso_actualizaciones (compromiso_id, creado_en desc);

-- 5.2 · Propuestas de áreas (extensión interna)
create table if not exists core.compromiso_propuestas (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  formulario_id         uuid
                        references core.compromiso_formularios(id) on delete set null,
  area_id               integer
                        references core.cat_unidades_organicas(id) on delete set null,
  area_texto            varchar(200),
  corte_id              uuid
                        references core.compromiso_actualizaciones(id) on delete set null,
  version_base          integer,
  propuesta             jsonb       not null,
  texto_anterior        text,
  texto_propuesto       text,
  diff                  jsonb,
  estado                varchar(20) not null default 'pendiente'
                        check (estado in
                          ('pendiente', 'aceptada', 'rechazada', 'consolidada', 'conflicto')),
  conflicto_id          uuid,
  reportado_por         varchar(200),
  reportado_por_cargo   varchar(200),
  idempotency_key       text,
  hash_propuesta        text,
  creado_en             timestamptz not null default now(),
  resuelto_por          uuid        references core.usuarios(id) on delete set null,
  resuelto_en           timestamptz,
  nota_resolucion       text,
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel),
  constraint chk_compromiso_propuestas_area
    check (area_id is not null or (area_texto is not null and length(trim(area_texto)) > 0))
);

comment on table core.compromiso_propuestas is
  'Propuestas de actualización enviadas por áreas desde enlaces externos. No escriben el canónico: la OAIPCS las consolida o rechaza.';

create unique index if not exists ux_compromiso_propuestas_idempotency
  on core.compromiso_propuestas (formulario_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists ix_compromiso_propuestas_compromiso_creado
  on core.compromiso_propuestas (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_propuestas_compromiso_estado
  on core.compromiso_propuestas (compromiso_id, estado);
create index if not exists ix_compromiso_propuestas_corte
  on core.compromiso_propuestas (corte_id);
create index if not exists ix_compromiso_propuestas_area
  on core.compromiso_propuestas (area_id);
create index if not exists ix_compromiso_propuestas_formulario
  on core.compromiso_propuestas (formulario_id);

-- 5.3 · Conflictos y mediación (extensión interna)
create table if not exists core.compromiso_conflictos (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  corte_id              uuid
                        references core.compromiso_actualizaciones(id) on delete set null,
  propuesta_ids         uuid[]      not null default '{}'::uuid[],
  tipo                  varchar(20) not null
                        check (tipo in ('contradiccion', 'tardia', 'multiple')),
  resumen               text,
  intereses             jsonb,
  preguntas             jsonb,
  sintesis              text,
  sintesis_propuesta    jsonb,
  estado                varchar(20) not null default 'abierto'
                        check (estado in ('abierto', 'en_mediacion', 'resuelto', 'descartado')),
  modelo                varchar(80),
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  resuelto_por          uuid        references core.usuarios(id) on delete set null,
  resuelto_en           timestamptz,
  resolucion            text,
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_conflictos is
  'Conflictos entre propuestas de áreas y preparación de mediación (intereses, preguntas, síntesis).';

create index if not exists ix_compromiso_conflictos_compromiso_estado
  on core.compromiso_conflictos (compromiso_id, estado);
create index if not exists ix_compromiso_conflictos_compromiso_creado
  on core.compromiso_conflictos (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_conflictos_propuesta_ids
  on core.compromiso_conflictos using gin (propuesta_ids);

-- 5.4 · Vínculos suaves entre compromisos
create table if not exists core.compromiso_vinculos (
  id                    uuid        primary key default gen_random_uuid(),
  origen_id             uuid        not null
                        references core.compromisos(id) on delete cascade,
  destino_id            uuid        not null
                        references core.compromisos(id) on delete cascade,
  tipo                  varchar(20) not null
                        check (tipo in ('deriva_de', 'vinculado_a')),
  nota                  text,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  anulado_en            timestamptz,
  anulado_por           uuid        references core.usuarios(id) on delete set null,
  motivo_anulacion      text,
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel),
  constraint chk_compromiso_vinculos_no_auto
    check (origen_id <> destino_id)
);

comment on table core.compromiso_vinculos is
  'Vínculos suaves deriva_de / vinculado_a entre compromisos de cualquier clase. Baja lógica con anulado_en; sin cascadas de negocio.';

create unique index if not exists ux_compromiso_vinculos_activo
  on core.compromiso_vinculos (origen_id, destino_id, tipo)
  where anulado_en is null;
create index if not exists ix_compromiso_vinculos_origen
  on core.compromiso_vinculos (origen_id);
create index if not exists ix_compromiso_vinculos_destino
  on core.compromiso_vinculos (destino_id);

-- 5.5 · Auditoría de propuestas de IA (extensión interna)
create table if not exists core.compromiso_ia_propuestas (
  id                    uuid        primary key default gen_random_uuid(),
  compromiso_id         uuid        not null
                        references core.compromisos(id) on delete cascade,
  hito_id               uuid
                        references core.hitos_compromiso(id) on delete set null,
  conflicto_id          uuid
                        references core.compromiso_conflictos(id) on delete set null,
  tipo                  varchar(20) not null
                        check (tipo in ('actualizacion', 'hito', 'conflicto', 'mensaje_retorno')),
  entrada               jsonb,
  propuesta             jsonb       not null,
  fuentes               jsonb,
  modelo                varchar(80),
  version_modelo        varchar(40),
  estado                varchar(20) not null default 'borrador'
                        check (estado in ('borrador', 'aprobada', 'rechazada', 'aplicada')),
  aprobado_por          uuid        references core.usuarios(id) on delete set null,
  aprobado_en           timestamptz,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_ia_propuestas is
  'Auditoría de propuestas generadas por IA (o motor determinista). La IA nunca escribe el canónico: el humano aprueba y aplica.';

create index if not exists ix_compromiso_ia_propuestas_compromiso_creado
  on core.compromiso_ia_propuestas (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_ia_propuestas_estado
  on core.compromiso_ia_propuestas (estado);
create index if not exists ix_compromiso_ia_propuestas_conflicto
  on core.compromiso_ia_propuestas (conflicto_id);

-- 5.6 · FKs circulares entre actualizaciones, propuestas y conflictos
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'compromiso_actualizaciones_propuesta_id_fkey'
       and conrelid = 'core.compromiso_actualizaciones'::regclass
  ) then
    alter table core.compromiso_actualizaciones
      add constraint compromiso_actualizaciones_propuesta_id_fkey
      foreign key (propuesta_id)
      references core.compromiso_propuestas(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'compromiso_propuestas_conflicto_id_fkey'
       and conrelid = 'core.compromiso_propuestas'::regclass
  ) then
    alter table core.compromiso_propuestas
      add constraint compromiso_propuestas_conflicto_id_fkey
      foreign key (conflicto_id)
      references core.compromiso_conflictos(id) on delete set null;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6 · Extensiones a hitos e historial
-- -----------------------------------------------------------------------------
alter table core.hitos_compromiso
  add column if not exists madurez_probatoria varchar(20),
  add column if not exists fuente_tipo varchar(30),
  add column if not exists fuente_actualizacion text,
  add column if not exists documento_fuente_id uuid
    references core.documentos(id) on delete set null,
  -- La vista del Anexo 14 (migración 103) ya usa h.unidad_responsable_id.
  -- Se agrega de forma idempotente para bases donde falte.
  add column if not exists unidad_responsable_id integer
    references core.cat_unidades_organicas(id);

comment on column core.hitos_compromiso.madurez_probatoria is
  'Madurez probatoria del hito: verbal, borrador o con_evidencia.';
comment on column core.hitos_compromiso.fuente_tipo is
  'Tipo de fuente verificable del hito.';
comment on column core.hitos_compromiso.fuente_actualizacion is
  'Referencia verificable de la actualización del hito.';
comment on column core.hitos_compromiso.documento_fuente_id is
  'Documento que respalda el hito.';
comment on column core.hitos_compromiso.unidad_responsable_id is
  'Unidad orgánica responsable del hito; si falta, se usa la del compromiso.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_hitos_compromiso_madurez_probatoria'
       and conrelid = 'core.hitos_compromiso'::regclass
  ) then
    alter table core.hitos_compromiso
      add constraint chk_hitos_compromiso_madurez_probatoria
      check (
        madurez_probatoria is null
        or madurez_probatoria in ('verbal', 'borrador', 'con_evidencia')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_hitos_compromiso_fuente_tipo'
       and conrelid = 'core.hitos_compromiso'::regclass
  ) then
    alter table core.hitos_compromiso
      add constraint chk_hitos_compromiso_fuente_tipo
      check (
        fuente_tipo is null
        or fuente_tipo in ('relatoria', 'ayuda_memoria', 'oficio', 'acta', 'otro')
      );
  end if;
end $$;

create index if not exists ix_hitos_compromiso_actualizado
  on core.hitos_compromiso (compromiso_id, actualizado_en desc);

alter table core.hitos_compromiso_estado_historico
  add column if not exists madurez_probatoria varchar(20),
  add column if not exists fuente_tipo varchar(30),
  add column if not exists fuente_actualizacion text,
  add column if not exists documento_fuente_id uuid
    references core.documentos(id) on delete set null;

comment on column core.hitos_compromiso_estado_historico.madurez_probatoria is
  'Snapshot de la madurez probatoria del hito al corte.';
comment on column core.hitos_compromiso_estado_historico.fuente_tipo is
  'Snapshot del tipo de fuente del hito al corte.';
comment on column core.hitos_compromiso_estado_historico.fuente_actualizacion is
  'Snapshot de la fuente del hito al corte.';
comment on column core.hitos_compromiso_estado_historico.documento_fuente_id is
  'Snapshot del documento fuente del hito al corte.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_hitos_hist_madurez_probatoria'
       and conrelid = 'core.hitos_compromiso_estado_historico'::regclass
  ) then
    alter table core.hitos_compromiso_estado_historico
      add constraint chk_hitos_hist_madurez_probatoria
      check (
        madurez_probatoria is null
        or madurez_probatoria in ('verbal', 'borrador', 'con_evidencia')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_hitos_hist_fuente_tipo'
       and conrelid = 'core.hitos_compromiso_estado_historico'::regclass
  ) then
    alter table core.hitos_compromiso_estado_historico
      add constraint chk_hitos_hist_fuente_tipo
      check (
        fuente_tipo is null
        or fuente_tipo in ('relatoria', 'ayuda_memoria', 'oficio', 'acta', 'otro')
      );
  end if;
end $$;

alter table core.hitos_compromiso_estado_historico
  drop constraint if exists hitos_compromiso_estado_historico_hito_id_fecha_corte_key;

create index if not exists ix_hitos_compromiso_estado_historico_registrado
  on core.hitos_compromiso_estado_historico (hito_id, registrado_en desc);

-- Backfill inicial: una fila por hito existente si no tiene historial previo.
-- Se desactiva `trg_sync_hito` para no tocar los hitos durante la siembra.
do $$
declare
  v_aplicada boolean;
begin
  select exists (
    select 1 from core.migracion_log
     where clave = '114_compromisos_tres_clases'
  ) into v_aplicada;

  if v_aplicada then
    return;
  end if;

  if exists (
    select 1 from pg_trigger
     where tgname = 'trg_sync_hito'
       and tgrelid = 'core.hitos_compromiso_estado_historico'::regclass
  ) then
    execute 'alter table core.hitos_compromiso_estado_historico disable trigger trg_sync_hito';
  end if;

  insert into core.hitos_compromiso_estado_historico
    (hito_id, fecha_corte, estado_id, observacion, registrado_por,
     registrado_en, madurez_probatoria, fuente_tipo, fuente_actualizacion,
     documento_fuente_id)
  select h.id,
         coalesce((h.actualizado_en at time zone 'America/Lima')::date, current_date),
         h.estado_id,
         'Estado inicial migrado (114)',
         null,
         coalesce(h.actualizado_en, now()),
         h.madurez_probatoria,
         h.fuente_tipo,
         h.fuente_actualizacion,
         h.documento_fuente_id
    from core.hitos_compromiso h
   where not exists (
     select 1
       from core.hitos_compromiso_estado_historico hist
      where hist.hito_id = h.id
   );

  if exists (
    select 1 from pg_trigger
     where tgname = 'trg_sync_hito'
       and tgrelid = 'core.hitos_compromiso_estado_historico'::regclass
  ) then
    execute 'alter table core.hitos_compromiso_estado_historico enable trigger trg_sync_hito';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 7 · Extensiones a formularios y reportes de avance
-- -----------------------------------------------------------------------------
alter table core.compromiso_formularios
  add column if not exists clase varchar(20) not null default 'compromiso',
  add column if not exists tipo varchar(20) not null default 'avance',
  add column if not exists mesa_id uuid
    references core.mesas_dialogo(id) on delete set null,
  add column if not exists area_id integer
    references core.cat_unidades_organicas(id) on delete set null,
  add column if not exists permite_propuestas boolean not null default false,
  add column if not exists campos_permitidos jsonb,
  add column if not exists token_hash text,
  add column if not exists usos integer not null default 0,
  add column if not exists usos_maximos integer;

alter table core.compromiso_formularios
  alter column token drop not null;

comment on column core.compromiso_formularios.clase is
  'Clase de compromiso a la que apunta el enlace: compromiso, accion_sensible o multisectorial.';
comment on column core.compromiso_formularios.tipo is
  'Tipo de enlace: avance (comportamiento histórico) o multisectorial (propuestas).';
comment on column core.compromiso_formularios.token_hash is
  'SHA-256 del token para enlaces nuevos; el token en claro solo se devuelve una vez.';
comment on column core.compromiso_formularios.permite_propuestas is
  'true para enlaces multisectoriales que reciben propuestas de áreas.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_formularios_clase'
       and conrelid = 'core.compromiso_formularios'::regclass
  ) then
    alter table core.compromiso_formularios
      add constraint chk_compromiso_formularios_clase
      check (clase in ('compromiso', 'accion_sensible', 'multisectorial'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_formularios_tipo'
       and conrelid = 'core.compromiso_formularios'::regclass
  ) then
    alter table core.compromiso_formularios
      add constraint chk_compromiso_formularios_tipo
      check (tipo in ('avance', 'multisectorial'));
  end if;
end $$;

create unique index if not exists ux_compromiso_formularios_token_hash
  on core.compromiso_formularios (token_hash)
  where token_hash is not null;
create index if not exists ix_compromiso_formularios_clase_tipo
  on core.compromiso_formularios (clase, tipo);
create index if not exists ix_compromiso_formularios_mesa
  on core.compromiso_formularios (mesa_id);
create index if not exists ix_compromiso_formularios_area
  on core.compromiso_formularios (area_id);

alter table core.compromiso_avance_reportes
  add column if not exists propuesta_id uuid
    references core.compromiso_propuestas(id) on delete set null,
  add column if not exists corte_id uuid
    references core.compromiso_actualizaciones(id) on delete set null,
  add column if not exists area_id integer
    references core.cat_unidades_organicas(id) on delete set null,
  add column if not exists tipo varchar(20) not null default 'avance',
  add column if not exists diff jsonb,
  add column if not exists clima_social varchar(20),
  add column if not exists madurez_probatoria varchar(20),
  add column if not exists fuente_tipo varchar(30),
  add column if not exists fuente_actualizacion text,
  add column if not exists documento_fuente_id uuid
    references core.documentos(id) on delete set null;

comment on column core.compromiso_avance_reportes.tipo is
  'Tipo de reporte: avance (histórico) o propuesta (multisectorial).';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_avance_reportes_tipo'
       and conrelid = 'core.compromiso_avance_reportes'::regclass
  ) then
    alter table core.compromiso_avance_reportes
      add constraint chk_compromiso_avance_reportes_tipo
      check (tipo in ('avance', 'propuesta'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_avance_reportes_clima'
       and conrelid = 'core.compromiso_avance_reportes'::regclass
  ) then
    alter table core.compromiso_avance_reportes
      add constraint chk_compromiso_avance_reportes_clima
      check (
        clima_social is null
        or clima_social in ('alineado', 'tension_latente', 'cuestionado')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_avance_reportes_madurez'
       and conrelid = 'core.compromiso_avance_reportes'::regclass
  ) then
    alter table core.compromiso_avance_reportes
      add constraint chk_compromiso_avance_reportes_madurez
      check (
        madurez_probatoria is null
        or madurez_probatoria in ('verbal', 'borrador', 'con_evidencia')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_avance_reportes_fuente'
       and conrelid = 'core.compromiso_avance_reportes'::regclass
  ) then
    alter table core.compromiso_avance_reportes
      add constraint chk_compromiso_avance_reportes_fuente
      check (
        fuente_tipo is null
        or fuente_tipo in ('relatoria', 'ayuda_memoria', 'oficio', 'acta', 'otro')
      );
  end if;
end $$;

create index if not exists ix_compromiso_avance_reportes_compromiso_creado
  on core.compromiso_avance_reportes (compromiso_id, creado_en desc);
create index if not exists ix_compromiso_avance_reportes_propuesta
  on core.compromiso_avance_reportes (propuesta_id);

-- -----------------------------------------------------------------------------
-- 8 · Funciones de mapeo de estados y trigger de seguimiento
-- -----------------------------------------------------------------------------
create or replace function core.estado_seguimiento_desde_legado(p_estado_id smallint)
returns smallint
language sql
stable
as $function$
  select coalesce(
    (
      select es.id
        from core.cat_estados_seguimiento es
        join core.cat_estados_compromiso ec on ec.id = p_estado_id
       where es.codigo = case core.normalizar_ref(ec.codigo)
         when core.normalizar_ref('Vigente_Pendiente') then 'sin_informacion'
         when core.normalizar_ref('Por iniciar')       then 'sin_informacion'
         when core.normalizar_ref('En proceso')        then 'en_proceso'
         when core.normalizar_ref('Vigente_Vencido')   then 'incumplido'
         when core.normalizar_ref('Cumplido')          then 'cumplido'
         when core.normalizar_ref('Desestimado')       then 'desestimado'
         when core.normalizar_ref('Redefinido')        then 'desestimado'
         else 'sin_informacion'
       end
       limit 1
    ),
    1
  );
$function$;

comment on function core.estado_seguimiento_desde_legado(smallint) is
  'Traduce un estado legado de core.cat_estados_compromiso al estado de seguimiento de 5 valores.';

create or replace function core.estado_legado_desde_seguimiento(p_estado_seguimiento_id smallint)
returns smallint
language sql
stable
as $function$
  select coalesce(
    (
      select ec.id
        from core.cat_estados_compromiso ec
        join core.cat_estados_seguimiento es on es.id = p_estado_seguimiento_id
       where (
         es.codigo in ('sin_informacion', 'en_proceso')
         and core.normalizar_ref(ec.codigo) in (
           core.normalizar_ref('Vigente_Pendiente'),
           core.normalizar_ref('Por iniciar'),
           core.normalizar_ref('En proceso')
         )
       )
       or (
         es.codigo = 'incumplido'
         and core.normalizar_ref(ec.codigo) = core.normalizar_ref('Vigente_Vencido')
       )
       or (
         es.codigo = 'cumplido'
         and core.normalizar_ref(ec.codigo) = core.normalizar_ref('Cumplido')
       )
       or (
         es.codigo = 'desestimado'
         and core.normalizar_ref(ec.codigo) in (
           core.normalizar_ref('Desestimado'),
           core.normalizar_ref('Redefinido')
         )
       )
       order by ec.id
       limit 1
    ),
    1
  );
$function$;

comment on function core.estado_legado_desde_seguimiento(smallint) is
  'Traduce un estado de seguimiento de 5 valores al espejo legado de core.cat_estados_compromiso.';

-- El cierre como Cumplido sigue exigiendo evidencia; la fuente verificable de
-- la actualización (texto o documento) satisface la regla del Protocolo.
-- La regla se alinea con `validarFuente` de
-- `lib/db/repos/commitments-reglas.ts`:
--   · `es_legado=true` queda exento hasta su primera actualización efectiva;
--   · `compromiso`/`multisectorial`: estado sustantivo exige fuente;
--   · `accion_sensible`: solo `con_evidencia` exige fuente.
create or replace function core.chk_compromiso()
returns trigger
language plpgsql
as $function$
declare
  v_cod text;
  v_clase text;
  v_estado text;
  v_tiene_fuente boolean;
  v_efectivo boolean := false;
begin
  select codigo into v_cod from core.cat_estados_compromiso where id = new.estado_id;

  -- es_legado: exento hasta su primera actualización efectiva. Si la
  -- actualización es efectiva, se marca es_legado=false y se aplica la regla.
  if coalesce(new.es_legado, false) and tg_op = 'UPDATE' then
    v_efectivo :=
      new.estado_seguimiento_id is distinct from old.estado_seguimiento_id
      or new.estado_id is distinct from old.estado_id
      or new.titulo is distinct from old.titulo
      or new.descripcion_inicial is distinct from old.descripcion_inicial
      or new.descripcion_actual is distinct from old.descripcion_actual
      or new.fuente_tipo is distinct from old.fuente_tipo
      or new.fuente_actualizacion is distinct from old.fuente_actualizacion
      or new.documento_fuente_id is distinct from old.documento_fuente_id
      or new.cadencia_meses is distinct from old.cadencia_meses
      or new.cadencia_dias is distinct from old.cadencia_dias
      or new.madurez_probatoria is distinct from old.madurez_probatoria
      or new.clima_social is distinct from old.clima_social
      or new.clima_social_nota is distinct from old.clima_social_nota;
    if v_efectivo then
      new.es_legado := false;
    end if;
  end if;

  if not coalesce(new.es_legado, false) then
    v_clase := coalesce(new.clase, 'compromiso');
    select es.codigo
      into v_estado
      from core.cat_estados_seguimiento es
     where es.id = coalesce(
       new.estado_seguimiento_id,
       core.estado_seguimiento_desde_legado(new.estado_id)
     );
    v_tiene_fuente :=
      nullif(btrim(coalesce(new.fuente_actualizacion, '')), '') is not null
      or new.documento_fuente_id is not null;

    if v_clase = 'accion_sensible' then
      if new.madurez_probatoria = 'con_evidencia' and not v_tiene_fuente then
        raise exception 'Acción sensible % con madurez «con_evidencia» exige fuente verificable o documento fuente', new.codigo_compromiso;
      end if;
    elsif v_estado in ('en_proceso', 'incumplido', 'cumplido', 'desestimado')
          and not v_tiene_fuente then
      raise exception 'Compromiso % en estado % exige fuente verificable (relatoría, ayuda memoria, oficio o acta)', new.codigo_compromiso, v_estado;
    end if;
  end if;

  if v_cod = 'Redefinido' and not exists (select 1 from core.compromisos x where x.redefinido_de_id = new.id) and tg_op = 'UPDATE' then
    null;  -- la fila sucesora se inserta después; la unicidad la garantiza UNIQUE(redefinido_de_id)
  end if;
  return new;
end $function$;

create or replace function core.fn_compromisos_seguimiento()
returns trigger
language plpgsql
as $function$
declare
  v_efectivo boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.estado_seguimiento_id is null then
      new.estado_seguimiento_id := core.estado_seguimiento_desde_legado(new.estado_id);
    else
      new.estado_id := core.estado_legado_desde_seguimiento(new.estado_seguimiento_id);
    end if;
    if new.fecha_ultima_actualizacion is null then
      new.fecha_ultima_actualizacion := now();
    end if;
    if new.version is null or new.version < 1 then
      new.version := 1;
    end if;
    return new;
  end if;

  -- UPDATE: sincroniza el espejo legado y el estado de seguimiento.
  if new.estado_seguimiento_id is distinct from old.estado_seguimiento_id then
    new.estado_id := core.estado_legado_desde_seguimiento(new.estado_seguimiento_id);
  elsif new.estado_id is distinct from old.estado_id then
    new.estado_seguimiento_id := core.estado_seguimiento_desde_legado(new.estado_id);
  elsif new.estado_seguimiento_id is null then
    new.estado_seguimiento_id := core.estado_seguimiento_desde_legado(new.estado_id);
  end if;

  -- Campos efectivos: solo ellos mueven fecha_ultima_actualizacion y version.
  v_efectivo :=
    new.estado_seguimiento_id is distinct from old.estado_seguimiento_id
    or new.titulo is distinct from old.titulo
    or new.descripcion_inicial is distinct from old.descripcion_inicial
    or new.descripcion_actual is distinct from old.descripcion_actual
    or new.fuente_tipo is distinct from old.fuente_tipo
    or new.fuente_actualizacion is distinct from old.fuente_actualizacion
    or new.documento_fuente_id is distinct from old.documento_fuente_id
    or new.cadencia_meses is distinct from old.cadencia_meses
    or new.cadencia_dias is distinct from old.cadencia_dias
    or new.madurez_probatoria is distinct from old.madurez_probatoria
    or new.clima_social is distinct from old.clima_social
    or new.clima_social_nota is distinct from old.clima_social_nota;

  if v_efectivo then
    new.fecha_ultima_actualizacion := now();
    new.version := coalesce(old.version, 0) + 1;
    -- La primera actualización efectiva de una fila legada deja de serlo.
    if coalesce(old.es_legado, false) then
      new.es_legado := false;
    end if;
  else
    new.fecha_ultima_actualizacion := old.fecha_ultima_actualizacion;
    new.version := old.version;
  end if;

  return new;
end
$function$;

comment on function core.fn_compromisos_seguimiento() is
  'Sincroniza estado_seguimiento_id/estado_id y mueve fecha_ultima_actualizacion y version solo ante cambios efectivos (migración 114).';

drop trigger if exists tg_compromisos_seguimiento on core.compromisos;
create trigger tg_compromisos_seguimiento
  before insert or update on core.compromisos
  for each row
  execute function core.fn_compromisos_seguimiento();

-- Al insertar una propuesta asociada a un conflicto, agrega su id a
-- `compromiso_conflictos.propuesta_ids`. SECURITY DEFINER para que el flujo
-- público (`servicio_agente`) pueda actualizar el conflicto sin saltarse la
-- RLS restrictiva `r_sin_update_servicio`.
create or replace function core.fn_compromiso_propuesta_conflicto()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, core
as $function$
begin
  if new.conflicto_id is not null then
    update core.compromiso_conflictos
       set propuesta_ids = array_append(
             coalesce(propuesta_ids, '{}'::uuid[]),
             new.id
           )
     where id = new.conflicto_id
       and compromiso_id = new.compromiso_id
       and not (new.id = any(coalesce(propuesta_ids, '{}'::uuid[])));
  end if;
  return new;
end
$function$;

comment on function core.fn_compromiso_propuesta_conflicto() is
  'Agrega la propuesta recién insertada a propuesta_ids del conflicto asociado (SECURITY DEFINER para el flujo público).';

drop trigger if exists tg_compromiso_propuesta_conflicto on core.compromiso_propuestas;
create trigger tg_compromiso_propuesta_conflicto
  after insert or update of conflicto_id on core.compromiso_propuestas
  for each row
  execute function core.fn_compromiso_propuesta_conflicto();

-- -----------------------------------------------------------------------------
-- 9 · RLS y privilegios
-- -----------------------------------------------------------------------------

-- 9.1 · Catálogo de estados de seguimiento
alter table core.cat_estados_seguimiento enable row level security;
alter table core.cat_estados_seguimiento force row level security;

drop policy if exists p_select on core.cat_estados_seguimiento;
create policy p_select on core.cat_estados_seguimiento
  as permissive for select to public
  using (true);

drop policy if exists p_update on core.cat_estados_seguimiento;
create policy p_update on core.cat_estados_seguimiento
  as permissive for update to public
  using (core.rol_actual() = 'administrador')
  with check (core.rol_actual() = 'administrador');

-- 9.2 · Cortes inmutables: solo SELECT e INSERT
alter table core.compromiso_actualizaciones enable row level security;
alter table core.compromiso_actualizaciones force row level security;

drop policy if exists p_clasificacion on core.compromiso_actualizaciones;
create policy p_clasificacion on core.compromiso_actualizaciones
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_insert on core.compromiso_actualizaciones;
create policy p_insert on core.compromiso_actualizaciones
  as permissive for insert to public
  with check (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  );

drop policy if exists r_rol_insert on core.compromiso_actualizaciones;
create policy r_rol_insert on core.compromiso_actualizaciones
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_herencia on core.compromiso_actualizaciones;
create policy r_herencia on core.compromiso_actualizaciones
  as restrictive
  using (
    exists (
      select 1
        from core.compromisos hp
       where hp.id = compromiso_id
         and hp.nivel_clasificacion <= core.clasificacion_max()
    )
  );

-- 9.3 · Propuestas y conflictos: SELECT/INSERT/UPDATE, sin DELETE
do $$
declare
  t text;
begin
  foreach t in array array['compromiso_propuestas', 'compromiso_conflictos']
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
      'using (exists (select 1 from core.compromisos hp where hp.id = compromiso_id and hp.nivel_clasificacion <= core.clasificacion_max()))', t);

    execute format('drop policy if exists r_sin_update_servicio on core.%I', t);
    execute format(
      'create policy r_sin_update_servicio on core.%I as restrictive for update to public '
      'using (core.rol_actual() <> ''servicio_agente'') '
      'with check (core.rol_actual() <> ''servicio_agente'')', t);
  end loop;
end $$;

-- 9.4 · Vínculos: SELECT/INSERT/UPDATE (baja lógica), sin DELETE
alter table core.compromiso_vinculos enable row level security;
alter table core.compromiso_vinculos force row level security;

drop policy if exists p_clasificacion on core.compromiso_vinculos;
create policy p_clasificacion on core.compromiso_vinculos
  as permissive for select to public
  using (
    nivel_clasificacion <= core.clasificacion_max()
    and anulado_en is null
  );

drop policy if exists p_insert on core.compromiso_vinculos;
create policy p_insert on core.compromiso_vinculos
  as permissive for insert to public
  with check (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  );

drop policy if exists p_update on core.compromiso_vinculos;
create policy p_update on core.compromiso_vinculos
  as permissive for update to public
  using (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  )
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on core.compromiso_vinculos;
create policy r_rol_insert on core.compromiso_vinculos
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.compromiso_vinculos;
create policy r_rol_update on core.compromiso_vinculos
  as restrictive for update to public
  using (core.puede_editar())
  with check (core.puede_editar());

drop policy if exists r_herencia on core.compromiso_vinculos;
create policy r_herencia on core.compromiso_vinculos
  as restrictive
  using (
    exists (
      select 1
        from core.compromisos hp
       where hp.id = origen_id
         and hp.nivel_clasificacion <= core.clasificacion_max()
    )
    and exists (
      select 1
        from core.compromisos hp
       where hp.id = destino_id
         and hp.nivel_clasificacion <= core.clasificacion_max()
    )
  );

-- 9.5 · Auditoría de IA: SELECT/INSERT/UPDATE, sin DELETE
alter table core.compromiso_ia_propuestas enable row level security;
alter table core.compromiso_ia_propuestas force row level security;

drop policy if exists p_clasificacion on core.compromiso_ia_propuestas;
create policy p_clasificacion on core.compromiso_ia_propuestas
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_insert on core.compromiso_ia_propuestas;
create policy p_insert on core.compromiso_ia_propuestas
  as permissive for insert to public
  with check (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  );

drop policy if exists p_update on core.compromiso_ia_propuestas;
create policy p_update on core.compromiso_ia_propuestas
  as permissive for update to public
  using (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  )
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on core.compromiso_ia_propuestas;
create policy r_rol_insert on core.compromiso_ia_propuestas
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.compromiso_ia_propuestas;
create policy r_rol_update on core.compromiso_ia_propuestas
  as restrictive for update to public
  using (core.puede_editar())
  with check (core.puede_editar());

drop policy if exists r_herencia on core.compromiso_ia_propuestas;
create policy r_herencia on core.compromiso_ia_propuestas
  as restrictive
  using (
    exists (
      select 1
        from core.compromisos hp
       where hp.id = compromiso_id
         and hp.nivel_clasificacion <= core.clasificacion_max()
    )
  );

-- 9.6 · Endurecimiento del rol de servicio público
drop policy if exists r_sin_update_servicio on core.compromisos;
create policy r_sin_update_servicio on core.compromisos
  as restrictive for update to public
  using (core.rol_actual() <> 'servicio_agente')
  with check (core.rol_actual() <> 'servicio_agente');

-- 9.7 · Privilegios para avisa_app
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, update on core.cat_estados_seguimiento to avisa_app';
    execute 'grant select, insert on core.compromiso_actualizaciones to avisa_app';
    execute 'grant select, insert, update on core.compromiso_propuestas to avisa_app';
    execute 'grant select, insert, update on core.compromiso_conflictos to avisa_app';
    execute 'grant select, insert, update on core.compromiso_vinculos to avisa_app';
    execute 'grant select, insert, update on core.compromiso_ia_propuestas to avisa_app';
    execute 'grant select on analytics.vw_anexo_14_seguimiento_compromisos to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 114';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 10 · Vistas
-- -----------------------------------------------------------------------------

-- 10.1 · Anexo 14: mismas columnas, orden y tipos; solo se filtra la clase.
create or replace view analytics.vw_anexo_14_seguimiento_compromisos as
SELECT c.codigo_compromiso,
    cs.codigo_caso,
    ( SELECT string_agg(DISTINCT g.region::text, ', '::text) AS string_agg
           FROM core.compromiso_distritos cd
             JOIN analytics.vw_geo_distrito g ON g.distrito_id = cd.distrito_id
          WHERE cd.compromiso_id = c.id) AS region,
    ( SELECT string_agg(DISTINCT g.provincia::text, ', '::text) AS string_agg
           FROM core.compromiso_distritos cd
             JOIN analytics.vw_geo_distrito g ON g.distrito_id = cd.distrito_id
          WHERE cd.compromiso_id = c.id) AS provincia,
    ( SELECT string_agg(DISTINCT g.distrito::text, ', '::text) AS string_agg
           FROM core.compromiso_distritos cd
             JOIN analytics.vw_geo_distrito g ON g.distrito_id = cd.distrito_id
          WHERE cd.compromiso_id = c.id) AS distrito,
    al.codigo AS alcance_geografico,
    td.nombre AS documento_origen,
    c.fecha_inicio,
    c.accion_compromiso,
    uo.siglas AS area_responsable,
    h.codigo_hito,
    h.descripcion_hito AS hito,
    eh.codigo AS estado_hito,
        CASE eh.codigo
            WHEN 'Cumplido'::text THEN 'VERDE'::text
            WHEN 'Desestimado'::text THEN 'VERDE'::text
            WHEN 'Vencido'::text THEN 'ROJO'::text
            ELSE 'AMARILLO'::text
        END AS semaforo,
    NULL::date AS fecha_planificada,
    NULL::date AS fecha_real
   FROM core.compromisos c
     JOIN core.casos cs ON cs.id = c.caso_id
     LEFT JOIN core.hitos_compromiso h ON h.compromiso_id = c.id AND h.anulado_en IS NULL
     JOIN core.cat_unidades_organicas uo ON uo.id = COALESCE(h.unidad_responsable_id, c.unidad_responsable_id)
     LEFT JOIN core.cat_alcances_geograficos al ON al.id = c.alcance_id
     LEFT JOIN core.documentos dc ON dc.id = c.documento_origen_id
     LEFT JOIN core.cat_tipos_documento td ON td.id = dc.tipo_id
     LEFT JOIN core.cat_estados_hito eh ON eh.id = h.estado_id
  WHERE c.clase = 'compromiso';

grant select on analytics.vw_anexo_14_seguimiento_compromisos to avisa_app;

-- 10.2 · Vista operativa de alertas de actualización
create or replace view analytics.vw_compromisos_alertas_actualizacion
with (security_invoker = true) as
with base as (
  select
    c.id as compromiso_id,
    c.codigo_compromiso,
    c.clase,
    c.titulo,
    es.codigo as estado_seguimiento,
    c.fecha_ultima_actualizacion,
    greatest(c.fecha_ultima_actualizacion, hm.max_actualizado)
      as fecha_ultima_actualizacion_efectiva,
    c.cadencia_meses,
    c.cadencia_dias,
    c.clima_social,
    c.madurez_probatoria,
    c.priorizado,
    c.unidad_responsable_id,
    uo.siglas as unidad_siglas,
    c.mesa_id
  from core.compromisos c
  left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
  left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
  left join lateral (
    select max(h.actualizado_en) as max_actualizado
      from core.hitos_compromiso h
     where h.compromiso_id = c.id
       and h.anulado_en is null
  ) hm on true
  where c.anulado_en is null
)
select
  b.compromiso_id,
  b.codigo_compromiso,
  b.clase,
  b.titulo,
  b.estado_seguimiento,
  b.fecha_ultima_actualizacion,
  b.fecha_ultima_actualizacion_efectiva,
  b.cadencia_meses,
  b.cadencia_dias,
  case
    when b.fecha_ultima_actualizacion_efectiva is null then null
    else greatest(
      0,
      floor(
        extract(epoch from (now() - b.fecha_ultima_actualizacion_efectiva)) / 86400
      )
    )::int
  end as dias_sin_actualizacion,
  case
    when b.clase = 'accion_sensible' then
      coalesce(
        case
          when b.fecha_ultima_actualizacion_efectiva is null then false
          else greatest(
            0,
            floor(
              extract(epoch from (now() - b.fecha_ultima_actualizacion_efectiva)) / 86400
            )
          )::int >= coalesce(b.cadencia_dias, 21)
        end,
        false
      )
    else
      coalesce(
        b.fecha_ultima_actualizacion_efectiva
          + make_interval(months => coalesce(b.cadencia_meses, 1)::int)
          <= now(),
        false
      )
  end as alerta_actualizacion,
  b.clima_social,
  b.madurez_probatoria,
  b.priorizado,
  b.unidad_responsable_id,
  b.unidad_siglas,
  b.mesa_id
from base b;

comment on view analytics.vw_compromisos_alertas_actualizacion is
  'Vista operativa de alertas de cadencia por clase. security_invoker: aplica la RLS de core.compromisos.';

grant select on analytics.vw_compromisos_alertas_actualizacion to avisa_app;

-- -----------------------------------------------------------------------------
-- 11 · Registro de la migración
-- -----------------------------------------------------------------------------
insert into core.migracion_log (clave)
values ('114_compromisos_tres_clases')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- ADVERTENCIA: los datos de negocio migrados a estado_seguimiento_id y los
-- cortes de compromiso_actualizaciones no se recuperan si se borran.
--
-- begin;
-- drop view if exists analytics.vw_compromisos_alertas_actualizacion;
-- -- Restaurar la vista del Anexo 14 sin el filtro de clase (definición de 103).
-- drop trigger if exists tg_compromisos_seguimiento on core.compromisos;
-- drop function if exists core.fn_compromisos_seguimiento();
-- drop function if exists core.estado_legado_desde_seguimiento(smallint);
-- drop function if exists core.estado_seguimiento_desde_legado(smallint);
-- drop table if exists core.compromiso_ia_propuestas;
-- drop table if exists core.compromiso_vinculos;
-- drop table if exists core.compromiso_conflictos;
-- drop table if exists core.compromiso_propuestas;
-- drop table if exists core.compromiso_actualizaciones;
-- alter table core.compromisos drop constraint if exists chk_compromisos_clase;
-- ... (resto de restricciones, columnas e índices)
-- delete from core.migracion_log where clave = '114_compromisos_tres_clases';
-- commit;
