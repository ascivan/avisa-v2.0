/**
 * Cliente de WAHA (WhatsApp HTTP API) para la extracción de mensajes.
 *
 * Módulo puro respecto a Next/BD: recibe la configuración resuelta y un
 * `fetch` inyectable (por defecto `globalThis.fetch`) para poder probarse sin
 * red real. Los errores se modelan con `WahaError`; las rutas los traducen a
 * `ApiError`.
 */

import { normalizarBaseUrl, validarBaseUrl } from "./config.ts";
import { normalizarTermino } from "./keywords.ts";

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type WahaConfig = {
  baseUrl: string;
  session: string;
  apiKey: string;
};

export type GrupoWaha = {
  id: string;
  nombre: string;
  participantes: number | null;
};

export type MensajeWaha = {
  id: string;
  fecha: string;
  autor: string;
  autorId: string;
  texto: string;
  tieneMedia: boolean;
  tipo: string;
};

export type MensajesWahaResultado = {
  grupo: { id: string; nombre: string | null };
  mensajes: MensajeWaha[];
  total: number;
  truncado: boolean;
};

export type FiltrosMensajesWaha = {
  grupoId: string;
  desde?: string;
  hasta?: string;
  q?: string;
  limite?: number;
  orden?: "asc" | "desc";
  grupoNombre?: string;
};

export class WahaError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;

  constructor(
    status: number,
    message: string,
    code: string,
    retryAfter?: number,
  ) {
    super(message);
    this.name = "WahaError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const TIMEOUT_GRUPOS_MS = 15_000;
const TIMEOUT_MENSAJES_MS = 20_000;
const LIMITE_DEFECTO = 200;
const LIMITE_MAX = 500;

export function normalizarJid(grupoId: string): string {
  const limpio = grupoId.trim();
  return limpio.endsWith("@g.us") ? limpio : `${limpio}@g.us`;
}

export function validarGrupoId(grupoId: string): boolean {
  const limpio = grupoId.trim();
  return (
    limpio.length > 0 &&
    limpio.length <= 128 &&
    /^[0-9A-Za-z._-]+(@g\.us)?$/.test(limpio)
  );
}

export function construirUrlWaha(
  baseUrl: string,
  session: string,
  ruta: string,
): string {
  const base = normalizarBaseUrl(baseUrl);
  if (!validarBaseUrl(base)) {
    throw new WahaError(
      502,
      "La URL de WAHA configurada no es válida.",
      "WAHA_ERROR",
    );
  }
  return `${base}/${encodeURIComponent(session)}${ruta}`;
}

export function normalizarGrupo(raw: unknown): GrupoWaha | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const registro = raw as Record<string, unknown>;
  const idCrudo = typeof registro.id === "string" ? registro.id.trim() : "";
  if (!idCrudo) return null;

  const nombre =
    (typeof registro.name === "string" && registro.name.trim()) ||
    (typeof registro.subject === "string" && registro.subject.trim()) ||
    "Grupo sin nombre";

  const participantes = Array.isArray(registro.participants)
    ? registro.participants.length
    : null;

  return {
    id: normalizarJid(idCrudo),
    nombre,
    participantes,
  };
}

export function normalizarGrupos(raw: unknown): GrupoWaha[] {
  if (!Array.isArray(raw)) {
    throw new WahaError(
      502,
      "WAHA devolvió una respuesta inválida al listar grupos.",
      "WAHA_ERROR",
    );
  }
  const grupos: GrupoWaha[] = [];
  for (const item of raw) {
    const grupo = normalizarGrupo(item);
    if (grupo) grupos.push(grupo);
  }
  return grupos;
}

export function normalizarMensaje(raw: unknown): MensajeWaha | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const registro = raw as Record<string, unknown>;

  const id = typeof registro.id === "string" ? registro.id.trim() : "";
  if (!id) return null;

  const timestamp = Number(registro.timestamp);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  const fecha = new Date(timestamp * 1000);
  if (Number.isNaN(fecha.getTime())) return null;

  const data =
    registro._data && typeof registro._data === "object"
      ? (registro._data as Record<string, unknown>)
      : null;
  const notifyName =
    data && typeof data.notifyName === "string" ? data.notifyName.trim() : "";
  const participant =
    typeof registro.participant === "string" ? registro.participant.trim() : "";
  const from = typeof registro.from === "string" ? registro.from.trim() : "";

  const autor = notifyName || participant || from;
  const autorId = participant || from;
  const body = typeof registro.body === "string" ? registro.body : "";
  const hasMedia = Boolean(registro.hasMedia);
  const tipo =
    typeof registro.type === "string" && registro.type.trim()
      ? registro.type.trim()
      : "chat";
  const texto = body.trim() ? body : hasMedia ? `[media: ${tipo}]` : "";

  return {
    id,
    fecha: fecha.toISOString(),
    autor,
    autorId,
    texto,
    tieneMedia: hasMedia,
    tipo,
  };
}

export function normalizarMensajes(raw: unknown): MensajeWaha[] {
  if (!Array.isArray(raw)) {
    throw new WahaError(
      502,
      "WAHA devolvió una respuesta inválida al listar mensajes.",
      "WAHA_ERROR",
    );
  }
  const mensajes: MensajeWaha[] = [];
  for (const item of raw) {
    const mensaje = normalizarMensaje(item);
    if (mensaje) mensajes.push(mensaje);
  }
  return mensajes;
}

/** Fecha local `YYYY-MM-DD` en America/Lima para un ISO/Date. */
export function fechaEnLima(fecha: string | Date): string {
  const valor = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(valor.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(valor);
}

export function esFechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

export function normalizarLimite(limite: number | undefined): number {
  if (limite === undefined) return LIMITE_DEFECTO;
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAX) {
    throw new WahaError(
      400,
      `El límite debe ser un entero entre 1 y ${LIMITE_MAX}.`,
      "PARAMETRO_INVALIDO",
    );
  }
  return limite;
}

export function filtrarMensajesWaha(
  mensajes: readonly MensajeWaha[],
  filtros: Pick<FiltrosMensajesWaha, "desde" | "hasta" | "q" | "orden">,
): MensajeWaha[] {
  const qNormalizado = filtros.q ? normalizarTermino(filtros.q) : "";
  const filtrados = mensajes.filter((mensaje) => {
    if (filtros.desde || filtros.hasta) {
      const dia = fechaEnLima(mensaje.fecha);
      if (filtros.desde && dia < filtros.desde) return false;
      if (filtros.hasta && dia > filtros.hasta) return false;
    }
    if (qNormalizado) {
      const texto = normalizarTermino(mensaje.texto);
      if (!texto.includes(qNormalizado)) return false;
    }
    return true;
  });

  const orden = filtros.orden ?? "desc";
  return filtrados.sort((a, b) => {
    if (a.fecha === b.fecha) return 0;
    const comparacion = a.fecha < b.fecha ? -1 : 1;
    return orden === "asc" ? comparacion : -comparacion;
  });
}

function esTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function leerRetryAfter(headers?: Headers): number | undefined {
  const valor = headers?.get("retry-after");
  if (!valor) return undefined;
  const segundos = Number(valor);
  if (Number.isFinite(segundos) && segundos >= 0) return segundos;
  const fecha = Date.parse(valor);
  if (Number.isFinite(fecha)) {
    return Math.max(0, Math.ceil((fecha - Date.now()) / 1000));
  }
  return undefined;
}

export function mapearErrorWaha(
  status: number,
  headers?: Headers,
  contexto: "grupos" | "mensajes" = "grupos",
): WahaError {
  if (status === 401 || status === 403) {
    return new WahaError(
      502,
      "La API key de WAHA fue rechazada.",
      "WAHA_AUTH",
    );
  }
  if (status === 404) {
    if (contexto === "mensajes") {
      return new WahaError(
        404,
        "El grupo no existe en WAHA.",
        "GRUPO_NO_ENCONTRADO",
      );
    }
    return new WahaError(
      502,
      "WAHA no encontró el recurso solicitado.",
      "WAHA_ERROR",
    );
  }
  if (status === 429) {
    return new WahaError(
      429,
      "WAHA limitó las solicitudes.",
      "WAHA_RATE_LIMIT",
      leerRetryAfter(headers),
    );
  }
  if (status >= 500) {
    return new WahaError(502, "WAHA no está disponible.", "WAHA_ERROR");
  }
  return new WahaError(502, "WAHA devolvió un error.", "WAHA_ERROR");
}

async function pedirWaha(
  url: string,
  init: RequestInit,
  fetchImpl: FetchLike,
): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch (error) {
    if (esTimeout(error)) {
      throw new WahaError(
        504,
        "WAHA no respondió a tiempo.",
        "WAHA_TIMEOUT",
      );
    }
    throw new WahaError(
      502,
      "No se pudo conectar con WAHA.",
      "WAHA_ERROR",
    );
  }
}

async function leerJsonWaha(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new WahaError(
      502,
      "WAHA devolvió una respuesta inválida.",
      "WAHA_ERROR",
    );
  }
}

export async function listarGrupos(
  config: WahaConfig,
  fetchImpl: FetchLike = globalThis.fetch,
): Promise<GrupoWaha[]> {
  const url = construirUrlWaha(config.baseUrl, config.session, "/groups");
  const response = await pedirWaha(
    url,
    {
      method: "GET",
      headers: {
        "X-Api-Key": config.apiKey,
        Accept: "application/json",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_GRUPOS_MS),
    },
    fetchImpl,
  );

  if (!response.ok) {
    throw mapearErrorWaha(response.status, response.headers, "grupos");
  }
  return normalizarGrupos(await leerJsonWaha(response));
}

export async function listarMensajes(
  config: WahaConfig,
  filtros: FiltrosMensajesWaha,
  fetchImpl: FetchLike = globalThis.fetch,
): Promise<MensajesWahaResultado> {
  if (!validarGrupoId(filtros.grupoId)) {
    throw new WahaError(
      400,
      "El grupo indicado no es válido.",
      "PARAMETRO_INVALIDO",
    );
  }
  const jid = normalizarJid(filtros.grupoId);
  const limite = normalizarLimite(filtros.limite);
  const orden = filtros.orden ?? "desc";
  if (orden !== "asc" && orden !== "desc") {
    throw new WahaError(
      400,
      "El orden debe ser «asc» o «desc».",
      "PARAMETRO_INVALIDO",
    );
  }

  const url = construirUrlWaha(
    config.baseUrl,
    config.session,
    `/chats/${encodeURIComponent(jid)}/messages?limit=${limite}&downloadMedia=false`,
  );
  const response = await pedirWaha(
    url,
    {
      method: "GET",
      headers: {
        "X-Api-Key": config.apiKey,
        Accept: "application/json",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MENSAJES_MS),
    },
    fetchImpl,
  );

  if (!response.ok) {
    throw mapearErrorWaha(response.status, response.headers, "mensajes");
  }

  const data = await leerJsonWaha(response);
  if (!Array.isArray(data)) {
    throw new WahaError(
      502,
      "WAHA devolvió una respuesta inválida al listar mensajes.",
      "WAHA_ERROR",
    );
  }
  const truncado = data.length === limite;
  const mensajes = filtrarMensajesWaha(normalizarMensajes(data), {
    desde: filtros.desde,
    hasta: filtros.hasta,
    q: filtros.q,
    orden,
  });

  return {
    grupo: { id: jid, nombre: filtros.grupoNombre ?? null },
    mensajes,
    total: mensajes.length,
    truncado,
  };
}
