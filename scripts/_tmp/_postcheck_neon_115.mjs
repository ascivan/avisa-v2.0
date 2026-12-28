// Verificación read-only POST aplicación de 115 en Neon. Sale con código 1 si
// alguna aserción falla. No hace escrituras.
import { Client } from 'pg';
process.loadEnvFile('.env');
const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
let fallos = 0;
function check(nombre, ok, detalle = '') {
  console.log(`${ok ? 'OK  ' : 'FALLO'} · ${nombre}${detalle ? ' · ' + detalle : ''}`);
  if (!ok) fallos++;
}

// 1 · migracion_log contiene 115
const log = await c.query(`select clave, aplicada_en from core.migracion_log where clave = '115_compromisos_extensiones'`);
check('115 en migracion_log', log.rows.length === 1, log.rows[0]?.aplicada_en?.toISOString());

// 2 · columnas nuevas en feature_flags + PK codigo (sin clave)
const cols = await c.query(`select column_name from information_schema.columns where table_schema='core' and table_name='feature_flags'`);
const colSet = new Set(cols.rows.map(r => r.column_name));
const nuevasCols = ['es_extension', 'valor', 'actualizado_en', 'actualizado_por', 'activado_en', 'activado_por', 'metadata_json'];
check('columnas nuevas en feature_flags', nuevasCols.every(x => colSet.has(x)), [...colSet].sort().join(','));
check('PK codigo presente / clave ausente', colSet.has('codigo') && !colSet.has('clave'));

// 3 · 26 filas: 9 viejas activo=false + 17 nuevas activo=true
const total = await c.query(`select count(*)::int n from core.feature_flags`);
check('26 filas totales', total.rows[0].n === 26, `n=${total.rows[0].n}`);
const viejas = ['M11_mype', 'M12_acuicultura', 'M13_cites', 'M4_sesigue', 'c7_domain_ready', 'chat_v4', 'communities', 'lex_import', 'qda_import'];
const v = await c.query(`select count(*)::int n from core.feature_flags where codigo = any($1) and activo = false`, [viejas]);
check('9 filas viejas intactas (activo=false)', v.rows[0].n === 9, `n=${v.rows[0].n}`);
const act = await c.query(`select count(*)::int n from core.feature_flags where activo = true`);
check('17 flags nuevos activo=true', act.rows[0].n === 17, `n=${act.rows[0].n}`);
const nuc = await c.query(`select count(*)::int n from core.feature_flags where es_extension = false`);
check('3 núcleo es_extension=false', nuc.rows[0].n === 3, `n=${nuc.rows[0].n}`);

// 4 · 14 columnas de extensión en core.compromisos (ALTER TABLE de 115)
const extCols = ['respaldo_directivo', 'requerimiento_oficio', 'requerimiento_fecha', 'requerimiento_destinatario', 'causa_raiz', 'medida_preventiva', 'riesgo_recurrencia', 'proxima_revision_recurrencia', 'resultados_intangibles', 'evidencia_recepcion_social', 'expectativa_confianza', 'percepcion_actores', 'percepcion_actores_nota', 'legitimidad_territorial'];
const cc = await c.query(`select column_name from information_schema.columns where table_schema='core' and table_name='compromisos' and column_name = any($1)`, [extCols]);
check('14 columnas extensión en core.compromisos', cc.rows.length === 14, cc.rows.map(r => r.column_name).sort().join(','));

// 5 · 9 tablas nuevas
const tablas = ['compromiso_escalamientos', 'compromiso_sesiones_mediacion', 'compromiso_sesion_posiciones', 'compromiso_sesion_acuerdos', 'compromiso_sesion_consentimientos', 'compromiso_devoluciones', 'compromiso_sensemaking', 'compromiso_percepciones', 'compromiso_actor_vinculo'];
const tt = await c.query(`select table_name from information_schema.tables where table_schema='core' and table_name = any($1)`, [tablas]);
check('9 tablas nuevas de 115', tt.rows.length === 9, tt.rows.map(r => r.table_name).sort().join(','));

// 6 · modo en compromiso_formularios
const modo = await c.query(`select 1 from information_schema.columns where table_schema='core' and table_name='compromiso_formularios' and column_name = 'modo'`);
check('core.compromiso_formularios.modo', modo.rows.length === 1);

// 7 · RLS enable+force y políticas p_select/p_insert/p_update
const rls = await c.query(`select relrowsecurity, relforcerowsecurity from pg_class where oid = 'core.feature_flags'::regclass`);
check('RLS enable+force en feature_flags', Boolean(rls.rows[0].relrowsecurity && rls.rows[0].relforcerowsecurity), JSON.stringify(rls.rows[0]));
const pol = await c.query(`select policyname from pg_policies where schemaname='core' and tablename='feature_flags' order by policyname`);
check('políticas p_select/p_insert/p_update', pol.rows.map(r => r.policyname).join(',') === 'p_insert,p_select,p_update', pol.rows.map(r => r.policyname).join(','));

// 8 · la query del contrato TS (alias codigo as clave) funciona en Neon
const q = await c.query(`select codigo as clave, descripcion, activo, es_extension, valor, coalesce(actualizado_en, activado_en) as actualizado_en from core.feature_flags order by es_extension, codigo`);
check('query listFeatureFlags (alias codigo as clave)', q.rows.length === 26 && q.rows.every(r => typeof r.clave === 'string'), `filas=${q.rows.length}`);

await c.end();
console.log(fallos === 0 ? '\nPOST-CHECK 115 NEON: TODO OK' : `\nPOST-CHECK 115 NEON: ${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);