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
  EXPECTATIVAS_CONFIANZA,
  PERCEPCIONES_ACTORES,
  clasePercepcionActores,
  etiquetaPercepcionActores,
  expectativaConfianzaDe,
  percepcionActoresDe,
  type ExpectativaConfianza,
  type PercepcionActor,
  type PercepcionActores,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Captura rápida de la percepción de actores / OSPAs
 * (favorable / neutra / desfavorable + nota + fuente) e historial.
 */
@Component({
  selector: 'app-percepcion-actores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="percepcion" aria-label="Percepción de actores">
      <header class="percepcion-cabecera">
        <div>
          <h4>Percepción de actores / OSPAs</h4>
          <p class="percepcion-ayuda">
            Registre cómo perciben los actores el avance o la respuesta institucional.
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
          <h5>Registrar percepción</h5>
          <div class="form-grid">
            <div class="form-field">
              <label class="form-label" for="percepcion-actor">Actor / OSPA</label>
              <input
                id="percepcion-actor"
                class="form-input"
                type="text"
                placeholder="Nombre del actor u organización"
                [value]="actor()"
                (input)="actor.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="percepcion-valor">Percepción</label>
              <select
                id="percepcion-valor"
                class="form-select"
                [value]="percepcion() ?? ''"
                (change)="percepcion.set(percepcionDe($event))"
              >
                <option value="" [selected]="!percepcion()">Sin registrar</option>
                @for (opcion of opciones; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === percepcion()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="percepcion-expectativa">Expectativa / confianza</label>
              <select
                id="percepcion-expectativa"
                class="form-select"
                [value]="expectativa() ?? ''"
                (change)="expectativa.set(expectativaDe($event))"
              >
                <option value="" [selected]="!expectativa()">Sin registrar</option>
                @for (opcion of expectativas; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === expectativa()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="percepcion-fuente">Fuente</label>
              <input
                id="percepcion-fuente"
                class="form-input"
                type="text"
                placeholder="Acta, reunión, comunicación…"
                [value]="fuente()"
                (input)="fuente.set(valorDe($event))"
              />
            </div>

            <div class="form-field percepcion-ancho">
              <label class="form-label" for="percepcion-nota">Nota</label>
              <textarea
                id="percepcion-nota"
                class="form-textarea"
                rows="2"
                placeholder="Detalle de la percepción…"
                [value]="nota()"
                (input)="nota.set(valorDe($event))"
              ></textarea>
            </div>
          </div>
          <div class="percepcion-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando() || !percepcion()"
              (click)="crear()"
            >
              {{ guardando() ? 'Registrando…' : 'Registrar percepción' }}
            </button>
          </div>
        </div>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando percepciones…</p>
      } @else if (percepciones().length === 0) {
        <p class="form-hint">Sin percepciones registradas.</p>
      } @else {
        <ul class="percepcion-lista">
          @for (item of percepciones(); track item.id) {
            <li class="percepcion-item">
              <div class="percepcion-item-cabecera">
                <strong>{{ item.actor || item.ospa || 'Actor' }}</strong>
                <span [class]="'percepcion-badge ' + clase(item.percepcion)">
                  {{ etiqueta(item.percepcion) }}
                </span>
              </div>
              @if (item.nota) {
                <p>{{ item.nota }}</p>
              }
              <small>
                @if (item.fuente) {
                  Fuente: {{ item.fuente }} ·
                }
                {{ fechaTexto(item.fecha) }}
              </small>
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
    .percepcion {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .percepcion-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .percepcion-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .percepcion-ayuda {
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
    .percepcion-ancho {
      grid-column: 1 / -1;
    }
    .percepcion-acciones {
      display: flex;
      justify-content: flex-end;
    }
    .percepcion-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .percepcion-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .percepcion-item-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }
    .percepcion-item-cabecera strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .percepcion-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .percepcion-favorable {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .percepcion-neutra {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .percepcion-desfavorable {
      background: #fdeceb;
      color: #a3402f;
    }
    .percepcion-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .percepcion-item p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .percepcion-item small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
  `,
})
export class PercepcionActoresComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly soloLectura = input(false);

  readonly cambio = output<void>();
  readonly percepcionCreada = output<PercepcionActor>();

  readonly percepciones = signal<readonly PercepcionActor[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly actor = signal('');
  readonly percepcion = signal<PercepcionActores | null>(null);
  readonly expectativa = signal<ExpectativaConfianza | null>(null);
  readonly nota = signal('');
  readonly fuente = signal('');

  readonly opciones = PERCEPCIONES_ACTORES;
  readonly expectativas = EXPECTATIVAS_CONFIANZA;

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

  percepcionDe(evento: Event): PercepcionActores | null {
    return percepcionActoresDe((evento.target as HTMLSelectElement).value);
  }

  expectativaDe(evento: Event): ExpectativaConfianza | null {
    return expectativaConfianzaDe((evento.target as HTMLSelectElement).value);
  }

  fechaTexto = formatearFecha;
  etiqueta = etiquetaPercepcionActores;
  clase = clasePercepcionActores;

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.percepciones.set(await this.servicio.listarPercepciones(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar las percepciones.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async crear(): Promise<void> {
    if (this.guardando()) return;
    const percepcion = this.percepcion();
    if (!percepcion) {
      this.error.set('Seleccione la percepción.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creada = await this.servicio.crearPercepcion(this.compromisoId(), {
        actorNombre: this.actor().trim() || null,
        percepcion,
        expectativaConfianza: this.expectativa(),
        nota: this.nota().trim() || null,
        fuente: this.fuente().trim() || null,
        origen: 'interno',
      });
      this.percepciones.update((actual) => [creada, ...actual]);
      this.actor.set('');
      this.percepcion.set(null);
      this.expectativa.set(null);
      this.nota.set('');
      this.fuente.set('');
      this.aviso.set('Percepción registrada.');
      this.percepcionCreada.emit(creada);
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar la percepción.').message);
    } finally {
      this.guardando.set(false);
    }
  }
}
