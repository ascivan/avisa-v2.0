import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SesionStore } from '../../core/auth/sesion.store';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { CompromisoPanelComponent } from './compromiso-panel.component';

const COMPROMISO = {
  id: 'comp-1',
  codigo: 'MD-2026-0001',
  accion: 'Acción de prueba',
  titulo: 'Título de prueba',
  tipo: 'Articulación y gestión',
  clase: 'compromiso',
  estado: 'Vigente_Pendiente',
  estadoSeguimiento: 'sin_informacion',
  version: 1,
  hitos: [],
  descripcionInicial: 'Inicial',
  descripcionActual: 'Actual',
  unidad: 'DCI',
  priorizado: false,
  asumidoMinistro: false,
  terminal: false,
  vencido: false,
};

function montar(
  flagsActivos: readonly string[] = [],
  roles: readonly string[] = [],
  compromiso: Record<string, unknown> = COMPROMISO,
) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: SesionStore, useValue: { roles: signal(roles) } },
      {
        provide: FeatureFlagsService,
        useValue: {
          activo: (codigo: string) => flagsActivos.includes(codigo),
          cargar: () => Promise.resolve(),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(CompromisoPanelComponent);
  fixture.componentRef.setInput('compromiso', compromiso);
  fixture.detectChanges();
  return fixture;
}

async function flushPendientes(
  http: HttpTestingController,
  compromiso: Record<string, unknown> = COMPROMISO,
  detalleExtra: Record<string, unknown> = {},
): Promise<void> {
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const peticiones = http.match(() => true);
    if (peticiones.length === 0) continue;
    for (const req of peticiones) {
      const url = req.request.url;
      if (url.includes('/v1/commitments/comp-1/historial')) {
        req.flush({ eventos: [], linea: [] });
      } else if (url.includes('/v1/commitments/comp-1/reportes')) {
        req.flush({ reportes: [] });
      } else if (url.includes('/v1/commitments/comp-1/clima-reportes')) {
        req.flush({ items: [], total: 0 });
      } else if (url.includes('/v1/commitments/comp-1/hitos')) {
        req.flush({ items: [] });
      } else if (url.includes('/v1/commitments/comp-1')) {
        req.flush({ commitment: compromiso, ...detalleExtra });
      } else if (url.includes('/v1/catalogs')) {
        req.flush({});
      } else if (url.includes('/v1/feature-flags')) {
        req.flush({ flags: [] });
      } else {
        req.flush({});
      }
    }
  }
}

describe('CompromisoPanelComponent: detalle deduplicado', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no muestra los formularios legacy ni extensiones duplicadas y conserva las secciones comunes', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).not.toContain('Modificar compromiso');
    expect(texto).not.toContain('Guardar cambios');
    expect(texto).not.toContain('Guardar extensiones');
    expect(texto).not.toContain('Más datos');
    expect(texto).not.toContain('Ficha completa');
    expect(texto).not.toContain('Asistente IA');
    expect(texto).not.toContain('Devolución a actores');
    expect(texto).not.toContain('Mensaje de retorno');
    expect(texto).not.toContain('Datos del compromiso');
    expect(host.querySelector('#comp-estado')).toBeNull();
    expect(host.querySelector('app-actualizacion-form')).toBeNull();
    expect(host.querySelector('app-hitos-panel')).toBeNull();
    expect(host.querySelector('app-ia-chat')).toBeNull();
    expect(host.querySelector('app-devolucion-actores')).toBeNull();
    expect(host.querySelector('app-mensaje-retorno')).toBeNull();
    expect(host.querySelector('app-tendencia-clima')).toBeNull();
    expect(texto).toContain('Historial de Clima Social');
    expect(texto).toContain('Vínculos');
    expect(host.querySelector('#historial-compromiso')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('summary')).map((s) => s.textContent?.trim()),
    ).not.toContain('Historial');
    expect(texto).toContain('Modificaciones sugeridas por el área');
    expect(texto).toContain('Contexto');
    expect(texto).toContain('Espacio de diálogo');
    expect(texto).toContain('Adjuntos del compromiso');
    const contexto = host.querySelector('[aria-labelledby="contexto-compromiso"]');
    expect(contexto?.querySelector('app-clima-reportes-historial')).not.toBeNull();
  });

  it('optimiza el historial de descripciones con etiquetas legibles', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const descripciones = host.querySelector('app-historial-puntos');
    expect(descripciones?.textContent).toContain('Descripción actual');
    expect(descripciones?.textContent).toContain('Descripción inicial');
    expect(descripciones?.textContent).not.toContain('Actual · v');
  });

  it('muestra un solo valor de descripción cuando inicial y actual coinciden', async () => {
    const igual = { ...COMPROMISO, descripcionInicial: 'Igual', descripcionActual: 'Igual' };
    const fixture = montar([], [], igual);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, igual);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const descripciones = host.querySelector('app-historial-puntos');
    expect(descripciones?.textContent).toContain('Descripción actual');
    expect(descripciones?.textContent).not.toContain('Descripción inicial');
  });

  it('no muestra el asistente IA aunque ia_chat esté activo', async () => {
    const fixture = montar(['compromisos.ia']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-ia-chat').length).toBe(0);
    const ia = Array.from(host.querySelectorAll('details')).find((detalle) =>
      detalle.querySelector('summary')?.textContent?.includes('Asistente IA'),
    );
    expect(ia).toBeUndefined();
  });

  it('no muestra la zona de IA documental en el modal de compromisos', async () => {
    const fixture = montar(['compromisos.ia']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      documentoOrigen: {
        id: 'doc-1',
        codigo: 'DOC-1',
        titulo: 'Acta de prueba',
        fecha: '2026-12-01',
      },
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-ia-documento')).toBeNull();
    expect(host.querySelector('#detalle-compromiso')).not.toBeNull();
  });
});

describe('CompromisoPanelComponent: cabecera, título y clima social', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('muestra la cabecera depurada y renombra Resumen a Detalle', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Detalle');
    expect(texto).not.toContain('Resumen');
    expect(texto).toContain('Priorizado');
    expect(texto).toContain('Última actualización');
    expect(texto).toContain('Cadencia');
    expect(texto).toContain('Región');
    expect(texto).toContain('Área / Dirección / Institución responsable');
    expect(texto).toContain('Tipo de compromiso / acción');
    expect(texto).not.toContain('Carácter');
    expect(texto).not.toContain('Clasificación del alcance');
    expect(host.querySelector('button[aria-label="Ver punto focal"]')).not.toBeNull();
    expect(host.querySelector('app-historial-puntos')).not.toBeNull();
  });

  it('codifica Priorizado con badge y despliega el punto focal con contacto', async () => {
    const fixture = montar([], [], { ...COMPROMISO, priorizado: true });
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, { ...COMPROMISO, priorizado: true }, {
      actores: [
        {
          id: 'v-1',
          actorId: 'u-1',
          actorNombre: 'Comunidad Local',
          tipo: 'Actor social',
          cargo: 'Presidente',
          esPuntoFocal: true,
          contactoEmail: 'contacto@ejemplo.pe',
          contactoTelefono: '999888777',
        },
      ],
      puntoFocalActores: [
        {
          id: 'v-1',
          actorId: 'u-1',
          actorNombre: 'Comunidad Local',
          tipo: 'Actor social',
          cargo: 'Presidente',
          esPuntoFocal: true,
          contactoEmail: 'contacto@ejemplo.pe',
          contactoTelefono: '999888777',
        },
      ],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.badge-priorizado')).not.toBeNull();
    const info = host.querySelector<HTMLButtonElement>('button[aria-label="Ver punto focal"]');
    expect(info).not.toBeNull();
    info!.click();
    fixture.detectChanges();
    const popover = host.querySelector('.punto-focal-popover');
    expect(popover).not.toBeNull();
    expect(popover!.textContent).toContain('Comunidad Local');
    expect(popover!.textContent).toContain('contacto@ejemplo.pe');
    expect(popover!.textContent).toContain('999888777');
  });

  it('permite editar el título y guarda con PATCH /v1/commitments/{id}', async () => {
    const fixture = montar([], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const boton = host.querySelector<HTMLButtonElement>('button[aria-label="Editar título"]');
    expect(boton).not.toBeNull();
    boton!.click();
    fixture.detectChanges();

    const input = host.querySelector<HTMLInputElement>('#panel-compromiso-titulo-input');
    expect(input).not.toBeNull();
    input!.value = 'Nuevo título';
    input!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const guardar = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Guardar'),
    );
    expect(guardar).toBeDefined();
    guardar!.click();

    const req = http.expectOne(
      (r) => r.url.includes('/v1/commitments/comp-1') && r.method === 'PATCH',
    );
    expect(req.request.body).toEqual({ titulo: 'Nuevo título' });
    req.flush({});
    await flushPendientes(http);
    fixture.detectChanges();
  });

  it('oculta la cadencia en no vigentes y muestra Vencido en vigentes vencidos', async () => {
    const noVigente = montar([], [], { ...COMPROMISO, estadoSeguimiento: 'cumplido' });
    const httpNoVigente = TestBed.inject(HttpTestingController);
    await flushPendientes(httpNoVigente, { ...COMPROMISO, estadoSeguimiento: 'cumplido' });
    noVigente.detectChanges();
    expect(noVigente.nativeElement.textContent).not.toContain('Cada 1 mes');

    TestBed.resetTestingModule();
    const vigente = montar([], [], {
      ...COMPROMISO,
      estadoSeguimiento: 'en_proceso',
      diasSinActualizacion: 40,
      cadenciaMeses: 1,
    });
    const httpVigente = TestBed.inject(HttpTestingController);
    await flushPendientes(httpVigente, {
      ...COMPROMISO,
      estadoSeguimiento: 'en_proceso',
      diasSinActualizacion: 40,
      cadenciaMeses: 1,
    });
    vigente.detectChanges();
    const texto = vigente.nativeElement.textContent as string;
    expect(texto).toContain('Cada 1 mes');
    expect(texto).toContain('Vencido');
  });

  it('retira Percepción de actores y muestra el bloque Actores vinculados', async () => {
    const fixture = montar(['vinculo_actores', 'percepcion_actores'], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      actores: [
        {
          id: 'v-1',
          actorId: 'u-1',
          actorNombre: 'Comunidad Local',
          tipo: 'Actor social',
          posicion: 'neutral',
          esPuntoFocal: true,
        },
      ],
      puntoFocalActores: [
        {
          id: 'v-1',
          actorId: 'u-1',
          actorNombre: 'Comunidad Local',
          tipo: 'Actor social',
          posicion: 'neutral',
          esPuntoFocal: true,
        },
      ],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).not.toContain('Percepción de actores');
    expect(host.querySelector('app-percepcion-actores')).toBeNull();
    expect(host.querySelector('app-vinculo-actores')).not.toBeNull();
    expect(texto).toContain('Actores vinculados');
    const info = host.querySelector<HTMLButtonElement>('button[aria-label="Ver punto focal"]');
    expect(info).not.toBeNull();
    info!.click();
    fixture.detectChanges();
    expect(host.querySelector('.punto-focal-popover')?.textContent).toContain('Comunidad Local');
  });

  it('crea un espacio de diálogo y lo vincula con PATCH mesaId', async () => {
    const fixture = montar([], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const componente = fixture.componentInstance;
    componente.abrirNuevoEspacio();
    componente.formularioEspacio.update((form) => ({
      ...form,
      nombre: 'Mesa nueva',
      tipoEspacio: 'mesa',
    }));
    const promesa = componente.guardarNuevoEspacio();

    const post = http.expectOne('/api/v1/commitments/espacios');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toMatchObject({ nombre: 'Mesa nueva', tipoEspacio: 'mesa' });
    post.flush({ id: 'mesa-1', codigo: 'MD-2026-0009', titulo: 'Mesa nueva' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const patch = http.expectOne(
      (r) => r.url.includes('/v1/commitments/comp-1') && r.method === 'PATCH',
    );
    expect(patch.request.body).toEqual({ mesaId: 'mesa-1' });
    patch.flush({});
    await promesa;
    await flushPendientes(http);
  });

  it('muestra Clima social en Detalle y conserva el bloque de Historial de Clima Social', async () => {
    const fixture = montar(['tendencia_clima']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      actualizaciones: [
        {
          id: 'corte-1',
          version: 1,
          estadoSeguimiento: 'en_proceso',
          climaSocial: 'tension_latente',
          climaSocialNota: 'Nota de prueba',
          creadoEn: '2026-01-10T10:00:00Z',
        },
      ],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Clima social');
    expect(texto).toContain('Historial de Clima Social');
    expect(texto).not.toContain('Nota de prueba');
    const crear = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Crear nuevo Clima Social'),
    );
    expect(crear).toBeDefined();
    expect(crear?.disabled).toBe(false);
    expect(host.querySelector('app-historial-puntos')).not.toBeNull();
    const climaChevron = Array.from(host.querySelectorAll('details')).find(
      (detalle) => detalle.querySelector('summary')?.textContent?.trim() === 'Clima social',
    );
    expect(climaChevron).toBeUndefined();
    expect(host.querySelector('app-tendencia-clima')).toBeNull();
  });

  it('muestra el Caso vinculado en la zona superior y permite cambiarlo con PATCH casoId', async () => {
    const conCaso = {
      ...COMPROMISO,
      casoId: 'caso-1',
      casoCodigo: 'CS-2026-0001',
      casoTitulo: 'Caso de prueba',
    };
    const fixture = montar([], ['administrador'], conCaso);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, conCaso, {
      caso: { id: 'caso-1', code: 'CS-2026-0001', title: 'Caso de prueba', estado: 'Abierto' },
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Caso vinculado');
    expect(texto).toContain('CS-2026-0001');
    expect(texto).toContain('Caso de prueba');
    const boton = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cambiar caso'),
    );
    expect(boton).toBeDefined();
    boton!.click();
    fixture.detectChanges();

    const inicial = http.match(
      (req) => req.url.startsWith('/api/v1/cases') && !req.url.includes('q='),
    );
    for (const req of inicial) req.flush({ items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const input = host.querySelector<HTMLInputElement>('#panel-caso-vinculo-buscar');
    expect(input).not.toBeNull();
    input!.value = 'nuevo';
    input!.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    fixture.detectChanges();

    const reqCasos = http.expectOne(
      (req) => req.url.startsWith('/api/v1/cases') && req.url.includes('q=nuevo'),
    );
    reqCasos.flush({
      items: [{ id: 'caso-2', codigo: 'CS-2026-0002', titulo: 'Caso nuevo', region: 'Lima' }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const opcion = host.querySelector<HTMLButtonElement>(
      '.panel-caso-edicion .panel-caso-opcion',
    );
    expect(opcion).not.toBeNull();
    opcion!.click();
    fixture.detectChanges();

    const guardar = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Guardar caso'),
    );
    expect(guardar).toBeDefined();
    guardar!.click();

    const patch = http.expectOne(
      (req) => req.url.includes('/v1/commitments/comp-1') && req.method === 'PATCH',
    );
    expect(patch.request.body).toEqual({ casoId: 'caso-2' });
    patch.flush({});
    await flushPendientes(http, conCaso);
    fixture.detectChanges();
  });

  it('muestra «Sin caso vinculado» cuando el compromiso no tiene caso', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Caso vinculado');
    expect(host.textContent).toContain('Sin caso vinculado');
  });

  it('muestra el error del backend al desvincular un caso obligatorio', async () => {
    const conCaso = {
      ...COMPROMISO,
      casoId: 'caso-1',
      casoCodigo: 'CS-2026-0001',
      casoTitulo: 'Caso de prueba',
    };
    const fixture = montar([], ['administrador'], conCaso);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, conCaso, {
      caso: { id: 'caso-1', code: 'CS-2026-0001', title: 'Caso de prueba', estado: 'Abierto' },
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const cambiar = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cambiar caso'),
    );
    cambiar!.click();
    fixture.detectChanges();
    for (const req of http.match((req) => req.url.startsWith('/api/v1/cases'))) {
      req.flush({ items: [] });
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const desvincular = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Desvincular caso'),
    );
    expect(desvincular).toBeDefined();
    desvincular!.click();

    const patch = http.expectOne(
      (req) => req.url.includes('/v1/commitments/comp-1') && req.method === 'PATCH',
    );
    expect(patch.request.body).toEqual({ casoId: null });
    patch.flush(
      { detail: 'El compromiso exige un caso vinculado.', code: 'INVALID_INPUT' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(host.textContent).toContain('El compromiso exige un caso vinculado.');
  });

  it('muestra el Historial de Clima Social con riesgo, fecha, tendencia y enlace al documento', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, COMPROMISO, {
      climaReportes: [
        {
          id: 'v-1',
          documentoId: 'doc-1',
          codigo: 'RED-2026-001',
          titulo: 'Reporte de noviembre',
          fecha: '2026-11-15',
          tipo: 'clima_social_general',
          tipoNombre: 'Clima social general',
          nivelRiesgo: 'bajo',
        },
        {
          id: 'v-2',
          documentoId: 'doc-2',
          codigo: 'RED-2026-002',
          titulo: 'Reporte de diciembre',
          fecha: '2026-12-15',
          tipo: 'clima_social_focalizado',
          tipoNombre: 'Clima social focalizado',
          nivelRiesgo: 'alto',
        },
      ],
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const texto = host.textContent ?? '';
    expect(texto).toContain('Historial de Clima Social');
    expect(texto).toContain('RED-2026-001');
    expect(texto).toContain('Reporte de noviembre');
    expect(texto).toContain('15NOV2026');
    expect(texto).toContain('Alto');
    expect(texto).toContain('↑ en aumento');
    const enlace = host.querySelector<HTMLAnchorElement>('a[href*="/documentos"]');
    expect(enlace?.getAttribute('href')).toContain('abrir=doc-2');
  });

  it('«Crear nuevo Clima Social» cierra el panel y navega a /clima-social?crear=1', async () => {
    const fixture = montar();
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const cerrado = vi.fn();
    fixture.componentInstance.cerrado.subscribe(cerrado);

    const host = fixture.nativeElement as HTMLElement;
    const boton = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Crear nuevo Clima Social'),
    );
    expect(boton).toBeDefined();
    boton!.click();

    expect(cerrado).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/clima-social'], {
      queryParams: { crear: 1 },
    });
  });
});

describe('CompromisoPanelComponent: modo edición y secciones movidas', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('no muestra app-actualizacion-form ni Datos básicos y edita el estado inline con POST', async () => {
    const fixture = montar([], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-actualizacion-form')).toBeNull();
    expect(host.textContent).not.toContain('Datos básicos');
    expect(host.querySelector('h4')?.textContent).not.toContain('Datos básicos');

    const editar = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Editar Estado de seguimiento"]',
    );
    expect(editar).not.toBeNull();
    editar!.click();
    fixture.detectChanges();

    const select = host.querySelector<HTMLSelectElement>('#inline-estado-estado');
    expect(select).not.toBeNull();
    select!.value = 'en_proceso';
    select!.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const guardar = host.querySelector<HTMLButtonElement>(
      '.campo-inline-edicion button.button-primary',
    );
    expect(guardar).not.toBeNull();
    guardar!.click();
    fixture.detectChanges();

    const req = http.expectOne(
      (r) => r.method === 'POST' && r.url === '/api/v1/commitments/comp-1/actualizaciones',
    );
    const cuerpo = req.request.body as Record<string, unknown>;
    expect(cuerpo['estadoSeguimiento']).toBe('en_proceso');
    expect(cuerpo['version']).toBe(1);
    expect(typeof cuerpo['idempotencyKey']).toBe('string');
    expect(cuerpo['descripcionInicial']).toBe('Inicial');
    expect(cuerpo['climaSocial']).toBeNull();
    req.flush({
      compromiso: { ...COMPROMISO, estadoSeguimiento: 'en_proceso', version: 2 },
      actualizacion: null,
      sinCambios: false,
    });
    await flushPendientes(http, { ...COMPROMISO, estadoSeguimiento: 'en_proceso', version: 2 });
    fixture.detectChanges();
    expect(host.querySelector('app-actualizacion-form')).toBeNull();
  });

  it('edita la fuente inline (tipo, texto y documento) con POST', async () => {
    const fixture = montar([], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('button[aria-label="Editar Fuente"]')!.click();
    fixture.detectChanges();

    const tipo = host.querySelector<HTMLSelectElement>('#inline-fuente-fuente-tipo')!;
    tipo.value = 'acta';
    tipo.dispatchEvent(new Event('change'));
    const texto = host.querySelector<HTMLInputElement>('#inline-fuente-fuente')!;
    texto.value = 'Acta 12-2026';
    texto.dispatchEvent(new Event('input'));
    const doc = host.querySelector<HTMLInputElement>('#inline-fuente-doc-fuente')!;
    doc.value = 'doc-uuid-1';
    doc.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.campo-inline-edicion button.button-primary')!.click();
    fixture.detectChanges();

    const req = http.expectOne(
      (r) => r.method === 'POST' && r.url === '/api/v1/commitments/comp-1/actualizaciones',
    );
    expect(req.request.body).toMatchObject({
      fuenteTipo: 'acta',
      fuenteActualizacion: 'Acta 12-2026',
      documentoFuenteId: 'doc-uuid-1',
    });
    req.flush({ compromiso: COMPROMISO, actualizacion: null, sinCambios: false });
    await flushPendientes(http);
  });

  it('solo Dirección puede editar Priorizado inline y guarda con PATCH', async () => {
    const fixture = montar([], ['sectorista']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button[aria-label="Editar Priorizado"]')).toBeNull();

    TestBed.resetTestingModule();
    const fixture2 = montar([], ['administrador']);
    const http2 = TestBed.inject(HttpTestingController);
    await flushPendientes(http2);
    fixture2.detectChanges();
    const host2 = fixture2.nativeElement as HTMLElement;
    const editar = host2.querySelector<HTMLButtonElement>('button[aria-label="Editar Priorizado"]');
    expect(editar).not.toBeNull();
    editar!.click();
    fixture2.detectChanges();
    const select = host2.querySelector<HTMLSelectElement>(
      'app-campo-inline select[aria-label="Priorizado"]',
    )!;
    select.value = 'true';
    select.dispatchEvent(new Event('change'));
    fixture2.detectChanges();
    host2.querySelector<HTMLButtonElement>('.campo-inline-edicion button.button-primary')!.click();
    fixture2.detectChanges();
    const req = http2.expectOne(
      (r) => r.method === 'PATCH' && r.url === '/api/v1/commitments/comp-1',
    );
    expect(req.request.body).toMatchObject({ priorizado: true });
    req.flush({});
    await flushPendientes(http2);
  });

  it('muestra el error 409 VERSION_CONFLICTO y recarga el detalle', async () => {
    const fixture = montar([], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Editar Área / Dirección / Institución responsable"]',
      )!
      .click();
    fixture.detectChanges();
    const input = host.querySelector<HTMLInputElement>(
      'app-campo-inline input[aria-label="Área / Dirección / Institución responsable"]',
    )!;
    input.value = 'Nueva área';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.campo-inline-edicion button.button-primary')!.click();
    fixture.detectChanges();
    const req = http.expectOne(
      (r) => r.method === 'PATCH' && r.url === '/api/v1/commitments/comp-1',
    );
    req.flush(
      { detail: 'Versión desactualizada', code: 'VERSION_CONFLICTO' },
      { status: 409, statusText: 'Conflict' },
    );
    await flushPendientes(http);
    fixture.detectChanges();
    expect(host.textContent).toContain('VERSION_CONFLICTO');
  });

  it('exige confirmar aplicarHitos al cambiar el estado con hitos', async () => {
    const conHitos = {
      ...COMPROMISO,
      hitos: [
        {
          id: 'h1',
          codigo: 'H1',
          descripcion: 'Hito de prueba',
          estado: 'Pendiente',
          terminal: false,
        },
      ],
    };
    const fixture = montar([], ['administrador'], conHitos);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http, conHitos);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('button[aria-label="Editar Estado de seguimiento"]')!.click();
    fixture.detectChanges();
    const select = host.querySelector<HTMLSelectElement>('#inline-estado-estado')!;
    select.value = 'en_proceso';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.campo-inline-edicion button.button-primary')!.click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Aplicar estado a hitos');
    expect(host.textContent).toContain('El compromiso tiene hitos');
    http.expectNone(
      (r) => r.method === 'POST' && r.url === '/api/v1/commitments/comp-1/actualizaciones',
    );
    const checkbox = host.querySelector<HTMLInputElement>(
      'app-campo-estado-seguimiento input[type="checkbox"]',
    )!;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.campo-inline-edicion button.button-primary')!.click();
    fixture.detectChanges();
    const req = http.expectOne(
      (r) => r.method === 'POST' && r.url === '/api/v1/commitments/comp-1/actualizaciones',
    );
    expect(req.request.body['aplicarHitos']).toBe(true);
    req.flush({
      compromiso: { ...conHitos, estadoSeguimiento: 'en_proceso', version: 2 },
      actualizacion: null,
      sinCambios: false,
    });
    await flushPendientes(http, { ...conHitos, estadoSeguimiento: 'en_proceso', version: 2 });
  });

  it('mueve Actores vinculados dentro de Datos del Espacio de Diálogo', async () => {
    const fixture = montar(['vinculo_actores'], ['administrador']);
    const http = TestBed.inject(HttpTestingController);
    await flushPendientes(http);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#actores-compromiso')).toBeNull();
    const espacio = host.querySelector('#espacio-dialogo')?.closest('details');
    expect(espacio).not.toBeNull();
    expect(espacio?.querySelector('app-vinculo-actores')).not.toBeNull();
    const summaries = Array.from(host.querySelectorAll('summary')).map((s) =>
      s.textContent?.trim(),
    );
    expect(summaries).not.toContain('Actores vinculados');
  });
});
