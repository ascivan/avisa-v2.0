import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { nextSequentialCode } from "../codes";
import { ApiError } from "../errors";
import { anularRegistro } from "./anulacion";
import {
  ReglaError,
  calcularEstadoSeguimientoDesdeHitos,
  claveEstadoHito,
  estadoSeguimientoPorId,
  exigirRolEscrituraSeguimiento,
  normalizarClave,
  normalizarClase,
  normalizarEstadoSeguimiento,
  normalizarFuenteTipo,
  normalizarMadurezProbatoria,
  resolveEstadoSeguimientoId,
  resolverEstadoHitoDesdeSeguimiento,
  validarDocumentoFuenteId,
  validarFuente,
  validarTransicion,
  type EstadoSeguimientoCodigo,
  type MadurezProbatoria,
} from "./commitments-reglas";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type HitoSeguimiento = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  fecha: string | null;
  fechaReal: string | null;
  estado: string | null;
  terminal: boolean | null;
  validacion: string | null;
  descripcionEvidencia: string | null;
  linkEvidencia: string | null;
  responsableTexto: string | null;
  responsableUsuarioId: string | null;
  unidad: string | null;
  unidadResponsableId: number | null;
  madurezProbatoria: string | null;
  fuenteTipo: string | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  fechaTexto: string | null;
  fechaRealTexto: string | null;
  actualizadoEn: string | null;
  actualizadoPor: string | null;
  actualizadoPorNombre: string | null;
  sinCambios?: boolean;
};

export type HitoHistoricoItem = {
  id: string;
  fechaCorte: string | null;
  estado: string | null;
  observacion: string | null;
  descripcion: string | null;
  registradoPor: string | null;
  registradoPorNombre: string | null;
  registradoEn: string | null;
  madurezProbatoria: string | null;
  fuenteTipo: string | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
};

export type HitoWriteContext = {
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

function invalid(): never {
  throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
}

function requiredText(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") invalid();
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
  if (typeof value !== "string" || !UUID.test(value.trim())) invalid();
  return value.trim();
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function fechaCorteTexto(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

const HITO_SELECT = `
  select h.id,
         h.codigo_hito as codigo,
         h.descripcion_hito as descripcion,
         null::text as fecha,
         null::text as fecha_real,
         replace(eh.codigo, '_', ' ') as estado,
         eh.es_terminal as terminal,
         null::text as validacion,
         null::text as descripcion_evidencia,
         null::text as link_evidencia,
         h.responsable_texto,
         h.responsable_usuario_id,
         h.unidad_responsable_id,
         uo.siglas as unidad,
         h.madurez_probatoria,
         h.fuente_tipo,
         h.fuente_actualizacion,
         h.documento_fuente_id,
         null::text as fecha_vencimiento_texto,
         null::text as fecha_real_texto,
         h.actualizado_en,
         h.actualizado_por,
         hu.nombre as actualizado_por_nombre
    from core.hitos_compromiso h
    left join core.cat_estados_hito eh on eh.id = h.estado_id
    left join core.cat_unidades_organicas uo on uo.id = h.unidad_responsable_id
    left join core.usuarios hu on hu.id = h.actualizado_por
`;

function mapHitoRow(row: Record<string, any>): HitoSeguimiento {
  return {
    id: row.id,
    codigo: row.codigo ?? null,
    descripcion: row.descripcion ?? null,
    fecha: row.fecha ?? null,
    fechaReal: row.fecha_real ?? null,
    estado: row.estado ?? null,
    terminal: row.terminal ?? null,
    validacion: row.validacion ?? null,
    descripcionEvidencia: row.descripcion_evidencia ?? null,
    linkEvidencia: row.link_evidencia ?? null,
    responsableTexto: row.responsable_texto ?? null,
    responsableUsuarioId: row.responsable_usuario_id ?? null,
    unidad: row.unidad ?? null,
    unidadResponsableId:
      row.unidad_responsable_id === null ||
      row.unidad_responsable_id === undefined
        ? null
        : Number(row.unidad_responsable_id),
    madurezProbatoria: row.madurez_probatoria ?? null,
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    documentoFuenteId: row.documento_fuente_id ?? null,
    fechaTexto: row.fecha_vencimiento_texto ?? null,
    fechaRealTexto: row.fecha_real_texto ?? null,
    actualizadoEn: isoOrNull(row.actualizado_en),
    actualizadoPor: row.actualizado_por ?? null,
    actualizadoPorNombre: row.actualizado_por_nombre ?? null,
  };
}

async function resolveCompromisoHito(
  client: PoolClient,
  ref: string,
): Promise<{
  id: string;
  codigo: string;
  clase: string | null;
  estado_seguimiento_id: number | null;
  estado_seguimiento: string | null;
  nivel_clasificacion: number | null;
}> {
  const result = await client.query<{
    id: string;
    codigo: string;
    clase: string | null;
    estado_seguimiento_id: number | null;
    estado_seguimiento: string | null;
    nivel_clasificacion: number | null;
  }>(
    `select c.id,
            c.codigo_compromiso as codigo,
            c.clase,
            c.estado_seguimiento_id,
            es.codigo as estado_seguimiento,
            c.nivel_clasificacion
       from core.compromisos c
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
      where c.id::text = $1 or c.codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return row;
}

async function resolveHitoRow(
  client: PoolClient,
  compromisoId: string,
  hitoRef: string,
): Promise<Record<string, any>> {
  const result = await client.query(
    `select h.*, eh.codigo as estado_codigo
       from core.hitos_compromiso h
       left join core.cat_estados_hito eh on eh.id = h.estado_id
      where h.compromiso_id = $1
        and (h.id::text = $2 or h.codigo_hito = $2)
      limit 1`,
    [compromisoId, hitoRef],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "El hito no existe.", "NOT_FOUND");
  }
  return row;
}

async function resolveEstadoHitoId(
  client: PoolClient,
  codigo: string,
): Promise<number> {
  const buscar = async (valor: string) => {
    const result = await client.query<{ id: number }>(
      `select id from core.cat_estados_hito
        where core.normalizar_ref(codigo) = core.normalizar_ref($1)
        limit 1`,
      [valor],
    );
    return result.rows[0]?.id;
  };

  const directo = await buscar(codigo);
  if (directo !== undefined) return Number(directo);

  const clave = normalizarClave(codigo);
  const alias: Record<string, string[]> = {
    pendiente: ["Pendiente", "Registrado", "En ejecución", "En ejecucion"],
    vencido: ["Vencido", "No cumplido", "Paralizado"],
    cumplido: ["Cumplido"],
    desestimado: ["Desestimado"],
  };
  for (const candidato of alias[clave] ?? []) {
    const id = await buscar(candidato);
    if (id !== undefined) return Number(id);
  }
  throw new ApiError(
    422,
    `Estado de hito inexistente: ${codigo}.`,
    "INVALID_INPUT",
  );
}

async function resolveUnidadHitoId(
  client: PoolClient,
  ref: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_unidades_organicas
      where id::text = $1 or siglas = $1
      limit 1`,
    [ref],
  );
  const id = result.rows[0]?.id;
  if (id === undefined) {
    throw new ApiError(422, `Unidad inexistente: ${ref}.`, "INVALID_INPUT");
  }
  return Number(id);
}

async function fetchHitoFormatted(
  client: PoolClient,
  id: string,
): Promise<HitoSeguimiento | null> {
  const result = await client.query(`${HITO_SELECT} where h.id = $1`, [id]);
  const row = result.rows[0];
  return row ? mapHitoRow(row) : null;
}

async function insertarHistorialHito(
  client: PoolClient,
  ctx: HitoWriteContext,
  hitoId: string,
  estadoId: number,
  observacion: string,
  snapshot: {
    descripcion?: string | null;
    madurezProbatoria?: string | null;
    fuenteTipo?: string | null;
    fuenteActualizacion?: string | null;
    documentoFuenteId?: string | null;
  } = {},
): Promise<void> {
  await client.query(
    `insert into core.hitos_compromiso_estado_historico
       (hito_id, fecha_corte, estado_id, observacion, registrado_por,
        registrado_en, descripcion, madurez_probatoria, fuente_tipo,
        fuente_actualizacion, documento_fuente_id)
     values ($1, current_date, $2, $3, $4::uuid, now(), $5, $6, $7, $8, $9::uuid)`,
    [
      hitoId,
      estadoId,
      observacion,
      ctx.usuarioId || null,
      snapshot.descripcion ?? null,
      snapshot.madurezProbatoria ?? null,
      snapshot.fuenteTipo ?? null,
      snapshot.fuenteActualizacion ?? null,
      snapshot.documentoFuenteId ?? null,
    ],
  );
}

function mapHistoricoRow(row: Record<string, any>): HitoHistoricoItem {
  return {
    id: row.id,
    fechaCorte: fechaCorteTexto(row.fecha_corte),
    estado: row.estado ?? null,
    observacion: row.observacion ?? null,
    descripcion: row.descripcion ?? null,
    registradoPor: row.registrado_por ?? null,
    registradoPorNombre: row.registrado_por_nombre ?? null,
    registradoEn: isoOrNull(row.registrado_en),
    madurezProbatoria: row.madurez_probatoria ?? null,
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    documentoFuenteId: row.documento_fuente_id ?? null,
  };
}

export async function listHitos(
  client: PoolClient,
  compromisoRef: string,
  opciones: { incluirHistorico?: boolean } = {},
): Promise<{
  items: (HitoSeguimiento & { historico?: HitoHistoricoItem[] })[];
  total: number;
}> {
  const compromiso = await resolveCompromisoHito(client, compromisoRef);
  const result = await client.query(
    `${HITO_SELECT}
      where h.compromiso_id = $1
        and h.anulado_en is null
      order by h.codigo_hito`,
    [compromiso.id],
  );
  const items = result.rows.map(mapHitoRow) as (HitoSeguimiento & {
    historico?: HitoHistoricoItem[];
  })[];

  if (opciones.incluirHistorico) {
    const histResult = await client.query(
      `select hist.id, hist.hito_id, hist.fecha_corte, hist.observacion,
              hist.descripcion, hist.registrado_por, hist.registrado_en,
              hist.madurez_probatoria, hist.fuente_tipo, hist.fuente_actualizacion,
              hist.documento_fuente_id, eh.codigo as estado,
              u.nombre as registrado_por_nombre
         from core.hitos_compromiso_estado_historico hist
         join core.hitos_compromiso h on h.id = hist.hito_id
         left join core.cat_estados_hito eh on eh.id = hist.estado_id
         left join core.usuarios u on u.id = hist.registrado_por
        where h.compromiso_id = $1
        order by hist.registrado_en asc, hist.fecha_corte asc, hist.id asc`,
      [compromiso.id],
    );
    const porHito = new Map<string, HitoHistoricoItem[]>();
    for (const row of histResult.rows) {
      const item = mapHistoricoRow(row);
      const lista = porHito.get(row.hito_id) ?? [];
      lista.push(item);
      porHito.set(row.hito_id, lista);
    }
    for (const item of items) {
      item.historico = porHito.get(item.id) ?? [];
    }
  }

  return { items, total: items.length };
}

export async function getHitoHistorico(
  client: PoolClient,
  compromisoRef: string,
  hitoRef: string,
): Promise<{ hitoId: string; items: HitoHistoricoItem[] }> {
  const compromiso = await resolveCompromisoHito(client, compromisoRef);
  const hito = await resolveHitoRow(client, compromiso.id, hitoRef);
  const result = await client.query(
    `select hist.id, hist.fecha_corte, hist.observacion, hist.descripcion,
            hist.registrado_por, hist.registrado_en, hist.madurez_probatoria,
            hist.fuente_tipo, hist.fuente_actualizacion, hist.documento_fuente_id,
            eh.codigo as estado, u.nombre as registrado_por_nombre
       from core.hitos_compromiso_estado_historico hist
       left join core.cat_estados_hito eh on eh.id = hist.estado_id
       left join core.usuarios u on u.id = hist.registrado_por
      where hist.hito_id = $1
      order by hist.registrado_en asc, hist.fecha_corte asc, hist.id asc`,
    [hito.id],
  );
  return {
    hitoId: hito.id,
    items: result.rows.map(mapHistoricoRow),
  };
}

export async function createHito(
  client: PoolClient,
  ctx: HitoWriteContext,
  commitmentRef: string,
  body: unknown,
): Promise<HitoSeguimiento> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromiso = await resolveCompromisoHito(client, commitmentRef);
    const input = asObject(body);

    const descripcion = requiredText(input, "descripcion");
    const estadoRaw = optionalText(input, "estado");
    if (estadoRaw === null) invalid();
    const estadoCodigo = estadoRaw ?? "Pendiente";
    const estadoId = await resolveEstadoHitoId(client, estadoCodigo);

    const responsableTexto = optionalText(input, "responsableTexto");
    const unidadRaw = optionalText(input, "unidad");
    const unidadId = unidadRaw
      ? await resolveUnidadHitoId(client, unidadRaw)
      : null;

    const clase = normalizarClase(compromiso.clase) ?? "compromiso";
    const madurezRaw = optionalText(input, "madurezProbatoria");
    let madurez: MadurezProbatoria | null;
    if (madurezRaw === undefined) {
      madurez = clase === "accion_sensible" ? "verbal" : null;
    } else if (madurezRaw === null) {
      madurez = null;
    } else {
      madurez = normalizarMadurezProbatoria(madurezRaw);
      if (!madurez) {
        throw new ApiError(
          422,
          "Madurez probatoria inválida.",
          "MADUREZ_INVALIDA",
        );
      }
    }

    const fuenteTipoRaw = optionalText(input, "fuenteTipo");
    let fuenteTipo: string | null = null;
    if (fuenteTipoRaw !== undefined && fuenteTipoRaw !== null) {
      const tipo = normalizarFuenteTipo(fuenteTipoRaw);
      if (!tipo) {
        throw new ApiError(422, "Tipo de fuente inválido.", "INVALID_INPUT");
      }
      fuenteTipo = tipo;
    }

    const fuenteActualizacion =
      optionalText(input, "fuenteActualizacion") ?? null;
    const documentoFuenteId = optionalUuid(input, "documentoFuenteId") ?? null;
    await validarDocumentoFuenteId(client, documentoFuenteId);

    validarFuente({
      clase: "accion_sensible",
      estado: "sin_informacion",
      fuenteActualizacion,
      documentoFuenteId,
      madurezProbatoria: madurez,
      esLegado: false,
    });

    const observacion = optionalText(input, "observacion") ?? "Alta del hito";
    const motivoReapertura =
      optionalText(input, "motivoReapertura") ?? null;

    const inserted = await retryUnique(client, async () => {
      const codigo = await nextSequentialCode(
        client,
        "core.hitos_compromiso",
        "codigo_hito",
        `${compromiso.codigo}_H`,
        3,
      );
      const result = await client.query(
        `insert into core.hitos_compromiso
           (compromiso_id, codigo_hito, descripcion_hito, estado_id,
            origen_dato, responsable_texto, unidad_responsable_id,
            madurez_probatoria, fuente_tipo, fuente_actualizacion,
            documento_fuente_id, actualizado_en, actualizado_por,
            nivel_clasificacion)
         values ($1, $2, $3, $4, 'MANUAL', $5, $6, $7, $8, $9, $10::uuid,
                 now(), $11::uuid, $12)
         returning *`,
        [
          compromiso.id,
          codigo,
          descripcion,
          estadoId,
          responsableTexto ?? null,
          unidadId,
          madurez,
          fuenteTipo,
          fuenteActualizacion,
          documentoFuenteId,
          ctx.usuarioId || null,
          compromiso.nivel_clasificacion ?? 2,
        ],
      );
      return result.rows[0] as Record<string, any>;
    });

    await insertarHistorialHito(
      client,
      ctx,
      inserted.id as string,
      estadoId,
      observacion,
      {
        descripcion,
        madurezProbatoria: madurez,
        fuenteTipo,
        fuenteActualizacion,
        documentoFuenteId,
      },
    );

    await auditChange(client, {
      tabla: "core.hitos_compromiso",
      registroId: inserted.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: inserted,
    });

    await recalcularEstadoSeguimiento(client, compromiso.id, {
      ctx,
      motivoReapertura,
    });

    const hito = await fetchHitoFormatted(client, inserted.id as string);
    if (!hito) throw new Error("No se pudo leer el hito recién creado.");
    return hito;
  } catch (error) {
    convertirRegla(error);
  }
}

export async function updateHito(
  client: PoolClient,
  ctx: HitoWriteContext,
  commitmentRef: string,
  hitoRef: string,
  body: unknown,
): Promise<HitoSeguimiento> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromiso = await resolveCompromisoHito(client, commitmentRef);
    const current = await resolveHitoRow(client, compromiso.id, hitoRef);
    const input = asObject(body);

    const sets: string[] = [];
    const params: unknown[] = [];
    const add = (column: string, value: unknown, cast = "") => {
      params.push(value);
      sets.push(`${column} = $${params.length}${cast}`);
    };

    let cambioRelevante = false;
    let estadoIdFinal = Number(current.estado_id);
    let descripcionFinal: string | null = current.descripcion_hito ?? null;
    let madurezFinal: string | null = current.madurez_probatoria ?? null;
    let fuenteTipoFinal: string | null = current.fuente_tipo ?? null;
    let fuenteActualizacionFinal: string | null =
      current.fuente_actualizacion ?? null;
    let documentoFuenteIdFinal: string | null =
      current.documento_fuente_id ?? null;

    const descripcion = optionalText(input, "descripcion");
    if (descripcion === null) invalid();
    if (descripcion !== undefined && descripcion !== current.descripcion_hito) {
      add("descripcion_hito", descripcion);
      descripcionFinal = descripcion;
      cambioRelevante = true;
    }

    const estadoRaw = optionalText(input, "estado");
    if (estadoRaw === null) invalid();
    if (estadoRaw !== undefined) {
      const estadoId = await resolveEstadoHitoId(client, estadoRaw);
      if (estadoId !== Number(current.estado_id)) {
        add("estado_id", estadoId);
        estadoIdFinal = estadoId;
        cambioRelevante = true;
      }
    }

    const responsableTexto = optionalText(input, "responsableTexto");
    if (responsableTexto !== undefined) {
      if (responsableTexto !== (current.responsable_texto ?? null)) {
        add("responsable_texto", responsableTexto);
        if (responsableTexto !== null) add("responsable_usuario_id", null);
        cambioRelevante = true;
      }
    }

    const unidadRaw = optionalText(input, "unidad");
    if (unidadRaw !== undefined) {
      const unidadId = unidadRaw
        ? await resolveUnidadHitoId(client, unidadRaw)
        : null;
      if (unidadId !== (current.unidad_responsable_id ?? null)) {
        add("unidad_responsable_id", unidadId);
        cambioRelevante = true;
      }
    }

    const madurezRaw = optionalText(input, "madurezProbatoria");
    if (madurezRaw !== undefined) {
      let madurez: MadurezProbatoria | null = null;
      if (madurezRaw !== null) {
        madurez = normalizarMadurezProbatoria(madurezRaw);
        if (!madurez) {
          throw new ApiError(
            422,
            "Madurez probatoria inválida.",
            "MADUREZ_INVALIDA",
          );
        }
      }
      if (madurez !== (current.madurez_probatoria ?? null)) {
        add("madurez_probatoria", madurez);
        madurezFinal = madurez;
        cambioRelevante = true;
      }
    }

    const fuenteTipoRaw = optionalText(input, "fuenteTipo");
    if (fuenteTipoRaw !== undefined) {
      let tipo: string | null = null;
      if (fuenteTipoRaw !== null) {
        const normalizado = normalizarFuenteTipo(fuenteTipoRaw);
        if (!normalizado) {
          throw new ApiError(422, "Tipo de fuente inválido.", "INVALID_INPUT");
        }
        tipo = normalizado;
      }
      if (tipo !== (current.fuente_tipo ?? null)) {
        add("fuente_tipo", tipo);
        fuenteTipoFinal = tipo;
        cambioRelevante = true;
      }
    }

    const fuenteActualizacion = optionalText(input, "fuenteActualizacion");
    if (fuenteActualizacion !== undefined) {
      if (fuenteActualizacion !== (current.fuente_actualizacion ?? null)) {
        add("fuente_actualizacion", fuenteActualizacion);
        fuenteActualizacionFinal = fuenteActualizacion;
        cambioRelevante = true;
      }
    }

    const documentoFuenteId = optionalUuid(input, "documentoFuenteId");
    if (documentoFuenteId !== undefined) {
      await validarDocumentoFuenteId(client, documentoFuenteId);
      if (documentoFuenteId !== (current.documento_fuente_id ?? null)) {
        add("documento_fuente_id", documentoFuenteId, "::uuid");
        documentoFuenteIdFinal = documentoFuenteId;
        cambioRelevante = true;
      }
    }

    const observacion =
      optionalText(input, "observacion") ?? "Actualización del hito";
    const motivoReapertura =
      optionalText(input, "motivoReapertura") ?? null;

    if (sets.length === 0) {
      const hito = await fetchHitoFormatted(client, current.id as string);
      if (!hito) throw new Error("No se pudo leer el hito.");
      return { ...hito, sinCambios: true };
    }

    validarFuente({
      clase: "accion_sensible",
      estado: "sin_informacion",
      fuenteActualizacion: fuenteActualizacionFinal,
      documentoFuenteId: documentoFuenteIdFinal,
      madurezProbatoria: madurezFinal
        ? normalizarMadurezProbatoria(madurezFinal)
        : null,
      esLegado: false,
    });

    add("actualizado_en", new Date().toISOString(), "::timestamptz");
    add("actualizado_por", ctx.usuarioId || null, "::uuid");

    params.push(current.id);
    const updated = (
      await client.query(
        `update core.hitos_compromiso
            set ${sets.join(", ")}
          where id = $${params.length}
          returning *`,
        params,
      )
    ).rows[0] as Record<string, any> | undefined;
    if (!updated) {
      throw new ApiError(404, "El hito no existe.", "NOT_FOUND");
    }

    if (cambioRelevante) {
      await insertarHistorialHito(
        client,
        ctx,
        current.id as string,
        estadoIdFinal,
        observacion,
        {
          descripcion: descripcionFinal,
          madurezProbatoria: madurezFinal,
          fuenteTipo: fuenteTipoFinal,
          fuenteActualizacion: fuenteActualizacionFinal,
          documentoFuenteId: documentoFuenteIdFinal,
        },
      );
    }

    await auditChange(client, {
      tabla: "core.hitos_compromiso",
      registroId: current.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: updated,
    });

    await recalcularEstadoSeguimiento(client, compromiso.id, {
      ctx,
      motivoReapertura,
    });

    const hito = await fetchHitoFormatted(client, current.id as string);
    if (!hito) throw new Error("No se pudo leer el hito actualizado.");
    return { ...hito, sinCambios: false };
  } catch (error) {
    convertirRegla(error);
  }
}

export async function deleteHito(
  client: PoolClient,
  ctx: HitoWriteContext,
  commitmentRef: string,
  hitoRef: string,
  motivo?: string,
): Promise<void> {
  try {
    const compromiso = await resolveCompromisoHito(client, commitmentRef);
    const current = await resolveHitoRow(client, compromiso.id, hitoRef);

    await client.query(
      `update core.hitos_compromiso
          set actualizado_en = now(), actualizado_por = $2::uuid
        where id = $1`,
      [current.id, ctx.usuarioId || null],
    );

    await insertarHistorialHito(
      client,
      ctx,
      current.id as string,
      Number(current.estado_id),
      "Hito anulado",
      {
        descripcion: current.descripcion_hito ?? null,
        madurezProbatoria: current.madurez_probatoria ?? null,
        fuenteTipo: current.fuente_tipo ?? null,
        fuenteActualizacion: current.fuente_actualizacion ?? null,
        documentoFuenteId: current.documento_fuente_id ?? null,
      },
    );

    const anulacion = await anularRegistro(
      client,
      "hitos_compromiso",
      String(current.id),
      motivo,
    );

    await auditChange(client, {
      tabla: "core.hitos_compromiso",
      registroId: current.id as string,
      accion: "DELETE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: { anuladoEn: anulacion.anuladoEn, motivo: anulacion.motivo },
    });

    await recalcularEstadoSeguimiento(client, compromiso.id, {
      ctx,
      motivoReapertura: motivo ?? null,
    });
  } catch (error) {
    convertirRegla(error);
  }
}

/**
 * Aplica el estado de seguimiento del compromiso a sus hitos vigentes y deja
 * historial por cada hito movido. Se usa cuando `aplicarHitos=true`.
 */
export async function aplicarEstadoAHitosConHistorial(
  client: PoolClient,
  ctx: HitoWriteContext,
  compromisoId: string,
  estadoSeguimiento: EstadoSeguimientoCodigo,
): Promise<void> {
  const result = await client.query<{
    id: string;
    estado_id: number;
    estado_codigo: string | null;
    descripcion_hito: string | null;
    madurez_probatoria: string | null;
    fuente_tipo: string | null;
    fuente_actualizacion: string | null;
    documento_fuente_id: string | null;
  }>(
    `select h.id, h.estado_id, eh.codigo as estado_codigo,
            h.descripcion_hito, h.madurez_probatoria, h.fuente_tipo,
            h.fuente_actualizacion, h.documento_fuente_id
       from core.hitos_compromiso h
       left join core.cat_estados_hito eh on eh.id = h.estado_id
      where h.compromiso_id = $1
        and h.anulado_en is null
      order by h.codigo_hito`,
    [compromisoId],
  );
  if (result.rows.length === 0) return;

  const objetivo = resolverEstadoHitoDesdeSeguimiento(estadoSeguimiento);
  for (const hito of result.rows) {
    const actual = claveEstadoHito(hito.estado_codigo);
    let nuevo: "Pendiente" | "Vencido" | "Cumplido" | "Desestimado" | null =
      null;

    if (objetivo === "Pendiente" || objetivo === "Vencido") {
      if (actual === "Cumplido" || actual === "Desestimado") continue;
      nuevo = objetivo;
    } else if (objetivo === "Cumplido") {
      if (actual === "Desestimado") continue;
      nuevo = "Cumplido";
    } else {
      nuevo = "Desestimado";
    }

    if (nuevo === actual) continue;
    const estadoId = await resolveEstadoHitoId(client, nuevo);
    await client.query(
      `update core.hitos_compromiso
          set estado_id = $1, actualizado_en = now(), actualizado_por = $2::uuid
        where id = $3`,
      [estadoId, ctx.usuarioId || null, hito.id],
    );
    await auditChange(client, {
      tabla: "core.hitos_compromiso",
      registroId: hito.id,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: hito,
      despues: { ...hito, estado_id: estadoId },
    });
    await insertarHistorialHito(
      client,
      ctx,
      hito.id,
      estadoId,
      "Estado aplicado desde el compromiso",
      {
        descripcion: hito.descripcion_hito ?? null,
        madurezProbatoria: hito.madurez_probatoria ?? null,
        fuenteTipo: hito.fuente_tipo ?? null,
        fuenteActualizacion: hito.fuente_actualizacion ?? null,
        documentoFuenteId: hito.documento_fuente_id ?? null,
      },
    );
  }
}

/**
 * Recalcula el estado de seguimiento a partir de los hitos vigentes.
 *
 * El recálculo no puede saltarse la máquina de estados: reabrir un estado
 * terminal (`cumplido`/`desestimado`) o volver a `sin_informacion` desde
 * `en_proceso`/`incumplido` exige rol autorizado y motivo, igual que una
 * actualización manual. Si la transición no procede, lanza `ReglaError` y la
 * operación que movió el hito se revierte.
 */
export async function recalcularEstadoSeguimiento(
  client: PoolClient,
  compromisoId: string,
  opciones: {
    ctx?: HitoWriteContext;
    motivoReapertura?: string | null;
    nota?: string | null;
  } = {},
): Promise<void> {
  const result = await client.query<{
    clase: string | null;
    estado_seguimiento_id: number | null;
    estado_seguimiento: string | null;
    rol_actual: string | null;
    hitos: { estado: string | null }[];
  }>(
    `select c.clase,
            c.estado_seguimiento_id,
            es.codigo as estado_seguimiento,
            core.rol_actual() as rol_actual,
            coalesce(
              (
                select json_agg(json_build_object('estado', eh.codigo) order by h.codigo_hito)
                  from core.hitos_compromiso h
                  left join core.cat_estados_hito eh on eh.id = h.estado_id
                 where h.compromiso_id = c.id
                   and h.anulado_en is null
              ),
              '[]'::json
            ) as hitos
       from core.compromisos c
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
      where c.id = $1
      limit 1`,
    [compromisoId],
  );
  const row = result.rows[0];
  if (!row) return;

  const hitos = row.hitos ?? [];
  const clase = normalizarClase(row.clase) ?? "compromiso";
  if (hitos.length === 0 && clase === "multisectorial") return;

  const estado = calcularEstadoSeguimientoDesdeHitos(hitos);
  const estadoId = await resolveEstadoSeguimientoId(client, estado);
  if (Number(row.estado_seguimiento_id) === estadoId) return;

  const estadoActual =
    estadoSeguimientoPorId(
      row.estado_seguimiento_id === null ||
        row.estado_seguimiento_id === undefined
        ? null
        : Number(row.estado_seguimiento_id),
    ) ??
    normalizarEstadoSeguimiento(row.estado_seguimiento) ??
    "sin_informacion";
  const rolCodigo = opciones.ctx?.rolCodigo ?? row.rol_actual ?? "";
  try {
    validarTransicion(estadoActual, estado, {
      rolCodigo,
      motivoReapertura: opciones.motivoReapertura ?? null,
      nota: opciones.nota ?? null,
      // El recálculo desde hitos es la fuente: se valida siempre la transición.
      tieneHitos: false,
      aplicarHitos: true,
    });
  } catch (error) {
    convertirRegla(error);
  }

  await client.query(
    `update core.compromisos
        set estado_seguimiento_id = $1
      where id = $2`,
    [estadoId, compromisoId],
  );
}

async function retryUnique<T>(
  client: PoolClient,
  run: () => Promise<T>,
): Promise<T> {
  await client.query("savepoint code_retry");
  try {
    const result = await run();
    await client.query("release savepoint code_retry");
    return result;
  } catch (error) {
    if ((error as { code?: string }).code !== "23505") throw error;
    await client.query("rollback to savepoint code_retry");
    const result = await run();
    await client.query("release savepoint code_retry");
    return result;
  }
}
