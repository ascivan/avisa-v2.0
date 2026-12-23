import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  listActoresEspacioDialogo,
  vincularActoresEspacioDialogo,
} from "@/lib/db/repos/commitments";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ codigo: string }> };

/** Actores participantes del espacio de diálogo. */
export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { codigo } = await context.params;

    const actores = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listActoresEspacioDialogo(client, decodeURIComponent(codigo)),
    );

    return jsonOk({ items: actores, total: actores.length });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Vincula actores del directorio al espacio de diálogo. Acepta `{ actores: [
 * { actorId, institucion?, cargo?, rol?, contacto? } ] }` o un único actor.
 * Conserva institución y cargo de la sesión en `core.casos_actores` y el rol
 * en el espacio en `core.mesa_miembros`.
 */
export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { codigo } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const actores = await withSession(ctx, (client) =>
      vincularActoresEspacioDialogo(
        client,
        ctx,
        decodeURIComponent(codigo),
        body,
      ),
    );

    return jsonOk({ items: actores, total: actores.length }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
