import { ApiError, jsonError } from "@/lib/db/errors";
import {
  jsonOk,
  leerBooleano,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  getCommitmentsEstadisticas,
  type CommitmentListQuery,
} from "@/lib/db/repos/commitments";
import { puedeVerTableroPolitico } from "@/lib/db/repos/commitments-reglas";
import { leerRegionesParam } from "@/lib/db/repos/regiones-filtro";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILTERS = [
  "q",
  "caso",
  "compromiso",
  "mesa",
  "estado",
  "unidad",
  "tipo",
  "nivelGobierno",
  "atiendeGenero",
  "region",
  "tematica",
  "tab",
  "origen",
  "clase",
  "respaldoDirectivo",
  "bloqueoCronico",
  "cumplidoEnPapel",
  "riesgoPolitico",
  "legitimidad",
  "riesgoRecurrencia",
  "expectativaConfianza",
  "percepcionActores",
] as const;

/**
 * Estadísticas de compromisos (Guía §8.3.2 / C1).
 *
 * `GET` devuelve un sobre de agregados, no filas: conteos por estado, ranking
 * de áreas responsables con su cumplimiento y la situación de plazo medida con
 * `core.hitos_compromiso.fecha_vencimiento`. La vista «Estadísticas» pinta los
 * indicadores y exporta el mismo contenido a CSV.
 *
 * Se calcula dentro de `withSession`, así que la RLS de compromisos e hitos se
 * aplica igual que en el listado y el resumen; la ruta nunca usa un cliente con
 * rol elevado ni un pool propio.
 *
 * `soloMesas=1` limita los agregados a los compromisos cuyo caso está enlazado
 * a una mesa de diálogo (`core.mesas_dialogo.caso_id`, migración 81). Mismo
 * contrato que en `GET /api/v1/commitments`; sin el parámetro no cambia nada.
 * El resto de filtros del listado (`q`, `region`, `tematica`, `tab`, `origen`,
 * `unidad`, `tipo`, `mesa`, `estado`, `nivelGobierno`, `atiendeGenero`) se
 * aceptan con el mismo nombre para que la franja de resumen respete los
 * filtros activos.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);

    const soloMesas = leerBooleano(params.get("soloMesas"));
    const filtros: CommitmentListQuery = {};
    for (const key of FILTERS) {
      const value = params.get(key)?.trim();
      if (value) filtros[key] = value;
    }
    const regiones = leerRegionesParam(params.get("regiones"));
    if (regiones) filtros.regiones = regiones;
    if (
      filtros.clase?.trim().toLowerCase() === "all" &&
      !puedeVerTableroPolitico(session.rol)
    ) {
      throw new ApiError(
        403,
        "Sin permiso para consultar el tablero político de todas las clases.",
        "SIN_PERMISO",
      );
    }
    if (leerBooleano(params.get("excluir_terminales"))) {
      filtros.excluirTerminales = true;
    }
    if (leerBooleano(params.get("soloCasos"))) {
      filtros.soloCasos = true;
    }
    const vencimientoDesde = params.get("vencimiento_desde")?.trim();
    const vencimientoHasta = params.get("vencimiento_hasta")?.trim();
    if (vencimientoDesde) filtros.vencimientoDesde = vencimientoDesde;
    if (vencimientoHasta) filtros.vencimientoHasta = vencimientoHasta;

    const estadisticas = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getCommitmentsEstadisticas(client, { soloMesas, filtros }),
    );

    return jsonOk(estadisticas);
  } catch (error) {
    return jsonError(error);
  }
}
