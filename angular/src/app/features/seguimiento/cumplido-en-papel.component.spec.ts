import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CumplidoEnPapelComponent } from './cumplido-en-papel.component';

describe('CumplidoEnPapelComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('alerta cuando está cumplido con clima cuestionado', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CumplidoEnPapelComponent);
    fixture.componentRef.setInput('estado', 'cumplido');
    fixture.componentRef.setInput('climaSocial', 'cuestionado');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cumplido en papel');
    expect(host.textContent).toContain('Clima social: Cuestionado');
  });

  it('alerta por riesgo de recurrencia alto aunque el clima esté alineado', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CumplidoEnPapelComponent);
    fixture.componentRef.setInput('estado', 'cumplido');
    fixture.componentRef.setInput('climaSocial', 'alineado');
    fixture.componentRef.setInput('evidenciaRecepcionSocial', 'Acta de reunión');
    fixture.componentRef.setInput('riesgoRecurrencia', 'alto');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cumplido en papel');
    expect(host.textContent).toContain('Riesgo de recurrencia alto');
  });

  it('no alerta por percepción o legitimidad si el backend no marca cumplido en papel', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CumplidoEnPapelComponent);
    fixture.componentRef.setInput('estado', 'cumplido');
    fixture.componentRef.setInput('climaSocial', 'alineado');
    fixture.componentRef.setInput('evidenciaRecepcionSocial', 'Acta de reunión');
    fixture.componentRef.setInput('percepcionActores', 'desfavorable');
    fixture.componentRef.setInput('legitimidad', 'baja');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Cumplido en papel',
    );
  });

  it('respeta el valor explícito cumplidoEnPapel y muestra el motivo de estado', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CumplidoEnPapelComponent);
    fixture.componentRef.setInput('estado', 'en_proceso');
    fixture.componentRef.setInput('cumplidoEnPapel', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cumplido en papel');
    expect(host.textContent).toContain('Estado registrado: En proceso');

    fixture.componentRef.setInput('cumplidoEnPapel', false);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Cumplido en papel');
  });

  it('no alerta si el estado no es cumplido', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CumplidoEnPapelComponent);
    fixture.componentRef.setInput('estado', 'en_proceso');
    fixture.componentRef.setInput('climaSocial', 'cuestionado');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Cumplido en papel',
    );
  });

  it('no alerta si está cumplido con clima alineado y evidencia social', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CumplidoEnPapelComponent);
    fixture.componentRef.setInput('estado', 'cumplido');
    fixture.componentRef.setInput('climaSocial', 'alineado');
    fixture.componentRef.setInput('evidenciaRecepcionSocial', 'Acta de reunión');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Cumplido en papel');
  });
});
