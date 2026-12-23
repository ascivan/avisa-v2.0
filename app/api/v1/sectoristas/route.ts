import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { listarSectoristasConRegiones } from "@/lib/db/repos/admin";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/sectoristas`
 *
 * Sectoristas vigentes con sus regiones asignadas. Lo consume el selector
 * «Sector» de la cabecera: al elegir un sectorista, las regiones filtradas
 * corresponden a las que tiene asignadas.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const sectoristas = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarSectoristasConRegiones(client),
    );
    return jsonOk({ sectoristas });
  } catch (error) {
    return jsonError(error);
  }
}
