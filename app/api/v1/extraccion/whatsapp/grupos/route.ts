import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  exigirPuedeEditar,
  leerConfiguracionWhatsapp,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";
import { listarGrupos, WahaError } from "@/lib/extraccion/waha";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * `GET /api/v1/extraccion/whatsapp/grupos`
 *
 * Lista los grupos de la sesión de WAHA. Requiere rol con `puede_editar`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_IMPORTAR");

    const config = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        await resolverAutoridadExtraccion(client, session.roles);
        return leerConfiguracionWhatsapp(client);
      },
    );

    if (!config.configurado || !config.baseUrl || !config.apiKey) {
      throw new ApiError(
        503,
        `La extracción de WhatsApp no está configurada (${config.faltantes.join(", ")}).`,
        "EXTRACCION_NO_CONFIGURADA",
      );
    }

    try {
      const grupos = await listarGrupos({
        baseUrl: config.baseUrl,
        session: config.session,
        apiKey: config.apiKey,
      });
      return jsonOk({ grupos, origen: config.origen });
    } catch (error) {
      if (error instanceof WahaError) {
        throw new ApiError(error.status, error.message, error.code);
      }
      throw error;
    }
  } catch (error) {
    return jsonError(error);
  }
}
