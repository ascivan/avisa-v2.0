import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MediacionPanelComponent } from './mediacion-panel.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(MediacionPanelComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('conflicto', {
    id: 'conf-1',
    compromisoId: 'comp-1',
    estado: 'en_mediacion',
    tipo: 'contradiccion',
    propuestaIds: ['p-1', 'p-2'],
    discrepancias: [],
    intereses: [
      {
        areaId: 12,
        area: 'DCI',
        interes: 'Reconocer avance parcial',
        restriccion: 'Sin presupuesto',
        fuente: 'Oficio 123',
        fecha: null,
        propuestaId: 'p-1',
      },
    ],
    preguntas: [],
    sintesis: 'Texto reconciliado',
    sintesisPropuesta: { descripcionActual: 'Texto reconciliado' },
    modelo: 'determinista',
    generadoEn: null,
    creadoEn: null,
  });
  fixture.componentRef.setInput('valoresActuales', {
    descripcionActual: 'Texto canónico vigente',
  });
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const reqSesiones = http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion');
  reqSesiones.flush({ items: [] });
  return fixture;
}

describe('MediacionPanelComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra el valor canónico real como «antes» en el diff de síntesis', () => {
    const fixture = montar();
    const componente = fixture.componentInstance;

    const campo = componente.diffSintesis().campos[0];
    expect(campo.campo).toBe('descripcionActual');
    expect(campo.valorAnterior).toBe('Texto canónico vigente');
    expect(campo.valorPropuesto).toBe('Texto reconciliado');
  });

  it('deja los intereses en solo lectura y nombra la salida sin guardar', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;

    const inputs = host.querySelectorAll<HTMLInputElement>('.mediacion-interes input');
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) {
      expect(input.disabled).toBe(true);
    }
    expect(host.textContent).toContain('Cerrar sin guardar');
  });
});
