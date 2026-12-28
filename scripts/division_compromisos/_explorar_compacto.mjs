// Exploración READ-ONLY compacta: señales por fila + distribuciones agregadas.
import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);
const out = {};
out.dist_formal_verbal = (await c.query(`select formal_verbal, count(*) from core.compromisos group by 1 order by 2 desc`)).rows;
out.dist_asumido = (await c.query(`select asumido_ministro, count(*) from core.compromisos group by 1 order by 2 desc`)).rows;
out.dist_priorizado = (await c.query(`select priorizado, count(*) from core.compromisos group by 1 order by 2 desc`)).rows;
out.dist_tipo = (await c.query(`select tipo_compromiso, count(*) from core.compromisos group by 1 order by 2 desc`)).rows;
out.filas = (await c.query(`
  select cmp.codigo_compromiso as codigo,
         left(cmp.titulo, 130) as titulo,
         es.codigo as estado,
         (cmp.anulado_en is not null) as anulado,
         cmp.priorizado, cmp.asumido_ministro, cmp.formal_verbal,
         (select count(*) from core.hitos_compromiso h where h.compromiso_id=cmp.id and h.anulado_en is null) as hitos,
         (select count(*) from core.compromiso_demandas cd where cd.compromiso_id=cmp.id) as demandas
    from core.compromisos cmp
    left join core.cat_estados_seguimiento es on es.id=cmp.estado_seguimiento_id
   order by cmp.codigo_compromiso
`)).rows;
console.log(JSON.stringify(out, null, 2));
await c.end();