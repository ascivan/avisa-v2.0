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
    expect(host.textContent).toContain('cambio de forma sin efecto sustantivo');
  });

  it('distingue respuesta sustantiva, sin cambio y sin evaluación', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CalidadRespuestaComponent);
    fixture.componentRef.setInput('calidad', 'sustantiva');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Respuesta sustantiva');

    fixture.componentRef.setInput('calidad', 'sin_cambio');
    fixture.detectChanges();
    expect(host.textContent).toContain('Sin cambio sustantivo');

    fixture.componentRef.setInput('calidad', null);
    fixture.detectChanges();
    expect(host.textContent).toContain('Sin evaluación de calidad');
  });

  it('oculta el detalle cuando mostrarDetalle es falso', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(CalidadRespuestaComponent);
    fixture.componentRef.setInput('calidad', 'cosmetica');
    fixture.componentRef.setInput('mostrarDetalle', false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Posible cumplimiento cosmético');
    expect(host.querySelector('.calidad-detalle')).toBeNull();
  });
});
