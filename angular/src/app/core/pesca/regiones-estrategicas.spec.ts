import { describe, expect, it } from 'vitest';

import {
  INSIGHTS_PESCA,
  REGIONES_ESTRATEGICAS,
  REGIONES_SIN_ESPECIES_DECLARADAS,
  TIPOS_PRODUCTO,
  especiesEstrategicasConRespaldo,
  especiesEstrategicasDeRegion,
  especiesEstrategicasDeRegiones,
  normalizarClasificacion,
  regionEstrategica,
} from './regiones-estrategicas';

describe('regiones-estrategicas: cobertura del informe', () => {
  it('cubre las 25 regiones sin duplicados', () => {
    expect(REGIONES_ESTRATEGICAS).toHaveLength(25);
    const nombres = new Set(REGIONES_ESTRATEGICAS.map((item) => item.region));
    expect(nombres.size).toBe(25);
  });

  it('declara las especies estratégicas de las regiones nombradas', () => {
    expect(especiesEstrategicasDeRegion('Tumbes')).toEqual(
      expect.arrayContaining(['Langostino', 'Jurel', 'Pota', 'Cabrilla', 'Perico']),
    );
    expect(especiesEstrategicasDeRegion('Piura')).toEqual(
      expect.arrayContaining(['Pota', 'Jurel', 'Cabrilla', 'Concha de abanico', 'Tilapia']),
    );
    expect(especiesEstrategicasDeRegion('Ica')).toEqual(
      expect.arrayContaining(['Erizo', 'Algas', 'Choro', 'Abalon/Chanque/Tolina']),
    );
    expect(especiesEstrategicasDeRegion('Puno')).toEqual(['Trucha']);
    expect(especiesEstrategicasDeRegion('Loreto')).toEqual(
      expect.arrayContaining(['Gamitana', 'Paco', 'Tilapia']),
    );
  });

  it('deja sin especies declaradas a las regiones que el informe no menciona', () => {
    for (const region of REGIONES_SIN_ESPECIES_DECLARADAS) {
      expect(especiesEstrategicasDeRegion(region)).toEqual([]);
      expect(regionEstrategica(region)?.nota).toContain('respaldo');
    }
  });

  it('une y deduplica especies de varias regiones', () => {
    const especies = especiesEstrategicasDeRegiones(['Lima', 'Callao']);
    expect(especies.filter((especie) => especie === 'Anchoveta')).toHaveLength(1);
    expect(especies).toEqual(expect.arrayContaining(['Anchoveta', 'Cabrilla', 'Pota']));
  });

  it('usa el ranking de datos como respaldo declarado', () => {
    expect(especiesEstrategicasConRespaldo('Lima')).toEqual({
      especies: especiesEstrategicasDeRegion('Lima'),
      origen: 'informe',
    });
    expect(especiesEstrategicasConRespaldo('Apurímac', ['Trucha', 'Pejerrey'])).toEqual({
      especies: ['Trucha', 'Pejerrey'],
      origen: 'datos',
    });
    expect(especiesEstrategicasConRespaldo('Apurímac')).toEqual({
      especies: [],
      origen: 'vacio',
    });
  });

  it('publica las advertencias metodológicas del informe', () => {
    expect(INSIGHTS_PESCA.length).toBeGreaterThanOrEqual(3);
    expect(INSIGHTS_PESCA.join(' ')).toContain('sesgo marítimo');
  });
});

describe('regiones-estrategicas: tipos de producto', () => {
  it('normaliza las variantes de clasificación del reporte', () => {
    expect(normalizarClasificacion('crustaceos')).toBe('Crustáceos');
    expect(normalizarClasificacion('Moluscos')).toBe('Moluscos');
    expect(normalizarClasificacion('ovas de pescado')).toBe('Ovas de Pescado');
    expect(normalizarClasificacion('desconocido')).toBeNull();
    expect(normalizarClasificacion(null)).toBeNull();
  });

  it('mantiene la lista de tipos de producto', () => {
    expect(TIPOS_PRODUCTO).toContain('Pescados');
    expect(TIPOS_PRODUCTO).toContain('Algas');
  });
});
