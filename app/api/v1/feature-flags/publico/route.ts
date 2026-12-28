import { jsonError } from "@/lib/db/errors";
import { jsonOk } from "@/lib/db/http";
import { getPublicFeatureFlags } from "@/lib/db/repos/feature-flags";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CTX_PUBLICO = { usuarioId: "", rolCodigo: "servicio_agente" };

/**
 * Feature flags públicos seguros para el formulario público. No exige sesión:
 * devuelve sólo `percepcion_actores`, `formulario_minimo` y `rendicion_cuentas`
 * como `{ flags, mapa }`.
 */
export async function GET() {
  try {
    const resultado = await withSession(CTX_PUBLICO, (client) =>
      getPublicFeatureFlags(client),
    );
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
