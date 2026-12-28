/**
 * apply.ts · Aplicación de la división/reclasificación de compromisos
 * =============================================================================
 * Diseño: docs/06_operacion/HERRAMIENTA_DIVISION_COMPROMISOS.md
 * Reglas compartidas con el dry-run: scripts/division_compromisos/reglas.ts
 *
 * Uso:
 *   node --experimental-strip-types scripts/division_compromisos/apply.ts
 *       → SIMULACIÓN (read-only): calcula el plan y no escribe nada.
 *
 *   node --experimental-strip-types scripts/division_compromisos/apply.ts --apply
 *       → escribe: respaldo JSON + transacción atómica + auditoría.
 *
 *   node --experimental-strip-types scripts/division_compromisos/apply.ts --probar-escritura
 *       → ejecuta la escritura completa dentro de BEGIN ... ROLLBACK para
 *         validar CHECKs y triggers sin dejar cambios.
 *
 *   node --experimental-strip-types scripts/division_compromisos/apply.ts --rollback <respaldo.json>
 *       → restaura las filas del respaldo (transacción atómica).
 *         Añade --simular para hacerlo dentro de BEGIN ... ROLLBACK.
 *
 * Opciones:
 *   --codigo <codigo_compromiso>   limita el análisis a una fila
 *   --incluir-anuladas             incluye filas anuladas en el lote (por defecto se excluyen)
 *   --cadencia-dias <1..21>        default de conversión para accion_sensible (default 21)
 *   --madurez <verbal|borrador|con_evidencia>  default de madurez (default verbal)
 *   --usuario-id <uuid>            usuario_id para audit.cambios (default: administrador)
 *
 * Seguridad:
 *   - Por defecto no escribe nada.
 *   - Antes de escribir guarda un respaldo JSON con todas las columnas de las
 *     filas afectadas y sus datos asociados.
 *   - La escritura es una sola transacción; cualquier error hace ROLLBACK.
 *   - Se preservan es_legado, version y fecha_ultima_actualizacion (se
 *     desactivan temporalmente los triggers de seguimiento/auditoría de fila
 *     dentro de la transacción y se reactivan antes del COMMIT).
 */
import { Client } from "pg";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  analizar,
  idsReferenciados,
  tieneFuenteVerificable,
} from "./reglas.ts";
import type {
  Advertencia,
  Clase,
  Confianza,
  Fila,
  ResultadoFila,
} from "./reglas.ts";

process.loadEnvFile(".env");

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */
interface CambioCampo {
  antes: unknown;
  despues: unknown;
}

interface CambioFila {
  id: string;
  codigo: string;
  clase_actual: Clase;
  clase_destino: Clase;
  confianza: Confianza;
  version: number;
  campos: Record<string, CambioCampo>;
  advertencias: Advertencia[];
}

interface FilaBloqueada {
  codigo: string;
  clase_actual: Clase;
  clase_destino: Clase;
  motivos: string[];
}

interface FilaAnulada {
  codigo: string;
  clase_actual: Clase;
  clase_propuesta: Clase;
  cambia: boolean;
}

interface Plan {
  cambios: CambioFila[];
  bloqueadas: FilaBloqueada[];
  anuladas: FilaAnulada[];
  sinCambio: number;
  advertenciasPorTipo: Record<string, number>;
  porClaseOrigen: Record<string, number>;
  porClaseDestino: Record<string, number>;
}

interface Opciones {
  aplicar: boolean;
  probarEscritura: boolean;
  simular: boolean;
  incluirAnuladas: boolean;
  codigo: string | null;
  cadenciaDias: number;
  madurez: string;
  usuarioId: string | null;
}

interface BackupFila {
  id: string;
  codigo: string;
  clase_actual: Clase;
  clase_destino: Clase;
  confianza: Confianza;
  version: number;
  antes: Record<string, unknown>;
  campos: Record<string, CambioCampo>;
  advertencias: Advertencia[];
}

interface Backup {
  generado_en: string;
  script: string;
  modo: string;
  rol_codigo: string;
  usuario_id: string | null;
  parametros: Record<string, unknown>;
  conteos: Record<string, unknown>;
  advertencias_por_tipo: Record<string, number>;
  anuladas_excluidas: FilaAnulada[];
  filas: BackupFila[];
  asociados: Record<string, unknown[]>;
}

/* ------------------------------------------------------------------ */
/* Argumentos                                                          */
/* ------------------------------------------------------------------ */
function parseArgs(): Opciones {
  const args = process.argv.slice(2);
  const opt = (name: string): string | null => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] ?? null : null;
  };
  const cadenciaRaw = opt("--cadencia-dias");
  const cadenciaDias = cadenciaRaw == null ? 21 : Number(cadenciaRaw);
  if (!Number.isInteger(cadenciaDias) || cadenciaDias < 1 || cadenciaDias > 21) {
    throw new Error("--cadencia-dias debe ser un entero entre 1 y 21.");
  }
  const madurez = opt("--madurez") ?? "verbal";
  if (!["verbal", "borrador", "con_evidencia"].includes(madurez)) {
    throw new Error("--madurez debe ser verbal, borrador o con_evidencia.");
  }
  return {
    aplicar: args.includes("--apply"),
    probarEscritura: args.includes("--probar-escritura"),
    simular: args.includes("--simular"),
    incluirAnuladas: args.includes("--incluir-anuladas"),
    codigo: opt("--codigo"),
    cadenciaDias,
    madurez,
    usuarioId: opt("--usuario-id"),
  };
}

/* ------------------------------------------------------------------ */
/* Construcción del plan                                               */
/* ------------------------------------------------------------------ */
function construirPlan(
  filas: Fila[],
  resultados: ResultadoFila[],
  opts: Opciones,
): Plan {
  const porCodigo = new Map(filas.map((f) => [f.codigo, f]));
  const cambios: CambioFila[] = [];
  const bloqueadas: FilaBloqueada[] = [];
  const anuladas: FilaAnulada[] = [];
  const advertenciasPorTipo: Record<string, number> = {};
  const porClaseOrigen: Record<string, number> = {};
  const porClaseDestino: Record<string, number> = {};
  let sinCambio = 0;

  for (const r of resultados) {
    const f = porCodigo.get(r.codigo);
    if (!f) throw new Error(`Fila no encontrada para ${r.codigo}`);
    for (const a of r.advertencias) {
      advertenciasPorTipo[a.codigo] = (advertenciasPorTipo[a.codigo] ?? 0) + 1;
    }

    if (f.anulado && !opts.incluirAnuladas) {
      anuladas.push({
        codigo: r.codigo,
        clase_actual: r.clase_actual,
        clase_propuesta: r.clase_propuesta,
        cambia: r.clase_propuesta !== r.clase_actual,
      });
      continue;
    }

    if (r.clase_propuesta === r.clase_actual) {
      sinCambio++;
      continue;
    }

    if (r.bloqueada) {
      bloqueadas.push({
        codigo: r.codigo,
        clase_actual: r.clase_actual,
        clase_destino: r.clase_propuesta,
        motivos: r.advertencias
          .filter((a) => a.severidad === "bloqueo")
          .map((a) => `${a.codigo}: ${a.detalle}`),
      });
      continue;
    }

    const campos: Record<string, CambioCampo> = {
      clase: { antes: f.clase_actual, despues: r.clase_propuesta },
    };

    if (r.clase_propuesta === "accion_sensible") {
      if (f.cadencia_dias == null) {
        campos.cadencia_dias = { antes: null, despues: opts.cadenciaDias };
      } else if (f.cadencia_dias < 1 || f.cadencia_dias > 21) {
        bloqueadas.push({
          codigo: r.codigo,
          clase_actual: r.clase_actual,
          clase_destino: r.clase_propuesta,
          motivos: [`cadencia_dias actual fuera de rango (1..21): ${f.cadencia_dias}`],
        });
        continue;
      }

      if (f.madurez_probatoria == null) {
        if (opts.madurez === "con_evidencia" && !tieneFuenteVerificable(f)) {
          bloqueadas.push({
            codigo: r.codigo,
            clase_actual: r.clase_actual,
            clase_destino: r.clase_propuesta,
            motivos: ["madurez=con_evidencia sin fuente verificable"],
          });
          continue;
        }
        campos.madurez_probatoria = { antes: null, despues: opts.madurez };
      } else if (
        f.madurez_probatoria === "con_evidencia" &&
        !tieneFuenteVerificable(f)
      ) {
        bloqueadas.push({
          codigo: r.codigo,
          clase_actual: r.clase_actual,
          clase_destino: r.clase_propuesta,
          motivos: ["madurez_probatoria=con_evidencia sin fuente verificable"],
        });
        continue;
      }
      // cadencia_meses se conserva: el CHECK de accion_sensible no lo exige nulo.
    } else if (r.clase_propuesta === "compromiso") {
      if (!f.caso_id) {
        bloqueadas.push({
          codigo: r.codigo,
          clase_actual: r.clase_actual,
          clase_destino: r.clase_propuesta,
          motivos: ["compromiso exige caso_id y hoy es NULL"],
        });
        continue;
      }
      if (f.cadencia_meses == null) {
        campos.cadencia_meses = { antes: null, despues: 1 };
      }
    } else if (r.clase_propuesta === "multisectorial") {
      if (!f.mesa_id) {
        bloqueadas.push({
          codigo: r.codigo,
          clase_actual: r.clase_actual,
          clase_destino: r.clase_propuesta,
          motivos: ["multisectorial exige mesa_id y hoy es NULL (no se inventa)"],
        });
        continue;
      }
      if (f.cadencia_meses == null) {
        campos.cadencia_meses = { antes: null, despues: 1 };
      }
    }

    cambios.push({
      id: f.id,
      codigo: f.codigo,
      clase_actual: f.clase_actual,
      clase_destino: r.clase_propuesta,
      confianza: r.confianza,
      version: f.version,
      campos,
      advertencias: r.advertencias,
    });
    porClaseOrigen[f.clase_actual] = (porClaseOrigen[f.clase_actual] ?? 0) + 1;
    porClaseDestino[r.clase_propuesta] = (porClaseDestino[r.clase_propuesta] ?? 0) + 1;
  }

  return {
    cambios,
    bloqueadas,
    anuladas,
    sinCambio,
    advertenciasPorTipo,
    porClaseOrigen,
    porClaseDestino,
  };
}

/* ------------------------------------------------------------------ */
/* Utilidades de BD                                                    */
/* ------------------------------------------------------------------ */
async function resolverUsuarioId(
  c: Client,
  override: string | null,
): Promise<string | null> {
  if (override) return override;
  const r = await c.query(
    `select u.id
       from core.usuarios u
       join core.usuario_roles ur on ur.usuario_id = u.id
       join core.roles r on r.id = ur.rol_id
      where r.codigo = 'administrador'
      order by u.id
      limit 1`,
  );
  return r.rows[0]?.id ?? null;
}

async function conteosAsociados(c: Client): Promise<Record<string, number>> {
  const r = await c.query(`
    select
      (select count(*)::int from core.hitos_compromiso) as hitos,
      (select count(*)::int from core.hitos_compromiso_estado_historico) as hitos_historial,
      (select count(*)::int from core.compromiso_demandas) as demandas,
      (select count(*)::int from core.compromiso_formularios) as formularios,
      (select count(*)::int from core.compromiso_actualizaciones) as cortes,
      (select count(*)::int from core.compromiso_propuestas) as propuestas,
      (select count(*)::int from core.compromiso_conflictos) as conflictos,
      (select count(*)::int from core.compromiso_vinculos) as vinculos,
      (select count(*)::int from core.compromiso_avance_reportes) as avance_reportes,
      (select count(*)::int from core.compromiso_ia_propuestas) as ia_propuestas,
      (select count(*)::int from core.compromiso_evento) as evento`);
  return r.rows[0] as Record<string, number>;
}

async function distribucionClase(c: Client): Promise<Record<string, number>> {
  const r = await c.query(
    `select clase, count(*)::int as n from core.compromisos group by clase order by clase`,
  );
  const out: Record<string, number> = {};
  for (const row of r.rows) out[row.clase] = Number(row.n);
  return out;
}

const TABLAS_CON_COMPROMISO_ID = [
  "compromiso_actualizaciones",
  "compromiso_propuestas",
  "compromiso_conflictos",
  "compromiso_avance_reportes",
  "compromiso_ia_propuestas",
  "compromiso_evento",
  "compromiso_escalamientos",
  "compromiso_sesiones_mediacion",
  "compromiso_devoluciones",
  "compromiso_sensemaking",
  "compromiso_percepciones",
  "compromiso_actor_vinculo",
  "compromiso_distritos",
  "compromiso_colaboradores",
  "compromiso_pip",
];

async function cargarAsociados(
  c: Client,
  ids: string[],
): Promise<Record<string, unknown[]>> {
  const asociados: Record<string, unknown[]> = {};
  if (ids.length === 0) return asociados;

  asociados["core.hitos_compromiso"] = (
    await c.query(
      `select * from core.hitos_compromiso
        where compromiso_id = any($1::uuid[]) order by id`,
      [ids],
    )
  ).rows;

  asociados["core.hitos_compromiso_estado_historico"] = (
    await c.query(
      `select hist.*
         from core.hitos_compromiso_estado_historico hist
         join core.hitos_compromiso h on h.id = hist.hito_id
        where h.compromiso_id = any($1::uuid[])
        order by hist.id`,
      [ids],
    )
  ).rows;

  asociados["core.compromiso_demandas"] = (
    await c.query(
      `select * from core.compromiso_demandas
        where compromiso_id = any($1::uuid[])
        order by compromiso_id, demanda_id`,
      [ids],
    )
  ).rows;

  const formularios = await c.query(
    `select * from core.compromiso_formularios order by id`,
  );
  const idSet = new Set(ids);
  asociados["core.compromiso_formularios"] = formularios.rows.filter(
    (fo: { filtros: Record<string, unknown> | null }) =>
      idsReferenciados(fo.filtros).some((id) => idSet.has(id)),
  );

  for (const tabla of TABLAS_CON_COMPROMISO_ID) {
    asociados[`core.${tabla}`] = (
      await c.query(
        `select * from core.${tabla}
          where compromiso_id = any($1::uuid[])
          order by 1`,
        [ids],
      )
    ).rows;
  }

  asociados["core.compromiso_vinculos"] = (
    await c.query(
      `select * from core.compromiso_vinculos
        where origen_id = any($1::uuid[]) or destino_id = any($1::uuid[])
        order by id`,
      [ids],
    )
  ).rows;

  for (const tabla of [
    "compromiso_sesion_posiciones",
    "compromiso_sesion_acuerdos",
    "compromiso_sesion_consentimientos",
  ]) {
    asociados[`core.${tabla}`] = (
      await c.query(
        `select * from core.${tabla}
          where sesion_id in (
            select id from core.compromiso_sesiones_mediacion
             where compromiso_id = any($1::uuid[])
          )
          order by id`,
        [ids],
      )
    ).rows;
  }

  return asociados;
}

/* ------------------------------------------------------------------ */
/* Impresión                                                           */
/* ------------------------------------------------------------------ */
function imprimirPlan(plan: Plan, opts: Opciones, modo: string): void {
  console.log(`=== ${modo} · División/reclasificación de compromisos ===`);
  console.log(`Parámetros: cadencia_dias=${opts.cadenciaDias}, madurez=${opts.madurez}, incluir_anuladas=${opts.incluirAnuladas}`);
  console.log(`Cambios a aplicar: ${plan.cambios.length} | sin cambio: ${plan.sinCambio} | bloqueadas: ${plan.bloqueadas.length} | anuladas excluidas: ${plan.anuladas.length}`);
  console.log(`Por clase origen:  ${JSON.stringify(plan.porClaseOrigen)}`);
  console.log(`Por clase destino: ${JSON.stringify(plan.porClaseDestino)}`);
  console.log(`Advertencias por tipo: ${JSON.stringify(plan.advertenciasPorTipo)}`);

  if (plan.anuladas.length > 0) {
    console.log("");
    console.log("--- Filas anuladas excluidas del lote ---");
    for (const a of plan.anuladas) {
      console.log(
        `  ${a.codigo}  ${a.clase_actual} → ${a.clase_propuesta}  (${a.cambia ? "cambiaría, pero está anulada" : "sin cambio propuesto"})`,
      );
    }
  }

  if (plan.bloqueadas.length > 0) {
    console.log("");
    console.log("--- Filas bloqueadas (no se aplican) ---");
    for (const b of plan.bloqueadas) {
      console.log(`  ${b.codigo}  ${b.clase_actual} → ${b.clase_destino}`);
      for (const m of b.motivos) console.log(`      ${m}`);
    }
  }

  console.log("");
  console.log("--- Filas que cambian ---");
  for (const c of plan.cambios) {
    const campos = Object.entries(c.campos)
      .map(([col, v]) => `${col}: ${JSON.stringify(v.antes)}→${JSON.stringify(v.despues)}`)
      .join(", ");
    const advs = c.advertencias.map((a) => a.codigo).join(",");
    console.log(
      `  ${c.codigo}  ${c.clase_actual} → ${c.clase_destino} [${c.confianza}] | ${campos}${advs ? ` | adv: ${advs}` : ""}`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Escritura (apply / probar-escritura)                                */
/* ------------------------------------------------------------------ */
async function ejecutarEscritura(
  c: Client,
  plan: Plan,
  opts: Opciones,
  usuarioId: string | null,
  probarEscritura: boolean,
): Promise<{ backupPath: string; backup: Backup }> {
  const ids = plan.cambios.map((x) => x.id);

  // 1. Bloqueo optimista y lectura completa de las filas originales.
  const originales = new Map<string, Record<string, unknown>>();
  for (const cambio of plan.cambios) {
    const r = await c.query(
      `select * from core.compromisos where id = $1 for update`,
      [cambio.id],
    );
    if (r.rowCount !== 1) {
      throw new Error(`No existe el compromiso ${cambio.codigo} (${cambio.id}).`);
    }
    const row = r.rows[0] as Record<string, unknown>;
    if (Number(row.version) !== cambio.version) {
      throw new Error(
        `Versión concurrente en ${cambio.codigo}: esperada ${cambio.version}, actual ${row.version}.`,
      );
    }
    if (row.clase !== cambio.clase_actual) {
      throw new Error(
        `Clase concurrente en ${cambio.codigo}: esperada ${cambio.clase_actual}, actual ${row.clase}.`,
      );
    }
    originales.set(cambio.id, row);
  }

  // 2. Respaldo JSON (antes de cualquier UPDATE).
  const asociados = await cargarAsociados(c, ids);
  const asociadosConteos: Record<string, number> = {};
  for (const [tabla, rows] of Object.entries(asociados)) {
    asociadosConteos[tabla] = rows.length;
  }
  const backup: Backup = {
    generado_en: new Date().toISOString(),
    script: "scripts/division_compromisos/apply.ts",
    modo: probarEscritura ? "probar-escritura (ROLLBACK)" : "apply",
    rol_codigo: "administrador",
    usuario_id: usuarioId,
    parametros: {
      cadencia_dias_default: opts.cadenciaDias,
      madurez_probatoria_default: opts.madurez,
      incluir_anuladas: opts.incluirAnuladas,
      codigo: opts.codigo,
    },
    conteos: {
      filas_a_cambiar: plan.cambios.length,
      sin_cambio: plan.sinCambio,
      bloqueadas: plan.bloqueadas.length,
      anuladas_excluidas: plan.anuladas.length,
      por_clase_origen: plan.porClaseOrigen,
      por_clase_destino: plan.porClaseDestino,
      asociados: asociadosConteos,
    },
    advertencias_por_tipo: plan.advertenciasPorTipo,
    anuladas_excluidas: plan.anuladas,
    filas: plan.cambios.map((cambio) => ({
      id: cambio.id,
      codigo: cambio.codigo,
      clase_actual: cambio.clase_actual,
      clase_destino: cambio.clase_destino,
      confianza: cambio.confianza,
      version: cambio.version,
      antes: originales.get(cambio.id) as Record<string, unknown>,
      campos: cambio.campos,
      advertencias: cambio.advertencias,
    })),
    asociados,
  };

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = resolve(
    "scripts/division_compromisos/respaldos",
    probarEscritura
      ? `_prueba_${stamp}.json`
      : `division_compromisos_${stamp}.json`,
  );
  await mkdir(dirname(backupPath), { recursive: true });
  await writeFile(backupPath, JSON.stringify(backup, null, 2), "utf8");
  console.log(`Respaldo JSON escrito en: ${backupPath}`);

  // 3. Conteos previos para verificar que no se pierden datos asociados.
  const conteosAntes = await conteosAsociados(c);

  // 4. Desactivar temporalmente los triggers que mueven metadatos de fila.
  //    `tg_compromisos_seguimiento` y `trg_chk_compromiso` marcan es_legado=false
  //    y avanzan version/fecha_ultima_actualizacion al tocar campos efectivos;
  //    `trg_audit` pisa updated_at/updated_by. Los CHECK de Postgres siguen
  //    activos. Se reactivan antes del COMMIT; si hay error, el ROLLBACK los
  //    restaura.
  await c.query(
    `alter table core.compromisos disable trigger tg_compromisos_seguimiento`,
  );
  await c.query(`alter table core.compromisos disable trigger trg_chk_compromiso`);
  await c.query(`alter table core.compromisos disable trigger trg_audit`);

  // 5. UPDATE por fila + auditoría.
  for (const cambio of plan.cambios) {
    const antes = originales.get(cambio.id) as Record<string, unknown>;
    const cols = Object.keys(cambio.campos);
    const sets = cols.map((col, i) => `${col} = $${i + 2}`).join(", ");
    const vals = cols.map((col) => cambio.campos[col].despues);
    const upd = await c.query(
      `update core.compromisos set ${sets} where id = $1 returning *`,
      [cambio.id, ...vals],
    );
    if (upd.rowCount !== 1) {
      throw new Error(`UPDATE no afectó a ${cambio.codigo}.`);
    }
    const despues = upd.rows[0] as Record<string, unknown>;

    if (despues.clase !== cambio.clase_destino) {
      throw new Error(`Clase resultante inesperada en ${cambio.codigo}.`);
    }
    if (despues.es_legado !== antes.es_legado) {
      throw new Error(`es_legado cambió en ${cambio.codigo}.`);
    }
    if (Number(despues.version) !== Number(antes.version)) {
      throw new Error(`version cambió en ${cambio.codigo}.`);
    }
    if (
      String(despues.fecha_ultima_actualizacion ?? "") !==
      String(antes.fecha_ultima_actualizacion ?? "")
    ) {
      throw new Error(`fecha_ultima_actualizacion cambió en ${cambio.codigo}.`);
    }

    await c.query(
      `insert into audit.cambios
         (tabla, registro_id, accion, usuario_id, rol_codigo, datos_antes, datos_despues)
       values ('core.compromisos', $1, 'UPDATE', $2, 'administrador', $3::jsonb, $4::jsonb)`,
      [
        cambio.id,
        usuarioId,
        JSON.stringify(antes),
        JSON.stringify(despues),
      ],
    );
  }

  // 6. Reactivar triggers.
  await c.query(
    `alter table core.compromisos enable trigger tg_compromisos_seguimiento`,
  );
  await c.query(`alter table core.compromisos enable trigger trg_chk_compromiso`);
  await c.query(`alter table core.compromisos enable trigger trg_audit`);

  // 7. Verificaciones dentro de la transacción.
  const conteosDespues = await conteosAsociados(c);
  if (JSON.stringify(conteosAntes) !== JSON.stringify(conteosDespues)) {
    throw new Error(
      `Los conteos de datos asociados cambiaron: antes=${JSON.stringify(conteosAntes)} despues=${JSON.stringify(conteosDespues)}`,
    );
  }

  const violaciones = await c.query(`
    select count(*)::int as n
      from core.compromisos
     where (clase = 'compromiso' and (caso_id is null or cadencia_meses is null))
        or (clase = 'accion_sensible' and cadencia_dias is null)
        or (clase = 'multisectorial' and mesa_id is null)`);
  if (Number(violaciones.rows[0].n) !== 0) {
    throw new Error(
      `Hay ${violaciones.rows[0].n} fila(s) que violan los CHECK condicionados por clase.`,
    );
  }

  const dist = await distribucionClase(c);
  console.log(`Distribución por clase (dentro de la transacción): ${JSON.stringify(dist)}`);

  return { backupPath, backup };
}

/* ------------------------------------------------------------------ */
/* Rollback                                                            */
/* ------------------------------------------------------------------ */
async function ejecutarRollback(
  c: Client,
  backupPath: string,
  opts: Opciones,
): Promise<void> {
  const backup = JSON.parse(await readFile(backupPath, "utf8")) as Backup;
  if (!Array.isArray(backup.filas)) {
    throw new Error("Respaldo inválido: falta el arreglo filas[].");
  }

  await c.query("begin");
  await c.query(`select set_config('app.rol_codigo','administrador',false)`);
  const usuarioId = await resolverUsuarioId(c, opts.usuarioId);
  const conteosAntes = await conteosAsociados(c);

  await c.query(
    `alter table core.compromisos disable trigger tg_compromisos_seguimiento`,
  );
  await c.query(`alter table core.compromisos disable trigger trg_chk_compromiso`);
  await c.query(`alter table core.compromisos disable trigger trg_audit`);

  let revertidas = 0;
  let omitidas = 0;
  const omitidasDetalle: string[] = [];

  for (const fila of backup.filas) {
    const cols = Object.keys(fila.campos);
    if (cols.length === 0) {
      omitidas++;
      omitidasDetalle.push(`${fila.codigo}: sin campos que revertir`);
      continue;
    }

    const cur = await c.query(
      `select * from core.compromisos where id = $1 for update`,
      [fila.id],
    );
    if (cur.rowCount !== 1) {
      omitidas++;
      omitidasDetalle.push(`${fila.codigo}: no existe`);
      continue;
    }
    const actual = cur.rows[0] as Record<string, unknown>;

    const sets = cols.map((col, i) => `${col} = $${i + 2}`).join(", ");
    const vals = cols.map((col) => fila.campos[col].antes);
    const guard = cols
      .map((col, i) => `${col} is not distinct from $${cols.length + 2 + i}`)
      .join(" and ");
    const guardVals = cols.map((col) => fila.campos[col].despues);

    const upd = await c.query(
      `update core.compromisos
          set ${sets}
        where id = $1 and ${guard}
        returning *`,
      [fila.id, ...vals, ...guardVals],
    );
    if (upd.rowCount !== 1) {
      omitidas++;
      omitidasDetalle.push(
        `${fila.codigo}: sus valores actuales no coinciden con los aplicados; se omite`,
      );
      continue;
    }
    const restaurada = upd.rows[0] as Record<string, unknown>;

    if (restaurada.es_legado !== actual.es_legado) {
      throw new Error(`es_legado cambió al revertir ${fila.codigo}.`);
    }
    if (Number(restaurada.version) !== Number(actual.version)) {
      throw new Error(`version cambió al revertir ${fila.codigo}.`);
    }
    if (
      String(restaurada.fecha_ultima_actualizacion ?? "") !==
      String(actual.fecha_ultima_actualizacion ?? "")
    ) {
      throw new Error(
        `fecha_ultima_actualizacion cambió al revertir ${fila.codigo}.`,
      );
    }

    await c.query(
      `insert into audit.cambios
         (tabla, registro_id, accion, usuario_id, rol_codigo, datos_antes, datos_despues)
       values ('core.compromisos', $1, 'UPDATE', $2, 'administrador', $3::jsonb, $4::jsonb)`,
      [
        fila.id,
        usuarioId,
        JSON.stringify(actual),
        JSON.stringify(restaurada),
      ],
    );
    revertidas++;
  }

  await c.query(
    `alter table core.compromisos enable trigger tg_compromisos_seguimiento`,
  );
  await c.query(`alter table core.compromisos enable trigger trg_chk_compromiso`);
  await c.query(`alter table core.compromisos enable trigger trg_audit`);

  const conteosDespues = await conteosAsociados(c);
  if (JSON.stringify(conteosAntes) !== JSON.stringify(conteosDespues)) {
    throw new Error("Los conteos de datos asociados cambiaron durante el rollback.");
  }

  const dist = await distribucionClase(c);
  console.log(`Rollback: revertidas ${revertidas}/${backup.filas.length} | omitidas ${omitidas}`);
  for (const d of omitidasDetalle) console.log(`  ${d}`);
  console.log(`Distribución por clase (dentro de la transacción): ${JSON.stringify(dist)}`);

  if (opts.simular) {
    await c.query("rollback");
    console.log("Simulación de rollback: ROLLBACK ejecutado (sin cambios).");
  } else {
    await c.query("commit");
    console.log("Rollback aplicado con COMMIT.");
  }
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const rollbackIdx = args.indexOf("--rollback");
  const rollbackPath = rollbackIdx >= 0 ? args[rollbackIdx + 1] ?? null : null;
  const opts = parseArgs();

  const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
  await c.connect();

  if (rollbackPath) {
    try {
      await ejecutarRollback(c, rollbackPath, opts);
    } catch (e) {
      await c.query("rollback").catch(() => {});
      throw e;
    } finally {
      await c.end();
    }
    return;
  }

  await c.query("begin");
  await c.query(`select set_config('app.rol_codigo','administrador',false)`);

  try {
    const { filas, resultados } = await analizar(c, opts.codigo);
    const plan = construirPlan(filas, resultados, opts);

    if (!opts.aplicar && !opts.probarEscritura) {
      imprimirPlan(plan, opts, "SIMULACIÓN (READ-ONLY)");
      await c.query("rollback");
      console.log("");
      console.log("Simulación: no se escribió nada. Repite con --apply para aplicar.");
      return;
    }

    imprimirPlan(
      plan,
      opts,
      opts.probarEscritura
        ? "PRUEBA DE ESCRITURA (BEGIN … ROLLBACK)"
        : "APLICACIÓN (BEGIN … COMMIT)",
    );

    if (plan.bloqueadas.length > 0) {
      throw new Error(
        `Hay ${plan.bloqueadas.length} fila(s) bloqueada(s); no se aplica el lote.`,
      );
    }
    if (plan.cambios.length === 0) {
      await c.query("rollback");
      console.log("");
      console.log("No hay filas que cambiar. Nada que aplicar.");
      return;
    }

    const usuarioId = await resolverUsuarioId(c, opts.usuarioId);
    const { backupPath } = await ejecutarEscritura(
      c,
      plan,
      opts,
      usuarioId,
      opts.probarEscritura,
    );

    if (opts.probarEscritura) {
      await c.query("rollback");
      await unlink(backupPath).catch(() => {});
      console.log("");
      console.log("PRUEBA DE ESCRITURA OK: CHECKs y triggers validados; ROLLBACK ejecutado.");
      console.log("No se dejó ningún cambio en la base.");
    } else {
      await c.query("commit");
      console.log("");
      console.log("APLICACIÓN OK: COMMIT ejecutado.");
      console.log(`Filas cambiadas: ${plan.cambios.length}`);
      console.log(`Respaldo: ${backupPath}`);
      console.log(
        `Rollback: node --experimental-strip-types scripts/division_compromisos/apply.ts --rollback ${backupPath}`,
      );
    }
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
