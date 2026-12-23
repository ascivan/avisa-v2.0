import { jsonError } from "@/lib/db/errors";
import { jsonOk } from "@/lib/db/http";
import { listarRegiones } from "@/lib/db/repos/admin";
import { withSession } from "@/lib/db/tenant";

import { sesionAdministrador } from "../_comun";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/admin/regiones`
 *
 * Catálogo de regiones para la gestión de territorios por sectorista.
 */
export async function GET(request: Request) {
  try {
    const ctx = sesionAdministrador(request);
    const regiones = await withSession(ctx, (client) => listarRegiones(client));
    return jsonOk({ regiones });
  } catch (error) {
    return jsonError(error);
  }
}
