/**
 * Reglas puras de los reportes de clima social vinculados a compromisos.
 *
 * Este módulo no importa `pg`, `next/server` ni `../errors` para poder probarse
 * con `node --experimental-strip-types --test`.
 */

import { normalizarClave } from "./commitments-reglas.ts";

export type NivelRiesgoClima = "bajo" | "medio" | "alto";

const RANGO_RIESGO: Record<NivelRiesgoClima, number> = {
  bajo: 1,
  medio: 2,
  alto: 3,
};

/** Normaliza `Alto`, `NIVEL MODERADO`, `riesgo bajo`, etc. */
export function normalizarNivelRiesgo(
  value: unknown,
): NivelRiesgoClima | null {
  if (typeof value !== "string") return null;
  const clave = normalizarClave(value);
  if (clave === "alto" || clave === "nivelalto" || clave === "riesgoalto") {
    return "alto";
  }
  if (
    clave === "medio" ||
    clave === "moderado" ||
    clave === "nivelmedio" ||
    clave === "nivelmoderado" ||
    clave === "riesgomedio" ||
    clave === "riesgomoderado"
  ) {
    return "medio";
  }
  if (clave === "bajo" || clave === "nivelbajo" || clave === "riesgobajo") {
    return "bajo";
  }
  return null;
}

function sinAcentos(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function textoDeFuente(valor: unknown): string {
  if (typeof valor === "string") return valor;
  if (Array.isArray(valor)) {
    return valor.map(textoDeFuente).filter(Boolean).join("\n");
  }
  if (valor && typeof valor === "object") {
    return Object.values(valor as Record<string, unknown>)
      .map(textoDeFuente)
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

const PATRONES_NIVEL = [
  /nivel\s+(?:de\s+riesgo\s*)?[:\-–—]?\s*(alto|medio|moderado|bajo)\b/gi,
  /riesgo\s+(?:de\s+)?(?:nivel\s+)?(alto|medio|moderado|bajo)\b/gi,
];

function nivelEnTexto(texto: string): NivelRiesgoClima | null {
  const normalizado = sinAcentos(texto);
  let mejor: NivelRiesgoClima | null = null;
  for (const patron of PATRONES_NIVEL) {
    patron.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = patron.exec(normalizado)) !== null) {
      const nivel = normalizarNivelRiesgo(match[1]);
      if (!nivel) continue;
      if (!mejor || RANGO_RIESGO[nivel] > RANGO_RIESGO[mejor]) {
        mejor = nivel;
      }
    }
  }
  return mejor;
}

/**
 * Deriva el nivel de riesgo del contenido de un reporte de clima social.
 *
 * Prioriza el campo explícito `nivel_riesgo`; si no existe, busca en `c28`
 * («ANÁLISIS DE RIESGO»), `c14` (resumen), el resumen ejecutivo y el texto
 * original. Si hay varias menciones, devuelve la de mayor severidad. Si no se
 * puede determinar, devuelve `null`.
 */
export function extraerNivelRiesgoClima(
  contenido: unknown,
  resumenEjecutivo?: string | null,
): NivelRiesgoClima | null {
  const obj =
    contenido && typeof contenido === "object" && !Array.isArray(contenido)
      ? (contenido as Record<string, unknown>)
      : {};

  const directo = normalizarNivelRiesgo(obj.nivel_riesgo ?? obj.nivelRiesgo);
  if (directo) return directo;

  const fuentes: unknown[] = [
    obj.c28,
    obj.c14,
    resumenEjecutivo,
    obj.resumen_ejecutivo,
    obj.resumenEjecutivo,
    obj.texto_original,
  ];
  for (const fuente of fuentes) {
    const texto = textoDeFuente(fuente);
    if (!texto.trim()) continue;
    const nivel = nivelEnTexto(texto);
    if (nivel) return nivel;
  }
  return null;
}
