import { describe, expect, it } from 'vitest';

import {
  aActualizacionCorte,
  aConflicto,
  aDiff,
  aFormularioPublicoMultisectorial,
  aIaPropuesta,
  aPropuesta,
  aRespuestaPropuestaPublica,
  aVinculo,
  claseClima,
  claseEstadoSeguimiento,
  claseDe,
  climaSocialDe,
  esEstadoSustantivo,
  esEstadoTerminal,
  estadoSeguimientoDe,
  etiquetaCadencia,
  etiquetaCampo,
  etiquetaClase,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  madurezProbatoriaDe,
  politicaFuenteDe,
  requiereFuente,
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
