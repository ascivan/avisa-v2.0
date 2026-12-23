import { jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { getCommitmentsIndicadores } from "@/lib/db/repos/commitments-indicadores";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Indicadores de compromisos con ventana temporal y jerarquía por área.
 *
 * `GET /api/v1/commitments/indicadores?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`
 *
 * Devuelve el mismo sobre de indicadores que `GET /api/v1/commitments/estadisticas`
 * (más `jerarquia` y `ventana`), filtrado por `core.compromisos.fecha_inicio`.
 * `desde` y `hasta` son opcionales e inclusivos; un valor mal formado responde
 * 400 y no se castea texto libre a `date`.
 *
 * La jerarquía agrupa por viceministerio (u organismo raíz) con subtotal y
 * debajo sus direcciones/organismos adscritos, ordenados de mayor a menor % de
 * cumplimiento. Se calcula dentro de `withSession`, con la RLS de compromisos e
 * hitos aplicada.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const desde = params.get("desde")?.trim() || undefined;
    const hasta = params.get("hasta")?.trim() || undefined;

    const indicadores = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getCommitmentsIndicadores(client, { desde, hasta }),
    );

    return jsonOk(indicadores);
  } catch (error) {
    return jsonError(error);
  }
}
