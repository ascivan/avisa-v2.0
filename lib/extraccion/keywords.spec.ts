import assert from "node:assert/strict";
import { test } from "node:test";

import {
  KeywordInvalidaError,
  normalizarTermino,
  validarAmbito,
  validarTermino,
} from "./keywords.ts";

test("normalizarTermino quita tildes, mayúsculas, signos y espacios dobles", () => {
  assert.equal(normalizarTermino("  Sequía  "), "sequia");
  assert.equal(normalizarTermino("Sequía, Escasez!!"), "sequia escasez");
  assert.equal(normalizarTermino("NIÑO / NIÑA"), "nino nina");
  assert.equal(normalizarTermino("¿Qué  pasó?"), "que paso");
  assert.equal(normalizarTermino("---"), "");
});

test("validarTermino exige 1–80 caracteres y contenido normalizable", () => {
  assert.equal(validarTermino("  sequía  "), "sequía");
  assert.equal(validarTermino("x".repeat(80)), "x".repeat(80));
  assert.throws(() => validarTermino(""), KeywordInvalidaError);
  assert.throws(() => validarTermino("   "), KeywordInvalidaError);
  assert.throws(() => validarTermino("x".repeat(81)), KeywordInvalidaError);
  assert.throws(() => validarTermino("!!!"), KeywordInvalidaError);
  assert.throws(() => validarTermino(123), KeywordInvalidaError);
});

test("validarAmbito sólo acepta whatsapp y correo", () => {
  assert.equal(validarAmbito("whatsapp"), "whatsapp");
  assert.equal(validarAmbito("correo"), "correo");
  assert.throws(() => validarAmbito("sms"), KeywordInvalidaError);
  assert.throws(() => validarAmbito(null), KeywordInvalidaError);
});
