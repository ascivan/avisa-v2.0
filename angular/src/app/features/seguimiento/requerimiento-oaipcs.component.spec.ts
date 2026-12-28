import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { RequerimientoOaipcsComponent } from './requerimiento-oaipcs.component';

describe('RequerimientoOaipcsComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra oficio, fecha y destinatario en solo lectura', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RequerimientoOaipcsComponent);
    fixture.componentRef.setInput('oficio', 'Oficio 123-2026');
    fixture.componentRef.setInput('fecha', '2026-12-20');
    fixture.componentRef.setInput('destinatario', 'Dirección de Cooperación');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Oficio 123-2026');
    expect(host.textContent).toContain('20DIC2026');
    expect(host.textContent).toContain('Dirección de Cooperación');
  });

  it('emite los cambios del requerimiento', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(RequerimientoOaipcsComponent);
    fixture.detectChanges();

    let emitido: { requerimientoOficio: string } | null = null;
    fixture.componentInstance.cambio.subscribe((valor) => (emitido = valor));
    fixture.componentInstance.alCambiarOficio({
      target: { value: 'Oficio 9' },
    } as unknown as Event);
    expect(
      (emitido as { requerimientoOficio: string } | null)?.requerimientoOficio,
    ).toBe('Oficio 9');
  });
});
