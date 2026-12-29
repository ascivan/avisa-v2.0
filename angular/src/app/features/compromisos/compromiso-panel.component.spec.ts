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

function montar(flagsActivos: readonly string[] = [], roles: readonly string[] = []) {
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
  fixture.componentRef.setInput('compromiso', COMPROMISO);
  fixture.detectChanges();
  return fixture;
}

async function flushPendientes(http: HttpTestingController): Promise<void> {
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
        req.flush({ commitment: COMPROMISO });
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
});
