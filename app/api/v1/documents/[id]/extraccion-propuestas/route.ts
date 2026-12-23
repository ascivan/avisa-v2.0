import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  extraerPropuestas,
  parsearTipos,
} from "@/lib/db/repos/extraccion-propuestas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ContextoRuta = { params: Promise<{ id: string }> };

/**
 * Propuestas de extracción documental (motor determinista local).
 *
 * `GET  /api/v1/documents/:id/extraccion-propuestas?tipos=actores,hechos`
 * `POST /api/v1/documents/:id/extraccion-propuestas` con `{ tipos: [...] }`
 *
 * Lee el texto disponible del documento (resumen ejecutivo, OCR, contenido
 * JSON y binario de texto/PDF/Office) y devuelve propuestas con confianza,
 * fragmento de origen y documento. No escribe en la base: la revisión y el
 * alta se hacen desde la SPA con los endpoints existentes.
 *
 * La consulta corre dentro de `withSession`, así que la RLS de
 * `core.documentos` decide si el documento es visible para la sesión.
 */
export async function GET(request: Request, context: ContextoRuta) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const params = queryParams(request);
    const valores = params.getAll("tipos");
    const tipos = parsearTipos(
      valores.length > 0 ? valores.join(",") : undefined,
    );

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => extraerPropuestas(client, decoded, tipos),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, context: ContextoRuta) {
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

    const tipos = parsearTipos((body as Record<string, unknown>).tipos);

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => extraerPropuestas(client, decoded, tipos),
    );

    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
