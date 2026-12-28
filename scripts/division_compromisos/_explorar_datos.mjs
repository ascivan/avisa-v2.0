// Exploración READ-ONLY de datos asociados reales (formularios, demandas,
// detalle por compromiso, mesas). No escribe nada.
import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);
const out = {};

// Formularios reales (9): cómo enlazan a compromisos/clase/mesa
out.formularios = (await c.query(`
  select id, titulo, clase, tipo, mesa_id, area_id, modo, activo,
         permite_propuestas, filtros, campos_permitidos, expira_en
    from core.compromiso_formularios order by creado_en
`)).rows;

// Demandas por compromiso (18 filas en compromiso_demandas)
out.demandas_por_compromiso = (await c.query(`
  select cmp.codigo_compromiso, count(*) as n_demandas,
         bool_or(cd.es_principal) as tiene_principal
    from core.compromiso_demandas cd
    join core.compromisos cmp on cmp.id = cd.compromiso_id
   group by cmp.codigo_compromiso order by cmp.codigo_compromiso
`)).rows;

// Mesas de diálogo disponibles (para evaluar asignación multisectorial)
out.mesas = (await c.query(`
  select id, codigo, titulo from core.mesas_dialogo order by codigo limit 30
`)).rows;

// Detalle por compromiso: texto, unidad, estado, hitos, señales de clase
out.compromisos = (await c.query(`
  select cmp.codigo_compromiso,
         cmp.clase,
         cmp.titulo,
         left(cmp.accion_compromiso, 240) as accion,
         es.codigo as estado_seguimiento,
         cmp.es_legado,
         (cmp.anulado_en is not null) as anulado,
         cmp.formal_verbal,
         cmp.tipo_compromiso,
         cmp.asumido_ministro,
         cmp.priorizado,
         cmp.mesa_id,
         cmp.caso_id,
         uo.siglas as unidad_siglas,
         uo.nombre_completo as unidad_nombre,
         (select count(*) from core.hitos_compromiso h
           where h.compromiso_id = cmp.id and h.anulado_en is null) as hitos_activos,
         (select count(*) from core.hitos_compromiso h
           where h.compromiso_id = cmp.id) as hitos_total,
         (select count(*) from core.compromiso_demandas cd
           where cd.compromiso_id = cmp.id) as n_demandas,
         cmp.fecha_ultima_actualizacion,
         cmp.fecha_inicio
    from core.compromisos cmp
    left join core.cat_estados_seguimiento es on es.id = cmp.estado_seguimiento_id
    left join core.cat_unidades_organicas uo on uo.id = cmp.unidad_responsable_id
   order by cmp.codigo_compromiso
`)).rows;

console.log(JSON.stringify(out, null, 2));
await c.end();