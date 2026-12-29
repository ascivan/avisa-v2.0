import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CampoClasificacionComponent } from './campo-clasificacion.component';

function montar() {
  TestBed.configureTestingModule({});
  return TestBed.createComponent(CampoClasificacionComponent);
}

describe('CampoClasificacionComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza tipo y unidad como select cuando se pasan unidades', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'alta-seg');
    fixture.componentRef.setInput('tipo', 'Actividad');
    fixture.componentRef.setInput('unidad', 'DCI');
    fixture.componentRef.setInput('unidades', [{ valor: 'DCI', etiqueta: 'DCI' }]);
    fixture.componentRef.setInput('unidadObligatoria', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const tipo = host.querySelector('#alta-seg-tipo') as HTMLSelectElement;
    const unidad = host.querySelector('#alta-seg-unidad') as HTMLSelectElement;
    expect(tipo.tagName).toBe('SELECT');
    expect(unidad.tagName).toBe('SELECT');
    expect(unidad.value).toBe('DCI');
    expect(host.textContent).toContain('*');

    let tipoEmitido = '';
    let unidadEmitida = '';
    fixture.componentInstance.tipoCambio.subscribe((valor) => (tipoEmitido = valor));
    fixture.componentInstance.unidadCambio.subscribe((valor) => (unidadEmitida = valor));
    fixture.componentInstance.alCambiarTipo({ target: { value: 'PIP' } } as unknown as Event);
    fixture.componentInstance.alCambiarUnidad({ target: { value: 'DGP' } } as unknown as Event);
    expect(tipoEmitido).toBe('PIP');
    expect(unidadEmitida).toBe('DGP');
  });

  it('renderiza la unidad como input cuando no se pasan unidades', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('unidad', 'DCI');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const unidad = host.querySelector('#act-unidad') as HTMLInputElement;
    expect(unidad.tagName).toBe('INPUT');
    expect(unidad.value).toBe('DCI');

    let emitida = '';
    fixture.componentInstance.unidadCambio.subscribe((valor) => (emitida = valor));
    fixture.componentInstance.alCambiarUnidad({ target: { value: 'DGP' } } as unknown as Event);
    expect(emitida).toBe('DGP');
  });

  it('respeta mostrarTipo y mostrarUnidad', () => {
    const fixture = montar();
    fixture.componentRef.setInput('mostrarTipo', false);
    fixture.componentRef.setInput('mostrarUnidad', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#campo-tipo')).toBeNull();
    expect(host.querySelector('#campo-unidad')).not.toBeNull();
  });

  it('deshabilita los controles en solo lectura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('unidades', [{ valor: 'DCI', etiqueta: 'DCI' }]);
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect((host.querySelector('#act-tipo') as HTMLSelectElement).disabled).toBe(true);
    expect((host.querySelector('#act-unidad') as HTMLSelectElement).disabled).toBe(true);
  });
});
