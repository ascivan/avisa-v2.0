import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { PercepcionPublicaComponent } from './percepcion-publica.component';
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

  it('muestra próximo paso por defecto y percepción de actores', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RendicionCuentasComponent);
    fixture.componentRef.setInput('compromiso', {
      codigo: 'CS-2026_COMP002',
      titulo: 'Compromiso sin próximo paso',
      estadoSeguimiento: 'en_proceso',
      descripcionActual: 'Avance parcial',
      percepcionActores: 'desfavorable',
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Sin próximo paso registrado');
    expect(host.textContent).toContain('Percepción de actores: Desfavorable');
  });

  it('sin compromisoId no muestra la captura de percepción', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RendicionCuentasComponent);
    fixture.componentRef.setInput('compromiso', {
      codigo: 'CS-2026_COMP003',
      titulo: 'Compromiso',
      estadoSeguimiento: 'en_proceso',
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-percepcion-publica')).toBeNull();
  });

  it('propaga soloLectura a la captura de percepción', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RendicionCuentasComponent);
    fixture.componentRef.setInput('compromiso', {
      codigo: 'CS-2026_COMP004',
      titulo: 'Compromiso',
      estadoSeguimiento: 'en_proceso',
    });
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const hija = fixture.debugElement.query(By.directive(PercepcionPublicaComponent))
      .componentInstance as PercepcionPublicaComponent;
    expect(hija.soloLectura()).toBe(true);
  });
});
