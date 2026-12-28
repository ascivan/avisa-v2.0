import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  ReglaError,
  exigirRolEscrituraSeguimiento,
  normalizarClase,
  normalizarClimaSocial,
  normalizarFuenteTipo,
  normalizarMadurezProbatoria,
  politicaFuente,
  validarDocumentoFuenteId,
  type ClaseCompromiso,
} from "./commitments-reglas";
import { aplicarActualizacionCanonica } from "./commitments-seguimiento";
import { createHito, updateHito } from "./commitments-hitos";
import {
  extraerActualizacionIa,
  type FuenteIaResuelta,
  type PropuestaCampoIa,
} from "../../ia/extraccion-actualizacion";
import { redactarMensajeRetorno } from "../../ia/mensaje-retorno";
import { exigirFeatureFlag } from "./feature-flags";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAX_FUENTES = 10;
export const MAX_TEXTO_FUENTE = 20_000;
export const MAX_INSTRUCCION = 2_000;

export const ROLES_IA_GENERAR = new Set([
  "sectorista",
  "direccion_oaipcs",
  "administrador",
  "analista_cualitativo",
]);

export type IaWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export function puedeGenerarIa(rol: string): boolean {
  return ROLES_IA_GENERAR.has(rol);
}

export function convertirError(error: unknown): never {
  if (error instanceof ReglaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

export function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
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

function optionalUuid(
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

function optionalInt(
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

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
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

async function cargarCompromisoIa(
  client: PoolClient,
  id: string,
): Promise<Record<string, any>> {
  const result = await client.query(
    `select c.id, c.codigo_compromiso, c.clase, c.titulo, c.descripcion_inicial,
            c.descripcion_actual, c.accion_compromiso, c.version,
            c.fuente_tipo, c.fuente_actualizacion, c.documento_fuente_id,
            c.cadencia_meses, c.cadencia_dias, c.madurez_probatoria,
            c.clima_social, c.clima_social_nota, c.estado_seguimiento_id,
            c.nivel_clasificacion, c.es_legado,
            es.codigo as estado_seguimiento
       from core.compromisos c
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
      where c.id = $1::uuid
      limit 1`,
    [id],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return row;
}

function textoDeJson(value: unknown, profundidad = 0): string {
  if (profundidad > 4) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => textoDeJson(item, profundidad + 1))
      .filter(Boolean)
      .join("\n");
  }
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>)
      .map((item) => textoDeJson(item, profundidad + 1))
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function decodificarCadenaPdf(texto: string): string {
  return texto
    .replace(/\\([nrtbf()\\])/g, (_match, caracter: string) => {
      switch (caracter) {
        case "n":
          return "\n";
        case "r":
          return "\r";
        case "t":
          return "\t";
        case "b":
          return "\b";
        case "f":
          return "\f";
        default:
          return caracter;
      }
    })
    .replace(/\\([0-7]{1,3})/g, (_match, octal: string) =>
      String.fromCharCode(parseInt(octal, 8)),
    );
}

function extraerTextoPdfSimple(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const partes: string[] = [];
  const re =
    /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[((?:[^\[\]]|\[[^\]]*\])*)\]\s*TJ/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw)) !== null) {
    if (match[1]) {
      partes.push(decodificarCadenaPdf(match[1]));
    } else if (match[2]) {
      const tokenRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let token: RegExpExecArray | null;
      while ((token = tokenRe.exec(match[2])) !== null) {
        partes.push(decodificarCadenaPdf(token[1]));
      }
    }
  }
  return partes.join(" ");
}

function textoDeBuffer(buffer: Buffer, mime: string | null): string {
  const tipo = (mime ?? "").toLowerCase();
  if (
    tipo.includes("text") ||
    tipo.includes("json") ||
    tipo.includes("csv") ||
    tipo.includes("xml")
  ) {
    return buffer.toString("utf8");
  }
  if (buffer.subarray(0, 4).toString("latin1") === "%PDF") {
    return extraerTextoPdfSimple(buffer);
  }
  return buffer
    .toString("utf8")
    .replace(/[^\x20-\x7E\xC0-\xFF\n\r\t]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

async function leerTextoOcrColumna(
  client: PoolClient,
  documentoId: string,
): Promise<string | null> {
  const existe = await client.query(
    `select 1
       from information_schema.columns
      where table_schema = 'core'
        and table_name = 'documentos'
        and column_name = 'texto_ocr'
      limit 1`,
  );
  if ((existe.rowCount ?? 0) === 0) return null;
  const result = await client.query<{ texto_ocr: unknown }>(
    `select texto_ocr from core.documentos where id = $1::uuid`,
    [documentoId],
  );
  const valor = result.rows[0]?.texto_ocr;
  return typeof valor === "string" ? valor : null;
}

async function leerOcrExtraccion(
  client: PoolClient,
  documentoId: string,
): Promise<string | null> {
  const result = await client.query<{ texto: string | null }>(
    `select texto
       from core.documento_extraccion
      where documento_id = $1::uuid
        and tipo = 'ocr'
        and estado = 'listo'
        and texto is not null
        and btrim(texto) <> ''
      order by created_at desc
      limit 1`,
    [documentoId],
  );
  return result.rows[0]?.texto ?? null;
}

export async function cargarDocumentoFuente(
  client: PoolClient,
  ref: string,
): Promise<FuenteIaResuelta> {
  const result = await client.query(
    `select d.id::text as id,
            d.codigo,
            d.titulo,
            to_char(d.fecha, 'YYYY-MM-DD') as fecha,
            d.resumen_ejecutivo,
            d.contenido,
            d.mime,
            d.contenido_json
       from core.documentos d
      where (d.id::text = $1 or d.codigo = $1)
        and d.anulado_en is null
      limit 1`,
    [ref],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(
      422,
      "El documento fuente no existe o no es visible.",
      "INVALID_INPUT",
    );
  }

  const partes: string[] = [];
  const agregar = (texto: string | null | undefined): void => {
    const limpio = (texto ?? "").trim();
    if (limpio) partes.push(limpio);
  };
  agregar(typeof row.resumen_ejecutivo === "string" ? row.resumen_ejecutivo : null);
  agregar(await leerTextoOcrColumna(client, row.id));
  agregar(await leerOcrExtraccion(client, row.id));
  agregar(textoDeJson(row.contenido_json));
  if (Buffer.isBuffer(row.contenido)) {
    agregar(textoDeBuffer(row.contenido, row.mime ?? null));
  } else if (typeof row.contenido === "string") {
    agregar(row.contenido);
  }

  const texto = partes.join("\n").slice(0, MAX_TEXTO_FUENTE);
  return {
    tipo: "documento",
    documentoId: row.id,
    titulo: row.titulo ?? row.codigo ?? `Documento ${row.id}`,
    texto,
    fecha: row.fecha ?? null,
  };
}

async function cargarHitoIa(
  client: PoolClient,
  compromisoId: string,
  hitoId: string,
): Promise<{ id: string; descripcion: string | null; estado: string | null }> {
  const result = await client.query(
    `select h.id,
            h.descripcion_hito as descripcion,
            eh.codigo as estado
       from core.hitos_compromiso h
       left join core.cat_estados_hito eh on eh.id = h.estado_id
      where h.compromiso_id = $1::uuid
        and h.id::text = $2
      limit 1`,
    [compromisoId, hitoId],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "El hito no existe.", "NOT_FOUND");
  }
  return {
    id: row.id,
    descripcion: row.descripcion ?? null,
    estado: row.estado ?? null,
  };
}

function actualDesdeFila(row: Record<string, any>) {
  return {
    titulo: row.titulo ?? null,
    descripcionActual: row.descripcion_actual ?? row.accion_compromiso ?? null,
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    climaSocial: row.clima_social ?? null,
    madurezProbatoria: row.madurez_probatoria ?? null,
    estadoSeguimiento: row.estado_seguimiento ?? null,
  };
}

export async function crearPropuestaIa(
  client: PoolClient,
  ctx: IaWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<{
  propuestaId: string;
  tipo: "actualizacion" | "hito";
  politicaFuente: {
    clase: ClaseCompromiso;
    requiereFuente: boolean;
    mensaje: string;
  };
  propuestas: PropuestaCampoIa[];
  modelo: string;
  generadoEn: string;
}> {
  try {
    if (!puedeGenerarIa(ctx.rolCodigo)) {
      throw new ApiError(
        403,
        "Sin permiso para generar propuestas de IA.",
        "SIN_PERMISO",
      );
    }
    await exigirFeatureFlag(client, "ia_chat");
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const current = await cargarCompromisoIa(client, compromisoId);
    const clase: ClaseCompromiso =
      normalizarClase(current.clase) ?? "compromiso";

    const input = asObject(body);
    const tipoRaw = optionalText(input, "tipo") ?? "actualizacion";
    if (tipoRaw !== "actualizacion" && tipoRaw !== "hito") {
      throw new ApiError(422, "Tipo de propuesta IA inválido.", "INVALID_INPUT");
    }
    const tipo = tipoRaw;
    const hitoId = optionalUuid(input, "hitoId") ?? null;
    const instruccion = optionalText(input, "instruccion") ?? null;
    if (instruccion && instruccion.length > MAX_INSTRUCCION) {
      throw new ApiError(
        422,
        "La instrucción supera el máximo permitido.",
        "INVALID_INPUT",
      );
    }

    const hito =
      tipo === "hito" && hitoId
        ? await cargarHitoIa(client, compromisoId, hitoId)
        : null;

    const fuentesRaw = input.fuentes;
    if (!Array.isArray(fuentesRaw) || fuentesRaw.length === 0) {
      throw new ApiError(
        422,
        "Debe indicar al menos una fuente.",
        "INVALID_INPUT",
      );
    }
    if (fuentesRaw.length > MAX_FUENTES) {
      throw new ApiError(
        422,
        "Demasiadas fuentes para una propuesta IA.",
        "INVALID_INPUT",
      );
    }

    const fuentes: FuenteIaResuelta[] = [];
    for (const fuenteCruda of fuentesRaw) {
      if (
        !fuenteCruda ||
        typeof fuenteCruda !== "object" ||
        Array.isArray(fuenteCruda)
      ) {
        throw new ApiError(422, "Fuente inválida.", "INVALID_INPUT");
      }
      const registro = fuenteCruda as Record<string, unknown>;
      const fuenteTipo = optionalText(registro, "tipo");
      if (fuenteTipo === "documento") {
        const documentoId = optionalText(registro, "documentoId");
        if (!documentoId) {
          throw new ApiError(
            422,
            "La fuente documento requiere documentoId.",
            "INVALID_INPUT",
          );
        }
        fuentes.push(await cargarDocumentoFuente(client, documentoId));
      } else if (fuenteTipo === "texto") {
        const texto = optionalText(registro, "texto");
        if (!texto) {
          throw new ApiError(
            422,
            "La fuente de texto requiere contenido.",
            "INVALID_INPUT",
          );
        }
        fuentes.push({
          tipo: "texto",
          documentoId: null,
          titulo: optionalText(registro, "titulo") ?? "Texto",
          texto: texto.slice(0, MAX_TEXTO_FUENTE),
          fecha: optionalText(registro, "fecha") ?? null,
        });
      } else {
        throw new ApiError(
          422,
          "Cada fuente debe ser de tipo documento o texto.",
          "INVALID_INPUT",
        );
      }
    }

    const resultado = await extraerActualizacionIa({
      clase,
      tipo,
      actual: actualDesdeFila(current),
      hito,
      instruccion,
      fuentes,
    });

    const entrada = {
      tipo,
      hitoId,
      instruccion,
      fuentes: fuentes.map((fuente) => ({
        tipo: fuente.tipo,
        documentoId: fuente.documentoId,
        titulo: fuente.titulo,
        fecha: fuente.fecha,
        longitud: fuente.texto.length,
      })),
      actual: actualDesdeFila(current),
    };
    const propuesta = {
      politicaFuente: resultado.politicaFuente,
      propuestas: resultado.propuestas,
      modelo: resultado.modelo,
      versionModelo: resultado.versionModelo,
      generadoEn: resultado.generadoEn,
    };

    const inserted = (
      await client.query(
        `insert into core.compromiso_ia_propuestas
           (compromiso_id, hito_id, tipo, entrada, propuesta, fuentes, modelo,
            version_modelo, estado, creado_por, nivel_clasificacion)
         values ($1::uuid, $2::uuid, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7,
                 $8, 'borrador', $9::uuid, $10)
         returning *`,
        [
          compromisoId,
          hitoId,
          tipo,
          JSON.stringify(entrada),
          JSON.stringify(propuesta),
          JSON.stringify(resultado.fuentes),
          resultado.modelo,
          resultado.versionModelo,
          ctx.usuarioId || null,
          Number(current.nivel_clasificacion ?? 2),
        ],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_ia_propuestas",
      registroId: inserted.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: inserted,
    });

    return {
      propuestaId: inserted.id,
      tipo,
      politicaFuente: resultado.politicaFuente,
      propuestas: resultado.propuestas,
      modelo: resultado.modelo,
      generadoEn: resultado.generadoEn,
    };
  } catch (error) {
    convertirError(error);
  }
}

export async function aplicarPropuestaIa(
  client: PoolClient,
  ctx: IaWriteContext,
  compromisoRef: string,
  propuestaId: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    await exigirFeatureFlag(client, "ia_chat");
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const current = await cargarCompromisoIa(client, compromisoId);
    const clase: ClaseCompromiso =
      normalizarClase(current.clase) ?? "compromiso";

    const propuestaResult = await client.query(
      `select *
         from core.compromiso_ia_propuestas
        where id::text = $1
          and compromiso_id = $2::uuid
        limit 1
        for update`,
      [propuestaId, compromisoId],
    );
    const iaRow = propuestaResult.rows[0] as Record<string, any> | undefined;
    if (!iaRow) {
      throw new ApiError(404, "La propuesta IA no existe.", "NOT_FOUND");
    }
    if (iaRow.estado !== "borrador") {
      throw new ApiError(
        409,
        "La propuesta IA ya fue aplicada o rechazada.",
        "PROPUESTA_YA_CONSOLIDADA",
      );
    }

    const input = asObject(body);
    const camposAprobadosRaw = input.camposAprobados;
    let camposAprobados: string[] | null = null;
    if (camposAprobadosRaw !== undefined && camposAprobadosRaw !== null) {
      if (
        !Array.isArray(camposAprobadosRaw) ||
        !camposAprobadosRaw.every((item) => typeof item === "string")
      ) {
        throw new ApiError(422, "camposAprobados inválido.", "INVALID_INPUT");
      }
      camposAprobados = camposAprobadosRaw
        .map((item) => item.trim())
        .filter(Boolean);
    }

    // La aplicación de una propuesta IA no borra campos canónicos: `null` o
    // vacío en estos campos significa «sin cambio». El borrado explícito se
    // hace desde el formulario canónico de actualización.
    const fuenteTipoRaw = optionalText(input, "fuenteTipo");
    let fuenteTipo: string | undefined;
    if (fuenteTipoRaw !== undefined && fuenteTipoRaw !== null) {
      const normalizado = normalizarFuenteTipo(fuenteTipoRaw);
      if (!normalizado) {
        throw new ApiError(422, "Tipo de fuente inválido.", "INVALID_INPUT");
      }
      fuenteTipo = normalizado;
    }
    const fuenteActualizacionRaw = optionalText(input, "fuenteActualizacion");
    const fuenteActualizacion =
      fuenteActualizacionRaw === null ? undefined : fuenteActualizacionRaw;
    const documentoFuenteIdRaw = optionalUuid(input, "documentoFuenteId");
    const documentoFuenteId =
      documentoFuenteIdRaw === null ? undefined : documentoFuenteIdRaw;
    if (documentoFuenteId) {
      await validarDocumentoFuenteId(client, documentoFuenteId);
    }
    const madurezRaw = optionalText(input, "madurezProbatoria");
    let madurez: string | undefined;
    if (madurezRaw !== undefined && madurezRaw !== null) {
      const normalizado = normalizarMadurezProbatoria(madurezRaw);
      if (!normalizado) {
        throw new ApiError(
          422,
          "Madurez probatoria inválida.",
          "MADUREZ_INVALIDA",
        );
      }
      madurez = normalizado;
    }
    const climaRaw = optionalText(input, "climaSocial");
    let clima: string | undefined;
    if (climaRaw !== undefined && climaRaw !== null) {
      const normalizado = normalizarClimaSocial(climaRaw);
      if (!normalizado) {
        throw new ApiError(422, "Clima social inválido.", "CLIMA_INVALIDO");
      }
      clima = normalizado;
    }
    const version = optionalInt(input, "version") ?? null;
    const nota = optionalText(input, "nota") ?? null;

    const stored =
      iaRow.propuesta &&
      typeof iaRow.propuesta === "object" &&
      !Array.isArray(iaRow.propuesta)
        ? (iaRow.propuesta as Record<string, unknown>)
        : {};
    const propuestasStored = Array.isArray(stored.propuestas)
      ? (stored.propuestas as PropuestaCampoIa[])
      : [];
    const politicaStored =
      stored.politicaFuente &&
      typeof stored.politicaFuente === "object" &&
      !Array.isArray(stored.politicaFuente)
        ? (stored.politicaFuente as {
            clase: ClaseCompromiso;
            requiereFuente: boolean;
            mensaje: string;
          })
        : politicaFuente(clase);

    const aprobadas = camposAprobados
      ? propuestasStored.filter((propuesta) =>
          camposAprobados.includes(propuesta.campo),
        )
      : propuestasStored.filter((propuesta) => !propuesta.bloqueado);
    if (aprobadas.length === 0) {
      throw new ApiError(
        422,
        "No hay campos aprobados para aplicar.",
        "INVALID_INPUT",
      );
    }

    const tieneFuenteUsuario = Boolean(
      (fuenteActualizacion ?? "").trim() || documentoFuenteId,
    );
    const haySinEvidencia = aprobadas.some(
      (propuesta) => propuesta.bloqueado || propuesta.sinEvidencia,
    );
    if (
      politicaStored.requiereFuente &&
      haySinEvidencia &&
      !tieneFuenteUsuario
    ) {
      throw new ApiError(
        422,
        "La propuesta requiere una fuente verificable antes de aplicarse.",
        "FUENTE_REQUERIDA",
      );
    }
    const madurezFinal =
      madurez !== undefined
        ? madurez
        : aprobadas.find((propuesta) => propuesta.campo === "madurezProbatoria")
            ?.valorPropuesto ?? null;
    if (
      madurezFinal === "con_evidencia" &&
      !tieneFuenteUsuario &&
      !aprobadas.some((propuesta) => propuesta.citas.length > 0)
    ) {
      throw new ApiError(
        422,
        "La madurez «con_evidencia» exige fuente verificable.",
        "FUENTE_REQUERIDA",
      );
    }

    const tipo = iaRow.tipo as "actualizacion" | "hito" | "conflicto" | "mensaje_retorno";
    let resultado: Record<string, unknown>;

    if (tipo === "hito") {
      const hitoPayload: Record<string, unknown> = {};
      for (const propuesta of aprobadas) {
        if (
          propuesta.valorPropuesto !== null &&
          propuesta.valorPropuesto !== undefined &&
          (propuesta.campo === "descripcion" ||
            propuesta.campo === "estado" ||
            propuesta.campo === "madurezProbatoria" ||
            propuesta.campo === "fuenteTipo" ||
            propuesta.campo === "fuenteActualizacion")
        ) {
          hitoPayload[propuesta.campo] = propuesta.valorPropuesto;
        }
      }
      if (fuenteTipo !== undefined) hitoPayload.fuenteTipo = fuenteTipo;
      if (fuenteActualizacion !== undefined) {
        hitoPayload.fuenteActualizacion = fuenteActualizacion;
      }
      if (documentoFuenteId !== undefined) {
        hitoPayload.documentoFuenteId = documentoFuenteId;
      }
      if (madurez !== undefined) hitoPayload.madurezProbatoria = madurez;
      hitoPayload.observacion =
        nota ?? "Aplicado desde propuesta IA aprobada";

      const hitoId = iaRow.hito_id as string | null;
      const hito = hitoId
        ? await updateHito(client, ctx, compromisoId, hitoId, hitoPayload)
        : await createHito(client, ctx, compromisoId, hitoPayload);
      resultado = { hito };
    } else {
      const payload: Record<string, unknown> = {};
      for (const propuesta of aprobadas) {
        if (
          propuesta.valorPropuesto !== null &&
          propuesta.valorPropuesto !== undefined
        ) {
          payload[propuesta.campo] = propuesta.valorPropuesto;
        }
      }
      if (fuenteTipo !== undefined) payload.fuenteTipo = fuenteTipo;
      if (fuenteActualizacion !== undefined) {
        payload.fuenteActualizacion = fuenteActualizacion;
      }
      if (documentoFuenteId !== undefined) {
        payload.documentoFuenteId = documentoFuenteId;
      }
      if (madurez !== undefined) payload.madurezProbatoria = madurez;
      if (clima !== undefined) payload.climaSocial = clima;
      if (version !== null) payload.version = version;
      if (nota !== null) payload.nota = nota;

      const aplicado = await aplicarActualizacionCanonica(
        client,
        ctx,
        compromisoId,
        payload,
        { origen: "ia", nota },
      );
      resultado = aplicado as unknown as Record<string, unknown>;
    }

    const updated = (
      await client.query(
        `update core.compromiso_ia_propuestas
            set estado = 'aplicada',
                aprobado_por = $2::uuid,
                aprobado_en = now()
          where id = $1
          returning *`,
        [iaRow.id, ctx.usuarioId || null],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_ia_propuestas",
      registroId: iaRow.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: iaRow,
      despues: updated,
    });

    return { ok: true, propuestaId: iaRow.id, ...resultado };
  } catch (error) {
    convertirError(error);
  }
}

export async function crearMensajeRetorno(
  client: PoolClient,
  ctx: IaWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<{
  mensaje: string;
  fuentes: string[];
  modelo: string;
  generadoEn: string;
}> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    await exigirFeatureFlag(client, "ia_chat");
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const current = await cargarCompromisoIa(client, compromisoId);
    const input = asObject(body);
    const actualizacionId = optionalUuid(input, "actualizacionId") ?? null;
    const audiencia = optionalText(input, "audiencia") ?? "espacio_dialogo";
    const tono = optionalText(input, "tono") ?? "breve";

    let corteRow: Record<string, any> | undefined;
    if (actualizacionId) {
      const result = await client.query(
        `select *
           from core.compromiso_actualizaciones
          where id::text = $1
            and compromiso_id = $2::uuid
          limit 1`,
        [actualizacionId, compromisoId],
      );
      corteRow = result.rows[0] as Record<string, any> | undefined;
      if (!corteRow) {
        throw new ApiError(404, "La actualización no existe.", "NOT_FOUND");
      }
    } else {
      const result = await client.query(
        `select *
           from core.compromiso_actualizaciones
          where compromiso_id = $1::uuid
          order by version desc
          limit 1`,
        [compromisoId],
      );
      corteRow = result.rows[0] as Record<string, any> | undefined;
      if (!corteRow) {
        throw new ApiError(
          422,
          "No hay un corte aprobado para redactar el mensaje.",
          "INVALID_INPUT",
        );
      }
    }

    const estadoCorte = corteRow.estado_seguimiento_id
      ? (
          await client.query<{ codigo: string }>(
            `select codigo from core.cat_estados_seguimiento where id = $1`,
            [corteRow.estado_seguimiento_id],
          )
        ).rows[0]?.codigo ?? null
      : null;

    const resultado = await redactarMensajeRetorno({
      compromiso: {
        codigo: current.codigo_compromiso ?? null,
        titulo: current.titulo ?? null,
        clase: current.clase ?? null,
        descripcionActual:
          current.descripcion_actual ?? current.accion_compromiso ?? null,
      },
      corte: {
        id: corteRow.id,
        version: Number(corteRow.version),
        estadoSeguimiento: estadoCorte,
        descripcionActual: corteRow.descripcion_actual ?? null,
        fuenteActualizacion: corteRow.fuente_actualizacion ?? null,
        climaSocial: corteRow.clima_social ?? null,
        climaSocialNota: corteRow.clima_social_nota ?? null,
        creadoEn: isoOrNull(corteRow.creado_en),
      },
      audiencia,
      tono,
    });

    const inserted = (
      await client.query(
        `insert into core.compromiso_ia_propuestas
           (compromiso_id, tipo, entrada, propuesta, fuentes, modelo,
            version_modelo, estado, creado_por, nivel_clasificacion)
         values ($1::uuid, 'mensaje_retorno', $2::jsonb, $3::jsonb, $4::jsonb,
                 $5, $6, 'borrador', $7::uuid, $8)
         returning *`,
        [
          compromisoId,
          JSON.stringify({ actualizacionId: corteRow.id, audiencia, tono }),
          JSON.stringify({
            mensaje: resultado.mensaje,
            audiencia,
            tono,
          }),
          JSON.stringify(resultado.fuentes),
          resultado.modelo,
          resultado.versionModelo,
          ctx.usuarioId || null,
          Number(current.nivel_clasificacion ?? 2),
        ],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_ia_propuestas",
      registroId: inserted.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: inserted,
    });

    return {
      mensaje: resultado.mensaje,
      fuentes: resultado.fuentes,
      modelo: resultado.modelo,
      generadoEn: resultado.generadoEn,
    };
  } catch (error) {
    convertirError(error);
  }
}
