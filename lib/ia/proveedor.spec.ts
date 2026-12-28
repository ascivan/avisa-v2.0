import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MODELO_DETERMINISTA,
  leerConfigProveedorIa,
  parsearJsonIa,
  proveedorIaDisponible,
} from "./proveedor.ts";

test("proveedor IA no configurado usa determinista", () => {
  assert.equal(leerConfigProveedorIa({}), null);
  assert.equal(proveedorIaDisponible({}), false);
  assert.equal(MODELO_DETERMINISTA, "determinista");
});

test("proveedor IA se activa solo con configuración explícita", () => {
  const config = leerConfigProveedorIa({
    AVISA_IA_API_KEY: "clave-prueba",
    AVISA_IA_MODELO: "modelo-x",
    AVISA_IA_BASE_URL: "https://ia.example/v1/",
  });
  assert.ok(config);
  assert.equal(config.modelo, "modelo-x");
  assert.equal(config.baseUrl, "https://ia.example/v1");
  assert.equal(proveedorIaDisponible({ AVISA_IA_API_KEY: "clave" }), true);

  assert.equal(
    leerConfigProveedorIa({
      AVISA_IA_API_KEY: "clave",
      AVISA_IA_DETERMINISTA: "1",
    }),
    null,
  );
  assert.equal(
    leerConfigProveedorIa({
      AVISA_IA_API_KEY: "clave",
      AVISA_IA_HABILITADA: "0",
    }),
    null,
  );
});

test("parsearJsonIa tolera cercas de código y texto alrededor", () => {
  assert.deepEqual(parsearJsonIa('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parsearJsonIa('Respuesta: {"a":2} fin'), { a: 2 });
  assert.equal(parsearJsonIa("no es json"), null);
});
