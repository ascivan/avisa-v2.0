import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MensajeRetornoComponent } from './mensaje-retorno.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(MensajeRetornoComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('actualizacionId', 'corte-1');
  fixture.detectChanges();
  return fixture;
}

describe('MensajeRetornoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra las fuentes y el próximo paso devueltos por la API', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const promesa = componente.redactar();
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/mensaje-retorno');
    expect(req.request.method).toBe('POST');
    req.flush({
      mensaje: 'Hola. Avance registrado.',
      fuentes: ['corte-1'],
      siguientePaso: 'Validar el hito 2 en la próxima mesa.',
      modelo: 'determinista',
    });
    await promesa;
    fixture.detectChanges();

    expect(componente.fuentes()).toEqual(['corte-1']);
    expect(componente.siguientePaso()).toBe('Validar el hito 2 en la próxima mesa.');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('corte-1');
    expect(host.textContent).toContain('Validar el hito 2');
  });
});
