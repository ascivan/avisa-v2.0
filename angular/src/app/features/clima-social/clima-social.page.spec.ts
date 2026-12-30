import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClimaSocialPage } from './clima-social.page';
import type { DocumentoClima } from './clima-social.mapeo';

function montar(params: Record<string, string> = {}) {
  const paramMap = convertToParamMap(params);
  const navigate = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          queryParamMap: of(paramMap),
          snapshot: { queryParamMap: paramMap },
        },
      },
      { provide: Router, useValue: { navigate } },
    ],
  });
  const fixture = TestBed.createComponent(ClimaSocialPage);
  fixture.detectChanges();
  return { fixture, navigate, http: TestBed.inject(HttpTestingController) };
}

/** Responde las cargas iniciales de reportes y de casos abiertos (vacíos). */
async function responderCargas(
  http: HttpTestingController,
  fixture: ComponentFixture<ClimaSocialPage>,
): Promise<void> {
  for (let ronda = 0; ronda < 10; ronda += 1) {
    const pendientes = http.match(() => true);
    if (pendientes.length === 0) break;
    for (const req of pendientes) {
      req.flush({ items: [], total: 0 });
    }
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

describe('ClimaSocialPage · creación de reporte', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre el modal automáticamente con ?crear=1', async () => {
    const { fixture, http } = montar({ crear: '1' });
    await responderCargas(http, fixture);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.clima-crear-modal')).not.toBeNull();
    expect(fixture.componentInstance.modalCrearAbierto()).toBe(true);
  });

  it('sin ?crear=1 no abre el modal hasta pulsar «Nuevo clima social»', async () => {
    const { fixture, http } = montar();
    await responderCargas(http, fixture);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.clima-crear-modal')).toBeNull();

    const boton = Array.from(host.querySelectorAll('button')).find((elemento) =>
      elemento.textContent?.includes('Nuevo clima social'),
    );
    expect(boton).toBeDefined();
    boton?.click();
    fixture.detectChanges();

    expect(host.querySelector('.clima-crear-modal')).not.toBeNull();
  });

  it('al crear un reporte muestra aviso, va a su mes y recarga la lista', async () => {
    const { fixture, http } = montar();
    await responderCargas(http, fixture);

    const page = fixture.componentInstance;
    const recargar = vi.spyOn(page.servicio, 'recargar');
    const irAMes = vi.spyOn(page.servicio, 'irAMes');

    const documento: DocumentoClima = {
      id: 'doc-1',
      codigo: 'RED-2026-001',
      titulo: 'Reporte de noviembre',
      fecha: '2026-11-15',
      tipo: 'clima_social_general',
      tipoNombre: 'Clima social general',
      anexoNumero: 4,
      estado: 'Cargado',
      estadoUi: 'Cargado',
      resumen: null,
      archivo: null,
      tieneArchivo: false,
      validado: null,
      responsableNombre: null,
      casoCode: null,
      casoTitulo: null,
    };

    page.alCrearReporte(documento);

    expect(page.avisoCreacion()).toContain('RED-2026-001');
    expect(irAMes).toHaveBeenCalledWith({ anio: 2026, mes: 11 });
    expect(recargar).toHaveBeenCalled();
  });

  it('cerrarCrear oculta el modal y limpia ?crear de la URL', async () => {
    const { fixture, http, navigate } = montar({ crear: '1' });
    await responderCargas(http, fixture);

    const page = fixture.componentInstance;
    page.cerrarCrear();

    expect(page.modalCrearAbierto()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: {}, replaceUrl: true }),
    );
  });
});
