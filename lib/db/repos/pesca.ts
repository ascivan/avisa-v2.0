import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import {
  ErrorConsultaPesca,
  ORDEN_TIPOS,
  fechaDeMes,
  mesDeFecha,
  normalizarClasificacionPesca,
  normalizarListaPesca,
  normalizarTextoPesca,
  normalizarTiposPesca,
  parsearConsultaPescaDashboard as parsearConsultaPescaDashboardPuro,
  type ConsultaPescaDashboard,
} from "../../pesca/dashboard.ts";

/**
 * Lectura de la capa de pesca mayorista para el panorama territorial.
 *
 * La tabla `pesca.mayorista_mensual` guarda el agregado por
 * `(departamento, especie, año, mes)` que produce `lib/pesca/sync.ts`. Aquí se
 * arma la respuesta que consume la SPA:
 *
 *   · `modo=distribucion`  volumen y precio medio por departamento, con la
 *                          variación frente al mes anterior.
 *   · `modo=precios`       lo mismo, pero acotado a una o varias especies.
 *
 * El período por defecto es el más reciente del reporte. La variación se
 * calcula contra el mes calendario anterior; si no hay dato anterior, queda
 * `null` (no se inventa un 0 %). El «origen» declara el último día con dato y
 * el mes, que es lo que la interfaz muestra como «datos al …».
 */

export type ModoPesca = "distribucion" | "precios";

export type PeriodoPesca = {
  anio: number;
  mes: number;
  ultimoDia: string | null;
  volumenKg: number;
};

export type EspeciePesca = {
  nombre: string;
  clasificacion: string | null;
  volumenKg: number;
  precioProm: number | null;
};

export type ItemPesca = {
  departamento: string;
  regionUbigeo: string | null;
  volumenKg: number;
  volumenKgAnterior: number | null;
  precioProm: number | null;
  precioPromAnterior: number | null;
  variacionVolumenPct: number | null;
  variacionPrecioPct: number | null;
  registros: number;
  ultimoDia: string | null;
  especies: number;
};

export type OrigenPesca = {
  dia: string | null;
  mes: string;
  actualizadoEn: string | null;
  ultimaSincronizacion: string | null;
};

export type RespuestaPesca = {
  modo: ModoPesca;
  periodo: {
    anio: number;
    mes: number;
    anterior: { anio: number; mes: number };
  } | null;
  origen: OrigenPesca | null;
  items: ItemPesca[];
  especiesSeleccionadas: string[];
  catalogo: {
    periodos: PeriodoPesca[];
    especies: EspeciePesca[];
  };
  total: number;
  generadoEn: string;
};

export type ConsultaPesca = {
  modo: ModoPesca;
  anio?: number;
  mes?: number;
  especies?: string[];
};

type FilaPeriodo = {
  anio: number;
  mes: number;
  ultimo_dia: string | null;
  volumen_kg: number;
};

type FilaEspecie = {
  especie: string;
  clasificacion: string | null;
  volumen_kg: number;
  precio_prom: number | null;
};

type FilaDepartamento = {
  departamento: string;
  region_ubigeo: string | null;
  volumen_kg: number;
  precio_prom: number | null;
  registros: number;
  ultimo_dia: string | null;
  especies: number;
};

function aNumero(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isFinite(valor)) return valor;
  if (typeof valor === "string" && valor.trim() !== "") {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  }
  return null;
}

function redondear(valor: number, decimales: number): number {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}

function variacionPct(actual: number | null, anterior: number | null): number | null {
  if (actual === null || anterior === null || anterior === 0) return null;
  return redondear(((actual - anterior) / anterior) * 100, 1);
}

export function periodoAnterior(anio: number, mes: number): { anio: number; mes: number } {
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
}

async function listarPeriodos(client: PoolClient): Promise<PeriodoPesca[]> {
  const resultado = await client.query<FilaPeriodo>(
    `select anio,
            mes,
            max(ultimo_dia)::text as ultimo_dia,
            sum(volumen_kg)::float8 as volumen_kg
       from pesca.mayorista_mensual
      group by anio, mes
      order by anio desc, mes desc`,
  );
  return resultado.rows.map((fila) => ({
    anio: Number(fila.anio),
    mes: Number(fila.mes),
    ultimoDia: fila.ultimo_dia,
    volumenKg: aNumero(fila.volumen_kg) ?? 0,
  }));
}

async function listarEspecies(
  client: PoolClient,
  anio: number,
  mes: number,
): Promise<EspeciePesca[]> {
  const resultado = await client.query<FilaEspecie>(
    `select especie,
            max(clasificacion) as clasificacion,
            sum(volumen_kg)::float8 as volumen_kg,
            coalesce(
              sum(precio_prom_ponderado * volumen_kg) / nullif(sum(volumen_kg), 0),
              avg(precio_prom_simple)
            )::float8 as precio_prom
       from pesca.mayorista_mensual
      where anio = $1 and mes = $2
      group by especie
      order by volumen_kg desc nulls last, especie asc`,
    [anio, mes],
  );
  return resultado.rows.map((fila) => ({
    nombre: fila.especie,
    clasificacion: fila.clasificacion,
    volumenKg: aNumero(fila.volumen_kg) ?? 0,
    precioProm: aNumero(fila.precio_prom),
  }));
}

async function listarPorDepartamento(
  client: PoolClient,
  anio: number,
  mes: number,
  especies: string[] | null,
): Promise<FilaDepartamento[]> {
  const filtro =
    especies && especies.length > 0
      ? especies.map((especie) => especie.toLowerCase())
      : null;
  const resultado = await client.query<FilaDepartamento>(
    `select departamento,
            max(region_ubigeo)::text as region_ubigeo,
            sum(volumen_kg)::float8 as volumen_kg,
            coalesce(
              sum(precio_prom_ponderado * volumen_kg) / nullif(sum(volumen_kg), 0),
              avg(precio_prom_simple)
            )::float8 as precio_prom,
            sum(registros)::int as registros,
            max(ultimo_dia)::text as ultimo_dia,
            count(distinct especie)::int as especies
       from pesca.mayorista_mensual
      where anio = $1
        and mes = $2
        and ($3::text[] is null or lower(especie) = any($3::text[]))
      group by departamento
      order by volumen_kg desc nulls last, departamento asc`,
    [anio, mes, filtro],
  );
  return resultado.rows;
}

async function leerOrigen(
  client: PoolClient,
  anio: number,
  mes: number,
): Promise<{ dia: string | null; actualizadoEn: string | null; ultimaSincronizacion: string | null }> {
  const [datos, sincronizacion] = await Promise.all([
    client.query<{ dia: string | null; actualizado_en: string | null }>(
      `select max(ultimo_dia)::text as dia,
              max(actualizado_en)::text as actualizado_en
         from pesca.mayorista_mensual
        where anio = $1 and mes = $2`,
      [anio, mes],
    ),
    client.query<{ ultima: string | null }>(
      `select max(ejecutado_en)::text as ultima
         from pesca.mayorista_sincronizacion
        where estado = 'ok'`,
    ),
  ]);
  return {
    dia: datos.rows[0]?.dia ?? null,
    actualizadoEn: datos.rows[0]?.actualizado_en ?? null,
    ultimaSincronizacion: sincronizacion.rows[0]?.ultima ?? null,
  };
}

function combinarDepartamentos(
  actuales: readonly FilaDepartamento[],
  anteriores: readonly FilaDepartamento[],
): ItemPesca[] {
  const porDepartamento = new Map<string, FilaDepartamento>();
  for (const fila of anteriores) porDepartamento.set(fila.departamento, fila);

  const items: ItemPesca[] = [];
  const vistos = new Set<string>();

  for (const actual of actuales) {
    vistos.add(actual.departamento);
    const anterior = porDepartamento.get(actual.departamento);
    const volumen = aNumero(actual.volumen_kg) ?? 0;
    const volumenAnterior = anterior ? (aNumero(anterior.volumen_kg) ?? 0) : null;
    const precio = aNumero(actual.precio_prom);
    const precioAnterior = anterior ? aNumero(anterior.precio_prom) : null;

    items.push({
      departamento: actual.departamento,
      regionUbigeo: actual.region_ubigeo,
      volumenKg: redondear(volumen, 3),
      volumenKgAnterior: volumenAnterior === null ? null : redondear(volumenAnterior, 3),
      precioProm: precio === null ? null : redondear(precio, 4),
      precioPromAnterior:
        precioAnterior === null ? null : redondear(precioAnterior, 4),
      variacionVolumenPct: variacionPct(volumen, volumenAnterior),
      variacionPrecioPct: variacionPct(precio, precioAnterior),
      registros: Number(actual.registros) || 0,
      ultimoDia: actual.ultimo_dia,
      especies: Number(actual.especies) || 0,
    });
  }

  // Departamentos que sólo aparecen en el mes anterior: caída a cero.
  for (const anterior of anteriores) {
    if (vistos.has(anterior.departamento)) continue;
    const volumenAnterior = aNumero(anterior.volumen_kg) ?? 0;
    const precioAnterior = aNumero(anterior.precio_prom);
    items.push({
      departamento: anterior.departamento,
      regionUbigeo: anterior.region_ubigeo,
      volumenKg: 0,
      volumenKgAnterior: redondear(volumenAnterior, 3),
      precioProm: null,
      precioPromAnterior:
        precioAnterior === null ? null : redondear(precioAnterior, 4),
      variacionVolumenPct: variacionPct(0, volumenAnterior),
      variacionPrecioPct: null,
      registros: 0,
      ultimoDia: null,
      especies: 0,
    });
  }

  items.sort(
    (a, b) =>
      b.volumenKg - a.volumenKg ||
      a.departamento.localeCompare(b.departamento, "es"),
  );
  return items;
}

export async function obtenerDatosPesca(
  client: PoolClient,
  consulta: ConsultaPesca,
): Promise<RespuestaPesca | null> {
  const periodos = await listarPeriodos(client);
  const generadoEn = new Date().toISOString();

  if (periodos.length === 0) {
    return {
      modo: consulta.modo,
      periodo: null,
      origen: null,
      items: [],
      especiesSeleccionadas: [],
      catalogo: { periodos: [], especies: [] },
      total: 0,
      generadoEn,
    };
  }

  let periodo = periodos[0];
  if (consulta.anio !== undefined && consulta.mes !== undefined) {
    const encontrado = periodos.find(
      (item) => item.anio === consulta.anio && item.mes === consulta.mes,
    );
    if (!encontrado) return null;
    periodo = encontrado;
  }

  const especiesCatalogo = await listarEspecies(client, periodo.anio, periodo.mes);
  const canonicaPorMinuscula = new Map(
    especiesCatalogo.map((especie) => [especie.nombre.toLowerCase(), especie.nombre]),
  );

  let especiesSeleccionadas: string[] = [];
  if (consulta.modo === "precios") {
    const pedidas = consulta.especies ?? [];
    const vistas = new Set<string>();
    for (const pedida of pedidas) {
      const canonica = canonicaPorMinuscula.get(pedida.trim().toLowerCase());
      if (canonica && !vistas.has(canonica)) {
        vistas.add(canonica);
        especiesSeleccionadas.push(canonica);
      }
    }
  }

  const filtroEspecies =
    consulta.modo === "precios"
      ? especiesSeleccionadas.length > 0
        ? especiesSeleccionadas
        : null
      : null;

  const anterior = periodoAnterior(periodo.anio, periodo.mes);

  const [actuales, previos, origen] = await Promise.all([
    consulta.modo === "precios" && especiesSeleccionadas.length === 0
      ? Promise.resolve<FilaDepartamento[]>([])
      : listarPorDepartamento(client, periodo.anio, periodo.mes, filtroEspecies),
    consulta.modo === "precios" && especiesSeleccionadas.length === 0
      ? Promise.resolve<FilaDepartamento[]>([])
      : listarPorDepartamento(client, anterior.anio, anterior.mes, filtroEspecies),
    leerOrigen(client, periodo.anio, periodo.mes),
  ]);

  const items = combinarDepartamentos(actuales, previos);

  return {
    modo: consulta.modo,
    periodo: {
      anio: periodo.anio,
      mes: periodo.mes,
      anterior,
    },
    origen: {
      dia: origen.dia ?? periodo.ultimoDia,
      mes: `${String(periodo.anio).padStart(4, "0")}-${String(periodo.mes).padStart(2, "0")}`,
      actualizadoEn: origen.actualizadoEn,
      ultimaSincronizacion: origen.ultimaSincronizacion,
    },
    items,
    especiesSeleccionadas,
    catalogo: {
      periodos,
      especies: especiesCatalogo,
    },
    total: items.length,
    generadoEn,
  };
}

// ─────────────────────────── dashboard analítico ───────────────────────────

/** Lee y valida la query de `GET /api/v1/pesca/dashboard`. */
export function parsearConsultaPescaDashboard(
  params: URLSearchParams,
): ConsultaPescaDashboard {
  try {
    return parsearConsultaPescaDashboardPuro(params);
  } catch (error) {
    if (error instanceof ErrorConsultaPesca) {
      throw new ApiError(error.status, error.message, error.code);
    }
    throw error;
  }
}

export type PrecioEspeciePesca = {
  especie: string;
  clasificacion: string | null;
  precioProm: number | null;
  precioMin: number | null;
  precioMax: number | null;
  volumenKg: number;
  ultimoDia: string | null;
};

export type RegionPillsPesca = {
  region: string;
  regionUbigeo: string | null;
  anio: number;
  mes: number;
  especies: PrecioEspeciePesca[];
};

export type ValorSeriePesca = {
  anio: number;
  mes: number;
  precioProm: number | null;
  precioMin: number | null;
  precioMax: number | null;
  volumenKg: number;
};

export type SerieRegionPesca = {
  region: string;
  regionUbigeo: string | null;
  valores: ValorSeriePesca[];
};

export type SerieEspeciePesca = {
  especie: string;
  clasificacion: string | null;
  nacional: ValorSeriePesca[];
  regiones: SerieRegionPesca[];
};

export type ItemMercadoPesca = {
  departamento: string;
  regionUbigeo: string | null;
  mercado: string;
  lugarProcedencia: string | null;
  especie: string;
  clasificacion: string | null;
  anio: number;
  mes: number;
  precioProm: number | null;
  precioMin: number | null;
  precioMax: number | null;
  volumenKg: number;
  registros: number;
  ultimoDia: string | null;
};

export type RespuestaPescaDashboard = {
  generadoEn: string;
  origen: OrigenPesca | null;
  periodo: { anio: number; mes: number } | null;
  corte: {
    datosDesde: string | null;
    datosHasta: string | null;
    ventanaDesde: string | null;
    ventanaHasta: string | null;
  };
  filtros: {
    desde: string | null;
    hasta: string | null;
    regiones: string[];
    tipos: string[];
    especies: string[];
  };
  catalogo: {
    especies: { nombre: string; clasificacion: string | null; volumenKg: number }[];
    tipos: string[];
    regiones: { nombre: string; ubigeo: string | null }[];
    mercados: string[];
  };
  pills: RegionPillsPesca[];
  historico: {
    meses: { anio: number; mes: number }[];
    especies: SerieEspeciePesca[];
    especiesSeleccionadas: string[];
    totalEspecies: number;
  };
  mercados: ItemMercadoPesca[];
  mercadoDisponible: boolean;
};

const FILTRO_BASE = `
  ($1::int is null or (anio * 100 + mes) >= $1)
  and ($2::int is null or (anio * 100 + mes) <= $2)
  and ($3::text[] is null
       or translate(lower(departamento), 'áéíóúüñ', 'aeiouun') = any($3::text[]))
  and ($4::text[] is null
       or translate(lower(coalesce(clasificacion, '')), 'áéíóúüñ', 'aeiouun') = any($4::text[]))
  and ($5::text[] is null
       or translate(lower(especie), 'áéíóúüñ', 'aeiouun') = any($5::text[]))
`;

type FilaCorte = {
  min_mes: number | null;
  max_mes: number | null;
  ultimo_dia: string | null;
};

type FilaPeriodoDashboard = {
  anio: number;
  mes: number;
  ultimo_dia: string | null;
};

type FilaEspecieCatalogo = {
  especie: string;
  clasificacion: string | null;
  volumen_kg: number | null;
};

type FilaRegionCatalogo = {
  departamento: string;
  region_ubigeo: string | null;
};

type FilaPill = {
  departamento: string;
  region_ubigeo: string | null;
  especie: string;
  clasificacion: string | null;
  precio_prom: number | null;
  precio_min: number | null;
  precio_max: number | null;
  volumen_kg: number | null;
  ultimo_dia: string | null;
};

type FilaSerie = {
  anio: number;
  mes: number;
  especie: string;
  departamento?: string;
  region_ubigeo?: string | null;
  clasificacion: string | null;
  precio_prom: number | null;
  precio_min: number | null;
  precio_max: number | null;
  volumen_kg: number | null;
};

type FilaMercado = {
  departamento: string;
  region_ubigeo: string | null;
  mercado: string;
  lugar_procedencia: string | null;
  especie: string;
  clasificacion: string | null;
  anio: number;
  mes: number;
  precio_prom: number | null;
  precio_min: number | null;
  precio_max: number | null;
  volumen_kg: number | null;
  registros: number | null;
  ultimo_dia: string | null;
};

function redondearPrecio(valor: number | null): number | null {
  return valor === null ? null : redondear(valor, 4);
}

function aValorSerie(fila: FilaSerie): ValorSeriePesca {
  return {
    anio: Number(fila.anio),
    mes: Number(fila.mes),
    precioProm: redondearPrecio(aNumero(fila.precio_prom)),
    precioMin: redondearPrecio(aNumero(fila.precio_min)),
    precioMax: redondearPrecio(aNumero(fila.precio_max)),
    volumenKg: redondear(aNumero(fila.volumen_kg) ?? 0, 3),
  };
}



function respuestaVacia(
  consulta: ConsultaPescaDashboard,
  mercadoDisponible: boolean,
): RespuestaPescaDashboard {
  return {
    generadoEn: new Date().toISOString(),
    origen: null,
    periodo: null,
    corte: {
      datosDesde: null,
      datosHasta: null,
      ventanaDesde: consulta.desde ?? null,
      ventanaHasta: consulta.hasta ?? null,
    },
    filtros: {
      desde: consulta.desde ?? null,
      hasta: consulta.hasta ?? null,
      regiones: consulta.regiones ?? [],
      tipos: consulta.tipos ?? [],
      especies: consulta.especies ?? [],
    },
    catalogo: { especies: [], tipos: [], regiones: [], mercados: [] },
    pills: [],
    historico: {
      meses: [],
      especies: [],
      especiesSeleccionadas: [],
      totalEspecies: 0,
    },
    mercados: [],
    mercadoDisponible,
  };
}

/**
 * Datos del dashboard analítico de pesca mayorista.
 *
 * Devuelve, en una sola lectura:
 *   · `pills`      precios del último mes de la ventana por región y especie;
 *   · `historico`  serie mensual por especie (nacional + regiones);
 *   · `mercados`   precios del último mes por mercado (tabla 112).
 *
 * La ventana se aplica por mes calendario: un mes entra si su clave
 * `anio * 100 + mes` cae entre `desde` y `hasta`. Las regiones se comparan sin
 * tildes ni mayúsculas contra `departamento`. Si la tabla de mercados (112) no
 * existe, el resto de la respuesta sigue disponible y `mercadoDisponible` queda
 * en `false`.
 */
export async function obtenerDashboardPesca(
  client: PoolClient,
  consulta: ConsultaPescaDashboard,
): Promise<RespuestaPescaDashboard> {
  const desdeMes = consulta.desde ? mesDeFecha(consulta.desde) : null;
  const hastaMes = consulta.hasta ? mesDeFecha(consulta.hasta) : null;
  const regiones = normalizarListaPesca(consulta.regiones);
  const tipos = normalizarTiposPesca(consulta.tipos);

  const mercadoResult = await client.query<{ existe: boolean }>(
    "select to_regclass('pesca.mayorista_mercado_mensual') is not null as existe",
  );
  const mercadoDisponible = mercadoResult.rows[0]?.existe === true;

  const corteResult = await client.query<FilaCorte>(
    `select min(anio * 100 + mes)::int as min_mes,
            max(anio * 100 + mes)::int as max_mes,
            max(ultimo_dia)::text as ultimo_dia
       from pesca.mayorista_mensual
      where ${FILTRO_BASE}`,
    [desdeMes, hastaMes, regiones, null, null],
  );
  const corte = corteResult.rows[0];
  const minMes = corte?.min_mes ?? null;
  const maxMes = corte?.max_mes ?? null;
  const datosDesde =
    minMes === null ? null : fechaDeMes(Math.floor(minMes / 100), minMes % 100);
  const datosHasta =
    corte?.ultimo_dia ??
    (maxMes === null ? null : fechaDeMes(Math.floor(maxMes / 100), maxMes % 100, true));

  const periodoResult = await client.query<FilaPeriodoDashboard>(
    `select anio, mes, max(ultimo_dia)::text as ultimo_dia
       from pesca.mayorista_mensual
      where ${FILTRO_BASE}
      group by anio, mes
      order by anio desc, mes desc
      limit 1`,
    [desdeMes, hastaMes, regiones, null, null],
  );
  const periodo = periodoResult.rows[0];

  if (!periodo) {
    const vacia = respuestaVacia(consulta, mercadoDisponible);
    vacia.corte = {
      datosDesde,
      datosHasta,
      ventanaDesde: consulta.desde ?? datosDesde,
      ventanaHasta: consulta.hasta ?? datosHasta,
    };
    return vacia;
  }

  const anioPeriodo = Number(periodo.anio);
  const mesPeriodo = Number(periodo.mes);
  const origen = await leerOrigen(client, anioPeriodo, mesPeriodo);

  const [tiposResult, especiesCatalogoResult, regionesCatalogoResult, pillsResult] =
    await Promise.all([
      client.query<{ clasificacion: string | null }>(
        `select distinct clasificacion
           from pesca.mayorista_mensual
          where ${FILTRO_BASE}`,
        [desdeMes, hastaMes, regiones, null, null],
      ),
      client.query<FilaEspecieCatalogo>(
        `select especie,
                max(clasificacion) as clasificacion,
                sum(volumen_kg)::float8 as volumen_kg
           from pesca.mayorista_mensual
          where ${FILTRO_BASE}
          group by especie
          order by volumen_kg desc nulls last, especie asc`,
        [desdeMes, hastaMes, regiones, tipos, null],
      ),
      client.query<FilaRegionCatalogo>(
        `select departamento,
                max(region_ubigeo)::text as region_ubigeo
           from pesca.mayorista_mensual
          where ${FILTRO_BASE}
          group by departamento
          order by departamento asc`,
        [desdeMes, hastaMes, regiones, null, null],
      ),
      client.query<FilaPill>(
        `select departamento,
                max(region_ubigeo)::text as region_ubigeo,
                especie,
                max(clasificacion) as clasificacion,
                coalesce(
                  sum(precio_prom_ponderado * volumen_kg) / nullif(sum(volumen_kg), 0),
                  avg(precio_prom_simple)
                )::float8 as precio_prom,
                min(precio_min)::float8 as precio_min,
                max(precio_max)::float8 as precio_max,
                sum(volumen_kg)::float8 as volumen_kg,
                max(ultimo_dia)::text as ultimo_dia
           from pesca.mayorista_mensual
          where anio = $1 and mes = $2
            and ($3::text[] is null
                 or translate(lower(departamento), 'áéíóúüñ', 'aeiouun') = any($3::text[]))
          group by departamento, especie
          order by departamento asc, volumen_kg desc nulls last, especie asc`,
        [anioPeriodo, mesPeriodo, regiones],
      ),
    ]);

  const tiposPresentes = new Set<string>();
  for (const fila of tiposResult.rows) {
    const normalizado = normalizarClasificacionPesca(fila.clasificacion);
    if (normalizado) tiposPresentes.add(normalizado);
  }
  const tiposCatalogo = ORDEN_TIPOS.filter((tipo) => tiposPresentes.has(tipo));

  const catalogoEspecies = especiesCatalogoResult.rows.map((fila) => ({
    nombre: fila.especie,
    clasificacion:
      normalizarClasificacionPesca(fila.clasificacion) ?? fila.clasificacion,
    volumenKg: redondear(aNumero(fila.volumen_kg) ?? 0, 3),
  }));

  const catalogoRegiones = regionesCatalogoResult.rows.map((fila) => ({
    nombre: fila.departamento,
    ubigeo: fila.region_ubigeo,
  }));

  const pillsPorRegion = new Map<string, RegionPillsPesca>();
  for (const fila of pillsResult.rows) {
    let region = pillsPorRegion.get(fila.departamento);
    if (!region) {
      region = {
        region: fila.departamento,
        regionUbigeo: fila.region_ubigeo,
        anio: anioPeriodo,
        mes: mesPeriodo,
        especies: [],
      };
      pillsPorRegion.set(fila.departamento, region);
    }
    region.especies.push({
      especie: fila.especie,
      clasificacion:
        normalizarClasificacionPesca(fila.clasificacion) ?? fila.clasificacion,
      precioProm: redondearPrecio(aNumero(fila.precio_prom)),
      precioMin: redondearPrecio(aNumero(fila.precio_min)),
      precioMax: redondearPrecio(aNumero(fila.precio_max)),
      volumenKg: redondear(aNumero(fila.volumen_kg) ?? 0, 3),
      ultimoDia: fila.ultimo_dia,
    });
  }
  const pills = [...pillsPorRegion.values()].sort((a, b) =>
    a.region.localeCompare(b.region, "es"),
  );

  const especiesPedidas = consulta.especies ?? [];
  const catalogoPorNormalizado = new Map(
    catalogoEspecies.map((especie) => [normalizarTextoPesca(especie.nombre), especie]),
  );
  let especiesSeleccionadas: string[];
  if (especiesPedidas.length > 0) {
    const vistas = new Set<string>();
    especiesSeleccionadas = [];
    for (const pedida of especiesPedidas) {
      const encontrada = catalogoPorNormalizado.get(normalizarTextoPesca(pedida));
      if (encontrada && !vistas.has(encontrada.nombre)) {
        vistas.add(encontrada.nombre);
        especiesSeleccionadas.push(encontrada.nombre);
      }
    }
  } else {
    // En ventanas cortas (por defecto, tres meses) se devuelven todas las
    // especies del catálogo; en ventanas largas se acota a las de mayor volumen
    // para no multiplicar la respuesta. La UI declara el recorte.
    const inicio = desdeMes ?? minMes;
    const fin = hastaMes ?? maxMes;
    const mesesVentana =
      inicio === null || fin === null
        ? 0
        : (Math.floor(fin / 100) - Math.floor(inicio / 100)) * 12 +
          ((fin % 100) - (inicio % 100)) +
          1;
    const limite =
      consulta.limiteEspecies ??
      (mesesVentana > 0 && mesesVentana <= 6 ? catalogoEspecies.length : 60);
    especiesSeleccionadas = catalogoEspecies
      .slice(0, limite)
      .map((especie) => especie.nombre);
  }

  const especiesNorm = normalizarListaPesca(especiesSeleccionadas);

  const [nacionalResult, regionalResult, mercadosCatalogoResult] = await Promise.all([
    especiesNorm
      ? client.query<FilaSerie>(
          `select anio,
                  mes,
                  especie,
                  max(clasificacion) as clasificacion,
                  coalesce(
                    sum(precio_prom_ponderado * volumen_kg) / nullif(sum(volumen_kg), 0),
                    avg(precio_prom_simple)
                  )::float8 as precio_prom,
                  min(precio_min)::float8 as precio_min,
                  max(precio_max)::float8 as precio_max,
                  sum(volumen_kg)::float8 as volumen_kg
             from pesca.mayorista_mensual
            where ${FILTRO_BASE}
            group by anio, mes, especie
            order by especie asc, anio asc, mes asc`,
          [desdeMes, hastaMes, regiones, tipos, especiesNorm],
        )
      : Promise.resolve({ rows: [] as FilaSerie[] }),
    especiesNorm
      ? client.query<FilaSerie>(
          `select anio,
                  mes,
                  especie,
                  departamento,
                  max(region_ubigeo)::text as region_ubigeo,
                  max(clasificacion) as clasificacion,
                  coalesce(
                    sum(precio_prom_ponderado * volumen_kg) / nullif(sum(volumen_kg), 0),
                    avg(precio_prom_simple)
                  )::float8 as precio_prom,
                  min(precio_min)::float8 as precio_min,
                  max(precio_max)::float8 as precio_max,
                  sum(volumen_kg)::float8 as volumen_kg
             from pesca.mayorista_mensual
            where ${FILTRO_BASE}
            group by anio, mes, especie, departamento
            order by especie asc, departamento asc, anio asc, mes asc`,
          [desdeMes, hastaMes, regiones, tipos, especiesNorm],
        )
      : Promise.resolve({ rows: [] as FilaSerie[] }),
    mercadoDisponible
      ? client.query<{ mercado: string }>(
          `select distinct mercado
             from pesca.mayorista_mercado_mensual
            where ${FILTRO_BASE}
            order by mercado asc`,
          [desdeMes, hastaMes, regiones, tipos, especiesNorm],
        )
      : Promise.resolve({ rows: [] as { mercado: string }[] }),
  ]);

  const mesesMap = new Map<number, { anio: number; mes: number }>();
  const nacionalPorEspecie = new Map<string, ValorSeriePesca[]>();
  for (const fila of nacionalResult.rows) {
    const claveMes = Number(fila.anio) * 100 + Number(fila.mes);
    mesesMap.set(claveMes, { anio: Number(fila.anio), mes: Number(fila.mes) });
    const lista = nacionalPorEspecie.get(fila.especie) ?? [];
    lista.push(aValorSerie(fila));
    nacionalPorEspecie.set(fila.especie, lista);
  }
  const meses = [...mesesMap.values()].sort(
    (a, b) => a.anio - b.anio || a.mes - b.mes,
  );

  const regionalPorEspecie = new Map<
    string,
    Map<string, { regionUbigeo: string | null; valores: ValorSeriePesca[] }>
  >();
  for (const fila of regionalResult.rows) {
    const departamento = fila.departamento ?? "";
    if (!departamento) continue;
    let porRegion = regionalPorEspecie.get(fila.especie);
    if (!porRegion) {
      porRegion = new Map();
      regionalPorEspecie.set(fila.especie, porRegion);
    }
    let region = porRegion.get(departamento);
    if (!region) {
      region = { regionUbigeo: fila.region_ubigeo ?? null, valores: [] };
      porRegion.set(departamento, region);
    }
    region.valores.push(aValorSerie(fila));
  }

  const ordenEspecie = new Map(
    especiesSeleccionadas.map((nombre, indice) => [nombre, indice]),
  );
  const especiesHistorico: SerieEspeciePesca[] = especiesSeleccionadas
    .map((nombre) => {
      const nacional = nacionalPorEspecie.get(nombre) ?? [];
      const porRegion = regionalPorEspecie.get(nombre);
      const regionesSerie: SerieRegionPesca[] = porRegion
        ? [...porRegion.entries()]
            .map(([region, datos]) => ({
              region,
              regionUbigeo: datos.regionUbigeo,
              valores: datos.valores,
            }))
            .sort((a, b) => a.region.localeCompare(b.region, "es"))
        : [];
      const clasificacion =
        catalogoPorNormalizado.get(normalizarTextoPesca(nombre))?.clasificacion ??
        null;
      return {
        especie: nombre,
        clasificacion,
        nacional,
        regiones: regionesSerie,
      };
    })
    .filter((serie) => serie.nacional.length > 0 || serie.regiones.length > 0)
    .sort(
      (a, b) =>
        (ordenEspecie.get(a.especie) ?? 0) - (ordenEspecie.get(b.especie) ?? 0),
    );

  let mercados: ItemMercadoPesca[] = [];
  if (mercadoDisponible && especiesNorm) {
    const mercadosResult = await client.query<FilaMercado>(
      `select departamento,
              max(region_ubigeo)::text as region_ubigeo,
              mercado,
              max(lugar_procedencia) as lugar_procedencia,
              especie,
              max(clasificacion) as clasificacion,
              anio,
              mes,
              coalesce(
                sum(precio_prom_ponderado * volumen_kg) / nullif(sum(volumen_kg), 0),
                avg(precio_prom_simple)
              )::float8 as precio_prom,
              min(precio_min)::float8 as precio_min,
              max(precio_max)::float8 as precio_max,
              sum(volumen_kg)::float8 as volumen_kg,
              sum(registros)::int as registros,
              max(ultimo_dia)::text as ultimo_dia
         from pesca.mayorista_mercado_mensual
        where anio = $1 and mes = $2
          and ($3::text[] is null
               or translate(lower(departamento), 'áéíóúüñ', 'aeiouun') = any($3::text[]))
          and ($4::text[] is null
               or translate(lower(coalesce(clasificacion, '')), 'áéíóúüñ', 'aeiouun') = any($4::text[]))
          and ($5::text[] is null
               or translate(lower(especie), 'áéíóúüñ', 'aeiouun') = any($5::text[]))
        group by departamento, mercado, especie, anio, mes
        order by departamento asc, mercado asc, especie asc`,
      [anioPeriodo, mesPeriodo, regiones, tipos, especiesNorm],
    );
    mercados = mercadosResult.rows.map((fila) => ({
      departamento: fila.departamento,
      regionUbigeo: fila.region_ubigeo,
      mercado: fila.mercado,
      lugarProcedencia: fila.lugar_procedencia,
      especie: fila.especie,
      clasificacion:
        normalizarClasificacionPesca(fila.clasificacion) ?? fila.clasificacion,
      anio: Number(fila.anio),
      mes: Number(fila.mes),
      precioProm: redondearPrecio(aNumero(fila.precio_prom)),
      precioMin: redondearPrecio(aNumero(fila.precio_min)),
      precioMax: redondearPrecio(aNumero(fila.precio_max)),
      volumenKg: redondear(aNumero(fila.volumen_kg) ?? 0, 3),
      registros: Number(fila.registros) || 0,
      ultimoDia: fila.ultimo_dia,
    }));
  }

  return {
    generadoEn: new Date().toISOString(),
    origen: {
      dia: origen.dia ?? periodo.ultimo_dia,
      mes: `${String(anioPeriodo).padStart(4, "0")}-${String(mesPeriodo).padStart(2, "0")}`,
      actualizadoEn: origen.actualizadoEn,
      ultimaSincronizacion: origen.ultimaSincronizacion,
    },
    periodo: { anio: anioPeriodo, mes: mesPeriodo },
    corte: {
      datosDesde,
      datosHasta,
      ventanaDesde: consulta.desde ?? datosDesde,
      ventanaHasta: consulta.hasta ?? datosHasta,
    },
    filtros: {
      desde: consulta.desde ?? null,
      hasta: consulta.hasta ?? null,
      regiones: consulta.regiones ?? [],
      tipos: consulta.tipos ?? [],
      especies: consulta.especies ?? [],
    },
    catalogo: {
      especies: catalogoEspecies,
      tipos: tiposCatalogo,
      regiones: catalogoRegiones,
      mercados: mercadosCatalogoResult.rows.map((fila) => fila.mercado),
    },
    pills,
    historico: {
      meses,
      especies: especiesHistorico,
      especiesSeleccionadas,
      totalEspecies: catalogoEspecies.length,
    },
    mercados,
    mercadoDisponible,
  };
}
