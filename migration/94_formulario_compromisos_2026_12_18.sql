-- =============================================================================
-- 94 · Formulario público de avance de compromisos
--
-- Fecha: 2026-12-18
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- El módulo de Compromisos necesita compartir un enlace con las áreas
-- responsables para que informen el avance de sus hitos. El enlace es una
-- capacidad bearer (token aleatorio) que abre un formulario público; lo que
-- se registra allí es un **reporte de avance**, no un cambio directo del
-- estado del hito: el sectorista OAIPCS sigue siendo el único rol que valida
-- y escribe el estado en el sistema.
--
-- QUÉ AÑADE
--   1. core.compromiso_formularios: enlaces compartidos con su alcance
--      (filtros) y vigencia.
--   2. core.compromiso_avance_reportes: respuestas del formulario, por
--      compromiso y por hito.
--   3. core.hitos_compromiso.actualizado_en / actualizado_por: marcas
--      automáticas de la última actualización del hito.
--
-- SEGURIDAD
--   · Las dos tablas nuevas llevan RLS por clasificación y por capacidad,
--     igual que el resto de core.
--   · El endpoint público valida el token y consulta con el rol de servicio
--     `servicio_agente` (puede_crear = true, max_clasificacion = 3); nunca
--     eleva privilegios ni expone filas fuera del alcance del formulario.
--   · El token se genera en la API con 32 bytes aleatorios y no se guarda en
--     claro en ningún log.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1 · Enlaces compartidos
-- -----------------------------------------------------------------------------
create table if not exists core.compromiso_formularios (
  id                  uuid primary key default gen_random_uuid(),
  token               text not null unique,
  titulo              text not null default 'Formulario de avance de compromisos',
  filtros             jsonb not null default '{}'::jsonb,
  creado_por          uuid references core.usuarios(id) on delete set null,
  creado_en           timestamptz not null default now(),
  expira_en           timestamptz,
  activo              boolean not null default true,
  nivel_clasificacion smallint not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_formularios is
  'Enlaces compartidos para que las áreas responsables informen avances de compromisos. El token es la capacidad de acceso al formulario público.';

comment on column core.compromiso_formularios.filtros is
  'Alcance del formulario en el mismo vocabulario que GET /api/v1/commitments (unidad, mesa, estado, q, region, tematica, tab, origen).';

create index if not exists ix_compromiso_formularios_token
  on core.compromiso_formularios (token);
create index if not exists ix_compromiso_formularios_creado
  on core.compromiso_formularios (creado_en desc);

-- -----------------------------------------------------------------------------
-- 2 · Reportes de avance enviados desde el formulario
-- -----------------------------------------------------------------------------
create table if not exists core.compromiso_avance_reportes (
  id                  uuid primary key default gen_random_uuid(),
  formulario_id       uuid not null
                      references core.compromiso_formularios(id) on delete cascade,
  compromiso_id       uuid not null
                      references core.compromisos(id) on delete cascade,
  hito_id             uuid
                      references core.hitos_compromiso(id) on delete cascade,
  estado_reportado    text
                      check (estado_reportado in ('Pendiente','Vencido','Cumplido','Desestimado')),
  comentario          text,
  reportado_por       text,
  reportado_por_cargo text,
  creado_en           timestamptz not null default now(),
  nivel_clasificacion smallint not null default 2
                      references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_avance_reportes is
  'Reportes de avance enviados desde un formulario compartido. No modifican el estado del hito: quedan a la espera de que el sectorista OAIPCS los valide y registre el estado.';

create index if not exists ix_compromiso_avance_reportes_formulario
  on core.compromiso_avance_reportes (formulario_id, creado_en desc);
create index if not exists ix_compromiso_avance_reportes_compromiso
  on core.compromiso_avance_reportes (compromiso_id, creado_en desc);

-- -----------------------------------------------------------------------------
-- 3 · Marcas automáticas de actualización del hito
-- -----------------------------------------------------------------------------
alter table core.hitos_compromiso
  add column if not exists actualizado_en timestamptz not null default now();
alter table core.hitos_compromiso
  add column if not exists actualizado_por uuid references core.usuarios(id) on delete set null;

comment on column core.hitos_compromiso.actualizado_en is
  'Marca automática de la última actualización del hito (creación, cambio de estado o edición).';
comment on column core.hitos_compromiso.actualizado_por is
  'Usuario que realizó la última actualización del hito.';

-- -----------------------------------------------------------------------------
-- 4 · RLS de las tablas nuevas
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['compromiso_formularios', 'compromiso_avance_reportes']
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

    execute format('drop policy if exists p_delete on core.%I', t);
    execute format(
      'create policy p_delete on core.%I as permissive for delete to public '
      'using (core.clasificacion_max() >= 3 and nivel_clasificacion <= core.clasificacion_max())', t);

    execute format('drop policy if exists r_rol_insert on core.%I', t);
    execute format(
      'create policy r_rol_insert on core.%I as restrictive for insert to public '
      'with check (core.puede_crear())', t);

    execute format('drop policy if exists r_rol_update on core.%I', t);
    execute format(
      'create policy r_rol_update on core.%I as restrictive for update to public '
      'using (core.puede_editar()) with check (core.puede_editar())', t);

    execute format('drop policy if exists r_rol_delete on core.%I', t);
    execute format(
      'create policy r_rol_delete on core.%I as restrictive for delete to public '
      'using (core.puede_eliminar())', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 5 · Privilegios para el rol de la aplicación
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, insert, update, delete on core.compromiso_formularios to avisa_app';
    execute 'grant select, insert, update, delete on core.compromiso_avance_reportes to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre el formulario de compromisos';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6 · Registro de la migración
-- -----------------------------------------------------------------------------
insert into core.migracion_log (clave)
values ('94_formulario_compromisos_2026_12_18')
on conflict (clave) do nothing;

commit;

-- -----------------------------------------------------------------------------
-- Reversión manual (comentada)
-- -----------------------------------------------------------------------------
-- begin;
-- drop table if exists core.compromiso_avance_reportes;
-- drop table if exists core.compromiso_formularios;
-- alter table core.hitos_compromiso drop column if exists actualizado_por;
-- alter table core.hitos_compromiso drop column if exists actualizado_en;
-- delete from core.migracion_log where clave = '94_formulario_compromisos_2026_12_18';
-- commit;
