import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { BloqueoCronicoComponent } from './bloqueo-cronico.component';

describe('BloqueoCronicoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra el indicador y el detalle de ciclos', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(BloqueoCronicoComponent);
    fixture.componentRef.setInput('bloqueoCronico', true);
    fixture.componentRef.setInput('diasSinActualizacion', 50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Bloqueo crónico');
    expect(host.textContent).toContain('50 días sin movimiento');
  });

  it('emite el filtro al pulsar el chip', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(BloqueoCronicoComponent);
    fixture.componentRef.setInput('mostrarFiltro', true);
    fixture.detectChanges();

    let activo = false;
    fixture.componentInstance.filtroCambio.subscribe((valor) => (activo = valor));
    const chip = (fixture.nativeElement as HTMLElement).querySelector('button');
    chip?.click();
    expect(activo).toBe(true);
  });
});
