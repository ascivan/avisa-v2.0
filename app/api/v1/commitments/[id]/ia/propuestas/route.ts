import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { crearPropuestaIa, puedeGenerarIa } from "@/lib/db/repos/commitments-ia";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeGenerarIa(session.rol)) {
      throw new ApiError(
        403,
        "Sin permiso para generar propuestas de IA.",
        "SIN_PERMISO",
      );
    }
    const { id } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      crearPropuestaIa(client, ctx, decodeURIComponent(id), body),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
