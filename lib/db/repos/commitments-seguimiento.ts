import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  ESTADO_SEGUIMIENTO_META,
  ReglaError,
  camposEfectivosDesdeFila,
  esEstadoTerminal,
  estadoSeguimientoDesdeLegado,
  estadoSeguimientoPorId,
  exigirRolEscrituraSeguimiento,
  hashContenido,
  normalizarClase,
  normalizarClimaSocial,
  normalizarEstadoSeguimiento,
  normalizarFuenteTipo,
  normalizarMadurezProbatoria,
  resolveEstadoSeguimientoId,
  validarCadencia,
  validarClima,
  validarDocumentoFuenteId,
  validarFuente,
  validarFuenteTipo,
  validarMadurez,
  validarTransicion,
  type CamposEfectivos,
  type ClaseCompromiso,
  type EstadoSeguimientoCodigo,
} from "./commitments-reglas";
import {
  normalizarExpectativaConfianza,
  normalizarLegitimidad,
  normalizarPercepcionActores,
  normalizarRespaldoDirectivo,
  normalizarRiesgoRecurrencia,
} from "./commitments-extensiones-reglas";
import { aplicarEstadoAHitosConHistorial } from "./commitments-hitos";

export { camposEfectivosDesdeFila };

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SeguimientoWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type OrigenActualizacion =
  | "manual"
  | "ia"
  | "propuesta_consolidada"
  | "migracion";

export type OpcionesActualizacionCanonica = {
  origen?: OrigenActualizacion;
  propuestaId?: string | null;
  idempotencyKey?: string | null;
  aplicarHitos?: boolean;
  motivoReapertura?: string | null;
  nota?: string | null;
};

export type ActualizacionCorte = {
  id: string;
  compromisoId: string;
  version: number;
  estadoSeguimiento: EstadoSeguimientoCodigo;
  titulo: string | null;
  descripcionInicial: string | null;
  descripcionActual: string | null;
  fuenteTipo: string | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  cadenciaMeses: number | null;
  cadenciaDias: number | null;
  madurezProbatoria: string | null;
  climaSocial: string | null;
  climaSocialNota: string | null;
  hashContenido: string;
  origen: string;
  propuestaId: string | null;
  idempotencyKey: string | null;
  nota: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
  nivelClasificacion: number;
};

export type ResultadoActualizacionCanonica = {
  compromisoId: string;
  compromiso: Record<string, unknown>;
  actualizacion: ActualizacionCorte | null;
  sinCambios: boolean;
  idempotente: boolean;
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

function optionalUuid(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !UUID.test(value.trim())) {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  return value.trim();
}

function optionalDate(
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

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function numeroOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}


function mapCorte(row: Record<string, any>): ActualizacionCorte {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    version: Number(row.version),
    estadoSeguimiento:
      estadoSeguimientoPorId(numeroOrNull(row.estado_seguimiento_id)) ??
      "sin_informacion",
    titulo: row.titulo ?? null,
    descripcionInicial: row.descripcion_inicial ?? null,
    descripcionActual: row.descripcion_actual ?? null,
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    documentoFuenteId: row.documento_fuente_id ?? null,
    cadenciaMeses: numeroOrNull(row.cadencia_meses),
    cadenciaDias: numeroOrNull(row.cadencia_dias),
    madurezProbatoria: row.madurez_probatoria ?? null,
    climaSocial: row.clima_social ?? null,
    climaSocialNota: row.clima_social_nota ?? null,
    hashContenido: row.hash_contenido,
    origen: row.origen,
    propuestaId: row.propuesta_id ?? null,
    idempotencyKey: row.idempotency_key ?? null,
    nota: row.nota ?? null,
    creadoPor: row.creado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
    nivelClasificacion: Number(row.nivel_clasificacion ?? 2),
  };
}

function mapResumenCompromiso(
  row: Record<string, any>,
): Record<string, unknown> {
  const estado =
    estadoSeguimientoPorId(numeroOrNull(row.estado_seguimiento_id)) ??
    estadoSeguimientoDesdeLegado(row.estado_legado_codigo);
  return {
    id: row.id,
    codigo: row.codigo_compromiso,
    clase: normalizarClase(row.clase) ?? "compromiso",
    titulo: row.titulo ?? null,
    estadoSeguimiento: estado,
    estadoSeguimientoTerminal: esEstadoTerminal(estado),
    version: Number(row.version ?? 1),
    fechaUltimaActualizacion: isoOrNull(row.fecha_ultima_actualizacion),
    esLegado: Boolean(row.es_legado),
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

async function fetchCompromisoParaActualizar(
  client: PoolClient,
  ref: string,
): Promise<Record<string, any> | undefined> {
  const result = await client.query(
    `select c.*,
            es.codigo as estado_seguimiento_codigo,
            ec.codigo as estado_legado_codigo
       from core.compromisos c
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
       left join core.cat_estados_compromiso ec on ec.id = c.estado_id
      where c.id::text = $1 or c.codigo_compromiso = $1
      limit 1
      for update of c`,
    [ref],
  );
  return result.rows[0] as Record<string, any> | undefined;
}

async function fetchHitosEstadoSeguimiento(
  client: PoolClient,
  compromisoId: string,
): Promise<{ id: string; estado: string | null }[]> {
  const result = await client.query<{ id: string; estado: string | null }>(
    `select h.id, eh.codigo as estado
       from core.hitos_compromiso h
       left join core.cat_estados_hito eh on eh.id = h.estado_id
      where h.compromiso_id = $1
        and h.anulado_en is null
      order by h.codigo_hito`,
    [compromisoId],
  );
  return result.rows;
}

/**
 * Resuelve `estadoSeguimiento` (o el legado `estado`) del cuerpo. Si no llega
 * ninguno devuelve `null`; con `defaultCode` devuelve ese estado.
 */
export async function resolverEstadoSeguimientoBody(
  client: PoolClient,
  input: Record<string, unknown>,
  defaultCode?: EstadoSeguimientoCodigo,
): Promise<{ codigo: EstadoSeguimientoCodigo; id: number } | null> {
  const rawNuevo = optionalText(input, "estadoSeguimiento");
  const rawLegado = optionalText(input, "estado");
  const raw = rawNuevo ?? rawLegado;
  if (raw === undefined || raw === null) {
    if (!defaultCode) return null;
    try {
      return {
        codigo: defaultCode,
        id: await resolveEstadoSeguimientoId(client, defaultCode),
      };
    } catch (error) {
      convertirRegla(error);
    }
  }

  let codigo = normalizarEstadoSeguimiento(raw);
  if (!codigo) {
    const result = await client.query<{ codigo: string }>(
      `select codigo from core.cat_estados_compromiso
        where core.normalizar_ref(codigo) = core.normalizar_ref($1)
        limit 1`,
      [raw],
    );
    const legado = result.rows[0]?.codigo;
    if (!legado) {
      throw new ApiError(422, `Estado inexistente: ${raw}.`, "ESTADO_INVALIDO");
    }
    codigo = estadoSeguimientoDesdeLegado(legado);
  }

  try {
    return {
      codigo,
      id: await resolveEstadoSeguimientoId(client, codigo),
    };
  } catch (error) {
    convertirRegla(error);
  }
}

/**
 * Inserta un corte inmutable a partir de la fila actualizada del compromiso.
 * Lo usan la actualización canónica, el alta y el PATCH general.
 */
export async function insertarCorte(
  client: PoolClient,
  ctx: SeguimientoWriteContext,
  row: Record<string, any>,
  opciones: {
    origen?: OrigenActualizacion;
    propuestaId?: string | null;
    idempotencyKey?: string | null;
    nota?: string | null;
    hashContenido?: string;
  } = {},
): Promise<ActualizacionCorte> {
  const hash =
    opciones.hashContenido ?? hashContenido(camposEfectivosDesdeFila(row));
  const result = await client.query(
    `insert into core.compromiso_actualizaciones
       (compromiso_id, version, estado_seguimiento_id, titulo,
        descripcion_inicial, descripcion_actual, fuente_tipo,
        fuente_actualizacion, documento_fuente_id, cadencia_meses,
        cadencia_dias, madurez_probatoria, clima_social, clima_social_nota,
        hash_contenido, origen, propuesta_id, idempotency_key, nota,
        creado_por, nivel_clasificacion)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
             $15, $16, $17, $18, $19, $20, $21)
     returning *`,
    [
      row.id,
      row.version,
      row.estado_seguimiento_id,
      row.titulo ?? null,
      row.descripcion_inicial ?? null,
      row.descripcion_actual ?? null,
      row.fuente_tipo ?? null,
      row.fuente_actualizacion ?? null,
      row.documento_fuente_id ?? null,
      row.cadencia_meses ?? null,
      row.cadencia_dias ?? null,
      row.madurez_probatoria ?? null,
      row.clima_social ?? null,
      row.clima_social_nota ?? null,
      hash,
      opciones.origen ?? "manual",
      opciones.propuestaId ?? null,
      opciones.idempotencyKey ?? null,
      opciones.nota ?? null,
      ctx.usuarioId || null,
      row.nivel_clasificacion ?? 2,
    ],
  );
  const corte = mapCorte(result.rows[0]);
  await auditChange(client, {
    tabla: "core.compromiso_actualizaciones",
    registroId: corte.id,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: result.rows[0],
  });
  return corte;
}

/**
 * Actualización canónica idempotente con corte inmutable.
 *
 * Es la función que reutiliza WP3 para consolidar propuestas y aplicar
 * propuestas de IA. Valida rol, versión optimista, transición, cadencia,
 * clima, madurez, fuente y clave de idempotencia.
 */
export async function aplicarActualizacionCanonica(
  client: PoolClient,
  ctx: SeguimientoWriteContext,
  compromisoId: string,
  payload: unknown,
  opciones: OpcionesActualizacionCanonica = {},
): Promise<ResultadoActualizacionCanonica> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const input = asObject(payload);
    const current = await fetchCompromisoParaActualizar(client, compromisoId);
    if (!current) {
      throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
    }

    const clase: ClaseCompromiso =
      normalizarClase(current.clase) ?? "compromiso";
    const estadoActual: EstadoSeguimientoCodigo =
      estadoSeguimientoPorId(numeroOrNull(current.estado_seguimiento_id)) ??
      estadoSeguimientoDesdeLegado(current.estado_legado_codigo);
    const camposActuales = camposEfectivosDesdeFila(current);

    const versionInput = optionalInt(input, "version");
    if (
      versionInput !== undefined &&
      versionInput !== null &&
      versionInput !== Number(current.version)
    ) {
      throw new ApiError(
        409,
        `La versión actual es ${current.version}.`,
        "VERSION_CONFLICTO",
      );
    }

    if (has(input, "clase")) {
      const claseInput = normalizarClase(input.clase);
      if (!claseInput || claseInput !== clase) {
        throw new ApiError(
          422,
          "La clase del compromiso no se puede cambiar.",
          "INVALID_INPUT",
        );
      }
    }

    const idempotencyKey =
      opciones.idempotencyKey ??
      optionalText(input, "idempotencyKey") ??
      null;
    let corteExistente: Record<string, any> | null = null;
    if (idempotencyKey) {
      const result = await client.query(
        `select * from core.compromiso_actualizaciones
          where compromiso_id = $1 and idempotency_key = $2
          limit 1`,
        [current.id, idempotencyKey],
      );
      corteExistente = result.rows[0] ?? null;
    }

    const nuevosCampos: CamposEfectivos = { ...camposActuales };

    const estadoEntrada = await resolverEstadoSeguimientoBody(client, input);
    let estadoResultante = estadoActual;
    let estadoCambioAplicado = false;
    if (estadoEntrada) {
      const hitos = await fetchHitosEstadoSeguimiento(
        client,
        String(current.id),
      );
      const aplicarHitos =
        opciones.aplicarHitos ??
        optionalBoolean(input, "aplicarHitos") ??
        false;
      const motivoReapertura =
        opciones.motivoReapertura ??
        optionalText(input, "motivoReapertura") ??
        null;
      const nota = opciones.nota ?? optionalText(input, "nota") ?? null;
      if (hitos.length === 0 || aplicarHitos) {
        validarTransicion(estadoActual, estadoEntrada.codigo, {
          rolCodigo: ctx.rolCodigo,
          motivoReapertura,
          nota,
          aplicarHitos,
          tieneHitos: hitos.length > 0,
        });
        nuevosCampos.estadoSeguimientoId = estadoEntrada.id;
        estadoResultante = estadoEntrada.codigo;
        estadoCambioAplicado = true;
      }
    }
    if (nuevosCampos.estadoSeguimientoId === null) {
      nuevosCampos.estadoSeguimientoId =
        ESTADO_SEGUIMIENTO_META[estadoResultante].id;
    }

    const titulo = optionalText(input, "titulo");
    if (titulo !== undefined) nuevosCampos.titulo = titulo;
    const descripcionInicial = optionalText(input, "descripcionInicial");
    if (descripcionInicial !== undefined) {
      nuevosCampos.descripcionInicial = descripcionInicial;
    }
    const descripcionActual = optionalText(input, "descripcionActual");
    if (descripcionActual !== undefined) {
      nuevosCampos.descripcionActual = descripcionActual;
    }

    const fuenteTipoRaw = optionalText(input, "fuenteTipo");
    if (fuenteTipoRaw !== undefined) {
      if (fuenteTipoRaw === null) {
        nuevosCampos.fuenteTipo = null;
      } else {
        const tipo = normalizarFuenteTipo(fuenteTipoRaw);
        if (!tipo) {
          throw new ApiError(422, "Tipo de fuente inválido.", "INVALID_INPUT");
        }
        nuevosCampos.fuenteTipo = tipo;
      }
    }
    const fuenteActualizacion = optionalText(input, "fuenteActualizacion");
    if (fuenteActualizacion !== undefined) {
      nuevosCampos.fuenteActualizacion = fuenteActualizacion;
    }

    const documentoFuenteId = optionalUuid(input, "documentoFuenteId");
    if (documentoFuenteId !== undefined) {
      await validarDocumentoFuenteId(client, documentoFuenteId);
      nuevosCampos.documentoFuenteId = documentoFuenteId;
    }

    const cadenciaMeses = optionalInt(input, "cadenciaMeses");
    if (cadenciaMeses !== undefined) {
      nuevosCampos.cadenciaMeses = cadenciaMeses;
    }
    const cadenciaDias = optionalInt(input, "cadenciaDias");
    if (cadenciaDias !== undefined) {
      nuevosCampos.cadenciaDias = cadenciaDias;
    }

    const madurezRaw = optionalText(input, "madurezProbatoria");
    if (madurezRaw !== undefined) {
      if (madurezRaw === null) {
        nuevosCampos.madurezProbatoria = null;
      } else {
        const madurez = normalizarMadurezProbatoria(madurezRaw);
        if (!madurez) {
          throw new ApiError(
            422,
            "Madurez probatoria inválida.",
            "MADUREZ_INVALIDA",
          );
        }
        nuevosCampos.madurezProbatoria = madurez;
      }
    }

    const climaRaw = optionalText(input, "climaSocial");
    if (climaRaw !== undefined) {
      if (climaRaw === null) {
        nuevosCampos.climaSocial = null;
      } else {
        const clima = normalizarClimaSocial(climaRaw);
        if (!clima) {
          throw new ApiError(422, "Clima social inválido.", "CLIMA_INVALIDO");
        }
        nuevosCampos.climaSocial = clima;
      }
    }
    const climaNota = optionalText(input, "climaSocialNota");
    if (climaNota !== undefined) {
      nuevosCampos.climaSocialNota = climaNota;
    }

    const respaldoRaw = optionalText(input, "respaldoDirectivo");
    if (respaldoRaw !== undefined) {
      if (respaldoRaw === null) {
        nuevosCampos.respaldoDirectivo = "ninguno";
      } else {
        const respaldo = normalizarRespaldoDirectivo(respaldoRaw);
        if (!respaldo) {
          throw new ApiError(
            422,
            "Respaldo directivo inválido.",
            "INVALID_INPUT",
          );
        }
        nuevosCampos.respaldoDirectivo = respaldo;
      }
    }
    const requerimientoOficio = optionalText(input, "requerimientoOficio");
    if (requerimientoOficio !== undefined) {
      nuevosCampos.requerimientoOficio = requerimientoOficio;
    }
    const requerimientoFecha = optionalDate(input, "requerimientoFecha");
    if (requerimientoFecha !== undefined) {
      nuevosCampos.requerimientoFecha = requerimientoFecha;
    }
    const requerimientoDestinatario = optionalText(
      input,
      "requerimientoDestinatario",
    );
    if (requerimientoDestinatario !== undefined) {
      nuevosCampos.requerimientoDestinatario = requerimientoDestinatario;
    }
    const causaRaiz = optionalText(input, "causaRaiz");
    if (causaRaiz !== undefined) nuevosCampos.causaRaiz = causaRaiz;
    const medidaPreventiva = optionalText(input, "medidaPreventiva");
    if (medidaPreventiva !== undefined) {
      nuevosCampos.medidaPreventiva = medidaPreventiva;
    }
    const riesgoRaw = optionalText(input, "riesgoRecurrencia");
    if (riesgoRaw !== undefined) {
      if (riesgoRaw === null) {
        nuevosCampos.riesgoRecurrencia = null;
      } else {
        const riesgo = normalizarRiesgoRecurrencia(riesgoRaw);
        if (!riesgo) {
          throw new ApiError(
            422,
            "Riesgo de recurrencia inválido.",
            "INVALID_INPUT",
          );
        }
        nuevosCampos.riesgoRecurrencia = riesgo;
      }
    }
    const proximaRevisionRecurrencia = optionalDate(
      input,
      "proximaRevisionRecurrencia",
    );
    if (proximaRevisionRecurrencia !== undefined) {
      nuevosCampos.proximaRevisionRecurrencia = proximaRevisionRecurrencia;
    }
    const resultadosIntangibles = optionalText(input, "resultadosIntangibles");
    if (resultadosIntangibles !== undefined) {
      nuevosCampos.resultadosIntangibles = resultadosIntangibles;
    }
    const evidenciaRecepcionSocial = optionalText(
      input,
      "evidenciaRecepcionSocial",
    );
    if (evidenciaRecepcionSocial !== undefined) {
      nuevosCampos.evidenciaRecepcionSocial = evidenciaRecepcionSocial;
    }
    const expectativaRaw = optionalText(input, "expectativaConfianza");
    if (expectativaRaw !== undefined) {
      if (expectativaRaw === null) {
        nuevosCampos.expectativaConfianza = null;
      } else {
        const expectativa = normalizarExpectativaConfianza(expectativaRaw);
        if (!expectativa) {
          throw new ApiError(422, "Expectativa inválida.", "INVALID_INPUT");
        }
        nuevosCampos.expectativaConfianza = expectativa;
      }
    }
    const percepcionRaw = optionalText(input, "percepcionActores");
    if (percepcionRaw !== undefined) {
      if (percepcionRaw === null) {
        nuevosCampos.percepcionActores = null;
      } else {
        const percepcion = normalizarPercepcionActores(percepcionRaw);
        if (!percepcion) {
          throw new ApiError(422, "Percepción inválida.", "INVALID_INPUT");
        }
        nuevosCampos.percepcionActores = percepcion;
      }
    }
    const percepcionActoresNota = optionalText(
      input,
      "percepcionActoresNota",
    );
    if (percepcionActoresNota !== undefined) {
      nuevosCampos.percepcionActoresNota = percepcionActoresNota;
    }
    const legitimidadRaw = optionalText(input, "legitimidadTerritorial");
    if (legitimidadRaw !== undefined) {
      if (legitimidadRaw === null) {
        nuevosCampos.legitimidadTerritorial = null;
      } else {
        const legitimidad = normalizarLegitimidad(legitimidadRaw);
        if (!legitimidad) {
          throw new ApiError(422, "Legitimidad inválida.", "INVALID_INPUT");
        }
        nuevosCampos.legitimidadTerritorial = legitimidad;
      }
    }

    validarCadencia(
      clase,
      nuevosCampos.cadenciaMeses,
      nuevosCampos.cadenciaDias,
    );
    validarClima(
      nuevosCampos.climaSocial
        ? normalizarClimaSocial(nuevosCampos.climaSocial)
        : null,
      nuevosCampos.climaSocialNota,
    );
    validarMadurez(
      nuevosCampos.madurezProbatoria
        ? normalizarMadurezProbatoria(nuevosCampos.madurezProbatoria)
        : null,
    );
    validarFuenteTipo(
      nuevosCampos.fuenteTipo
        ? normalizarFuenteTipo(nuevosCampos.fuenteTipo)
        : null,
    );

    const hashActual = hashContenido(camposActuales);
    const hashNuevo = hashContenido(nuevosCampos);

    if (corteExistente) {
      if (corteExistente.hash_contenido === hashNuevo) {
        return {
          compromisoId: String(current.id),
          compromiso: mapResumenCompromiso(current),
          actualizacion: mapCorte(corteExistente),
          sinCambios: true,
          idempotente: true,
        };
      }
      throw new ApiError(
        409,
        "La clave de idempotencia ya existe con otro contenido.",
        "IDEMPOTENCY_CONFLICT",
      );
    }

    if (hashActual === hashNuevo) {
      return {
        compromisoId: String(current.id),
        compromiso: mapResumenCompromiso(current),
        actualizacion: null,
        sinCambios: true,
        idempotente: false,
      };
    }

    validarFuente({
      clase,
      estado: estadoResultante,
      fuenteActualizacion: nuevosCampos.fuenteActualizacion,
      documentoFuenteId: nuevosCampos.documentoFuenteId,
      madurezProbatoria: nuevosCampos.madurezProbatoria
        ? normalizarMadurezProbatoria(nuevosCampos.madurezProbatoria)
        : null,
      esLegado: false,
    });

    const updatedResult = await client.query(
      `update core.compromisos
          set estado_seguimiento_id = $1,
              titulo = $2,
              descripcion_inicial = $3,
              descripcion_actual = $4,
              fuente_tipo = $5,
              fuente_actualizacion = $6,
              documento_fuente_id = $7,
              cadencia_meses = $8,
              cadencia_dias = $9,
              madurez_probatoria = $10,
              clima_social = $11,
              clima_social_nota = $12,
              respaldo_directivo = $13,
              requerimiento_oficio = $14,
              requerimiento_fecha = $15::date,
              requerimiento_destinatario = $16,
              causa_raiz = $17,
              medida_preventiva = $18,
              riesgo_recurrencia = $19,
              proxima_revision_recurrencia = $20::date,
              resultados_intangibles = $21,
              evidencia_recepcion_social = $22,
              expectativa_confianza = $23,
              percepcion_actores = $24,
              percepcion_actores_nota = $25,
              legitimidad_territorial = $26,
              es_legado = false
        where id = $27
        returning *`,
      [
        nuevosCampos.estadoSeguimientoId,
        nuevosCampos.titulo,
        nuevosCampos.descripcionInicial,
        nuevosCampos.descripcionActual,
        nuevosCampos.fuenteTipo,
        nuevosCampos.fuenteActualizacion,
        nuevosCampos.documentoFuenteId,
        nuevosCampos.cadenciaMeses,
        nuevosCampos.cadenciaDias,
        nuevosCampos.madurezProbatoria,
        nuevosCampos.climaSocial,
        nuevosCampos.climaSocialNota,
        nuevosCampos.respaldoDirectivo ?? "ninguno",
        nuevosCampos.requerimientoOficio,
        nuevosCampos.requerimientoFecha,
        nuevosCampos.requerimientoDestinatario,
        nuevosCampos.causaRaiz,
        nuevosCampos.medidaPreventiva,
        nuevosCampos.riesgoRecurrencia,
        nuevosCampos.proximaRevisionRecurrencia,
        nuevosCampos.resultadosIntangibles,
        nuevosCampos.evidenciaRecepcionSocial,
        nuevosCampos.expectativaConfianza,
        nuevosCampos.percepcionActores,
        nuevosCampos.percepcionActoresNota,
        nuevosCampos.legitimidadTerritorial,
        current.id,
      ],
    );
    const updated = updatedResult.rows[0] as Record<string, any> | undefined;
    if (!updated) {
      throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
    }

    if (estadoCambioAplicado && estadoResultante !== estadoActual) {
      const hitos = await fetchHitosEstadoSeguimiento(
        client,
        String(current.id),
      );
      if (hitos.length > 0) {
        await aplicarEstadoAHitosConHistorial(
          client,
          ctx,
          String(current.id),
          estadoResultante,
        );
      }
    }

    let corte: ActualizacionCorte;
    try {
      corte = await insertarCorte(client, ctx, updated, {
        origen: opciones.origen ?? "manual",
        propuestaId: opciones.propuestaId ?? null,
        idempotencyKey,
        nota: opciones.nota ?? optionalText(input, "nota") ?? null,
        hashContenido: hashNuevo,
      });
    } catch (error) {
      if (
        (error as { code?: string }).code === "23505" &&
        idempotencyKey
      ) {
        const result = await client.query(
          `select * from core.compromiso_actualizaciones
            where compromiso_id = $1 and idempotency_key = $2
            limit 1`,
          [current.id, idempotencyKey],
        );
        const existente = result.rows[0];
        if (existente && existente.hash_contenido === hashNuevo) {
          return {
            compromisoId: String(current.id),
            compromiso: mapResumenCompromiso(updated),
            actualizacion: mapCorte(existente),
            sinCambios: true,
            idempotente: true,
          };
        }
        throw new ApiError(
          409,
          "La clave de idempotencia ya existe con otro contenido.",
          "IDEMPOTENCY_CONFLICT",
        );
      }
      throw error;
    }

    await auditChange(client, {
      tabla: "core.compromisos",
      registroId: String(current.id),
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: updated,
    });

    return {
      compromisoId: String(updated.id),
      compromiso: mapResumenCompromiso(updated),
      actualizacion: corte,
      sinCambios: false,
      idempotente: false,
    };
  } catch (error) {
    convertirRegla(error);
  }
}

export async function listActualizaciones(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: ActualizacionCorte[]; total: number }> {
  const compromisoId = await resolveCompromisoId(client, compromisoRef);
  const result = await client.query(
    `select *
       from core.compromiso_actualizaciones
      where compromiso_id = $1
      order by version desc, creado_en desc`,
    [compromisoId],
  );
  const items = result.rows.map(mapCorte);
  return { items, total: items.length };
}

export async function getActualizacionById(
  client: PoolClient,
  compromisoRef: string,
  actualizacionId: string,
): Promise<{ actualizacion: ActualizacionCorte }> {
  const compromisoId = await resolveCompromisoId(client, compromisoRef);
  const result = await client.query(
    `select *
       from core.compromiso_actualizaciones
      where compromiso_id = $1
        and id::text = $2
      limit 1`,
    [compromisoId, actualizacionId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "La actualización no existe.", "NOT_FOUND");
  }
  return { actualizacion: mapCorte(row) };
}


