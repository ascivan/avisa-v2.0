import { ApiError, jsonError } from "@/lib/db/errors";
import {
  jsonOk,
  leerBooleano,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { createHito, listHitos } from "@/lib/db/repos/commitments-hitos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const params = queryParams(request);
    const incluir = params
      .get("incluir")
      ?.split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const incluirHistorico =
      leerBooleano(params.get("historico")) ||
      Boolean(incluir?.includes("historico"));

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listHitos(client, decoded, { incluirHistorico }),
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
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden gestionar hitos.",
        "SIN_PERMISO",
      );
    }
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const hito = await withSession(ctx, (client) =>
      createHito(client, ctx, decoded, body),
    );

    return jsonOk(hito, 201);
  } catch (error) {
    return jsonError(error);
  }
}
