import { describe, expect, it } from 'vitest';

import {
  aValidacionItem,
  aValidacionLista,
  esFueraDePlazo,
  etiquetaEstadoValidacion,
  textoPlazo,
} from './validacion.mapeo';

const AHORA = new Date('2026-12-23T12:00:00.000Z');

function itemBase(parcial: Record<string, unknown> = {}) {
  return {
    id: 'c-1',
    codigo: 'CS-2026-0001_COMP001',
    accion: 'Instalar mesa de diálogo',
    casoCodigo: 'CS-2026-0001',
    casoTitulo: 'Caso de prueba',
    unidadId: 66,
    unidadSiglas: 'DVPA',
    unidadNombre: 'Viceministerio de Pesca y Acuicultura',
    registradoEn: '2026-12-22T10:00:00.000Z',
    validacionEstado: 'PENDIENTE',
    validacionLimite: '2026-12-23T10:00:00.000Z',
    ...parcial,
  };
}

describe('etiquetaEstadoValidacion', () => {
  it('marca fuera de plazo sólo cuando está pendiente', () => {
    expect(etiquetaEstadoValidacion('PENDIENTE', false)).toBe('Por validar');
    expect(etiquetaEstadoValidacion('PENDIENTE', true)).toBe(
      'Por validar · fuera de plazo',
    );
    expect(etiquetaEstadoValidacion('VALIDADO', true)).toBe('Validado');
    expect(etiquetaEstadoValidacion('OBSERVADO', true)).toBe('Observado');
  });
});

describe('esFueraDePlazo', () => {
  it('compara el límite con el reloj recibido', () => {
    expect(esFueraDePlazo('2026-12-23T10:00:00.000Z', AHORA)).toBe(true);
    expect(esFueraDePlazo('2026-12-23T14:00:00.000Z', AHORA)).toBe(false);
    expect(esFueraDePlazo(null, AHORA)).toBe(false);
  });
});

describe('textoPlazo', () => {
  it('describe el tiempo restante o vencido', () => {
    expect(textoPlazo('2026-12-23T14:30:00.000Z', AHORA)).toBe('Quedan 2 h 30 min');
    expect(textoPlazo('2026-12-23T10:00:00.000Z', AHORA)).toBe('Vencido hace 2 h 0 min');
    expect(textoPlazo('2026-12-25T12:00:00.000Z', AHORA)).toBe('Quedan 2 d');
    expect(textoPlazo('2026-12-21T12:00:00.000Z', AHORA)).toBe('Vencido hace 2 d');
    expect(textoPlazo(null, AHORA)).toBe('—');
  });
});

describe('aValidacionItem', () => {
  it('calcula fuera de plazo y la etiqueta con el reloj del cliente', () => {
    const item = aValidacionItem(itemBase(), AHORA);

    expect(item.fueraDePlazo).toBe(true);
    expect(item.etiquetaEstado).toBe('Por validar · fuera de plazo');
    expect(item.unidadSiglas).toBe('DVPA');
  });

  it('no marca fuera de plazo un compromiso ya validado', () => {
    const item = aValidacionItem(
      itemBase({ validacionEstado: 'VALIDADO', validacionResultado: 'Conforme' }),
      AHORA,
    );

    expect(item.fueraDePlazo).toBe(false);
    expect(item.etiquetaEstado).toBe('Validado');
    expect(item.validacionResultado).toBe('Conforme');
  });

  it('acepta snake_case y números como texto', () => {
    const item = aValidacionItem(
      {
        id: 'c-2',
        codigo_compromiso: 'CS-2026-0002_COMP001',
        accion_compromiso: 'Acción',
        unidad_id: '66',
        unidad_siglas: 'DVPA',
        validacion_estado: 'pendiente',
        validacion_limite: '2026-12-23T10:00:00.000Z',
      },
      AHORA,
    );

    expect(item.unidadId).toBe(66);
    expect(item.validacionEstado).toBe('PENDIENTE');
    expect(item.fueraDePlazo).toBe(true);
  });
});

describe('aValidacionLista', () => {
  it('mapea el sobre paginado, conteos y unidades', () => {
    const lista = aValidacionLista(
      {
        elementos: [itemBase()],
        total: 1,
        pagina: 2,
        tamanoPagina: 25,
        conteos: {
          pendientes: 3,
          fuera_de_plazo: 2,
          validadas: 1,
          observadas: 0,
        },
        unidades: [{ id: 66, siglas: 'DVPA', nombre: 'Viceministerio de Pesca' }],
        generadoEn: '2026-12-23T12:00:00.000Z',
      },
      AHORA,
    );

    expect(lista.total).toBe(1);
    expect(lista.pagina).toBe(2);
    expect(lista.tamanoPagina).toBe(25);
    expect(lista.conteos).toEqual({
      pendientes: 3,
      fueraDePlazo: 2,
      validadas: 1,
      observadas: 0,
    });
    expect(lista.unidades).toEqual([
      { id: 66, siglas: 'DVPA', nombre: 'Viceministerio de Pesca' },
    ]);
    expect(lista.elementos[0].etiquetaEstado).toBe('Por validar · fuera de plazo');
  });

  it('no inventa filas con una respuesta vacía', () => {
    const lista = aValidacionLista(null, AHORA);

    expect(lista.elementos).toEqual([]);
    expect(lista.total).toBe(0);
    expect(lista.unidades).toEqual([]);
    expect(lista.conteos).toEqual({
      pendientes: 0,
      fueraDePlazo: 0,
      validadas: 0,
      observadas: 0,
    });
  });
});
