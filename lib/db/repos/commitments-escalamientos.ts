import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import { exigirRolEscrituraSeguimiento } from "./commitments-reglas";
import {
  asObject,
  isoOrNull,
  optionalDate,
  optionalText,
  requiredText,
  resolveCompromiso,
  type CompromisoResuelto,
} from "./commitments-extensiones-comun";
import {
  normalizarEstadoEscalamiento,
  normalizarNivelEscalamiento,
  type EstadoEscalamiento,
  type NivelEscalamiento,
} from "./commitments-extensiones-reglas";
import { exigirFeatureFlag } from "./feature-flags";

export type EscalamientoWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type EscalamientoItem = {
  id: string;
  compromisoId: string;
  motivo: string;
  destinatario: string | null;
  oficio: string | null;
  fecha: string | null;
  nivel: NivelEscalamiento;
  estado: EstadoEscalamiento;
  respuesta: string | null;
  escaladoPor: string | null;
  escaladoPorNombre: string | null;
  creadoEn: string | null;
  actualizadoEn: string | null;
};

const ESCALAMIENTO_SELECT = `
  select e.id,
         e.compromiso_id,
         e.motivo,
         e.destinatario,
         e.oficio,
         to_char(e.fecha, 'YYYY-MM-DD') as fecha,
         e.nivel,
         e.estado,
         e.respuesta,
         e.escalado_por,
         u.nombre as escalado_por_nombre,
         e.creado_en,
         e.actualizado_en
    from core.compromiso_escalamientos e
    left join core.usuarios u on u.id = e.escalado_por
`;

function mapEscalamiento(row: Record<string, any>): EscalamientoItem {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    motivo: row.motivo,
    destinatario: row.destinatario ?? null,
    oficio: row.oficio ?? null,
    fecha: row.fecha ?? null,
    nivel: normalizarNivelEscalamiento(row.nivel) ?? "alta_direccion",
    estado: normalizarEstadoEscalamiento(row.estado) ?? "registrado",
    respuesta: row.respuesta ?? null,
    escaladoPor: row.escalado_por ?? null,
    escaladoPorNombre: row.escalado_por_nombre ?? null,
    creadoEn: isoOrNull(row.creado_en),
    actualizadoEn: isoOrNull(row.actualizado_en),
  };
}

async function fetchEscalamiento(
  client: PoolClient,
  id: string,
): Promise<EscalamientoItem> {
  const result = await client.query(
    `${ESCALAMIENTO_SELECT} where e.id = $1::uuid limit 1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "El escalamiento no existe.", "NOT_FOUND");
  }
  return mapEscalamiento(row);
}

export async function listEscalamientos(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: EscalamientoItem[]; total: number }> {
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query(
    `${ESCALAMIENTO_SELECT}
      where e.compromiso_id = $1::uuid
      order by e.creado_en desc, e.id`,
    [compromiso.id],
  );
  const items = result.rows.map(mapEscalamiento);
  return { items, total: items.length };
}

export async function createEscalamiento(
  client: PoolClient,
  ctx: EscalamientoWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<EscalamientoItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "escalamientos");

  const input = asObject(body);
  const motivo = requiredText(input, "motivo");
  const destinatario = optionalText(input, "destinatario") ?? null;
  const oficio = optionalText(input, "oficio") ?? null;
  const fecha = optionalDate(input, "fecha") ?? null;
  const respuesta = optionalText(input, "respuesta") ?? null;

  const nivelRaw = optionalText(input, "nivel");
  const nivel: NivelEscalamiento =
    nivelRaw === undefined || nivelRaw === null
      ? "alta_direccion"
      : (normalizarNivelEscalamiento(nivelRaw) ?? null) ??
        (() => {
          throw new ApiError(
            422,
            "El nivel debe ser «direccion» o «alta_direccion».",
            "INVALID_INPUT",
          );
        })();

  const estadoRaw = optionalText(input, "estado");
  const estado: EstadoEscalamiento =
    estadoRaw === undefined || estadoRaw === null
      ? "registrado"
      : (normalizarEstadoEscalamiento(estadoRaw) ?? null) ??
        (() => {
          throw new ApiError(
            422,
            "Estado de escalamiento inválido.",
            "INVALID_INPUT",
          );
        })();

  const compromiso: CompromisoResuelto = await resolveCompromiso(
    client,
    compromisoRef,
  );

  const inserted = (
    await client.query(
      `insert into core.compromiso_escalamientos
         (compromiso_id, motivo, destinatario, oficio, fecha, nivel, estado,
          respuesta, escalado_por, nivel_clasificacion)
       values ($1::uuid, $2, $3, $4, $5::date, $6, $7, $8, $9::uuid, $10)
       returning *`,
      [
        compromiso.id,
        motivo,
        destinatario,
        oficio,
        fecha,
        nivel,
        estado,
        respuesta,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_escalamientos",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  return fetchEscalamiento(client, inserted.id as string);
}

export async function updateEscalamiento(
  client: PoolClient,
  ctx: EscalamientoWriteContext,
  compromisoRef: string,
  escalamientoId: string,
  body: unknown,
): Promise<EscalamientoItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "escalamientos");

  const compromiso = await resolveCompromiso(client, compromisoRef);
  const currentResult = await client.query(
    `select *
       from core.compromiso_escalamientos
      where id::text = $1
        and compromiso_id = $2::uuid
      limit 1
      for update`,
    [escalamientoId, compromiso.id],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "El escalamiento no existe.", "NOT_FOUND");
  }

  const input = asObject(body);
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const estadoRaw = optionalText(input, "estado");
  if (estadoRaw !== undefined) {
    if (estadoRaw === null) {
      throw new ApiError(422, "Estado de escalamiento inválido.", "INVALID_INPUT");
    }
    const estado = normalizarEstadoEscalamiento(estadoRaw);
    if (!estado) {
      throw new ApiError(422, "Estado de escalamiento inválido.", "INVALID_INPUT");
    }
    add("estado", estado);
  }
  const nivelRaw = optionalText(input, "nivel");
  if (nivelRaw !== undefined) {
    if (nivelRaw === null) {
      throw new ApiError(422, "Nivel de escalamiento inválido.", "INVALID_INPUT");
    }
    const nivel = normalizarNivelEscalamiento(nivelRaw);
    if (!nivel) {
      throw new ApiError(422, "Nivel de escalamiento inválido.", "INVALID_INPUT");
    }
    add("nivel", nivel);
  }
  const respuesta = optionalText(input, "respuesta");
  if (respuesta !== undefined) add("respuesta", respuesta);
  const destinatario = optionalText(input, "destinatario");
  if (destinatario !== undefined) add("destinatario", destinatario);
  const oficio = optionalText(input, "oficio");
  if (oficio !== undefined) add("oficio", oficio);
  const fecha = optionalDate(input, "fecha");
  if (fecha !== undefined) add("fecha", fecha, "::date");

  if (sets.length === 0) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }

  params.push(current.id);
  const updated = (
    await client.query(
      `update core.compromiso_escalamientos
          set ${sets.join(", ")}, actualizado_en = now()
        where id = $${params.length}
        returning *`,
      params,
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_escalamientos",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  return fetchEscalamiento(client, current.id as string);
}
