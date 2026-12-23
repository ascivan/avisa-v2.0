-- =============================================================================
-- 104 · Geometría de región disuelta (sin líneas internas de distritos)
--
--  La unión de distritos de la migración 92 dejaba microhuecos entre distritos
--  que, al simplificarse, quedaban como cientos de anillos interiores. En el
--  mapa se veían como líneas dentro de las regiones. Se cierran esos huecos con
--  un buffer de ida y vuelta (0.008° ≈ 900 m) antes de simplificar.
-- =============================================================================

with agregado as (
    select left(d.ubigeo::text, 2) as ub,
           ST_Buffer(
               ST_Buffer(ST_Union(ST_MakeValid(d.geom)), 0.008),
               -0.008
           ) as union_geom
      from territorio.distrito d
     group by 1
)
update territorio.region r
   set geom = ST_Multi(ST_SimplifyPreserveTopology(a.union_geom, 0.01)),
       centroide = ST_PointOnSurface(a.union_geom),
       actualizado_en = now()
  from agregado a
 where r.ubigeo = a.ub::char(2);

INSERT INTO core.migracion_log (clave, aplicada_en)
VALUES ('104_region_geometria_disuelta', now())
ON CONFLICT (clave) DO NOTHING;
