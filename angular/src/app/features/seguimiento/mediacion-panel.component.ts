import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { DiffViewComponent } from './diff-view.component';
import { SesionMediacionComponent } from './sesion-mediacion.component';
import {
  etiquetaCampo,
  type Conflicto,
  type DiffResumen,
  type InteresArea,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Preparador de mediación para conflictos entre versiones de áreas.
 *
 * No se limita a redactar una síntesis: lista las discrepancias con fuente y
 * fecha, muestra qué interés o restricción defiende cada área (editable),
 * propone 2–3 preguntas concretas y presenta la síntesis en diff view para
 * validación humana. Consolidar es explícito.
 */
@Component({
  selector: 'app-mediacion-panel',
  imports: [DiffViewComponent, SesionMediacionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mediacion" aria-label="Preparador de mediación">
      <header class="mediacion-cabecera">
        <div>
          <h4>Preparador de mediación</h4>
          <p class="mediacion-ayuda">
            Discrepancias, intereses y restricciones por área, preguntas para la llamada y síntesis
            propuesta. La consolidación es un acto humano explícito.
          </p>
        </div>
        <span class="mediacion-estado">{{ estado() }}</span>
      </header>

      @if (!soloLectura()) {
        <div class="mediacion-preparar">
          <div class="form-field">
            <label class="form-label" for="mediacion-instruccion">Instrucción (opcional)</label>
            <input
              id="mediacion-instruccion"
              class="form-input"
              type="text"
              placeholder="Ej. Priorizar la versión con fuente"
              [value]="instruccion()"
              (input)="instruccion.set(valorDe($event))"
            />
          </div>
          <button
            type="button"
            class="button-primary"
            [disabled]="cargando()"
            (click)="preparar()"
          >
            {{ cargando() ? 'Preparando…' : 'Preparar mediación' }}
          </button>
        </div>
      }

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (discrepancias().length > 0) {
        <div class="mediacion-bloque">
          <h5>Discrepancias por campo</h5>
          @for (discrepancia of discrepancias(); track discrepancia.campo) {
            <div class="mediacion-discrepancia">
              <strong>{{ etiqueta(discrepancia.campo) }}</strong>
              <div class="mediacion-versiones">
                @for (version of discrepancia.versiones; track $index) {
                  <div class="mediacion-version">
                    <span class="mediacion-area">{{ version.area || 'Área' }}</span>
                    <p>{{ version.texto || '—' }}</p>
                    <small>
                      Fuente: {{ version.fuente || 'sin fuente' }}
                      @if (version.fecha) {
                        · {{ version.fecha }}
                      }
                    </small>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }

      @if (intereses().length > 0) {
        <div class="mediacion-bloque">
          <h5>Intereses y restricciones por área</h5>
          <p class="mediacion-ayuda">
            Los propone el preparador a partir de las propuestas. Para cambiarlos, ajuste la
            instrucción y vuelva a preparar la mediación.
          </p>
          @for (interes of intereses(); track $index) {
            <div class="mediacion-interes">
              <div class="mediacion-interes-cabecera">
                <strong>{{ interes.area || 'Área' }}</strong>
                @if (interes.fuente) {
                  <small>{{ interes.fuente }}</small>
                }
              </div>
              <div class="form-field">
                <label class="form-label" [attr.for]="'interes-' + $index">Interés</label>
                <input
                  class="form-input"
                  [id]="'interes-' + $index"
                  type="text"
                  [value]="interes.interes || ''"
                  disabled
                />
              </div>
              <div class="form-field">
                <label class="form-label" [attr.for]="'restriccion-' + $index">Restricción</label>
                <input
                  class="form-input"
                  [id]="'restriccion-' + $index"
                  type="text"
                  [value]="interes.restriccion || ''"
                  disabled
                />
              </div>
            </div>
          }
        </div>
      }

      @if (preguntas().length > 0) {
        <div class="mediacion-bloque">
          <h5>Preguntas para la llamada o mesa técnica</h5>
          <ol class="mediacion-preguntas">
            @for (pregunta of preguntas(); track $index) {
              <li>{{ pregunta }}</li>
            }
          </ol>
        </div>
      }

      @if (sintesis() || diffSintesis().campos.length > 0) {
        <div class="mediacion-bloque">
          <h5>Síntesis propuesta (diff)</h5>
          <app-diff-view [diff]="diffSintesis()" />
          <div class="form-field">
            <label class="form-label" for="mediacion-sintesis">Síntesis editable</label>
            <textarea
              id="mediacion-sintesis"
              class="form-textarea"
              rows="4"
              [value]="sintesis()"
              [disabled]="soloLectura()"
              (input)="sintesis.set(valorDe($event))"
            ></textarea>
          </div>
        </div>
      }

      @if (mostrarSesion()) {
        <div class="mediacion-bloque">
          <app-sesion-mediacion
            [compromisoId]="compromisoId()"
            [conflictoId]="conflicto().id"
            [soloLectura]="soloLectura()"
            (cambio)="sesionCambiada.emit()"
          />
        </div>
      }

      @if (!soloLectura()) {
        <div class="mediacion-acciones">
          <button
            type="button"
            class="button-primary"
            [disabled]="guardando() || !sintesis().trim()"
            (click)="resolver(true)"
          >
            {{ guardando() ? 'Guardando…' : 'Consolidar' }}
          </button>
          <button
            type="button"
            class="button-secondary"
            [disabled]="guardando() || !sintesis().trim()"
            (click)="resolver(false)"
          >
            Resolver sin actualizar
          </button>
          <button type="button" class="button-secondary" (click)="descartar()">
            Cerrar sin guardar
          </button>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .mediacion {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .mediacion-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .mediacion-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .mediacion-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .mediacion-estado {
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .mediacion-preparar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
    }
    .mediacion-preparar .form-field {
      flex: 1 1 220px;
    }
    .mediacion-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .mediacion-bloque h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .mediacion-discrepancia {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .mediacion-versiones {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .mediacion-version {
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      min-width: 0;
    }
    .mediacion-version p {
      margin: 4px 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .mediacion-version small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .mediacion-area {
      color: var(--blue, #2455a2);
      font-size: 11.5px;
      font-weight: 700;
    }
    .mediacion-interes {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .mediacion-interes-cabecera {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .mediacion-interes-cabecera small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .mediacion-preguntas {
      margin: 0;
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.45;
    }
    .mediacion-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    @media (max-width: 640px) {
      .mediacion-versiones {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class MediacionPanelComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly conflicto = input.required<Conflicto>();
  readonly soloLectura = input(false);
  readonly version = input<number | null>(null);
  /** Valores canónicos actuales para mostrar el «antes» real en el diff. */
  readonly valoresActuales = input<Readonly<Record<string, string | null>> | null>(null);
  /** Muestra la convocatoria/sesión simétrica con posiciones y consentimiento. */
  readonly mostrarSesion = input(true);

  readonly resuelto = output<Conflicto>();
  readonly sesionCambiada = output<void>();

  readonly mediacion = signal<Conflicto | null>(null);
  readonly intereses = signal<readonly InteresArea[]>([]);
  readonly sintesis = signal('');
  readonly instruccion = signal('');
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  private ultimoConflictoId = '';

  readonly estado = computed(() => this.mediacion()?.estado ?? this.conflicto().estado);
  readonly discrepancias = computed(
    () => this.mediacion()?.discrepancias ?? this.conflicto().discrepancias,
  );
  readonly preguntas = computed(() => this.mediacion()?.preguntas ?? this.conflicto().preguntas);

  readonly diffSintesis = computed<DiffResumen>(() => {
    const actual = this.mediacion() ?? this.conflicto();
    const propuesta = actual.sintesisPropuesta ?? {};
    const actuales = this.valoresActuales() ?? {};
    const campos = Object.entries(propuesta).map(([campo, valor]) => ({
      campo,
      valorAnterior: actuales[campo] ?? null,
      valorPropuesto: valor,
      resumen: null,
      cambios: [],
    }));
    return {
      resumen: actual.sintesis ?? null,
      campos,
      cambios: [],
    };
  });

  constructor() {
    effect(() => {
      const conflicto = this.conflicto();
      if (!conflicto || conflicto.id === this.ultimoConflictoId) return;
      this.ultimoConflictoId = conflicto.id;
      untracked(() => {
        this.mediacion.set(conflicto);
        this.intereses.set(conflicto.intereses);
        this.sintesis.set(conflicto.sintesis ?? '');
        this.error.set(null);
        this.aviso.set(null);
      });
    });
  }

  etiqueta(campo: string): string {
    return etiquetaCampo(campo);
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }


  async preparar(): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resultado = await this.servicio.generarMediacion(
        this.compromisoId(),
        this.conflicto().id,
        {
          propuestaIds: this.conflicto().propuestaIds,
          instruccion: this.instruccion().trim() || undefined,
        },
      );
      this.mediacion.set(resultado);
      this.intereses.set(resultado.intereses);
      this.sintesis.set(resultado.sintesis ?? '');
      this.aviso.set('Mediación preparada. Revise y edite antes de consolidar.');
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo preparar la mediación.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async resolver(crearActualizacion: boolean): Promise<void> {
    if (this.guardando()) return;
    const sintesis = this.sintesis().trim();
    if (!sintesis) {
      this.error.set('Escriba la síntesis acordada antes de resolver.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resultado = await this.servicio.resolverConflicto(
        this.compromisoId(),
        this.conflicto().id,
        {
          sintesis,
          propuestaIds: this.conflicto().propuestaIds,
          nota: this.instruccion().trim() || null,
          crearActualizacion,
          version: this.version() ?? undefined,
        },
      );
      this.mediacion.set(resultado);
      this.aviso.set(
        crearActualizacion
          ? 'Conflicto resuelto y consolidado en un corte canónico.'
          : 'Conflicto resuelto sin actualizar el canónico.',
      );
      this.resuelto.emit(resultado);
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo resolver el conflicto.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  descartar(): void {
    const conflicto = this.conflicto();
    this.mediacion.set(conflicto);
    this.intereses.set(conflicto.intereses);
    this.sintesis.set(conflicto.sintesis ?? '');
    this.instruccion.set('');
    this.error.set(null);
    this.aviso.set(null);
  }
}
