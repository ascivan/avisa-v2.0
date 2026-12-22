import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { registrarUsoWhatsapp } from "@/lib/db/repos/alerts-whatsapp";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/alerts/{id}/whatsapp`
 *
 * Registra un uso de mensajería instantánea sobre una alerta aprobada y
 * devuelve la cuota actualizada. Rechaza con 409 si la alerta no tiene la
 * aprobación de la Dirección y con 429 si se alcanzó el tope mensual.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);
    const cuota = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => registrarUsoWhatsapp(client, decoded, session.uid),
    );
    return jsonOk(cuota);
  } catch (error) {
    return jsonError(error);
  }
}
