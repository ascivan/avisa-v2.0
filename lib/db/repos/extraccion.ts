import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import {
  construirConfigPublica,
  leerEntornoExtraccion,
  pistaDeSecreto,
  resolverConfiguracion,
  sqlDescifrar,
  type ConfigBd,
  type ConfigCorreoResuelta,
  type ConfigPublica,
  type ConfigWhatsappResuelta,
  type PatchConfig,
} from "../../extraccion/config.ts";
import {
  KeywordInvalidaError,
  normalizarTermino,
  validarAmbito,
  validarTermino,
  type AmbitoExtraccion,
} from "../../extraccion/keywords.ts";
import { ApiError } from "../errors";
import { resolverAutoridad, SQL_CIFRAR, type AutoridadRol } from "./pii";

/**
 * Repositorio de la extracción de mensajes (WAHA y Gmail API).
 *
 * Las funciones reciben el `PoolClient` de una transacción abierta por
 * `withSession`; las rutas fijan la autoridad con `resolverAutoridad` antes de
 * llamar a las operaciones que lo requieren. La RLS es la última barrera.
 */

export const ROLES_EDITAN = new Set<string>([
  "administrador",
  "direccion_oaipcs",
  "sectorista",
  "servicio_agente",
  "analista_cualitativo",
  "curador_politica",
]);

export function exigirPuedeEditar(
  roles: readonly string[],
  codigo: string,
): void {
  if (!roles.some((rol) => ROLES_EDITAN.has(rol))) {
    throw new ApiError(
      403,
      "Su rol no permite realizar esta acción.",
      codigo,
    );
  }
}

export async function resolverAutoridadExtraccion(
  client: PoolClient,
  roles: readonly string[],
): Promise<AutoridadRol> {
  return resolverAutoridad(client, roles, ["editar"]);
}

/** Comprueba `app.crypto_key` (fijada desde `APP_CRYPTO_KEY` por `withSession`). */
export async function asegurarClaveExtraccion(
  client: PoolClient,
): Promise<void> {
  const result = await client.query<{ clave: string }>(
    `select coalesce(nullif(current_setting('app.crypto_key', true), ''), '') as clave`,
  );
  if (!result.rows[0]?.clave) {
    throw new ApiError(
      503,
      "La clave de cifrado no está configurada en el servidor.",
      "CRYPTO_NO_DISPONIBLE",
    );
  }
}

/* ── Configuración ───────────────────────────────────────────────────────── */

type ConfigRow = {
  waha_base_url: string | null;
  waha_session: string | null;
  waha_api_key_configurada: boolean;
  waha_api_key_pista: string | null;
  google_client_id: string | null;
  google_client_secret_configurado: boolean;
  google_client_secret_pista: string | null;
  google_refresh_token_configurado: boolean;
  google_refresh_token_pista: string | null;
  google_user_id: string | null;
};

type SecretosRow = {
  waha_api_key: string | null;
  google_client_secret: string | null;
  google_refresh_token: string | null;
};

function configVacia(): ConfigBd {
  return {
    whatsapp: {
      baseUrl: null,
      session: null,
      apiKey: null,
      apiKeyPista: null,
      apiKeyConfigurada: false,
    },
    correo: {
      clientId: null,
      clientSecret: null,
      clientSecretPista: null,
      clientSecretConfigurado: false,
      refreshToken: null,
      refreshTokenPista: null,
      refreshTokenConfigurado: false,
      userId: null,
    },
  };
}

/**
 * Lee la configuración de BD. Con `secretos = false` no selecciona ni descifra
 * columnas secretas (camino de `GET /config`). Con `secretos = true` descifra
 * sólo si hay algún secreto guardado y comprueba antes la clave.
 */
async function leerConfiguracionBd(
  client: PoolClient,
  secretos: boolean,
): Promise<ConfigBd> {
  const result = await client.query<ConfigRow>(
    `select waha_base_url,
            waha_session,
            (waha_api_key_cifrada is not null) as waha_api_key_configurada,
            waha_api_key_pista,
            google_client_id,
            (google_client_secret_cifrado is not null) as google_client_secret_configurado,
            google_client_secret_pista,
            (google_refresh_token_cifrado is not null) as google_refresh_token_configurado,
            google_refresh_token_pista,
            google_user_id
       from avisa.extraccion_config
      where id = 1`,
  );
  const row = result.rows[0];
  if (!row) return configVacia();

  let secretosRow: SecretosRow | null = null;
  const haySecretos =
    row.waha_api_key_configurada ||
    row.google_client_secret_configurado ||
    row.google_refresh_token_configurado;
  if (secretos && haySecretos) {
    await asegurarClaveExtraccion(client);
    const descifrado = await client.query<SecretosRow>(
      `select case when waha_api_key_cifrada is not null
                   then ${sqlDescifrar("waha_api_key_cifrada")} end as waha_api_key,
              case when google_client_secret_cifrado is not null
                   then ${sqlDescifrar("google_client_secret_cifrado")} end as google_client_secret,
              case when google_refresh_token_cifrado is not null
                   then ${sqlDescifrar("google_refresh_token_cifrado")} end as google_refresh_token
         from avisa.extraccion_config
        where id = 1`,
    );
    secretosRow = descifrado.rows[0] ?? null;
  }

  return {
    whatsapp: {
      baseUrl: row.waha_base_url,
      session: row.waha_session,
      apiKey: secretosRow?.waha_api_key ?? null,
      apiKeyPista: row.waha_api_key_pista,
      apiKeyConfigurada: row.waha_api_key_configurada,
    },
    correo: {
      clientId: row.google_client_id,
      clientSecret: secretosRow?.google_client_secret ?? null,
      clientSecretPista: row.google_client_secret_pista,
      clientSecretConfigurado: row.google_client_secret_configurado,
      refreshToken: secretosRow?.google_refresh_token ?? null,
      refreshTokenPista: row.google_refresh_token_pista,
      refreshTokenConfigurado: row.google_refresh_token_configurado,
      userId: row.google_user_id,
    },
  };
}

export async function leerConfiguracionPublica(
  client: PoolClient,
  env: Record<string, string | undefined> = process.env,
): Promise<ConfigPublica> {
  const bd = await leerConfiguracionBd(client, false);
  const resuelta = resolverConfiguracion(bd, leerEntornoExtraccion(env));
  return construirConfigPublica(resuelta);
}

export async function leerConfiguracionWhatsapp(
  client: PoolClient,
  env: Record<string, string | undefined> = process.env,
): Promise<ConfigWhatsappResuelta> {
  const bd = await leerConfiguracionBd(client, true);
  return resolverConfiguracion(bd, leerEntornoExtraccion(env)).whatsapp;
}

export async function leerConfiguracionCorreo(
  client: PoolClient,
  env: Record<string, string | undefined> = process.env,
): Promise<ConfigCorreoResuelta> {
  const bd = await leerConfiguracionBd(client, true);
  return resolverConfiguracion(bd, leerEntornoExtraccion(env)).correo;
}

function haySecretoNuevo(patch: PatchConfig): boolean {
  const valores = [
    patch.whatsapp.apiKey,
    patch.correo.clientSecret,
    patch.correo.refreshToken,
  ];
  return valores.some(
    (valor) => valor !== undefined && valor !== null && valor !== "",
  );
}

/**
 * Guarda la configuración con semántica de parche: campo omitido conserva,
 * `null`/`""` borra el override y un secreto no vacío reemplaza cifrado y pista.
 */
export async function guardarConfiguracion(
  client: PoolClient,
  session: { usuarioId: string },
  patch: PatchConfig,
  env: Record<string, string | undefined> = process.env,
): Promise<ConfigPublica> {
  if (haySecretoNuevo(patch)) {
    await asegurarClaveExtraccion(client);
  }

  const params: unknown[] = [session.usuarioId];
  const insertCols: string[] = ["id", "actualizado_por", "actualizado_en"];
  const insertVals: string[] = ["1", "$1", "now()"];
  const sets: string[] = [
    "actualizado_por = $1",
    "actualizado_en = now()",
  ];

  const addParam = (valor: unknown): string => {
    params.push(valor);
    return `$${params.length}`;
  };

  const agregarTexto = (
    columna: string,
    valor: string | null | undefined,
  ): void => {
    if (valor === undefined) return;
    const ph = addParam(valor);
    insertCols.push(columna);
    insertVals.push(ph);
    sets.push(`${columna} = ${ph}`);
  };

  const agregarSecreto = (
    columnaCifrada: string,
    columnaPista: string,
    valor: string | null | undefined,
  ): void => {
    if (valor === undefined) return;
    if (valor === null || valor === "") {
      insertCols.push(columnaCifrada, columnaPista);
      insertVals.push("null", "null");
      sets.push(`${columnaCifrada} = null`, `${columnaPista} = null`);
      return;
    }
    const phValor = addParam(valor);
    const phPista = addParam(pistaDeSecreto(valor));
    insertCols.push(columnaCifrada, columnaPista);
    insertVals.push(SQL_CIFRAR(phValor), phPista);
    sets.push(
      `${columnaCifrada} = ${SQL_CIFRAR(phValor)}`,
      `${columnaPista} = ${phPista}`,
    );
  };

  agregarTexto("waha_base_url", patch.whatsapp.baseUrl);
  agregarTexto("waha_session", patch.whatsapp.session);
  agregarSecreto(
    "waha_api_key_cifrada",
    "waha_api_key_pista",
    patch.whatsapp.apiKey,
  );
  agregarTexto("google_client_id", patch.correo.clientId);
  agregarSecreto(
    "google_client_secret_cifrado",
    "google_client_secret_pista",
    patch.correo.clientSecret,
  );
  agregarSecreto(
    "google_refresh_token_cifrado",
    "google_refresh_token_pista",
    patch.correo.refreshToken,
  );
  if (patch.correo.userId !== undefined) {
    agregarTexto("google_user_id", patch.correo.userId ?? "me");
  }

  await client.query(
    `insert into avisa.extraccion_config (${insertCols.join(", ")})
     values (${insertVals.join(", ")})
     on conflict (id) do update set ${sets.join(", ")}`,
    params,
  );

  return leerConfiguracionPublica(client, env);
}

/* ── Keywords ────────────────────────────────────────────────────────────── */

export type KeywordItem = {
  id: string;
  ambito: AmbitoExtraccion;
  termino: string;
  terminoNormalizado: string;
  creadoEn: string;
};

type KeywordRow = {
  id: string;
  ambito: AmbitoExtraccion;
  termino: string;
  termino_normalizado: string;
  creado_en: Date | string;
};

function aIso(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}

function mapKeyword(row: KeywordRow): KeywordItem {
  return {
    id: row.id,
    ambito: row.ambito,
    termino: row.termino,
    terminoNormalizado: row.termino_normalizado,
    creadoEn: aIso(row.creado_en),
  };
}

export async function listarKeywords(
  client: PoolClient,
  ambito?: AmbitoExtraccion,
): Promise<KeywordItem[]> {
  const result = await client.query<KeywordRow>(
    `select id::text as id,
            ambito,
            termino,
            termino_normalizado,
            creado_en
       from avisa.extraccion_keyword
      where ($1::text is null or ambito = $1)
      order by creado_en asc, termino asc`,
    [ambito ?? null],
  );
  return result.rows.map(mapKeyword);
}

export async function crearKeyword(
  client: PoolClient,
  session: { usuarioId: string },
  ambito: AmbitoExtraccion,
  termino: string,
): Promise<KeywordItem> {
  let terminoLimpio: string;
  try {
    terminoLimpio = validarTermino(termino);
  } catch (error) {
    if (error instanceof KeywordInvalidaError) {
      throw new ApiError(422, error.message, error.code);
    }
    throw error;
  }
  const normalizado = normalizarTermino(terminoLimpio);

  const conteo = await client.query<{ total: number }>(
    `select count(*)::int as total
       from avisa.extraccion_keyword
      where ambito = $1`,
    [ambito],
  );
  if ((conteo.rows[0]?.total ?? 0) >= 200) {
    throw new ApiError(
      422,
      "El ámbito ya tiene 200 keywords.",
      "LIMITE_KEYWORDS",
    );
  }

  try {
    const result = await client.query<KeywordRow>(
      `insert into avisa.extraccion_keyword
         (ambito, termino, termino_normalizado, creado_por)
       values ($1, $2, $3, $4)
       returning id::text as id,
                 ambito,
                 termino,
                 termino_normalizado,
                 creado_en`,
      [ambito, terminoLimpio, normalizado, session.usuarioId],
    );
    return mapKeyword(result.rows[0]);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new ApiError(
        409,
        "La keyword ya existe en este ámbito.",
        "KEYWORD_DUPLICADA",
      );
    }
    throw error;
  }
}

export async function eliminarKeyword(
  client: PoolClient,
  id: string,
): Promise<void> {
  const result = await client.query(
    `delete from avisa.extraccion_keyword
      where id = $1::uuid
      returning id`,
    [id],
  );
  if ((result.rowCount ?? 0) === 0) {
    throw new ApiError(
      404,
      "La keyword no existe.",
      "KEYWORD_NO_ENCONTRADA",
    );
  }
}

/* ── Importación de mensajes ─────────────────────────────────────────────── */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MENSAJES_LOTE = 200;
const MAX_TEXTO = 20_000;
const MAX_ADJUNTOS = 50;
const MAX_PAYLOAD_BYTES = 16 * 1024;

export type ImportarResultado = {
  loteId: string;
  ambito: AmbitoExtraccion;
  recibidos: number;
  importados: number;
  duplicados: number;
};

type AdjuntoValidado = {
  nombre: string;
  mime: string;
  tamano: number | null;
};

type MensajeValidado = {
  id: string;
  fecha: string;
  autor: string | null;
  asunto: string | null;
  texto: string;
  tieneAdjuntos: boolean;
  adjuntos: AdjuntoValidado[];
  payload: Record<string, unknown>;
};

function textoOpcional(
  valor: unknown,
  etiqueta: string,
): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") {
    throw new ApiError(422, `${etiqueta} debe ser texto.`, "CAMPO_INVALIDO");
  }
  const limpio = valor.trim();
  return limpio ? limpio : null;
}

function validarMensaje(raw: unknown): MensajeValidado {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ApiError(
      422,
      "Cada mensaje debe ser un objeto.",
      "CAMPO_INVALIDO",
    );
  }
  const registro = raw as Record<string, unknown>;

  const id = typeof registro.id === "string" ? registro.id.trim() : "";
  if (id.length < 1 || id.length > 256) {
    throw new ApiError(
      422,
      "El id del mensaje debe tener entre 1 y 256 caracteres.",
      "CAMPO_INVALIDO",
    );
  }

  const fechaTexto =
    typeof registro.fecha === "string" ? registro.fecha.trim() : "";
  const fecha = new Date(fechaTexto);
  if (!fechaTexto || Number.isNaN(fecha.getTime())) {
    throw new ApiError(
      422,
      "La fecha del mensaje no es válida.",
      "FECHA_INVALIDA",
    );
  }

  let texto = "";
  if (registro.texto !== undefined && registro.texto !== null) {
    if (typeof registro.texto !== "string") {
      throw new ApiError(
        422,
        "El texto del mensaje debe ser texto.",
        "CAMPO_INVALIDO",
      );
    }
    texto = registro.texto.slice(0, MAX_TEXTO);
  }

  const autor = textoOpcional(registro.autor, "El autor");
  const asunto = textoOpcional(registro.asunto, "El asunto");

  const adjuntos: AdjuntoValidado[] = [];
  if (registro.adjuntos !== undefined && registro.adjuntos !== null) {
    if (!Array.isArray(registro.adjuntos)) {
      throw new ApiError(
        422,
        "Los adjuntos deben ser una lista.",
        "CAMPO_INVALIDO",
      );
    }
    if (registro.adjuntos.length > MAX_ADJUNTOS) {
      throw new ApiError(
        422,
        `Un mensaje no puede tener más de ${MAX_ADJUNTOS} adjuntos.`,
        "CAMPO_INVALIDO",
      );
    }
    for (const adjunto of registro.adjuntos) {
      if (!adjunto || typeof adjunto !== "object" || Array.isArray(adjunto)) {
        throw new ApiError(
          422,
          "Cada adjunto debe ser un objeto de metadatos.",
          "CAMPO_INVALIDO",
        );
      }
      const datos = adjunto as Record<string, unknown>;
      const nombre = typeof datos.nombre === "string" ? datos.nombre.trim() : "";
      const mime = typeof datos.mime === "string" ? datos.mime.trim() : "";
      if (nombre.length > 512) {
        throw new ApiError(
          422,
          "El nombre del adjunto no puede superar 512 caracteres.",
          "CAMPO_INVALIDO",
        );
      }
      if (mime.length > 128) {
        throw new ApiError(
          422,
          "El tipo MIME del adjunto no puede superar 128 caracteres.",
          "CAMPO_INVALIDO",
        );
      }
      const tamano =
        typeof datos.tamano === "number" &&
        Number.isFinite(datos.tamano) &&
        datos.tamano >= 0
          ? datos.tamano
          : null;
      adjuntos.push({
        nombre: nombre || "adjunto",
        mime: mime || "application/octet-stream",
        tamano,
      });
    }
  }

  let payload: Record<string, unknown> = {};
  if (registro.payload !== undefined && registro.payload !== null) {
    if (
      !registro.payload ||
      typeof registro.payload !== "object" ||
      Array.isArray(registro.payload)
    ) {
      throw new ApiError(
        422,
        "El payload debe ser un objeto JSON.",
        "CAMPO_INVALIDO",
      );
    }
    payload = registro.payload as Record<string, unknown>;
    if (
      Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_PAYLOAD_BYTES
    ) {
      throw new ApiError(
        422,
        "El payload de un mensaje supera 16 KB.",
        "CAMPO_INVALIDO",
      );
    }
  }

  let tieneAdjuntos = adjuntos.length > 0;
  if (registro.tieneAdjuntos !== undefined && registro.tieneAdjuntos !== null) {
    if (typeof registro.tieneAdjuntos !== "boolean") {
      throw new ApiError(
        422,
        "tieneAdjuntos debe ser booleano.",
        "CAMPO_INVALIDO",
      );
    }
    tieneAdjuntos = registro.tieneAdjuntos;
  }

  return {
    id,
    fecha: fecha.toISOString(),
    autor,
    asunto,
    texto,
    tieneAdjuntos,
    adjuntos,
    payload,
  };
}

export async function importarMensajes(
  client: PoolClient,
  session: { usuarioId: string },
  input: Record<string, unknown>,
): Promise<ImportarResultado> {
  let ambito: AmbitoExtraccion;
  try {
    ambito = validarAmbito(input.ambito);
  } catch (error) {
    if (error instanceof KeywordInvalidaError) {
      throw new ApiError(422, error.message, error.code);
    }
    throw error;
  }

  if (!Array.isArray(input.mensajes)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  if (
    input.mensajes.length < 1 ||
    input.mensajes.length > MAX_MENSAJES_LOTE
  ) {
    throw new ApiError(
      422,
      `El lote debe tener entre 1 y ${MAX_MENSAJES_LOTE} mensajes.`,
      "LIMITE_MENSAJES",
    );
  }

  let loteId: string;
  if (
    input.loteId === undefined ||
    input.loteId === null ||
    input.loteId === ""
  ) {
    loteId = randomUUID();
  } else if (
    typeof input.loteId === "string" &&
    UUID_RE.test(input.loteId.trim())
  ) {
    loteId = input.loteId.trim();
  } else {
    throw new ApiError(
      422,
      "El loteId no es un UUID válido.",
      "CAMPO_INVALIDO",
    );
  }

  const grupoId = textoOpcional(input.grupoId, "El grupoId");
  const grupoNombre = textoOpcional(input.grupoNombre, "El grupoNombre");

  const mensajes = input.mensajes.map(validarMensaje);
  const recibidos = mensajes.length;

  const params: unknown[] = [];
  const filas: string[] = [];
  for (const mensaje of mensajes) {
    const base = params.length;
    filas.push(
      `($${base + 1}, $${base + 2}, $${base + 3}::uuid, $${base + 4}, ` +
        `$${base + 5}, $${base + 6}::timestamptz, $${base + 7}, ` +
        `$${base + 8}, $${base + 9}, $${base + 10}, ` +
        `$${base + 11}::jsonb, $${base + 12}::jsonb, $${base + 13}::uuid)`,
    );
    params.push(
      ambito,
      mensaje.id,
      loteId,
      grupoId,
      grupoNombre,
      mensaje.fecha,
      mensaje.autor,
      mensaje.asunto,
      mensaje.texto,
      mensaje.tieneAdjuntos,
      JSON.stringify(mensaje.adjuntos),
      JSON.stringify(mensaje.payload),
      session.usuarioId,
    );
  }

  const result = await client.query(
    `insert into avisa.extraccion_mensaje
       (ambito, origen_id, lote_id, grupo_id, grupo_nombre, fecha_mensaje,
        autor, asunto, texto, tiene_adjuntos, adjuntos_json, payload_json,
        importado_por)
     values ${filas.join(", ")}
     on conflict (ambito, origen_id) do nothing
     returning id`,
    params,
  );

  const importados = result.rowCount ?? result.rows.length;
  return {
    loteId,
    ambito,
    recibidos,
    importados,
    duplicados: recibidos - importados,
  };
}
