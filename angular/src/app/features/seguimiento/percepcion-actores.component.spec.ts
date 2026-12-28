import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { PercepcionActoresComponent } from './percepcion-actores.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(PercepcionActoresComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.detectChanges();
  return fixture;
}

describe('PercepcionActoresComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('registra una percepción de actor', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    reqLista.flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.actor.set('Comunidad local');
    componente.percepcion.set('favorable');
    componente.nota.set('Buena recepción');
    const promesa = componente.crear();
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    expect(reqCrear.request.method).toBe('POST');
    expect(reqCrear.request.body.percepcion).toBe('favorable');
    reqCrear.flush({
      percepcion: { id: 'p-1', actor: 'Comunidad local', percepcion: 'favorable' },
    });
    await promesa;

    expect(componente.percepciones()).toHaveLength(1);
    expect(componente.percepciones()[0].percepcion).toBe('favorable');
  });
});
