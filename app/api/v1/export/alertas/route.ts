import { registrarDescarga } from "@/lib/db/auditoria-descargas";
import { ApiError, jsonError } from "@/lib/db/errors";
import { leerBooleano, queryParams, requireSession } from "@/lib/db/http";
import {
  listAlerts,
  type AlertItem,
  type AlertListQuery,
} from "@/lib/db/repos/alerts";
import { leerRegionesParam } from "@/lib/db/repos/regiones-filtro";
import { withSession } from "@/lib/db/tenant";
import { BOM, generarCsv } from "@/lib/export/csv";
import { escribirXlsx } from "@/lib/export/xlsx";

import {
  documentoPdf,
  fechaDdMmAaaa,
  respuestaPdf,
  type DocumentoAnexo,
} from "../lib/documento";
import { contextoDesdeSesion } from "../lib/contexto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Exportación completa del listado de alertas tempranas.
 *
 * `GET /api/v1/export/alertas?formato=csv|xlsx|pdf` reenvía los mismos filtros
 * de `GET /api/v1/alerts` (`q`, `caso`, `sinCaso`, `prioridad`, `riesgo`,
 * `nivel`, `estado`, `distritoId`, `sort` y `archivados`) para que el archivo
 * coincida con lo que muestra la vista. Sin filtros exporta todas las alertas
 * visibles para el rol.
 *
 * El PDF usa el mismo documento oficial que los anexos (`../lib/documento.ts`):
 * membrete, pie institucional y hoja horizontal, con las mismas columnas que el
 * CSV/XLSX para que las tres salidas no se contradigan.
 *
 * Es aditivo: no reemplaza la exportación genérica de `/api/v1/export`, que
 * sigue sirviendo JSON, Excel y PDF por entidad.
 */

const FORMATOS = ["csv", "xlsx", "pdf"] as const;
type Formato = (typeof FORMATOS)[number];

const EXTENSIONES: Record<Formato, string> = {
  csv: "csv",
  xlsx: "xlsx",
  pdf: "pdf",
};

const TIPOS: Record<Formato, string> = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

/** Filtros del listado que la exportación reenvía tal cual. */
const FILTROS = [
  "q",
  "caso",
  "sinCaso",
  "prioridad",
  "riesgo",
  "nivel",
  "estado",
  "distritoId",
  "region",
  "regiones",
  "sort",
] as const;

/** Columnas del archivo, en el orden en que se escriben. */
const COLUMNAS = [
  "Código",
  "Título",
  "Estado",
  "Riesgo",
  "Región",
  "Provincia",
  "Distrito",
  "Fecha de reporte",
  "Última modificación",
  "Código del caso vinculado",
  "Título del caso",
  "Último revisor",
] as const;

/** Tope de filas por exportación; una lista mayor se acota con filtros. */
const MAX_FILAS = 5000;

/** Tamaño de lote del recorrido paginado (el máximo que acepta el repo). */
const TAMANO_LOTE = 100;

const MAX_PAGINAS = Math.ceil(MAX_FILAS / TAMANO_LOTE);

function leerFormato(valor: string | null): Formato {
  const crudo = (valor ?? "").trim().toLowerCase();
  if (!crudo) return "csv";

  if ((FORMATOS as readonly string[]).includes(crudo)) {
    return crudo as Formato;
  }

  throw new ApiError(
    422,
    `Formato «${crudo}» no soportado. Use: ${FORMATOS.join(", ")}.`,
    "FORMATO_INVALIDO",
  );
}

/** Una fila lista para CSV/XLSX; las columnas sin dato salen vacías. */
function filaExportada(item: AlertItem): Record<string, unknown> {
  return {
    Código: item.codigo,
    Título: item.titulo ?? "",
    Estado: item.estado,
    Riesgo: item.riesgo ?? "",
    Región: item.region ?? "",
    Provincia: item.provincia ?? "",
    Distrito: item.distrito ?? "",
    "Fecha de reporte": item.fechaReporte ?? "",
    "Última modificación": item.ultimaModificacion ?? "",
    "Código del caso vinculado": item.casoCode ?? "",
    "Título del caso": item.casoTitulo ?? "",
    "Último revisor": item.ultimoRevisor ?? "",
  };
}

function respuesta(
  cuerpo: string | Uint8Array,
  tipo: string,
  nombre: string,
): Response {
  return new Response(cuerpo as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

/** Fecha `aaaa-mm-dd` del nombre del archivo (UTC, como el resto de exportaciones). */
function fechaArchivoParaNombre(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/**
 * Documento imprimible de las alertas: hoja horizontal con la tabla del
 * listado. Usa las mismas columnas del CSV y del XLSX; una celda sin dato queda
 * vacía. No inventa metadatos: el encabezado sólo declara el conteo y la fecha.
 */
function documentoAlertas(
  registros: readonly Record<string, unknown>[],
  generadoEn: Date,
): DocumentoAnexo {
  return {
    titulo: "Alertas tempranas",
    subtitulo: `${registros.length} registro${
      registros.length === 1 ? "" : "s"
    }`,
    referencia: `Generado el ${fechaDdMmAaaa(generadoEn)}`,
    orientacion: "landscape",
    meta: [],
    bloques: [
      {
        tipo: "tabla",
        titulo: "Alertas tempranas",
        tabla: {
          vacia: "Sin alertas con los filtros aplicados.",
          columnas: COLUMNAS.map((titulo) => ({ titulo })),
          filas: registros.map((fila) =>
            COLUMNAS.map((columna) => {
              const valor = fila[columna];
              return typeof valor === "string" || typeof valor === "number"
                ? valor
                : "";
            }),
          ),
        },
      },
    ],
  };
}

export async function GET(request: Request) {
  try {
    const sesion = requireSession(request);
    const params = queryParams(request);
    const formato = leerFormato(params.get("formato"));

    const query: AlertListQuery = {};
    for (const clave of FILTROS) {
      if (clave === "regiones") continue;
      const valor = params.get(clave)?.trim();
      if (valor) query[clave] = valor;
    }
    const regiones = leerRegionesParam(params.get("regiones"));
    if (regiones) query.regiones = regiones;
    if (leerBooleano(params.get("archivados"))) {
      query.incluirArchivados = true;
    }
    if (leerBooleano(params.get("anulados"))) {
      query.incluirAnulados = true;
    }

    const filas = await withSession(
      { usuarioId: sesion.uid, rolCodigo: sesion.rol },
      async (client) => {
        const acumulado: AlertItem[] = [];
        let pagina = 1;
        let total = 0;

        while (pagina <= MAX_PAGINAS) {
          const lote = await listAlerts(client, {
            ...query,
            page: pagina,
            pageSize: TAMANO_LOTE,
          });
          total = lote.total;

          if (total > MAX_FILAS) {
            throw new ApiError(
              422,
              `La exportación suma ${total} alertas y el límite es ${MAX_FILAS}. Acote los filtros (búsqueda, riesgo, estado o caso) antes de descargar.`,
              "EXPORTACION_DEMASIADO_GRANDE",
            );
          }

          acumulado.push(...lote.items);
          if (lote.items.length === 0 || acumulado.length >= total) break;
          pagina += 1;
        }

        return acumulado;
      },
    );

    const registros = filas.map(filaExportada);
    const generadoEn = new Date();
    const fecha = fechaArchivoParaNombre(generadoEn);
    const nombre = `avisa_alertas_${fecha}.${EXTENSIONES[formato]}`;

    let cuerpo: string | Uint8Array;

    if (formato === "pdf") {
      cuerpo = documentoPdf(
        documentoAlertas(registros, generadoEn),
        contextoDesdeSesion(sesion, generadoEn),
      );
    } else if (formato === "xlsx") {
      cuerpo = escribirXlsx([
        { nombre: "Alertas", filas: registros, columnas: COLUMNAS },
      ]);
    } else {
      cuerpo =
        BOM +
        generarCsv(
          COLUMNAS,
          registros.map((fila) => COLUMNAS.map((columna) => fila[columna])),
        );
    }

    await registrarDescarga(request, sesion, {
      entidad: "alertas",
      formato,
      filtros: { ...query },
      filas: filas.length,
    });

    if (formato === "pdf") {
      return respuestaPdf(cuerpo as Uint8Array, nombre);
    }

    return respuesta(cuerpo as string, TIPOS[formato], nombre);
  } catch (error) {
    return jsonError(error);
  }
}
