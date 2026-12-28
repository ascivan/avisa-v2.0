import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  ReglaError,
  estadoSeguimientoDesdeLegado,
  exigirRolEscrituraSeguimiento,
  normalizarClase,
  normalizarEstadoSeguimiento,
} from "./commitments-reglas";

export type VinculoTipo = "deriva_de" | "vinculado_a";

export type VinculoItem = {
  id: string;
  tipo: VinculoTipo;
  direccion: "saliente" | "entrante";
  otro: {
    id: string;
    codigo: string;
    clase: string;
    titulo: string | null;
    estadoSeguimiento: string;
  };
  nota: string | null;
  creadoEn: string | null;
};

export type VinculoWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

function convertirRegla(error: unknown): never {
  if (error instanceof ReglaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function requiredText(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  return value.trim();
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizarTipoVinculo(value: string): VinculoTipo {
  const tipo = value.trim().toLowerCase();
  if (tipo === "deriva_de" || tipo === "vinculado_a") return tipo;
  throw new ApiError(
    422,
    "El tipo de vínculo debe ser «deriva_de» o «vinculado_a».",
    "VINCULO_INVALIDO",
  );
}

async function resolveCompromisoVinculo(
  client: PoolClient,
  ref: string,
): Promise<{
  id: string;
  codigo: string;
  nivel_clasificacion: number;
}> {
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
    nivel_clasificacion: Number(row.nivel_clasificacion ?? 2),
  };
}

export async function listVinculos(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: VinculoItem[]; total: number }> {
  const compromiso = await resolveCompromisoVinculo(client, compromisoRef);
  const result = await client.query(
    `select v.id,
            v.tipo,
            v.nota,
            v.creado_en,
            case when v.origen_id = $1 then 'saliente' else 'entrante' end as direccion,
            o.id as otro_id,
            o.codigo_compromiso as otro_codigo,
            o.clase as otro_clase,
            o.titulo as otro_titulo,
            es.codigo as otro_estado_seguimiento,
            ec.codigo as otro_estado_legado
       from core.compromiso_vinculos v
       join core.compromisos o
         on o.id = case when v.origen_id = $1 then v.destino_id else v.origen_id end
       left join core.cat_estados_seguimiento es on es.id = o.estado_seguimiento_id
       left join core.cat_estados_compromiso ec on ec.id = o.estado_id
      where v.anulado_en is null
        and (v.origen_id = $1 or v.destino_id = $1)
      order by v.creado_en desc, v.id`,
    [compromiso.id],
  );

  const items: VinculoItem[] = result.rows.map((row) => ({
    id: row.id,
    tipo: row.tipo as VinculoTipo,
    direccion: row.direccion as "saliente" | "entrante",
    otro: {
      id: row.otro_id,
      codigo: row.otro_codigo,
      clase: normalizarClase(row.otro_clase) ?? "compromiso",
      titulo: row.otro_titulo ?? null,
      estadoSeguimiento:
        normalizarEstadoSeguimiento(row.otro_estado_seguimiento) ??
        estadoSeguimientoDesdeLegado(row.otro_estado_legado),
    },
    nota: row.nota ?? null,
    creadoEn: isoOrNull(row.creado_en),
  }));

  return { items, total: items.length };
}

export async function createVinculo(
  client: PoolClient,
  ctx: VinculoWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<{
  id: string;
  origenId: string;
  destinoId: string;
  tipo: VinculoTipo;
  nota: string | null;
  creadoEn: string | null;
  direccion: "saliente";
}> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const input = asObject(body);
    const destinoRef = requiredText(input, "destinoId");
    const tipo = normalizarTipoVinculo(requiredText(input, "tipo"));
    const nota = optionalText(input, "nota") ?? null;

    const origen = await resolveCompromisoVinculo(client, compromisoRef);
    const destino = await resolveCompromisoVinculo(client, destinoRef);

    if (origen.id === destino.id) {
      throw new ApiError(
        422,
        "Un compromiso no puede vincularse consigo mismo.",
        "VINCULO_INVALIDO",
      );
    }

    const existente = await client.query<{ id: string }>(
      `select id from core.compromiso_vinculos
        where origen_id = $1
          and destino_id = $2
          and tipo = $3
          and anulado_en is null
        limit 1`,
      [origen.id, destino.id, tipo],
    );
    if (existente.rows[0]) {
      throw new ApiError(
        409,
        "El vínculo activo ya existe.",
        "VINCULO_DUPLICADO",
      );
    }

    const nivel = Math.max(
      origen.nivel_clasificacion,
      destino.nivel_clasificacion,
    );

    let inserted: Record<string, any>;
    try {
      const result = await client.query(
        `insert into core.compromiso_vinculos
           (origen_id, destino_id, tipo, nota, creado_por, nivel_clasificacion)
         values ($1, $2, $3, $4, $5::uuid, $6)
         returning *`,
        [origen.id, destino.id, tipo, nota, ctx.usuarioId || null, nivel],
      );
      inserted = result.rows[0] as Record<string, any>;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        throw new ApiError(
          409,
          "El vínculo activo ya existe.",
          "VINCULO_DUPLICADO",
        );
      }
      throw error;
    }

    await auditChange(client, {
      tabla: "core.compromiso_vinculos",
      registroId: inserted.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: inserted,
    });

    return {
      id: inserted.id,
      origenId: inserted.origen_id,
      destinoId: inserted.destino_id,
      tipo: inserted.tipo,
      nota: inserted.nota ?? null,
      creadoEn: isoOrNull(inserted.creado_en),
      direccion: "saliente",
    };
  } catch (error) {
    convertirRegla(error);
  }
}

export async function deleteVinculo(
  client: PoolClient,
  ctx: VinculoWriteContext,
  compromisoRef: string,
  vinculoId: string,
  motivo?: string,
): Promise<{ ok: true }> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromiso = await resolveCompromisoVinculo(client, compromisoRef);

    const currentResult = await client.query(
      `select *
         from core.compromiso_vinculos
        where id::text = $1
          and (origen_id = $2 or destino_id = $2)
          and anulado_en is null
        limit 1`,
      [vinculoId, compromiso.id],
    );
    const current = currentResult.rows[0] as Record<string, any> | undefined;
    if (!current) {
      throw new ApiError(404, "El vínculo no existe.", "NOT_FOUND");
    }

    const updated = (
      await client.query(
        `update core.compromiso_vinculos
            set anulado_en = now(),
                anulado_por = $2::uuid,
                motivo_anulacion = $3
          where id = $1
          returning *`,
        [current.id, ctx.usuarioId || null, motivo?.trim() || null],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_vinculos",
      registroId: current.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: updated,
    });

    return { ok: true };
  } catch (error) {
    convertirRegla(error);
  }
}
