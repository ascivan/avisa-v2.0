import assert from "node:assert/strict";
import { test } from "node:test";

import {
  esFechaValida,
  fechaEnLima,
  filtrarMensajesWaha,
  listarGrupos,
  listarMensajes,
  normalizarGrupo,
  normalizarGrupos,
  normalizarJid,
  normalizarLimite,
  normalizarMensaje,
  normalizarMensajes,
  validarGrupoId,
  WahaError,
  type FetchLike,
  type MensajeWaha,
} from "./waha.ts";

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

const CONFIG = {
  baseUrl: "http://localhost:3000/api/",
  session: "default",
  apiKey: "clave-waha",
};

test("construye URL y cabeceras de grupos", async () => {
  let url = "";
  let init: RequestInit | undefined;
  const fetchMock: FetchLike = async (input, options) => {
    url = String(input);
    init = options;
    return respuestaJson(200, [
      {
        id: "1203630@g.us",
        name: "Mesa de diálogo Piura",
        participants: [{ id: "1" }, { id: "2" }],
      },
    ]);
  };

  const grupos = await listarGrupos(CONFIG, fetchMock);

  assert.equal(url, "http://localhost:3000/api/default/groups");
  const headers = init?.headers as Record<string, string>;
  assert.equal(headers["X-Api-Key"], "clave-waha");
  assert.equal(headers.Accept, "application/json");
  assert.equal(init?.redirect, "manual");
  assert.ok(init?.signal instanceof AbortSignal);
  assert.deepEqual(grupos, [
    {
      id: "1203630@g.us",
      nombre: "Mesa de diálogo Piura",
      participantes: 2,
    },
  ]);
});

test("construye URL de mensajes con limit y downloadMedia=false", async () => {
  let url = "";
  const fetchMock: FetchLike = async (input) => {
    url = String(input);
    return respuestaJson(200, []);
  };

  const resultado = await listarMensajes(
    CONFIG,
    { grupoId: "1203630", limite: 100 },
    fetchMock,
  );

  assert.equal(
    url,
    "http://localhost:3000/api/default/chats/1203630%40g.us/messages?limit=100&downloadMedia=false",
  );
  assert.equal(resultado.grupo.id, "1203630@g.us");
  assert.equal(resultado.total, 0);
  assert.equal(resultado.truncado, false);
});

test("normaliza grupos y mensajes", () => {
  assert.equal(normalizarJid("1203630"), "1203630@g.us");
  assert.equal(normalizarJid("1203630@g.us"), "1203630@g.us");

  assert.deepEqual(normalizarGrupo({ id: "123", subject: "Asunto" }), {
    id: "123@g.us",
    nombre: "Asunto",
    participantes: null,
  });
  assert.deepEqual(normalizarGrupo({ id: "123@g.us" }), {
    id: "123@g.us",
    nombre: "Grupo sin nombre",
    participantes: null,
  });
  assert.deepEqual(
    normalizarGrupos([{ id: "123", name: "Mesa", participants: [] }]),
    [{ id: "123@g.us", nombre: "Mesa", participantes: 0 }],
  );

  const timestamp = 1796051045;
  const mensaje = normalizarMensaje({
    id: "m1",
    timestamp,
    participant: "51999888777@c.us",
    _data: { notifyName: "Juan Pérez" },
    body: "",
    hasMedia: true,
    type: "image",
  });
  assert.ok(mensaje);
  assert.equal(mensaje.id, "m1");
  assert.equal(mensaje.fecha, new Date(timestamp * 1000).toISOString());
  assert.equal(mensaje.autor, "Juan Pérez");
  assert.equal(mensaje.autorId, "51999888777@c.us");
  assert.equal(mensaje.texto, "[media: image]");
  assert.equal(mensaje.tieneMedia, true);
  assert.equal(mensaje.tipo, "image");

  const texto = normalizarMensaje({
    id: "m2",
    timestamp,
    from: "51999000000@c.us",
    body: "Se confirma la reunión",
    hasMedia: false,
  });
  assert.ok(texto);
  assert.equal(texto.autor, "51999000000@c.us");
  assert.equal(texto.autorId, "51999000000@c.us");
  assert.equal(texto.texto, "Se confirma la reunión");
  assert.equal(texto.tipo, "chat");
  assert.equal(normalizarMensajes([]).length, 0);

  assert.equal(normalizarMensaje({ id: "x", timestamp: 0 }), null);
  assert.equal(normalizarMensaje({ id: "x", timestamp: 1e20 }), null);
  assert.equal(normalizarMensaje({ timestamp: 1796051045 }), null);
  assert.equal(normalizarGrupo(null), null);
  assert.equal(normalizarGrupo({ name: "sin id" }), null);
  assert.throws(() => normalizarGrupos("no-es-lista"), WahaError);
  assert.throws(() => normalizarMensajes({}), WahaError);
});

test("filtra por fecha en America/Lima y por q sin tildes ni mayúsculas", () => {
  const mensajes: MensajeWaha[] = [
    {
      id: "a",
      fecha: "2026-11-30T02:00:00.000Z", // 2026-11-29 21:00 en Lima
      autor: "A",
      autorId: "a",
      texto: "Sequía en Piura",
      tieneMedia: false,
      tipo: "chat",
    },
    {
      id: "b",
      fecha: "2026-11-30T15:04:05.000Z", // 2026-11-30 10:04 en Lima
      autor: "B",
      autorId: "b",
      texto: "SEQUÍA y escasez",
      tieneMedia: false,
      tipo: "chat",
    },
    {
      id: "c",
      fecha: "2026-12-01T03:00:00.000Z", // 2026-11-30 22:00 en Lima
      autor: "C",
      autorId: "c",
      texto: "Reunión de mañana",
      tieneMedia: false,
      tipo: "chat",
    },
    {
      id: "d",
      fecha: "2026-12-01T06:00:00.000Z", // 2026-12-01 01:00 en Lima
      autor: "D",
      autorId: "d",
      texto: "Sequía",
      tieneMedia: false,
      tipo: "chat",
    },
  ];

  assert.equal(fechaEnLima("2026-11-30T02:00:00.000Z"), "2026-11-29");
  assert.equal(fechaEnLima("2026-11-30T15:04:05.000Z"), "2026-11-30");

  const porFecha = filtrarMensajesWaha(mensajes, {
    desde: "2026-11-30",
    hasta: "2026-11-30",
    orden: "asc",
  });
  assert.deepEqual(
    porFecha.map((m) => m.id),
    ["b", "c"],
  );

  const porTexto = filtrarMensajesWaha(mensajes, {
    q: "sequia",
    orden: "desc",
  });
  assert.deepEqual(
    porTexto.map((m) => m.id),
    ["d", "b", "a"],
  );
});

test("mapea errores de WAHA", async () => {
  const casos: Array<{
    status: number;
    headers?: Record<string, string>;
    code: string;
    http: number;
  }> = [
    { status: 401, code: "WAHA_AUTH", http: 502 },
    { status: 403, code: "WAHA_AUTH", http: 502 },
    { status: 429, code: "WAHA_RATE_LIMIT", http: 429 },
    { status: 500, code: "WAHA_ERROR", http: 502 },
  ];

  for (const caso of casos) {
    const fetchMock: FetchLike = async () =>
      respuestaJson(caso.status, { error: "x" }, caso.headers);
    await assert.rejects(
      () => listarGrupos(CONFIG, fetchMock),
      (error: unknown) => {
        assert.ok(error instanceof WahaError);
        assert.equal(error.code, caso.code);
        assert.equal(error.status, caso.http);
        return true;
      },
    );
  }

  const fetch404: FetchLike = async () => respuestaJson(404, {});
  await assert.rejects(
    () => listarMensajes(CONFIG, { grupoId: "1203630" }, fetch404),
    (error: unknown) => {
      assert.ok(error instanceof WahaError);
      assert.equal(error.code, "GRUPO_NO_ENCONTRADO");
      assert.equal(error.status, 404);
      return true;
    },
  );

  const fetchTimeout: FetchLike = async () => {
    const error = new Error("timeout");
    error.name = "TimeoutError";
    throw error;
  };
  await assert.rejects(
    () => listarGrupos(CONFIG, fetchTimeout),
    (error: unknown) => {
      assert.ok(error instanceof WahaError);
      assert.equal(error.code, "WAHA_TIMEOUT");
      assert.equal(error.status, 504);
      return true;
    },
  );

  const fetchRed: FetchLike = async () => {
    throw new Error("ECONNREFUSED");
  };
  await assert.rejects(
    () => listarGrupos(CONFIG, fetchRed),
    (error: unknown) => {
      assert.ok(error instanceof WahaError);
      assert.equal(error.code, "WAHA_ERROR");
      assert.equal(error.status, 502);
      return true;
    },
  );
});

test("respeta Retry-After en 429", async () => {
  const fetchMock: FetchLike = async () =>
    respuestaJson(429, {}, { "retry-after": "7" });
  await assert.rejects(
    () => listarGrupos(CONFIG, fetchMock),
    (error: unknown) => {
      assert.ok(error instanceof WahaError);
      assert.equal(error.code, "WAHA_RATE_LIMIT");
      assert.equal(error.retryAfter, 7);
      return true;
    },
  );
});

test("valida grupo, fechas y límite; marca truncado al alcanzar el límite", async () => {
  assert.equal(validarGrupoId("1203630"), true);
  assert.equal(validarGrupoId("1203630@g.us"), true);
  assert.equal(validarGrupoId("1203630@c.us"), false);
  assert.equal(validarGrupoId(""), false);
  assert.equal(validarGrupoId("a".repeat(129)), false);

  assert.equal(esFechaValida("2026-11-30"), true);
  assert.equal(esFechaValida("2026-02-30"), false);
  assert.equal(esFechaValida("30-11-2026"), false);

  assert.equal(normalizarLimite(undefined), 200);
  assert.equal(normalizarLimite(1), 1);
  assert.equal(normalizarLimite(500), 500);
  assert.throws(() => normalizarLimite(0), WahaError);
  assert.throws(() => normalizarLimite(501), WahaError);

  const fetchMock: FetchLike = async () =>
    respuestaJson(200, [
      { id: "m1", timestamp: 1796051045, body: "uno" },
      { id: "m2", timestamp: 1796051046, body: "dos" },
    ]);
  const resultado = await listarMensajes(
    CONFIG,
    { grupoId: "1203630", limite: 2 },
    fetchMock,
  );
  assert.equal(resultado.truncado, true);
  assert.equal(resultado.total, 2);

  await assert.rejects(
    () => listarMensajes(CONFIG, { grupoId: "1203630@c.us" }, fetchMock),
    (error: unknown) => {
      assert.ok(error instanceof WahaError);
      assert.equal(error.code, "PARAMETRO_INVALIDO");
      assert.equal(error.status, 400);
      return true;
    },
  );
});
