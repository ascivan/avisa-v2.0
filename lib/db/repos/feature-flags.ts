import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import {
  FEATURE_FLAG_DEFAULTS,
  FEATURE_FLAG_DEFAULT_MAP,
  type FeatureFlagDefault,
} from "./feature-flags-defaults";
import {
  featureFlagActivo,
  filtrarFlagsPublicos,
} from "./feature-flags-reglas";

export { featureFlagActivo } from "./feature-flags-reglas";

export type FeatureFlag = {
  clave: string;
  descripcion: string | null;
  activo: boolean;
  esExtension: boolean;
  valor: unknown;
  actualizadoEn: string | null;
};

export type FeatureFlagsResultado = {
  flags: FeatureFlag[];
  mapa: Record<string, boolean>;
  nucleo: FeatureFlag[];
  extensiones: FeatureFlag[];
  generatedAt: string;
};

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function defaultToFlag(def: FeatureFlagDefault): FeatureFlag {
  return {
    clave: def.clave,
    descripcion: def.descripcion,
    activo: def.activo,
    esExtension: def.esExtension,
    valor: null,
    actualizadoEn: null,
  };
}

function mapFlag(row: Record<string, any>): FeatureFlag {
  const clave = String(row.clave ?? "");
  const def = FEATURE_FLAG_DEFAULT_MAP[clave];
  return {
    clave,
    descripcion:
      typeof row.descripcion === "string"
        ? row.descripcion
        : (def?.descripcion ?? null),
    activo: row.activo === undefined ? (def?.activo ?? true) : Boolean(row.activo),
    esExtension:
      row.es_extension === undefined
        ? (def?.esExtension ?? true)
        : Boolean(row.es_extension),
    valor: row.valor ?? null,
    actualizadoEn: isoOrNull(row.actualizado_en),
  };
}

/**
 * Lista los feature flags combinando la tabla `core.feature_flags` con los
 * valores por defecto. Si la tabla no existe (migración 115 aún no aplicada)
 * devuelve los defaults sin romper la aplicación.
 */
export async function listFeatureFlags(
  client: PoolClient,
): Promise<FeatureFlag[]> {
  let rows: Record<string, any>[] = [];
  try {
    const result = await client.query(
      `select codigo as clave, descripcion, activo, es_extension, valor,
              coalesce(actualizado_en, activado_en) as actualizado_en
         from core.feature_flags
        order by es_extension, codigo`,
    );
    rows = result.rows as Record<string, any>[];
  } catch (error) {
    // 42P01: tabla ausente; 42703: columna ausente (base sin migrar a 115).
    // En ambos casos degradamos a los defaults sin romper la aplicación.
    const code = (error as { code?: string }).code;
    if (code !== "42P01" && code !== "42703") throw error;
  }

  const porClave = new Map<string, FeatureFlag>();
  for (const row of rows) {
    const flag = mapFlag(row);
    if (flag.clave) porClave.set(flag.clave, flag);
  }

  const resultado: FeatureFlag[] = [];
  for (const def of FEATURE_FLAG_DEFAULTS) {
    resultado.push(porClave.get(def.clave) ?? defaultToFlag(def));
    porClave.delete(def.clave);
  }
  for (const flag of porClave.values()) {
    resultado.push(flag);
  }
  return resultado;
}

export async function getFeatureFlags(
  client: PoolClient,
): Promise<FeatureFlagsResultado> {
  const flags = await listFeatureFlags(client);
  const mapa: Record<string, boolean> = {};
  for (const flag of flags) mapa[flag.clave] = flag.activo;
  return {
    flags,
    mapa,
    nucleo: flags.filter((flag) => !flag.esExtension),
    extensiones: flags.filter((flag) => flag.esExtension),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Flags públicos seguros para el formulario público (sin sesión). Devuelve
 * sólo las claves de `PUBLIC_FEATURE_FLAG_KEYS` como `{ flags, mapa }`.
 */
export async function getPublicFeatureFlags(
  client: PoolClient,
): Promise<{ flags: FeatureFlag[]; mapa: Record<string, boolean> }> {
  const flags = filtrarFlagsPublicos(await listFeatureFlags(client));
  const mapa: Record<string, boolean> = {};
  for (const flag of flags) mapa[flag.clave] = flag.activo;
  return { flags, mapa };
}

/**
 * Corta la operación con 503 si la extensión está deshabilitada. Se usa en los
 * endpoints de extensiones internas para degradarlas con un mensaje claro.
 */
export async function exigirFeatureFlag(
  client: PoolClient,
  clave: string,
): Promise<void> {
  const { mapa } = await getFeatureFlags(client);
  if (!featureFlagActivo(mapa, clave)) {
    throw new ApiError(
      503,
      `La extensión «${clave}» está deshabilitada.`,
      "FEATURE_DISABLED",
    );
  }
}
