import assert from "node:assert/strict";
import { test } from "node:test";

import { extraerActualizacionIa } from "./extraccion-actualizacion.ts";

test("extracción determinista propone campos con citas y política de fuente", async () => {
  const resultado = await extraerActualizacionIa(
    {
      clase: "compromiso",
      tipo: "actualizacion",
      actual: {
        descripcionActual: "Sin avance registrado.",
        fuenteActualizacion: null,
        climaSocial: "alineado",
        estadoSeguimiento: "sin_informacion",
      },
      instruccion: "Actualiza con la relatoría adjunta",
      fuentes: [
        {
          tipo: "texto",
          documentoId: null,
          titulo: "Relatoría de reunión",
          texto:
            "En la reunión del 20 de diciembre se acordó entregar el informe técnico en enero. El área reportó avance parcial y tensión con los vecinos. La relatoría 123-2026 respalda el acuerdo.",
          fecha: "2026-12-20",
        },
      ],
    },
    { usarIa: false, ahora: new Date("2026-12-28T12:00:00.000Z") },
  );

  assert.equal(resultado.modelo, "determinista");
  assert.equal(resultado.politicaFuente.requiereFuente, true);
  assert.equal(resultado.tipo, "actualizacion");

  const descripcion = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "descripcionActual",
  );
  assert.ok(descripcion);
  assert.ok(descripcion.citas.length > 0);
  assert.equal(descripcion.requiereFuente, true);
  assert.equal(descripcion.sinEvidencia, false);
  assert.equal(descripcion.bloqueado, false);
  assert.ok(descripcion.diff.resumen.length > 0);

  const fuente = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "fuenteActualizacion",
  );
  assert.ok(fuente);
  assert.match(fuente.valorPropuesto ?? "", /relator[ií]a/i);

  const clima = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "climaSocial",
  );
  assert.ok(clima);
  assert.equal(clima.valorPropuesto, "tension_latente");

  const estado = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "estadoSeguimiento",
  );
  assert.ok(estado);
  assert.equal(estado.valorPropuesto, "en_proceso");

  for (const propuesta of resultado.propuestas) {
    for (const cita of propuesta.citas) {
      assert.ok(cita.texto.length > 0);
      assert.ok(cita.fuente.length > 0);
      assert.ok(cita.offset === null || cita.offset >= 0);
    }
  }
});

test("política de fuente de acción sensible permite sin fuente obligatoria", async () => {
  const resultado = await extraerActualizacionIa(
    {
      clase: "accion_sensible",
      actual: {
        descripcionActual: "Pendiente de coordinación.",
        madurezProbatoria: "verbal",
      },
      fuentes: [
        {
          tipo: "texto",
          documentoId: null,
          titulo: "Llamada de coordinación",
          texto:
            "En llamada verbal se indicó que el borrador del oficio está en proceso y se espera respuesta.",
          fecha: "2026-12-21",
        },
      ],
    },
    { usarIa: false },
  );

  assert.equal(resultado.politicaFuente.requiereFuente, false);
  assert.match(resultado.politicaFuente.mensaje, /madurez probatoria/i);
  const descripcion = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "descripcionActual",
  );
  assert.ok(descripcion);
  assert.equal(descripcion.requiereFuente, false);
  assert.equal(descripcion.sinEvidencia, false);
  assert.equal(descripcion.bloqueado, false);
});

test("extracción de hito propone descripción y estado", async () => {
  const resultado = await extraerActualizacionIa(
    {
      clase: "accion_sensible",
      tipo: "hito",
      actual: {},
      hito: {
        id: "hito-1",
        descripcion: "Hito anterior",
        estado: "Pendiente",
      },
      fuentes: [
        {
          tipo: "texto",
          documentoId: null,
          titulo: "Acta de cierre",
          texto:
            "El acta 45-2026 confirma que el hito quedó cumplido y finalizado.",
          fecha: "2026-12-22",
        },
      ],
    },
    { usarIa: false },
  );

  assert.equal(resultado.tipo, "hito");
  const descripcion = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "descripcion",
  );
  assert.ok(descripcion);
  assert.equal(descripcion.valorAnterior, "Hito anterior");
  const estado = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "estado",
  );
  assert.ok(estado);
  assert.equal(estado.valorPropuesto, "Cumplido");
});

test("detección determinista de estado no confunde negaciones", async () => {
  const casos: { texto: string; esperado: string }[] = [
    {
      texto: "El compromiso no se cumplió en el plazo acordado.",
      esperado: "incumplido",
    },
    {
      texto: "La actividad no ejecutada quedó pendiente.",
      esperado: "incumplido",
    },
    {
      texto: "El hito quedó incumplido por falta de presupuesto.",
      esperado: "incumplido",
    },
    {
      texto: "No se ha cumplido la entrega del informe.",
      esperado: "incumplido",
    },
    {
      texto: "El compromiso no ha sido cumplido por el área.",
      esperado: "incumplido",
    },
    {
      texto: "La actividad no se encuentra cumplida.",
      esperado: "incumplido",
    },
    {
      texto: "Nunca se cumplió con lo acordado.",
      esperado: "incumplido",
    },
    {
      texto: "No se ha ejecutado la entrega.",
      esperado: "incumplido",
    },
    {
      texto: "El compromiso se cumplió y finalizó correctamente.",
      esperado: "cumplido",
    },
    {
      texto: "Sin avance registrado durante el periodo.",
      esperado: "sin_informacion",
    },
  ];

  for (const caso of casos) {
    const resultado = await extraerActualizacionIa(
      {
        clase: "compromiso",
        actual: { descripcionActual: "Texto previo." },
        fuentes: [
          {
            tipo: "texto",
            documentoId: null,
            titulo: "Acta de seguimiento",
            texto: caso.texto,
            fecha: "2026-12-20",
          },
        ],
      },
      { usarIa: false },
    );
    const estado = resultado.propuestas.find(
      (propuesta) => propuesta.campo === "estadoSeguimiento",
    );
    assert.ok(estado, `sin propuesta de estado para: ${caso.texto}`);
    assert.equal(estado.valorPropuesto, caso.esperado, caso.texto);
  }
});

test("documento fuente propone madurez con evidencia", async () => {
  const resultado = await extraerActualizacionIa(
    {
      clase: "multisectorial",
      actual: {
        descripcionActual: "Sin avance.",
        madurezProbatoria: null,
      },
      fuentes: [
        {
          tipo: "documento",
          documentoId: "doc-1",
          titulo: "Oficio 123-2026",
          texto: "El oficio 123-2026 informa el avance parcial del compromiso.",
          fecha: "2026-12-20",
        },
      ],
    },
    { usarIa: false },
  );

  const madurez = resultado.propuestas.find(
    (propuesta) => propuesta.campo === "madurezProbatoria",
  );
  assert.ok(madurez);
  assert.equal(madurez.valorPropuesto, "con_evidencia");
  assert.equal(madurez.confianza, "alta");
  assert.equal(madurez.bloqueado, false);
});
