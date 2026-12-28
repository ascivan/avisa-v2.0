/**
 * dry_run.ts · Herramienta de división/reclasificación de compromisos (READ-ONLY)
 * =============================================================================
 * Analiza las filas reales de core.compromisos y produce, SIN escribir nada:
 *   · clase propuesta + confianza + motivos por fila (heurísticas sobre datos),
 *   · advertencias de pérdida/inconsistencia por fila con los conteos reales
 *     de datos asociados que las disparan (hitos, historial, cortes, propuestas,
 *     formularios, demandas, vínculos, extensiones 115),
 *   · resumen agregado.
 *
 * Diseño completo: docs/06_operacion/HERRAMIENTA_DIVISION_COMPROMISOS.md
 * Reglas compartidas con la aplicación: scripts/division_compromisos/reglas.ts
 *
 * Uso:
 *   node --experimental-strip-types scripts/division_compromisos/dry_run.ts
 *   node --experimental-strip-types scripts/division_compromisos/dry_run.ts --json ruta.json
 *   node --experimental-strip-types scripts/division_compromisos/dry_run.ts --codigo CS-2017-0001_COMP001
 *
 * Seguridad: solo SELECT. La sesión se envuelve en BEGIN ... ROLLBACK para
 * garantizar un snapshot consistente y CERO escrituras. RLS: se fija
 * app.rol_codigo='administrador' tras conectar (igual que scripts/_tmp/_clase_dist.mjs).
 * Autocontenido: no importa repos de lib/ ni Angular; solo `pg`.
 */
import { Client } from "pg";
import { analizar } from "./reglas.ts";

process.loadEnvFile(".env");

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const jsonIdx = args.indexOf("--json");
  const jsonPath = jsonIdx >= 0 ? args[jsonIdx + 1] : "scripts/division_compromisos/reporte_dry_run.json";
  const codIdx = args.indexOf("--codigo");
  const filtroCodigo = codIdx >= 0 ? args[codIdx + 1] : null;

  const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
  await c.connect();
  // Snapshot consistente y CERO escrituras: todo termina en ROLLBACK.
  await c.query("begin");
  await c.query(`select set_config('app.rol_codigo','administrador',false)`);

  // Verificación de los valores exactos del check constraint de clase.
  const chk = await c.query(`
    select pg_get_constraintdef(oid) as def from pg_constraint
     where conrelid='core.compromisos'::regclass and conname='chk_compromisos_clase'`);
  const chkDef = chk.rows[0]?.def ?? "(no encontrado)";

  const { filas, resultados } = await analizar(c, filtroCodigo);

  // --- Agregados ---
  const porClase: Record<string, number> = { compromiso: 0, accion_sensible: 0, multisectorial: 0 };
  const porConfianza: Record<string, number> = { alta: 0, media: 0, baja: 0 };
  const porAdvertencia: Record<string, number> = {};
  let conAdvertencias = 0, bloqueadas = 0, requierenConversion = 0, cambian = 0;
  for (const r of resultados) {
    porClase[r.clase_propuesta]++;
    porConfianza[r.confianza]++;
    if (r.clase_propuesta !== r.clase_actual) cambian++;
    if (r.bloqueada) bloqueadas++;
    if (r.requiere_conversion) requierenConversion++;
    if (r.advertencias.length) conAdvertencias++;
    for (const a of r.advertencias) porAdvertencia[a.codigo] = (porAdvertencia[a.codigo] ?? 0) + 1;
  }

  const reporte = {
    generado_en: new Date().toISOString(),
    modo: "READ-ONLY (BEGIN ... ROLLBACK)",
    check_constraint_clase: chkDef,
    total_filas: filas.length,
    filas_analizadas: resultados.length,
    resumen: {
      por_clase_propuesta: porClase,
      por_confianza: porConfianza,
      cambian_de_clase: cambian,
      con_advertencias: conAdvertencias,
      bloqueadas: bloqueadas,
      requieren_conversion: requierenConversion,
      por_tipo_advertencia: porAdvertencia,
    },
    filas: resultados,
  };

  await c.query("rollback");
  await c.end();

  // --- Salida humana ---
  console.log("=== DRY-RUN READ-ONLY · División/reclasificación de compromisos ===");
  console.log(`CHECK clase: ${chkDef}`);
  console.log(`Filas en core.compromisos: ${filas.length} | analizadas: ${resultados.length}`);
  console.log("");
  console.log("--- Resumen agregado ---");
  console.log(`Clase propuesta: ${JSON.stringify(porClase)}`);
  console.log(`Confianza:       ${JSON.stringify(porConfianza)}`);
  console.log(`Cambian de clase: ${cambian} | con advertencias: ${conAdvertencias} | bloqueadas: ${bloqueadas} | requieren conversión: ${requierenConversion}`);
  console.log(`Advertencias por tipo: ${JSON.stringify(porAdvertencia, null, 0)}`);
  console.log("");
  console.log("--- Por fila (clase actual → propuesta [confianza] scores; advertencias) ---");
  for (const r of resultados) {
    const s = `C=${r.scores.compromiso} A=${r.scores.accion_sensible} M=${r.scores.multisectorial}`;
    const flags = [r.bloqueada ? "BLOQUEADA" : null, r.requiere_conversion ? "CONVERSIÓN" : null].filter(Boolean).join(" ");
    console.log(`${r.codigo}  ${r.clase_actual} → ${r.clase_propuesta} [${r.confianza}] (${s}) ${flags}`);
    for (const a of r.advertencias) console.log(`    [${a.severidad}] ${a.codigo}: ${a.detalle}`);
  }

  // --- JSON ---
  const { writeFileSync } = await import("node:fs");
  writeFileSync(jsonPath, JSON.stringify(reporte, null, 2));
  console.log("");
  console.log(`Reporte JSON escrito en: ${jsonPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
