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
import {
  ESTADOS_ACUSE,
  claseEstadoAcuse,
  estadoAcuseDe,
  etiquetaEstadoAcuse,
  type EstadoAcuse,
  type SensemakingNota,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Panel «Entendimiento compartido» (sensemaking): notas por área de qué se
 * entendió, qué quedó ambiguo y qué se acordó, con acuse de recibo
 * (pendiente / confirmado / con reservas).
 */
@Component({
  selector: 'app-sensemaking-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sensemaking" aria-label="Entendimiento compartido">
      <header class="sensemaking-cabecera">
        <div>
          <h4>Entendimiento compartido</h4>
          <p class="sensemaking-ayuda">
            Registre qué entendió cada área, qué quedó ambiguo y qué se acordó. El acuse confirma
            que el área recibió y comprendió la síntesis.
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
          <h5>Nueva nota de entendimiento</h5>
          <div class="form-grid">
            <div class="form-field">
              <label class="form-label" for="sensemaking-area">Área</label>
              <input
                id="sensemaking-area"
                class="form-input"
                type="text"
                placeholder="DCI"
                [value]="area()"
                (input)="area.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="sensemaking-acuse">Acuse de recibo</label>
              <select
                id="sensemaking-acuse"
                class="form-select"
                [value]="acuse()"
                (change)="acuse.set(acuseDe($event))"
              >
                @for (opcion of acuses; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === acuse()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field sensemaking-ancho">
              <label class="form-label" for="sensemaking-entendio">Qué se entendió</label>
              <textarea
                id="sensemaking-entendio"
                class="form-textarea"
                rows="2"
                [value]="queSeEntendio()"
                (input)="queSeEntendio.set(valorDe($event))"
              ></textarea>
            </div>
            <div class="form-field sensemaking-ancho">
              <label class="form-label" for="sensemaking-ambiguo">Qué quedó ambiguo</label>
              <textarea
                id="sensemaking-ambiguo"
                class="form-textarea"
                rows="2"
                [value]="queQuedoAmbiguo()"
                (input)="queQuedoAmbiguo.set(valorDe($event))"
              ></textarea>
            </div>
            <div class="form-field sensemaking-ancho">
              <label class="form-label" for="sensemaking-acuerdo">Qué se acordó</label>
              <textarea
                id="sensemaking-acuerdo"
                class="form-textarea"
                rows="2"
                [value]="queSeAcordo()"
                (input)="queSeAcordo.set(valorDe($event))"
              ></textarea>
            </div>
          </div>
          <div class="sensemaking-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando() || !queSeEntendio().trim()"
              (click)="crear()"
            >
              {{ guardando() ? 'Registrando…' : 'Registrar nota' }}
            </button>
          </div>
        </div>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando notas de entendimiento…</p>
      } @else if (notas().length === 0) {
        <p class="form-hint">Sin notas de entendimiento registradas.</p>
      } @else {
        <ul class="sensemaking-lista">
          @for (nota of notas(); track nota.id) {
            <li class="sensemaking-item">
              <header class="sensemaking-item-cabecera">
                <strong>{{ nota.area || 'Área' }}</strong>
                @if (soloLectura()) {
                  <span [class]="'acuse-badge ' + claseAcuse(nota.acuse)">
                    {{ etiquetaAcuse(nota.acuse) }}
                  </span>
                } @else {
                  <select
                    class="form-select acuse-select"
                    [value]="nota.acuse"
                    [attr.aria-label]="'Acuse de ' + (nota.area || 'área')"
                    (change)="actualizarAcuse(nota, $event)"
                  >
                    @for (opcion of acuses; track opcion.valor) {
                      <option [value]="opcion.valor" [selected]="opcion.valor === nota.acuse">
                        {{ opcion.etiqueta }}
                      </option>
                    }
                  </select>
                }
              </header>
              @if (nota.queSeEntendio) {
                <div class="sensemaking-campo">
                  <span>Qué se entendió</span>
                  <p>{{ nota.queSeEntendio }}</p>
                </div>
              }
              @if (nota.queQuedoAmbiguo) {
                <div class="sensemaking-campo">
                  <span>Qué quedó ambiguo</span>
                  <p>{{ nota.queQuedoAmbiguo }}</p>
                </div>
              }
              @if (nota.queSeAcordo) {
                <div class="sensemaking-campo">
                  <span>Qué se acordó</span>
                  <p>{{ nota.queSeAcordo }}</p>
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
    .sensemaking {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .sensemaking-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .sensemaking-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .sensemaking-ayuda {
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
    .sensemaking-ancho {
      grid-column: 1 / -1;
    }
    .sensemaking-acciones {
      display: flex;
      justify-content: flex-end;
    }
    .sensemaking-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .sensemaking-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .sensemaking-item-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .sensemaking-item-cabecera strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .acuse-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .acuse-confirmado {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .acuse-reservas {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .acuse-pendiente {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .acuse-select {
      max-width: 160px;
    }
    .sensemaking-campo {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .sensemaking-campo span {
      color: var(--muted, #5d6d7c);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .sensemaking-campo p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class SensemakingPanelComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly conflictoId = input<string | null>(null);
  readonly soloLectura = input(false);

  readonly cambio = output<void>();

  readonly notas = signal<readonly SensemakingNota[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly area = signal('');
  readonly queSeEntendio = signal('');
  readonly queQuedoAmbiguo = signal('');
  readonly queSeAcordo = signal('');
  readonly acuse = signal<EstadoAcuse>('pendiente');

  readonly acuses = ESTADOS_ACUSE;

  private ultimoId = '';

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  acuseDe(evento: Event): EstadoAcuse {
    return estadoAcuseDe((evento.target as HTMLSelectElement).value);
  }

  etiquetaAcuse = etiquetaEstadoAcuse;
  claseAcuse = claseEstadoAcuse;

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.notas.set(await this.servicio.listarSensemaking(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar las notas de entendimiento.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async crear(): Promise<void> {
    if (this.guardando()) return;
    const queSeEntendio = this.queSeEntendio().trim();
    if (!queSeEntendio) {
      this.error.set('Escriba qué se entendió.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creada = await this.servicio.crearSensemaking(this.compromisoId(), {
        conflictoId: this.conflictoId(),
        areaTexto: this.area().trim() || null,
        nota: queSeEntendio,
        queEntendio: queSeEntendio,
        queAmbiguo: this.queQuedoAmbiguo().trim() || null,
        queAcuerdo: this.queSeAcordo().trim() || null,
        estado: this.acuse(),
        acuse: this.acuse() === 'confirmado',
      });
      this.notas.update((actual) => [creada, ...actual]);
      this.area.set('');
      this.queSeEntendio.set('');
      this.queQuedoAmbiguo.set('');
      this.queSeAcordo.set('');
      this.acuse.set('pendiente');
      this.aviso.set('Nota de entendimiento registrada.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar la nota de entendimiento.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async actualizarAcuse(nota: SensemakingNota, evento: Event): Promise<void> {
    const acuse = estadoAcuseDe((evento.target as HTMLSelectElement).value);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizada = await this.servicio.actualizarSensemaking(
        this.compromisoId(),
        nota.id,
        { estado: acuse, acuse: acuse === 'confirmado' },
      );
      this.notas.update((actual) =>
        actual.map((item) => (item.id === actualizada.id ? actualizada : item)),
      );
      this.aviso.set('Acuse actualizado.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo actualizar el acuse.').message);
    }
  }
}
