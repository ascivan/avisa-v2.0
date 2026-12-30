/**
 * Seguimiento de tres clases (migración 114): vocabulario y mapeos puros.
 *
 * La API devuelve los campos en camelCase y los códigos de catálogo con
 * guiones bajos (`en_proceso`, `tension_latente`). Aquí se normaliza todo a
 * tipos cerrados para que las plantillas no conozcan variantes ni inventen
 * etiquetas.
 */

import {
  booleano,
  esRegistro,
  leer,
  lista,
  numero,
  texto,
  type Registro,
} from '../../dominio/mapeo';

export type ClaseCompromiso = 'compromiso' | 'accion_sensible' | 'multisectorial';

export type EstadoSeguimiento =
  | 'sin_informacion'
  | 'en_proceso'
  | 'incumplido'
  | 'cumplido'
  | 'desestimado';

export type ClimaSocial = 'alineado' | 'tension_latente' | 'cuestionado';

export type MadurezProbatoria = 'verbal' | 'borrador' | 'con_evidencia';

export type FuenteTipo = 'relatoria' | 'ayuda_memoria' | 'oficio' | 'acta' | 'otro';

export type VinculoTipo = 'deriva_de' | 'vinculado_a';

export type OrigenActualizacion =
  | 'manual'
  | 'ia'
  | 'propuesta_consolidada'
  | 'migracion';

export type OpcionSeguimiento<T extends string> = {
  valor: T;
  etiqueta: string;
};

export const CLASES_COMPROMISO: readonly OpcionSeguimiento<ClaseCompromiso>[] = [
  { valor: 'compromiso', etiqueta: 'Compromiso' },
  { valor: 'accion_sensible', etiqueta: 'Acción sensible' },
  { valor: 'multisectorial', etiqueta: 'Compromiso multisectorial' },
];

export const ESTADOS_SEGUIMIENTO: readonly OpcionSeguimiento<EstadoSeguimiento>[] = [
  { valor: 'sin_informacion', etiqueta: 'Sin información' },
  { valor: 'en_proceso', etiqueta: 'En proceso' },
  { valor: 'incumplido', etiqueta: 'Incumplido' },
  { valor: 'cumplido', etiqueta: 'Cumplido' },
  { valor: 'desestimado', etiqueta: 'Desestimado' },
];

export const CLIMAS_SOCIALES: readonly OpcionSeguimiento<ClimaSocial>[] = [
  { valor: 'alineado', etiqueta: 'Alineado' },
  { valor: 'tension_latente', etiqueta: 'Tensión latente' },
  { valor: 'cuestionado', etiqueta: 'Cuestionado' },
];

export const MADUREZ_PROBATORIA: readonly OpcionSeguimiento<MadurezProbatoria>[] = [
  { valor: 'verbal', etiqueta: 'Reporte verbal' },
  { valor: 'borrador', etiqueta: 'Borrador' },
  { valor: 'con_evidencia', etiqueta: 'Con evidencia' },
];

export const FUENTES_TIPO: readonly OpcionSeguimiento<FuenteTipo>[] = [
  { valor: 'relatoria', etiqueta: 'Relatoría' },
  { valor: 'ayuda_memoria', etiqueta: 'Ayuda memoria' },
  { valor: 'oficio', etiqueta: 'Oficio' },
  { valor: 'acta', etiqueta: 'Acta' },
  { valor: 'otro', etiqueta: 'Otro' },
];

export const VINCULOS_TIPO: readonly OpcionSeguimiento<VinculoTipo>[] = [
  { valor: 'deriva_de', etiqueta: 'Deriva de' },
  { valor: 'vinculado_a', etiqueta: 'Vinculado a' },
];

const ESTADOS_TERMINALES: ReadonlySet<EstadoSeguimiento> = new Set([
  'cumplido',
  'desestimado',
]);

function normalizarClave(valor: string | null | undefined): string {
  return (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function claseDe(valor: string | null | undefined): ClaseCompromiso {
  const clave = normalizarClave(valor);
  if (clave === 'accion_sensible' || clave === 'accionsensible') return 'accion_sensible';
  if (clave === 'multisectorial') return 'multisectorial';
  return 'compromiso';
}

export function estadoSeguimientoDe(valor: string | null | undefined): EstadoSeguimiento {
  const clave = normalizarClave(valor);
  const encontrado = ESTADOS_SEGUIMIENTO.find(
    (opcion) => normalizarClave(opcion.valor) === clave,
  );
  return encontrado?.valor ?? 'sin_informacion';
}

export function climaSocialDe(valor: string | null | undefined): ClimaSocial | null {
  const clave = normalizarClave(valor);
  if (!clave) return null;
  const encontrado = CLIMAS_SOCIALES.find(
    (opcion) => normalizarClave(opcion.valor) === clave,
  );
  return encontrado?.valor ?? null;
}

export function madurezProbatoriaDe(valor: string | null | undefined): MadurezProbatoria | null {
  const clave = normalizarClave(valor);
  if (!clave) return null;
  const encontrado = MADUREZ_PROBATORIA.find(
    (opcion) => normalizarClave(opcion.valor) === clave,
  );
  return encontrado?.valor ?? null;
}

export function fuenteTipoDe(valor: string | null | undefined): FuenteTipo | null {
  const clave = normalizarClave(valor);
  if (!clave) return null;
  const encontrado = FUENTES_TIPO.find((opcion) => normalizarClave(opcion.valor) === clave);
  return encontrado?.valor ?? null;
}

export function vinculoTipoDe(valor: string | null | undefined): VinculoTipo {
  return normalizarClave(valor) === 'vinculado_a' ? 'vinculado_a' : 'deriva_de';
}

export function esEstadoSustantivo(estado: EstadoSeguimiento): boolean {
  return estado !== 'sin_informacion';
}

export function esEstadoTerminal(estado: EstadoSeguimiento): boolean {
  return ESTADOS_TERMINALES.has(estado);
}

/**
 * Política de fuente por clase y madurez (§2.4):
 * - Compromiso/multisectorial: todo estado sustantivo exige fuente verificable.
 * - Acción sensible: la fuente es opcional salvo `con_evidencia`.
 */
export function requiereFuente(
  clase: ClaseCompromiso,
  estado: EstadoSeguimiento,
  madurez: MadurezProbatoria | null,
): boolean {
  if (clase === 'accion_sensible') return madurez === 'con_evidencia';
  return esEstadoSustantivo(estado);
}

export type PoliticaFuente = {
  clase: ClaseCompromiso;
  requiereFuente: boolean;
  mensaje: string;
};

export function politicaFuenteDe(clase: ClaseCompromiso): PoliticaFuente {
  if (clase === 'accion_sensible') {
    return {
      clase,
      requiereFuente: false,
      mensaje:
        'La fuente es opcional en acciones sensibles; «Con evidencia» exige fuente verificable. Sin respaldo documental se muestra «Reporte verbal / borrador».',
    };
  }
  return {
    clase,
    requiereFuente: true,
    mensaje:
      'Todo estado sustantivo exige fuente verificable (relatoría, ayuda memoria, oficio o acta).',
  };
}

export function etiquetaClase(valor: ClaseCompromiso | string | null | undefined): string {
  const clase = claseDe(valor);
  return CLASES_COMPROMISO.find((opcion) => opcion.valor === clase)?.etiqueta ?? 'Compromiso';
}

export function etiquetaEstadoSeguimiento(
  valor: EstadoSeguimiento | string | null | undefined,
): string {
  const estado = estadoSeguimientoDe(valor);
  return (
    ESTADOS_SEGUIMIENTO.find((opcion) => opcion.valor === estado)?.etiqueta ?? 'Sin información'
  );
}

export function etiquetaClima(valor: ClimaSocial | string | null | undefined): string {
  const clima = climaSocialDe(valor);
  if (!clima) return 'Sin clima registrado';
  return CLIMAS_SOCIALES.find((opcion) => opcion.valor === clima)?.etiqueta ?? clima;
}

export function etiquetaMadurez(valor: MadurezProbatoria | string | null | undefined): string {
  const madurez = madurezProbatoriaDe(valor);
  if (!madurez) return 'Sin madurez registrada';
  return MADUREZ_PROBATORIA.find((opcion) => opcion.valor === madurez)?.etiqueta ?? madurez;
}

export function etiquetaFuenteTipo(valor: FuenteTipo | string | null | undefined): string {
  const tipo = fuenteTipoDe(valor);
  if (!tipo) return 'Sin tipo de fuente';
  return FUENTES_TIPO.find((opcion) => opcion.valor === tipo)?.etiqueta ?? tipo;
}

export function etiquetaVinculo(valor: VinculoTipo | string | null | undefined): string {
  const tipo = vinculoTipoDe(valor);
  return VINCULOS_TIPO.find((opcion) => opcion.valor === tipo)?.etiqueta ?? tipo;
}

export function claseEstadoSeguimiento(valor: EstadoSeguimiento | string | null | undefined): string {
  switch (estadoSeguimientoDe(valor)) {
    case 'cumplido':
      return 'seg-cumplido';
    case 'desestimado':
      return 'seg-desestimado';
    case 'incumplido':
      return 'seg-incumplido';
    case 'en_proceso':
      return 'seg-en-proceso';
    default:
      return 'seg-sin-informacion';
  }
}

export function claseClima(valor: ClimaSocial | string | null | undefined): string {
  switch (climaSocialDe(valor)) {
    case 'alineado':
      return 'clima-alineado';
    case 'tension_latente':
      return 'clima-tension';
    case 'cuestionado':
      return 'clima-cuestionado';
    default:
      return 'clima-sin-dato';
  }
}

export function etiquetaCadencia(
  clase: ClaseCompromiso,
  cadenciaMeses: number | null,
  cadenciaDias: number | null,
): string {
  if (clase === 'accion_sensible') {
    const dias = cadenciaDias ?? 21;
    return `Cada ${dias} día${dias === 1 ? '' : 's'}`;
  }
  const meses = cadenciaMeses ?? 1;
  return `Cada ${meses} mes${meses === 1 ? '' : 'es'}`;
}

export function textoAlertaActualizacion(compromiso: {
  clase: ClaseCompromiso;
  alertaActualizacion: boolean;
  diasSinActualizacion: number | null;
  cadenciaMeses: number | null;
  cadenciaDias: number | null;
}): string {
  if (!compromiso.alertaActualizacion) {
    return compromiso.diasSinActualizacion === null
      ? 'Sin actualizaciones registradas'
      : `Actualizado hace ${compromiso.diasSinActualizacion} día${compromiso.diasSinActualizacion === 1 ? '' : 's'}`;
  }
  if (compromiso.clase === 'accion_sensible') {
    const dias = compromiso.cadenciaDias ?? 21;
    return `Alerta de ${dias} días sin movimiento`;
  }
  return `Cadencia vencida (${etiquetaCadencia(compromiso.clase, compromiso.cadenciaMeses, compromiso.cadenciaDias)})`;
}

/* ------------------------------------------------------------------ */
/* Diff                                                                */
/* ------------------------------------------------------------------ */

export type DiffCambio = {
  tipo: string;
  texto: string;
};

export type DiffCampo = {
  campo: string;
  valorAnterior: string | null;
  valorPropuesto: string | null;
  resumen: string | null;
  cambios: DiffCambio[];
};

export type DiffResumen = {
  resumen: string | null;
  campos: DiffCampo[];
  cambios: DiffCambio[];
};

function aDiffCambio(bruto: unknown): DiffCambio {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    tipo: texto(registro, ['tipo']) ?? 'igual',
    texto: texto(registro, ['texto']) ?? '',
  };
}

function aDiffCampo(bruto: unknown): DiffCampo {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    campo: texto(registro, ['campo']) ?? '',
    valorAnterior: texto(registro, ['valorAnterior', 'valor_anterior']),
    valorPropuesto: texto(registro, ['valorPropuesto', 'valor_propuesto']),
    resumen: texto(registro, ['resumen']),
    cambios: lista(registro, ['cambios']).map(aDiffCambio),
  };
}

export function aDiff(bruto: unknown): DiffResumen {
  if (!esRegistro(bruto)) return { resumen: null, campos: [], cambios: [] };
  return {
    resumen: texto(bruto, ['resumen']),
    campos: lista(bruto, ['campos']).map(aDiffCampo),
    cambios: lista(bruto, ['cambios']).map(aDiffCambio),
  };
}

/* ------------------------------------------------------------------ */
/* Cortes, vínculos, hitos                                             */
/* ------------------------------------------------------------------ */

export type ActualizacionCorte = {
  id: string;
  compromisoId: string | null;
  version: number;
  estadoSeguimiento: EstadoSeguimiento;
  titulo: string | null;
  descripcionInicial: string | null;
  descripcionActual: string | null;
  fuenteTipo: FuenteTipo | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  cadenciaMeses: number | null;
  cadenciaDias: number | null;
  madurezProbatoria: MadurezProbatoria | null;
  climaSocial: ClimaSocial | null;
  climaSocialNota: string | null;
  hashContenido: string | null;
  origen: OrigenActualizacion | string;
  propuestaId: string | null;
  idempotencyKey: string | null;
  nota: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
  nivelClasificacion: number;
};

export function aActualizacionCorte(bruto: unknown): ActualizacionCorte {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    version: numero(registro, ['version']) ?? 1,
    estadoSeguimiento: estadoSeguimientoDe(
      texto(registro, ['estadoSeguimiento', 'estado_seguimiento']),
    ),
    titulo: texto(registro, ['titulo']),
    descripcionInicial: texto(registro, ['descripcionInicial', 'descripcion_inicial']),
    descripcionActual: texto(registro, ['descripcionActual', 'descripcion_actual']),
    fuenteTipo: fuenteTipoDe(texto(registro, ['fuenteTipo', 'fuente_tipo'])),
    fuenteActualizacion: texto(registro, ['fuenteActualizacion', 'fuente_actualizacion']),
    documentoFuenteId: texto(registro, ['documentoFuenteId', 'documento_fuente_id']),
    cadenciaMeses: numero(registro, ['cadenciaMeses', 'cadencia_meses']),
    cadenciaDias: numero(registro, ['cadenciaDias', 'cadencia_dias']),
    madurezProbatoria: madurezProbatoriaDe(
      texto(registro, ['madurezProbatoria', 'madurez_probatoria']),
    ),
    climaSocial: climaSocialDe(texto(registro, ['climaSocial', 'clima_social'])),
    climaSocialNota: texto(registro, ['climaSocialNota', 'clima_social_nota']),
    hashContenido: texto(registro, ['hashContenido', 'hash_contenido']),
    origen: texto(registro, ['origen']) ?? 'manual',
    propuestaId: texto(registro, ['propuestaId', 'propuesta_id']),
    idempotencyKey: texto(registro, ['idempotencyKey', 'idempotency_key']),
    nota: texto(registro, ['nota']),
    creadoPor: texto(registro, ['creadoPor', 'creado_por']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
    nivelClasificacion: numero(registro, ['nivelClasificacion', 'nivel_clasificacion']) ?? 2,
  };
}

export type VinculoOtro = {
  id: string;
  codigo: string;
  clase: ClaseCompromiso;
  titulo: string | null;
  estadoSeguimiento: EstadoSeguimiento;
};

export type Vinculo = {
  id: string;
  tipo: VinculoTipo;
  direccion: 'saliente' | 'entrante';
  otro: VinculoOtro;
  nota: string | null;
  creadoEn: string | null;
};

export function aVinculo(bruto: unknown): Vinculo {
  const registro = esRegistro(bruto) ? bruto : {};
  const otroCrudo = esRegistro(leer(registro, ['otro'])) ? (leer(registro, ['otro']) as Registro) : {};
  return {
    id: texto(registro, ['id']) ?? '',
    tipo: vinculoTipoDe(texto(registro, ['tipo'])),
    direccion: texto(registro, ['direccion']) === 'entrante' ? 'entrante' : 'saliente',
    otro: {
      id: texto(otroCrudo, ['id']) ?? '',
      codigo: texto(otroCrudo, ['codigo']) ?? 'Sin código',
      clase: claseDe(texto(otroCrudo, ['clase'])),
      titulo: texto(otroCrudo, ['titulo']),
      estadoSeguimiento: estadoSeguimientoDe(
        texto(otroCrudo, ['estadoSeguimiento', 'estado_seguimiento']),
      ),
    },
    nota: texto(registro, ['nota']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
  };
}

export type HitoHistoricoItem = {
  id: string;
  fechaCorte: string | null;
  estado: string | null;
  observacion: string | null;
  descripcion: string | null;
  registradoPor: string | null;
  registradoPorNombre: string | null;
  registradoEn: string | null;
  madurezProbatoria: MadurezProbatoria | null;
  fuenteTipo: FuenteTipo | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
};

export function aHitoHistorico(bruto: unknown): HitoHistoricoItem {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    fechaCorte: texto(registro, ['fechaCorte', 'fecha_corte']),
    estado: texto(registro, ['estado']),
    observacion: texto(registro, ['observacion']),
    descripcion: texto(registro, ['descripcion']),
    registradoPor: texto(registro, ['registradoPor', 'registrado_por']),
    registradoPorNombre: texto(registro, ['registradoPorNombre', 'registrado_por_nombre']),
    registradoEn: texto(registro, ['registradoEn', 'registrado_en']),
    madurezProbatoria: madurezProbatoriaDe(
      texto(registro, ['madurezProbatoria', 'madurez_probatoria']),
    ),
    fuenteTipo: fuenteTipoDe(texto(registro, ['fuenteTipo', 'fuente_tipo'])),
    fuenteActualizacion: texto(registro, ['fuenteActualizacion', 'fuente_actualizacion']),
    documentoFuenteId: texto(registro, ['documentoFuenteId', 'documento_fuente_id']),
  };
}

export type HitoSeguimiento = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  estado: string;
  terminal: boolean;
  responsableTexto: string | null;
  unidad: string | null;
  madurezProbatoria: MadurezProbatoria | null;
  fuenteTipo: FuenteTipo | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  actualizadoEn: string | null;
  actualizadoPorNombre: string | null;
  historial: HitoHistoricoItem[];
};

export function aHitoSeguimiento(bruto: unknown): HitoSeguimiento {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    codigo: texto(registro, ['codigo']),
    descripcion: texto(registro, ['descripcion']),
    estado: texto(registro, ['estado']) ?? 'Pendiente',
    terminal: booleano(registro, ['terminal']),
    responsableTexto: texto(registro, ['responsableTexto', 'responsable_texto']),
    unidad: texto(registro, ['unidad']),
    madurezProbatoria: madurezProbatoriaDe(
      texto(registro, ['madurezProbatoria', 'madurez_probatoria']),
    ),
    fuenteTipo: fuenteTipoDe(texto(registro, ['fuenteTipo', 'fuente_tipo'])),
    fuenteActualizacion: texto(registro, ['fuenteActualizacion', 'fuente_actualizacion']),
    documentoFuenteId: texto(registro, ['documentoFuenteId', 'documento_fuente_id']),
    actualizadoEn: texto(registro, ['actualizadoEn', 'actualizado_en']),
    actualizadoPorNombre: texto(registro, ['actualizadoPorNombre', 'actualizado_por_nombre']),
    historial: lista(registro, ['historial', 'historico']).map(aHitoHistorico),
  };
}

/* ------------------------------------------------------------------ */
/* Propuestas, conflictos, mediación, IA y mensaje de retorno          */
/* ------------------------------------------------------------------ */

export type Propuesta = {
  id: string;
  compromisoId: string | null;
  areaId: number | null;
  area: string | null;
  areaTexto: string | null;
  corteId: string | null;
  versionBase: number | null;
  estado: string;
  diff: DiffResumen;
  textoAnterior: string | null;
  textoPropuesto: string | null;
  reportadoPor: string | null;
  reportadoPorCargo: string | null;
  creadoEn: string | null;
  conflictoId: string | null;
  /** Llegó después de otra versión del área (migración 115). */
  esTardia: boolean;
};

export function aPropuesta(bruto: unknown): Propuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    areaId: numero(registro, ['areaId', 'area_id']),
    area: texto(registro, ['area', 'areaSiglas', 'area_siglas']),
    areaTexto: texto(registro, ['areaTexto', 'area_texto']),
    corteId: texto(registro, ['corteId', 'corte_id']),
    versionBase: numero(registro, ['versionBase', 'version_base']),
    estado: texto(registro, ['estado']) ?? 'pendiente',
    diff: aDiff(leer(registro, ['diff'])),
    textoAnterior: texto(registro, ['textoAnterior', 'texto_anterior']),
    textoPropuesto: texto(registro, ['textoPropuesto', 'texto_propuesto']),
    reportadoPor: texto(registro, ['reportadoPor', 'reportado_por']),
    reportadoPorCargo: texto(registro, ['reportadoPorCargo', 'reportado_por_cargo']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
    conflictoId: texto(registro, ['conflictoId', 'conflicto_id']),
    esTardia: booleano(registro, ['esTardia', 'es_tardia']),
  };
}

export type DiscrepanciaVersion = {
  area: string | null;
  propuestaId: string | null;
  texto: string | null;
  fuente: string | null;
  fecha: string | null;
};

export type Discrepancia = {
  campo: string;
  versiones: DiscrepanciaVersion[];
};

export type InteresArea = {
  areaId: number | null;
  area: string | null;
  interes: string | null;
  restriccion: string | null;
  fuente: string | null;
  fecha: string | null;
  propuestaId: string | null;
};

export type Conflicto = {
  id: string;
  compromisoId: string | null;
  estado: string;
  tipo: string | null;
  propuestaIds: string[];
  discrepancias: Discrepancia[];
  intereses: InteresArea[];
  preguntas: string[];
  sintesis: string | null;
  sintesisPropuesta: Record<string, string>;
  modelo: string | null;
  generadoEn: string | null;
  creadoEn: string | null;
};

function aDiscrepancia(bruto: unknown): Discrepancia {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    campo: texto(registro, ['campo']) ?? '',
    versiones: lista(registro, ['versiones']).map((item) => {
      const version = esRegistro(item) ? item : {};
      return {
        area: texto(version, ['area']),
        propuestaId: texto(version, ['propuestaId', 'propuesta_id']),
        texto: texto(version, ['texto']),
        fuente: texto(version, ['fuente']),
        fecha: texto(version, ['fecha']),
      };
    }),
  };
}

function aInteresArea(bruto: unknown): InteresArea {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    areaId: numero(registro, ['areaId', 'area_id']),
    area: texto(registro, ['area']),
    interes: texto(registro, ['interes']),
    restriccion: texto(registro, ['restriccion']),
    fuente: texto(registro, ['fuente']),
    fecha: texto(registro, ['fecha']),
    propuestaId: texto(registro, ['propuestaId', 'propuesta_id']),
  };
}

function aSintesisPropuesta(bruto: unknown): Record<string, string> {
  if (!esRegistro(bruto)) return {};
  const resultado: Record<string, string> = {};
  for (const [clave, valor] of Object.entries(bruto)) {
    if (typeof valor === 'string') resultado[clave] = valor;
  }
  return resultado;
}

export function aConflicto(bruto: unknown): Conflicto {
  const registro = esRegistro(bruto) ? bruto : {};
  const propuestaIds = lista(registro, ['propuestaIds', 'propuesta_ids'])
    .map((item) => (typeof item === 'string' ? item : ''))
    .filter(Boolean);
  return {
    id: texto(registro, ['id', 'conflictoId', 'conflicto_id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    estado: texto(registro, ['estado']) ?? 'abierto',
    tipo: texto(registro, ['tipo']),
    propuestaIds,
    discrepancias: lista(registro, ['discrepancias']).map(aDiscrepancia),
    intereses: lista(registro, ['intereses']).map(aInteresArea),
    preguntas: lista(registro, ['preguntas'])
      .map((item) => (typeof item === 'string' ? item : ''))
      .filter(Boolean),
    sintesis: texto(registro, ['sintesis']),
    sintesisPropuesta: aSintesisPropuesta(leer(registro, ['sintesisPropuesta', 'sintesis_propuesta'])),
    modelo: texto(registro, ['modelo']),
    generadoEn: texto(registro, ['generadoEn', 'generado_en']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
  };
}

export type IaCita = {
  texto: string;
  fuente: string | null;
  documentoId: string | null;
  offset: number | null;
};

export type IaCampoPropuesta = {
  campo: string;
  valorAnterior: string | null;
  valorPropuesto: string | null;
  diff: DiffResumen;
  confianza: string | null;
  citas: IaCita[];
  requiereFuente: boolean;
  sinEvidencia: boolean;
  bloqueado: boolean;
};

export type IaPropuesta = {
  propuestaId: string;
  tipo: string;
  politicaFuente: PoliticaFuente;
  propuestas: IaCampoPropuesta[];
  modelo: string | null;
  generadoEn: string | null;
};

function aIaCita(bruto: unknown): IaCita {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    texto: texto(registro, ['texto']) ?? '',
    fuente: texto(registro, ['fuente']),
    documentoId: texto(registro, ['documentoId', 'documento_id']),
    offset: numero(registro, ['offset']),
  };
}

function aIaCampoPropuesta(bruto: unknown): IaCampoPropuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    campo: texto(registro, ['campo']) ?? '',
    valorAnterior: texto(registro, ['valorAnterior', 'valor_anterior']),
    valorPropuesto: texto(registro, ['valorPropuesto', 'valor_propuesto']),
    diff: aDiff(leer(registro, ['diff'])),
    confianza: texto(registro, ['confianza']),
    citas: lista(registro, ['citas']).map(aIaCita),
    requiereFuente: booleano(registro, ['requiereFuente', 'requiere_fuente']),
    sinEvidencia: booleano(registro, ['sinEvidencia', 'sin_evidencia']),
    bloqueado: booleano(registro, ['bloqueado']),
  };
}

export type IaExtraccionAlta = {
  extraccionId: string;
  clase: ClaseCompromiso;
  politicaFuente: PoliticaFuente;
  propuestas: IaCampoPropuesta[];
  modelo: string;
  generadoEn: string | null;
};

export function aIaExtraccionAlta(bruto: unknown): IaExtraccionAlta {
  const registro = esRegistro(bruto) ? bruto : {};
  const base = aIaPropuesta(registro);
  return {
    extraccionId: texto(registro, ['extraccionId', 'extraccion_id', 'id']) ?? '',
    clase: claseDe(texto(registro, ['clase']) ?? 'compromiso'),
    politicaFuente: base.politicaFuente,
    propuestas: base.propuestas,
    modelo: base.modelo ?? '',
    generadoEn: base.generadoEn,
  };
}

export function aIaPropuesta(bruto: unknown): IaPropuesta {
  const registro = esRegistro(bruto) ? bruto : {};
  const politicaCruda = esRegistro(leer(registro, ['politicaFuente', 'politica_fuente']))
    ? (leer(registro, ['politicaFuente', 'politica_fuente']) as Registro)
    : {};
  const clase = claseDe(texto(politicaCruda, ['clase']));
  const base = politicaFuenteDe(clase);
  return {
    propuestaId: texto(registro, ['propuestaId', 'propuesta_id']) ?? '',
    tipo: texto(registro, ['tipo']) ?? 'actualizacion',
    politicaFuente: {
      clase,
      requiereFuente:
        leer(politicaCruda, ['requiereFuente', 'requiere_fuente']) === undefined
          ? base.requiereFuente
          : booleano(politicaCruda, ['requiereFuente', 'requiere_fuente']),
      mensaje: texto(politicaCruda, ['mensaje']) ?? base.mensaje,
    },
    propuestas: lista(registro, ['propuestas']).map(aIaCampoPropuesta),
    modelo: texto(registro, ['modelo']),
    generadoEn: texto(registro, ['generadoEn', 'generado_en']),
  };
}

export type MensajeRetorno = {
  mensaje: string;
  fuentes: string[];
  siguientePaso: string | null;
  modelo: string | null;
  generadoEn: string | null;
};

export function aMensajeRetorno(bruto: unknown): MensajeRetorno {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    mensaje: texto(registro, ['mensaje']) ?? '',
    fuentes: lista(registro, ['fuentes'])
      .map((item) => (typeof item === 'string' ? item : ''))
      .filter(Boolean),
    siguientePaso: texto(registro, ['siguientePaso', 'siguiente_paso']),
    modelo: texto(registro, ['modelo']),
    generadoEn: texto(registro, ['generadoEn', 'generado_en']),
  };
}

/* ------------------------------------------------------------------ */
/* Enlaces externos y formulario público multisectorial                */
/* ------------------------------------------------------------------ */

export type EnlaceExterno = {
  id: string;
  token: string | null;
  url: string | null;
  titulo: string | null;
  clase: ClaseCompromiso;
  tipo: string | null;
  mesaId: string | null;
  areaId: number | null;
  permitePropuestas: boolean;
  camposPermitidos: string[];
  creadoEn: string | null;
  expiraEn: string | null;
  activo: boolean;
};

export function aEnlaceExterno(bruto: unknown): EnlaceExterno {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    token: texto(registro, ['token']),
    url: texto(registro, ['url']),
    titulo: texto(registro, ['titulo']),
    clase: claseDe(texto(registro, ['clase'])),
    tipo: texto(registro, ['tipo']),
    mesaId: texto(registro, ['mesaId', 'mesa_id']),
    areaId: numero(registro, ['areaId', 'area_id']),
    permitePropuestas: booleano(registro, ['permitePropuestas', 'permite_propuestas']),
    camposPermitidos: lista(registro, ['camposPermitidos', 'campos_permitidos'])
      .map((item) => (typeof item === 'string' ? item : ''))
      .filter(Boolean),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
    expiraEn: texto(registro, ['expiraEn', 'expira_en']),
    activo: booleano(registro, ['activo']),
  };
}

export type CompromisoPublicoMultisectorial = {
  id: string;
  codigo: string;
  titulo: string | null;
  descripcionInicial: string | null;
  descripcionActual: string | null;
  estadoSeguimiento: EstadoSeguimiento;
  fuenteActualizacion: string | null;
  climaSocial: ClimaSocial | null;
  madurezProbatoria: MadurezProbatoria | null;
  fechaUltimaActualizacion: string | null;
  version: number;
  ultimoCorte: { id: string | null; version: number | null; creadoEn: string | null } | null;
};

export type ModoFormulario = 'completo' | 'minimo';

export function modoFormularioDe(valor: unknown): ModoFormulario {
  const clave = normalizarClave(typeof valor === 'string' ? valor : null);
  if (clave === 'minimo' || clave === 'minima' || clave === 'compacto') return 'minimo';
  return 'completo';
}

export type FormularioPublicoMultisectorial = {
  formulario: {
    id: string;
    titulo: string;
    clase: ClaseCompromiso;
    tipo: string;
    modo: ModoFormulario;
    creadoEn: string | null;
    expiraEn: string | null;
    area: { id: number | null; siglas: string | null; nombre: string | null } | null;
    mesa: { id: string | null; codigo: string | null; titulo: string | null } | null;
    camposPermitidos: string[];
  };
  compromisos: CompromisoPublicoMultisectorial[];
  total: number;
};

export function aFormularioPublicoMultisectorial(
  bruto: unknown,
): FormularioPublicoMultisectorial {
  const registro = esRegistro(bruto) ? bruto : {};
  const formularioCrudo = esRegistro(leer(registro, ['formulario']))
    ? (leer(registro, ['formulario']) as Registro)
    : {};
  const areaCruda = esRegistro(leer(formularioCrudo, ['area']))
    ? (leer(formularioCrudo, ['area']) as Registro)
    : null;
  const mesaCruda = esRegistro(leer(formularioCrudo, ['mesa']))
    ? (leer(formularioCrudo, ['mesa']) as Registro)
    : null;

  return {
    formulario: {
      id: texto(formularioCrudo, ['id']) ?? '',
      titulo: texto(formularioCrudo, ['titulo']) ?? 'Formulario de compromisos',
      clase: claseDe(texto(formularioCrudo, ['clase'])),
      tipo: texto(formularioCrudo, ['tipo']) ?? 'avance',
      modo: modoFormularioDe(leer(formularioCrudo, ['modo'])),
      creadoEn: texto(formularioCrudo, ['creadoEn', 'creado_en']),
      expiraEn: texto(formularioCrudo, ['expiraEn', 'expira_en']),
      area: areaCruda
        ? {
            id: numero(areaCruda, ['id']),
            siglas: texto(areaCruda, ['siglas']),
            nombre: texto(areaCruda, ['nombre']),
          }
        : null,
      mesa: mesaCruda
        ? {
            id: texto(mesaCruda, ['id']),
            codigo: texto(mesaCruda, ['codigo']),
            titulo: texto(mesaCruda, ['titulo']),
          }
        : null,
      camposPermitidos: lista(formularioCrudo, ['camposPermitidos', 'campos_permitidos'])
        .map((item) => (typeof item === 'string' ? item : ''))
        .filter(Boolean),
    },
    compromisos: lista(registro, ['compromisos']).map((item) => {
      const fila = esRegistro(item) ? item : {};
      const corteCrudo = esRegistro(leer(fila, ['ultimoCorte', 'ultimo_corte']))
        ? (leer(fila, ['ultimoCorte', 'ultimo_corte']) as Registro)
        : null;
      return {
        id: texto(fila, ['id']) ?? '',
        codigo: texto(fila, ['codigo']) ?? 'Sin código',
        titulo: texto(fila, ['titulo']),
        descripcionInicial: texto(fila, ['descripcionInicial', 'descripcion_inicial']),
        descripcionActual: texto(fila, ['descripcionActual', 'descripcion_actual']),
        estadoSeguimiento: estadoSeguimientoDe(
          texto(fila, ['estadoSeguimiento', 'estado_seguimiento']),
        ),
        fuenteActualizacion: texto(fila, ['fuenteActualizacion', 'fuente_actualizacion']),
        climaSocial: climaSocialDe(texto(fila, ['climaSocial', 'clima_social'])),
        madurezProbatoria: madurezProbatoriaDe(
          texto(fila, ['madurezProbatoria', 'madurez_probatoria']),
        ),
        fechaUltimaActualizacion: texto(fila, [
          'fechaUltimaActualizacion',
          'fecha_ultima_actualizacion',
        ]),
        version: numero(fila, ['version']) ?? 1,
        ultimoCorte: corteCrudo
          ? {
              id: texto(corteCrudo, ['id']),
              version: numero(corteCrudo, ['version']),
              creadoEn: texto(corteCrudo, ['creadoEn', 'creado_en']),
            }
          : null,
      };
    }),
    total: numero(registro, ['total']) ?? 0,
  };
}

export type PropuestaPublicaResultado = {
  id: string;
  compromisoId: string;
  areaId: number | null;
  corteId: string | null;
  estado: string;
  diff: DiffResumen;
  conflictoId: string | null;
};

export type RespuestaPropuestaPublica = {
  ok: boolean;
  propuestas: PropuestaPublicaResultado[];
  conflictos: Conflicto[];
};

export function aRespuestaPropuestaPublica(bruto: unknown): RespuestaPropuestaPublica {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    ok: booleano(registro, ['ok']),
    propuestas: lista(registro, ['propuestas']).map((item) => {
      const fila = esRegistro(item) ? item : {};
      return {
        id: texto(fila, ['id']) ?? '',
        compromisoId: texto(fila, ['compromisoId', 'compromiso_id']) ?? '',
        areaId: numero(fila, ['areaId', 'area_id']),
        corteId: texto(fila, ['corteId', 'corte_id']),
        estado: texto(fila, ['estado']) ?? 'pendiente',
        diff: aDiff(leer(fila, ['diff'])),
        conflictoId: texto(fila, ['conflictoId', 'conflicto_id']),
      };
    }),
    conflictos: lista(registro, ['conflictos']).map(aConflicto),
  };
}

export type RespuestaActualizacion = {
  compromiso: Record<string, unknown> | null;
  actualizacion: ActualizacionCorte | null;
  sinCambios: boolean;
  idempotente: boolean;
};

export function aRespuestaActualizacion(bruto: unknown): RespuestaActualizacion {
  const registro = esRegistro(bruto) ? bruto : {};
  const compromisoCrudo = leer(registro, ['compromiso']);
  const actualizacionCruda = leer(registro, ['actualizacion']);
  return {
    compromiso: esRegistro(compromisoCrudo) ? (compromisoCrudo as Record<string, unknown>) : null,
    actualizacion: esRegistro(actualizacionCruda)
      ? aActualizacionCorte(actualizacionCruda)
      : null,
    sinCambios: booleano(registro, ['sinCambios', 'sin_cambios']),
    idempotente: booleano(registro, ['idempotente']),
  };
}

/**
 * Forma mínima que necesita el formulario reutilizable de actualización.
 * La cumplen tanto el `Compromiso` interno como el compromiso público
 * multisectorial, sin obligar a inventar campos que la vista pública no expone.
 */
export type CompromisoActualizable = {
  id?: string;
  codigo?: string | null;
  titulo?: string | null;
  accion?: string | null;
  clase?: ClaseCompromiso | string | null;
  descripcionInicial?: string | null;
  descripcionActual?: string | null;
  /* Campos canónicos editables por `PATCH /v1/commitments/{id}` */
  tipo?: string | null;
  unidad?: string | null;
  clasificacionAlcance?: string | null;
  formalVerbal?: string | null;
  asumidoMinistro?: boolean | null;
  nivelGobierno?: string | null;
  alcance?: string | null;
  puntoFocalUsuarioId?: string | null;
  puntoFocalTexto?: string | null;
  puntoFocal?: string | null;
  evidenciaUri?: string | null;
  priorizado?: boolean | null;
  clasificacion?: number | null;
  estadoSeguimiento?: EstadoSeguimiento | string | null;
  fuenteTipo?: FuenteTipo | string | null;
  fuenteActualizacion?: string | null;
  documentoFuenteId?: string | null;
  cadenciaMeses?: number | null;
  cadenciaDias?: number | null;
  madurezProbatoria?: MadurezProbatoria | string | null;
  climaSocial?: ClimaSocial | string | null;
  climaSocialNota?: string | null;
  version?: number | null;
  esLegado?: boolean | null;
  alertaActualizacion?: boolean | null;
  diasSinActualizacion?: number | null;
  fechaUltimaActualizacion?: string | null;
  /* Extensiones internas (migración 115) */
  respaldoDirectivo?: RespaldoDirectivo | string | null;
  requerimientoOficio?: string | null;
  requerimientoFecha?: string | null;
  requerimientoDestinatario?: string | null;
  causaRaiz?: string | null;
  medidaPreventiva?: string | null;
  riesgoRecurrencia?: RiesgoRecurrencia | string | null;
  proximaRevisionRecurrencia?: string | null;
  resultadosIntangibles?: string | null;
  evidenciaRecepcionSocial?: string | null;
  expectativaConfianza?: ExpectativaConfianza | string | number | null;
  percepcionActores?: PercepcionActores | string | null;
  percepcionActoresNota?: string | null;
  legitimidadTerritorial?: string | null;
  bloqueoCronico?: boolean | null;
  cumplidoEnPapel?: boolean | null;
  riesgoPolitico?: RiesgoPolitico | string | null;
  legitimidad?: Legitimidad | string | null;
  calidadRespuesta?: CalidadRespuesta | string | null;
  esTardia?: boolean | null;
  climaHistorial?: readonly ClimaHistorialItem[] | null;
};

/** Campos que el formulario público puede proponer por defecto. */
export const CAMPOS_PROPUESTA_MULTISECTORIAL = [
  'descripcionActual',
  'fuenteActualizacion',
  'climaSocial',
  'madurezProbatoria',
] as const;

/** Etiqueta legible de un campo del diff o de una propuesta. */
export function etiquetaCampo(campo: string): string {
  const mapa: Record<string, string> = {
    accion: 'Acción / compromiso',
    titulo: 'Título',
    tipo: 'Tipo de compromiso',
    unidad: 'Unidad / área',
    clasificacionAlcance: 'Clasificación del alcance',
    formalVerbal: 'Carácter del compromiso',
    asumidoMinistro: 'Asumido por el Señor Ministro',
    nivelGobierno: 'Nivel de gobierno',
    alcance: 'Alcance geográfico',
    puntoFocalTexto: 'Punto focal',
    evidenciaUri: 'Medios de verificación',
    priorizado: 'Priorizado',
    mesa: 'Mesa / espacio de diálogo',
    descripcionInicial: 'Descripción inicial',
    descripcionActual: 'Descripción actual',
    estadoSeguimiento: 'Estado de seguimiento',
    fuenteTipo: 'Tipo de fuente',
    fuenteActualizacion: 'Fuente',
    documentoFuenteId: 'Documento fuente',
    cadenciaMeses: 'Cadencia (meses)',
    cadenciaDias: 'Cadencia (días)',
    madurezProbatoria: 'Madurez probatoria',
    climaSocial: 'Clima social',
    climaSocialNota: 'Nota de clima social',
    respaldoDirectivo: 'Respaldo directivo',
    requerimientoOficio: 'Oficio de requerimiento',
    requerimientoFecha: 'Fecha del requerimiento',
    requerimientoDestinatario: 'Destinatario del requerimiento',
    causaRaiz: 'Causa raíz',
    medidaPreventiva: 'Medida preventiva',
    riesgoRecurrencia: 'Riesgo de recurrencia',
    proximaRevisionRecurrencia: 'Próxima revisión de recurrencia',
    resultadosIntangibles: 'Resultados intangibles',
    evidenciaRecepcionSocial: 'Evidencia de recepción social',
    expectativaConfianza: 'Expectativa / confianza',
    percepcionActores: 'Percepción de actores',
    percepcionActoresNota: 'Nota de percepción de actores',
    legitimidadTerritorial: 'Legitimidad territorial',
  };
  return mapa[campo] ?? campo.replace(/([a-z])([A-Z])/g, '$1 $2');
}

/* ------------------------------------------------------------------ */
/* Extensiones internas (migración 115)                                */
/* ------------------------------------------------------------------ */

export type RespaldoDirectivo = 'ninguno' | 'sectorista' | 'direccion' | 'alta_direccion';

export const RESPALDOS_DIRECTIVOS: readonly OpcionSeguimiento<RespaldoDirectivo>[] = [
  { valor: 'ninguno', etiqueta: 'Sin respaldo' },
  { valor: 'sectorista', etiqueta: 'Sectorista' },
  { valor: 'direccion', etiqueta: 'Dirección OAIPCS' },
  { valor: 'alta_direccion', etiqueta: 'Alta Dirección' },
];

export function respaldoDirectivoDe(valor: string | null | undefined): RespaldoDirectivo {
  const clave = normalizarClave(valor);
  if (clave === 'sectorista') return 'sectorista';
  if (clave === 'direccion' || clave === 'direccion_oaipcs') return 'direccion';
  if (clave === 'alta_direccion' || clave === 'altadireccion') return 'alta_direccion';
  return 'ninguno';
}

export function etiquetaRespaldoDirectivo(
  valor: RespaldoDirectivo | string | null | undefined,
): string {
  const respaldo = respaldoDirectivoDe(valor);
  return (
    RESPALDOS_DIRECTIVOS.find((opcion) => opcion.valor === respaldo)?.etiqueta ?? 'Sin respaldo'
  );
}

export function claseRespaldoDirectivo(
  valor: RespaldoDirectivo | string | null | undefined,
): string {
  switch (respaldoDirectivoDe(valor)) {
    case 'alta_direccion':
      return 'respaldo-alta';
    case 'direccion':
      return 'respaldo-direccion';
    case 'sectorista':
      return 'respaldo-sectorista';
    default:
      return 'respaldo-ninguno';
  }
}

export type PercepcionActores = 'favorable' | 'neutra' | 'desfavorable';

export const PERCEPCIONES_ACTORES: readonly OpcionSeguimiento<PercepcionActores>[] = [
  { valor: 'favorable', etiqueta: 'Favorable' },
  { valor: 'neutra', etiqueta: 'Neutra' },
  { valor: 'desfavorable', etiqueta: 'Desfavorable' },
];

export function percepcionActoresDe(
  valor: string | null | undefined,
): PercepcionActores | null {
  const clave = normalizarClave(valor);
  if (!clave) return null;
  if (clave === 'favorable' || clave === 'positiva' || clave === 'positivo') return 'favorable';
  if (clave === 'neutra' || clave === 'neutro') return 'neutra';
  if (clave === 'desfavorable' || clave === 'negativa' || clave === 'negativo') {
    return 'desfavorable';
  }
  return null;
}

export function etiquetaPercepcionActores(
  valor: PercepcionActores | string | null | undefined,
): string {
  const percepcion = percepcionActoresDe(valor);
  if (!percepcion) return 'Sin percepción registrada';
  return (
    PERCEPCIONES_ACTORES.find((opcion) => opcion.valor === percepcion)?.etiqueta ?? percepcion
  );
}

export function clasePercepcionActores(
  valor: PercepcionActores | string | null | undefined,
): string {
  switch (percepcionActoresDe(valor)) {
    case 'favorable':
      return 'percepcion-favorable';
    case 'neutra':
      return 'percepcion-neutra';
    case 'desfavorable':
      return 'percepcion-desfavorable';
    default:
      return 'percepcion-sin-dato';
  }
}

export type ExpectativaConfianza = 'alta' | 'media' | 'baja';

export const EXPECTATIVAS_CONFIANZA: readonly OpcionSeguimiento<ExpectativaConfianza>[] = [
  { valor: 'alta', etiqueta: 'Alta' },
  { valor: 'media', etiqueta: 'Media' },
  { valor: 'baja', etiqueta: 'Baja' },
];

export function expectativaConfianzaDe(
  valor: string | number | null | undefined,
): ExpectativaConfianza | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    if (valor >= 4) return 'alta';
    if (valor >= 3) return 'media';
    return 'baja';
  }
  const clave = normalizarClave(typeof valor === 'string' ? valor : null);
  if (!clave) return null;
  if (clave === 'alta' || clave === 'alto' || clave === 'high' || clave === '5' || clave === '4') {
    return 'alta';
  }
  if (
    clave === 'media' ||
    clave === 'medio' ||
    clave === 'medium' ||
    clave === '3'
  ) {
    return 'media';
  }
  if (clave === 'baja' || clave === 'bajo' || clave === 'low' || clave === '2' || clave === '1') {
    return 'baja';
  }
  return null;
}

export function etiquetaExpectativaConfianza(
  valor: ExpectativaConfianza | string | number | null | undefined,
): string {
  const expectativa = expectativaConfianzaDe(valor);
  if (!expectativa) return 'Sin expectativa registrada';
  return (
    EXPECTATIVAS_CONFIANZA.find((opcion) => opcion.valor === expectativa)?.etiqueta ?? expectativa
  );
}

export function claseExpectativaConfianza(
  valor: ExpectativaConfianza | string | number | null | undefined,
): string {
  switch (expectativaConfianzaDe(valor)) {
    case 'alta':
      return 'expectativa-alta';
    case 'media':
      return 'expectativa-media';
    case 'baja':
      return 'expectativa-baja';
    default:
      return 'expectativa-sin-dato';
  }
}

export type Legitimidad = 'alta' | 'media' | 'baja';

export const LEGITIMIDADES: readonly OpcionSeguimiento<Legitimidad>[] = [
  { valor: 'alta', etiqueta: 'Legitimidad alta' },
  { valor: 'media', etiqueta: 'Legitimidad media' },
  { valor: 'baja', etiqueta: 'Legitimidad baja' },
];

export function legitimidadDe(valor: string | null | undefined): Legitimidad | null {
  const clave = normalizarClave(valor);
  if (!clave) return null;
  if (['alta', 'alto', 'verde', 'solida', 'solido', 'fuerte'].includes(clave)) return 'alta';
  if (['media', 'medio', 'ambar', 'amarillo', 'tension', 'latente'].includes(clave)) {
    return 'media';
  }
  if (
    ['baja', 'bajo', 'rojo', 'critica', 'critico', 'cuestionada', 'cuestionado'].includes(clave)
  ) {
    return 'baja';
  }
  return null;
}

export function etiquetaLegitimidad(
  valor: Legitimidad | string | null | undefined,
): string {
  const legitimidad = legitimidadDe(valor);
  if (!legitimidad) return 'Sin legitimidad registrada';
  return (
    LEGITIMIDADES.find((opcion) => opcion.valor === legitimidad)?.etiqueta ?? legitimidad
  );
}

export function claseLegitimidad(valor: Legitimidad | string | null | undefined): string {
  switch (legitimidadDe(valor)) {
    case 'alta':
      return 'legitimidad-alta';
    case 'media':
      return 'legitimidad-media';
    case 'baja':
      return 'legitimidad-baja';
    default:
      return 'legitimidad-sin-dato';
  }
}

export type CalidadRespuesta = 'sustantiva' | 'cosmetica' | 'sin_cambio';

export const CALIDADES_RESPUESTA: readonly OpcionSeguimiento<CalidadRespuesta>[] = [
  { valor: 'sustantiva', etiqueta: 'Respuesta sustantiva' },
  { valor: 'cosmetica', etiqueta: 'Posible cumplimiento cosmético' },
  { valor: 'sin_cambio', etiqueta: 'Sin cambio sustantivo' },
];

export function calidadRespuestaDe(
  valor: string | null | undefined,
): CalidadRespuesta | null {
  const clave = normalizarClave(valor);
  if (!clave) return null;
  if (['sustantiva', 'sustantivo', 'substantiva', 'substantivo', 'real'].includes(clave)) {
    return 'sustantiva';
  }
  if (['cosmetica', 'cosmetico', 'aparente', 'formal'].includes(clave)) return 'cosmetica';
  if (
    ['sin_cambio', 'sincambio', 'sin_cambios', 'sin_cambio_sustantivo', 'ninguno'].includes(clave)
  ) {
    return 'sin_cambio';
  }
  return null;
}

export function etiquetaCalidadRespuesta(
  valor: CalidadRespuesta | string | null | undefined,
): string {
  const calidad = calidadRespuestaDe(valor);
  if (!calidad) return 'Sin evaluación de calidad';
  return (
    CALIDADES_RESPUESTA.find((opcion) => opcion.valor === calidad)?.etiqueta ?? calidad
  );
}

export function claseCalidadRespuesta(
  valor: CalidadRespuesta | string | null | undefined,
): string {
  switch (calidadRespuestaDe(valor)) {
    case 'sustantiva':
      return 'calidad-sustantiva';
    case 'cosmetica':
      return 'calidad-cosmetica';
    case 'sin_cambio':
      return 'calidad-sin-cambio';
    default:
      return 'calidad-sin-dato';
  }
}

export type RiesgoNivel = 'alto' | 'medio' | 'bajo';
export type RiesgoRecurrencia = RiesgoNivel;
export type RiesgoPolitico = RiesgoNivel;

export const RIESGOS_NIVEL: readonly OpcionSeguimiento<RiesgoNivel>[] = [
  { valor: 'alto', etiqueta: 'Alto' },
  { valor: 'medio', etiqueta: 'Medio' },
  { valor: 'bajo', etiqueta: 'Bajo' },
];

export function riesgoNivelDe(
  valor: string | number | boolean | null | undefined,
): RiesgoNivel | null {
  if (typeof valor === 'boolean') return valor ? 'alto' : 'bajo';
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    if (valor >= 3) return 'alto';
    if (valor >= 2) return 'medio';
    return 'bajo';
  }
  const clave = normalizarClave(typeof valor === 'string' ? valor : null);
  if (!clave) return null;
  if (['alto', 'alta', 'high', 'critico', 'critica', 'rojo'].includes(clave)) return 'alto';
  if (['medio', 'media', 'medium', 'moderado', 'ambar'].includes(clave)) return 'medio';
  if (['bajo', 'baja', 'low', 'leve', 'verde'].includes(clave)) return 'bajo';
  return null;
}

export function riesgoRecurrenciaDe(
  valor: string | number | boolean | null | undefined,
): RiesgoRecurrencia | null {
  return riesgoNivelDe(valor);
}

export function riesgoPoliticoDe(
  valor: string | number | boolean | null | undefined,
): RiesgoPolitico | null {
  return riesgoNivelDe(valor);
}

export function etiquetaRiesgoNivel(
  valor: RiesgoNivel | string | number | boolean | null | undefined,
): string {
  const riesgo = riesgoNivelDe(valor);
  if (!riesgo) return 'Sin riesgo registrado';
  return RIESGOS_NIVEL.find((opcion) => opcion.valor === riesgo)?.etiqueta ?? riesgo;
}

export function claseRiesgoNivel(
  valor: RiesgoNivel | string | number | boolean | null | undefined,
): string {
  switch (riesgoNivelDe(valor)) {
    case 'alto':
      return 'riesgo-alto';
    case 'medio':
      return 'riesgo-medio';
    case 'bajo':
      return 'riesgo-bajo';
    default:
      return 'riesgo-sin-dato';
  }
}

export type EstadoAcuse = 'pendiente' | 'confirmado' | 'con_reservas';

export const ESTADOS_ACUSE: readonly OpcionSeguimiento<EstadoAcuse>[] = [
  { valor: 'pendiente', etiqueta: 'Pendiente' },
  { valor: 'confirmado', etiqueta: 'Confirmado' },
  { valor: 'con_reservas', etiqueta: 'Con reservas' },
];

export function estadoAcuseDe(valor: string | null | undefined): EstadoAcuse {
  const clave = normalizarClave(valor);
  if (clave === 'confirmado' || clave === 'confirmada') return 'confirmado';
  if (clave === 'con_reservas' || clave === 'conreservas' || clave === 'reservas') {
    return 'con_reservas';
  }
  return 'pendiente';
}

export function etiquetaEstadoAcuse(valor: EstadoAcuse | string | null | undefined): string {
  const estado = estadoAcuseDe(valor);
  return ESTADOS_ACUSE.find((opcion) => opcion.valor === estado)?.etiqueta ?? estado;
}

export function claseEstadoAcuse(valor: EstadoAcuse | string | null | undefined): string {
  switch (estadoAcuseDe(valor)) {
    case 'confirmado':
      return 'acuse-confirmado';
    case 'con_reservas':
      return 'acuse-reservas';
    default:
      return 'acuse-pendiente';
  }
}

export type EstadoDevolucion = 'enviado' | 'recibido' | 'respondido';

export const ESTADOS_DEVOLUCION: readonly OpcionSeguimiento<EstadoDevolucion>[] = [
  { valor: 'enviado', etiqueta: 'Enviado' },
  { valor: 'recibido', etiqueta: 'Recibido' },
  { valor: 'respondido', etiqueta: 'Respondido' },
];

export function estadoDevolucionDe(valor: string | null | undefined): EstadoDevolucion {
  const clave = normalizarClave(valor);
  if (clave === 'recibido' || clave === 'recibida') return 'recibido';
  if (clave === 'respondido' || clave === 'respondida') return 'respondido';
  return 'enviado';
}

export function etiquetaEstadoDevolucion(
  valor: EstadoDevolucion | string | null | undefined,
): string {
  const estado = estadoDevolucionDe(valor);
  return ESTADOS_DEVOLUCION.find((opcion) => opcion.valor === estado)?.etiqueta ?? estado;
}

export function claseEstadoDevolucion(
  valor: EstadoDevolucion | string | null | undefined,
): string {
  switch (estadoDevolucionDe(valor)) {
    case 'recibido':
      return 'devolucion-recibido';
    case 'respondido':
      return 'devolucion-respondido';
    default:
      return 'devolucion-enviado';
  }
}

export type CanalDevolucion = 'correo' | 'whatsapp' | 'reunion' | 'oficio' | 'otro';

export const CANALES_DEVOLUCION: readonly OpcionSeguimiento<CanalDevolucion>[] = [
  { valor: 'correo', etiqueta: 'Correo' },
  { valor: 'whatsapp', etiqueta: 'WhatsApp' },
  { valor: 'reunion', etiqueta: 'Reunión' },
  { valor: 'oficio', etiqueta: 'Oficio' },
  { valor: 'otro', etiqueta: 'Otro' },
];

export function canalDevolucionDe(valor: string | null | undefined): CanalDevolucion {
  const clave = normalizarClave(valor);
  if (clave === 'whatsapp') return 'whatsapp';
  if (clave === 'reunion' || clave === 'reunión') return 'reunion';
  if (clave === 'oficio') return 'oficio';
  if (clave === 'otro') return 'otro';
  return 'correo';
}

export function etiquetaCanalDevolucion(
  valor: CanalDevolucion | string | null | undefined,
): string {
  const canal = canalDevolucionDe(valor);
  return CANALES_DEVOLUCION.find((opcion) => opcion.valor === canal)?.etiqueta ?? canal;
}

export type EstadoSesionMediacion = 'convocada' | 'realizada' | 'cerrada' | 'cancelada';

export const ESTADOS_SESION_MEDIACION: readonly OpcionSeguimiento<EstadoSesionMediacion>[] = [
  { valor: 'convocada', etiqueta: 'Convocada' },
  { valor: 'realizada', etiqueta: 'Realizada' },
  { valor: 'cerrada', etiqueta: 'Cerrada' },
  { valor: 'cancelada', etiqueta: 'Cancelada' },
];

export function estadoSesionMediacionDe(
  valor: string | null | undefined,
): EstadoSesionMediacion {
  const clave = normalizarClave(valor);
  if (clave === 'realizada') return 'realizada';
  if (clave === 'cerrada') return 'cerrada';
  if (clave === 'cancelada') return 'cancelada';
  return 'convocada';
}

export function etiquetaEstadoSesionMediacion(
  valor: EstadoSesionMediacion | string | null | undefined,
): string {
  const estado = estadoSesionMediacionDe(valor);
  return (
    ESTADOS_SESION_MEDIACION.find((opcion) => opcion.valor === estado)?.etiqueta ?? estado
  );
}

export type EstadoConsentimiento = 'pendiente' | 'confirmado' | 'con_reservas' | 'rechazado';

export const ESTADOS_CONSENTIMIENTO: readonly OpcionSeguimiento<EstadoConsentimiento>[] = [
  { valor: 'pendiente', etiqueta: 'Pendiente' },
  { valor: 'confirmado', etiqueta: 'Confirmado' },
  { valor: 'con_reservas', etiqueta: 'Con reservas' },
  { valor: 'rechazado', etiqueta: 'Rechazado' },
];

export function estadoConsentimientoDe(
  valor: string | null | undefined,
): EstadoConsentimiento {
  const clave = normalizarClave(valor);
  if (clave === 'confirmado' || clave === 'confirmada') return 'confirmado';
  if (clave === 'con_reservas' || clave === 'conreservas' || clave === 'reservas') {
    return 'con_reservas';
  }
  if (clave === 'rechazado' || clave === 'rechazada') return 'rechazado';
  return 'pendiente';
}

export function etiquetaEstadoConsentimiento(
  valor: EstadoConsentimiento | string | null | undefined,
): string {
  const estado = estadoConsentimientoDe(valor);
  return (
    ESTADOS_CONSENTIMIENTO.find((opcion) => opcion.valor === estado)?.etiqueta ?? estado
  );
}

export function claseEstadoConsentimiento(
  valor: EstadoConsentimiento | string | null | undefined,
): string {
  switch (estadoConsentimientoDe(valor)) {
    case 'confirmado':
      return 'consentimiento-confirmado';
    case 'con_reservas':
      return 'consentimiento-reservas';
    case 'rechazado':
      return 'consentimiento-rechazado';
    default:
      return 'consentimiento-pendiente';
  }
}

export type TendenciaClima = 'mejora' | 'deterioro' | 'estable' | 'sin_datos';

/** Acepta tanto `sin_dato` (backend antiguo) como `sin_datos` (canónico). */
export function tendenciaClimaValorDe(valor: unknown): TendenciaClima {
  const clave = normalizarClave(typeof valor === 'string' ? valor : null);
  if (clave === 'mejora') return 'mejora';
  if (clave === 'deterioro') return 'deterioro';
  if (clave === 'estable') return 'estable';
  return 'sin_datos';
}

export function tendenciaClimaDe(
  historial: readonly ClimaHistorialItem[] | string | null | undefined,
): TendenciaClima {
  if (typeof historial === 'string') return tendenciaClimaValorDe(historial);
  if (!historial || historial.length < 2) return 'sin_datos';
  const orden = [...historial].sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  const valor = (clima: ClimaSocial | null): number => {
    if (clima === 'alineado') return 2;
    if (clima === 'tension_latente') return 1;
    if (clima === 'cuestionado') return 0;
    return -1;
  };
  const primero = valor(orden[0].climaSocial);
  const ultimo = valor(orden[orden.length - 1].climaSocial);
  if (primero < 0 || ultimo < 0) return 'sin_datos';
  if (ultimo > primero) return 'mejora';
  if (ultimo < primero) return 'deterioro';
  return 'estable';
}

export function etiquetaTendenciaClima(valor: TendenciaClima): string {
  switch (valor) {
    case 'mejora':
      return 'Tendencia a la mejora';
    case 'deterioro':
      return 'Tendencia al deterioro';
    case 'estable':
      return 'Tendencia estable';
    default:
      return 'Sin historial suficiente';
  }
}

export function claseTendenciaClima(valor: TendenciaClima): string {
  switch (valor) {
    case 'mejora':
      return 'tendencia-mejora';
    case 'deterioro':
      return 'tendencia-deterioro';
    case 'estable':
      return 'tendencia-estable';
    default:
      return 'tendencia-sin-datos';
  }
}

/* ------------------------------------------------------------------ */
/* Reportes de clima social vinculados al compromiso (migración 121)   */
/* ------------------------------------------------------------------ */

export type NivelRiesgoClima = 'bajo' | 'medio' | 'alto';

export type ClimaReporte = {
  /** Id del vínculo (`core.compromiso_clima_reportes.id`). */
  id: string;
  documentoId: string;
  codigo: string | null;
  titulo: string | null;
  /** `YYYY-MM-DD` del documento. */
  fecha: string | null;
  /** Código del tipo (`clima_social_general` / `clima_social_focalizado`). */
  tipo: string | null;
  tipoNombre: string | null;
  nivelRiesgo: NivelRiesgoClima | null;
  urlPdf: string | null;
  enlace: string | null;
  resumen: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
};

export function aClimaReporte(bruto: unknown): ClimaReporte {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    documentoId: texto(registro, ['documentoId', 'documento_id']) ?? '',
    codigo: texto(registro, ['codigo']),
    titulo: texto(registro, ['titulo']),
    fecha: texto(registro, ['fecha']),
    tipo: texto(registro, ['tipo']),
    tipoNombre: texto(registro, ['tipoNombre', 'tipo_nombre']),
    nivelRiesgo: riesgoNivelDe(texto(registro, ['nivelRiesgo', 'nivel_riesgo'])),
    urlPdf: texto(registro, ['urlPdf', 'url_pdf']),
    enlace: texto(registro, ['enlace']),
    resumen: texto(registro, ['resumen']),
    creadoPor: texto(registro, ['creadoPor', 'creado_por']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
  };
}

export type TendenciaRiesgoClima = 'aumento' | 'descenso' | 'estable' | 'sin_datos';

/**
 * Evolución del nivel de riesgo de los reportes de clima social vinculados.
 * Se ordena por fecha y se compara el primero con el último (`bajo=1`,
 * `medio=2`, `alto=3`). Sin dos reportes con riesgo no hay tendencia.
 */
export function tendenciaRiesgoClimaDe(
  reportes: readonly ClimaReporte[],
): TendenciaRiesgoClima {
  const conRiesgo = reportes
    .filter((reporte) => reporte.nivelRiesgo !== null)
    .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  if (conRiesgo.length < 2) return 'sin_datos';
  const valor = (nivel: NivelRiesgoClima | null): number => {
    if (nivel === 'alto') return 3;
    if (nivel === 'medio') return 2;
    if (nivel === 'bajo') return 1;
    return 0;
  };
  const primero = valor(conRiesgo[0].nivelRiesgo);
  const ultimo = valor(conRiesgo[conRiesgo.length - 1].nivelRiesgo);
  if (ultimo > primero) return 'aumento';
  if (ultimo < primero) return 'descenso';
  return 'estable';
}

export function etiquetaTendenciaRiesgoClima(valor: TendenciaRiesgoClima): string {
  switch (valor) {
    case 'aumento':
      return '↑ en aumento';
    case 'descenso':
      return '↓ en descenso';
    case 'estable':
      return '→ estable';
    default:
      return 'Sin datos suficientes';
  }
}

export function claseTendenciaRiesgoClima(valor: TendenciaRiesgoClima): string {
  switch (valor) {
    case 'aumento':
      return 'tendencia-riesgo-aumento';
    case 'descenso':
      return 'tendencia-riesgo-descenso';
    case 'estable':
      return 'tendencia-riesgo-estable';
    default:
      return 'tendencia-riesgo-sin-datos';
  }
}

export function etiquetaTipoClimaReporte(
  tipo: string | null,
  tipoNombre?: string | null,
): string {
  if (tipoNombre?.trim()) return tipoNombre.trim();
  if (tipo === 'clima_social_general') return 'Clima social general';
  if (tipo === 'clima_social_focalizado') return 'Clima social focalizado';
  return tipo?.trim() || 'Clima social';
}

/* ------------------------------------------------------------------ */
/* Entidades de extensiones internas                                   */
/* ------------------------------------------------------------------ */

function listaTextos(bruto: Registro, claves: string[]): string[] {
  return lista(bruto, claves)
    .map((item) => {
      if (typeof item === 'string') return item;
      if (esRegistro(item)) {
        return texto(item, ['nombre', 'area', 'siglas', 'etiqueta', 'titulo', 'fuente']) ?? '';
      }
      return '';
    })
    .filter(Boolean);
}

export type Escalamiento = {
  id: string;
  compromisoId: string | null;
  motivo: string | null;
  destinatario: string | null;
  oficio: string | null;
  nivel: string | null;
  estado: string | null;
  respuesta: string | null;
  escaladoPor: string | null;
  escaladoPorNombre: string | null;
  fecha: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
  actualizadoEn: string | null;
};

export function aEscalamiento(bruto: unknown): Escalamiento {
  const registro = esRegistro(bruto) ? bruto : {};
  const creadoEn = texto(registro, ['creadoEn', 'creado_en']);
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    motivo: texto(registro, ['motivo']),
    destinatario: texto(registro, ['destinatario']),
    oficio: texto(registro, ['oficio', 'numeroOficio', 'numero_oficio']),
    nivel: texto(registro, ['nivel']) ?? 'alta_direccion',
    estado: texto(registro, ['estado']) ?? 'registrado',
    respuesta: texto(registro, ['respuesta']),
    escaladoPor: texto(registro, ['escaladoPor', 'escalado_por', 'creadoPor', 'creado_por']),
    escaladoPorNombre: texto(registro, [
      'escaladoPorNombre',
      'escalado_por_nombre',
      'creadoPorNombre',
      'creado_por_nombre',
    ]),
    fecha:
      texto(registro, ['fecha', 'fechaEscalamiento', 'fecha_escalamiento']) ?? creadoEn,
    creadoPor: texto(registro, ['creadoPor', 'creado_por', 'escaladoPor', 'escalado_por']),
    creadoEn,
    actualizadoEn: texto(registro, ['actualizadoEn', 'actualizado_en']),
  };
}

export type PosicionArea = {
  areaId: number | null;
  area: string | null;
  posicion: string | null;
  restriccion: string | null;
  fuente: string | null;
  fecha: string | null;
};

export type AcuerdoSesion = {
  id: string | null;
  descripcion: string;
  sintesis: string | null;
  responsable: string | null;
  fecha: string | null;
  estado: string | null;
};

export type ConsentimientoArea = {
  areaId: number | null;
  area: string | null;
  estado: EstadoConsentimiento;
  nota: string | null;
  fecha: string | null;
};

export type ParticipacionSesion = {
  convocadas: number;
  asistentes: number;
  porcentaje: number;
  simetrica: boolean;
};

export type SesionMediacion = {
  id: string;
  compromisoId: string | null;
  conflictoId: string | null;
  titulo: string | null;
  fecha: string | null;
  hora: string | null;
  lugar: string | null;
  enlace: string | null;
  agenda: string | null;
  convocados: string[];
  asistentes: string[];
  estado: EstadoSesionMediacion;
  posiciones: PosicionArea[];
  acuerdos: AcuerdoSesion[];
  consentimientos: ConsentimientoArea[];
  participacion: ParticipacionSesion | null;
  creadoEn: string | null;
};

function aPosicionArea(bruto: unknown): PosicionArea {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    areaId: numero(registro, ['areaId', 'area_id']),
    area: texto(registro, ['area', 'areaSiglas', 'area_siglas', 'areaTexto', 'area_texto']),
    posicion: texto(registro, ['posicion', 'posición']),
    restriccion: texto(registro, ['restriccion', 'restricción']),
    fuente: texto(registro, ['fuente']),
    fecha: texto(registro, ['fecha', 'creadoEn', 'creado_en']),
  };
}

function aAcuerdoSesion(bruto: unknown): AcuerdoSesion {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']),
    descripcion: texto(registro, ['descripcion', 'descripción', 'acuerdo']) ?? '',
    sintesis: texto(registro, ['sintesis', 'síntesis']),
    responsable: texto(registro, ['responsable']),
    fecha: texto(registro, ['fecha', 'creadoEn', 'creado_en']),
    estado: texto(registro, ['estado']),
  };
}

export function aConsentimientoArea(bruto: unknown): ConsentimientoArea {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    areaId: numero(registro, ['areaId', 'area_id']),
    area: texto(registro, ['area', 'areaSiglas', 'area_siglas', 'areaTexto', 'area_texto']),
    estado: estadoConsentimientoDe(texto(registro, ['estado', 'consentimiento'])),
    nota: texto(registro, ['nota']),
    fecha: texto(registro, ['fecha', 'confirmadoEn', 'confirmado_en', 'creadoEn', 'creado_en']),
  };
}

function aParticipacionSesion(bruto: unknown): ParticipacionSesion | null {
  if (!esRegistro(bruto)) return null;
  const convocadas = numero(bruto, ['convocadas', 'convocados']);
  const asistentes = numero(bruto, ['asistentes']);
  const porcentaje = numero(bruto, ['porcentaje']);
  const simetrica = booleano(bruto, ['simetrica']);
  if (convocadas === null && asistentes === null && porcentaje === null) return null;
  return {
    convocadas: convocadas ?? 0,
    asistentes: asistentes ?? 0,
    porcentaje: porcentaje ?? 0,
    simetrica,
  };
}

function participantesDe(registro: Registro): { convocados: string[]; asistentes: string[] } {
  const convocados = listaTextos(registro, ['convocados']);
  const asistentes = listaTextos(registro, ['asistentes']);
  if (convocados.length > 0 || asistentes.length > 0) return { convocados, asistentes };
  const participantes = lista(registro, ['participantes']);
  const nombres = participantes.map((item) => {
    if (typeof item === 'string') return item;
    if (esRegistro(item)) return texto(item, ['nombre', 'area', 'siglas', 'etiqueta']) ?? '';
    return '';
  });
  const asistieron = participantes.map((item) => {
    if (!esRegistro(item)) return false;
    return item['asistio'] === true || item['asistencia'] === true || item['presente'] === true;
  });
  return {
    convocados: nombres.filter(Boolean),
    asistentes: nombres.filter((nombre, i) => Boolean(nombre) && asistieron[i]),
  };
}

export function aSesionMediacion(bruto: unknown): SesionMediacion {
  const registro = esRegistro(bruto) ? bruto : {};
  const participantes = participantesDe(registro);
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    conflictoId: texto(registro, ['conflictoId', 'conflicto_id']),
    titulo: texto(registro, ['titulo']),
    fecha: texto(registro, ['fecha']),
    hora: texto(registro, ['hora']),
    lugar: texto(registro, ['lugar']),
    enlace: texto(registro, ['enlace', 'enlaceReunion', 'enlace_reunion']),
    agenda: texto(registro, ['agenda']),
    convocados: participantes.convocados,
    asistentes: participantes.asistentes,
    estado: estadoSesionMediacionDe(texto(registro, ['estado'])),
    posiciones: lista(registro, ['posiciones']).map(aPosicionArea),
    acuerdos: lista(registro, ['acuerdos']).map(aAcuerdoSesion),
    consentimientos: lista(registro, ['consentimientos', 'validaciones']).map(aConsentimientoArea),
    participacion: aParticipacionSesion(leer(registro, ['participacion'])),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
  };
}

export type ParticipacionSimetrica = {
  convocados: number;
  asistentes: number;
  ratio: number;
  simetrica: boolean;
  etiqueta: string;
};

export function participacionSimetrica(sesion: {
  convocados?: readonly string[] | null;
  asistentes?: readonly string[] | null;
}): ParticipacionSimetrica {
  const convocados = sesion.convocados?.length ?? 0;
  const asistentes = sesion.asistentes?.length ?? 0;
  const ratio = convocados > 0 ? Math.min(1, asistentes / convocados) : 0;
  const simetrica = convocados > 0 && asistentes >= convocados;
  const etiqueta =
    convocados === 0
      ? 'Sin convocados'
      : simetrica
        ? 'Participación simétrica'
        : `Participación parcial (${asistentes}/${convocados})`;
  return { convocados, asistentes, ratio, simetrica, etiqueta };
}

export function participacionDeSesion(sesion: SesionMediacion): ParticipacionSimetrica {
  const p = sesion.participacion;
  if (p) {
    const ratio =
      p.porcentaje > 0
        ? p.porcentaje / 100
        : p.convocadas > 0
          ? Math.min(1, p.asistentes / p.convocadas)
          : 0;
    const etiqueta =
      p.convocadas === 0
        ? 'Sin convocados'
        : p.simetrica
          ? 'Participación simétrica'
          : `Participación parcial (${p.asistentes}/${p.convocadas})`;
    return {
      convocados: p.convocadas,
      asistentes: p.asistentes,
      ratio,
      simetrica: p.simetrica,
      etiqueta,
    };
  }
  return participacionSimetrica(sesion);
}

export type DevolucionActores = {
  id: string;
  compromisoId: string | null;
  corteId: string | null;
  actorId: string | null;
  actorNombre: string | null;
  mensaje: string | null;
  canal: CanalDevolucion;
  fecha: string | null;
  fechaRecepcion: string | null;
  fechaRespuesta: string | null;
  estado: EstadoDevolucion;
  destinatario: string | null;
  espacioDialogoId: string | null;
  confirmacionRecepcion: boolean;
  confirmacionComprension: boolean;
  respuesta: string | null;
  creadoEn: string | null;
};

export function aDevolucionActores(bruto: unknown): DevolucionActores {
  const registro = esRegistro(bruto) ? bruto : {};
  const creadoEn = texto(registro, ['creadoEn', 'creado_en']);
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    corteId: texto(registro, ['corteId', 'corte_id']),
    actorId: texto(registro, ['actorId', 'actor_id']),
    actorNombre: texto(registro, ['actorNombre', 'actor_nombre']),
    mensaje: texto(registro, ['mensaje']),
    canal: canalDevolucionDe(texto(registro, ['canal'])),
    fecha:
      texto(registro, ['fecha', 'fechaEnvio', 'fecha_envio']) ?? creadoEn,
    fechaRecepcion: texto(registro, ['fechaRecepcion', 'fecha_recepcion']),
    fechaRespuesta: texto(registro, ['fechaRespuesta', 'fecha_respuesta']),
    estado: estadoDevolucionDe(texto(registro, ['estado'])),
    destinatario: texto(registro, ['destinatario']),
    espacioDialogoId: texto(registro, ['espacioDialogoId', 'espacio_dialogo_id', 'mesaId', 'mesa_id']),
    confirmacionRecepcion: booleano(registro, [
      'confirmacionRecepcion',
      'confirmacion_recepcion',
      'recepcionConfirmada',
      'recepcion_confirmada',
    ]),
    confirmacionComprension: booleano(registro, [
      'confirmacionComprension',
      'confirmacion_comprension',
      'comprensionConfirmada',
      'comprension_confirmada',
    ]),
    respuesta: texto(registro, ['respuesta']),
    creadoEn,
  };
}

export type SensemakingNota = {
  id: string;
  compromisoId: string | null;
  conflictoId: string | null;
  areaId: number | null;
  area: string | null;
  queSeEntendio: string | null;
  queQuedoAmbiguo: string | null;
  queSeAcordo: string | null;
  acuse: EstadoAcuse;
  nota: string | null;
  creadoEn: string | null;
};

export function aSensemakingNota(bruto: unknown): SensemakingNota {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    conflictoId: texto(registro, ['conflictoId', 'conflicto_id']),
    areaId: numero(registro, ['areaId', 'area_id']),
    area: texto(registro, ['area', 'areaSiglas', 'area_siglas', 'areaTexto', 'area_texto']),
    queSeEntendio: texto(registro, [
      'queSeEntendio',
      'que_se_entendio',
      'queEntendio',
      'que_entendio',
      'entendido',
    ]),
    queQuedoAmbiguo: texto(registro, [
      'queQuedoAmbiguo',
      'que_quedo_ambiguo',
      'queAmbiguo',
      'que_ambiguo',
      'ambiguo',
    ]),
    queSeAcordo: texto(registro, [
      'queSeAcordo',
      'que_se_acordo',
      'queAcuerdo',
      'que_acuerdo',
      'acuerdo',
    ]),
    acuse: estadoAcuseDe(
      texto(registro, ['acuse', 'estadoAcuse', 'estado_acuse', 'estado']),
    ),
    nota: texto(registro, ['nota']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
  };
}

export type PercepcionActor = {
  id: string;
  compromisoId: string | null;
  actorId: string | null;
  actor: string | null;
  ospa: string | null;
  percepcion: PercepcionActores | null;
  expectativaConfianza: ExpectativaConfianza | null;
  nota: string | null;
  fuente: string | null;
  fecha: string | null;
  origen: string | null;
  creadoEn: string | null;
};

export function aPercepcionActor(bruto: unknown): PercepcionActor {
  const registro = esRegistro(bruto) ? bruto : {};
  const creadoEn = texto(registro, ['creadoEn', 'creado_en']);
  return {
    id: texto(registro, ['id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    actorId: texto(registro, ['actorId', 'actor_id']),
    actor: texto(registro, [
      'actor',
      'actorNombre',
      'actor_nombre',
      'nombreActor',
      'nombre_actor',
    ]),
    ospa: texto(registro, ['ospa', 'actorOspa', 'actor_ospa']),
    percepcion: percepcionActoresDe(texto(registro, ['percepcion', 'percepción'])),
    expectativaConfianza: expectativaConfianzaDe(
      leer(registro, ['expectativaConfianza', 'expectativa_confianza']) as
        | string
        | number
        | null,
    ),
    nota: texto(registro, ['nota']),
    fuente: texto(registro, ['fuente']),
    fecha: texto(registro, ['fecha']) ?? creadoEn,
    origen: texto(registro, ['origen']),
    creadoEn,
  };
}

export type ClimaHistorialItem = {
  id: string | null;
  fecha: string | null;
  climaSocial: ClimaSocial | null;
  nota: string | null;
  corteId: string | null;
  version: number | null;
};

export function aClimaHistorialItem(bruto: unknown): ClimaHistorialItem {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id']),
    fecha: texto(registro, ['fecha', 'creadoEn', 'creado_en']),
    climaSocial: climaSocialDe(texto(registro, ['climaSocial', 'clima_social', 'clima'])),
    nota: texto(registro, ['nota', 'climaSocialNota', 'clima_social_nota']),
    corteId: texto(registro, ['corteId', 'corte_id']),
    version: numero(registro, ['version']),
  };
}

export type RolActorVinculo =
  | 'actor_local'
  | 'lider'
  | 'ospa'
  | 'autoridad'
  | 'espacio_dialogo'
  | 'otro';

export const ROLES_ACTOR_VINCULO: readonly OpcionSeguimiento<RolActorVinculo>[] = [
  { valor: 'actor_local', etiqueta: 'Actor local' },
  { valor: 'lider', etiqueta: 'Líder / dirigente' },
  { valor: 'ospa', etiqueta: 'OSPA' },
  { valor: 'autoridad', etiqueta: 'Autoridad' },
  { valor: 'espacio_dialogo', etiqueta: 'Espacio de diálogo' },
  { valor: 'otro', etiqueta: 'Otro' },
];

export function rolActorVinculoDe(valor: string | null | undefined): RolActorVinculo {
  const clave = normalizarClave(valor);
  if (clave === 'lider' || clave === 'lideres') return 'lider';
  if (clave === 'ospa' || clave === 'ospas') return 'ospa';
  if (clave === 'autoridad') return 'autoridad';
  if (clave === 'espacio_dialogo' || clave === 'espaciodialogo') return 'espacio_dialogo';
  if (clave === 'otro' || clave === 'otra') return 'otro';
  return 'actor_local';
}

export function etiquetaRolActorVinculo(
  valor: RolActorVinculo | string | null | undefined,
): string {
  const rol = rolActorVinculoDe(valor);
  return ROLES_ACTOR_VINCULO.find((opcion) => opcion.valor === rol)?.etiqueta ?? rol;
}

export type ActorVinculado = {
  id: string;
  compromisoId: string | null;
  actorId: string | null;
  nombre: string;
  tipo: string | null;
  /** Valor del catálogo `core.cat_tipos_actor`: Actor público, Actor social o Actor privado. */
  tipoActor: string | null;
  rol: string | null;
  /** Cargo actual del actor (`core.actores.cargo_actual`). */
  cargo: string | null;
  /** Rol funcional del actor (`core.cat_roles_funcionales.nombre`). */
  rolFuncional: string | null;
  /** Rol del actor (`core.cat_roles_actor.nombre`). */
  rolActor: string | null;
  organizacion: string | null;
  contacto: string | null;
  contactoEmail: string | null;
  contactoTelefono: string | null;
  expectativaConfianza: ExpectativaConfianza | null;
  climaSocial: ClimaSocial | null;
  nota: string | null;
  creadoEn: string | null;
};

export function aActorVinculado(bruto: unknown): ActorVinculado {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    id: texto(registro, ['id', 'vinculoId', 'vinculo_id']) ?? '',
    compromisoId: texto(registro, ['compromisoId', 'compromiso_id']),
    actorId: texto(registro, ['actorId', 'actor_id', 'idActor', 'id_actor']),
    nombre:
      texto(registro, [
        'nombre',
        'actorNombre',
        'actor_nombre',
        'actor',
        'nombreActor',
        'nombre_actor',
      ]) ?? 'Actor sin nombre',
    tipo: texto(registro, ['tipo', 'naturaleza']),
    tipoActor: texto(registro, ['tipoActor', 'tipo_actor']),
    rol: texto(registro, ['rol', 'funcion', 'función']),
    cargo: texto(registro, ['cargo', 'cargo_actual']),
    rolFuncional: texto(registro, ['rolFuncional', 'rol_funcional']),
    rolActor: texto(registro, ['rolActor', 'rol_actor']),
    organizacion: texto(registro, ['organizacion', 'organización']),
    contacto: texto(registro, ['contacto', 'correo']),
    contactoEmail: texto(registro, ['contactoEmail', 'contacto_email', 'email', 'correo']),
    contactoTelefono: texto(registro, ['contactoTelefono', 'contacto_telefono', 'telefono']),
    expectativaConfianza: expectativaConfianzaDe(
      leer(registro, ['expectativaConfianza', 'expectativa_confianza']) as
        | string
        | number
        | null,
    ),
    climaSocial: climaSocialDe(texto(registro, ['climaSocial', 'clima_social'])),
    nota: texto(registro, ['nota']),
    creadoEn: texto(registro, ['creadoEn', 'creado_en']),
  };
}

export type DescripcionInicialSugerida = {
  descripcion: string;
  fuentes: string[];
  modelo: string | null;
  generadoEn: string | null;
};

export function aDescripcionInicialSugerida(bruto: unknown): DescripcionInicialSugerida {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    descripcion:
      texto(registro, ['descripcion', 'descripcionInicial', 'descripcion_inicial', 'texto']) ?? '',
    fuentes: listaTextos(registro, ['fuentes']),
    modelo: texto(registro, ['modelo']),
    generadoEn: texto(registro, ['generadoEn', 'generado_en']),
  };
}

export function cumplidoEnPapelDe(compromiso: {
  estado?: EstadoSeguimiento | string | null;
  climaSocial?: ClimaSocial | string | null;
  riesgoRecurrencia?: RiesgoRecurrencia | string | null;
  evidenciaRecepcionSocial?: string | null;
}): boolean {
  const estado = estadoSeguimientoDe(compromiso.estado);
  if (estado !== 'cumplido') return false;
  const clima = climaSocialDe(compromiso.climaSocial);
  const riesgo = riesgoRecurrenciaDe(compromiso.riesgoRecurrencia);
  const sinEvidencia = !(compromiso.evidenciaRecepcionSocial ?? '').trim();
  return (
    clima === 'cuestionado' ||
    clima === 'tension_latente' ||
    riesgo === 'alto' ||
    sinEvidencia
  );
}

export function legitimidadCalculada(compromiso: {
  clima?: ClimaSocial | string | null;
  percepcion?: PercepcionActores | string | null;
  expectativa?: ExpectativaConfianza | string | number | null;
  cumplidoEnPapel?: boolean;
}): Legitimidad | null {
  const clima = climaSocialDe(compromiso.clima);
  const percepcion = percepcionActoresDe(compromiso.percepcion);
  const expectativa = expectativaConfianzaDe(compromiso.expectativa);
  if (!clima && !percepcion && !expectativa && !compromiso.cumplidoEnPapel) return null;
  let puntos = 0;
  if (clima === 'alineado') puntos += 2;
  else if (clima === 'tension_latente') puntos += 1;
  if (percepcion === 'favorable') puntos += 2;
  else if (percepcion === 'neutra') puntos += 1;
  if (expectativa === 'alta') puntos += 2;
  else if (expectativa === 'media') puntos += 1;
  if (compromiso.cumplidoEnPapel) puntos -= 2;
  if (puntos >= 4) return 'alta';
  if (puntos >= 2) return 'media';
  return 'baja';
}

export type RendicionCuentasCompromiso = {
  id: string;
  codigo: string;
  titulo: string | null;
  clase: ClaseCompromiso;
  estadoSeguimiento: EstadoSeguimiento;
  climaSocial: ClimaSocial | null;
  expectativaConfianza: ExpectativaConfianza | null;
  percepcionActores: PercepcionActores | null;
  legitimidad: Legitimidad | null;
  cumplidoEnPapel: boolean;
  riesgoPolitico: boolean;
  bloqueoCronico: boolean;
  resultadosIntangibles: string | null;
  evidenciaRecepcionSocial: string | null;
  respaldoDirectivo: RespaldoDirectivo;
};

export type RendicionCuentas = {
  compromiso: RendicionCuentasCompromiso;
  devoluciones: DevolucionActores[];
  percepciones: PercepcionActor[];
  resumen: {
    devoluciones: number;
    recibidas: number;
    respondidas: number;
    comprensionConfirmada: number;
    percepciones: number;
    favorables: number;
    neutras: number;
    desfavorables: number;
  };
  bucle: 'abierto' | 'en_curso' | 'cerrado';
  generatedAt: string | null;
};

export function aRendicionCuentas(bruto: unknown): RendicionCuentas {
  const registro = esRegistro(bruto) ? bruto : {};
  const compromisoCrudo = esRegistro(leer(registro, ['compromiso']))
    ? (leer(registro, ['compromiso']) as Registro)
    : {};
  const resumenCrudo = esRegistro(leer(registro, ['resumen']))
    ? (leer(registro, ['resumen']) as Registro)
    : {};
  const bucleCrudo = texto(registro, ['bucle']);
  return {
    compromiso: {
      id: texto(compromisoCrudo, ['id']) ?? '',
      codigo: texto(compromisoCrudo, ['codigo']) ?? 'Sin código',
      titulo: texto(compromisoCrudo, ['titulo']),
      clase: claseDe(texto(compromisoCrudo, ['clase'])),
      estadoSeguimiento: estadoSeguimientoDe(
        texto(compromisoCrudo, ['estadoSeguimiento', 'estado_seguimiento']),
      ),
      climaSocial: climaSocialDe(texto(compromisoCrudo, ['climaSocial', 'clima_social'])),
      expectativaConfianza: expectativaConfianzaDe(
        leer(compromisoCrudo, ['expectativaConfianza', 'expectativa_confianza']) as
          | string
          | number
          | null,
      ),
      percepcionActores: percepcionActoresDe(
        texto(compromisoCrudo, ['percepcionActores', 'percepcion_actores']),
      ),
      legitimidad: legitimidadDe(texto(compromisoCrudo, ['legitimidad'])),
      cumplidoEnPapel: booleano(compromisoCrudo, ['cumplidoEnPapel', 'cumplido_en_papel']),
      riesgoPolitico: booleano(compromisoCrudo, ['riesgoPolitico', 'riesgo_politico']),
      bloqueoCronico: booleano(compromisoCrudo, ['bloqueoCronico', 'bloqueo_cronico']),
      resultadosIntangibles: texto(compromisoCrudo, [
        'resultadosIntangibles',
        'resultados_intangibles',
      ]),
      evidenciaRecepcionSocial: texto(compromisoCrudo, [
        'evidenciaRecepcionSocial',
        'evidencia_recepcion_social',
      ]),
      respaldoDirectivo: respaldoDirectivoDe(
        texto(compromisoCrudo, ['respaldoDirectivo', 'respaldo_directivo']),
      ),
    },
    devoluciones: lista(registro, ['devoluciones']).map(aDevolucionActores),
    percepciones: lista(registro, ['percepciones']).map(aPercepcionActor),
    resumen: {
      devoluciones: numero(resumenCrudo, ['devoluciones']) ?? 0,
      recibidas: numero(resumenCrudo, ['recibidas']) ?? 0,
      respondidas: numero(resumenCrudo, ['respondidas']) ?? 0,
      comprensionConfirmada: numero(resumenCrudo, ['comprensionConfirmada', 'comprension_confirmada']) ?? 0,
      percepciones: numero(resumenCrudo, ['percepciones']) ?? 0,
      favorables: numero(resumenCrudo, ['favorables']) ?? 0,
      neutras: numero(resumenCrudo, ['neutras']) ?? 0,
      desfavorables: numero(resumenCrudo, ['desfavorables']) ?? 0,
    },
    bucle: bucleCrudo === 'en_curso' || bucleCrudo === 'cerrado' ? bucleCrudo : 'abierto',
    generatedAt: texto(registro, ['generatedAt', 'generated_at']),
  };
}

export type CompromisoExtensiones = {
  respaldoDirectivo: RespaldoDirectivo;
  requerimientoOficio: string | null;
  requerimientoFecha: string | null;
  requerimientoDestinatario: string | null;
  causaRaiz: string | null;
  medidaPreventiva: string | null;
  riesgoRecurrencia: RiesgoRecurrencia | null;
  proximaRevisionRecurrencia: string | null;
  resultadosIntangibles: string | null;
  evidenciaRecepcionSocial: string | null;
  expectativaConfianza: ExpectativaConfianza | null;
  percepcionActores: PercepcionActores | null;
  percepcionActoresNota: string | null;
  legitimidadTerritorial: string | null;
  bloqueoCronico: boolean;
  cumplidoEnPapel: boolean;
  riesgoPolitico: RiesgoPolitico | null;
  legitimidad: Legitimidad | null;
  calidadRespuesta: CalidadRespuesta | null;
  esTardia: boolean;
  tendenciaClima: TendenciaClima;
  climaHistorial: ClimaHistorialItem[];
};

export function aCompromisoExtensiones(bruto: unknown): CompromisoExtensiones {
  const registro = esRegistro(bruto) ? bruto : {};
  const estado = estadoSeguimientoDe(
    texto(registro, ['estadoSeguimiento', 'estado_seguimiento']),
  );
  const clima = climaSocialDe(texto(registro, ['climaSocial', 'clima_social']));
  const percepcion = percepcionActoresDe(
    texto(registro, ['percepcionActores', 'percepcion_actores']),
  );
  const expectativa = expectativaConfianzaDe(
    leer(registro, ['expectativaConfianza', 'expectativa_confianza']) as
      | string
      | number
      | null,
  );
  const evidencia = texto(registro, [
    'evidenciaRecepcionSocial',
    'evidencia_recepcion_social',
  ]);
  const riesgo = riesgoRecurrenciaDe(
    leer(registro, ['riesgoRecurrencia', 'riesgo_recurrencia']) as
      | string
      | number
      | boolean
      | null,
  );
  const legitimidadCruda = legitimidadDe(
    texto(registro, ['legitimidad', 'legitimidadTerritorial', 'legitimidad_territorial']),
  );
  const cumplidoCrudo = leer(registro, ['cumplidoEnPapel', 'cumplido_en_papel']);
  const cumplidoEnPapel =
    cumplidoCrudo === undefined || cumplidoCrudo === null
      ? cumplidoEnPapelDe({
          estado,
          climaSocial: clima,
          riesgoRecurrencia: riesgo,
          evidenciaRecepcionSocial: evidencia,
        })
      : booleano(registro, ['cumplidoEnPapel', 'cumplido_en_papel']);
  const legitimidad =
    legitimidadCruda ??
    legitimidadCalculada({
      clima,
      percepcion,
      expectativa,
      cumplidoEnPapel,
    });
  return {
    respaldoDirectivo: respaldoDirectivoDe(
      texto(registro, ['respaldoDirectivo', 'respaldo_directivo']),
    ),
    requerimientoOficio: texto(registro, ['requerimientoOficio', 'requerimiento_oficio']),
    requerimientoFecha: texto(registro, ['requerimientoFecha', 'requerimiento_fecha']),
    requerimientoDestinatario: texto(registro, [
      'requerimientoDestinatario',
      'requerimiento_destinatario',
    ]),
    causaRaiz: texto(registro, ['causaRaiz', 'causa_raiz']),
    medidaPreventiva: texto(registro, ['medidaPreventiva', 'medida_preventiva']),
    riesgoRecurrencia: riesgo,
    proximaRevisionRecurrencia: texto(registro, [
      'proximaRevisionRecurrencia',
      'proxima_revision_recurrencia',
    ]),
    resultadosIntangibles: texto(registro, ['resultadosIntangibles', 'resultados_intangibles']),
    evidenciaRecepcionSocial: evidencia,
    expectativaConfianza: expectativa,
    percepcionActores: percepcion,
    percepcionActoresNota: texto(registro, [
      'percepcionActoresNota',
      'percepcion_actores_nota',
    ]),
    legitimidadTerritorial: texto(registro, [
      'legitimidadTerritorial',
      'legitimidad_territorial',
    ]),
    bloqueoCronico: booleano(registro, ['bloqueoCronico', 'bloqueo_cronico']),
    cumplidoEnPapel,
    riesgoPolitico: riesgoPoliticoDe(
      leer(registro, ['riesgoPolitico', 'riesgo_politico']) as
        | string
        | number
        | boolean
        | null,
    ),
    legitimidad,
    calidadRespuesta: calidadRespuestaDe(
      texto(registro, ['calidadRespuesta', 'calidad_respuesta']),
    ),
    esTardia: booleano(registro, ['esTardia', 'es_tardia']),
    tendenciaClima: tendenciaClimaValorDe(
      leer(registro, ['tendenciaClima', 'tendencia_clima']),
    ),
    climaHistorial: lista(registro, ['climaHistorial', 'clima_historial']).map(
      aClimaHistorialItem,
    ),
  };
}
