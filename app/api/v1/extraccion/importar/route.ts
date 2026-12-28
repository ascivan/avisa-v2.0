import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  exigirPuedeEditar,
  importarMensajes,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CUERPO_IMPORTAR = 2 * 1024 * 1024;

async function leerCuerpo(request: Request): Promise<Record<string, unknown>> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (Buffer.byteLength(raw, "utf8") > MAX_CUERPO_IMPORTAR) {
    throw new ApiError(
      413,
      "El lote supera el límite de 2 MB.",
      "LOTE_DEMASIADO_GRANDE",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

/**
 * `POST /api/v1/extraccion/importar`
 *
 * Importa un lote de 1–200 mensajes en una sola transacción. La deduplicación
 * es por `(ambito, origen_id)`; la respuesta informa `importados` y
 * `duplicados`.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_IMPORTAR");

    const body = await leerCuerpo(request);
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        await resolverAutoridadExtraccion(client, session.roles);
        return importarMensajes(
          client,
          { usuarioId: session.uid },
          body,
        );
      },
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
