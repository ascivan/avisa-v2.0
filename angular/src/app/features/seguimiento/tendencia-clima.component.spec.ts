import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { TendenciaClimaComponent } from './tendencia-clima.component';

describe('TendenciaClimaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('calcula la tendencia con el historial recibido', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(TendenciaClimaComponent);
    fixture.componentRef.setInput('historial', [
      { id: null, fecha: '2026-11-01', climaSocial: 'cuestionado', nota: null, corteId: null, version: null },
      { id: null, fecha: '2026-12-01', climaSocial: 'alineado', nota: null, corteId: null, version: null },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Tendencia a la mejora');
    expect(host.textContent).toContain('01NOV2026');
  });

  it('muestra sin datos con menos de dos cortes y estable con clima constante', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(TendenciaClimaComponent);
    fixture.componentRef.setInput('historial', [
      { id: null, fecha: '2026-12-01', climaSocial: 'alineado', nota: null, corteId: null, version: null },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.tendencia()).toBe('sin_datos');

    fixture.componentRef.setInput('historial', [
      { id: null, fecha: '2026-11-01', climaSocial: 'alineado', nota: null, corteId: null, version: null },
      { id: null, fecha: '2026-12-01', climaSocial: 'alineado', nota: null, corteId: null, version: null },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.tendencia()).toBe('estable');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Tendencia estable');
  });

  it('no llama a la API si se entrega el historial', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TendenciaClimaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('historial', [
      { id: null, fecha: '2026-11-01', climaSocial: 'cuestionado', nota: null, corteId: null, version: null },
      { id: null, fecha: '2026-12-01', climaSocial: 'alineado', nota: null, corteId: null, version: null },
    ]);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectNone('/api/v1/commitments/comp-1/clima-historial');
  });

  it('muestra el error del backend al cargar', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TendenciaClimaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);

    const req = http.expectOne('/api/v1/commitments/comp-1/clima-historial');
    req.flush(
      { detail: 'La extensión «tendencia_clima» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fixture.componentInstance.error()).toContain('deshabilitada');
  });

  it('carga el historial desde la API cuando no se entrega', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TendenciaClimaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);

    const req = http.expectOne('/api/v1/commitments/comp-1/clima-historial');
    req.flush({
      historial: [
        { fecha: '2026-11-01', climaSocial: 'alineado' },
        { fecha: '2026-12-01', climaSocial: 'cuestionado' },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(fixture.componentInstance.tendencia()).toBe('deterioro');
  });
});
