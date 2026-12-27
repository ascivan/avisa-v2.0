import { describe, expect, it } from 'vitest';

import {
  PESCA_DASHBOARD_VACIA,
  aPescaDashboard,
  construirHistoricoPesca,
  construirPills,
  etiquetaMesCorta,
  etiquetaMesLarga,
  filtrarMercados,
  formatearPrecio,
  formatearPrecioEje,
  type ItemMercadoPesca,
  type RegionPillsPesca,
} from './dashboard.pesca';

function pills(
  region: string,
  especies: { especie: string; precioProm: number; volumenKg: number }[],
): RegionPillsPesca {
  return {
    region,
    regionUbigeo: null,
    anio: 2026,
    mes: 12,
    especies: especies.map((item) => ({
      especie: item.especie,
      clasificacion: 'Pescados',
      precioProm: item.precioProm,
      precioMin: item.precioProm - 1,
      precioMax: item.precioProm + 1,
      volumenKg: item.volumenKg,
      ultimoDia: '2026-12-24',
    })),
  };
}

describe('dashboard.pesca: normalización', () => {
  it('degrada a vacío cuando la respuesta no es un registro', () => {
    expect(aPescaDashboard(null)).toBe(PESCA_DASHBOARD_VACIA);
    expect(aPescaDashboard('texto')).toBe(PESCA_DASHBOARD_VACIA);
  });

  it('normaliza la respuesta completa del endpoint', () => {
    const datos = aPescaDashboard({
      generadoEn: '2026-12-27T10:00:00.000Z',
      origen: { dia: '2026-12-24', mes: '2026-12', actualizadoEn: null },
      periodo: { anio: 2026, mes: 12 },
      corte: {
        datosDesde: '2019-01-01',
        datosHasta: '2026-12-24',
        ventanaDesde: '2026-10-01',
        ventanaHasta: '2026-12-27',
      },
      filtros: {
        desde: '2026-10-01',
        hasta: '2026-12-27',
        regiones: ['Lambayeque'],
        tipos: ['Pescados'],
        especies: ['Pota'],
      },
      catalogo: {
        especies: [{ nombre: 'Pota', clasificacion: 'Moluscos', volumenKg: 100 }],
        tipos: ['Moluscos'],
        regiones: [{ nombre: 'Lambayeque', ubigeo: '14' }],
        mercados: ['Mercado A'],
      },
      pills: [pills('Lambayeque', [{ especie: 'Pota', precioProm: 5, volumenKg: 100 }])],
      historico: {
        meses: [{ anio: 2026, mes: 12 }],
        especies: [
          {
            especie: 'Pota',
            clasificacion: 'Moluscos',
            nacional: [
              { anio: 2026, mes: 12, precioProm: 5, precioMin: 4, precioMax: 6, volumenKg: 100 },
            ],
            regiones: [
              {
                region: 'Lambayeque',
                regionUbigeo: '14',
                valores: [
                  {
                    anio: 2026,
                    mes: 12,
                    precioProm: 4.5,
                    precioMin: 4,
                    precioMax: 5,
                    volumenKg: 80,
                  },
                ],
              },
            ],
          },
        ],
        especiesSeleccionadas: ['Pota'],
        totalEspecies: 1,
      },
      mercados: [
        {
          departamento: 'Lambayeque',
          regionUbigeo: '14',
          mercado: 'Mercado A',
          lugarProcedencia: 'Paita',
          especie: 'Pota',
          clasificacion: 'Moluscos',
          anio: 2026,
          mes: 12,
          precioProm: 5,
          precioMin: 4,
          precioMax: 6,
          volumenKg: 100,
          registros: 10,
          ultimoDia: '2026-12-24',
        },
      ],
      mercadoDisponible: true,
    });

    expect(datos.origen?.mes).toBe('2026-12');
    expect(datos.periodo).toEqual({ anio: 2026, mes: 12 });
    expect(datos.catalogo.mercados).toEqual(['Mercado A']);
    expect(datos.pills[0]?.especies[0]?.precioProm).toBe(5);
    expect(datos.historico.especies[0]?.nacional[0]?.precioProm).toBe(5);
    expect(datos.mercados[0]?.mercado).toBe('Mercado A');
    expect(datos.mercadoDisponible).toBe(true);
  });
});

describe('dashboard.pesca: píldoras por región', () => {
  it('prioriza las especies estratégicas de la región', () => {
    const resultado = construirPills(
      [
        pills('Lambayeque', [
          { especie: 'Pota', precioProm: 5, volumenKg: 100 },
          { especie: 'Jurel', precioProm: 3, volumenKg: 50 },
          { especie: 'Cabrilla', precioProm: 8, volumenKg: 20 },
          { especie: 'Otra', precioProm: 1, volumenKg: 1000 },
        ]),
      ],
      ['Lambayeque'],
    );

    expect(resultado).toHaveLength(1);
    expect(resultado[0]?.sinDato).toBe(false);
    expect(resultado[0]?.respaldo).toBe(false);
    expect(resultado[0]?.especies.map((item) => item.especie)).toEqual([
      'Pota',
      'Jurel',
      'Cabrilla',
    ]);
    expect(resultado[0]?.especies.every((item) => item.estrategica)).toBe(true);
  });

  it('usa el ranking de volumen cuando la región no declara especies', () => {
    const resultado = construirPills(
      [
        pills('Cajamarca', [
          { especie: 'Trucha', precioProm: 10, volumenKg: 10 },
          { especie: 'Pota', precioProm: 5, volumenKg: 100 },
          { especie: 'Jurel', precioProm: 3, volumenKg: 50 },
        ]),
      ],
      ['Cajamarca'],
    );

    expect(resultado[0]?.respaldo).toBe(true);
    expect(resultado[0]?.especies.map((item) => item.especie)).toEqual([
      'Pota',
      'Jurel',
      'Trucha',
    ]);
    expect(resultado[0]?.especies.every((item) => !item.estrategica)).toBe(true);
  });

  it('declara «sin dato» cuando la región no tiene registros', () => {
    const resultado = construirPills([], ['Tumbes']);
    expect(resultado[0]?.sinDato).toBe(true);
    expect(resultado[0]?.especies).toEqual([]);
    expect(resultado[0]?.periodoTexto).toBe('sin dato');
  });

  it('usa las regiones presentes en los datos si no hay filtro', () => {
    const resultado = construirPills(
      [pills('Piura', [{ especie: 'Pota', precioProm: 5, volumenKg: 100 }])],
      [],
    );
    expect(resultado.map((item) => item.region)).toEqual(['Piura']);
  });
});

describe('dashboard.pesca: histórico por especie', () => {
  it('arma línea nacional y líneas por región con huecos', () => {
    const historico = construirHistoricoPesca({
      meses: [
        { anio: 2026, mes: 10 },
        { anio: 2026, mes: 11 },
        { anio: 2026, mes: 12 },
      ],
      especies: [
        {
          especie: 'Pota',
          clasificacion: 'Moluscos',
          nacional: [
            { anio: 2026, mes: 10, precioProm: 5, precioMin: 4, precioMax: 6, volumenKg: 10 },
            { anio: 2026, mes: 12, precioProm: 7, precioMin: 6, precioMax: 8, volumenKg: 20 },
          ],
          regiones: [
            {
              region: 'Piura',
              regionUbigeo: '20',
              valores: [
                {
                  anio: 2026,
                  mes: 12,
                  precioProm: 9,
                  precioMin: 8,
                  precioMax: 10,
                  volumenKg: 5,
                },
              ],
            },
            {
              region: 'Lambayeque',
              regionUbigeo: '14',
              valores: [
                {
                  anio: 2026,
                  mes: 10,
                  precioProm: 4,
                  precioMin: 3,
                  precioMax: 5,
                  volumenKg: 5,
                },
                {
                  anio: 2026,
                  mes: 11,
                  precioProm: 6,
                  precioMin: 5,
                  precioMax: 7,
                  volumenKg: 5,
                },
                {
                  anio: 2026,
                  mes: 12,
                  precioProm: 8,
                  precioMin: 7,
                  precioMax: 9,
                  volumenKg: 5,
                },
              ],
            },
          ],
        },
      ],
      especiesSeleccionadas: ['Pota'],
      totalEspecies: 1,
    });

    expect(historico.etiquetas).toEqual(['oct 26', 'nov 26', 'dic 26']);
    expect(historico.regiones.map((item) => item.region)).toEqual([
      'Lambayeque',
      'Piura',
    ]);
    expect(historico.especies).toHaveLength(1);

    const grafico = historico.especies[0]?.grafico;
    expect(grafico?.series).toHaveLength(3);
    expect(grafico?.series[0]?.clave).toBe('nacional');
    // El mes 11 no tiene precio nacional: la línea se corta en dos tramos.
    expect(grafico?.series[0]?.segmentos).toHaveLength(2);
    expect(grafico?.series[1]?.clave).toBe('region:Lambayeque');
    expect(grafico?.series[1]?.segmentos).toHaveLength(1);
    expect(grafico?.series[2]?.clave).toBe('region:Piura');
    expect(grafico?.series[2]?.segmentos).toHaveLength(1);
  });
});

describe('dashboard.pesca: formato y mercados', () => {
  it('formatea precios y etiquetas de mes', () => {
    expect(formatearPrecio(5.2)).toBe('S/ 5.20');
    expect(formatearPrecio(null)).toBe('sin dato');
    expect(formatearPrecioEje(5.25)).toBe('5,3');
    expect(etiquetaMesCorta(2026, 12)).toBe('dic 26');
    expect(etiquetaMesLarga(2026, 12)).toBe('Diciembre 2026');
  });

  it('filtra mercados por nombre', () => {
    const mercados: ItemMercadoPesca[] = [
      {
        departamento: 'Lambayeque',
        regionUbigeo: '14',
        mercado: 'Mercado A',
        lugarProcedencia: null,
        especie: 'Pota',
        clasificacion: 'Moluscos',
        anio: 2026,
        mes: 12,
        precioProm: 5,
        precioMin: 4,
        precioMax: 6,
        volumenKg: 100,
        registros: 10,
        ultimoDia: '2026-12-24',
      },
      {
        departamento: 'Piura',
        regionUbigeo: '20',
        mercado: 'Mercado B',
        lugarProcedencia: null,
        especie: 'Pota',
        clasificacion: 'Moluscos',
        anio: 2026,
        mes: 12,
        precioProm: 6,
        precioMin: 5,
        precioMax: 7,
        volumenKg: 80,
        registros: 8,
        ultimoDia: '2026-12-24',
      },
    ];

    expect(filtrarMercados(mercados, '')).toHaveLength(2);
    expect(filtrarMercados(mercados, 'Mercado B').map((item) => item.mercado)).toEqual([
      'Mercado B',
    ]);
  });
});
