import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PropuestaReglaError,
  compararPropuestasContradictorias,
  construirDiffPropuesta,
  construirPayloadConsolidacion,
  detectarTipoConflicto,
  esPropuestaResoluble,
  evaluarIdempotencia,
  hashPropuesta,
  normalizarCamposPropuesta,
  type PropuestaComparable,
} from "./commitments-propuestas-reglas.ts";

function esperaRegla(fn: () => void, code: string): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof PropuestaReglaError);
    assert.equal(error.code, code);
    return true;
  });
}

test("normalizarCamposPropuesta valida y normaliza campos permitidos", () => {
  const campos = normalizarCamposPropuesta(
    {
      descripcionActual: "  Avance parcial  ",
      climaSocial: "Tensión latente",
      madurezProbatoria: "Con evidencia",
      fuenteTipo: "Ayuda memoria",
      cadenciaMeses: "3",
      documentoFuenteId: "00000000-0000-0000-0000-000000000000",
    },
    ["descripcionActual", "climaSocial", "madurezProbatoria", "fuenteTipo", "cadenciaMeses", "documentoFuenteId"],
    "multisectorial",
  );
  assert.equal(campos.descripcionActual, "Avance parcial");
  assert.equal(campos.climaSocial, "tension_latente");
  assert.equal(campos.madurezProbatoria, "con_evidencia");
  assert.equal(campos.fuenteTipo, "ayuda_memoria");
  assert.equal(campos.cadenciaMeses, 3);

  esperaRegla(
    () => normalizarCamposPropuesta({ campoRaro: "x" }, ["descripcionActual"], "multisectorial"),
    "INVALID_INPUT",
  );
  esperaRegla(
    () => normalizarCamposPropuesta({ climaSocial: "otro" }, ["climaSocial"], "multisectorial"),
    "CLIMA_INVALIDO",
  );
  esperaRegla(
    () => normalizarCamposPropuesta({ madurezProbatoria: "otro" }, ["madurezProbatoria"], "multisectorial"),
    "MADUREZ_INVALIDA",
  );
  esperaRegla(
    () => normalizarCamposPropuesta({ cadenciaMeses: 11 }, ["cadenciaMeses"], "multisectorial"),
    "CADENCIA_INVALIDA",
  );
  esperaRegla(
    () => normalizarCamposPropuesta({ documentoFuenteId: "no-uuid" }, ["documentoFuenteId"], "multisectorial"),
    "INVALID_INPUT",
  );
});

test("construirDiffPropuesta compara contra el canónico vigente", () => {
  const diff = construirDiffPropuesta(
    {
      descripcionActual: "Texto vigente",
      climaSocial: "alineado",
    },
    {
      descripcionActual: "Texto propuesto",
      climaSocial: "alineado",
    },
    "Texto propuesto",
  );
  assert.equal(diff.cambio, true);
  assert.equal(diff.campos.length, 1);
  assert.equal(diff.campos[0].campo, "descripcionActual");
  assert.equal(diff.campos[0].valorAnterior, "Texto vigente");
  assert.equal(diff.campos[0].valorPropuesto, "Texto propuesto");
});

test("hashPropuesta es estable e independiente del orden de claves", () => {
  const h1 = hashPropuesta({
    compromisoId: "c1",
    campos: { descripcionActual: "A", climaSocial: "alineado" },
    textoPropuesto: "A",
  });
  const h2 = hashPropuesta({
    compromisoId: "c1",
    campos: { climaSocial: "alineado", descripcionActual: "A" },
    textoPropuesto: "A",
  });
  const h3 = hashPropuesta({
    compromisoId: "c1",
    campos: { descripcionActual: "B", climaSocial: "alineado" },
    textoPropuesto: "B",
  });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test("evaluarIdempotencia distingue nuevo, reutilizar y conflicto", () => {
  assert.equal(evaluarIdempotencia(null, "hash-1"), "nuevo");
  assert.equal(
    evaluarIdempotencia({ hashPropuesta: "hash-1" }, "hash-1"),
    "reutilizar",
  );
  assert.equal(
    evaluarIdempotencia({ hashPropuesta: "hash-1" }, "hash-2"),
    "conflicto",
  );
});

test("detectarTipoConflicto clasifica tardía, contradicción y múltiple", () => {
  assert.equal(
    detectarTipoConflicto({ corteEsUltimo: false, contradiccion: false, areasDistintas: 1 }),
    "tardia",
  );
  assert.equal(
    detectarTipoConflicto({ corteEsUltimo: true, contradiccion: true, areasDistintas: 2 }),
    "contradiccion",
  );
  assert.equal(
    detectarTipoConflicto({ corteEsUltimo: true, contradiccion: false, areasDistintas: 3 }),
    "multiple",
  );
  assert.equal(
    detectarTipoConflicto({ corteEsUltimo: false, contradiccion: true, areasDistintas: 2 }),
    "multiple",
  );
  assert.equal(
    detectarTipoConflicto({ corteEsUltimo: true, contradiccion: false, areasDistintas: 2 }),
    null,
  );
});

test("compararPropuestasContradictorias solo compara áreas distintas", () => {
  const existentes: PropuestaComparable[] = [
    {
      id: "p1",
      areaKey: "id:12",
      areaLabel: "DCI",
      campos: { descripcionActual: "Avance parcial" },
      textoPropuesto: "Avance parcial",
    },
    {
      id: "p2",
      areaKey: "id:15",
      areaLabel: "DAM",
      campos: { descripcionActual: "Avance total" },
      textoPropuesto: "Avance total",
    },
  ];

  const contraOtraArea = compararPropuestasContradictorias(
    { campos: { descripcionActual: "Avance parcial" }, textoPropuesto: "Avance parcial" },
    existentes,
    "id:12",
  );
  assert.equal(contraOtraArea.contradiccion, true);
  assert.deepEqual(contraOtraArea.campos, ["descripcionActual"]);
  assert.deepEqual(contraOtraArea.areas, ["DAM"]);

  const mismaArea = compararPropuestasContradictorias(
    { campos: { descripcionActual: "Otra cosa" }, textoPropuesto: "Otra cosa" },
    existentes.filter((item) => item.areaKey === "id:12"),
    "id:12",
  );
  assert.equal(mismaArea.contradiccion, false);
});

test("construirPayloadConsolidacion filtra campos aprobados y valida", () => {
  const propuesta = {
    descripcionActual: "Texto nuevo",
    climaSocial: "tension_latente",
    fuenteActualizacion: "Oficio 123",
  };
  const todos = construirPayloadConsolidacion(propuesta, null, 3, "Nota");
  assert.deepEqual(todos, {
    descripcionActual: "Texto nuevo",
    climaSocial: "tension_latente",
    fuenteActualizacion: "Oficio 123",
    version: 3,
    nota: "Nota",
  });

  const parcial = construirPayloadConsolidacion(
    propuesta,
    ["descripcionActual"],
    4,
    null,
  );
  assert.deepEqual(parcial, { descripcionActual: "Texto nuevo", version: 4 });

  esperaRegla(
    () => construirPayloadConsolidacion(propuesta, ["campoRaro"], 3, null),
    "INVALID_INPUT",
  );
  esperaRegla(
    () => construirPayloadConsolidacion({}, null, 3, null),
    "INVALID_INPUT",
  );
});

test("esPropuestaResoluble permite pendiente, conflicto y aceptada", () => {
  assert.equal(esPropuestaResoluble("pendiente"), true);
  assert.equal(esPropuestaResoluble("conflicto"), true);
  assert.equal(esPropuestaResoluble("aceptada"), true);
  assert.equal(esPropuestaResoluble("consolidada"), false);
  assert.equal(esPropuestaResoluble("rechazada"), false);
});
