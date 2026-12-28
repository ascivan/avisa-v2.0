import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import {
  listCommitments,
  type CommitmentListQuery,
  type CommitmentListItem,
} from "./commitments";
import { normalizarClase, type ClaseCompromiso } from "./commitments-reglas";
import {
  normalizarModoFormulario,
  type ModoFormulario,
} from "./commitments-extensiones-reglas";
import { insertPercepcionPublica } from "./commitments-devoluciones";
import {
  construirAlcanceFormulario,
  submitPropuestasPublicas,
  type FormularioAlcance,
} from "./commitments-propuestas";
import { exigirFeatureFlag, getFeatureFlags } from "./feature-flags";
import { featureFlagActivo } from "./feature-flags-reglas";

export type FormularioCompromiso = {
  id: string;
  token: string;
  url: string;
  titulo: string;
  clase: ClaseCompromiso;
  tipo: "avance" | "multisectorial";
  mesaId: string | null;
  areaId: number | null;
  permitePropuestas: boolean;
  camposPermitidos: string[] | null;
  modo: ModoFormulario;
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
  descripcionInicial: string | null;
  descripcionActual: string | null;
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
    modo: ModoFormulario;
    creadoEn: string | null;
    expiraEn: string | null;
  };
  compromisos: FormularioPublicoCompromiso[];
  estadosHito: readonly EstadoReporteHito[];
  total: number;
};

export type FormularioPublicoCompromisoMultisectorial = {
  id: string;
  codigo: string;
  titulo: string | null;
  descripcionInicial: string | null;
  descripcionActual: string | null;
  estadoSeguimiento: string;
  fuenteActualizacion: string | null;
  climaSocial: string | null;
  madurezProbatoria: string | null;
  fechaUltimaActualizacion: string | null;
  version: number;
  ultimoCorte: { id: string; version: number; creadoEn: string | null } | null;
};

export type FormularioPublicoMultisectorial = {
  formulario: {
    id: string;
    titulo: string;
    clase: ClaseCompromiso;
    tipo: "multisectorial";
    modo: ModoFormulario;
    creadoEn: string | null;
    expiraEn: string | null;
    area: { id: number; siglas: string | null; nombre: string | null } | null;
    mesa: { id: string; codigo: string | null; titulo: string | null } | null;
    camposPermitidos: string[];
  };
  compromisos: FormularioPublicoCompromisoMultisectorial[];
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
  "mesaId",
  "area",
  "estado",
  "estadoSeguimiento",
  "climaSocial",
  "madurezProbatoria",
  "alertaActualizacion",
  "priorizado",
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
  "clase",
]);

const FILTROS_BOOLEANOS = new Set(["soloMesas", "soloCasos"]);

const CAMPOS_PROPUESTA_PERMITIDOS = new Set([
  "titulo",
  "descripcionInicial",
  "descripcionActual",
  "fuenteTipo",
  "fuenteActualizacion",
  "documentoFuenteId",
  "cadenciaMeses",
  "cadenciaDias",
  "madurezProbatoria",
  "climaSocial",
  "climaSocialNota",
  "estadoSeguimiento",
]);

const CAMPOS_PROPUESTA_DEFAULT = [
  "descripcionActual",
  "fuenteActualizacion",
  "climaSocial",
  "madurezProbatoria",
];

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
    descripcionInicial: item.descripcionInicial,
    descripcionActual: item.descripcionActual,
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

type FormularioLeido = {
  id: string;
  titulo: string;
  filtros: CommitmentListQuery;
  creado_en: Date | string | null;
  expira_en: Date | string | null;
  activo: boolean;
  clase: ClaseCompromiso;
  tipo: "avance" | "multisectorial";
  mesa_id: string | null;
  area_id: number | null;
  permite_propuestas: boolean;
  campos_permitidos: string[] | null;
  modo: ModoFormulario;
  usos: number;
  usos_maximos: number | null;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function camposPermitidosDe(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const campos = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => CAMPOS_PROPUESTA_PERMITIDOS.has(item));
  return campos.length > 0 ? Array.from(new Set(campos)) : null;
}

function aAlcance(formulario: FormularioLeido): FormularioAlcance {
  return {
    id: formulario.id,
    titulo: formulario.titulo,
    filtros: formulario.filtros,
    clase: formulario.clase,
    tipo: formulario.tipo,
    mesaId: formulario.mesa_id,
    areaId: formulario.area_id,
    permitePropuestas: formulario.permite_propuestas,
    camposPermitidos: formulario.campos_permitidos,
    usos: formulario.usos,
    usosMaximos: formulario.usos_maximos,
  };
}

async function modoFormularioEfectivo(
  client: PoolClient,
  modo: ModoFormulario,
): Promise<ModoFormulario> {
  if (modo !== "minimo") return modo;
  const { mapa } = await getFeatureFlags(client);
  return featureFlagActivo(mapa, "formulario_minimo") ? "minimo" : "completo";
}

async function leerFormulario(
  client: PoolClient,
  token: string,
): Promise<FormularioLeido> {
  const tokenHash = hashToken(token);
  const result = await client.query<{
    id: string;
    titulo: string;
    filtros: unknown;
    creado_en: Date | string | null;
    expira_en: Date | string | null;
    activo: boolean;
    clase: string | null;
    tipo: string | null;
    mesa_id: string | null;
    area_id: number | null;
    permite_propuestas: boolean | null;
    campos_permitidos: unknown;
    modo: string | null;
    usos: number | null;
    usos_maximos: number | null;
  }>(
    `select id, titulo, filtros, creado_en, expira_en, activo,
            clase, tipo, mesa_id, area_id, permite_propuestas,
            campos_permitidos, modo, usos, usos_maximos
       from core.compromiso_formularios
      where (token = $1 or token_hash = $2)
        and activo = true
        and (expira_en is null or expira_en > now())
        and (usos_maximos is null or coalesce(usos, 0) < usos_maximos)
      limit 1`,
    [token, tokenHash],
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
  const modoLeido = normalizarModoFormulario(row.modo) ?? "completo";
  const modo = await modoFormularioEfectivo(client, modoLeido);
  return {
    id: row.id,
    titulo: row.titulo,
    filtros: filtros as CommitmentListQuery,
    creado_en: row.creado_en,
    expira_en: row.expira_en,
    activo: row.activo,
    clase: normalizarClase(row.clase) ?? "compromiso",
    tipo: row.tipo === "multisectorial" ? "multisectorial" : "avance",
    mesa_id: row.mesa_id ?? null,
    area_id:
      row.area_id === null || row.area_id === undefined
        ? null
        : Number(row.area_id),
    permite_propuestas: Boolean(row.permite_propuestas),
    campos_permitidos: camposPermitidosDe(row.campos_permitidos),
    modo,
    usos: Number(row.usos ?? 0),
    usos_maximos:
      row.usos_maximos === null || row.usos_maximos === undefined
        ? null
        : Number(row.usos_maximos),
  };
}

function booleanoOpcional(value: unknown, key: string): boolean | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalizado = value.trim().toLowerCase();
    if (["1", "true", "si", "sí", "on"].includes(normalizado)) return true;
    if (["0", "false", "no", "off", ""].includes(normalizado)) return false;
  }
  throw new ApiError(422, `El campo ${key} debe ser booleano.`, "INVALID_INPUT");
}

function enteroOpcional(value: unknown, key: string): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  throw new ApiError(422, `El campo ${key} debe ser entero.`, "INVALID_INPUT");
}

function uuidOpcional(value: unknown, key: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !UUID.test(value.trim())) {
    throw new ApiError(422, `El campo ${key} debe ser un UUID.`, "INVALID_INPUT");
  }
  return value.trim();
}

export async function createFormulario(
  client: PoolClient,
  ctx: FormularioWriteContext,
  body: unknown,
): Promise<FormularioCompromiso> {
  await exigirFeatureFlag(client, "enlaces_externos");
  const input = asObject(body);
  const titulo =
    textoOpcional(input, "titulo") ?? "Formulario de avance de compromisos";
  const filtros = filtrosDe(input);
  const expiraEn = fechaOpcional(input.expiraEn);

  let clase: ClaseCompromiso = "compromiso";
  if (input.clase !== undefined && input.clase !== null && input.clase !== "") {
    const normalizada = normalizarClase(input.clase);
    if (!normalizada) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }
    clase = normalizada;
  }

  let tipo: "avance" | "multisectorial";
  if (input.tipo !== undefined && input.tipo !== null && input.tipo !== "") {
    const tipoRaw =
      typeof input.tipo === "string" ? input.tipo.trim().toLowerCase() : "";
    if (tipoRaw !== "avance" && tipoRaw !== "multisectorial") {
      throw new ApiError(422, "Tipo de formulario inválido.", "INVALID_INPUT");
    }
    tipo = tipoRaw;
  } else {
    tipo = clase === "multisectorial" ? "multisectorial" : "avance";
  }

  const mesaId = uuidOpcional(input.mesaId, "mesaId");
  if (mesaId) {
    const existe = await client.query<{ id: string }>(
      `select id from core.mesas_dialogo where id = $1::uuid limit 1`,
      [mesaId],
    );
    if (!existe.rows[0]) {
      throw new ApiError(422, "La mesa indicada no existe.", "INVALID_INPUT");
    }
  }

  const areaId = enteroOpcional(input.areaId, "areaId");
  if (areaId !== null) {
    const existe = await client.query<{ id: number }>(
      `select id from core.cat_unidades_organicas where id = $1 limit 1`,
      [areaId],
    );
    if (!existe.rows[0]) {
      throw new ApiError(422, "El área indicada no existe.", "INVALID_INPUT");
    }
  }

  const permitePropuestas =
    booleanoOpcional(input.permitePropuestas, "permitePropuestas") ??
    tipo === "multisectorial";

  let camposPermitidos: string[] | null = null;
  if (input.camposPermitidos !== undefined && input.camposPermitidos !== null) {
    if (!Array.isArray(input.camposPermitidos)) {
      throw new ApiError(422, "camposPermitidos inválido.", "INVALID_INPUT");
    }
    const campos: string[] = [];
    for (const item of input.camposPermitidos) {
      if (
        typeof item !== "string" ||
        !CAMPOS_PROPUESTA_PERMITIDOS.has(item.trim())
      ) {
        throw new ApiError(422, "Campo permitido inválido.", "INVALID_INPUT");
      }
      campos.push(item.trim());
    }
    camposPermitidos = Array.from(new Set(campos));
  } else if (tipo === "multisectorial" || permitePropuestas) {
    camposPermitidos = [...CAMPOS_PROPUESTA_DEFAULT];
  }

  const usosMaximos = enteroOpcional(input.usosMaximos, "usosMaximos");
  if (usosMaximos !== null && usosMaximos <= 0) {
    throw new ApiError(
      422,
      "usosMaximos debe ser mayor que cero.",
      "INVALID_INPUT",
    );
  }

  let modo: ModoFormulario = "completo";
  if (input.modo !== undefined && input.modo !== null && input.modo !== "") {
    const normalizado = normalizarModoFormulario(input.modo);
    if (!normalizado) {
      throw new ApiError(
        422,
        "El modo del formulario debe ser «completo» o «minimo».",
        "INVALID_INPUT",
      );
    }
    modo = normalizado;
  }
  if (modo === "minimo") {
    await exigirFeatureFlag(client, "formulario_minimo");
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);

  const result = await client.query(
    `insert into core.compromiso_formularios
       (token, token_hash, titulo, filtros, creado_por, expira_en,
        clase, tipo, mesa_id, area_id, permite_propuestas,
        campos_permitidos, usos_maximos, modo)
     values (null, $1, $2, $3::jsonb, $4::uuid,
             coalesce($5::timestamptz, now() + interval '30 days'),
             $6, $7, $8::uuid, $9, $10, $11::jsonb, $12, $13)
     returning id, titulo, filtros, creado_en, expira_en, activo,
               clase, tipo, mesa_id, area_id, permite_propuestas,
               campos_permitidos, modo`,
    [
      tokenHash,
      titulo,
      JSON.stringify(filtros),
      UUID.test(ctx.usuarioId) ? ctx.usuarioId : null,
      expiraEn,
      clase,
      tipo,
      mesaId,
      areaId,
      permitePropuestas,
      camposPermitidos ? JSON.stringify(camposPermitidos) : null,
      usosMaximos,
      modo,
    ],
  );
  const row = result.rows[0];
  return {
    id: row.id,
    token,
    url: `/formulario-compromisos/${token}`,
    titulo: row.titulo,
    clase: normalizarClase(row.clase) ?? clase,
    tipo: row.tipo === "multisectorial" ? "multisectorial" : "avance",
    mesaId: row.mesa_id ?? null,
    areaId:
      row.area_id === null || row.area_id === undefined
        ? null
        : Number(row.area_id),
    permitePropuestas: Boolean(row.permite_propuestas),
    camposPermitidos: camposPermitidosDe(row.campos_permitidos),
    modo: normalizarModoFormulario(row.modo) ?? modo,
    filtros: row.filtros ?? {},
    creadoEn: isoOrNull(row.creado_en),
    expiraEn: isoOrNull(row.expira_en),
    activo: row.activo,
  };
}

export async function actualizarActivoFormulario(
  client: PoolClient,
  id: string,
  activo: boolean,
): Promise<{ id: string; activo: boolean }> {
  if (!UUID.test(id)) {
    throw new ApiError(400, "Identificador de enlace inválido.", "INVALID_INPUT");
  }
  const result = await client.query<{ id: string; activo: boolean }>(
    `update core.compromiso_formularios
        set activo = $2
      where id = $1::uuid
      returning id, activo`,
    [id, activo],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "El enlace no existe.", "NOT_FOUND");
  }
  return { id: row.id, activo: row.activo };
}

async function cargarAreaMesa(
  client: PoolClient,
  formulario: FormularioLeido,
): Promise<{
  area: { id: number; siglas: string | null; nombre: string | null } | null;
  mesa: { id: string; codigo: string | null; titulo: string | null } | null;
}> {
  let area: {
    id: number;
    siglas: string | null;
    nombre: string | null;
  } | null = null;
  if (formulario.area_id !== null) {
    const result = await client.query<{
      id: number;
      siglas: string | null;
      nombre: string | null;
    }>(
      `select id, siglas, nombre from core.cat_unidades_organicas where id = $1`,
      [formulario.area_id],
    );
    const row = result.rows[0];
    if (row) {
      area = {
        id: Number(row.id),
        siglas: row.siglas ?? null,
        nombre: row.nombre ?? null,
      };
    }
  }
  let mesa: { id: string; codigo: string | null; titulo: string | null } | null =
    null;
  if (formulario.mesa_id) {
    const result = await client.query<{
      id: string;
      codigo: string | null;
      titulo: string | null;
    }>(
      `select id, codigo, titulo from core.mesas_dialogo where id = $1::uuid`,
      [formulario.mesa_id],
    );
    const row = result.rows[0];
    if (row) {
      mesa = {
        id: row.id,
        codigo: row.codigo ?? null,
        titulo: row.titulo ?? null,
      };
    }
  }
  return { area, mesa };
}

async function cargarUltimosCortes(
  client: PoolClient,
  ids: string[],
): Promise<
  Map<string, { id: string; version: number; creadoEn: string | null }>
> {
  const mapa = new Map<
    string,
    { id: string; version: number; creadoEn: string | null }
  >();
  if (ids.length === 0) return mapa;
  const result = await client.query(
    `select distinct on (compromiso_id)
            compromiso_id, id, version, creado_en
       from core.compromiso_actualizaciones
      where compromiso_id = any($1::uuid[])
      order by compromiso_id, version desc`,
    [ids],
  );
  for (const row of result.rows) {
    mapa.set(row.compromiso_id, {
      id: row.id,
      version: Number(row.version),
      creadoEn: isoOrNull(row.creado_en),
    });
  }
  return mapa;
}

export async function getFormularioPublico(
  client: PoolClient,
  token: string,
): Promise<FormularioPublico | FormularioPublicoMultisectorial> {
  const formulario = await leerFormulario(client, token);
  const alcance = await construirAlcanceFormulario(client, aAlcance(formulario));
  const listado = await listCommitments(client, {
    ...alcance,
    page: 1,
    pageSize: 100,
  });

  if (formulario.tipo === "multisectorial" || formulario.permite_propuestas) {
    const { area, mesa } = await cargarAreaMesa(client, formulario);
    const cortes = await cargarUltimosCortes(
      client,
      listado.items.map((item) => item.id),
    );
    return {
      formulario: {
        id: formulario.id,
        titulo: formulario.titulo,
        clase: formulario.clase,
        tipo: "multisectorial",
        modo: formulario.modo,
        creadoEn: isoOrNull(formulario.creado_en),
        expiraEn: isoOrNull(formulario.expira_en),
        area,
        mesa,
        camposPermitidos:
          formulario.campos_permitidos &&
          formulario.campos_permitidos.length > 0
            ? formulario.campos_permitidos
            : [...CAMPOS_PROPUESTA_DEFAULT],
      },
      compromisos: listado.items.map((item) => ({
        id: item.id,
        codigo: item.codigo,
        titulo: item.titulo,
        descripcionInicial: item.descripcionInicial,
        descripcionActual: item.descripcionActual,
        estadoSeguimiento: item.estadoSeguimiento,
        fuenteActualizacion: item.fuenteActualizacion,
        climaSocial: item.climaSocial,
        madurezProbatoria: item.madurezProbatoria,
        fechaUltimaActualizacion: item.fechaUltimaActualizacion,
        version: item.version,
        ultimoCorte: cortes.get(item.id) ?? null,
      })),
      total: listado.total,
    };
  }

  return {
    formulario: {
      id: formulario.id,
      titulo: formulario.titulo,
      modo: formulario.modo,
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
): Promise<
  | { ok: true; reportes: number; formularioId: string }
  | Awaited<ReturnType<typeof submitPropuestasPublicas>>
> {
  const formulario = await leerFormulario(client, token);

  if (formulario.tipo === "multisectorial" || formulario.permite_propuestas) {
    return submitPropuestasPublicas(client, aAlcance(formulario), body);
  }

  const input = asObject(body);
  const { reportadoPor, reportadoPorCargo, compromisos } = leerReportes(input);

  // El formulario sólo acepta los compromisos de su alcance. Se recalcula el
  // listado con los mismos filtros y se valida cada id contra él.
  const alcance = await construirAlcanceFormulario(client, aAlcance(formulario));
  const permitidos = await listCommitments(client, {
    ...alcance,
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

  await client.query(
    `update core.compromiso_formularios
        set usos = usos + 1
      where id = $1::uuid`,
    [formulario.id],
  );

  return { ok: true, reportes, formularioId: formulario.id };
}

export async function submitPercepcionPublica(
  client: PoolClient,
  token: string,
  body: unknown,
): Promise<{
  ok: true;
  percepcion: Awaited<ReturnType<typeof insertPercepcionPublica>>;
}> {
  const formulario = await leerFormulario(client, token);
  const input = asObject(body);
  const compromisoId = textoOpcional(input, "compromisoId");
  if (!compromisoId || !UUID.test(compromisoId)) {
    throw new ApiError(422, "Compromiso inválido.", "INVALID_INPUT");
  }
  const alcance = await construirAlcanceFormulario(client, aAlcance(formulario));
  const permitidos = await listCommitments(client, {
    ...alcance,
    page: 1,
    pageSize: 100,
  });
  const idsPermitidos = new Set(permitidos.items.map((item) => item.id));
  if (!idsPermitidos.has(compromisoId)) {
    throw new ApiError(
      422,
      "El compromiso no pertenece al alcance de este formulario.",
      "COMPROMISO_FUERA_DE_ALCANCE",
    );
  }
  const percepcion = await insertPercepcionPublica(client, compromisoId, input);
  return { ok: true, percepcion };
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
