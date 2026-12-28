// Auditoría estática: columnas referenciadas en los repos de extensión vs.
// columnas reales de core.* en Neon. Read-only.
import { Client } from 'pg';
import { readFileSync } from 'node:fs';
process.loadEnvFile('.env');

const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
await c.connect();
const { rows } = await c.query(`
  select table_name, column_name
    from information_schema.columns
   where table_schema = 'core'`);
await c.end();

const todas = new Set(rows.map((r) => r.column_name));
const porTabla = new Map();
for (const r of rows) {
  if (!porTabla.has(r.table_name)) porTabla.set(r.table_name, new Set());
  porTabla.get(r.table_name).add(r.column_name);
}

const archivos = [
  'lib/db/repos/commitments-escalamientos.ts',
  'lib/db/repos/commitments-mediacion.ts',
  'lib/db/repos/commitments-devoluciones.ts',
  'lib/db/repos/commitments-sensemaking.ts',
  'lib/db/repos/commitments-actores.ts',
  'lib/db/repos/commitments-extensiones-comun.ts',
];

let problemas = 0;
for (const archivo of archivos) {
  const src = readFileSync(archivo, 'utf8');

  // 1) Listas de columnas en INSERT INTO core.tabla (...)
  const insertRe = /insert into core\.(\w+)\s*\(([^)]+)\)/gis;
  let m;
  while ((m = insertRe.exec(src))) {
    const tabla = m[1];
    const cols = m[2].split(',').map((s) => s.trim()).filter((s) => /^[a-z_]+$/.test(s));
    const reales = porTabla.get(tabla);
    if (!reales) { console.log(`[${archivo}] tabla desconocida: ${tabla}`); problemas++; continue; }
    for (const col of cols) {
      if (!reales.has(col)) {
        console.log(`[${archivo}] INSERT ${tabla}: columna inexistente «${col}»`);
        problemas++;
      }
    }
  }

  // 2) add("columna", ...) en UPDATE dinámico
  const addRe = /add\(\s*"([a-z_]+)"/g;
  while ((m = addRe.exec(src))) {
    if (!todas.has(m[1])) {
      console.log(`[${archivo}] add(): columna inexistente «${m[1]}»`);
      problemas++;
    }
  }

  // 3) Referencias calificadas alias.columna en SQL
  const refRe = /\b(?:s|e|v|d|p|a|c|uo|u|hp|h|ses|conf)\.([a-z_]+)\b/g;
  const vistas = new Set();
  while ((m = refRe.exec(src))) {
    const col = m[1];
    if (!todas.has(col) && !vistas.has(col)) {
      vistas.add(col);
      console.log(`[${archivo}] referencia calificada sospechosa: «${col}»`);
      problemas++;
    }
  }
}
console.log(problemas === 0 ? 'AUDITORÍA OK · sin columnas inexistentes' : `AUDITORÍA: ${problemas} hallazgo(s)`);
