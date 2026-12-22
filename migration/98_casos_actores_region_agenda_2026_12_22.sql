-- =============================================================================
-- 98 · Región y agenda del actor en el caso
--
-- Fecha: 2026-12-22
--
-- Por qué
-- -------
-- RF-03 pide capturar, al vincular un actor a un caso, la región heredada del
-- caso (o «Nacional» si el caso es de ámbito nacional) y la agenda vigente de
-- la organización. Hasta hoy `core.casos_actores` sólo guardaba posición,
-- influencia, rol y vigencia.
--
-- Qué hace
-- --------
-- Agrega dos columnas anulables y aditivas:
--   · `region`  — texto libre con el nombre de la región heredada o editada.
--   · `agenda`  — texto libre con la agenda de la organización al vincular.
--
-- No reescribe filas existentes: los vínculos previos quedan con NULL, que la
-- interfaz declara como «sin dato». Idempotente.
-- =============================================================================

begin;

alter table core.casos_actores
  add column if not exists region text,
  add column if not exists agenda text;

comment on column core.casos_actores.region is
  'Región del vínculo actor-caso: heredada del caso o editada por el usuario (RF-03).';
comment on column core.casos_actores.agenda is
  'Agenda vigente de la organización al momento de vincular al actor (RF-03).';

insert into core.migracion_log (clave)
values ('98_casos_actores_region_agenda_2026_12_22')
on conflict (clave) do nothing;

commit;
