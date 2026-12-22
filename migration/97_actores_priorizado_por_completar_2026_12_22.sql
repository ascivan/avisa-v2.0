-- 97 · Actores: priorizado, por completar y snapshot de institución/cargo por sesión
--
-- RF-01 (v1.2):
--   * `core.actores.priorizado`: marca visible en el listado y editable por la
--     Dirección (A-S1/A-S6).
--   * `core.actores.por_completar`: marca de alta rápida (A-S9).
--   * `core.casos_actores.institucion_sesion` / `cargo_sesion`: conservan la
--     institución y el cargo vigentes al vincular el actor al caso (A-S8).
--
-- Aditivo e idempotente: las filas existentes quedan en `false` / `NULL`.

begin;

ALTER TABLE core.actores
  ADD COLUMN IF NOT EXISTS priorizado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS por_completar boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN core.actores.priorizado IS
  'Actor marcado como priorizado (manual o por vínculo con caso/espacio/alerta priorizada).';
COMMENT ON COLUMN core.actores.por_completar IS
  'Actor creado por alta rápida con datos mínimos; pendiente de completar la ficha.';

ALTER TABLE core.casos_actores
  ADD COLUMN IF NOT EXISTS region text,
  ADD COLUMN IF NOT EXISTS agenda text,
  ADD COLUMN IF NOT EXISTS institucion_sesion text,
  ADD COLUMN IF NOT EXISTS cargo_sesion text;

COMMENT ON COLUMN core.casos_actores.region IS
  'Región declarada para el vínculo del actor con el caso.';
COMMENT ON COLUMN core.casos_actores.agenda IS
  'Agenda de la organización vigente al vincular el actor con el caso.';
COMMENT ON COLUMN core.casos_actores.institucion_sesion IS
  'Institución/organización del actor conservada al momento de vincularlo al caso.';
COMMENT ON COLUMN core.casos_actores.cargo_sesion IS
  'Cargo del actor conservado al momento de vincularlo al caso.';

insert into core.migracion_log (clave)
values ('97_actores_priorizado_por_completar_2026_12_22')
on conflict (clave) do nothing;

commit;
