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
  normalizarPosicionActorVinculo,
  normalizarRespaldoDirectivo,
  normalizarRiesgoRecurrencia,
  normalizarRolActorVinculo,
} from "./commitments-extensiones-reglas.ts";
import {
  extraerNivelRiesgoClima,
  normalizarNivelRiesgo,
} from "./commitments-clima-reglas.ts";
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
  assert.equal(normalizarPosicionActorVinculo("A favor"), "a_favor");
  assert.equal(normalizarPosicionActorVinculo("neutral"), "neutral");
  assert.equal(normalizarPosicionActorVinculo("En contra"), "en_contra");
  assert.equal(normalizarPosicionActorVinculo("indeciso"), null);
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
      estadoSeguimiento: "cumplido",
      climaSocial: "alineado",
      evidenciaRecepcionSocial: "Acta de reunión",
      riesgoRecurrencia: "alto",
    }),
    true,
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
    "sin_datos",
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
    "flujo_interno",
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

test("bloqueo crónico: cadencia por defecto, límites y clase nula", () => {
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: 42,
      cadenciaDias: null,
    }),
    true,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: 41,
      cadenciaDias: null,
    }),
    false,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: 59,
      cadenciaDias: 30,
    }),
    false,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: "accion_sensible",
      diasSinActualizacion: 60,
      cadenciaDias: 30,
    }),
    true,
  );
  assert.equal(
    calcularBloqueoCronico({
      clase: null,
      diasSinActualizacion: 100,
      cadenciaDias: 21,
    }),
    false,
  );
});

test("cumplido en papel: tensión latente, evidencia en blanco y riesgo alto", () => {
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "tension_latente",
      evidenciaRecepcionSocial: "Acta de reunión",
      riesgoRecurrencia: "bajo",
    }),
    true,
  );
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "alineado",
      evidenciaRecepcionSocial: "   ",
      riesgoRecurrencia: "bajo",
    }),
    true,
  );
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "alineado",
      evidenciaRecepcionSocial: "Acta de reunión",
      riesgoRecurrencia: "alto",
    }),
    true,
  );
  assert.equal(
    calcularCumplidoEnPapel({
      estadoSeguimiento: "cumplido",
      climaSocial: "alineado",
      evidenciaRecepcionSocial: "Acta de reunión",
      riesgoRecurrencia: "medio",
    }),
    false,
  );
});

test("riesgo político por alerta o conflicto abierto", () => {
  assert.equal(
    calcularRiesgoPolitico({
      priorizado: false,
      alertaActualizacion: true,
      conflictoAbierto: false,
      nivelRiesgoCaso: null,
    }),
    true,
  );
  assert.equal(
    calcularRiesgoPolitico({
      priorizado: false,
      alertaActualizacion: false,
      conflictoAbierto: true,
      nivelRiesgoCaso: null,
    }),
    true,
  );
  assert.equal(
    calcularRiesgoPolitico({
      priorizado: false,
      alertaActualizacion: false,
      conflictoAbierto: false,
      nivelRiesgoCaso: null,
    }),
    false,
  );
});

test("legitimidad derivada por expectativa, percepción y valor explícito", () => {
  assert.equal(calcularLegitimidad({ expectativaConfianza: "baja" }), "baja");
  assert.equal(calcularLegitimidad({ percepcionActores: "desfavorable" }), "baja");
  assert.equal(calcularLegitimidad({ expectativaConfianza: "media" }), "media");
  assert.equal(calcularLegitimidad({ percepcionActores: "neutra" }), "media");
  assert.equal(calcularLegitimidad({}), "alta");
  assert.equal(
    calcularLegitimidad({
      legitimidadTerritorial: "media",
      climaSocial: "cuestionado",
    }),
    "media",
  );
});

test("calidad de respuesta con tildes, signos y nulos", () => {
  assert.equal(
    evaluarCalidadRespuesta("Se realizo la reunion", "Se realizó la reunión."),
    "cosmetica",
  );
  assert.equal(evaluarCalidadRespuesta("A", "B"), "sustantiva");
  assert.equal(evaluarCalidadRespuesta(null, ""), "sin_cambio");
  assert.equal(evaluarCalidadRespuesta("   ", ""), "sin_cambio");
  assert.equal(evaluarCalidadRespuesta("Texto", null), "sustantiva");
});

test("versión tardía por corte o por versión base", () => {
  assert.equal(
    calcularEsTardia({ corteId: "corte-1", ultimoCorteId: "corte-2" }),
    true,
  );
  assert.equal(
    calcularEsTardia({ versionBase: 1, versionActual: 2 }),
    true,
  );
  assert.equal(
    calcularEsTardia({ versionBase: 2, versionActual: 2 }),
    false,
  );
  assert.equal(calcularEsTardia({}), false);
});

test("tendencia de clima ignora nulos y ordena por fecha", () => {
  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: "2026-11-01", climaSocial: "alineado" },
      { version: 2, fecha: "2026-12-01", climaSocial: null },
      { version: 3, fecha: "2027-01-01", climaSocial: "cuestionado" },
    ]),
    "deterioro",
  );
  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: "2026-11-01", climaSocial: "cuestionado" },
      { version: 2, fecha: "2026-12-01", climaSocial: "alineado" },
    ]),
    "mejora",
  );
  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: "2026-11-01", climaSocial: "alineado" },
      { version: 2, fecha: "2026-12-01", climaSocial: "alineado" },
    ]),
    "estable",
  );
  assert.equal(calcularTendenciaClima([]), "sin_datos");
  assert.equal(
    calcularTendenciaClima([
      { version: 1, fecha: null, climaSocial: null },
      { version: 2, fecha: null, climaSocial: null },
    ]),
    "sin_datos",
  );
});

test("participación simétrica acota asistentes y valores negativos", () => {
  assert.deepEqual(calcularParticipacionSimetrica(3, 5), {
    convocadas: 3,
    asistentes: 5,
    porcentaje: 100,
    simetrica: true,
  });
  assert.deepEqual(calcularParticipacionSimetrica(-1, 2), {
    convocadas: 0,
    asistentes: 2,
    porcentaje: 0,
    simetrica: false,
  });
});

test("normalización adicional de catálogos de extensión", () => {
  assert.equal(normalizarRespaldoDirectivo("ninguna"), "ninguno");
  assert.equal(normalizarRiesgoRecurrencia("baja"), "bajo");
  assert.equal(normalizarExpectativaConfianza("alto"), "alta");
  assert.equal(normalizarPercepcionActores("neutro"), "neutra");
  assert.equal(normalizarNivelEscalamiento("direccion_oaipcs"), "direccion");
  assert.equal(normalizarEstadoEscalamiento("en_atencion"), "en_atencion");
  assert.equal(normalizarEstadoSesion("cancelada"), "cancelada");
  assert.equal(normalizarEstadoConsentimiento("confirmada"), "confirmado");
  assert.equal(normalizarEstadoSensemaking("con_reserva"), "con_reservas");
  assert.equal(normalizarCanalDevolucion("email"), "correo");
  assert.equal(normalizarEstadoDevolucion("enviada"), "enviado");
  assert.equal(normalizarRolActorVinculo("lideres"), "lider");
  assert.equal(normalizarPosicionActorVinculo("a_favor"), "a_favor");
  assert.equal(normalizarPosicionActorVinculo("apoyo"), "a_favor");
  assert.equal(normalizarPosicionActorVinculo("neutro"), "neutral");
  assert.equal(normalizarPosicionActorVinculo("en_contra"), "en_contra");
  assert.equal(normalizarPosicionActorVinculo("contra"), "en_contra");
  assert.equal(normalizarPosicionActorVinculo(""), null);
  assert.equal(normalizarModoFormulario("compacto"), "minimo");
});

test("nivel de riesgo de reportes de clima social", () => {
  assert.equal(normalizarNivelRiesgo("Alto"), "alto");
  assert.equal(normalizarNivelRiesgo("NIVEL MODERADO"), "medio");
  assert.equal(normalizarNivelRiesgo("riesgo bajo"), "bajo");
  assert.equal(normalizarNivelRiesgo("desconocido"), null);

  assert.equal(extraerNivelRiesgoClima({ nivel_riesgo: "Alto" }), "alto");
  assert.equal(
    extraerNivelRiesgoClima({
      c28: "⚠️ 5. ANÁLISIS DE RIESGO\n🟠 LOGÍSTICO Y SOCIAL — NIVEL MODERADO\n🟠 POLÍTICO — NIVEL MEDIO",
    }),
    "medio",
  );
  assert.equal(
    extraerNivelRiesgoClima({ c28: "NIVEL ALTO\nNIVEL BAJO" }),
    "alto",
  );
  assert.equal(
    extraerNivelRiesgoClima({
      c14: "El riesgo alto de confrontación se mantiene.",
    }),
    "alto",
  );
  assert.equal(
    extraerNivelRiesgoClima({ c14: "Sin mención de riesgo." }),
    null,
  );
  assert.equal(
    extraerNivelRiesgoClima(null, "Riesgo moderado en la zona."),
    "medio",
  );
});

test("feature flags por defecto: claves únicas, núcleo y extensiones", () => {
  const claves = FEATURE_FLAG_DEFAULTS.map((flag) => flag.clave);
  assert.equal(new Set(claves).size, claves.length);
  assert.equal(claves.length, 17);
  assert.equal(
    FEATURE_FLAG_DEFAULTS.filter((flag) => !flag.esExtension).length,
    3,
  );
  assert.equal(
    FEATURE_FLAG_DEFAULTS.filter((flag) => flag.esExtension).length,
    14,
  );
  for (const clave of [
    "nucleo_compromisos",
    "nucleo_acciones_sensibles",
    "nucleo_multisectoriales",
    "ia_chat",
    "enlaces_externos",
    "alertas_21_dias",
    "escalamientos",
    "sesiones_mediacion",
    "devolucion_actores",
    "sensemaking",
    "percepcion_actores",
    "vinculo_actores",
    "tendencia_clima",
    "rendicion_cuentas",
    "descripcion_inicial_ia",
    "formulario_minimo",
    "flujo_interno",
  ]) {
    assert.ok(claves.includes(clave), `falta el flag ${clave}`);
  }
});
