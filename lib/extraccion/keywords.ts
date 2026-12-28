/**
 * Normalización y validación de keywords de extracción.
 *
 * Replica la regla de la SPA (`extraccion.palabras.ts`): minúsculas, sin
 * tildes, signos convertidos a espacio y espacios colapsados. No importa
 * código de Angular ni dependencias de Next para poder probarse con el runner
 * de Node.
 */

export const AMBITOS_EXTRACCION = ["whatsapp", "correo"] as const;
export type AmbitoExtraccion = (typeof AMBITOS_EXTRACCION)[number];

export const MAX_TERMINO = 80;

export class KeywordInvalidaError extends Error {
  readonly status = 422;
  readonly code: string;

  constructor(message: string, code = "CAMPO_INVALIDO") {
    super(message);
    this.name = "KeywordInvalidaError";
    this.code = code;
  }
}

/**
 * Normaliza un término con la misma regla que la SPA:
 * `toLowerCase` → NFD → sin diacríticos → lo que no sea `[a-z0-9]` a espacio →
 * espacios colapsados → trim.
 */
export function normalizarTermino(termino: string): string {
  return termino
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function esAmbitoValido(valor: unknown): valor is AmbitoExtraccion {
  return valor === "whatsapp" || valor === "correo";
}

/** Valida y devuelve el ámbito; lanza `KeywordInvalidaError` con `AMBITO_INVALIDO`. */
export function validarAmbito(valor: unknown): AmbitoExtraccion {
  if (!esAmbitoValido(valor)) {
    throw new KeywordInvalidaError(
      "El ámbito debe ser «whatsapp» o «correo».",
      "AMBITO_INVALIDO",
    );
  }
  return valor;
}

/**
 * Valida el término visible (1–80 caracteres tras trim) y que su forma
 * normalizada no quede vacía (p. ej. sólo signos).
 */
export function validarTermino(termino: unknown): string {
  if (typeof termino !== "string") {
    throw new KeywordInvalidaError("El término debe ser texto.");
  }
  const limpio = termino.trim();
  if (limpio.length < 1 || limpio.length > MAX_TERMINO) {
    throw new KeywordInvalidaError(
      `El término debe tener entre 1 y ${MAX_TERMINO} caracteres.`,
    );
  }
  if (!normalizarTermino(limpio)) {
    throw new KeywordInvalidaError(
      "El término debe contener al menos una letra o número.",
    );
  }
  return limpio;
}
