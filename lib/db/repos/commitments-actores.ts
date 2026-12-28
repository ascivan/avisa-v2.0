import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  exigirRolEscrituraSeguimiento,
  normalizarClimaSocial,
  normalizarEstadoSeguimiento,
} from "./commitments-reglas";
import {
  asObject,
  isoOrNull,
  optionalText,
  optionalUuid,
  requiredText,
  resolveCompromiso,
} from "./commitments-extensiones-comun";
import {
  calcularTendenciaClima,
  normalizarExpectativaConfianza,
  normalizarRolActorVinculo,
  type ClimaHistorialItem,
  type ExpectativaConfianza,
  type RolActorVinculo,
  type TendenciaClima,
} from "./commitments-extensiones-reglas";
import { exigirFeatureFlag } from "./feature-flags";

export type ActorVinculoWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type ActorVinculoItem = {
  id: string;
  compromisoId: string;
  actorId: string;
  actorNombre: string | null;
  rol: RolActorVinculo;
  expectativaConfianza: ExpectativaConfianza | null;
  nota: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
};

const ACTOR_VINCULO_SELECT = `
  select v.id,
         v.compromiso_id,
         v.actor_id,
         a.nombre_actual as actor_nombre,
         v.rol,
         v.expectativa_confianza,
         v.nota,
         v.creado_por,
         v.creado_en
    from core.compromiso_actor_vinculo v
    left join core.actores a on a.actor_uid = v.actor_id
`;

function mapActorVinculo(row: Record<string, any>): ActorVinculoItem {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    actorId: row.actor_id,
    actorNombre: row.actor_nombre ?? null,
    rol: normalizarRolActorVinculo(row.rol) ?? "actor_local",
    expectativaConfianza: normalizarExpectativaConfianza(
      row.expectativa_confianza,
    ),
    nota: row.nota ?? null,
    creadoPor: row.creado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
  };
}

async function validarActor(
  client: PoolClient,
  actorId: string,
): Promise<void> {
  const result = await client.query<{ id: string }>(
    `select actor_uid as id from core.actores where actor_uid = $1::uuid limit 1`,
    [actorId],
  );
  if (!result.rows[0]) {
    throw new ApiError(422, "El actor indicado no existe.", "INVALID_INPUT");
  }
}

export async function listActoresVinculo(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: ActorVinculoItem[]; total: number }> {
  await exigirFeatureFlag(client, "vinculo_actores");
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query(
    `${ACTOR_VINCULO_SELECT}
      where v.compromiso_id = $1::uuid
        and v.anulado_en is null
      order by v.creado_en desc, v.id`,
    [compromiso.id],
  );
  const items = result.rows.map(mapActorVinculo);
  return { items, total: items.length };
}

export async function createActorVinculo(
  client: PoolClient,
  ctx: ActorVinculoWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<ActorVinculoItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "vinculo_actores");

  const input = asObject(body);
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const actorId = requiredText(input, "actorId");
  await validarActor(client, actorId);
  const rolRaw = optionalText(input, "rol");
  const rol: RolActorVinculo =
    rolRaw === undefined || rolRaw === null
      ? "actor_local"
      : (normalizarRolActorVinculo(rolRaw) ?? null) ??
        (() => {
          throw new ApiError(422, "Rol de vínculo inválido.", "INVALID_INPUT");
        })();
  const expectativa = normalizarExpectativaConfianza(
    optionalText(input, "expectativaConfianza") ?? null,
  );
  const nota = optionalText(input, "nota") ?? null;

  const existente = await client.query<{ id: string }>(
    `select id
       from core.compromiso_actor_vinculo
      where compromiso_id = $1::uuid
        and actor_id = $2::uuid
        and rol = $3
        and anulado_en is null
      limit 1`,
    [compromiso.id, actorId, rol],
  );
  if (existente.rows[0]) {
    throw new ApiError(
      409,
      "El vínculo activo con el actor ya existe.",
      "VINCULO_DUPLICADO",
    );
  }

  const inserted = (
    await client.query(
      `insert into core.compromiso_actor_vinculo
         (compromiso_id, actor_id, rol, expectativa_confianza, nota,
          creado_por, nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid, $7)
       returning *`,
      [
        compromiso.id,
        actorId,
        rol,
        expectativa,
        nota,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_actor_vinculo",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  const result = await client.query(
    `${ACTOR_VINCULO_SELECT} where v.id = $1::uuid limit 1`,
    [inserted.id],
  );
  return mapActorVinculo(result.rows[0]);
}

export async function deleteActorVinculo(
  client: PoolClient,
  ctx: ActorVinculoWriteContext,
  compromisoRef: string,
  vinculoId: string,
  motivo?: string,
): Promise<{ ok: true }> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "vinculo_actores");

  const compromiso = await resolveCompromiso(client, compromisoRef);
  const currentResult = await client.query(
    `select *
       from core.compromiso_actor_vinculo
      where id::text = $1
        and compromiso_id = $2::uuid
        and anulado_en is null
      limit 1`,
    [vinculoId, compromiso.id],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "El vínculo con el actor no existe.", "NOT_FOUND");
  }

  const updated = (
    await client.query(
      `update core.compromiso_actor_vinculo
          set anulado_en = now(),
              anulado_por = $2::uuid,
              motivo_anulacion = $3
        where id = $1
        returning *`,
      [current.id, ctx.usuarioId || null, motivo?.trim() || null],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_actor_vinculo",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  return { ok: true };
}

export type ClimaHistorialResultado = {
  compromisoId: string;
  codigo: string;
  historial: ClimaHistorialItem[];
  tendencia: TendenciaClima;
  generatedAt: string;
};

export async function getClimaHistorial(
  client: PoolClient,
  compromisoRef: string,
): Promise<ClimaHistorialResultado> {
  await exigirFeatureFlag(client, "tendencia_clima");
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query(
    `select a.version,
            a.creado_en,
            a.clima_social,
            a.clima_social_nota,
            es.codigo as estado_seguimiento
       from core.compromiso_actualizaciones a
       left join core.cat_estados_seguimiento es
         on es.id = a.estado_seguimiento_id
      where a.compromiso_id = $1::uuid
      order by a.version asc`,
    [compromiso.id],
  );
  const historial: ClimaHistorialItem[] = result.rows.map((row) => ({
    version: Number(row.version),
    fecha: isoOrNull(row.creado_en),
    climaSocial: normalizarClimaSocial(row.clima_social),
    climaSocialNota: row.clima_social_nota ?? null,
    estadoSeguimiento: normalizarEstadoSeguimiento(row.estado_seguimiento),
  }));
  return {
    compromisoId: compromiso.id,
    codigo: compromiso.codigo,
    historial,
    tendencia: calcularTendenciaClima(historial),
    generatedAt: new Date().toISOString(),
  };
}
