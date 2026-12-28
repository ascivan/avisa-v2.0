import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CalidadRespuestaComponent } from './calidad-respuesta.component';

describe('CalidadRespuestaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('distingue una respuesta cosmética', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CalidadRespuestaComponent);
    fixture.componentRef.setInput('calidad', 'cosmetica');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Posible cumplimiento cosmético');
  });
});
