// Diagnóstico read-only: roles, grants y RLS de las tablas de 115 en Neon.
import { Client } from 'pg';
process.loadEnvFile('.env');

function usuario(url) { try { return new URL(url).username; } catch { return '?'; } }
console.log('APP_DATABASE_URL user:', usuario(process.env.APP_DATABASE_URL ?? ''));
console.log('DATABASE_URL user:', usuario(process.env.DATABASE_URL ?? ''));
console.log('NEON_OWNER_URL user:', usuario(process.env.NEON_OWNER_URL ?? ''));

const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();

const roles = await c.query(`select rolname from pg_roles where rolname like 'avisa%' order by 1`);
console.log('roles avisa*:', roles.rows.map(r => r.rolname).join(', '));

const tablas = ['compromiso_escalamientos','compromiso_sesiones_mediacion','compromiso_sesion_posiciones','compromiso_sesion_acuerdos','compromiso_sesion_consentimientos','compromiso_devoluciones','compromiso_sensemaking','compromiso_percepciones','compromiso_actor_vinculo','feature_flags'];
for (const rol of ['avisa_api','avisa_app']) {
  const existe = roles.rows.some(r => r.rolname === rol);
  if (!existe) { console.log(`${rol}: NO EXISTE`); continue; }
  const { rows } = await c.query(`
    select t.table_name,
           has_table_privilege($1, 'core.'||t.table_name, 'SELECT') as sel,
           has_table_privilege($1, 'core.'||t.table_name, 'INSERT') as ins,
           has_table_privilege($1, 'core.'||t.table_name, 'UPDATE') as upd
      from information_schema.tables t
     where t.table_schema='core' and t.table_name = any($2)
     order by t.table_name`, [rol, tablas]);
  console.log(`## grants ${rol}`);
  for (const r of rows) console.log(`${r.table_name}: select=${r.sel} insert=${r.ins} update=${r.upd}`);
}

const rolActual = await c.query(`select pg_get_functiondef('core.rol_actual()'::regproc) as def`);
console.log('## core.rol_actual()\n' + rolActual.rows[0].def);

const pol = await c.query(`
  select tablename, policyname, cmd, roles, qual, with_check
    from pg_policies
   where schemaname='core' and tablename = any($1)
   order by tablename, policyname`, [tablas]);
console.log('## políticas RLS');
for (const r of pol.rows) console.log(`${r.tablename} · ${r.policyname} · ${r.cmd} · roles=${r.roles} · using=${r.qual} · check=${r.with_check}`);

await c.end();
