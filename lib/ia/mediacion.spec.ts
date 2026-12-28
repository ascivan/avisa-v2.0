import assert from "node:assert/strict";
import { test } from "node:test";

import {
  calcularDiscrepancias,
  extraerIntereses,
  prepararMediacion,
  proponerPreguntas,
  proponerSintesis,
  type PropuestaMediacion,
} from "./mediacion.ts";

function propuesta(
  parcial: Partial<PropuestaMediacion> & { id: string },
): PropuestaMediacion {
  return {
    area: "DCI",
    texto: null,
    propuesta: null,
    fuente: null,
    fecha: null,
    ...parcial,
  };
}

test("calcularDiscrepancias lista versiones por campo", () => {
  const propuestas = [
    propuesta({
      id: "p1",
      area: "DCI",
      texto: "Se entregó el informe técnico en diciembre.",
      fuente: "Oficio 123-2026",
      fecha: "2026-12-20",
    }),
    propuesta({
      id: "p2",
      area: "DAM",
      texto: "El informe técnico está en revisión y aún no se entrega.",
      fuente: null,
      fecha: "2026-12-21",
    }),
  ];
  const discrepancias = calcularDiscrepancias(propuestas);
  assert.equal(discrepancias.length, 1);
  assert.equal(discrepancias[0].campo, "descripcionActual");
  assert.equal(discrepancias[0].versiones.length, 2);
  assert.equal(discrepancias[0].versiones[0].area, "DCI");
  assert.equal(discrepancias[0].versiones[1].area, "DAM");
});

test("extraerIntereses detecta restricción e interés por frases clave", () => {
  const intereses = extraerIntereses([
    propuesta({
      id: "p1",
      area: "DCI",
      texto: "No podemos cerrar el hito sin presupuesto. Buscamos reconocer el avance parcial.",
      fuente: "Oficio 123",
      fecha: "2026-12-20",
    }),
    propuesta({
      id: "p2",
      area: "DAM",
      texto: "La versión está lista.",
    }),
  ]);

  assert.equal(intereses.length, 2);
  assert.match(intereses[0].restriccion, /sin presupuesto/i);
  assert.match(intereses[0].interes, /reconocer/i);
  assert.equal(intereses[0].area, "DCI");
  assert.equal(intereses[0].propuestaId, "p1");
  assert.match(intereses[1].restriccion, /Sin restricción explícita/i);
  assert.match(intereses[1].interes, /Defender la versión propuesta por DAM/i);
});

test("proponerPreguntas devuelve 2 o 3 preguntas concretas", () => {
  const propuestas = [
    propuesta({ id: "p1", area: "DCI", texto: "Avance parcial." }),
    propuesta({ id: "p2", area: "DAM", texto: "Sin avance." }),
  ];
  const discrepancias = calcularDiscrepancias(propuestas);
  const intereses = extraerIntereses(propuestas);
  const preguntas = proponerPreguntas(discrepancias, intereses, propuestas);
  assert.ok(preguntas.length >= 2 && preguntas.length <= 3);
  assert.ok(preguntas.some((pregunta) => pregunta.includes("DCI")));
  assert.ok(preguntas.some((pregunta) => pregunta.includes("DAM")));
});

test("proponerSintesis prioriza la versión con fuente y agrega aporte", () => {
  const propuestas = [
    propuesta({
      id: "p1",
      area: "DCI",
      texto: "Se entregó el informe técnico.",
      fuente: "Oficio 123-2026",
      fecha: "2026-12-20",
    }),
    propuesta({
      id: "p2",
      area: "DAM",
      texto: "El informe está en revisión.",
      fuente: null,
      fecha: "2026-12-21",
    }),
  ];
  const discrepancias = calcularDiscrepancias(propuestas);
  const { sintesis, sintesisPropuesta } = proponerSintesis(
    propuestas,
    discrepancias,
    { descripcionActual: "Texto vigente" },
  );
  assert.match(sintesis, /Se entregó el informe técnico/);
  assert.match(sintesis, /Aporte de DAM/);
  assert.equal(sintesisPropuesta.descripcionActual, sintesis);
});

test("prepararMediacion determinista devuelve panel completo", async () => {
  const resultado = await prepararMediacion(
    {
      clase: "multisectorial",
      actual: { descripcionActual: "Texto vigente" },
      propuestas: [
        propuesta({
          id: "p1",
          area: "DCI",
          texto: "No podemos cerrar el hito sin presupuesto. Buscamos reconocer el avance parcial.",
          fuente: "Oficio 123",
          fecha: "2026-12-20",
        }),
        propuesta({
          id: "p2",
          area: "DAM",
          texto: "Mantenemos el compromiso abierto hasta que otra área valide.",
          fuente: null,
          fecha: "2026-12-21",
        }),
      ],
    },
    { usarIa: false, ahora: new Date("2026-12-28T12:00:00.000Z") },
  );

  assert.equal(resultado.modelo, "determinista");
  assert.equal(resultado.generadoEn, "2026-12-28T12:00:00.000Z");
  assert.ok(resultado.discrepancias.length > 0);
  assert.equal(resultado.intereses.length, 2);
  assert.ok(resultado.preguntas.length >= 2 && resultado.preguntas.length <= 3);
  assert.ok(resultado.sintesis.length > 0);
  assert.ok(resultado.sintesisPropuesta.descripcionActual);
});
