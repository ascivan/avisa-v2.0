import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk } from "@/lib/db/http";
import { asignarRegionesUsuario, regionesDeUsuario } from "@/lib/db/repos/admin";
import { withSession } from "@/lib/db/tenant";

import { leerCuerpo, sesionAdministrador } from "../../../_comun";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/admin/usuarios/{id}/regiones`
 *
 * Regiones asignadas al usuario (ids de `core.regiones`).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = sesionAdministrador(request);
    const { id } = await context.params;
    const regiones = await withSession(ctx, (client) =>
      regionesDeUsuario(client, decodeURIComponent(id)),
    );
    return jsonOk({ regiones });
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `PUT /api/v1/admin/usuarios/{id}/regiones` con `{ regiones: number[] }`.
 *
 * Reemplaza las regiones del usuario. Una región no puede estar asignada a más
 * de un sectorista: si ya pertenece a otro, responde 409.
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = sesionAdministrador(request);
    const { id } = await context.params;
    const body = await leerCuerpo(request);
    const crudo = body["regiones"];
    if (!Array.isArray(crudo)) {
      throw new ApiError(422, "Indique la lista de regiones.", "INVALID_INPUT");
    }
    const regiones = crudo
      .map((valor) => Number(valor))
      .filter((valor) => Number.isFinite(valor));

    const guardadas = await withSession(ctx, (client) =>
      asignarRegionesUsuario(client, ctx, decodeURIComponent(id), regiones),
    );
    return jsonOk({ regiones: guardadas });
  } catch (error) {
    return jsonError(error);
  }
}
