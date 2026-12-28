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

  it('respeta la legitimidad explícita y oculta el detalle si se pide', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(IndicadorLegitimidadComponent);
    fixture.componentRef.setInput('legitimidad', 'alta');
    fixture.componentRef.setInput('climaSocial', 'cuestionado');
    fixture.componentRef.setInput('mostrarDetalle', false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.legitimidadEfectiva()).toBe('alta');
    expect(host.textContent).toContain('Legitimidad alta');
    expect(host.querySelector('.legitimidad-detalle')).toBeNull();
  });

  it('no marca deterioro silencioso si el riesgo político es alto', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(IndicadorLegitimidadComponent);
    fixture.componentRef.setInput('climaSocial', 'cuestionado');
    fixture.componentRef.setInput('riesgoPolitico', 'alto');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Legitimidad baja');
    expect(host.textContent).not.toContain('Deterioro silencioso');
  });

  it('muestra sin legitimidad registrada cuando no hay datos', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(IndicadorLegitimidadComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Sin legitimidad registrada',
    );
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
