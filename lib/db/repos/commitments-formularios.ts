import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import {
  listCommitments,
  type CommitmentListQuery,
  type CommitmentListItem,
} from "./commitments";

export type FormularioCompromiso = {
  id: string;
  token: string;
  titulo: string;
  filtros: CommitmentListQuery;
  creadoEn: string | null;
  expiraEn: string | null;
  activo: boolean;
};

export type FormularioPublicoHito = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  estado: string;
  estadoReporte: EstadoReporteHito;
  responsableTexto: string | null;
  fecha: string | null;
  fechaReal: string | null;
  actualizadoEn: string | null;
  actualizadoPorNombre: string | null;
};

export type FormularioPublicoCompromiso = {
  id: string;
  codigo: string;
  accion: string;
  tipo: string | null;
  estado: string | null;
  region: string | null;
  unidad: string | null;
  institucion: string | null;
  tematica: string | null;
  casoCodigo: string | null;
  casoTitulo: string | null;
  mesaCodigo: string | null;
  mesaTitulo: string | null;
  hitos: FormularioPublicoHito[];
};

export type FormularioPublico = {
  formulario: {
    id: string;
    titulo: string;
    creadoEn: string | null;
    expiraEn: string | null;
  };
  compromisos: FormularioPublicoCompromiso[];
  estadosHito: readonly EstadoReporteHito[];
  total: number;
};

export type EstadoReporteHito =
  | "Pendiente"
  | "Vencido"
  | "Cumplido"
  | "Desestimado";

export const ESTADOS_REPORTE_HITO: readonly EstadoReporteHito[] = [
  "Pendiente",
  "Vencido",
  "Cumplido",
  "Desestimado",
];

export type ReporteAvance = {
  id: string;
  formularioId: string;
  compromisoId: string;
  hitoId: string | null;
  hitoCodigo: string | null;
  hitoDescripcion: string | null;
  estadoReportado: EstadoReporteHito | null;
  comentario: string | null;
  reportadoPor: string | null;
  reportadoPorCargo: string | null;
  creadoEn: string | null;
};

export type FormularioWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const FILTROS_PERMITIDOS = new Set([
  "q",
  "caso",
  "compromiso",
  "compromisos",
  "mesa",
  "estado",
  "unidad",
  "tipo",
  "nivelGobierno",
  "atiendeGenero",
  "region",
  "tematica",
  "tab",
  "origen",
  "soloMesas",
  "soloCasos",
]);

const FILTROS_BOOLEANOS = new Set(["soloMesas", "soloCasos"]);

function booleanoDeFiltro(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return null;
  const normalizado = value.trim().toLowerCase();
  if (["1", "true", "si", "sí", "on"].includes(normalizado)) return true;
  if (["", "0", "false", "no", "off"].includes(normalizado)) return false;
  return null;
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  return body as Record<string, unknown>;
}

function textoOpcional(
  body: Record<string, unknown>,
  key: string,
): string | null {
  const value = body[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
  }
  const trimmed = value.trim();
  return trimmed || null;
}

function fechaOpcional(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !ISO_DATE.test(value)) {
    throw new ApiError(
      422,
      "La fecha de expiración debe tener formato YYYY-MM-DD.",
      "INVALID_DATE",
    );
  }
  const date = new Date(`${value}T23:59:59Z`);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(422, "Fecha inválida.", "INVALID_DATE");
  }
  return date.toISOString();
}

function filtrosDe(body: Record<string, unknown>): CommitmentListQuery {
  const raw = body.filtros;
  if (raw === null || raw === undefined) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(422, "Los filtros del formulario son inválidos.", "INVALID_INPUT");
  }
  const filtros: CommitmentListQuery = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!FILTROS_PERMITIDOS.has(key)) continue;
    if (key === "compromisos" && Array.isArray(value)) {
      const ids = value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean);
      if (ids.length > 0) filtros.compromisos = ids;
      continue;
    }
    if (FILTROS_BOOLEANOS.has(key)) {
      if (booleanoDeFiltro(value) === true) {
        (filtros as Record<string, unknown>)[key] = true;
      }
      continue;
    }
    if (typeof value === "string" && value.trim()) {
      (filtros as Record<string, unknown>)[key] = value.trim();
    }
  }
  return filtros;
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function estadoReporteDe(estado: string | null): EstadoReporteHito {
  const normalizado = (estado ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (normalizado === "cumplido") return "Cumplido";
  if (normalizado === "desestimado") return "Desestimado";
  if (normalizado === "vencido") return "Vencido";
  return "Pendiente";
}

function esEstadoReporte(value: string): value is EstadoReporteHito {
  return (ESTADOS_REPORTE_HITO as readonly string[]).includes(value);
}

function mapCompromisoPublico(
  item: CommitmentListItem,
): FormularioPublicoCompromiso {
  return {
    id: item.id,
    codigo: item.codigo,
    accion: item.accion,
    tipo: item.tipo,
    estado: item.estado,
    region: item.region,
    unidad: item.unidad,
    institucion: item.institucionSiglas ?? item.institucionNombre,
    tematica: item.tematica,
    casoCodigo: item.casoCode,
    casoTitulo: item.casoTitulo,
    mesaCodigo: item.mesaCodigo,
    mesaTitulo: item.mesaTitulo,
    hitos: item.hitos.map((hito) => ({
      id: hito.id,
      codigo: hito.codigo,
      descripcion: hito.descripcion,
      estado: hito.estado ?? "Pendiente",
      estadoReporte: estadoReporteDe(hito.estado),
      responsableTexto: hito.responsableTexto,
      fecha: hito.fecha,
      fechaReal: hito.fechaReal,
      actualizadoEn: hito.actualizadoEn,
      actualizadoPorNombre: hito.actualizadoPorNombre,
    })),
  };
}

async function leerFormulario(
  client: PoolClient,
  token: string,
): Promise<{
  id: string;
  titulo: string;
  filtros: CommitmentListQuery;
  creado_en: Date | string | null;
  expira_en: Date | string | null;
  activo: boolean;
}> {
  const result = await client.query<{
    id: string;
    titulo: string;
    filtros: unknown;
    creado_en: Date | string | null;
    expira_en: Date | string | null;
    activo: boolean;
  }>(
    `select id, titulo, filtros, creado_en, expira_en, activo
       from core.compromiso_formularios
      where token = $1
        and activo = true
        and (expira_en is null or expira_en > now())
      limit 1`,
    [token],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(
      404,
      "El enlace del formulario no existe o ya expiró.",
      "FORMULARIO_NO_DISPONIBLE",
    );
  }
  const filtros =
    row.filtros && typeof row.filtros === "object" && !Array.isArray(row.filtros)
      ? { ...(row.filtros as Record<string, unknown>) }
      : {};
  // Normaliza los filtros booleanos: los formularios antiguos pudieron guardar
  // `soloMesas` como texto y `listCommitments` espera un booleano.
  for (const key of FILTROS_BOOLEANOS) {
    if (!(key in filtros)) continue;
    if (booleanoDeFiltro(filtros[key]) === true) {
      filtros[key] = true;
    } else {
      delete filtros[key];
    }
  }
  return { ...row, filtros: filtros as CommitmentListQuery };
}

export async function createFormulario(
  client: PoolClient,
  ctx: FormularioWriteContext,
  body: unknown,
): Promise<FormularioCompromiso> {
  const input = asObject(body);
  const titulo =
    textoOpcional(input, "titulo") ?? "Formulario de avance de compromisos";
  const filtros = filtrosDe(input);
  const expiraEn = fechaOpcional(input.expiraEn);
  const token = randomBytes(32).toString("base64url");

  const result = await client.query<{
    id: string;
    token: string;
    titulo: string;
    filtros: CommitmentListQuery;
    creado_en: Date | string | null;
    expira_en: Date | string | null;
    activo: boolean;
  }>(
    `insert into core.compromiso_formularios
       (token, titulo, filtros, creado_por, expira_en)
     values ($1, $2, $3::jsonb, $4::uuid, coalesce($5::timestamptz, now() + interval '30 days'))
     returning id, token, titulo, filtros, creado_en, expira_en, activo`,
    [
      token,
      titulo,
      JSON.stringify(filtros),
      UUID.test(ctx.usuarioId) ? ctx.usuarioId : null,
      expiraEn,
    ],
  );
  const row = result.rows[0];
  return {
    id: row.id,
    token: row.token,
    titulo: row.titulo,
    filtros: row.filtros ?? {},
    creadoEn: isoOrNull(row.creado_en),
    expiraEn: isoOrNull(row.expira_en),
    activo: row.activo,
  };
}

export async function getFormularioPublico(
  client: PoolClient,
  token: string,
): Promise<FormularioPublico> {
  const formulario = await leerFormulario(client, token);
  const listado = await listCommitments(client, {
    ...formulario.filtros,
    page: 1,
    pageSize: 100,
  });

  return {
    formulario: {
      id: formulario.id,
      titulo: formulario.titulo,
      creadoEn: isoOrNull(formulario.creado_en),
      expiraEn: isoOrNull(formulario.expira_en),
    },
    compromisos: listado.items.map(mapCompromisoPublico),
    estadosHito: ESTADOS_REPORTE_HITO,
    total: listado.total,
  };
}

type HitoReporteInput = {
  hitoId: string;
  estado: EstadoReporteHito;
  comentario: string | null;
};

type CompromisoReporteInput = {
  compromisoId: string;
  nuevaActualizacion: string | null;
  hitos: HitoReporteInput[];
};

function leerReportes(input: Record<string, unknown>): {
  reportadoPor: string | null;
  reportadoPorCargo: string | null;
  compromisos: CompromisoReporteInput[];
} {
  const reportadoPor = textoOpcional(input, "reportadoPor");
  const reportadoPorCargo = textoOpcional(input, "reportadoPorCargo");
  const crudos = input.compromisos;
  if (!Array.isArray(crudos) || crudos.length === 0) {
    throw new ApiError(
      422,
      "Debe informar al menos un compromiso.",
      "SIN_COMPROMISOS",
    );
  }
  if (crudos.length > 200) {
    throw new ApiError(422, "Demasiados compromisos en un envío.", "INVALID_INPUT");
  }

  const compromisos: CompromisoReporteInput[] = [];
  for (const crudo of crudos) {
    if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) {
      throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
    }
    const registro = crudo as Record<string, unknown>;
    const compromisoId = textoOpcional(registro, "compromisoId");
    if (!compromisoId || !UUID.test(compromisoId)) {
      throw new ApiError(422, "Compromiso inválido.", "INVALID_INPUT");
    }
    const nuevaActualizacion = textoOpcional(registro, "nuevaActualizacion");
    const hitosCrudos = Array.isArray(registro.hitos) ? registro.hitos : [];
    const hitos: HitoReporteInput[] = [];
    for (const hitoCrudo of hitosCrudos) {
      if (!hitoCrudo || typeof hitoCrudo !== "object" || Array.isArray(hitoCrudo)) {
        throw new ApiError(422, "Hito inválido.", "INVALID_INPUT");
      }
      const hitoRegistro = hitoCrudo as Record<string, unknown>;
      const hitoId = textoOpcional(hitoRegistro, "hitoId");
      const estado = textoOpcional(hitoRegistro, "estado");
      if (!hitoId || !UUID.test(hitoId) || !estado || !esEstadoReporte(estado)) {
        throw new ApiError(
          422,
          "Cada hito debe indicar un estado válido (Pendiente, Vencido, Cumplido o Desestimado).",
          "ESTADO_HITO_INVALIDO",
        );
      }
      hitos.push({
        hitoId,
        estado,
        comentario: textoOpcional(hitoRegistro, "comentario"),
      });
    }
    compromisos.push({ compromisoId, nuevaActualizacion, hitos });
  }

  return { reportadoPor, reportadoPorCargo, compromisos };
}

export async function submitFormularioPublico(
  client: PoolClient,
  token: string,
  body: unknown,
): Promise<{ ok: true; reportes: number; formularioId: string }> {
  const formulario = await leerFormulario(client, token);
  const input = asObject(body);
  const { reportadoPor, reportadoPorCargo, compromisos } = leerReportes(input);

  // El formulario sólo acepta los compromisos de su alcance. Se recalcula el
  // listado con los mismos filtros y se valida cada id contra él.
  const permitidos = await listCommitments(client, {
    ...formulario.filtros,
    page: 1,
    pageSize: 100,
  });
  const idsPermitidos = new Set(permitidos.items.map((item) => item.id));

  let reportes = 0;
  for (const compromiso of compromisos) {
    if (!idsPermitidos.has(compromiso.compromisoId)) {
      throw new ApiError(
        422,
        "El compromiso no pertenece al alcance de este formulario.",
        "COMPROMISO_FUERA_DE_ALCANCE",
      );
    }

    const hitosDelCompromiso = await client.query<{ id: string }>(
      `select id from core.hitos_compromiso
        where compromiso_id = $1 and anulado_en is null`,
      [compromiso.compromisoId],
    );
    const idsHitos = new Set(hitosDelCompromiso.rows.map((row) => row.id));

    if (compromiso.nuevaActualizacion) {
      await client.query(
        `insert into core.compromiso_avance_reportes
           (formulario_id, compromiso_id, hito_id, estado_reportado,
            comentario, reportado_por, reportado_por_cargo)
         values ($1, $2, null, null, $3, $4, $5)`,
        [
          formulario.id,
          compromiso.compromisoId,
          compromiso.nuevaActualizacion,
          reportadoPor,
          reportadoPorCargo,
        ],
      );
      reportes += 1;
    }

    for (const hito of compromiso.hitos) {
      if (!idsHitos.has(hito.hitoId)) {
        throw new ApiError(
          422,
          "El hito no pertenece al compromiso indicado.",
          "HITO_FUERA_DE_COMPROMISO",
        );
      }
      await client.query(
        `insert into core.compromiso_avance_reportes
           (formulario_id, compromiso_id, hito_id, estado_reportado,
            comentario, reportado_por, reportado_por_cargo)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          formulario.id,
          compromiso.compromisoId,
          hito.hitoId,
          hito.estado,
          hito.comentario,
          reportadoPor,
          reportadoPorCargo,
        ],
      );
      reportes += 1;
    }
  }

  if (reportes === 0) {
    throw new ApiError(
      422,
      "No se recibió ningún avance para registrar.",
      "SIN_REPORTES",
    );
  }

  return { ok: true, reportes, formularioId: formulario.id };
}

export async function listReportesCompromiso(
  client: PoolClient,
  compromisoRef: string,
): Promise<ReporteAvance[]> {
  const existe = await client.query<{ id: string }>(
    `select id from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [compromisoRef],
  );
  const compromiso = existe.rows[0];
  if (!compromiso) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }

  const result = await client.query<{
    id: string;
    formulario_id: string;
    compromiso_id: string;
    hito_id: string | null;
    hito_codigo: string | null;
    hito_descripcion: string | null;
    estado_reportado: EstadoReporteHito | null;
    comentario: string | null;
    reportado_por: string | null;
    reportado_por_cargo: string | null;
    creado_en: Date | string | null;
  }>(
    `select r.id,
            r.formulario_id,
            r.compromiso_id,
            r.hito_id,
            h.codigo_hito as hito_codigo,
            h.descripcion_hito as hito_descripcion,
            r.estado_reportado,
            r.comentario,
            r.reportado_por,
            r.reportado_por_cargo,
            r.creado_en
       from core.compromiso_avance_reportes r
       left join core.hitos_compromiso h on h.id = r.hito_id
      where r.compromiso_id = $1
      order by r.creado_en desc`,
    [compromiso.id],
  );

  return result.rows.map((row) => ({
    id: row.id,
    formularioId: row.formulario_id,
    compromisoId: row.compromiso_id,
    hitoId: row.hito_id,
    hitoCodigo: row.hito_codigo,
    hitoDescripcion: row.hito_descripcion,
    estadoReportado: row.estado_reportado,
    comentario: row.comentario,
    reportadoPor: row.reportado_por,
    reportadoPorCargo: row.reportado_por_cargo,
    creadoEn: isoOrNull(row.creado_en),
  }));
}
