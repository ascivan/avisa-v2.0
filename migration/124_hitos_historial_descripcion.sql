-- =============================================================================
-- 124 · Historial de hitos: guardar la descripción por versión
--
-- Fecha: 2026-12-30
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- El modal de hitos muestra la descripción de cada hito con «puntitos» para
-- alternar entre versiones (mismo patrón que la descripción del compromiso).
-- `core.hitos_compromiso_estado_historico` no guardaba la descripción del hito
-- en cada movimiento, así que no había versiones que mostrar.
--
-- QUÉ HACE
-- --------
--   1. Añade `descripcion text` a `core.hitos_compromiso_estado_historico`.
--   2. Backfill: copia la descripción actual del hito en sus filas de historial
--      existentes (solo donde esté vacía).
--   3. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: `add column if not exists` + backfill condicional.
-- · No toca datos existentes distintos de rellenar `descripcion` vacía.
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

alter table core.hitos_compromiso_estado_historico
  add column if not exists descripcion text;

comment on column core.hitos_compromiso_estado_historico.descripcion is
  'Descripción del hito en esa versión del historial (para alternar versiones con puntitos).';

update core.hitos_compromiso_estado_historico hist
   set descripcion = h.descripcion_hito
  from core.hitos_compromiso h
 where h.id = hist.hito_id
   and hist.descripcion is null;

insert into core.migracion_log (clave)
values ('124_hitos_historial_descripcion')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- alter table core.hitos_compromiso_estado_historico drop column if exists descripcion;
-- delete from core.migracion_log where clave = '124_hitos_historial_descripcion';
-- commit;
