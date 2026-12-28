import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { RespaldoDirectivoComponent } from './respaldo-directivo.component';

describe('RespaldoDirectivoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra la insignia y el banner en solo lectura', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RespaldoDirectivoComponent);
    fixture.componentRef.setInput('valor', 'direccion');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Dirección OAIPCS');
    expect(host.textContent).toContain('Comunica la Dirección OAIPCS');
  });

  it('emite el respaldo elegido en modo edición', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RespaldoDirectivoComponent);
    fixture.detectChanges();

    let emitido = '';
    fixture.componentInstance.valorCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiar({
      target: { value: 'alta_direccion' },
    } as unknown as Event);
    expect(emitido).toBe('alta_direccion');
  });
});
