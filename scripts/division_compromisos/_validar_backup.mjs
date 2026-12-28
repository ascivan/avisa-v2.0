import { Client } from 'pg';
import { readFileSync } from 'node:fs';
process.loadEnvFile('.env');

const backupPath = process.argv[2];
const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
console.log('BACKUP_MANIFIESTO', JSON.stringify({
  generado_en: backup.generado_en,
  modo: backup.modo,
  usuario_id: backup.usuario_id,
  parametros: backup.parametros,
  conteos: backup.conteos,
  advertencias_por_tipo: backup.advertencias_por_tipo,
  anuladas_excluidas: backup.anuladas_excluidas.map((a) => a.codigo),
}));
console.log('BACKUP_FILAS', backup.filas.length);
const malas = backup.filas.filter((f) =>
  f.antes.clase !== 'compromiso' ||
  f.antes.cadencia_dias !== null ||
  f.antes.madurez_probatoria !== null ||
  f.antes.es_legado !== true ||
  f.antes.version !== 1 ||
  !f.campos.clase || f.campos.clase.despues !== 'accion_sensible' ||
  !f.campos.cadencia_dias || f.campos.cadencia_dias.despues !== 21 ||
  !f.campos.madurez_probatoria || f.campos.madurez_probatoria.despues !== 'verbal'
);
console.log('BACKUP_FILAS_INVALIDAS', malas.length);
console.log('BACKUP_ASOCIADOS', JSON.stringify(Object.fromEntries(
  Object.entries(backup.asociados).map(([k, v]) => [k, v.length])
)));

const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
await c.query(`select set_config('app.rol_codigo','administrador',false)`);

let preservadosMal = 0;
let aplicadosMal = 0;
for (const f of backup.filas) {
  const r = await c.query(
    `select clase, cadencia_dias, madurez_probatoria, es_legado, version,
            fecha_ultima_actualizacion, updated_at
       from core.compromisos where id = $1`,
    [f.id],
  );
  const row = r.rows[0];
  if (!row) { preservadosMal++; continue; }
  if (
    row.clase !== 'accion_sensible' ||
    row.cadencia_dias !== 21 ||
    row.madurez_probatoria !== 'verbal'
  ) aplicadosMal++;
  if (
    row.es_legado !== f.antes.es_legado ||
    row.version !== f.antes.version ||
    String(row.fecha_ultima_actualizacion) !== String(f.antes.fecha_ultima_actualizacion) ||
    String(row.updated_at) !== String(f.antes.updated_at)
  ) preservadosMal++;
}
console.log('FILAS_APLICADAS_MAL', aplicadosMal);
console.log('FILAS_METADATOS_NO_PRESERVADOS', preservadosMal);

const audit = await c.query(`
  select count(*)::int as n,
         count(*) filter (where tabla='core.compromisos' and accion='UPDATE' and rol_codigo='administrador')::int as ok,
         count(distinct registro_id)::int as registros
    from audit.cambios
   where created_at > now() - interval '10 minutes'`);
console.log('AUDIT_RECIENTE', JSON.stringify(audit.rows[0]));

const auditMuestra = await c.query(`
  select tabla, registro_id, accion, usuario_id, rol_codigo,
         datos_antes->>'clase' as antes_clase,
         datos_despues->>'clase' as despues_clase,
         datos_despues->>'cadencia_dias' as despues_cadencia_dias,
         datos_despues->>'madurez_probatoria' as despues_madurez
    from audit.cambios
   where created_at > now() - interval '10 minutes'
   order by created_at desc limit 2`);
console.log('AUDIT_MUESTRA', JSON.stringify(auditMuestra.rows));

await c.end();
