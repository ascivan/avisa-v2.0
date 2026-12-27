import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ErrorConsultaPesca,
  fechaDeMes,
  mesDeFecha,
  normalizarClasificacionPesca,
  normalizarListaPesca,
  normalizarTextoPesca,
  normalizarTiposPesca,
  parsearConsultaPescaDashboard,
} from "./dashboard.ts";

test("parsea la query del dashboard de pesca", () => {
  const params = new URLSearchParams(
    "desde=2026-10-01&hasta=2026-12-31&regiones=Lambayeque,Piura" +
      "&tipos=Pescados,Moluscos&especies=Pota,Jurel&limiteEspecies=10",
  );
  const consulta = parsearConsultaPescaDashboard(params);
  assert.equal(consulta.desde, "2026-10-01");
  assert.equal(consulta.hasta, "2026-12-31");
  assert.deepEqual(consulta.regiones, ["Lambayeque", "Piura"]);
  assert.deepEqual(consulta.tipos, ["Pescados", "Moluscos"]);
  assert.deepEqual(consulta.especies, ["Pota", "Jurel"]);
  assert.equal(consulta.limiteEspecies, 10);
});

test("acepta los alias de un solo valor y deduplica", () => {
  const params = new URLSearchParams(
    "region=Piura&region=Piura&tipo=Moluscos&especie=Pota&especie=Pota",
  );
  const consulta = parsearConsultaPescaDashboard(params);
  assert.deepEqual(consulta.regiones, ["Piura"]);
  assert.deepEqual(consulta.tipos, ["Moluscos"]);
  assert.deepEqual(consulta.especies, ["Pota"]);
  assert.equal(consulta.desde, undefined);
  assert.equal(consulta.hasta, undefined);
});

test("rechaza fechas inválidas y rangos invertidos", () => {
  assert.throws(
    () => parsearConsultaPescaDashboard(new URLSearchParams("desde=2026/10/01")),
    (error: unknown) =>
      error instanceof ErrorConsultaPesca &&
      error.status === 422 &&
      error.code === "FECHA_INVALIDA",
  );
  assert.throws(
    () =>
      parsearConsultaPescaDashboard(
        new URLSearchParams("desde=2026-12-01&hasta=2026-10-01"),
      ),
    (error: unknown) =>
      error instanceof ErrorConsultaPesca &&
      error.status === 422 &&
      error.code === "RANGO_INVALIDO",
  );
});

test("rechaza un límite de especies fuera de rango", () => {
  assert.throws(
    () => parsearConsultaPescaDashboard(new URLSearchParams("limiteEspecies=0")),
    (error: unknown) =>
      error instanceof ErrorConsultaPesca &&
      error.status === 422 &&
      error.code === "LIMITE_INVALIDO",
  );
  assert.throws(
    () => parsearConsultaPescaDashboard(new URLSearchParams("limiteEspecies=501")),
    (error: unknown) =>
      error instanceof ErrorConsultaPesca &&
      error.status === 422 &&
      error.code === "LIMITE_INVALIDO",
  );
});

test("normaliza nombres y clasificaciones del reporte", () => {
  assert.equal(normalizarTextoPesca("  Áncash "), "ancash");
  assert.equal(normalizarTextoPesca("La Libertad"), "la libertad");
  assert.equal(normalizarClasificacionPesca("crustaceos"), "Crustáceos");
  assert.equal(normalizarClasificacionPesca("Ovas de Pescado"), "Ovas de Pescado");
  assert.equal(normalizarClasificacionPesca("otras especies"), "Otras especies");
  assert.equal(normalizarClasificacionPesca("desconocida"), null);
  assert.equal(normalizarClasificacionPesca(null), null);
});

test("normaliza listas de regiones y tipos", () => {
  assert.deepEqual(normalizarListaPesca(["Áncash", "ancash", " La Libertad "]), [
    "ancash",
    "la libertad",
  ]);
  assert.equal(normalizarListaPesca([]), null);
  assert.equal(normalizarListaPesca(undefined), null);
  assert.deepEqual(normalizarTiposPesca(["crustaceos", "Pescados"]), [
    "crustaceos",
    "pescados",
  ]);
});

test("convierte fechas a clave de mes y viceversa", () => {
  assert.equal(mesDeFecha("2026-12-24"), 202612);
  assert.equal(mesDeFecha("2019-01-01"), 201901);
  assert.equal(fechaDeMes(2026, 12), "2026-12-01");
  assert.equal(fechaDeMes(2026, 12, true), "2026-12-31");
  assert.equal(fechaDeMes(2026, 2, true), "2026-02-28");
  assert.equal(fechaDeMes(2024, 2, true), "2024-02-29");
});
