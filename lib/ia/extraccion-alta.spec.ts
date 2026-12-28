import assert from "node:assert/strict";
import { test } from "node:test";

import { extraerAltaIa } from "./extraccion-alta.ts";

test("extracción de alta de compromiso propone campos con citas y política de fuente", async () => {
  const resultado = await extraerAltaIa(
    {
      clase: "compromiso",
      instruccion: "Extrae los campos del compromiso desde la relatoría",
      fuentes: [
        {
          tipo: "texto",
          documentoId: null,
          titulo: "Relatoría de reunión",
          texto:
            "En la reunión del 20 de diciembre se acordó entregar el informe técnico cada 2 meses. El área responsable: DCI. La relatoría 123-2026 respalda el compromiso. El avance está en proceso y hay tensión con los vecinos.",
          fecha: "2026-12-20",
        },
      ],
    },
    { usarIa: false, ahora: new Date("2026-12-28T12:00:00.000Z") },
  );

  assert.equal(resultado.clase, "compromiso");
  assert.equal(resultado.modelo, "determinista");
  assert.equal(resultado.politicaFuente.requiereFuente, true);

  const accion = resultado.propuestas.find((p) => p.campo === "accion");
  assert.ok(accion);
  assert.match(accion.valorPropuesto ?? "", /informe técnico/i);
  assert.ok(accion.citas.length > 0);
  assert.equal(accion.requiereFuente, true);
  assert.equal(accion.bloqueado, false);

  const titulo = resultado.propuestas.find((p) => p.campo === "titulo");
  assert.ok(titulo);
  assert.ok((titulo.valorPropuesto ?? "").length <= 120);

  const descripcion = resultado.propuestas.find(
    (p) => p.campo === "descripcionInicial",
  );
  assert.ok(descripcion);
  assert.ok(descripcion.citas.length > 0);

  const cadencia = resultado.propuestas.find((p) => p.campo === "cadenciaMeses");
  assert.ok(cadencia);
  assert.equal(cadencia.valorPropuesto, "2");

  const unidad = resultado.propuestas.find((p) => p.campo === "unidad");
  assert.ok(unidad);
  assert.equal(unidad.valorPropuesto, "DCI");

  const clima = resultado.propuestas.find((p) => p.campo === "climaSocial");
  assert.ok(clima);
  assert.equal(clima.valorPropuesto, "tension_latente");

  const estado = resultado.propuestas.find(
    (p) => p.campo === "estadoSeguimiento",
  );
  assert.ok(estado);
  assert.equal(estado.valorPropuesto, "en_proceso");

  const fuenteTipo = resultado.propuestas.find((p) => p.campo === "fuenteTipo");
  assert.ok(fuenteTipo);
  assert.equal(fuenteTipo.valorPropuesto, "relatoria");

  for (const propuesta of resultado.propuestas) {
    for (const cita of propuesta.citas) {
      assert.ok(cita.texto.length > 0);
      assert.ok(cita.fuente.length > 0);
      assert.ok(cita.offset === null || cita.offset >= 0);
    }
  }
});

test("extracción de alta de acción sensible usa cadencia en días y fuente opcional", async () => {
  const resultado = await extraerAltaIa(
    {
      clase: "accion_sensible",
      fuentes: [
        {
          tipo: "texto",
          documentoId: null,
          titulo: "Llamada de coordinación",
          texto:
            "En llamada verbal se indicó que el borrador del oficio está en proceso y se revisará cada 15 días. El área responsable: DCI.",
          fecha: "2026-12-21",
        },
      ],
    },
    { usarIa: false },
  );

  assert.equal(resultado.politicaFuente.requiereFuente, false);
  const cadencia = resultado.propuestas.find((p) => p.campo === "cadenciaDias");
  assert.ok(cadencia);
  assert.equal(cadencia.valorPropuesto, "15");
  assert.equal(cadencia.requiereFuente, false);

  const madurez = resultado.propuestas.find(
    (p) => p.campo === "madurezProbatoria",
  );
  assert.ok(madurez);
  assert.equal(madurez.valorPropuesto, "borrador");

  const meses = resultado.propuestas.find((p) => p.campo === "cadenciaMeses");
  assert.equal(meses, undefined);
});

test("extracción de alta multisectorial propone mesa y cadencia en meses", async () => {
  const resultado = await extraerAltaIa(
    {
      clase: "multisectorial",
      fuentes: [
        {
          tipo: "texto",
          documentoId: null,
          titulo: "Acta de mesa",
          texto:
            "La Mesa de diálogo OAIPCS-004 acordó presentar el plan de trabajo de forma trimestral. El área responsable: DCI.",
          fecha: "2026-12-22",
        },
      ],
    },
    { usarIa: false },
  );

  assert.equal(resultado.clase, "multisectorial");
  const mesa = resultado.propuestas.find((p) => p.campo === "mesa");
  assert.ok(mesa);
  assert.match(mesa.valorPropuesto ?? "", /OAIPCS-004/);

  const cadencia = resultado.propuestas.find((p) => p.campo === "cadenciaMeses");
  assert.ok(cadencia);
  assert.equal(cadencia.valorPropuesto, "3");

  const madurez = resultado.propuestas.find(
    (p) => p.campo === "madurezProbatoria",
  );
  assert.equal(madurez, undefined);
});
