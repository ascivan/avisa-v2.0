import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AccionesFilaCompromisoComponent,
  type AccionMenuCompromiso,
} from './acciones-fila-compromiso.component';

const ACCIONES: readonly AccionMenuCompromiso[] = [
  { id: 'ver', etiqueta: 'Ver registro', seccion: 'Registro' },
  { id: 'editar', etiqueta: 'Edición', seccion: 'Registro' },
  { id: 'compartir', etiqueta: 'Compartir', seccion: 'Otras acciones' },
];

function montar(acciones: readonly AccionMenuCompromiso[] = ACCIONES, puedeAnular = true) {
  TestBed.configureTestingModule({ imports: [AccionesFilaCompromisoComponent] });
  const fixture = TestBed.createComponent(AccionesFilaCompromisoComponent);
  fixture.componentRef.setInput('acciones', acciones);
  fixture.componentRef.setInput('puedeAnular', puedeAnular);
  fixture.componentRef.setInput('codigo', 'MD-2026-0001');
  fixture.detectChanges();
  return fixture;
}

describe('AccionesFilaCompromisoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre el menú, muestra secciones y emite la acción elegida', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    const boton = host.querySelector('button.acciones-boton') as HTMLButtonElement;

    expect(boton.getAttribute('aria-expanded')).toBe('false');
    boton.click();
    fixture.detectChanges();

    expect(boton.getAttribute('aria-expanded')).toBe('true');
    const menu = host.querySelector('[role="menu"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.textContent).toContain('Registro');
    expect(menu.textContent).toContain('Ver registro');
    expect(menu.textContent).toContain('Edición');
    expect(menu.textContent).toContain('Compartir');
    expect(menu.textContent).toContain('Borrado');

    const emitida = vi.fn();
    fixture.componentInstance.accion.subscribe(emitida);
    const editar = Array.from(menu.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Edición'),
    ) as HTMLButtonElement;
    editar.click();
    fixture.detectChanges();

    expect(emitida).toHaveBeenCalledWith('editar');
    expect(host.querySelector('[role="menu"]')).toBeNull();
  });

  it('emite anular al elegir Borrado', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('button.acciones-boton') as HTMLButtonElement).click();
    fixture.detectChanges();

    const anular = vi.fn();
    fixture.componentInstance.anular.subscribe(anular);
    const borrado = Array.from(host.querySelectorAll('[role="menu"] button')).find((item) =>
      item.textContent?.includes('Borrado'),
    ) as HTMLButtonElement;
    borrado.click();
    fixture.detectChanges();

    expect(anular).toHaveBeenCalled();
    expect(host.querySelector('[role="menu"]')).toBeNull();
  });

  it('cierra con Escape y con clic fuera', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    const boton = host.querySelector('button.acciones-boton') as HTMLButtonElement;

    boton.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="menu"]')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(host.querySelector('[role="menu"]')).toBeNull();

    boton.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="menu"]')).not.toBeNull();
    document.body.click();
    fixture.detectChanges();
    expect(host.querySelector('[role="menu"]')).toBeNull();
  });

  it('no pinta el botón si no hay acciones ni anulación', () => {
    const fixture = montar([], false);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button.acciones-boton')).toBeNull();
  });
});
