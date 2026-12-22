import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { leerCuotaWhatsapp } from "@/lib/db/repos/alerts-whatsapp";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/alerts/whatsapp/cuota`
 *
 * Devuelve el tope mensual configurado y el consumo del periodo vigente para
 * habilitar o bloquear la difusión por mensajería instantánea.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const cuota = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => leerCuotaWhatsapp(client),
    );
    return jsonOk(cuota);
  } catch (error) {
    return jsonError(error);
  }
}
