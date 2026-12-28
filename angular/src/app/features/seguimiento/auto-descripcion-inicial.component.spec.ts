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
