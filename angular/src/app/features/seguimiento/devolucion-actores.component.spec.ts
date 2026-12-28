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

  it('exige mensaje y no envía el POST', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/devoluciones').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    await componente.crear();
    http.expectNone('/api/v1/commitments/comp-1/devoluciones');
    expect(componente.error()).toContain('mensaje');
  });

  it('envía canal, fecha, estado, destinatario y actor', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/devoluciones').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.mensaje.set('Avance registrado');
    componente.canal.set('oficio');
    componente.fecha.set('2026-12-20');
    componente.estado.set('recibido');
    componente.destinatario.set('Líderes locales');
    componente.actorId.set('11111111-1111-1111-1111-111111111111');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/commitments/comp-1/devoluciones');
    expect(req.request.body).toMatchObject({
      mensaje: 'Avance registrado',
      canal: 'oficio',
      fechaEnvio: '2026-12-20',
      estado: 'recibido',
      destinatario: 'Líderes locales',
      actorId: '11111111-1111-1111-1111-111111111111',
    });
    req.flush({ devolucion: { id: 'd-1', estado: 'recibido' } });
    await promesa;
    expect(componente.devoluciones()).toHaveLength(1);
  });

  it('actualiza comprensión y respuesta de los actores', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/devoluciones').flush({
      items: [{ id: 'd-1', mensaje: 'Avance', canal: 'correo', estado: 'enviado' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const devolucion = componente.devoluciones()[0];
    const promesa = componente.actualizar(devolucion, {
      comprensionConfirmada: true,
      respuesta: 'Recibido y comprendido',
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/devoluciones/d-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      comprensionConfirmada: true,
      respuesta: 'Recibido y comprendido',
    });
    req.flush({
      devolucion: {
        id: 'd-1',
        mensaje: 'Avance',
        canal: 'correo',
        estado: 'enviado',
        confirmacionComprension: true,
        respuesta: 'Recibido y comprendido',
      },
    });
    await promesa;
    expect(componente.devoluciones()[0].confirmacionComprension).toBe(true);
    expect(componente.devoluciones()[0].respuesta).toBe('Recibido y comprendido');
  });

  it('en solo lectura oculta el formulario y los controles de edición', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/devoluciones').flush({
      items: [{ id: 'd-1', mensaje: 'Avance', canal: 'correo', estado: 'enviado' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#devolucion-mensaje')).toBeNull();
    expect(host.querySelector('.devolucion-estado-select')).toBeNull();
    expect(host.textContent).toContain('Avance');
  });

  it('muestra el error FEATURE_DISABLED al crear', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/devoluciones').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.mensaje.set('Avance');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/commitments/comp-1/devoluciones');
    req.flush(
      { detail: 'La extensión «devolucion_actores» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await promesa;
    expect(componente.error()).toContain('deshabilitada');
  });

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
