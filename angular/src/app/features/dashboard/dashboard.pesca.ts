import { esRegistro, leer, numero, texto, type Registro } from '../../dominio/mapeo';
import { especiesEstrategicasDeRegion } from '../../core/pesca/regiones-estrategicas';
import { construirGrafico, type Grafico, type SerieGrafico } from './dashboard.mapeo';

/**
 * Contrato local del bloque de pesca mayorista del dashboard analítico.
 *
 * La API `GET /api/v1/pesca/dashboard` entrega tres vistas en una sola lectura:
 * precios del último mes por región (`pills`), serie mensual por especie
 * (`historico`) y precios por mercado (`mercados`). Aquí se normaliza de forma
 * defensiva y se arman las estructuras que consume la plantilla: las píldoras
 * de especies estratégicas y un gráfico de líneas por especie.
 */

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
  especies: readonly PrecioEspeciePesca[];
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
  valores: readonly ValorSeriePesca[];
};

export type SerieEspeciePesca = {
  especie: string;
  clasificacion: string | null;
  nacional: readonly ValorSeriePesca[];
  regiones: readonly SerieRegionPesca[];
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

export type PescaDashboard = {
  generadoEn: string;
  origen: {
    dia: string | null;
    mes: string;
    actualizadoEn: string | null;
    ultimaSincronizacion: string | null;
  } | null;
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
    regiones: readonly string[];
    tipos: readonly string[];
    especies: readonly string[];
  };
  catalogo: {
    especies: readonly { nombre: string; clasificacion: string | null; volumenKg: number }[];
    tipos: readonly string[];
    regiones: readonly { nombre: string; ubigeo: string | null }[];
    mercados: readonly string[];
  };
  pills: readonly RegionPillsPesca[];
  historico: {
    meses: readonly { anio: number; mes: number }[];
    especies: readonly SerieEspeciePesca[];
    especiesSeleccionadas: readonly string[];
    totalEspecies: number;
  };
  mercados: readonly ItemMercadoPesca[];
  mercadoDisponible: boolean;
};

export const PESCA_DASHBOARD_VACIA: PescaDashboard = {
  generadoEn: '',
  origen: null,
  periodo: null,
  corte: {
    datosDesde: null,
    datosHasta: null,
    ventanaDesde: null,
    ventanaHasta: null,
  },
  filtros: { desde: null, hasta: null, regiones: [], tipos: [], especies: [] },
  catalogo: { especies: [], tipos: [], regiones: [], mercados: [] },
  pills: [],
  historico: { meses: [], especies: [], especiesSeleccionadas: [], totalEspecies: 0 },
  mercados: [],
  mercadoDisponible: false,
};

// ─────────────────────────── normalización defensiva ───────────────────────────

function subregistro(objeto: Registro, clave: string): Registro {
  const valor = leer(objeto, [clave]);
  return esRegistro(valor) ? valor : {};
}

function listaRegistros(objeto: Registro, clave: string): Registro[] {
  const valor = leer(objeto, [clave]);
  return Array.isArray(valor) ? valor.filter((item): item is Registro => esRegistro(item)) : [];
}

function listaTextos(objeto: Registro, clave: string): string[] {
  const valor = leer(objeto, [clave]);
  return Array.isArray(valor)
    ? valor.filter((item): item is string => typeof item === 'string')
    : [];
}

function n(objeto: Registro, clave: string): number {
  return numero(objeto, [clave]) ?? 0;
}

function nNulo(objeto: Registro, clave: string): number | null {
  return numero(objeto, [clave]);
}

function t(objeto: Registro, clave: string): string | null {
  return texto(objeto, [clave]);
}

function aPrecioEspecie(registro: Registro): PrecioEspeciePesca {
  return {
    especie: t(registro, 'especie') ?? '',
    clasificacion: t(registro, 'clasificacion'),
    precioProm: nNulo(registro, 'precioProm'),
    precioMin: nNulo(registro, 'precioMin'),
    precioMax: nNulo(registro, 'precioMax'),
    volumenKg: n(registro, 'volumenKg'),
    ultimoDia: t(registro, 'ultimoDia'),
  };
}

function aRegionPills(registro: Registro): RegionPillsPesca {
  return {
    region: t(registro, 'region') ?? '',
    regionUbigeo: t(registro, 'regionUbigeo'),
    anio: n(registro, 'anio'),
    mes: n(registro, 'mes'),
    especies: listaRegistros(registro, 'especies')
      .map(aPrecioEspecie)
      .filter((item) => item.especie !== ''),
  };
}

function aValorSerie(registro: Registro): ValorSeriePesca {
  return {
    anio: n(registro, 'anio'),
    mes: n(registro, 'mes'),
    precioProm: nNulo(registro, 'precioProm'),
    precioMin: nNulo(registro, 'precioMin'),
    precioMax: nNulo(registro, 'precioMax'),
    volumenKg: n(registro, 'volumenKg'),
  };
}

function aSerieRegion(registro: Registro): SerieRegionPesca {
  return {
    region: t(registro, 'region') ?? '',
    regionUbigeo: t(registro, 'regionUbigeo'),
    valores: listaRegistros(registro, 'valores').map(aValorSerie),
  };
}

function aSerieEspecie(registro: Registro): SerieEspeciePesca {
  return {
    especie: t(registro, 'especie') ?? '',
    clasificacion: t(registro, 'clasificacion'),
    nacional: listaRegistros(registro, 'nacional').map(aValorSerie),
    regiones: listaRegistros(registro, 'regiones')
      .map(aSerieRegion)
      .filter((item) => item.region !== ''),
  };
}

function aItemMercado(registro: Registro): ItemMercadoPesca {
  return {
    departamento: t(registro, 'departamento') ?? '',
    regionUbigeo: t(registro, 'regionUbigeo'),
    mercado: t(registro, 'mercado') ?? '',
    lugarProcedencia: t(registro, 'lugarProcedencia'),
    especie: t(registro, 'especie') ?? '',
    clasificacion: t(registro, 'clasificacion'),
    anio: n(registro, 'anio'),
    mes: n(registro, 'mes'),
    precioProm: nNulo(registro, 'precioProm'),
    precioMin: nNulo(registro, 'precioMin'),
    precioMax: nNulo(registro, 'precioMax'),
    volumenKg: n(registro, 'volumenKg'),
    registros: n(registro, 'registros'),
    ultimoDia: t(registro, 'ultimoDia'),
  };
}

/** Normaliza la respuesta de `GET /api/v1/pesca/dashboard`. */
export function aPescaDashboard(bruto: unknown): PescaDashboard {
  if (!esRegistro(bruto)) return PESCA_DASHBOARD_VACIA;

  const origen = subregistro(bruto, 'origen');
  const periodo = subregistro(bruto, 'periodo');
  const corte = subregistro(bruto, 'corte');
  const filtros = subregistro(bruto, 'filtros');
  const catalogo = subregistro(bruto, 'catalogo');
  const historico = subregistro(bruto, 'historico');

  const origenDia = t(origen, 'dia');
  const origenMes = t(origen, 'mes');
  const periodoAnio = nNulo(periodo, 'anio');
  const periodoMes = nNulo(periodo, 'mes');

  return {
    generadoEn: t(bruto, 'generadoEn') ?? '',
    origen: origenMes
      ? {
          dia: origenDia,
          mes: origenMes,
          actualizadoEn: t(origen, 'actualizadoEn'),
          ultimaSincronizacion: t(origen, 'ultimaSincronizacion'),
        }
      : null,
    periodo:
      periodoAnio !== null && periodoMes !== null
        ? { anio: periodoAnio, mes: periodoMes }
        : null,
    corte: {
      datosDesde: t(corte, 'datosDesde'),
      datosHasta: t(corte, 'datosHasta'),
      ventanaDesde: t(corte, 'ventanaDesde'),
      ventanaHasta: t(corte, 'ventanaHasta'),
    },
    filtros: {
      desde: t(filtros, 'desde'),
      hasta: t(filtros, 'hasta'),
      regiones: listaTextos(filtros, 'regiones'),
      tipos: listaTextos(filtros, 'tipos'),
      especies: listaTextos(filtros, 'especies'),
    },
    catalogo: {
      especies: listaRegistros(catalogo, 'especies')
        .map((registro) => ({
          nombre: t(registro, 'nombre') ?? '',
          clasificacion: t(registro, 'clasificacion'),
          volumenKg: n(registro, 'volumenKg'),
        }))
        .filter((item) => item.nombre !== ''),
      tipos: listaTextos(catalogo, 'tipos'),
      regiones: listaRegistros(catalogo, 'regiones')
        .map((registro) => ({
          nombre: t(registro, 'nombre') ?? '',
          ubigeo: t(registro, 'ubigeo'),
        }))
        .filter((item) => item.nombre !== ''),
      mercados: listaTextos(catalogo, 'mercados'),
    },
    pills: listaRegistros(bruto, 'pills')
      .map(aRegionPills)
      .filter((item) => item.region !== ''),
    historico: {
      meses: listaRegistros(historico, 'meses').map((registro) => ({
        anio: n(registro, 'anio'),
        mes: n(registro, 'mes'),
      })),
      especies: listaRegistros(historico, 'especies')
        .map(aSerieEspecie)
        .filter((item) => item.especie !== ''),
      especiesSeleccionadas: listaTextos(historico, 'especiesSeleccionadas'),
      totalEspecies: n(historico, 'totalEspecies'),
    },
    mercados: listaRegistros(bruto, 'mercados').map(aItemMercado),
    mercadoDisponible: leer(bruto, ['mercadoDisponible']) === true,
  };
}

// ─────────────────────────────── formato ───────────────────────────────

const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'set',
  'oct',
  'nov',
  'dic',
] as const;

const MESES_LARGOS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

const FORMATO_PRECIO = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function etiquetaMesCorta(anio: number, mes: number): string {
  const nombre = MESES_CORTOS[mes - 1] ?? '';
  return `${nombre} ${String(anio).slice(2)}`.trim();
}

export function etiquetaMesLarga(anio: number, mes: number): string {
  const nombre = MESES_LARGOS[mes - 1] ?? `mes ${mes}`;
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`;
}

export function formatearPrecio(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return 'sin dato';
  return `S/ ${FORMATO_PRECIO.format(valor)}`;
}

export function formatearPrecioEje(valor: number): string {
  if (!Number.isFinite(valor)) return '—';
  return valor.toFixed(1).replace('.', ',');
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// ─────────────────────────── píldoras por región ───────────────────────────

export type PillEspecie = {
  especie: string;
  clasificacion: string | null;
  precioProm: number | null;
  precioMin: number | null;
  precioMax: number | null;
  volumenKg: number;
  estrategica: boolean;
};

export type PillRegion = {
  region: string;
  regionUbigeo: string | null;
  anio: number | null;
  mes: number | null;
  periodoTexto: string;
  especies: readonly PillEspecie[];
  /** `true` cuando no hay especies estratégicas declaradas y se usa el ranking de volumen. */
  respaldo: boolean;
  sinDato: boolean;
};

/**
 * Arma las píldoras de precios por región del sectorista.
 *
 * La especie es la protagonista: si la región tiene especies estratégicas
 * declaradas, se muestran las que tienen dato en el último mes. Si no las tiene
 * (o ninguna tiene dato), se usa el ranking de volumen del mes como respaldo
 * declarado. Una región sin registros queda como «sin dato».
 */
export function construirPills(
  pills: readonly RegionPillsPesca[],
  regiones: readonly string[],
): PillRegion[] {
  const porRegion = new Map<string, RegionPillsPesca>();
  for (const pill of pills) porRegion.set(normalizar(pill.region), pill);

  const objetivo = regiones.length > 0 ? regiones : pills.map((pill) => pill.region);
  const vistas = new Set<string>();
  const salida: PillRegion[] = [];

  for (const region of objetivo) {
    const clave = normalizar(region);
    if (!clave || vistas.has(clave)) continue;
    vistas.add(clave);

    const datos = porRegion.get(clave);
    if (!datos || datos.especies.length === 0) {
      salida.push({
        region,
        regionUbigeo: datos?.regionUbigeo ?? null,
        anio: datos?.anio ?? null,
        mes: datos?.mes ?? null,
        periodoTexto: datos ? etiquetaMesLarga(datos.anio, datos.mes) : 'sin dato',
        especies: [],
        respaldo: false,
        sinDato: true,
      });
      continue;
    }

    const estrategicas = especiesEstrategicasDeRegion(region);
    const porEspecie = new Map(
      datos.especies.map((especie) => [normalizar(especie.especie), especie]),
    );
    const estrategicasNorm = new Set(estrategicas.map(normalizar));

    let seleccion: PrecioEspeciePesca[] = [];
    let respaldo = false;

    if (estrategicas.length > 0) {
      for (const nombre of estrategicas) {
        const encontrada = porEspecie.get(normalizar(nombre));
        if (encontrada) seleccion.push(encontrada);
      }
      if (seleccion.length === 0) {
        respaldo = true;
        seleccion = [...datos.especies]
          .sort((a, b) => b.volumenKg - a.volumenKg)
          .slice(0, 3);
      }
    } else {
      respaldo = true;
      seleccion = [...datos.especies]
        .sort((a, b) => b.volumenKg - a.volumenKg)
        .slice(0, 3);
    }

    salida.push({
      region: datos.region,
      regionUbigeo: datos.regionUbigeo,
      anio: datos.anio,
      mes: datos.mes,
      periodoTexto: etiquetaMesLarga(datos.anio, datos.mes),
      especies: seleccion.map((especie) => ({
        especie: especie.especie,
        clasificacion: especie.clasificacion,
        precioProm: especie.precioProm,
        precioMin: especie.precioMin,
        precioMax: especie.precioMax,
        volumenKg: especie.volumenKg,
        estrategica: estrategicasNorm.has(normalizar(especie.especie)),
      })),
      respaldo,
      sinDato: false,
    });
  }

  return salida;
}

// ─────────────────────────── histórico por especie ───────────────────────────

export const PALETA_REGIONES = [
  '#1f6a8f',
  '#2a9d8f',
  '#e9a23b',
  '#d1495b',
  '#6a4c93',
  '#3a86ff',
  '#8ac926',
  '#ff6b6b',
  '#4d908e',
  '#f9844a',
  '#577590',
  '#9b5de5',
  '#00bbf9',
] as const;

export const COLOR_NACIONAL = 'var(--ink)';

export type RegionLeyenda = { region: string; color: string };

export type GraficoEspecie = {
  especie: string;
  clasificacion: string | null;
  grafico: Grafico;
  series: readonly SerieGrafico[];
};

export type HistoricoPesca = {
  etiquetas: readonly string[];
  regiones: readonly RegionLeyenda[];
  especies: readonly GraficoEspecie[];
};

function valoresAlineados(
  meses: readonly { anio: number; mes: number }[],
  valores: readonly ValorSeriePesca[],
): (number | null)[] {
  const porMes = new Map<number, number | null>();
  for (const valor of valores) {
    porMes.set(valor.anio * 100 + valor.mes, valor.precioProm);
  }
  return meses.map((mes) => porMes.get(mes.anio * 100 + mes.mes) ?? null);
}

/**
 * Convierte la serie histórica de la API en un gráfico por especie. Cada
 * gráfico lleva la línea nacional y una línea por región con dato; los meses
 * sin precio quedan como huecos (`null`), no como ceros.
 */
export function construirHistoricoPesca(
  historico: PescaDashboard['historico'],
): HistoricoPesca {
  const meses = historico.meses;
  const etiquetas = meses.map((mes) => etiquetaMesCorta(mes.anio, mes.mes));

  const regionesSet = new Set<string>();
  for (const especie of historico.especies) {
    for (const region of especie.regiones) regionesSet.add(region.region);
  }
  const regionesOrdenadas = [...regionesSet].sort((a, b) => a.localeCompare(b, 'es'));
  const colorPorRegion = new Map<string, string>();
  regionesOrdenadas.forEach((region, indice) => {
    colorPorRegion.set(
      region,
      PALETA_REGIONES[indice % PALETA_REGIONES.length] ?? 'var(--muted)',
    );
  });
  const regiones: RegionLeyenda[] = regionesOrdenadas.map((region) => ({
    region,
    color: colorPorRegion.get(region) ?? 'var(--muted)',
  }));

  const especies: GraficoEspecie[] = historico.especies.map((serie) => {
    const series: SerieGrafico[] = [
      {
        clave: 'nacional',
        etiqueta: 'Nacional',
        color: COLOR_NACIONAL,
        valores: valoresAlineados(meses, serie.nacional),
      },
    ];
    const regionesSerie = [...serie.regiones].sort((a, b) =>
      a.region.localeCompare(b.region, 'es'),
    );
    for (const region of regionesSerie) {
      series.push({
        clave: `region:${region.region}`,
        etiqueta: region.region,
        color: colorPorRegion.get(region.region) ?? 'var(--muted)',
        valores: valoresAlineados(meses, region.valores),
      });
    }
    const grafico = construirGrafico(series, etiquetas, { ancho: 340, alto: 180 });
    return {
      especie: serie.especie,
      clasificacion: serie.clasificacion,
      grafico,
      series,
    };
  });

  return { etiquetas, regiones, especies };
}

// ─────────────────────────────── mercados ───────────────────────────────

export function filtrarMercados(
  mercados: readonly ItemMercadoPesca[],
  mercado: string,
): ItemMercadoPesca[] {
  if (!mercado) return [...mercados];
  return mercados.filter((item) => item.mercado === mercado);
}

