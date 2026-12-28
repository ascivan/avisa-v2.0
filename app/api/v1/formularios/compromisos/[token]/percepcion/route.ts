import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk } from "@/lib/db/http";
import { submitPercepcionPublica } from "@/lib/db/repos/commitments-formularios";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ token: string }> };

const CTX_PUBLICO = { usuarioId: "", rolCodigo: "servicio_agente" };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { token } = await context.params;
    const decoded = decodeURIComponent(token);
    if (!decoded) {
      throw new ApiError(404, "El enlace del formulario no existe.", "NOT_FOUND");
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    const resultado = await withSession(CTX_PUBLICO, (client) =>
      submitPercepcionPublica(client, decoded, body),
    );
    return jsonOk(resultado, 201);
  } catch (error) {
    return jsonError(error);
  }
}
