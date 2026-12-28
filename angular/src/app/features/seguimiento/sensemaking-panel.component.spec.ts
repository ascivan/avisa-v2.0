import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { SensemakingPanelComponent } from './sensemaking-panel.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(SensemakingPanelComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.detectChanges();
  return fixture;
}

describe('SensemakingPanelComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('registra una nota y actualiza el acuse', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/sensemaking');
    reqLista.flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.area.set('DCI');
    componente.queSeEntendio.set('Se entendió el avance');
    componente.queQuedoAmbiguo.set('Plazo');
    componente.queSeAcordo.set('Revisar en enero');
    const promesa = componente.crear();
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/sensemaking');
    expect(reqCrear.request.method).toBe('POST');
    expect(reqCrear.request.body.queAcuerdo).toBe('Revisar en enero');
    expect(reqCrear.request.body.nota).toBe('Se entendió el avance');
    reqCrear.flush({
      nota: { id: 'n-1', area: 'DCI', queSeEntendio: 'Se entendió', acuse: 'pendiente' },
    });
    await promesa;
    expect(componente.notas()).toHaveLength(1);

    const nota = componente.notas()[0];
    const actualizando = componente.actualizarAcuse(nota, {
      target: { value: 'confirmado' },
    } as unknown as Event);
    const reqPatch = http.expectOne('/api/v1/commitments/comp-1/sensemaking/n-1');
    expect(reqPatch.request.method).toBe('PATCH');
    expect(reqPatch.request.body.estado).toBe('confirmado');
    reqPatch.flush({ nota: { id: 'n-1', area: 'DCI', acuse: 'confirmado' } });
    await actualizando;
    expect(componente.notas()[0].acuse).toBe('confirmado');
  });
});
