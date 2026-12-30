import { describe, expect, it } from 'vitest';

import type { CompromisoCaso } from '../../dominio/mapeo';
import {
  ESTADOS_HITO,
  TIPOS_COMPROMISO,
  aCompromiso,
  aCompromisosCaso,
  aDetalleCompromiso,
  aSugerenciaUsuario,
  avanceHitosDe,
  estadoCumplimientoDe,
  estadoHitoDe,
  etiquetaClasificacionAlcance,
  etiquetaDemandaVinculada,
  etiquetaFormalVerbal,
  etiquetaFuente,
  etiquetaPuntoFocal,
  formatearFecha,
  fuenteDe,
  resolverVencimiento,
  resumenValidacionHitos,
  situacionDe,
  type Compromiso,
  type Hito,
} from './compromiso.mapeo';
import {
  etiquetaTendenciaRiesgoClima,
  tendenciaRiesgoClimaDe,
  type ClimaReporte,
} from '../seguimiento/seguimiento.mapeo';

/** 23/11/2026, fecha fija para no depender del reloj de la máquina. */
const HOY = new Date(2026, 10, 23);

function compromiso(parcial: Partial<Compromiso> = {}): Compromiso {
  return {
    id: 'comp-1',
    codigo: 'CM-1',
    accion: 'Acción de prueba',
    casoId: null,
    casoCodigo: null,
    casoTitulo: null,
    region: null,
    mesaId: null,
    mesaCodigo: null,
    mesaTitulo: null,
    mesaTipoEspacioId: null,
    mesaTipoEspacio: null,
    demandaId: null,
    demandaCodigo: null,
    demandaTexto: null,
    tipo: 'Articulación y gestión',
    clasificacionAlcance: null,
    formalVerbal: null,
    asumidoMinistro: false,
    nivelGobierno: null,
    estado: 'En proceso',
    estadoCategoria: null,
    terminal: false,
    fechaInicio: null,
    fechaVencimiento: null,
    fechaVencimientoEfectiva: null,
    origenVencimiento: null,
    unidad: null,
    institucionSiglas: null,
    institucionNombre: null,
    alcance: null,
    tematica: null,
    atiendeGenero: false,
    puntoFocalUsuarioId: null,
    puntoFocalTexto: null,
    puntoFocal: null,
    evidenciaUri: null,
    criteriosSmart: null,
    documentoOrigenId: null,
    origen: null,
    confianza: null,
    validado: false,
    anuladoEn: null,
    motivoAnulacion: null,
    anuladoPor: null,
    anuladoPorNombre: null,
    anulacionId: null,
    ultimaActualizacion: null,
    clasificacion: 1,
    priorizado: false,
    priorizadoOrigen: null,
    clase: 'compromiso',
    titulo: null,
    descripcionInicial: null,
    descripcionActual: null,
    estadoSeguimiento: 'sin_informacion',
    estadoSeguimientoTerminal: false,
    fechaUltimaActualizacion: null,
    fechaUltimaActualizacionEfectiva: null,
    diasSinActualizacion: null,
    alertaActualizacion: false,
    fuenteTipo: null,
    fuenteActualizacion: null,
    documentoFuenteId: null,
    cadenciaMeses: null,
    cadenciaDias: null,
    madurezProbatoria: null,
    climaSocial: null,
    climaSocialNota: null,
    version: 1,
    esLegado: false,
    mesaOrigenId: null,
    hitos: [],
    proximoHito: null,
    vencido: false,
    respaldoDirectivo: 'ninguno',
    requerimientoOficio: null,
    requerimientoFecha: null,
    requerimientoDestinatario: null,
    causaRaiz: null,
    medidaPreventiva: null,
    riesgoRecurrencia: null,
    proximaRevisionRecurrencia: null,
    resultadosIntangibles: null,
    evidenciaRecepcionSocial: null,
    expectativaConfianza: null,
    percepcionActores: null,
    percepcionActoresNota: null,
    legitimidadTerritorial: null,
    bloqueoCronico: false,
    cumplidoEnPapel: false,
    riesgoPolitico: null,
    legitimidad: null,
    calidadRespuesta: null,
    esTardia: false,
    climaHistorial: [],
    ...parcial,
  };
}

function hito(parcial: Partial<Hito> = {}): Hito {
  return {
    id: 'hito-1',
    codigo: null,
    descripcion: null,
    fecha: null,
    fechaReal: null,
    estado: 'Registrado',
    terminal: false,
    validacion: null,
    descripcionEvidencia: null,
    linkEvidencia: null,
    responsableTexto: null,
    responsableUsuarioId: null,
    unidad: null,
    madurezProbatoria: null,
    fuenteTipo: null,
    fuenteActualizacion: null,
    documentoFuenteId: null,
    fechaTexto: null,
    fechaRealTexto: null,
    actualizadoEn: null,
    actualizadoPor: null,
    actualizadoPorNombre: null,
    ...parcial,
  };
}

describe('estadoCumplimientoDe', () => {
  it('etiqueta «Cumplido» cuando el estado registrado lo es', () => {
    expect(estadoCumplimientoDe(compromiso({ estado: 'Cumplido' }))).toBe('Cumplido');
  });

  it('etiqueta «No cumplido» para un estado terminal distinto de Cumplido', () => {
    expect(estadoCumplimientoDe(compromiso({ estado: 'Redefinido', terminal: true }))).toBe(
      'No cumplido',
    );
    expect(estadoCumplimientoDe(compromiso({ estado: 'Desestimado', terminal: true }))).toBe(
      'No cumplido',
    );
  });

  it('deduce el terminal por el estado aunque la API no mande la bandera', () => {
    expect(estadoCumplimientoDe(compromiso({ estado: 'Redefinido' }))).toBe('No cumplido');
    expect(estadoCumplimientoDe(compromiso({ estado: 'Desestimado' }))).toBe('No cumplido');
  });

  it('etiqueta «No cumplido» cuando todos los hitos lo están', () => {
    expect(
      estadoCumplimientoDe(
        compromiso({
          estado: 'En proceso',
          hitos: [
            hito({ id: 'h1', estado: 'No cumplido' }),
            hito({ id: 'h2', estado: 'No cumplido' }),
          ],
        }),
      ),
    ).toBe('No cumplido');
  });

  it('se queda en «En proceso» si algún hito no está en «No cumplido»', () => {
    expect(
      estadoCumplimientoDe(
        compromiso({
          estado: 'En proceso',
          hitos: [
            hito({ id: 'h1', estado: 'No cumplido' }),
            hito({ id: 'h2', estado: 'Cumplido' }),
          ],
        }),
      ),
    ).toBe('En proceso');
  });

  it('conserva «Por iniciar» y cae en «En proceso» en cualquier otro caso', () => {
    expect(estadoCumplimientoDe(compromiso({ estado: 'Por iniciar' }))).toBe('Por iniciar');
    expect(estadoCumplimientoDe(compromiso({ estado: 'En proceso' }))).toBe('En proceso');
  });

  it('no marca «No cumplido» cuando no hay hitos', () => {
    expect(estadoCumplimientoDe(compromiso({ estado: 'En proceso', hitos: [] }))).toBe(
      'En proceso',
    );
  });
});

describe('fuente del compromiso', () => {
  it('prefiere el documento de origen y, si no hay, la reunión', () => {
    const documento = { codigo: 'DOC-1', titulo: 'Acta', fecha: '2026-11-20' };
    const reunion = { codigo: 'REU-1', titulo: 'Mesa de diálogo', fecha: null };

    expect(fuenteDe(documento, reunion)).toBe(documento);
    expect(fuenteDe(null, reunion)).toBe(reunion);
    expect(fuenteDe({ codigo: null, titulo: null, fecha: null }, reunion)).toBe(reunion);
    expect(fuenteDe(null, null)).toBeNull();
  });

  it('compone código y título, o muestra sólo el que exista', () => {
    expect(etiquetaFuente({ codigo: 'DOC-1', titulo: 'Acta', fecha: null })).toBe('DOC-1 · Acta');
    expect(etiquetaFuente({ codigo: 'DOC-2', titulo: null, fecha: null })).toBe('DOC-2');
    expect(etiquetaFuente({ codigo: null, titulo: 'Sólo título', fecha: null })).toBe(
      'Sólo título',
    );
  });

  it('declara «—» cuando no hay fuente', () => {
    expect(etiquetaFuente(null)).toBe('—');
    expect(etiquetaFuente({ codigo: null, titulo: null, fecha: '2026-11-20' })).toBe('—');
  });
});

describe('resolverVencimiento', () => {
  it('prefiere la fecha manual y marca su origen', () => {
    const resolucion = resolverVencimiento(
      compromiso({
        fechaVencimiento: '2026-12-01',
        fechaVencimientoEfectiva: '2026-11-25',
        origenVencimiento: 'hito',
      }),
    );

    expect(resolucion).toEqual({ fecha: '2026-12-01', origen: 'manual' });
  });

  it('usa la fecha efectiva del próximo hito cuando no hay manual', () => {
    const resolucion = resolverVencimiento(
      compromiso({
        fechaVencimientoEfectiva: '2026-11-25',
        origenVencimiento: 'hito',
      }),
    );

    expect(resolucion).toEqual({ fecha: '2026-11-25', origen: 'hito' });
  });

  it('asume origen `hito` si la fecha efectiva llega sin origen declarado', () => {
    const resolucion = resolverVencimiento(compromiso({ fechaVencimientoEfectiva: '2026-11-25' }));

    expect(resolucion).toEqual({ fecha: '2026-11-25', origen: 'hito' });
  });

  it('no inventa fecha ni origen cuando faltan ambas', () => {
    expect(resolverVencimiento(compromiso())).toEqual({ fecha: null, origen: null });
  });
});

describe('situacionDe', () => {
  it('deja sin fecha un compromiso que no tiene vencimiento', () => {
    expect(situacionDe(compromiso(), HOY)).toEqual({
      etiqueta: 'Sin fecha',
      clase: 'due-sin-fecha',
    });
  });

  it('respeta la marca `vencido` de la API por encima de la fecha', () => {
    expect(situacionDe(compromiso({ fechaVencimiento: '2027-03-01', vencido: true }), HOY)).toEqual(
      { etiqueta: 'Vencido', clase: 'due-vencido' },
    );
  });

  it('no etiqueta como vencido lo que no tiene fecha aunque la API lo marque', () => {
    expect(situacionDe(compromiso({ vencido: true }), HOY)).toEqual({
      etiqueta: 'Sin fecha',
      clase: 'due-sin-fecha',
    });
  });

  it('incluye hoy y el día 30 en «Por vencer»', () => {
    expect(situacionDe(compromiso({ fechaVencimiento: '2026-11-23' }), HOY).clase).toBe(
      'due-por-vencer',
    );
    expect(situacionDe(compromiso({ fechaVencimiento: '2026-12-23' }), HOY).clase).toBe(
      'due-por-vencer',
    );
  });

  it('deja en plazo el día 31 y las fechas futuras lejanas', () => {
    expect(situacionDe(compromiso({ fechaVencimiento: '2026-12-24' }), HOY).clase).toBe(
      'due-en-plazo',
    );
    expect(situacionDe(compromiso({ fechaVencimiento: '2027-03-01' }), HOY).clase).toBe(
      'due-en-plazo',
    );
  });

  it('depende de la marca de la API para una fecha ya pasada', () => {
    expect(situacionDe(compromiso({ fechaVencimiento: '2026-11-22' }), HOY)).toEqual({
      etiqueta: 'En plazo',
      clase: 'due-en-plazo',
    });
  });

  it('usa la fecha efectiva cuando no hay manual', () => {
    const situacion = situacionDe(
      compromiso({ fechaVencimientoEfectiva: '2026-11-25', origenVencimiento: 'hito' }),
      HOY,
    );

    expect(situacion).toEqual({ etiqueta: 'Por vencer', clase: 'due-por-vencer' });
  });

  it('admite una fecha ISO con hora', () => {
    const situacion = situacionDe(
      compromiso({ fechaVencimiento: '2026-11-25T10:30:00.000Z' }),
      HOY,
    );

    expect(situacion.clase).toBe('due-por-vencer');
  });
});

describe('formatearFecha', () => {
  it('presenta las fechas del backend en formato corto', () => {
    expect(formatearFecha('2026-11-23')).toBe('23NOV2026');
    expect(formatearFecha('2026-11-23T00:00:00.000Z')).toBe('23NOV2026');
  });

  it('normaliza el formato legado DD/MM/YYYY', () => {
    expect(formatearFecha('23/11/2026')).toBe('23NOV2026');
    expect(formatearFecha('3/1/2026')).toBe('03ENE2026');
  });

  it('devuelve un guion cuando no hay fecha', () => {
    expect(formatearFecha(null)).toBe('—');
    expect(formatearFecha(undefined)).toBe('—');
    expect(formatearFecha('')).toBe('—');
  });

  it('devuelve un guion cuando no reconoce el valor', () => {
    expect(formatearFecha('sin fecha')).toBe('—');
  });
});

describe('columnas nuevas del compromiso', () => {
  it('lee clasificación, carácter y bandera del Ministro en camelCase', () => {
    const leido = aCompromiso({
      id: 'comp-9',
      clasificacionAlcance: 'entendimiento_operativo',
      formalVerbal: 'verbal',
      asumidoMinistro: true,
    });

    expect(leido.clasificacionAlcance).toBe('entendimiento_operativo');
    expect(leido.formalVerbal).toBe('verbal');
    expect(leido.asumidoMinistro).toBe(true);
    expect(etiquetaClasificacionAlcance(leido.clasificacionAlcance)).toBe(
      'Entendimiento operativo',
    );
    expect(etiquetaFormalVerbal(leido.formalVerbal)).toBe('Verbal');
  });

  it('lee las grafías snake_case de la misma fila', () => {
    const leido = aCompromiso({
      id: 'comp-10',
      clasificacion_alcance: 'progresivo_parcial',
      formal_verbal: 'formal',
      asumido_ministro: true,
    });

    expect(leido.clasificacionAlcance).toBe('progresivo_parcial');
    expect(leido.formalVerbal).toBe('formal');
    expect(leido.asumidoMinistro).toBe(true);
    expect(etiquetaClasificacionAlcance(leido.clasificacionAlcance)).toBe('Progresivo y parcial');
    expect(etiquetaFormalVerbal(leido.formalVerbal)).toBe('Formal');
  });

  it('deja null y false una fila sin datos y la UI muestra «Sin declarar»', () => {
    const leido = aCompromiso({ id: 'comp-11' });

    expect(leido.clasificacionAlcance).toBeNull();
    expect(leido.formalVerbal).toBeNull();
    expect(leido.asumidoMinistro).toBe(false);
    expect(etiquetaClasificacionAlcance(leido.clasificacionAlcance)).toBe('Sin declarar');
    expect(etiquetaFormalVerbal(leido.formalVerbal)).toBe('Sin declarar');
  });

  it('no inventa valores fuera de las tres clasificaciones ni de formal/verbal', () => {
    const leido = aCompromiso({
      clasificacion_alcance: 'otro_valor',
      formal_verbal: 'mixto',
    });

    expect(leido.clasificacionAlcance).toBeNull();
    expect(leido.formalVerbal).toBeNull();
  });

  it('normaliza la nueva tipología de compromiso y migra los valores legados', () => {
    expect(TIPOS_COMPROMISO).toEqual([
      'Articulación y gestión',
      'Regulación y normativa',
      'Proyectos e intervenciones',
    ]);
    expect(aCompromiso({ tipo: 'Regulación y normativa' }).tipo).toBe(
      'Regulación y normativa',
    );
    expect(aCompromiso({ tipo: 'Proyectos e intervenciones' }).tipo).toBe(
      'Proyectos e intervenciones',
    );
    expect(aCompromiso({ tipo: 'Actividad' }).tipo).toBe('Articulación y gestión');
    expect(aCompromiso({ tipo: 'PIP' }).tipo).toBe('Proyectos e intervenciones');
  });

  it('lee las columnas nuevas de los hitos en ambas grafías', () => {
    const leido = aCompromiso({
      id: 'comp-12',
      hitos: [
        {
          id: 'hito-1',
          responsableTexto: 'IMARPE',
          fechaTexto: 'Julio 2026',
          fechaRealTexto: 'No aplica',
        },
        {
          id: 'hito-2',
          responsable_texto: 'FONDEPES',
          fecha_texto: '02.01.2026',
          fecha_real_texto: '03.01.2026',
        },
      ],
    });

    expect(leido.hitos[0].responsableTexto).toBe('IMARPE');
    expect(leido.hitos[0].fechaTexto).toBe('Julio 2026');
    expect(leido.hitos[0].fechaRealTexto).toBe('No aplica');
    expect(leido.hitos[1].responsableTexto).toBe('FONDEPES');
    expect(leido.hitos[1].fechaTexto).toBe('02.01.2026');
    expect(leido.hitos[1].fechaRealTexto).toBe('03.01.2026');
  });

  it('lee la validación y la evidencia de cada hito', () => {
    const leido = aCompromiso({
      id: 'comp-13',
      hitos: [
        {
          id: 'hito-1',
          validacion: 'Aprobada',
          descripcionEvidencia: 'Acta firmada',
          linkEvidencia: 'https://ejemplo.test/acta.pdf',
        },
      ],
    });

    expect(leido.hitos[0].validacion).toBe('Aprobada');
    expect(leido.hitos[0].descripcionEvidencia).toBe('Acta firmada');
    expect(leido.hitos[0].linkEvidencia).toBe('https://ejemplo.test/acta.pdf');
  });
});

describe('estados de hito del catálogo', () => {
  it('incluye «No cumplido» entre los seis estados', () => {
    expect(ESTADOS_HITO).toContain('No cumplido');
    expect(ESTADOS_HITO).toHaveLength(6);
  });

  it('normaliza «No cumplido» sin caer en «Registrado»', () => {
    expect(estadoHitoDe('No cumplido')).toBe('No cumplido');
    expect(estadoHitoDe('no_cumplido')).toBe('No cumplido');
    expect(estadoHitoDe(null)).toBe('Registrado');
  });
});

describe('demanda y punto focal del compromiso', () => {
  it('lee la demanda y el punto focal en camelCase', () => {
    const leido = aCompromiso({
      id: 'comp-20',
      demandaId: 'demanda-1',
      demandaCodigo: 'DEM-001',
      demandaTexto: 'Acceso al agua para el centro poblado',
      puntoFocalUsuarioId: 'usuario-7',
      puntoFocalTexto: null,
      puntoFocal: 'Ana Quispe',
    });

    expect(leido.demandaId).toBe('demanda-1');
    expect(leido.demandaCodigo).toBe('DEM-001');
    expect(leido.demandaTexto).toBe('Acceso al agua para el centro poblado');
    expect(leido.puntoFocalUsuarioId).toBe('usuario-7');
    expect(leido.puntoFocal).toBe('Ana Quispe');
  });

  it('lee las grafas snake_case de la misma fila', () => {
    const leido = aCompromiso({
      id: 'comp-21',
      demanda_id: 'demanda-2',
      demanda_codigo: 'DEM-002',
      demanda_texto: 'Mejora del servicio de saneamiento',
      punto_focal_usuario_id: 'usuario-9',
      punto_focal_texto: 'Equipo técnico del GORE',
      punto_focal: 'Luis Ramos',
    });

    expect(leido.demandaId).toBe('demanda-2');
    expect(leido.demandaCodigo).toBe('DEM-002');
    expect(leido.demandaTexto).toBe('Mejora del servicio de saneamiento');
    expect(leido.puntoFocalUsuarioId).toBe('usuario-9');
    expect(leido.puntoFocalTexto).toBe('Equipo técnico del GORE');
    expect(leido.puntoFocal).toBe('Luis Ramos');
  });

  it('deja null los campos nuevos cuando la fila no los trae', () => {
    const leido = aCompromiso({ id: 'comp-22' });

    expect(leido.demandaId).toBeNull();
    expect(leido.demandaCodigo).toBeNull();
    expect(leido.demandaTexto).toBeNull();
    expect(leido.puntoFocalUsuarioId).toBeNull();
    expect(leido.puntoFocalTexto).toBeNull();
    expect(leido.puntoFocal).toBeNull();
    expect(etiquetaDemandaVinculada(leido)).toBe('Sin demanda');
    expect(etiquetaPuntoFocal(leido)).toBe('Sin punto focal');
  });

  it('compone código y texto de la demanda, y acepta sólo una de las dos partes', () => {
    expect(
      etiquetaDemandaVinculada({ demandaCodigo: 'DEM-003', demandaTexto: 'Título de la demanda' }),
    ).toBe('DEM-003 · Título de la demanda');
    expect(etiquetaDemandaVinculada({ demandaCodigo: 'DEM-004', demandaTexto: null })).toBe(
      'DEM-004',
    );
    expect(etiquetaDemandaVinculada({ demandaCodigo: null, demandaTexto: 'Sólo texto' })).toBe(
      'Sólo texto',
    );
  });

  it('prefiere el nombre resuelto del punto focal sobre el texto libre', () => {
    expect(etiquetaPuntoFocal({ puntoFocal: 'Ana Quispe', puntoFocalTexto: 'Ana' })).toBe(
      'Ana Quispe',
    );
    expect(etiquetaPuntoFocal({ puntoFocal: null, puntoFocalTexto: 'Equipo técnico' })).toBe(
      'Equipo técnico',
    );
  });
});

describe('aSugerenciaUsuario', () => {
  it('lee id y nombre de una fila del directorio', () => {
    expect(aSugerenciaUsuario({ id: 'usuario-1', nombre: 'Ana Quispe' })).toEqual({
      id: 'usuario-1',
      nombre: 'Ana Quispe',
    });
    expect(aSugerenciaUsuario({ usuario_id: 'usuario-2', name: 'Luis Ramos' })).toEqual({
      id: 'usuario-2',
      nombre: 'Luis Ramos',
    });
  });

  it('descarta una fila sin id o sin nombre', () => {
    expect(aSugerenciaUsuario({ nombre: 'Sin id' })).toBeNull();
    expect(aSugerenciaUsuario({ id: 'usuario-3' })).toBeNull();
    expect(aSugerenciaUsuario(null)).toBeNull();
  });
});

describe('compromisos del detalle del caso', () => {
  const base: CompromisoCaso = {
    id: 'comp-1',
    codigo: 'COMP001',
    accion: 'Acción de prueba',
    estado: 'En proceso',
    nivelGobierno: null,
    unidad: null,
    vencimiento: null,
    origenVencimiento: null,
    hitos: [{ id: 'hito-1', descripcion: 'Hito', fecha: null, estado: 'Registrado' }],
  };

  it('recupera del bruto las columnas que el mapeo genérico descarta', () => {
    const [compromiso] = aCompromisosCaso(
      {
        compromisos: [
          {
            id: 'comp-1',
            clasificacion_alcance: 'condicionado',
            formal_verbal: 'formal',
            asumido_ministro: true,
            hitos: [{ id: 'hito-1', responsable_texto: 'MEF', fecha_texto: 'Depende de obra' }],
          },
        ],
      },
      [base],
    );

    expect(compromiso.clasificacionAlcance).toBe('condicionado');
    expect(compromiso.formalVerbal).toBe('formal');
    expect(compromiso.asumidoMinistro).toBe(true);
    expect(compromiso.hitos[0].responsableTexto).toBe('MEF');
    expect(compromiso.hitos[0].fechaTexto).toBe('Depende de obra');
    expect(compromiso.codigo).toBe('COMP001');
  });

  it('deja las columnas nuevas vacías cuando el detalle no las trae', () => {
    const [compromiso] = aCompromisosCaso({ compromisos: [{ id: 'comp-1' }, { id: 'comp-2' }] }, [
      base,
    ]);

    expect(compromiso.clasificacionAlcance).toBeNull();
    expect(compromiso.formalVerbal).toBeNull();
    expect(compromiso.asumidoMinistro).toBe(false);
    expect(compromiso.hitos[0].responsableTexto).toBeNull();
  });
});

describe('resumen de hitos para la columna de seguimiento', () => {
  it('declara «Sin hitos» cuando el compromiso no tiene ninguno', () => {
    expect(avanceHitosDe([])).toBe('Sin hitos');
  });

  it('cuenta los cumplidos y resume el resto en orden del catálogo', () => {
    const resumen = avanceHitosDe([
      { estado: 'Cumplido' },
      { estado: 'Cumplido' },
      { estado: 'En ejecución' },
      { estado: 'No cumplido' },
    ]);

    expect(resumen).toBe('2/4 cumplidos · 1 en ejecución · 1 no cumplido');
  });

  it('no inventa cumplidos: sin hitos cumplidos empieza en 0', () => {
    expect(avanceHitosDe([{ estado: 'Paralizado' }])).toBe('0/1 cumplidos · 1 paralizado');
  });
});

describe('resumen de validación de hitos', () => {
  it('no declara validación cuando ningún hito la registra', () => {
    expect(resumenValidacionHitos([{ validacion: null }, { validacion: '   ' }])).toBeNull();
  });

  it('cuenta los hitos con validación declarada', () => {
    expect(
      resumenValidacionHitos([{ validacion: 'Verificado en campo' }, { validacion: null }]),
    ).toBe('1 de 2 hitos con validación registrada.');
  });

  it('no inventa validación para un compromiso sin hitos', () => {
    expect(resumenValidacionHitos([])).toBeNull();
  });
});

describe('próximo hito del compromiso', () => {
  it('conserva el código para componer la etiqueta de la ficha', () => {
    const leido = aCompromiso({
      id: 'comp-1',
      proximoHito: {
        id: 'hito-1',
        codigo: 'CS-2026-0001_COMP001_H002',
        descripcion: 'Texto del hito',
        fecha: '2026-12-01',
        estado: 'Registrado',
      },
    });

    expect(leido.proximoHito?.codigo).toBe('CS-2026-0001_COMP001_H002');
  });
});

describe('espacio de diálogo del compromiso', () => {
  it('lee mesaId, mesaCodigo y mesaTitulo cuando el caso es una mesa', () => {
    const leido = aCompromiso({
      id: 'comp-mesa',
      casoCodigo: 'MD-2026-0001',
      mesaId: 'mesa-1',
      mesaCodigo: 'OAIPCS-001',
      mesaTitulo: 'Mesa de concertación de prueba',
    });

    expect(leido.mesaId).toBe('mesa-1');
    expect(leido.mesaCodigo).toBe('OAIPCS-001');
    expect(leido.mesaTitulo).toBe('Mesa de concertación de prueba');
  });

  it('los deja nulos cuando el caso no es una mesa', () => {
    const leido = aCompromiso({ id: 'comp-caso', casoCodigo: 'CS-2026-0001' });

    expect(leido.mesaId).toBeNull();
    expect(leido.mesaCodigo).toBeNull();
    expect(leido.mesaTitulo).toBeNull();
  });

  it('acepta snake_case del contrato del repositorio', () => {
    const leido = aCompromiso({
      id: 'comp-mesa-2',
      mesa_id: 'mesa-2',
      mesa_codigo: 'OAIPCS-002',
      mesa_titulo: 'Otra mesa',
    });

    expect(leido.mesaCodigo).toBe('OAIPCS-002');
    expect(leido.mesaTitulo).toBe('Otra mesa');
  });
});

describe('institución de la oficina responsable', () => {
  it('lee siglas y nombre de la entidad en camelCase', () => {
    const leido = aCompromiso({
      id: 'comp-entidad',
      unidad: 'OAIPCS',
      institucionSiglas: 'PRODUCE',
      institucionNombre: 'Ministerio de la Producción',
    });

    expect(leido.unidad).toBe('OAIPCS');
    expect(leido.institucionSiglas).toBe('PRODUCE');
    expect(leido.institucionNombre).toBe('Ministerio de la Producción');
  });

  it('acepta snake_case y las grafas entidad/entidad_nombre', () => {
    const leido = aCompromiso({
      id: 'comp-entidad-2',
      entidad_siglas: 'PCM',
      entidad_nombre: 'Presidencia del Consejo de Ministros',
    });

    expect(leido.institucionSiglas).toBe('PCM');
    expect(leido.institucionNombre).toBe('Presidencia del Consejo de Ministros');
  });

  it('deja null cuando la API no la envía: la ficha pinta «—»', () => {
    const leido = aCompromiso({ id: 'comp-sin-entidad', unidad: 'OAIPCS' });

    expect(leido.institucionSiglas).toBeNull();
    expect(leido.institucionNombre).toBeNull();
  });
});

describe('extensiones internas del compromiso (migración 115)', () => {
  it('lee las columnas de extensión y los campos computados en camelCase', () => {
    const leido = aCompromiso({
      id: 'comp-ext',
      respaldoDirectivo: 'alta_direccion',
      requerimientoOficio: 'OFICIO-1',
      requerimientoFecha: '2026-12-20',
      requerimientoDestinatario: 'Dirección',
      causaRaiz: 'Falta de presupuesto',
      medidaPreventiva: 'Asignar partida',
      riesgoRecurrencia: 'alto',
      proximaRevisionRecurrencia: '2027-01-20',
      resultadosIntangibles: 'Confianza recuperada',
      evidenciaRecepcionSocial: 'Acta de reunión',
      expectativaConfianza: 'media',
      percepcionActores: 'favorable',
      percepcionActoresNota: 'Buena recepción',
      legitimidadTerritorial: 'alta',
      bloqueoCronico: true,
      cumplidoEnPapel: false,
      riesgoPolitico: 'alto',
      legitimidad: 'media',
      calidadRespuesta: 'cosmetica',
      esTardia: true,
      climaHistorial: [{ fecha: '2026-12-01', climaSocial: 'cuestionado' }],
    });

    expect(leido.respaldoDirectivo).toBe('alta_direccion');
    expect(leido.requerimientoOficio).toBe('OFICIO-1');
    expect(leido.requerimientoFecha).toBe('2026-12-20');
    expect(leido.requerimientoDestinatario).toBe('Dirección');
    expect(leido.causaRaiz).toBe('Falta de presupuesto');
    expect(leido.medidaPreventiva).toBe('Asignar partida');
    expect(leido.riesgoRecurrencia).toBe('alto');
    expect(leido.proximaRevisionRecurrencia).toBe('2027-01-20');
    expect(leido.resultadosIntangibles).toBe('Confianza recuperada');
    expect(leido.evidenciaRecepcionSocial).toBe('Acta de reunión');
    expect(leido.expectativaConfianza).toBe('media');
    expect(leido.percepcionActores).toBe('favorable');
    expect(leido.percepcionActoresNota).toBe('Buena recepción');
    expect(leido.legitimidadTerritorial).toBe('alta');
    expect(leido.bloqueoCronico).toBe(true);
    expect(leido.cumplidoEnPapel).toBe(false);
    expect(leido.riesgoPolitico).toBe('alto');
    expect(leido.legitimidad).toBe('media');
    expect(leido.calidadRespuesta).toBe('cosmetica');
    expect(leido.esTardia).toBe(true);
    expect(leido.climaHistorial).toHaveLength(1);
  });

  it('lee las grafías snake_case de la misma fila', () => {
    const leido = aCompromiso({
      id: 'comp-ext-2',
      respaldo_directivo: 'direccion',
      requerimiento_oficio: 'OFICIO-2',
      causa_raiz: 'Causa',
      riesgo_recurrencia: 'medio',
      expectativa_confianza: 'baja',
      percepcion_actores: 'desfavorable',
      bloqueo_cronico: true,
      cumplido_en_papel: true,
      riesgo_politico: 'bajo',
      legitimidad: 'baja',
      calidad_respuesta: 'sin_cambio',
      es_tardia: true,
    });

    expect(leido.respaldoDirectivo).toBe('direccion');
    expect(leido.requerimientoOficio).toBe('OFICIO-2');
    expect(leido.causaRaiz).toBe('Causa');
    expect(leido.riesgoRecurrencia).toBe('medio');
    expect(leido.expectativaConfianza).toBe('baja');
    expect(leido.percepcionActores).toBe('desfavorable');
    expect(leido.bloqueoCronico).toBe(true);
    expect(leido.cumplidoEnPapel).toBe(true);
    expect(leido.riesgoPolitico).toBe('bajo');
    expect(leido.legitimidad).toBe('baja');
    expect(leido.calidadRespuesta).toBe('sin_cambio');
    expect(leido.esTardia).toBe(true);
  });

  it('calcula cumplido en papel y legitimidad si la API no los envía', () => {
    const leido = aCompromiso({
      id: 'comp-ext-3',
      estadoSeguimiento: 'cumplido',
      climaSocial: 'cuestionado',
      evidenciaRecepcionSocial: '',
    });

    expect(leido.cumplidoEnPapel).toBe(true);
    expect(leido.legitimidad).toBe('baja');

    const porRiesgo = aCompromiso({
      id: 'comp-ext-5',
      estadoSeguimiento: 'cumplido',
      climaSocial: 'alineado',
      evidenciaRecepcionSocial: 'Acta de reunión',
      riesgoRecurrencia: 'alto',
    });
    expect(porRiesgo.cumplidoEnPapel).toBe(true);
  });

  it('lee el climaHistorial del sobre del detalle', () => {
    const detalle = aDetalleCompromiso({
      commitment: { id: 'comp-1', codigo: 'CM-1' },
      climaHistorial: [
        { fecha: '2026-11-01', climaSocial: 'cuestionado' },
        { fecha: '2026-12-01', climaSocial: 'alineado' },
      ],
    });

    expect(detalle.compromiso.climaHistorial).toHaveLength(2);
  });

  it('mapea los reportes de clima social vinculados y el id del caso', () => {
    const detalle = aDetalleCompromiso({
      commitment: { id: 'comp-1', codigo: 'CM-1' },
      caso: { id: 'caso-1', code: 'CS-2026-0001', title: 'Caso de prueba', estado: 'Abierto' },
      climaReportes: [
        {
          id: 'v-1',
          documentoId: 'doc-1',
          codigo: 'RED-2026-001',
          titulo: 'Reporte de noviembre',
          fecha: '2026-11-15',
          tipo: 'clima_social_general',
          tipoNombre: 'Clima social general',
          nivelRiesgo: 'alto',
          enlace: 'https://ejemplo.pe/reporte.pdf',
        },
      ],
    });

    expect(detalle.caso?.id).toBe('caso-1');
    expect(detalle.caso?.codigo).toBe('CS-2026-0001');
    expect(detalle.climaReportes).toHaveLength(1);
    expect(detalle.climaReportes[0].documentoId).toBe('doc-1');
    expect(detalle.climaReportes[0].nivelRiesgo).toBe('alto');
  });

  it('calcula la tendencia de riesgo de los reportes por fecha', () => {
    const base: ClimaReporte = {
      id: 'v-1',
      documentoId: 'doc-1',
      codigo: null,
      titulo: null,
      fecha: '2026-10-01',
      tipo: null,
      tipoNombre: null,
      nivelRiesgo: 'bajo',
      urlPdf: null,
      enlace: null,
      resumen: null,
      creadoPor: null,
      creadoEn: null,
    };
    const reportes: ClimaReporte[] = [
      { ...base, id: 'v-3', fecha: '2026-12-01', nivelRiesgo: 'alto' },
      { ...base, id: 'v-1', fecha: '2026-10-01', nivelRiesgo: 'bajo' },
      { ...base, id: 'v-2', fecha: '2026-11-01', nivelRiesgo: 'medio' },
    ];
    expect(tendenciaRiesgoClimaDe(reportes)).toBe('aumento');
    expect(etiquetaTendenciaRiesgoClima('aumento')).toBe('↑ en aumento');
    expect(tendenciaRiesgoClimaDe([reportes[0]])).toBe('sin_datos');
    expect(
      tendenciaRiesgoClimaDe([
        { ...base, id: 'a', fecha: '2026-10-01', nivelRiesgo: 'alto' },
        { ...base, id: 'b', fecha: '2026-11-01', nivelRiesgo: 'bajo' },
      ]),
    ).toBe('descenso');
    expect(
      tendenciaRiesgoClimaDe([
        { ...base, id: 'a', fecha: '2026-10-01', nivelRiesgo: 'medio' },
        { ...base, id: 'b', fecha: '2026-11-01', nivelRiesgo: 'medio' },
      ]),
    ).toBe('estable');
  });

  it('deja valores por defecto cuando no hay extensiones', () => {
    const leido = aCompromiso({ id: 'comp-ext-4' });

    expect(leido.respaldoDirectivo).toBe('ninguno');
    expect(leido.bloqueoCronico).toBe(false);
    expect(leido.cumplidoEnPapel).toBe(false);
    expect(leido.esTardia).toBe(false);
    expect(leido.climaHistorial).toEqual([]);
    expect(leido.calidadRespuesta).toBeNull();
  });
});
