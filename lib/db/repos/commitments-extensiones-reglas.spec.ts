import assert from "node:assert/strict";
import { test } from "node:test";

import {
  calcularBloqueoCronico,
  calcularCumplidoEnPapel,
  calcularEsTardia,
  calcularLegitimidad,
  calcularParticipacionSimetrica,
  calcularRiesgoPolitico,
  calcularTendenciaClima,
  evaluarCalidadRespuesta,
  normalizarCanalDevolucion,
  normalizarEstadoConsentimiento,
  normalizarEstadoDevolucion,
  normalizarEstadoEscalamiento,
  normalizarEstadoSensemaking,
  normalizarEstadoSesion,
  normalizarExpectativaConfianza,
  normalizarLegitimidad,
  normalizarModoFormulario,
  normalizarNivelEscalamiento,
  normalizarPercepcionActores,
  normalizarRespaldoDirectivo,
  normalizarRiesgoRecurrencia,
  normalizarRolActorVinculo,
} from "./commitments-extensiones-reglas.ts";
import { FEATURE_FLAG_DEFAULTS } from "./feature-flags-defaults.ts";

test("normalización tolerante de los catálogos de extensión", () => {
  assert.equal(normalizarRespaldoDirectivo("Alta Dirección"), "alta_direccion");
  assert.equal(normalizarRespaldoDirectivo("sectorista"), "sectorista");
  assert.equal(normalizarRespaldoDirectivo("otro"), null);

  assert.equal(normalizarRiesgoRecurrencia("Medio"), "medio");
  assert.equal(normalizarRiesgoRecurrencia("alto"), "alto");
  assert.equal(normalizarRiesgoRecurrencia("x"), null);

  assert.equal(normalizarExpectativaConfianza("Baja"), "baja");
  assert.equal(normalizarExpectativaConfianza("media"), "media");
  assert.equal(normalizarExpectativaConfianza("x"), null);

  assert.equal(normalizarPercepcionActores("Desfavorable"), "desfavorable");
  assert.equal(normalizarPercepcionActores("neutra"), "neutra");
  assert.equal(normalizarPercepcionActores("x"), null);

  assert.equal(normalizarLegitimidad("Alta"), "alta");
  assert.equal(normalizarLegitimidad("x"), null);

  assert.equal(normalizarNivelEscalamiento("Alta Dirección"), "alta_direccion");
  assert.equal(normalizarEstadoEscalamiento("En atención"), "en_atencion");
  assert.equal(normalizarEstadoSesion("Realizada"), "realizada");
  assert.equal(normalizarEstadoConsentimiento("Con reservas"), "con_reservas");
  assert.equal(normalizarEstadoSensemaking("confirmado"), "confirmado");
  assert.equal(normalizarCanalDevolucion("WhatsApp"), "whatsapp");
  assert.equal(normalizarEstadoDevolucion("Respondido"), "respondido");
  assert.equal(normalizarRolActorVinculo("Espacio de diálogo"), "espacio_dialogo");
  assert.equal(normalizarModoFormulario("Mínimo"), "minimo");
  assert.equal(normalizarModoFormulario("completo"), "completo");
});

test("bloqueo crónico: dos ciclos de cadencia en acciones sensibles", () => {
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: 42,
      cadenciaDias: 21,
    }),
    true,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: 41,
      cadenciaDias: 21,
    }),
    false,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: "compromiso",
      diasSinActualizacion: 100,
      cadenciaDias: 21,
    }),
    false,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: null,
      cadenciaDias: 21,
    }),
    false,
  );
});

test("cumplido en papel: clima en riesgo, sin evidencia social o recurrencia alta", () => {
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "cuestionado",
      evidenciaRecepcionSocial: "Acta de reunión",
      riesgoRecurrencia: "bajo",
    }),
    true,
  );
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "alineado",
      evidenciaRecepcionSocial: "",
      riesgoRecurrencia: "bajo",
    }),
    true,
  );
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "alineado",
      evidenciaRecepcionSocial: "Acta de reunión",
      riesgoRecurrencia: "bajo",
    }),
    false,
  );
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "en_proceso",
      climaSocial: "cuestionado",
      evidenciaRecepcionSocial: null,
      riesgoRecurrencia: "alto",
    }),
    false,
  );
});

test("riesgo político inmediato y legitimidad derivada", () => {
  assert.equal(
    calcularRiesgoPolitico({
      priorizado: true,
      alertaActualizacion: false,
      conflictoAbierto: false,
      nivelRiesgoCaso: "Bajo",
    }),
    true,
  );
  assert.equal(
    calcularRiesgoPolitico({
      priorizado: false,
      alertaActualizacion: false,
      conflictoAbierto: false,
      nivelRiesgoCaso: "Alto",
    }),
    true,
  );
  assert.equal(
    calcularRiesgoPolitico({
      priorizado: false,
      alertaActualizacion: false,
      conflictoAbierto: false,
      nivelRiesgoCaso: "Bajo",
    }),
    false,
  );

  assert.equal(
    calcularLegitimidad({
      legitimidadTerritorial: "alta",
      climaSocial: "cuestionado",
    }),
    "alta",
  );
  assert.equal(
    calcularLegitimidad({ climaSocial: "cuestionado" }),
    "baja",
  );
  assert.equal(
    calcularLegitimidad({ climaSocial: "tension_latente" }),
    "media",
  );
  assert.equal(
    calcularLegitimidad({
      climaSocial: "alineado",
      expectativaConfianza: "alta",
      percepcionActores: "favorable",
    }),
    "alta",
  );
  assert.equal(
    calcularLegitimidad({ climaSocial: "alineado", cumplidoEnPapel: true }),
    "baja",
  );
});

test("calidad de respuesta: sustantiva, cosmética o sin cambio", () => {
  assert.equal(
    evaluarCalidadRespuesta("Se realizó la reunión.", "Se realizó la reunión."),
    "sin_cambio",
  );
  assert.equal(
    evaluarCalidadRespuesta("Se realizo la reunion", "  SE REALIZÓ LA REUNIÓN. "),
    "cosmetica",
  );
  assert.equal(
    evaluarCalidadRespuesta("Se realizó la reunión.", "Se publicó el cronograma."),
    "sustantiva",
  );
  assert.equal(evaluarCalidadRespuesta(null, null), "sin_cambio");
  assert.equal(evaluarCalidadRespuesta("", "Nuevo texto"), "sustantiva");
});

test("versión tardía y tendencia de clima", () => {
  assert.equal(
    calcularEsTardia({
      corteId: "corte-1",
      ultimoCorteId: "corte-2",
      versionBase: 1,
      versionActual: 2,
    }),
    true,
  );
  assert.equal(
    calcularEsTardia({
      corteId: "corte-2",
      ultimoCorteId: "corte-2",
      versionBase: 2,
      versionActual: 2,
    }),
    false,
  );
  assert.equal(
    calcularEsTardia({ versionBase: 1, versionActual: 3 }),
    true,
  );

  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: null, climaSocial: "alineado" },
      { version: 2, fecha: null, climaSocial: "cuestionado" },
    ]),
    "deterioro",
  );
  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: null, climaSocial: "cuestionado" },
      { version: 2, fecha: null, climaSocial: "alineado" },
    ]),
    "mejora",
  );
  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: null, climaSocial: "alineado" },
      { version: 2, fecha: null, climaSocial: "alineado" },
    ]),
    "estable",
  );
  assert.equal(
    calcularTendenciaClima([{ version: 1, fecha: null, climaSocial: "alineado" }]),
    "sin_dato",
  );
});

test("participación simétrica y feature flags por defecto", () => {
  assert.deepEqual(calcularParticipacionSimetrica(3, 3), {
    convocadas: 3,
    asistentes: 3,
    porcentaje: 100,
    simetrica: true,
  });
  assert.equal(calcularParticipacionSimetrica(3, 2).simetrica, false);
  assert.equal(calcularParticipacionSimetrica(0, 0).simetrica, false);

  const claves = new Set(FEATURE_FLAG_DEFAULTS.map((flag) => flag.clave));
  for (const clave of [
    "ia_chat",
    "enlaces_externos",
    "alertas_21_dias",
    "escalamientos",
    "sesiones_mediacion",
    "devolucion_actores",
    "sensemaking",
    "percepcion_actores",
    "rendicion_cuentas",
    "formulario_minimo",
  ]) {
    assert.ok(claves.has(clave), `falta el flag ${clave}`);
  }
  assert.ok(FEATURE_FLAG_DEFAULTS.every((flag) => flag.activo));
  assert.ok(
    FEATURE_FLAG_DEFAULTS.some(
      (flag) => flag.clave === "nucleo_compromisos" && !flag.esExtension,
    ),
  );
  assert.ok(
    FEATURE_FLAG_DEFAULTS.some(
      (flag) => flag.clave === "ia_chat" && flag.esExtension,
    ),
  );
});
