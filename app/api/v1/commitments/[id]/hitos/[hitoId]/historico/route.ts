import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getHitoHistorico } from "@/lib/db/repos/commitments-hitos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; hitoId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, hitoId } = await context.params;
    const decodedId = decodeURIComponent(id);
    const decodedHitoId = decodeURIComponent(hitoId);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getHitoHistorico(client, decodedId, decodedHitoId),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
