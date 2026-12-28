import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getPropuestaById } from "@/lib/db/repos/commitments-propuestas";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string; propuestaId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = requireSession(request);
    const { id, propuestaId } = await context.params;

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        getPropuestaById(
          client,
          decodeURIComponent(id),
          decodeURIComponent(propuestaId),
        ),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
