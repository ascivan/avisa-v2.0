import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { MultisectorialesPage } from './multisectoriales.page';

const ITEM = {
  id: 'ms-1',
  codigo: 'MS-2026-0001',
  accion: 'Compromiso multisectorial de prueba',
  titulo: 'Compromiso multisectorial de prueba',
  clase: 'multisectorial',
  estadoSeguimiento: 'en_proceso',
  climaSocial: 'alineado',
  madurezProbatoria: 'verbal',
  cadenciaMeses: 3,
  unidad: 'DCI',
  mesaOrigenId: 'mesa-1',
  mesaCodigo: 'MESA-01',
  mesaTitulo: 'Mesa de prueba',
  descripcionInicial: 'Descripción inicial de referencia',
  descripcionActual: 'Descripción actual de referencia',
  fuenteActualizacion: 'Acta de reunión',
  fechaUltimaActualizacion: '2026-12-01',
  version: 2,
  hitos: [],
};

const FLAGS = [
  { codigo: 'flujo_interno', activo: true },
  { codigo: 'percepcion_actores', activo: false },
  { codigo: 'vinculo_actores', activo: false },
  { codigo: 'tendencia_clima', activo: false },
  { codigo: 'rendicion_cuentas', activo: false },
  { codigo: 'sensemaking', activo: false },
  { codigo: 'devolucion_actores', activo: false },
  { codigo: 'sesiones_mediacion', activo: false },
  { codigo: 'escalamientos', activo: false },
  { codigo: 'ia_chat', activo: false },
  { codigo: 'alertas_21_dias', activo: false },
  { codigo: 'enlaces_externos', activo: false },
  { codigo: 'formulario_minimo', activo: false },
  { codigo: 'descripcion_inicial_ia', activo: false },
];

async function montar(flags = FLAGS) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: SesionStore, useValue: { roles: signal(['administrador']) } },
    ],
  });
  const fixture = TestBed.createComponent(MultisectorialesPage);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);

  http.expectOne('/api/v1/feature-flags').flush({ flags });
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();

  http
    .expectOne((req) => req.url.startsWith('/api/v1/mesas'))
    .flush({ items: [{ id: 'mesa-1', codigo: 'MESA-01', titulo: 'Mesa de prueba' }] });
  http
    .expectOne((req) => {
      const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
      return (
        req.url.startsWith('/api/v1/commitments') &&
        params.get('clase') === 'multisectorial'
      );
    })
    .flush({ items: [ITEM], total: 1 });

  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, http };
}

describe('MultisectorialesPage: modal alineado y sin duplicados', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra resumen sin campos duplicados, información previa plegable y una sola extensión', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const item = host.querySelector<HTMLButtonElement>('.mesa-item');
    expect(item).not.toBeNull();
    item?.click();
    fixture.detectChanges();

    const reqDetalle = http.expectOne((req) => {
      const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
      return req.url.startsWith('/api/v1/commitments/ms-1') && params.has('incluir');
    });
    reqDetalle.flush({
      compromiso: ITEM,
      actualizaciones: [],
      conflictos: [],
      propuestas: [],
      vinculos: [],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/ms-1/vinculos').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http
      .match((req) => req.url.startsWith('/api/v1/adjuntos'))
      .forEach((req) => req.flush({ items: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const drawer = host.querySelector<HTMLElement>('.drawer');
    expect(drawer).not.toBeNull();
    const cabecera = host.querySelector<HTMLElement>('.panel-cabecera-datos');
    expect(cabecera?.textContent).toContain('Priorizado');
    expect(cabecera?.textContent).toContain('Última actualización');
    expect(cabecera?.textContent).toContain('Cadencia');
    expect(cabecera?.textContent).toContain('Región');
    expect(cabecera?.textContent).toContain('Área / Dirección / Institución responsable');
    expect(cabecera?.textContent).toContain('Tipo de compromiso / acción');
    expect(cabecera?.textContent).toContain('Mesa de origen');
    expect(cabecera?.textContent).toContain('Caso vinculado');
    const descripciones = host.querySelector('app-historial-puntos');
    expect(descripciones?.textContent).toContain('Descripción inicial');
    expect(descripciones?.textContent).toContain('Descripción actual');
    const detalle = host.querySelector<HTMLElement>('[aria-labelledby="detalle-multi"]');
    expect(detalle?.textContent).toContain('Estado de seguimiento');
    expect(detalle?.textContent).toContain('Fuente');
    expect(detalle?.textContent).toContain('Clima social');
    expect(drawer?.textContent).toContain('Historial de Clima Social');
    expect(drawer?.textContent).toContain('Vínculos');
    expect(drawer?.querySelector('#historial-multi')).toBeNull();
    expect(
      Array.from(drawer?.querySelectorAll('summary') ?? []).map((s) => s.textContent?.trim()),
    ).not.toContain('Historial');
    expect(drawer?.textContent).toContain('Propuestas y conflictos');
    expect(drawer?.textContent).toContain('Contexto');
    expect(drawer?.textContent).toContain('Espacio de diálogo');
    expect(drawer?.textContent).toContain('Adjuntos');
    const contexto = drawer?.querySelector('[aria-labelledby="contexto-multi"]');
    expect(contexto?.querySelector('app-clima-reportes-historial')).not.toBeNull();
    expect(drawer?.querySelector('app-ia-chat')).toBeNull();
    expect(drawer?.querySelector('app-devolucion-actores')).toBeNull();
    expect(drawer?.querySelector('app-mensaje-retorno')).toBeNull();
    expect(drawer?.querySelector('app-tendencia-clima')).toBeNull();
    const seccionesEliminadas = ['Asistente IA', 'Devolución a actores', 'Mensaje de retorno', 'Tendencia de clima social', 'Cortes'];
    for (const titulo of seccionesEliminadas) {
      const seccion = Array.from(drawer?.querySelectorAll('details') ?? []).find(
        (detalle) => detalle.querySelector('summary')?.textContent?.trim() === titulo,
      );
      expect(seccion).toBeUndefined();
    }

    // Por defecto el modal es solo lectura: el formulario no se muestra.
    expect(drawer?.querySelector('app-actualizacion-form')).toBeNull();
    expect(drawer?.textContent).not.toContain('Información previa (referencia)');

    const editar = Array.from(drawer?.querySelectorAll('button') ?? []).find(
      (boton) => boton.textContent?.trim() === 'Editar',
    );
    expect(editar).toBeDefined();
    editar?.click();
    fixture.detectChanges();

    expect(drawer?.querySelector('app-actualizacion-form')).not.toBeNull();
    expect(drawer?.textContent).toContain('Información previa (referencia)');
    const infoPrevia = Array.from(drawer?.querySelectorAll('details') ?? []).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Información previa'),
    );
    expect(infoPrevia?.hasAttribute('open')).toBe(false);

    const extensiones = Array.from(drawer?.querySelectorAll('summary') ?? []).filter((summary) =>
      summary.textContent?.includes('Extensiones internas OAIPCS'),
    );
    expect(extensiones.length).toBe(1);
  });

  it('rechaza una propuesta con motivo inline sin usar window.prompt', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('no debe usarse');
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('.mesa-item')?.click();
    fixture.detectChanges();

    http
      .expectOne((req) => {
        const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
        return req.url.startsWith('/api/v1/commitments/ms-1') && params.has('incluir');
      })
      .flush({
        compromiso: ITEM,
        actualizaciones: [],
        conflictos: [],
        propuestas: [
          {
            id: 'prop-1',
            area: 'DCI',
            estado: 'pendiente',
            diff: { resumen: '1 campo', campos: [], cambios: [] },
          },
        ],
        vinculos: [],
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/ms-1/vinculos').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http
      .match((req) => req.url.startsWith('/api/v1/adjuntos'))
      .forEach((req) => req.flush({ items: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const botonRechazar = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.trim() === 'Rechazar',
    );
    expect(botonRechazar).toBeDefined();
    botonRechazar?.click();
    fixture.detectChanges();

    expect(prompt).not.toHaveBeenCalled();
    const motivo = host.querySelector<HTMLInputElement>('#motivo-rechazo-prop-1');
    expect(motivo).not.toBeNull();
    motivo!.value = 'No corresponde al alcance';
    motivo!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const confirmar = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      (boton) => boton.textContent?.includes('Confirmar rechazo'),
    );
    confirmar?.click();
    fixture.detectChanges();

    const rechazo = http.expectOne(
      '/api/v1/commitments/ms-1/propuestas/prop-1/rechazar',
    );
    expect(rechazo.request.method).toBe('POST');
    expect(rechazo.request.body).toEqual({ motivo: 'No corresponde al alcance' });
    rechazo.flush({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    for (const req of http.match(() => true)) {
      if (req.request.url.includes('/api/v1/commitments/ms-1')) {
        req.flush({
          compromiso: ITEM,
          actualizaciones: [],
          conflictos: [],
          propuestas: [],
          vinculos: [],
        });
      } else if (req.request.url.includes('/api/v1/commitments')) {
        req.flush({ items: [ITEM], total: 1 });
      } else {
        req.flush({});
      }
    }
    prompt.mockRestore();
  });

  it('no muestra el asistente IA aunque ia_chat esté activo', async () => {
    const flags = FLAGS.map((flag) =>
      flag.codigo === 'ia_chat' ? { ...flag, activo: true } : flag,
    );
    const { fixture, http } = await montar(flags);
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('.mesa-item')?.click();
    fixture.detectChanges();

    http
      .expectOne((req) => {
        const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
        return req.url.startsWith('/api/v1/commitments/ms-1') && params.has('incluir');
      })
      .flush({
        compromiso: ITEM,
        actualizaciones: [],
        conflictos: [],
        propuestas: [],
        vinculos: [],
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/ms-1/vinculos').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http
      .match((req) => req.url.startsWith('/api/v1/adjuntos'))
      .forEach((req) => req.flush({ items: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const drawer = host.querySelector<HTMLElement>('.drawer');
    expect(drawer?.querySelectorAll('app-ia-chat').length).toBe(0);
    const ia = Array.from(drawer?.querySelectorAll('details') ?? []).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Asistente IA'),
    );
    expect(ia).toBeUndefined();
  });

  it('muestra Actores vinculados cuando el flag está activo', async () => {
    const flags = FLAGS.map((flag) =>
      flag.codigo === 'vinculo_actores' ? { ...flag, activo: true } : flag,
    );
    const { fixture, http } = await montar(flags);
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('.mesa-item')?.click();
    fixture.detectChanges();

    http
      .expectOne((req) => {
        const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
        return req.url.startsWith('/api/v1/commitments/ms-1') && params.has('incluir');
      })
      .flush({
        compromiso: ITEM,
        actualizaciones: [],
        conflictos: [],
        propuestas: [],
        vinculos: [],
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/ms-1/vinculos').flush({ items: [] });
    http.expectOne('/api/v1/commitments/ms-1/actores').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http
      .match((req) => req.url.startsWith('/api/v1/adjuntos'))
      .forEach((req) => req.flush({ items: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const drawer = host.querySelector<HTMLElement>('.drawer');
    expect(drawer?.querySelector('app-vinculo-actores')).not.toBeNull();
    expect(drawer?.textContent).toContain('Actores vinculados');
    expect(drawer?.querySelector('#actores-multi')).toBeNull();
    const espacio = drawer?.querySelector('[aria-labelledby="espacio-dialogo-multi"]');
    expect(espacio?.querySelector('app-vinculo-actores')).not.toBeNull();
    const summaries = Array.from(drawer?.querySelectorAll('summary') ?? []).map((s) =>
      s.textContent?.trim(),
    );
    expect(summaries).not.toContain('Actores vinculados');
  });
});
