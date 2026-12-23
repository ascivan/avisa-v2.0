-- =============================================================================
-- 109 · Campos del formulario de alta de espacio de diálogo
--
-- Fecha: 2026-12-23
--
-- Por qué existe
-- --------------
-- El formulario de registro de compromisos (RF-05, CO-C6) organiza el alta en
-- tres bloques; el Bloque 1 registra un espacio de diálogo con: Nombre, Fecha
-- de la sesión, Tipo de espacio, Caso de conflicto relacionado, Nivel de
-- gobierno, Alcance, Lugar (Región › Provincia › Distrito) y Documento de
-- respaldo. `core.mesas_dialogo` y su caso espejo no tenían columnas propias
-- para la fecha de sesión, el caso de conflicto, el nivel de gobierno, el
-- alcance, la ubicación ni el documento de respaldo.
--
-- Qué añade
-- ---------
-- · Columnas anulables en `core.mesas_dialogo` para esos campos.
-- · Permiso de ejecución para el rol de aplicación en las funciones de alta
--   de la serie `MD-<año>-<NNNN>` (migración 81), más un envoltorio que exige
--   `core.puede_crear()` antes de crear el caso espejo.
--
-- Aditiva e idempotente.
-- =============================================================================

begin;

alter table core.mesas_dialogo
  add column if not exists fecha_sesion date,
  add column if not exists caso_conflicto_id uuid
    references core.casos(id) on delete set null,
  add column if not exists nivel_gobierno varchar(15),
  add column if not exists alcance_id smallint
    references core.cat_alcances_geograficos(id),
  add column if not exists region_id integer
    references core.regiones(id),
  add column if not exists provincia_id integer
    references core.provincias(id),
  add column if not exists distrito_id integer
    references core.distritos(id),
  add column if not exists tipo_documento_id smallint
    references core.cat_tipos_documento(id),
  add column if not exists documento_respaldo_id uuid
    references core.documentos(id) on delete set null;

-- Contacto de la sesión para los actores participantes (Bloque 2).
alter table core.mesa_miembros
  add column if not exists contacto varchar(200);

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'mesas_dialogo_nivel_gobierno_check'
       and conrelid = 'core.mesas_dialogo'::regclass
  ) then
    alter table core.mesas_dialogo
      add constraint mesas_dialogo_nivel_gobierno_check
      check (nivel_gobierno is null or nivel_gobierno in
        ('Nacional', 'Regional', 'Local', 'Empresa', 'Sociedad_Civil'));
  end if;
end $$;

comment on column core.mesas_dialogo.fecha_sesion is
  'Fecha de la sesión en la que se registra el espacio de diálogo (Bloque 1, RF-05).';
comment on column core.mesas_dialogo.caso_conflicto_id is
  'Caso de conflicto relacionado con el espacio de diálogo (la demanda del compromiso se elige entre las de este caso).';
comment on column core.mesas_dialogo.nivel_gobierno is
  'Nivel de gobierno del espacio de diálogo.';
comment on column core.mesas_dialogo.alcance_id is
  'Alcance geográfico del espacio de diálogo. Se copia a core.casos.alcance_override del caso espejo.';
comment on column core.mesas_dialogo.region_id is
  'Región del lugar del espacio de diálogo.';
comment on column core.mesas_dialogo.provincia_id is
  'Provincia del lugar del espacio de diálogo.';
comment on column core.mesas_dialogo.distrito_id is
  'Distrito del lugar del espacio de diálogo.';
comment on column core.mesas_dialogo.tipo_documento_id is
  'Tipo del documento de respaldo del espacio de diálogo.';
comment on column core.mesas_dialogo.documento_respaldo_id is
  'Documento de respaldo del espacio de diálogo (core.documentos).';
comment on column core.mesa_miembros.contacto is
  'Contacto declarado para el actor en la sesión del espacio de diálogo (Bloque 2).';

-- Permisos de la serie MD para el rol de aplicación y envoltorio con control
-- de `core.puede_crear()`. La creación del caso espejo queda así disponible
-- para el alta desde el formulario, sin exponer la función interna sin control.
grant execute on function core.siguiente_codigo_mesa() to avisa_app;

create or replace function core.crear_caso_de_mesa_autorizado(p_mesa_id uuid)
returns uuid
language plpgsql
security definer
set search_path to 'pg_catalog', 'core'
as $function$
begin
  if not core.puede_crear() then
    raise exception 'Sin permiso para crear un espacio de diálogo.'
      using errcode = '42501';
  end if;
  return core.crear_caso_de_mesa(p_mesa_id);
end
$function$;

comment on function core.crear_caso_de_mesa_autorizado(uuid) is
  'Envoltorio con control de permiso (core.puede_crear()) para crear el caso espejo de una mesa desde la API.';

revoke all on function core.crear_caso_de_mesa_autorizado(uuid) from public;
grant execute on function core.crear_caso_de_mesa_autorizado(uuid)
  to avisa_app;

insert into core.migracion_log (clave)
values ('109_espacio_dialogo_registro_2026_12_23')
on conflict (clave) do nothing;

commit;
