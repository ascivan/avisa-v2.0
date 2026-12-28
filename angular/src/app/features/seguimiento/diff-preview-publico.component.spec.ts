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

  it('devuelve un diff vacío cuando no hay cambios o faltan datos', () => {
    expect(
      diffDePropuesta({ descripcionActual: 'Igual' }, { descripcionActual: 'Igual' }),
    ).toEqual({ resumen: null, campos: [], cambios: [] });
    expect(diffDePropuesta(null, { descripcionActual: 'Vigente' }).campos).toHaveLength(0);
    expect(diffDePropuesta({ descripcionActual: 'Nuevo' }, null).campos[0].valorAnterior).toBeNull();
  });

  it('usa el diff explícito cuando se entrega', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(DiffPreviewPublicoComponent);
    fixture.componentRef.setInput('diff', {
      resumen: '1 campo',
      campos: [
        {
          campo: 'descripcionActual',
          valorAnterior: 'Antes',
          valorPropuesto: 'Después',
          resumen: null,
          cambios: [],
        },
      ],
      cambios: [],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Antes');
    expect(host.textContent).toContain('Después');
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
