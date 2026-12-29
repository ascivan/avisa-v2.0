import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it } from 'vitest';

import { AutoDescripcionInicialComponent } from '../auto-descripcion-inicial.component';
import { CampoDescripcionesComponent } from './campo-descripciones.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return TestBed.createComponent(CampoDescripcionesComponent);
}

describe('CampoDescripcionesComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza los campos con los ids del prefijo y emite cambios', () => {
    const fixture = montar();
    fixture.componentRef.setInput('idPrefijo', 'alta-seg');
    fixture.componentRef.setInput('accion', 'Acción inicial');
    fixture.componentRef.setInput('titulo', 'Título');
    fixture.componentRef.setInput('descripcionInicial', 'Inicial');
    fixture.componentRef.setInput('descripcionActual', 'Actual');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#alta-seg-accion')).not.toBeNull();
    expect(host.querySelector('#alta-seg-titulo')).not.toBeNull();
    expect(host.querySelector('#alta-seg-desc-inicial')).not.toBeNull();
    expect(host.querySelector('#alta-seg-desc-actual')).not.toBeNull();

    const componente = fixture.componentInstance;
    const emitidos: Record<string, string> = {};
    componente.accionCambio.subscribe((valor) => (emitidos['accion'] = valor));
    componente.tituloCambio.subscribe((valor) => (emitidos['titulo'] = valor));
    componente.descripcionInicialCambio.subscribe(
      (valor) => (emitidos['descripcionInicial'] = valor),
    );
    componente.descripcionActualCambio.subscribe(
      (valor) => (emitidos['descripcionActual'] = valor),
    );

    componente.alCambiarAccion({ target: { value: 'Nueva acción' } } as unknown as Event);
    componente.alCambiarTitulo({ target: { value: 'Nuevo título' } } as unknown as Event);
    componente.alCambiarDescripcionInicial({
      target: { value: 'Nueva inicial' },
    } as unknown as Event);
    componente.alCambiarDescripcionActual({
      target: { value: 'Nueva actual' },
    } as unknown as Event);

    expect(emitidos).toEqual({
      accion: 'Nueva acción',
      titulo: 'Nuevo título',
      descripcionInicial: 'Nueva inicial',
      descripcionActual: 'Nueva actual',
    });
  });

  it('respeta mostrar* y soloLectura', () => {
    const fixture = montar();
    fixture.componentRef.setInput('mostrarAccion', false);
    fixture.componentRef.setInput('mostrarTitulo', false);
    fixture.componentRef.setInput('mostrarDescripcionInicial', false);
    fixture.componentRef.setInput('mostrarDescripcionActual', true);
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#campo-accion')).toBeNull();
    expect(host.querySelector('#campo-titulo')).toBeNull();
    expect(host.querySelector('#campo-desc-inicial')).toBeNull();
    const actual = host.querySelector('#campo-desc-actual') as HTMLTextAreaElement;
    expect(actual).not.toBeNull();
    expect(actual.disabled).toBe(true);
  });

  it('muestra la ayuda de descripción inicial', () => {
    const fixture = montar();
    fixture.componentRef.setInput('ayudaDescripcionInicial', 'Ayuda de prueba');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ayuda de prueba');
  });

  it('muestra la auto-descripción IA y reenvía la descripción generada', () => {
    const fixture = montar();
    fixture.componentRef.setInput('accion', 'Acción');
    fixture.componentRef.setInput('titulo', 'Título');
    fixture.componentRef.setInput('mostrarAutoDescripcion', true);
    fixture.detectChanges();

    const auto = fixture.debugElement.query(By.directive(AutoDescripcionInicialComponent));
    expect(auto).not.toBeNull();

    let generada = '';
    fixture.componentInstance.descripcionGenerada.subscribe((valor) => (generada = valor));
    (auto.componentInstance as AutoDescripcionInicialComponent).descripcionGenerada.emit(
      'Descripción IA',
    );
    expect(generada).toBe('Descripción IA');
  });

  it('oculta la auto-descripción IA cuando no está habilitada', () => {
    const fixture = montar();
    fixture.detectChanges();

    const auto = fixture.debugElement.query(By.directive(AutoDescripcionInicialComponent));
    expect(auto).toBeNull();
  });
});
