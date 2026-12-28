import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ConfigInvalidaError,
  calcularFaltantes,
  calcularOrigen,
  construirConfigPublica,
  enmascararSecreto,
  pistaDeSecreto,
  resolverConfiguracion,
  validarBaseUrl,
  validarCuerpoConfig,
  validarSession,
  validarUserId,
  type ConfigBd,
} from "./config.ts";

function configBdVacia(): ConfigBd {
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

test("resolverConfiguracion prioriza BD sobre entorno y calcula origen y faltantes", () => {
  const bd = configBdVacia();
  bd.whatsapp = {
    baseUrl: "http://bd.example/api/",
    session: "sesion-bd",
    apiKey: "bd-secret-1234",
    apiKeyPista: "1234",
    apiKeyConfigurada: true,
  };
  bd.correo = {
    clientId: null,
    clientSecret: null,
    clientSecretPista: null,
    clientSecretConfigurado: false,
    refreshToken: null,
    refreshTokenPista: null,
    refreshTokenConfigurado: false,
    userId: "me",
  };

  const resuelta = resolverConfiguracion(bd, {
    WAHA_URL: "http://env.example/api",
    WAHA_SESSION: "sesion-env",
    WAHA_API_KEY: "env-secret-9999",
    GOOGLE_CLIENT_ID: "env-client-id",
    GOOGLE_CLIENT_SECRET: "env-client-secret-9f2a",
  });

  assert.equal(resuelta.whatsapp.baseUrl, "http://bd.example/api");
  assert.equal(resuelta.whatsapp.session, "sesion-bd");
  assert.equal(resuelta.whatsapp.apiKey, "bd-secret-1234");
  assert.equal(resuelta.whatsapp.origen, "bd");
  assert.deepEqual(resuelta.whatsapp.faltantes, []);
  assert.equal(resuelta.whatsapp.configurado, true);

  assert.equal(resuelta.correo.clientId, "env-client-id");
  assert.equal(resuelta.correo.clientSecret, "env-client-secret-9f2a");
  assert.equal(resuelta.correo.refreshToken, null);
  assert.equal(resuelta.correo.userId, "me");
  assert.equal(resuelta.correo.origen, "entorno");
  assert.deepEqual(resuelta.correo.faltantes, ["GOOGLE_REFRESH_TOKEN"]);
  assert.equal(resuelta.correo.configurado, false);
});

test("resolverConfiguracion marca origen mixto cuando combina BD y entorno", () => {
  const bd = configBdVacia();
  bd.whatsapp.baseUrl = "http://bd.example/api";
  bd.whatsapp.session = "default";
  const resuelta = resolverConfiguracion(bd, {
    WAHA_API_KEY: "env-secret-1234",
  });
  assert.equal(resuelta.whatsapp.origen, "mixto");
  assert.equal(resuelta.whatsapp.configurado, true);
});

test("con secreto en BD, la lectura pública no cae al secreto de entorno", () => {
  const bd = configBdVacia();
  bd.whatsapp.apiKeyConfigurada = true;
  bd.whatsapp.apiKeyPista = "1234";

  const resuelta = resolverConfiguracion(bd, {
    WAHA_API_KEY: "env-secret-9999",
  });

  assert.equal(resuelta.whatsapp.apiKey, null);
  assert.equal(resuelta.whatsapp.apiKeyConfigurada, true);
  assert.equal(resuelta.whatsapp.apiKeyPista, "1234");
  assert.equal(resuelta.whatsapp.fuentes.apiKey, "bd");
});

test("calcularOrigen y calcularFaltantes", () => {
  assert.equal(calcularOrigen([]), "ninguno");
  assert.equal(calcularOrigen([null, undefined]), "ninguno");
  assert.equal(calcularOrigen(["bd", "bd"]), "bd");
  assert.equal(calcularOrigen(["entorno"]), "entorno");
  assert.equal(calcularOrigen(["bd", "entorno"]), "mixto");

  assert.deepEqual(
    calcularFaltantes("whatsapp", {
      baseUrl: null,
      session: null,
      apiKeyConfigurada: false,
    }),
    ["WAHA_URL", "WAHA_SESSION", "WAHA_API_KEY"],
  );
  assert.deepEqual(
    calcularFaltantes("correo", {
      clientId: "id",
      clientSecretConfigurado: true,
      refreshTokenConfigurado: false,
    }),
    ["GOOGLE_REFRESH_TOKEN"],
  );
});

test("enmascararSecreto y pistaDeSecreto", () => {
  assert.equal(enmascararSecreto("secreto1234", "1234"), "••••1234");
  assert.equal(enmascararSecreto("secreto1234", null), "••••1234");
  assert.equal(enmascararSecreto("abc", null), "••••");
  assert.equal(enmascararSecreto("abcd", null), "••••");
  assert.equal(enmascararSecreto("abcde", null), "••••bcde");
  assert.equal(enmascararSecreto(null, "9f2a"), "••••9f2a");
  assert.equal(enmascararSecreto(null, null), null);

  assert.equal(pistaDeSecreto("1234"), null);
  assert.equal(pistaDeSecreto("12345"), "2345");
  assert.equal(pistaDeSecreto("abcdef"), "cdef");
  assert.equal(pistaDeSecreto("abc"), null);
  assert.equal(pistaDeSecreto(""), null);
});

test("un secreto de 4 caracteres nunca se revela completo en la config pública", () => {
  const bd = configBdVacia();
  bd.whatsapp.apiKey = "abcd";
  bd.whatsapp.apiKeyPista = null;
  bd.whatsapp.apiKeyConfigurada = true;

  const publica = construirConfigPublica(resolverConfiguracion(bd, {}));
  assert.equal(publica.whatsapp.apiKey.enmascarada, "••••");
  assert.ok(!JSON.stringify(publica).includes("abcd"));
});

test("construirConfigPublica nunca expone secretos completos", () => {
  const bd = configBdVacia();
  bd.whatsapp = {
    baseUrl: "http://localhost:3000/api",
    session: "default",
    apiKey: "super-secret-1234",
    apiKeyPista: "1234",
    apiKeyConfigurada: true,
  };
  bd.correo = {
    clientId: "client-id.apps.googleusercontent.com",
    clientSecret: "client-secret-9f2a",
    clientSecretPista: "9f2a",
    clientSecretConfigurado: true,
    refreshToken: "refresh-token-abcd",
    refreshTokenPista: "abcd",
    refreshTokenConfigurado: true,
    userId: "me",
  };

  const publica = construirConfigPublica(resolverConfiguracion(bd, {}));
  const serializado = JSON.stringify(publica);

  assert.equal(publica.whatsapp.apiKey.enmascarada, "••••1234");
  assert.equal(publica.correo.clientSecret.enmascarado, "••••9f2a");
  assert.equal(publica.correo.refreshToken.enmascarado, "••••abcd");
  assert.equal(publica.correo.clientId, "client-id.apps.googleusercontent.com");
  assert.ok(!serializado.includes("super-secret-1234"));
  assert.ok(!serializado.includes("client-secret-9f2a"));
  assert.ok(!serializado.includes("refresh-token-abcd"));
});

test("validarBaseUrl, validarSession y validarUserId", () => {
  assert.equal(validarBaseUrl("http://localhost:3000/api"), true);
  assert.equal(validarBaseUrl("https://waha.example.com/api"), true);
  assert.equal(validarBaseUrl("ftp://waha.example.com/api"), false);
  assert.equal(validarBaseUrl("http://user:pass@waha.example.com/api"), false);
  assert.equal(validarBaseUrl("http://waha.example.com/api?x=1"), false);
  assert.equal(validarBaseUrl("http://waha.example.com/api#frag"), false);
  assert.equal(validarBaseUrl(""), false);
  assert.equal(validarBaseUrl("no es url"), false);

  assert.equal(validarSession("default"), true);
  assert.equal(validarSession("mi_sesion-1"), true);
  assert.equal(validarSession(""), false);
  assert.equal(validarSession("con espacio"), false);
  assert.equal(validarSession("a".repeat(65)), false);
  assert.equal(validarSession("a/b"), false);

  assert.equal(validarUserId("me"), true);
  assert.equal(validarUserId("juan@ejemplo.gob.pe"), true);
  assert.equal(validarUserId(""), false);
  assert.equal(validarUserId("juan"), false);
  assert.equal(validarUserId("a@b"), false);
  assert.equal(validarUserId("a b@c.com"), false);
});

test("validarCuerpoConfig distingue omitido, borrar y reemplazar", () => {
  const patch = validarCuerpoConfig({
    whatsapp: {
      baseUrl: "http://localhost:3000/api/",
      session: "default",
      apiKey: "nueva-clave",
    },
    correo: {
      userId: "",
      refreshToken: null,
    },
  });

  assert.equal(patch.whatsapp.baseUrl, "http://localhost:3000/api");
  assert.equal(patch.whatsapp.session, "default");
  assert.equal(patch.whatsapp.apiKey, "nueva-clave");
  assert.equal(patch.correo.userId, null);
  assert.equal(patch.correo.refreshToken, null);
  assert.equal(patch.correo.clientId, undefined);

  assert.throws(
    () => validarCuerpoConfig({ whatsapp: { baseUrl: "ftp://x" } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ whatsapp: { session: "con espacio" } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ correo: { userId: "no-es-correo" } }),
    ConfigInvalidaError,
  );
  assert.throws(() => validarCuerpoConfig([]), ConfigInvalidaError);
});

test("validarCuerpoConfig respeta los máximos del backend", () => {
  const prefijo = "https://waha.example.com/";
  const ok = validarCuerpoConfig({
    whatsapp: {
      baseUrl: `${prefijo}${"a".repeat(512 - prefijo.length)}`,
      session: "a".repeat(64),
      apiKey: "k".repeat(512),
    },
    correo: {
      clientId: "c".repeat(256),
      clientSecret: "s".repeat(512),
      refreshToken: "r".repeat(2048),
      userId: `${"a".repeat(314)}@x.com`,
    },
  });
  assert.equal(ok.whatsapp.baseUrl?.length, 512);
  assert.equal(ok.whatsapp.session?.length, 64);
  assert.equal(ok.whatsapp.apiKey?.length, 512);
  assert.equal(ok.correo.clientId?.length, 256);
  assert.equal(ok.correo.clientSecret?.length, 512);
  assert.equal(ok.correo.refreshToken?.length, 2048);
  assert.equal(ok.correo.userId?.length, 320);

  assert.throws(
    () =>
      validarCuerpoConfig({
        whatsapp: {
          baseUrl: `${prefijo}${"a".repeat(513 - prefijo.length)}`,
        },
      }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ whatsapp: { session: "a".repeat(65) } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ whatsapp: { apiKey: "k".repeat(513) } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ correo: { clientId: "c".repeat(257) } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ correo: { clientSecret: "s".repeat(513) } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () => validarCuerpoConfig({ correo: { refreshToken: "r".repeat(2049) } }),
    ConfigInvalidaError,
  );
  assert.throws(
    () =>
      validarCuerpoConfig({
        correo: { userId: `${"a".repeat(315)}@x.com` },
      }),
    ConfigInvalidaError,
  );
});
