import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import {
  getSesionMediacion,
  updateSesionMediacion,
} from "@/lib/db/repos/commitments-mediacion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; sesionId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, sesionId } = await context.params;
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        getSesionMediacion(
          client,
          decodeURIComponent(id),
          decodeURIComponent(sesionId),
        ),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden actualizar sesiones de mediación.",
        "SIN_PERMISO",
      );
    }
    const { id, sesionId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      updateSesionMediacion(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(sesionId),
        body,
      ),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
