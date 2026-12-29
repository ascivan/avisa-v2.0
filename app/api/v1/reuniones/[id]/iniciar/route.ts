import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { iniciarReunion } from "@/lib/db/repos/resultados";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/v1/reuniones/{id}/iniciar` — «Iniciar la reunión ahora».
 *
 * Mueve `fecha` a `now()` y marca `programada = false`. Es la misma operación
 * que `PATCH /api/v1/reuniones/{id}` con cuerpo vacío; se expone en su propia
 * ruta para que la SPA no dependa de un PATCH ambiguo.
 *
 * El enlace de Google Meet y el correo de aviso los resuelve la SPA (hoy con
 * `https://meet.google.com/new` como respaldo); el backend no inventa un
 * `meetUrl` que la tabla no guarda.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const reunion = await withSession(ctx, (client) =>
      iniciarReunion(client, ctx, decoded),
    );

    return jsonOk(reunion);
  } catch (error) {
    return jsonError(error);
  }
}
