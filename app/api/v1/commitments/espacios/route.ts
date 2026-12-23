import { ApiError, jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  createEspacioDialogo,
  listEspaciosDialogo,
  type EspacioDialogoQuery,
} from "@/lib/db/repos/commitments";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILTERS = ["q", "priorizado"] as const;

/**
 * Espacios de diálogo (mesas) para el formulario de registro de compromisos.
 *
 * `GET` devuelve el sobre paginado de `core.mesas_dialogo` con el código del
 * caso espejo `MD-<año>-<NNNN>` y la marca «Priorizado».
 *
 * `POST` crea un espacio nuevo: inserta la mesa, genera el código correlativo
 * `MD-<año>-<NNNN>` de su caso espejo (migración 81) y registra el documento
 * de respaldo cuando llega. El alta exige sesión con permiso de creación en la
 * base (`core.puede_crear()`).
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const query: EspacioDialogoQuery = { page, pageSize };
    for (const key of FILTERS) {
      const value = params.get(key);
      if (value) query[key] = value;
    }

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listEspaciosDialogo(client, query),
    );

    return jsonOk(conAliasDePagina(result));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = requireSession(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const espacio = await withSession(ctx, (client) =>
      createEspacioDialogo(client, ctx, body),
    );

    return jsonOk(espacio, 201);
  } catch (error) {
    return jsonError(error);
  }
}
