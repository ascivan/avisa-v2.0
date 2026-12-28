import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { DevolucionActoresComponent } from './devolucion-actores.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(DevolucionActoresComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.detectChanges();
  return fixture;
}

describe('DevolucionActoresComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('registra una devolución y actualiza su estado', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/devoluciones');
    reqLista.flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.mensaje.set('Avance registrado en la mesa');
    componente.canal.set('whatsapp');
    const promesa = componente.crear();
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/devoluciones');
    expect(reqCrear.request.method).toBe('POST');
    expect(reqCrear.request.body.canal).toBe('whatsapp');
    reqCrear.flush({
      devolucion: { id: 'd-1', mensaje: 'Avance registrado', canal: 'whatsapp', estado: 'enviado' },
    });
    await promesa;
    expect(componente.devoluciones()).toHaveLength(1);

    const devolucion = componente.devoluciones()[0];
    const actualizando = componente.actualizar(devolucion, {
      estado: 'recibido',
      recepcionConfirmada: true,
    });
    const reqPatch = http.expectOne('/api/v1/commitments/comp-1/devoluciones/d-1');
    expect(reqPatch.request.method).toBe('PATCH');
    reqPatch.flush({
      devolucion: {
        id: 'd-1',
        mensaje: 'Avance registrado',
        canal: 'whatsapp',
        estado: 'recibido',
        recepcionConfirmada: true,
      },
    });
    await actualizando;
    expect(componente.devoluciones()[0].estado).toBe('recibido');
  });
});
