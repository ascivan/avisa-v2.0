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

function esListadoHitos(req: { url: string }): boolean {
  return req.url.includes('/api/v1/commitments/comp-1/hitos') && !req.url.includes('/historico');
}

describe('HitosPanelComponent: anulación con motivo', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('exige motivo y lo envía en el DELETE', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqListar = http.expectOne(esListadoHitos);
    expect(reqListar.request.url).toContain('historico=true');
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
    const reqRecargar = http.expectOne(esListadoHitos);
    reqRecargar.flush({ items: [] });
    await promesa;
    expect(componente.aviso()).toContain('anulado');
  });

  it('en modo lectura oculta el alta, la propuesta IA y el botón de anular', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HitosPanelComponent);
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('clase', 'accion_sensible');
    fixture.componentRef.setInput('editable', false);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);

    http.expectOne(esListadoHitos).flush({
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
    expect(host.textContent).toContain('Hito de prueba');
    expect(host.textContent).not.toContain('Nuevo hito');
    expect(host.textContent).not.toContain('Proponer con IA');
    expect(host.querySelector('.hito-eliminar')).toBeNull();
  });

  it('en modo compacto oculta la ayuda y el alta, pero mantiene el autoguardado', async () => {
    const fixture = montar(true);
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    http.expectOne(esListadoHitos).flush({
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
    expect(host.textContent).toContain('Hito de prueba');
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
    http.expectOne(esListadoHitos).flush({ items: [] });
    await promesa;
  });

  it('muestra # número, descripción editable con versiones, estado e ícono de eliminar', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    http.expectOne(esListadoHitos).flush({
      items: [
        {
          id: 'hito-1',
          codigo: 'CS-2025-0005_C001_H002',
          descripcion: 'Descripción actual',
          estado: 'Pendiente',
          historico: [
            {
              id: 'hist-1',
              estado: 'Pendiente',
              descripcion: 'Descripción anterior',
              registradoEn: '2026-12-01T10:00:00Z',
            },
          ],
        },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.hito-numero')?.textContent?.trim()).toBe('#2');
    expect(host.querySelector('app-campo-inline')).not.toBeNull();
    expect(host.querySelector('app-historial-puntos')).not.toBeNull();
    expect(host.querySelector('.hito-estado')).not.toBeNull();
    expect(host.querySelector('.hito-eliminar')).not.toBeNull();
    const fila = host.querySelector('.hito-fila');
    expect(fila?.textContent).not.toContain('Responsable / área');
    expect(fila?.textContent).not.toContain('Madurez probatoria');
    expect(fila?.textContent).not.toContain('Ver historial');
    expect(fila?.textContent).not.toContain('Proponer con IA');
  });
});
