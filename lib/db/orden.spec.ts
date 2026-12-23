import assert from "node:assert/strict";
import { test } from "node:test";

import { parsearOrden, parsearOrdenLegado } from "./orden.ts";

const COLUMNAS: Record<string, string> = {
  nombre: "a.nombre",
  fecha: "a.fecha",
  estado: "a.estado",
  prioridad: "a.prioridad",
  codigo: "a.codigo",
};

test("un solo nivel asc y desc", () => {
  assert.equal(
    parsearOrden("nombre:asc", COLUMNAS, "a.id asc"),
    "a.nombre asc nulls last",
  );
  assert.equal(
    parsearOrden("fecha:desc", COLUMNAS, "a.id asc"),
    "a.fecha desc nulls last",
  );
});

test("varios niveles separados por coma", () => {
  assert.equal(
    parsearOrden("nombre:asc,fecha:desc", COLUMNAS, "a.id asc"),
    "a.nombre asc nulls last, a.fecha desc nulls last",
  );
});

test("ignora columnas desconocidas y usa el defecto si no queda ninguna", () => {
  assert.equal(
    parsearOrden("desconocida:asc,nombre:desc", COLUMNAS, "a.id asc"),
    "a.nombre desc nulls last",
  );
  assert.equal(
    parsearOrden("desconocida:asc,otra:desc", COLUMNAS, "a.id asc"),
    "a.id asc",
  );
});

test("deduplica columnas repetidas", () => {
  assert.equal(
    parsearOrden("nombre:asc,nombre:desc,fecha:asc", COLUMNAS, "a.id asc"),
    "a.nombre asc nulls last, a.fecha asc nulls last",
  );
});

test("respeta el tope de niveles", () => {
  assert.equal(
    parsearOrden(
      "nombre:asc,fecha:desc,estado:asc,prioridad:desc,codigo:asc",
      COLUMNAS,
      "a.id asc",
    ),
    "a.nombre asc nulls last, a.fecha desc nulls last, a.estado asc nulls last, a.prioridad desc nulls last",
  );
  assert.equal(
    parsearOrden("nombre:asc,fecha:desc,estado:asc", COLUMNAS, "a.id asc", {
      maxNiveles: 2,
    }),
    "a.nombre asc nulls last, a.fecha desc nulls last",
  );
});

test("añade el desempate una sola vez sólo si hay niveles válidos", () => {
  assert.equal(
    parsearOrden("nombre:asc,fecha:desc", COLUMNAS, "a.id asc", {
      desempate: "a.id asc",
    }),
    "a.nombre asc nulls last, a.fecha desc nulls last, a.id asc",
  );
  assert.equal(
    parsearOrden("desconocida:asc", COLUMNAS, "a.id asc", {
      desempate: "a.id asc",
    }),
    "a.id asc",
  );
  assert.equal(
    parsearOrden(undefined, COLUMNAS, "a.id asc", { desempate: "a.id asc" }),
    "a.id asc",
  );
});

test("conserva intacta una expresión opaca con comas", () => {
  const columnas = {
    complejo: "coalesce(a.nombre, b.nombre, 'x,y')",
    otro: "a.otro",
  };
  assert.equal(
    parsearOrden("complejo:desc,otro:asc", columnas, "a.id asc"),
    "coalesce(a.nombre, b.nombre, 'x,y') desc nulls last, a.otro asc nulls last",
  );
});

test("parsearOrdenLegado devuelve el legado exacto y delega el resto", () => {
  const legado = {
    recent: "a.fecha desc nulls last, a.id asc",
  };
  assert.equal(
    parsearOrdenLegado("recent", COLUMNAS, legado, "a.id asc", {
      desempate: "a.id asc",
    }),
    "a.fecha desc nulls last, a.id asc",
  );
  assert.equal(
    parsearOrdenLegado("nombre:asc,fecha:desc", COLUMNAS, legado, "a.id asc", {
      desempate: "a.id asc",
    }),
    "a.nombre asc nulls last, a.fecha desc nulls last, a.id asc",
  );
});

test("devuelve el defecto cuando sort está vacío", () => {
  assert.equal(parsearOrden("", COLUMNAS, "a.id asc"), "a.id asc");
  assert.equal(parsearOrden("   ", COLUMNAS, "a.id asc"), "a.id asc");
  assert.equal(parsearOrden(undefined, COLUMNAS, "a.id asc"), "a.id asc");
});
