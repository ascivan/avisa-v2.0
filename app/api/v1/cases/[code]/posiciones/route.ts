import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { historialPosicionesCaso } from "@/lib/db/repos/cases";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Historial versionado de posiciones, roles y agendas de los actores del caso.
 *
 * Se construye con `audit.cambios` (altas y actualizaciones de
 * `core.casos_actores`), de modo que las posturas previas se conservan
 * íntegramente para consulta y auditoría.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => historialPosicionesCaso(client, decoded),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
