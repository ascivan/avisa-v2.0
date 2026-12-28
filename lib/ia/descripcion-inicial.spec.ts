import assert from "node:assert/strict";
import { test } from "node:test";

import { generarDescripcionInicial } from "./descripcion-inicial.ts";

test("descripción inicial determinista con título, acción y contexto", async () => {
  const resultado = await generarDescripcionInicial(
    {
      titulo: "Instalación de planta de tratamiento",
      accion: "Ejecutar la obra antes de diciembre",
      caso: "CS-2026-0001 — Conflicto por agua",
      mesa: "OAIPCS-001 — Mesa de agua",
      tematica: "Agua",
      unidad: "DIPFORPA",
      fuente: "Acta 01-2026",
      contexto: "Acuerdo asumido en la sesión de diálogo.",
      fuentes: [{ titulo: "Acta 01-2026", texto: "Contenido de la fuente" }],
    },
    { usarIa: false, ahora: new Date("2026-12-28T12:00:00.000Z") },
  );

  assert.match(resultado.descripcion, /Instalación de planta de tratamiento/);
  assert.match(resultado.descripcion, /Ejecutar la obra antes de diciembre/);
  assert.match(resultado.descripcion, /Caso: CS-2026-0001/);
  assert.match(resultado.descripcion, /Área responsable: DIPFORPA/);
  assert.match(resultado.descripcion, /Acta 01-2026/);
  assert.equal(resultado.modelo, "determinista");
  assert.equal(resultado.generadoEn, "2026-12-28T12:00:00.000Z");
  assert.deepEqual(resultado.fuentes, ["Acta 01-2026"]);
});

test("descripción inicial vacía cuando no hay datos", async () => {
  const resultado = await generarDescripcionInicial(
    {},
    { usarIa: false },
  );
  assert.equal(resultado.descripcion, "");
  assert.deepEqual(resultado.fuentes, []);
});

test("sin proveedor IA configurado usa el motor determinista", async () => {
  const resultado = await generarDescripcionInicial(
    { titulo: "Compromiso de prueba" },
    { env: {}, ahora: new Date("2026-12-28T00:00:00.000Z") },
  );
  assert.equal(resultado.descripcion, "Compromiso de prueba.");
  assert.equal(resultado.modelo, "determinista");
});
