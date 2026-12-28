import assert from "node:assert/strict";
import { test } from "node:test";

import {
  EXTENSION_INCLUDE_FLAGS,
  PUBLIC_FEATURE_FLAG_KEYS,
  featureFlagActivo,
  filtrarFlagsPublicos,
  includeExtensionHabilitado,
  resolverIncludesExtension,
} from "./feature-flags-reglas.ts";
import { FEATURE_FLAG_DEFAULTS } from "./feature-flags-defaults.ts";

const TODOS_LOS_INCLUDES = Object.keys(EXTENSION_INCLUDE_FLAGS);

test("featureFlagActivo: sólo false explícito desactiva", () => {
  assert.equal(featureFlagActivo({}, "ia_chat"), true);
  assert.equal(featureFlagActivo({ ia_chat: true }, "ia_chat"), true);
  assert.equal(featureFlagActivo({ ia_chat: false }, "ia_chat"), false);
});

test("cada include de extensión respeta su flag apagado", () => {
  for (const [include, flag] of Object.entries(EXTENSION_INCLUDE_FLAGS)) {
    assert.equal(
      includeExtensionHabilitado({ [flag]: false }, include),
      false,
      `${include} debe deshabilitarse con ${flag}=false`,
    );
    assert.equal(
      includeExtensionHabilitado({ [flag]: true }, include),
      true,
      `${include} debe habilitarse con ${flag}=true`,
    );
  }
  assert.equal(includeExtensionHabilitado({}, "hitos"), true);
});

test("resolverIncludesExtension degrada cada extensión sin afectar a las demás", () => {
  const flagsUnicos = Array.from(new Set(Object.values(EXTENSION_INCLUDE_FLAGS)));
  for (const flagApagado of flagsUnicos) {
    const mapa: Record<string, boolean> = {};
    for (const flag of flagsUnicos) mapa[flag] = flag !== flagApagado;
    const habilitados = resolverIncludesExtension(mapa, [
      ...TODOS_LOS_INCLUDES,
      "hitos",
      "vinculos",
    ]);
    for (const [include, flag] of Object.entries(EXTENSION_INCLUDE_FLAGS)) {
      assert.equal(
        habilitados.has(include),
        flag !== flagApagado,
        `con ${flagApagado}=false, ${include} (${flag})`,
      );
    }
    assert.equal(habilitados.has("hitos"), true);
    assert.equal(habilitados.has("vinculos"), true);
  }
});

test("flags públicos: sólo las claves permitidas", () => {
  assert.deepEqual(
    [...PUBLIC_FEATURE_FLAG_KEYS].sort(),
    ["formulario_minimo", "percepcion_actores", "rendicion_cuentas"],
  );
  const flags = FEATURE_FLAG_DEFAULTS.map((flag) => ({
    clave: flag.clave,
    activo: flag.activo,
  }));
  const publicos = filtrarFlagsPublicos(flags);
  assert.deepEqual(
    publicos.map((flag) => flag.clave).sort(),
    ["formulario_minimo", "percepcion_actores", "rendicion_cuentas"],
  );
  assert.ok(publicos.every((flag) => flag.activo));
});

test("flujo_interno existe como extensión activa por defecto", () => {
  const flag = FEATURE_FLAG_DEFAULTS.find(
    (item) => item.clave === "flujo_interno",
  );
  assert.ok(flag);
  assert.equal(flag.activo, true);
  assert.equal(flag.esExtension, true);
});
