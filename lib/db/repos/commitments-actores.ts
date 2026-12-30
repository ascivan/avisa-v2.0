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
  has,
  isoOrNull,
  optionalBoolean,
  optionalText,
  optionalUuid,
  requiredText,
  resolveCompromiso,
} from "./commitments-extensiones-comun";
import {
  calcularTendenciaClima,
  normalizarExpectativaConfianza,
  normalizarPosicionActorVinculo,
  normalizarRolActorVinculo,
  type ClimaHistorialItem,
  type ExpectativaConfianza,
  type PosicionActorVinculo,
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
  actorAbreviatura: string | null;
  /** `core.cat_tipos_actor.nombre`: Actor público, Actor social o Actor privado. */
  tipoActor: string | null;
  /** Alias de `tipoActor` para el contrato del modal (`tipo`). */
  tipo: string | null;
  /** Cargo actual del actor (`core.actores.cargo_actual`). */
  cargo: string | null;
  /** Rol funcional del actor (`core.cat_roles_funcionales.nombre`). */
  rolFuncional: string | null;
  /** Rol del actor (`core.cat_roles_actor.nombre`). */
  rolActor: string | null;
  /** Organización ancla o membresía vigente más reciente, si aplica. */
  organizacion: string | null;
  /** Correo de contacto del actor (`core.actores.email_contacto`). */
  contactoEmail: string | null;
  /** Teléfono de contacto del actor (`core.actores.telefono_contacto`). */
  contactoTelefono: string | null;
  /** Contacto combinado para el ícono `i` del punto focal. */
  contacto: string | null;
  rol: RolActorVinculo;
  posicion: PosicionActorVinculo;
  esPuntoFocal: boolean;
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
         a.abreviatura as actor_abreviatura,
         ta.nombre as tipo_actor,
         a.cargo_actual as cargo,
         rf.nombre as rol_funcional,
         ra.nombre as rol_actor,
         coalesce(oa.nombre_actual, om.nombre_actual) as organizacion,
         a.email_contacto as contacto_email,
         a.telefono_contacto as contacto_telefono,
         v.rol,
         v.posicion,
         v.es_punto_focal,
         v.expectativa_confianza,
         v.nota,
         v.creado_por,
         v.creado_en
    from core.compromiso_actor_vinculo v
    left join core.actores a on a.actor_uid = v.actor_id
    left join core.cat_tipos_actor ta on ta.id = a.tipo_actor_id
    left join core.cat_roles_funcionales rf on rf.id = a.rol_funcional_id
    left join core.cat_roles_actor ra on ra.id = a.rol_actor_id
    left join core.actores oa on oa.actor_uid = a.organizacion_ancla_uid
    left join lateral (
      select org.nombre_actual
        from core.actor_membresia m
        join core.actores org on org.actor_uid = m.organizacion_uid
       where m.persona_uid = a.actor_uid
         and (m.valid_from is null or m.valid_from <= current_date)
         and (m.valid_to is null or m.valid_to > current_date)
       order by m.valid_from desc nulls last
       limit 1
    ) om on true
`;

function mapActorVinculo(row: Record<string, any>): ActorVinculoItem {
  const tipoActor = (row.tipo_actor as string | null) ?? null;
  const contactoEmail = (row.contacto_email as string | null) ?? null;
  const contactoTelefono = (row.contacto_telefono as string | null) ?? null;
  const contacto =
    [contactoEmail, contactoTelefono].filter(Boolean).join(" · ") || null;
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    actorId: row.actor_id,
    actorNombre: row.actor_nombre ?? null,
    actorAbreviatura: row.actor_abreviatura ?? null,
    tipoActor,
    tipo: tipoActor,
    cargo: row.cargo ?? null,
    rolFuncional: row.rol_funcional ?? null,
    rolActor: row.rol_actor ?? null,
    organizacion: row.organizacion ?? null,
    contactoEmail,
    contactoTelefono,
    contacto,
    rol: normalizarRolActorVinculo(row.rol) ?? "actor_local",
    posicion: normalizarPosicionActorVinculo(row.posicion) ?? "neutral",
    esPuntoFocal: row.es_punto_focal === true,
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
  const posicionRaw = optionalText(input, "posicion");
  const posicion: PosicionActorVinculo =
    posicionRaw === undefined || posicionRaw === null
      ? "neutral"
      : (normalizarPosicionActorVinculo(posicionRaw) ??
        (() => {
          throw new ApiError(
            422,
            "Posición del vínculo inválida.",
            "INVALID_INPUT",
          );
        })());
  const esPuntoFocal = optionalBoolean(input, "esPuntoFocal") ?? false;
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
         (compromiso_id, actor_id, rol, posicion, es_punto_focal,
          expectativa_confianza, nota, creado_por, nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::uuid, $9)
       returning *`,
      [
        compromiso.id,
        actorId,
        rol,
        posicion,
        esPuntoFocal,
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

export async function updateActorVinculo(
  client: PoolClient,
  ctx: ActorVinculoWriteContext,
  compromisoRef: string,
  vinculoId: string,
  body: unknown,
): Promise<ActorVinculoItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "vinculo_actores");

  const input = asObject(body);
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

  const valores: unknown[] = [];
  const sets: string[] = [];
  const bind = (value: unknown): string => {
    valores.push(value);
    return `$${valores.length}`;
  };

  if (has(input, "posicion")) {
    const posicionRaw = optionalText(input, "posicion");
    const posicion =
      posicionRaw === null || posicionRaw === undefined
        ? "neutral"
        : normalizarPosicionActorVinculo(posicionRaw);
    if (!posicion) {
      throw new ApiError(422, "Posición del vínculo inválida.", "INVALID_INPUT");
    }
    sets.push(`posicion = ${bind(posicion)}`);
  }
  if (has(input, "esPuntoFocal")) {
    const esPuntoFocal = optionalBoolean(input, "esPuntoFocal") === true;
    sets.push(`es_punto_focal = ${bind(esPuntoFocal)}`);
  }
  if (has(input, "expectativaConfianza")) {
    const expectativaRaw = optionalText(input, "expectativaConfianza");
    if (expectativaRaw === null || expectativaRaw === undefined) {
      sets.push("expectativa_confianza = null");
    } else {
      const expectativa = normalizarExpectativaConfianza(expectativaRaw);
      if (!expectativa) {
        throw new ApiError(
          422,
          "Expectativa/confianza inválida.",
          "INVALID_INPUT",
        );
      }
      sets.push(`expectativa_confianza = ${bind(expectativa)}`);
    }
  }
  if (has(input, "nota")) {
    const nota = optionalText(input, "nota") ?? null;
    sets.push(`nota = ${bind(nota)}`);
  }

  if (!sets.length) {
    throw new ApiError(
      422,
      "Indique al menos un campo para actualizar el vínculo.",
      "EMPTY_UPDATE",
    );
  }

  const idParam = bind(current.id);
  const updated = (
    await client.query(
      `update core.compromiso_actor_vinculo
          set ${sets.join(", ")}
        where id::text = ${idParam}
        returning *`,
      valores,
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

  const result = await client.query(
    `${ACTOR_VINCULO_SELECT} where v.id = $1::uuid limit 1`,
    [current.id],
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
