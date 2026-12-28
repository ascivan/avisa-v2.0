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
import { formatearFecha, formatearFechaHora } from '../../shared/formato-fecha';
import type { Escalamiento } from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Modal para escalar un compromiso o acción sensible a Alta Dirección.
 *
 * Registra motivo, destinatario, oficio y fecha, y muestra la bitácora de
 * escalamientos del compromiso. El escalamiento no cambia el estado canónico:
 * es una señal política explícita.
 */
@Component({
  selector: 'app-escalamiento-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (abierto()) {
      <div class="modal-scrim" (click)="alFondo($event)">
        <section
          class="modal escalamiento-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="escalamiento-titulo"
        >
          <header class="drawer-head">
            <div>
              <p class="micro-label">Escalamiento</p>
              <h2 id="escalamiento-titulo">Escalar a Alta Dirección</h2>
              <p>
                Registre el motivo y el oficio. El escalamiento queda en la bitácora del compromiso.
              </p>
            </div>
            <button type="button" class="icon-button" aria-label="Cerrar" (click)="cerrar()">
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

            @if (!soloLectura()) {
              <div class="panel-bloque">
                <h4>Nuevo escalamiento</h4>
                <div class="form-grid">
                  <div class="form-field escalamiento-ancho">
                    <label class="form-label" for="escalamiento-motivo">Motivo</label>
                    <textarea
                      id="escalamiento-motivo"
                      class="form-textarea"
                      rows="3"
                      placeholder="Bloqueo recurrente, riesgo político, incumplimiento…"
                      [value]="motivo()"
                      (input)="motivo.set(valorDe($event))"
                    ></textarea>
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="escalamiento-destinatario">Destinatario</label>
                    <input
                      id="escalamiento-destinatario"
                      class="form-input"
                      type="text"
                      placeholder="Alta Dirección / Secretaría General"
                      [value]="destinatario()"
                      (input)="destinatario.set(valorDe($event))"
                    />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="escalamiento-oficio">Oficio</label>
                    <input
                      id="escalamiento-oficio"
                      class="form-input"
                      type="text"
                      placeholder="Oficio 123-2026-OAIPCS"
                      [value]="oficio()"
                      (input)="oficio.set(valorDe($event))"
                    />
                  </div>
                  <div class="form-field">
                    <label class="form-label" for="escalamiento-fecha">Fecha</label>
                    <input
                      id="escalamiento-fecha"
                      class="form-input"
                      type="date"
                      [value]="fecha()"
                      (input)="fecha.set(valorDe($event))"
                    />
                  </div>
                </div>
              </div>
            }

            <div class="panel-bloque">
              <h4>Bitácora de escalamientos ({{ escalamientos().length }})</h4>
              @if (cargando()) {
                <p class="form-hint" role="status">Cargando escalamientos…</p>
              } @else if (escalamientos().length === 0) {
                <p class="form-hint">Sin escalamientos registrados.</p>
              } @else {
                <ul class="escalamiento-lista">
                  @for (item of escalamientos(); track item.id) {
                    <li class="escalamiento-item">
                      <div class="escalamiento-cabecera">
                        <strong>{{ item.destinatario || 'Alta Dirección' }}</strong>
                        <span class="escalamiento-fecha">
                          {{ fechaTexto(item.fecha) }} · {{ item.estado || 'registrado' }}
                        </span>
                      </div>
                      @if (item.oficio) {
                        <span class="escalamiento-oficio">{{ item.oficio }}</span>
                      }
                      <p>{{ item.motivo || 'Sin motivo registrado' }}</p>
                      @if (item.respuesta) {
                        <p class="escalamiento-respuesta">Respuesta: {{ item.respuesta }}</p>
                      }
                      @if (item.creadoEn) {
                        <small>Registrado: {{ fechaHora(item.creadoEn) }}</small>
                      }
                    </li>
                  }
                </ul>
              }
            </div>
          </div>

          <footer class="drawer-foot">
            <button type="button" class="button-secondary" (click)="cerrar()">Cerrar</button>
            @if (!soloLectura()) {
              <button
                type="button"
                class="button-primary"
                [disabled]="guardando() || !motivo().trim()"
                (click)="guardar()"
              >
                {{ guardando() ? 'Registrando…' : 'Registrar escalamiento' }}
              </button>
            }
          </footer>
        </section>
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .escalamiento-modal {
      width: min(640px, 94vw);
    }
    .escalamiento-ancho {
      grid-column: 1 / -1;
    }
    .panel-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      margin-bottom: 12px;
    }
    .panel-bloque h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .escalamiento-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .escalamiento-item {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .escalamiento-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }
    .escalamiento-cabecera strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .escalamiento-fecha {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .escalamiento-oficio {
      width: max-content;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
    }
    .escalamiento-item p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .escalamiento-item small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
  `,
})
export class EscalamientoModalComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly abierto = input(false);
  readonly soloLectura = input(false);

  readonly cerrado = output<void>();
  readonly escalado = output<Escalamiento>();

  readonly escalamientos = signal<readonly Escalamiento[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly motivo = signal('');
  readonly destinatario = signal('');
  readonly oficio = signal('');
  readonly fecha = signal(new Date().toISOString().slice(0, 10));

  private ultimoId = '';

  constructor() {
    effect(() => {
      const abierto = this.abierto();
      const id = this.compromisoId();
      if (!abierto || !id) return;
      if (id === this.ultimoId && this.escalamientos().length > 0) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  fechaTexto = formatearFecha;
  fechaHora = formatearFechaHora;

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.escalamientos.set(await this.servicio.listarEscalamientos(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar los escalamientos.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    const motivo = this.motivo().trim();
    if (!motivo) {
      this.error.set('Indique el motivo del escalamiento.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creado = await this.servicio.crearEscalamiento(this.compromisoId(), {
        motivo,
        destinatario: this.destinatario().trim() || null,
        oficio: this.oficio().trim() || null,
        fecha: this.fecha().trim() || null,
      });
      this.escalamientos.update((actual) => [creado, ...actual]);
      this.motivo.set('');
      this.destinatario.set('');
      this.oficio.set('');
      this.aviso.set('Escalamiento registrado.');
      this.escalado.emit(creado);
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar el escalamiento.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  cerrar(): void {
    this.cerrado.emit();
  }

  alFondo(evento: Event): void {
    if (evento.target === evento.currentTarget) this.cerrar();
  }
}
