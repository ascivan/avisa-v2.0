-- =============================================================================
-- 119 · buscar_actores: tipo del catálogo (3 valores) + cargo/rol del actor
--
-- Fecha: 2026-12-29
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- La migración 118 devolvía en `tipo` una etiqueta derivada (Actor, OSPA,
-- Institución, Sociedad civil, Empresa), pero `core.cat_tipos_actor` sólo
-- admite tres valores: Actor público, Actor social y Actor privado. La UI debe
-- usar los valores que el sistema admite.
--
-- Además, el modal de «Actores vinculados» necesita el cargo y el rol del
-- actor existente (`core.actores.cargo_actual`, `rol_funcional_id`,
-- `rol_actor_id`) en lugar del rol del vínculo.
--
-- QUÉ HACE
-- --------
--   1. `tipo` pasa a ser el valor del catálogo (`tipo_actor`).
--   2. Añade `cargo`, `rol_funcional` y `rol_actor` a la respuesta.
--   3. Mantiene el resto del contrato de la 118.
--
-- REGLAS
-- ------
-- · Idempotente: `create or replace function` + `on conflict do nothing`.
-- · No toca datos ni políticas RLS.
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- La firma de salida cambia (nuevas columnas): hay que recrear la función.
drop function if exists core.buscar_actores(text, integer);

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
  cargo              text,
  rol_funcional      text,
  rol_actor          text,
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
           a.cargo_actual::text as cargo,
           rf.nombre::text as rol_funcional,
           ra.nombre::text as rol_actor,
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
             coalesce(rf.nombre, ''),
             coalesce(ra.nombre, ''),
             coalesce(oa.nombre_actual, om.nombre_actual, ''),
             coalesce(o.razon_social, ''),
             coalesce(o.abreviatura, ''),
             coalesce(tor.nombre, ''),
             coalesce(a.nivel_gobierno, ''),
             coalesce(a.categoria, '')
           ) as texto_busqueda
      from core.actores a
      left join core.cat_tipos_actor ta on ta.id = a.tipo_actor_id
      left join core.cat_roles_funcionales rf on rf.id = a.rol_funcional_id
      left join core.cat_roles_actor ra on ra.id = a.rol_actor_id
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
         f.tipo_actor as tipo,
         f.tipo_actor,
         f.cargo,
         f.rol_funcional,
         f.rol_actor,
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
  'Busca actores por nombre, abreviatura, cargo, rol, organización, institución, tipo y categoría. Devuelve datos mínimos para vincular actores desde el modal de compromiso (migraciones 118 y 119).';

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant execute on function core.buscar_actores(text, integer) to avisa_app';
  end if;
  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    execute 'grant execute on function core.buscar_actores(text, integer) to avisa_api';
  end if;
end $$;

insert into core.migracion_log (clave)
values ('119_buscar_actores_tipo_cargo_rol')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- Re-aplicar la definición de `core.buscar_actores` de la migración 118 y
-- borrar la clave `119_buscar_actores_tipo_cargo_rol` de `core.migracion_log`.
