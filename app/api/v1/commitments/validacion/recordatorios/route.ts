import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { listarRecordatoriosValidacion } from "@/lib/db/repos/commitments-validacion";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Estructura de recordatorios de validación (sólo lectura).
 *
 * `GET /api/v1/commitments/validacion/recordatorios`
 *
 * Devuelve los compromisos pendientes agrupados por área responsable, con el
 * plazo de 24 h y la marca de fuera de plazo. **No envía correos**: el proyecto
 * no tiene tarea programada (cron) ni un destinatario por área en
 * `core.cat_unidades_organicas`. La respuesta lo declara con
 * `envioAutomatico: false` y `limitacion`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);

    const recordatorios = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => listarRecordatoriosValidacion(client),
    );

    return jsonOk(recordatorios);
  } catch (error) {
    return jsonError(error);
  }
}
