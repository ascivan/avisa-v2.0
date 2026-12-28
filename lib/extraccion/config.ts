/**
 * Configuración de accesos de extracción (WAHA y Gmail API).
 *
 * Este módulo es puro: resuelve BD > entorno, valida, enmascara y construye el
 * sobre público. Las funciones que tocan la base viven en
 * `lib/db/repos/extraccion.ts` para que las pruebas con
 * `node --experimental-strip-types --test` no necesiten conexión ni cargar
 * Next.
 */

export type OrigenConfig = "bd" | "entorno" | "mixto" | "ninguno";
export type OrigenCampo = "bd" | "entorno";

export type ConfigWhatsappBd = {
  baseUrl: string | null;
  session: string | null;
  /** Valor descifrado cuando se lee para llamar al proveedor; null en GET. */
  apiKey: string | null;
  apiKeyPista: string | null;
  apiKeyConfigurada: boolean;
};

export type ConfigCorreoBd = {
  clientId: string | null;
  clientSecret: string | null;
  clientSecretPista: string | null;
  clientSecretConfigurado: boolean;
  refreshToken: string | null;
  refreshTokenPista: string | null;
  refreshTokenConfigurado: boolean;
  userId: string | null;
};

export type ConfigBd = {
  whatsapp: ConfigWhatsappBd;
  correo: ConfigCorreoBd;
};

export type EntornoExtraccion = {
  WAHA_URL?: string;
  WAHA_SESSION?: string;
  WAHA_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  GOOGLE_USER_ID?: string;
};

export type ConfigWhatsappResuelta = {
  baseUrl: string | null;
  session: string;
  apiKey: string | null;
  apiKeyPista: string | null;
  apiKeyConfigurada: boolean;
  origen: OrigenConfig;
  faltantes: string[];
  configurado: boolean;
  fuentes: {
    baseUrl: OrigenCampo | null;
    session: OrigenCampo | null;
    apiKey: OrigenCampo | null;
  };
};

export type ConfigCorreoResuelta = {
  clientId: string | null;
  clientSecret: string | null;
  clientSecretPista: string | null;
  clientSecretConfigurado: boolean;
  refreshToken: string | null;
  refreshTokenPista: string | null;
  refreshTokenConfigurado: boolean;
  userId: string;
  origen: OrigenConfig;
  faltantes: string[];
  configurado: boolean;
  fuentes: {
    clientId: OrigenCampo | null;
    clientSecret: OrigenCampo | null;
    refreshToken: OrigenCampo | null;
    userId: OrigenCampo | null;
  };
};

export type ConfigResuelta = {
  whatsapp: ConfigWhatsappResuelta;
  correo: ConfigCorreoResuelta;
};

export type ConfigPublica = {
  whatsapp: {
    configurado: boolean;
    origen: OrigenConfig;
    baseUrl: string | null;
    session: string;
    apiKey: { configurada: boolean; enmascarada: string | null };
    faltantes: string[];
  };
  correo: {
    configurado: boolean;
    origen: OrigenConfig;
    clientId: string | null;
    clientSecret: { configurado: boolean; enmascarado: string | null };
    refreshToken: { configurado: boolean; enmascarado: string | null };
    userId: string;
    faltantes: string[];
  };
};

export type PatchWhatsapp = {
  baseUrl?: string | null;
  session?: string | null;
  apiKey?: string | null;
};

export type PatchCorreo = {
  clientId?: string | null;
  clientSecret?: string | null;
  refreshToken?: string | null;
  userId?: string | null;
};

export type PatchConfig = {
  whatsapp: PatchWhatsapp;
  correo: PatchCorreo;
};

export class ConfigInvalidaError extends Error {
  readonly status = 422;
  readonly code = "CAMPO_INVALIDO";

  constructor(message: string) {
    super(message);
    this.name = "ConfigInvalidaError";
  }
}

export const MAX_BASE_URL = 512;
export const MAX_SESSION = 64;
export const MAX_API_KEY = 512;
export const MAX_CLIENT_ID = 256;
export const MAX_CLIENT_SECRET = 512;
export const MAX_REFRESH_TOKEN = 2048;
export const MAX_USER_ID = 320;

function limpiar(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio ? limpio : null;
}

/** Quita barras finales para construir URLs sin duplicar `/`. */
export function normalizarBaseUrl(valor: string): string {
  return valor.trim().replace(/\/+$/, "");
}

/**
 * `http:`/`https:`, con host, sin usuario/contraseña, sin query ni hash y sin
 * espacios. Evita SSRF trivial al construir URLs de proveedor.
 */
export function validarBaseUrl(valor: string): boolean {
  const texto = valor.trim();
  if (!texto || texto.length > MAX_BASE_URL) return false;
  if (/\s/.test(texto)) return false;
  if (texto.includes("?") || texto.includes("#")) return false;

  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (!url.hostname) return false;
  if (url.username || url.password) return false;
  if (url.search || url.hash) return false;
  return true;
}

export function validarSession(valor: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(valor.trim());
}

export function validarUserId(valor: string): boolean {
  const texto = valor.trim();
  if (!texto || texto.length > MAX_USER_ID) return false;
  if (texto === "me") return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);
}

/**
 * Últimos 4 caracteres si el secreto tiene más de 4; si no, null.
 *
 * El umbral es estricto para que la máscara nunca revele un secreto completo
 * (un valor de 4 caracteres quedaría expuesto como `••••1234`).
 */
export function pistaDeSecreto(valor: string | null | undefined): string | null {
  const limpio = limpiar(valor);
  if (!limpio || limpio.length <= 4) return null;
  return limpio.slice(-4);
}

/**
 * Máscara de un secreto: `••••` + últimos 4 si hay pista; `••••` si hay valor
 * sin pista; `null` si no está configurado.
 */
export function enmascararSecreto(
  valor: string | null | undefined,
  pista?: string | null,
): string | null {
  const pistaLimpia = limpiar(pista);
  if (pistaLimpia) return `••••${pistaLimpia.slice(-4)}`;
  const valorLimpio = limpiar(valor);
  if (valorLimpio) {
    return valorLimpio.length > 4 ? `••••${valorLimpio.slice(-4)}` : "••••";
  }
  return null;
}

export function calcularOrigen(
  origenes: readonly (OrigenCampo | null | undefined)[],
): OrigenConfig {
  const presentes = origenes.filter(
    (origen): origen is OrigenCampo =>
      origen === "bd" || origen === "entorno",
  );
  if (presentes.length === 0) return "ninguno";
  const hayBd = presentes.includes("bd");
  const hayEntorno = presentes.includes("entorno");
  if (hayBd && hayEntorno) return "mixto";
  return hayBd ? "bd" : "entorno";
}

export function calcularFaltantes(
  proveedor: "whatsapp",
  config: {
    baseUrl: string | null;
    session: string | null;
    apiKeyConfigurada: boolean;
  },
): string[];
export function calcularFaltantes(
  proveedor: "correo",
  config: {
    clientId: string | null;
    clientSecretConfigurado: boolean;
    refreshTokenConfigurado: boolean;
  },
): string[];
export function calcularFaltantes(
  proveedor: "whatsapp" | "correo",
  config: Record<string, unknown>,
): string[] {
  if (proveedor === "whatsapp") {
    const c = config as {
      baseUrl: string | null;
      session: string | null;
      apiKeyConfigurada: boolean;
    };
    const faltantes: string[] = [];
    if (!limpiar(c.baseUrl)) faltantes.push("WAHA_URL");
    if (!limpiar(c.session)) faltantes.push("WAHA_SESSION");
    if (!c.apiKeyConfigurada) faltantes.push("WAHA_API_KEY");
    return faltantes;
  }

  const c = config as {
    clientId: string | null;
    clientSecretConfigurado: boolean;
    refreshTokenConfigurado: boolean;
  };
  const faltantes: string[] = [];
  if (!limpiar(c.clientId)) faltantes.push("GOOGLE_CLIENT_ID");
  if (!c.clientSecretConfigurado) faltantes.push("GOOGLE_CLIENT_SECRET");
  if (!c.refreshTokenConfigurado) faltantes.push("GOOGLE_REFRESH_TOKEN");
  return faltantes;
}

export function leerEntornoExtraccion(
  env: Record<string, string | undefined> = process.env,
): EntornoExtraccion {
  return {
    WAHA_URL: env.WAHA_URL,
    WAHA_SESSION: env.WAHA_SESSION,
    WAHA_API_KEY: env.WAHA_API_KEY,
    GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
    GOOGLE_REFRESH_TOKEN: env.GOOGLE_REFRESH_TOKEN,
    GOOGLE_USER_ID: env.GOOGLE_USER_ID,
  };
}

/**
 * Resolución por campo: BD (si tiene valor) > variable de entorno > ausente.
 * `session` cae a `default` y `userId` a `me` cuando no hay valor en ninguna
 * fuente.
 */
export function resolverConfiguracion(
  bd: ConfigBd,
  env: EntornoExtraccion = {},
): ConfigResuelta {
  const waha = bd.whatsapp;
  const correo = bd.correo;

  const baseUrlBd = limpiar(waha.baseUrl);
  const baseUrlEnv = limpiar(env.WAHA_URL);
  const baseUrlFuente: OrigenCampo | null = baseUrlBd
    ? "bd"
    : baseUrlEnv
      ? "entorno"
      : null;
  const baseUrl = baseUrlBd
    ? normalizarBaseUrl(baseUrlBd)
    : baseUrlEnv
      ? normalizarBaseUrl(baseUrlEnv)
      : null;

  const sessionBd = limpiar(waha.session);
  const sessionEnv = limpiar(env.WAHA_SESSION);
  const sessionFuente: OrigenCampo | null = sessionBd
    ? "bd"
    : sessionEnv
      ? "entorno"
      : null;
  const session = sessionBd ?? sessionEnv ?? "default";

  const apiKeyBd = limpiar(waha.apiKey);
  const apiKeyEnv = limpiar(env.WAHA_API_KEY);
  const apiKeyBdConfigurada = waha.apiKeyConfigurada || Boolean(apiKeyBd);
  const apiKeyFuente: OrigenCampo | null = apiKeyBdConfigurada
    ? "bd"
    : apiKeyEnv
      ? "entorno"
      : null;
  const apiKey = apiKeyBdConfigurada ? apiKeyBd : apiKeyEnv;
  const apiKeyConfigurada = apiKeyBdConfigurada || Boolean(apiKeyEnv);
  const apiKeyPista =
    apiKeyFuente === "bd"
      ? limpiar(waha.apiKeyPista) ?? pistaDeSecreto(apiKeyBd)
      : apiKeyFuente === "entorno"
        ? pistaDeSecreto(apiKeyEnv)
        : null;

  const faltantesWhatsapp = calcularFaltantes("whatsapp", {
    baseUrl,
    session,
    apiKeyConfigurada,
  });
  const whatsapp: ConfigWhatsappResuelta = {
    baseUrl,
    session,
    apiKey,
    apiKeyPista,
    apiKeyConfigurada,
    origen: calcularOrigen([baseUrlFuente, sessionFuente, apiKeyFuente]),
    faltantes: faltantesWhatsapp,
    configurado: faltantesWhatsapp.length === 0,
    fuentes: {
      baseUrl: baseUrlFuente,
      session: sessionFuente,
      apiKey: apiKeyFuente,
    },
  };

  const clientIdBd = limpiar(correo.clientId);
  const clientIdEnv = limpiar(env.GOOGLE_CLIENT_ID);
  const clientIdFuente: OrigenCampo | null = clientIdBd
    ? "bd"
    : clientIdEnv
      ? "entorno"
      : null;
  const clientId = clientIdBd ?? clientIdEnv;

  const clientSecretBd = limpiar(correo.clientSecret);
  const clientSecretEnv = limpiar(env.GOOGLE_CLIENT_SECRET);
  const clientSecretBdConfigurado =
    correo.clientSecretConfigurado || Boolean(clientSecretBd);
  const clientSecretFuente: OrigenCampo | null = clientSecretBdConfigurado
    ? "bd"
    : clientSecretEnv
      ? "entorno"
      : null;
  const clientSecret = clientSecretBdConfigurado
    ? clientSecretBd
    : clientSecretEnv;
  const clientSecretConfigurado =
    clientSecretBdConfigurado || Boolean(clientSecretEnv);
  const clientSecretPista =
    clientSecretFuente === "bd"
      ? limpiar(correo.clientSecretPista) ?? pistaDeSecreto(clientSecretBd)
      : clientSecretFuente === "entorno"
        ? pistaDeSecreto(clientSecretEnv)
        : null;

  const refreshTokenBd = limpiar(correo.refreshToken);
  const refreshTokenEnv = limpiar(env.GOOGLE_REFRESH_TOKEN);
  const refreshTokenBdConfigurado =
    correo.refreshTokenConfigurado || Boolean(refreshTokenBd);
  const refreshTokenFuente: OrigenCampo | null = refreshTokenBdConfigurado
    ? "bd"
    : refreshTokenEnv
      ? "entorno"
      : null;
  const refreshToken = refreshTokenBdConfigurado
    ? refreshTokenBd
    : refreshTokenEnv;
  const refreshTokenConfigurado =
    refreshTokenBdConfigurado || Boolean(refreshTokenEnv);
  const refreshTokenPista =
    refreshTokenFuente === "bd"
      ? limpiar(correo.refreshTokenPista) ?? pistaDeSecreto(refreshTokenBd)
      : refreshTokenFuente === "entorno"
        ? pistaDeSecreto(refreshTokenEnv)
        : null;

  const userIdBd = limpiar(correo.userId);
  const userIdEnv = limpiar(env.GOOGLE_USER_ID);
  const userIdFuente: OrigenCampo | null = userIdBd
    ? "bd"
    : userIdEnv
      ? "entorno"
      : null;
  const userId = userIdBd ?? userIdEnv ?? "me";

  const faltantesCorreo = calcularFaltantes("correo", {
    clientId,
    clientSecretConfigurado,
    refreshTokenConfigurado,
  });
  const correoResuelto: ConfigCorreoResuelta = {
    clientId,
    clientSecret,
    clientSecretPista,
    clientSecretConfigurado,
    refreshToken,
    refreshTokenPista,
    refreshTokenConfigurado,
    userId,
    origen: calcularOrigen([
      clientIdFuente,
      clientSecretFuente,
      refreshTokenFuente,
    ]),
    faltantes: faltantesCorreo,
    configurado: faltantesCorreo.length === 0,
    fuentes: {
      clientId: clientIdFuente,
      clientSecret: clientSecretFuente,
      refreshToken: refreshTokenFuente,
      userId: userIdFuente,
    },
  };

  return { whatsapp, correo: correoResuelto };
}

function mascara(
  configurado: boolean,
  valor: string | null,
  pista: string | null,
): string | null {
  if (!configurado) return null;
  return enmascararSecreto(valor, pista) ?? "••••";
}

/** Sobre público de `GET /config`: nunca incluye secretos completos. */
export function construirConfigPublica(resuelta: ConfigResuelta): ConfigPublica {
  return {
    whatsapp: {
      configurado: resuelta.whatsapp.configurado,
      origen: resuelta.whatsapp.origen,
      baseUrl: resuelta.whatsapp.baseUrl,
      session: resuelta.whatsapp.session,
      apiKey: {
        configurada: resuelta.whatsapp.apiKeyConfigurada,
        enmascarada: mascara(
          resuelta.whatsapp.apiKeyConfigurada,
          resuelta.whatsapp.apiKey,
          resuelta.whatsapp.apiKeyPista,
        ),
      },
      faltantes: resuelta.whatsapp.faltantes,
    },
    correo: {
      configurado: resuelta.correo.configurado,
      origen: resuelta.correo.origen,
      clientId: resuelta.correo.clientId,
      clientSecret: {
        configurado: resuelta.correo.clientSecretConfigurado,
        enmascarado: mascara(
          resuelta.correo.clientSecretConfigurado,
          resuelta.correo.clientSecret,
          resuelta.correo.clientSecretPista,
        ),
      },
      refreshToken: {
        configurado: resuelta.correo.refreshTokenConfigurado,
        enmascarado: mascara(
          resuelta.correo.refreshTokenConfigurado,
          resuelta.correo.refreshToken,
          resuelta.correo.refreshTokenPista,
        ),
      },
      userId: resuelta.correo.userId,
      faltantes: resuelta.correo.faltantes,
    },
  };
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor);
}

function leerCampo(
  seccion: Record<string, unknown>,
  clave: string,
  etiqueta: string,
  opciones: {
    maximo: number;
    validar?: (valor: string) => boolean;
    normalizar?: (valor: string) => string;
  },
): string | null | undefined {
  if (!(clave in seccion)) return undefined;
  const valor = seccion[clave];
  if (valor === null) return null;
  if (typeof valor !== "string") {
    throw new ConfigInvalidaError(`${etiqueta} debe ser texto.`);
  }
  const texto = valor.trim();
  if (!texto) return null;
  if (texto.length > opciones.maximo) {
    throw new ConfigInvalidaError(
      `${etiqueta} no puede superar ${opciones.maximo} caracteres.`,
    );
  }
  if (opciones.validar && !opciones.validar(texto)) {
    throw new ConfigInvalidaError(`${etiqueta} no es válido.`);
  }
  return opciones.normalizar ? opciones.normalizar(texto) : texto;
}

/**
 * Valida el cuerpo de `PUT /config`. Campo omitido = conservar; `null` o `""`
 * = borrar override; texto no vacío = reemplazar.
 */
export function validarCuerpoConfig(body: unknown): PatchConfig {
  if (!esObjeto(body)) {
    throw new ConfigInvalidaError("Solicitud inválida.");
  }

  const patch: PatchConfig = { whatsapp: {}, correo: {} };

  if ("whatsapp" in body && body.whatsapp !== null && body.whatsapp !== undefined) {
    if (!esObjeto(body.whatsapp)) {
      throw new ConfigInvalidaError("La sección «whatsapp» debe ser un objeto.");
    }
    const seccion = body.whatsapp;
    const baseUrl = leerCampo(seccion, "baseUrl", "La URL de WAHA", {
      maximo: MAX_BASE_URL,
      validar: validarBaseUrl,
      normalizar: normalizarBaseUrl,
    });
    if (baseUrl !== undefined) patch.whatsapp.baseUrl = baseUrl;

    const session = leerCampo(seccion, "session", "La sesión de WAHA", {
      maximo: MAX_SESSION,
      validar: validarSession,
    });
    if (session !== undefined) patch.whatsapp.session = session;

    const apiKey = leerCampo(seccion, "apiKey", "La API key de WAHA", {
      maximo: MAX_API_KEY,
    });
    if (apiKey !== undefined) patch.whatsapp.apiKey = apiKey;
  }

  if ("correo" in body && body.correo !== null && body.correo !== undefined) {
    if (!esObjeto(body.correo)) {
      throw new ConfigInvalidaError("La sección «correo» debe ser un objeto.");
    }
    const seccion = body.correo;
    const clientId = leerCampo(seccion, "clientId", "El client ID", {
      maximo: MAX_CLIENT_ID,
    });
    if (clientId !== undefined) patch.correo.clientId = clientId;

    const clientSecret = leerCampo(seccion, "clientSecret", "El client secret", {
      maximo: MAX_CLIENT_SECRET,
    });
    if (clientSecret !== undefined) patch.correo.clientSecret = clientSecret;

    const refreshToken = leerCampo(seccion, "refreshToken", "El refresh token", {
      maximo: MAX_REFRESH_TOKEN,
    });
    if (refreshToken !== undefined) patch.correo.refreshToken = refreshToken;

    const userId = leerCampo(seccion, "userId", "El usuario de Gmail", {
      maximo: MAX_USER_ID,
      validar: validarUserId,
    });
    if (userId !== undefined) patch.correo.userId = userId;
  }

  return patch;
}

/** SQL de descifrado para las columnas `*_cifrada`/`*_cifrado`. */
export function sqlDescifrar(columna: string): string {
  return `convert_from(public.pgp_sym_decrypt(${columna}, current_setting('app.crypto_key')), 'UTF8')`;
}
