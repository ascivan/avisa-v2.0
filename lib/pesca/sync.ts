import { unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client, type PoolClient } from "pg";

import {
  AcumuladorMayorista,
  REGIONES_PESCA_FALLBACK,
  normalizarNombre,
  ubigeoDeDepartamento,
  type AgregadoMercadoMensual,
  type AgregadoMensual,
  type MapaRegiones,
} from "./agregados.ts";
import { descargarPescaMayorista, URL_PESCA_MAYORISTA } from "./descarga.ts";
import { leerPescaMayoristaXlsx } from "./xlsx.ts";

/**
 * Sincronización del reporte de pesca mayorista.
 *
 * 1. Descarga el `.xlsx` de Google Drive (o usa un archivo local).
 * 2. Lo recorre en streaming y agrega por `(departamento, especie, año, mes)` y
 *    por `(departamento, mercado, especie, año, mes)`.
 * 3. Resuelve el ubigeo INE de cada departamento contra `territorio.region`.
 * 4. Reemplaza en una transacción los meses presentes en el reporte.
 * 5. Anota la corrida en `pesca.mayorista_sincronizacion`.
 *
 * La operación es idempotente: el reporte es una foto completa de la serie y
 * cada corrida reemplaza los meses que trae. Si la descarga o el parseo fallan
 * no se toca la base.
 */

export type OpcionesSync = {
  /** Archivo local en vez de descargar de Google Drive. */
  archivo?: string;
  /** DSN explícito; si falta se usa `NEON_OWNER_URL`, `DATABASE_URL` o el pool de la app. */
  dsn?: string;
  /** Cliente ya conectado (la ruta de la API lo toma del pool). */
  cliente?: Client | PoolClient;
  /** Sólo lee y agrega: no escribe en la base. */
  dryRun?: boolean;
  log?: (mensaje: string) => void;
  /** Inyectable para pruebas. */
  ahora?: Date;
};

export type ResumenSync = {
  ok: boolean;
  dryRun: boolean;
  origen: "descarga" | "archivo";
  archivoBytes: number;
  filasLeidas: number;
  filasDescartadas: number;
  filasAgregadas: number;
  filasAgregadasMercado: number;
  meses: number;
  mesMin: string | null;
  mesMax: string | null;
  origenDia: string | null;
  duracionMs: number;
};

type ClienteSql = Client | PoolClient;

const LOTE_INSERT = 500;

const COLUMNAS_INSERT = [
  "departamento",
  "codigo_departamento",
  "region_ubigeo",
  "especie",
  "clasificacion",
  "ambito",
  "anio",
  "mes",
  "volumen_kg",
  "precio_prom_ponderado",
  "precio_prom_simple",
  "precio_min",
  "precio_max",
  "registros",
  "dias_con_dato",
  "ultimo_dia",
] as const;

const COLUMNAS_INSERT_MERCADO = [
  "departamento",
  "codigo_departamento",
  "region_ubigeo",
  "mercado",
  "lugar_procedencia",
  "especie",
  "clasificacion",
  "ambito",
  "anio",
  "mes",
  "volumen_kg",
  "precio_prom_ponderado",
  "precio_prom_simple",
  "precio_min",
  "precio_max",
  "registros",
  "dias_con_dato",
  "ultimo_dia",
] as const;

function resolverDsn(explicito?: string): string | null {
  return (
    explicito ??
    process.env.NEON_OWNER_URL ??
    process.env.DATABASE_URL ??
    process.env.APP_DATABASE_URL ??
    null
  );
}

async function mapaRegionesDeBase(cliente: ClienteSql): Promise<MapaRegiones> {
  try {
    const resultado = await cliente.query<{ ubigeo: string; nombre: string }>(
      "select ubigeo::text as ubigeo, nombre from territorio.region order by ubigeo",
    );
    const mapa = new Map<string, string>();
    for (const fila of resultado.rows) {
      mapa.set(normalizarNombre(fila.nombre), fila.ubigeo);
    }
    return mapa.size > 0 ? mapa : REGIONES_PESCA_FALLBACK;
  } catch {
    return REGIONES_PESCA_FALLBACK;
  }
}

function aplicarRegiones<
  T extends { departamento: string; regionUbigeo: string | null },
>(agregados: T[], mapa: MapaRegiones): void {
  for (const agregado of agregados) {
    agregado.regionUbigeo = ubigeoDeDepartamento(agregado.departamento, mapa);
  }
}

async function insertarAgregados(
  cliente: ClienteSql,
  agregados: readonly AgregadoMensual[],
): Promise<void> {
  for (let inicio = 0; inicio < agregados.length; inicio += LOTE_INSERT) {
    const lote = agregados.slice(inicio, inicio + LOTE_INSERT);
    const valores: unknown[] = [];
    const filas: string[] = [];

    for (const item of lote) {
      const base = valores.length;
      const marcadores = COLUMNAS_INSERT.map((_, indice) => `$${base + indice + 1}`);
      filas.push(`(${marcadores.join(", ")})`);
      valores.push(
        item.departamento,
        item.codigoDepartamento,
        item.regionUbigeo,
        item.especie,
        item.clasificacion,
        item.ambito,
        item.anio,
        item.mes,
        item.volumenKg,
        item.precioPromPonderado,
        item.precioPromSimple,
        item.precioMin,
        item.precioMax,
        item.registros,
        item.diasConDato,
        item.ultimoDia,
      );
    }

    await cliente.query(
      `insert into pesca.mayorista_mensual (${COLUMNAS_INSERT.join(", ")})
       values ${filas.join(", ")}`,
      valores,
    );
  }
}

async function insertarAgregadosMercado(
  cliente: ClienteSql,
  agregados: readonly AgregadoMercadoMensual[],
): Promise<void> {
  for (let inicio = 0; inicio < agregados.length; inicio += LOTE_INSERT) {
    const lote = agregados.slice(inicio, inicio + LOTE_INSERT);
    const valores: unknown[] = [];
    const filas: string[] = [];

    for (const item of lote) {
      const base = valores.length;
      const marcadores = COLUMNAS_INSERT_MERCADO.map(
        (_, indice) => `$${base + indice + 1}`,
      );
      filas.push(`(${marcadores.join(", ")})`);
      valores.push(
        item.departamento,
        item.codigoDepartamento,
        item.regionUbigeo,
        item.mercado,
        item.lugarProcedencia,
        item.especie,
        item.clasificacion,
        item.ambito,
        item.anio,
        item.mes,
        item.volumenKg,
        item.precioPromPonderado,
        item.precioPromSimple,
        item.precioMin,
        item.precioMax,
        item.registros,
        item.diasConDato,
        item.ultimoDia,
      );
    }

    await cliente.query(
      `insert into pesca.mayorista_mercado_mensual (${COLUMNAS_INSERT_MERCADO.join(", ")})
       values ${filas.join(", ")}`,
      valores,
    );
  }
}

async function registrarSincronizacion(
  cliente: ClienteSql,
  datos: {
    origenUrl: string | null;
    archivoBytes: number;
    filasLeidas: number;
    filasDescartadas: number;
    filasAgregadas: number;
    meses: number;
    mesMin: string | null;
    mesMax: string | null;
    origenDia: string | null;
    duracionMs: number;
    estado: "ok" | "error";
    error: string | null;
  },
): Promise<void> {
  await cliente.query(
    `insert into pesca.mayorista_sincronizacion
       (origen_url, archivo_bytes, filas_leidas, filas_descartadas,
        filas_agregadas, meses, mes_min, mes_max, origen_dia, duracion_ms,
        estado, error)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      datos.origenUrl,
      datos.archivoBytes,
      datos.filasLeidas,
      datos.filasDescartadas,
      datos.filasAgregadas,
      datos.meses,
      datos.mesMin,
      datos.mesMax,
      datos.origenDia,
      datos.duracionMs,
      datos.estado,
      datos.error,
    ],
  );
}

export async function sincronizarPescaMayorista(
  opciones: OpcionesSync = {},
): Promise<ResumenSync> {
  const inicio = Date.now();
  const log = opciones.log ?? (() => {});
  const dryRun = opciones.dryRun === true;

  let rutaArchivo = opciones.archivo ?? null;
  let archivoTemporal: string | null = null;
  let archivoBytes = 0;
  let origen: "descarga" | "archivo" = "archivo";

  let cliente: ClienteSql | null = opciones.cliente ?? null;
  let clientePropio = false;

  try {
    if (!rutaArchivo) {
      origen = "descarga";
      archivoTemporal = path.join(
        tmpdir(),
        `pesca_mayorista_${Date.now()}.xlsx`,
      );
      log("Descargando el reporte de pesca mayorista desde Google Drive…");
      const descarga = await descargarPescaMayorista(archivoTemporal);
      archivoBytes = descarga.bytes;
      rutaArchivo = archivoTemporal;
      log(`Descarga completa: ${archivoBytes} bytes.`);
    } else {
      origen = "archivo";
      const { stat } = await import("node:fs/promises");
      archivoBytes = (await stat(rutaArchivo)).size;
      log(`Usando archivo local: ${rutaArchivo} (${archivoBytes} bytes).`);
    }

    const acumulador = new AcumuladorMayorista();
    log("Leyendo la hoja de mayoristas en streaming…");
    const lectura = await leerPescaMayoristaXlsx(rutaArchivo, {
      onFila: (fila) => {
        acumulador.agregar(fila);
      },
    });
    const agregados = acumulador.resultado();
    const agregadosMercado = acumulador.resultadoMercado();
    const resumen = acumulador.resumen();
    log(
      `Leídas ${lectura.filas} filas; ${resumen.filasAceptadas} aceptadas, ` +
        `${resumen.filasDescartadas} descartadas; ${agregados.length} grupos y ` +
        `${agregadosMercado.length} grupos por mercado en ${resumen.meses} meses.`,
    );

    if (dryRun) {
      const mapa = cliente
        ? await mapaRegionesDeBase(cliente)
        : REGIONES_PESCA_FALLBACK;
      aplicarRegiones(agregados, mapa);
      aplicarRegiones(agregadosMercado, mapa);
      return {
        ok: true,
        dryRun: true,
        origen,
        archivoBytes,
        filasLeidas: lectura.filas,
        filasDescartadas: resumen.filasDescartadas,
        filasAgregadas: agregados.length,
        filasAgregadasMercado: agregadosMercado.length,
        meses: resumen.meses,
        mesMin: resumen.mesMin,
        mesMax: resumen.mesMax,
        origenDia: resumen.origenDia,
        duracionMs: Date.now() - inicio,
      };
    }

    if (!cliente) {
      const dsn = resolverDsn(opciones.dsn);
      if (dsn) {
        const nuevo = new Client({ connectionString: dsn });
        await nuevo.connect();
        cliente = nuevo;
      } else {
        // Import perezoso: el script de línea de comandos usa un DSN directo y
        // no necesita cargar el pool de Next (que importa módulos sin extensión).
        const { getPool } = await import("../db/pool.ts");
        cliente = await getPool().connect();
      }
      clientePropio = true;
    }

    const tablas = await cliente.query<{
      mensual: string | null;
      mercado: string | null;
    }>(
      `select to_regclass('pesca.mayorista_mensual')::text as mensual,
              to_regclass('pesca.mayorista_mercado_mensual')::text as mercado`,
    );
    if (!tablas.rows[0]?.mensual) {
      throw new Error(
        "La tabla pesca.mayorista_mensual no existe: aplicá migration/111_pesca_mayorista.sql antes de sincronizar.",
      );
    }
    if (!tablas.rows[0]?.mercado) {
      throw new Error(
        "La tabla pesca.mayorista_mercado_mensual no existe: aplicá migration/112_pesca_mayorista_mercado.sql antes de sincronizar.",
      );
    }

    const mapa = await mapaRegionesDeBase(cliente);
    aplicarRegiones(agregados, mapa);
    aplicarRegiones(agregadosMercado, mapa);

    await cliente.query("begin");
    try {
      const meses = [
        ...new Set(agregados.map((item) => item.anio * 100 + item.mes)),
      ];
      if (meses.length > 0) {
        await cliente.query(
          "delete from pesca.mayorista_mensual where (anio * 100 + mes) = any($1::int[])",
          [meses],
        );
        await cliente.query(
          "delete from pesca.mayorista_mercado_mensual where (anio * 100 + mes) = any($1::int[])",
          [meses],
        );
      }
      await insertarAgregados(cliente, agregados);
      await insertarAgregadosMercado(cliente, agregadosMercado);
      await registrarSincronizacion(cliente, {
        origenUrl: origen === "descarga" ? URL_PESCA_MAYORISTA : null,
        archivoBytes,
        filasLeidas: lectura.filas,
        filasDescartadas: resumen.filasDescartadas,
        filasAgregadas: agregados.length,
        meses: resumen.meses,
        mesMin: resumen.mesMin,
        mesMax: resumen.mesMax,
        origenDia: resumen.origenDia,
        duracionMs: Date.now() - inicio,
        estado: "ok",
        error: null,
      });
      await cliente.query("commit");
    } catch (error) {
      try {
        await cliente.query("rollback");
      } catch {
        // La conexión pudo quedar inservible.
      }
      throw error;
    }

    log(
      `Sincronización completa: ${agregados.length} grupos y ` +
        `${agregadosMercado.length} grupos por mercado, ` +
        `${resumen.meses} meses (${resumen.mesMin} … ${resumen.mesMax}), ` +
        `datos al ${resumen.origenDia}.`,
    );

    return {
      ok: true,
      dryRun: false,
      origen,
      archivoBytes,
      filasLeidas: lectura.filas,
      filasDescartadas: resumen.filasDescartadas,
      filasAgregadas: agregados.length,
      filasAgregadasMercado: agregadosMercado.length,
      meses: resumen.meses,
      mesMin: resumen.mesMin,
      mesMax: resumen.mesMax,
      origenDia: resumen.origenDia,
      duracionMs: Date.now() - inicio,
    };
  } catch (error) {
    if (cliente && !dryRun) {
      try {
        await registrarSincronizacion(cliente, {
          origenUrl: origen === "descarga" ? URL_PESCA_MAYORISTA : null,
          archivoBytes,
          filasLeidas: 0,
          filasDescartadas: 0,
          filasAgregadas: 0,
          meses: 0,
          mesMin: null,
          mesMax: null,
          origenDia: null,
          duracionMs: Date.now() - inicio,
          estado: "error",
          error: error instanceof Error ? error.message : String(error),
        });
      } catch {
        // El registro del error es best-effort.
      }
    }
    throw error;
  } finally {
    if (clientePropio && cliente) {
      if ("release" in cliente && typeof cliente.release === "function") {
        cliente.release();
      } else if ("end" in cliente && typeof cliente.end === "function") {
        await cliente.end();
      }
    }
    if (archivoTemporal) {
      await unlink(archivoTemporal).catch(() => {});
    }
  }
}
