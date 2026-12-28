import assert from "node:assert/strict";
import { test } from "node:test";

import { redactarMensajeRetorno } from "./mensaje-retorno.ts";

const entradaBase = {
  compromiso: {
    codigo: "OAIPCS-005_COMP001",
    titulo: "Entrega del informe técnico",
    clase: "multisectorial",
    descripcionActual: "Avance parcial",
  },
  corte: {
    id: "corte-1",
    version: 3,
    estadoSeguimiento: "en_proceso",
    descripcionActual: "Se entregó el informe técnico en diciembre.",
    fuenteActualizacion: "Relatoría 20-12-2026",
    climaSocial: "tension_latente",
    creadoEn: "2026-12-20T15:00:00.000Z",
  },
  audiencia: "espacio_dialogo",
  tono: "breve",
};

test("mensaje de retorno determinista incluye estado, avance, fuente y próximo paso", async () => {
  const resultado = await redactarMensajeRetorno(entradaBase, {
    usarIa: false,
    ahora: new Date("2026-12-28T12:00:00.000Z"),
  });

  assert.equal(resultado.modelo, "determinista");
  assert.equal(resultado.generadoEn, "2026-12-28T12:00:00.000Z");
  assert.deepEqual(resultado.fuentes, ["corte-1"]);
  assert.match(resultado.mensaje, /OAIPCS-005_COMP001/);
  assert.match(resultado.mensaje, /Se entregó el informe técnico/);
  assert.match(resultado.mensaje, /Estado: En proceso/);
  assert.match(resultado.mensaje, /Fuente: Relatoría 20-12-2026/);
  assert.match(resultado.mensaje, /Próximo paso:/);
  assert.match(resultado.mensaje, /tensión latente/i);
});

test("mensaje de retorno formal y para líderes", async () => {
  const formal = await redactarMensajeRetorno(
    { ...entradaBase, tono: "formal" },
    { usarIa: false },
  );
  assert.match(formal.mensaje, /^Estimados:/);

  const lideres = await redactarMensajeRetorno(
    { ...entradaBase, audiencia: "lideres" },
    { usarIa: false },
  );
  assert.match(lideres.mensaje, /^Estimados líderes:/);
});

test("mensaje de retorno sin corte id no inventa fuentes", async () => {
  const resultado = await redactarMensajeRetorno(
    {
      ...entradaBase,
      corte: { ...entradaBase.corte, id: null, fuenteActualizacion: null },
    },
    { usarIa: false },
  );
  assert.deepEqual(resultado.fuentes, []);
  assert.doesNotMatch(resultado.mensaje, /Fuente:/);
});
