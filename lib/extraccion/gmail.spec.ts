import assert from "node:assert/strict";
import { test } from "node:test";

import {
  construirQueryGmail,
  decodificarBase64Url,
  GmailError,
  htmlATexto,
  limpiarCacheTokens,
  listarEtiquetas,
  listarMensajes,
  normalizarLimiteGmail,
  obtenerAccessToken,
  parsearMensajeGmail,
  sanearBusqueda,
  sumarDia,
  validarEtiquetaId,
  validarScope,
  type FetchLike,
  type GmailConfig,
} from "./gmail.ts";

const CONFIG: GmailConfig = {
  clientId: "client-id",
  clientSecret: "client-secret",
  refreshToken: "refresh-token",
  userId: "me",
};

function respuestaJson(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function tokenOk(
  accessToken = "token-1",
  scope = "https://www.googleapis.com/auth/gmail.readonly",
): Response {
  return respuestaJson(200, {
    access_token: accessToken,
    expires_in: 3600,
    scope,
  });
}

function b64(texto: string): string {
  return Buffer.from(texto, "utf8").toString("base64url");
}

async function conFetch<T>(
  mock: FetchLike,
  fn: () => Promise<T>,
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = mock as typeof fetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

test("refresh token: cuerpo form-urlencoded, caché y renovación", async () => {
  limpiarCacheTokens();
  let llamadasToken = 0;
  let cuerpo = "";
  let contentType = "";

  const mock: FetchLike = async (input, init) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      llamadasToken += 1;
      cuerpo = String(init?.body ?? "");
      const headers = init?.headers as Record<string, string>;
      contentType = headers["Content-Type"];
      return tokenOk(`token-${llamadasToken}`);
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  await conFetch(mock, async () => {
    let ahora = 1_000_000;
    const opciones = { ahora: () => ahora };

    const primero = await obtenerAccessToken(CONFIG, opciones);
    const segundo = await obtenerAccessToken(CONFIG, opciones);
    assert.equal(primero, "token-1");
    assert.equal(segundo, "token-1");
    assert.equal(llamadasToken, 1);

    const params = new URLSearchParams(cuerpo);
    assert.equal(params.get("grant_type"), "refresh_token");
    assert.equal(params.get("client_id"), "client-id");
    assert.equal(params.get("client_secret"), "client-secret");
    assert.equal(params.get("refresh_token"), "refresh-token");
    assert.equal(contentType, "application/x-www-form-urlencoded");

    ahora += 3600 * 1000;
    const renovado = await obtenerAccessToken(CONFIG, opciones);
    assert.equal(renovado, "token-2");
    assert.equal(llamadasToken, 2);
  });
});

test("invalid_grant → GMAIL_AUTH y scope insuficiente → GMAIL_SCOPE", async () => {
  limpiarCacheTokens();
  const invalidGrant: FetchLike = async () =>
    respuestaJson(400, { error: "invalid_grant" });
  await conFetch(invalidGrant, async () => {
    await assert.rejects(
      () => obtenerAccessToken(CONFIG),
      (error: unknown) => {
        assert.ok(error instanceof GmailError);
        assert.equal(error.code, "GMAIL_AUTH");
        assert.equal(error.status, 502);
        return true;
      },
    );
  });

  limpiarCacheTokens();
  const sinScope: FetchLike = async () =>
    tokenOk("token-1", "https://www.googleapis.com/auth/gmail.send");
  await conFetch(sinScope, async () => {
    await assert.rejects(
      () => obtenerAccessToken(CONFIG),
      (error: unknown) => {
        assert.ok(error instanceof GmailError);
        assert.equal(error.code, "GMAIL_SCOPE");
        assert.equal(error.status, 502);
        return true;
      },
    );
  });

  assert.equal(
    validarScope("https://www.googleapis.com/auth/gmail.readonly"),
    true,
  );
  assert.equal(
    validarScope("https://www.googleapis.com/auth/gmail.modify"),
    true,
  );
  assert.equal(validarScope("https://www.googleapis.com/auth/gmail.send"), false);
});

test("construye q con fechas inclusivas y búsqueda saneada", () => {
  assert.equal(
    construirQueryGmail({
      desde: "2026-11-01",
      hasta: "2026-11-30",
      q: "sequía OR escasez",
    }),
    "after:2026/11/01 before:2026/12/01 sequía OR escasez",
  );
  assert.equal(sumarDia("2026-11-30"), "2026-12-01");
  assert.equal(sumarDia("2026-12-31"), "2027-01-01");
  assert.equal(sumarDia("2024-02-28"), "2024-02-29");
  assert.equal(construirQueryGmail({}), "");
  assert.equal(construirQueryGmail({ desde: "2026-11-01" }), "after:2026/11/01");
  assert.equal(construirQueryGmail({ hasta: "2026-11-30" }), "before:2026/12/01");
  assert.equal(sanearBusqueda("a\u0000b\tc"), "a b c");
  assert.equal(sanearBusqueda("x".repeat(250)).length, 200);
});

test("parsea payload text/plain, fallback text/html, adjuntos y truncado", () => {
  const raw = {
    id: "18c0f",
    internalDate: "1796051045000",
    labelIds: ["INBOX", "Label_123"],
    payload: {
      mimeType: "multipart/mixed",
      headers: [
        { name: "From", value: "Juan Pérez <juan@ejemplo.gob.pe>" },
        { name: "To", value: "equipo@ejemplo.gob.pe" },
        { name: "Subject", value: "Reporte de sequía" },
      ],
      parts: [
        {
          mimeType: "multipart/alternative",
          parts: [
            {
              mimeType: "text/plain",
              body: { data: b64("Estimados, adjunto el reporte...") },
            },
            {
              mimeType: "text/html",
              body: { data: b64("<p>HTML que no debe preferirse</p>") },
            },
          ],
        },
        {
          mimeType: "application/pdf",
          filename: "reporte.pdf",
          body: { attachmentId: "att-1", size: 12345 },
        },
      ],
    },
  };

  const mensaje = parsearMensajeGmail(raw);
  assert.equal(mensaje.id, "18c0f");
  assert.equal(mensaje.fecha, new Date(1796051045000).toISOString());
  assert.equal(mensaje.autor, "Juan Pérez <juan@ejemplo.gob.pe>");
  assert.equal(mensaje.destinatarios, "equipo@ejemplo.gob.pe");
  assert.equal(mensaje.asunto, "Reporte de sequía");
  assert.equal(mensaje.texto, "Estimados, adjunto el reporte...");
  assert.equal(mensaje.tieneAdjuntos, true);
  assert.deepEqual(mensaje.adjuntos, [
    { nombre: "reporte.pdf", mime: "application/pdf", tamano: 12345 },
  ]);
  assert.deepEqual(mensaje.etiquetas, ["INBOX", "Label_123"]);

  const html = parsearMensajeGmail({
    id: "h",
    internalDate: "1000",
    payload: {
      mimeType: "text/html",
      body: { data: b64("<p>Hola <b>mundo</b></p><br>Adiós") },
    },
  });
  assert.ok(html.texto.includes("Hola mundo"));
  assert.ok(html.texto.includes("Adiós"));
  assert.ok(!html.texto.includes("<"));

  const largo = "x".repeat(25_000);
  const truncado = parsearMensajeGmail({
    id: "t",
    internalDate: "1000",
    payload: { mimeType: "text/plain", body: { data: b64(largo) } },
  });
  assert.equal(truncado.texto.length, 20_000);

  assert.equal(decodificarBase64Url(b64("hola")), "hola");
  assert.equal(htmlATexto("<p>uno</p><p>dos</p>"), "uno\ndos");
  assert.equal(htmlATexto("<p>a &amp; b &lt; c</p>"), "a & b < c");

  assert.throws(() => parsearMensajeGmail(null), GmailError);
  const fechaInvalida = parsearMensajeGmail({
    id: "x",
    internalDate: "1e30",
    payload: { mimeType: "text/plain", body: { data: b64("ok") } },
  });
  assert.equal(fechaInvalida.fecha, new Date(0).toISOString());
});

test("valida etiqueta y límite de Gmail", () => {
  assert.equal(validarEtiquetaId("INBOX"), true);
  assert.equal(validarEtiquetaId("Label_123"), true);
  assert.equal(validarEtiquetaId("TODOS"), true);
  assert.equal(validarEtiquetaId("../x"), false);
  assert.equal(validarEtiquetaId(""), false);
  assert.equal(validarEtiquetaId("a".repeat(129)), false);

  assert.equal(normalizarLimiteGmail(undefined), 50);
  assert.equal(normalizarLimiteGmail(1), 1);
  assert.equal(normalizarLimiteGmail(100), 100);
  assert.throws(() => normalizarLimiteGmail(0), GmailError);
  assert.throws(() => normalizarLimiteGmail(101), GmailError);
});

test("reintenta 429 con backoff y devuelve GMAIL_RATE_LIMIT al agotar", async () => {
  limpiarCacheTokens();
  let llamadasEtiquetas = 0;
  const delays: number[] = [];

  const mock: FetchLike = async (input) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") return tokenOk();
    if (url.endsWith("/labels")) {
      llamadasEtiquetas += 1;
      return respuestaJson(429, { error: { message: "rate" } });
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  await conFetch(mock, async () => {
    await assert.rejects(
      () =>
        listarEtiquetas(CONFIG, {
          dormir: async (ms) => {
            delays.push(ms);
          },
        }),
      (error: unknown) => {
        assert.ok(error instanceof GmailError);
        assert.equal(error.code, "GMAIL_RATE_LIMIT");
        assert.equal(error.status, 429);
        return true;
      },
    );
  });

  assert.deepEqual(delays, [250, 750]);
  assert.equal(llamadasEtiquetas, 3);
});

test("un 429 seguido de éxito reintenta una vez", async () => {
  limpiarCacheTokens();
  let llamadasEtiquetas = 0;
  const delays: number[] = [];

  const mock: FetchLike = async (input) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") return tokenOk();
    if (url.endsWith("/labels")) {
      llamadasEtiquetas += 1;
      if (llamadasEtiquetas === 1) {
        return respuestaJson(429, { error: { message: "rate" } });
      }
      return respuestaJson(200, {
        labels: [
          {
            id: "INBOX",
            name: "INBOX",
            type: "system",
            messagesTotal: 120,
            messagesUnread: 3,
          },
        ],
      });
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  await conFetch(mock, async () => {
    const etiquetas = await listarEtiquetas(CONFIG, {
      dormir: async (ms) => {
        delays.push(ms);
      },
    });
    assert.equal(etiquetas.length, 1);
    assert.deepEqual(etiquetas[0], {
      id: "INBOX",
      nombre: "INBOX",
      tipo: "system",
      total: 120,
      noLeidos: 3,
    });
  });

  assert.deepEqual(delays, [250]);
  assert.equal(llamadasEtiquetas, 2);
});

test("ante 401 invalida caché, renueva token y reintenta una vez", async () => {
  limpiarCacheTokens();
  let llamadasToken = 0;
  let llamadasEtiquetas = 0;
  const autorizaciones: string[] = [];

  const mock: FetchLike = async (input, init) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      llamadasToken += 1;
      return tokenOk(`token-${llamadasToken}`);
    }
    if (url.endsWith("/labels")) {
      llamadasEtiquetas += 1;
      const headers = new Headers(init?.headers);
      autorizaciones.push(headers.get("Authorization") ?? "");
      if (llamadasEtiquetas === 1) {
        return respuestaJson(401, { error: { message: "unauthorized" } });
      }
      return respuestaJson(200, { labels: [] });
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  await conFetch(mock, async () => {
    const etiquetas = await listarEtiquetas(CONFIG);
    assert.deepEqual(etiquetas, []);
  });

  assert.equal(llamadasToken, 2);
  assert.equal(llamadasEtiquetas, 2);
  assert.deepEqual(autorizaciones, ["Bearer token-1", "Bearer token-2"]);
});

test("lista mensajes con labelIds, q, maxResults, omite 404 y marca truncado", async () => {
  limpiarCacheTokens();
  let urlLista = "";
  const mock: FetchLike = async (input) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") return tokenOk();
    if (url.includes("/messages?")) {
      urlLista = url;
      return respuestaJson(200, {
        messages: [{ id: "m1" }, { id: "m2" }, { id: "m3" }],
        nextPageToken: "siguiente",
      });
    }
    if (url.endsWith("/messages/m1?format=full")) {
      return respuestaJson(200, {
        id: "m1",
        internalDate: "1796051045000",
        payload: {
          mimeType: "text/plain",
          body: { data: b64("Hola") },
        },
      });
    }
    if (url.endsWith("/messages/m2?format=full")) {
      return respuestaJson(404, { error: { message: "not found" } });
    }
    if (url.endsWith("/messages/m3?format=full")) {
      return respuestaJson(200, {
        id: "m3",
        internalDate: "1796051046000",
        payload: {
          mimeType: "text/plain",
          body: { data: b64("Chau") },
        },
      });
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  await conFetch(mock, async () => {
    const resultado = await listarMensajes(CONFIG, {
      etiquetaId: "INBOX",
      desde: "2026-11-01",
      hasta: "2026-11-30",
      q: "sequía",
      limite: 50,
    });

    const params = new URL(urlLista).searchParams;
    assert.equal(params.get("labelIds"), "INBOX");
    assert.equal(params.get("maxResults"), "50");
    assert.equal(
      params.get("q"),
      "after:2026/11/01 before:2026/12/01 sequía",
    );

    assert.equal(resultado.etiqueta.id, "INBOX");
    assert.equal(resultado.mensajes.length, 2);
    assert.equal(resultado.total, 2);
    assert.equal(resultado.truncado, true);
    assert.equal(resultado.omitidos, 1);
    assert.deepEqual(
      resultado.mensajes.map((m) => m.id),
      ["m1", "m3"],
    );
  });
});

test("TODOS omite labelIds y respeta la concurrencia máxima de 5", async () => {
  limpiarCacheTokens();
  let urlLista = "";
  let activos = 0;
  let maxActivos = 0;

  const mock: FetchLike = async (input) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") return tokenOk();
    if (url.includes("/messages?")) {
      urlLista = url;
      return respuestaJson(200, {
        messages: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}` })),
      });
    }
    if (url.includes("/messages/m")) {
      activos += 1;
      maxActivos = Math.max(maxActivos, activos);
      await new Promise((resolve) => setTimeout(resolve, 5));
      activos -= 1;
      return respuestaJson(200, {
        id: "m",
        internalDate: "1796051045000",
        payload: { mimeType: "text/plain", body: { data: b64("ok") } },
      });
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  await conFetch(mock, async () => {
    const resultado = await listarMensajes(CONFIG, {
      etiquetaId: "TODOS",
      limite: 10,
    });
    assert.equal(resultado.mensajes.length, 10);
    assert.equal(new URL(urlLista).searchParams.has("labelIds"), false);
  });

  assert.ok(maxActivos <= 5, `concurrencia máxima observada: ${maxActivos}`);
});
