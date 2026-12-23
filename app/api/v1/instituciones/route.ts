import { jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  listarInstituciones,
  type InstitucionListQuery,
} from "@/lib/db/repos/instituciones";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILTERS = ["q", "tipo", "entidad", "estado", "sort"] as const;

/**
 * Instituciones públicas y sus oficinas/direcciones.
 *
 * `GET /api/v1/instituciones?q=&tipo=entidad|unidad&entidad=&estado=&sort=&pagina=&tamano=`
 * Devuelve el sobre paginado con el número de contactos de cada institución.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const query: InstitucionListQuery = { page, pageSize };
    for (const key of FILTERS) {
      const value = params.get(key);
      if (value) query[key] = value;
    }

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarInstituciones(client, query),
    );

    return jsonOk(conAliasDePagina(result));
  } catch (error) {
    return jsonError(error);
  }
}
