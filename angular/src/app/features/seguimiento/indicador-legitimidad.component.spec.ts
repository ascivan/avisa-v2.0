import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { IndicadorLegitimidadComponent } from './indicador-legitimidad.component';

describe('IndicadorLegitimidadComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('estima la legitimidad y marca deterioro silencioso', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(IndicadorLegitimidadComponent);
    fixture.componentRef.setInput('climaSocial', 'cuestionado');
    fixture.componentRef.setInput('expectativaConfianza', 'baja');
    fixture.componentRef.setInput('riesgoPolitico', 'bajo');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Legitimidad baja');
    expect(host.textContent).toContain('Deterioro silencioso');
  });

  it('degrada una legitimidad alta si no hay devolución', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(IndicadorLegitimidadComponent);
    fixture.componentRef.setInput('climaSocial', 'alineado');
    fixture.componentRef.setInput('expectativaConfianza', 'alta');
    fixture.componentRef.setInput('sinDevolucion', true);
    fixture.detectChanges();

    expect(fixture.componentInstance.legitimidadEfectiva()).toBe('media');
  });
});
