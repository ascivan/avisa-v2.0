-- =============================================================================
-- 121 · Compromisos: nueva tipología de intervención y reportes de clima social
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- El rediseño del formulario de compromisos reemplaza la tipología histórica
-- (`Actividad`, `PIP`) por tres categorías estandarizadas aplicables a
-- compromisos y acciones sensibles:
--   · Articulación y gestión
--   · Regulación y normativa
--   · Proyectos e intervenciones
--
-- Además, el modal de compromiso necesita vincular reportes de clima social
-- (`core.documentos` de tipo `clima_social_general` / `clima_social_focalizado`)
-- y guardar el nivel de riesgo derivado de su contenido.
--
-- QUÉ HACE
-- --------
--   0. Amplía `core.compromisos.tipo_compromiso` (varchar(10) → varchar(80))
--      y `core.cat_tipos_compromiso.codigo` (varchar(20) → varchar(80)).
--   1. Migra `core.compromisos.tipo_compromiso`:
--        Actividad → Articulación y gestión
--        PIP       → Proyectos e intervenciones
--      y actualiza el CHECK `compromisos_tipo_compromiso_check`.
--   2. Actualiza `core.cat_tipos_compromiso` conservando los ids existentes
--      (1 → Articulación y gestión, 2 → Proyectos e intervenciones) y añade
--      Regulación y normativa.
--   3. Crea `core.compromiso_clima_reportes` con índice único parcial por
--      (compromiso_id, documento_id) activo.
--   4. Aplica RLS y privilegios para `avisa_app` / `avisa_api` como la 115.
--   5. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: updates condicionales, `if not exists`, `on conflict do nothing`.
-- · No borra datos: conserva los ids del catálogo y sólo renombra las filas
--   históricas cuando el destino aún no existe.
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- 0 · Ampliar columnas para las nuevas categorías ----------------------------
-- `core.compromisos.tipo_compromiso` es varchar(10) y
-- `core.cat_tipos_compromiso.codigo` es varchar(20); las categorías nuevas
-- superan ambos límites.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'compromisos'
       and column_name = 'tipo_compromiso'
       and character_maximum_length is not null
       and character_maximum_length < 80
  ) then
    alter table core.compromisos
      alter column tipo_compromiso type varchar(80);
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'cat_tipos_compromiso'
       and column_name = 'codigo'
       and character_maximum_length is not null
       and character_maximum_length < 80
  ) then
    alter table core.cat_tipos_compromiso
      alter column codigo type varchar(80);
  end if;
end $$;

-- 1 · Datos existentes de compromisos ----------------------------------------
-- El CHECK histórico sólo admite Actividad/PIP; se retira antes de migrar y se
-- vuelve a crear al final con las tres categorías nuevas.
alter table core.compromisos
  drop constraint if exists compromisos_tipo_compromiso_check;

update core.compromisos
   set tipo_compromiso = 'Articulación y gestión'
 where tipo_compromiso in ('Actividad', 'actividad');

update core.compromisos
   set tipo_compromiso = 'Proyectos e intervenciones'
 where tipo_compromiso in ('PIP', 'pip');

alter table core.compromisos
  add constraint compromisos_tipo_compromiso_check
  check (tipo_compromiso in (
    'Articulación y gestión',
    'Regulación y normativa',
    'Proyectos e intervenciones'
  ));

-- 2 · Catálogo de tipos de compromiso ----------------------------------------
do $$
begin
  -- Actividad → Articulación y gestión (conserva el id si no hay colisión).
  if exists (
    select 1 from core.cat_tipos_compromiso
     where codigo in ('Actividad', 'actividad') or nombre in ('Actividad', 'actividad')
  ) then
    if exists (
      select 1 from core.cat_tipos_compromiso
       where codigo = 'Articulación y gestión'
    ) then
      delete from core.cat_tipos_compromiso
       where codigo in ('Actividad', 'actividad') or nombre in ('Actividad', 'actividad');
    else
      update core.cat_tipos_compromiso
         set codigo = 'Articulación y gestión',
             nombre = 'Articulación y gestión'
       where codigo in ('Actividad', 'actividad') or nombre in ('Actividad', 'actividad');
    end if;
  end if;

  -- PIP → Proyectos e intervenciones.
  if exists (
    select 1 from core.cat_tipos_compromiso
     where codigo in ('PIP', 'pip') or nombre in ('PIP', 'pip')
  ) then
    if exists (
      select 1 from core.cat_tipos_compromiso
       where codigo = 'Proyectos e intervenciones'
    ) then
      delete from core.cat_tipos_compromiso
       where codigo in ('PIP', 'pip') or nombre in ('PIP', 'pip');
    else
      update core.cat_tipos_compromiso
         set codigo = 'Proyectos e intervenciones',
             nombre = 'Proyectos e intervenciones'
       where codigo in ('PIP', 'pip') or nombre in ('PIP', 'pip');
    end if;
  end if;
end $$;

-- Asegura las tres categorías (idempotente; asigna ids libres si faltan).
insert into core.cat_tipos_compromiso (id, codigo, nombre)
select (select coalesce(max(id), 0) from core.cat_tipos_compromiso)
         + row_number() over (order by v.codigo),
       v.codigo,
       v.codigo
  from (values
    ('Articulación y gestión'),
    ('Regulación y normativa'),
    ('Proyectos e intervenciones')
  ) as v(codigo)
 where not exists (
   select 1 from core.cat_tipos_compromiso t where t.codigo = v.codigo
 )
on conflict (codigo) do nothing;

-- 3 · Tabla de reportes de clima social vinculados al compromiso -------------
create table if not exists core.compromiso_clima_reportes (
  id                  uuid        primary key default gen_random_uuid(),
  compromiso_id       uuid        not null
                      references core.compromisos(id) on delete cascade,
  documento_id        uuid        not null
                      references core.documentos(id) on delete cascade,
  nivel_riesgo        varchar(10)
                      constraint chk_compromiso_clima_reportes_nivel_riesgo
                      check (nivel_riesgo is null
                             or nivel_riesgo in ('bajo', 'medio', 'alto')),
  creado_por          uuid        references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  anulado_en          timestamptz,
  anulado_por         uuid        references core.usuarios(id) on delete set null,
  motivo_anulacion    text,
  nivel_clasificacion smallint    not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_clima_reportes is
  'Vínculo entre un compromiso y los reportes de clima social (core.documentos) que lo sustentan.';

comment on column core.compromiso_clima_reportes.nivel_riesgo is
  'Nivel de riesgo derivado del contenido del reporte: bajo, medio o alto (NULL si no se pudo determinar).';

-- Guarda por si la tabla ya existía sin el CHECK.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_clima_reportes_nivel_riesgo'
       and conrelid = 'core.compromiso_clima_reportes'::regclass
  ) then
    alter table core.compromiso_clima_reportes
      add constraint chk_compromiso_clima_reportes_nivel_riesgo
      check (nivel_riesgo is null
             or nivel_riesgo in ('bajo', 'medio', 'alto'));
  end if;
end $$;

create unique index if not exists ux_compromiso_clima_reportes_activo
  on core.compromiso_clima_reportes (compromiso_id, documento_id)
  where anulado_en is null;

create index if not exists ix_compromiso_clima_reportes_compromiso
  on core.compromiso_clima_reportes (compromiso_id);

create index if not exists ix_compromiso_clima_reportes_documento
  on core.compromiso_clima_reportes (documento_id);

-- 4 · RLS y privilegios (mismas políticas de la 115) -------------------------
alter table core.compromiso_clima_reportes enable row level security;
alter table core.compromiso_clima_reportes force row level security;

drop policy if exists p_clasificacion on core.compromiso_clima_reportes;
create policy p_clasificacion on core.compromiso_clima_reportes
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max() and anulado_en is null);

drop policy if exists p_insert on core.compromiso_clima_reportes;
create policy p_insert on core.compromiso_clima_reportes
  as permissive for insert to public
  with check (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_update on core.compromiso_clima_reportes;
create policy p_update on core.compromiso_clima_reportes
  as permissive for update to public
  using (core.clasificacion_max() >= 2 and nivel_clasificacion <= core.clasificacion_max())
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on core.compromiso_clima_reportes;
create policy r_rol_insert on core.compromiso_clima_reportes
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.compromiso_clima_reportes;
create policy r_rol_update on core.compromiso_clima_reportes
  as restrictive for update to public
  using (core.puede_editar()) with check (core.puede_editar());

drop policy if exists r_herencia on core.compromiso_clima_reportes;
create policy r_herencia on core.compromiso_clima_reportes
  as restrictive
  using (exists (
    select 1 from core.compromisos hp
     where hp.id = compromiso_id
       and hp.nivel_clasificacion <= core.clasificacion_max()
  ));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, insert, update on core.compromiso_clima_reportes to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 121';
  end if;
  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    execute 'grant select, insert, update on core.compromiso_clima_reportes to avisa_api';
  end if;
end $$;

-- 5 · Registro ---------------------------------------------------------------
insert into core.migracion_log (clave, aplicada_en)
values ('121_compromisos_tipologia_clima', now())
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- ADVERTENCIA: los vínculos de clima social no se recuperan si se borra la tabla.
-- begin;
-- drop table if exists core.compromiso_clima_reportes;
-- update core.compromisos set tipo_compromiso = 'Actividad'
--  where tipo_compromiso = 'Articulación y gestión';
-- update core.compromisos set tipo_compromiso = 'PIP'
--  where tipo_compromiso = 'Proyectos e intervenciones';
-- delete from core.cat_tipos_compromiso where codigo = 'Regulación y normativa';
-- update core.cat_tipos_compromiso set codigo = 'Actividad', nombre = 'Actividad'
--  where codigo = 'Articulación y gestión';
-- update core.cat_tipos_compromiso set codigo = 'PIP', nombre = 'PIP'
--  where codigo = 'Proyectos e intervenciones';
-- delete from core.migracion_log where clave = '121_compromisos_tipologia_clima';
-- commit;
