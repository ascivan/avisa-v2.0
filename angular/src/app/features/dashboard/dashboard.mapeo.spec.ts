import { describe, expect, it } from 'vitest';

import {
  aAnalitica,
  construirGrafico,
  filtrosIniciales,
  restarMeses,
} from './dashboard.mapeo';

describe('dashboard.mapeo: filtros iniciales', () => {
  it('usa los últimos tres meses como ventana por defecto', () => {
    const filtros = filtrosIniciales('2026-12-27');
    expect(filtros.desde).toBe('2026-09-27');
    expect(filtros.hasta).toBe('2026-12-27');
    expect(filtros.granularidad).toBe('mes');
    expect(filtros.region).toBe('');
    expect(filtros.regiones).toBe('');
    expect(filtros.subsector).toBe('');
  });

  it('recorta el día al fin de mes al restar meses', () => {
    expect(restarMeses('2026-03-31', 1)).toBe('2026-02-28');
    expect(restarMeses('2024-03-31', 1)).toBe('2024-02-29');
  });
});

describe('dashboard.mapeo: gráfico con huecos', () => {
  it('separa la línea en tramos cuando falta un valor', () => {
    const grafico = construirGrafico(
      [
        {
          clave: 'nacional',
          etiqueta: 'Nacional',
          color: 'var(--ink)',
          valores: [1, null, 3],
        },
      ],
      ['a', 'b', 'c'],
    );

    expect(grafico.series).toHaveLength(1);
    expect(grafico.series[0]?.segmentos).toHaveLength(2);
    expect(grafico.series[0]?.total).toBe(4);
    expect(grafico.series[0]?.circulos).toHaveLength(2);
  });

  it('mantiene un solo tramo cuando no hay huecos', () => {
    const grafico = construirGrafico(
      [
        {
          clave: 'serie',
          etiqueta: 'Serie',
          color: 'var(--blue)',
          valores: [1, 2, 3],
        },
      ],
      ['a', 'b', 'c'],
    );
    expect(grafico.series[0]?.segmentos).toHaveLength(1);
    expect(grafico.series[0]?.puntos.split(' ')).toHaveLength(3);
  });
});

describe('dashboard.mapeo: analítica multi-región', () => {
  it('normaliza regiones y conserva la región única de respaldo', () => {
    const datos = aAnalitica({
      filtros: {
        granularidad: 'mes',
        region: 'Piura',
        regiones: ['Piura', 'Tumbes'],
        subsector: null,
      },
    });
    expect(datos.filtros.regiones).toEqual(['Piura', 'Tumbes']);
    expect(datos.filtros.region).toBe('Piura');

    const soloRegion = aAnalitica({
      filtros: { granularidad: 'mes', region: 'Piura', subsector: null },
    });
    expect(soloRegion.filtros.regiones).toEqual(['Piura']);
  });
});
