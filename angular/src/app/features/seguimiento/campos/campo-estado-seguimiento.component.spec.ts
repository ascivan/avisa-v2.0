import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CampoEstadoSeguimientoComponent } from './campo-estado-seguimiento.component';

function montar() {
  TestBed.configureTestingModule({});
  return TestBed.createComponent(CampoEstadoSeguimientoComponent);
}

describe('CampoEstadoSeguimientoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza los cinco estados y emite el estado elegido', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('valor', 'sin_informacion');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector('#act-estado') as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.options.length).toBe(5);

    let emitido = '';
    fixture.componentInstance.valorCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiarEstado({
      target: { value: 'en_proceso' },
    } as unknown as Event);
    expect(emitido).toBe('en_proceso');
  });

  it('muestra el aviso terminal y el motivo de reapertura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('valor', 'cumplido');
    fixture.componentRef.setInput('mostrarReapertura', true);
    fixture.componentRef.setInput('esReapertura', true);
    fixture.componentRef.setInput('motivoReapertura', 'Reapertura acordada');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Estado terminal');
    expect(host.textContent).toContain('Motivo de reapertura');
    const motivo = host.querySelector('#act-motivo-reapertura') as HTMLInputElement;
    expect(motivo.value).toBe('Reapertura acordada');

    let emitido = '';
    fixture.componentInstance.motivoCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiarMotivo({
      target: { value: 'Nuevo motivo' },
    } as unknown as Event);
    expect(emitido).toBe('Nuevo motivo');
  });

  it('oculta el aviso terminal y el motivo si no se muestra la reapertura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('valor', 'cumplido');
    fixture.componentRef.setInput('esReapertura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Estado terminal');
    expect(host.querySelector('#campo-motivo-reapertura')).toBeNull();
  });

  it('muestra el checkbox de hitos y el error de confirmación', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('mostrarAplicarHitos', true);
    fixture.componentRef.setInput('hayHitos', true);
    fixture.componentRef.setInput('requiereConfirmarHitos', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Aplicar estado a hitos');
    expect(host.textContent).toContain('marque «Aplicar estado a hitos»');

    let emitido = false;
    fixture.componentInstance.aplicarHitosCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiarAplicarHitos({
      target: { checked: true },
    } as unknown as Event);
    expect(emitido).toBe(true);
  });

  it('oculta el checkbox de hitos cuando no hay hitos', () => {
    const fixture = montar();
    fixture.componentRef.setInput('mostrarAplicarHitos', true);
    fixture.componentRef.setInput('hayHitos', false);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Aplicar estado a hitos',
    );
  });

  it('deshabilita los controles en solo lectura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'act');
    fixture.componentRef.setInput('valor', 'cumplido');
    fixture.componentRef.setInput('mostrarReapertura', true);
    fixture.componentRef.setInput('esReapertura', true);
    fixture.componentRef.setInput('mostrarAplicarHitos', true);
    fixture.componentRef.setInput('hayHitos', true);
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect((host.querySelector('#act-estado') as HTMLSelectElement).disabled).toBe(true);
    expect((host.querySelector('#act-motivo-reapertura') as HTMLInputElement).disabled).toBe(true);
    expect((host.querySelector('input[type="checkbox"]') as HTMLInputElement).disabled).toBe(true);
  });
});
