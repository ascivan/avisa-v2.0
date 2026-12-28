import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { actualizarActivoFormulario } from "@/lib/db/repos/commitments-formularios";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Revoca (o reactiva) un enlace externo de actualización.
 *
 * `PATCH /api/v1/commitments/formularios/{id}` con `{ activo: false }`.
 * Sólo `sectorista`, `direccion_oaipcs` y `administrador` pueden revocar.
 * El token deja de ser válido en cuanto `activo = false`; el registro del
 * formulario y sus propuestas se conservan para auditoría.
 */
export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden revocar enlaces externos.",
        "SIN_PERMISO",
      );
    }

    const { id } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const activo =
      body &&
      typeof body === "object" &&
      !Array.isArray(body) &&
      typeof (body as Record<string, unknown>).activo === "boolean"
        ? ((body as Record<string, unknown>).activo as boolean)
        : false;

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      actualizarActivoFormulario(client, decodeURIComponent(id), activo),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
