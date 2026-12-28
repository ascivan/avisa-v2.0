import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  exigirPuedeEditar,
  leerConfiguracionWhatsapp,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";
import {
  esFechaValida,
  listarGrupos,
  listarMensajes,
  validarGrupoId,
  WahaError,
} from "@/lib/extraccion/waha";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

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
  if (!raw) return 200;
  if (!/^\d{1,3}$/.test(raw)) {
    throw new ApiError(
      400,
      "El límite debe ser un entero entre 1 y 500.",
      "PARAMETRO_INVALIDO",
    );
  }
  const limite = Number(raw);
  if (limite < 1 || limite > 500) {
    throw new ApiError(
      400,
      "El límite debe ser un entero entre 1 y 500.",
      "PARAMETRO_INVALIDO",
    );
  }
  return limite;
}

/**
 * `GET /api/v1/extraccion/whatsapp/mensajes`
 *
 * Query: `grupoId` (obligatorio), `desde`, `hasta`, `q`, `limite` (1–500,
 * default 200), `orden` (`asc`/`desc`, default `desc`).
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_IMPORTAR");

    const params = queryParams(request);
    const grupoId = params.get("grupoId")?.trim() ?? "";
    if (!validarGrupoId(grupoId)) {
      throw new ApiError(
        400,
        "El grupo indicado no es válido.",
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
    const ordenRaw = params.get("orden")?.trim().toLowerCase() || "desc";
    if (ordenRaw !== "asc" && ordenRaw !== "desc") {
      throw new ApiError(
        400,
        "El orden debe ser «asc» o «desc».",
        "PARAMETRO_INVALIDO",
      );
    }
    const orden = ordenRaw as "asc" | "desc";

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

    const wahaConfig = {
      baseUrl: config.baseUrl,
      session: config.session,
      apiKey: config.apiKey,
    };

    try {
      const [resultado, grupos] = await Promise.all([
        listarMensajes(wahaConfig, {
          grupoId,
          desde,
          hasta,
          q,
          limite,
          orden,
        }),
        listarGrupos(wahaConfig).catch(() => []),
      ]);
      const nombre =
        grupos.find((grupo) => grupo.id === resultado.grupo.id)?.nombre ??
        "Grupo sin nombre";
      return jsonOk({
        ...resultado,
        grupo: { ...resultado.grupo, nombre },
      });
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
