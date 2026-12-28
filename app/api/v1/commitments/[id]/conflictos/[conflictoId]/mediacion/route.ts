import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { prepararMediacionConflicto } from "@/lib/db/repos/commitments-conflictos";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; conflictoId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden preparar la mediación.",
        "SIN_PERMISO",
      );
    }
    const { id, conflictoId } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      prepararMediacionConflicto(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(conflictoId),
        body,
      ),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
