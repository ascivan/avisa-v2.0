import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, leerPagina, queryParams, requireSession } from "@/lib/db/http";
import {
  listValidacionCompromisos,
  registrarResultadoValidacion,
} from "@/lib/db/repos/commitments-validacion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function puedeValidar(rol: string, roles: readonly string[]): boolean {
  const conjunto = new Set([rol, ...roles]);
  return conjunto.has("sectorista") || conjunto.has("administrador");
}

async function leerCuerpo(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

/**
 * Bandeja de validación de compromisos con plazo de 24 horas.
 *
 * `GET /api/v1/commitments/validacion`
 *   Lista paginada de compromisos por estado de validación. Acepta `estado`
 *   (`pendiente` | `vencida` | `validado` | `observado` | `todas`), `unidad`
 *   (siglas del área responsable), `q`, `pagina`/`page` y `tamano`/`pageSize`.
 *   Devuelve `elementos`, `total`, `conteos`, `unidades` y `generadoEn`.
 *   Cada elemento trae `etiquetaEstado`: «Por validar · fuera de plazo» cuando
 *   pasaron 24 h desde el registro sin respuesta.
 *
 * `PATCH /api/v1/commitments/validacion`
 *   Registra el resultado de la consulta. Cuerpo:
 *   `{ id, estado: "VALIDADO" | "OBSERVADO", resultado, observacion? }`.
 *   Sólo `sectorista` (o `administrador`) puede registrar; el resto recibe 403.
 *   La RLS de `core.compromisos` sigue siendo la última barrera.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listValidacionCompromisos(client, {
          estado: params.get("estado") ?? undefined,
          unidad: params.get("unidad") ?? undefined,
          q: params.get("q") ?? undefined,
          page,
          pageSize,
        }),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = requireSession(request);
    if (!puedeValidar(session.rol, session.roles)) {
      throw new ApiError(
        403,
        "Sólo el sectorista puede registrar el resultado de la validación.",
        "FORBIDDEN",
      );
    }

    const cuerpo = await leerCuerpo(request);
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };

    const item = await withSession(ctx, (client) =>
      registrarResultadoValidacion(client, ctx, cuerpo),
    );

    return jsonOk(item);
  } catch (error) {
    return jsonError(error);
  }
}
