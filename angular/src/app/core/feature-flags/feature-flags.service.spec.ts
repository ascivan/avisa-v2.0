import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
  INCLUDES_NUCLEO,
  aFeatureFlag,
  incluirDetalleCompromiso,
} from './feature-flags.service';

describe('FeatureFlagsService', () => {
  let servicio: FeatureFlagsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(FeatureFlagsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('asume activo antes de cargar y lee los flags del backend', async () => {
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.ia)).toBe(true);

    const promesa = servicio.cargar();
    const req = http.expectOne('/api/v1/feature-flags');
    expect(req.request.method).toBe('GET');
    req.flush({
      flags: [
        { clave: 'ia_chat', activo: false, descripcion: 'Chat IA' },
        { clave: 'nucleo_compromisos', activo: true },
      ],
      mapa: { ia_chat: false, nucleo_compromisos: true },
    });
    await promesa;

    expect(servicio.cargado()).toBe(true);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.ia)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.tresClases)).toBe(true);
    expect(servicio.activo('ia_chat')).toBe(false);
    expect(servicio.lista()).toHaveLength(2);
  });

  it('acepta un mapa de flags y degrada con error visible', async () => {
    const promesa = servicio.cargar();
    const req = http.expectOne('/api/v1/feature-flags');
    req.flush({ flags: [{ clave: 'sensemaking', activo: false }] });
    await promesa;
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking)).toBe(false);

    const recarga = servicio.cargar(true);
    const reqError = http.expectOne('/api/v1/feature-flags');
    reqError.flush({ detail: 'Sin configuración' }, { status: 503, statusText: 'Service Unavailable' });
    await recarga;
    expect(servicio.error()).toContain('Sin configuración');
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.ia)).toBe(true);
  });

  it('resuelve alias del contrato y claves reales del backend', async () => {
    const promesa = servicio.cargar();
    const req = http.expectOne('/api/v1/feature-flags');
    req.flush({
      flags: [
        { clave: 'nucleo_compromisos', activo: true },
        { clave: 'ia_chat', activo: false },
        { clave: 'enlaces_externos', activo: true },
        { clave: 'flujo_interno', activo: false },
        { clave: 'alertas_21_dias', activo: false },
        { clave: 'escalamientos', activo: false },
        { clave: 'sesiones_mediacion', activo: false },
        { clave: 'devolucion_actores', activo: false },
        { clave: 'sensemaking', activo: false },
      ],
    });
    await promesa;

    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.tresClases)).toBe(true);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.ia)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.flujoInterno)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_BACKEND.enlacesExternos)).toBe(true);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.alertas21d)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.escalamientos)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.sesionMediacion)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.devolucionActores)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking)).toBe(false);
    expect(servicio.activoFlag(FEATURE_FLAGS_BACKEND.iaChat)).toBe(false);
    expect(servicio.activo('flag_inexistente')).toBe(true);
  });

  it('cargarPublico consulta el endpoint público sin sesión', async () => {
    const promesa = servicio.cargarPublico();
    const req = http.expectOne('/api/v1/feature-flags/publico');
    expect(req.request.method).toBe('GET');
    req.flush({
      flags: [
        { clave: 'percepcion_actores', activo: false },
        { clave: 'formulario_minimo', activo: false },
      ],
    });
    await promesa;

    expect(servicio.cargado()).toBe(true);
    expect(servicio.activo(FEATURE_FLAGS_BACKEND.percepcionActores)).toBe(false);
    expect(servicio.activo(FEATURE_FLAGS_BACKEND.formularioMinimo)).toBe(false);
  });

  it('incluirDetalleCompromiso pide solo las extensiones activas', async () => {
    const promesa = servicio.cargar();
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [
        { clave: 'escalamientos', activo: false },
        { clave: 'sesiones_mediacion', activo: true },
        { clave: 'devolucion_actores', activo: false },
        { clave: 'sensemaking', activo: true },
        { clave: 'percepcion_actores', activo: false },
        { clave: 'vinculo_actores', activo: true },
        { clave: 'tendencia_clima', activo: false },
        { clave: 'rendicion_cuentas', activo: true },
      ],
    });
    await promesa;

    const incluir = incluirDetalleCompromiso(servicio).split(',');
    for (const core of INCLUDES_NUCLEO) expect(incluir).toContain(core);
    expect(incluir).toContain('sesiones');
    expect(incluir).toContain('sensemaking');
    expect(incluir).toContain('actores');
    expect(incluir).toContain('rendicionCuentas');
    expect(incluir).not.toContain('escalamientos');
    expect(incluir).not.toContain('devoluciones');
    expect(incluir).not.toContain('percepciones');
    expect(incluir).not.toContain('tendenciaClima');
  });

  it('cargar es idempotente y forzar vuelve a consultar', async () => {
    const primera = servicio.cargar();
    http.expectOne('/api/v1/feature-flags').flush({ flags: [] });
    await primera;

    await servicio.cargar();
    http.expectNone('/api/v1/feature-flags');

    const forzada = servicio.cargar(true);
    http.expectOne('/api/v1/feature-flags').flush({ flags: [] });
    await forzada;
  });

  it('evita peticiones concurrentes mientras carga', async () => {
    const primera = servicio.cargar();
    const segunda = servicio.cargar();
    const req = http.expectOne('/api/v1/feature-flags');
    req.flush({ flags: [{ clave: 'ia_chat', activo: false }] });
    await Promise.all([primera, segunda]);
    expect(servicio.activo('ia_chat')).toBe(false);
  });

  it('acepta un mapa plano sin sobre flags/mapa', async () => {
    const promesa = servicio.cargar();
    http.expectOne('/api/v1/feature-flags').flush({
      ia_chat: false,
      sensemaking: true,
    });
    await promesa;

    expect(servicio.activo('ia_chat')).toBe(false);
    expect(servicio.activo('sensemaking')).toBe(true);
    expect(servicio.lista()).toHaveLength(2);
  });

  it('construye el mapa desde items cuando falta el campo mapa', async () => {
    const promesa = servicio.cargar();
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [{ clave: 'ia_chat', activo: false }],
    });
    await promesa;

    expect(servicio.activo('ia_chat')).toBe(false);
  });

  it('conserva los flags previos si una recarga falla', async () => {
    const primera = servicio.cargar();
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [{ clave: 'ia_chat', activo: false }],
    });
    await primera;

    const recarga = servicio.cargar(true);
    http
      .expectOne('/api/v1/feature-flags')
      .flush({ detail: 'Sin configuración' }, { status: 503, statusText: 'Service Unavailable' });
    await recarga;

    expect(servicio.error()).toContain('Sin configuración');
    expect(servicio.activo('ia_chat')).toBe(false);
  });

  it('aFeatureFlag normaliza camelCase y snake_case', () => {
    expect(
      aFeatureFlag({
        clave: 'ia_chat',
        descripcion: 'Chat IA',
        activo: false,
        es_extension: true,
        valor: { modelo: 'x' },
        actualizado_en: '2026-12-28T10:00:00.000Z',
      }),
    ).toEqual({
      codigo: 'ia_chat',
      descripcion: 'Chat IA',
      activo: false,
      esExtension: true,
      valor: { modelo: 'x' },
      actualizadoEn: '2026-12-28T10:00:00.000Z',
    });

    expect(
      aFeatureFlag({
        codigo: 'sensemaking',
        enabled: true,
        esExtension: true,
        updatedAt: '2026-12-28T11:00:00.000Z',
      }),
    ).toMatchObject({
      codigo: 'sensemaking',
      activo: true,
      esExtension: true,
      actualizadoEn: '2026-12-28T11:00:00.000Z',
    });
  });
});
