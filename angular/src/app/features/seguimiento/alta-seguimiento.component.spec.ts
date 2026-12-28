import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { AltaSeguimientoComponent } from './alta-seguimiento.component';

function montar(clase: 'accion_sensible' | 'multisectorial') {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(AltaSeguimientoComponent);
  fixture.componentRef.setInput('clase', clase);
  fixture.detectChanges();
  return fixture;
}

describe('AltaSeguimientoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('crea una acción sensible con unidad y cadencia en días', async () => {
    const fixture = montar('accion_sensible');
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/catalogs').flush({ unidades: [{ valor: 'DCI', etiqueta: 'DCI' }] });

    componente.accion.set('Acción sensible de prueba');
    componente.unidad.set('DCI');
    componente.cadenciaDias.set(14);
    componente.madurezProbatoria.set('verbal');

    let creado = false;
    componente.creado.subscribe(() => (creado = true));
    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.clase).toBe('accion_sensible');
    expect(req.request.body.accion).toBe('Acción sensible de prueba');
    expect(req.request.body.unidad).toBe('DCI');
    expect(req.request.body.cadenciaDias).toBe(14);
    expect(req.request.body.madurezProbatoria).toBe('verbal');
    req.flush({ compromiso: { id: 'comp-2' } });
    await promesa;
    expect(creado).toBe(true);
  });

  it('envía extensiones internas cuando el flag de flujo interno está activo', async () => {
    const fixture = montar('accion_sensible');
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [
        { clave: 'flujo_interno', activo: true },
        { clave: 'percepcion_actores', activo: true },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs').flush({ unidades: [{ valor: 'DCI', etiqueta: 'DCI' }] });

    componente.accion.set('Acción sensible con extensiones');
    componente.unidad.set('DCI');
    componente.respaldoDirectivo.set('alta_direccion');
    componente.requerimientoOficio.set('OFICIO-1');
    componente.requerimientoFecha.set('2026-12-20');
    componente.requerimientoDestinatario.set('Dirección');
    componente.causaRaiz.set('Falta de presupuesto');
    componente.medidaPreventiva.set('Asignar partida');
    componente.riesgoRecurrencia.set('alto');
    componente.proximaRevisionRecurrencia.set('2027-01-20');
    componente.resultadosIntangibles.set('Confianza recuperada');
    componente.evidenciaRecepcionSocial.set('Acta de reunión');
    componente.expectativaConfianza.set('media');
    componente.percepcionActores.set('favorable');
    componente.percepcionActoresNota.set('Buena recepción');
    componente.legitimidadTerritorial.set('alta');

    const promesa = componente.guardar();
    const req = http.expectOne('/api/v1/commitments');
    expect(req.request.body).toMatchObject({
      respaldoDirectivo: 'alta_direccion',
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
    req.flush({ compromiso: { id: 'comp-3' } });
    await promesa;
  });

  it('oculta las extensiones internas si el flag de flujo interno está apagado', async () => {
    const fixture = montar('accion_sensible');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [{ clave: 'flujo_interno', activo: false }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs').flush({ unidades: [] });

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Extensiones internas OAIPCS',
    );
  });

  it('no oculta las extensiones internas por el flag de enlaces externos', async () => {
    const fixture = montar('accion_sensible');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [
        { clave: 'flujo_interno', activo: true },
        { clave: 'enlaces_externos', activo: false },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs').flush({ unidades: [] });

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Extensiones internas OAIPCS',
    );
  });

  it('presenta las extensiones internas como plegable cerrado por defecto', async () => {
    const fixture = montar('accion_sensible');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/feature-flags').flush({
      flags: [{ clave: 'flujo_interno', activo: true }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    http.expectOne('/api/v1/catalogs').flush({ unidades: [] });

    const host = fixture.nativeElement as HTMLElement;
    const plegable = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Extensiones internas OAIPCS'),
    );
    expect(plegable).toBeDefined();
    expect(plegable?.hasAttribute('open')).toBe(false);
  });

  it('exige mesa para un compromiso multisectorial', async () => {
    const fixture = montar('multisectorial');
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/catalogs').flush({ unidades: [] });
    http.expectOne((req) => req.url.startsWith('/api/v1/mesas')).flush({ items: [] });

    componente.accion.set('Compromiso multisectorial');
    await componente.guardar();
    http.expectNone('/api/v1/commitments');
    expect(componente.error()).toContain('mesa');
  });
});
