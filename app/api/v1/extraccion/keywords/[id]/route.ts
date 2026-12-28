import { ApiError, jsonError } from "@/lib/db/errors";
import { requireSession } from "@/lib/db/http";
import {
  eliminarKeyword,
  exigirPuedeEditar,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `DELETE /api/v1/extraccion/keywords/{id}`
 *
 * Responde 204 sin cuerpo. 404 si no existe o no es visible; 400 si el id no
 * es un UUID.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_KEYWORDS");

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      throw new ApiError(
        400,
        "El identificador no es un UUID válido.",
        "PARAMETRO_INVALIDO",
      );
    }

    await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        await resolverAutoridadExtraccion(client, session.roles);
        await eliminarKeyword(client, id);
      },
    );

    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
