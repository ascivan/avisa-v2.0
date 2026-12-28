import { jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { listPropuestas } from "@/lib/db/repos/commitments-propuestas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const estado = queryParams(request).get("estado")?.trim() || undefined;

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listPropuestas(client, decoded, { estado }),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
