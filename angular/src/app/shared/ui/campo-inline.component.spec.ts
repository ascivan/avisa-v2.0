import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CampoInlineComponent } from './campo-inline.component';

@Component({
  imports: [CampoInlineComponent],
  template: `
    <app-campo-inline
      etiqueta="Estado"
      tipo="select"
      [opciones]="opciones"
      [valor]="valor"
      [editable]="editable"
      [editando]="editando"
      [guardando]="guardando"
      [error]="error"
      (iniciar)="iniciar.emit()"
      (valorCambio)="valorCambio.emit($event)"
      (guardar)="guardar.emit()"
      (cancelar)="cancelar.emit()"
    >
      {{ valor }}
    </app-campo-inline>
  `,
})
class HostComponent {
  readonly opciones = [
    { valor: 'en_proceso', etiqueta: 'En proceso' },
    { valor: 'cumplido', etiqueta: 'Cumplido' },
  ];
  valor = 'en_proceso';
  editable = true;
  editando = false;
  guardando = false;
  error: string | null = null;
  readonly iniciar = { emit: vi.fn() };
  readonly valorCambio = { emit: vi.fn() };
  readonly guardar = { emit: vi.fn() };
  readonly cancelar = { emit: vi.fn() };
}

function montar(editando = false) {
  TestBed.configureTestingModule({ imports: [HostComponent] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.editando = editando;
  fixture.detectChanges();
  return fixture;
}

describe('CampoInlineComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra etiqueta y valor y emite iniciar al pulsar el lápiz', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Estado');
    expect(host.textContent).toContain('en_proceso');

    const editar = host.querySelector<HTMLButtonElement>('button[aria-label="Editar Estado"]');
    expect(editar).not.toBeNull();
    editar!.click();
    expect(fixture.componentInstance.iniciar.emit).toHaveBeenCalled();
  });

  it('emite iniciar al hacer clic en el valor o en la etiqueta', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLElement>('.campo-inline-valor')!.click();
    expect(fixture.componentInstance.iniciar.emit).toHaveBeenCalledTimes(1);
    host.querySelector<HTMLElement>('.campo-inline-etiqueta')!.click();
    expect(fixture.componentInstance.iniciar.emit).toHaveBeenCalledTimes(2);
  });

  it('no muestra el lápiz cuando el campo no es editable', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.editable = false;
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button[aria-label="Editar Estado"]')).toBeNull();
  });

  it('en edición muestra el select, emite cambios y guarda/cancela', () => {
    const fixture = montar(true);
    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector<HTMLSelectElement>('select[aria-label="Estado"]');
    expect(select).not.toBeNull();
    select!.value = 'cumplido';
    select!.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.valorCambio.emit).toHaveBeenCalledWith('cumplido');

    const botones = Array.from(host.querySelectorAll<HTMLButtonElement>('.campo-inline-acciones button'));
    expect(botones.map((b) => b.textContent?.trim())).toEqual(['Cancelar', 'Guardar']);
    botones[0].click();
    botones[1].click();
    expect(fixture.componentInstance.cancelar.emit).toHaveBeenCalled();
    expect(fixture.componentInstance.guardar.emit).toHaveBeenCalled();
  });

  it('muestra el error y deshabilita los botones mientras guarda', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.editando = true;
    fixture.componentInstance.guardando = true;
    fixture.componentInstance.error = 'No se pudo guardar.';
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No se pudo guardar.');
    expect(host.textContent).toContain('Guardando…');
    const botones = Array.from(host.querySelectorAll<HTMLButtonElement>('.campo-inline-acciones button'));
    expect(botones.every((b) => b.disabled)).toBe(true);
  });
});
