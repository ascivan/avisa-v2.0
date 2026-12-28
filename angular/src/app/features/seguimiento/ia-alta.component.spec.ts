import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { IaAltaComponent, type CamposIaAlta } from './ia-alta.component';

function montar(clase: 'compromiso' | 'accion_sensible' | 'multisectorial' = 'compromiso') {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(IaAltaComponent);
  fixture.componentRef.setInput('clase', clase);
  fixture.detectChanges();
  return fixture;
}

function respuesta() {
  return {
    extraccionId: 'ex-1',
    clase: 'compromiso',
    politicaFuente: {
      clase: 'compromiso',
      requiereFuente: true,
      mensaje: 'Exige fuente verificable',
    },
    propuestas: [
      {
        campo: 'accion',
        valorAnterior: null,
        valorPropuesto: 'Entregar el informe técnico',
        diff: { resumen: 'Alta', cambios: [] },
        confianza: 'alta',
        citas: [{ texto: 'Entregar el informe técnico', fuente: 'Relatoría', documentoId: null, offset: 0 }],
        requiereFuente: true,
        sinEvidencia: false,
        bloqueado: false,
      },
      {
        campo: 'descripcionInicial',
        valorAnterior: null,
        valorPropuesto: 'Descripción extraída',
        diff: { resumen: 'Alta', cambios: [] },
        confianza: 'media',
        citas: [{ texto: 'Descripción extraída', fuente: 'Relatoría', documentoId: null, offset: 0 }],
        requiereFuente: true,
        sinEvidencia: false,
        bloqueado: false,
      },
      {
        campo: 'unidad',
        valorAnterior: null,
        valorPropuesto: 'DCI',
        diff: { resumen: 'Alta', cambios: [] },
        confianza: 'media',
        citas: [{ texto: 'DCI', fuente: 'Relatoría', documentoId: null, offset: 0 }],
        requiereFuente: true,
        sinEvidencia: false,
        bloqueado: false,
      },
    ],
    modelo: 'determinista',
    generadoEn: '2026-12-28T12:00:00.000Z',
  };
}

describe('IaAltaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('exige fuente o instrucción y no llama a la API', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    await componente.generar();
    http.expectNone('/api/v1/commitments/ia/extraer-alta');
    expect(componente.error()).toContain('fuente');
  });

  it('genera propuestas y emite los campos aprobados con la extracción', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.fuentes.set([
      { tipo: 'texto', titulo: 'Relatoría', texto: 'Entregar el informe técnico' },
    ]);
    const generando = componente.generar();
    const req = http.expectOne('/api/v1/commitments/ia/extraer-alta');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.clase).toBe('compromiso');
    expect(req.request.body.fuentes).toHaveLength(1);
    req.flush(respuesta());
    await generando;

    expect(componente.propuesta()?.extraccionId).toBe('ex-1');
    expect(componente.seleccion().size).toBe(3);

    const emitidos: CamposIaAlta[] = [];
    componente.aplicado.subscribe((evento) => emitidos.push(evento));
    componente.aplicar();

    expect(emitidos).toHaveLength(1);
    expect(emitidos[0]?.extraccionId).toBe('ex-1');
    expect(emitidos[0]?.camposAprobados).toEqual(['accion', 'descripcionInicial', 'unidad']);
    expect(emitidos[0]?.valores['accion']).toBe('Entregar el informe técnico');
    expect(emitidos[0]?.valores['unidad']).toBe('DCI');
  });

  it('respeta los campos permitidos del formulario', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('camposPermitidos', ['accion', 'descripcionInicial']);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.fuentes.set([
      { tipo: 'texto', titulo: 'Relatoría', texto: 'Entregar el informe técnico' },
    ]);
    const generando = componente.generar();
    http.expectOne('/api/v1/commitments/ia/extraer-alta').flush(respuesta());
    await generando;

    expect(componente.propuestasVisibles().map((p) => p.campo)).toEqual([
      'accion',
      'descripcionInicial',
    ]);
    expect(componente.seleccion().has('unidad')).toBe(false);
  });
});
