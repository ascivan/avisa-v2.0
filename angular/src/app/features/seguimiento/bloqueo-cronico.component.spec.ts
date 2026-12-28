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

  it('no muestra el badge si no hay bloqueo crónico', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(BloqueoCronicoComponent);
    fixture.componentRef.setInput('bloqueoCronico', false);
    fixture.componentRef.setInput('diasSinActualizacion', 50);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Bloqueo crónico',
    );
  });

  it('muestra los ciclos cuando se entregan y omite el detalle si los días no alcanzan', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(BloqueoCronicoComponent);
    fixture.componentRef.setInput('bloqueoCronico', true);
    fixture.componentRef.setInput('ciclos', 3);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      '3 ciclos de 21 días sin movimiento',
    );

    fixture.componentRef.setInput('ciclos', null);
    fixture.componentRef.setInput('diasSinActualizacion', 30);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Bloqueo crónico');
    expect(host.querySelector('.bloqueo-detalle')).toBeNull();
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

  it('alterna el filtro a apagado cuando ya estaba activo', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(BloqueoCronicoComponent);
    fixture.componentRef.setInput('mostrarFiltro', true);
    fixture.componentRef.setInput('filtroActivo', true);
    fixture.detectChanges();

    let activo = true;
    fixture.componentInstance.filtroCambio.subscribe((valor) => (activo = valor));
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    expect(activo).toBe(false);
  });
});
