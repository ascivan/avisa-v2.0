import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);

const dist = await c.query(`select clase, count(*)::int as n from core.compromisos group by clase order by clase`);
console.log('DIST', JSON.stringify(dist.rows));

const cad = await c.query(`
  select count(*)::int as total,
         count(*) filter (where cadencia_dias between 1 and 21)::int as cadencia_valida,
         count(*) filter (where cadencia_dias is null)::int as cadencia_null,
         count(*) filter (where madurez_probatoria = 'verbal')::int as madurez_verbal
    from core.compromisos where clase = 'accion_sensible'`);
console.log('ACCION_SENSIBLE', JSON.stringify(cad.rows[0]));

const viol = await c.query(`
  select count(*)::int as n from core.compromisos
   where (clase = 'compromiso' and (caso_id is null or cadencia_meses is null))
      or (clase = 'accion_sensible' and cadencia_dias is null)
      or (clase = 'multisectorial' and mesa_id is null)`);
console.log('VIOLACIONES_CHECK', viol.rows[0].n);

const anul = await c.query(`
  select codigo_compromiso, clase, cadencia_dias, madurez_probatoria, es_legado, version,
         fecha_ultima_actualizacion, updated_at
    from core.compromisos where anulado_en is not null order by codigo_compromiso`);
console.log('ANULADAS', JSON.stringify(anul.rows));

const asoc = await c.query(`
  select
    (select count(*)::int from core.hitos_compromiso) as hitos,
    (select count(*)::int from core.hitos_compromiso_estado_historico) as hitos_historial,
    (select count(*)::int from core.compromiso_demandas) as demandas,
    (select count(*)::int from core.compromiso_formularios) as formularios,
    (select count(*)::int from core.compromiso_actualizaciones) as cortes,
    (select count(*)::int from core.compromiso_propuestas) as propuestas,
    (select count(*)::int from core.compromiso_conflictos) as conflictos,
    (select count(*)::int from core.compromiso_vinculos) as vinculos,
    (select count(*)::int from core.compromiso_avance_reportes) as avance_reportes,
    (select count(*)::int from core.compromiso_ia_propuestas) as ia_propuestas,
    (select count(*)::int from core.compromiso_evento) as evento`);
console.log('ASOCIADOS', JSON.stringify(asoc.rows[0]));

const meta = await c.query(`
  select count(*)::int as total,
         count(*) filter (where es_legado)::int as es_legado_true,
         count(*) filter (where version = 1)::int as version_1,
         count(*) filter (where updated_by is null)::int as updated_by_null
    from core.compromisos`);
console.log('META', JSON.stringify(meta.rows[0]));

const audit = await c.query(`select count(*)::int as n from audit.cambios`);
console.log('AUDIT_COUNT', audit.rows[0].n);

await c.end();
