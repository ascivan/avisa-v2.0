import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { createDocument } from "@/lib/db/repos/documents";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/reuniones/{id}/lista-asistencia/pdf`
 *
 * Registra el PDF/imagen de la lista de asistencia en `core.documentos`:
 *  · `tipo` = `lista_asistencia` (catálogo, migración 120)
 *  · `reunion_id` = la reunión
 *  · `nivel_clasificacion` = 2 (Reservado), forzado por el repositorio
 *  · `origen_dato` = `WORKFLOW`
 *  · binario en `contenido` + `mime` + `tamano_bytes` + `hash_sha256`
 *
 * Cuerpo: `{ contenidoBase64, mime?, titulo?, fecha?, esValidadoHumano?,
 * confidence?, codigo? }`. El código `RED-<año>-NNN` se genera si no se envía.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const reunionId = decodeURIComponent(id);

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

    const contenidoBase64 =
      typeof registro["contenidoBase64"] === "string"
        ? registro["contenidoBase64"].trim()
        : "";
    if (!contenidoBase64) {
      throw new ApiError(
        422,
        "Falta el contenido del PDF o imagen de la lista.",
        "ARCHIVO_REQUERIDO",
      );
    }

    const tituloRaw =
      typeof registro["titulo"] === "string" ? registro["titulo"].trim() : "";
    const payload: Record<string, unknown> = {
      tipo: "lista_asistencia",
      titulo: tituloRaw || "Lista de asistencia",
      reunionId,
      nivelClasificacion: 2,
      origenDato: "WORKFLOW",
      esValidadoHumano: registro["esValidadoHumano"] === true,
      contenidoBase64,
    };
    if (typeof registro["mime"] === "string") payload["mime"] = registro["mime"];
    if (typeof registro["fecha"] === "string") payload["fecha"] = registro["fecha"];
    if (typeof registro["confidence"] === "number") {
      payload["confidence"] = registro["confidence"];
    }
    if (typeof registro["codigo"] === "string") payload["codigo"] = registro["codigo"];

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const documento = await withSession(ctx, (client) =>
      createDocument(client, ctx, payload),
    );

    return jsonOk(documento, 201);
  } catch (error) {
    return jsonError(error);
  }
}
