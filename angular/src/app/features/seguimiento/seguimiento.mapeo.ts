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

export type FormularioPublicoMultisectorial = {
  formulario: {
    id: string;
    titulo: string;
    clase: ClaseCompromiso;
    tipo: string;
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
    titulo: 'Título',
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
  };
  return mapa[campo] ?? campo.replace(/([a-z])([A-Z])/g, '$1 $2');
}
