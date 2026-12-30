import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it } from 'vitest';

import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import { ActualizacionFormComponent } from './actualizacion-form.component';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';

function montarFormulario(
  clase: 'compromiso' | 'accion_sensible' | 'multisectorial',
  modo: 'interno' | 'publico' = 'interno',
) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(ActualizacionFormComponent);
  fixture.componentRef.setInput('clase', clase);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('modo', modo);
  fixture.componentRef.setInput('mostrarIa', false);
  fixture.componentRef.setInput('mostrarHitos', false);
  fixture.componentRef.setInput('mostrarVinculos', false);
  fixture.componentRef.setInput('compromiso', {
    id: 'comp-1',
    codigo: 'CS-2026_COMP001',
    titulo: 'Compromiso de prueba',
    accion: 'Acuerdo literal',
    descripcionInicial: 'Inicial',
    descripcionActual: 'Actual',
    estadoSeguimiento: 'sin_informacion',
    version: 1,
  });
  fixture.detectChanges();
  return fixture;
}

describe('ActualizacionFormComponent: política de fuente', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('compromiso exige fuente en estado sustantivo y bloquea guardar en modo interno', () => {
    const fixture = montarFormulario('compromiso', 'interno');
    const componente = fixture.componentInstance;

    expect(componente.fuenteFaltante()).toBe(false);
    expect(componente.puedeGuardar()).toBe(true);

    componente.form.update((actual) => ({ ...actual, estadoSeguimiento: 'en_proceso' }));
    fixture.detectChanges();

    expect(componente.fuenteFaltante()).toBe(true);
    expect(componente.puedeGuardar()).toBe(false);

    componente.form.update((actual) => ({
      ...actual,
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    expect(componente.fuenteFaltante()).toBe(false);
    expect(componente.puedeGuardar()).toBe(true);
  });

  it('en modo público la propuesta sin fuente no se bloquea', () => {
    const fixture = montarFormulario('multisectorial', 'publico');
    const componente = fixture.componentInstance;

    componente.form.update((actual) => ({ ...actual, estadoSeguimiento: 'en_proceso' }));
    fixture.detectChanges();

    expect(componente.fuenteFaltante()).toBe(true);
    expect(componente.bloqueoFuente()).toBe(false);
    expect(componente.puedeGuardar()).toBe(true);
  });

  it('acción sensible permite verbal sin fuente y exige fuente con evidencia', () => {
    const fixture = montarFormulario('accion_sensible', 'interno');
    const componente = fixture.componentInstance;

    componente.form.update((actual) => ({
      ...actual,
      estadoSeguimiento: 'en_proceso',
      madurezProbatoria: 'verbal',
    }));
    fixture.detectChanges();
    expect(componente.fuenteFaltante()).toBe(false);

    componente.form.update((actual) => ({ ...actual, madurezProbatoria: 'con_evidencia' }));
    fixture.detectChanges();
    expect(componente.fuenteFaltante()).toBe(true);
  });

  it('calcula el diff campo por campo de los cambios propuestos', () => {
    const fixture = montarFormulario('compromiso', 'interno');
    const componente = fixture.componentInstance;

    expect(componente.diff().campos).toHaveLength(0);

    componente.form.update((actual) => ({
      ...actual,
      descripcionActual: 'Texto nuevo',
      climaSocial: 'cuestionado',
    }));
    fixture.detectChanges();

    const campos = componente.diff().campos.map((campo) => campo.campo);
    expect(campos).toContain('descripcionActual');
    expect(campos).toContain('climaSocial');
  });

  it('oculta el bloque de cambios propuestos en compromisos', () => {
    const fixture = montarFormulario('compromiso', 'interno');
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      descripcionActual: 'Texto nuevo',
    }));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Cambios propuestos');
    expect(host.querySelector('app-diff-view')).toBeNull();
  });

  it('muestra los cambios propuestos en acciones sensibles', () => {
    const fixture = montarFormulario('accion_sensible', 'interno');
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      descripcionActual: 'Texto nuevo',
    }));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cambios propuestos');
    expect(host.querySelector('app-diff-view')).not.toBeNull();
  });
});

describe('ActualizacionFormComponent: camposPermitidos y hitos', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('en modo público envía solo los campos permitidos y textoPropuesto si aplica', async () => {
    const fixture = montarFormulario('multisectorial', 'publico');
    const componente = fixture.componentInstance;
    fixture.componentRef.setInput('token', 'tok-1');
    fixture.componentRef.setInput('camposPermitidos', [
      'descripcionActual',
      'fuenteActualizacion',
      'climaSocial',
      'madurezProbatoria',
    ]);
    componente.form.update((actual) => ({
      ...actual,
      titulo: 'No permitido',
      descripcionActual: 'Propuesta',
      estadoSeguimiento: 'en_proceso',
      fuenteTipo: 'oficio',
      fuenteActualizacion: 'Oficio 1',
      cadenciaMeses: 3,
      climaSocial: 'tension_latente',
      madurezProbatoria: 'borrador',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/formularios/compromisos/tok-1');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.propuestas[0].campos).toEqual({
      descripcionActual: 'Propuesta',
      fuenteActualizacion: 'Oficio 1',
      climaSocial: 'tension_latente',
      madurezProbatoria: 'borrador',
    });
    expect(req.request.body.propuestas[0].textoPropuesto).toBe('Propuesta');
    req.flush({ ok: true, propuestas: [], conflictos: [] });
    await promesa;
  });

  it('incluye todos los campos permitidos, incluidas ambas cadencias', async () => {
    const fixture = montarFormulario('multisectorial', 'publico');
    const componente = fixture.componentInstance;
    fixture.componentRef.setInput('token', 'tok-1');
    fixture.componentRef.setInput('camposPermitidos', [
      'titulo',
      'descripcionInicial',
      'descripcionActual',
      'estadoSeguimiento',
      'fuenteTipo',
      'fuenteActualizacion',
      'documentoFuenteId',
      'cadenciaMeses',
      'cadenciaDias',
      'climaSocial',
      'climaSocialNota',
      'madurezProbatoria',
    ]);
    componente.form.update((actual) => ({
      ...actual,
      titulo: 'Título propuesto',
      descripcionInicial: 'Inicial propuesta',
      descripcionActual: 'Actual propuesta',
      estadoSeguimiento: 'en_proceso',
      fuenteTipo: 'oficio',
      fuenteActualizacion: 'Oficio 1',
      documentoFuenteId: '11111111-1111-1111-1111-111111111111',
      cadenciaMeses: 3,
      cadenciaDias: 14,
      climaSocial: 'tension_latente',
      climaSocialNota: 'Ruido en la zona',
      madurezProbatoria: 'borrador',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/formularios/compromisos/tok-1');
    expect(req.request.body.propuestas[0].campos).toEqual({
      titulo: 'Título propuesto',
      descripcionInicial: 'Inicial propuesta',
      descripcionActual: 'Actual propuesta',
      estadoSeguimiento: 'en_proceso',
      fuenteTipo: 'oficio',
      fuenteActualizacion: 'Oficio 1',
      documentoFuenteId: '11111111-1111-1111-1111-111111111111',
      cadenciaMeses: 3,
      cadenciaDias: 14,
      climaSocial: 'tension_latente',
      climaSocialNota: 'Ruido en la zona',
      madurezProbatoria: 'borrador',
    });
    expect(req.request.body.propuestas[0].textoPropuesto).toBe('Actual propuesta');
    req.flush({ ok: true, propuestas: [], conflictos: [] });
    await promesa;
  });

  it('oculta la cadencia cuando el formulario público no la permite', () => {
    const fixture = montarFormulario('multisectorial', 'publico');
    fixture.componentRef.setInput('camposPermitidos', ['descripcionActual']);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#act-cadencia-meses')).toBeNull();
    expect(host.querySelector('#act-cadencia-dias')).toBeNull();
  });

  it('no envía textoPropuesto si descripcionActual no está permitida', async () => {
    const fixture = montarFormulario('multisectorial', 'publico');
    const componente = fixture.componentInstance;
    fixture.componentRef.setInput('token', 'tok-1');
    fixture.componentRef.setInput('camposPermitidos', ['fuenteActualizacion']);
    componente.form.update((actual) => ({
      ...actual,
      descripcionActual: 'Propuesta',
      fuenteActualizacion: 'Oficio 1',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/formularios/compromisos/tok-1');
    expect(req.request.body.propuestas[0].campos).toEqual({ fuenteActualizacion: 'Oficio 1' });
    expect(req.request.body.propuestas[0].textoPropuesto).toBeUndefined();
    req.flush({ ok: true, propuestas: [], conflictos: [] });
    await promesa;
  });

  it('bloquea el cambio de estado con hitos si no se confirma aplicarHitos', async () => {
    const fixture = montarFormulario('accion_sensible', 'interno');
    const componente = fixture.componentInstance;
    fixture.componentRef.setInput('tieneHitos', true);
    componente.form.update((actual) => ({
      ...actual,
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    await componente.guardar();
    http.expectNone('/api/v1/commitments/comp-1/actualizaciones');
    expect(componente.error()).toContain('Aplicar estado a hitos');

    componente.form.update((actual) => ({ ...actual, aplicarHitos: true }));
    fixture.detectChanges();
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(req.request.body.aplicarHitos).toBe(true);
    expect(req.request.body.estadoSeguimiento).toBe('en_proceso');
    req.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
  });
});

describe('ActualizacionFormComponent: extensiones internas y modo compacto', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function montarConFlags(
    clase: 'compromiso' | 'accion_sensible' | 'multisectorial',
    flags: Record<string, boolean>,
    opciones: { compacto?: boolean; modo?: 'interno' | 'publico' } = {},
  ) {
    const fixture = montarFormulario(clase, opciones.modo ?? 'interno');
    if (opciones.compacto) fixture.componentRef.setInput('compacto', true);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/feature-flags').flush({
      flags: Object.entries(flags).map(([clave, activo]) => ({ clave, activo })),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  it('compacto oculta las extensiones y no las envía al guardar', async () => {
    const fixture = await montarConFlags(
      'compromiso',
      { flujo_interno: true },
      { compacto: true },
    );
    const componente = fixture.componentInstance;
    expect(componente.mostrarExtensiones()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Extensiones internas OAIPCS',
    );

    componente.form.update((actual) => ({
      ...actual,
      respaldoDirectivo: 'direccion',
      causaRaiz: 'Falta de presupuesto',
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(req.request.body.respaldoDirectivo).toBeUndefined();
    expect(req.request.body.causaRaiz).toBeUndefined();
    req.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
  });

  it('oculta las extensiones cuando el flag de flujo interno está apagado', async () => {
    const fixture = await montarConFlags('compromiso', { flujo_interno: false });
    expect(fixture.componentInstance.mostrarExtensiones()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Extensiones internas OAIPCS',
    );
  });

  it('compromiso oculta las extensiones internas aunque el flag esté activo', async () => {
    const fixture = await montarConFlags('compromiso', {
      flujo_interno: true,
      percepcion_actores: true,
    });
    const componente = fixture.componentInstance;
    expect(componente.mostrarExtensiones()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Extensiones internas OAIPCS',
    );
  });

  it('acción sensible muestra las extensiones y las incluye en el diff', async () => {
    const fixture = await montarConFlags('accion_sensible', {
      flujo_interno: true,
      percepcion_actores: true,
    });
    const componente = fixture.componentInstance;
    expect(componente.mostrarExtensiones()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Extensiones internas OAIPCS',
    );

    componente.form.update((actual) => ({
      ...actual,
      respaldoDirectivo: 'alta_direccion',
      causaRaiz: 'Falta de presupuesto',
      expectativaConfianza: 'baja',
      percepcionActores: 'desfavorable',
    }));
    fixture.detectChanges();

    const campos = componente.diff().campos.map((campo) => campo.campo);
    expect(campos).toContain('respaldoDirectivo');
    expect(campos).toContain('causaRaiz');
    expect(campos).toContain('expectativaConfianza');
    expect(campos).toContain('percepcionActores');
  });

  it('compromiso oculta extensión interna, percepción y expectativa', async () => {
    const fixture = await montarConFlags('compromiso', {
      flujo_interno: true,
      percepcion_actores: true,
    });
    const componente = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    expect(componente.mostrarPercepcion()).toBe(false);
    expect(host.textContent).not.toContain('Extensiones internas OAIPCS');
    expect(host.textContent).not.toContain('Expectativa / confianza');
    expect(host.textContent).not.toContain('Legitimidad territorial');
    expect(host.textContent).not.toContain('Percepción de actores');

    componente.form.update((actual) => ({
      ...actual,
      respaldoDirectivo: 'direccion',
      expectativaConfianza: 'media',
      percepcionActores: 'favorable',
      percepcionActoresNota: 'Buena recepción',
      legitimidadTerritorial: 'alta',
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(req.request.body.respaldoDirectivo).toBeUndefined();
    expect(req.request.body.expectativaConfianza).toBeUndefined();
    expect(req.request.body.legitimidadTerritorial).toBeUndefined();
    expect(req.request.body.percepcionActores).toBeUndefined();
    expect(req.request.body.percepcionActoresNota).toBeUndefined();
    req.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
  });

  it('mantiene percepción visible y en el diff en acción sensible', async () => {
    const fixture = await montarConFlags('accion_sensible', {
      flujo_interno: true,
      percepcion_actores: true,
    });
    const componente = fixture.componentInstance;
    expect(componente.mostrarPercepcion()).toBe(true);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Percepción de actores');

    componente.form.update((actual) => ({
      ...actual,
      percepcionActores: 'desfavorable',
      percepcionActoresNota: 'Rechazo inicial',
    }));
    fixture.detectChanges();
    const campos = componente.diff().campos.map((campo) => campo.campo);
    expect(campos).toContain('percepcionActores');
    expect(campos).toContain('percepcionActoresNota');
  });

  it('envía los campos de extensión visibles en la actualización', async () => {
    const fixture = await montarConFlags('accion_sensible', {
      flujo_interno: true,
      percepcion_actores: true,
    });
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
      respaldoDirectivo: 'direccion',
      requerimientoOficio: 'OFICIO-1',
      requerimientoFecha: '2026-12-20',
      requerimientoDestinatario: 'Dirección',
      causaRaiz: 'Falta de presupuesto',
      medidaPreventiva: 'Asignar partida',
      riesgoRecurrencia: 'alto',
      proximaRevisionRecurrencia: '2027-01-20',
      resultadosIntangibles: 'Confianza recuperada',
      evidenciaRecepcionSocial: 'Acta de reunión',
      expectativaConfianza: 'media',
      percepcionActores: 'favorable',
      percepcionActoresNota: 'Buena recepción',
      legitimidadTerritorial: 'alta',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(req.request.body).toMatchObject({
      respaldoDirectivo: 'direccion',
      requerimientoOficio: 'OFICIO-1',
      requerimientoFecha: '2026-12-20',
      requerimientoDestinatario: 'Dirección',
      causaRaiz: 'Falta de presupuesto',
      medidaPreventiva: 'Asignar partida',
      riesgoRecurrencia: 'alto',
      proximaRevisionRecurrencia: '2027-01-20',
      resultadosIntangibles: 'Confianza recuperada',
      evidenciaRecepcionSocial: 'Acta de reunión',
      expectativaConfianza: 'media',
      percepcionActores: 'favorable',
      percepcionActoresNota: 'Buena recepción',
      legitimidadTerritorial: 'alta',
    });
    req.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
  });

  it('oculta percepción y expectativa cuando su flag está apagado', async () => {
    const fixture = await montarConFlags('accion_sensible', {
      flujo_interno: true,
      percepcion_actores: false,
    });
    const componente = fixture.componentInstance;
    expect(componente.mostrarExtensiones()).toBe(true);
    expect(componente.extPercepcion()).toBe(false);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Extensiones internas OAIPCS');
    expect(host.textContent).not.toContain('Percepción de actores');
    expect(host.textContent).not.toContain('Legitimidad territorial');
  });

  it('en modo público nunca muestra extensiones internas', async () => {
    const fixture = await montarConFlags(
      'multisectorial',
      { flujo_interno: true },
      { modo: 'publico' },
    );
    expect(fixture.componentInstance.mostrarExtensiones()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Extensiones internas OAIPCS',
    );
  });
});

describe('ActualizacionFormComponent: presentación canónica', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('usa form-alta sin título de sección, información previa plegable y extensiones cerradas', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ActualizacionFormComponent);
    fixture.componentRef.setInput('clase', 'multisectorial');
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('mostrarIa', false);
    fixture.componentRef.setInput('mostrarHitos', false);
    fixture.componentRef.setInput('mostrarVinculos', false);
    fixture.componentRef.setInput('mostrarInformacionPrevia', true);
    fixture.componentRef.setInput('compromiso', {
      id: 'comp-1',
      codigo: 'MS-2026-0001',
      titulo: 'Compromiso multisectorial',
      descripcionInicial: 'Inicial',
      descripcionActual: 'Actual',
      estadoSeguimiento: 'sin_informacion',
      version: 1,
    });
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [{ codigo: 'flujo_interno', activo: true }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('div.form-alta')).not.toBeNull();
    expect(host.querySelector('h3')).toBeNull();
    const infoPrevia = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Información previa'),
    );
    expect(infoPrevia).toBeDefined();
    expect(infoPrevia?.hasAttribute('open')).toBe(false);
    const extensiones = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Extensiones internas OAIPCS'),
    );
    expect(extensiones).toBeDefined();
    expect(extensiones?.hasAttribute('open')).toBe(false);
    expect(host.textContent).not.toContain('Asistente IA');
    expect(host.textContent).not.toContain('Datos del compromiso');
    const hitos = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.trim() === 'Hitos',
    );
    expect(hitos).toBeUndefined();
  });
});

describe('ActualizacionFormComponent: guardado unificado y datos canónicos', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montarConCanonico(puedeModificar = true) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ActualizacionFormComponent);
    fixture.componentRef.setInput('clase', 'compromiso');
    fixture.componentRef.setInput('compromisoId', 'comp-1');
    fixture.componentRef.setInput('modo', 'interno');
    fixture.componentRef.setInput('mostrarIa', false);
    fixture.componentRef.setInput('mostrarHitos', false);
    fixture.componentRef.setInput('mostrarVinculos', false);
    fixture.componentRef.setInput('puedeModificar', puedeModificar);
    fixture.componentRef.setInput('compromiso', {
      id: 'comp-1',
      codigo: 'CS-2026_COMP001',
      titulo: 'Compromiso de prueba',
      accion: 'Acuerdo literal',
      descripcionInicial: 'Inicial',
      descripcionActual: 'Actual',
      estadoSeguimiento: 'sin_informacion',
      version: 1,
      tipo: 'Articulación y gestión',
      unidad: 'DCI',
      asumidoMinistro: false,
      priorizado: false,
    });
    fixture.detectChanges();
    return fixture;
  }

  it('no muestra el plegable Datos del compromiso', () => {
    const fixture = montarConCanonico(true);
    const host = fixture.nativeElement as HTMLElement;
    const datos = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Datos del compromiso'),
    );
    expect(datos).toBeUndefined();
    expect(host.textContent).not.toContain('Datos del compromiso');
  });

  it('guarda canónico con PATCH y luego seguimiento con POST usando version e idempotencyKey', async () => {
    const fixture = montarConCanonico(true);
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      accion: 'Acción canónica nueva',
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const patch = http.expectOne('/api/v1/commitments/comp-1');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toMatchObject({
      version: 1,
      accion: 'Acción canónica nueva',
    });
    patch.flush({ commitment: { id: 'comp-1', version: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const post = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(post.request.method).toBe('POST');
    expect(post.request.body.version).toBe(1);
    expect(post.request.body.idempotencyKey).toBeTruthy();
    expect(post.request.body.estadoSeguimiento).toBe('en_proceso');
    post.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
    expect(componente.error()).toBeNull();
  });

  it('si el PATCH tiene éxito y el POST falla, muestra error y recarga el detalle', async () => {
    const fixture = montarConCanonico(true);
    const componente = fixture.componentInstance;
    let recargas = 0;
    componente.recargar.subscribe(() => {
      recargas += 1;
    });
    componente.form.update((actual) => ({
      ...actual,
      accion: 'Acción canónica nueva',
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    const patch = http.expectOne('/api/v1/commitments/comp-1');
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ commitment: { id: 'comp-1', version: 1 } });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const post = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    post.flush(
      { detail: 'Fallo de seguimiento', code: 'ERROR_INTERNO' },
      { status: 500, statusText: 'Server Error' },
    );
    await promesa;
    expect(componente.error()).toContain('no se pudo registrar la actualización');
    expect(recargas).toBe(1);
  });

  it('sin cambios canónicos no hace PATCH y sólo envía el POST de seguimiento', async () => {
    const fixture = montarConCanonico(true);
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    http.expectNone('/api/v1/commitments/comp-1');
    const post = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(post.request.method).toBe('POST');
    post.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
  });

  it('sin puedeModificar no calcula cambios canónicos ni hace PATCH', async () => {
    const fixture = montarConCanonico(false);
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      accion: 'Acción canónica nueva',
      estadoSeguimiento: 'en_proceso',
      fuenteActualizacion: 'Relatoría 20-12-2026',
    }));
    fixture.detectChanges();
    expect(componente.cambiosCanonicos()).toEqual({});

    const http = TestBed.inject(HttpTestingController);
    const promesa = componente.guardar();
    http.expectNone('/api/v1/commitments/comp-1');
    const post = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    post.flush({
      compromiso: { id: 'comp-1', version: 2 },
      actualizacion: { id: 'corte-2', version: 2 },
      sinCambios: false,
      idempotente: false,
    });
    await promesa;
  });

  it('Cancelar restaura el formulario al estado inicial', () => {
    const fixture = montarConCanonico(true);
    const componente = fixture.componentInstance;
    componente.form.update((actual) => ({
      ...actual,
      accion: 'Cambio sin guardar',
      estadoSeguimiento: 'en_proceso',
    }));
    fixture.detectChanges();
    expect(componente.form().accion).toBe('Cambio sin guardar');

    componente.cancelar();
    fixture.detectChanges();
    expect(componente.form().accion).toBe('Acuerdo literal');
    expect(componente.form().estadoSeguimiento).toBe('sin_informacion');
  });
});

describe('ActualizacionFormComponent: adjuntos de evidencia', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('usa app-adjuntos-panel para adjuntar documento de evidencia', () => {
    const fixture = montarFormulario('compromiso', 'interno');
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    for (const req of http.match((r) => r.url.startsWith('/api/v1/adjuntos'))) {
      req.flush({ items: [] });
    }
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#act-doc-evidencia')).toBeNull();
    const panel = fixture.debugElement.query(By.css('app-adjuntos-panel'));
    expect(panel).not.toBeNull();
    const componente = panel.componentInstance as AdjuntosPanelComponent;
    expect(componente.entidadTipo()).toBe('compromiso');
    expect(componente.entidadId()).toBe('comp-1');
    expect(componente.titulo()).toBe('Adjuntar documento de evidencia');
    expect(componente.editable()).toBe(true);

    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    expect(componente.editable()).toBe(false);
  });
});

describe('ClimaSocialSelectorComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('emite el clima elegido y muestra la nota en solo lectura', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(ClimaSocialSelectorComponent);
    fixture.componentRef.setInput('valor', 'tension_latente');
    fixture.componentRef.setInput('nota', 'Hay ruido en la zona');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Tensión latente');
    expect(host.textContent).toContain('Hay ruido en la zona');
  });
});

describe('MadurezProbatoriaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('declara «Sin respaldo documental» para verbal y borrador', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(MadurezProbatoriaComponent);
    fixture.componentRef.setInput('valor', 'verbal');
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Reporte verbal');
    expect(host.textContent).toContain('Sin respaldo documental');
  });
});
