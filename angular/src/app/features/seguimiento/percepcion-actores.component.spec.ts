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

  it('exige percepción y no envía el POST', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/percepciones').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    await componente.crear();
    http.expectNone('/api/v1/commitments/comp-1/percepciones');
    expect(componente.error()).toContain('percepción');
  });

  it('envía expectativa, fuente, nota y origen interno', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/percepciones').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.actor.set('Comunidad local');
    componente.percepcion.set('desfavorable');
    componente.expectativa.set('baja');
    componente.fuente.set('Acta de reunión');
    componente.nota.set('Reclamo por plazos');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    expect(req.request.body).toMatchObject({
      actorNombre: 'Comunidad local',
      percepcion: 'desfavorable',
      expectativaConfianza: 'baja',
      fuente: 'Acta de reunión',
      nota: 'Reclamo por plazos',
      origen: 'interno',
    });
    req.flush({ percepcion: { id: 'p-1', percepcion: 'desfavorable' } });
    await promesa;
    expect(componente.percepciones()).toHaveLength(1);
  });

  it('en solo lectura oculta el formulario y muestra el historial', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/percepciones').flush({
      items: [{ id: 'p-1', actor: 'Comunidad', percepcion: 'favorable' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#percepcion-actor')).toBeNull();
    expect(host.textContent).toContain('Comunidad');
  });

  it('muestra el error FEATURE_DISABLED al crear', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/percepciones').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.percepcion.set('favorable');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    req.flush(
      { detail: 'La extensión «percepcion_actores» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await promesa;
    expect(componente.error()).toContain('deshabilitada');
  });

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
