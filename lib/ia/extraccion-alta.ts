/**
 * Extracción asistida por IA para el ALTA de las tres clases.
 *
 * Reutiliza el motor determinista (y el hook LLM opcional) de
 * `extraccion-actualizacion.ts` y añade los campos propios del alta: acción,
 * título, cadencia, unidad y mesa/espacio. Nunca escribe el canónico: devuelve
 * propuestas campo por campo con diff, citas, confianza y política de fuente
 * para que el humano apruebe y el formulario de alta las guarde.
 *
 * Módulo puro: no importa `next/server` ni la base de datos.
 */

import {
  politicaFuente,
  type ClaseCompromiso,
} from "../db/repos/commitments-reglas.ts";
import {
  citaDe,
  confianzaDeCitas,
  crearPropuesta,
  dedupeCitas,
  extraerActualizacionIa,
  oracionesDeFuentes,
  recortar,
  type CitaIa,
  type ConfianzaIa,
  type FuenteIaResuelta,
  type OracionFuente,
  type PropuestaCampoIa,
} from "./extraccion-actualizacion.ts";
import type { EntornoIa } from "./proveedor.ts";

export type EntradaExtraccionAlta = {
  clase: ClaseCompromiso;
  instruccion?: string | null;
  fuentes: FuenteIaResuelta[];
};

export type ResultadoExtraccionAlta = {
  clase: ClaseCompromiso;
  politicaFuente: {
    clase: ClaseCompromiso;
    requiereFuente: boolean;
    mensaje: string;
  };
  propuestas: PropuestaCampoIa[];
  fuentes: CitaIa[];
  modelo: string;
  versionModelo: string | null;
  generadoEn: string;
};

const CAMPOS_ALTA: Record<ClaseCompromiso, ReadonlySet<string>> = {
  compromiso: new Set([
    "accion",
    "titulo",
    "descripcionInicial",
    "estadoSeguimiento",
    "fuenteTipo",
    "fuenteActualizacion",
    "cadenciaMeses",
    "climaSocial",
    "climaSocialNota",
    "unidad",
  ]),
  accion_sensible: new Set([
    "accion",
    "titulo",
    "descripcionInicial",
    "estadoSeguimiento",
    "fuenteTipo",
    "fuenteActualizacion",
    "cadenciaDias",
    "madurezProbatoria",
    "climaSocial",
    "climaSocialNota",
    "unidad",
  ]),
  multisectorial: new Set([
    "accion",
    "titulo",
    "descripcionInicial",
    "estadoSeguimiento",
    "fuenteTipo",
    "fuenteActualizacion",
    "cadenciaMeses",
    "climaSocial",
    "climaSocialNota",
    "unidad",
    "mesa",
  ]),
};

const ACCION_RE =
  /\b(acord|compromet|entreg|realiz|coordinar|gestion|instalar|implementar|elaborar|presentar|remitir|publicar|capacitar|atender|garantizar|promover|fortalecer|actualizar|revisar|informar|reportar)\b/i;

const CADENCIA_MESES_RE = /\bcada\s+(\d{1,2})\s+mes(?:es)?\b/i;
const CADENCIA_DIAS_RE = /\bcada\s+(\d{1,2})\s+d[ií]as?\b/i;
const MESES_PALABRA: Record<string, number> = {
  mensual: 1,
  bimestral: 2,
  trimestral: 3,
  cuatrimestral: 4,
  semestral: 6,
  anual: 12,
};
const DIAS_PALABRA: Record<string, number> = {
  diario: 1,
  diaria: 1,
  semanal: 7,
  quincenal: 15,
};

const UNIDAD_RE =
  /(?:área|unidad)\s+responsable\s*[:\-]\s*([^.;\n]{2,80})|responsable\s*[:\-]\s*([^.;\n]{2,80})/i;
const MESA_RE =
  /(?:mesa|espacio)\s+(?:de\s+diálogo\s+)?(?:OAIPCS-\d+|[^.;\n]{2,80})/i;

function buscarEnOraciones(
  oraciones: OracionFuente[],
  re: RegExp,
): { oracion: OracionFuente; match: RegExpExecArray } | null {
  for (const oracion of oraciones) {
    const match = re.exec(oracion.texto);
    if (match) return { oracion, match };
  }
  return null;
}

function mejorOracion(oraciones: OracionFuente[]): OracionFuente | null {
  if (oraciones.length === 0) return null;
  const puntuadas = oraciones.map((oracion, indice) => {
    const coincidencias = (oracion.texto.match(new RegExp(ACCION_RE.source, "gi")) ?? [])
      .length;
    const bonusDocumento = oracion.fuente.tipo === "documento" ? 1 : 0;
    const bonusLongitud =
      oracion.texto.length >= 20 && oracion.texto.length <= 320 ? 1 : 0;
    return {
      oracion,
      indice,
      score: coincidencias * 2 + bonusDocumento + bonusLongitud,
    };
  });
  puntuadas.sort((a, b) => b.score - a.score || a.indice - b.indice);
  return puntuadas[0]?.oracion ?? null;
}

function detectarCadencia(
  oraciones: OracionFuente[],
  clase: ClaseCompromiso,
): { campo: "cadenciaMeses" | "cadenciaDias"; valor: number; oracion: OracionFuente } | null {
  const esDias = clase === "accion_sensible";
  const re = esDias ? CADENCIA_DIAS_RE : CADENCIA_MESES_RE;
  const directa = buscarEnOraciones(oraciones, re);
  if (directa) {
    const valor = Number(directa.match[1]);
    const max = esDias ? 21 : 10;
    if (Number.isInteger(valor) && valor >= 1 && valor <= max) {
      return {
        campo: esDias ? "cadenciaDias" : "cadenciaMeses",
        valor,
        oracion: directa.oracion,
      };
    }
  }
  const palabras = esDias ? DIAS_PALABRA : MESES_PALABRA;
  for (const oracion of oraciones) {
    const norm = oracion.texto
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    for (const [palabra, valor] of Object.entries(palabras)) {
      if (!new RegExp(`\\b${palabra}\\b`, "i").test(norm)) continue;
      const max = esDias ? 21 : 10;
      if (valor >= 1 && valor <= max) {
        return {
          campo: esDias ? "cadenciaDias" : "cadenciaMeses",
          valor,
          oracion,
        };
      }
    }
  }
  return null;
}

function propuestaAlta(params: {
  campo: string;
  valorPropuesto: string | null;
  citas: CitaIa[];
  confianza: ConfianzaIa;
  requiereFuente: boolean;
}): PropuestaCampoIa | null {
  return crearPropuesta({
    campo: params.campo,
    valorAnterior: null,
    valorPropuesto: params.valorPropuesto,
    citas: params.citas,
    confianza: params.confianza,
    requiereFuente: params.requiereFuente,
  });
}

export async function extraerAltaIa(
  entrada: EntradaExtraccionAlta,
  opciones: {
    usarIa?: boolean;
    env?: EntornoIa;
    ahora?: Date;
  } = {},
): Promise<ResultadoExtraccionAlta> {
  const politica = politicaFuente(entrada.clase);
  const base = await extraerActualizacionIa(
    {
      clase: entrada.clase,
      tipo: "actualizacion",
      actual: {},
      instruccion: entrada.instruccion ?? null,
      fuentes: entrada.fuentes,
    },
    opciones,
  );

  const permitidos = CAMPOS_ALTA[entrada.clase];
  const propuestas: PropuestaCampoIa[] = [];

  // 1 · Campos reutilizados del motor de actualización.
  for (const propuesta of base.propuestas) {
    const campo =
      propuesta.campo === "descripcionActual"
        ? "descripcionInicial"
        : propuesta.campo;
    if (!permitidos.has(campo)) continue;
    propuestas.push({ ...propuesta, campo });
  }

  const oraciones = oracionesDeFuentes(entrada.fuentes);
  const agregar = (propuesta: PropuestaCampoIa | null): void => {
    if (propuesta) propuestas.push(propuesta);
  };

  // 2 · Acción / compromiso: la oración más representativa de las fuentes.
  const principal = mejorOracion(oraciones);
  if (principal) {
    const citas = [citaDe(principal)];
    const confianza = confianzaDeCitas(citas, entrada.fuentes);
    agregar(
      propuestaAlta({
        campo: "accion",
        valorPropuesto: recortar(principal.texto, 500),
        citas,
        confianza,
        requiereFuente: politica.requiereFuente,
      }),
    );
    agregar(
      propuestaAlta({
        campo: "titulo",
        valorPropuesto: recortar(principal.texto, 120),
        citas,
        confianza,
        requiereFuente: politica.requiereFuente,
      }),
    );
  }

  // 3 · Cadencia según la clase.
  const cadencia = detectarCadencia(oraciones, entrada.clase);
  if (cadencia) {
    const citas = [citaDe(cadencia.oracion)];
    agregar(
      propuestaAlta({
        campo: cadencia.campo,
        valorPropuesto: String(cadencia.valor),
        citas,
        confianza: confianzaDeCitas(citas, entrada.fuentes),
        requiereFuente: politica.requiereFuente,
      }),
    );
  }

  // 4 · Unidad / área responsable.
  const unidad = buscarEnOraciones(oraciones, UNIDAD_RE);
  if (unidad) {
    const valor = (unidad.match[1] ?? unidad.match[2] ?? "").trim();
    if (valor) {
      const citas = [citaDe(unidad.oracion)];
      agregar(
        propuestaAlta({
          campo: "unidad",
          valorPropuesto: recortar(valor, 120),
          citas,
          confianza: confianzaDeCitas(citas, entrada.fuentes),
          requiereFuente: politica.requiereFuente,
        }),
      );
    }
  }

  // 5 · Mesa / espacio de diálogo (sólo multisectorial).
  if (entrada.clase === "multisectorial") {
    const mesa = buscarEnOraciones(oraciones, MESA_RE);
    if (mesa) {
      const citas = [citaDe(mesa.oracion)];
      agregar(
        propuestaAlta({
          campo: "mesa",
          valorPropuesto: recortar(mesa.match[0].trim(), 160),
          citas,
          confianza: confianzaDeCitas(citas, entrada.fuentes),
          requiereFuente: politica.requiereFuente,
        }),
      );
    }
  }

  const fuentes = dedupeCitas(propuestas.flatMap((propuesta) => propuesta.citas));
  return {
    clase: entrada.clase,
    politicaFuente: base.politicaFuente,
    propuestas,
    fuentes,
    modelo: base.modelo,
    versionModelo: base.versionModelo,
    generadoEn: base.generadoEn,
  };
}
