import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import type { ActorDirectorio } from '../directorio/directorio.mapeo';
import { VinculoActoresComponent } from './vinculo-actores.component';

function montar() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(VinculoActoresComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.detectChanges();
  return fixture;
}

async function flushLista(
  http: HttpTestingController,
  items: readonly Record<string, unknown>[] = [],
): Promise<void> {
  http.expectOne('/api/v1/commitments/comp-1/actores').flush({ items });
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function esperarDebounce(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 340));
}

describe('VinculoActoresComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('busca con debounce por nombre/organización y vincula al elegir un resultado', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http);

    let cambios = 0;
    componente.cambio.subscribe(() => {
      cambios += 1;
    });

    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector<HTMLInputElement>('#actor-buscar');
    expect(input).not.toBeNull();
    input!.value = 'comunidad';
    input!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    http.expectNone((req) => req.url.includes('/v1/actors/buscar'));
    await esperarDebounce();

    const reqBuscar = http.expectOne((req) => req.url.includes('/api/v1/actors/buscar'));
    expect(reqBuscar.request.method).toBe('GET');
    expect(reqBuscar.request.params.get('q')).toBe('comunidad');
    expect(reqBuscar.request.params.get('limite')).toBe('20');
    reqBuscar.flush({
      items: [
        {
          actorUid: 'u-1',
          nombre: 'Comunidad Local',
          abreviatura: 'CL',
          tipo: 'Actor',
          tipoActor: 'Actor social',
          organizacion: 'Federación',
          esOspa: false,
          activo: true,
        },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(componente.resultados()).toHaveLength(1);
    expect(host.textContent).toContain('Comunidad Local');
    expect(host.textContent).toContain('Federación');

    const vinculando = componente.elegirActor(componente.resultados()[0]);
    const reqVincular = http.expectOne('/api/v1/commitments/comp-1/actores');
    expect(reqVincular.request.method).toBe('POST');
    expect(reqVincular.request.body).toMatchObject({
      actorId: 'u-1',
      rol: 'actor_local',
      posicion: 'neutral',
      esPuntoFocal: false,
    });
    reqVincular.flush({
      actor: {
        id: 'v-1',
        actorId: 'u-1',
        actorNombre: 'Comunidad Local',
        tipo: 'Actor social',
        posicion: 'neutral',
        esPuntoFocal: false,
      },
    });
    await vinculando;

    expect(componente.actores()).toHaveLength(1);
    expect(componente.busqueda()).toBe('');
    expect(componente.resultados()).toHaveLength(0);
    expect(cambios).toBe(1);
  });

  it('muestra la tabla con nombre, tipo, posición y punto focal y actualiza con PATCH', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http, [
      {
        id: 'v-1',
        actorId: 'u-1',
        actorNombre: 'Comunidad Local',
        tipo: 'Actor social',
        tipoActor: 'Actor social',
        cargo: 'Presidente',
        rolFuncional: 'Decisor Principal',
        organizacion: 'Federación',
        rol: 'actor_local',
        posicion: 'neutral',
        esPuntoFocal: false,
        expectativaConfianza: 'media',
        nota: 'Nota inicial',
      },
    ]);

    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('table')).not.toBeNull();
    expect(host.textContent).toContain('Nombre');
    expect(host.textContent).toContain('Tipo');
    expect(host.textContent).toContain('Posición');
    expect(host.textContent).toContain('Punto focal');
    expect(host.textContent).toContain('Actor social');
    expect(host.textContent).toContain('Presidente');
    expect(host.textContent).toContain('Decisor Principal');

    let cambios = 0;
    componente.cambio.subscribe(() => {
      cambios += 1;
    });
    const actor = componente.actores()[0];

    componente.actualizarPosicion(actor, { target: { value: 'a_favor' } } as unknown as Event);
    const reqPos = http.expectOne('/api/v1/commitments/comp-1/actores/v-1');
    expect(reqPos.request.method).toBe('PATCH');
    expect(reqPos.request.body).toEqual({ posicion: 'a_favor' });
    reqPos.flush({
      id: 'v-1',
      actorId: 'u-1',
      actorNombre: 'Comunidad Local',
      tipo: 'Actor social',
      posicion: 'a_favor',
      esPuntoFocal: false,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(componente.actores()[0].posicion).toBe('a_favor');

    componente.alternarPuntoFocal(componente.actores()[0], {
      target: { checked: true },
    } as unknown as Event);
    const reqFocal = http.expectOne('/api/v1/commitments/comp-1/actores/v-1');
    expect(reqFocal.request.method).toBe('PATCH');
    expect(reqFocal.request.body).toEqual({ esPuntoFocal: true });
    reqFocal.flush({
      id: 'v-1',
      actorId: 'u-1',
      actorNombre: 'Comunidad Local',
      tipo: 'Actor social',
      posicion: 'a_favor',
      esPuntoFocal: true,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(componente.actores()[0].esPuntoFocal).toBe(true);

    componente.actualizarExpectativa(componente.actores()[0], {
      target: { value: 'alta' },
    } as unknown as Event);
    const reqExpectativa = http.expectOne('/api/v1/commitments/comp-1/actores/v-1');
    expect(reqExpectativa.request.body).toEqual({ expectativaConfianza: 'alta' });
    reqExpectativa.flush({
      id: 'v-1',
      actorId: 'u-1',
      actorNombre: 'Comunidad Local',
      tipo: 'Actor social',
      posicion: 'a_favor',
      esPuntoFocal: true,
      expectativaConfianza: 'alta',
      nota: 'Nota inicial',
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    componente.actualizarNota(componente.actores()[0], {
      target: { value: 'Solicita reunión' },
    } as unknown as Event);
    const reqNota = http.expectOne('/api/v1/commitments/comp-1/actores/v-1');
    expect(reqNota.request.body).toEqual({ nota: 'Solicita reunión' });
    reqNota.flush({
      id: 'v-1',
      actorId: 'u-1',
      actorNombre: 'Comunidad Local',
      tipo: 'Actor social',
      posicion: 'a_favor',
      esPuntoFocal: true,
      expectativaConfianza: 'alta',
      nota: 'Solicita reunión',
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(cambios).toBe(4);
    expect(componente.actores()[0].nota).toBe('Solicita reunión');
  });

  it('en solo lectura oculta el buscador y desvincular, y deshabilita los controles', async () => {
    const fixture = montar();
    fixture.componentRef.setInput('soloLectura', true);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http, [
      {
        id: 'v-1',
        actorId: 'u-1',
        actorNombre: 'Comunidad Local',
        tipo: 'Actor social',
        posicion: 'neutral',
        esPuntoFocal: true,
      },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#actor-buscar')).toBeNull();
    expect(host.textContent).not.toContain('Crear actor');
    expect(host.textContent).not.toContain('Desvincular');
    expect(host.textContent).toContain('Comunidad Local');
    expect(host.querySelector<HTMLSelectElement>('.actor-posicion')?.disabled).toBe(true);
    expect(
      host.querySelector<HTMLInputElement>('.actor-focal-check')?.disabled,
    ).toBe(true);
  });

  it('informa cuando la búsqueda no encuentra coincidencias', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http);

    componente.alEscribirBusqueda({ target: { value: 'inexistente' } } as unknown as Event);
    await esperarDebounce();
    http.expectOne((req) => req.url.includes('/v1/actors/buscar')).flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(componente.sinResultados()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Sin coincidencias',
    );
  });

  it('muestra el error FEATURE_DISABLED al vincular', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http);

    componente.alEscribirBusqueda({ target: { value: 'comunidad' } } as unknown as Event);
    await esperarDebounce();
    http.expectOne((req) => req.url.includes('/v1/actors/buscar')).flush({
      items: [{ actorUid: 'u-1', nombre: 'Comunidad Local', tipo: 'Actor' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const vinculando = componente.elegirActor(componente.resultados()[0]);
    const req = http.expectOne('/api/v1/commitments/comp-1/actores');
    req.flush(
      { detail: 'La extensión «vinculo_actores» está deshabilitada.', code: 'FEATURE_DISABLED' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await vinculando;
    expect(componente.error()).toContain('deshabilitada');
  });

  it('desvincula con DELETE lógico y emite cambio', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http, [
      { id: 'v-1', actorId: 'u-1', actorNombre: 'Comunidad', posicion: 'neutral' },
    ]);

    let cambios = 0;
    componente.cambio.subscribe(() => {
      cambios += 1;
    });

    const desvinculando = componente.desvincular(componente.actores()[0]);
    const reqDelete = http.expectOne('/api/v1/commitments/comp-1/actores/v-1');
    expect(reqDelete.request.method).toBe('DELETE');
    reqDelete.flush({ ok: true });
    await desvinculando;

    expect(componente.actores()).toHaveLength(0);
    expect(cambios).toBe(1);
  });

  it('abre el modal de alta y vincula automáticamente el actor creado', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await flushLista(http);

    componente.abrirAltaActor();
    expect(componente.nuevoActorAbierto()).toBe(true);

    const creado = {
      id: 'u-nuevo',
      nombre: 'Nueva Organización',
      abreviatura: null,
      naturaleza: 'Organización',
      tipo: 'Actor social',
      funcion: null,
      posicionamiento: null,
      cargo: null,
      nivelGobierno: null,
      categoria: null,
      region: null,
      distrito: null,
      organizacionAncla: null,
      validado: false,
      activo: true,
      clasificacion: 1,
      perfil: null,
    } as ActorDirectorio;
    const vinculando = componente.alCrearActor(creado);
    expect(componente.nuevoActorAbierto()).toBe(false);

    const reqVincular = http.expectOne('/api/v1/commitments/comp-1/actores');
    expect(reqVincular.request.body).toMatchObject({ actorId: 'u-nuevo' });
    reqVincular.flush({
      actor: {
        id: 'v-2',
        actorId: 'u-nuevo',
        actorNombre: 'Nueva Organización',
        tipo: 'Actor social',
        posicion: 'neutral',
        esPuntoFocal: false,
      },
    });
    await vinculando;

    expect(componente.actores()).toHaveLength(1);
    expect(componente.actores()[0].nombre).toBe('Nueva Organización');
  });
});