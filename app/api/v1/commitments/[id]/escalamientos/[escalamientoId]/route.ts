import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { updateEscalamiento } from "@/lib/db/repos/commitments-escalamientos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; escalamientoId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden actualizar escalamientos.",
        "SIN_PERMISO",
      );
    }
    const { id, escalamientoId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      updateEscalamiento(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(escalamientoId),
        body,
      ),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
