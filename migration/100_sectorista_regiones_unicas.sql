-- =============================================================================
-- 100 · Regiones únicas por sectorista
--
-- Regla de negocio: una región no puede estar asignada a más de un sectorista.
-- La tabla `core.usuario_territorio` sólo tenía la PK (usuario_id, region_id),
-- de modo que la misma región podía repetirse entre usuarios.
--
-- Qué hace:
--   1. Quita territorios a usuarios que no tienen rol `sectorista` vigente
--      (esos territorios no los usa `resolveDataScope`).
--   2. Resuelve los duplicados entre sectoristas conservando la asignación del
--      sectorista con menos regiones (para no dejarlo sin territorio) y
--      quitando la de los demás.
--   3. Crea un índice único sobre `region_id`.
--
-- Aditiva e idempotente.
-- =============================================================================

begin;

-- 1. Territorios de usuarios sin rol sectorista vigente.
delete from core.usuario_territorio ut
 where not exists (
   select 1
     from core.usuario_roles ur
     join core.roles ro on ro.id = ur.rol_id
    where ur.usuario_id = ut.usuario_id
      and ro.codigo = 'sectorista'
      and (ur.hasta is null or ur.hasta >= current_date)
 );

-- 2. Duplicados entre sectoristas: conservar al de menos regiones.
with duplicados as (
  select ut.region_id,
         ut.usuario_id,
         row_number() over (
           partition by ut.region_id
           order by (select count(*) from core.usuario_territorio x where x.usuario_id = ut.usuario_id) asc,
                    ut.usuario_id
         ) as rn
    from core.usuario_territorio ut
)
delete from core.usuario_territorio ut
 using duplicados d
 where ut.region_id = d.region_id
   and ut.usuario_id = d.usuario_id
   and d.rn > 1;

-- 3. Una región, un sectorista.
create unique index if not exists usuario_territorio_region_id_uidx
  on core.usuario_territorio (region_id);

insert into core.migracion_log (clave)
values ('100_sectorista_regiones_unicas')
on conflict (clave) do nothing;

commit;
