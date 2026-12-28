import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { IaChatComponent } from './ia-chat.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(IaChatComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('clase', 'compromiso');
  fixture.componentRef.setInput('version', 3);
  fixture.detectChanges();
  return fixture;
}

function respuestaIa() {
  return {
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
      {
        campo: 'climaSocial',
        valorAnterior: null,
        valorPropuesto: 'tension_latente',
        requiereFuente: true,
        bloqueado: false,
      },
    ],
    modelo: 'determinista',
  };
}

describe('IaChatComponent: aplicar propuesta', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('omite los campos vacíos en lugar de enviar null', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.instruccion.set('Actualiza con la relatoría');
    const generando = componente.generar();
    const reqGenerar = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas');
    reqGenerar.flush(respuestaIa());
    await generando;

    componente.seleccion.set(new Set(['descripcionActual']));
    const aplicando = componente.aplicar();
    const reqAplicar = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas/ia-1/aplicar');
    const cuerpo = reqAplicar.request.body as Record<string, unknown>;
    expect(cuerpo['camposAprobados']).toEqual(['descripcionActual']);
    expect(cuerpo['fuenteTipo']).toBeUndefined();
    expect(cuerpo['fuenteActualizacion']).toBeUndefined();
    expect(cuerpo['documentoFuenteId']).toBeUndefined();
    expect(cuerpo['madurezProbatoria']).toBeUndefined();
    expect(cuerpo['climaSocial']).toBeUndefined();
    expect(cuerpo['nota']).toBeUndefined();
    expect(cuerpo['version']).toBe(3);
    reqAplicar.flush({
      ok: true,
      propuestaId: 'ia-1',
      compromiso: { id: 'comp-1', version: 4 },
      actualizacion: { id: 'corte-4', version: 4 },
      sinCambios: false,
      idempotente: false,
    });
    await aplicando;
  });

  it('envía solo los campos explícitamente seleccionados o completados', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.instruccion.set('Actualiza');
    const generando = componente.generar();
    http.expectOne('/api/v1/commitments/comp-1/ia/propuestas').flush(respuestaIa());
    await generando;

    componente.seleccion.set(new Set(['descripcionActual', 'climaSocial']));
    componente.fuenteTipo.set('relatoria');
    componente.fuenteActualizacion.set('Relatoría 20-12-2026');
    componente.documentoFuenteId.set('11111111-1111-1111-1111-111111111111');
    componente.nota.set('Aplicado desde propuesta IA aprobada');

    const aplicando = componente.aplicar();
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas/ia-1/aplicar');
    const cuerpo = req.request.body as Record<string, unknown>;
    expect(cuerpo['climaSocial']).toBe('tension_latente');
    expect(cuerpo['fuenteTipo']).toBe('relatoria');
    expect(cuerpo['fuenteActualizacion']).toBe('Relatoría 20-12-2026');
    expect(cuerpo['documentoFuenteId']).toBe('11111111-1111-1111-1111-111111111111');
    expect(cuerpo['nota']).toBe('Aplicado desde propuesta IA aprobada');
    expect(cuerpo['madurezProbatoria']).toBeUndefined();
    req.flush({
      ok: true,
      propuestaId: 'ia-1',
      compromiso: { id: 'comp-1', version: 4 },
      actualizacion: { id: 'corte-4', version: 4 },
      sinCambios: false,
      idempotente: false,
    });
    await aplicando;
  });

  it('genera propuestas de hito cuando recibe hitoId', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    fixture.componentRef.setInput('hitoId', 'hito-1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);

    componente.instruccion.set('Actualiza el hito');
    const generando = componente.generar();
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas');
    expect(req.request.body.tipo).toBe('hito');
    expect(req.request.body.hitoId).toBe('hito-1');
    req.flush({
      propuestaId: 'ia-hito',
      tipo: 'hito',
      politicaFuente: { clase: 'compromiso', requiereFuente: true, mensaje: 'Exige fuente' },
      propuestas: [],
      modelo: 'determinista',
    });
    await generando;
  });
});
