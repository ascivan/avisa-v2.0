/**
 * Reglas puras de feature flags (sin `pg` ni `next/server`) para poder probarlas
 * con `node --experimental-strip-types --test`.
 */

/**
 * Flags que el formulario público puede consultar sin sesión. El resto de
 * claves son internas y no se exponen en `/api/v1/feature-flags/publico`.
 */
export const PUBLIC_FEATURE_FLAG_KEYS = [
  "percepcion_actores",
  "formulario_minimo",
  "rendicion_cuentas",
] as const;

export type PublicFeatureFlagKey = (typeof PUBLIC_FEATURE_FLAG_KEYS)[number];

/** `true` salvo que el flag exista explícitamente desactivado. */
export function featureFlagActivo(
  mapa: Record<string, boolean>,
  clave: string,
): boolean {
  return mapa[clave] !== false;
}

/**
 * Includes de `getCommitmentById` que dependen de una extensión y el flag que
 * los habilita. Si el flag está apagado, el detalle devuelve la extensión vacía
 * (o `null`) en lugar de fallar con 503.
 */
export const EXTENSION_INCLUDE_FLAGS: Readonly<Record<string, string>> = {
  escalamientos: "escalamientos",
  sesiones: "sesiones_mediacion",
  sesionesMediacion: "sesiones_mediacion",
  devoluciones: "devolucion_actores",
  sensemaking: "sensemaking",
  percepciones: "percepcion_actores",
  actores: "vinculo_actores",
  rendicionCuentas: "rendicion_cuentas",
  "rendicion-cuentas": "rendicion_cuentas",
};

export function flagDeIncludeExtension(include: string): string | null {
  return EXTENSION_INCLUDE_FLAGS[include] ?? null;
}

export function includeExtensionHabilitado(
  mapa: Record<string, boolean>,
  include: string,
): boolean {
  const flag = flagDeIncludeExtension(include);
  if (!flag) return true;
  return featureFlagActivo(mapa, flag);
}

/**
 * Subconjunto de `incluir` cuyas extensiones están habilitadas por los flags.
 * Los includes que no son extensiones se conservan siempre.
 */
export function resolverIncludesExtension(
  mapa: Record<string, boolean>,
  incluir: Iterable<string>,
): Set<string> {
  const habilitados = new Set<string>();
  for (const include of incluir) {
    if (includeExtensionHabilitado(mapa, include)) habilitados.add(include);
  }
  return habilitados;
}

/** Filtra los flags a las claves seguras para el formulario público. */
export function filtrarFlagsPublicos<T extends { clave: string }>(
  flags: readonly T[],
): T[] {
  const permitidas = new Set<string>(PUBLIC_FEATURE_FLAG_KEYS);
  return flags.filter((flag) => permitidas.has(flag.clave));
}
