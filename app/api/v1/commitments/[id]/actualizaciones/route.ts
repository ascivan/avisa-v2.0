import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getCommitmentById } from "@/lib/db/repos/commitments";
import { puedeEscribirSeguimiento } from "@/lib/db/repos/commitments-reglas";
import {
  aplicarActualizacionCanonica,
  listActualizaciones,
} from "@/lib/db/repos/commitments-seguimiento";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listActualizaciones(client, decoded),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    if (!puedeEscribirSeguimiento(session.rol)) {
      throw new ApiError(
        403,
        "Sólo sectorista, Dirección OAIPCS o Administrador pueden actualizar el seguimiento.",
        "SIN_PERMISO",
      );
    }
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, async (client) => {
      const aplicado = await aplicarActualizacionCanonica(
        client,
        ctx,
        decoded,
        body,
        { origen: "manual" },
      );
      const detail = await getCommitmentById(client, aplicado.compromisoId, {
        incluir: ["hitos"],
      });
      return {
        ...aplicado,
        compromiso: detail?.commitment ?? aplicado.compromiso,
      };
    });

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
