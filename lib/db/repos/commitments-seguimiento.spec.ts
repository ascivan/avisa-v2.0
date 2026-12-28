import assert from "node:assert/strict";
import { test } from "node:test";

import {
  camposEfectivosDesdeFila,
  hashContenido,
  type CamposEfectivos,
} from "./commitments-reglas.ts";

const BASE_ROW: Record<string, unknown> = {
  estado_seguimiento_id: 2,
  titulo: "Título",
  descripcion_inicial: "Inicial",
  descripcion_actual: "Actual",
  fuente_tipo: "relatoria",
  fuente_actualizacion: "Relatoría 1",
  documento_fuente_id: null,
  cadencia_meses: 1,
  cadencia_dias: null,
  madurez_probatoria: null,
  clima_social: "alineado",
  clima_social_nota: null,
  respaldo_directivo: "ninguno",
  requerimiento_oficio: null,
  requerimiento_fecha: null,
  requerimiento_destinatario: null,
  causa_raiz: null,
  medida_preventiva: null,
  riesgo_recurrencia: null,
  proxima_revision_recurrencia: null,
  resultados_intangibles: null,
  evidencia_recepcion_social: null,
  expectativa_confianza: null,
  percepcion_actores: null,
  percepcion_actores_nota: null,
  legitimidad_territorial: null,
};

const BASE_CAMPOS: CamposEfectivos = camposEfectivosDesdeFila(BASE_ROW);

type CasoExtension = {
  campo: keyof CamposEfectivos;
  columna: string;
  valorFila: unknown;
  valorEsperado: unknown;
  valorHash: unknown;
};

const CASOS_EXTENSION: readonly CasoExtension[] = [
  {
    campo: "respaldoDirectivo",
    columna: "respaldo_directivo",
    valorFila: "alta_direccion",
    valorEsperado: "alta_direccion",
    valorHash: "alta_direccion",
  },
  {
    campo: "requerimientoOficio",
    columna: "requerimiento_oficio",
    valorFila: "OFICIO-115",
    valorEsperado: "OFICIO-115",
    valorHash: "OFICIO-115",
  },
  {
    campo: "requerimientoFecha",
    columna: "requerimiento_fecha",
    valorFila: new Date(2026, 0, 15),
    valorEsperado: "2026-01-15",
    valorHash: "2026-01-15",
  },
  {
    campo: "requerimientoDestinatario",
    columna: "requerimiento_destinatario",
    valorFila: "Alta Dirección",
    valorEsperado: "Alta Dirección",
    valorHash: "Alta Dirección",
  },
  {
    campo: "causaRaiz",
    columna: "causa_raiz",
    valorFila: "Causa raíz",
    valorEsperado: "Causa raíz",
    valorHash: "Causa raíz",
  },
  {
    campo: "medidaPreventiva",
    columna: "medida_preventiva",
    valorFila: "Medida preventiva",
    valorEsperado: "Medida preventiva",
    valorHash: "Medida preventiva",
  },
  {
    campo: "riesgoRecurrencia",
    columna: "riesgo_recurrencia",
    valorFila: "alto",
    valorEsperado: "alto",
    valorHash: "alto",
  },
  {
    campo: "proximaRevisionRecurrencia",
    columna: "proxima_revision_recurrencia",
    valorFila: "2026-02-20",
    valorEsperado: "2026-02-20",
    valorHash: "2026-02-20",
  },
  {
    campo: "resultadosIntangibles",
    columna: "resultados_intangibles",
    valorFila: "Confianza recuperada",
    valorEsperado: "Confianza recuperada",
    valorHash: "Confianza recuperada",
  },
  {
    campo: "evidenciaRecepcionSocial",
    columna: "evidencia_recepcion_social",
    valorFila: "Acta de reunión",
    valorEsperado: "Acta de reunión",
    valorHash: "Acta de reunión",
  },
  {
    campo: "expectativaConfianza",
    columna: "expectativa_confianza",
    valorFila: "alta",
    valorEsperado: "alta",
    valorHash: "alta",
  },
  {
    campo: "percepcionActores",
    columna: "percepcion_actores",
    valorFila: "favorable",
    valorEsperado: "favorable",
    valorHash: "favorable",
  },
  {
    campo: "percepcionActoresNota",
    columna: "percepcion_actores_nota",
    valorFila: "Nota de percepción",
    valorEsperado: "Nota de percepción",
    valorHash: "Nota de percepción",
  },
  {
    campo: "legitimidadTerritorial",
    columna: "legitimidad_territorial",
    valorFila: "alta",
    valorEsperado: "alta",
    valorHash: "alta",
  },
];

test("camposEfectivosDesdeFila mapea cada campo de extensión", () => {
  for (const caso of CASOS_EXTENSION) {
    const campos = camposEfectivosDesdeFila({
      ...BASE_ROW,
      [caso.columna]: caso.valorFila,
    });
    assert.equal(
      campos[caso.campo],
      caso.valorEsperado,
      `campo ${caso.campo} (${caso.columna})`,
    );
  }
});

test("hashContenido cambia con cada campo de extensión", () => {
  const base = hashContenido(BASE_CAMPOS);
  for (const caso of CASOS_EXTENSION) {
    const hash = hashContenido({
      ...BASE_CAMPOS,
      [caso.campo]: caso.valorHash,
    });
    assert.notEqual(
      hash,
      base,
      `el hash debe cambiar al modificar ${caso.campo}`,
    );
  }
});

test("hashContenido normaliza espacios y fechas de extensión", () => {
  const base = hashContenido(BASE_CAMPOS);
  const conEspacios = hashContenido({
    ...BASE_CAMPOS,
    causaRaiz: "  Causa raíz  ",
  });
  assert.equal(conEspacios, hashContenido({ ...BASE_CAMPOS, causaRaiz: "Causa raíz" }));
  assert.notEqual(conEspacios, base);

  const fechaDate = camposEfectivosDesdeFila({
    ...BASE_ROW,
    requerimiento_fecha: new Date(2026, 0, 15),
  });
  const fechaTexto = camposEfectivosDesdeFila({
    ...BASE_ROW,
    requerimiento_fecha: "2026-01-15",
  });
  assert.equal(fechaDate.requerimientoFecha, "2026-01-15");
  assert.equal(hashContenido(fechaDate), hashContenido(fechaTexto));
});

test("hashContenido no cambia si ningún campo core ni de extensión cambia", () => {
  const h1 = hashContenido(BASE_CAMPOS);
  const h2 = hashContenido(camposEfectivosDesdeFila({ ...BASE_ROW }));
  assert.equal(h1, h2);
});
