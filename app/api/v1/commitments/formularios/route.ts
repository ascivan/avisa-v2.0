import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { createFormulario } from "@/lib/db/repos/commitments-formularios";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Crea un enlace compartido para que las áreas responsables informen avances.
 *
 * `POST` recibe `{ titulo?, filtros?, expiraEn? }`. `filtros` usa el mismo
 * vocabulario que `GET /api/v1/commitments` (unidad, mesa, estado, q, region,
 * tematica, tab, origen…). El token lo genera el servidor y es la única
 * credencial del formulario público.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden crear enlaces externos.",
        "SIN_PERMISO",
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const formulario = await withSession(ctx, (client) =>
      createFormulario(client, ctx, body),
    );

    return jsonOk(formulario, 201);
  } catch (error) {
    return jsonError(error);
  }
}
