import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { EscalamientoModalComponent } from './escalamiento-modal.component';

function montar(abierto = true) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(EscalamientoModalComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('abierto', abierto);
  fixture.detectChanges();
  return fixture;
}

describe('EscalamientoModalComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('carga la bitácora y registra un escalamiento', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/escalamientos');
    reqLista.flush({
      items: [{ id: 'e-1', motivo: 'Bloqueo previo', destinatario: 'Alta Dirección' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(componente.escalamientos()).toHaveLength(1);

    componente.motivo.set('Riesgo político');
    componente.destinatario.set('Alta Dirección');
    componente.oficio.set('Oficio 10-2026');
    let emitido = false;
    componente.escalado.subscribe(() => (emitido = true));
    const promesa = componente.guardar();
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/escalamientos');
    expect(reqCrear.request.method).toBe('POST');
    expect(reqCrear.request.body.motivo).toBe('Riesgo político');
    reqCrear.flush({ escalamiento: { id: 'e-2', motivo: 'Riesgo político' } });
    await promesa;

    expect(componente.escalamientos()).toHaveLength(2);
    expect(emitido).toBe(true);
  });

  it('no muestra el modal cuando está cerrado', () => {
    const fixture = montar(false);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.escalamiento-modal')).toBeNull();
  });
});
