import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
  HistorialPuntosComponent,
  type VersionHistorial,
} from './historial-puntos.component';

const VERSIONES: readonly VersionHistorial[] = [
  {
    etiqueta: 'Actual · v2',
    valores: [
      { etiqueta: 'Descripción inicial', valor: 'Inicial actual' },
      { etiqueta: 'Descripción actual', valor: 'Actual v2' },
    ],
  },
  {
    etiqueta: 'v1 · 2026-01-01',
    valores: [
      { etiqueta: 'Descripción inicial', valor: 'Inicial v1' },
      { etiqueta: 'Descripción actual', valor: 'Actual v1' },
    ],
  },
];

describe('HistorialPuntosComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra un punto por versión y alterna el contenido al pulsar', () => {
    TestBed.configureTestingModule({ imports: [HistorialPuntosComponent] });
    const fixture = TestBed.createComponent(HistorialPuntosComponent);
    fixture.componentRef.setInput('versiones', VERSIONES);
    fixture.componentRef.setInput('titulo', 'Descripciones');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const puntos = host.querySelectorAll<HTMLButtonElement>('.historial-punto');
    expect(puntos.length).toBe(2);
    expect(host.textContent).toContain('Actual v2');

    puntos[1].click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Actual v1');
    expect(host.textContent).not.toContain('Actual v2');
  });

  it('muestra un aviso cuando no hay versiones', () => {
    TestBed.configureTestingModule({ imports: [HistorialPuntosComponent] });
    const fixture = TestBed.createComponent(HistorialPuntosComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sin historial registrado');
  });
});
