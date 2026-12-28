import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

/**
 * Reglas puras del modelo de tres clases (compromiso, acción sensible y
 * compromiso multisectorial). Este módulo no importa `next/server` ni módulos
 * de la API para poder probarse con `node --experimental-strip-types --test`.
 */

export type ClaseCompromiso =
  | "compromiso"
  | "accion_sensible"
  | "multisectorial";

export type EstadoSeguimientoCodigo =
  | "sin_informacion"
  | "en_proceso"
  | "incumplido"
  | "cumplido"
  | "desestimado";

export type ClimaSocial = "alineado" | "tension_latente" | "cuestionado";

export type MadurezProbatoria = "verbal" | "borrador" | "con_evidencia";

export type FuenteTipo =
  | "relatoria"
  | "ayuda_memoria"
  | "oficio"
  | "acta"
  | "otro";

export const CLASES: readonly ClaseCompromiso[] = [
  "compromiso",
  "accion_sensible",
  "multisectorial",
];

export const ESTADOS_SEGUIMIENTO: readonly EstadoSeguimientoCodigo[] = [
  "sin_informacion",
  "en_proceso",
  "incumplido",
  "cumplido",
  "desestimado",
];

export const CLIMAS_SOCIALES: readonly ClimaSocial[] = [
  "alineado",
  "tension_latente",
  "cuestionado",
];

export const MADUREZ_PROBATORIA: readonly MadurezProbatoria[] = [
  "verbal",
  "borrador",
  "con_evidencia",
];

export const FUENTES_TIPO: readonly FuenteTipo[] = [
  "relatoria",
  "ayuda_memoria",
  "oficio",
  "acta",
  "otro",
];

export const ESTADO_SEGUIMIENTO_META: Record<
  EstadoSeguimientoCodigo,
  {
    id: number;
    nombre: string;
    categoria: "Abierto" | "Cerrado";
    esTerminal: boolean;
    orden: number;
    espejoLegado: string;
  }
> = {
  sin_informacion: {
    id: 1,
    nombre: "Sin información",
    categoria: "Abierto",
    esTerminal: false,
    orden: 1,
    espejoLegado: "Vigente_Pendiente",
  },
  en_proceso: {
    id: 2,
    nombre: "En proceso",
    categoria: "Abierto",
    esTerminal: false,
    orden: 2,
    espejoLegado: "Vigente_Pendiente",
  },
  incumplido: {
    id: 3,
    nombre: "Incumplido",
    categoria: "Abierto",
    esTerminal: false,
    orden: 3,
    espejoLegado: "Vigente_Vencido",
  },
  cumplido: {
    id: 4,
    nombre: "Cumplido",
    categoria: "Cerrado",
    esTerminal: true,
    orden: 4,
    espejoLegado: "Cumplido",
  },
  desestimado: {
    id: 5,
    nombre: "Desestimado",
    categoria: "Cerrado",
    esTerminal: true,
    orden: 5,
    espejoLegado: "Desestimado",
  },
};

export const ROLES_ESCRITURA_SEGUIMIENTO = new Set([
  "sectorista",
  "direccion_oaipcs",
  "administrador",
]);

export const ROLES_REAPERTURA = new Set([
  "direccion_oaipcs",
  "administrador",
]);

export const ROLES_TABLERO_POLITICO = new Set([
  "alta_direccion",
  "direccion_oaipcs",
  "sectorista",
  "administrador",
]);

/**
 * Error de regla de dominio. Los repos lo traducen a `ApiError`; las pruebas
 * puras pueden inspeccionar `status` y `code` sin cargar Next.
 */
export class ReglaError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "ReglaError";
    this.status = status;
    this.code = code;
  }
}

/** Clave tolerante: sin acentos, minúsculas y sin separadores. */
export function normalizarClave(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function normalizarClase(value: unknown): ClaseCompromiso | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "compromiso") return "compromiso";
  if (clave === "accionsensible") return "accion_sensible";
  if (clave === "multisectorial") return "multisectorial";
  return null;
}

export function normalizarEstadoSeguimiento(
  value: unknown,
): EstadoSeguimientoCodigo | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  switch (clave) {
    case "sininformacion":
    case "vigentependiente":
    case "poriniciar":
      return "sin_informacion";
    case "enproceso":
      return "en_proceso";
    case "incumplido":
    case "vigentevencido":
      return "incumplido";
    case "cumplido":
      return "cumplido";
    case "desestimado":
    case "redefinido":
      return "desestimado";
    default:
      return null;
  }
}

export function normalizarClimaSocial(value: unknown): ClimaSocial | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "alineado") return "alineado";
  if (clave === "tensionlatente") return "tension_latente";
  if (clave === "cuestionado") return "cuestionado";
  return null;
}

export function normalizarMadurezProbatoria(
  value: unknown,
): MadurezProbatoria | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "verbal") return "verbal";
  if (clave === "borrador") return "borrador";
  if (clave === "conevidencia") return "con_evidencia";
  return null;
}

export function normalizarFuenteTipo(value: unknown): FuenteTipo | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "relatoria") return "relatoria";
  if (clave === "ayudamemoria") return "ayuda_memoria";
  if (clave === "oficio") return "oficio";
  if (clave === "acta") return "acta";
  if (clave === "otro") return "otro";
  return null;
}

/** Mapeo legado -> nuevo (Anexo A del diseño). */
export function estadoSeguimientoDesdeLegado(
  codigo: string | null | undefined,
): EstadoSeguimientoCodigo {
  const clave = normalizarClave(codigo ?? "");
  if (clave === "vigentependiente" || clave === "poriniciar") {
    return "sin_informacion";
  }
  if (clave === "enproceso") return "en_proceso";
  if (clave === "vigentevencido") return "incumplido";
  if (clave === "cumplido") return "cumplido";
  if (clave === "desestimado" || clave === "redefinido") return "desestimado";
  return "sin_informacion";
}

/** Mapeo nuevo -> legado (espejo de `core.cat_estados_compromiso`). */
export function estadoLegadoDesdeSeguimiento(
  codigo: EstadoSeguimientoCodigo,
): string {
  return ESTADO_SEGUIMIENTO_META[codigo].espejoLegado;
}

export function estadoSeguimientoPorId(
  id: number | null | undefined,
): EstadoSeguimientoCodigo | null {
  if (id === null || id === undefined) return null;
  for (const codigo of ESTADOS_SEGUIMIENTO) {
    if (ESTADO_SEGUIMIENTO_META[codigo].id === id) return codigo;
  }
  return null;
}

export function esEstadoSustantivo(codigo: EstadoSeguimientoCodigo): boolean {
  return codigo !== "sin_informacion";
}

export function esEstadoTerminal(codigo: EstadoSeguimientoCodigo): boolean {
  return ESTADO_SEGUIMIENTO_META[codigo].esTerminal;
}

export function claveEstadoHito(
  codigo: string | null | undefined,
): "Pendiente" | "Vencido" | "Cumplido" | "Desestimado" {
  const clave = normalizarClave(codigo ?? "");
  if (clave === "cumplido") return "Cumplido";
  if (clave === "desestimado") return "Desestimado";
  if (clave === "vencido" || clave === "nocumplido" || clave === "paralizado") {
    return "Vencido";
  }
  return "Pendiente";
}

/** Cálculo del estado de seguimiento a partir de los hitos vigentes. */
export function calcularEstadoSeguimientoDesdeHitos(
  hitos: readonly { estado: string | null }[],
): EstadoSeguimientoCodigo {
  if (hitos.length === 0) return "sin_informacion";
  const estados = hitos.map((hito) => claveEstadoHito(hito.estado));
  if (estados.every((estado) => estado === "Desestimado")) {
    return "desestimado";
  }
  if (
    estados.every(
      (estado) => estado === "Cumplido" || estado === "Desestimado",
    ) &&
    estados.some((estado) => estado === "Cumplido")
  ) {
    return "cumplido";
  }
  if (estados.some((estado) => estado === "Vencido")) return "incumplido";
  if (estados.some((estado) => estado === "Pendiente")) return "en_proceso";
  return "sin_informacion";
}

/** Estado de hito objetivo al aplicar un estado de seguimiento al compromiso. */
export function resolverEstadoHitoDesdeSeguimiento(
  estado: EstadoSeguimientoCodigo,
): "Pendiente" | "Vencido" | "Cumplido" | "Desestimado" {
  if (estado === "incumplido") return "Vencido";
  if (estado === "cumplido") return "Cumplido";
  if (estado === "desestimado") return "Desestimado";
  return "Pendiente";
}

export function puedeEscribirSeguimiento(rol: string): boolean {
  return ROLES_ESCRITURA_SEGUIMIENTO.has(rol);
}

export function exigirRolEscrituraSeguimiento(ctx: {
  rolCodigo: string;
}): void {
  if (!puedeEscribirSeguimiento(ctx.rolCodigo)) {
    throw new ReglaError(
      403,
      "Sólo sectorista, Dirección OAIPCS o Administrador pueden escribir el seguimiento.",
      "SIN_PERMISO",
    );
  }
}

export function puedeVerTableroPolitico(rol: string): boolean {
  return ROLES_TABLERO_POLITICO.has(rol);
}

export type OpcionesTransicion = {
  rolCodigo: string;
  motivoReapertura?: string | null;
  nota?: string | null;
  aplicarHitos?: boolean;
  tieneHitos?: boolean;
};

/**
 * Matriz de transiciones del diseño (§2.3). Con hitos vigentes, el cambio
 * manual de estado solo procede si `aplicarHitos=true`; el llamador conserva
 * entonces el estado calculado.
 */
export function validarTransicion(
  desde: EstadoSeguimientoCodigo,
  hacia: EstadoSeguimientoCodigo,
  opciones: OpcionesTransicion,
): void {
  if (desde === hacia) return;
  if (opciones.tieneHitos && !opciones.aplicarHitos) return;

  const esReapertura = esEstadoTerminal(desde);
  const vuelveASinInformacion =
    (desde === "en_proceso" || desde === "incumplido") &&
    hacia === "sin_informacion";

  if (!esReapertura && !vuelveASinInformacion) return;

  const motivo = (opciones.motivoReapertura ?? opciones.nota ?? "").trim();
  if (!motivo) {
    throw new ReglaError(
      422,
      "La transición requiere un motivo (motivoReapertura o nota).",
      "TRANSICION_INVALIDA",
    );
  }
  if (!ROLES_REAPERTURA.has(opciones.rolCodigo)) {
    throw new ReglaError(
      422,
      "La reapertura o el retorno a «sin_informacion» solo la puede hacer Dirección OAIPCS o Administrador.",
      "TRANSICION_INVALIDA",
    );
  }
}

export type CamposEfectivos = {
  estadoSeguimientoId: number | null;
  titulo: string | null;
  descripcionInicial: string | null;
  descripcionActual: string | null;
  fuenteTipo: string | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  cadenciaMeses: number | null;
  cadenciaDias: number | null;
  madurezProbatoria: string | null;
  climaSocial: string | null;
  climaSocialNota: string | null;
  // Campos de extensión (migración 115). Participan del hash de contenido
  // efectivo para que un cambio sólo de extensión no se trate como no-op.
  respaldoDirectivo: string | null;
  requerimientoOficio: string | null;
  requerimientoFecha: string | null;
  requerimientoDestinatario: string | null;
  causaRaiz: string | null;
  medidaPreventiva: string | null;
  riesgoRecurrencia: string | null;
  proximaRevisionRecurrencia: string | null;
  resultadosIntangibles: string | null;
  evidenciaRecepcionSocial: string | null;
  expectativaConfianza: string | null;
  percepcionActores: string | null;
  percepcionActoresNota: string | null;
  legitimidadTerritorial: string | null;
};

function textoNormalizado(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function numeroNormalizado(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

export function normalizarCamposEfectivos(
  campos: Partial<CamposEfectivos>,
): CamposEfectivos {
  return {
    estadoSeguimientoId: numeroNormalizado(campos.estadoSeguimientoId),
    titulo: textoNormalizado(campos.titulo),
    descripcionInicial: textoNormalizado(campos.descripcionInicial),
    descripcionActual: textoNormalizado(campos.descripcionActual),
    fuenteTipo: textoNormalizado(campos.fuenteTipo),
    fuenteActualizacion: textoNormalizado(campos.fuenteActualizacion),
    documentoFuenteId: textoNormalizado(campos.documentoFuenteId),
    cadenciaMeses: numeroNormalizado(campos.cadenciaMeses),
    cadenciaDias: numeroNormalizado(campos.cadenciaDias),
    madurezProbatoria: textoNormalizado(campos.madurezProbatoria),
    climaSocial: textoNormalizado(campos.climaSocial),
    climaSocialNota: textoNormalizado(campos.climaSocialNota),
    respaldoDirectivo: textoNormalizado(campos.respaldoDirectivo),
    requerimientoOficio: textoNormalizado(campos.requerimientoOficio),
    requerimientoFecha: textoNormalizado(campos.requerimientoFecha),
    requerimientoDestinatario: textoNormalizado(
      campos.requerimientoDestinatario,
    ),
    causaRaiz: textoNormalizado(campos.causaRaiz),
    medidaPreventiva: textoNormalizado(campos.medidaPreventiva),
    riesgoRecurrencia: textoNormalizado(campos.riesgoRecurrencia),
    proximaRevisionRecurrencia: textoNormalizado(
      campos.proximaRevisionRecurrencia,
    ),
    resultadosIntangibles: textoNormalizado(campos.resultadosIntangibles),
    evidenciaRecepcionSocial: textoNormalizado(
      campos.evidenciaRecepcionSocial,
    ),
    expectativaConfianza: textoNormalizado(campos.expectativaConfianza),
    percepcionActores: textoNormalizado(campos.percepcionActores),
    percepcionActoresNota: textoNormalizado(campos.percepcionActoresNota),
    legitimidadTerritorial: textoNormalizado(campos.legitimidadTerritorial),
  };
}

/**
 * SHA-256 del JSON canónico de los campos efectivos. El orden es fijo para
 * que el mismo contenido produzca siempre el mismo hash.
 */
export function hashContenido(campos: Partial<CamposEfectivos>): string {
  const norm = normalizarCamposEfectivos(campos);
  const canonico = JSON.stringify([
    norm.estadoSeguimientoId,
    norm.titulo,
    norm.descripcionInicial,
    norm.descripcionActual,
    norm.fuenteTipo,
    norm.fuenteActualizacion,
    norm.documentoFuenteId,
    norm.cadenciaMeses,
    norm.cadenciaDias,
    norm.madurezProbatoria,
    norm.climaSocial,
    norm.climaSocialNota,
    norm.respaldoDirectivo,
    norm.requerimientoOficio,
    norm.requerimientoFecha,
    norm.requerimientoDestinatario,
    norm.causaRaiz,
    norm.medidaPreventiva,
    norm.riesgoRecurrencia,
    norm.proximaRevisionRecurrencia,
    norm.resultadosIntangibles,
    norm.evidenciaRecepcionSocial,
    norm.expectativaConfianza,
    norm.percepcionActores,
    norm.percepcionActoresNota,
    norm.legitimidadTerritorial,
  ]);
  return createHash("sha256").update(canonico).digest("hex");
}

function numeroOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Normaliza una columna `date` de PostgreSQL a `YYYY-MM-DD`. `pg` entrega las
 * fechas como `Date` a medianoche local; se usan los getters locales para no
 * desplazar el día por zona horaria.
 */
function fechaOrNull(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const texto = String(value).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(texto) ? texto.slice(0, 10) : null;
}

/**
 * Campos efectivos leídos de una fila de `core.compromisos`. Incluye los
 * campos de extensión de la migración 115 para que el hash de contenido y la
 * idempotencia detecten cambios sólo de extensión.
 */
export function camposEfectivosDesdeFila(
  row: Record<string, any>,
): CamposEfectivos {
  return {
    estadoSeguimientoId: numeroOrNull(row.estado_seguimiento_id),
    titulo: row.titulo ?? null,
    descripcionInicial: row.descripcion_inicial ?? null,
    descripcionActual: row.descripcion_actual ?? null,
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    documentoFuenteId: row.documento_fuente_id ?? null,
    cadenciaMeses: numeroOrNull(row.cadencia_meses),
    cadenciaDias: numeroOrNull(row.cadencia_dias),
    madurezProbatoria: row.madurez_probatoria ?? null,
    climaSocial: row.clima_social ?? null,
    climaSocialNota: row.clima_social_nota ?? null,
    respaldoDirectivo: row.respaldo_directivo ?? null,
    requerimientoOficio: row.requerimiento_oficio ?? null,
    requerimientoFecha: fechaOrNull(row.requerimiento_fecha),
    requerimientoDestinatario: row.requerimiento_destinatario ?? null,
    causaRaiz: row.causa_raiz ?? null,
    medidaPreventiva: row.medida_preventiva ?? null,
    riesgoRecurrencia: row.riesgo_recurrencia ?? null,
    proximaRevisionRecurrencia: fechaOrNull(
      row.proxima_revision_recurrencia,
    ),
    resultadosIntangibles: row.resultados_intangibles ?? null,
    evidenciaRecepcionSocial: row.evidencia_recepcion_social ?? null,
    expectativaConfianza: row.expectativa_confianza ?? null,
    percepcionActores: row.percepcion_actores ?? null,
    percepcionActoresNota: row.percepcion_actores_nota ?? null,
    legitimidadTerritorial: row.legitimidad_territorial ?? null,
  };
}

export function tieneFuenteVerificable(params: {
  fuenteActualizacion?: string | null;
  documentoFuenteId?: string | null;
}): boolean {
  return Boolean(
    (params.fuenteActualizacion ?? "").trim() ||
      (params.documentoFuenteId ?? "").trim(),
  );
}

export function validarFuente(params: {
  clase: ClaseCompromiso;
  estado: EstadoSeguimientoCodigo;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  madurezProbatoria: MadurezProbatoria | null;
  esLegado: boolean;
}): void {
  if (params.esLegado) return;

  const tieneFuente = tieneFuenteVerificable(params);

  if (params.clase === "accion_sensible") {
    if (params.madurezProbatoria === "con_evidencia" && !tieneFuente) {
      throw new ReglaError(
        422,
        "La madurez «con_evidencia» exige fuente verificable o documento fuente.",
        "FUENTE_REQUERIDA",
      );
    }
    return;
  }

  if (esEstadoSustantivo(params.estado) && !tieneFuente) {
    throw new ReglaError(
      422,
      "Todo estado sustantivo exige fuente verificable (relatoría, ayuda memoria, oficio o acta).",
      "FUENTE_REQUERIDA",
    );
  }
}

export function validarCadencia(
  clase: ClaseCompromiso,
  cadenciaMeses: number | null,
  cadenciaDias: number | null,
): void {
  if (cadenciaMeses !== null) {
    if (
      !Number.isInteger(cadenciaMeses) ||
      cadenciaMeses < 1 ||
      cadenciaMeses > 10
    ) {
      throw new ReglaError(
        422,
        "La cadencia en meses debe ser un entero entre 1 y 10.",
        "CADENCIA_INVALIDA",
      );
    }
  }
  if (cadenciaDias !== null) {
    if (!Number.isInteger(cadenciaDias) || cadenciaDias < 1 || cadenciaDias > 21) {
      throw new ReglaError(
        422,
        "La cadencia en días debe ser un entero entre 1 y 21.",
        "CADENCIA_INVALIDA",
      );
    }
  }
  if (clase === "compromiso" && cadenciaMeses === null) {
    throw new ReglaError(
      422,
      "El compromiso exige cadencia en meses (1–10).",
      "CADENCIA_INVALIDA",
    );
  }
  if (clase === "accion_sensible" && cadenciaDias === null) {
    throw new ReglaError(
      422,
      "La acción sensible exige cadencia en días (1–21).",
      "CADENCIA_INVALIDA",
    );
  }
}

export function validarClima(
  clima: ClimaSocial | null,
  nota: string | null,
): void {
  if (clima !== null && !CLIMAS_SOCIALES.includes(clima)) {
    throw new ReglaError(
      422,
      "El clima social debe ser «alineado», «tension_latente» o «cuestionado».",
      "CLIMA_INVALIDO",
    );
  }
  if (nota !== null && nota.length > 500) {
    throw new ReglaError(
      422,
      "La nota de clima social no puede superar 500 caracteres.",
      "INVALID_INPUT",
    );
  }
}

export function validarMadurez(madurez: MadurezProbatoria | null): void {
  if (madurez !== null && !MADUREZ_PROBATORIA.includes(madurez)) {
    throw new ReglaError(
      422,
      "La madurez probatoria debe ser «verbal», «borrador» o «con_evidencia».",
      "MADUREZ_INVALIDA",
    );
  }
}

export function validarFuenteTipo(tipo: FuenteTipo | null): void {
  if (tipo !== null && !FUENTES_TIPO.includes(tipo)) {
    throw new ReglaError(
      422,
      "El tipo de fuente debe ser relatoría, ayuda memoria, oficio, acta u otro.",
      "INVALID_INPUT",
    );
  }
}

export function politicaFuente(clase: ClaseCompromiso): {
  clase: ClaseCompromiso;
  requiereFuente: boolean;
  mensaje: string;
} {
  if (clase === "accion_sensible") {
    return {
      clase,
      requiereFuente: false,
      mensaje:
        "La acción sensible puede registrarse sin fuente; usa madurez probatoria (verbal, borrador, con_evidencia).",
    };
  }
  return {
    clase,
    requiereFuente: true,
    mensaje:
      "Todo estado sustantivo exige fuente verificable (relatoría, ayuda memoria, oficio o acta).",
  };
}

export function diasSinActualizacion(
  fechaEfectiva: Date | string | null | undefined,
  ahora: Date = new Date(),
): number | null {
  if (!fechaEfectiva) return null;
  const fecha =
    fechaEfectiva instanceof Date ? fechaEfectiva : new Date(fechaEfectiva);
  if (Number.isNaN(fecha.getTime())) return null;
  const ms = ahora.getTime() - fecha.getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

function sumarMeses(fecha: Date, meses: number): Date {
  const resultado = new Date(fecha.getTime());
  const dia = resultado.getUTCDate();
  resultado.setUTCMonth(resultado.getUTCMonth() + meses);
  // Si el día original no existe en el mes destino, se fija al último día.
  if (resultado.getUTCDate() !== dia) {
    resultado.setUTCDate(0);
  }
  return resultado;
}

export function calcularAlertaActualizacion(params: {
  clase: ClaseCompromiso;
  fechaEfectiva: Date | string | null | undefined;
  cadenciaMeses: number | null;
  cadenciaDias: number | null;
  ahora?: Date;
}): boolean {
  if (!params.fechaEfectiva) return false;
  const fecha =
    params.fechaEfectiva instanceof Date
      ? params.fechaEfectiva
      : new Date(params.fechaEfectiva);
  if (Number.isNaN(fecha.getTime())) return false;
  const ahora = params.ahora ?? new Date();

  if (params.clase === "accion_sensible") {
    const dias = diasSinActualizacion(fecha, ahora) ?? 0;
    return dias >= (params.cadenciaDias ?? 21);
  }
  const limite = sumarMeses(fecha, params.cadenciaMeses ?? 1);
  return limite.getTime() <= ahora.getTime();
}

/* ------------------------------------------------------------------ */
/* Resolución de catálogos (usa el cliente de la transacción)          */
/* ------------------------------------------------------------------ */

export async function resolveEstadoSeguimientoId(
  client: PoolClient,
  codigo: EstadoSeguimientoCodigo,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_estados_seguimiento where codigo = $1 limit 1`,
    [codigo],
  );
  const id = result.rows[0]?.id;
  if (id === undefined) {
    throw new ReglaError(
      422,
      `Estado de seguimiento inexistente: ${codigo}.`,
      "ESTADO_INVALIDO",
    );
  }
  return Number(id);
}

export async function resolveEstadoLegadoId(
  client: PoolClient,
  codigo: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_estados_compromiso
      where core.normalizar_ref(codigo) = core.normalizar_ref($1)
      limit 1`,
    [codigo],
  );
  const id = result.rows[0]?.id;
  if (id === undefined) {
    throw new ReglaError(
      422,
      `Estado legado inexistente: ${codigo}.`,
      "ESTADO_INVALIDO",
    );
  }
  return Number(id);
}

export async function validarDocumentoFuenteId(
  client: PoolClient,
  documentoId: string | null,
): Promise<void> {
  if (!documentoId) return;
  const result = await client.query<{ id: string }>(
    `select id from core.documentos where id::text = $1 limit 1`,
    [documentoId],
  );
  if (!result.rows[0]) {
    throw new ReglaError(
      422,
      "El documento fuente no existe o no es visible.",
      "INVALID_INPUT",
    );
  }
}
