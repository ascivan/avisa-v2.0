import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  listarParticipantesReunion,
  reemplazarParticipantes,
  type ParticipanteEntrada,
} from "@/lib/db/repos/resultados";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/reuniones/{id}/participantes`
 *
 * Devuelve `{ items: [{ actorId, nombre, cargo, organizacion, asistencia,
 * tieneTelefono }], reunion: {...} }`. `tieneTelefono` es METADATO
 * (`telefono_cifrado is not null`); el número nunca sale de aquí. La SPA pide
 * los teléfonos con `POST /api/v1/actors/pii` y el motivo «Enviar mensaje».
 *
 * `reunion.programada` acompaña a la lista porque el listado general
 * (`/v1/resultados/reuniones`) no expone esa columna y la vista necesita saber
 * si ofrecer «Iniciar la reunión ahora».
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarParticipantesReunion(client, decoded),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

function leerParticipantes(valor: unknown): ParticipanteEntrada[] {
  if (!Array.isArray(valor)) {
    throw new ApiError(
      422,
      "La lista de asistentes no tiene el formato esperado.",
      "ASISTENTES_INVALIDO",
    );
  }
  return valor.map((fila) => {
    const item = (fila && typeof fila === "object" ? fila : {}) as Record<
      string,
      unknown
    >;
    return {
      actorUid:
        typeof item["actorUid"] === "string" ? item["actorUid"] : null,
      actorId: typeof item["actorId"] === "string" ? item["actorId"] : null,
      nombre: typeof item["nombre"] === "string" ? item["nombre"] : null,
      cargo: typeof item["cargo"] === "string" ? item["cargo"] : null,
      institucionUid:
        typeof item["institucionUid"] === "string"
          ? item["institucionUid"]
          : null,
      asistio: typeof item["asistio"] === "boolean" ? item["asistio"] : null,
      asistencia:
        typeof item["asistencia"] === "boolean" ? item["asistencia"] : null,
      omitido: typeof item["omitido"] === "boolean" ? item["omitido"] : null,
    };
  });
}

/**
 * `PUT /api/v1/reuniones/{id}/participantes` — reemplazo masivo de la lista.
 *
 * Cuerpo: `{ "asistentes": [{ "actorUid"|"actorId", "cargo"?, "institucionUid"?,
 * "asistio"? }] }`.
 *
 * Hace UPSERT de los presentes y DELETE de los que ya no están. Si hay bajas,
 * exige `core.puede_eliminar()` (sectorista/administrador); si no, responde 403
 * sin tocar la base. Devuelve `{ reunionId, total, vinculados, actualizados,
 * eliminados, errores[] }`.
 */
export async function PUT(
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
    const asistentes = leerParticipantes(registro["asistentes"]);

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      reemplazarParticipantes(client, ctx, decoded, asistentes),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
