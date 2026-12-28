import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { ResultadoIntangibleComponent } from './resultado-intangible.component';

describe('ResultadoIntangibleComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra resultados y evidencia en solo lectura', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(ResultadoIntangibleComponent);
    fixture.componentRef.setInput('resultadosIntangibles', 'Mayor confianza');
    fixture.componentRef.setInput('evidenciaRecepcionSocial', 'Acta de reunión');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Mayor confianza');
    expect(host.textContent).toContain('Acta de reunión');
  });

  it('emite los textos editados', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(ResultadoIntangibleComponent);
    fixture.detectChanges();

    let emitido: { resultadosIntangibles: string } | null = null;
    fixture.componentInstance.cambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiarResultados({
      target: { value: 'Legitimidad recuperada' },
    } as unknown as Event);
    expect(
      (emitido as { resultadosIntangibles: string } | null)?.resultadosIntangibles,
    ).toBe('Legitimidad recuperada');
  });
});
