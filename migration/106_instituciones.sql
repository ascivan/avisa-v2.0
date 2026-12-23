-- =============================================================================
-- 106 · Instituciones separadas de actores
--
--  `core.institucion` reúne las entidades públicas (`core.entidades`) y sus
--  unidades orgánicas (`core.cat_unidades_organicas`). Las unidades se cuelgan
--  de su entidad o de su unidad padre. Los contactos se resuelven por el dominio
--  del correo institucional de los actores públicos.
-- =============================================================================

create table if not exists core.institucion (
    id                  uuid primary key default gen_random_uuid(),
    clave               text not null unique,
    entidad_id          integer references core.entidades(id) on delete set null,
    unidad_organica_id  integer references core.cat_unidades_organicas(id) on delete set null,
    siglas              text not null,
    nombre              text not null,
    tipo                text not null check (tipo in ('entidad', 'unidad')),
    padre_id            uuid references core.institucion(id) on delete set null,
    estado              text,
    creado_en           timestamptz not null default now()
);

comment on table core.institucion is
    'Instituciones públicas (entidades) y sus oficinas/direcciones (unidades orgánicas).';
comment on column core.institucion.tipo is
    'entidad = core.entidades; unidad = core.cat_unidades_organicas.';
comment on column core.institucion.padre_id is
    'Para una unidad: su unidad padre o, si no tiene, la entidad a la que pertenece.';

create index if not exists institucion_padre_idx on core.institucion (padre_id);
create index if not exists institucion_entidad_idx on core.institucion (entidad_id);

-- Entidades
insert into core.institucion (clave, entidad_id, siglas, nombre, tipo, estado)
select 'entidad:' || e.id, e.id, e.siglas, e.nombre, 'entidad', e.estado
  from core.entidades e
on conflict (clave) do update
   set siglas = excluded.siglas,
       nombre = excluded.nombre,
       estado = excluded.estado;

-- Unidades orgánicas
insert into core.institucion (
    clave, entidad_id, unidad_organica_id, siglas, nombre, tipo, estado
)
select 'unidad:' || u.id, u.entidad_id, u.id, u.siglas, u.nombre_completo, 'unidad', u.estado
  from core.cat_unidades_organicas u
on conflict (clave) do update
   set entidad_id = excluded.entidad_id,
       siglas = excluded.siglas,
       nombre = excluded.nombre,
       estado = excluded.estado;

-- Padre de cada unidad: su unidad padre o, si no tiene, su entidad.
update core.institucion i
   set padre_id = coalesce(
       (select p.id
          from core.institucion p
         where p.clave = 'unidad:' || u.padre_id),
       (select e.id
          from core.institucion e
         where e.clave = 'entidad:' || u.entidad_id)
   )
  from core.cat_unidades_organicas u
 where i.clave = 'unidad:' || u.id;

-- Contactos: actores públicos cuyo correo pertenece al dominio de la entidad.
create or replace view core.vw_institucion_contactos as
select i.id as institucion_id,
       i.siglas as institucion_siglas,
       i.nombre as institucion_nombre,
       a.actor_uid,
       a.nombre_actual,
       a.cargo_actual,
       a.email_contacto,
       a.telefono_contacto,
       a.activo
  from core.institucion i
  join core.entidades e on e.id = i.entidad_id
  join core.cat_tipos_actor ta on ta.nombre = 'Actor público'
  join core.actores a on a.tipo_actor_id = ta.id
 where i.tipo = 'entidad'
   and a.email_contacto is not null
   and lower(split_part(a.email_contacto, '@', 2)) like lower(e.siglas) || '.gob.pe';

grant select on core.institucion, core.vw_institucion_contactos to avisa_app;

INSERT INTO core.migracion_log (clave, aplicada_en)
VALUES ('106_instituciones', now())
ON CONFLICT (clave) DO NOTHING;
