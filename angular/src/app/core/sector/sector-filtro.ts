/**
 * Filtro territorial compartido por las vistas.
 *
 * El selector de la cabecera («Ámbito») elige un sectorista y sus regiones
 * asignadas. Cada vista usa esas regiones como filtro por defecto cuando el
 * usuario no ha fijado un filtro territorial propio (en la URL o en su estado).
 *
 * Convención de la URL/estado:
 *   · ausente            → aplica el ámbito del sectorista (si hay uno elegido)
 *   · `regiones=todos`   → el usuario limpió el filtro: no se aplica ninguno
 *   · `regiones=A,B`     → filtro explícito por esas regiones
 *   · `region=A`         → filtro explícito por una sola región (compatibilidad)
 *
 * No confundir con `AlcanceService` (`Norte`/`Centro`/`Sur`/`Oriente`/`Nacional`),
 * que es otro eje geográfico.
 */

/** Marca con la que una vista expresa «sin filtro de región». */
export const REGIONES_TODAS = 'todos';

export type SeleccionRegiones = {
  /** La vista trae un filtro territorial explícito (aunque sea «todas»). */
  presente: boolean;
  /** El usuario pidió explícitamente ver todas las regiones. */
  todas: boolean;
  /** Regiones explícitas elegidas en la vista. */
  regiones: readonly string[];
};

/** Lee el parámetro `regiones` (lista separada por comas o la marca `todos`). */
export function leerRegiones(valor: string | null | undefined): SeleccionRegiones {
  if (valor === null || valor === undefined) {
    return { presente: false, todas: false, regiones: [] };
  }
  const limpio = valor.trim();
  if (!limpio) return { presente: false, todas: false, regiones: [] };
  if (limpio.toLowerCase() === REGIONES_TODAS) {
    return { presente: true, todas: true, regiones: [] };
  }
  const regiones = limpio
    .split(',')
    .map((region) => region.trim())
    .filter(Boolean);
  return { presente: true, todas: false, regiones };
}

/**
 * Regiones efectivas de una vista: la selección explícita de la vista manda; si
 * no hay, se aplican las regiones del sectorista elegido en la cabecera.
 */
export function regionesEfectivas(
  delSectorista: readonly string[],
  seleccion: SeleccionRegiones,
): readonly string[] {
  if (seleccion.presente) return seleccion.todas ? [] : seleccion.regiones;
  return delSectorista;
}

/** `true` cuando el filtro vigente proviene del sectorista y no de la vista. */
export function usaAmbitoSectorista(
  delSectorista: readonly string[],
  seleccion: SeleccionRegiones,
): boolean {
  return !seleccion.presente && delSectorista.length > 0;
}

/** Texto breve para la barra de filtros cuando el ámbito está activo. */
export function ayudaAmbitoSectorista(
  nombreSectorista: string | null | undefined,
  regiones: readonly string[],
): string | null {
  if (regiones.length === 0) return null;
  const quien = nombreSectorista?.trim() ? ` de ${nombreSectorista.trim()}` : '';
  if (regiones.length === 1) return `Ámbito${quien}: ${regiones[0]}`;
  return `Ámbito${quien}: ${regiones.length} regiones — ${regiones.join(', ')}`;
}

/** Valor para el parámetro `regiones`: lista separada por comas o `null`. */
export function parametroRegiones(regiones: readonly string[]): string | null {
  const limpias = regiones.map((region) => region.trim()).filter(Boolean);
  return limpias.length > 0 ? limpias.join(',') : null;
}

/** Normaliza un nombre de región para comparar sin tildes ni mayúsculas. */
export function normalizarNombreRegion(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
