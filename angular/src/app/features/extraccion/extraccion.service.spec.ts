import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ExtraccionService } from './extraccion.service';

describe('ExtraccionService', () => {
  let servicio: ExtraccionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ExtraccionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('obtenerConfig hace GET a /api/v1/extraccion/config', async () => {
    const promesa = servicio.obtenerConfig();
    const req = http.expectOne('/api/v1/extraccion/config');
    expect(req.request.method).toBe('GET');

    const respuesta = {
      whatsapp: {
        configurado: false,
        origen: 'ninguno' as const,
        baseUrl: null,
        session: 'default',
        apiKey: { configurada: false, enmascarada: null },
        faltantes: ['WAHA_URL', 'WAHA_API_KEY'],
      },
      correo: {
        configurado: false,
        origen: 'ninguno' as const,
        clientId: null,
        clientSecret: { configurado: false, enmascarado: null },
        refreshToken: { configurado: false, enmascarado: null },
        userId: 'me',
        faltantes: [
          'GOOGLE_CLIENT_ID',
          'GOOGLE_CLIENT_SECRET',
          'GOOGLE_REFRESH_TOKEN',
        ],
      },
    };
    req.flush(respuesta);
    await expect(promesa).resolves.toEqual(respuesta);
  });

  it('guardarConfig hace PUT con el cuerpo recibido', async () => {
    const cuerpo = {
      whatsapp: { baseUrl: 'http://localhost:3000/api', session: 'default' },
      correo: { userId: 'me' },
    };
    const promesa = servicio.guardarConfig(cuerpo);
    const req = http.expectOne('/api/v1/extraccion/config');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(cuerpo);
    req.flush({});
    await promesa;
  });

  it('listarMensajesWhatsapp envía los filtros como query params', async () => {
    const promesa = servicio.listarMensajesWhatsapp({
      grupoId: '1203630@g.us',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      q: 'sequía',
      limite: 100,
      orden: 'asc',
    });
    const req = http.expectOne(
      (r) => r.url === '/api/v1/extraccion/whatsapp/mensajes',
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('grupoId')).toBe('1203630@g.us');
    expect(req.request.params.get('desde')).toBe('2026-11-01');
    expect(req.request.params.get('hasta')).toBe('2026-11-30');
    expect(req.request.params.get('q')).toBe('sequía');
    expect(req.request.params.get('limite')).toBe('100');
    expect(req.request.params.get('orden')).toBe('asc');
    req.flush({
      grupo: { id: '1203630@g.us', nombre: 'Mesa' },
      mensajes: [],
      total: 0,
      truncado: false,
    });
    await promesa;
  });

  it('listarMensajesCorreo omite params vacíos y envía etiquetaId', async () => {
    const promesa = servicio.listarMensajesCorreo({
      etiquetaId: 'TODOS',
      limite: 50,
    });
    const req = http.expectOne(
      (r) => r.url === '/api/v1/extraccion/correo/mensajes',
    );
    expect(req.request.params.get('etiquetaId')).toBe('TODOS');
    expect(req.request.params.get('limite')).toBe('50');
    expect(req.request.params.has('desde')).toBe(false);
    expect(req.request.params.has('q')).toBe(false);
    req.flush({
      etiqueta: { id: 'TODOS', nombre: 'Todas' },
      mensajes: [],
      total: 0,
      truncado: false,
    });
    await promesa;
  });

  it('keywords: GET con ámbito, POST y DELETE', async () => {
    const listado = servicio.listarKeywords('whatsapp');
    const reqGet = http.expectOne(
      (r) => r.url === '/api/v1/extraccion/keywords',
    );
    expect(reqGet.request.method).toBe('GET');
    expect(reqGet.request.params.get('ambito')).toBe('whatsapp');
    reqGet.flush({ keywords: [] });
    await listado;

    const alta = servicio.agregarKeyword('correo', 'sequía');
    const reqPost = http.expectOne('/api/v1/extraccion/keywords');
    expect(reqPost.request.method).toBe('POST');
    expect(reqPost.request.body).toEqual({ ambito: 'correo', termino: 'sequía' });
    reqPost.flush(
      {
        keyword: {
          id: 'k1',
          ambito: 'correo',
          termino: 'sequía',
          terminoNormalizado: 'sequia',
          creadoEn: '2026-11-30T15:04:05.000Z',
        },
      },
      { status: 201, statusText: 'Created' },
    );
    await alta;

    const baja = servicio.eliminarKeyword('k 1');
    const reqDelete = http.expectOne('/api/v1/extraccion/keywords/k%201');
    expect(reqDelete.request.method).toBe('DELETE');
    reqDelete.flush(null, { status: 204, statusText: 'No Content' });
    await baja;
  });

  it('importar hace POST con el lote', async () => {
    const cuerpo = {
      ambito: 'whatsapp' as const,
      grupoId: '1203630@g.us',
      grupoNombre: 'Mesa',
      mensajes: [],
    };
    const promesa = servicio.importar(cuerpo);
    const req = http.expectOne('/api/v1/extraccion/importar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(cuerpo);
    req.flush({
      loteId: 'l1',
      ambito: 'whatsapp',
      recibidos: 0,
      importados: 0,
      duplicados: 0,
    });
    await promesa;
  });

  it('traduce el sobre de error a ErrorApi', async () => {
    const promesa = servicio.listarGruposWhatsapp();
    const req = http.expectOne('/api/v1/extraccion/whatsapp/grupos');
    req.flush(
      {
        detail: 'Su rol no permite realizar esta acción.',
        code: 'SIN_PERMISO_IMPORTAR',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    await expect(promesa).rejects.toMatchObject({
      name: 'ErrorApi',
      estado: 403,
      codigo: 'SIN_PERMISO_IMPORTAR',
      message: 'Su rol no permite realizar esta acción.',
    });
  });
});
