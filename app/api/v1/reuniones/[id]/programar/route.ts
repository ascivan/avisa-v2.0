import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  programarReunion,
  type ProgramacionEntrada,
} from "@/lib/db/repos/resultados";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/reuniones/{id}/programar` (y `PATCH`, mismo contrato)
 *
 * Cuerpo:
 * ```json
 * {
 *   "fecha": "2026-12-29",
 *   "horaInicio": "09:30",
 *   "duracionMinutos": 60,
 *   "lugar": "Auditorio…",
 *   "notificar": true,
 *   "canal": "correo",
 *   "asunto": "…",
 *   "mensaje": "…"
 * }
 * ```
 *
 * Persiste `fecha` (hora de Lima), `programada = true`, `duracion_minutos` y
 * `lugar`. El aviso a participantes (`notificar`, `canal`, `asunto`, `mensaje`)
 * lo dispara la SPA después de guardar; aquí se acepta y se ignora para no
 * duplicar envíos.
 */
async function programar(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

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

    const entrada: ProgramacionEntrada = {
      fecha: typeof registro["fecha"] === "string" ? registro["fecha"] : null,
      horaInicio:
        typeof registro["horaInicio"] === "string"
          ? registro["horaInicio"]
          : null,
      duracionMinutos:
        typeof registro["duracionMinutos"] === "number"
          ? registro["duracionMinutos"]
          : null,
      lugar: typeof registro["lugar"] === "string" ? registro["lugar"] : null,
    };

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const reunion = await withSession(ctx, (client) =>
      programarReunion(client, ctx, decoded, entrada),
    );

    return jsonOk(reunion);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return programar(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return programar(request, context);
}
