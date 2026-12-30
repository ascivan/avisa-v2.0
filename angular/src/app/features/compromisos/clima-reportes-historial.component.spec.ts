import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ClimaReporte } from '../seguimiento/seguimiento.mapeo';
import { ClimaReportesHistorialComponent } from './clima-reportes-historial.component';

function reporte(parcial: Partial<ClimaReporte> = {}): ClimaReporte {
  return {
    id: 'v-1',
    documentoId: 'doc-1',
    codigo: 'RED-2026-001',
    titulo: 'Reporte de clima social',
    fecha: '2026-11-15',
    tipo: 'clima_social_general',
    tipoNombre: 'Clima social general',
    nivelRiesgo: 'medio',
    urlPdf: null,
    enlace: null,
    resumen: null,
    creadoPor: null,
    creadoEn: null,
    ...parcial,
  };
}

function montar(
  inputs: {
    compromisoId?: string;
    reportes?: readonly ClimaReporte[] | null;
    puedeEscribir?: boolean;
  } = {},
) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(ClimaReportesHistorialComponent);
  fixture.componentRef.setInput('compromisoId', inputs.compromisoId ?? 'comp-1');
  if (inputs.reportes !== undefined) {
    fixture.componentRef.setInput('reportes', inputs.reportes);
  }
  fixture.componentRef.setInput('puedeEscribir', inputs.puedeEscribir ?? false);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

async function esperar(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('ClimaReportesHistorialComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('renderiza los reportes con riesgo, fecha, tipo y tendencia', () => {
    const { fixture } = montar({
      reportes: [
        reporte({
          id: 'v-1',
          documentoId: 'doc-1',
          codigo: 'RED-1',
          titulo: 'Reporte de noviembre',
          fecha: '2026-11-15',
          tipo: 'clima_social_general',
          tipoNombre: 'Clima social general',
          nivelRiesgo: 'bajo',
        }),
        reporte({
          id: 'v-2',
          documentoId: 'doc-2',
          codigo: 'RED-2',
          titulo: 'Reporte de diciembre',
          fecha: '2026-12-15',
          tipo: 'clima_social_focalizado',
          tipoNombre: 'Clima social focalizado',
          nivelRiesgo: 'alto',
        }),
      ],
    });

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Historial de Clima Social');
    expect(texto).toContain('RED-1');
    expect(texto).toContain('Reporte de noviembre');
    expect(texto).toContain('15NOV2026');
    expect(texto).toContain('Alto');
    expect(texto).toContain('Clima social focalizado');
    expect(texto).toContain('↑ en aumento');
    const enlace = host.querySelector<HTMLAnchorElement>('a[href*="/documentos"]');
    expect(enlace?.getAttribute('href')).toContain('abrir=doc-2');
  });

  it('muestra «Sin datos suficientes» con menos de dos reportes con riesgo', () => {
    const { fixture } = montar({
      reportes: [reporte({ nivelRiesgo: 'alto' })],
    });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Sin datos suficientes');
  });

  it('carga los reportes desde la API cuando no se entregan por input', async () => {
    const { fixture, http } = montar({ reportes: null });
    const req = http.expectOne('/api/v1/commitments/comp-1/clima-reportes');
    expect(req.request.method).toBe('GET');
    req.flush({
      items: [
        {
          id: 'v-1',
          documentoId: 'doc-1',
          codigo: 'RED-1',
          titulo: 'Reporte cargado',
          fecha: '2026-11-15',
          tipo: 'clima_social_general',
          nivelRiesgo: 'medio',
        },
      ],
      total: 1,
    });
    await esperar();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('RED-1');
  });

  it('busca reportes existentes y los vincula con POST', async () => {
    const { fixture, http } = montar({ reportes: null, puedeEscribir: true });
    const inicial = http.expectOne('/api/v1/commitments/comp-1/clima-reportes');
    inicial.flush({ items: [], total: 0 });
    await esperar();
    fixture.detectChanges();

    const cambio = vi.fn();
    fixture.componentInstance.cambio.subscribe(cambio);
    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Vincular reporte'),
    );
    expect(boton).toBeDefined();
    boton!.click();
    fixture.detectChanges();

    const busquedas = http.match((req) => req.url.startsWith('/api/v1/documents'));
    expect(busquedas).toHaveLength(2);
    for (const req of busquedas) {
      req.flush({
        items: [
          {
            id: 'doc-9',
            codigo: 'RED-9',
            titulo: 'Reporte nuevo',
            fecha: '2026-12-01',
            tipo: 'clima_social_general',
            tipoNombre: 'Clima social general',
          },
        ],
      });
    }
    await esperar();
    fixture.detectChanges();

    const opcion = host.querySelector<HTMLButtonElement>('.clima-reporte-opcion');
    expect(opcion).not.toBeNull();
    opcion!.click();

    const post = http.expectOne('/api/v1/commitments/comp-1/clima-reportes');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ documentoId: 'doc-9' });
    post.flush({
      id: 'v-9',
      documentoId: 'doc-9',
      codigo: 'RED-9',
      titulo: 'Reporte nuevo',
      fecha: '2026-12-01',
      nivelRiesgo: 'medio',
    });
    await esperar();
    fixture.detectChanges();

    expect(cambio).toHaveBeenCalled();
    expect(host.textContent).toContain('RED-9');
  });

  it('muestra el mensaje de vínculo duplicado (409 VINCULO_DUPLICADO)', async () => {
    const { fixture, http } = montar({ reportes: [], puedeEscribir: true });
    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Vincular reporte'),
    );
    boton!.click();
    fixture.detectChanges();

    const busquedas = http.match((req) => req.url.startsWith('/api/v1/documents'));
    for (const req of busquedas) {
      req.flush({
        items: [
          {
            id: 'doc-9',
            codigo: 'RED-9',
            titulo: 'Reporte nuevo',
            fecha: '2026-12-01',
            tipo: 'clima_social_general',
          },
        ],
      });
    }
    await esperar();
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.clima-reporte-opcion')!.click();
    const post = http.expectOne('/api/v1/commitments/comp-1/clima-reportes');
    post.flush(
      {
        detail: 'El reporte de clima social ya está vinculado al compromiso.',
        code: 'VINCULO_DUPLICADO',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await esperar();
    fixture.detectChanges();

    expect(host.textContent).toContain('ya está vinculado al compromiso');
  });

  it('desvincula un reporte con DELETE', async () => {
    const { fixture, http } = montar({
      reportes: [reporte({ id: 'v-1', documentoId: 'doc-1', codigo: 'RED-1' })],
      puedeEscribir: true,
    });
    const cambio = vi.fn();
    fixture.componentInstance.cambio.subscribe(cambio);
    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Desvincular'),
    );
    expect(boton).toBeDefined();
    boton!.click();

    const del = http.expectOne(
      (req) =>
        req.method === 'DELETE' &&
        req.url === '/api/v1/commitments/comp-1/clima-reportes/v-1',
    );
    del.flush({ ok: true });
    await esperar();
    fixture.detectChanges();

    expect(cambio).toHaveBeenCalled();
  });

  it('emite crear al pulsar «Crear nuevo Clima Social»', () => {
    const { fixture } = montar({ reportes: [] });
    const crear = vi.fn();
    fixture.componentInstance.crear.subscribe(crear);
    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Crear nuevo Clima Social'),
    );
    expect(boton).toBeDefined();
    boton!.click();
    expect(crear).toHaveBeenCalled();
  });
});
