import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SeguimientoService } from './seguimiento.service';

describe('SeguimientoService', () => {
  let servicio: SeguimientoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(SeguimientoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('actualizar hace POST a /actualizaciones con el cuerpo recibido', async () => {
    const promesa = servicio.actualizar('comp-1', {
      version: 3,
      idempotencyKey: 'idem-1',
      estadoSeguimiento: 'en_proceso',
      descripcionActual: 'Avance',
      fuenteActualizacion: 'Relatoría 20-12-2026',
      climaSocial: 'tension_latente',
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.estadoSeguimiento).toBe('en_proceso');
    req.flush({
      compromiso: { id: 'comp-1', version: 4 },
      actualizacion: { id: 'corte-1', version: 4, estadoSeguimiento: 'en_proceso' },
      sinCambios: false,
      idempotente: false,
    });
    const resultado = await promesa;
    expect(resultado.sinCambios).toBe(false);
    expect(resultado.actualizacion?.id).toBe('corte-1');
  });

  it('listarVinculos mapea los items del sobre', async () => {
    const promesa = servicio.listarVinculos('comp-1');
    const req = http.expectOne('/api/v1/commitments/comp-1/vinculos');
    expect(req.request.method).toBe('GET');
    req.flush({
      items: [
        {
          id: 'v-1',
          tipo: 'deriva_de',
          direccion: 'saliente',
          otro: {
            id: 'c-2',
            codigo: 'CS-2026_COMP002',
            clase: 'compromiso',
            titulo: 'Origen',
            estadoSeguimiento: 'en_proceso',
          },
        },
      ],
    });
    const vinculos = await promesa;
    expect(vinculos).toHaveLength(1);
    expect(vinculos[0].otro.codigo).toBe('CS-2026_COMP002');
  });

  it('generarPropuestasIa no escribe el canónico y devuelve propuestas', async () => {
    const promesa = servicio.generarPropuestasIa('comp-1', {
      tipo: 'actualizacion',
      instruccion: 'Actualiza con la relatoría',
      fuentes: [{ tipo: 'texto', titulo: 'Nota', texto: 'Avance parcial' }],
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas');
    expect(req.request.method).toBe('POST');
    req.flush({
      propuestaId: 'ia-1',
      tipo: 'actualizacion',
      politicaFuente: { clase: 'compromiso', requiereFuente: true, mensaje: 'Exige fuente' },
      propuestas: [
        {
          campo: 'descripcionActual',
          valorAnterior: 'Antes',
          valorPropuesto: 'Después',
          requiereFuente: true,
          bloqueado: false,
        },
      ],
      modelo: 'determinista',
    });
    const propuesta = await promesa;
    expect(propuesta.propuestaId).toBe('ia-1');
    expect(propuesta.propuestas[0].campo).toBe('descripcionActual');
  });

  it('redactarMensajeRetorno hace POST y devuelve el mensaje', async () => {
    const promesa = servicio.redactarMensajeRetorno('comp-1', {
      actualizacionId: 'corte-1',
      audiencia: 'espacio_dialogo',
      tono: 'breve',
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/mensaje-retorno');
    expect(req.request.method).toBe('POST');
    req.flush({ mensaje: 'Hola. Avance registrado.', fuentes: ['corte-1'] });
    const resultado = await promesa;
    expect(resultado.mensaje).toContain('Avance');
  });

  it('eliminarHito envía el motivo en el cuerpo del DELETE', async () => {
    const promesa = servicio.eliminarHito('comp-1', 'hito-1', 'Hito duplicado');
    const req = http.expectOne('/api/v1/commitments/comp-1/hitos/hito-1');
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ motivo: 'Hito duplicado' });
    req.flush({ ok: true });
    await promesa;
  });

  it('resolverConflicto mapea el conflicto anidado', async () => {
    const promesa = servicio.resolverConflicto('comp-1', 'conf-1', {
      sintesis: 'Acuerdo',
      crearActualizacion: false,
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/conflictos/conf-1/resolver');
    expect(req.request.method).toBe('POST');
    req.flush({
      ok: true,
      conflicto: {
        id: 'conf-1',
        compromisoId: 'comp-1',
        estado: 'resuelto',
        tipo: 'contradiccion',
        propuestaIds: ['p-1'],
      },
    });
    const conflicto = await promesa;
    expect(conflicto.id).toBe('conf-1');
    expect(conflicto.estado).toBe('resuelto');
    expect(conflicto.propuestaIds).toEqual(['p-1']);
  });

  it('consolidarPropuesta mapea el resultado anidado', async () => {
    const promesa = servicio.consolidarPropuesta('comp-1', 'prop-1', { version: 2 });
    const req = http.expectOne('/api/v1/commitments/comp-1/propuestas/prop-1/consolidar');
    expect(req.request.method).toBe('POST');
    req.flush({
      propuesta: { id: 'prop-1', estado: 'consolidada' },
      resultado: {
        compromiso: { id: 'comp-1', version: 3 },
        actualizacion: { id: 'corte-2', version: 3, estadoSeguimiento: 'en_proceso' },
        sinCambios: false,
        idempotente: false,
      },
    });
    const resultado = await promesa;
    expect(resultado.compromiso?.['version']).toBe(3);
    expect(resultado.actualizacion?.id).toBe('corte-2');
    expect(resultado.sinCambios).toBe(false);
  });

  it('generarMediacion mapea la respuesta plana del preparador', async () => {
    const promesa = servicio.generarMediacion('comp-1', 'conf-1', {
      propuestaIds: ['p-1', 'p-2'],
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/conflictos/conf-1/mediacion');
    expect(req.request.method).toBe('POST');
    req.flush({
      conflictoId: 'conf-1',
      estado: 'en_mediacion',
      discrepancias: [{ campo: 'descripcionActual', versiones: [] }],
      intereses: [{ area: 'DCI', interes: 'Avance parcial' }],
      preguntas: ['¿Qué restricción impide aceptar?'],
      sintesis: 'Texto reconciliado',
      sintesisPropuesta: { descripcionActual: 'Texto reconciliado' },
      modelo: 'determinista',
    });
    const conflicto = await promesa;
    expect(conflicto.id).toBe('conf-1');
    expect(conflicto.estado).toBe('en_mediacion');
    expect(conflicto.intereses[0].area).toBe('DCI');
    expect(conflicto.sintesisPropuesta['descripcionActual']).toBe('Texto reconciliado');
  });

  it('aplicarPropuestaIA mapea la respuesta plana de actualización', async () => {
    const promesa = servicio.aplicarPropuestaIA('comp-1', 'ia-1', {
      camposAprobados: ['descripcionActual'],
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas/ia-1/aplicar');
    expect(req.request.method).toBe('POST');
    req.flush({
      ok: true,
      propuestaId: 'ia-1',
      compromiso: { id: 'comp-1', version: 4 },
      actualizacion: { id: 'corte-4', version: 4 },
      sinCambios: false,
      idempotente: false,
    });
    const resultado = await promesa;
    expect(resultado.compromiso?.['version']).toBe(4);
    expect(resultado.actualizacion?.id).toBe('corte-4');
  });

  it('listarConflictos y listarPropuestas mapean el sobre items', async () => {
    const conflictos = servicio.listarConflictos('comp-1');
    const reqConflictos = http.expectOne('/api/v1/commitments/comp-1/conflictos');
    reqConflictos.flush({ items: [{ id: 'conf-1', estado: 'abierto' }], total: 1 });
    expect((await conflictos)[0].id).toBe('conf-1');

    const propuestas = servicio.listarPropuestas('comp-1', 'pendiente');
    const reqPropuestas = http.expectOne(
      (req) =>
        req.url === '/api/v1/commitments/comp-1/propuestas' &&
        req.params.get('estado') === 'pendiente',
    );
    reqPropuestas.flush({
      items: [{ id: 'p-1', areaId: 12, area: 'DCI', estado: 'pendiente' }],
      total: 1,
    });
    const lista = await propuestas;
    expect(lista[0].area).toBe('DCI');
    expect(lista[0].areaId).toBe(12);
  });

  it('crearCompromiso hace POST a /commitments', async () => {
    const promesa = servicio.crearCompromiso({
      clase: 'accion_sensible',
      accion: 'Acción de prueba',
      unidad: 'DCI',
      cadenciaDias: 21,
    });
    const req = http.expectOne('/api/v1/commitments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.clase).toBe('accion_sensible');
    req.flush({ compromiso: { id: 'comp-2' } });
    await promesa;
  });

  it('enviarPropuestaPublica hace POST al token y devuelve propuestas y conflictos', async () => {
    const promesa = servicio.enviarPropuestaPublica('tok-1', {
      reportadoPor: 'Ana',
      areaId: 12,
      propuestas: [
        {
          compromisoId: 'c-1',
          corteId: 'corte-1',
          campos: { descripcionActual: 'Propuesta', climaSocial: 'tension_latente' },
          textoPropuesto: 'Propuesta',
        },
      ],
    });
    const req = http.expectOne('/api/v1/formularios/compromisos/tok-1');
    expect(req.request.method).toBe('POST');
    req.flush({
      ok: true,
      propuestas: [{ id: 'p-1', compromisoId: 'c-1', estado: 'pendiente', diff: {} }],
      conflictos: [],
    });
    const resultado = await promesa;
    expect(resultado.ok).toBe(true);
    expect(resultado.propuestas[0].estado).toBe('pendiente');
  });
});
