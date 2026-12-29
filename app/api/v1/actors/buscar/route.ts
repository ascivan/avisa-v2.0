import { jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { buscarActores } from "@/lib/db/repos/actors";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/actors/buscar?q=texto&limite=20
 *
 * Búsqueda rápida de actores para la tabla del modal de «Actores vinculados».
 * Delega en `core.buscar_actores` (migración 118): busca por nombre,
 * abreviatura, organización, institución, tipo y categoría. `limite` se acota
 * a 1..100 (por defecto 20). Sin `q` devuelve los primeros actores activos.
 *
 * Respuesta: `{ items: ActorBusquedaItem[], total, q, limite, generatedAt }`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const q = params.get("q") ?? params.get("texto") ?? "";
    const limiteRaw = params.get("limite") ?? params.get("limit");
    const limite =
      limiteRaw && /^\d+$/.test(limiteRaw) ? Number(limiteRaw) : 20;

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => buscarActores(client, q, limite),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
