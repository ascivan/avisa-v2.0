import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, leerMotivo, requireSession } from "@/lib/db/http";
import { deleteCase, getCaseByCode, updateCase } from "@/lib/db/repos/cases";
import { propagarHerenciaCaso } from "@/lib/db/repos/herencia";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Next 16 entrega los parámetros de ruta como Promise.
export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);

    const detail = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getCaseByCode(client, decoded),
    );

    if (!detail) {
      throw new ApiError(404, "El caso no existe.", "NOT_FOUND");
    }

    return jsonOk(detail);
  } catch (error) {
    return jsonError(error);
  }
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);
    const body = await readBody(request);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };

    const detail = await withSession(scope, async (client) => {
      const previos = await client.query(
        `select id, region_principal_id, nivel_clasificacion
           from core.casos
          where codigo_caso = $1`,
        [decoded],
      );
      const antes = previos.rows[0] ?? null;

      const actualizado = await updateCase(client, scope, decoded, body);

      const posteriores = await client.query(
        `select id, region_principal_id, nivel_clasificacion
           from core.casos
          where codigo_caso = $1`,
        [decoded],
      );
      const despues = posteriores.rows[0] ?? null;
      if (!despues) return actualizado;

      const regionAnterior = antes?.region_principal_id ?? null;
      const regionNueva = despues.region_principal_id ?? null;
      const clasificacionAnterior = antes?.nivel_clasificacion ?? null;
      const clasificacionNueva = despues.nivel_clasificacion ?? null;
      if (
        regionAnterior !== regionNueva ||
        clasificacionAnterior !== clasificacionNueva
      ) {
        await propagarHerenciaCaso(client, String(despues.id), {
          regionAnterior,
          regionNueva,
          clasificacionAnterior,
          clasificacionNueva,
          usuarioId: session.uid,
          rolCodigo: session.rol,
        });
        const refrescado = await getCaseByCode(client, decoded);
        if (refrescado) return refrescado;
      }

      return actualizado;
    });

    return jsonOk(detail);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);
    const scope = { usuarioId: session.uid, rolCodigo: session.rol };
    const motivo = await leerMotivo(request);

    await withSession(scope, (client) =>
      deleteCase(client, scope, decoded, motivo),
    );

    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
