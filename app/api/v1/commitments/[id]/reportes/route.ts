import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { listReportesCompromiso } from "@/lib/db/repos/commitments-formularios";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Reportes de avance recibidos desde formularios compartidos para un
 * compromiso. Sólo lectura autenticada; el sectorista OAIPCS los usa como
 * insumo para validar y registrar el estado de los hitos.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const reportes = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listReportesCompromiso(client, decoded),
    );

    return jsonOk({ reportes });
  } catch (error) {
    return jsonError(error);
  }
}
