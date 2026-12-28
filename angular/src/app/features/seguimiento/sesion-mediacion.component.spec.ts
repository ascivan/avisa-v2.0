import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { SesionMediacionComponent } from './sesion-mediacion.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(SesionMediacionComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('conflictoId', 'conf-1');
  fixture.detectChanges();
  return fixture;
}

describe('SesionMediacionComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('carga sesiones y registra una convocatoria con posiciones y acuerdos', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion');
    reqLista.flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.fecha.set('2026-12-20');
    componente.hora.set('10:00');
    componente.lugar.set('Sala 1');
    componente.agenda.set('Revisar avance');
    componente.convocadosTexto.set('DCI\nDAM');
    componente.asistentesTexto.set('DCI');
    componente.actualizarPosicion(0, 'area', { target: { value: 'DCI' } } as unknown as Event);
    componente.actualizarPosicion(0, 'posicion', {
      target: { value: 'Avance parcial' },
    } as unknown as Event);
    componente.actualizarAcuerdo(0, 'descripcion', {
      target: { value: 'Revisar expediente' },
    } as unknown as Event);
    componente.actualizarConsentimientoForm(0, 'area', {
      target: { value: 'DCI' },
    } as unknown as Event);
    componente.actualizarConsentimientoEstado(0, {
      target: { value: 'confirmado' },
    } as unknown as Event);

    expect(componente.participacionFormulario().simetrica).toBe(false);

    const promesa = componente.crear();
    const reqCrear = http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion');
    expect(reqCrear.request.method).toBe('POST');
    expect(reqCrear.request.body.participantes).toEqual([
      { nombre: 'DCI', asistio: true },
      { nombre: 'DAM', asistio: false },
    ]);
    expect(reqCrear.request.body.posiciones[0].posicion).toBe('Avance parcial');
    expect(reqCrear.request.body.posiciones[0].areaTexto).toBe('DCI');
    expect(reqCrear.request.body.acuerdos[0].descripcion).toBe('Revisar expediente');
    expect(reqCrear.request.body.consentimientos[0].estado).toBe('confirmado');
    expect(reqCrear.request.body.consentimientos[0].areaTexto).toBe('DCI');
    reqCrear.flush({
      sesion: {
        id: 's-1',
        fecha: '2026-12-20',
        convocados: ['DCI', 'DAM'],
        asistentes: ['DCI'],
        consentimientos: [{ area: 'DCI', estado: 'confirmado' }],
      },
    });
    await promesa;

    expect(componente.sesiones()).toHaveLength(1);
    expect(componente.sesiones()[0].id).toBe('s-1');
  });

  it('actualiza el consentimiento de una sesión existente', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    const reqLista = http.expectOne('/api/v1/commitments/comp-1/sesiones-mediacion');
    reqLista.flush({
      items: [
        {
          id: 's-1',
          fecha: '2026-12-20',
          convocados: ['DCI'],
          asistentes: ['DCI'],
          consentimientos: [{ area: 'DCI', estado: 'pendiente' }],
        },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const sesion = componente.sesiones()[0];
    const promesa = componente.actualizarConsentimiento(sesion, 0, {
      target: { value: 'confirmado' },
    } as unknown as Event);
    const reqCons = http.expectOne(
      '/api/v1/commitments/comp-1/sesiones-mediacion/s-1/consentimientos',
    );
    expect(reqCons.request.method).toBe('POST');
    expect(reqCons.request.body.estado).toBe('confirmado');
    expect(reqCons.request.body.areaTexto).toBe('DCI');
    reqCons.flush({ consentimiento: { area: 'DCI', estado: 'confirmado' } });
    await promesa;
    expect(componente.sesiones()[0].consentimientos[0].estado).toBe('confirmado');
  });
});
