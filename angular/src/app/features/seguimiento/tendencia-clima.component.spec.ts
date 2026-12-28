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
