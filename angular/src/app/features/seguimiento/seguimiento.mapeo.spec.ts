import { describe, expect, it } from 'vitest';

import {
  aActualizacionCorte,
  aActorVinculado,
  aClimaHistorialItem,
  aCompromisoExtensiones,
  aConflicto,
  aDescripcionInicialSugerida,
  aDevolucionActores,
  aDiff,
  aEscalamiento,
  aFormularioPublicoMultisectorial,
  aIaPropuesta,
  aPercepcionActor,
  aPropuesta,
  aRendicionCuentas,
  aRespuestaPropuestaPublica,
  aSensemakingNota,
  aSesionMediacion,
  aVinculo,
  calidadRespuestaDe,
  canalDevolucionDe,
  claseClima,
  claseEstadoSeguimiento,
  claseDe,
  claseLegitimidad,
  climaSocialDe,
  cumplidoEnPapelDe,
  esEstadoSustantivo,
  esEstadoTerminal,
  estadoAcuseDe,
  estadoConsentimientoDe,
  estadoDevolucionDe,
  estadoSeguimientoDe,
  etiquetaCadencia,
  etiquetaCampo,
  etiquetaClase,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  etiquetaRespaldoDirectivo,
  expectativaConfianzaDe,
  legitimidadCalculada,
  madurezProbatoriaDe,
  participacionDeSesion,
  participacionSimetrica,
  percepcionActoresDe,
  politicaFuenteDe,
  requiereFuente,
  respaldoDirectivoDe,
  riesgoNivelDe,
  tendenciaClimaDe,
  textoAlertaActualizacion,
} from './seguimiento.mapeo';

describe('clases, estados, clima y madurez', () => {
  it('normaliza la clase con valor por defecto compromiso', () => {
    expect(claseDe('accion_sensible')).toBe('accion_sensible');
    expect(claseDe('ACCION SENSIBLE')).toBe('accion_sensible');
    expect(claseDe('multisectorial')).toBe('multisectorial');
    expect(claseDe(null)).toBe('compromiso');
    expect(claseDe('otra')).toBe('compromiso');
    expect(etiquetaClase('accion_sensible')).toBe('Acción sensible');
  });

  it('normaliza los cinco estados de seguimiento', () => {
    expect(estadoSeguimientoDe('en_proceso')).toBe('en_proceso');
    expect(estadoSeguimientoDe('EN PROCESO')).toBe('en_proceso');
    expect(estadoSeguimientoDe('cumplido')).toBe('cumplido');
    expect(estadoSeguimientoDe('desconocido')).toBe('sin_informacion');
    expect(etiquetaEstadoSeguimiento('incumplido')).toBe('Incumplido');
  });

  it('distingue estados sustantivos y terminales', () => {
    expect(esEstadoSustantivo('sin_informacion')).toBe(false);
    expect(esEstadoSustantivo('en_proceso')).toBe(true);
    expect(esEstadoSustantivo('incumplido')).toBe(true);
    expect(esEstadoTerminal('cumplido')).toBe(true);
    expect(esEstadoTerminal('desestimado')).toBe(true);
    expect(esEstadoTerminal('incumplido')).toBe(false);
  });

  it('normaliza clima social y madurez probatoria', () => {
    expect(climaSocialDe('tension_latente')).toBe('tension_latente');
    expect(climaSocialDe('')).toBeNull();
    expect(etiquetaClima('cuestionado')).toBe('Cuestionado');
    expect(madurezProbatoriaDe('con_evidencia')).toBe('con_evidencia');
    expect(madurezProbatoriaDe(null)).toBeNull();
    expect(etiquetaMadurez('verbal')).toBe('Reporte verbal');
  });

  it('asigna clases CSS estables', () => {
    expect(claseEstadoSeguimiento('cumplido')).toBe('seg-cumplido');
    expect(claseEstadoSeguimiento('incumplido')).toBe('seg-incumplido');
    expect(claseEstadoSeguimiento('en_proceso')).toBe('seg-en-proceso');
    expect(claseClima('cuestionado')).toBe('clima-cuestionado');
    expect(claseClima('tension_latente')).toBe('clima-tension');
  });
});

describe('política de fuente por clase', () => {
  it('compromiso y multisectorial exigen fuente en estado sustantivo', () => {
    expect(requiereFuente('compromiso', 'en_proceso', null)).toBe(true);
    expect(requiereFuente('compromiso', 'sin_informacion', null)).toBe(false);
    expect(requiereFuente('multisectorial', 'cumplido', null)).toBe(true);
    expect(politicaFuenteDe('compromiso').requiereFuente).toBe(true);
  });

  it('acción sensible permite fuente opcional salvo con_evidencia', () => {
    expect(requiereFuente('accion_sensible', 'en_proceso', 'verbal')).toBe(false);
    expect(requiereFuente('accion_sensible', 'en_proceso', 'borrador')).toBe(false);
    expect(requiereFuente('accion_sensible', 'en_proceso', 'con_evidencia')).toBe(true);
    expect(politicaFuenteDe('accion_sensible').requiereFuente).toBe(false);
  });
});

describe('cadencia y alerta', () => {
  it('etiqueta la cadencia según la clase', () => {
    expect(etiquetaCadencia('compromiso', 3, null)).toBe('Cada 3 meses');
    expect(etiquetaCadencia('compromiso', 1, null)).toBe('Cada 1 mes');
    expect(etiquetaCadencia('accion_sensible', null, 21)).toBe('Cada 21 días');
  });

  it('describe la alerta de 21 días y la cadencia vencida', () => {
    expect(
      textoAlertaActualizacion({
        clase: 'accion_sensible',
        alertaActualizacion: true,
        diasSinActualizacion: 25,
        cadenciaMeses: null,
        cadenciaDias: 21,
      }),
    ).toBe('Alerta de 21 días sin movimiento');
    expect(
      textoAlertaActualizacion({
        clase: 'compromiso',
        alertaActualizacion: true,
        diasSinActualizacion: 40,
        cadenciaMeses: 1,
        cadenciaDias: null,
      }),
    ).toContain('Cadencia vencida');
    expect(
      textoAlertaActualizacion({
        clase: 'compromiso',
        alertaActualizacion: false,
        diasSinActualizacion: 8,
        cadenciaMeses: 1,
        cadenciaDias: null,
      }),
    ).toBe('Actualizado hace 8 días');
  });
});

describe('mapeos de la API', () => {
  it('mapea un corte de actualización', () => {
    const corte = aActualizacionCorte({
      id: 'corte-1',
      version: 4,
      estadoSeguimiento: 'en_proceso',
      descripcionActual: 'Avance',
      climaSocial: 'tension_latente',
      madurezProbatoria: 'borrador',
      origen: 'manual',
    });
    expect(corte.id).toBe('corte-1');
    expect(corte.version).toBe(4);
    expect(corte.estadoSeguimiento).toBe('en_proceso');
    expect(corte.climaSocial).toBe('tension_latente');
    expect(corte.madurezProbatoria).toBe('borrador');
  });

  it('mapea propuesta con siglas de área y áreaTexto', () => {
    const propuesta = aPropuesta({
      id: 'p-1',
      areaId: 12,
      area: 'DCI',
      areaTexto: 'Dirección de Cooperación Internacional',
      estado: 'conflicto',
    });
    expect(propuesta.areaId).toBe(12);
    expect(propuesta.area).toBe('DCI');
    expect(propuesta.areaTexto).toBe('Dirección de Cooperación Internacional');
    expect(propuesta.estado).toBe('conflicto');
  });

  it('mapea un vínculo con su otro extremo', () => {
    const vinculo = aVinculo({
      id: 'v-1',
      tipo: 'deriva_de',
      direccion: 'saliente',
      otro: {
        id: 'c-2',
        codigo: 'CS-2026_COMP002',
        clase: 'compromiso',
        titulo: 'Compromiso origen',
        estadoSeguimiento: 'en_proceso',
      },
      nota: 'Deriva del acuerdo',
    });
    expect(vinculo.tipo).toBe('deriva_de');
    expect(vinculo.otro.clase).toBe('compromiso');
    expect(vinculo.otro.estadoSeguimiento).toBe('en_proceso');
  });

  it('mapea diff con campos y cambios', () => {
    const diff = aDiff({
      resumen: '1 campo',
      campos: [
        {
          campo: 'descripcionActual',
          valorAnterior: 'Antes',
          valorPropuesto: 'Después',
          cambios: [{ tipo: 'agregado', texto: 'Después' }],
        },
      ],
    });
    expect(diff.resumen).toBe('1 campo');
    expect(diff.campos).toHaveLength(1);
    expect(diff.campos[0].cambios[0].tipo).toBe('agregado');
    expect(etiquetaCampo('descripcionActual')).toBe('Descripción actual');
  });

  it('mapea conflicto y mediación con intereses y preguntas', () => {
    const conflicto = aConflicto({
      conflictoId: 'conf-1',
      estado: 'en_mediacion',
      propuestaIds: ['p-1', 'p-2'],
      discrepancias: [
        {
          campo: 'descripcionActual',
          versiones: [
            { area: 'DCI', texto: 'Versión A', fuente: 'Oficio 1', fecha: '2026-12-20' },
            { area: 'DAM', texto: 'Versión B', fuente: null, fecha: '2026-12-21' },
          ],
        },
      ],
      intereses: [
        {
          areaId: 12,
          area: 'DCI',
          interes: 'Reconocer avance parcial',
          restriccion: 'Sin presupuesto',
        },
      ],
      preguntas: ['¿Qué restricción impide aceptar?'],
      sintesis: 'Texto reconciliado',
      sintesisPropuesta: { descripcionActual: 'Texto reconciliado' },
    });
    expect(conflicto.id).toBe('conf-1');
    expect(conflicto.estado).toBe('en_mediacion');
    expect(conflicto.discrepancias[0].versiones).toHaveLength(2);
    expect(conflicto.intereses[0].restriccion).toBe('Sin presupuesto');
    expect(conflicto.preguntas).toHaveLength(1);
    expect(conflicto.sintesisPropuesta['descripcionActual']).toBe('Texto reconciliado');
  });

  it('mapea propuesta IA con política de fuente y citas', () => {
    const propuesta = aIaPropuesta({
      propuestaId: 'ia-1',
      tipo: 'actualizacion',
      politicaFuente: { clase: 'compromiso', requiereFuente: true, mensaje: 'Exige fuente' },
      propuestas: [
        {
          campo: 'descripcionActual',
          valorAnterior: 'Antes',
          valorPropuesto: 'Después',
          confianza: 'media',
          citas: [{ texto: 'Fragmento', fuente: 'Relatoría', offset: 10 }],
          requiereFuente: true,
          bloqueado: false,
        },
      ],
      modelo: 'determinista',
    });
    expect(propuesta.propuestaId).toBe('ia-1');
    expect(propuesta.politicaFuente.requiereFuente).toBe(true);
    expect(propuesta.propuestas[0].citas[0].fuente).toBe('Relatoría');
  });

  it('mapea el formulario público multisectorial y la respuesta de propuesta', () => {
    const formulario = aFormularioPublicoMultisectorial({
      formulario: {
        id: 'f-1',
        titulo: 'Actualización multisectorial',
        clase: 'multisectorial',
        tipo: 'multisectorial',
        area: { id: 12, siglas: 'DCI', nombre: 'Dirección' },
        mesa: { id: 'm-1', codigo: 'OAIPCS-005', titulo: 'Mesa' },
        camposPermitidos: ['descripcionActual', 'climaSocial'],
      },
      compromisos: [
        {
          id: 'c-1',
          codigo: 'OAIPCS-005_COMP001',
          titulo: 'Compromiso',
          descripcionActual: 'Actual',
          estadoSeguimiento: 'en_proceso',
          version: 3,
          ultimoCorte: { id: 'corte-1', version: 3, creadoEn: '2026-12-20' },
        },
      ],
      total: 1,
    });
    expect(formulario.formulario.clase).toBe('multisectorial');
    expect(formulario.formulario.area?.siglas).toBe('DCI');
    expect(formulario.compromisos[0].ultimoCorte?.id).toBe('corte-1');

    const respuesta = aRespuestaPropuestaPublica({
      ok: true,
      propuestas: [
        {
          id: 'p-1',
          compromisoId: 'c-1',
          estado: 'pendiente',
          diff: { resumen: 'Cambio', campos: [] },
          conflictoId: null,
        },
      ],
      conflictos: [],
    });
    expect(respuesta.ok).toBe(true);
    expect(respuesta.propuestas[0].estado).toBe('pendiente');
  });
});

describe('extensiones internas (migración 115)', () => {
  it('normaliza respaldo directivo, expectativa, percepción y calidad', () => {
    expect(respaldoDirectivoDe('alta_direccion')).toBe('alta_direccion');
    expect(respaldoDirectivoDe('Dirección OAIPCS')).toBe('direccion');
    expect(respaldoDirectivoDe(null)).toBe('ninguno');
    expect(etiquetaRespaldoDirectivo('sectorista')).toBe('Sectorista');
    expect(expectativaConfianzaDe(5)).toBe('alta');
    expect(expectativaConfianzaDe(3)).toBe('media');
    expect(expectativaConfianzaDe(1)).toBe('baja');
    expect(expectativaConfianzaDe('alto')).toBe('alta');
    expect(percepcionActoresDe('desfavorable')).toBe('desfavorable');
    expect(calidadRespuestaDe('cosmetico')).toBe('cosmetica');
    expect(riesgoNivelDe(true)).toBe('alto');
    expect(riesgoNivelDe(2)).toBe('medio');
    expect(estadoAcuseDe('con_reservas')).toBe('con_reservas');
    expect(estadoDevolucionDe('respondido')).toBe('respondido');
    expect(canalDevolucionDe('whatsapp')).toBe('whatsapp');
    expect(estadoConsentimientoDe('rechazado')).toBe('rechazado');
  });

  it('detecta cumplido en papel y calcula legitimidad', () => {
    expect(
      cumplidoEnPapelDe({ estado: 'cumplido', climaSocial: 'cuestionado' }),
    ).toBe(true);
    expect(
      cumplidoEnPapelDe({
        estado: 'cumplido',
        climaSocial: 'alineado',
        evidenciaRecepcionSocial: 'Acta de reunión',
      }),
    ).toBe(false);
    expect(cumplidoEnPapelDe({ estado: 'en_proceso', climaSocial: 'cuestionado' })).toBe(false);
    expect(
      legitimidadCalculada({ clima: 'alineado', percepcion: 'favorable', expectativa: 'alta' }),
    ).toBe('alta');
    expect(legitimidadCalculada({ clima: 'cuestionado', expectativa: 'baja' })).toBe('baja');
    expect(claseLegitimidad('baja')).toBe('legitimidad-baja');
  });

  it('mapea extensiones del compromiso y campos computados', () => {
    const extensiones = aCompromisoExtensiones({
      estadoSeguimiento: 'cumplido',
      climaSocial: 'tension_latente',
      respaldoDirectivo: 'direccion',
      causaRaiz: 'Falta de presupuesto',
      riesgoRecurrencia: 'alto',
      expectativaConfianza: 2,
      percepcionActores: 'desfavorable',
      bloqueoCronico: true,
      esTardia: true,
      climaHistorial: [{ fecha: '2026-12-01', climaSocial: 'cuestionado' }],
    });
    expect(extensiones.respaldoDirectivo).toBe('direccion');
    expect(extensiones.causaRaiz).toBe('Falta de presupuesto');
    expect(extensiones.riesgoRecurrencia).toBe('alto');
    expect(extensiones.expectativaConfianza).toBe('baja');
    expect(extensiones.bloqueoCronico).toBe(true);
    expect(extensiones.esTardia).toBe(true);
    expect(extensiones.cumplidoEnPapel).toBe(true);
    expect(extensiones.climaHistorial).toHaveLength(1);
    expect(etiquetaCampo('causaRaiz')).toBe('Causa raíz');
  });

  it('mapea escalamientos, sesiones, devoluciones, sensemaking y percepciones', () => {
    const escalamiento = aEscalamiento({
      id: 'e-1',
      motivo: 'Bloqueo recurrente',
      destinatario: 'Alta Dirección',
      oficio: 'Oficio 1',
    });
    expect(escalamiento.motivo).toBe('Bloqueo recurrente');

    const sesion = aSesionMediacion({
      id: 's-1',
      fecha: '2026-12-20',
      convocados: ['DCI', 'DAM'],
      asistentes: ['DCI'],
      posiciones: [{ area: 'DCI', posicion: 'Avance parcial', restriccion: 'Sin presupuesto' }],
      acuerdos: [{ descripcion: 'Revisar expediente', responsable: 'DCI' }],
      consentimientos: [{ area: 'DCI', estado: 'confirmado' }],
    });
    expect(sesion.convocados).toEqual(['DCI', 'DAM']);
    expect(sesion.posiciones[0].restriccion).toBe('Sin presupuesto');
    expect(sesion.acuerdos[0].descripcion).toBe('Revisar expediente');
    expect(sesion.consentimientos[0].estado).toBe('confirmado');
    expect(participacionSimetrica(sesion).simetrica).toBe(false);
    expect(participacionSimetrica(sesion).etiqueta).toContain('1/2');

    const devolucion = aDevolucionActores({
      id: 'd-1',
      mensaje: 'Avance registrado',
      canal: 'whatsapp',
      estado: 'recibido',
      confirmacionRecepcion: true,
    });
    expect(devolucion.canal).toBe('whatsapp');
    expect(devolucion.confirmacionRecepcion).toBe(true);

    const nota = aSensemakingNota({
      id: 'n-1',
      area: 'DCI',
      queSeEntendio: 'Se entendió el avance',
      queQuedoAmbiguo: 'Plazo',
      queSeAcordo: 'Revisar en enero',
      acuse: 'confirmado',
    });
    expect(nota.queSeAcordo).toBe('Revisar en enero');
    expect(nota.acuse).toBe('confirmado');

    const percepcion = aPercepcionActor({
      id: 'p-1',
      actor: 'Comunidad',
      percepcion: 'favorable',
      nota: 'Buena recepción',
    });
    expect(percepcion.percepcion).toBe('favorable');
  });

  it('mapea clima, actores, descripción sugerida y tendencia', () => {
    const item = aClimaHistorialItem({
      fecha: '2026-12-01',
      climaSocial: 'cuestionado',
      nota: 'Tensión',
    });
    expect(item.climaSocial).toBe('cuestionado');
    expect(
      tendenciaClimaDe([
        { id: null, fecha: '2026-11-01', climaSocial: 'cuestionado', nota: null, corteId: null, version: null },
        { id: null, fecha: '2026-12-01', climaSocial: 'alineado', nota: null, corteId: null, version: null },
      ]),
    ).toBe('mejora');

    const actor = aActorVinculado({
      id: 'a-1',
      nombre: 'Comunidad',
      expectativaConfianza: 'alta',
      climaSocial: 'alineado',
    });
    expect(actor.nombre).toBe('Comunidad');
    expect(actor.expectativaConfianza).toBe('alta');

    const sugerida = aDescripcionInicialSugerida({
      descripcion: 'Descripción sugerida',
      fuentes: ['Relatoría'],
    });
    expect(sugerida.descripcion).toBe('Descripción sugerida');
    expect(sugerida.fuentes).toEqual(['Relatoría']);
  });

  it('mapea las formas reales del backend (participantes, sensemaking, rendición)', () => {
    const sesion = aSesionMediacion({
      id: 's-1',
      fecha: '2026-12-20T10:00:00.000Z',
      enlaceReunion: 'https://meet.example/1',
      participantes: [
        { nombre: 'DCI', asistio: true },
        { nombre: 'DAM', asistio: false },
      ],
      participacion: { convocadas: 2, asistentes: 1, porcentaje: 50, simetrica: false },
      posiciones: [{ areaTexto: 'DCI', posicion: 'Avance parcial' }],
      acuerdos: [{ descripcion: 'Revisar expediente', sintesis: 'Síntesis', estado: 'acordado' }],
      consentimientos: [{ areaTexto: 'DCI', estado: 'confirmado' }],
    });
    expect(sesion.enlace).toBe('https://meet.example/1');
    expect(sesion.convocados).toEqual(['DCI', 'DAM']);
    expect(sesion.asistentes).toEqual(['DCI']);
    expect(sesion.posiciones[0].area).toBe('DCI');
    expect(sesion.acuerdos[0].sintesis).toBe('Síntesis');
    expect(sesion.consentimientos[0].area).toBe('DCI');
    expect(participacionDeSesion(sesion).etiqueta).toContain('1/2');

    const nota = aSensemakingNota({
      id: 'n-1',
      area: 'DCI',
      queEntendio: 'Se entendió',
      queAmbiguo: 'Plazo',
      queAcuerdo: 'Revisar en enero',
      estado: 'confirmado',
    });
    expect(nota.queSeEntendio).toBe('Se entendió');
    expect(nota.queQuedoAmbiguo).toBe('Plazo');
    expect(nota.queSeAcordo).toBe('Revisar en enero');
    expect(nota.acuse).toBe('confirmado');

    const percepcion = aPercepcionActor({
      id: 'p-1',
      actorNombre: 'Comunidad',
      percepcion: 'favorable',
      expectativaConfianza: 'alta',
      creadoEn: '2026-12-20T10:00:00.000Z',
    });
    expect(percepcion.actor).toBe('Comunidad');
    expect(percepcion.expectativaConfianza).toBe('alta');
    expect(percepcion.fecha).toBe('2026-12-20T10:00:00.000Z');

    const actor = aActorVinculado({
      id: 'a-1',
      actorNombre: 'Comunidad',
      rol: 'ospa',
      expectativaConfianza: 'alta',
    });
    expect(actor.nombre).toBe('Comunidad');
    expect(actor.rol).toBe('ospa');

    const rendicion = aRendicionCuentas({
      compromiso: {
        id: 'comp-1',
        codigo: 'CS-1',
        titulo: 'Compromiso',
        legitimidad: 'alta',
        cumplidoEnPapel: false,
        riesgoPolitico: true,
      },
      devoluciones: [{ id: 'd-1', estado: 'recibido' }],
      percepciones: [{ id: 'p-1', percepcion: 'favorable' }],
      resumen: { devoluciones: 1, recibidas: 1, percepciones: 1, favorables: 1 },
      bucle: 'en_curso',
    });
    expect(rendicion.compromiso.codigo).toBe('CS-1');
    expect(rendicion.compromiso.riesgoPolitico).toBe(true);
    expect(rendicion.devoluciones).toHaveLength(1);
    expect(rendicion.percepciones).toHaveLength(1);
    expect(rendicion.bucle).toBe('en_curso');
  });
});
