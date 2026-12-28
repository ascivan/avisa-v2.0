import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { HitosPanelComponent } from './hitos-panel.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(HitosPanelComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('clase', 'accion_sensible');
  fixture.componentRef.setInput('editable', true);
  fixture.detectChanges();
  return fixture;
}

describe('HitosPanelComponent: anulación con motivo', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('exige motivo y lo envía en el DELETE', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqListar = http.expectOne('/api/v1/commitments/comp-1/hitos');
    reqListar.flush({
      items: [{ id: 'hito-1', codigo: 'H1', descripcion: 'Hito de prueba', estado: 'Pendiente' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const hito = componente.hitos()[0];
    componente.iniciarQuitar(hito);
    await componente.confirmarQuitar(hito);
    http.expectNone('/api/v1/commitments/comp-1/hitos/hito-1');
    expect(componente.error()).toContain('motivo');

    componente.motivoAnulacion.set('Hito duplicado');
    const promesa = componente.confirmarQuitar(hito);
    const reqDelete = http.expectOne('/api/v1/commitments/comp-1/hitos/hito-1');
    expect(reqDelete.request.method).toBe('DELETE');
    expect(reqDelete.request.body).toEqual({ motivo: 'Hito duplicado' });
    reqDelete.flush({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const reqRecargar = http.expectOne('/api/v1/commitments/comp-1/hitos');
    reqRecargar.flush({ items: [] });
    await promesa;
    expect(componente.aviso()).toContain('anulado');
  });
});
