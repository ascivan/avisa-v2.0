import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CampoPercepcionComponent } from './campo-percepcion.component';

function montar() {
  TestBed.configureTestingModule({});
  return TestBed.createComponent(CampoPercepcionComponent);
}

describe('CampoPercepcionComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza percepción, legitimidad y nota y emite cambios', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'alta-seg');
    fixture.componentRef.setInput('percepcion', 'favorable');
    fixture.componentRef.setInput('legitimidad', 'alta');
    fixture.componentRef.setInput('nota', 'Buena recepción');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#alta-seg-percepcion')).not.toBeNull();
    expect(host.querySelector('#alta-seg-legitimidad')).not.toBeNull();
    expect(host.querySelector('#alta-seg-percepcion-nota')).not.toBeNull();

    const componente = fixture.componentInstance;
    let percepcion: string | null = null;
    let legitimidad = '';
    let nota = '';
    componente.percepcionCambio.subscribe((valor) => (percepcion = valor));
    componente.legitimidadCambio.subscribe((valor) => (legitimidad = valor));
    componente.notaCambio.subscribe((valor) => (nota = valor));

    componente.alCambiarPercepcion({
      target: { value: 'desfavorable' },
    } as unknown as Event);
    componente.alCambiarLegitimidad({ target: { value: 'media' } } as unknown as Event);
    componente.alCambiarNota({ target: { value: 'Nueva nota' } } as unknown as Event);

    expect(percepcion).toBe('desfavorable');
    expect(legitimidad).toBe('media');
    expect(nota).toBe('Nueva nota');
  });

  it('deshabilita los campos en solo lectura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect((host.querySelector('#act-percepcion') as HTMLSelectElement).disabled).toBe(true);
    expect((host.querySelector('#act-legitimidad') as HTMLInputElement).disabled).toBe(true);
    expect((host.querySelector('#act-percepcion-nota') as HTMLInputElement).disabled).toBe(true);
  });
});
