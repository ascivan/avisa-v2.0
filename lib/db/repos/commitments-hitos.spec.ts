import assert from "node:assert/strict";
import { test } from "node:test";

import { ReglaError, validarTransicion } from "./commitments-reglas.ts";

function esperaTransicionInvalida(fn: () => void): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof ReglaError);
    assert.equal(error.status, 422);
    assert.equal(error.code, "TRANSICION_INVALIDA");
    return true;
  });
}

test("recalcular desde hitos no reabre terminal sin rol y motivo", () => {
  // Agregar un hito Pendiente a un compromiso Cumplido calcularía en_proceso:
  // es una reapertura y exige rol autorizado + motivoReapertura.
  esperaTransicionInvalida(() =>
    validarTransicion("cumplido", "en_proceso", {
      rolCodigo: "sectorista",
      motivoReapertura: "Nuevo hito",
      tieneHitos: false,
      aplicarHitos: true,
    }),
  );
  esperaTransicionInvalida(() =>
    validarTransicion("cumplido", "en_proceso", {
      rolCodigo: "direccion_oaipcs",
      motivoReapertura: null,
      tieneHitos: false,
      aplicarHitos: true,
    }),
  );
  assert.doesNotThrow(() =>
    validarTransicion("cumplido", "en_proceso", {
      rolCodigo: "direccion_oaipcs",
      motivoReapertura: "Nuevo hito",
      tieneHitos: false,
      aplicarHitos: true,
    }),
  );
});

test("borrar el último hito no vuelve a sin_informacion sin rol y motivo", () => {
  // De en_proceso/incumplido a sin_informacion exige rol y motivo.
  esperaTransicionInvalida(() =>
    validarTransicion("en_proceso", "sin_informacion", {
      rolCodigo: "sectorista",
      motivoReapertura: "Se anuló el último hito",
      tieneHitos: false,
      aplicarHitos: true,
    }),
  );
  esperaTransicionInvalida(() =>
    validarTransicion("incumplido", "sin_informacion", {
      rolCodigo: "administrador",
      motivoReapertura: null,
      tieneHitos: false,
      aplicarHitos: true,
    }),
  );
  assert.doesNotThrow(() =>
    validarTransicion("en_proceso", "sin_informacion", {
      rolCodigo: "administrador",
      motivoReapertura: "Se anuló el último hito",
      tieneHitos: false,
      aplicarHitos: true,
    }),
  );
});
