/**
 * Ordenamiento de listados paginados.
 *
 * El cliente envía `sort=<columna>:<asc|desc>` (o varios niveles separados por
 * coma: `columna:asc,col2:desc`). El repositorio traduce cada columna a una
 * expresión SQL y aplica la dirección sobre TODOS los registros (antes de
 * paginar), no sólo sobre la página visible.
 *
 * Las columnas de texto se ordenan con `ordenTexto`: minúsculas, sin acentos y
 * con los símbolos primero (la base usa colación C.UTF-8, donde los símbolos
 * ASCII van antes que dígitos y letras).
 */

export type DireccionOrden = "asc" | "desc";

export type OpcionesOrden = {
  /** Cláusula de desempate que se añade al final si hay algún nivel válido. */
  desempate?: string;
  /** Máximo de niveles `columna:dir` que se aceptan (por defecto 4). */
  maxNiveles?: number;
};

const MAX_NIVELES_POR_DEFECTO = 4;

/** Expresión de orden alfanumérico (símbolos primero, sin acentos). */
export function ordenTexto(expr: string): string {
  return `translate(lower(${expr}), 'áéíóúüñ', 'aeiouun')`;
}

/**
 * Interpreta `sort` y devuelve la cláusula `order by`.
 *
 * Acepta varios niveles separados por coma (`col:asc,col2:desc`). Cada token
 * se parte en el primer `:` únicamente; las expresiones del mapa `columnas` se
 * tratan como opacas (pueden contener comas dentro de funciones, literales o
 * listas `IN`). Las columnas desconocidas o repetidas se ignoran.
 *
 * @param sort     valor recibido (`columna:asc`, `col:asc,col2:desc`…).
 * @param columnas mapa columna → expresión SQL.
 * @param defecto  cláusula por defecto si `sort` falta o no es válido.
 * @param opciones desempate opcional y tope de niveles.
 */
export function parsearOrden(
  sort: string | undefined,
  columnas: Record<string, string>,
  defecto: string,
  opciones?: OpcionesOrden,
): string {
  const valor = (sort ?? "").trim();
  if (!valor) return defecto;

  const maxNiveles = Math.max(
    1,
    Math.trunc(opciones?.maxNiveles ?? MAX_NIVELES_POR_DEFECTO),
  );
  const niveles: string[] = [];
  const vistas = new Set<string>();

  for (const token of valor.split(",")) {
    if (niveles.length >= maxNiveles) break;
    const limpio = token.trim();
    if (!limpio) continue;

    const separador = limpio.indexOf(":");
    const columna = (
      separador === -1 ? limpio : limpio.slice(0, separador)
    ).trim();
    if (!columna || vistas.has(columna)) continue;

    const expr = columnas[columna];
    if (!expr) continue;

    const direccion = (
      separador === -1 ? "" : limpio.slice(separador + 1)
    )
      .trim()
      .toLowerCase();
    const dir: DireccionOrden = direccion === "desc" ? "desc" : "asc";

    vistas.add(columna);
    niveles.push(`${expr} ${dir} nulls last`);
  }

  if (niveles.length === 0) return defecto;

  const desempate = opciones?.desempate?.trim();
  if (desempate) niveles.push(desempate);
  return niveles.join(", ");
}

/**
 * Igual que `parsearOrden`, pero conserva los valores heredados (`recent`,
 * `code`, `oldest`…) que no siguen el formato `columna:asc|desc`.
 *
 * @param legado mapa valor heredado → cláusula `order by` completa.
 */
export function parsearOrdenLegado(
  sort: string | undefined,
  columnas: Record<string, string>,
  legado: Record<string, string>,
  defecto: string,
  opciones?: OpcionesOrden,
): string {
  const valor = (sort ?? "").trim();
  if (!valor) return defecto;
  if (legado[valor]) return legado[valor];
  return parsearOrden(valor, columnas, defecto, opciones);
}
