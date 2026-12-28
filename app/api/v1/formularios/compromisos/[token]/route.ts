import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk } from "@/lib/db/http";
import {
  getFormularioPublico,
  submitFormularioPublico,
} from "@/lib/db/repos/commitments-formularios";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Formulario público de avance de compromisos y de propuestas multisectoriales.
 *
 * La única credencial es el token de la URL. La ruta no exige sesión: valida
 * el token contra `core.compromiso_formularios` (por `token` en enlaces
 * históricos o por `token_hash` en enlaces nuevos) y ejecuta la
 * lectura/escritura con el rol de servicio `servicio_agente` (puede_crear =
 * true, clasificación máxima 3). El alcance se recalcula siempre con los
 * filtros, mesa y área guardados en el formulario, de modo que un token no
 * puede leer ni reportar compromisos fuera de su ámbito.
 *
 * Si el enlace es `tipo='avance'` se conserva el flujo histórico de reportes
 * de hitos. Si es `tipo='multisectorial'` (o `permite_propuestas=true`) el
 * `POST` registra propuestas en `core.compromiso_propuestas` con diff
 * servidor-side y detección de conflictos, sin escribir el canónico.
 */
type RouteContext = { params: Promise<{ token: string }> };

const CTX_PUBLICO = { usuarioId: "", rolCodigo: "servicio_agente" };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { token } = await context.params;
    const decoded = decodeURIComponent(token);
    if (!decoded) {
      throw new ApiError(404, "El enlace del formulario no existe.", "NOT_FOUND");
    }

    const formulario = await withSession(CTX_PUBLICO, (client) =>
      getFormularioPublico(client, decoded),
    );

    return jsonOk(formulario);
  } catch (error) {
    return jsonError(error);
  }
}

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
      submitFormularioPublico(client, decoded, body),
    );

    return jsonOk(resultado, 201);
  } catch (error) {
    return jsonError(error);
  }
}
