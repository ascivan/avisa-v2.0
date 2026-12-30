import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ClimaSocialCrearService,
  cuerpoCreacionReporte,
} from './clima-social-crear.service';

describe('cuerpoCreacionReporte', () => {
  it('envía sólo las claves con contenido y la estructura c13/c14', () => {
    const cuerpo = cuerpoCreacionReporte({
      tipo: 'clima_social_general',
      titulo: '  Reporte de diciembre  ',
      fecha: '2026-12-20',
      region: 'Piura',
      ambito: 'Cuenca del Chira',
      nivelRiesgo: 'medio',
      resumen: 'Tensión moderada.',
      contenido: 'Observaciones de campo.',
    });

    expect(cuerpo).toMatchObject({
      tipo: 'clima_social_general',
      titulo: 'Reporte de diciembre',
      fecha: '2026-12-20',
      resumen: 'Tensión moderada.',
      contenido: {
        region: 'Piura',
        ambito: 'Cuenca del Chira',
        nivelRiesgo: 'medio',
        c13: 'Tensión moderada.',
        c14: 'Observaciones de campo.',
      },
    });
  });

  it('omite los opcionales vacíos porque la API rechaza cadenas vacías', () => {
    const cuerpo = cuerpoCreacionReporte({
      tipo: 'clima_social_focalizado',
      titulo: 'Reporte focalizado',
      fecha: '  ',
      region: '',
      ambito: null,
      nivelRiesgo: null,
      resumen: '   ',
      contenido: '',
    });

    expect(cuerpo).toEqual({
      tipo: 'clima_social_focalizado',
      titulo: 'Reporte focalizado',
    });
  });

  it('no duplica el resumen en c13 si el contenido trae su propio encabezado', () => {
    const cuerpo = cuerpoCreacionReporte({
      tipo: 'clima_social_general',
      titulo: 'Reporte',
      fecha: '2026-12-20',
      region: null,
      ambito: null,
      nivelRiesgo: null,
      resumen: 'Resumen del campo.',
      contenido: '## Resumen ejecutivo\nSituación estable durante el mes.\n## Demandas locales\n- Cuota',
    });

    const contenido = cuerpo['contenido'] as Record<string, unknown>;
    expect(contenido['c14']).toContain('## Resumen ejecutivo');
    expect(contenido['c13']).toBeUndefined();
  });
});

describe('ClimaSocialCrearService', () => {
  let servicio: ClimaSocialCrearService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ClimaSocialCrearService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('crearReporte hace POST /v1/documents y mapea el documento', async () => {
    const promesa = servicio.crearReporte({
      tipo: 'clima_social_general',
      titulo: 'Reporte de diciembre',
      fecha: '2026-12-20',
      region: 'Piura',
      ambito: null,
      nivelRiesgo: 'alto',
      resumen: 'Resumen',
      contenido: 'Observaciones',
    });

    const req = http.expectOne('/api/v1/documents');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      tipo: 'clima_social_general',
      titulo: 'Reporte de diciembre',
      fecha: '2026-12-20',
    });
    req.flush({
      document: {
        id: 'doc-1',
        codigo: 'RED-2026-001',
        titulo: 'Reporte de diciembre',
        tipo: 'clima_social_general',
        fecha: '2026-12-20',
      },
    });

    const documento = await promesa;
    expect(documento.id).toBe('doc-1');
    expect(documento.codigo).toBe('RED-2026-001');
    expect(documento.tipo).toBe('clima_social_general');
  });

  it('subirArchivo envía nombre, mime y contenidoBase64 a /archivo', async () => {
    const archivo = new File(['hola'], 'reporte.pdf', { type: 'application/pdf' });
    const promesa = servicio.subirArchivo('doc-1', archivo, 'Versión final');

    const req = await waitFor(() => http.expectOne('/api/v1/documents/doc-1/archivo'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      nombre: 'reporte.pdf',
      mime: 'application/pdf',
      nota: 'Versión final',
    });
    expect((req.request.body as { contenidoBase64: string }).contenidoBase64).toBe('aG9sYQ==');
    req.flush({ document: { id: 'doc-1' } });
    await promesa;
  });

  it('enviarCorreo hace POST /v1/mensajes/correo con destinatario, asunto y cuerpo', async () => {
    const promesa = servicio.enviarCorreo({
      destinatario: 'secretaria.general@produce.gob.pe',
      asunto: 'Reporte de clima social',
      cuerpo: 'Se remite el reporte.',
    });

    const req = http.expectOne('/api/v1/mensajes/correo');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      destinatario: 'secretaria.general@produce.gob.pe',
      asunto: 'Reporte de clima social',
      cuerpo: 'Se remite el reporte.',
    });
    req.flush({ enviado: true });
    await promesa;
  });
});

/** `subirArchivo` lee el archivo con FileReader antes de disparar el POST. */
async function waitFor<T>(obtener: () => T): Promise<T> {
  for (let intento = 0; intento < 20; intento += 1) {
    try {
      return obtener();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return obtener();
}
