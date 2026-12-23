/**
 * Ordenamiento de listados paginados.
 *
 * El cliente envía `sort=<columna>:<asc|desc>`. El repositorio traduce la
 * columna a una expresión SQL y aplica la dirección sobre TODOS los registros
 * (antes de paginar), no sólo sobre la página visible.
 *
 * Las columnas de texto se ordenan con `ordenTexto`: minúsculas, sin acentos y
 * con los símbolos primero (la base usa colación C.UTF-8, donde los símbolos
 * ASCII van antes que dígitos y letras).
 */

export type DireccionOrden = "asc" | "desc";

/** Expresión de orden alfanumérico (símbolos primero, sin acentos). */
export function ordenTexto(expr: string): string {
  return `translate(lower(${expr}), 'áéíóúüñ', 'aeiouun')`;
}

/**
 * Interpreta `sort` y devuelve la cláusula `order by`.
 *
 * @param sort     valor recibido (`columna:asc` o `columna:desc`).
 * @param columnas mapa columna → expresión SQL.
 * @param defecto  cláusula por defecto si `sort` falta o no es válido.
 */
export function parsearOrden(
  sort: string | undefined,
  columnas: Record<string, string>,
  defecto: string,
): string {
  const valor = (sort ?? "").trim();
  if (!valor) return defecto;
  const [columna, direccion] = valor.split(":");
  const expr = columnas[columna];
  if (!expr) return defecto;
  const dir: DireccionOrden = direccion === "desc" ? "desc" : "asc";
  return `${expr} ${dir} nulls last`;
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
): string {
  const valor = (sort ?? "").trim();
  if (!valor) return defecto;
  if (legado[valor]) return legado[valor];
  return parsearOrden(valor, columnas, defecto);
}
