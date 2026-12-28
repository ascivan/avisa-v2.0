import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import { exigirRolEscrituraSeguimiento } from "./commitments-reglas";
import {
  asObject,
  isoOrNull,
  optionalBoolean,
  optionalInt,
  optionalText,
  optionalUuid,
  requiredText,
  resolveCompromiso,
} from "./commitments-extensiones-comun";
import {
  normalizarEstadoSensemaking,
  type EstadoSensemaking,
} from "./commitments-extensiones-reglas";
import { exigirFeatureFlag } from "./feature-flags";

export type SensemakingWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type SensemakingItem = {
  id: string;
  compromisoId: string;
  conflictoId: string | null;
  areaId: number | null;
  areaTexto: string | null;
  area: string | null;
  nota: string;
  queEntendio: string | null;
  queAmbiguo: string | null;
  queAcuerdo: string | null;
  estado: EstadoSensemaking;
  acusePor: string | null;
  acusePorNombre: string | null;
  acuseEn: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
  actualizadoEn: string | null;
};

const SENSEMAKING_SELECT = `
  select s.id,
         s.compromiso_id,
         s.conflicto_id,
         s.area_id,
         s.area_texto,
         uo.siglas as area_siglas,
         s.nota,
         s.que_entendio,
         s.que_ambiguo,
         s.que_acuerdo,
         s.estado,
         s.acuse_por,
         u.nombre as acuse_por_nombre,
         s.acuse_en,
         s.creado_por,
         s.creado_en,
         s.actualizado_en
    from core.compromiso_sensemaking s
    left join core.cat_unidades_organicas uo on uo.id = s.area_id
    left join core.usuarios u on u.id = s.acuse_por
`;

function mapSensemaking(row: Record<string, any>): SensemakingItem {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    conflictoId: row.conflicto_id ?? null,
    areaId:
      row.area_id === null || row.area_id === undefined
        ? null
        : Number(row.area_id),
    areaTexto: row.area_texto ?? null,
    area: row.area_siglas ?? row.area_texto ?? null,
    nota: row.nota,
    queEntendio: row.que_entendio ?? null,
    queAmbiguo: row.que_ambiguo ?? null,
    queAcuerdo: row.que_acuerdo ?? null,
    estado: normalizarEstadoSensemaking(row.estado) ?? "pendiente",
    acusePor: row.acuse_por ?? null,
    acusePorNombre: row.acuse_por_nombre ?? null,
    acuseEn: isoOrNull(row.acuse_en),
    creadoPor: row.creado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
    actualizadoEn: isoOrNull(row.actualizado_en),
  };
}

async function fetchSensemaking(
  client: PoolClient,
  id: string,
): Promise<SensemakingItem> {
  const result = await client.query(
    `${SENSEMAKING_SELECT} where s.id = $1::uuid limit 1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "La nota de entendimiento no existe.", "NOT_FOUND");
  }
  return mapSensemaking(row);
}

async function validarConflictoDeCompromiso(
  client: PoolClient,
  conflictoId: string | null | undefined,
  compromisoId: string,
): Promise<void> {
  if (!conflictoId) return;
  const result = await client.query<{ id: string }>(
    `select id from core.compromiso_conflictos
      where id = $1::uuid and compromiso_id = $2::uuid
      limit 1`,
    [conflictoId, compromisoId],
  );
  if (!result.rows[0]) {
    throw new ApiError(
      422,
      "El conflicto indicado no pertenece al compromiso.",
      "INVALID_INPUT",
    );
  }
}

export async function listSensemaking(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: SensemakingItem[]; total: number }> {
  await exigirFeatureFlag(client, "sensemaking");
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query(
    `${SENSEMAKING_SELECT}
      where s.compromiso_id = $1::uuid
      order by s.creado_en desc, s.id`,
    [compromiso.id],
  );
  const items = result.rows.map(mapSensemaking);
  return { items, total: items.length };
}

export async function createSensemaking(
  client: PoolClient,
  ctx: SensemakingWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<SensemakingItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sensemaking");

  const input = asObject(body);
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const nota = requiredText(input, "nota");
  const conflictoId = optionalUuid(input, "conflictoId") ?? null;
  await validarConflictoDeCompromiso(client, conflictoId, compromiso.id);
  const areaId = optionalInt(input, "areaId") ?? null;
  const areaTexto = optionalText(input, "areaTexto") ?? null;
  const queEntendio = optionalText(input, "queEntendio") ?? null;
  const queAmbiguo = optionalText(input, "queAmbiguo") ?? null;
  const queAcuerdo = optionalText(input, "queAcuerdo") ?? null;

  const estadoRaw = optionalText(input, "estado");
  const estado: EstadoSensemaking =
    estadoRaw === undefined || estadoRaw === null
      ? "pendiente"
      : (normalizarEstadoSensemaking(estadoRaw) ?? null) ??
        (() => {
          throw new ApiError(
            422,
            "Estado de entendimiento inválido.",
            "INVALID_INPUT",
          );
        })();
  const acuse = optionalBoolean(input, "acuse") === true;
  const estadoFinal: EstadoSensemaking =
    acuse && estado === "pendiente" ? "confirmado" : estado;
  const acusePor = estadoFinal === "pendiente" ? null : ctx.usuarioId || null;

  const inserted = (
    await client.query(
      `insert into core.compromiso_sensemaking
         (compromiso_id, conflicto_id, area_id, area_texto, nota,
          que_entendio, que_ambiguo, que_acuerdo, estado, acuse_por,
          acuse_en, creado_por, nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10::uuid,
               case when $9 = 'pendiente' then null else now() end,
               $11::uuid, $12)
       returning *`,
      [
        compromiso.id,
        conflictoId,
        areaId,
        areaTexto,
        nota,
        queEntendio,
        queAmbiguo,
        queAcuerdo,
        estadoFinal,
        acusePor,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_sensemaking",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  return fetchSensemaking(client, inserted.id as string);
}

export async function updateSensemaking(
  client: PoolClient,
  ctx: SensemakingWriteContext,
  compromisoRef: string,
  notaId: string,
  body: unknown,
): Promise<SensemakingItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sensemaking");

  const compromiso = await resolveCompromiso(client, compromisoRef);
  const currentResult = await client.query(
    `select *
       from core.compromiso_sensemaking
      where id::text = $1
        and compromiso_id = $2::uuid
      limit 1
      for update`,
    [notaId, compromiso.id],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "La nota de entendimiento no existe.", "NOT_FOUND");
  }

  const input = asObject(body);
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const nota = optionalText(input, "nota");
  if (nota !== undefined) {
    if (nota === null) {
      throw new ApiError(422, "La nota es obligatoria.", "INVALID_INPUT");
    }
    add("nota", nota);
  }
  const queEntendio = optionalText(input, "queEntendio");
  if (queEntendio !== undefined) add("que_entendio", queEntendio);
  const queAmbiguo = optionalText(input, "queAmbiguo");
  if (queAmbiguo !== undefined) add("que_ambiguo", queAmbiguo);
  const queAcuerdo = optionalText(input, "queAcuerdo");
  if (queAcuerdo !== undefined) add("que_acuerdo", queAcuerdo);

  const acuse = optionalBoolean(input, "acuse");
  const estadoRaw = optionalText(input, "estado");
  let estado: EstadoSensemaking | undefined;
  if (estadoRaw !== undefined) {
    if (estadoRaw === null) {
      throw new ApiError(
        422,
        "Estado de entendimiento inválido.",
        "INVALID_INPUT",
      );
    }
    estado = normalizarEstadoSensemaking(estadoRaw) ?? undefined;
    if (!estado) {
      throw new ApiError(
        422,
        "Estado de entendimiento inválido.",
        "INVALID_INPUT",
      );
    }
  }
  if (acuse === true && estado === undefined) estado = "confirmado";
  if (estado !== undefined) {
    add("estado", estado);
    if (estado === "pendiente") {
      add("acuse_por", null, "::uuid");
      add("acuse_en", null, "::timestamptz");
    } else {
      add("acuse_por", ctx.usuarioId || null, "::uuid");
      add("acuse_en", new Date().toISOString(), "::timestamptz");
    }
  }

  if (sets.length === 0) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }

  params.push(current.id);
  const updated = (
    await client.query(
      `update core.compromiso_sensemaking
          set ${sets.join(", ")}, actualizado_en = now()
        where id = $${params.length}
        returning *`,
      params,
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_sensemaking",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  return fetchSensemaking(client, current.id as string);
}
