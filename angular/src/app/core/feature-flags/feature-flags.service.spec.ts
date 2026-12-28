import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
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
});
