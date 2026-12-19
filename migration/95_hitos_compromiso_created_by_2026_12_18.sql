-- =============================================================================
-- 95 · core.hitos_compromiso.created_by
--
-- Fecha: 2026-12-18
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- El trigger `core.set_audit()` (trg_audit en core.hitos_compromiso) asigna
-- `NEW.created_by` en INSERT. La tabla real de Neon no tenía esa columna, así
-- que cualquier alta de hito fallaba con:
--   record "new" has no field "created_by"
--
-- QUÉ AÑADE
--   · core.hitos_compromiso.created_by uuid REFERENCES core.usuarios(id)
--     (anulable, con ON DELETE SET NULL).
-- =============================================================================

begin;

alter table core.hitos_compromiso
  add column if not exists created_by uuid
  references core.usuarios(id) on delete set null;

comment on column core.hitos_compromiso.created_by is
  'Usuario que creó el hito. La asigna el trigger core.set_audit() en INSERT.';

insert into core.migracion_log (clave)
values ('95_hitos_compromiso_created_by_2026_12_18')
on conflict (clave) do nothing;

commit;

-- Reversión manual (comentada)
-- begin;
-- alter table core.hitos_compromiso drop column if exists created_by;
-- delete from core.migracion_log where clave = '95_hitos_compromiso_created_by_2026_12_18';
-- commit;
