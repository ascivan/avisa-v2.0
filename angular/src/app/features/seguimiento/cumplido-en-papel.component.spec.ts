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
