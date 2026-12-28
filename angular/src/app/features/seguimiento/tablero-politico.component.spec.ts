import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { TableroPoliticoComponent } from './tablero-politico.component';

const ITEMS = [
  {
    id: 'cmp-1',
    codigo: 'CS-2026_COMP001',
    accion: 'Compromiso priorizado',
    titulo: 'Compromiso priorizado',
    clase: 'compromiso',
    priorizado: true,
    alertaActualizacion: false,
    climaSocial: 'alineado',
    cumplidoEnPapel: false,
    expectativaConfianza: 'alta',
    legitimidad: 'alta',
    riesgoPolitico: true,
    casoId: 'caso-1',
  },
  {
    id: 'cmp-2',
    codigo: 'CS-2026_COMP002',
    accion: 'Compromiso en deterioro',
    titulo: 'Compromiso en deterioro',
    clase: 'compromiso',
    priorizado: false,
    alertaActualizacion: false,
    climaSocial: 'cuestionado',
    cumplidoEnPapel: true,
    expectativaConfianza: 'baja',
    legitimidad: 'baja',
    riesgoPolitico: false,
    casoId: null,
  },
];

async function montar() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: SesionStore, useValue: { roles: signal(['administrador']) } },
    ],
  });
  const fixture = TestBed.createComponent(TableroPoliticoComponent);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/v1/feature-flags').flush({ flags: [] });

  const params = (url: string) => new URL(url, 'http://localhost').searchParams;
  http
    .expectOne(
      (req) =>
        req.url.startsWith('/api/v1/commitments') && params(req.url).get('clase') === 'all',
    )
    .flush({ items: ITEMS, total: ITEMS.length });
  http
    .expectOne((req) => req.url.startsWith('/api/v1/cases'))
    .flush({ items: [{ id: 'caso-1', codigo: 'CASO-001', titulo: 'Caso de riesgo', region: 'Lima' }] });
  http
    .expectOne(
      (req) =>
        req.url.startsWith('/api/v1/commitments') &&
        params(req.url).get('clase') === 'accion_sensible',
    )
    .flush({ items: [], total: 0 });

  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  const pathname = (url: string) => new URL(url, 'http://localhost').pathname;
  const detalles = http.match(
    (req) =>
      /\/api\/v1\/commitments\/[^/]+$/.test(pathname(req.url)) &&
      req.params.get('incluir') !== null,
  );
  expect(detalles.length).toBe(2);
  for (const req of detalles) {
    const id = pathname(req.request.url).split('/').pop();
    if (id === 'cmp-1') {
      req.flush({
        compromiso: ITEMS[0],
        conflictos: [],
        escalamientos: [
          {
            id: 'esc-1',
            compromisoId: 'cmp-1',
            motivo: 'Bloqueo recurrente',
            destinatario: 'Alta Dirección',
            fecha: '2026-12-01',
          },
        ],
        devoluciones: [{ id: 'dev-1' }],
        climaHistorial: [
          { version: 1, fecha: '2026-01-01', climaSocial: 'cuestionado' },
          { version: 2, fecha: '2026-02-01', climaSocial: 'alineado' },
        ],
      });
    } else {
      req.flush({
        compromiso: ITEMS[1],
        conflictos: [],
        escalamientos: [],
        devoluciones: [],
        climaHistorial: [
          { version: 1, fecha: '2026-01-01', climaSocial: 'alineado' },
          { version: 2, fecha: '2026-02-01', climaSocial: 'cuestionado' },
        ],
      });
    }
  }
  // `cargarDetalles` resuelve en microtareas tras el flush; esperar un turno
  // para que las señales de escalamientos/devoluciones/clima se actualicen.
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, http };
}

describe('TableroPoliticoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('separa riesgo político inmediato de deterioro silencioso de legitimidad', async () => {
    const { fixture } = await montar();
    const componente = fixture.componentInstance;

    const riesgo = componente.riesgoPoliticoInmediato();
    expect(riesgo.map((item) => item.compromiso.id)).toEqual(['cmp-1']);
    expect(riesgo[0].motivos).toContain('Priorizado');
    expect(riesgo[0].motivos).toContain('Caso de riesgo alto');

    const deterioro = componente.deterioroSilencioso();
    expect(deterioro.map((item) => item.compromiso.id)).toEqual(['cmp-2']);
    expect(deterioro[0].motivos).toContain('Cumplido en papel');
    expect(deterioro[0].motivos).toContain('Expectativa baja');
    expect(deterioro[0].motivos).toContain('Sin devolución');
  });

  it('muestra semáforo de legitimidad, escalamientos, cumplido en papel y tendencia de clima', async () => {
    const { fixture } = await montar();
    const componente = fixture.componentInstance;

    expect(componente.semaforoLegitimidad()).toEqual({ alta: 1, media: 0, baja: 1, sinDato: 0 });
    expect(componente.escalamientos()).toHaveLength(1);
    expect(componente.escalamientos()[0].escalamiento.destinatario).toBe('Alta Dirección');
    expect(componente.cumplidoEnPapel().map((item) => item.id)).toEqual(['cmp-2']);
    expect(componente.tieneDevolucion('cmp-1')).toBe(true);
    expect(componente.tieneDevolucion('cmp-2')).toBe(false);

    const tendencias = componente.tendenciaClima();
    expect(tendencias.find((item) => item.compromiso.id === 'cmp-1')?.tendencia).toBe('mejora');
    expect(tendencias.find((item) => item.compromiso.id === 'cmp-2')?.tendencia).toBe('deterioro');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Riesgo político inmediato');
    expect(host.textContent).toContain('Deterioro silencioso de legitimidad');
    expect(host.textContent).toContain('Semáforo de legitimidad');
    expect(host.textContent).toContain('Escalamientos');
    expect(host.textContent).toContain('Cumplido en papel');
    expect(host.textContent).toContain('Tendencia de clima');
  });
});
