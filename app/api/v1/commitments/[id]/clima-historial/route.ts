import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getClimaHistorial } from "@/lib/db/repos/commitments-actores";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getClimaHistorial(client, decodeURIComponent(id)),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
