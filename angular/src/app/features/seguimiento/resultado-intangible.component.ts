import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

export type ResultadoIntangibleValor = {
  resultadosIntangibles: string;
  evidenciaRecepcionSocial: string;
};

/**
 * Resultados intangibles (confianza, legitimidad, percepción) y evidencia de
 * recepción social (acta, reunión, comunicación con actores).
 */
@Component({
  selector: 'app-resultado-intangible',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="intangible">
      @if (soloLectura()) {
        <div class="intangible-datos">
          <div>
            <span>Resultados intangibles</span>
            <p>{{ resultadosIntangibles() || 'Sin registrar' }}</p>
          </div>
          <div>
            <span>Evidencia de recepción social</span>
            <p>{{ evidenciaRecepcionSocial() || 'Sin registrar' }}</p>
          </div>
        </div>
      } @else {
        <div class="form-grid">
          <div class="form-field intangible-ancho">
            <label class="form-label" [attr.for]="'intangible-resultados-' + id()">
              Resultados intangibles
            </label>
            <textarea
              class="form-textarea"
              rows="3"
              [id]="'intangible-resultados-' + id()"
              placeholder="Confianza, legitimidad, percepción de actores…"
              [value]="resultadosEdit()"
              (input)="alCambiarResultados($event)"
            ></textarea>
          </div>
          <div class="form-field intangible-ancho">
            <label class="form-label" [attr.for]="'intangible-evidencia-' + id()">
              Evidencia de recepción social
            </label>
            <textarea
              class="form-textarea"
              rows="3"
              [id]="'intangible-evidencia-' + id()"
              placeholder="Acta, reunión, comunicación con actores…"
              [value]="evidenciaEdit()"
              (input)="alCambiarEvidencia($event)"
            ></textarea>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .intangible-datos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .intangible-datos > div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .intangible-datos span {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .intangible-datos p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .intangible-ancho {
      grid-column: 1 / -1;
    }
    @media (max-width: 640px) {
      .intangible-datos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ResultadoIntangibleComponent {
  readonly resultadosIntangibles = input<string | null>(null);
  readonly evidenciaRecepcionSocial = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly id = input('intangible');

  readonly cambio = output<ResultadoIntangibleValor>();

  readonly resultadosEdit = signal('');
  readonly evidenciaEdit = signal('');

  constructor() {
    effect(() => {
      const resultados = this.resultadosIntangibles() ?? '';
      const evidencia = this.evidenciaRecepcionSocial() ?? '';
      untracked(() => {
        this.resultadosEdit.set(resultados);
        this.evidenciaEdit.set(evidencia);
      });
    });
  }

  alCambiarResultados(evento: Event): void {
    this.resultadosEdit.set((evento.target as HTMLTextAreaElement).value);
    this.emitir();
  }

  alCambiarEvidencia(evento: Event): void {
    this.evidenciaEdit.set((evento.target as HTMLTextAreaElement).value);
    this.emitir();
  }

  private emitir(): void {
    this.cambio.emit({
      resultadosIntangibles: this.resultadosEdit().trim(),
      evidenciaRecepcionSocial: this.evidenciaEdit().trim(),
    });
  }
}
