import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IaDocumentoComponent } from './ia-documento.component';
import type { DocumentoCompromiso } from './compromiso.mapeo';

function montar(
  opciones: {
    documento?: DocumentoCompromiso | null;
    puedeGenerar?: boolean;
    puedeAplicar?: boolean;
    soloLectura?: boolean;
  } = {},
) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(IaDocumentoComponent);
  fixture.componentRef.setInput('compromisoId', 'comp-1');
  fixture.componentRef.setInput('clase', 'compromiso');
  fixture.componentRef.setInput('documento', opciones.documento ?? null);
  fixture.componentRef.setInput('puedeGenerar', opciones.puedeGenerar ?? true);
  fixture.componentRef.setInput('puedeAplicar', opciones.puedeAplicar ?? true);
  fixture.componentRef.setInput('soloLectura', opciones.soloLectura ?? false);
  fixture.componentRef.setInput('version', 3);
  fixture.detectChanges();
  return fixture;
}

function respuestaIa() {
  return {
    propuestaId: 'ia-1',
    tipo: 'actualizacion',
    politicaFuente: {
      clase: 'compromiso',
      requiereFuente: true,
      mensaje: 'Exige fuente',
    },
    propuestas: [
      {
        campo: 'descripcionActual',
        valorAnterior: 'Antes',
        valorPropuesto: 'Después',
        requiereFuente: true,
        bloqueado: false,
        confianza: 'alta',
        citas: [],
        diff: { resumen: null, campos: [], cambios: [] },
      },
      {
        campo: 'climaSocial',
        valorAnterior: null,
        valorPropuesto: 'tension_latente',
        requiereFuente: true,
        bloqueado: false,
        confianza: 'media',
        citas: [],
        diff: { resumen: null, campos: [], cambios: [] },
      },
    ],
    modelo: 'determinista',
  };
}

async function esperarMicrotareas(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('IaDocumentoComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('muestra una sola fila con opciones cuando no hay documento ligado', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    const zona = host.querySelector('.ia-doc') as HTMLElement;

    expect(zona.classList.contains('ia-doc-colapsado')).toBe(true);
    expect(zona.classList.contains('ia-doc-expandido')).toBe(false);
    expect(host.textContent).toContain('Buscar documento');
    expect(host.textContent).toContain('Soltar aquí un documento');
    expect(host.textContent).toContain('Pegar texto');
    expect(host.querySelector('app-diff-view')).toBeNull();
  });

  it('muestra el documento ligado como link y lo usa con IA al pulsar', async () => {
    const fixture = montar({
      documento: {
        id: 'doc-1',
        codigo: 'DOC-1',
        titulo: 'Acta de prueba',
        fecha: '2026-12-01',
      },
    });
    const host = fixture.nativeElement as HTMLElement;
    const enlace = host.querySelector('a.ia-doc-link') as HTMLAnchorElement;
    expect(enlace).not.toBeNull();
    expect(enlace.textContent).toContain('Acta de prueba');
    expect(enlace.getAttribute('href')).toContain('/documentos');

    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Usar con IA'),
    ) as HTMLButtonElement;
    expect(boton).toBeDefined();
    boton.click();
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas');
    expect(req.request.body.fuentes).toEqual([
      {
        tipo: 'documento',
        documentoId: 'doc-1',
        titulo: 'Acta de prueba',
        fecha: '2026-12-01',
      },
    ]);
    req.flush(respuestaIa());
    await esperarMicrotareas();
    fixture.detectChanges();

    expect(fixture.componentInstance.propuesta()).not.toBeNull();
    expect(host.querySelectorAll('app-diff-view').length).toBe(2);
  });

  it('busca documentos con debounce y elige uno como fuente', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.abrirBuscar();
    fixture.detectChanges();
    http
      .expectOne((req) => req.url.startsWith('/api/v1/documents'))
      .flush({ items: [] });

    vi.useFakeTimers();
    componente.alBuscar({ target: { value: 'Oficio' } } as unknown as Event);
    http.expectNone((req) => req.url.includes('q=Oficio'));
    vi.advanceTimersByTime(300);
    const req = http.expectOne((req) => req.url.includes('q=Oficio'));
    req.flush({
      items: [
        {
          id: 'doc-2',
          codigo: 'DOC-2',
          titulo: 'Oficio',
          fecha: '2026-12-02',
        },
      ],
    });
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const resultado = host.querySelector('.ia-doc-resultado') as HTMLButtonElement;
    expect(resultado).not.toBeNull();
    expect(resultado.textContent).toContain('Oficio');
    resultado.click();
    fixture.detectChanges();

    const reqIa = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas');
    expect(reqIa.request.body.fuentes).toEqual([
      {
        tipo: 'documento',
        documentoId: 'doc-2',
        titulo: 'Oficio',
        fecha: '2026-12-02',
      },
    ]);
    reqIa.flush(respuestaIa());
    await esperarMicrotareas();
    fixture.detectChanges();
    expect(componente.propuesta()).not.toBeNull();
  });

  it('pega texto y genera propuestas automáticamente tras el debounce', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.abrirPegar();
    fixture.detectChanges();
    vi.useFakeTimers();
    componente.alPegarTexto({
      target: { value: 'Avance parcial' },
    } as unknown as Event);
    fixture.detectChanges();
    expect(componente.expandido()).toBe(true);
    http.expectNone('/api/v1/commitments/comp-1/ia/propuestas');

    vi.advanceTimersByTime(800);
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas');
    expect(req.request.body.fuentes).toEqual([
      { tipo: 'texto', titulo: 'Texto pegado', texto: 'Avance parcial' },
    ]);
    req.flush(respuestaIa());
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    fixture.detectChanges();
    expect(componente.propuesta()).not.toBeNull();
  });

  it('marca estados pendiente, aceptado, editado y rechazado con clases distintas', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.textoPegado.set('Avance');
    componente.modo.set('texto');
    const generando = componente.generar();
    http.expectOne('/api/v1/commitments/comp-1/ia/propuestas').flush(respuestaIa());
    await generando;
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const campos = host.querySelectorAll('.ia-doc-campo');
    expect(campos.length).toBe(2);
    expect(campos[0].classList.contains('ia-doc-estado-pendiente')).toBe(true);
    expect(
      campos[0].querySelector('.ia-doc-valor-input')?.classList.contains('ia-doc-input-pendiente'),
    ).toBe(true);

    const campoDescripcion = componente.propuesta()!.propuestas[0];
    componente.alEditarValor(campoDescripcion, {
      target: { value: '  Después  ' },
    } as unknown as Event);
    expect(componente.estadoDe('descripcionActual')).toBe('pendiente');

    componente.alEditarValor(campoDescripcion, {
      target: { value: 'Después mejorado' },
    } as unknown as Event);
    expect(componente.estadoDe('descripcionActual')).toBe('editado');
    fixture.detectChanges();
    expect(
      host.querySelectorAll('.ia-doc-campo')[0].classList.contains('ia-doc-estado-editado'),
    ).toBe(true);
    expect(
      host
        .querySelectorAll('.ia-doc-campo')[0]
        .querySelector('.ia-doc-valor-input')
        ?.classList.contains('ia-doc-input-editado'),
    ).toBe(true);

    componente.aceptarCampo(campoDescripcion);
    expect(componente.estadoDe('descripcionActual')).toBe('editado');

    const campoClima = componente.propuesta()!.propuestas[1];
    componente.aceptarCampo(campoClima);
    expect(componente.estadoDe('climaSocial')).toBe('aceptado');
    fixture.detectChanges();
    expect(
      host.querySelectorAll('.ia-doc-campo')[1].classList.contains('ia-doc-estado-aceptado'),
    ).toBe(true);

    componente.rechazarCampo(campoClima);
    expect(componente.estadoDe('climaSocial')).toBe('rechazado');
    fixture.detectChanges();
    expect(
      host.querySelectorAll('.ia-doc-campo')[1].classList.contains('ia-doc-estado-rechazado'),
    ).toBe(true);
  });

  it('aplica solo los campos aceptados y emite el resultado', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.textoPegado.set('Avance');
    componente.modo.set('texto');
    const generando = componente.generar();
    http.expectOne('/api/v1/commitments/comp-1/ia/propuestas').flush(respuestaIa());
    await generando;

    componente.aceptarCampo(componente.propuesta()!.propuestas[0]);
    componente.rechazarCampo(componente.propuesta()!.propuestas[1]);
    let emitido: unknown = null;
    componente.aplicado.subscribe((valor) => {
      emitido = valor;
    });

    const aplicando = componente.aplicar();
    const req = http.expectOne('/api/v1/commitments/comp-1/ia/propuestas/ia-1/aplicar');
    expect(req.request.body.camposAprobados).toEqual(['descripcionActual']);
    expect(req.request.body.fuenteActualizacion).toBe('Texto pegado');
    expect(req.request.body.version).toBe(3);
    req.flush({
      ok: true,
      propuestaId: 'ia-1',
      compromiso: { id: 'comp-1', version: 4 },
      actualizacion: { id: 'corte-4', version: 4 },
      sinCambios: false,
      idempotente: false,
    });
    await aplicando;

    expect(emitido).not.toBeNull();
    expect(componente.propuesta()).toBeNull();
  });

  it('persiste los valores editados con una actualización canónica tras aplicar', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);

    componente.textoPegado.set('Avance');
    componente.modo.set('texto');
    const generando = componente.generar();
    http.expectOne('/api/v1/commitments/comp-1/ia/propuestas').flush(respuestaIa());
    await generando;

    const campo = componente.propuesta()!.propuestas[0];
    componente.alEditarValor(campo, {
      target: { value: 'Después editado' },
    } as unknown as Event);
    componente.aceptarCampo(campo);

    const aplicando = componente.aplicar();
    const reqAplicar = http.expectOne(
      '/api/v1/commitments/comp-1/ia/propuestas/ia-1/aplicar',
    );
    expect(reqAplicar.request.body.camposAprobados).toEqual(['descripcionActual']);
    reqAplicar.flush({
      ok: true,
      propuestaId: 'ia-1',
      compromiso: { id: 'comp-1', version: 4 },
      actualizacion: { id: 'corte-4', version: 4 },
      sinCambios: false,
      idempotente: false,
    });
    await esperarMicrotareas();

    const reqActualizar = http.expectOne('/api/v1/commitments/comp-1/actualizaciones');
    expect(reqActualizar.request.body.descripcionActual).toBe('Después editado');
    expect(reqActualizar.request.body.version).toBe(4);
    expect(reqActualizar.request.body.nota).toContain('editados');
    reqActualizar.flush({
      compromiso: { id: 'comp-1', version: 5 },
      actualizacion: { id: 'corte-5', version: 5 },
      sinCambios: false,
      idempotente: false,
    });
    await aplicando;

    expect(componente.propuesta()).toBeNull();
  });

  it('avisa cuando el rol no puede generar o aplicar', async () => {
    const sinGenerar = montar({ puedeGenerar: false });
    const componente = sinGenerar.componentInstance;
    componente.textoPegado.set('Avance');
    componente.modo.set('texto');
    sinGenerar.detectChanges();
    await componente.generar();
    expect(componente.error()).toContain('no puede generar');
    expect((sinGenerar.nativeElement as HTMLElement).textContent).toContain(
      'Tu rol no puede generar propuestas IA.',
    );
    TestBed.resetTestingModule();

    const sinAplicar = montar({ puedeAplicar: false });
    const comp2 = sinAplicar.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    comp2.textoPegado.set('Avance');
    comp2.modo.set('texto');
    const generando = comp2.generar();
    http.expectOne('/api/v1/commitments/comp-1/ia/propuestas').flush(respuestaIa());
    await generando;
    sinAplicar.detectChanges();
    const host = sinAplicar.nativeElement as HTMLElement;
    expect(host.textContent).toContain('no aplicarlas');
    const boton = Array.from(host.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Aplicar cambios aprobados'),
    ) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
  });

  it('suelta un archivo de texto, lo registra, sube el archivo, extrae y genera propuestas', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const archivo = new File(['contenido de prueba'], 'nota.txt', {
      type: 'text/plain',
    });
    let cuerpoDocumento: Record<string, unknown> | null = null;

    const promesa = componente.procesarArchivo(archivo);
    for (let vuelta = 0; vuelta < 12; vuelta += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const pendientes = http.match(() => true);
      for (const req of pendientes) {
        if (req.request.url === '/api/v1/documents') {
          cuerpoDocumento = req.request.body as Record<string, unknown>;
          req.flush({
            document: {
              id: 'doc-9',
              codigo: 'DOC-9',
              titulo: 'nota.txt',
              fecha: '2026-12-29',
            },
            fuentes: [],
          });
        } else if (req.request.url.includes('/archivo')) {
          req.flush({});
        } else if (req.request.url.includes('/extraccion')) {
          req.flush({
            id: 'ex-1',
            tipo: 'ocr',
            estado: 'listo',
            texto: 'contenido de prueba',
          });
        } else if (req.request.url.includes('/ia/propuestas')) {
          req.flush(respuestaIa());
        } else {
          req.flush({});
        }
      }
    }
    await promesa;
    await esperarMicrotareas();
    fixture.detectChanges();

    expect(cuerpoDocumento).toMatchObject({
      titulo: 'nota.txt',
      tipo: 'otro',
      resumen: 'contenido de prueba',
    });
    expect(componente.documentoElegido()?.id).toBe('doc-9');
    expect(componente.propuesta()).not.toBeNull();
  });

  it('si falla el alta del documento, usa el texto del archivo como fuente', async () => {
    const fixture = montar();
    const componente = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const archivo = new File(['texto de respaldo'], 'respaldo.txt', {
      type: 'text/plain',
    });

    const promesa = componente.procesarArchivo(archivo);
    for (let vuelta = 0; vuelta < 12; vuelta += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const pendientes = http.match(() => true);
      for (const req of pendientes) {
        if (req.request.url === '/api/v1/documents') {
          req.flush(
            { detail: 'Sin permiso' },
            { status: 403, statusText: 'Forbidden' },
          );
        } else if (req.request.url.includes('/ia/propuestas')) {
          req.flush(respuestaIa());
        } else {
          req.flush({});
        }
      }
    }
    await promesa;
    await esperarMicrotareas();
    fixture.detectChanges();

    expect(componente.textoPegado()).toBe('texto de respaldo');
    expect(componente.avisoFuente()).toContain('se usó el contenido de texto');
    expect(componente.propuesta()).not.toBeNull();
  });
});
