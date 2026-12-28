import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CompromisosPage } from './compromisos.page';

function montar(params: Record<string, string> = {}) {
  const paramMap = convertToParamMap(params);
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
      { provide: Router, useValue: { navigate: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(CompromisosPage);
  fixture.detectChanges();
  return fixture;
}

/** Responde todas las peticiones iniciales y devuelve sus URLs. */
function responderPendientes(http: HttpTestingController): string[] {
  const urls: string[] = [];
  for (const req of http.match(() => true)) {
    urls.push(req.request.urlWithParams);
    const url = req.request.url;
    if (url.includes('/v1/commitments/estadisticas')) {
      req.flush({});
    } else if (url.includes('/v1/commitments')) {
      req.flush({ items: [], total: 0 });
    } else if (url.includes('/v1/mesas')) {
      req.flush({ items: [], total: 0 });
    } else if (url.includes('/v1/catalogs')) {
      req.flush({});
    } else if (url.includes('/v1/feature-flags')) {
      req.flush({ flags: [] });
    } else {
      req.flush({});
    }
  }
  return urls;
}

describe('CompromisosPage: sin switch Casos | Espacios de Diálogo', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no muestra el switch en la barra de vistas', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);

    const host = fixture.nativeElement as HTMLElement;
    expect(
      host.querySelector('[aria-label="Alternar entre casos y espacios de diálogo"]'),
    ).toBeNull();

    const toolbar = host.querySelector('.view-toolbar');
    expect(toolbar?.textContent).not.toContain('Casos');
    expect(toolbar?.textContent).not.toContain('Espacios de Diálogo');
  });

  it('no envía espacio, soloMesas ni soloCasos a la API', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    const urls = responderPendientes(http);

    const peticionesCompromisos = urls.filter((url) => url.includes('/v1/commitments'));
    expect(peticionesCompromisos.length).toBeGreaterThan(0);
    for (const url of peticionesCompromisos) {
      expect(url).not.toContain('soloMesas');
      expect(url).not.toContain('soloCasos');
      expect(url).not.toContain('espacio=');
    }

    const componente = fixture.componentInstance;
    expect(componente.filtrosExportacion()).not.toHaveProperty('soloMesas');
    expect(componente.filtrosExportacion()).not.toHaveProperty('soloCasos');
    expect(componente.filtrosCompartir()).not.toHaveProperty('soloMesas');
    expect(componente.filtrosCompartir()).not.toHaveProperty('soloCasos');
    expect('espacio' in componente.filtros()).toBe(false);
  });

  it('ignora un ?espacio=espacios heredado sin romper la vista', () => {
    const fixture = montar({ espacio: 'espacios' });
    const http = TestBed.inject(HttpTestingController);
    const urls = responderPendientes(http);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h1')?.textContent).toContain('Compromisos');
    expect(
      host.querySelector('[aria-label="Alternar entre casos y espacios de diálogo"]'),
    ).toBeNull();

    const peticionesCompromisos = urls.filter((url) => url.includes('/v1/commitments'));
    expect(peticionesCompromisos.length).toBeGreaterThan(0);
    for (const url of peticionesCompromisos) {
      expect(url).not.toContain('soloMesas');
      expect(url).not.toContain('soloCasos');
      expect(url).not.toContain('espacio=');
    }
  });
});
