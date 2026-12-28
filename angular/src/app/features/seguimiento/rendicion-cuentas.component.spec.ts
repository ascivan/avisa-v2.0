import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { RendicionCuentasComponent } from './rendicion-cuentas.component';

describe('RendicionCuentasComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra estado, avance, próximo paso y legitimidad en lenguaje claro', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RendicionCuentasComponent);
    fixture.componentRef.setInput('compromiso', {
      codigo: 'CS-2026_COMP001',
      titulo: 'Mesa técnica instalada',
      estadoSeguimiento: 'en_proceso',
      descripcionActual: 'Se instaló la mesa y se levantó el acta.',
      climaSocial: 'tension_latente',
      expectativaConfianza: 'media',
      proximaRevisionRecurrencia: '2026-12-20',
      resultadosIntangibles: 'Mayor confianza de los actores',
      evidenciaRecepcionSocial: 'Acta de reunión',
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Mesa técnica instalada');
    expect(host.textContent).toContain('Se instaló la mesa');
    expect(host.textContent).toContain('20DIC2026');
    expect(host.textContent).toContain('Mayor confianza de los actores');
    expect(host.textContent).toContain('Legitimidad');
  });
});
