import { jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import {
  obtenerDashboardPesca,
  parsearConsultaPescaDashboard,
} from "@/lib/db/repos/pesca";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Dashboard analítico de pesca mayorista.
 *
 * `GET /api/v1/pesca/dashboard?desde=2026-10-01&hasta=2026-12-31&regiones=Lambayeque,Piura`
 *
 * Devuelve en una sola lectura:
 *   · `pills`      precios del último mes de la ventana por región y especie;
 *   · `historico`  serie mensual por especie (nacional + regiones);
 *   · `mercados`   precios del último mes por mercado (tabla 112).
 *
 * Filtros:
 *   · `desde`, `hasta` (aaaa-mm-dd): ventana por mes calendario.
 *   · `regiones` (coma-separadas; alias `region`): regiones del sectorista.
 *   · `tipos` (coma-separados): Pescados, Moluscos, Crustáceos, …
 *   · `especies` (coma-separadas): especies concretas; si falta, se devuelven
 *     todas en ventanas de hasta seis meses y las 60 de mayor volumen en
 *     ventanas más largas (o el tope de `limiteEspecies`).
 *
 * Sólo lectura, con sesión obligatoria. Si la migración 111 no está aplicada,
 * la consulta falla con 503 («capa de datos no inicializada»). Si falta la 112,
 * el resto de la respuesta sigue disponible y `mercadoDisponible` queda `false`.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const consulta = parsearConsultaPescaDashboard(params);

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => obtenerDashboardPesca(client, consulta),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
