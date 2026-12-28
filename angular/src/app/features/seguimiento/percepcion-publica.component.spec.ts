import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { PercepcionPublicaComponent } from './percepcion-publica.component';

describe('PercepcionPublicaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('envía la percepción pública', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PercepcionPublicaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.percepcion.set('neutra');
    componente.nota.set('Sin información suficiente');
    let emitida = false;
    componente.enviada.subscribe(() => (emitida = true));
    const promesa = componente.enviar();
    const req = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.origen).toBe('publico');
    expect(req.request.body.percepcion).toBe('neutra');
    req.flush({ percepcion: { id: 'p-1', percepcion: 'neutra' } });
    await promesa;

    expect(emitida).toBe(true);
    expect(componente.aviso()).toContain('registrada');
  });
});
