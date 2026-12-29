import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import {
  deleteActorVinculo,
  updateActorVinculo,
} from "@/lib/db/repos/commitments-actores";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string; vinculoId: string }> };

async function leerMotivoOpcional(request: Request): Promise<string | undefined> {
  const fromQuery = queryParams(request).get("motivo")?.trim();
  if (fromQuery) return fromQuery;
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const value = (parsed as Record<string, unknown>).motivo;
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  } catch {
    // Sin cuerpo o cuerpo no JSON: el motivo es opcional.
  }
  return undefined;
}

async function actualizar(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden editar vínculos de actores.",
        "SIN_PERMISO",
      );
    }
    const { id, vinculoId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      updateActorVinculo(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(vinculoId),
        body,
      ),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * PATCH /api/v1/commitments/{id}/actores/{vinculoId}
 *
 * Actualiza un vínculo activo: `posicion` (`a_favor` | `neutral` |
 * `en_contra`), `esPuntoFocal` (booleano), `expectativaConfianza` y `nota`.
 * Devuelve el `ActorVinculoItem` actualizado. El borrado sigue siendo lógico
 * vía `DELETE` (`anulado_en`).
 */
export async function PATCH(request: Request, context: RouteContext) {
  return actualizar(request, context);
}

/** Alias de `PATCH` para clientes que envían `PUT`. */
export async function PUT(request: Request, context: RouteContext) {
  return actualizar(request, context);
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden desvincular actores.",
        "SIN_PERMISO",
      );
    }
    const { id, vinculoId } = await context.params;
    const motivo = await leerMotivoOpcional(request);
    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    await withSession(ctx, (client) =>
      deleteActorVinculo(
        client,
        ctx,
        decodeURIComponent(id),
        decodeURIComponent(vinculoId),
        motivo,
      ),
    );
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
