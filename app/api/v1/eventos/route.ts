import { jsonError } from "@/lib/db/errors";
import {
  conAliasDePagina,
  jsonOk,
  leerPagina,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import { listarEventos, type EventoListQuery } from "@/lib/db/repos/eventos";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Eventos (sesiones) de las listas de asistencia.
 *
 * `GET /api/v1/eventos?q=&desde=&hasta=&pagina=&tamano=`
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const { page, pageSize } = leerPagina(params);

    const query: EventoListQuery = { page, pageSize };
    const q = params.get("q")?.trim();
    if (q) query.q = q;
    const desde = params.get("desde")?.trim();
    if (desde) query.desde = desde;
    const hasta = params.get("hasta")?.trim();
    if (hasta) query.hasta = hasta;

    const result = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarEventos(client, query),
    );

    return jsonOk(conAliasDePagina(result));
  } catch (error) {
    return jsonError(error);
  }
}
