import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AcumuladorMayorista,
  REGIONES_PESCA_FALLBACK,
  normalizarNombre,
  ubigeoDeDepartamento,
} from "./agregados.ts";
import type { FilaMayorista } from "./xlsx.ts";

function fila(parcial: Partial<FilaMayorista> = {}): FilaMayorista {
  return {
    anio: 2026,
    mes: 12,
    dia: 1,
    departamento: "Lambayeque",
    codigoDepartamento: "PE-LAM",
    mercado: "Mercado Mayorista de Lambayeque",
    lugarProcedencia: "Paita",
    especie: "Pota",
    clasificacion: "Moluscos",
    ambito: "Maritimo",
    volumenKg: 100,
    precioMin: 4,
    precioMax: 6,
    precioProm: 5,
    ...parcial,
  };
}

test("agrega volumen, precio ponderado y días distintos", () => {
  const acumulador = new AcumuladorMayorista();
  acumulador.agregar(fila({ dia: 1, volumenKg: 100, precioProm: 5 }));
  acumulador.agregar(fila({ dia: 2, volumenKg: 300, precioProm: 7 }));
  acumulador.agregar(fila({ dia: 2, volumenKg: 100, precioProm: 9 }));

  const [agregado] = acumulador.resultado();
  assert.ok(agregado);
  assert.equal(agregado.volumenKg, 500);
  // (100*5 + 300*7 + 100*9) / 500 = 3500 / 500 = 7
  assert.equal(agregado.precioPromPonderado, 7);
  assert.equal(agregado.precioPromSimple, 7);
  assert.equal(agregado.precioMin, 4);
  assert.equal(agregado.precioMax, 6);
  assert.equal(agregado.registros, 3);
  assert.equal(agregado.diasConDato, 2);
  assert.equal(agregado.ultimoDia, "2026-12-02");
});

test("descarta las filas «Sin actividad»", () => {
  const acumulador = new AcumuladorMayorista();
  assert.equal(
    acumulador.agregar(
      fila({
        especie: "Sin actividad",
        ambito: "Sin actividad",
        volumenKg: 0,
        precioProm: 0,
      }),
    ),
    false,
  );
  assert.equal(acumulador.agregar(fila()), true);
  assert.equal(acumulador.resultado().length, 1);
  assert.equal(acumulador.resumen().filasDescartadas, 1);
});

test("separa grupos por departamento, especie y mes", () => {
  const acumulador = new AcumuladorMayorista();
  acumulador.agregar(fila());
  acumulador.agregar(fila({ departamento: "Piura" }));
  acumulador.agregar(fila({ especie: "Bonito", clasificacion: "Pescados" }));
  acumulador.agregar(fila({ mes: 11 }));

  const resultado = acumulador.resultado();
  assert.equal(resultado.length, 4);
  assert.equal(acumulador.resumen().meses, 2);
  assert.equal(acumulador.resumen().mesMin, "2026-11");
  assert.equal(acumulador.resumen().mesMax, "2026-12");
});

test("sin volumen usa la media simple como respaldo", () => {
  const acumulador = new AcumuladorMayorista();
  acumulador.agregar(fila({ volumenKg: 0, precioProm: 4 }));
  acumulador.agregar(fila({ volumenKg: 0, precioProm: 8 }));

  const [agregado] = acumulador.resultado();
  assert.ok(agregado);
  assert.equal(agregado.volumenKg, 0);
  assert.equal(agregado.precioPromPonderado, 6);
  assert.equal(agregado.precioPromSimple, 6);
});

test("agrega por mercado y conserva lugar de procedencia", () => {
  const acumulador = new AcumuladorMayorista();
  acumulador.agregar(
    fila({ mercado: "Mercado A", dia: 1, volumenKg: 100, precioProm: 5 }),
  );
  acumulador.agregar(
    fila({ mercado: "Mercado A", dia: 2, volumenKg: 300, precioProm: 7 }),
  );
  acumulador.agregar(
    fila({
      mercado: "Mercado B",
      lugarProcedencia: "Sechura",
      dia: 1,
      volumenKg: 50,
      precioProm: 9,
    }),
  );

  const mercado = acumulador.resultadoMercado();
  assert.equal(mercado.length, 2);
  const a = mercado.find((item) => item.mercado === "Mercado A");
  const b = mercado.find((item) => item.mercado === "Mercado B");
  assert.ok(a);
  assert.ok(b);
  assert.equal(a.volumenKg, 400);
  // (100*5 + 300*7) / 400 = 6.5
  assert.equal(a.precioPromPonderado, 6.5);
  assert.equal(a.lugarProcedencia, "Paita");
  assert.equal(a.diasConDato, 2);
  assert.equal(b.lugarProcedencia, "Sechura");
  assert.equal(b.precioPromPonderado, 9);
  assert.equal(acumulador.resumen().gruposMercado, 2);
});

test("sin mercado no crea grupo de mercado", () => {
  const acumulador = new AcumuladorMayorista();
  assert.equal(acumulador.agregar(fila({ mercado: null })), true);
  assert.equal(acumulador.resultado().length, 1);
  assert.equal(acumulador.resultadoMercado().length, 0);
});

test("descarta «Sin actividad» también en el agregado por mercado", () => {
  const acumulador = new AcumuladorMayorista();
  assert.equal(
    acumulador.agregar(
      fila({
        especie: "Sin actividad",
        ambito: "Sin actividad",
        volumenKg: 0,
        precioProm: 0,
      }),
    ),
    false,
  );
  assert.equal(acumulador.resultadoMercado().length, 0);
});

test("normaliza nombres y resuelve el ubigeo de región", () => {
  assert.equal(normalizarNombre("  La Libertad "), "la libertad");
  assert.equal(normalizarNombre("Áncash"), "ancash");
  assert.equal(
    ubigeoDeDepartamento("Lambayeque", REGIONES_PESCA_FALLBACK),
    "14",
  );
  assert.equal(ubigeoDeDepartamento("Desconocido", REGIONES_PESCA_FALLBACK), null);
});
