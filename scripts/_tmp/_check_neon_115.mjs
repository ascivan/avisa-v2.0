// Verificación read-only del estado de Neon respecto a la migración 115.
import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();

const cols = await c.query(`
  select column_name, data_type, is_nullable, column_default
    from information_schema.columns
   where table_schema='core' and table_name='feature_flags'
   order by ordinal_position`);
console.log('## core.feature_flags columnas');
for (const r of cols.rows) console.log(`${r.column_name} | ${r.data_type} | null=${r.is_nullable} | def=${r.column_default}`);

const pk = await c.query(`
  select a.attname
    from pg_index i
    join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
   where i.indrelid='core.feature_flags'::regclass and i.indisprimary`);
console.log('PK:', pk.rows.map(r => r.attname).join(', ') || '(ninguna)');

const filas = await c.query(`select * from core.feature_flags order by 1 limit 30`);
console.log(`## filas (${filas.rows.length})`);
for (const r of filas.rows) console.log(JSON.stringify(r));

const log = await c.query(`select clave, aplicada_en from core.migracion_log order by aplicada_en desc limit 6`);
console.log('## migracion_log (últimas 6)');
for (const r of log.rows) console.log(`${r.clave}  ${r.aplicada_en.toISOString()}`);

const tablas = await c.query(`
  select table_name from information_schema.tables
   where table_schema='core' and table_name like 'compromiso%'
   order by table_name`);
console.log('## tablas core.compromiso*');
for (const r of tablas.rows) console.log(r.table_name);

const colsComp = await c.query(`
  select column_name from information_schema.columns
   where table_schema='core' and table_name='compromisos'
     and column_name in ('clase','clima_social','riesgo_recurrencia','percepcion_actores','expectativa_confianza','respaldo_directivo','bloqueo_cronico')
   order by column_name`);
console.log('## columnas extensión en core.compromisos:', colsComp.rows.map(r => r.column_name).join(', ') || '(ninguna)');

await c.end();
