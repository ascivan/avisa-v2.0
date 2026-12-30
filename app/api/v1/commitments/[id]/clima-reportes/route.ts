import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import {
  linkClimaReporte,
  listClimaReportes,
} from "@/lib/db/repos/commitments-clima";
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
      (client) => listClimaReportes(client, decodeURIComponent(id)),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden vincular reportes de clima social.",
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
      linkClimaReporte(client, ctx, decodeURIComponent(id), body),
    );

    return jsonOk(resultado, 201);
  } catch (error) {
    return jsonError(error);
  }
}
