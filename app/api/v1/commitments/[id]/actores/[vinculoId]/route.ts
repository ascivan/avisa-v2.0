import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import { deleteActorVinculo } from "@/lib/db/repos/commitments-actores";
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
