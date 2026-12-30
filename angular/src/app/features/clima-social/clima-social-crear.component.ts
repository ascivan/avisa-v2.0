import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { copiarAlPortapapeles } from '../alertas/portapapeles';
import {
  ACEPTADOS_DOCUMENTO,
  MAX_DOCUMENTO_BYTES,
} from '../documentos/documento-archivo.service';
import { PLANTILLA_CLIMA_SOCIAL } from './clima-social-plantilla';
import {
  ClimaSocialCrearService,
  NIVELES_RIESGO_CLIMA,
  TIPOS_REPORTE_CLIMA,
  type NivelRiesgoClima,
  type TipoReporteClima,
} from './clima-social-crear.service';
import type { DocumentoClima } from './clima-social.mapeo';

/** Mismo patrón que aplica `POST /api/v1/mensajes/correo`. */
const PATRON_CORREO = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[A-Za-z]{2,}$/;
const MAX_ASUNTO = 150;
const MAX_CUERPO = 8000;

function hoyIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function etiquetaTipo(valor: TipoReporteClima): string {
  return valor === 'clima_social_focalizado'
    ? 'Clima social focalizado (Anexo 05)'
    : 'Clima social general (Anexo 04)';
}

/**
 * Modal de creación de un reporte de clima social.
 *
 * La redacción iterativa en campo ocurre fuera del sistema (WhatsApp); este
 * formulario formaliza el reporte final: crea el documento
 * `clima_social_general`/`clima_social_focalizado`, sube opcionalmente el
 * archivo final (`POST /v1/documents/{id}/archivo`) y, si se marca, envía el
 * aviso por correo institucional (`POST /v1/mensajes/correo`). Si el correo o el
 * archivo fallan, el documento ya quedó creado y se muestra el error.
 */
@Component({
  selector: 'app-clima-social-crear',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-scrim" (click)="alFondo($event)">
      <section
        class="modal clima-crear-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="clima-crear-titulo"
      >
        <header class="drawer-head">
          <div>
            <p class="micro-label">Clima social · Reporte final</p>
            <h2 id="clima-crear-titulo">Nuevo reporte de clima social</h2>
            <p>
              Formalice el reporte redactado en campo. Se registra como documento y puede subir el
              archivo final.
            </p>
          </div>
          <button
            type="button"
            class="icon-button"
            aria-label="Cerrar"
            [disabled]="enviando()"
            (click)="cerrar()"
          >
            ✕
          </button>
        </header>

        <div class="drawer-body">
          @if (error(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }
          @if (aviso(); as mensaje) {
            <p class="form-hint" role="status">{{ mensaje }}</p>
          }

          <form class="form-grid" (submit)="alEnviar($event)">
            <div class="form-field">
              <label class="form-label" for="clima-crear-tipo">Tipo de reporte</label>
              <select
                id="clima-crear-tipo"
                class="form-select"
                [value]="tipo()"
                [disabled]="documentoCreado() !== null"
                (change)="cambiarTipo($event)"
              >
                @for (opcion of tipos; track opcion.valor) {
                  <option [value]="opcion.valor">{{ opcion.etiqueta }} · {{ opcion.anexo }}</option>
                }
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="clima-crear-fecha">Fecha</label>
              <input
                id="clima-crear-fecha"
                class="form-input"
                type="date"
                [value]="fecha()"
                [disabled]="documentoCreado() !== null"
                (input)="fecha.set(valorDe($event))"
              />
              <span class="form-hint">Determina el mes del reporte en la vista.</span>
            </div>

            <div class="form-field clima-crear-ancho">
              <label class="form-label" for="clima-crear-titulo-input">Título</label>
              <input
                id="clima-crear-titulo-input"
                class="form-input"
                type="text"
                required
                placeholder="Reporte de clima social de diciembre 2026"
                [value]="titulo()"
                [disabled]="documentoCreado() !== null"
                (input)="titulo.set(valorDe($event))"
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="clima-crear-region">Región / ámbito</label>
              <select
                id="clima-crear-region"
                class="form-select"
                [value]="region()"
                [disabled]="documentoCreado() !== null"
                (change)="region.set(valorDe($event))"
              >
                <option value="">Todas / Nacional</option>
                @for (item of regiones(); track item) {
                  <option [value]="item">{{ item }}</option>
                }
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="clima-crear-ambito">Ámbito o foco territorial</label>
              <input
                id="clima-crear-ambito"
                class="form-input"
                type="text"
                placeholder="Opcional: provincia, cuenca, distrito…"
                [value]="ambito()"
                [disabled]="documentoCreado() !== null"
                (input)="ambito.set(valorDe($event))"
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="clima-crear-riesgo">Nivel de riesgo</label>
              <select
                id="clima-crear-riesgo"
                class="form-select"
                [value]="nivelRiesgo()"
                [disabled]="documentoCreado() !== null"
                (change)="cambiarNivelRiesgo($event)"
              >
                <option value="">No especificado</option>
                @for (nivel of nivelesRiesgo; track nivel.valor) {
                  <option [value]="nivel.valor">{{ nivel.etiqueta }}</option>
                }
              </select>
            </div>

            <div class="form-field clima-crear-ancho">
              <label class="form-label" for="clima-crear-resumen">Resumen ejecutivo</label>
              <textarea
                id="clima-crear-resumen"
                class="form-textarea"
                rows="3"
                placeholder="Párrafo de 3 a 5 líneas con la situación del mes y la alerta clave"
                [value]="resumen()"
                [disabled]="documentoCreado() !== null"
                (input)="resumen.set(valorDe($event))"
              ></textarea>
            </div>

            <div class="form-field clima-crear-ancho">
              <div class="clima-crear-fila">
                <label class="form-label" for="clima-crear-contenido">
                  Contenido y observaciones
                </label>
                <div class="clima-crear-plantilla-acciones">
                  <button type="button" class="link-button" (click)="insertarPlantilla()">
                    Insertar plantilla
                  </button>
                  <button type="button" class="link-button" (click)="copiarPlantilla()">
                    Copiar plantilla
                  </button>
                </div>
              </div>
              <textarea
                id="clima-crear-contenido"
                class="form-textarea"
                rows="6"
                placeholder="Pegue aquí el reporte o sus observaciones (opcional). Acepta la plantilla de secciones."
                [value]="contenido()"
                [disabled]="documentoCreado() !== null"
                (input)="contenido.set(valorDe($event))"
              ></textarea>
              <details class="clima-crear-plantilla">
                <summary>Ver plantilla de reporte</summary>
                <pre>{{ plantilla }}</pre>
              </details>
            </div>

            <div class="form-field clima-crear-ancho">
              <label class="form-label" for="clima-crear-archivo">Archivo final (PDF u otro)</label>
              <input
                id="clima-crear-archivo"
                class="form-input"
                type="file"
                [accept]="aceptados"
                [disabled]="documentoCreado() !== null"
                (change)="alSeleccionarArchivo($event)"
              />
              @if (archivo(); as seleccionado) {
                <p class="form-hint">
                  Archivo seleccionado: {{ seleccionado.name }} ({{ tamanoArchivo(seleccionado.size) }})
                  @if (documentoCreado() === null) {
                    <button type="button" class="link-button" (click)="quitarArchivo()">
                      Quitar
                    </button>
                  }
                </p>
              } @else {
                <span class="form-hint">
                  Opcional. Máximo 20 MB. Si lo omite, el reporte queda sólo con los metadatos.
                </span>
              }
            </div>

            <div class="form-field clima-crear-ancho clima-crear-correo">
              <label class="clima-crear-check">
                <input
                  type="checkbox"
                  [checked]="enviarCorreo()"
                  [disabled]="documentoCreado() !== null"
                  (change)="cambiarEnvioCorreo($event)"
                />
                Enviar por correo institucional (opcional)
              </label>
              <span class="form-hint">
                Envío formal: Dirección → Secretaría General → Ministro. La API envía a un destinatario
                por envío y no adjunta archivos: referencie el reporte en el cuerpo.
              </span>

              @if (enviarCorreo()) {
                <div class="form-field">
                  <label class="form-label" for="clima-crear-destinatario">Destinatario</label>
                  <input
                    id="clima-crear-destinatario"
                    class="form-input"
                    type="email"
                    placeholder="secretaria.general@… o ministro@…"
                    [value]="destinatario()"
                    [disabled]="documentoCreado() !== null"
                    (input)="destinatario.set(valorDe($event))"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" for="clima-crear-asunto">Asunto</label>
                  <input
                    id="clima-crear-asunto"
                    class="form-input"
                    type="text"
                    [value]="asunto()"
                    [disabled]="documentoCreado() !== null"
                    (input)="asunto.set(valorDe($event))"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" for="clima-crear-cuerpo">Cuerpo</label>
                  <textarea
                    id="clima-crear-cuerpo"
                    class="form-textarea"
                    rows="5"
                    [value]="cuerpoCorreo()"
                    [disabled]="documentoCreado() !== null"
                    (input)="cuerpoCorreo.set(valorDe($event))"
                  ></textarea>
                </div>
              }
            </div>
          </form>
        </div>

        <footer class="drawer-foot">
          <button
            type="button"
            class="button-secondary"
            [disabled]="enviando()"
            (click)="cerrar()"
          >
            {{ documentoCreado() ? 'Cerrar' : 'Cancelar' }}
          </button>
          <button
            type="button"
            class="button-primary"
            [disabled]="enviando() || documentoCreado() !== null"
            (click)="crear()"
          >
            {{
              enviando()
                ? 'Guardando…'
                : documentoCreado()
                  ? 'Reporte creado'
                  : 'Crear reporte'
            }}
          </button>
        </footer>
      </section>
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .clima-crear-modal {
      width: min(720px, 94vw);
    }
    .clima-crear-ancho {
      grid-column: 1 / -1;
    }
    .clima-crear-fila {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .clima-crear-plantilla-acciones {
      display: flex;
      gap: 10px;
    }
    .clima-crear-plantilla {
      margin-top: 6px;
      font-size: 12px;
    }
    .clima-crear-plantilla pre {
      margin: 6px 0 0;
      padding: 8px;
      overflow: auto;
      white-space: pre-wrap;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .clima-crear-correo {
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--line, #dbe3ea);
    }
    .clima-crear-check {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 600;
    }
  `,
})
export class ClimaSocialCrearComponent {
  private readonly servicio = inject(ClimaSocialCrearService);

  readonly regiones = input<readonly string[]>([]);
  /** Emitido en cuanto el documento queda creado (antes de archivo/correo). */
  readonly creada = output<DocumentoClima>();
  readonly cerrado = output<void>();

  readonly tipos = TIPOS_REPORTE_CLIMA;
  readonly nivelesRiesgo = NIVELES_RIESGO_CLIMA;
  readonly plantilla = PLANTILLA_CLIMA_SOCIAL;
  readonly aceptados = ACEPTADOS_DOCUMENTO;

  readonly tipo = signal<TipoReporteClima>('clima_social_general');
  readonly titulo = signal('');
  readonly fecha = signal(hoyIso());
  readonly region = signal('');
  readonly ambito = signal('');
  readonly nivelRiesgo = signal<'' | NivelRiesgoClima>('');
  readonly resumen = signal('');
  readonly contenido = signal('');
  readonly archivo = signal<File | null>(null);

  readonly enviarCorreo = signal(false);
  readonly destinatario = signal('');
  readonly asunto = signal('');
  readonly cuerpoCorreo = signal('');

  readonly enviando = signal(false);
  readonly documentoCreado = signal<DocumentoClima | null>(null);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly tipoEtiqueta = computed(() => etiquetaTipo(this.tipo()));

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }

  cambiarTipo(evento: Event): void {
    const valor = this.valorDe(evento);
    this.tipo.set(valor === 'clima_social_focalizado' ? 'clima_social_focalizado' : 'clima_social_general');
  }

  cambiarNivelRiesgo(evento: Event): void {
    const valor = this.valorDe(evento);
    this.nivelRiesgo.set(
      valor === 'bajo' || valor === 'medio' || valor === 'alto' ? valor : '',
    );
  }

  cambiarEnvioCorreo(evento: Event): void {
    const activo = (evento.target as HTMLInputElement).checked;
    this.enviarCorreo.set(activo);
    if (activo) this.prepararCorreoPorDefecto();
  }

  alSeleccionarArchivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const seleccionado = input.files?.[0] ?? null;
    if (!seleccionado) {
      this.archivo.set(null);
      return;
    }
    if (seleccionado.size > MAX_DOCUMENTO_BYTES) {
      this.archivo.set(null);
      input.value = '';
      this.error.set('El archivo supera el máximo de 20 MB.');
      return;
    }
    this.error.set(null);
    this.archivo.set(seleccionado);
  }

  quitarArchivo(): void {
    this.archivo.set(null);
  }

  insertarPlantilla(): void {
    if (this.documentoCreado()) return;
    this.contenido.set(PLANTILLA_CLIMA_SOCIAL);
  }

  async copiarPlantilla(): Promise<void> {
    const copiado = await copiarAlPortapapeles(PLANTILLA_CLIMA_SOCIAL);
    this.aviso.set(
      copiado
        ? 'Plantilla copiada al portapapeles.'
        : 'No se pudo copiar la plantilla; selecciónela manualmente.',
    );
  }

  alEnviar(evento: Event): void {
    evento.preventDefault();
    void this.crear();
  }

  /**
   * Alta del reporte: documento → archivo → correo.
   *
   * El documento se emite en cuanto existe (`creada`) para que la vista lo
   * refresque aunque luego falle el archivo o el correo; en ese caso el modal
   * permanece abierto con el error y no se repite el alta.
   */
  async crear(): Promise<void> {
    if (this.enviando() || this.documentoCreado()) return;

    const titulo = this.titulo().trim();
    if (!titulo) {
      this.error.set('Indique el título del reporte de clima social.');
      return;
    }

    const archivo = this.archivo();
    if (archivo && archivo.size > MAX_DOCUMENTO_BYTES) {
      this.error.set('El archivo supera el máximo de 20 MB.');
      return;
    }

    if (this.enviarCorreo() && !this.validarCorreo()) return;

    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    try {
      const documento = await this.servicio.crearReporte({
        tipo: this.tipo(),
        titulo,
        fecha: this.fecha().trim() || null,
        region: this.region().trim() || null,
        ambito: this.ambito().trim() || null,
        nivelRiesgo: this.nivelRiesgo() || null,
        resumen: this.resumen().trim() || null,
        contenido: this.contenido().trim() || null,
      });

      this.documentoCreado.set(documento);
      this.creada.emit(documento);

      const errores: string[] = [];

      if (archivo) {
        try {
          await this.servicio.subirArchivo(documento.id, archivo);
        } catch (fallo) {
          errores.push(
            `El reporte quedó creado, pero no se pudo subir el archivo: ${
              aErrorApi(fallo, 'No se pudo subir el archivo.').message
            }`,
          );
        }
      }

      if (this.enviarCorreo()) {
        try {
          await this.servicio.enviarCorreo({
            destinatario: this.destinatario(),
            asunto: this.asunto(),
            cuerpo: this.cuerpoCorreo(),
          });
        } catch (fallo) {
          errores.push(
            `El reporte quedó creado, pero no se pudo enviar el correo: ${
              aErrorApi(fallo, 'No se pudo enviar el correo institucional.').message
            }`,
          );
        }
      }

      if (errores.length > 0) {
        const referencia = documento.codigo ? ` (${documento.codigo})` : '';
        this.aviso.set(`Reporte creado${referencia}.`);
        this.error.set(errores.join(' '));
      } else {
        this.cerrado.emit();
      }
    } catch (fallo) {
      this.error.set(
        aErrorApi(fallo, 'No se pudo crear el reporte de clima social.').message,
      );
    } finally {
      this.enviando.set(false);
    }
  }

  cerrar(): void {
    if (this.enviando()) return;
    this.cerrado.emit();
  }

  alFondo(evento: Event): void {
    if (evento.target === evento.currentTarget) this.cerrar();
  }

  tamanoArchivo(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  }

  private prepararCorreoPorDefecto(): void {
    if (!this.asunto().trim()) {
      const titulo = this.titulo().trim();
      const asunto = titulo
        ? `Reporte de clima social — ${titulo}`
        : `Reporte de clima social — ${this.tipoEtiqueta()}`;
      this.asunto.set(asunto.slice(0, MAX_ASUNTO));
    }
    if (!this.cuerpoCorreo().trim()) {
      const titulo = this.titulo().trim();
      const detalles = [
        `Tipo: ${this.tipoEtiqueta()}`,
        this.fecha().trim() ? `Fecha: ${this.fecha().trim()}` : '',
        this.region().trim() ? `Región / ámbito: ${this.region().trim()}` : '',
        this.ambito().trim() ? `Foco territorial: ${this.ambito().trim()}` : '',
        this.nivelRiesgo() ? `Nivel de riesgo: ${this.nivelRiesgo()}` : '',
      ].filter(Boolean);

      this.cuerpoCorreo.set(
        [
          'Señores,',
          '',
          `En el marco del flujo Dirección → Secretaría General → Ministro, se remite${
            titulo ? ` el reporte «${titulo}»` : ' el reporte de clima social'
          } para su conocimiento.`,
          '',
          ...detalles,
          '',
          'El reporte quedó registrado en AVISA; el archivo final se adjunta en la plataforma.',
          '',
          'Atentamente,',
          'Dirección OAIPCS',
        ].join('\n'),
      );
    }
  }

  private validarCorreo(): boolean {
    const destinatario = this.destinatario().trim();
    if (!destinatario) {
      this.error.set('Indique el correo del destinatario.');
      return false;
    }
    if (destinatario.length > 254 || !PATRON_CORREO.test(destinatario)) {
      this.error.set('El correo del destinatario no es válido.');
      return false;
    }

    const asunto = this.asunto().trim();
    if (!asunto) {
      this.error.set('Indique el asunto del correo.');
      return false;
    }
    if (asunto.length > MAX_ASUNTO || /[\r\n]/.test(asunto)) {
      this.error.set(
        `El asunto no puede superar ${MAX_ASUNTO} caracteres ni incluir saltos de línea.`,
      );
      return false;
    }

    const cuerpo = this.cuerpoCorreo().trim();
    if (!cuerpo) {
      this.error.set('Indique el cuerpo del correo.');
      return false;
    }
    if (cuerpo.length > MAX_CUERPO) {
      this.error.set(`El cuerpo no puede superar ${MAX_CUERPO} caracteres.`);
      return false;
    }
    return true;
  }
}
