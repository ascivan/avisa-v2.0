import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, queryParams, requireSession } from "@/lib/db/http";
import { obtenerDatosPesca, type ModoPesca } from "@/lib/db/repos/pesca";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Capa de pesca mayorista del panorama territorial.
 *
 * `GET /api/v1/pesca/mayorista?modo=distribucion[&anio=2026&mes=12]`
 *   Volumen y precio medio por departamento del mes elegido (por defecto el
 *   más reciente del reporte), con la variación frente al mes anterior:
 *
 *     { modo, periodo: { anio, mes, anterior: { anio, mes } },
 *       origen: { dia, mes, actualizadoEn, ultimaSincronizacion },
 *       items: [ { departamento, regionUbigeo, volumenKg, volumenKgAnterior,
 *         precioProm, precioPromAnterior, variacionVolumenPct,
 *         variacionPrecioPct, registros, ultimoDia, especies } ],
 *       especiesSeleccionadas, catalogo: { periodos, especies }, total,
 *       generadoEn }
 *
 * `GET /api/v1/pesca/mayorista?modo=precios&especies=Pota,Bonito`
 *   El mismo agregado, acotado a una o varias especies (se aceptan
 *   `especies=A,B` o `especie=A&especie=B`). Si no se indica ninguna, los
 *   `items` vienen vacíos y el catálogo permite elegir; no se inventa un filtro.
 *
 * `origen.dia` es el último día con dato del mes (p. ej. `2026-12-24`) y
 * `origen.mes` el mes del reporte (`2026-12`). La variación se calcula contra
 * el mes calendario anterior; si no hay dato anterior queda `null`.
 *
 * Sólo lectura, con sesión obligatoria. Si la migración 111 no está aplicada,
 * la consulta falla con 503 («capa de datos no inicializada»).
 */
export async function GET(request: Request) {
  try {
    const session = requireSession(request);
    const params = queryParams(request);

    const modoCrudo = (params.get("modo") ?? "distribucion").trim().toLowerCase();
    if (modoCrudo !== "distribucion" && modoCrudo !== "precios") {
      throw new ApiError(
        422,
        `Modo no soportado: ${modoCrudo}. Usá modo=distribucion o modo=precios.`,
        "MODO_INVALIDO",
      );
    }
    const modo = modoCrudo as ModoPesca;

    const anioCrudo = params.get("anio");
    const mesCrudo = params.get("mes");
    let anio: number | undefined;
    let mes: number | undefined;
    if (anioCrudo !== null || mesCrudo !== null) {
      if (anioCrudo === null || mesCrudo === null) {
        throw new ApiError(
          400,
          "Para elegir un período hay que enviar anio y mes juntos.",
          "PERIODO_INCOMPLETO",
        );
      }
      anio = Number(anioCrudo);
      mes = Number(mesCrudo);
      if (
        !Number.isInteger(anio) ||
        !Number.isInteger(mes) ||
        anio < 2000 ||
        anio > 2100 ||
        mes < 1 ||
        mes > 12
      ) {
        throw new ApiError(
          422,
          "El período debe ser un año entre 2000 y 2100 y un mes entre 1 y 12.",
          "PERIODO_INVALIDO",
        );
      }
    }

    const especies = [
      ...params.getAll("especie"),
      ...params.getAll("especies").flatMap((valor) => valor.split(",")),
    ]
      .map((valor) => valor.trim())
      .filter((valor) => valor !== "");

    const resultado = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) =>
        obtenerDatosPesca(client, {
          modo,
          anio,
          mes,
          especies: [...new Set(especies)],
        }),
    );

    if (resultado === null) {
      throw new ApiError(
        404,
        "No hay datos de pesca mayorista para ese período.",
        "SIN_DATOS",
      );
    }

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
