import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { Compromiso } from './compromiso.mapeo';
import { CompromisosPage } from './compromisos.page';

type OpcionesMontaje = {
  roles?: readonly string[];
  flags?: readonly string[];
};

function montar(params: Record<string, string> = {}, opciones: OpcionesMontaje = {}) {
  const paramMap = convertToParamMap(params);
  const roles = opciones.roles ?? ['administrador'];
  const flags = opciones.flags ?? ['enlaces_externos'];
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
      { provide: SesionStore, useValue: { roles: signal(roles) } },
      {
        provide: FeatureFlagsService,
        useValue: {
          activo: (codigo: string) => flags.includes(codigo),
          cargar: () => Promise.resolve(),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(CompromisosPage);
  fixture.detectChanges();
  return fixture;
}

/** Responde todas las peticiones iniciales y devuelve sus URLs. */
function responderPendientes(
  http: HttpTestingController,
  items: readonly unknown[] = [],
): string[] {
  const urls: string[] = [];
  for (const req of http.match(() => true)) {
    urls.push(req.request.urlWithParams);
    const url = req.request.url;
    if (url.includes('/v1/commitments/estadisticas')) {
      req.flush({});
    } else if (url.includes('/v1/commitments')) {
      req.flush({ items, total: items.length });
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

const ITEMS_ESTADO = [
  {
    id: '1',
    codigo: 'C-1',
    accion: 'Compromiso pendiente',
    estadoSeguimiento: 'en_proceso',
    alertaActualizacion: false,
    unidad: 'DCI',
  },
  {
    id: '2',
    codigo: 'C-2',
    accion: 'Compromiso vencido',
    estadoSeguimiento: 'incumplido',
    alertaActualizacion: true,
    unidad: 'DCI',
  },
  {
    id: '3',
    codigo: 'C-3',
    accion: 'Compromiso cumplido',
    estadoSeguimiento: 'cumplido',
    alertaActualizacion: false,
    unidad: 'DCI',
  },
  {
    id: '4',
    codigo: 'C-4',
    accion: 'Compromiso desestimado',
    estadoSeguimiento: 'desestimado',
    alertaActualizacion: false,
    unidad: 'DCI',
  },
  {
    id: '5',
    codigo: 'C-5',
    accion: 'Compromiso sin información',
    estadoSeguimiento: 'sin_informacion',
    alertaActualizacion: false,
    unidad: 'DCI',
  },
];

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

describe('CompromisosPage: barra de filtros y búsqueda avanzada', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('deja una sola fila con búsqueda, Región, Estado, Área responsable y Búsqueda avanzada', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const barra = host.querySelector('.filter-bar') as HTMLElement;
    expect(barra).not.toBeNull();

    const input = barra.querySelector('.search-field input') as HTMLInputElement;
    expect(input.getAttribute('placeholder')).toBe('Buscar compromiso');
    expect(input.getAttribute('aria-label')).toBe('Buscar compromiso');

    const selects = Array.from(barra.children).filter((hijo) =>
      hijo.classList.contains('select-filter'),
    );
    expect(selects.length).toBe(3);
    expect(barra.textContent).toContain('Región');
    expect(barra.textContent).toContain('Estado');
    expect(barra.textContent).toContain('Área responsable');
    expect(barra.textContent).toContain('Búsqueda avanzada');

    expect(barra.querySelector('.busqueda-avanzada-panel')).toBeNull();
    expect(barra.textContent).not.toContain('Tipo de compromiso');
    expect(host.textContent).not.toContain('Nueva acción sensible');
    expect(host.textContent).not.toContain('Nuevo compromiso multisectorial');
  });

  it('abre la búsqueda avanzada con los filtros adicionales y cierra al elegir', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;
    expect(boton.getAttribute('aria-expanded')).toBe('false');

    boton.click();
    fixture.detectChanges();
    expect(boton.getAttribute('aria-expanded')).toBe('true');

    const panel = host.querySelector('.busqueda-avanzada-panel') as HTMLElement;
    expect(panel).not.toBeNull();
    for (const texto of [
      'Tipo de compromiso',
      'Origen',
      'Priorizado',
      'Estado de seguimiento',
      'Clima social',
      'Alerta de cadencia',
      'Respaldo directivo',
      'Legitimidad',
      'Riesgo político',
      'Bloqueo crónico',
      'Cumplido en papel',
      'Riesgo de recurrencia',
      'Expectativa / confianza',
      'Percepción de actores',
      'Cadencia',
      'Temática',
    ]) {
      expect(panel.textContent).toContain(texto);
    }

    const select = panel.querySelector(
      'select[aria-label="Filtrar por tipo de compromiso"]',
    ) as HTMLSelectElement;
    select.value = 'Actividad';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(host.querySelector('.busqueda-avanzada-panel')).toBeNull();
  });

  it('cierra la búsqueda avanzada con Escape y con clic fuera', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Búsqueda avanzada'),
    ) as HTMLButtonElement;

    boton.click();
    fixture.detectChanges();
    expect(host.querySelector('.busqueda-avanzada-panel')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(host.querySelector('.busqueda-avanzada-panel')).toBeNull();

    boton.click();
    fixture.detectChanges();
    expect(host.querySelector('.busqueda-avanzada-panel')).not.toBeNull();
    document.body.click();
    fixture.detectChanges();
    expect(host.querySelector('.busqueda-avanzada-panel')).toBeNull();
  });
});

describe('CompromisosPage: tabla, estado y actualizado', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('define las columnas finales y llama Estado a la columna de seguimiento', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http);

    const columnas = fixture.componentInstance.columnasListado;
    expect(columnas.map((columna) => columna.clave)).toEqual([
      'compromiso',
      'priorizado',
      'estadoSeguimiento',
      'actualizacion',
      'area',
      'compartir',
      'acciones',
    ]);
    expect(columnas.map((columna) => columna.titulo)).toEqual([
      'Compromiso',
      'Priorizado',
      'Estado',
      'Actualizado',
      'Área responsable',
      'Compartir',
      '',
    ]);
  });

  it('pinta badges de estado y la columna Actualizado según vigencia y alerta', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http, ITEMS_ESTADO);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const filas = Array.from(host.querySelectorAll('tbody tr')) as HTMLElement[];
    expect(filas.length).toBe(5);

    const pendiente = filas[0];
    expect(pendiente.querySelector('.seg-badge')?.textContent).toContain('Pendiente');
    expect(pendiente.querySelector('.seg-badge')?.classList.contains('seg-en-proceso')).toBe(true);
    expect(pendiente.querySelector('.actualizado-si')?.textContent).toContain('Sí');

    const vencido = filas[1];
    expect(vencido.querySelector('.seg-badge')?.textContent).toContain('!');
    expect(vencido.querySelector('.seg-badge')?.textContent).toContain('Vencido');
    expect(vencido.querySelector('.seg-badge')?.classList.contains('seg-incumplido')).toBe(true);
    expect(vencido.querySelector('.actualizado-no')?.textContent).toContain('No');

    const cumplido = filas[2];
    expect(cumplido.querySelector('.seg-badge')?.textContent).toContain('Cumplido');
    expect(cumplido.querySelector('.seg-badge')?.classList.contains('seg-cumplido')).toBe(true);
    expect(cumplido.querySelector('.actualizado-si')).toBeNull();
    expect(cumplido.querySelector('.actualizado-no')).toBeNull();

    const desestimado = filas[3];
    expect(desestimado.querySelector('.seg-badge')?.textContent).toContain('Desestimado');
    expect(desestimado.querySelector('.seg-badge')?.classList.contains('seg-desestimado')).toBe(
      true,
    );
    expect(desestimado.querySelector('.actualizado-si')).toBeNull();
    expect(desestimado.querySelector('.actualizado-no')).toBeNull();

    const sinInfo = filas[4];
    expect(sinInfo.querySelector('.seg-badge')).toBeNull();
    expect(sinInfo.querySelector('.actualizado-si')).toBeNull();
    expect(sinInfo.querySelector('.actualizado-no')).toBeNull();
  });

  it('muestra el título y debajo el código en una sola columna', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http, ITEMS_ESTADO);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const primera = host.querySelector('tbody tr') as HTMLElement;
    expect(primera.querySelector('.compromiso-titulo')?.textContent).toContain(
      'Compromiso pendiente',
    );
    expect(primera.querySelector('.compromiso-codigo')?.textContent).toContain('C-1');
  });
});

describe('CompromisosPage: menú hamburguesa por fila', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('ofrece Ver registro, Edición, Compartir y Borrado según permisos', () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http, ITEMS_ESTADO);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = host.querySelector('button.acciones-boton') as HTMLButtonElement;
    expect(boton).not.toBeNull();
    boton.click();
    fixture.detectChanges();

    const menu = host.querySelector('[role="menu"]') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.textContent).toContain('Ver registro');
    expect(menu.textContent).toContain('Edición');
    expect(menu.textContent).toContain('Compartir');
    expect(menu.textContent).toContain('Borrado');
  });

  it('limita las acciones cuando el rol no edita ni anula', () => {
    const fixture = montar({}, { roles: ['consulta_lectura'], flags: [] });
    const http = TestBed.inject(HttpTestingController);
    responderPendientes(http, ITEMS_ESTADO);
    fixture.detectChanges();

    const compromiso = {
      id: '1',
      codigo: 'C-1',
      accion: 'Compromiso pendiente',
      clasificacion: 1,
      estadoSeguimiento: 'en_proceso',
      alertaActualizacion: false,
    } as Compromiso;

    expect(fixture.componentInstance.accionesFila(compromiso).map((accion) => accion.id)).toEqual([
      'ver',
    ]);
    expect(fixture.componentInstance.puedeAnular(compromiso)).toBe(false);
  });
});
