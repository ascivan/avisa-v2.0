import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ReglaError,
  calcularAlertaActualizacion,
  calcularEstadoSeguimientoDesdeHitos,
  diasSinActualizacion,
  estadoLegadoDesdeSeguimiento,
  estadoSeguimientoDesdeLegado,
  hashContenido,
  normalizarClase,
  normalizarClimaSocial,
  normalizarEstadoSeguimiento,
  normalizarFuenteTipo,
  normalizarMadurezProbatoria,
  politicaFuente,
  validarCadencia,
  validarClima,
  validarFuente,
  validarFuenteTipo,
  validarMadurez,
  validarTransicion,
} from "./commitments-reglas.ts";

function esperaRegla(
  fn: () => void,
  status: number,
  code: string,
): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof ReglaError);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    return true;
  });
}

test("mapeo legado <-> seguimiento", () => {
  assert.equal(estadoSeguimientoDesdeLegado("Vigente_Pendiente"), "sin_informacion");
  assert.equal(estadoSeguimientoDesdeLegado("Vigente_Vencido"), "incumplido");
  assert.equal(estadoSeguimientoDesdeLegado("Cumplido"), "cumplido");
  assert.equal(estadoSeguimientoDesdeLegado("Desestimado"), "desestimado");
  assert.equal(estadoSeguimientoDesdeLegado("Por iniciar"), "sin_informacion");
  assert.equal(estadoSeguimientoDesdeLegado("En proceso"), "en_proceso");
  assert.equal(estadoSeguimientoDesdeLegado("Redefinido"), "desestimado");
  assert.equal(estadoSeguimientoDesdeLegado(null), "sin_informacion");

  assert.equal(estadoLegadoDesdeSeguimiento("sin_informacion"), "Vigente_Pendiente");
  assert.equal(estadoLegadoDesdeSeguimiento("en_proceso"), "Vigente_Pendiente");
  assert.equal(estadoLegadoDesdeSeguimiento("incumplido"), "Vigente_Vencido");
  assert.equal(estadoLegadoDesdeSeguimiento("cumplido"), "Cumplido");
  assert.equal(estadoLegadoDesdeSeguimiento("desestimado"), "Desestimado");
});

test("normalización tolerante de catálogos", () => {
  assert.equal(normalizarClase("Acción sensible"), "accion_sensible");
  assert.equal(normalizarClase("multisectorial"), "multisectorial");
  assert.equal(normalizarClase("otra"), null);
  assert.equal(normalizarEstadoSeguimiento("En proceso"), "en_proceso");
  assert.equal(normalizarEstadoSeguimiento("sin_informacion"), "sin_informacion");
  assert.equal(normalizarEstadoSeguimiento("incumplido"), "incumplido");
  assert.equal(normalizarEstadoSeguimiento("desconocido"), null);
  assert.equal(normalizarClimaSocial("Tensión latente"), "tension_latente");
  assert.equal(normalizarClimaSocial("cuestionado"), "cuestionado");
  assert.equal(normalizarClimaSocial("otro"), null);
  assert.equal(normalizarMadurezProbatoria("Con evidencia"), "con_evidencia");
  assert.equal(normalizarMadurezProbatoria("verbal"), "verbal");
  assert.equal(normalizarMadurezProbatoria("otro"), null);
  assert.equal(normalizarFuenteTipo("Ayuda memoria"), "ayuda_memoria");
  assert.equal(normalizarFuenteTipo("oficio"), "oficio");
  assert.equal(normalizarFuenteTipo("otro"), "otro");
  assert.equal(normalizarFuenteTipo("fax"), null);
});

test("cálculo del estado de seguimiento desde hitos", () => {
  assert.equal(calcularEstadoSeguimientoDesdeHitos([]), "sin_informacion");
  assert.equal(
    calcularEstadoSeguimientoDesdeHitos([{ estado: "Desestimado" }]),
    "desestimado",
  );
  assert.equal(
    calcularEstadoSeguimientoDesdeHitos([
      { estado: "Cumplido" },
      { estado: "Desestimado" },
    ]),
    "cumplido",
  );
  assert.equal(
    calcularEstadoSeguimientoDesdeHitos([
      { estado: "Cumplido" },
      { estado: "Vencido" },
    ]),
    "incumplido",
  );
  assert.equal(
    calcularEstadoSeguimientoDesdeHitos([
      { estado: "Pendiente" },
      { estado: "Cumplido" },
    ]),
    "en_proceso",
  );
  assert.equal(
    calcularEstadoSeguimientoDesdeHitos([{ estado: "No cumplido" }]),
    "incumplido",
  );
});

test("matriz de transiciones y reapertura", () => {
  // Transiciones abiertas permitidas.
  assert.doesNotThrow(() =>
    validarTransicion("sin_informacion", "en_proceso", {
      rolCodigo: "sectorista",
    }),
  );
  assert.doesNotThrow(() =>
    validarTransicion("en_proceso", "cumplido", { rolCodigo: "sectorista" }),
  );

  // Reapertura de terminal: exige motivo y rol.
  esperaRegla(
    () =>
      validarTransicion("cumplido", "en_proceso", {
        rolCodigo: "direccion_oaipcs",
      }),
    422,
    "TRANSICION_INVALIDA",
  );
  esperaRegla(
    () =>
      validarTransicion("cumplido", "en_proceso", {
        rolCodigo: "sectorista",
        motivoReapertura: "Nueva evidencia",
      }),
    422,
    "TRANSICION_INVALIDA",
  );
  assert.doesNotThrow(() =>
    validarTransicion("cumplido", "en_proceso", {
      rolCodigo: "direccion_oaipcs",
      motivoReapertura: "Nueva evidencia",
    }),
  );
  assert.doesNotThrow(() =>
    validarTransicion("desestimado", "sin_informacion", {
      rolCodigo: "administrador",
      motivoReapertura: "Revisión",
    }),
  );

  // Retorno a sin_informacion desde en_proceso/incumplido.
  esperaRegla(
    () =>
      validarTransicion("en_proceso", "sin_informacion", {
        rolCodigo: "sectorista",
        motivoReapertura: "Sin datos",
      }),
    422,
    "TRANSICION_INVALIDA",
  );
  assert.doesNotThrow(() =>
    validarTransicion("incumplido", "sin_informacion", {
      rolCodigo: "direccion_oaipcs",
      nota: "Se reinicia el seguimiento",
    }),
  );

  // Con hitos y sin aplicarHitos no se valida el cambio (se conserva el estado).
  assert.doesNotThrow(() =>
    validarTransicion("cumplido", "en_proceso", {
      rolCodigo: "sectorista",
      tieneHitos: true,
      aplicarHitos: false,
    }),
  );
});

test("hash de contenido y detección de no-op", () => {
  const base = {
    estadoSeguimientoId: 2,
    titulo: "Título",
    descripcionInicial: "Inicial",
    descripcionActual: "Actual",
    fuenteTipo: "relatoria",
    fuenteActualizacion: "Relatoría 1",
    documentoFuenteId: null,
    cadenciaMeses: 1,
    cadenciaDias: null,
    madurezProbatoria: null,
    climaSocial: "alineado",
    climaSocialNota: null,
  };
  const h1 = hashContenido(base);
  const h2 = hashContenido({ ...base, titulo: "  Título  " });
  assert.equal(h1, h2);
  const h3 = hashContenido({ ...base, climaSocial: "cuestionado" });
  assert.notEqual(h1, h3);
  const h4 = hashContenido({ ...base, estadoSeguimientoId: 3 });
  assert.notEqual(h1, h4);
});

test("validación de fuente por clase, madurez y legado", () => {
  // Compromiso sustantivo sin fuente -> 422.
  esperaRegla(
    () =>
      validarFuente({
        clase: "compromiso",
        estado: "en_proceso",
        fuenteActualizacion: null,
        documentoFuenteId: null,
        madurezProbatoria: null,
        esLegado: false,
      }),
    422,
    "FUENTE_REQUERIDA",
  );
  // Compromiso sin_informacion sin fuente -> permitido.
  assert.doesNotThrow(() =>
    validarFuente({
      clase: "compromiso",
      estado: "sin_informacion",
      fuenteActualizacion: null,
      documentoFuenteId: null,
      madurezProbatoria: null,
      esLegado: false,
    }),
  );
  // Multisectorial sustantivo con documento -> permitido.
  assert.doesNotThrow(() =>
    validarFuente({
      clase: "multisectorial",
      estado: "cumplido",
      fuenteActualizacion: null,
      documentoFuenteId: "00000000-0000-0000-0000-000000000000",
      madurezProbatoria: null,
      esLegado: false,
    }),
  );
  // Acción sensible verbal sin fuente -> permitido.
  assert.doesNotThrow(() =>
    validarFuente({
      clase: "accion_sensible",
      estado: "en_proceso",
      fuenteActualizacion: null,
      documentoFuenteId: null,
      madurezProbatoria: "verbal",
      esLegado: false,
    }),
  );
  // Acción sensible con_evidencia sin fuente -> 422.
  esperaRegla(
    () =>
      validarFuente({
        clase: "accion_sensible",
        estado: "en_proceso",
        fuenteActualizacion: null,
        documentoFuenteId: null,
        madurezProbatoria: "con_evidencia",
        esLegado: false,
      }),
    422,
    "FUENTE_REQUERIDA",
  );
  // Legado exento.
  assert.doesNotThrow(() =>
    validarFuente({
      clase: "compromiso",
      estado: "incumplido",
      fuenteActualizacion: null,
      documentoFuenteId: null,
      madurezProbatoria: null,
      esLegado: true,
    }),
  );
});

test("validación de cadencia, clima, madurez y fuente", () => {
  assert.doesNotThrow(() => validarCadencia("compromiso", 1, null));
  assert.doesNotThrow(() => validarCadencia("compromiso", 10, null));
  esperaRegla(
    () => validarCadencia("compromiso", 0, null),
    422,
    "CADENCIA_INVALIDA",
  );
  esperaRegla(
    () => validarCadencia("compromiso", 11, null),
    422,
    "CADENCIA_INVALIDA",
  );
  esperaRegla(
    () => validarCadencia("compromiso", null, null),
    422,
    "CADENCIA_INVALIDA",
  );
  assert.doesNotThrow(() => validarCadencia("accion_sensible", null, 21));
  esperaRegla(
    () => validarCadencia("accion_sensible", null, 22),
    422,
    "CADENCIA_INVALIDA",
  );
  esperaRegla(
    () => validarCadencia("accion_sensible", null, null),
    422,
    "CADENCIA_INVALIDA",
  );

  assert.doesNotThrow(() => validarClima("alineado", "nota"));
  esperaRegla(
    () => validarClima("tension_latente", "x".repeat(501)),
    422,
    "INVALID_INPUT",
  );
  assert.doesNotThrow(() => validarMadurez("borrador"));
  esperaRegla(
    () => validarMadurez("otro" as never),
    422,
    "MADUREZ_INVALIDA",
  );
  assert.doesNotThrow(() => validarFuenteTipo("acta"));
  esperaRegla(
    () => validarFuenteTipo("fax" as never),
    422,
    "INVALID_INPUT",
  );
});

test("alerta por cadencia y 21 días", () => {
  const ahora = new Date("2026-12-28T12:00:00.000Z");

  // Acción sensible: 21 días o más.
  assert.equal(
    calcularAlertaActualizacion({
      clase: "accion_sensible",
      fechaEfectiva: new Date("2026-12-07T12:00:00.000Z"),
      cadenciaMeses: null,
      cadenciaDias: 21,
      ahora,
    }),
    true,
  );
  assert.equal(
    calcularAlertaActualizacion({
      clase: "accion_sensible",
      fechaEfectiva: new Date("2026-12-08T12:00:00.000Z"),
      cadenciaMeses: null,
      cadenciaDias: 21,
      ahora,
    }),
    false,
  );
  // Sin cadencia explícita usa 21 días.
  assert.equal(
    calcularAlertaActualizacion({
      clase: "accion_sensible",
      fechaEfectiva: new Date("2026-12-07T12:00:00.000Z"),
      cadenciaMeses: null,
      cadenciaDias: null,
      ahora,
    }),
    true,
  );

  // Compromiso: cadencia en meses.
  assert.equal(
    calcularAlertaActualizacion({
      clase: "compromiso",
      fechaEfectiva: new Date("2026-11-28T12:00:00.000Z"),
      cadenciaMeses: 1,
      cadenciaDias: null,
      ahora,
    }),
    true,
  );
  assert.equal(
    calcularAlertaActualizacion({
      clase: "compromiso",
      fechaEfectiva: new Date("2026-12-01T12:00:00.000Z"),
      cadenciaMeses: 1,
      cadenciaDias: null,
      ahora,
    }),
    false,
  );
  // Sin fecha no hay alerta.
  assert.equal(
    calcularAlertaActualizacion({
      clase: "compromiso",
      fechaEfectiva: null,
      cadenciaMeses: 1,
      cadenciaDias: null,
      ahora,
    }),
    false,
  );

  assert.equal(
    diasSinActualizacion(new Date("2026-12-20T12:00:00.000Z"), ahora),
    8,
  );
  assert.equal(diasSinActualizacion(null, ahora), null);
});

test("política de fuente por clase", () => {
  const compromiso = politicaFuente("compromiso");
  assert.equal(compromiso.requiereFuente, true);
  assert.match(compromiso.mensaje, /fuente verificable/i);

  const accion = politicaFuente("accion_sensible");
  assert.equal(accion.requiereFuente, false);
  assert.match(accion.mensaje, /madurez probatoria/i);
});
