// Verificación read-only PREVIA a aplicar 115: estado RLS/políticas de
// core.feature_flags y confirmación de que 115 aún no está aplicada.
import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();

const rls = await c.query(`
  select relrowsecurity, relforcerowsecurity
    from pg_class where oid = 'core.feature_flags'::regclass`);
console.log('## RLS actual de core.feature_flags');
console.log(JSON.stringify(rls.rows[0]));

const pol = await c.query(`
  select policyname, cmd, permissive
    from pg_policies
   where schemaname = 'core' and tablename = 'feature_flags'
   order by policyname`);
console.log(`## políticas preexistentes (${pol.rows.length})`);
for (const r of pol.rows) console.log(`${r.policyname} | ${r.cmd} | ${r.permissive}`);

const log = await c.query(`
  select clave from core.migracion_log
   where clave in ('113_extraccion_mensajes','114_compromisos_tres_clases','115_compromisos_extensiones')
   order by clave`);
console.log('## migracion_log (113/114/115):', log.rows.map(r => r.clave).join(', '));

const n = await c.query(`select count(*)::int as n from core.feature_flags`);
console.log('## filas actuales en feature_flags:', n.rows[0].n);

await c.end();