import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CausaRaizComponent } from './causa-raiz.component';

describe('CausaRaizComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra causa, medida y riesgo en solo lectura', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CausaRaizComponent);
    fixture.componentRef.setInput('causaRaiz', 'Falta de presupuesto');
    fixture.componentRef.setInput('medidaPreventiva', 'Asignar partida');
    fixture.componentRef.setInput('riesgoRecurrencia', 'alto');
    fixture.componentRef.setInput('proximaRevisionRecurrencia', '2026-12-20');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Falta de presupuesto');
    expect(host.textContent).toContain('Asignar partida');
    expect(host.textContent).toContain('Alto');
    expect(host.textContent).toContain('20DIC2026');
  });

  it('emite el riesgo seleccionado', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CausaRaizComponent);
    fixture.detectChanges();

    let emitido: { riesgoRecurrencia: string | null } | null = null;
    fixture.componentInstance.cambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiarRiesgo({
      target: { value: 'medio' },
    } as unknown as Event);
    expect((emitido as { riesgoRecurrencia: string | null } | null)?.riesgoRecurrencia).toBe(
      'medio',
    );
  });
});
