import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { DiffPreviewPublicoComponent, diffDePropuesta } from './diff-preview-publico.component';

describe('DiffPreviewPublicoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('construye el diff desde la propuesta y los valores actuales', () => {
    const diff = diffDePropuesta(
      { descripcionActual: 'Texto nuevo', climaSocial: 'tension_latente' },
      { descripcionActual: 'Texto vigente', climaSocial: 'tension_latente' },
    );
    expect(diff.campos).toHaveLength(1);
    expect(diff.campos[0].campo).toBe('descripcionActual');
    expect(diff.campos[0].valorAnterior).toBe('Texto vigente');
    expect(diff.campos[0].valorPropuesto).toBe('Texto nuevo');
  });

  it('muestra la vista previa del diff', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(DiffPreviewPublicoComponent);
    fixture.componentRef.setInput('propuesta', { descripcionActual: 'Texto nuevo' });
    fixture.componentRef.setInput('valoresActuales', { descripcionActual: 'Texto vigente' });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Texto vigente');
    expect(host.textContent).toContain('Texto nuevo');
  });
});
