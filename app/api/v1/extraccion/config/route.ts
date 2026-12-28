import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  exigirPuedeEditar,
  guardarConfiguracion,
  leerConfiguracionPublica,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";
import {
  ConfigInvalidaError,
  validarCuerpoConfig,
  type PatchConfig,
} from "@/lib/extraccion/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CUERPO_CONFIG = 16 * 1024;

/**
 * `GET /api/v1/extraccion/config`
 *
 * Devuelve el sobre público (estado, origen, faltantes y máscaras). Nunca
 * incluye secretos completos. Requiere un rol con `puede_editar`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_CONFIG");

    const config = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        await resolverAutoridadExtraccion(client, session.roles);
        return leerConfiguracionPublica(client);
      },
    );
    return jsonOk(config);
  } catch (error) {
    return jsonError(error);
  }
}

async function leerCuerpoConfig(
  request: Request,
): Promise<Record<string, unknown>> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (Buffer.byteLength(raw, "utf8") > MAX_CUERPO_CONFIG) {
    throw new ApiError(
      400,
      "El cuerpo supera el límite de 16 KB.",
      "CAMPO_INVALIDO",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

/**
 * `PUT /api/v1/extraccion/config`
 *
 * Sólo administración. Semántica de parche: campo omitido conserva, `null` o
 * `""` borra el override y un secreto no vacío reemplaza cifrado y pista.
 */
export async function PUT(request: Request) {
  try {
    const session = requireSession(request);
    if (!session.roles.includes("administrador")) {
      throw new ApiError(
        403,
        "Sólo administración puede configurar los accesos.",
        "SIN_PERMISO_CONFIG",
      );
    }

    const body = await leerCuerpoConfig(request);
    let patch: PatchConfig;
    try {
      patch = validarCuerpoConfig(body);
    } catch (error) {
      if (error instanceof ConfigInvalidaError) {
        throw new ApiError(422, error.message, "CAMPO_INVALIDO");
      }
      throw error;
    }

    const config = await withSession(
      { usuarioId: session.uid, rolCodigo: "administrador" },
      (client) =>
        guardarConfiguracion(client, { usuarioId: session.uid }, patch),
    );
    return jsonOk(config);
  } catch (error) {
    return jsonError(error);
  }
}
