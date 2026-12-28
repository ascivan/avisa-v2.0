/**
 * Cliente de Gmail API (OAuth2 con refresh token) para la extracción de
 * correos.
 *
 * Módulo puro respecto a Next/BD: recibe la configuración resuelta y un
 * `fetch` inyectable (por defecto `globalThis.fetch`). Los errores se modelan
 * con `GmailError`; las rutas los traducen a `ApiError`.
 */

import { createHash } from "node:crypto";

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type GmailConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  userId: string;
};

export type OpcionesGmail = {
  fetchImpl?: FetchLike;
  dormir?: (ms: number) => Promise<void>;
  ahora?: () => number;
};

export type EtiquetaGmail = {
  id: string;
  nombre: string;
  tipo: "system" | "user";
  total: number | null;
  noLeidos: number | null;
};

export type AdjuntoGmail = {
  nombre: string;
  mime: string;
  tamano: number | null;
};

export type MensajeGmail = {
  id: string;
  fecha: string;
  autor: string;
  destinatarios: string;
  asunto: string;
  texto: string;
  tieneAdjuntos: boolean;
  adjuntos: AdjuntoGmail[];
  etiquetas: string[];
};

export type FiltrosMensajesGmail = {
  etiquetaId?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  limite?: number;
  etiquetaNombre?: string;
};

export type MensajesGmailResultado = {
  etiqueta: { id: string; nombre: string };
  mensajes: MensajeGmail[];
  total: number;
  truncado: boolean;
  omitidos?: number;
};

export class GmailError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "GmailError";
    this.status = status;
    this.code = code;
  }
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users";
const TIMEOUT_TOKEN_MS = 10_000;
const TIMEOUT_LIST_MS = 15_000;
const TIMEOUT_GET_MS = 10_000;
const LIMITE_DEFECTO = 50;
const LIMITE_MAX = 100;
const MAX_TEXTO = 20_000;
const MAX_ADJUNTOS = 50;
const CONCURRENCIA_GET = 5;
const REINTENTOS_MAX = 2;
const BACKOFF_MS = [250, 750] as const;

type TokenCache = { accessToken: string; expiraEn: number };
const cacheTokens = new Map<string, TokenCache>();

export function limpiarCacheTokens(): void {
  cacheTokens.clear();
}

function claveCache(config: GmailConfig): string {
  return createHash("sha256")
    .update(`${config.clientId}:${config.refreshToken}`)
    .digest("hex");
}

function esTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function dormirPorDefecto(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Acepta `gmail.readonly` o `gmail.modify` (URL completa o sufijo). */
export function validarScope(scope: string): boolean {
  const tokens = scope.split(/\s+/).filter(Boolean);
  return tokens.some(
    (token) =>
      token === "https://www.googleapis.com/auth/gmail.readonly" ||
      token === "https://www.googleapis.com/auth/gmail.modify" ||
      token === "gmail.readonly" ||
      token === "gmail.modify" ||
      token.endsWith("/gmail.readonly") ||
      token.endsWith("/gmail.modify"),
  );
}

export function sumarDia(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const valor = new Date(Date.UTC(anio, mes - 1, dia));
  valor.setUTCDate(valor.getUTCDate() + 1);
  const y = valor.getUTCFullYear();
  const m = String(valor.getUTCMonth() + 1).padStart(2, "0");
  const d = String(valor.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function sanearBusqueda(q: string): string {
  return q
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/**
 * Construye la query `q` de Gmail: `after:`/`before:` con `hasta` inclusivo
 * (se suma 1 día) y la búsqueda del usuario saneada.
 */
export function construirQueryGmail(
  filtros: Pick<FiltrosMensajesGmail, "desde" | "hasta" | "q">,
): string {
  const partes: string[] = [];
  if (filtros.desde) {
    partes.push(`after:${filtros.desde.replace(/-/g, "/")}`);
  }
  if (filtros.hasta) {
    partes.push(`before:${sumarDia(filtros.hasta).replace(/-/g, "/")}`);
  }
  if (filtros.q) {
    const limpio = sanearBusqueda(filtros.q);
    if (limpio) partes.push(limpio);
  }
  return partes.join(" ");
}

export function decodificarBase64Url(data: string): string {
  if (!data) return "";
  try {
    return Buffer.from(data, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

export function htmlATexto(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type GmailPart = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: GmailPart[];
  headers?: { name?: string; value?: string }[];
};

export function extraerTextoYAdjuntos(payload: unknown): {
  texto: string;
  adjuntos: AdjuntoGmail[];
} {
  const textosPlanos: string[] = [];
  const textosHtml: string[] = [];
  const adjuntos: AdjuntoGmail[] = [];

  const recorrer = (parte: GmailPart | undefined): void => {
    if (!parte || typeof parte !== "object") return;
    const mime =
      typeof parte.mimeType === "string" ? parte.mimeType.toLowerCase() : "";
    const nombre =
      typeof parte.filename === "string" ? parte.filename.trim() : "";
    const body = parte.body;
    const esAdjunto = Boolean(nombre) || Boolean(body?.attachmentId);

    if (esAdjunto) {
      if (adjuntos.length < MAX_ADJUNTOS) {
        adjuntos.push({
          nombre: nombre || "adjunto",
          mime: mime || "application/octet-stream",
          tamano: typeof body?.size === "number" ? body.size : null,
        });
      }
      return;
    }

    if (mime === "text/plain" && typeof body?.data === "string") {
      textosPlanos.push(decodificarBase64Url(body.data));
    } else if (mime === "text/html" && typeof body?.data === "string") {
      textosHtml.push(decodificarBase64Url(body.data));
    }

    if (Array.isArray(parte.parts)) {
      for (const hija of parte.parts) recorrer(hija);
    }
  };

  recorrer(payload as GmailPart | undefined);

  const textoPlano = textosPlanos.join("\n").trim();
  const textoHtml = textosHtml.join("\n").trim();
  const texto = textoPlano || (textoHtml ? htmlATexto(textoHtml) : "");
  return { texto: texto.slice(0, MAX_TEXTO), adjuntos };
}

function leerHeader(
  headers: readonly { name?: string; value?: string }[],
  nombre: string,
): string {
  const buscado = nombre.toLowerCase();
  const encontrado = headers.find(
    (header) =>
      typeof header?.name === "string" &&
      header.name.toLowerCase() === buscado,
  );
  return typeof encontrado?.value === "string" ? encontrado.value : "";
}

export function parsearMensajeGmail(raw: unknown): MensajeGmail {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new GmailError(
      502,
      "Gmail devolvió un mensaje inválido.",
      "GMAIL_ERROR",
    );
  }
  const registro = raw as Record<string, unknown>;
  const id = typeof registro.id === "string" ? registro.id : "";
  const internalDate = Number(registro.internalDate);
  const fechaCruda =
    Number.isFinite(internalDate) && internalDate > 0
      ? new Date(internalDate)
      : null;
  const fecha =
    fechaCruda && !Number.isNaN(fechaCruda.getTime())
      ? fechaCruda.toISOString()
      : new Date(0).toISOString();

  const payload =
    registro.payload && typeof registro.payload === "object"
      ? (registro.payload as GmailPart)
      : undefined;
  const headers = Array.isArray(payload?.headers) ? payload.headers : [];
  const { texto, adjuntos } = extraerTextoYAdjuntos(payload);
  const etiquetas = Array.isArray(registro.labelIds)
    ? registro.labelIds.filter((valor): valor is string => typeof valor === "string")
    : [];

  return {
    id,
    fecha,
    autor: leerHeader(headers, "From"),
    destinatarios: leerHeader(headers, "To"),
    asunto: leerHeader(headers, "Subject"),
    texto,
    tieneAdjuntos: adjuntos.length > 0,
    adjuntos,
    etiquetas,
  };
}

export function construirUrlGmail(userId: string, ruta: string): string {
  return `${GMAIL_API_BASE}/${encodeURIComponent(userId)}${ruta}`;
}

export function validarEtiquetaId(valor: string): boolean {
  const limpio = valor.trim();
  if (limpio === "TODOS") return true;
  return /^[A-Za-z0-9_-]{1,128}$/.test(limpio);
}

export function normalizarLimiteGmail(limite: number | undefined): number {
  if (limite === undefined) return LIMITE_DEFECTO;
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAX) {
    throw new GmailError(
      400,
      `El límite debe ser un entero entre 1 y ${LIMITE_MAX}.`,
      "PARAMETRO_INVALIDO",
    );
  }
  return limite;
}

async function ejecutarFetch(
  url: string,
  init: RequestInit,
  fetchImpl: FetchLike,
): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch (error) {
    if (esTimeout(error)) {
      throw new GmailError(504, "Gmail no respondió a tiempo.", "GMAIL_TIMEOUT");
    }
    throw new GmailError(502, "No se pudo conectar con Gmail.", "GMAIL_ERROR");
  }
}

export async function obtenerAccessToken(
  config: GmailConfig,
  opciones: OpcionesGmail = {},
): Promise<string> {
  const fetchImpl = opciones.fetchImpl ?? globalThis.fetch;
  const ahora = opciones.ahora ?? Date.now;
  const clave = claveCache(config);
  const cacheado = cacheTokens.get(clave);
  if (cacheado && cacheado.expiraEn - 60_000 > ahora()) {
    return cacheado.accessToken;
  }

  const cuerpo = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: config.refreshToken,
    grant_type: "refresh_token",
  }).toString();

  const response = await ejecutarFetch(
    TOKEN_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: cuerpo,
      signal: AbortSignal.timeout(TIMEOUT_TOKEN_MS),
    },
    fetchImpl,
  );

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const error = typeof data.error === "string" ? data.error : "";
    if (error === "invalid_grant" || error === "invalid_client") {
      throw new GmailError(
        502,
        "El refresh token de Google es inválido o fue revocado.",
        "GMAIL_AUTH",
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new GmailError(
        502,
        "La autenticación con Google fue rechazada.",
        "GMAIL_AUTH",
      );
    }
    if (response.status === 429) {
      throw new GmailError(
        429,
        "Google limitó las solicitudes.",
        "GMAIL_RATE_LIMIT",
      );
    }
    throw new GmailError(
      502,
      "No se pudo obtener el token de acceso de Google.",
      "GMAIL_ERROR",
    );
  }

  const data = (await response.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const accessToken =
    data && typeof data.access_token === "string" ? data.access_token : "";
  if (!accessToken) {
    throw new GmailError(
      502,
      "Google devolvió una respuesta de token inválida.",
      "GMAIL_ERROR",
    );
  }
  const scope = data && typeof data.scope === "string" ? data.scope : "";
  if (!validarScope(scope)) {
    throw new GmailError(
      502,
      "El token de Google no tiene permisos suficientes para Gmail.",
      "GMAIL_SCOPE",
    );
  }
  const expiresIn =
    data && typeof data.expires_in === "number" && data.expires_in > 0
      ? data.expires_in
      : 3600;
  cacheTokens.set(clave, {
    accessToken,
    expiraEn: ahora() + expiresIn * 1000,
  });
  return accessToken;
}

type ErrorGmailBody = {
  error?: {
    message?: string;
    status?: string;
    errors?: { reason?: string }[];
  };
};

async function leerErrorGmail(
  response: Response,
): Promise<{ message: string; razones: string[] }> {
  const data = (await response
    .clone()
    .json()
    .catch(() => null)) as ErrorGmailBody | null;
  const message =
    typeof data?.error?.message === "string" ? data.error.message : "";
  const razones = Array.isArray(data?.error?.errors)
    ? data.error.errors
        .map((item) => (typeof item?.reason === "string" ? item.reason : ""))
        .filter(Boolean)
    : [];
  return { message, razones };
}

async function esRateLimitGmail(response: Response): Promise<boolean> {
  if (response.status === 429) return true;
  if (response.status !== 403) return false;
  const { razones } = await leerErrorGmail(response);
  return (
    razones.includes("rateLimitExceeded") ||
    razones.includes("userRateLimitExceeded")
  );
}

async function clasificarErrorGmail(response: Response): Promise<GmailError> {
  if (response.status === 401) {
    return new GmailError(
      502,
      "La autenticación con Gmail falló.",
      "GMAIL_AUTH",
    );
  }
  if (response.status === 429) {
    return new GmailError(
      429,
      "Gmail limitó las solicitudes.",
      "GMAIL_RATE_LIMIT",
    );
  }
  if (response.status === 403) {
    const { message, razones } = await leerErrorGmail(response);
    if (
      razones.includes("insufficientPermissions") ||
      /insufficient.*scope/i.test(message)
    ) {
      return new GmailError(
        502,
        "El token de Google no tiene permisos suficientes para Gmail.",
        "GMAIL_SCOPE",
      );
    }
    if (
      razones.includes("rateLimitExceeded") ||
      razones.includes("userRateLimitExceeded")
    ) {
      return new GmailError(
        429,
        "Gmail limitó las solicitudes.",
        "GMAIL_RATE_LIMIT",
      );
    }
    return new GmailError(
      502,
      "Gmail rechazó la solicitud.",
      "GMAIL_ERROR",
    );
  }
  if (response.status === 404) {
    return new GmailError(404, "El recurso no existe en Gmail.", "GMAIL_ERROR");
  }
  if (response.status >= 500) {
    return new GmailError(502, "Gmail no está disponible.", "GMAIL_ERROR");
  }
  return new GmailError(502, "Gmail devolvió un error.", "GMAIL_ERROR");
}

function leerRetryAfterMs(headers: Headers): number | undefined {
  const valor = headers.get("retry-after");
  if (!valor) return undefined;
  const segundos = Number(valor);
  if (Number.isFinite(segundos) && segundos >= 0) return segundos * 1000;
  const fecha = Date.parse(valor);
  if (Number.isFinite(fecha)) return Math.max(0, fecha - Date.now());
  return undefined;
}

async function pedirGmail(
  config: GmailConfig,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  opciones: OpcionesGmail,
): Promise<Response> {
  const fetchImpl = opciones.fetchImpl ?? globalThis.fetch;
  let token = await obtenerAccessToken(config, opciones);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/json");

  let response = await ejecutarFetch(
    url,
    { ...init, headers, signal: AbortSignal.timeout(timeoutMs) },
    fetchImpl,
  );

  if (response.status === 401) {
    cacheTokens.delete(claveCache(config));
    token = await obtenerAccessToken(config, opciones);
    headers.set("Authorization", `Bearer ${token}`);
    response = await ejecutarFetch(
      url,
      { ...init, headers, signal: AbortSignal.timeout(timeoutMs) },
      fetchImpl,
    );
    if (response.status === 401) {
      throw new GmailError(
        502,
        "La autenticación con Gmail falló.",
        "GMAIL_AUTH",
      );
    }
  }
  return response;
}

async function pedirGmailConReintentos(
  config: GmailConfig,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  opciones: OpcionesGmail,
): Promise<Response> {
  const dormir = opciones.dormir ?? dormirPorDefecto;
  let intento = 0;

  while (true) {
    const response = await pedirGmail(
      config,
      url,
      init,
      timeoutMs,
      opciones,
    );
    if (response.ok || response.status === 404) return response;

    const rateLimit = await esRateLimitGmail(response);
    const es5xx = response.status >= 500;
    if ((rateLimit || es5xx) && intento < REINTENTOS_MAX) {
      const retryAfter = leerRetryAfterMs(response.headers);
      const espera = retryAfter ?? BACKOFF_MS[intento] ?? 750;
      await dormir(espera);
      intento += 1;
      continue;
    }
    throw await clasificarErrorGmail(response);
  }
}

export async function listarEtiquetas(
  config: GmailConfig,
  opciones: OpcionesGmail = {},
): Promise<EtiquetaGmail[]> {
  const url = construirUrlGmail(config.userId, "/labels");
  const response = await pedirGmailConReintentos(
    config,
    url,
    { method: "GET" },
    TIMEOUT_LIST_MS,
    opciones,
  );
  if (!response.ok) throw await clasificarErrorGmail(response);

  const data = (await response.json().catch(() => null)) as {
    labels?: unknown[];
  } | null;
  if (!data || typeof data !== "object") {
    throw new GmailError(
      502,
      "Gmail devolvió una respuesta inválida.",
      "GMAIL_ERROR",
    );
  }
  const labels = Array.isArray(data.labels) ? data.labels : [];
  const etiquetas: EtiquetaGmail[] = [];
  for (const item of labels) {
    if (!item || typeof item !== "object") continue;
    const registro = item as Record<string, unknown>;
    const id = typeof registro.id === "string" ? registro.id : "";
    if (!id) continue;
    etiquetas.push({
      id,
      nombre:
        typeof registro.name === "string" && registro.name
          ? registro.name
          : id,
      tipo: registro.type === "system" ? "system" : "user",
      total:
        typeof registro.messagesTotal === "number"
          ? registro.messagesTotal
          : null,
      noLeidos:
        typeof registro.messagesUnread === "number"
          ? registro.messagesUnread
          : null,
    });
  }
  return etiquetas;
}

async function obtenerMensaje(
  config: GmailConfig,
  id: string,
  opciones: OpcionesGmail,
): Promise<MensajeGmail | null> {
  const url = construirUrlGmail(
    config.userId,
    `/messages/${encodeURIComponent(id)}?format=full`,
  );
  const response = await pedirGmailConReintentos(
    config,
    url,
    { method: "GET" },
    TIMEOUT_GET_MS,
    opciones,
  );
  if (response.status === 404) return null;
  if (!response.ok) throw await clasificarErrorGmail(response);
  const data = await response.json().catch(() => null);
  return parsearMensajeGmail(data);
}

async function mapConcurrente<T, R>(
  items: readonly T[],
  limite: number,
  fn: (item: T, indice: number) => Promise<R>,
): Promise<R[]> {
  const resultados: R[] = new Array(items.length);
  let siguiente = 0;
  const trabajadores = Array.from(
    { length: Math.min(limite, items.length) },
    async () => {
      while (true) {
        const indice = siguiente;
        siguiente += 1;
        if (indice >= items.length) return;
        resultados[indice] = await fn(items[indice], indice);
      }
    },
  );
  await Promise.all(trabajadores);
  return resultados;
}

export async function listarMensajes(
  config: GmailConfig,
  filtros: FiltrosMensajesGmail,
  opciones: OpcionesGmail = {},
): Promise<MensajesGmailResultado> {
  const etiquetaId = filtros.etiquetaId?.trim() || "INBOX";
  if (!validarEtiquetaId(etiquetaId)) {
    throw new GmailError(
      400,
      "La etiqueta indicada no es válida.",
      "PARAMETRO_INVALIDO",
    );
  }
  const limite = normalizarLimiteGmail(filtros.limite);
  const q = construirQueryGmail(filtros);

  const params = new URLSearchParams();
  params.set("maxResults", String(limite));
  if (etiquetaId !== "TODOS") params.set("labelIds", etiquetaId);
  if (q) params.set("q", q);

  const url = construirUrlGmail(
    config.userId,
    `/messages?${params.toString()}`,
  );
  const response = await pedirGmailConReintentos(
    config,
    url,
    { method: "GET" },
    TIMEOUT_LIST_MS,
    opciones,
  );
  if (!response.ok) throw await clasificarErrorGmail(response);

  const data = (await response.json().catch(() => null)) as {
    messages?: { id?: unknown }[];
    nextPageToken?: unknown;
  } | null;
  if (!data || typeof data !== "object") {
    throw new GmailError(
      502,
      "Gmail devolvió una respuesta inválida.",
      "GMAIL_ERROR",
    );
  }
  const ids = Array.isArray(data.messages)
    ? data.messages
        .map((item) => (typeof item?.id === "string" ? item.id : ""))
        .filter(Boolean)
    : [];
  const truncado = Boolean(data.nextPageToken);

  let omitidos = 0;
  const resultados = await mapConcurrente(
    ids,
    CONCURRENCIA_GET,
    async (id) => {
      const mensaje = await obtenerMensaje(config, id, opciones);
      if (!mensaje) {
        omitidos += 1;
        return null;
      }
      return mensaje;
    },
  );
  const mensajes = resultados.filter(
    (mensaje): mensaje is MensajeGmail => mensaje !== null,
  );

  const resultado: MensajesGmailResultado = {
    etiqueta: {
      id: etiquetaId,
      nombre: filtros.etiquetaNombre ?? etiquetaId,
    },
    mensajes,
    total: mensajes.length,
    truncado,
  };
  if (omitidos > 0) resultado.omitidos = omitidos;
  return resultado;
}
