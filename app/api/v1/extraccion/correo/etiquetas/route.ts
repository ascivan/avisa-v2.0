import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  exigirPuedeEditar,
  leerConfiguracionCorreo,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";
import { GmailError, listarEtiquetas } from "@/lib/extraccion/gmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * `GET /api/v1/extraccion/correo/etiquetas`
 *
 * Lista las etiquetas de Gmail del usuario configurado. Requiere rol con
 * `puede_editar`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_IMPORTAR");

    const config = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        await resolverAutoridadExtraccion(client, session.roles);
        return leerConfiguracionCorreo(client);
      },
    );

    if (
      !config.configurado ||
      !config.clientId ||
      !config.clientSecret ||
      !config.refreshToken
    ) {
      throw new ApiError(
        503,
        `La extracción de correo no está configurada (${config.faltantes.join(", ")}).`,
        "EXTRACCION_NO_CONFIGURADA",
      );
    }

    try {
      const etiquetas = await listarEtiquetas({
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        refreshToken: config.refreshToken,
        userId: config.userId,
      });
      return jsonOk({ etiquetas, origen: config.origen });
    } catch (error) {
      if (error instanceof GmailError) {
        throw new ApiError(error.status, error.message, error.code);
      }
      throw error;
    }
  } catch (error) {
    return jsonError(error);
  }
}
