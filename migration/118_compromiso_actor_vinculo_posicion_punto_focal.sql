-- =============================================================================
-- 118 · Compromiso ↔ actores: posición, punto focal y búsqueda de actores
--
-- Fecha: 2026-12-29
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- El bloque «Actores vinculados» del modal de compromiso necesita:
--
--   · registrar la posición del actor frente al compromiso
--     (`a_favor`, `neutral`, `en_contra`);
--   · marcar uno o más actores como punto focal del compromiso (derivado, no
--     editado a mano en la cabecera);
--   · buscar actores por nombre, organización e institución desde el modal sin
--     traer todo el directorio.
--
-- QUÉ AÑADE
-- ---------
--   1. `core.compromiso_actor_vinculo.posicion` (not null, default `neutral`)
--      con CHECK de los tres valores permitidos.
--   2. `core.compromiso_actor_vinculo.es_punto_focal` (not null, default false).
--   3. Índices parciales por punto focal y posición sobre vínculos activos.
--   4. Función `core.buscar_actores(p_texto text, p_limite int default 20)`
--      que devuelve los datos mínimos para la tabla del modal.
--   5. Privilegios de tabla para `avisa_app` y `avisa_api` y EXECUTE de la
--      función. La RLS de la tabla es la de la 115; no se cambia.
--
-- REGLAS
-- ------
-- · Aditiva e idempotente: `if not exists`, guardas en `pg_constraint`,
--   `create or replace function` e `insert ... on conflict do nothing`.
-- · No modifica datos existentes: los vínculos previos quedan con
--   `posicion = 'neutral'` y `es_punto_focal = false`.
-- · `core.cat_tipos_actor` sólo contiene `Actor público`, `Actor social` y
--   `Actor privado`; la función devuelve además una etiqueta derivada `tipo`
--   (OSPA / Institución / Sociedad civil / Empresa / Actor) y `es_ospa`.
-- =============================================================================

begin;

-- Contexto de sesión para que la RLS no bloquee la migración si el rol de
-- migración no es superusuario. `true` = SET LOCAL (dura la transacción).
select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 1 · Columnas nuevas en core.compromiso_actor_vinculo
-- -----------------------------------------------------------------------------
alter table core.compromiso_actor_vinculo
  add column if not exists posicion varchar(20) not null default 'neutral',
  add column if not exists es_punto_focal boolean not null default false;

comment on column core.compromiso_actor_vinculo.posicion is
  'Posición del actor frente al compromiso: a_favor, neutral o en_contra.';

comment on column core.compromiso_actor_vinculo.es_punto_focal is
  'Marca al actor como punto focal del compromiso; la cabecera del modal deriva el punto focal de los vínculos activos con true.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'chk_compromiso_actor_vinculo_posicion'
       and conrelid = 'core.compromiso_actor_vinculo'::regclass
  ) then
    alter table core.compromiso_actor_vinculo
      add constraint chk_compromiso_actor_vinculo_posicion
      check (posicion in ('a_favor', 'neutral', 'en_contra'));
  end if;
end $$;

create index if not exists ix_compromiso_actor_vinculo_punto_focal
  on core.compromiso_actor_vinculo (compromiso_id)
  where es_punto_focal = true and anulado_en is null;

create index if not exists ix_compromiso_actor_vinculo_posicion
  on core.compromiso_actor_vinculo (compromiso_id, posicion)
  where anulado_en is null;

-- -----------------------------------------------------------------------------
-- 2 · Búsqueda de actores por nombre, organización e institución
-- -----------------------------------------------------------------------------
-- Devuelve los datos mínimos para la tabla del modal. Los términos se parten
-- por espacios y se exige que todos aparezcan en alguna de las columnas de
-- texto (nombre, abreviatura, cargo, código legado, tipo de actor, tipo de
-- organización, organización ancla/membresía, razón social, RUC/OSPA, nivel de
-- gobierno y categoría), igual que `filtroTexto` de `lib/db/busqueda.ts`.
--
-- `tipo` es una etiqueta derivada para la interfaz:
--   OSPA          → expediente/estado OSPA o palabra «OSPA/S» en nombre/abreviatura
--   Institución   → organización con tipo «Actor público» o nivel de gobierno
--                   Nacional/Regional/Local
--   Empresa       → nivel de gobierno «Empresa» u organización «Actor privado»
--   Sociedad civil→ organización «Actor social» o nivel de gobierno Sociedad_Civil
--   Actor         → personas y demás actores
-- `tipo_actor` conserva el valor crudo de `core.cat_tipos_actor`.
--
-- SECURITY INVOKER: respeta la RLS de `core.actores`, `core.organizaciones` y
-- `core.actor_membresia` según el rol de sesión de la API.
create or replace function core.buscar_actores(
  p_texto text,
  p_limite integer default 20
)
returns table (
  actor_uid          uuid,
  nombre             text,
  abreviatura        text,
  tipo               text,
  tipo_actor         text,
  naturaleza         text,
  nivel_gobierno     text,
  categoria          text,
  tipo_organizacion  text,
  organizacion       text,
  organizacion_uid   uuid,
  es_ospa            boolean,
  activo             boolean
)
language sql
stable
security invoker
set search_path = pg_catalog, core
as $function$
  with parametros as (
    select least(greatest(coalesce(p_limite, 20), 1), 100) as limite,
           coalesce(trim(p_texto), '') as texto
  ),
  terminos as (
    select distinct t.palabra
      from parametros p,
           unnest(regexp_split_to_array(p.texto, '\s+')) as t(palabra)
     where trim(t.palabra) <> ''
     limit 6
  ),
  base as (
    select a.actor_uid,
           a.nombre_actual::text as nombre,
           a.abreviatura::text as abreviatura,
           a.naturaleza::text as naturaleza,
           a.nivel_gobierno::text as nivel_gobierno,
           a.categoria::text as categoria,
           ta.nombre::text as tipo_actor,
           tor.nombre::text as tipo_organizacion,
           coalesce(oa.nombre_actual, om.nombre_actual)::text as organizacion,
           coalesce(oa.actor_uid, om.actor_uid) as organizacion_uid,
           a.activo,
           (
             coalesce(btrim(o.expediente_ospa), '') <> ''
             or coalesce(btrim(o.estado_ospa), '') <> ''
             or (a.nombre_actual || ' ' || coalesce(a.abreviatura, ''))
                ~* '(^|[[:space:][:punct:]])ospas?([[:space:][:punct:]]|$)'
           ) as es_ospa,
           concat_ws(' ',
             a.nombre_actual,
             coalesce(a.abreviatura, ''),
             coalesce(a.cargo_actual, ''),
             coalesce(a.codigo_legado, ''),
             coalesce(ta.nombre, ''),
             coalesce(oa.nombre_actual, om.nombre_actual, ''),
             coalesce(o.razon_social, ''),
             coalesce(o.abreviatura, ''),
             coalesce(tor.nombre, ''),
             coalesce(a.nivel_gobierno, ''),
             coalesce(a.categoria, '')
           ) as texto_busqueda
      from core.actores a
      left join core.cat_tipos_actor ta on ta.id = a.tipo_actor_id
      left join core.organizaciones o on o.actor_uid = a.actor_uid
      left join core.cat_tipos_organizacion tor on tor.id = o.tipo_organizacion_id
      left join core.actores oa on oa.actor_uid = a.organizacion_ancla_uid
      left join lateral (
        select org.nombre_actual, org.actor_uid
          from core.actor_membresia m
          join core.actores org on org.actor_uid = m.organizacion_uid
         where m.persona_uid = a.actor_uid
           and (m.valid_from is null or m.valid_from <= current_date)
           and (m.valid_to is null or m.valid_to > current_date)
         order by m.valid_from desc nulls last
         limit 1
      ) om on true
  ),
  filtrado as (
    select b.*
      from base b
     where not exists (
       select 1
         from terminos t
        where not (
          core.normalizar_ref(b.texto_busqueda)
            like core.normalizar_ref('%' || t.palabra || '%')
        )
     )
  )
  select f.actor_uid,
         f.nombre,
         f.abreviatura,
         case
           when f.es_ospa then 'OSPA'
           when f.naturaleza = 'organizacion'
                and (f.tipo_actor = 'Actor público'
                     or f.nivel_gobierno in ('Nacional', 'Regional', 'Local'))
             then 'Institución'
           when f.nivel_gobierno = 'Empresa' then 'Empresa'
           when f.naturaleza = 'organizacion'
                and f.tipo_actor = 'Actor privado' then 'Empresa'
           when f.naturaleza = 'organizacion'
                and (f.tipo_actor = 'Actor social'
                     or f.nivel_gobierno = 'Sociedad_Civil')
             then 'Sociedad civil'
           when f.naturaleza = 'organizacion'
             then coalesce(f.tipo_actor, 'Organización')
           else 'Actor'
         end as tipo,
         f.tipo_actor,
         f.naturaleza,
         f.nivel_gobierno,
         f.categoria,
         f.tipo_organizacion,
         f.organizacion,
         f.organizacion_uid,
         f.es_ospa,
         f.activo
    from filtrado f
   order by f.activo desc, f.nombre asc, f.actor_uid asc
   limit (select limite from parametros);
$function$;

comment on function core.buscar_actores(text, integer) is
  'Busca actores por nombre, abreviatura, organización, institución, tipo y categoría. Devuelve datos mínimos para vincular actores desde el modal de compromiso (migración 118).';

-- -----------------------------------------------------------------------------
-- 3 · RLS (mismas políticas de la 115) y privilegios
-- -----------------------------------------------------------------------------
alter table core.compromiso_actor_vinculo enable row level security;
alter table core.compromiso_actor_vinculo force row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, insert, update on core.compromiso_actor_vinculo to avisa_app';
    execute 'grant execute on function core.buscar_actores(text, integer) to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 118';
  end if;
  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    execute 'grant select, insert, update on core.compromiso_actor_vinculo to avisa_api';
    execute 'grant execute on function core.buscar_actores(text, integer) to avisa_api';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 4 · Registro de la migración
-- -----------------------------------------------------------------------------
insert into core.migracion_log (clave)
values ('118_compromiso_actor_vinculo_posicion_punto_focal')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- drop function if exists core.buscar_actores(text, integer);
-- drop index if exists core.ix_compromiso_actor_vinculo_posicion;
-- drop index if exists core.ix_compromiso_actor_vinculo_punto_focal;
-- alter table core.compromiso_actor_vinculo
--   drop constraint if exists chk_compromiso_actor_vinculo_posicion,
--   drop column if exists posicion,
--   drop column if exists es_punto_focal;
-- delete from core.migracion_log
--  where clave = '118_compromiso_actor_vinculo_posicion_punto_focal';
-- commit;
