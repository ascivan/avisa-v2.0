/**
 * Reglas puras de las extensiones de gobernanza de compromisos (migración 115):
 * respaldo directivo, bloqueo crónico, cumplido en papel, riesgo político,
 * legitimidad, calidad de respuesta, versión tardía, tendencia de clima y
 * participación simétrica.
 *
 * Este módulo no importa `next/server` ni `pg` para poder probarse con
 * `node --experimental-strip-types --test`.
 */

import {
  normalizarClase,
  normalizarClimaSocial,
  normalizarEstadoSeguimiento,
  normalizarClave,
  type ClimaSocial,
} from "./commitments-reglas.ts";

export type RespaldoDirectivo =
  | "ninguno"
  | "sectorista"
  | "direccion"
  | "alta_direccion";

export type RiesgoRecurrencia = "bajo" | "medio" | "alto";

export type ExpectativaConfianza = "alta" | "media" | "baja";

export type PercepcionActores = "favorable" | "neutra" | "desfavorable";

export type Legitimidad = "alta" | "media" | "baja";

export type CalidadRespuesta = "sustantiva" | "cosmetica" | "sin_cambio";

export type NivelEscalamiento = "direccion" | "alta_direccion";

export type EstadoEscalamiento =
  | "registrado"
  | "en_atencion"
  | "atendido"
  | "cerrado";

export type EstadoSesion =
  | "convocada"
  | "realizada"
  | "cerrada"
  | "cancelada";

export type EstadoConsentimiento =
  | "pendiente"
  | "confirmado"
  | "con_reservas"
  | "rechazado";

export type EstadoSensemaking = "pendiente" | "confirmado" | "con_reservas";

export type CanalDevolucion =
  | "reunion"
  | "oficio"
  | "correo"
  | "whatsapp"
  | "telefono"
  | "otro";

export type EstadoDevolucion = "enviado" | "recibido" | "respondido";

export type RolActorVinculo =
  | "actor_local"
  | "lider"
  | "ospa"
  | "autoridad"
  | "espacio_dialogo"
  | "otro";

export type PosicionActorVinculo = "a_favor" | "neutral" | "en_contra";

export type ModoFormulario = "minimo" | "completo";

export type TendenciaClima = "mejora" | "deterioro" | "estable" | "sin_datos";

export const RESPALDOS_DIRECTIVOS: readonly RespaldoDirectivo[] = [
  "ninguno",
  "sectorista",
  "direccion",
  "alta_direccion",
];

export const RIESGOS_RECURRENCIA: readonly RiesgoRecurrencia[] = [
  "bajo",
  "medio",
  "alto",
];

export const EXPECTATIVAS_CONFIANZA: readonly ExpectativaConfianza[] = [
  "alta",
  "media",
  "baja",
];

export const PERCEPCIONES_ACTORES: readonly PercepcionActores[] = [
  "favorable",
  "neutra",
  "desfavorable",
];

export const LEGITIMIDADES: readonly Legitimidad[] = ["alta", "media", "baja"];

export const POSICIONES_ACTOR_VINCULO: readonly PosicionActorVinculo[] = [
  "a_favor",
  "neutral",
  "en_contra",
];

export function normalizarRespaldoDirectivo(
  value: unknown,
): RespaldoDirectivo | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "ninguno" || clave === "ninguna") return "ninguno";
  if (clave === "sectorista") return "sectorista";
  if (clave === "direccion" || clave === "direccionoaipcs") return "direccion";
  if (clave === "altadireccion") return "alta_direccion";
  return null;
}

export function normalizarRiesgoRecurrencia(
  value: unknown,
): RiesgoRecurrencia | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "bajo" || clave === "baja") return "bajo";
  if (clave === "medio" || clave === "media") return "medio";
  if (clave === "alto" || clave === "alta") return "alto";
  return null;
}

export function normalizarExpectativaConfianza(
  value: unknown,
): ExpectativaConfianza | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "alta" || clave === "alto") return "alta";
  if (clave === "media" || clave === "medio") return "media";
  if (clave === "baja" || clave === "bajo") return "baja";
  return null;
}

export function normalizarPercepcionActores(
  value: unknown,
): PercepcionActores | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "favorable") return "favorable";
  if (clave === "neutra" || clave === "neutro") return "neutra";
  if (clave === "desfavorable") return "desfavorable";
  return null;
}

export function normalizarLegitimidad(value: unknown): Legitimidad | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "alta" || clave === "alto") return "alta";
  if (clave === "media" || clave === "medio") return "media";
  if (clave === "baja" || clave === "bajo") return "baja";
  return null;
}

export function normalizarNivelEscalamiento(
  value: unknown,
): NivelEscalamiento | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "direccion" || clave === "direccionoaipcs") return "direccion";
  if (clave === "altadireccion") return "alta_direccion";
  return null;
}

export function normalizarEstadoEscalamiento(
  value: unknown,
): EstadoEscalamiento | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "registrado") return "registrado";
  if (clave === "enatencion") return "en_atencion";
  if (clave === "atendido") return "atendido";
  if (clave === "cerrado") return "cerrado";
  return null;
}

export function normalizarEstadoSesion(value: unknown): EstadoSesion | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "convocada") return "convocada";
  if (clave === "realizada") return "realizada";
  if (clave === "cerrada") return "cerrada";
  if (clave === "cancelada") return "cancelada";
  return null;
}

export function normalizarEstadoConsentimiento(
  value: unknown,
): EstadoConsentimiento | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "pendiente") return "pendiente";
  if (clave === "confirmado" || clave === "confirmada") return "confirmado";
  if (clave === "conreservas" || clave === "conreserva") return "con_reservas";
  if (clave === "rechazado" || clave === "rechazada") return "rechazado";
  return null;
}

export function normalizarEstadoSensemaking(
  value: unknown,
): EstadoSensemaking | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "pendiente") return "pendiente";
  if (clave === "confirmado" || clave === "confirmada") return "confirmado";
  if (clave === "conreservas" || clave === "conreserva") return "con_reservas";
  return null;
}

export function normalizarCanalDevolucion(
  value: unknown,
): CanalDevolucion | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "reunion") return "reunion";
  if (clave === "oficio") return "oficio";
  if (clave === "correo" || clave === "email") return "correo";
  if (clave === "whatsapp") return "whatsapp";
  if (clave === "telefono") return "telefono";
  if (clave === "otro" || clave === "otra") return "otro";
  return null;
}

export function normalizarEstadoDevolucion(
  value: unknown,
): EstadoDevolucion | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "enviado" || clave === "enviada") return "enviado";
  if (clave === "recibido" || clave === "recibida") return "recibido";
  if (clave === "respondido" || clave === "respondida") return "respondido";
  return null;
}

export function normalizarRolActorVinculo(
  value: unknown,
): RolActorVinculo | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "actorlocal") return "actor_local";
  if (clave === "lider" || clave === "lideres") return "lider";
  if (clave === "ospa" || clave === "ospas") return "ospa";
  if (clave === "autoridad") return "autoridad";
  if (clave === "espaciodialogo" || clave === "espaciodedialogo") {
    return "espacio_dialogo";
  }
  if (clave === "otro" || clave === "otra") return "otro";
  return null;
}

export function normalizarPosicionActorVinculo(
  value: unknown,
): PosicionActorVinculo | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "afavor" || clave === "favor" || clave === "apoyo") {
    return "a_favor";
  }
  if (clave === "neutral" || clave === "neutro" || clave === "neutra") {
    return "neutral";
  }
  if (clave === "encontra" || clave === "contra" || clave === "oposicion") {
    return "en_contra";
  }
  return null;
}

export function normalizarModoFormulario(
  value: unknown,
): ModoFormulario | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "minimo" || clave === "minima" || clave === "compacto") {
    return "minimo";
  }
  if (clave === "completo" || clave === "completa") return "completo";
  return null;
}

/**
 * Bloqueo crónico de una acción sensible: dos ciclos completos de su cadencia
 * (21 días por defecto) sin movimiento efectivo.
 */
export function calcularBloqueoCronico(params: {
  clase: string | null | undefined;
  diasSinActualizacion: number | null | undefined;
  cadenciaDias: number | null | undefined;
}): boolean {
  if (normalizarClase(params.clase) !== "accion_sensible") return false;
  if (
    params.diasSinActualizacion === null ||
    params.diasSinActualizacion === undefined
  ) {
    return false;
  }
  const cadencia = params.cadenciaDias ?? 21;
  return params.diasSinActualizacion >= cadencia * 2;
}

/**
 * «Cumplido en papel»: regla canónica compartida con el frontend
 * (`cumplidoEnPapelDe` en `seguimiento.mapeo.ts`). El estado administrativo
 * dice cumplido, pero el clima social es cuestionado o tensionado, el riesgo
 * de recurrencia es alto o no hay evidencia de recepción social.
 *
 * La percepción de actores y la legitimidad territorial no forman parte de
 * esta regla: se muestran por separado y no convierten por sí solas un
 * cumplimiento en «cumplido en papel».
 */
export function calcularCumplidoEnPapel(params: {
  estadoSeguimiento: string | null | undefined;
  climaSocial: string | null | undefined;
  evidenciaRecepcionSocial: string | null | undefined;
  riesgoRecurrencia: string | null | undefined;
}): boolean {
  if (normalizarEstadoSeguimiento(params.estadoSeguimiento) !== "cumplido") {
    return false;
  }
  const clima = normalizarClimaSocial(params.climaSocial);
  const evidencia = (params.evidenciaRecepcionSocial ?? "").trim();
  const riesgo = normalizarRiesgoRecurrencia(params.riesgoRecurrencia);
  return (
    clima === "cuestionado" ||
    clima === "tension_latente" ||
    evidencia === "" ||
    riesgo === "alto"
  );
}

/**
 * Riesgo político inmediato: priorizado, cadencia vencida, conflicto abierto o
 * caso con nivel de riesgo alto.
 */
export function calcularRiesgoPolitico(params: {
  priorizado: boolean | null | undefined;
  alertaActualizacion: boolean | null | undefined;
  conflictoAbierto: boolean | null | undefined;
  nivelRiesgoCaso: string | null | undefined;
}): boolean {
  if (params.priorizado) return true;
  if (params.alertaActualizacion) return true;
  if (params.conflictoAbierto) return true;
  return normalizarClave(params.nivelRiesgoCaso ?? "") === "alto";
}

/**
 * Semáforo de legitimidad territorial. Si hay un valor explícito se respeta;
 * si no, se deriva de clima, expectativa, percepción y «cumplido en papel».
 */
export function calcularLegitimidad(params: {
  legitimidadTerritorial?: string | null;
  climaSocial?: string | null;
  expectativaConfianza?: string | null;
  percepcionActores?: string | null;
  cumplidoEnPapel?: boolean;
}): Legitimidad {
  const explicita = normalizarLegitimidad(params.legitimidadTerritorial);
  if (explicita) return explicita;

  const clima = normalizarClimaSocial(params.climaSocial);
  const expectativa = normalizarExpectativaConfianza(params.expectativaConfianza);
  const percepcion = normalizarPercepcionActores(params.percepcionActores);

  if (
    clima === "cuestionado" ||
    expectativa === "baja" ||
    percepcion === "desfavorable" ||
    params.cumplidoEnPapel === true
  ) {
    return "baja";
  }
  if (
    clima === "tension_latente" ||
    expectativa === "media" ||
    percepcion === "neutra"
  ) {
    return "media";
  }
  return "alta";
}

function normalizarTextoComparacion(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarTextoSinSignos(value: string): string {
  return value.replace(/[^a-z0-9]+/g, "");
}

/**
 * Calidad de una respuesta o propuesta:
 *   · `sin_cambio`: mismo texto normalizado;
 *   · `cosmetica`: sólo cambian signos, tildes, mayúsculas o espacios;
 *   · `sustantiva`: cambia el contenido.
 */
export function evaluarCalidadRespuesta(
  anterior: string | null | undefined,
  nuevo: string | null | undefined,
): CalidadRespuesta {
  const a = normalizarTextoComparacion(anterior);
  const b = normalizarTextoComparacion(nuevo);
  if (a === b) return "sin_cambio";
  if (normalizarTextoSinSignos(a) === normalizarTextoSinSignos(b)) {
    return "cosmetica";
  }
  return "sustantiva";
}

/**
 * Una propuesta es tardía si se envió contra un corte anterior al vigente o
 * con una versión base menor que la versión actual del compromiso.
 */
export function calcularEsTardia(params: {
  corteId?: string | null;
  ultimoCorteId?: string | null;
  versionBase?: number | null;
  versionActual?: number | null;
}): boolean {
  if (
    params.corteId &&
    params.ultimoCorteId &&
    params.corteId !== params.ultimoCorteId
  ) {
    return true;
  }
  if (
    params.versionBase !== null &&
    params.versionBase !== undefined &&
    params.versionActual !== null &&
    params.versionActual !== undefined &&
    params.versionBase < params.versionActual
  ) {
    return true;
  }
  return false;
}

export type ClimaHistorialItem = {
  version: number;
  fecha: string | null;
  climaSocial: string | null;
  climaSocialNota?: string | null;
  estadoSeguimiento?: string | null;
};

const RANGO_CLIMA: Record<ClimaSocial, number> = {
  cuestionado: 0,
  tension_latente: 1,
  alineado: 2,
};

/**
 * Tendencia del clima social a partir de los cortes. Regla alineada con el
 * frontend (`tendenciaClimaDe`): exige al menos dos cortes, ordena por fecha y
 * compara el primero con el último; si falta el clima en alguno de los extremos
 * devuelve `sin_datos`.
 */
export function calcularTendenciaClima(
  historial: readonly ClimaHistorialItem[],
): TendenciaClima {
  if (historial.length < 2) return "sin_datos";
  const orden = [...historial].sort((a, b) =>
    (a.fecha ?? "").localeCompare(b.fecha ?? ""),
  );
  const primero = normalizarClimaSocial(orden[0].climaSocial);
  const ultimo = normalizarClimaSocial(orden[orden.length - 1].climaSocial);
  if (!primero || !ultimo) return "sin_datos";
  const rangoPrimero = RANGO_CLIMA[primero];
  const rangoUltimo = RANGO_CLIMA[ultimo];
  if (rangoUltimo > rangoPrimero) return "mejora";
  if (rangoUltimo < rangoPrimero) return "deterioro";
  return "estable";
}

/** Participación simétrica: todas las áreas convocadas asistieron. */
export function calcularParticipacionSimetrica(
  convocadas: number,
  asistentes: number,
): {
  convocadas: number;
  asistentes: number;
  porcentaje: number;
  simetrica: boolean;
} {
  const total = Math.max(0, Math.trunc(convocadas));
  const presentes = Math.max(0, Math.trunc(asistentes));
  const porcentaje =
    total > 0 ? Math.round((Math.min(presentes, total) / total) * 1000) / 10 : 0;
  return {
    convocadas: total,
    asistentes: presentes,
    porcentaje,
    simetrica: total > 0 && presentes >= total,
  };
}
