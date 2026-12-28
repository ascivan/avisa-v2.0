import type { PoolClient } from "pg";

import { ApiError } from "../errors";

export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return body as Record<string, unknown>;
}

export function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

export function requiredText(
  body: Record<string, unknown>,
  key: string,
): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  return value.trim();
}

export function optionalText(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function optionalInt(
  body: Record<string, unknown>,
  key: string,
): number | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
  }
  throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
}

export function optionalBoolean(
  body: Record<string, unknown>,
  key: string,
): boolean | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalizado = value.trim().toLowerCase();
    if (["1", "true", "si", "sí", "on"].includes(normalizado)) return true;
    if (["0", "false", "no", "off", ""].includes(normalizado)) return false;
  }
  throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
}

export function optionalUuid(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!UUID.test(trimmed)) {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  return trimmed;
}

export function optionalDate(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Fecha inválida.", "INVALID_DATE");
  }
  const trimmed = value.trim();
  if (!ISO_DATE.test(trimmed)) {
    throw new ApiError(
      422,
      "La fecha debe tener formato YYYY-MM-DD.",
      "INVALID_DATE",
    );
  }
  const date = new Date(`${trimmed}T00:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== trimmed
  ) {
    throw new ApiError(422, "Fecha inválida.", "INVALID_DATE");
  }
  return trimmed;
}

export function optionalTimestamp(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Fecha inválida.", "INVALID_DATE");
  }
  const trimmed = value.trim();
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(422, "Fecha inválida.", "INVALID_DATE");
  }
  return date.toISOString();
}

export function optionalJson(
  body: Record<string, unknown>,
  key: string,
): unknown {
  if (!has(body, key)) return undefined;
  return body[key];
}

export function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type CompromisoResuelto = {
  id: string;
  codigo: string;
  nivelClasificacion: number;
};

export async function resolveCompromiso(
  client: PoolClient,
  ref: string,
): Promise<CompromisoResuelto> {
  const result = await client.query<{
    id: string;
    codigo: string;
    nivel_clasificacion: number | null;
  }>(
    `select id, codigo_compromiso as codigo, nivel_clasificacion
       from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return {
    id: row.id,
    codigo: row.codigo,
    nivelClasificacion: Number(row.nivel_clasificacion ?? 2),
  };
}

export async function resolveCompromisoId(
  client: PoolClient,
  ref: string,
): Promise<string> {
  const compromiso = await resolveCompromiso(client, ref);
  return compromiso.id;
}
