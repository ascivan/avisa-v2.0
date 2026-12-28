-- =============================================================================
-- 116 · Sensemaking: renombrar `que_acordo` a `que_acuerdo`
--
-- Fecha: 2026-12-28
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- La migración 115 creó `core.compromiso_sensemaking` con la columna
-- `que_acordo` (sin la «u»), mientras que el repositorio
-- (`lib/db/repos/commitments-sensemaking.ts`), el contrato de la API y la SPA
-- usan `que_acuerdo`. El detalle del compromiso consulta esa columna y fallaba
-- con 42703 (`column s.que_acuerdo does not exist`), lo que devolvía 500 en
-- `GET /api/v1/commitments/{id}` para todos los roles.
--
-- QUÉ HACE
-- --------
--   1. Si existe `que_acordo` y no existe `que_acuerdo`, renombra la columna
--      (conserva datos e índices; la tabla recién creada está vacía).
--   2. Si no existe ninguna de las dos (base creada con la 115 corregida),
--      no hace nada.
--   3. Registra la migración en `core.migracion_log`.
--
-- REGLAS
-- ------
-- · Idempotente: re-ejecutarla no altera nada.
-- · No toca datos ni políticas RLS.
-- =============================================================================

begin;

select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'compromiso_sensemaking'
       and column_name = 'que_acordo'
  ) and not exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'compromiso_sensemaking'
       and column_name = 'que_acuerdo'
  ) then
    alter table core.compromiso_sensemaking
      rename column que_acordo to que_acuerdo;
  end if;
end $$;

comment on column core.compromiso_sensemaking.que_acuerdo is
  'Qué se acordó o quedó claro en la nota de entendimiento compartido.';

insert into core.migracion_log (clave)
values ('116_sensemaking_que_acuerdo')
on conflict (clave) do nothing;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
-- begin;
-- alter table core.compromiso_sensemaking
--   rename column que_acuerdo to que_acordo;
-- delete from core.migracion_log where clave = '116_sensemaking_que_acuerdo';
-- commit;
