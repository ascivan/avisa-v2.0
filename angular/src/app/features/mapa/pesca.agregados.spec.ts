import { describe, expect, it } from 'vitest';

import {
  claseDivergente,
  claseSecuencial,
  colorDeItem,
  escalaDeItems,
  etiquetaOrigen,
  formatearPrecio,
  formatearVariacion,
  formatearVolumen,
  indicePesca,
  leyendaPesca,
  type ItemPesca,
} from './pesca.agregados';

function item(parcial: Partial<ItemPesca> = {}): ItemPesca {
  return {
    departamento: 'Lambayeque',
    regionUbigeo: '14',
    volumenKg: 1000,
    volumenKgAnterior: 800,
    precioProm: 5,
    precioPromAnterior: 4,
    variacionVolumenPct: 25,
    variacionPrecioPct: 25,
    registros: 10,
    ultimoDia: '2026-12-24',
    especies: 3,
    ...parcial,
  };
}

describe('pesca.agregados: simbología', () => {
  it('clasifica una variación en cinco tramos divergentes', () => {
    expect(claseDivergente(null)).toBe(-1);
    expect(claseDivergente(-30)).toBe(0);
    expect(claseDivergente(-10)).toBe(1);
    expect(claseDivergente(0)).toBe(2);
    expect(claseDivergente(10)).toBe(3);
    expect(claseDivergente(30)).toBe(4);
  });

  it('clasifica un valor secuencial entre el mínimo y el máximo', () => {
    const escala = { min: 0, max: 100, log: false };
    expect(claseSecuencial(null, escala)).toBe(-1);
    expect(claseSecuencial(0, escala)).toBe(0);
    expect(claseSecuencial(50, escala)).toBe(2);
    expect(claseSecuencial(100, escala)).toBe(4);
  });

  it('colorea la variación con la paleta divergente y el volumen con la secuencial', () => {
    const items = [item({ volumenKg: 1000 }), item({ departamento: 'Piura', volumenKg: 5000 })];
    const escala = escalaDeItems(items, 'distribucion', 'volumen');
    expect(escala).not.toBeNull();
    expect(colorDeItem(items[0], 'distribucion', 'volumen', escala)).not.toBeNull();
    expect(colorDeItem(items[0], 'distribucion', 'variacion', null)).toBe('#1b7837');
  });

  it('arma la leyenda divergente para la variación', () => {
    const leyenda = leyendaPesca('distribucion', 'variacion', [item()]);
    expect(leyenda.tipo).toBe('divergente');
    expect(leyenda.etiquetas).toHaveLength(5);
    expect(leyenda.etiquetas[0]).toContain('-20');
  });

  it('arma la leyenda secuencial con los extremos del volumen', () => {
    const leyenda = leyendaPesca('distribucion', 'volumen', [
      item({ volumenKg: 1000 }),
      item({ departamento: 'Piura', volumenKg: 5000 }),
    ]);
    expect(leyenda.tipo).toBe('secuencial');
    expect(leyenda.etiquetas[0]).toBe('1 mil kg');
    expect(leyenda.etiquetas[4]).toBe('5 mil kg');
  });
});

describe('pesca.agregados: formato e índice', () => {
  it('formatea cifras y variaciones', () => {
    expect(formatearVolumen(1234)).toBe('1,234 kg');
    expect(formatearPrecio(5.2)).toBe('S/ 5.20');
    expect(formatearVariacion(12.34)).toBe('+12.3 %');
    expect(formatearVariacion(-3.2)).toBe('-3.2 %');
    expect(formatearVariacion(null)).toBe('—');
  });

  it('declara el origen día y mes', () => {
    expect(
      etiquetaOrigen({
        dia: '2026-12-24',
        mes: '2026-12',
        actualizadoEn: null,
        ultimaSincronizacion: null,
      }),
    ).toBe('Datos al 24/12/2026 · Diciembre 2026');
    expect(etiquetaOrigen(null)).toBe('Sin datos de origen');
  });

  it('indexa por ubigeo y por nombre normalizado', () => {
    const indice = indicePesca([item({ departamento: 'La Libertad', regionUbigeo: '13' })]);
    expect(indice.porUbigeo.get('13')?.departamento).toBe('La Libertad');
    expect(indice.porNombre.get('la libertad')?.regionUbigeo).toBe('13');
  });
});
