import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { VinculoActoresComponent } from './vinculo-actores.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(VinculoActoresComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.detectChanges();
  return fixture;
}

describe('VinculoActoresComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('exige actorId y no envía el POST', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/actores').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    await componente.vincular();
    http.expectNone('/api/v1/commitments/comp-1/actores');
    expect(componente.error()).toContain('actor');
  });

  it('envía expectativa y nota al vincular', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/actores').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.actorId.set('11111111-1111-1111-1111-111111111111');
    componente.rol.set('lider');
    componente.expectativa.set('baja');
    componente.nota.set('Solicita reunión');
    const promesa = componente.vincular();
    const req = http.expectOne('/api/v1/commitments/comp-1/actores');
    expect(req.request.body).toMatchObject({
      actorId: '11111111-1111-1111-1111-111111111111',
      rol: 'lider',
      expectativaConfianza: 'baja',
      nota: 'Solicita reunión',
    });
    req.flush({ actor: { id: 'a-1', actorNombre: 'Líder' } });
    await promesa;
    expect(componente.actores()).toHaveLength(1);
  });

  it('en solo lectura oculta el formulario y el botón de desvincular', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/actores').flush({
      items: [{ id: 'a-1', actorId: '11111111-1111-1111-1111-111111111111', actorNombre: 'Comunidad' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#actor-id')).toBeNull();
    expect(host.textContent).toContain('Comunidad');
    expect(host.textContent).not.toContain('Desvincular');
  });

  it('muestra el error FEATURE_DISABLED al vincular', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/actores').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.actorId.set('11111111-1111-1111-1111-111111111111');
    const promesa = componente.vincular();
    const req = http.expectOne('/api/v1/commitments/comp-1/actores');
    req.flush(
      { detail: 'La extensión «vinculo_actores» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await promesa;
    expect(componente.error()).toContain('deshabilitada');
  });

  it('vincula y desvincula actores', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/actores');
    reqLista.flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.actorId.set('11111111-1111-1111-1111-111111111111');
    componente.rol.set('ospa');
    componente.expectativa.set('alta');
    const promesa = componente.vincular();
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/actores');
    expect(reqCrear.request.method).toBe('POST');
    expect(reqCrear.request.body.actorId).toBe('11111111-1111-1111-1111-111111111111');
    expect(reqCrear.request.body.rol).toBe('ospa');
    reqCrear.flush({
      actor: {
        id: 'a-1',
        actorId: '11111111-1111-1111-1111-111111111111',
        actorNombre: 'Comunidad local',
        expectativaConfianza: 'alta',
      },
    });
    await promesa;
    expect(componente.actores()).toHaveLength(1);

    const actor = componente.actores()[0];
    const desvinculando = componente.desvincular(actor);
    const reqDelete = http.expectOne('/api/v1/commitments/comp-1/actores/a-1');
    expect(reqDelete.request.method).toBe('DELETE');
    reqDelete.flush({ ok: true });
    await desvinculando;
    expect(componente.actores()).toHaveLength(0);
  });
});
