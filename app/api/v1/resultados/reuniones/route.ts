import { jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import { listarReuniones } from "@/lib/db/repos/resultados";
import { leerRegionesParam } from "@/lib/db/repos/regiones-filtro";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/resultados/reuniones?q=&pagina=1&tamano=25`
 *
 * Reuniones de diálogo para elegir a cuál se le carga la lista de asistencia.
 * Es sólo lectura (`core.reuniones_dialogo` + `core.casos`). El alta y la ficha
 * de reunión no existen todavía en la API (items 72–74/77/117): la asistencia se
 * guarda por `POST /v1/resultados/asistentes` y los resultados se extraen por
 * `POST /v1/resultados/extraccion`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);
    const q = params.get("q") ?? undefined;
    const sort = params.get("sort") ?? undefined;
    const region = params.get("region")?.trim() || undefined;
    const regiones = leerRegionesParam(params.get("regiones"));

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        listarReuniones(client, { q, region, regiones, sort, page, pageSize }),
    );

    return jsonOk(conAliasDePagina(result));
  } catch (error) {
    return jsonError(error);
  }
}
