/**
 * Compromisos · estadísticas: contrato de
 * `GET /api/v1/commitments/indicadores` (superset de
 * `GET /api/v1/commitments/estadisticas`) y transformaciones puras.
 *
 * La API devuelve un sobre ya agregado (no filas). Aquí se hace el mapeo
 * tolerante (camelCase o snake_case, sobre envuelto o directo), el orden del
 * ranking y el cálculo del porcentaje, de modo que la plantilla no conozca
 * variantes ni haga aritmética. El CSV se genera en el cliente porque el botón
 * «Exportar» descarga lo que la pantalla ya tiene sin una segunda petición.
 */

import { diaIso } from '../../core/fecha/zona-horaria';
import { booleano, esRegistro, leer, lista, numero, texto } from '../../dominio/mapeo';

export type EstadisticaEstado = {
  estado: string;
  categoria: string;
  total: number;
};

/** Fila del ranking por área responsable (unidad orgánica). */
export type EstadisticaArea = {
  area: string;
  nombre: string;
  total: number;
  cumplidos: number;
  noCumplidos: number;
  porcentajeCumplimiento: number;
};

export type EstadisticaEstadoHito = {
  estado: string;
  total: number;
};

/** Nodo de la tabla jerárquica de cumplimiento por área. */
export type IndicadorNodo = {
  id: number;
  siglas: string;
  nombre: string;
  /** 0 para el grupo (viceministerio/organismo raíz), 1+ para descendientes. */
  nivel: number;
  esGrupo: boolean;
  total: number;
  pendientes: number;
  vencidos: number;
  cumplidos: number;
  porcentajeCumplimiento: number;
};

export type IndicadorGrupo = IndicadorNodo & {
  hijos: IndicadorNodo[];
};

export type VentanaIndicadores = {
  desde: string | null;
  hasta: string | null;
};

export type VentanaTipo = 'mes' | 'trimestre' | 'anio' | 'personalizado';

export type RangoVentana = {
  desde: string | null;
  hasta: string | null;
};

export type EstadisticasCompromisos = {
  total: number;
  establecidos: number;
  vigentes: number;
  vigentesPendientes: number;
  vigentesVencidos: number;
  cumplidos: number;
  desestimados: number;
  noCumplidos: number;
  enProceso: number;
  pendientes: number;
  porEstado: EstadisticaEstado[];
  porArea: EstadisticaArea[];
  porTipo: { tipo: string; total: number }[];
  porTematica: { tematica: string; total: number }[];
  porPlazo: {
    vencidos: number;
    alDia: number;
    sinPlazo: number;
  };
  porEstadoHito: EstadisticaEstadoHito[];
  /** Jerarquía por viceministerio/organismo raíz con subtotales. */
  jerarquia: IndicadorGrupo[];
  /** Ventana aplicada por la API (`fecha_inicio`), o `null` si es abierta. */
  ventana: VentanaIndicadores;
  generatedAt: string;
};

/**
 * Cabecera del CSV. El bloque va primero para poder apilar indicadores,
 * ranking y plazos en una sola tabla plana que Excel ordena y filtra sin
 * perder el contexto de cada fila.
 */
export const CABECERA_ESTADISTICAS = [
  'bloque',
  'clave',
  'detalle',
  'total',
  'cumplidos',
  'no_cumplidos',
  'porcentaje_cumplimiento',
] as const;

/** BOM UTF-8: sin él Excel abre el archivo con tildes rotas. */
export const BOM = '\uFEFF';

function entero(valor: unknown): number {
  const valorNumerico = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(valorNumerico) ? Math.trunc(valorNumerico) : 0;
}

function redondear(valor: number): number {
  return Math.round(valor * 10) / 10;
}

/**
 * Porcentaje de cumplimiento de un área, redondeado a un decimal.
 * Un total de cero no produce `NaN`: se declara 0.
 */
export function porcentajeCumplimiento(cumplidos: number, total: number): number {
  if (!total) return 0;
  return redondear((cumplidos / total) * 100);
}

/**
 * Orden del ranking: más compromisos primero y, a igual total, el nombre del
 * área como desempate estable para que dos cargas iguales se lean igual.
 */
export function ordenarPorArea(filas: readonly EstadisticaArea[]): EstadisticaArea[] {
  return [...filas].sort(
    (izquierda, derecha) =>
      derecha.total - izquierda.total || izquierda.area.localeCompare(derecha.area, 'es'),
  );
}

/** Desenvuelve un `{ data: {...} }` si lo hubiera; si no, devuelve el objeto. */
function raiz(bruto: unknown): Record<string, unknown> {
  if (!esRegistro(bruto)) return {};
  const envuelto = leer(bruto, ['data']);
  return esRegistro(envuelto) ? envuelto : bruto;
}

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

function ultimoDiaMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/**
 * Rango `desde`/`hasta` (días ISO inclusivos) de la ventana temporal.
 *
 * «Mes», «Trimestre» y «Año» se calculan sobre el día de hoy en Lima que
 * recibe la función; «Rango personalizado» devuelve los extremos elegidos por
 * la persona (pueden quedar abiertos).
 */
export function rangoVentana(
  tipo: VentanaTipo,
  hoy: string,
  personalizado?: RangoVentana,
): RangoVentana {
  if (tipo === 'personalizado') {
    return {
      desde: personalizado?.desde ?? null,
      hasta: personalizado?.hasta ?? null,
    };
  }

  const coincidencia = /^(\d{4})-(\d{2})/.exec(hoy);
  if (!coincidencia) return { desde: null, hasta: null };
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  if (!anio || !mes) return { desde: null, hasta: null };

  if (tipo === 'mes') {
    return {
      desde: `${anio}-${dosDigitos(mes)}-01`,
      hasta: `${anio}-${dosDigitos(mes)}-${dosDigitos(ultimoDiaMes(anio, mes))}`,
    };
  }

  if (tipo === 'trimestre') {
    const inicio = Math.floor((mes - 1) / 3) * 3 + 1;
    const fin = inicio + 2;
    return {
      desde: `${anio}-${dosDigitos(inicio)}-01`,
      hasta: `${anio}-${dosDigitos(fin)}-${dosDigitos(ultimoDiaMes(anio, fin))}`,
    };
  }

  return { desde: `${anio}-01-01`, hasta: `${anio}-12-31` };
}

function compararNodosIndicador(a: IndicadorNodo, b: IndicadorNodo): number {
  return (
    b.porcentajeCumplimiento - a.porcentajeCumplimiento ||
    b.total - a.total ||
    a.siglas.localeCompare(b.siglas, 'es')
  );
}

function mapearNodoIndicador(bruto: unknown, nivelRespaldo: number): IndicadorNodo {
  const registro = esRegistro(bruto) ? bruto : {};
  const total = entero(numero(registro, ['total']));
  const cumplidos = entero(numero(registro, ['cumplidos']));
  const declarado = numero(registro, ['porcentajeCumplimiento', 'porcentaje_cumplimiento']);
  const nivel = numero(registro, ['nivel']);

  return {
    id: entero(numero(registro, ['id'])),
    siglas: texto(registro, ['siglas', 'area']) ?? '—',
    nombre: texto(registro, ['nombre']) ?? '',
    nivel: nivel === null ? nivelRespaldo : entero(nivel),
    esGrupo: booleano(registro, ['esGrupo', 'es_grupo']),
    total,
    pendientes: entero(numero(registro, ['pendientes'])),
    vencidos: entero(numero(registro, ['vencidos'])),
    cumplidos,
    porcentajeCumplimiento:
      declarado === null ? porcentajeCumplimiento(cumplidos, total) : redondear(declarado),
  };
}

/**
 * Mapea la jerarquía de áreas y la ordena de mayor a menor % de cumplimiento.
 * Tolera `null` y respuestas sin `jerarquia`; nunca inventa filas.
 */
export function aJerarquiaCompromisos(bruto: unknown): IndicadorGrupo[] {
  const datos = raiz(bruto);
  return lista(datos, ['jerarquia'])
    .map((fila) => {
      const grupo = mapearNodoIndicador(fila, 0);
      const registro = esRegistro(fila) ? fila : {};
      const hijos = lista(registro, ['hijos'])
        .map((hijo) => mapearNodoIndicador(hijo, 1))
        .sort(compararNodosIndicador);
      return { ...grupo, esGrupo: true, nivel: 0, hijos };
    })
    .sort(compararNodosIndicador);
}

/**
 * Mapea el sobre de la API al contrato de la pantalla. Tolera `null`, arreglos
 * sueltos y números enviados como texto; nunca inventa filas.
 */
export function aEstadisticasCompromisos(bruto: unknown): EstadisticasCompromisos {
  const datos = raiz(bruto);

  const porEstado: EstadisticaEstado[] = lista(datos, ['porEstado', 'por_estado']).map((fila) => {
    const registro = esRegistro(fila) ? fila : {};
    return {
      estado: texto(registro, ['estado']) ?? '—',
      categoria: texto(registro, ['categoria']) ?? '',
      total: entero(numero(registro, ['total'])),
    };
  });

  const porArea: EstadisticaArea[] = ordenarPorArea(
    lista(datos, ['porArea', 'por_area']).map((fila) => {
      const registro = esRegistro(fila) ? fila : {};
      const total = entero(numero(registro, ['total']));
      const cumplidos = entero(numero(registro, ['cumplidos']));
      const declarado = numero(registro, ['porcentajeCumplimiento', 'porcentaje_cumplimiento']);

      return {
        area: texto(registro, ['area']) ?? '—',
        nombre: texto(registro, ['nombre']) ?? '',
        total,
        cumplidos,
        noCumplidos: entero(numero(registro, ['noCumplidos', 'no_cumplidos'])),
        // Si la API no manda el porcentaje se deriva aquí; si lo manda, se
        // respeta pero se redondea al mismo decimal que la pantalla.
        porcentajeCumplimiento:
          declarado === null ? porcentajeCumplimiento(cumplidos, total) : redondear(declarado),
      };
    }),
  );

  const porEstadoHito: EstadisticaEstadoHito[] = lista(datos, [
    'porEstadoHito',
    'por_estado_hito',
  ]).map((fila) => {
    const registro = esRegistro(fila) ? fila : {};
    return {
      estado: texto(registro, ['estado']) ?? '—',
      total: entero(numero(registro, ['total'])),
    };
  });

  const plazoCrudo = leer(datos, ['porPlazo', 'por_plazo']);
  const plazo = esRegistro(plazoCrudo) ? plazoCrudo : {};
  const ventanaCruda = leer(datos, ['ventana']);
  const ventana = esRegistro(ventanaCruda) ? ventanaCruda : {};

  return {
    total: entero(numero(datos, ['total'])),
    establecidos: entero(numero(datos, ['establecidos'])) || entero(numero(datos, ['total'])),
    vigentes: entero(numero(datos, ['vigentes'])),
    vigentesPendientes: entero(numero(datos, ['vigentesPendientes', 'vigentes_pendientes'])),
    vigentesVencidos: entero(numero(datos, ['vigentesVencidos', 'vigentes_vencidos'])),
    cumplidos: entero(numero(datos, ['cumplidos'])),
    desestimados: entero(numero(datos, ['desestimados'])),
    noCumplidos: entero(numero(datos, ['noCumplidos', 'no_cumplidos'])),
    enProceso: entero(numero(datos, ['enProceso', 'en_proceso'])),
    pendientes: entero(numero(datos, ['pendientes'])),
    porEstado,
    porArea,
    porTipo: lista(datos, ['porTipo', 'por_tipo']).map((fila) => {
      const registro = esRegistro(fila) ? fila : {};
      return {
        tipo: texto(registro, ['tipo']) ?? '—',
        total: entero(numero(registro, ['total'])),
      };
    }),
    porTematica: lista(datos, ['porTematica', 'por_tematica']).map((fila) => {
      const registro = esRegistro(fila) ? fila : {};
      return {
        tematica: texto(registro, ['tematica']) ?? '—',
        total: entero(numero(registro, ['total'])),
      };
    }),
    porPlazo: {
      vencidos: entero(numero(plazo, ['vencidos'])),
      alDia: entero(numero(plazo, ['alDia', 'al_dia'])),
      sinPlazo: entero(numero(plazo, ['sinPlazo', 'sin_plazo'])),
    },
    porEstadoHito,
    jerarquia: aJerarquiaCompromisos(datos),
    ventana: {
      desde: texto(ventana, ['desde']) ?? null,
      hasta: texto(ventana, ['hasta']) ?? null,
    },
    generatedAt: texto(datos, ['generatedAt', 'generated_at']) ?? '',
  };
}

/** Escapa una celda según RFC 4180. */
function escaparCelda(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  const cadena = typeof valor === 'string' ? valor : String(valor);
  return /[",\r\n]/.test(cadena) ? `"${cadena.replace(/"/g, '""')}"` : cadena;
}

/**
 * CSV con BOM UTF-8, separador coma y CRLF, el mismo dialecto que las demás
 * exportaciones del proyecto (`analitica`, `conflictividad`, matriz de casos).
 * El BOM va incluido: este helper existe para descargar, no para servir.
 */
export function generarCsvEstadisticas(datos: EstadisticasCompromisos): string {
  const filas: (string | number)[][] = [
    ['indicador', 'total', 'Compromisos', datos.total, '', '', ''],
    ['indicador', 'vigentes', 'Vigentes (abiertos)', datos.vigentes, '', '', ''],
    ['indicador', 'cumplidos', 'Cumplidos', datos.cumplidos, '', '', ''],
    ['indicador', 'no_cumplidos', 'No cumplidos', datos.noCumplidos, '', '', ''],
    ['indicador', 'en_proceso', 'En proceso', datos.enProceso, '', '', ''],
    ['indicador', 'pendientes', 'Por iniciar', datos.pendientes, '', '', ''],
    ['plazo', 'vencidos', 'Hito vencido sin cumplir', datos.porPlazo.vencidos, '', '', ''],
    ['plazo', 'al_dia', 'Al día', datos.porPlazo.alDia, '', '', ''],
    ['plazo', 'sin_plazo', 'Sin plazo registrado', datos.porPlazo.sinPlazo, '', '', ''],
  ];

  for (const fila of datos.porArea) {
    filas.push([
      'area',
      fila.area,
      fila.nombre,
      fila.total,
      fila.cumplidos,
      fila.noCumplidos,
      fila.porcentajeCumplimiento,
    ]);
  }

  for (const fila of datos.porEstado) {
    filas.push(['estado', fila.estado, fila.categoria, fila.total, '', '', '']);
  }

  for (const fila of datos.porEstadoHito) {
    filas.push(['estado_hito', fila.estado, '', fila.total, '', '', '']);
  }

  const lineas = [CABECERA_ESTADISTICAS, ...filas].map((fila) => fila.map(escaparCelda).join(','));
  return `${BOM}${lineas.join('\r\n')}\r\n`;
}

/** Nombre del archivo descargado, con la fecha del día. */
export function nombreArchivoEstadisticas(fecha: Date = new Date()): string {
  // Día de Lima: en UTC el archivo de la noche quedaba fechado mañana.
  return `avisa_estadisticas_compromisos_${diaIso(fecha) ?? ''}.csv`;
}
