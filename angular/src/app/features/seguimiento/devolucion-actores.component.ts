import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { formatearFecha } from '../../shared/formato-fecha';
import {
  CANALES_DEVOLUCION,
  ESTADOS_DEVOLUCION,
  canalDevolucionDe,
  claseEstadoDevolucion,
  estadoDevolucionDe,
  etiquetaCanalDevolucion,
  etiquetaEstadoDevolucion,
  type CanalDevolucion,
  type DevolucionActores,
  type EstadoDevolucion,
} from './seguimiento.mapeo';
import { SeguimientoService, type CuerpoDevolucion } from './seguimiento.service';

/**
 * Módulo «Devolución a actores»: enviar o registrar el mensaje de retorno al
 * espacio de diálogo o a líderes, con canal, fecha y estado
 * (enviado/recibido/respondido), confirmación de recepción y comprensión,
 * respuesta de los actores e historial.
 */
@Component({
  selector: 'app-devolucion-actores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="devolucion" aria-label="Devolución a actores">
      <header class="devolucion-cabecera">
        <div>
          <h4>Devolución a actores</h4>
          <p class="devolucion-ayuda">
            Registre el mensaje devuelto al espacio de diálogo o a líderes, su canal y el estado de
            recepción, comprensión y respuesta.
          </p>
        </div>
        <button type="button" class="button-secondary" (click)="cargar()">Recargar</button>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (!soloLectura()) {
        <div class="panel-bloque">
          <h5>Nueva devolución</h5>
          <div class="form-grid">
            <div class="form-field devolucion-ancho">
              <label class="form-label" for="devolucion-mensaje">Mensaje</label>
              <textarea
                id="devolucion-mensaje"
                class="form-textarea"
                rows="3"
                placeholder="Mensaje en lenguaje claro para los actores…"
                [value]="mensaje()"
                (input)="mensaje.set(valorDe($event))"
              ></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="devolucion-canal">Canal</label>
              <select
                id="devolucion-canal"
                class="form-select"
                [value]="canal()"
                (change)="canal.set(canalDe($event))"
              >
                @for (opcion of canales; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === canal()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="devolucion-fecha">Fecha</label>
              <input
                id="devolucion-fecha"
                class="form-input"
                type="date"
                [value]="fecha()"
                (input)="fecha.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="devolucion-estado">Estado</label>
              <select
                id="devolucion-estado"
                class="form-select"
                [value]="estado()"
                (change)="estado.set(estadoDe($event))"
              >
                @for (opcion of estados; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === estado()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="devolucion-destinatario">Destinatario</label>
              <input
                id="devolucion-destinatario"
                class="form-input"
                type="text"
                placeholder="Espacio de diálogo / líderes"
                [value]="destinatario()"
                (input)="destinatario.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="devolucion-actor">Actor (UUID del directorio)</label>
              <input
                id="devolucion-actor"
                class="form-input"
                type="text"
                placeholder="UUID del actor, si aplica"
                [value]="actorId()"
                (input)="actorId.set(valorDe($event))"
              />
            </div>
          </div>
          <div class="devolucion-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando() || !mensaje().trim()"
              (click)="crear()"
            >
              {{ guardando() ? 'Registrando…' : 'Registrar devolución' }}
            </button>
          </div>
        </div>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando devoluciones…</p>
      } @else if (devoluciones().length === 0) {
        <p class="form-hint">Sin devoluciones registradas.</p>
      } @else {
        <ul class="devolucion-lista">
          @for (item of devoluciones(); track item.id) {
            <li class="devolucion-item">
              <header class="devolucion-item-cabecera">
                <strong>{{ fechaTexto(item.fecha) }} · {{ etiquetaCanal(item.canal) }}</strong>
                <span [class]="'devolucion-badge ' + claseEstado(item.estado)">
                  {{ etiquetaEstado(item.estado) }}
                </span>
              </header>
              @if (item.actorNombre || item.destinatario) {
                <small>
                  Destinatario: {{ item.actorNombre || item.destinatario }}
                </small>
              }
              <p class="devolucion-mensaje">{{ item.mensaje || 'Sin mensaje' }}</p>

              <div class="devolucion-controles">
                <label class="devolucion-check">
                  <input
                    type="checkbox"
                    [checked]="item.confirmacionRecepcion"
                    [disabled]="soloLectura()"
                    (change)="actualizar(item, { recepcionConfirmada: marcado($event) })"
                  />
                  Recepción confirmada
                </label>
                <label class="devolucion-check">
                  <input
                    type="checkbox"
                    [checked]="item.confirmacionComprension"
                    [disabled]="soloLectura()"
                    (change)="actualizar(item, { comprensionConfirmada: marcado($event) })"
                  />
                  Comprensión confirmada
                </label>
                @if (!soloLectura()) {
                  <select
                    class="form-select devolucion-estado-select"
                    [value]="item.estado"
                    [attr.aria-label]="'Estado de la devolución'"
                    (change)="actualizar(item, { estado: estadoDe($event) })"
                  >
                    @for (opcion of estados; track opcion.valor) {
                      <option [value]="opcion.valor" [selected]="opcion.valor === item.estado">
                        {{ opcion.etiqueta }}
                      </option>
                    }
                  </select>
                }
              </div>

              @if (item.respuesta) {
                <div class="devolucion-respuesta">
                  <span class="devolucion-etiqueta">Respuesta de los actores</span>
                  <p>{{ item.respuesta }}</p>
                </div>
              }

              @if (!soloLectura()) {
                <div class="devolucion-respuesta-form">
                  <label class="form-label" [attr.for]="'devolucion-respuesta-' + item.id">
                    Registrar respuesta / canal de retorno
                  </label>
                  <textarea
                    class="form-textarea"
                    rows="2"
                    [id]="'devolucion-respuesta-' + item.id"
                    #respuestaInput
                    [value]="item.respuesta ?? ''"
                  ></textarea>
                  <button
                    type="button"
                    class="button-secondary"
                    (click)="guardarRespuesta(item, respuestaInput.value)"
                  >
                    Guardar respuesta
                  </button>
                </div>
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .devolucion {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .devolucion-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .devolucion-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .devolucion-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .panel-bloque {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .panel-bloque h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .devolucion-ancho {
      grid-column: 1 / -1;
    }
    .devolucion-acciones {
      display: flex;
      justify-content: flex-end;
    }
    .devolucion-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .devolucion-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .devolucion-item-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }
    .devolucion-item-cabecera strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .devolucion-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .devolucion-enviado {
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
    }
    .devolucion-recibido {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .devolucion-respondido {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .devolucion-item > small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .devolucion-mensaje {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .devolucion-controles {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .devolucion-check {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: var(--ink-2, #33475b);
      font-size: 11.5px;
    }
    .devolucion-estado-select {
      max-width: 150px;
    }
    .devolucion-respuesta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px;
      border-radius: 6px;
      background: var(--canvas, #f1f4f7);
    }
    .devolucion-etiqueta {
      color: var(--muted, #5d6d7c);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .devolucion-respuesta p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
    }
    .devolucion-respuesta-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      align-items: flex-start;
    }
    .devolucion-respuesta-form .form-textarea {
      width: 100%;
    }
  `,
})
export class DevolucionActoresComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly soloLectura = input(false);
  readonly mensajeSugerido = input<string | null>(null);

  readonly cambio = output<void>();
  readonly devolucionCreada = output<DevolucionActores>();

  readonly devoluciones = signal<readonly DevolucionActores[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly mensaje = signal('');
  readonly canal = signal<CanalDevolucion>('correo');
  readonly fecha = signal(new Date().toISOString().slice(0, 10));
  readonly estado = signal<EstadoDevolucion>('enviado');
  readonly destinatario = signal('');
  readonly actorId = signal('');

  readonly canales = CANALES_DEVOLUCION;
  readonly estados = ESTADOS_DEVOLUCION;

  private ultimoId = '';
  private ultimoSugerido = '';

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
    effect(() => {
      const sugerido = this.mensajeSugerido() ?? '';
      if (!sugerido || sugerido === this.ultimoSugerido) return;
      this.ultimoSugerido = sugerido;
      untracked(() => {
        if (!this.mensaje().trim()) this.mensaje.set(sugerido);
      });
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  canalDe(evento: Event): CanalDevolucion {
    return canalDevolucionDe((evento.target as HTMLSelectElement).value);
  }

  estadoDe(evento: Event): EstadoDevolucion {
    return estadoDevolucionDe((evento.target as HTMLSelectElement).value);
  }

  marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }

  fechaTexto = formatearFecha;
  etiquetaCanal = etiquetaCanalDevolucion;
  etiquetaEstado = etiquetaEstadoDevolucion;
  claseEstado = claseEstadoDevolucion;

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.devoluciones.set(await this.servicio.listarDevoluciones(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar las devoluciones.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async crear(): Promise<void> {
    if (this.guardando()) return;
    const mensaje = this.mensaje().trim();
    if (!mensaje) {
      this.error.set('Escriba el mensaje de devolución.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creada = await this.servicio.crearDevolucion(this.compromisoId(), {
        mensaje,
        canal: this.canal(),
        fechaEnvio: this.fecha().trim() || null,
        estado: this.estado(),
        destinatario: this.destinatario().trim() || null,
        actorId: this.actorId().trim() || null,
      });
      this.devoluciones.update((actual) => [creada, ...actual]);
      this.mensaje.set('');
      this.destinatario.set('');
      this.actorId.set('');
      this.aviso.set('Devolución registrada.');
      this.devolucionCreada.emit(creada);
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar la devolución.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async actualizar(devolucion: DevolucionActores, cambios: CuerpoDevolucion): Promise<void> {
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizada = await this.servicio.actualizarDevolucion(
        this.compromisoId(),
        devolucion.id,
        cambios,
      );
      this.devoluciones.update((actual) =>
        actual.map((item) => (item.id === actualizada.id ? actualizada : item)),
      );
      this.aviso.set('Devolución actualizada.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo actualizar la devolución.').message);
    }
  }

  async guardarRespuesta(devolucion: DevolucionActores, respuesta: string): Promise<void> {
    await this.actualizar(devolucion, { respuesta: respuesta.trim() || null });
  }
}
