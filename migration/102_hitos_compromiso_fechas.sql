-- =============================================================================
-- 102 · Fechas de hitos y vencimiento manual del compromiso
--
--  La base quedó sin las columnas de fecha que el modelo de seguimiento
--  necesita:
--    · core.compromisos.fecha_vencimiento (vencimiento manual, migración 11)
--    · core.hitos_compromiso.fecha_vencimiento / fecha_real (planificada y real)
--    · core.hitos_compromiso.fecha_vencimiento_texto / fecha_real_texto
--      (literales no convertibles, migración 41)
--
--  Se añaden de forma idempotente y se actualiza la vista del Anexo 14 para
--  que exponga las fechas reales en lugar de NULL.
-- =============================================================================

ALTER TABLE core.compromisos
    ADD COLUMN IF NOT EXISTS fecha_vencimiento date;

COMMENT ON COLUMN core.compromisos.fecha_vencimiento IS
    'Vencimiento manual del compromiso. Si es NULL, se deriva del próximo hito no terminal.';

ALTER TABLE core.hitos_compromiso
    ADD COLUMN IF NOT EXISTS fecha_vencimiento date,
    ADD COLUMN IF NOT EXISTS fecha_real date,
    ADD COLUMN IF NOT EXISTS fecha_vencimiento_texto varchar(120),
    ADD COLUMN IF NOT EXISTS fecha_real_texto varchar(120);

COMMENT ON COLUMN core.hitos_compromiso.fecha_vencimiento IS
    'Fecha planificada del hito (columna V de la matriz del Anexo 14).';
COMMENT ON COLUMN core.hitos_compromiso.fecha_real IS
    'Fecha real de cumplimiento del hito (columna W de la matriz del Anexo 14).';
COMMENT ON COLUMN core.hitos_compromiso.fecha_vencimiento_texto IS
    'Fecha planificada tal como la escribe el Excel cuando no es una fecha única convertible. Acompaña a fecha_vencimiento, que queda NULL en esos casos.';
COMMENT ON COLUMN core.hitos_compromiso.fecha_real_texto IS
    'Fecha real tal como la escribe el Excel cuando no es una fecha única convertible. Acompaña a fecha_real, que queda NULL en esos casos.';

-- Vista del Anexo 14: mismas columnas y orden; las dos fechas salen del hito.
CREATE OR REPLACE VIEW analytics.vw_anexo_14_seguimiento_compromisos AS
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
    h.fecha_vencimiento AS fecha_planificada,
    h.fecha_real AS fecha_real
   FROM core.compromisos c
     JOIN core.casos cs ON cs.id = c.caso_id
     LEFT JOIN core.hitos_compromiso h ON h.compromiso_id = c.id AND h.anulado_en IS NULL
     JOIN core.cat_unidades_organicas uo ON uo.id = COALESCE(h.unidad_responsable_id, c.unidad_responsable_id)
     LEFT JOIN core.cat_alcances_geograficos al ON al.id = c.alcance_id
     LEFT JOIN core.documentos dc ON dc.id = c.documento_origen_id
     LEFT JOIN core.cat_tipos_documento td ON td.id = dc.tipo_id
     LEFT JOIN core.cat_estados_hito eh ON eh.id = h.estado_id;

INSERT INTO core.migracion_log (clave, aplicada_en)
VALUES ('102_hitos_compromiso_fechas', now())
ON CONFLICT (clave) DO NOTHING;
