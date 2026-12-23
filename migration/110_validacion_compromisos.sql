-- =============================================================================
-- 110 · Validación de compromisos con plazo de 24 horas
--
-- Fecha: 2026-12-23
--
-- Por qué existe
-- --------------
-- La bandeja de validación necesita saber, por compromiso, si sigue pendiente
-- de validación por el área responsable, cuándo vence el plazo de 24 horas
-- desde su registro y cuándo/quién registró el resultado de la consulta.
--
-- Qué añade
-- ---------
-- · `validacion_estado`: PENDIENTE (por defecto) | VALIDADO | OBSERVADO.
-- · `validacion_limite`: instante límite (created_at + 24 h). Se rellena en
--   los compromisos existentes y un trigger lo fija en los nuevos.
-- · `validacion_respondida_en`: instante en que se registró el resultado.
-- · `validacion_resultado` / `validacion_observacion`: texto de la consulta.
-- · `validacion_usuario_id`: usuario que registró el resultado.
--
-- Aditiva e idempotente.
-- =============================================================================

begin;

alter table core.compromisos
  add column if not exists validacion_estado varchar(20) not null default 'PENDIENTE',
  add column if not exists validacion_limite timestamptz,
  add column if not exists validacion_respondida_en timestamptz,
  add column if not exists validacion_resultado text,
  add column if not exists validacion_observacion text,
  add column if not exists validacion_usuario_id uuid
    references core.usuarios(id) on delete set null;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'compromisos_validacion_estado_check'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint compromisos_validacion_estado_check
      check (validacion_estado in ('PENDIENTE', 'VALIDADO', 'OBSERVADO'));
  end if;
end $$;

comment on column core.compromisos.validacion_estado is
  'Estado de la bandeja de validación: PENDIENTE (por validar), VALIDADO u OBSERVADO.';
comment on column core.compromisos.validacion_limite is
  'Instante límite para validar el compromiso: created_at + 24 horas.';
comment on column core.compromisos.validacion_respondida_en is
  'Instante en que el sectorista registró el resultado de la consulta de validación.';
comment on column core.compromisos.validacion_resultado is
  'Resultado de la consulta registrado por el sectorista.';
comment on column core.compromisos.validacion_observacion is
  'Observación opcional del resultado de la consulta.';
comment on column core.compromisos.validacion_usuario_id is
  'Usuario que registró el resultado de la validación.';

-- Backfill: los compromisos existentes reciben el plazo de 24 h desde su
-- registro. Los que ya estaban marcados como validados humanamente conservan
-- ese estado en la bandeja.
update core.compromisos
   set validacion_limite = coalesce(created_at, now()) + interval '24 hours'
 where validacion_limite is null;

update core.compromisos
   set validacion_estado = 'VALIDADO',
       validacion_respondida_en = coalesce(updated_at, created_at)
 where es_validado_humano = true
   and validacion_estado = 'PENDIENTE';

-- Trigger: todo compromiso nuevo nace con plazo de 24 h desde su registro,
-- salvo que la inserción traiga un límite explícito.
create or replace function core.fijar_validacion_limite_compromiso()
returns trigger
language plpgsql
as $function$
begin
  if new.validacion_limite is null then
    new.validacion_limite := coalesce(new.created_at, now()) + interval '24 hours';
  end if;
  return new;
end
$function$;

comment on function core.fijar_validacion_limite_compromiso() is
  'Fija validacion_limite = created_at + 24 h en los compromisos nuevos (migración 110).';

drop trigger if exists tg_compromisos_validacion_limite on core.compromisos;
create trigger tg_compromisos_validacion_limite
  before insert on core.compromisos
  for each row
  execute function core.fijar_validacion_limite_compromiso();

create index if not exists idx_compromisos_validacion_pendiente
  on core.compromisos (validacion_estado, validacion_limite)
  where anulado_en is null;

insert into core.migracion_log (clave)
values ('110_validacion_compromisos_2026_12_23')
on conflict (clave) do nothing;

commit;
