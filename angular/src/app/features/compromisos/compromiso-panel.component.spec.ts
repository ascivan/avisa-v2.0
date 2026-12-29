import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { HitosPanelComponent } from '../seguimiento/hitos-panel.component';
import { CompromisoPanelComponent } from './compromiso-panel.component';

const COMPROMISO = {
  id: 'comp-1',
  codigo: 'MD-2026-0001',
  accion: 'Acción de prueba',
  titulo: 'Título de prueba',
  tipo: 'Actividad',
  clase: 'compromiso',
  estado: 'Vigente_Pendiente',
  estadoSeguimiento: 'sin_informacion',
  version: 1,
  hitos: [],
  descripcionInicial: 'Inicial',
  descripcionActual: 'Actual',
  unidad: 'DCI',
  priorizado: false,
  asumidoMinistro: false,
  terminal: false,
  vencido: false,
};

function montar(
  flagsActivos: readonly string[] = [],
  roles: readonly string[] = [],
  compromiso: Record<string, unknown> = COMPROMISO,
) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: SesionStore, useValue: { roles: signal(roles) } },
      {
        provide: FeatureFlagsService,
        useValue: {
          activo: (codigo: string) => flagsActivos.includes(codigo),
          cargar: () => Promise.resolve(),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(CompromisoPanelComponent);
  fixture.componentRef.setInput('compromiso', compromiso);
  fixture.detectChanges();
  return fixture;
}

async function flushPendientes(
  http: HttpTestingController,
  compromiso: Record<string, unknown> = COMPROMISO,
  detalleExtra: Record<string, unknown> = {},
): Promise<void> {
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const peticiones = http.match(() => true);
    if (peticiones.length === 0) continue;
    for (const req of peticiones) {
      const url = req.request.url;
      if (url.includes('/v1/commitments/comp-1/historial')) {
        req.flush({ eventos: [], linea: [] });
      } else if (url.includes('/v1/commitments/comp-1/reportes')) {
        req.flush({ reportes: [] });
      } else if (url.includes('/v1/commitments/comp-1/hitos')) {
        req.flush({ items: [] });
      } else if (url.includes('/v1/commitments/comp-1')) {
        req.flush({ commitment: compromiso, ...detalleExtra });
      } else if (url.includes('/v1/catalogs')) {
        req.flush({});
      } else if (url.includes('/v1/feature-flags')) {
        req.flush({ flags: [] });
      } else {
        req.flush({});
      }
    }
  }
}

describe('CompromisoPanelComponent: detalle deduplicado', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no muestra los formularios legacy ni extensiones duplicadas y sí la Ficha completa', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).not.toContain('Modificar compromiso');
    expect(texto).not.toContain('Guardar cambios');
    expect(texto).not.toContain('Guardar extensiones');
    expect(texto).not.toContain('Más datos');
    expect(texto).toContain('Ficha completa');
    expect(host.querySelector('#comp-estado')).toBeNull();
    expect(host.querySelector('app-actualizacion-form')).not.toBeNull();
  });

  it('gestiona los hitos en una sola superficie (app-hitos-panel) y conserva progreso/vencidos', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-hitos-panel').length).toBe(1);
    expect(host.querySelector('.hito-select')).toBeNull();
    expect(host.textContent).toContain('Progreso');
    expect(host.textContent).toContain('vencidos');
  });

  it('pasa editable a app-hitos-panel según el permiso de escritura', async () => {
    const lectura = montar();
    const httpLectura = TestBed.inject(HttpTestingController);
    await flushPendientes(httpLectura);
    lectura.detectChanges();
    const panelLectura = lectura.debugElement
      .query(By.directive(HitosPanelComponent))
      .componentInstance as HitosPanelComponent;
    expect(panelLectura.editable()).toBe(false);

    TestBed.resetTestingModule();
    const escritura = montar([], ['administrador']);
    const httpEscritura = TestBed.inject(HttpTestingController);
    await flushPendientes(httpEscritura);
    escritura.detectChanges();
    const panelEscritura = escritura.debugElement
      .query(By.directive(HitosPanelComponent))
      .componentInstance as HitosPanelComponent;
    expect(panelEscritura.editable()).toBe(true);
  });

  it('muestra el asistente IA una sola vez y cerrado cuando ia_chat está activo', async () => {
    const fixture = montar(['compromisos.ia']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-ia-chat').length).toBe(1);
    const ia = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Asistente IA'),
    );
    expect(ia).toBeDefined();
    expect(ia?.hasAttribute('open')).toBe(false);
  });

  it('muestra la zona de IA con documento antes de Detalle cuando ia_chat está activo', async () => {
    const fixture = montar(['compromisos.ia']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      documentoOrigen: {
        id: 'doc-1',
        codigo: 'DOC-1',
        titulo: 'Acta de prueba',
        fecha: '2026-12-01',
      },
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const zona = host.querySelector('app-ia-documento');
    const detalle = host.querySelector('#detalle-compromiso');
    expect(zona).not.toBeNull();
    expect(detalle).not.toBeNull();
    expect(
      zona!.compareDocumentPosition(detalle!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(zona!.textContent).toContain('Acta de prueba');
  });

  it('muestra las opciones de la zona de IA cuando no hay documento ligado', async () => {
    const fixture = montar(['compromisos.ia']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const zona = host.querySelector('app-ia-documento');
    expect(zona).not.toBeNull();
    expect(zona!.textContent).toContain('Buscar documento');
    expect(zona!.textContent).toContain('Pegar texto');
  });
});

describe('CompromisoPanelComponent: cabecera, título y clima social', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra la cabecera de 4 filas y renombra Resumen a Detalle', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Detalle');
    expect(texto).not.toContain('Resumen');
    expect(texto).toContain('Priorizado');
    expect(texto).toContain('Última actualización');
    expect(texto).toContain('Cadencia');
    expect(texto).toContain('Región');
    expect(texto).toContain('Área responsable');
    expect(texto).toContain('Tipo de compromiso / acción');
    expect(texto).toContain('Punto focal');
    expect(texto).toContain('Carácter');
    expect(texto).toContain('Clasificación del alcance');
    expect(host.querySelector('app-historial-puntos')).not.toBeNull();
  });

  it('permite editar el título y guarda con PATCH /v1/commitments/{id}', async () => {
    const fixture = montar([], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = host.querySelector<HTMLButtonElement>('button[aria-label="Editar título"]');
    expect(boton).not.toBeNull();
    boton!.click();
    fixture.detectChanges();

    const input = host.querySelector<HTMLInputElement>('#panel-compromiso-titulo-input');
    expect(input).not.toBeNull();
    input!.value = 'Nuevo título';
    input!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const guardar = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Guardar'),
    );
    expect(guardar).toBeDefined();
    guardar!.click();

    const req = http.expectOne(
      (r) => r.url.includes('/v1/commitments/comp-1') && r.method === 'PATCH',
    );
    expect(req.request.body).toEqual({ titulo: 'Nuevo título' });
    req.flush({});
    await flushPendientes(http);
    fixture.detectChanges();
  });

  it('oculta la cadencia en no vigentes y muestra Vencido en vigentes vencidos', async () => {
    const noVigente = montar([], [], { ...COMPROMISO, estadoSeguimiento: 'cumplido' });
    const httpNoVigente = TestBed.inject(HttpTestingController);
    await flushPendientes(httpNoVigente, { ...COMPROMISO, estadoSeguimiento: 'cumplido' });
    noVigente.detectChanges();
    expect(noVigente.nativeElement.textContent).not.toContain('Cada 1 mes');

    TestBed.resetTestingModule();
    const vigente = montar([], [], {
      ...COMPROMISO,
      estadoSeguimiento: 'en_proceso',
      diasSinActualizacion: 40,
      cadenciaMeses: 1,
    });
    const httpVigente = TestBed.inject(HttpTestingController);
    await flushPendientes(httpVigente, {
      ...COMPROMISO,
      estadoSeguimiento: 'en_proceso',
      diasSinActualizacion: 40,
      cadenciaMeses: 1,
    });
    vigente.detectChanges();
    const texto = vigente.nativeElement.textContent as string;
    expect(texto).toContain('Cada 1 mes');
    expect(texto).toContain('Vencido');
  });

  it('retira Percepción de actores y muestra el bloque Actores vinculados', async () => {
    const fixture = montar(['vinculo_actores', 'percepcion_actores'], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      actores: [
        {
          id: 'v-1',
          actorId: 'u-1',
          actorNombre: 'Comunidad Local',
          tipo: 'Actor social',
          posicion: 'neutral',
          esPuntoFocal: true,
        },
      ],
      puntoFocalActores: [
        {
          id: 'v-1',
          actorId: 'u-1',
          actorNombre: 'Comunidad Local',
          tipo: 'Actor social',
          posicion: 'neutral',
          esPuntoFocal: true,
        },
      ],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).not.toContain('Percepción de actores');
    expect(host.querySelector('app-percepcion-actores')).toBeNull();
    expect(host.querySelector('app-vinculo-actores')).not.toBeNull();
    expect(texto).toContain('Actores vinculados');
    expect(texto).toContain('Comunidad Local');
  });

  it('muestra Clima social con tabla filtrable y creación deshabilitada', async () => {
    const fixture = montar(['tendencia_clima']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      actualizaciones: [
        {
          id: 'corte-1',
          version: 1,
          estadoSeguimiento: 'en_proceso',
          climaSocial: 'tension_latente',
          climaSocialNota: 'Nota de prueba',
          creadoEn: '2026-01-10T10:00:00Z',
        },
      ],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Clima social');
    expect(texto).toContain('Nota de prueba');
    expect(texto).toContain('Tensión latente');
    const crear = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Crear clima social'),
    );
    expect(crear).toBeDefined();
    expect(crear?.disabled).toBe(true);
    expect(host.querySelector('app-historial-puntos')).not.toBeNull();
  });
});
