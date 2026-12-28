import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getActualizacionById } from "@/lib/db/repos/commitments-seguimiento";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; actualizacionId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, actualizacionId } = await context.params;
    const decodedId = decodeURIComponent(id);
    const decodedActualizacionId = decodeURIComponent(actualizacionId);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        getActualizacionById(client, decodedId, decodedActualizacionId),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
