import { jsonError } from "@/lib/db/errors";
import { requireSession } from "@/lib/db/http";
import { matrizDemandasIntervenciones } from "@/lib/db/repos/cases";
import { withSession } from "@/lib/db/tenant";
import { escribirXlsx, type HojaXlsx } from "@/lib/export/xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIPO_XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Matriz del caso en Excel (RF-03, Exportar → Matriz del caso).
 *
 * Una fila por demanda y una columna por dimensión de intervención, coherente
 * con la plantilla institucional de la Matriz de Conflictos. Las dimensiones
 * sin vínculo declarado se muestran como «—» y se explican en una segunda hoja.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = requireSession(request);
    const { code } = await context.params;
    const decoded = decodeURIComponent(code);

    const matriz = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => matrizDemandasIntervenciones(client, decoded),
    );

    const columnas = [
      "N°",
      "Demanda",
      "Estado",
      "Temática",
      "Fecha",
      "Compromisos",
      "Hitos",
      "Reuniones",
      "Nudos",
      "Alertas",
      "Documentos",
      "Hechos",
      "Total vinculado",
    ];

    const filas = matriz.filas.map((fila) => ({
      "N°": fila.numero,
      Demanda: fila.demanda,
      Estado: fila.estado ?? "",
      Temática: fila.tematica ?? "",
      Fecha: fila.fecha ?? "",
      Compromisos: fila.celdas.compromisos?.total ?? "—",
      Hitos: fila.celdas.hitos?.total ?? "—",
      Reuniones: fila.celdas.reuniones?.total ?? "—",
      Nudos: fila.celdas.nudos?.total ?? "—",
      Alertas: fila.celdas.alertas?.total ?? "—",
      Documentos: fila.celdas.documentos?.total ?? "—",
      Hechos: fila.celdas.hechos?.total ?? "—",
      "Total vinculado": fila.totalVinculado,
    }));

    const hojas: HojaXlsx[] = [
      {
        nombre: "Matriz del caso",
        filas,
        columnas,
      },
      {
        nombre: "Declaraciones",
        filas: matriz.declaraciones.map((declaracion, indice) => ({
          "N°": indice + 1,
          Declaración: declaracion,
        })),
        columnas: ["N°", "Declaración"],
      },
    ];

    const bytes = escribirXlsx(hojas);
    const fecha = new Date().toISOString().slice(0, 10);
    const nombre = `avisa_matriz_${matriz.caso.codigo}_${fecha}.xlsx`;

    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": TIPO_XLSX,
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
