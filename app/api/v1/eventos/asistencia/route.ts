import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { listarAsistenciaActor } from "@/lib/db/repos/eventos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Historial de asistencia de un actor a eventos.
 *
 * `GET /api/v1/eventos/asistencia?actor=<uuid>`
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const actor = params.get("actor")?.trim() ?? "";
    if (!UUID.test(actor)) {
      throw new ApiError(400, "El actor debe ser un UUID válido.", "ACTOR_INVALIDO");
    }

    const eventos = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarAsistenciaActor(client, actor),
    );

    return jsonOk({ eventos, total: eventos.length });
  } catch (error) {
    return jsonError(error);
  }
}
