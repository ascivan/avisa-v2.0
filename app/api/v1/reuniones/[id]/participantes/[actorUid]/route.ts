import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarParticipante,
  eliminarParticipante,
  type ParticipanteCambios,
} from "@/lib/db/repos/resultados";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `PATCH /api/v1/reuniones/{reunionId}/participantes/{actorUid}`
 *
 * Cuerpo: `{ "cargo"?: string|null, "institucionUid"?: uuid|null,
 * "asistio"?: boolean }`. Actualiza sólo los campos presentes.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; actorUid: string }> },
) {
  try {
    const session = requireSession(request);
    const { id, actorUid } = await context.params;
    const reunionId = decodeURIComponent(id);
    const actor = decodeURIComponent(actorUid);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const registro = body as Record<string, unknown>;

    const cambios: ParticipanteCambios = {};
    if (registro["cargo"] !== undefined) {
      cambios.cargo =
        typeof registro["cargo"] === "string" ? registro["cargo"] : null;
    }
    if (registro["institucionUid"] !== undefined) {
      cambios.institucionUid =
        typeof registro["institucionUid"] === "string"
          ? registro["institucionUid"]
          : null;
    }
    if (typeof registro["asistio"] === "boolean") {
      cambios.asistio = registro["asistio"];
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      actualizarParticipante(client, ctx, reunionId, actor, cambios),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `DELETE /api/v1/reuniones/{reunionId}/participantes/{actorUid}`
 *
 * Baja real de la fila en `core.reunion_participantes`. Exige
 * `core.puede_eliminar()` (sectorista/administrador).
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; actorUid: string }> },
) {
  try {
    const session = requireSession(request);
    const { id, actorUid } = await context.params;
    const reunionId = decodeURIComponent(id);
    const actor = decodeURIComponent(actorUid);

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      eliminarParticipante(client, ctx, reunionId, actor),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
