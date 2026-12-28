import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { getCommitmentsSummary } from "@/lib/db/repos/commitments";
import { puedeVerTableroPolitico } from "@/lib/db/repos/commitments-reglas";
import { leerRegionesParam } from "@/lib/db/repos/regiones-filtro";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Resumen operativo de compromisos (Guía §8.3.2).
 *
 * `GET` devuelve un sobre de conteos, no filas: cuántos compromisos e hitos
 * vigentes hay, cuántos hitos tienen fecha y cuántos están cumplidos. La vista
 * lo usa para pintar los indicadores sin traer el listado completo.
 *
 * El plazo se mide por hitos porque `core.compromisos` no guarda una fecha de
 * vencimiento propia: un compromiso "con plazo" es el que tiene al menos un
 * hito vigente con `fecha_vencimiento`. Los agregados se calculan dentro de
 * `withSession`, así que la RLS de compromisos e hitos se aplica igual que en
 * el listado.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const regiones = leerRegionesParam(params.get("regiones"));
    const clase = params.get("clase")?.trim() || undefined;
    if (
      clase?.toLowerCase() === "all" &&
      !puedeVerTableroPolitico(session.rol)
    ) {
      throw new ApiError(
        403,
        "Sin permiso para consultar el tablero político de todas las clases.",
        "SIN_PERMISO",
      );
    }

    const summary = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getCommitmentsSummary(client, regiones, { clase }),
    );

    return jsonOk(summary);
  } catch (error) {
    return jsonError(error);
  }
}
