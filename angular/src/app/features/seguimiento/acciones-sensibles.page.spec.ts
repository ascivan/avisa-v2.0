import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { AccionesSensiblesPage } from './acciones-sensibles.page';

const ITEMS = [
  {
    id: 'as-1',
    codigo: 'AS-2026-0001',
    accion: 'Acción sensible uno',
    titulo: 'Acción sensible uno',
    clase: 'accion_sensible',
    estadoSeguimiento: 'en_proceso',
    unidad: 'DCI',
    climaSocial: 'alineado',
    madurezProbatoria: 'verbal',
    respaldoDirectivo: 'ninguno',
    bloqueoCronico: false,
    cumplidoEnPapel: false,
    riesgoPolitico: null,
    riesgoRecurrencia: null,
    expectativaConfianza: null,
    percepcionActores: null,
    legitimidad: 'media',
    calidadRespuesta: 'media',
    alertaActualizacion: false,
    cadenciaDias: 21,
    diasSinActualizacion: 2,
    fechaUltimaActualizacion: '2026-12-01',
    hitos: [],
  },
  {
    id: 'as-2',
    codigo: 'AS-2026-0002',
    accion: 'Acción sensible dos',
    titulo: 'Acción sensible dos',
    clase: 'accion_sensible',
    estadoSeguimiento: 'sin_informacion',
    unidad: 'DCI',
    climaSocial: 'sin_dato',
    madurezProbatoria: 'verbal',
    respaldoDirectivo: 'ninguno',
    bloqueoCronico: false,
    cumplidoEnPapel: false,
    riesgoPolitico: null,
    riesgoRecurrencia: null,
    expectativaConfianza: null,
    percepcionActores: null,
    legitimidad: 'media',
    calidadRespuesta: 'media',
    alertaActualizacion: false,
    cadenciaDias: 21,
    diasSinActualizacion: 2,
    fechaUltimaActualizacion: '2026-12-01',
    hitos: [],
  },
];

const FLAGS_APAGADOS = [
  'flujo_interno',
  'percepcion_actores',
  'vinculo_actores',
  'tendencia_clima',
  'rendicion_cuentas',
  'sensemaking',
  'devolucion_actores',
  'sesiones_mediacion',
  'escalamientos',
  'ia_chat',
  'alertas_21_dias',
  'enlaces_externos',
  'formulario_minimo',
  'descripcion_inicial_ia',
].map((codigo) => ({ codigo, activo: false }));

async function montar(flags = FLAGS_APAGADOS) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: SesionStore, useValue: { roles: signal(['administrador']) } },
    ],
  });
  const fixture = TestBed.createComponent(AccionesSensiblesPage);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);

  http.expectOne('/api/v1/feature-flags').flush({ flags });
  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();

  http.expectOne('/api/v1/catalogs').flush({ unidades: [] });
  http
    .expectOne((req) => {
      const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
      return (
        req.url.startsWith('/api/v1/commitments') &&
        params.get('clase') === 'accion_sensible'
      );
    })
    .flush({ items: ITEMS, total: ITEMS.length });

  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, http };
}

describe('AccionesSensiblesPage: fila expandible de hitos', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('expande los hitos debajo de la fila y mantiene una sola fila abierta', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const filas = host.querySelectorAll<HTMLTableRowElement>('tr.fila-accion');
    expect(filas.length).toBe(2);

    const botonExpandir = filas[0].querySelector<HTMLButtonElement>('.expandir-boton');
    expect(botonExpandir?.getAttribute('aria-expanded')).toBe('false');

    filas[0].click();
    fixture.detectChanges();

    expect(botonExpandir?.getAttribute('aria-expanded')).toBe('true');
    const filaHitos = host.querySelector<HTMLTableRowElement>('tr.fila-hitos');
    expect(filaHitos).not.toBeNull();
    expect(filaHitos?.id).toBe('hitos-fila-as-1');

    http
      .expectOne('/api/v1/commitments/as-1/hitos')
      .flush({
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

    expect(filaHitos?.querySelector<HTMLInputElement>('.hito-campos .form-input')?.value).toBe(
      'Hito de prueba',
    );
    expect(filaHitos?.textContent).toContain('Pendiente');

    // Al expandir otra fila, la primera se contrae.
    const filasActualizadas = host.querySelectorAll<HTMLTableRowElement>('tr.fila-accion');
    filasActualizadas[1].click();
    fixture.detectChanges();

    expect(host.querySelectorAll('tr.fila-hitos').length).toBe(1);
    expect(host.querySelector('tr.fila-hitos')?.id).toBe('hitos-fila-as-2');
    http
      .expectOne('/api/v1/commitments/as-2/hitos')
      .flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('abre el detalle desde el código sin alternar la expansión', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    const fila = host.querySelector<HTMLTableRowElement>('tr.fila-accion');
    const enlaceCodigo = fila?.querySelector<HTMLButtonElement>('.table-link');
    enlaceCodigo?.click();
    fixture.detectChanges();

    expect(host.querySelector('tr.fila-hitos')).toBeNull();
    expect(host.querySelector('.drawer')).not.toBeNull();

    const reqDetalle = http.expectOne((req) => {
      const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
      return req.url.startsWith('/api/v1/commitments/as-1') && params.has('incluir');
    });
    reqDetalle.flush({
      compromiso: ITEMS[0],
      actualizaciones: [],
      conflictos: [],
      propuestas: [],
      vinculos: [],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/as-1/hitos').flush({ items: [] });
    http.expectOne('/api/v1/commitments/as-1/vinculos').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http
      .match((req) => req.url.startsWith('/api/v1/adjuntos'))
      .forEach((req) => req.flush({ items: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const drawer = host.querySelector<HTMLElement>('.drawer');
    expect(drawer).not.toBeNull();
    const detalle = host.querySelector<HTMLElement>('[aria-labelledby="detalle-accion"]');
    expect(detalle?.textContent).toContain('Estado de seguimiento');
    expect(detalle?.textContent).toContain('Fuente');
    expect(detalle?.textContent).toContain('Clima social');
    const cabecera = host.querySelector<HTMLElement>('.panel-cabecera-datos');
    expect(cabecera?.textContent).toContain('Priorizado');
    expect(cabecera?.textContent).toContain('Última actualización');
    expect(cabecera?.textContent).toContain('Cadencia');
    expect(cabecera?.textContent).toContain('Región');
    expect(cabecera?.textContent).toContain('Área / Dirección / Institución responsable');
    expect(cabecera?.textContent).toContain('Tipo de compromiso / acción');
    expect(cabecera?.textContent).toContain('Madurez probatoria');
    const descripciones = host.querySelector('app-historial-puntos');
    expect(descripciones?.textContent).toContain('Descripción actual');
    expect(descripciones?.textContent).not.toContain('Descripción inicial');
    expect(drawer?.textContent).toContain('Historial de Clima Social');
    expect(drawer?.textContent).toContain('Vínculos');
    expect(drawer?.querySelector('#historial-accion')).toBeNull();
    expect(
      Array.from(drawer?.querySelectorAll('summary') ?? []).map((s) => s.textContent?.trim()),
    ).not.toContain('Historial');
    expect(drawer?.textContent).toContain('Contexto');
    const contexto = drawer?.querySelector('[aria-labelledby="contexto-accion"]');
    expect(contexto?.querySelector('app-clima-reportes-historial')).not.toBeNull();
    expect(drawer?.textContent).toContain('Adjuntos');
    expect(drawer?.querySelector('app-actualizacion-form')).toBeNull();
    expect(drawer?.querySelector('app-hitos-panel')).not.toBeNull();
    expect(drawer?.querySelector('app-ia-chat')).toBeNull();
    expect(drawer?.querySelector('app-devolucion-actores')).toBeNull();
    expect(drawer?.querySelector('app-mensaje-retorno')).toBeNull();
    expect(drawer?.querySelector('app-tendencia-clima')).toBeNull();
    const seccionesEliminadas = ['Asistente IA', 'Devolución a actores', 'Mensaje de retorno', 'Tendencia de clima social'];
    for (const titulo of seccionesEliminadas) {
      const seccion = Array.from(drawer?.querySelectorAll('details') ?? []).find(
        (detalle) => detalle.querySelector('summary')?.textContent?.trim() === titulo,
      );
      expect(seccion).toBeUndefined();
    }
  });

  it('no muestra el asistente IA aunque ia_chat esté activo', async () => {
    const flags = FLAGS_APAGADOS.map((flag) =>
      flag.codigo === 'ia_chat' ? { ...flag, activo: true } : flag,
    );
    const { fixture, http } = await montar(flags);
    const host = fixture.nativeElement as HTMLElement;

    const fila = host.querySelector<HTMLTableRowElement>('tr.fila-accion');
    fila?.querySelector<HTMLButtonElement>('.table-link')?.click();
    fixture.detectChanges();

    http
      .expectOne((req) => {
        const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
        return req.url.startsWith('/api/v1/commitments/as-1') && params.has('incluir');
      })
      .flush({
        compromiso: ITEMS[0],
        actualizaciones: [],
        conflictos: [],
        propuestas: [],
        vinculos: [],
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/as-1/hitos').flush({ items: [] });
    http.expectOne('/api/v1/commitments/as-1/vinculos').flush({ items: [] });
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
    const flags = FLAGS_APAGADOS.map((flag) =>
      flag.codigo === 'vinculo_actores' ? { ...flag, activo: true } : flag,
    );
    const { fixture, http } = await montar(flags);
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('tr.fila-accion .table-link')?.click();
    fixture.detectChanges();

    http
      .expectOne((req) => {
        const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
        return req.url.startsWith('/api/v1/commitments/as-1') && params.has('incluir');
      })
      .flush({
        compromiso: ITEMS[0],
        actualizaciones: [],
        conflictos: [],
        propuestas: [],
        vinculos: [],
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/as-1/hitos').flush({ items: [] });
    http.expectOne('/api/v1/commitments/as-1/vinculos').flush({ items: [] });
    http.expectOne('/api/v1/commitments/as-1/actores').flush({ items: [] });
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
    expect(drawer?.querySelector('#actores-accion')).toBeNull();
    const espacio = drawer?.querySelector('#espacio-dialogo-accion')?.closest('details');
    expect(espacio).not.toBeNull();
    expect(espacio?.querySelector('app-vinculo-actores')).not.toBeNull();
    const summaries = Array.from(drawer?.querySelectorAll('summary') ?? []).map((s) =>
      s.textContent?.trim(),
    );
    expect(summaries).not.toContain('Actores vinculados');
  });

  it('muestra solo lectura por defecto y el botón Editar activa el formulario', async () => {
    const { fixture, http } = await montar();
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('tr.fila-accion .table-link')?.click();
    fixture.detectChanges();

    http
      .expectOne((req) => {
        const params = new URL(req.urlWithParams, 'http://localhost').searchParams;
        return req.url.startsWith('/api/v1/commitments/as-1') && params.has('incluir');
      })
      .flush({
        compromiso: ITEMS[0],
        actualizaciones: [],
        conflictos: [],
        propuestas: [],
        vinculos: [],
      });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    http.expectOne('/api/v1/commitments/as-1/hitos').flush({ items: [] });
    http.expectOne('/api/v1/commitments/as-1/vinculos').flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http
      .match((req) => req.url.startsWith('/api/v1/adjuntos'))
      .forEach((req) => req.flush({ items: [] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const drawer = host.querySelector<HTMLElement>('.drawer');
    expect(drawer?.querySelector('app-actualizacion-form')).toBeNull();
    expect(drawer?.textContent).not.toContain('Datos básicos');

    const editar = Array.from(drawer?.querySelectorAll('button') ?? []).find(
      (boton) => boton.textContent?.trim() === 'Editar',
    );
    expect(editar).toBeDefined();
    editar?.click();
    fixture.detectChanges();

    expect(drawer?.querySelector('app-actualizacion-form')).not.toBeNull();
    expect(drawer?.textContent).toContain('Datos básicos');
    expect(drawer?.textContent).toContain('Fuente');

    const cancelar = Array.from(drawer?.querySelectorAll('button') ?? []).find((boton) =>
      boton.textContent?.includes('Cancelar edición'),
    );
    expect(cancelar).toBeDefined();
    cancelar?.click();
    fixture.detectChanges();
    expect(drawer?.querySelector('app-actualizacion-form')).toBeNull();
  });
});
