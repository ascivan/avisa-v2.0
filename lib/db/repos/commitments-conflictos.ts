import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  calcularDiscrepancias,
  prepararMediacion,
  type DiscrepanciaCampo,
  type PropuestaMediacion,
} from "../../ia/mediacion";
import {
  ReglaError,
  exigirRolEscrituraSeguimiento,
  normalizarClase,
  type ClaseCompromiso,
} from "./commitments-reglas";
import { aplicarActualizacionCanonica } from "./commitments-seguimiento";
import { PropuestaReglaError } from "./commitments-propuestas-reglas";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ConflictoWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type ConflictoItem = {
  id: string;
  compromisoId: string;
  corteId: string | null;
  propuestaIds: string[];
  tipo: string;
  resumen: string | null;
  intereses: unknown;
  preguntas: unknown;
  sintesis: string | null;
  sintesisPropuesta: unknown;
  estado: string;
  modelo: string | null;
  creadoEn: string | null;
  resueltoPor: string | null;
  resueltoEn: string | null;
  resolucion: string | null;
  discrepancias?: DiscrepanciaCampo[];
};

function convertirError(error: unknown): never {
  if (error instanceof ReglaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  if (error instanceof PropuestaReglaError) {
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

function optionalText(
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

function optionalBoolean(
  body: Record<string, unknown>,
  key: string,
): boolean | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "boolean") {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  return value;
}

function optionalInt(
  body: Record<string, unknown>,
  key: string,
): number | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
}

function optionalUuidArray(
  body: Record<string, unknown>,
  key: string,
): string[] | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null || value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !UUID.test(item.trim())) {
      throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
    }
    ids.push(item.trim());
  }
  return ids;
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function mapConflicto(row: Record<string, any>): ConflictoItem {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    corteId: row.corte_id ?? null,
    propuestaIds: Array.isArray(row.propuesta_ids) ? row.propuesta_ids : [],
    tipo: row.tipo,
    resumen: row.resumen ?? null,
    intereses: row.intereses ?? null,
    preguntas: row.preguntas ?? null,
    sintesis: row.sintesis ?? null,
    sintesisPropuesta: row.sintesis_propuesta ?? null,
    estado: row.estado,
    modelo: row.modelo ?? null,
    creadoEn: isoOrNull(row.creado_en),
    resueltoPor: row.resuelto_por ?? null,
    resueltoEn: isoOrNull(row.resuelto_en),
    resolucion: row.resolucion ?? null,
  };
}

async function resolveCompromisoId(
  client: PoolClient,
  ref: string,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `select id from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return id;
}

async function cargarPropuestasMediacion(
  client: PoolClient,
  compromisoId: string,
  propuestaIds: string[],
  conflictoId: string,
): Promise<PropuestaMediacion[]> {
  const result = await client.query(
    `select p.id,
            p.area_id,
            p.area_texto,
            uo.siglas as area_siglas,
            p.texto_propuesto,
            p.propuesta,
            p.creado_en,
            p.estado
       from core.compromiso_propuestas p
       left join core.cat_unidades_organicas uo on uo.id = p.area_id
      where p.compromiso_id = $1
        and (
          p.id = any($2::uuid[])
          or p.conflicto_id = $3::uuid
        )
      order by p.creado_en asc, p.id`,
    [compromisoId, propuestaIds, conflictoId],
  );

  return result.rows.map((row) => {
    const propuesta =
      row.propuesta && typeof row.propuesta === "object" && !Array.isArray(row.propuesta)
        ? (row.propuesta as Record<string, unknown>)
        : null;
    const fuente =
      propuesta && typeof propuesta.fuenteActualizacion === "string"
        ? propuesta.fuenteActualizacion
        : null;
    return {
      id: row.id,
      areaId: row.area_id ?? null,
      area: row.area_siglas ?? row.area_texto ?? null,
      areaTexto: row.area_texto ?? null,
      texto: row.texto_propuesto ?? null,
      propuesta,
      fuente,
      fecha: isoOrNull(row.creado_en),
      estado: row.estado,
    } satisfies PropuestaMediacion;
  });
}

async function cargarConflicto(
  client: PoolClient,
  compromisoId: string,
  conflictoId: string,
): Promise<Record<string, any>> {
  const result = await client.query(
    `select *
       from core.compromiso_conflictos
      where id::text = $1
        and compromiso_id = $2
      limit 1`,
    [conflictoId, compromisoId],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(
      404,
      "El conflicto no existe.",
      "CONFLICTO_NO_ENCONTRADO",
    );
  }
  return row;
}

export async function listConflictos(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: ConflictoItem[]; total: number }> {
  const compromisoId = await resolveCompromisoId(client, compromisoRef);
  const result = await client.query(
    `select *
       from core.compromiso_conflictos
      where compromiso_id = $1
      order by creado_en desc, id`,
    [compromisoId],
  );

  const items: ConflictoItem[] = [];
  for (const row of result.rows) {
    const conflicto = mapConflicto(row);
    const propuestas = await cargarPropuestasMediacion(
      client,
      compromisoId,
      conflicto.propuestaIds,
      conflicto.id,
    );
    // Fallback de lectura: deriva los ids también de compromiso_propuestas
    // (por si el conflicto se reutilizó antes de que existiera el trigger).
    conflicto.propuestaIds = Array.from(
      new Set([...conflicto.propuestaIds, ...propuestas.map((p) => p.id)]),
    );
    conflicto.discrepancias = calcularDiscrepancias(propuestas);
    items.push(conflicto);
  }
  return { items, total: items.length };
}

export async function getConflictoById(
  client: PoolClient,
  compromisoRef: string,
  conflictoId: string,
): Promise<{ conflicto: ConflictoItem }> {
  const compromisoId = await resolveCompromisoId(client, compromisoRef);
  const row = await cargarConflicto(client, compromisoId, conflictoId);
  const conflicto = mapConflicto(row);
  const propuestas = await cargarPropuestasMediacion(
    client,
    compromisoId,
    conflicto.propuestaIds,
    conflicto.id,
  );
  conflicto.propuestaIds = Array.from(
    new Set([...conflicto.propuestaIds, ...propuestas.map((p) => p.id)]),
  );
  conflicto.discrepancias = calcularDiscrepancias(propuestas);
  return { conflicto };
}

/**
 * Busca un conflicto abierto del mismo compromiso y corte para reutilizarlo en
 * el flujo público (que no puede hacer UPDATE sobre `compromiso_conflictos`).
 */
export async function buscarConflictoAbierto(
  client: PoolClient,
  compromisoId: string,
  corteId: string | null,
): Promise<{ id: string } | null> {
  const result = await client.query<{ id: string }>(
    `select id
       from core.compromiso_conflictos
      where compromiso_id = $1
        and estado in ('abierto', 'en_mediacion')
        and corte_id is not distinct from $2::uuid
      order by creado_en desc
      limit 1`,
    [compromisoId, corteId],
  );
  return result.rows[0] ?? null;
}

export async function insertarConflicto(
  client: PoolClient,
  ctx: ConflictoWriteContext,
  params: {
    id: string;
    compromisoId: string;
    corteId: string | null;
    propuestaIds: string[];
    tipo: "contradiccion" | "tardia" | "multiple";
    resumen: string;
    nivelClasificacion: number;
    auditar?: boolean;
  },
): Promise<ConflictoItem> {
  const result = await client.query(
    `insert into core.compromiso_conflictos
       (id, compromiso_id, corte_id, propuesta_ids, tipo, resumen, estado,
        creado_por, nivel_clasificacion)
     values ($1::uuid, $2::uuid, $3::uuid, $4::uuid[], $5, $6, 'abierto',
             $7::uuid, $8)
     returning *`,
    [
      params.id,
      params.compromisoId,
      params.corteId,
      params.propuestaIds,
      params.tipo,
      params.resumen,
      ctx.usuarioId || null,
      params.nivelClasificacion,
    ],
  );
  const row = result.rows[0] as Record<string, any>;
  if (params.auditar && ctx.usuarioId && UUID.test(ctx.usuarioId)) {
    await auditChange(client, {
      tabla: "core.compromiso_conflictos",
      registroId: row.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: row,
    });
  }
  return mapConflicto(row);
}

export async function prepararMediacionConflicto(
  client: PoolClient,
  ctx: ConflictoWriteContext,
  compromisoRef: string,
  conflictoId: string,
  body: unknown,
): Promise<{
  conflictoId: string;
  estado: string;
  discrepancias: DiscrepanciaCampo[];
  intereses: unknown;
  preguntas: unknown;
  sintesis: string;
  sintesisPropuesta: Record<string, string>;
  modelo: string;
  generadoEn: string;
}> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const current = await cargarConflicto(client, compromisoId, conflictoId);
    if (current.estado === "resuelto" || current.estado === "descartado") {
      throw new ApiError(
        422,
        "El conflicto ya está resuelto o descartado.",
        "INVALID_INPUT",
      );
    }

    const input = asObject(body);
    const propuestaIds =
      optionalUuidArray(input, "propuestaIds") ??
      (Array.isArray(current.propuesta_ids) ? current.propuesta_ids : []);
    const instruccion = optionalText(input, "instruccion") ?? null;

    const propuestas = await cargarPropuestasMediacion(
      client,
      compromisoId,
      propuestaIds,
      conflictoId,
    );
    if (propuestas.length === 0) {
      throw new ApiError(
        422,
        "No hay propuestas para preparar la mediación.",
        "INVALID_INPUT",
      );
    }

    const compromisoResult = await client.query(
      `select c.clase,
              c.descripcion_actual,
              c.clima_social,
              c.madurez_probatoria,
              c.fuente_actualizacion
         from core.compromisos c
        where c.id = $1`,
      [compromisoId],
    );
    const compromiso = compromisoResult.rows[0] as Record<string, any> | undefined;
    const clase: ClaseCompromiso =
      normalizarClase(compromiso?.clase) ?? "multisectorial";

    const resultado = await prepararMediacion({
      clase,
      actual: {
        descripcionActual: compromiso?.descripcion_actual ?? null,
        climaSocial: compromiso?.clima_social ?? null,
        madurezProbatoria: compromiso?.madurez_probatoria ?? null,
        fuenteActualizacion: compromiso?.fuente_actualizacion ?? null,
      },
      propuestas,
      instruccion,
    });

    const updated = (
      await client.query(
        `update core.compromiso_conflictos
            set intereses = $2::jsonb,
                preguntas = $3::jsonb,
                sintesis = $4,
                sintesis_propuesta = $5::jsonb,
                modelo = $6,
                estado = case when estado = 'abierto' then 'en_mediacion' else estado end
          where id = $1
          returning *`,
        [
          current.id,
          JSON.stringify(resultado.intereses),
          JSON.stringify(resultado.preguntas),
          resultado.sintesis,
          JSON.stringify(resultado.sintesisPropuesta),
          resultado.modelo,
        ],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_conflictos",
      registroId: current.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: updated,
    });

    return {
      conflictoId: updated.id,
      estado: updated.estado,
      discrepancias: resultado.discrepancias,
      intereses: resultado.intereses,
      preguntas: resultado.preguntas,
      sintesis: resultado.sintesis,
      sintesisPropuesta: resultado.sintesisPropuesta,
      modelo: resultado.modelo,
      generadoEn: resultado.generadoEn,
    };
  } catch (error) {
    convertirError(error);
  }
}

export async function resolverConflicto(
  client: PoolClient,
  ctx: ConflictoWriteContext,
  compromisoRef: string,
  conflictoId: string,
  body: unknown,
): Promise<{
  ok: true;
  conflicto: ConflictoItem;
  resultado?: Record<string, unknown>;
}> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const current = await cargarConflicto(client, compromisoId, conflictoId);
    const input = asObject(body);

    const sintesis = optionalText(input, "sintesis") ?? null;
    const nota = optionalText(input, "nota") ?? null;
    const propuestaIdsInput = optionalUuidArray(input, "propuestaIds") ?? [];
    const propuestaIds =
      propuestaIdsInput.length > 0
        ? propuestaIdsInput
        : Array.isArray(current.propuesta_ids)
          ? (current.propuesta_ids as string[])
          : [];
    const crearActualizacion = optionalBoolean(input, "crearActualizacion") ?? false;
    const version = optionalInt(input, "version") ?? null;

    const resolucion =
      sintesis ?? nota ?? current.sintesis ?? "Conflicto resuelto.";

    const updated = (
      await client.query(
        `update core.compromiso_conflictos
            set estado = 'resuelto',
                resolucion = $2,
                resuelto_por = $3::uuid,
                resuelto_en = now()
          where id = $1
          returning *`,
        [current.id, resolucion, ctx.usuarioId || null],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_conflictos",
      registroId: current.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: updated,
    });

    if (propuestaIds.length > 0) {
      // Si se crea un corte canónico, las propuestas quedan consolidadas y no
      // pueden volver a consolidarse/rechazarse. Sin corte, solo se aceptan.
      const estadoPropuestas = crearActualizacion ? "consolidada" : "aceptada";
      const estadosOrigen = crearActualizacion
        ? ["pendiente", "conflicto", "aceptada"]
        : ["pendiente", "conflicto"];
      const actualizadas = await client.query(
        `update core.compromiso_propuestas
            set estado = $5,
                resuelto_por = $2::uuid,
                resuelto_en = now(),
                nota_resolucion = $3
          where compromiso_id = $1
            and id = any($4::uuid[])
            and estado = any($6::text[])
          returning *`,
        [
          compromisoId,
          ctx.usuarioId || null,
          nota ?? resolucion,
          propuestaIds,
          estadoPropuestas,
          estadosOrigen,
        ],
      );
      for (const row of actualizadas.rows) {
        await auditChange(client, {
          tabla: "core.compromiso_propuestas",
          registroId: row.id as string,
          accion: "UPDATE",
          usuarioId: ctx.usuarioId,
          rolCodigo: ctx.rolCodigo,
          despues: row,
        });
      }
    }

    let resultado: Record<string, unknown> | undefined;
    if (crearActualizacion) {
      const sintesisPropuesta =
        current.sintesis_propuesta &&
        typeof current.sintesis_propuesta === "object" &&
        !Array.isArray(current.sintesis_propuesta)
          ? { ...(current.sintesis_propuesta as Record<string, unknown>) }
          : {};
      const payload: Record<string, unknown> = { ...sintesisPropuesta };
      const descripcion =
        sintesis ??
        (typeof payload.descripcionActual === "string"
          ? payload.descripcionActual
          : null) ??
        current.sintesis;
      if (descripcion) payload.descripcionActual = descripcion;
      if (version !== null) payload.version = version;

      const aplicado = await aplicarActualizacionCanonica(
        client,
        ctx,
        compromisoId,
        payload,
        {
          origen: "propuesta_consolidada",
          propuestaId: propuestaIds[0] ?? null,
          nota: nota ?? resolucion,
        },
      );
      resultado = aplicado as unknown as Record<string, unknown>;
    }

    return {
      ok: true,
      conflicto: mapConflicto(updated),
      ...(resultado ? { resultado } : {}),
    };
  } catch (error) {
    convertirError(error);
  }
}

/**
 * Si ya no quedan propuestas pendientes/en conflicto asociadas al conflicto,
 * lo marca como resuelto. Lo llaman consolidar/rechazar propuesta.
 */
export async function actualizarConflictoTrasConsolidacion(
  client: PoolClient,
  conflictoId: string | null,
): Promise<void> {
  if (!conflictoId) return;
  const result = await client.query(
    `select id, compromiso_id, propuesta_ids, estado
       from core.compromiso_conflictos
      where id = $1
      limit 1`,
    [conflictoId],
  );
  const conflicto = result.rows[0] as Record<string, any> | undefined;
  if (!conflicto) return;
  if (conflicto.estado !== "abierto" && conflicto.estado !== "en_mediacion") {
    return;
  }

  const pendientes = await client.query<{ total: number }>(
    `select count(*)::int as total
       from core.compromiso_propuestas
      where compromiso_id = $1
        and (id = any($2::uuid[]) or conflicto_id = $3::uuid)
        and estado in ('pendiente', 'conflicto')`,
    [
      conflicto.compromiso_id,
      Array.isArray(conflicto.propuesta_ids) ? conflicto.propuesta_ids : [],
      conflictoId,
    ],
  );
  if ((pendientes.rows[0]?.total ?? 0) > 0) return;

  await client.query(
    `update core.compromiso_conflictos
        set estado = 'resuelto',
            resuelto_en = now(),
            resolucion = coalesce(resolucion, 'Propuestas resueltas')
      where id = $1`,
    [conflictoId],
  );
}
