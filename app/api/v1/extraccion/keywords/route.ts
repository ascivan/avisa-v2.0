import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  crearKeyword,
  exigirPuedeEditar,
  listarKeywords,
  resolverAutoridadExtraccion,
} from "@/lib/db/repos/extraccion";
import { withSession } from "@/lib/db/tenant";
import {
  KeywordInvalidaError,
  validarAmbito,
  validarTermino,
  type AmbitoExtraccion,
} from "@/lib/extraccion/keywords";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/extraccion/keywords?ambito=whatsapp|correo`
 *
 * Cualquier sesión válida; la RLS exige `core.clasificacion_max() >= 1`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const ambitoRaw = params.get("ambito")?.trim() || undefined;

    let ambito: AmbitoExtraccion | undefined;
    if (ambitoRaw) {
      try {
        ambito = validarAmbito(ambitoRaw);
      } catch (error) {
        if (error instanceof KeywordInvalidaError) {
          throw new ApiError(422, error.message, error.code);
        }
        throw error;
      }
    }

    const keywords = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarKeywords(client, ambito),
    );
    return jsonOk({ keywords });
  } catch (error) {
    return jsonError(error);
  }
}

async function leerCuerpo(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return parsed as Record<string, unknown>;
}

/**
 * `POST /api/v1/extraccion/keywords` con `{ ambito, termino }`.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);
    exigirPuedeEditar(session.roles, "SIN_PERMISO_KEYWORDS");

    const body = await leerCuerpo(request);
    let ambito: AmbitoExtraccion;
    let termino: string;
    try {
      ambito = validarAmbito(body.ambito);
      termino = validarTermino(body.termino);
    } catch (error) {
      if (error instanceof KeywordInvalidaError) {
        throw new ApiError(422, error.message, error.code);
      }
      throw error;
    }

    const keyword = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      async (client) => {
        await resolverAutoridadExtraccion(client, session.roles);
        return crearKeyword(
          client,
          { usuarioId: session.uid },
          ambito,
          termino,
        );
      },
    );
    return jsonOk({ keyword }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
