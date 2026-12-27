import { describe, expect, it } from 'vitest';

import {
  REGIONES_TODAS,
  ayudaAmbitoSectorista,
  leerRegiones,
  normalizarNombreRegion,
  parametroRegiones,
  regionesEfectivas,
  usaAmbitoSectorista,
} from './sector-filtro';

describe('sector-filtro: lectura del parámetro regiones', () => {
  it('trata ausente o vacío como «sin selección explícita»', () => {
    expect(leerRegiones(null)).toEqual({ presente: false, todas: false, regiones: [] });
    expect(leerRegiones('')).toEqual({ presente: false, todas: false, regiones: [] });
    expect(leerRegiones('   ')).toEqual({ presente: false, todas: false, regiones: [] });
  });

  it('reconoce la marca «todos» como limpieza explícita', () => {
    expect(leerRegiones(REGIONES_TODAS)).toEqual({
      presente: true,
      todas: true,
      regiones: [],
    });
    expect(leerRegiones('TODOS')).toEqual({ presente: true, todas: true, regiones: [] });
  });

  it('separa una lista de regiones y descarta vacíos', () => {
    expect(leerRegiones('Lima, Callao, , Ica')).toEqual({
      presente: true,
      todas: false,
      regiones: ['Lima', 'Callao', 'Ica'],
    });
  });
});

describe('sector-filtro: regiones efectivas', () => {
  const delSectorista = ['Lima', 'Callao'];

  it('usa las regiones del sectorista cuando la vista no trae filtro', () => {
    expect(regionesEfectivas(delSectorista, leerRegiones(null))).toEqual(delSectorista);
    expect(usaAmbitoSectorista(delSectorista, leerRegiones(null))).toBe(true);
  });

  it('respeta el filtro explícito de la vista', () => {
    const seleccion = leerRegiones('Ica');
    expect(regionesEfectivas(delSectorista, seleccion)).toEqual(['Ica']);
    expect(usaAmbitoSectorista(delSectorista, seleccion)).toBe(false);
  });

  it('permite limpiar el ámbito con «todos»', () => {
    const seleccion = leerRegiones('todos');
    expect(regionesEfectivas(delSectorista, seleccion)).toEqual([]);
    expect(usaAmbitoSectorista(delSectorista, seleccion)).toBe(false);
  });

  it('no marca ámbito cuando el sectorista no tiene regiones', () => {
    expect(usaAmbitoSectorista([], leerRegiones(null))).toBe(false);
  });
});

describe('sector-filtro: textos y parámetros', () => {
  it('arma el parámetro de regiones o null si está vacío', () => {
    expect(parametroRegiones(['Lima', 'Callao'])).toBe('Lima,Callao');
    expect(parametroRegiones([])).toBeNull();
    expect(parametroRegiones(['  '])).toBeNull();
  });

  it('describe el ámbito activo con o sin nombre de sectorista', () => {
    expect(ayudaAmbitoSectorista('Ana', ['Lima'])).toBe('Ámbito de Ana: Lima');
    expect(ayudaAmbitoSectorista('Ana', ['Lima', 'Callao'])).toBe(
      'Ámbito de Ana: 2 regiones — Lima, Callao',
    );
    expect(ayudaAmbitoSectorista(null, ['Lima'])).toBe('Ámbito: Lima');
    expect(ayudaAmbitoSectorista('Ana', [])).toBeNull();
  });

  it('normaliza nombres de región sin tildes ni mayúsculas', () => {
    expect(normalizarNombreRegion('  ÁNCASH ')).toBe('ancash');
    expect(normalizarNombreRegion('San   Martín')).toBe('san martin');
  });
});
