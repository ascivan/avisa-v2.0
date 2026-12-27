import { normalizarRegion } from './panorama.agregados';

/**
 * Agregados y simbología de la capa de pesca mayorista.
 *
 * La API entrega un ítem por departamento con volumen, precio medio y la
 * variación frente al mes anterior. Aquí se decide el color del coroplético y
 * se formatean las cifras; no se pide nada ni se rellenan huecos: un valor
 * ausente queda `null` y se dibuja con el relleno neutro.
 */

export type ModoPesca = 'distribucion' | 'precios';
export type MetricaPesca = 'volumen' | 'variacion';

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

export const COLORES_PESCA_SECUENCIAL = [
  '#e8f1f5',
  '#c2dce8',
  '#8fbfd6',
  '#4f97b8',
  '#1f6a8f',
] as const;

export const COLORES_PESCA_DIVERGENTE = [
  '#b2182b',
  '#ef8a62',
  '#f7f7f7',
  '#7fbf7b',
  '#1b7837',
] as const;

const MESES = [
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

const FORMATO_ENTERO = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
const FORMATO_PRECIO = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function clavePeriodo(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, '0')}`;
}

export function etiquetaPeriodo(anio: number, mes: number): string {
  const nombre = MESES[mes - 1] ?? `mes ${mes}`;
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`;
}

export function etiquetaPeriodoCorta(anio: number, mes: number): string {
  const nombre = MESES[mes - 1] ?? `mes ${mes}`;
  return `${nombre.slice(0, 3)} ${anio}`;
}

export function etiquetaOrigen(origen: OrigenPesca | null): string {
  if (!origen) return 'Sin datos de origen';
  const [anio, mes] = origen.mes.split('-').map(Number);
  const mesTexto =
    Number.isFinite(anio) && Number.isFinite(mes) ? etiquetaPeriodo(anio, mes) : origen.mes;
  if (!origen.dia) return `Mes ${mesTexto}`;
  const [a, m, d] = origen.dia.split('-');
  return `Datos al ${d}/${m}/${a} · ${mesTexto}`;
}

export function formatearVolumen(kg: number | null): string {
  if (kg === null || !Number.isFinite(kg)) return '—';
  return `${FORMATO_ENTERO.format(kg)} kg`;
}

export function formatearVolumenCompacto(kg: number | null): string {
  if (kg === null || !Number.isFinite(kg)) return '—';
  if (Math.abs(kg) >= 1_000_000) return `${(kg / 1_000_000).toFixed(1)} M kg`;
  if (Math.abs(kg) >= 1_000) return `${Math.round(kg / 1_000)} mil kg`;
  return `${Math.round(kg)} kg`;
}

export function formatearPrecio(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor)) return '—';
  return `S/ ${FORMATO_PRECIO.format(valor)}`;
}

export function formatearVariacion(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  const signo = pct > 0 ? '+' : '';
  return `${signo}${pct.toFixed(1)} %`;
}

export function valorDeItem(
  item: ItemPesca,
  modo: ModoPesca,
  metrica: MetricaPesca,
): number | null {
  if (modo === 'precios') return item.precioProm;
  if (metrica === 'variacion') return item.variacionVolumenPct;
  return item.volumenKg;
}

export type EscalaPesca = {
  min: number;
  max: number;
  /** Volumen se reparte en escala logarítmica para no aplastar los extremos. */
  log: boolean;
};

export function escalaDeItems(
  items: readonly ItemPesca[],
  modo: ModoPesca,
  metrica: MetricaPesca,
): EscalaPesca | null {
  if (modo === 'distribucion' && metrica === 'variacion') return null;
  const valores = items
    .map((item) => valorDeItem(item, modo, metrica))
    .filter((valor): valor is number => valor !== null && Number.isFinite(valor));
  if (valores.length === 0) return null;
  return {
    min: Math.min(...valores),
    max: Math.max(...valores),
    log: modo === 'distribucion' && metrica === 'volumen',
  };
}

export function claseSecuencial(valor: number | null, escala: EscalaPesca | null): number {
  if (valor === null || !Number.isFinite(valor) || !escala) return -1;
  if (escala.max <= escala.min) return 2;
  const transformar = (v: number): number => (escala.log ? Math.log1p(Math.max(0, v)) : v);
  const min = transformar(escala.min);
  const max = transformar(escala.max);
  if (max <= min) return 2;
  const ratio = Math.min(1, Math.max(0, (transformar(valor) - min) / (max - min)));
  return Math.min(4, Math.floor(ratio * 5));
}

export function claseDivergente(pct: number | null): number {
  if (pct === null || !Number.isFinite(pct)) return -1;
  if (pct <= -20) return 0;
  if (pct <= -5) return 1;
  if (pct < 5) return 2;
  if (pct < 20) return 3;
  return 4;
}

export function colorSecuencial(clase: number): string | null {
  if (clase < 0) return null;
  return COLORES_PESCA_SECUENCIAL[Math.min(4, clase)] ?? null;
}

export function colorDivergente(clase: number): string | null {
  if (clase < 0) return null;
  return COLORES_PESCA_DIVERGENTE[Math.min(4, clase)] ?? null;
}

export function colorDeItem(
  item: ItemPesca,
  modo: ModoPesca,
  metrica: MetricaPesca,
  escala: EscalaPesca | null,
): string | null {
  if (modo === 'distribucion' && metrica === 'variacion') {
    return colorDivergente(claseDivergente(item.variacionVolumenPct));
  }
  return colorSecuencial(claseSecuencial(valorDeItem(item, modo, metrica), escala));
}

export type LeyendaPesca = {
  tipo: 'secuencial' | 'divergente';
  titulo: string;
  colores: readonly string[];
  etiquetas: readonly string[];
};

export function leyendaPesca(
  modo: ModoPesca,
  metrica: MetricaPesca,
  items: readonly ItemPesca[],
): LeyendaPesca {
  if (modo === 'distribucion' && metrica === 'variacion') {
    return {
      tipo: 'divergente',
      titulo: 'Variación vs mes anterior',
      colores: COLORES_PESCA_DIVERGENTE,
      etiquetas: ['≤ -20 %', '-20 a -5 %', '-5 a 5 %', '5 a 20 %', '≥ 20 %'],
    };
  }

  const escala = escalaDeItems(items, modo, metrica);
  const formatear = modo === 'precios' ? formatearPrecio : formatearVolumenCompacto;
  if (!escala) {
    return {
      tipo: 'secuencial',
      titulo: modo === 'precios' ? 'Precio medio (S/ por kg)' : 'Volumen (kg)',
      colores: COLORES_PESCA_SECUENCIAL,
      etiquetas: ['—', '—', '—', '—', '—'],
    };
  }

  const transformar = (v: number): number => (escala.log ? Math.log1p(Math.max(0, v)) : v);
  const invertir = (v: number): number => (escala.log ? Math.expm1(v) : v);
  const min = transformar(escala.min);
  const max = transformar(escala.max);
  const etiquetas = [0, 1, 2, 3, 4].map((indice) => {
    const valor = max <= min ? escala.min : invertir(min + ((max - min) * indice) / 4);
    // Redondeo para que el viaje logarítmico no deje 999,999… en el borde.
    return formatear(Math.round(valor * 100) / 100);
  });

  return {
    tipo: 'secuencial',
    titulo: modo === 'precios' ? 'Precio medio (S/ por kg)' : 'Volumen (kg)',
    colores: COLORES_PESCA_SECUENCIAL,
    etiquetas,
  };
}

export function indicePesca(items: readonly ItemPesca[]): {
  porUbigeo: Map<string, ItemPesca>;
  porNombre: Map<string, ItemPesca>;
} {
  const porUbigeo = new Map<string, ItemPesca>();
  const porNombre = new Map<string, ItemPesca>();
  for (const item of items) {
    if (item.regionUbigeo) porUbigeo.set(item.regionUbigeo, item);
    porNombre.set(normalizarRegion(item.departamento), item);
  }
  return { porUbigeo, porNombre };
}

export function etiquetaItem(item: ItemPesca, modo: ModoPesca, metrica: MetricaPesca): string {
  if (modo === 'precios') {
    return `${item.departamento} · ${formatearPrecio(item.precioProm)}/kg · ${formatearVariacion(item.variacionPrecioPct)}`;
  }
  if (metrica === 'variacion') {
    return `${item.departamento} · ${formatearVariacion(item.variacionVolumenPct)} · ${formatearVolumen(item.volumenKg)}`;
  }
  return `${item.departamento} · ${formatearVolumen(item.volumenKg)} · ${formatearVariacion(item.variacionVolumenPct)}`;
}
