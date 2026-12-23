-- =============================================================================
-- 103 · Los hitos no llevan fecha ni plazo
--
--  Decisión funcional: el hito se registra con Texto, Área encargada, Estado,
--  Fecha de actualización y Usuario. No tiene fecha planificada ni fecha real.
--  Se retiran las columnas que la migración 102 había añadido y la vista del
--  Anexo 14 vuelve a exponer las fechas como NULL.
-- =============================================================================

DROP VIEW IF EXISTS analytics.vw_anexo_14_seguimiento_compromisos;

ALTER TABLE core.hitos_compromiso
    DROP COLUMN IF EXISTS fecha_vencimiento,
    DROP COLUMN IF EXISTS fecha_real,
    DROP COLUMN IF EXISTS fecha_vencimiento_texto,
    DROP COLUMN IF EXISTS fecha_real_texto;

CREATE VIEW analytics.vw_anexo_14_seguimiento_compromisos AS
SELECT c.codigo_compromiso,
    cs.codigo_caso,
    ( SELECT string_agg(DISTINCT g.region::text, ', '::text) AS string_agg
           FROM core.compromiso_distritos cd
             JOIN analytics.vw_geo_distrito g ON g.distrito_id = cd.distrito_id
          WHERE cd.compromiso_id = c.id) AS region,
    ( SELECT string_agg(DISTINCT g.provincia::text, ', '::text) AS string_agg
           FROM core.compromiso_distritos cd
             JOIN analytics.vw_geo_distrito g ON g.distrito_id = cd.distrito_id
          WHERE cd.compromiso_id = c.id) AS provincia,
    ( SELECT string_agg(DISTINCT g.distrito::text, ', '::text) AS string_agg
           FROM core.compromiso_distritos cd
             JOIN analytics.vw_geo_distrito g ON g.distrito_id = cd.distrito_id
          WHERE cd.compromiso_id = c.id) AS distrito,
    al.codigo AS alcance_geografico,
    td.nombre AS documento_origen,
    c.fecha_inicio,
    c.accion_compromiso,
    uo.siglas AS area_responsable,
    h.codigo_hito,
    h.descripcion_hito AS hito,
    eh.codigo AS estado_hito,
        CASE eh.codigo
            WHEN 'Cumplido'::text THEN 'VERDE'::text
            WHEN 'Desestimado'::text THEN 'VERDE'::text
            WHEN 'Vencido'::text THEN 'ROJO'::text
            ELSE 'AMARILLO'::text
        END AS semaforo,
    NULL::date AS fecha_planificada,
    NULL::date AS fecha_real
   FROM core.compromisos c
     JOIN core.casos cs ON cs.id = c.caso_id
     LEFT JOIN core.hitos_compromiso h ON h.compromiso_id = c.id AND h.anulado_en IS NULL
     JOIN core.cat_unidades_organicas uo ON uo.id = COALESCE(h.unidad_responsable_id, c.unidad_responsable_id)
     LEFT JOIN core.cat_alcances_geograficos al ON al.id = c.alcance_id
     LEFT JOIN core.documentos dc ON dc.id = c.documento_origen_id
     LEFT JOIN core.cat_tipos_documento td ON td.id = dc.tipo_id
     LEFT JOIN core.cat_estados_hito eh ON eh.id = h.estado_id;

GRANT SELECT ON analytics.vw_anexo_14_seguimiento_compromisos TO avisa_app;

INSERT INTO core.migracion_log (clave, aplicada_en)
VALUES ('103_hitos_sin_fechas', now())
ON CONFLICT (clave) DO NOTHING;
