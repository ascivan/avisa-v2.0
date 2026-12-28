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

  it('con token envía al endpoint público con compromisoId', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PercepcionPublicaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('token', 'tok-1');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.percepcion.set('favorable');
    componente.actor.set('Comunidad');
    componente.nota.set('Buena recepción');
    const promesa = componente.enviar();
    const req = http.expectOne('/api/v1/formularios/compromisos/tok-1/percepcion');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      compromisoId: 'comp-1',
      actorNombre: 'Comunidad',
      percepcion: 'favorable',
      nota: 'Buena recepción',
      origen: 'publico',
    });
    req.flush({ ok: true, percepcion: { id: 'p-1', percepcion: 'favorable' } });
    await promesa;
    expect(componente.aviso()).toContain('registrada');
  });

  it('exige percepción y no envía el POST', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PercepcionPublicaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    await componente.enviar();
    http.expectNone('/api/v1/commitments/comp-1/percepciones');
    expect(componente.error()).toContain('percepción');
  });

  it('en solo lectura oculta el formulario', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PercepcionPublicaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#publica-percepcion')).toBeNull();
  });

  it('muestra el error del backend', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(PercepcionPublicaComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.percepcion.set('neutra');
    const promesa = componente.enviar();
    const req = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    req.flush(
      { detail: 'La extensión «percepcion_actores» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await promesa;
    expect(componente.error()).toContain('deshabilitada');
  });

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
