import { ApiError, jsonError } from "@/lib/db/errors";
import {
  leerBooleano,
  queryParams,
  requireSession,
} from "@/lib/db/http";
import {
  getCommitmentsEstadisticas,
  type CommitmentListQuery,
} from "@/lib/db/repos/commitments";
import { withSession } from "@/lib/db/tenant";

import {
  documentoXlsx,
  fechaArchivo,
  respuestaXlsx,
  tablaAExcel,
  type TablaDocumento,
} from "../lib/documento";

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
] as const;

function tabla(
  columnas: readonly string[],
  filas: readonly (readonly (string | number | null | undefined)[])[],
): TablaDocumento {
  return {
    columnas: columnas.map((columna) => ({ titulo: columna })),
    filas,
  };
}

/**
 * Reporte mensual para la Alta Dirección en Excel.
 *
 * Reutiliza el mismo sobre agregado de `GET /api/v1/commitments/estadisticas`
 * (con los filtros activos del listado) y lo reparte en hojas: resumen,
 * ranking por área, distribución por tipo de compromiso y por temática.
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);
    const formato = (params.get("formato") ?? "xlsx").trim().toLowerCase();
    if (formato !== "xlsx") {
      throw new ApiError(
        400,
        "El reporte mensual sólo está disponible en formato xlsx.",
        "FORMATO_NO_SOPORTADO",
      );
    }

    const filtros: CommitmentListQuery = {};
    for (const key of FILTERS) {
      const value = params.get(key)?.trim();
      if (value) filtros[key] = value;
    }
    const soloMesas = leerBooleano(params.get("soloMesas"));
    if (leerBooleano(params.get("soloCasos"))) {
      filtros.soloCasos = true;
    }

    const datos = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => getCommitmentsEstadisticas(client, { soloMesas, filtros }),
    );

    const resumen = tabla(
      ["Indicador", "Total"],
      [
        ["Establecidos", datos.establecidos],
        ["Vigentes", datos.vigentes],
        ["Vigentes pendientes", datos.vigentesPendientes],
        ["Vigentes vencidos", datos.vigentesVencidos],
        ["Cumplidos", datos.cumplidos],
        ["Desestimados", datos.desestimados],
        ["No cumplidos", datos.noCumplidos],
        ["En proceso", datos.enProceso],
        ["Por iniciar", datos.pendientes],
      ],
    );

    const porArea = tabla(
      ["Área", "Nombre", "Total", "Cumplidos", "No cumplidos", "% cumplimiento"],
      datos.porArea.map((fila) => [
        fila.area,
        fila.nombre,
        fila.total,
        fila.cumplidos,
        fila.noCumplidos,
        fila.porcentajeCumplimiento,
      ]),
    );

    const porTipo = tabla(
      ["Tipo de compromiso", "Total"],
      datos.porTipo.map((fila) => [fila.tipo, fila.total]),
    );

    const porTematica = tabla(
      ["Temática", "Total"],
      datos.porTematica.map((fila) => [fila.tematica, fila.total]),
    );

    const hojas = [
      tablaAExcel(resumen, "Resumen"),
      tablaAExcel(porArea, "Por área"),
      tablaAExcel(porTipo, "Por tipo"),
      tablaAExcel(porTematica, "Por temática"),
    ];

    const generadoEn = new Date();
    return respuestaXlsx(
      documentoXlsx(hojas),
      `avisa_reporte_mensual_${fechaArchivo(generadoEn)}.xlsx`,
    );
  } catch (error) {
    return jsonError(error);
  }
}
