import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { getFeatureFlags } from "@/lib/db/repos/feature-flags";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getFeatureFlags(client),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
