import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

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
