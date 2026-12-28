import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
for (const t of ['hitos_compromiso', 'hitos_compromiso_estado_historico']) {
  const cc = await c.query(`
    select column_name from information_schema.columns
     where table_schema='core' and table_name=$1 order by ordinal_position`, [t]);
  console.log(`${t}: ${cc.rows.map((x) => x.column_name).join(', ')}`);
}
await c.end();
