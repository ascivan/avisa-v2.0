import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { getReporteMensualValidacion } from "@/lib/db/repos/commitments-validacion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function enteroParam(valor: string | null): number | undefined {
  if (!valor || !/^\d{1,4}$/.test(valor.trim())) return undefined;
  return Number(valor);
}

/**
 * Reporte mensual de validación de compromisos (sólo lectura).
 *
 * `GET /api/v1/commitments/validacion/reporte-mensual?anio=2026&mes=12`
 *
 * Sin `anio`/`mes` usa el mes actual en `America/Lima`. Devuelve totales y
 * desglose por área responsable de los compromisos registrados en el mes.
 * **No envía correos**: no hay cron ni destinatario por área; la respuesta lo
 * declara con `envioAutomatico: false` y `limitacion`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const anio = enteroParam(params.get("anio"));
    const mes = enteroParam(params.get("mes"));

    if (params.get("anio") && anio === undefined) {
      throw new ApiError(400, "El año debe ser un número entero.", "INVALID_DATE");
    }
    if (params.get("mes") && mes === undefined) {
      throw new ApiError(400, "El mes debe ser un número entero.", "INVALID_DATE");
    }

    const reporte = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getReporteMensualValidacion(client, { anio, mes }),
    );

    return jsonOk(reporte);
  } catch (error) {
    return jsonError(error);
  }
}
