// Exploración READ-ONLY del esquema y datos reales para diseñar la herramienta
// de división/reclasificación de compromisos. No escribe nada en la BD.
// Uso: node scripts/division_compromisos/_explorar_schema.mjs
import { Client } from 'pg';

process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);

const out = {};

// 1) Check constraints reales sobre core.compromisos
out.constraints = (await c.query(`
  select conname, pg_get_constraintdef(oid) as def
    from pg_constraint
   where conrelid = 'core.compromisos'::regclass
     and contype = 'c'
   order by conname
`)).rows;

// 2) Columnas de core.compromisos
out.columnas_compromisos = (await c.query(`
  select column_name, data_type, is_nullable, column_default
    from information_schema.columns
   where table_schema='core' and table_name='compromisos'
   order by ordinal_position
`)).rows;

// 3) Tablas asociadas (core) que referencian compromisos + conteo de filas
out.tablas_asociadas = (await c.query(`
  select t.table_name,
         (xpath('/row/cnt/text()',
                query_to_xml(format('select count(*) as cnt from core.%I', t.table_name),
                             false, true, '')))[1]::text::int as filas
    from information_schema.tables t
   where t.table_schema='core'
     and (t.table_name like 'compromiso_%' or t.table_name like 'hitos_compromiso%')
   order by t.table_name
`)).rows;

// 4) Distribuciones clave de las 56 filas
out.dist_clase = (await c.query(`
  select clase, count(*) from core.compromisos group by clase order by 2 desc
`)).rows;
out.dist_estado = (await c.query(`
  select es.codigo, count(*)
    from core.compromisos cmp
    left join core.cat_estados_seguimiento es on es.id = cmp.estado_seguimiento_id
   group by es.codigo order by 2 desc
`)).rows;
out.dist_legado = (await c.query(`
  select es_legado, anulado_en is not null as anulado, count(*)
    from core.compromisos group by 1,2 order by 3 desc
`)).rows;
out.dist_fuente_tipo = (await c.query(`
  select fuente_tipo, count(*) from core.compromisos group by 1 order by 2 desc
`)).rows;
out.dist_cadencia = (await c.query(`
  select cadencia_meses, cadencia_dias, count(*)
    from core.compromisos group by 1,2 order by 3 desc
`)).rows;
out.dist_mesa = (await c.query(`
  select (mesa_id is not null) as tiene_mesa, (caso_id is not null) as tiene_caso,
         (unidad_responsable_id is not null) as tiene_unidad, count(*)
    from core.compromisos group by 1,2,3 order by 4 desc
`)).rows;
out.dist_madurez = (await c.query(`
  select madurez_probatoria, count(*) from core.compromisos group by 1 order by 2 desc
`)).rows;
out.fuente_verificable = (await c.query(`
  select
    count(*) filter (where nullif(trim(coalesce(fuente_actualizacion,'')),'') is not null
                        or documento_fuente_id is not null) as con_fuente,
    count(*) filter (where nullif(trim(coalesce(fuente_actualizacion,'')),'') is null
                        and documento_fuente_id is null) as sin_fuente
    from core.compromisos
`)).rows;

// 5) Hitos por compromiso (distribución)
out.hitos_por_compromiso = (await c.query(`
  select n_hitos, count(*) as n_compromisos from (
    select cmp.id, count(h.id) as n_hitos
      from core.compromisos cmp
      left join core.hitos_compromiso h on h.compromiso_id = cmp.id
     group by cmp.id
  ) s group by n_hitos order by n_hitos
`)).rows;

// 6) Columnas de tablas asociadas clave (para el reporte de pérdida)
for (const t of ['compromiso_actualizaciones','compromiso_propuestas','compromiso_formularios',
                 'compromiso_vinculos','compromiso_demandas','compromiso_conflictos',
                 'hitos_compromiso','hitos_compromiso_estado_historico','compromiso_avance_reportes']) {
  out['cols_' + t] = (await c.query(`
    select column_name from information_schema.columns
     where table_schema='core' and table_name=$1 order by ordinal_position
  `, [t])).rows.map(r => r.column_name);
}

console.log(JSON.stringify(out, null, 2));
await c.end();