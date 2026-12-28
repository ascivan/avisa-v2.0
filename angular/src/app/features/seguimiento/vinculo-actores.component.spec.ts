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
