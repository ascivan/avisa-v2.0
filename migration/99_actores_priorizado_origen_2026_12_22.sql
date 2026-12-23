-- 99 · Actores: origen de la marca «Priorizado» (manual / automático)
--
-- RF-01 (v1.2), A-S6: la marca «Priorizado» puede activarse manualmente por un
-- usuario autorizado o automáticamente al vincular el actor a un caso. Solo
-- las marcas automáticas se actualizan ante cambios posteriores; las manuales
-- se conservan. Esta columna guarda esa distinción.
--
-- Aditiva e idempotente: las filas existentes quedan en 'AUTOMATICO' (sin
-- decisión manual registrada), de modo que el vínculo con un caso pueda
-- activar la marca; en cuanto el usuario la edita pasa a 'MANUAL'.

begin;

ALTER TABLE core.actores
  ADD COLUMN IF NOT EXISTS priorizado_origen varchar(12) NOT NULL DEFAULT 'AUTOMATICO';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'actores_priorizado_origen_check'
       AND conrelid = 'core.actores'::regclass
  ) THEN
    ALTER TABLE core.actores
      ADD CONSTRAINT actores_priorizado_origen_check
      CHECK (priorizado_origen IN ('MANUAL', 'AUTOMATICO'));
  END IF;
END $$;

COMMENT ON COLUMN core.actores.priorizado_origen IS
  'Origen de la marca priorizado: MANUAL (decisión del usuario) o AUTOMATICO (vínculo con caso/espacio/alerta priorizada).';

insert into core.migracion_log (clave)
values ('99_actores_priorizado_origen_2026_12_22')
on conflict (clave) do nothing;

commit;
