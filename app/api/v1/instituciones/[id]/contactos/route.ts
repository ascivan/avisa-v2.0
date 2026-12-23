import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { listarContactosInstitucion } from "@/lib/db/repos/instituciones";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Contactos de una institución (o de la entidad a la que pertenece una unidad).
 *
 * `GET /api/v1/instituciones/:id/contactos`
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const contactos = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarContactosInstitucion(client, decoded),
    );

    return jsonOk({ contactos, total: contactos.length });
  } catch (error) {
    return jsonError(error);
  }
}
