import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AltaSeguimientoComponent } from './alta-seguimiento.component';

function montar(clase: 'accion_sensible' | 'multisectorial') {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(AltaSeguimientoComponent);
  fixture.componentRef.setInput('clase', clase);
  fixture.detectChanges();
  return fixture;
}

describe('AltaSeguimientoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('crea una acción sensible con unidad y cadencia en días', async () => {
    const fixture = montar('accion_sensible');
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/catalogs').flush({ unidades: [{ valor: 'DCI', etiqueta: 'DCI' }] });

    componente.accion.set('Acción sensible de prueba');
    componente.unidad.set('DCI');
    componente.cadenciaDias.set(14);
    componente.madurezProbatoria.set('verbal');

    let creado = false;
    componente.creado.subscribe(() => (creado = true));
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.clase).toBe('accion_sensible');
    expect(req.request.body.accion).toBe('Acción sensible de prueba');
    expect(req.request.body.unidad).toBe('DCI');
    expect(req.request.body.cadenciaDias).toBe(14);
    expect(req.request.body.madurezProbatoria).toBe('verbal');
    req.flush({ compromiso: { id: 'comp-2' } });
    await promesa;
    expect(creado).toBe(true);
  });

  it('exige mesa para un compromiso multisectorial', async () => {
    const fixture = montar('multisectorial');
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/catalogs').flush({ unidades: [] });
    http.expectOne((req) => req.url.startsWith('/api/v1/mesas')).flush({ items: [] });

    componente.accion.set('Compromiso multisectorial');
    await componente.guardar();
    http.expectNone('/api/v1/commitments');
    expect(componente.error()).toContain('mesa');
  });
});
