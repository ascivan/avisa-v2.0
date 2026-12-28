import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { formatearFecha } from '../../shared/formato-fecha';
import {
  RIESGOS_NIVEL,
  claseRiesgoNivel,
  etiquetaRiesgoNivel,
  riesgoRecurrenciaDe,
  type RiesgoRecurrencia,
} from './seguimiento.mapeo';

export type CausaRaizValor = {
  causaRaiz: string;
  medidaPreventiva: string;
  riesgoRecurrencia: RiesgoRecurrencia | null;
  proximaRevisionRecurrencia: string | null;
};

/**
 * Causa raíz, medida preventiva, riesgo de recurrencia y próxima revisión.
 * Evita que un compromiso «cumplido» se reabra sin tratar la causa.
 */
@Component({
  selector: 'app-causa-raiz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="causa">
      @if (soloLectura()) {
        <div class="causa-datos">
          <div>
            <span>Causa raíz</span>
            <p>{{ causaRaiz() || 'Sin registrar' }}</p>
          </div>
          <div>
            <span>Medida preventiva</span>
            <p>{{ medidaPreventiva() || 'Sin registrar' }}</p>
          </div>
          <div>
            <span>Riesgo de recurrencia</span>
            <span [class]="'causa-badge ' + claseRiesgo()">{{ etiquetaRiesgo() }}</span>
          </div>
          <div>
            <span>Próxima revisión</span>
            <p>{{ fechaRevision() }}</p>
          </div>
        </div>
      } @else {
        <div class="form-grid">
          <div class="form-field causa-ancho">
            <label class="form-label" [attr.for]="'causa-raiz-' + id()">Causa raíz</label>
            <textarea
              class="form-textarea"
              rows="3"
              [id]="'causa-raiz-' + id()"
              placeholder="¿Por qué se produjo el bloqueo o incumplimiento?"
              [value]="causaRaizEdit()"
              (input)="alCambiarCausa($event)"
            ></textarea>
          </div>
          <div class="form-field causa-ancho">
            <label class="form-label" [attr.for]="'medida-preventiva-' + id()">
              Medida preventiva
            </label>
            <textarea
              class="form-textarea"
              rows="3"
              [id]="'medida-preventiva-' + id()"
              placeholder="Acción para evitar la recurrencia…"
              [value]="medidaEdit()"
              (input)="alCambiarMedida($event)"
            ></textarea>
          </div>
          <div class="form-field">
            <label class="form-label" [attr.for]="'riesgo-recurrencia-' + id()">
              Riesgo de recurrencia
            </label>
            <select
              class="form-select"
              [id]="'riesgo-recurrencia-' + id()"
              [value]="riesgoEdit() ?? ''"
              (change)="alCambiarRiesgo($event)"
            >
              <option value="" [selected]="!riesgoEdit()">Sin registrar</option>
              @for (opcion of riesgos; track opcion.valor) {
                <option [value]="opcion.valor" [selected]="opcion.valor === riesgoEdit()">
                  {{ opcion.etiqueta }}
                </option>
              }
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" [attr.for]="'revision-recurrencia-' + id()">
              Próxima revisión de recurrencia
            </label>
            <input
              class="form-input"
              type="date"
              [id]="'revision-recurrencia-' + id()"
              [value]="revisionEdit()"
              (input)="alCambiarRevision($event)"
            />
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .causa-datos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .causa-datos > div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .causa-datos span {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .causa-datos p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .causa-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .riesgo-alto {
      background: #fdeceb;
      color: #a3402f;
    }
    .riesgo-medio {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .riesgo-bajo {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .riesgo-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .causa-ancho {
      grid-column: 1 / -1;
    }
    @media (max-width: 640px) {
      .causa-datos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class CausaRaizComponent {
  readonly causaRaiz = input<string | null>(null);
  readonly medidaPreventiva = input<string | null>(null);
  readonly riesgoRecurrencia = input<RiesgoRecurrencia | string | number | boolean | null>(null);
  readonly proximaRevisionRecurrencia = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly id = input('causa');

  readonly cambio = output<CausaRaizValor>();

  readonly riesgos = RIESGOS_NIVEL;

  readonly causaRaizEdit = signal('');
  readonly medidaEdit = signal('');
  readonly riesgoEdit = signal<RiesgoRecurrencia | null>(null);
  readonly revisionEdit = signal('');

  readonly normalizado = computed(() => riesgoRecurrenciaDe(this.riesgoRecurrencia()));
  readonly etiquetaRiesgo = computed(() => etiquetaRiesgoNivel(this.normalizado()));
  readonly claseRiesgo = computed(() => claseRiesgoNivel(this.normalizado()));
  readonly fechaRevision = computed(() => formatearFecha(this.proximaRevisionRecurrencia()));

  constructor() {
    effect(() => {
      const causa = this.causaRaiz() ?? '';
      const medida = this.medidaPreventiva() ?? '';
      const riesgo = riesgoRecurrenciaDe(this.riesgoRecurrencia());
      const revision = this.proximaRevisionRecurrencia() ?? '';
      untracked(() => {
        this.causaRaizEdit.set(causa);
        this.medidaEdit.set(medida);
        this.riesgoEdit.set(riesgo);
        this.revisionEdit.set(revision);
      });
    });
  }

  alCambiarCausa(evento: Event): void {
    this.causaRaizEdit.set((evento.target as HTMLTextAreaElement).value);
    this.emitir();
  }

  alCambiarMedida(evento: Event): void {
    this.medidaEdit.set((evento.target as HTMLTextAreaElement).value);
    this.emitir();
  }

  alCambiarRiesgo(evento: Event): void {
    this.riesgoEdit.set(riesgoRecurrenciaDe((evento.target as HTMLSelectElement).value));
    this.emitir();
  }

  alCambiarRevision(evento: Event): void {
    this.revisionEdit.set((evento.target as HTMLInputElement).value);
    this.emitir();
  }

  private emitir(): void {
    this.cambio.emit({
      causaRaiz: this.causaRaizEdit().trim(),
      medidaPreventiva: this.medidaEdit().trim(),
      riesgoRecurrencia: this.riesgoEdit(),
      proximaRevisionRecurrencia: this.revisionEdit().trim() || null,
    });
  }
}
