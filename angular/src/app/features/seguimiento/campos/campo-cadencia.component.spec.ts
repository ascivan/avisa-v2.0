import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CampoCadenciaComponent } from './campo-cadencia.component';

function montar() {
  TestBed.configureTestingModule({});
  return TestBed.createComponent(CampoCadenciaComponent);
}

describe('CampoCadenciaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza cadencia en días y emite el valor', () => {
    const fixture = montar();
    fixture.componentRef.setInput('campo', 'cadenciaDias');
    fixture.componentRef.setInput('valor', 14);
    fixture.componentRef.setInput('idPrefijo', 'alta-seg');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('#alta-seg-cadencia-dias') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('14');
    expect(host.textContent).toContain('Cadencia (días, 1–21)');

    let emitido = 0;
    fixture.componentInstance.valorCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiar({ target: { value: '7' } } as unknown as Event);
    expect(emitido).toBe(7);
  });

  it('renderiza cadencia en meses y emite el valor', () => {
    const fixture = montar();
    fixture.componentRef.setInput('campo', 'cadenciaMeses');
    fixture.componentRef.setInput('valor', 3);
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('#act-cadencia-meses') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('3');
    expect(host.textContent).toContain('Cadencia (meses, 1–10)');

    let emitido = 0;
    fixture.componentInstance.valorCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiar({ target: { value: '5' } } as unknown as Event);
    expect(emitido).toBe(5);
  });

  it('deshabilita el campo en solo lectura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('campo', 'cadenciaDias');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '#campo-cadencia-dias',
    ) as HTMLInputElement;
    expect(input.disabled).toBe(true);
  });
});
