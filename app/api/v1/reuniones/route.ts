import { ApiError, jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  crearReunion,
  listarReuniones,
  type AsistenteEntrada,
  type ReunionEntrada,
} from "@/lib/db/repos/resultados";
import { leerRegionesParam } from "@/lib/db/repos/regiones-filtro";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/reuniones` — listado paginado de reuniones de diálogo.
 *
 * Es el mismo contrato que `/api/v1/resultados/reuniones` (mismos filtros y
 * sobre `pagina`/`tamanoPagina`), expuesto en la ruta canónica de reuniones.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);
    const q = params.get("q") ?? undefined;
    const sort = params.get("sort") ?? undefined;
    const region = params.get("region")?.trim() || undefined;
    const regiones = leerRegionesParam(params.get("regiones"));

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listarReuniones(client, { q, region, regiones, sort, page, pageSize }),
    );

    return jsonOk(conAliasDePagina(result));
  } catch (error) {
    return jsonError(error);
  }
}

function leerParticipantes(valor: unknown): AsistenteEntrada[] {
  if (!Array.isArray(valor)) return [];
  return valor.map((fila) => {
    const item = (fila && typeof fila === "object" ? fila : {}) as Record<
      string,
      unknown
    >;
    return {
      nombre: typeof item["nombre"] === "string" ? item["nombre"] : null,
      cargo: typeof item["cargo"] === "string" ? item["cargo"] : null,
      actorId: typeof item["actorId"] === "string" ? item["actorId"] : null,
      institucionUid:
        typeof item["institucionUid"] === "string"
          ? item["institucionUid"]
          : null,
      asistio:
        item["asistio"] === false || item["asistencia"] === false
          ? false
          : true,
      omitido: item["omitido"] === true,
    };
  });
}

/**
 * `POST /api/v1/reuniones` — crea una reunión de diálogo.
 *
 * Cuerpo (todos opcionales salvo que se quiera fijar el título):
 * ```json
 * {
 *   "titulo": "Mesa de diálogo…",
 *   "localId": "uuid",
 *   "localNombre": "Auditorio…",
 *   "region": "Lima",
 *   "fechaInicio": "2026-12-29",
 *   "casoCodigo": "CS-PRODUCE-2026-015",
 *   "tipoId": 4,
 *   "origenDato": "WORKFLOW",
 *   "participantes": [
 *     { "actorId": "uuid", "nombre": "…", "cargo": "…", "asistencia": true }
 *   ]
 * }
 * ```
 *
 * El código `RD-<año>-NNN` lo emite la base (`core.siguiente_codigo_reunion()`).
 * Los participantes se vinculan en la misma transacción.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);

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
    const entrada: ReunionEntrada = {
      titulo: typeof registro["titulo"] === "string" ? registro["titulo"] : null,
      localId:
        typeof registro["localId"] === "string" ? registro["localId"] : null,
      localNombre:
        typeof registro["localNombre"] === "string"
          ? registro["localNombre"]
          : null,
      region:
        typeof registro["region"] === "string" ? registro["region"] : null,
      fechaInicio:
        typeof registro["fechaInicio"] === "string"
          ? registro["fechaInicio"]
          : null,
      casoCodigo:
        typeof registro["casoCodigo"] === "string"
          ? registro["casoCodigo"]
          : null,
      tipoId:
        typeof registro["tipoId"] === "number" ? registro["tipoId"] : null,
      programada:
        typeof registro["programada"] === "boolean"
          ? registro["programada"]
          : undefined,
      origenDato:
        typeof registro["origenDato"] === "string"
          ? registro["origenDato"]
          : null,
      participantes: leerParticipantes(registro["participantes"]),
    };

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const reunion = await withSession(ctx, (client) =>
      crearReunion(client, ctx, entrada),
    );

    return jsonOk(reunion, 201);
  } catch (error) {
    return jsonError(error);
  }
}
