/**
 * Filtro territorial compartido por los repositorios.
 *
 * `region` (una sola) se conserva por compatibilidad. `regiones` (lista) llega
 * desde la cabecera de la SPA: el sectorista elegido aporta sus regiones
 * asignadas y la vista filtra por cualquiera de ellas. El valor puede ser un
 * nombre de `core.regiones` o un ubigeo de dos dígitos; la comparación se hace
 * con `core.normalizar_ref` para no depender de tildes ni mayúsculas.
 */

/** Parsea `regiones` (coma-separadas) de la query string. */
export function leerRegionesParam(
  valor: string | null | undefined,
): string[] | undefined {
  if (!valor) return undefined;
  const regiones = valor
    .split(",")
    .map((region) => region.trim())
    .filter((region) => region && region.toLowerCase() !== "todos");
  return regiones.length > 0 ? regiones : undefined;
}

/**
 * Condición SQL «la región de la expresión es alguna de las indicadas».
 * Devuelve `null` si no hay regiones que aplicar.
 *
 * `expresion` es una columna o expresión SQL que devuelve el nombre de la
 * región (por ejemplo `coalesce(rr.nombre, rd.nombre)`). Los valores viajan
 * como parámetro `text[]`, nunca interpolados.
 */
export function filtroRegionesSql(
  expresion: string,
  regiones: readonly string[] | undefined,
  bind: (valor: unknown) => string,
): string | null {
  const limpias = (regiones ?? [])
    .map((region) => region.trim())
    .filter(Boolean);
  if (limpias.length === 0) return null;
  const ref = bind(limpias);
  return `core.normalizar_ref(${expresion}) in (
    select core.normalizar_ref(x) from unnest(${ref}::text[]) as t(x)
  )`;
}
