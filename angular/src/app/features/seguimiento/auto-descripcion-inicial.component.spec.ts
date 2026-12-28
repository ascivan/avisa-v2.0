import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AutoDescripcionInicialComponent } from './auto-descripcion-inicial.component';

describe('AutoDescripcionInicialComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('exige acción y no llama a la API', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AutoDescripcionInicialComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    await componente.sugerir();
    http.expectNone('/api/v1/commitments/ia/descripcion-inicial');
    expect(componente.error()).toContain('acción');
  });

  it('muestra el error del backend', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AutoDescripcionInicialComponent);
    fixture.componentRef.setInput('accion', 'Instalar mesa técnica');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const promesa = componente.sugerir();
    const req = http.expectOne('/api/v1/commitments/ia/descripcion-inicial');
    req.flush(
      { detail: 'La extensión «descripcion_inicial_ia» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await promesa;
    expect(componente.error()).toContain('deshabilitada');
  });

  it('permite editar la sugerencia antes de usarla', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AutoDescripcionInicialComponent);
    fixture.componentRef.setInput('accion', 'Instalar mesa técnica');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const promesa = componente.sugerir();
    const req = http.expectOne('/api/v1/commitments/ia/descripcion-inicial');
    req.flush({ descripcion: 'Sugerencia original', fuentes: [] });
    await promesa;

    componente.descripcion.set('Sugerencia editada por el humano');
    let emitida = '';
    componente.descripcionGenerada.subscribe((valor) => (emitida = valor));
    componente.usar();
    expect(emitida).toBe('Sugerencia editada por el humano');
  });

  it('oculta el botón en solo lectura o sin permiso', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AutoDescripcionInicialComponent);
    fixture.componentRef.setInput('accion', 'Instalar mesa técnica');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();

    fixture.componentRef.setInput('soloLectura', false);
    fixture.componentRef.setInput('puedeGenerar', false);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();
  });

  it('sugiere una descripción inicial y la emite al usarla', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AutoDescripcionInicialComponent);
    fixture.componentRef.setInput('accion', 'Instalar mesa técnica');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const promesa = componente.sugerir();
    const req = http.expectOne('/api/v1/commitments/ia/descripcion-inicial');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.accion).toBe('Instalar mesa técnica');
    req.flush({ descripcion: 'Descripción sugerida', fuentes: ['Relatoría'] });
    await promesa;

    expect(componente.descripcion()).toBe('Descripción sugerida');
    expect(componente.fuentes()).toEqual(['Relatoría']);

    let emitida = '';
    componente.descripcionGenerada.subscribe((valor) => (emitida = valor));
    componente.usar();
    expect(emitida).toBe('Descripción sugerida');
  });
});
