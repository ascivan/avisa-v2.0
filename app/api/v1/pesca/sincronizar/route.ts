import { timingSafeEqual } from "node:crypto";

import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams } from "@/lib/db/http";
import { readSession } from "@/lib/db/auth";
import { sincronizarPescaMayorista } from "@/lib/pesca/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** La descarga y el parseo del `.xlsx` (~70 MB) necesitan más de los 10 s por defecto. */
export const maxDuration = 300;

/**
 * Sincronización del reporte de pesca mayorista.
 *
 * `GET|POST /api/v1/pesca/sincronizar`
 *   Descarga el `.xlsx` de Google Drive, lo agrega por departamento/especie/mes
 *   y reemplaza en la base los meses que trae el reporte. Devuelve el resumen
 *   de la corrida (`filasLeidas`, `filasAgregadas`, `meses`, `origenDia`…).
 *
 * Autorización:
 *   · Vercel Cron envía `Authorization: Bearer $CRON_SECRET` (si la variable
 *     está definida). También se acepta una sesión con rol `administrador`.
 *   · Si la petición viene del cron (`x-vercel-cron`) y en America/Lima no es
 *     día 29, se omite sin descargar nada. `?forzar=1` salta esa guarda.
 *
 * El cron de `vercel.json` está programado para el día 29 a las 06:00 UTC
 * (01:00 en Lima). El script `scripts/pesca_mayorista_sync.ts` hace lo mismo
 * desde un cron del sistema, sin pasar por Vercel.
 */
async function manejar(request: Request) {
  try {
    const session = readSession(request);
    const autorizado = esCronAutorizado(request) || session?.rol === "administrador";
    if (!autorizado) {
      if (!session) {
        throw new ApiError(
          401,
          "Sesión no válida o token de cron ausente.",
          "NO_SESSION",
        );
      }
      throw new ApiError(
        403,
        "Sólo administración o el cron pueden sincronizar la pesca mayorista.",
        "SIN_PERMISO",
      );
    }

    const params = queryParams(request);
    const esCron = request.headers.get("x-vercel-cron") !== null;
    const forzar = params.get("forzar") === "1";
    if (esCron && !forzar && diaEnLima(new Date()) !== 29) {
      return jsonOk({
        omitido: true,
        motivo: "Hoy no es día 29 en America/Lima; el cron no descarga el reporte.",
      });
    }

    const resumen = await sincronizarPescaMayorista({
      log: (mensaje) => console.log(`[pesca-sync] ${mensaje}`),
    });
    return jsonOk(resumen);
  } catch (error) {
    return jsonError(error);
  }
}

export async function GET(request: Request) {
  return manejar(request);
}

export async function POST(request: Request) {
  return manejar(request);
}

function esCronAutorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const cabecera = request.headers.get("authorization") ?? "";
  if (!cabecera.startsWith("Bearer ")) return false;
  const recibido = Buffer.from(cabecera.slice("Bearer ".length));
  const esperado = Buffer.from(secreto);
  return (
    recibido.length === esperado.length && timingSafeEqual(recibido, esperado)
  );
}

function diaEnLima(fecha: Date): number {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    day: "2-digit",
  }).formatToParts(fecha);
  const dia = partes.find((parte) => parte.type === "day")?.value;
  return dia ? Number(dia) : fecha.getUTCDate();
}
