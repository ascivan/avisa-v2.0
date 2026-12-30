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

  it('actualizarCanonico hace PATCH a /commitments/{id} con el cuerpo recibido', async () => {
    const promesa = servicio.actualizarCanonico('comp-1', {
      version: 3,
      accion: 'Acción actualizada',
      tipo: 'PIP',
      unidad: 'DCI',
      priorizado: true,
    });
    const req = http.expectOne('/api/v1/commitments/comp-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toMatchObject({
      version: 3,
      accion: 'Acción actualizada',
      tipo: 'PIP',
      unidad: 'DCI',
      priorizado: true,
    });
    req.flush({ commitment: { id: 'comp-1', version: 3 } });
    await promesa;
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

  it('buscarDocumentos consulta /v1/documents con q y mapea los items', async () => {
    const promesa = servicio.buscarDocumentos('Oficio');
    const req = http.expectOne(
      (peticion) =>
        peticion.url.startsWith('/api/v1/documents') &&
        peticion.url.includes('q=Oficio'),
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      items: [
        {
          id: 'doc-1',
          codigo: 'DOC-1',
          titulo: 'Oficio',
          fecha: '2026-12-01',
        },
      ],
    });
    const documentos = await promesa;
    expect(documentos).toHaveLength(1);
    expect(documentos[0].id).toBe('doc-1');
    expect(documentos[0].titulo).toBe('Oficio');
  });

  it('crearDocumento hace POST a /v1/documents y devuelve el documento', async () => {
    const promesa = servicio.crearDocumento({
      titulo: 'nota.txt',
      tipo: 'otro',
      resumen: 'Contenido',
    });
    const req = http.expectOne('/api/v1/documents');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      titulo: 'nota.txt',
      tipo: 'otro',
      resumen: 'Contenido',
    });
    req.flush({
      document: {
        id: 'doc-9',
        codigo: 'DOC-9',
        titulo: 'nota.txt',
        fecha: '2026-12-29',
      },
      fuentes: [],
    });
    const documento = await promesa;
    expect(documento.id).toBe('doc-9');
    expect(documento.titulo).toBe('nota.txt');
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

  it('listarEscalamientos y crearEscalamiento usan /escalamientos', async () => {
    const lista = servicio.listarEscalamientos('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/escalamientos').flush({
      items: [{ id: 'e-1', motivo: 'Bloqueo', destinatario: 'Alta Dirección' }],
    });
    expect((await lista)[0].motivo).toBe('Bloqueo');

    const creado = servicio.crearEscalamiento('comp-1', {
      motivo: 'Riesgo político',
      oficio: 'Oficio 1',
    });
    const req = http.expectOne('/api/v1/commitments/comp-1/escalamientos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.motivo).toBe('Riesgo político');
    req.flush({ escalamiento: { id: 'e-2', motivo: 'Riesgo político' } });
    expect((await creado).id).toBe('e-2');
  });

  it('sesiones de mediación: listar, crear y actualizar', async () => {
    const lista = servicio.listarSesionesMediacion('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion').flush({
      items: [{ id: 's-1', convocados: ['DCI'], asistentes: ['DCI'] }],
    });
    expect((await lista)[0].convocados).toEqual(['DCI']);

    const creada = servicio.crearSesionMediacion('comp-1', {
      fecha: '2026-12-20',
      participantes: [
        { nombre: 'DCI', asistio: true },
        { nombre: 'DAM', asistio: false },
      ],
    });
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion');
    expect(reqCrear.request.method).toBe('POST');
    reqCrear.flush({
      sesion: {
        id: 's-2',
        participantes: [
          { nombre: 'DCI', asistio: true },
          { nombre: 'DAM', asistio: false },
        ],
      },
    });
    const sesionCreada = await creada;
    expect(sesionCreada.id).toBe('s-2');
    expect(sesionCreada.convocados).toEqual(['DCI', 'DAM']);
    expect(sesionCreada.asistentes).toEqual(['DCI']);

    const actualizada = servicio.actualizarSesionMediacion('comp-1', 's-2', {
      estado: 'realizada',
    });
    const reqPatch = http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion/s-2');
    expect(reqPatch.request.method).toBe('PATCH');
    reqPatch.flush({ sesion: { id: 's-2', estado: 'realizada' } });
    expect((await actualizada).estado).toBe('realizada');
  });

  it('devoluciones: listar, crear y actualizar', async () => {
    const lista = servicio.listarDevoluciones('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/devoluciones').flush({
      items: [{ id: 'd-1', mensaje: 'Avance', canal: 'correo', estado: 'enviado' }],
    });
    expect((await lista)[0].canal).toBe('correo');

    const creada = servicio.crearDevolucion('comp-1', {
      mensaje: 'Avance',
      canal: 'whatsapp',
    });
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/devoluciones');
    expect(reqCrear.request.method).toBe('POST');
    reqCrear.flush({ devolucion: { id: 'd-2', canal: 'whatsapp', estado: 'enviado' } });
    expect((await creada).id).toBe('d-2');

    const actualizada = servicio.actualizarDevolucion('comp-1', 'd-2', {
      estado: 'recibido',
      recepcionConfirmada: true,
    });
    const reqPatch = http.expectOne('/api/v1/commitments/comp-1/devoluciones/d-2');
    expect(reqPatch.request.method).toBe('PATCH');
    reqPatch.flush({ devolucion: { id: 'd-2', estado: 'recibido', recepcionConfirmada: true } });
    expect((await actualizada).estado).toBe('recibido');
  });

  it('sensemaking: listar, crear y actualizar acuse', async () => {
    const lista = servicio.listarSensemaking('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/sensemaking').flush({
      items: [{ id: 'n-1', area: 'DCI', acuse: 'pendiente' }],
    });
    expect((await lista)[0].acuse).toBe('pendiente');

    const creada = servicio.crearSensemaking('comp-1', {
      areaTexto: 'DCI',
      nota: 'Se entendió',
      queEntendio: 'Se entendió',
      estado: 'confirmado',
      acuse: true,
    });
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/sensemaking');
    expect(reqCrear.request.method).toBe('POST');
    reqCrear.flush({ nota: { id: 'n-2', area: 'DCI', estado: 'confirmado' } });
    expect((await creada).id).toBe('n-2');

    const actualizada = servicio.actualizarSensemaking('comp-1', 'n-2', {
      estado: 'con_reservas',
      acuse: false,
    });
    const reqPatch = http.expectOne('/api/v1/commitments/comp-1/sensemaking/n-2');
    expect(reqPatch.request.method).toBe('PATCH');
    reqPatch.flush({ nota: { id: 'n-2', estado: 'con_reservas' } });
    expect((await actualizada).acuse).toBe('con_reservas');
  });

  it('percepciones, clima-historial y actores', async () => {
    const percepciones = servicio.listarPercepciones('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/percepciones').flush({
      items: [{ id: 'p-1', actor: 'Comunidad', percepcion: 'favorable' }],
    });
    expect((await percepciones)[0].percepcion).toBe('favorable');

    const creada = servicio.crearPercepcion('comp-1', {
      actorNombre: 'Comunidad',
      percepcion: 'desfavorable',
    });
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/percepciones');
    expect(reqCrear.request.method).toBe('POST');
    reqCrear.flush({ percepcion: { id: 'p-2', percepcion: 'desfavorable' } });
    expect((await creada).id).toBe('p-2');

    const historial = servicio.listarClimaHistorial('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/clima-historial').flush({
      historial: [{ fecha: '2026-12-01', climaSocial: 'cuestionado' }],
    });
    expect((await historial)[0].climaSocial).toBe('cuestionado');

    const actores = servicio.listarActoresVinculados('comp-1');
    http.expectOne('/api/v1/commitments/comp-1/actores').flush({
      items: [
        {
          id: 'a-1',
          actorNombre: 'Comunidad',
          expectativaConfianza: 'alta',
          posicion: 'en_contra',
          esPuntoFocal: true,
        },
      ],
    });
    const listaActores = await actores;
    expect(listaActores[0].nombre).toBe('Comunidad');
    expect(listaActores[0].posicion).toBe('en_contra');
    expect(listaActores[0].esPuntoFocal).toBe(true);

    const vinculado = servicio.vincularActor('comp-1', {
      actorId: '11111111-1111-1111-1111-111111111111',
    });
    const reqVincular = http.expectOne('/api/v1/commitments/comp-1/actores');
    expect(reqVincular.request.method).toBe('POST');
    reqVincular.flush({
      actor: { id: 'a-2', actorNombre: 'Comunidad', posicion: 'neutral', esPuntoFocal: false },
    });
    expect((await vinculado).id).toBe('a-2');

    const actualizado = servicio.actualizarVinculoActor('comp-1', 'a-2', {
      posicion: 'a_favor',
      esPuntoFocal: true,
    });
    const reqActualizar = http.expectOne('/api/v1/commitments/comp-1/actores/a-2');
    expect(reqActualizar.request.method).toBe('PATCH');
    expect(reqActualizar.request.body).toEqual({ posicion: 'a_favor', esPuntoFocal: true });
    reqActualizar.flush({
      id: 'a-2',
      actorNombre: 'Comunidad',
      posicion: 'a_favor',
      esPuntoFocal: true,
    });
    const vinculoActualizado = await actualizado;
    expect(vinculoActualizado.posicion).toBe('a_favor');
    expect(vinculoActualizado.esPuntoFocal).toBe(true);

    const desvinculado = servicio.desvincularActor('comp-1', 'a-2');
    const reqDesvincular = http.expectOne('/api/v1/commitments/comp-1/actores/a-2');
    expect(reqDesvincular.request.method).toBe('DELETE');
    reqDesvincular.flush({ ok: true });
    await desvinculado;
  });

  it('buscarActores usa el procedimiento almacenado con q y limite', async () => {
    const busqueda = servicio.buscarActores('  comunidad  ', 10);
    const req = http.expectOne((peticion) => peticion.url.includes('/api/v1/actors/buscar'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('  comunidad  ');
    expect(req.request.params.get('limite')).toBe('10');
    req.flush({
      items: [
        {
          actorUid: 'u-1',
          nombre: 'Comunidad Local',
          abreviatura: 'CL',
          tipo: 'Actor social',
          tipoActor: 'Actor social',
          cargo: 'Presidente',
          rolFuncional: 'Decisor Principal',
          organizacion: 'Federación',
          esOspa: true,
          activo: true,
        },
      ],
      total: 1,
      q: 'comunidad',
      limite: 10,
    });
    const items = await busqueda;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      actorUid: 'u-1',
      nombre: 'Comunidad Local',
      tipo: 'Actor social',
      tipoActor: 'Actor social',
      cargo: 'Presidente',
      rolFuncional: 'Decisor Principal',
      organizacion: 'Federación',
      esOspa: true,
      activo: true,
    });
  });

  it('sugerirDescripcionInicial y listarFeatureFlags', async () => {
    const sugerida = servicio.sugerirDescripcionInicial({
      accion: 'Instalar mesa técnica',
      titulo: 'Compromiso',
    });
    const reqIa = http.expectOne('/api/v1/commitments/ia/descripcion-inicial');
    expect(reqIa.request.method).toBe('POST');
    reqIa.flush({ descripcion: 'Descripción sugerida', fuentes: ['Relatoría'] });
    expect((await sugerida).descripcion).toBe('Descripción sugerida');

    const flags = servicio.listarFeatureFlags();
    const reqFlags = http.expectOne('/api/v1/feature-flags');
    expect(reqFlags.request.method).toBe('GET');
    reqFlags.flush({
      flags: [{ clave: 'ia_chat', activo: true, descripcion: 'Chat IA' }],
    });
    const lista = await flags;
    expect(lista[0].codigo).toBe('ia_chat');
    expect(lista[0].activo).toBe(true);
  });

  it('actualiza escalamiento y agrega posición/acuerdo a una sesión', async () => {
    const actualizado = servicio.actualizarEscalamiento('comp-1', 'e-1', {
      motivo: 'Bloqueo',
      estado: 'atendido',
      respuesta: 'Atendido por Alta Dirección',
    });
    const reqEsc = http.expectOne('/api/v1/commitments/comp-1/escalamientos/e-1');
    expect(reqEsc.request.method).toBe('PATCH');
    reqEsc.flush({ id: 'e-1', estado: 'atendido', respuesta: 'Atendido por Alta Dirección' });
    expect((await actualizado).estado).toBe('atendido');

    const posicion = servicio.agregarPosicionSesion('comp-1', 's-1', {
      areaTexto: 'DCI',
      posicion: 'Avance parcial',
    });
    const reqPos = http.expectOne(
      '/api/v1/commitments/comp-1/sesiones-mediacion/s-1/posiciones',
    );
    expect(reqPos.request.method).toBe('POST');
    reqPos.flush({ posicion: { id: 'pos-1', area: 'DCI', posicion: 'Avance parcial' } });
    await posicion;

    const acuerdo = servicio.agregarAcuerdoSesion('comp-1', 's-1', {
      descripcion: 'Revisar expediente',
      estado: 'acordado',
    });
    const reqAcu = http.expectOne(
      '/api/v1/commitments/comp-1/sesiones-mediacion/s-1/acuerdos',
    );
    expect(reqAcu.request.method).toBe('POST');
    reqAcu.flush({ acuerdo: { id: 'acu-1', descripcion: 'Revisar expediente' } });
    await acuerdo;
  });

  it('registra consentimiento, percepción pública y rendición de cuentas', async () => {
    const consentimiento = servicio.registrarConsentimientoSesion('comp-1', 's-1', {
      areaTexto: 'DCI',
      estado: 'confirmado',
    });
    const reqCons = http.expectOne(
      '/api/v1/commitments/comp-1/sesiones-mediacion/s-1/consentimientos',
    );
    expect(reqCons.request.method).toBe('POST');
    reqCons.flush({ consentimiento: { area: 'DCI', estado: 'confirmado' } });
    expect((await consentimiento).estado).toBe('confirmado');

    const publica = servicio.enviarPercepcionPublica('tok-1', {
      compromisoId: 'comp-1',
      actorNombre: 'Comunidad',
      percepcion: 'favorable',
    });
    const reqPub = http.expectOne('/api/v1/formularios/compromisos/tok-1/percepcion');
    expect(reqPub.request.method).toBe('POST');
    reqPub.flush({ ok: true, percepcion: { id: 'p-3', percepcion: 'favorable' } });
    expect((await publica).id).toBe('p-3');

    const rendicion = servicio.obtenerRendicionCuentas('comp-1');
    const reqRend = http.expectOne('/api/v1/commitments/comp-1/rendicion-cuentas');
    expect(reqRend.request.method).toBe('GET');
    reqRend.flush({
      compromiso: { id: 'comp-1', codigo: 'CS-1', titulo: 'Compromiso', legitimidad: 'alta' },
      devoluciones: [],
      percepciones: [],
      resumen: { devoluciones: 0, percepciones: 0 },
      bucle: 'abierto',
    });
    const resultado = await rendicion;
    expect(resultado.compromiso.codigo).toBe('CS-1');
    expect(resultado.bucle).toBe('abierto');
  });

  it('lista, vincula y desvincula reportes de clima social', async () => {
    const lista = servicio.listarClimaReportes('comp-1');
    const reqLista = http.expectOne('/api/v1/commitments/comp-1/clima-reportes');
    expect(reqLista.request.method).toBe('GET');
    reqLista.flush({
      items: [
        {
          id: 'v-1',
          documentoId: 'doc-1',
          codigo: 'RED-2026-001',
          titulo: 'Reporte de noviembre',
          fecha: '2026-11-15',
          tipo: 'clima_social_general',
          tipoNombre: 'Clima social general',
          nivelRiesgo: 'medio',
          urlPdf: null,
          enlace: 'https://ejemplo.pe/reporte.pdf',
          resumen: 'Resumen',
          creadoPor: 'u-1',
          creadoEn: '2026-11-16T10:00:00Z',
        },
      ],
      total: 1,
    });
    const reportes = await lista;
    expect(reportes).toHaveLength(1);
    expect(reportes[0].id).toBe('v-1');
    expect(reportes[0].documentoId).toBe('doc-1');
    expect(reportes[0].nivelRiesgo).toBe('medio');

    const vinculado = servicio.vincularClimaReporte('comp-1', 'doc-2');
    const reqVincular = http.expectOne('/api/v1/commitments/comp-1/clima-reportes');
    expect(reqVincular.request.method).toBe('POST');
    expect(reqVincular.request.body).toEqual({ documentoId: 'doc-2' });
    reqVincular.flush({
      id: 'v-2',
      documentoId: 'doc-2',
      codigo: 'RED-2026-002',
      titulo: 'Reporte de diciembre',
      fecha: '2026-12-15',
      tipo: 'clima_social_focalizado',
      nivelRiesgo: 'alto',
    });
    const nuevo = await vinculado;
    expect(nuevo.id).toBe('v-2');
    expect(nuevo.nivelRiesgo).toBe('alto');

    const desvinculado = servicio.desvincularClimaReporte('comp-1', 'v-2', 'Duplicado');
    const reqDesvincular = http.expectOne(
      (peticion) =>
        peticion.url.startsWith('/api/v1/commitments/comp-1/clima-reportes/v-2') &&
        peticion.method === 'DELETE',
    );
    expect(reqDesvincular.request.urlWithParams).toContain('motivo=Duplicado');
    reqDesvincular.flush({ ok: true });
    await desvinculado;
  });

  it('buscarReportesClima consulta ambos tipos de clima social y fusiona sin duplicados', async () => {
    const promesa = servicio.buscarReportesClima('noviembre');
    const peticiones = http.match(
      (peticion) =>
        peticion.url.startsWith('/api/v1/documents') &&
        peticion.url.includes('q=noviembre'),
    );
    expect(peticiones).toHaveLength(2);
    expect(peticiones.some((req) => req.request.url.includes('tipo=clima_social_general'))).toBe(
      true,
    );
    expect(
      peticiones.some((req) => req.request.url.includes('tipo=clima_social_focalizado')),
    ).toBe(true);
    for (const req of peticiones) {
      req.flush({
        items: [
          {
            id: 'doc-1',
            codigo: 'RED-2026-001',
            titulo: 'Reporte de noviembre',
            fecha: '2026-11-15',
            tipo: 'clima_social_general',
          },
        ],
      });
    }
    const documentos = await promesa;
    expect(documentos).toHaveLength(1);
    expect(documentos[0].id).toBe('doc-1');
  });
});
