import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { rechazarPropuesta } from "@/lib/db/repos/commitments-propuestas";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; propuestaId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden rechazar propuestas.",
        "SIN_PERMISO",
      );
    }
    const { id, propuestaId } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      rechazarPropuesta(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(propuestaId),
        body,
      ),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
