import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  calcularAlertaActualizacion,
  diasSinActualizacion,
  exigirRolEscrituraSeguimiento,
} from "./commitments-reglas";
import {
  asObject,
  isoOrNull,
  optionalBoolean,
  optionalText,
  optionalTimestamp,
  optionalUuid,
  requiredText,
  resolveCompromiso,
} from "./commitments-extensiones-comun";
import {
  calcularBloqueoCronico,
  calcularCumplidoEnPapel,
  calcularLegitimidad,
  calcularRiesgoPolitico,
  normalizarCanalDevolucion,
  normalizarEstadoDevolucion,
  normalizarExpectativaConfianza,
  normalizarPercepcionActores,
  type CanalDevolucion,
  type EstadoDevolucion,
  type ExpectativaConfianza,
  type Legitimidad,
  type PercepcionActores,
} from "./commitments-extensiones-reglas";
import { exigirFeatureFlag } from "./feature-flags";

export type DevolucionWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type DevolucionItem = {
  id: string;
  compromisoId: string;
  corteId: string | null;
  actorId: string | null;
  actorNombre: string | null;
  destinatario: string | null;
  canal: CanalDevolucion;
  mensaje: string | null;
  estado: EstadoDevolucion;
  fechaEnvio: string | null;
  fechaRecepcion: string | null;
  recepcionConfirmada: boolean;
  comprensionConfirmada: boolean;
  respuesta: string | null;
  fechaRespuesta: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
  actualizadoEn: string | null;
};

export type PercepcionItem = {
  id: string;
  compromisoId: string;
  actorId: string | null;
  actorNombre: string | null;
  origen: "interno" | "publico" | "devolucion";
  percepcion: PercepcionActores;
  expectativaConfianza: ExpectativaConfianza | null;
  nota: string | null;
  fuente: string | null;
  registradoPor: string | null;
  creadoEn: string | null;
};

export type RendicionCuentas = {
  compromiso: {
    id: string;
    codigo: string;
    titulo: string | null;
    clase: string;
    estadoSeguimiento: string | null;
    climaSocial: string | null;
    expectativaConfianza: ExpectativaConfianza | null;
    percepcionActores: PercepcionActores | null;
    legitimidad: Legitimidad;
    cumplidoEnPapel: boolean;
    riesgoPolitico: boolean;
    bloqueoCronico: boolean;
    resultadosIntangibles: string | null;
    evidenciaRecepcionSocial: string | null;
    respaldoDirectivo: string;
  };
  devoluciones: DevolucionItem[];
  percepciones: PercepcionItem[];
  resumen: {
    devoluciones: number;
    recibidas: number;
    respondidas: number;
    comprensionConfirmada: number;
    percepciones: number;
    favorables: number;
    neutras: number;
    desfavorables: number;
  };
  bucle: "abierto" | "en_curso" | "cerrado";
  generatedAt: string;
};

const DEVOLUCION_SELECT = `
  select d.id,
         d.compromiso_id,
         d.corte_id,
         d.actor_id,
         coalesce(a.nombre_actual, d.destinatario) as actor_nombre,
         d.destinatario,
         d.canal,
         d.mensaje,
         d.estado,
         d.fecha_envio,
         d.fecha_recepcion,
         d.recepcion_confirmada,
         d.comprension_confirmada,
         d.respuesta,
         d.fecha_respuesta,
         d.creado_por,
         d.creado_en,
         d.actualizado_en
    from core.compromiso_devoluciones d
    left join core.actores a on a.actor_uid = d.actor_id
`;

function mapDevolucion(row: Record<string, any>): DevolucionItem {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    corteId: row.corte_id ?? null,
    actorId: row.actor_id ?? null,
    actorNombre: row.actor_nombre ?? null,
    destinatario: row.destinatario ?? null,
    canal: normalizarCanalDevolucion(row.canal) ?? "reunion",
    mensaje: row.mensaje ?? null,
    estado: normalizarEstadoDevolucion(row.estado) ?? "enviado",
    fechaEnvio: isoOrNull(row.fecha_envio),
    fechaRecepcion: isoOrNull(row.fecha_recepcion),
    recepcionConfirmada: Boolean(row.recepcion_confirmada),
    comprensionConfirmada: Boolean(row.comprension_confirmada),
    respuesta: row.respuesta ?? null,
    fechaRespuesta: isoOrNull(row.fecha_respuesta),
    creadoPor: row.creado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
    actualizadoEn: isoOrNull(row.actualizado_en),
  };
}

const PERCEPCION_SELECT = `
  select p.id,
         p.compromiso_id,
         p.actor_id,
         coalesce(a.nombre_actual, p.actor_nombre) as actor_nombre,
         p.origen,
         p.percepcion,
         p.expectativa_confianza,
         p.nota,
         p.fuente,
         p.registrado_por,
         p.creado_en
    from core.compromiso_percepciones p
    left join core.actores a on a.actor_uid = p.actor_id
`;

function mapPercepcion(row: Record<string, any>): PercepcionItem {
  const origen = row.origen;
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    actorId: row.actor_id ?? null,
    actorNombre: row.actor_nombre ?? null,
    origen:
      origen === "publico" || origen === "devolucion" ? origen : "interno",
    percepcion: normalizarPercepcionActores(row.percepcion) ?? "neutra",
    expectativaConfianza: normalizarExpectativaConfianza(
      row.expectativa_confianza,
    ),
    nota: row.nota ?? null,
    fuente: row.fuente ?? null,
    registradoPor: row.registrado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
  };
}

async function fetchDevolucion(
  client: PoolClient,
  id: string,
): Promise<DevolucionItem> {
  const result = await client.query(
    `${DEVOLUCION_SELECT} where d.id = $1::uuid limit 1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "La devolución no existe.", "NOT_FOUND");
  }
  return mapDevolucion(row);
}

async function fetchPercepcion(
  client: PoolClient,
  id: string,
): Promise<PercepcionItem> {
  const result = await client.query(
    `${PERCEPCION_SELECT} where p.id = $1::uuid limit 1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "La percepción no existe.", "NOT_FOUND");
  }
  return mapPercepcion(row);
}

async function validarCorteDeCompromiso(
  client: PoolClient,
  corteId: string | null | undefined,
  compromisoId: string,
): Promise<void> {
  if (!corteId) return;
  const result = await client.query<{ id: string }>(
    `select id from core.compromiso_actualizaciones
      where id = $1::uuid and compromiso_id = $2::uuid
      limit 1`,
    [corteId, compromisoId],
  );
  if (!result.rows[0]) {
    throw new ApiError(
      422,
      "El corte indicado no pertenece al compromiso.",
      "INVALID_INPUT",
    );
  }
}

async function validarActor(
  client: PoolClient,
  actorId: string | null | undefined,
): Promise<void> {
  if (!actorId) return;
  const result = await client.query<{ id: string }>(
    `select actor_uid as id from core.actores where actor_uid = $1::uuid limit 1`,
    [actorId],
  );
  if (!result.rows[0]) {
    throw new ApiError(422, "El actor indicado no existe.", "INVALID_INPUT");
  }
}

async function cargarDevoluciones(
  client: PoolClient,
  compromisoId: string,
): Promise<DevolucionItem[]> {
  const result = await client.query(
    `${DEVOLUCION_SELECT}
      where d.compromiso_id = $1::uuid
      order by d.fecha_envio desc, d.id`,
    [compromisoId],
  );
  return result.rows.map(mapDevolucion);
}

async function cargarPercepciones(
  client: PoolClient,
  compromisoId: string,
): Promise<PercepcionItem[]> {
  const result = await client.query(
    `${PERCEPCION_SELECT}
      where p.compromiso_id = $1::uuid
      order by p.creado_en desc, p.id`,
    [compromisoId],
  );
  return result.rows.map(mapPercepcion);
}


export async function listDevoluciones(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: DevolucionItem[]; total: number }> {
  await exigirFeatureFlag(client, "devolucion_actores");
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const items = await cargarDevoluciones(client, compromiso.id);
  return { items, total: items.length };
}

export async function createDevolucion(
  client: PoolClient,
  ctx: DevolucionWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<DevolucionItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "devolucion_actores");

  const input = asObject(body);
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const corteId = optionalUuid(input, "corteId") ?? null;
  await validarCorteDeCompromiso(client, corteId, compromiso.id);
  const actorId = optionalUuid(input, "actorId") ?? null;
  await validarActor(client, actorId);
  const destinatario = optionalText(input, "destinatario") ?? null;
  const canalRaw = optionalText(input, "canal");
  const canal: CanalDevolucion =
    canalRaw === undefined || canalRaw === null
      ? "reunion"
      : (normalizarCanalDevolucion(canalRaw) ?? null) ??
        (() => {
          throw new ApiError(422, "Canal de devolución inválido.", "INVALID_INPUT");
        })();
  const mensaje = optionalText(input, "mensaje") ?? null;
  const estadoRaw = optionalText(input, "estado");
  const estado: EstadoDevolucion =
    estadoRaw === undefined || estadoRaw === null
      ? "enviado"
      : (normalizarEstadoDevolucion(estadoRaw) ?? null) ??
        (() => {
          throw new ApiError(
            422,
            "Estado de devolución inválido.",
            "INVALID_INPUT",
          );
        })();
  const fechaEnvio = optionalTimestamp(input, "fechaEnvio") ?? null;
  const fechaRecepcion = optionalTimestamp(input, "fechaRecepcion") ?? null;
  const fechaRespuesta = optionalTimestamp(input, "fechaRespuesta") ?? null;
  const recepcionInput = optionalBoolean(input, "recepcionConfirmada");
  const comprensionInput = optionalBoolean(input, "comprensionConfirmada");
  const respuesta = optionalText(input, "respuesta") ?? null;

  const comprensionConfirmada = comprensionInput === true;
  const recepcionConfirmada =
    recepcionInput === true ||
    estado === "recibido" ||
    estado === "respondido" ||
    fechaRecepcion !== null ||
    comprensionConfirmada;
  const fechaRecepcionFinal =
    fechaRecepcion ?? (recepcionConfirmada ? new Date().toISOString() : null);
  const fechaRespuestaFinal =
    fechaRespuesta ?? (estado === "respondido" ? new Date().toISOString() : null);

  const inserted = (
    await client.query(
      `insert into core.compromiso_devoluciones
         (compromiso_id, corte_id, actor_id, destinatario, canal, mensaje,
          estado, fecha_envio, fecha_recepcion, recepcion_confirmada,
          comprension_confirmada, respuesta, fecha_respuesta, creado_por,
          nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6,
               $7, coalesce($8::timestamptz, now()), $9::timestamptz, $10,
               $11, $12, $13::timestamptz, $14::uuid, $15)
       returning *`,
      [
        compromiso.id,
        corteId,
        actorId,
        destinatario,
        canal,
        mensaje,
        estado,
        fechaEnvio,
        fechaRecepcionFinal,
        recepcionConfirmada,
        comprensionConfirmada,
        respuesta,
        fechaRespuestaFinal,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_devoluciones",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  return fetchDevolucion(client, inserted.id as string);
}

export async function updateDevolucion(
  client: PoolClient,
  ctx: DevolucionWriteContext,
  compromisoRef: string,
  devolucionId: string,
  body: unknown,
): Promise<DevolucionItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "devolucion_actores");

  const compromiso = await resolveCompromiso(client, compromisoRef);
  const currentResult = await client.query(
    `select *
       from core.compromiso_devoluciones
      where id::text = $1
        and compromiso_id = $2::uuid
      limit 1
      for update`,
    [devolucionId, compromiso.id],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "La devolución no existe.", "NOT_FOUND");
  }

  const input = asObject(body);
  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const estadoRaw = optionalText(input, "estado");
  let estado: EstadoDevolucion | undefined;
  if (estadoRaw !== undefined) {
    if (estadoRaw === null) {
      throw new ApiError(422, "Estado de devolución inválido.", "INVALID_INPUT");
    }
    estado = normalizarEstadoDevolucion(estadoRaw) ?? undefined;
    if (!estado) {
      throw new ApiError(422, "Estado de devolución inválido.", "INVALID_INPUT");
    }
    add("estado", estado);
  }
  const canalRaw = optionalText(input, "canal");
  if (canalRaw !== undefined) {
    if (canalRaw === null) {
      throw new ApiError(422, "Canal de devolución inválido.", "INVALID_INPUT");
    }
    const canal = normalizarCanalDevolucion(canalRaw);
    if (!canal) {
      throw new ApiError(422, "Canal de devolución inválido.", "INVALID_INPUT");
    }
    add("canal", canal);
  }
  const destinatario = optionalText(input, "destinatario");
  if (destinatario !== undefined) add("destinatario", destinatario);
  const mensaje = optionalText(input, "mensaje");
  if (mensaje !== undefined) add("mensaje", mensaje);
  const respuesta = optionalText(input, "respuesta");
  if (respuesta !== undefined) add("respuesta", respuesta);
  const fechaRecepcion = optionalTimestamp(input, "fechaRecepcion");
  if (fechaRecepcion !== undefined) {
    add("fecha_recepcion", fechaRecepcion, "::timestamptz");
  }
  const fechaRespuesta = optionalTimestamp(input, "fechaRespuesta");
  if (fechaRespuesta !== undefined) {
    add("fecha_respuesta", fechaRespuesta, "::timestamptz");
  }
  const recepcionInput = optionalBoolean(input, "recepcionConfirmada");
  if (recepcionInput !== undefined) {
    add("recepcion_confirmada", recepcionInput === true);
  }
  const comprensionInput = optionalBoolean(input, "comprensionConfirmada");
  if (comprensionInput !== undefined) {
    add("comprension_confirmada", comprensionInput === true);
  }

  if (estado === "recibido" || estado === "respondido") {
    if (recepcionInput === undefined) add("recepcion_confirmada", true);
    if (fechaRecepcion === undefined) {
      add("fecha_recepcion", new Date().toISOString(), "::timestamptz");
    }
  }
  if (estado === "respondido" && fechaRespuesta === undefined) {
    add("fecha_respuesta", new Date().toISOString(), "::timestamptz");
  }

  if (sets.length === 0) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }

  params.push(current.id);
  const updated = (
    await client.query(
      `update core.compromiso_devoluciones
          set ${sets.join(", ")}, actualizado_en = now()
        where id = $${params.length}
        returning *`,
      params,
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_devoluciones",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  return fetchDevolucion(client, current.id as string);
}

export async function listPercepciones(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: PercepcionItem[]; total: number }> {
  await exigirFeatureFlag(client, "percepcion_actores");
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const items = await cargarPercepciones(client, compromiso.id);
  return { items, total: items.length };
}

export async function createPercepcion(
  client: PoolClient,
  ctx: DevolucionWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<PercepcionItem> {
  exigirRolEscrituraSeguimiento(ctx);
  await exigirFeatureFlag(client, "percepcion_actores");

  const input = asObject(body);
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const actorId = optionalUuid(input, "actorId") ?? null;
  await validarActor(client, actorId);
  const actorNombre = optionalText(input, "actorNombre") ?? null;
  const origenRaw = optionalText(input, "origen");
  let origen: "interno" | "publico" | "devolucion" = "interno";
  if (origenRaw !== undefined && origenRaw !== null) {
    const normalizado = origenRaw.trim().toLowerCase();
    if (
      normalizado !== "interno" &&
      normalizado !== "publico" &&
      normalizado !== "devolucion"
    ) {
      throw new ApiError(422, "Origen de percepción inválido.", "INVALID_INPUT");
    }
    origen = normalizado;
  }
  const percepcion = normalizarPercepcionActores(
    requiredText(input, "percepcion"),
  );
  if (!percepcion) {
    throw new ApiError(
      422,
      "La percepción debe ser favorable, neutra o desfavorable.",
      "INVALID_INPUT",
    );
  }
  const expectativa = normalizarExpectativaConfianza(
    optionalText(input, "expectativaConfianza") ?? null,
  );
  const nota = optionalText(input, "nota") ?? null;
  const fuente = optionalText(input, "fuente") ?? null;

  const inserted = (
    await client.query(
      `insert into core.compromiso_percepciones
         (compromiso_id, actor_id, actor_nombre, origen, percepcion,
          expectativa_confianza, nota, fuente, registrado_por,
          nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::uuid, $10)
       returning *`,
      [
        compromiso.id,
        actorId,
        actorNombre,
        origen,
        percepcion,
        expectativa,
        nota,
        fuente,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_percepciones",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  return fetchPercepcion(client, inserted.id as string);
}

/**
 * Captura de percepción desde el formulario público. El llamador ya validó el
 * token y que el compromiso pertenezca al alcance del formulario.
 */
export async function insertPercepcionPublica(
  client: PoolClient,
  compromisoId: string,
  body: unknown,
): Promise<PercepcionItem> {
  await exigirFeatureFlag(client, "percepcion_actores");
  const compromiso = await resolveCompromiso(client, compromisoId);
  const input = asObject(body);
  const actorNombre = optionalText(input, "actorNombre") ?? null;
  const percepcion = normalizarPercepcionActores(
    requiredText(input, "percepcion"),
  );
  if (!percepcion) {
    throw new ApiError(
      422,
      "La percepción debe ser favorable, neutra o desfavorable.",
      "INVALID_INPUT",
    );
  }
  const expectativa = normalizarExpectativaConfianza(
    optionalText(input, "expectativaConfianza") ?? null,
  );
  const nota = optionalText(input, "nota") ?? null;
  const fuente = optionalText(input, "fuente") ?? null;

  const inserted = (
    await client.query(
      `insert into core.compromiso_percepciones
         (compromiso_id, actor_nombre, origen, percepcion,
          expectativa_confianza, nota, fuente, registrado_por,
          nivel_clasificacion)
       values ($1::uuid, $2, 'publico', $3, $4, $5, $6, null, $7)
       returning *`,
      [
        compromiso.id,
        actorNombre,
        percepcion,
        expectativa,
        nota,
        fuente,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  return fetchPercepcion(client, inserted.id as string);
}

export async function getRendicionCuentas(
  client: PoolClient,
  compromisoRef: string,
): Promise<RendicionCuentas> {
  await exigirFeatureFlag(client, "rendicion_cuentas");
  const compromiso = await resolveCompromiso(client, compromisoRef);

  const result = await client.query(
    `select c.id,
            c.codigo_compromiso,
            c.titulo,
            c.clase,
            es.codigo as estado_seguimiento,
            c.clima_social,
            c.expectativa_confianza,
            c.percepcion_actores,
            c.legitimidad_territorial,
            c.evidencia_recepcion_social,
            c.resultados_intangibles,
            c.riesgo_recurrencia,
            c.respaldo_directivo,
            c.priorizado,
            c.fecha_ultima_actualizacion,
            c.cadencia_meses,
            c.cadencia_dias,
            nr.codigo as nivel_riesgo_caso,
            exists (
              select 1 from core.compromiso_conflictos cf
               where cf.compromiso_id = c.id
                 and cf.estado in ('abierto', 'en_mediacion')
            ) as conflicto_abierto
       from core.compromisos c
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
       left join core.casos cs on cs.id = c.caso_id
       left join core.cat_niveles_riesgo nr on nr.id = cs.nivel_riesgo_id
      where c.id = $1::uuid
      limit 1`,
    [compromiso.id],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }

  const dias = diasSinActualizacion(row.fecha_ultima_actualizacion);
  const alerta = calcularAlertaActualizacion({
    clase: row.clase,
    fechaEfectiva: row.fecha_ultima_actualizacion,
    cadenciaMeses: row.cadencia_meses,
    cadenciaDias: row.cadencia_dias,
  });
  const bloqueoCronico = calcularBloqueoCronico({
    clase: row.clase,
    diasSinActualizacion: dias,
    cadenciaDias: row.cadencia_dias,
  });
  const cumplidoEnPapel = calcularCumplidoEnPapel({
    estadoSeguimiento: row.estado_seguimiento,
    climaSocial: row.clima_social,
    evidenciaRecepcionSocial: row.evidencia_recepcion_social,
    riesgoRecurrencia: row.riesgo_recurrencia,
  });
  const riesgoPolitico = calcularRiesgoPolitico({
    priorizado: row.priorizado,
    alertaActualizacion: alerta,
    conflictoAbierto: row.conflicto_abierto,
    nivelRiesgoCaso: row.nivel_riesgo_caso,
  });
  const legitimidad = calcularLegitimidad({
    legitimidadTerritorial: row.legitimidad_territorial,
    climaSocial: row.clima_social,
    expectativaConfianza: row.expectativa_confianza,
    percepcionActores: row.percepcion_actores,
    cumplidoEnPapel,
  });

  const devoluciones = await cargarDevoluciones(client, compromiso.id);
  const percepciones = await cargarPercepciones(client, compromiso.id);

  const recibidas = devoluciones.filter(
    (item) => item.estado === "recibido" || item.estado === "respondido",
  ).length;
  const respondidas = devoluciones.filter(
    (item) => item.estado === "respondido",
  ).length;
  const comprensionConfirmada = devoluciones.filter(
    (item) => item.comprensionConfirmada,
  ).length;
  const favorables = percepciones.filter(
    (item) => item.percepcion === "favorable",
  ).length;
  const neutras = percepciones.filter((item) => item.percepcion === "neutra").length;
  const desfavorables = percepciones.filter(
    (item) => item.percepcion === "desfavorable",
  ).length;

  const bucle: "abierto" | "en_curso" | "cerrado" =
    devoluciones.length === 0
      ? "abierto"
      : respondidas > 0
        ? "cerrado"
        : "en_curso";

  return {
    compromiso: {
      id: row.id,
      codigo: row.codigo_compromiso,
      titulo: row.titulo ?? null,
      clase: row.clase,
      estadoSeguimiento: row.estado_seguimiento ?? null,
      climaSocial: row.clima_social ?? null,
      expectativaConfianza: normalizarExpectativaConfianza(
        row.expectativa_confianza,
      ),
      percepcionActores: normalizarPercepcionActores(row.percepcion_actores),
      legitimidad,
      cumplidoEnPapel,
      riesgoPolitico,
      bloqueoCronico,
      resultadosIntangibles: row.resultados_intangibles ?? null,
      evidenciaRecepcionSocial: row.evidencia_recepcion_social ?? null,
      respaldoDirectivo: row.respaldo_directivo ?? "ninguno",
    },
    devoluciones,
    percepciones,
    resumen: {
      devoluciones: devoluciones.length,
      recibidas,
      respondidas,
      comprensionConfirmada,
      percepciones: percepciones.length,
      favorables,
      neutras,
      desfavorables,
    },
    bucle,
    generatedAt: new Date().toISOString(),
  };
}
