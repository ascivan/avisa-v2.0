import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  exigirPuedeEditar,
  leerConfiguracionCorreo,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";
import {
  GmailError,
  listarEtiquetas,
  listarMensajes,
  validarEtiquetaId,
} from "@/lib/extraccion/gmail";
import { esFechaValida } from "@/lib/extraccion/waha";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function leerFecha(
  params: URLSearchParams,
  clave: string,
): string | undefined {
  const valor = params.get(clave)?.trim();
  if (!valor) return undefined;
  if (!esFechaValida(valor)) {
    throw new ApiError(
      422,
      `La fecha «${clave}» debe tener el formato YYYY-MM-DD.`,
      "FECHA_INVALIDA",
    );
  }
  return valor;
}

function leerLimite(params: URLSearchParams): number {
  const raw = params.get("limite")?.trim();
  if (!raw) return 50;
  if (!/^\d{1,3}$/.test(raw)) {
    throw new ApiError(
      400,
      "El límite debe ser un entero entre 1 y 100.",
      "PARAMETRO_INVALIDO",
    );
  }
  const limite = Number(raw);
  if (limite < 1 || limite > 100) {
    throw new ApiError(
      400,
      "El límite debe ser un entero entre 1 y 100.",
      "PARAMETRO_INVALIDO",
    );
  }
  return limite;
}

/**
 * `GET /api/v1/extraccion/correo/mensajes`
 *
 * Query: `etiquetaId` (default `INBOX`; `TODOS` omite `labelIds`), `desde`,
 * `hasta`, `q`, `limite` (1–100, default 50).
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_IMPORTAR");

    const params = queryParams(request);
    const etiquetaId = params.get("etiquetaId")?.trim() || "INBOX";
    if (!validarEtiquetaId(etiquetaId)) {
      throw new ApiError(
        400,
        "La etiqueta indicada no es válida.",
        "PARAMETRO_INVALIDO",
      );
    }

    const desde = leerFecha(params, "desde");
    const hasta = leerFecha(params, "hasta");
    if (desde && hasta && desde > hasta) {
      throw new ApiError(
        422,
        "La fecha «desde» no puede ser posterior a «hasta».",
        "FECHA_INVALIDA",
      );
    }

    const q = params.get("q")?.trim() || undefined;
    if (q && q.length > 200) {
      throw new ApiError(
        400,
        "La búsqueda no puede superar 200 caracteres.",
        "PARAMETRO_INVALIDO",
      );
    }

    const limite = leerLimite(params);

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

    const gmailConfig = {
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      refreshToken: config.refreshToken,
      userId: config.userId,
    };

    try {
      const [resultado, etiquetas] = await Promise.all([
        listarMensajes(gmailConfig, {
          etiquetaId,
          desde,
          hasta,
          q,
          limite,
        }),
        etiquetaId === "TODOS"
          ? Promise.resolve([])
          : listarEtiquetas(gmailConfig).catch(() => []),
      ]);
      const nombre =
        etiquetaId === "TODOS"
          ? "Todas"
          : etiquetas.find((etiqueta) => etiqueta.id === etiquetaId)?.nombre ??
            etiquetaId;
      return jsonOk({
        ...resultado,
        etiqueta: { id: etiquetaId, nombre },
      });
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
