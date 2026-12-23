import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  getEspacioDialogo,
  updateEspacioDialogo,
} from "@/lib/db/repos/commitments";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ codigo: string }> };

/**
 * Ficha de un espacio de diálogo por su código (`MD-…` u `OAIPCS-…`) o id.
 * Devuelve `{ espacio, actores }`.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { codigo } = await context.params;
    const decoded = decodeURIComponent(codigo);

    const detalle = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getEspacioDialogo(client, decoded),
    );

    if (!detalle) {
      throw new ApiError(404, "El espacio de diálogo no existe.", "NOT_FOUND");
    }

    return jsonOk(detalle);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Actualización del espacio y de la marca «Priorizado». La marca manual sólo
 * se acepta de roles autorizados (Dirección OAIPCS / Administrador / Alta
 * Dirección), igual que en `core.casos.priorizado`.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { codigo } = await context.params;
    const decoded = decodeURIComponent(codigo);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const espacio = await withSession(ctx, (client) =>
      updateEspacioDialogo(client, ctx, decoded, body),
    );

    return jsonOk(espacio);
  } catch (error) {
    return jsonError(error);
  }
}
