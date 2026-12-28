import assert from "node:assert/strict";
import { test } from "node:test";

import {
  diffCampos,
  diffLineas,
  diffPalabras,
  diffTexto,
  normalizarTextoDiff,
} from "./diff.ts";

test("diffTexto sin cambios y textos vacíos", () => {
  const igual = diffTexto("Texto igual", "Texto igual");
  assert.equal(igual.cambio, false);
  assert.equal(igual.resumen, "Sin cambios");
  assert.deepEqual(igual.cambios, []);

  const vacioAAgregado = diffTexto("", "Nuevo texto");
  assert.equal(vacioAAgregado.cambio, true);
  assert.ok(vacioAAgregado.agregados > 0);
  assert.equal(vacioAAgregado.eliminados, 0);

  const agregadoAVacio = diffTexto("Texto previo", "");
  assert.equal(agregadoAVacio.cambio, true);
  assert.ok(agregadoAVacio.eliminados > 0);
  assert.equal(agregadoAVacio.agregados, 0);

  assert.equal(normalizarTextoDiff(null), "");
  assert.equal(normalizarTextoDiff("  hola  \r\n"), "hola");
});

test("diffTexto por palabras en una sola línea", () => {
  const resultado = diffTexto(
    "El área reportó avance parcial del compromiso",
    "El área reportó avance total del compromiso",
  );
  assert.equal(resultado.cambio, true);
  assert.ok(resultado.cambios.some((cambio) => cambio.tipo === "eliminado"));
  assert.ok(resultado.cambios.some((cambio) => cambio.tipo === "agregado"));
  assert.match(resultado.resumen, /agregado|eliminado/);
});

test("diffTexto por líneas en textos multilínea", () => {
  const anterior = "Línea uno\nLínea dos\nLínea tres";
  const propuesto = "Línea uno\nLínea dos modificada\nLínea tres";
  const resultado = diffTexto(anterior, propuesto);
  assert.equal(resultado.cambio, true);
  assert.ok(resultado.cambios.length >= 2);

  const lineas = diffLineas(anterior, propuesto);
  assert.equal(lineas.length, 4);
  assert.equal(lineas[0].tipo, "igual");
  assert.ok(lineas.some((linea) => linea.tipo === "eliminado"));
  assert.ok(lineas.some((linea) => linea.tipo === "agregado"));
});

test("diffPalabras agrupa tokens consecutivos y soporta Unicode", () => {
  const cambios = diffPalabras(
    "Reunión con ñandú y águila",
    "Reunión con ñandú y cóndor",
  );
  assert.ok(cambios.some((cambio) => cambio.tipo === "igual"));
  assert.ok(cambios.some((cambio) => cambio.tipo === "eliminado"));
  assert.ok(cambios.some((cambio) => cambio.tipo === "agregado"));

  const unicode = diffTexto("Informe: año 2026 — Perú", "Informe: año 2027 — Perú");
  assert.equal(unicode.cambio, true);
  assert.ok(unicode.cambios.length > 0);
});

test("diffTexto con textos largos no se cuelga", () => {
  const lineas = Array.from({ length: 1500 }, (_, indice) => `Línea ${indice}`);
  const anterior = lineas.join("\n");
  const propuesto = [...lineas.slice(0, 750), "Línea intermedia nueva", ...lineas.slice(751)].join("\n");
  const resultado = diffTexto(anterior, propuesto);
  assert.equal(resultado.cambio, true);
  assert.ok(resultado.cambios.length > 0);
});

test("diffCampos devuelve solo campos cambiados por defecto", () => {
  const resultado = diffCampos(
    {
      descripcionActual: "Avance parcial",
      climaSocial: "alineado",
      fuenteActualizacion: "Oficio 1",
    },
    {
      descripcionActual: "Avance total",
      climaSocial: "alineado",
      fuenteActualizacion: "Oficio 2",
    },
  );
  assert.equal(resultado.cambio, true);
  assert.deepEqual(
    resultado.campos.map((campo) => campo.campo).sort(),
    ["descripcionActual", "fuenteActualizacion"],
  );
  assert.match(resultado.resumen, /2 campos modificados/);

  const conIguales = diffCampos(
    { a: "1", b: "2" },
    { a: "1", b: "3" },
    { incluirIguales: true },
  );
  assert.equal(conIguales.campos.length, 2);
  assert.equal(conIguales.campos.find((campo) => campo.campo === "a")?.cambio, false);

  const sinCambios = diffCampos({ a: "1" }, { a: "1" });
  assert.equal(sinCambios.cambio, false);
  assert.equal(sinCambios.resumen, "Sin cambios");
  assert.deepEqual(sinCambios.campos, []);
});
