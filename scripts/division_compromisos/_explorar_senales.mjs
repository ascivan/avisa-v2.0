// Exploración READ-ONLY: señales de clasificación (unidad, caso espejo de mesa,
// naturaleza del caso, keywords). No escribe nada.
import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);
const out = {};

out.dist_unidad = (await c.query(`
  select uo.siglas, count(*) from core.compromisos cmp
    left join core.cat_unidades_organicas uo on uo.id=cmp.unidad_responsable_id
   group by uo.siglas order by 2 desc
`)).rows;

// ¿Algún compromiso.caso_id coincide con el caso espejo de una mesa?
out.caso_espejo_mesa = (await c.query(`
  select cmp.codigo_compromiso, cmp.caso_id, m.codigo as mesa_codigo, m.titulo as mesa_titulo
    from core.compromisos cmp
    join core.mesas_dialogo m on m.caso_id = cmp.caso_id
   order by cmp.codigo_compromiso
`)).rows;

// Columnas de core.casos para entender naturaleza/tipo
out.cols_casos = (await c.query(`
  select column_name from information_schema.columns
   where table_schema='core' and table_name='casos' order by ordinal_position
`)).rows.map(r=>r.column_name);

// Naturaleza / tipo de los casos de los compromisos (columnas reales)
out.casos_de_compromisos = (await c.query(`
  select cmp.codigo_compromiso, ca.codigo_caso as caso_codigo,
         ca.nombre_caso as caso_nombre, ca.nivel_riesgo_id, ca.ciclo_intervencion_id
    from core.compromisos cmp
    left join core.casos ca on ca.id = cmp.caso_id
   order by cmp.codigo_compromiso
`)).rows;

console.log(JSON.stringify(out, null, 2));
await c.end();