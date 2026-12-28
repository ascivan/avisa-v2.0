import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import { exigirRolEscrituraSeguimiento } from "./commitments-reglas";
import {
  asObject,
  isoOrNull,
  optionalInt,
  optionalJson,
  optionalText,
  optionalTimestamp,
  optionalUuid,
  requiredText,
  resolveCompromiso,
} from "./commitments-extensiones-comun";
import {
  calcularParticipacionSimetrica,
  normalizarEstadoConsentimiento,
  normalizarEstadoSesion,
  type EstadoConsentimiento,
  type EstadoSesion,
} from "./commitments-extensiones-reglas";
import { exigirFeatureFlag } from "./feature-flags";

export type MediacionWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type SesionPosicionItem = {
  id: string;
  sesionId: string;
  areaId: number | null;
  areaTexto: string | null;
  area: string | null;
  posicion: string;
  restriccion: string | null;
  fuente: string | null;
  registradoPor: string | null;
  creadoEn: string | null;
};

export type SesionAcuerdoItem = {
  id: string;
  sesionId: string;
  conflictoId: string | null;
  descripcion: string;
  sintesis: string | null;
  estado: "propuesto" | "acordado" | "rechazado";
  registradoPor: string | null;
  creadoEn: string | null;
};

export type SesionConsentimientoItem = {
  id: string;
  sesionId: string;
  areaId: number | null;
  areaTexto: string | null;
  area: string | null;
  estado: EstadoConsentimiento;
  nota: string | null;
  confirmadoPor: string | null;
  confirmadoEn: string | null;
  creadoEn: string | null;
};

export type SesionMediacionItem = {
  id: string;
  compromisoId: string;
  conflictoId: string | null;
  titulo: string | null;
  fecha: string | null;
  hora: string | null;
  lugar: string | null;
  agenda: string | null;
  enlaceReunion: string | null;
  participantes: unknown;
  estado: EstadoSesion;
  convocadaPor: string | null;
  convocadaPorNombre: string | null;
  creadoEn: string | null;
  actualizadoEn: string | null;
  posiciones: SesionPosicionItem[];
  acuerdos: SesionAcuerdoItem[];
  consentimientos: SesionConsentimientoItem[];
  participacion: {
    convocadas: number;
    asistentes: number;
    porcentaje: number;
    simetrica: boolean;
  };
};

function mapPosicion(row: Record<string, any>): SesionPosicionItem {
  return {
    id: row.id,
    sesionId: row.sesion_id,
    areaId: row.area_id === null || row.area_id === undefined ? null : Number(row.area_id),
    areaTexto: row.area_texto ?? null,
    area: row.area_siglas ?? row.area_texto ?? null,
    posicion: row.posicion,
    restriccion: row.restriccion ?? null,
    fuente: row.fuente ?? null,
    registradoPor: row.registrado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
  };
}

function mapAcuerdo(row: Record<string, any>): SesionAcuerdoItem {
  const estado = row.estado;
  return {
    id: row.id,
    sesionId: row.sesion_id,
    conflictoId: row.conflicto_id ?? null,
    descripcion: row.descripcion,
    sintesis: row.sintesis ?? null,
    estado:
      estado === "acordado" || estado === "rechazado" ? estado : "propuesto",
    registradoPor: row.registrado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
  };
}

function mapConsentimiento(row: Record<string, any>): SesionConsentimientoItem {
  return {
    id: row.id,
    sesionId: row.sesion_id,
    areaId: row.area_id === null || row.area_id === undefined ? null : Number(row.area_id),
    areaTexto: row.area_texto ?? null,
    area: row.area_siglas ?? row.area_texto ?? null,
    estado: normalizarEstadoConsentimiento(row.estado) ?? "pendiente",
    nota: row.nota ?? null,
    confirmadoPor: row.confirmado_por ?? null,
    confirmadoEn: isoOrNull(row.confirmado_en),
    creadoEn: isoOrNull(row.creado_en),
  };
}

function calcularParticipacion(
  participantes: unknown,
  consentimientos: readonly SesionConsentimientoItem[],
): {
  convocadas: number;
  asistentes: number;
  porcentaje: number;
  simetrica: boolean;
} {
  if (Array.isArray(participantes)) {
    const convocadas = participantes.length;
    const asistentes = participantes.filter((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      const registro = item as Record<string, unknown>;
      return (
        registro.asistio === true ||
        registro.asistencia === true ||
        registro.presente === true
      );
    }).length;
    return calcularParticipacionSimetrica(convocadas, asistentes);
  }
  const convocadas = consentimientos.length;
  const asistentes = consentimientos.filter(
    (item) => item.estado === "confirmado" || item.estado === "con_reservas",
  ).length;
  return calcularParticipacionSimetrica(convocadas, asistentes);
}

async function cargarSesionCompleta(
  client: PoolClient,
  sesionId: string,
): Promise<SesionMediacionItem> {
  const sesionResult = await client.query(
    `select s.id,
            s.compromiso_id,
            s.conflicto_id,
            s.titulo,
            s.fecha,
            s.hora,
            s.lugar,
            s.agenda,
            s.enlace_reunion,
            s.participantes,
            s.estado,
            s.convocada_por,
            u.nombre as convocada_por_nombre,
            s.creado_en,
            s.actualizado_en
       from core.compromiso_sesiones_mediacion s
       left join core.usuarios u on u.id = s.convocada_por
      where s.id = $1::uuid
      limit 1`,
    [sesionId],
  );
  const row = sesionResult.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "La sesión de mediación no existe.", "NOT_FOUND");
  }

  const posicionesResult = await client.query(
    `select p.id, p.sesion_id, p.area_id, p.area_texto,
            uo.siglas as area_siglas, p.posicion, p.restriccion, p.fuente,
            p.registrado_por, p.creado_en
       from core.compromiso_sesion_posiciones p
       left join core.cat_unidades_organicas uo on uo.id = p.area_id
      where p.sesion_id = $1::uuid
      order by p.creado_en, p.id`,
    [sesionId],
  );
  const acuerdosResult = await client.query(
    `select a.id, a.sesion_id, a.conflicto_id, a.descripcion, a.sintesis,
            a.estado, a.registrado_por, a.creado_en
       from core.compromiso_sesion_acuerdos a
      where a.sesion_id = $1::uuid
      order by a.creado_en, a.id`,
    [sesionId],
  );
  const consentimientosResult = await client.query(
    `select c.id, c.sesion_id, c.area_id, c.area_texto,
            uo.siglas as area_siglas, c.estado, c.nota, c.confirmado_por,
            c.confirmado_en, c.creado_en
       from core.compromiso_sesion_consentimientos c
       left join core.cat_unidades_organicas uo on uo.id = c.area_id
      where c.sesion_id = $1::uuid
      order by c.creado_en, c.id`,
    [sesionId],
  );

  const posiciones = posicionesResult.rows.map(mapPosicion);
  const acuerdos = acuerdosResult.rows.map(mapAcuerdo);
  const consentimientos = consentimientosResult.rows.map(mapConsentimiento);

  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    conflictoId: row.conflicto_id ?? null,
    titulo: row.titulo ?? null,
    fecha: isoOrNull(row.fecha),
    hora: row.hora ?? null,
    lugar: row.lugar ?? null,
    agenda: row.agenda ?? null,
    enlaceReunion: row.enlace_reunion ?? null,
    participantes: row.participantes ?? null,
    estado: normalizarEstadoSesion(row.estado) ?? "convocada",
    convocadaPor: row.convocada_por ?? null,
    convocadaPorNombre: row.convocada_por_nombre ?? null,
    creadoEn: isoOrNull(row.creado_en),
    actualizadoEn: isoOrNull(row.actualizado_en),
    posiciones,
    acuerdos,
    consentimientos,
    participacion: calcularParticipacion(row.participantes, consentimientos),
  };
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

async function insertarPosicion(
  client: PoolClient,
  ctx: MediacionWriteContext,
  sesionId: string,
  nivelClasificacion: number,
  body: unknown,
): Promise<SesionPosicionItem> {
  const input = asObject(body);
  const posicion = requiredText(input, "posicion");
  const areaId = optionalInt(input, "areaId") ?? null;
  const areaTexto = optionalText(input, "areaTexto") ?? null;
  if (areaId === null && !areaTexto) {
    throw new ApiError(
      422,
      "La posición debe indicar areaId o areaTexto.",
      "INVALID_INPUT",
    );
  }
  const restriccion = optionalText(input, "restriccion") ?? null;
  const fuente = optionalText(input, "fuente") ?? null;

  const inserted = (
    await client.query(
      `insert into core.compromiso_sesion_posiciones
         (sesion_id, area_id, area_texto, posicion, restriccion, fuente,
          registrado_por, nivel_clasificacion)
       values ($1::uuid, $2, $3, $4, $5, $6, $7::uuid, $8)
       returning *`,
      [
        sesionId,
        areaId,
        areaTexto,
        posicion,
        restriccion,
        fuente,
        ctx.usuarioId || null,
        nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_sesion_posiciones",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  const result = await client.query(
    `select p.id, p.sesion_id, p.area_id, p.area_texto,
            uo.siglas as area_siglas, p.posicion, p.restriccion, p.fuente,
            p.registrado_por, p.creado_en
       from core.compromiso_sesion_posiciones p
       left join core.cat_unidades_organicas uo on uo.id = p.area_id
      where p.id = $1::uuid`,
    [inserted.id],
  );
  return mapPosicion(result.rows[0]);
}

async function insertarAcuerdo(
  client: PoolClient,
  ctx: MediacionWriteContext,
  sesionId: string,
  compromisoId: string,
  nivelClasificacion: number,
  body: unknown,
): Promise<SesionAcuerdoItem> {
  const input = asObject(body);
  const descripcion = requiredText(input, "descripcion");
  const sintesis = optionalText(input, "sintesis") ?? null;
  const conflictoId = optionalUuid(input, "conflictoId") ?? null;
  await validarConflictoDeCompromiso(client, conflictoId, compromisoId);
  const estadoRaw = optionalText(input, "estado");
  let estado: "propuesto" | "acordado" | "rechazado" = "propuesto";
  if (estadoRaw !== undefined && estadoRaw !== null) {
    const normalizado = estadoRaw.trim().toLowerCase();
    if (
      normalizado !== "propuesto" &&
      normalizado !== "acordado" &&
      normalizado !== "rechazado"
    ) {
      throw new ApiError(422, "Estado de acuerdo inválido.", "INVALID_INPUT");
    }
    estado = normalizado;
  }

  const inserted = (
    await client.query(
      `insert into core.compromiso_sesion_acuerdos
         (sesion_id, conflicto_id, descripcion, sintesis, estado,
          registrado_por, nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid, $7)
       returning *`,
      [
        sesionId,
        conflictoId,
        descripcion,
        sintesis,
        estado,
        ctx.usuarioId || null,
        nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_sesion_acuerdos",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  return mapAcuerdo(inserted);
}

async function upsertConsentimiento(
  client: PoolClient,
  ctx: MediacionWriteContext,
  sesionId: string,
  nivelClasificacion: number,
  body: unknown,
): Promise<SesionConsentimientoItem> {
  const input = asObject(body);
  const areaId = optionalInt(input, "areaId") ?? null;
  const areaTexto = optionalText(input, "areaTexto") ?? null;
  if (areaId === null && !areaTexto) {
    throw new ApiError(
      422,
      "El consentimiento debe indicar areaId o areaTexto.",
      "INVALID_INPUT",
    );
  }
  const estadoRaw = optionalText(input, "estado");
  const estado: EstadoConsentimiento =
    estadoRaw === undefined || estadoRaw === null
      ? "pendiente"
      : (normalizarEstadoConsentimiento(estadoRaw) ?? null) ??
        (() => {
          throw new ApiError(
            422,
            "Estado de consentimiento inválido.",
            "INVALID_INPUT",
          );
        })();
  const nota = optionalText(input, "nota") ?? null;

  const existente = await client.query<{ id: string }>(
    `select id
       from core.compromiso_sesion_consentimientos
      where sesion_id = $1::uuid
        and (
          ($2::int is not null and area_id = $2)
          or ($2::int is null and area_texto = $3)
        )
      limit 1`,
    [sesionId, areaId, areaTexto],
  );

  let inserted: Record<string, any>;
  if (existente.rows[0]) {
    inserted = (
      await client.query(
        `update core.compromiso_sesion_consentimientos
            set estado = $2,
                nota = $3,
                confirmado_por = case when $2 = 'pendiente' then null else $4::uuid end,
                confirmado_en = case when $2 = 'pendiente' then null else now() end
          where id = $1::uuid
          returning *`,
        [existente.rows[0].id, estado, nota, ctx.usuarioId || null],
      )
    ).rows[0] as Record<string, any>;
  } else {
    inserted = (
      await client.query(
        `insert into core.compromiso_sesion_consentimientos
           (sesion_id, area_id, area_texto, estado, nota, confirmado_por,
            confirmado_en, nivel_clasificacion)
         values ($1::uuid, $2, $3, $4, $5, $6::uuid,
                 case when $4 = 'pendiente' then null else now() end, $7)
         returning *`,
        [
          sesionId,
          areaId,
          areaTexto,
          estado,
          nota,
          ctx.usuarioId || null,
          nivelClasificacion,
        ],
      )
    ).rows[0] as Record<string, any>;
  }

  await auditChange(client, {
    tabla: "core.compromiso_sesion_consentimientos",
    registroId: inserted.id as string,
    accion: existente.rows[0] ? "UPDATE" : "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  const result = await client.query(
    `select c.id, c.sesion_id, c.area_id, c.area_texto,
            uo.siglas as area_siglas, c.estado, c.nota, c.confirmado_por,
            c.confirmado_en, c.creado_en
       from core.compromiso_sesion_consentimientos c
       left join core.cat_unidades_organicas uo on uo.id = c.area_id
      where c.id = $1::uuid`,
    [inserted.id],
  );
  return mapConsentimiento(result.rows[0]);
}

export async function listSesionesMediacion(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: SesionMediacionItem[]; total: number }> {
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query<{ id: string }>(
    `select id
       from core.compromiso_sesiones_mediacion
      where compromiso_id = $1::uuid
      order by fecha desc nulls last, creado_en desc, id`,
    [compromiso.id],
  );
  const items: SesionMediacionItem[] = [];
  for (const row of result.rows) {
    items.push(await cargarSesionCompleta(client, row.id));
  }
  return { items, total: items.length };
}

export async function getSesionMediacion(
  client: PoolClient,
  compromisoRef: string,
  sesionId: string,
): Promise<{ sesion: SesionMediacionItem }> {
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query<{ id: string }>(
    `select id
       from core.compromiso_sesiones_mediacion
      where id::text = $1
        and compromiso_id = $2::uuid
      limit 1`,
    [sesionId, compromiso.id],
  );
  if (!result.rows[0]) {
    throw new ApiError(404, "La sesión de mediación no existe.", "NOT_FOUND");
  }
  return { sesion: await cargarSesionCompleta(client, result.rows[0].id) };
}

export async function createSesionMediacion(
  client: PoolClient,
  ctx: MediacionWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<{ sesion: SesionMediacionItem }> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sesiones_mediacion");

  const input = asObject(body);
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const titulo = optionalText(input, "titulo") ?? null;
  const fecha = optionalTimestamp(input, "fecha") ?? null;
  const hora = optionalText(input, "hora") ?? null;
  const lugar = optionalText(input, "lugar") ?? null;
  const agenda = optionalText(input, "agenda") ?? null;
  const enlaceReunion = optionalText(input, "enlaceReunion") ?? null;
  const participantes = optionalJson(input, "participantes");
  const conflictoId = optionalUuid(input, "conflictoId") ?? null;
  await validarConflictoDeCompromiso(client, conflictoId, compromiso.id);

  const estadoRaw = optionalText(input, "estado");
  const estado: EstadoSesion =
    estadoRaw === undefined || estadoRaw === null
      ? "convocada"
      : (normalizarEstadoSesion(estadoRaw) ?? null) ??
        (() => {
          throw new ApiError(422, "Estado de sesión inválido.", "INVALID_INPUT");
        })();

  const inserted = (
    await client.query(
      `insert into core.compromiso_sesiones_mediacion
         (compromiso_id, conflicto_id, titulo, fecha, hora, lugar, agenda,
          enlace_reunion, participantes, estado, convocada_por,
          nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4::timestamptz, $5, $6, $7, $8,
               $9::jsonb, $10, $11::uuid, $12)
       returning *`,
      [
        compromiso.id,
        conflictoId,
        titulo,
        fecha,
        hora,
        lugar,
        agenda,
        enlaceReunion,
        participantes === undefined ? null : JSON.stringify(participantes),
        estado,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_sesiones_mediacion",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  if (Array.isArray(input.posiciones)) {
    for (const posicion of input.posiciones) {
      await insertarPosicion(
        client,
        ctx,
        inserted.id as string,
        compromiso.nivelClasificacion,
        posicion,
      );
    }
  }
  if (Array.isArray(input.acuerdos)) {
    for (const acuerdo of input.acuerdos) {
      await insertarAcuerdo(
        client,
        ctx,
        inserted.id as string,
        compromiso.id,
        compromiso.nivelClasificacion,
        acuerdo,
      );
    }
  }
  if (Array.isArray(input.consentimientos)) {
    for (const consentimiento of input.consentimientos) {
      await upsertConsentimiento(
        client,
        ctx,
        inserted.id as string,
        compromiso.nivelClasificacion,
        consentimiento,
      );
    }
  }

  return { sesion: await cargarSesionCompleta(client, inserted.id as string) };
}

export async function updateSesionMediacion(
  client: PoolClient,
  ctx: MediacionWriteContext,
  compromisoRef: string,
  sesionId: string,
  body: unknown,
): Promise<{ sesion: SesionMediacionItem }> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sesiones_mediacion");

  const compromiso = await resolveCompromiso(client, compromisoRef);
  const currentResult = await client.query(
    `select *
       from core.compromiso_sesiones_mediacion
      where id::text = $1
        and compromiso_id = $2::uuid
      limit 1
      for update`,
    [sesionId, compromiso.id],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "La sesión de mediación no existe.", "NOT_FOUND");
  }

  const input = asObject(body);
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const titulo = optionalText(input, "titulo");
  if (titulo !== undefined) add("titulo", titulo);
  const fecha = optionalTimestamp(input, "fecha");
  if (fecha !== undefined) add("fecha", fecha, "::timestamptz");
  const hora = optionalText(input, "hora");
  if (hora !== undefined) add("hora", hora);
  const lugar = optionalText(input, "lugar");
  if (lugar !== undefined) add("lugar", lugar);
  const agenda = optionalText(input, "agenda");
  if (agenda !== undefined) add("agenda", agenda);
  const enlaceReunion = optionalText(input, "enlace_reunion");
  if (enlaceReunion !== undefined) add("enlace_reunion", enlaceReunion);
  const enlaceCamel = optionalText(input, "enlaceReunion");
  if (enlaceCamel !== undefined) add("enlace_reunion", enlaceCamel);
  const participantes = optionalJson(input, "participantes");
  if (participantes !== undefined) {
    add(
      "participantes",
      participantes === null ? null : JSON.stringify(participantes),
      "::jsonb",
    );
  }
  const estadoRaw = optionalText(input, "estado");
  if (estadoRaw !== undefined) {
    if (estadoRaw === null) {
      throw new ApiError(422, "Estado de sesión inválido.", "INVALID_INPUT");
    }
    const estado = normalizarEstadoSesion(estadoRaw);
    if (!estado) {
      throw new ApiError(422, "Estado de sesión inválido.", "INVALID_INPUT");
    }
    add("estado", estado);
  }
  if (Object.prototype.hasOwnProperty.call(input, "conflictoId")) {
    const conflictoId = optionalUuid(input, "conflictoId") ?? null;
    await validarConflictoDeCompromiso(client, conflictoId, compromiso.id);
    add("conflicto_id", conflictoId, "::uuid");
  }

  if (sets.length === 0) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }

  params.push(current.id);
  const updated = (
    await client.query(
      `update core.compromiso_sesiones_mediacion
          set ${sets.join(", ")}, actualizado_en = now()
        where id = $${params.length}
        returning *`,
      params,
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_sesiones_mediacion",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  return { sesion: await cargarSesionCompleta(client, current.id as string) };
}

async function resolverSesionDeCompromiso(
  client: PoolClient,
  compromisoRef: string,
  sesionId: string,
): Promise<{ sesionId: string; compromisoId: string; nivelClasificacion: number }> {
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query<{ id: string }>(
    `select id
       from core.compromiso_sesiones_mediacion
      where id::text = $1
        and compromiso_id = $2::uuid
      limit 1`,
    [sesionId, compromiso.id],
  );
  if (!result.rows[0]) {
    throw new ApiError(404, "La sesión de mediación no existe.", "NOT_FOUND");
  }
  return {
    sesionId: result.rows[0].id,
    compromisoId: compromiso.id,
    nivelClasificacion: compromiso.nivelClasificacion,
  };
}

export async function addPosicionSesion(
  client: PoolClient,
  ctx: MediacionWriteContext,
  compromisoRef: string,
  sesionId: string,
  body: unknown,
): Promise<{ posicion: SesionPosicionItem }> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sesiones_mediacion");
  const sesion = await resolverSesionDeCompromiso(client, compromisoRef, sesionId);
  const posicion = await insertarPosicion(
    client,
    ctx,
    sesion.sesionId,
    sesion.nivelClasificacion,
    body,
  );
  return { posicion };
}

export async function addAcuerdoSesion(
  client: PoolClient,
  ctx: MediacionWriteContext,
  compromisoRef: string,
  sesionId: string,
  body: unknown,
): Promise<{ acuerdo: SesionAcuerdoItem }> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sesiones_mediacion");
  const sesion = await resolverSesionDeCompromiso(client, compromisoRef, sesionId);
  const acuerdo = await insertarAcuerdo(
    client,
    ctx,
    sesion.sesionId,
    sesion.compromisoId,
    sesion.nivelClasificacion,
    body,
  );
  return { acuerdo };
}

export async function upsertConsentimientoSesion(
  client: PoolClient,
  ctx: MediacionWriteContext,
  compromisoRef: string,
  sesionId: string,
  body: unknown,
): Promise<{ consentimiento: SesionConsentimientoItem }> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "sesiones_mediacion");
  const sesion = await resolverSesionDeCompromiso(client, compromisoRef, sesionId);
  const consentimiento = await upsertConsentimiento(
    client,
    ctx,
    sesion.sesionId,
    sesion.nivelClasificacion,
    body,
  );
  return { consentimiento };
}

