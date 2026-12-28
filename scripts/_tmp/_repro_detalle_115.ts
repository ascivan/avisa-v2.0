// Reproduce GET /v1/commitments/{id}?incluir=… contra Neon con los GUC de
// withSession, para aislar el 500 del panel de compromiso. Read-only (rollback).
import { Client, type PoolClient } from "pg";
import { getCommitmentById } from "../../lib/db/repos/commitments.ts";
import { listEscalamientos } from "../../lib/db/repos/commitments-escalamientos.ts";
import { listSesionesMediacion } from "../../lib/db/repos/commitments-mediacion.ts";
import {
  listDevoluciones,
  listPercepciones,
  getRendicionCuentas,
} from "../../lib/db/repos/commitments-devoluciones.ts";
import { listSensemaking } from "../../lib/db/repos/commitments-sensemaking.ts";
import { listActoresVinculo } from "../../lib/db/repos/commitments-actores.ts";

process.loadEnvFile(".env");

const INCLUIR = [
  "hitos", "vinculos", "actualizaciones", "conflictos", "alerta", "propuestas",
  "escalamientos", "sesiones", "devoluciones", "sensemaking", "percepciones",
  "actores", "tendenciaClima", "climaHistorial", "rendicionCuentas",
];

const c = new Client({ connectionString: process.env.NEON_OWNER_URL });
const db = c as unknown as PoolClient;

async function main() {
await c.connect();
await c.query("begin");

async function gucs(rol: string, uid: string) {
  await c.query(
    `select set_config('app.rol_codigo', $1, true),
            set_config('app.usuario_id', $2, true),
            set_config('app.user_id', $2, true),
            set_config('app.staff_bypass_subject_rls', 'false', true),
            set_config('app.crypto_key', $3, true),
            set_config('app.p9_origen', 'repro-diag', true),
            set_config('app.ver_anulados', 'off', true)`,
    [rol, uid, process.env.APP_CRYPTO_KEY ?? ""],
  );
}

await gucs("administrador", "00000000-0000-0000-0000-000000000000");
const comp = await c.query(
  `select id, codigo_compromiso, titulo
     from core.compromisos
    where titulo ilike '%Faro Matarani%'
    limit 1`,
);
if (comp.rows.length === 0) {
  console.log("No se encontró el compromiso Faro Matarani");
  process.exit(1);
}
const { id, codigo_compromiso, titulo } = comp.rows[0];
console.log(`Compromiso: ${codigo_compromiso} · ${id} · ${titulo.slice(0, 60)}…`);
const usr = await c.query(`select id from core.usuarios limit 1`);
const uid = usr.rows[0]?.id ?? "00000000-0000-0000-0000-000000000000";

function detalleError(e: any) {
  return `${e.message} | code=${e.code} | detail=${e.detail ?? ""} | where=${(e.where ?? "").slice(0, 200)}`;
}

for (const rol of ["sectorista", "direccion_oaipcs", "alta_direccion", "administrador"]) {
  await gucs(rol, uid);
  await c.query("savepoint s");
  try {
    const d = await getCommitmentById(db, String(id), { incluir: INCLUIR });
    console.log(`OK getCommitmentById rol=${rol} · escalamientos=${d?.escalamientos?.length} sesiones=${d?.sesionesMediacion?.length} devoluciones=${d?.devoluciones?.length} sensemaking=${d?.sensemaking?.length} percepciones=${d?.percepciones?.length} actores=${d?.actores?.length} rendicion=${d?.rendicionCuentas ? "sí" : "null"}`);
    await c.query("release savepoint s");
  } catch (e: any) {
    console.log(`FALLO getCommitmentById rol=${rol}: ${detalleError(e)}`);
    await c.query("rollback to savepoint s");
    // Bisect por extensión
    const pruebas: Array<[string, () => Promise<unknown>]> = [
      ["escalamientos", () => listEscalamientos(db, String(id))],
      ["sesiones", () => listSesionesMediacion(db, String(id))],
      ["devoluciones", () => listDevoluciones(db, String(id))],
      ["sensemaking", () => listSensemaking(db, String(id))],
      ["percepciones", () => listPercepciones(db, String(id))],
      ["actores", () => listActoresVinculo(db, String(id))],
      ["rendicionCuentas", () => getRendicionCuentas(db, String(id))],
    ];
    for (const [nombre, fn] of pruebas) {
      await c.query("savepoint b");
      try {
        await fn();
        console.log(`  OK ${nombre}`);
        await c.query("release savepoint b");
      } catch (e2: any) {
        console.log(`  FALLO ${nombre}: ${detalleError(e2)}`);
        await c.query("rollback to savepoint b");
      }
    }
  }
}

await c.query("rollback");
await c.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
