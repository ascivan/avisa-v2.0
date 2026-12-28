import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);

const cols = await c.query(`
  select column_name, data_type, is_nullable, column_default
    from information_schema.columns
   where table_schema='core' and table_name='compromisos'
   order by ordinal_position`);
console.log('=== core.compromisos columns ===');
for (const r of cols.rows) console.log(`${r.column_name} | ${r.data_type} | null=${r.is_nullable} | def=${r.column_default}`);

const cons = await c.query(`
  select conname, pg_get_constraintdef(oid) as def
    from pg_constraint where conrelid='core.compromisos'::regclass order by conname`);
console.log('\n=== constraints ===');
for (const r of cons.rows) console.log(`${r.conname}: ${r.def}`);

const trg = await c.query(`
  select t.tgname, p.proname, pg_get_triggerdef(t.oid) as def, pg_get_functiondef(p.oid) as fn
    from pg_trigger t
    join pg_class cl on cl.oid=t.tgrelid
    join pg_namespace n on n.oid=cl.relnamespace
    join pg_proc p on p.oid=t.tgfoid
   where n.nspname='core' and cl.relname='compromisos' and not t.tgisinternal`);
console.log('\n=== triggers ===');
for (const r of trg.rows) {
  console.log(`--- ${r.tgname} (${r.proname}) ---`);
  console.log(r.def);
  console.log(r.fn);
}

const audit = await c.query(`
  select column_name, data_type, is_nullable, column_default
    from information_schema.columns
   where table_schema='audit' and table_name='cambios' order by ordinal_position`);
console.log('\n=== audit.cambios columns ===');
for (const r of audit.rows) console.log(`${r.column_name} | ${r.data_type} | null=${r.is_nullable} | def=${r.column_default}`);

const evt = await c.query(`
  select table_schema, table_name from information_schema.tables
   where table_name like '%evento%' order by 1,2`);
console.log('\n=== evento tables ===');
for (const r of evt.rows) console.log(`${r.table_schema}.${r.table_name}`);
for (const r of evt.rows) {
  const cc = await c.query(`
    select column_name, data_type, is_nullable, column_default
      from information_schema.columns
     where table_schema=$1 and table_name=$2 order by ordinal_position`, [r.table_schema, r.table_name]);
  console.log(`--- ${r.table_schema}.${r.table_name} ---`);
  for (const x of cc.rows) console.log(`  ${x.column_name} | ${x.data_type} | null=${x.is_nullable} | def=${x.column_default}`);
}

const dist = await c.query(`select clase, count(*)::int as n from core.compromisos group by clase order by clase`);
console.log('\n=== dist clase ===', JSON.stringify(dist.rows));

const anul = await c.query(`select codigo_compromiso, clase, anulado_en from core.compromisos where anulado_en is not null order by codigo_compromiso`);
console.log('=== anuladas ===', JSON.stringify(anul.rows));

const auditCount = await c.query(`select count(*)::int as n from audit.cambios`);
console.log('=== audit.cambios count ===', auditCount.rows[0].n);

await c.end();
