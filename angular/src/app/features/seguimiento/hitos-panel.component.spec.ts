import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { HitosPanelComponent } from './hitos-panel.component';

function montar(compacto = false) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(HitosPanelComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('clase', 'accion_sensible');
  fixture.componentRef.setInput('editable', true);
  fixture.componentRef.setInput('compacto', compacto);
  fixture.detectChanges();
  return fixture;
}

describe('HitosPanelComponent: anulación con motivo', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('exige motivo y lo envía en el DELETE', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqListar = http.expectOne('/api/v1/commitments/comp-1/hitos');
    reqListar.flush({
      items: [{ id: 'hito-1', codigo: 'H1', descripcion: 'Hito de prueba', estado: 'Pendiente' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const hito = componente.hitos()[0];
    componente.iniciarQuitar(hito);
    await componente.confirmarQuitar(hito);
    http.expectNone('/api/v1/commitments/comp-1/hitos/hito-1');
    expect(componente.error()).toContain('motivo');

    componente.motivoAnulacion.set('Hito duplicado');
    const promesa = componente.confirmarQuitar(hito);
    const reqDelete = http.expectOne('/api/v1/commitments/comp-1/hitos/hito-1');
    expect(reqDelete.request.method).toBe('DELETE');
    expect(reqDelete.request.body).toEqual({ motivo: 'Hito duplicado' });
    reqDelete.flush({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const reqRecargar = http.expectOne('/api/v1/commitments/comp-1/hitos');
    reqRecargar.flush({ items: [] });
    await promesa;
    expect(componente.aviso()).toContain('anulado');
  });

  it('en modo lectura deshabilita los campos y oculta el alta y la propuesta IA', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HitosPanelComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('clase', 'accion_sensible');
    fixture.componentRef.setInput('editable', false);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);

    http.expectOne('/api/v1/commitments/comp-1/hitos').flush({
      items: [
        {
          id: 'hito-1',
          codigo: 'H1',
          descripcion: 'Hito de prueba',
          estado: 'Pendiente',
          responsableTexto: 'Área de prueba',
        },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const inputs = Array.from(host.querySelectorAll<HTMLInputElement>('.hito-campos .form-input'));
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) expect(input.disabled).toBe(true);
    expect(host.textContent).not.toContain('Nuevo hito');
    expect(host.textContent).not.toContain('Proponer con IA');
  });

  it('en modo compacto oculta la ayuda y el alta, pero mantiene el autoguardado', async () => {
    const fixture = montar(true);
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    http.expectOne('/api/v1/commitments/comp-1/hitos').flush({
      items: [
        {
          id: 'hito-1',
          codigo: 'H1',
          descripcion: 'Hito de prueba',
          estado: 'Pendiente',
          responsableTexto: 'Área de prueba',
          madurezProbatoria: 'verbal',
          actualizadoEn: '2026-12-01T10:00:00Z',
        },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector<HTMLInputElement>('.hito-campos .form-input')?.value).toBe(
      'Hito de prueba',
    );
    expect(host.textContent).not.toContain('Gestión de hitos y trazabilidad');
    expect(host.textContent).not.toContain('Nuevo hito');

    const hito = componente.hitos()[0];
    const promesa = componente.cambiarEstado(hito, {
      target: { value: 'Cumplido' },
    } as unknown as Event);
    const req = http.expectOne('/api/v1/commitments/comp-1/hitos/hito-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ estado: 'Cumplido' });
    req.flush({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    http.expectOne('/api/v1/commitments/comp-1/hitos').flush({ items: [] });
    await promesa;
  });
});
