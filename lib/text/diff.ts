/**
 * Diff de texto y de campos para el flujo de propuestas, IA y mediación.
 *
 * Módulo puro: no importa `next/server` ni la base de datos, para poder
 * probarse con `node --experimental-strip-types --test`.
 *
 * El diff es siempre servidor-side: el cliente nunca envía el diff calculado.
 * Se compara el texto canónico vigente contra el texto propuesto, línea por
 * línea o palabra por palabra según el caso, y se devuelve un resumen legible
 * más los cambios concretos.
 */

export type DiffCambioTipo = "igual" | "agregado" | "eliminado";

export type DiffCambio = {
  tipo: DiffCambioTipo;
  texto: string;
};

export type DiffTextoResultado = {
  resumen: string;
  cambios: DiffCambio[];
  cambio: boolean;
  agregados: number;
  eliminados: number;
  iguales: number;
};

export type DiffCampo = {
  campo: string;
  valorAnterior: string | null;
  valorPropuesto: string | null;
  cambio: boolean;
  resumen: string;
  cambios: DiffCambio[];
};

export type DiffCamposResultado = {
  resumen: string;
  campos: DiffCampo[];
  cambio: boolean;
};

/** Normaliza saltos de línea y recorta espacios al final de cada línea. */
export function normalizarTextoDiff(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .trim();
}

function dividirLineas(texto: string): string[] {
  if (!texto) return [];
  return texto.split("\n");
}

function dividirPalabras(texto: string): string[] {
  if (!texto) return [];
  // Conserva los separadores como tokens para reconstruir el texto legible.
  return texto.split(/(\s+)/).filter((token) => token.length > 0);
}

type CambioSecuencia<T> = { tipo: DiffCambioTipo; valor: T };

/**
 * Diff de dos secuencias por subsecuencia común más larga (LCS).
 *
 * Para textos muy largos se evita el coste cuadrático: se recorta el prefijo y
 * el sufijo comunes y, si el tramo central sigue siendo grande, se marca como
 * eliminado/agregado sin calcular la LCS completa. Así el endpoint nunca se
 * queda colgado con un documento enorme.
 */
function diffSecuencia<T>(
  a: readonly T[],
  b: readonly T[],
  iguales: (x: T, y: T) => boolean,
): CambioSecuencia<T>[] {
  let inicio = 0;
  while (inicio < a.length && inicio < b.length && iguales(a[inicio], b[inicio])) {
    inicio += 1;
  }
  let finA = a.length;
  let finB = b.length;
  while (finA > inicio && finB > inicio && iguales(a[finA - 1], b[finB - 1])) {
    finA -= 1;
    finB -= 1;
  }

  const resultado: CambioSecuencia<T>[] = [];
  for (let i = 0; i < inicio; i += 1) {
    resultado.push({ tipo: "igual", valor: a[i] });
  }

  const medioA = a.slice(inicio, finA);
  const medioB = b.slice(inicio, finB);

  if (medioA.length === 0) {
    for (const valor of medioB) resultado.push({ tipo: "agregado", valor });
  } else if (medioB.length === 0) {
    for (const valor of medioA) resultado.push({ tipo: "eliminado", valor });
  } else if (medioA.length * medioB.length > 1_000_000) {
    for (const valor of medioA) resultado.push({ tipo: "eliminado", valor });
    for (const valor of medioB) resultado.push({ tipo: "agregado", valor });
  } else {
    const n = medioA.length;
    const m = medioB.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () =>
      new Array<number>(m + 1).fill(0),
    );
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i][j] = iguales(medioA[i], medioB[j])
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (iguales(medioA[i], medioB[j])) {
        resultado.push({ tipo: "igual", valor: medioA[i] });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        resultado.push({ tipo: "eliminado", valor: medioA[i] });
        i += 1;
      } else {
        resultado.push({ tipo: "agregado", valor: medioB[j] });
        j += 1;
      }
    }
    while (i < n) {
      resultado.push({ tipo: "eliminado", valor: medioA[i] });
      i += 1;
    }
    while (j < m) {
      resultado.push({ tipo: "agregado", valor: medioB[j] });
      j += 1;
    }
  }

  for (let i = finA; i < a.length; i += 1) {
    resultado.push({ tipo: "igual", valor: a[i] });
  }
  return resultado;
}

function agruparCambios(cambios: CambioSecuencia<string>[]): DiffCambio[] {
  const resultado: DiffCambio[] = [];
  for (const cambio of cambios) {
    const ultimo = resultado[resultado.length - 1];
    if (ultimo && ultimo.tipo === cambio.tipo) {
      ultimo.texto += cambio.valor;
    } else {
      resultado.push({ tipo: cambio.tipo, texto: cambio.valor });
    }
  }
  return resultado;
}

/** Diff línea por línea; devuelve todas las líneas con su tipo. */
export function diffLineas(
  anterior: string | null | undefined,
  propuesto: string | null | undefined,
): DiffCambio[] {
  const a = dividirLineas(normalizarTextoDiff(anterior));
  const b = dividirLineas(normalizarTextoDiff(propuesto));
  return diffSecuencia(a, b, (x, y) => x === y).map((cambio) => ({
    tipo: cambio.tipo,
    texto: cambio.valor,
  }));
}

/** Diff palabra por palabra; agrupa tokens consecutivos del mismo tipo. */
export function diffPalabras(
  anterior: string | null | undefined,
  propuesto: string | null | undefined,
): DiffCambio[] {
  const a = dividirPalabras(normalizarTextoDiff(anterior));
  const b = dividirPalabras(normalizarTextoDiff(propuesto));
  return agruparCambios(diffSecuencia(a, b, (x, y) => x === y));
}

function resumenDeCambios(agregados: number, eliminados: number): string {
  if (agregados === 0 && eliminados === 0) return "Sin cambios";
  const partes: string[] = [];
  if (agregados > 0) {
    partes.push(`${agregados} ${agregados === 1 ? "agregado" : "agregados"}`);
  }
  if (eliminados > 0) {
    partes.push(
      `${eliminados} ${eliminados === 1 ? "eliminado" : "eliminados"}`,
    );
  }
  return partes.join(", ");
}

/**
 * Diff de un texto. Usa diff por palabras cuando ambos textos son de una sola
 * línea y cortos; en el resto de casos usa diff por líneas.
 */
export function diffTexto(
  anterior: string | null | undefined,
  propuesto: string | null | undefined,
): DiffTextoResultado {
  const a = normalizarTextoDiff(anterior);
  const b = normalizarTextoDiff(propuesto);
  const cambio = a !== b;
  if (!cambio) {
    return {
      resumen: "Sin cambios",
      cambios: [],
      cambio: false,
      agregados: 0,
      eliminados: 0,
      iguales: a ? dividirLineas(a).length : 0,
    };
  }

  const usarPalabras =
    !a.includes("\n") &&
    !b.includes("\n") &&
    a.length <= 2000 &&
    b.length <= 2000;

  const todos = usarPalabras ? diffPalabras(a, b) : diffLineas(a, b);
  const cambios = todos.filter((cambio) => cambio.tipo !== "igual");
  const agregados = cambios.filter((cambio) => cambio.tipo === "agregado").length;
  const eliminados = cambios.filter(
    (cambio) => cambio.tipo === "eliminado",
  ).length;
  const iguales = todos.filter((cambio) => cambio.tipo === "igual").length;

  return {
    resumen: resumenDeCambios(agregados, eliminados),
    cambios,
    cambio: true,
    agregados,
    eliminados,
    iguales,
  };
}

function valorATexto(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Diff campo por campo entre dos objetos. Por defecto solo devuelve los campos
 * que cambiaron; con `incluirIguales` devuelve también los que no cambiaron.
 */
export function diffCampos(
  anterior: Record<string, unknown>,
  propuesto: Record<string, unknown>,
  opciones: {
    campos?: readonly string[];
    incluirIguales?: boolean;
  } = {},
): DiffCamposResultado {
  const campos =
    opciones.campos ??
    Array.from(new Set([...Object.keys(anterior), ...Object.keys(propuesto)]));

  const resultado: DiffCampo[] = [];
  for (const campo of campos) {
    const valorAnterior = valorATexto(anterior[campo]);
    const valorPropuesto = valorATexto(propuesto[campo]);
    const diff = diffTexto(valorAnterior, valorPropuesto);
    if (!diff.cambio && !opciones.incluirIguales) continue;
    resultado.push({
      campo,
      valorAnterior,
      valorPropuesto,
      cambio: diff.cambio,
      resumen: diff.resumen,
      cambios: diff.cambios,
    });
  }

  const modificados = resultado.filter((campo) => campo.cambio);
  const resumen =
    modificados.length === 0
      ? "Sin cambios"
      : `${modificados.length} ${
          modificados.length === 1 ? "campo modificado" : "campos modificados"
        }: ${modificados.map((campo) => campo.campo).join(", ")}`;

  return {
    resumen,
    campos: resultado,
    cambio: modificados.length > 0,
  };
}
