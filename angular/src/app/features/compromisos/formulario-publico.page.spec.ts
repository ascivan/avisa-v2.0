import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { FormularioPublicoPage } from './formulario-publico.page';

const FLAGS_PUBLICOS = [
  { codigo: 'percepcion_actores', activo: false },
  { codigo: 'formulario_minimo', activo: false },
];

const MULTI = {
  formulario: {
    id: 'form-1',
    titulo: 'Formulario multisectorial',
    clase: 'multisectorial',
    tipo: 'multisectorial',
    modo: 'completo',
    creadoEn: '2026-12-01',
    expiraEn: null,
    area: { id: 1, siglas: 'DCI', nombre: 'Dirección de Cooperación' },
    mesa: { id: 'mesa-1', codigo: 'MESA-01', titulo: 'Mesa de prueba' },
    camposPermitidos: ['descripcionActual', 'fuenteActualizacion', 'climaSocial'],
  },
  compromisos: [
    {
      id: 'ms-1',
      codigo: 'MS-2026-0001',
      titulo: 'Compromiso multisectorial',
      descripcionInicial: 'Descripción inicial de referencia',
      descripcionActual: 'Descripción actual de referencia',
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Acta de reunión',
      climaSocial: 'alineado',
      madurezProbatoria: 'verbal',
      fechaUltimaActualizacion: '2026-12-01',
      version: 1,
      ultimoCorte: null,
    },
  ],
  total: 1,
};

const LEGACY = {
  formulario: {
    id: 'form-2',
    titulo: 'Formulario de avance',
    creadoEn: '2026-12-01',
    expiraEn: null,
  },
  compromisos: [
    {
      id: 'comp-1',
      codigo: 'MD-2026-0001',
      accion: 'Acción de prueba',
      descripcionInicial: 'Descripción inicial',
      descripcionActual: 'Descripción actual',
      tipo: 'Actividad',
      estado: 'Vigente_Pendiente',
      region: 'Lima',
      unidad: 'DCI',
      institucion: 'GORE',
      tematica: 'Salud',
      casoCodigo: 'CASO-1',
      casoTitulo: 'Caso de prueba',
      mesaCodigo: null,
      mesaTitulo: null,
      hitos: [],
    },
  ],
  estadosHito: ['Pendiente', 'Vencido', 'Cumplido', 'Desestimado'],
  total: 1,
};

async function montar(payload: object) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { paramMap: of(convertToParamMap({ token: 'tok-1' })) },
      },
    ],
  });
  const fixture = TestBed.createComponent(FormularioPublicoPage);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);

  const flags = http.expectOne('/api/v1/feature-flags/publico');
  flags.flush({ flags: FLAGS_PUBLICOS });

  const formulario = http.expectOne('/api/v1/formularios/compromisos/tok-1');
  formulario.flush(payload);

  await new Promise((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();
  return { fixture, http };
}

describe('FormularioPublicoPage: información previa plegable y sin hitos', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('en modo multisectorial pliega la información previa y mantiene la descripción a ancho completo', async () => {
    const { fixture } = await montar(MULTI);
    const host = fixture.nativeElement as HTMLElement;

    const infoPrevia = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Información previa (referencia)'),
    );
    expect(infoPrevia).toBeDefined();
    expect(infoPrevia?.classList.contains('panel-plegable')).toBe(true);
    expect(infoPrevia?.hasAttribute('open')).toBe(false);
    expect(infoPrevia?.textContent).toContain('Descripción inicial de referencia');
    expect(infoPrevia?.querySelector('input, textarea, select')).toBeNull();

    expect(host.querySelectorAll('app-actualizacion-form').length).toBe(1);
    const descripcionActual = host.querySelector<HTMLElement>('#act-desc-actual');
    expect(descripcionActual).not.toBeNull();
    expect(descripcionActual?.closest('.form-campo-ancho')).not.toBeNull();
    expect(host.textContent).toContain('Modo público:');
    expect(host.querySelector('app-hitos-panel')).toBeNull();
  });

  it('en modo legacy mantiene la descripción a ancho completo y no muestra hitos', async () => {
    const { fixture } = await montar(LEGACY);
    const host = fixture.nativeElement as HTMLElement;

    const descripcion = host.querySelector<HTMLElement>('.descripcion-ancha');
    expect(descripcion).not.toBeNull();
    expect(descripcion?.textContent).toContain('Descripción inicial');
    expect(descripcion?.textContent).toContain('Descripción actual');
    expect(host.querySelector('app-hitos-panel')).toBeNull();
    expect(host.querySelector('app-actualizacion-form')).toBeNull();
  });
});
