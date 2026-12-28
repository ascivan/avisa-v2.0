import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { ExpectativaConfianzaComponent } from './expectativa-confianza.component';

describe('ExpectativaConfianzaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('normaliza una escala 1–5 y muestra la insignia', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(ExpectativaConfianzaComponent);
    fixture.componentRef.setInput('valor', 5);
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Alta');
  });

  it('emite el nivel elegido', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(ExpectativaConfianzaComponent);
    fixture.detectChanges();

    let emitido: string | null = null;
    fixture.componentInstance.valorCambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiar({
      target: { value: 'baja' },
    } as unknown as Event);
    expect(emitido).toBe('baja');
  });
});
