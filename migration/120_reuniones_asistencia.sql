-- =============================================================================
-- 120 · Reuniones: código único, duración y tipo de documento «lista_asistencia»
--
-- Fecha: 2026-12-29
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- El workflow de listas de asistencia crea reuniones de diálogo desde la SPA.
-- `core.reuniones_dialogo.codigo_reunion` es UNIQUE pero nullable y las
-- reuniones históricas ya usan `RD-2026-001..036`. Para que el alta emita un
-- código único sin chocar con el histórico se crea un contador monótono por año
-- (`core.siguiente_codigo_reunion()`), sembrado con el mayor número existente.
--
-- Además:
--   · `duracion_minutos` guarda la duración programada (el modal la pide).
--   · `core.cat_tipos_documento` no tiene un tipo para la lista de asistencia:
--     los documentos con `url_lista` usan 10 (ayuda_memoria) o 11 (relatoria).
--     Se crea `lista_asistencia` con el siguiente id disponible.
--
-- QUÉ HACE
-- --------
--   1. Crea el tipo de documento `lista_asistencia` si no existe.
--   2. Añade `core.reuniones_dialogo.duracion_minutos` (check > 0).
--   3. Crea `core.siguiente_codigo_reunion()` y siembra el contador del año.
--   4. Concede ejecución a `avisa_app` / `avisa_api`.
--   5. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `if not exists`, `on conflict do nothing`.
-- · No toca datos ni políticas RLS existentes.
-- =============================================================================

begin;

-- 1 · Tipo de documento «Lista de asistencia» ---------------------------------
insert into core.cat_tipos_documento (id, codigo, nombre, anexo_numero)
select (select coalesce(max(id), 0) + 1 from core.cat_tipos_documento),
       'lista_asistencia', 'Lista de asistencia', null
 where not exists (
   select 1 from core.cat_tipos_documento where codigo = 'lista_asistencia'
 );

-- 2 · Duración programada de la reunión ---------------------------------------
alter table core.reuniones_dialogo
  add column if not exists duracion_minutos integer;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'core.reuniones_dialogo'::regclass
       and conname = 'reuniones_dialogo_duracion_minutos_check'
  ) then
    alter table core.reuniones_dialogo
      add constraint reuniones_dialogo_duracion_minutos_check
      check (duracion_minutos is null or duracion_minutos > 0);
  end if;
end $$;

comment on column core.reuniones_dialogo.duracion_minutos is
  'Duración programada de la reunión en minutos (NULL si no se programó).';

-- 3 · Código único de reunión ------------------------------------------------
create or replace function core.siguiente_codigo_reunion()
returns text
language sql
security definer
set search_path = pg_catalog, core
as $$
  select core.siguiente_codigo(
    'REUNION-' || to_char(now() at time zone 'America/Lima', 'YYYY'),
    'RD-' || to_char(now() at time zone 'America/Lima', 'YYYY') || '-',
    3
  );
$$;

comment on function core.siguiente_codigo_reunion() is
  'Código de reunión RD-<año>-NNN con contador monótono por año; nunca reutiliza un número.';

-- Sembrar el contador del año con el mayor número ya emitido (RD-2026-036 → 36).
insert into core.secuencia_codigo (ambito, ultimo)
select 'REUNION-' || to_char(now() at time zone 'America/Lima', 'YYYY'),
       coalesce((
         select max(substring(codigo_reunion from 'RD-[0-9]{4}-([0-9]+)')::int)
           from core.reuniones_dialogo
          where codigo_reunion like
                'RD-' || to_char(now() at time zone 'America/Lima', 'YYYY') || '-%'
       ), 0)
on conflict (ambito) do update
  set ultimo = greatest(core.secuencia_codigo.ultimo, excluded.ultimo),
      actualizado_en = now();

-- 4 · Permisos ---------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant execute on function core.siguiente_codigo_reunion() to avisa_app';
  end if;
  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    execute 'grant execute on function core.siguiente_codigo_reunion() to avisa_api';
  end if;
end $$;

-- 5 · Registro ---------------------------------------------------------------
insert into core.migracion_log (clave, aplicada_en)
values ('120_reuniones_asistencia', now())
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- delete from core.cat_tipos_documento where codigo = 'lista_asistencia';
-- alter table core.reuniones_dialogo drop constraint if exists reuniones_dialogo_duracion_minutos_check;
-- alter table core.reuniones_dialogo drop column if exists duracion_minutos;
-- drop function if exists core.siguiente_codigo_reunion();
-- delete from core.secuencia_codigo where ambito like 'REUNION-%';
-- delete from core.migracion_log where clave = '120_reuniones_asistencia';
