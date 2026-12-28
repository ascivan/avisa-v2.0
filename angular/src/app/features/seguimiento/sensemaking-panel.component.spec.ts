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

  it('exige qué se entendió y no envía el POST', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/sensemaking').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    await componente.crear();
    http.expectNone('/api/v1/commitments/comp-1/sensemaking');
    expect(componente.error()).toContain('entendió');
  });

  it('envía acuse confirmado y conflicto asociado', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('conflictoId', 'conf-1');
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/sensemaking').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.area.set('DCI');
    componente.queSeEntendio.set('Se entendió el avance');
    componente.acuse.set('confirmado');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/commitments/comp-1/sensemaking');
    expect(req.request.body).toMatchObject({
      conflictoId: 'conf-1',
      areaTexto: 'DCI',
      nota: 'Se entendió el avance',
      estado: 'confirmado',
      acuse: true,
    });
    req.flush({ nota: { id: 'n-1', area: 'DCI', acuse: 'confirmado' } });
    await promesa;
    expect(componente.notas()).toHaveLength(1);
  });

  it('actualiza el acuse a con reservas sin marcar acuse', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/sensemaking').flush({
      items: [{ id: 'n-1', area: 'DCI', acuse: 'pendiente' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const nota = componente.notas()[0];
    const promesa = componente.actualizarAcuse(nota, {
      target: { value: 'con_reservas' },
    } as unknown as Event);
    const req = http.expectOne('/api/v1/commitments/comp-1/sensemaking/n-1');
    expect(req.request.body).toEqual({ estado: 'con_reservas', acuse: false });
    req.flush({ nota: { id: 'n-1', area: 'DCI', acuse: 'con_reservas' } });
    await promesa;
    expect(componente.notas()[0].acuse).toBe('con_reservas');
  });

  it('en solo lectura oculta el formulario y muestra el badge de acuse', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/sensemaking').flush({
      items: [{ id: 'n-1', area: 'DCI', acuse: 'confirmado' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#sensemaking-entendio')).toBeNull();
    expect(host.querySelector('.acuse-select')).toBeNull();
    expect(host.textContent).toContain('Confirmado');
  });

  it('muestra el error FEATURE_DISABLED al crear', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/commitments/comp-1/sensemaking').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.queSeEntendio.set('Se entendió');
    const promesa = componente.crear();
    const req = http.expectOne('/api/v1/commitments/comp-1/sensemaking');
    req.flush(
      { detail: 'La extensión «sensemaking» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await promesa;
    expect(componente.error()).toContain('deshabilitada');
  });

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
