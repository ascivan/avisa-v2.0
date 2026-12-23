-- =============================================================================
-- 108 · Marca «Priorizado» unificada en compromisos y espacios de diálogo
--
-- Fecha: 2026-12-23
--
-- Por qué existe
-- --------------
-- T-S2 pide la marca «Priorizado» unificada en todos los módulos. Casos,
-- alertas y actores ya la tienen; compromisos y espacios de diálogo
-- (`core.mesas_dialogo`) todavía no tenían columna. Se añade en ambas tablas
-- con la misma distinción manual/automática de `core.actores`
-- (migración 99): `priorizado` y `priorizado_origen`.
--
-- Reglas
-- ------
-- · Si el caso (o el caso espejo de un espacio) tiene riesgo «Alto», queda
--   priorizado. La marca se propaga automáticamente desde `core.casos` a sus
--   compromisos y al espacio enlazado, respetando las marcas manuales.
-- · Un usuario autorizado puede marcar/desmarcar manualmente; la API cambia
--   entonces `priorizado_origen` a 'MANUAL' y los cambios posteriores del caso
--   no la sobrescriben.
--
-- Aditiva e idempotente: columnas con DEFAULT, triggers con DROP/CREATE y
-- backfill condicionado a las filas automáticas.
-- =============================================================================

begin;

-- 1 · Columnas en compromisos -------------------------------------------------
alter table core.compromisos
  add column if not exists priorizado boolean not null default false,
  add column if not exists priorizado_origen varchar(12) not null default 'AUTOMATICO';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'compromisos_priorizado_origen_check'
       and conrelid = 'core.compromisos'::regclass
  ) then
    alter table core.compromisos
      add constraint compromisos_priorizado_origen_check
      check (priorizado_origen in ('MANUAL', 'AUTOMATICO'));
  end if;
end $$;

comment on column core.compromisos.priorizado is
  'Compromiso marcado como priorizado (manual por la Dirección o automático si su caso/espacio está priorizado o tiene riesgo Alto).';
comment on column core.compromisos.priorizado_origen is
  'Origen de la marca priorizado: MANUAL (decisión del usuario) o AUTOMATICO (heredada del caso/espacio).';

-- 2 · Columnas en espacios de diálogo ----------------------------------------
alter table core.mesas_dialogo
  add column if not exists priorizado boolean not null default false,
  add column if not exists priorizado_origen varchar(12) not null default 'AUTOMATICO';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'mesas_dialogo_priorizado_origen_check'
       and conrelid = 'core.mesas_dialogo'::regclass
  ) then
    alter table core.mesas_dialogo
      add constraint mesas_dialogo_priorizado_origen_check
      check (priorizado_origen in ('MANUAL', 'AUTOMATICO'));
  end if;
end $$;

comment on column core.mesas_dialogo.priorizado is
  'Espacio de diálogo marcado como priorizado (manual por la Dirección o automático si su caso espejo está priorizado o tiene riesgo Alto).';
comment on column core.mesas_dialogo.priorizado_origen is
  'Origen de la marca priorizado: MANUAL (decisión del usuario) o AUTOMATICO (heredada del caso espejo).';

-- 3 · Propagación caso → compromisos y espacio ---------------------------------
create or replace function core.propagar_priorizado_caso()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'core'
as $function$
begin
  if new.priorizado is distinct from old.priorizado then
    update core.compromisos
       set priorizado = new.priorizado
     where caso_id = new.id
       and priorizado_origen <> 'MANUAL'
       and priorizado is distinct from new.priorizado;

    update core.mesas_dialogo
       set priorizado = new.priorizado
     where caso_id = new.id
       and priorizado_origen <> 'MANUAL'
       and priorizado is distinct from new.priorizado;
  end if;
  return new;
end
$function$;

comment on function core.propagar_priorizado_caso() is
  'Propaga la marca priorizado del caso espejo hacia sus compromisos y espacios de diálogo automáticos (migración 108).';

drop trigger if exists tg_casos_propagar_priorizado on core.casos;
create trigger tg_casos_propagar_priorizado
  after update of priorizado on core.casos
  for each row
  execute function core.propagar_priorizado_caso();

-- 4 · Backfill ----------------------------------------------------------------
-- Los casos con riesgo Alto quedan priorizados (misma regla que C-S2).
update core.casos c
   set priorizado = true
  from core.cat_niveles_riesgo nr
 where nr.id = c.nivel_riesgo_id
   and core.normalizar_ref(nr.codigo) = core.normalizar_ref('Alto')
   and c.priorizado = false;

-- Compromisos y espacios heredan la marca del caso sólo si son automáticos.
update core.compromisos cmp
   set priorizado = c.priorizado
  from core.casos c
 where c.id = cmp.caso_id
   and cmp.priorizado_origen = 'AUTOMATICO'
   and cmp.priorizado is distinct from c.priorizado;

update core.mesas_dialogo m
   set priorizado = c.priorizado
  from core.casos c
 where c.id = m.caso_id
   and m.priorizado_origen = 'AUTOMATICO'
   and m.priorizado is distinct from c.priorizado;

-- 5 · Registro de la migración ------------------------------------------------
insert into core.migracion_log (clave)
values ('108_compromisos_priorizado_2026_12_23')
on conflict (clave) do nothing;

commit;
