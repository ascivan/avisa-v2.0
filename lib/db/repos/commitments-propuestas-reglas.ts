/**
 * Reglas puras de propuestas multisectoriales: normalización de campos,
 * diff servidor-side, hash de idempotencia, detección de conflictos y
 * construcción del payload de consolidación.
 *
 * Módulo puro (sin `next/server` ni `pg`) para probarse con
 * `node --experimental-strip-types --test`.
 */

import { createHash } from "node:crypto";

import { diffCampos, type DiffCampo } from "../../text/diff.ts";
import {
  normalizarClimaSocial,
  normalizarEstadoSeguimiento,
  normalizarFuenteTipo,
  normalizarMadurezProbatoria,
  type ClaseCompromiso,
} from "./commitments-reglas.ts";

export const CAMPOS_PROPUESTA_PERMITIDOS = [
  "titulo",
  "descripcionInicial",
  "descripcionActual",
  "fuenteTipo",
  "fuenteActualizacion",
  "documentoFuenteId",
  "cadenciaMeses",
  "cadenciaDias",
  "madurezProbatoria",
  "climaSocial",
  "climaSocialNota",
  "estadoSeguimiento",
] as const;

export const CAMPOS_PROPUESTA_DEFAULT = [
  "descripcionActual",
  "fuenteActualizacion",
  "climaSocial",
  "madurezProbatoria",
] as const;

export type CampoPropuesta = (typeof CAMPOS_PROPUESTA_PERMITIDOS)[number];

export type EstadoPropuesta =
  | "pendiente"
  | "aceptada"
  | "rechazada"
  | "consolidada"
  | "conflicto";

export type TipoConflicto = "contradiccion" | "tardia" | "multiple";

export class PropuestaReglaError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "PropuestaReglaError";
    this.status = status;
    this.code = code;
  }
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_DESCRIPCION = 10_000;
const MAX_TITULO = 200;
const MAX_FUENTE = 2_000;
const MAX_NOTA_CLIMA = 500;

function esObjeto(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function textoOpcional(
  value: unknown,
  campo: string,
  max: number,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new PropuestaReglaError(
      422,
      `El campo ${campo} debe ser texto.`,
      "INVALID_INPUT",
    );
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) {
    throw new PropuestaReglaError(
      422,
      `El campo ${campo} supera el máximo de ${max} caracteres.`,
      "INVALID_INPUT",
    );
  }
  return trimmed;
}

function enteroOpcional(
  value: unknown,
  campo: string,
  min: number,
  max: number,
): number | null {
  if (value === null || value === undefined) return null;
  let numero: number | null = null;
  if (typeof value === "number" && Number.isInteger(value)) {
    numero = value;
  } else if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    numero = Number(value.trim());
  }
  if (numero === null || numero < min || numero > max) {
    throw new PropuestaReglaError(
      422,
      `El campo ${campo} debe ser un entero entre ${min} y ${max}.`,
      "CADENCIA_INVALIDA",
    );
  }
  return numero;
}

/**
 * Normaliza y valida los campos propuestos por un área. Solo admite los campos
 * permitidos por el formulario; un campo fuera de la lista se rechaza.
 */
export function normalizarCamposPropuesta(
  campos: unknown,
  permitidos: readonly string[],
  _clase: ClaseCompromiso,
): Record<string, unknown> {
  if (!esObjeto(campos)) {
    throw new PropuestaReglaError(
      422,
      "Los campos de la propuesta deben ser un objeto.",
      "INVALID_INPUT",
    );
  }
  const permitidosSet = new Set(permitidos);
  const resultado: Record<string, unknown> = {};

  for (const [campo, valor] of Object.entries(campos)) {
    if (!permitidosSet.has(campo)) {
      throw new PropuestaReglaError(
        422,
        `El campo ${campo} no está permitido en este formulario.`,
        "INVALID_INPUT",
      );
    }
    switch (campo) {
      case "titulo":
        resultado[campo] = textoOpcional(valor, campo, MAX_TITULO);
        break;
      case "descripcionInicial":
      case "descripcionActual":
        resultado[campo] = textoOpcional(valor, campo, MAX_DESCRIPCION);
        break;
      case "fuenteActualizacion":
        resultado[campo] = textoOpcional(valor, campo, MAX_FUENTE);
        break;
      case "climaSocialNota":
        resultado[campo] = textoOpcional(valor, campo, MAX_NOTA_CLIMA);
        break;
      case "fuenteTipo": {
        if (valor === null || valor === undefined) {
          resultado[campo] = null;
        } else {
          const tipo = normalizarFuenteTipo(valor);
          if (!tipo) {
            throw new PropuestaReglaError(
              422,
              "Tipo de fuente inválido.",
              "INVALID_INPUT",
            );
          }
          resultado[campo] = tipo;
        }
        break;
      }
      case "climaSocial": {
        if (valor === null || valor === undefined) {
          resultado[campo] = null;
        } else {
          const clima = normalizarClimaSocial(valor);
          if (!clima) {
            throw new PropuestaReglaError(
              422,
              "Clima social inválido.",
              "CLIMA_INVALIDO",
            );
          }
          resultado[campo] = clima;
        }
        break;
      }
      case "madurezProbatoria": {
        if (valor === null || valor === undefined) {
          resultado[campo] = null;
        } else {
          const madurez = normalizarMadurezProbatoria(valor);
          if (!madurez) {
            throw new PropuestaReglaError(
              422,
              "Madurez probatoria inválida.",
              "MADUREZ_INVALIDA",
            );
          }
          resultado[campo] = madurez;
        }
        break;
      }
      case "estadoSeguimiento": {
        if (valor === null || valor === undefined) {
          resultado[campo] = null;
        } else {
          const estado = normalizarEstadoSeguimiento(valor);
          if (!estado) {
            throw new PropuestaReglaError(
              422,
              "Estado de seguimiento inválido.",
              "ESTADO_INVALIDO",
            );
          }
          resultado[campo] = estado;
        }
        break;
      }
      case "cadenciaMeses":
        resultado[campo] = enteroOpcional(valor, campo, 1, 10);
        break;
      case "cadenciaDias":
        resultado[campo] = enteroOpcional(valor, campo, 1, 21);
        break;
      case "documentoFuenteId": {
        if (valor === null || valor === undefined) {
          resultado[campo] = null;
        } else if (typeof valor === "string" && UUID.test(valor.trim())) {
          resultado[campo] = valor.trim();
        } else {
          throw new PropuestaReglaError(
            422,
            "documentoFuenteId inválido.",
            "INVALID_INPUT",
          );
        }
        break;
      }
      default:
        throw new PropuestaReglaError(
          422,
          `El campo ${campo} no está permitido en este formulario.`,
          "INVALID_INPUT",
        );
    }
  }

  return resultado;
}

/** Diff servidor-side de la propuesta contra los campos canónicos vigentes. */
export function construirDiffPropuesta(
  actual: Record<string, unknown>,
  campos: Record<string, unknown>,
  textoPropuesto?: string | null,
): { resumen: string; campos: DiffCampo[]; cambio: boolean } {
  const propuesto: Record<string, unknown> = { ...campos };
  if (
    textoPropuesto !== null &&
    textoPropuesto !== undefined &&
    (propuesto.descripcionActual === undefined ||
      propuesto.descripcionActual === null)
  ) {
    propuesto.descripcionActual = textoPropuesto;
  }
  const diff = diffCampos(actual, propuesto, {
    campos: Object.keys(propuesto),
  });
  return { resumen: diff.resumen, campos: diff.campos, cambio: diff.cambio };
}

function jsonCanonico(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => jsonCanonico(item)).join(",")}]`;
  }
  const objeto = value as Record<string, unknown>;
  const claves = Object.keys(objeto).sort();
  return `{${claves
    .map((clave) => `${JSON.stringify(clave)}:${jsonCanonico(objeto[clave])}`)
    .join(",")}}`;
}

/** Hash SHA-256 del payload de la propuesta para deduplicar envíos. */
export function hashPropuesta(payload: {
  compromisoId: string;
  campos: Record<string, unknown>;
  textoPropuesto?: string | null;
}): string {
  const canonico = jsonCanonico({
    compromisoId: payload.compromisoId,
    campos: payload.campos,
    textoPropuesto: payload.textoPropuesto ?? null,
  });
  return createHash("sha256").update(canonico).digest("hex");
}

export function evaluarIdempotencia(
  existente: { hashPropuesta: string | null } | null,
  hashNuevo: string,
): "nuevo" | "reutilizar" | "conflicto" {
  if (!existente) return "nuevo";
  if (existente.hashPropuesta === hashNuevo) return "reutilizar";
  return "conflicto";
}

/**
 * Decide el tipo de conflicto a partir de las señales detectadas:
 * propuesta tardía (corte base anterior al vigente), contradicción entre áreas
 * o múltiples versiones.
 */
export function detectarTipoConflicto(params: {
  corteEsUltimo: boolean;
  contradiccion: boolean;
  areasDistintas: number;
}): TipoConflicto | null {
  if (!params.corteEsUltimo && params.contradiccion) return "multiple";
  if (!params.corteEsUltimo) return "tardia";
  if (params.contradiccion) return "contradiccion";
  if (params.areasDistintas >= 3) return "multiple";
  return null;
}

function normalizarComparacion(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export type PropuestaComparable = {
  id: string;
  areaKey: string;
  areaLabel: string;
  campos: Record<string, unknown>;
  textoPropuesto?: string | null;
};

/**
 * Compara la propuesta nueva contra las propuestas vigentes de otras áreas y
 * devuelve si hay contradicción y en qué campos.
 */
export function compararPropuestasContradictorias(
  nueva: {
    campos: Record<string, unknown>;
    textoPropuesto?: string | null;
  },
  existentes: PropuestaComparable[],
  areaKeyNueva: string,
): { contradiccion: boolean; campos: string[]; areas: string[] } {
  const camposContradictorios = new Set<string>();
  const areas = new Set<string>();

  const camposNueva: Record<string, unknown> = { ...nueva.campos };
  if (
    nueva.textoPropuesto !== null &&
    nueva.textoPropuesto !== undefined &&
    (camposNueva.descripcionActual === undefined ||
      camposNueva.descripcionActual === null)
  ) {
    camposNueva.descripcionActual = nueva.textoPropuesto;
  }

  for (const existente of existentes) {
    if (existente.areaKey === areaKeyNueva) continue;
    const camposExistente: Record<string, unknown> = { ...existente.campos };
    if (
      existente.textoPropuesto !== null &&
      existente.textoPropuesto !== undefined &&
      (camposExistente.descripcionActual === undefined ||
        camposExistente.descripcionActual === null)
    ) {
      camposExistente.descripcionActual = existente.textoPropuesto;
    }

    let contradice = false;
    for (const [campo, valorNuevo] of Object.entries(camposNueva)) {
      if (!(campo in camposExistente)) continue;
      const a = normalizarComparacion(valorNuevo);
      const b = normalizarComparacion(camposExistente[campo]);
      if (a && b && a !== b) {
        camposContradictorios.add(campo);
        contradice = true;
      }
    }
    if (contradice) areas.add(existente.areaLabel);
  }

  return {
    contradiccion: camposContradictorios.size > 0,
    campos: Array.from(camposContradictorios).sort(),
    areas: Array.from(areas),
  };
}

/**
 * Construye el payload canónico de consolidación a partir de la propuesta
 * almacenada y los campos aprobados por el humano.
 */
export function construirPayloadConsolidacion(
  propuesta: unknown,
  camposAprobados: readonly string[] | null,
  version: number | null,
  nota: string | null,
): Record<string, unknown> {
  if (!esObjeto(propuesta)) {
    throw new PropuestaReglaError(
      422,
      "La propuesta no tiene campos válidos.",
      "INVALID_INPUT",
    );
  }
  const permitidos = new Set<string>(CAMPOS_PROPUESTA_PERMITIDOS);
  let claves: string[];
  if (camposAprobados && camposAprobados.length > 0) {
    for (const campo of camposAprobados) {
      if (!permitidos.has(campo)) {
        throw new PropuestaReglaError(
          422,
          `El campo ${campo} no se puede consolidar.`,
          "INVALID_INPUT",
        );
      }
    }
    claves = Array.from(new Set(camposAprobados));
  } else {
    claves = Object.keys(propuesta).filter((clave) => permitidos.has(clave));
  }

  const payload: Record<string, unknown> = {};
  for (const clave of claves) {
    if (clave in propuesta) payload[clave] = propuesta[clave];
  }
  if (Object.keys(payload).length === 0) {
    throw new PropuestaReglaError(
      422,
      "No hay campos aprobados para consolidar.",
      "INVALID_INPUT",
    );
  }
  if (version !== null && version !== undefined) payload.version = version;
  if (nota !== null && nota !== undefined) payload.nota = nota;
  return payload;
}

export function esPropuestaResoluble(estado: string): boolean {
  // `aceptada` sigue siendo resoluble: el conflicto se resolvió sin crear un
  // corte canónico, pero la propuesta aún no se consolidó ni se rechazó.
  return (
    estado === "pendiente" ||
    estado === "conflicto" ||
    estado === "aceptada"
  );
}

export function normalizarEstadoPropuesta(
  estado: string,
): EstadoPropuesta | null {
  const normalizado = estado.trim().toLowerCase();
  if (
    normalizado === "pendiente" ||
    normalizado === "aceptada" ||
    normalizado === "rechazada" ||
    normalizado === "consolidada" ||
    normalizado === "conflicto"
  ) {
    return normalizado;
  }
  return null;
}
