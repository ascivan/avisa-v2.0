import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  CLIMAS_SOCIALES,
  claseClima,
  climaSocialDe,
  etiquetaClima,
  type ClimaSocial,
} from './seguimiento.mapeo';

/**
 * Selector ligero de clima social / recepción territorial.
 *
 * Es un campo del compromiso (`clima_social` + nota), distinto del reporte
 * mensual de clima social: no comparte tablas ni endpoints. Se muestra como
 * insignia en solo lectura y como selector + nota cuando hay escritura.
 */
@Component({
  selector: 'app-clima-social-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="clima-campo">
      @if (soloLectura()) {
        <span [class]="'clima-badge ' + clase()">{{ etiqueta() }}</span>
        @if (nota()) {
          <small class="clima-nota">{{ nota() }}</small>
        }
      } @else {
        @if (mostrarValor()) {
          <label class="form-label" [attr.for]="'clima-' + id()">Clima social</label>
          <select
            class="form-select"
            [id]="'clima-' + id()"
            [value]="valor() ?? ''"
            (change)="alCambiarValor($event)"
          >
            <option value="" [selected]="!valor()">Sin registrar</option>
            @for (opcion of opciones; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === valor()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        }
        @if (mostrarNota()) {
          <label class="form-label" [attr.for]="'clima-nota-' + id()">Nota de clima (opcional)</label>
          <textarea
            class="form-textarea"
            rows="2"
            maxlength="500"
            [id]="'clima-nota-' + id()"
            [value]="nota() ?? ''"
            placeholder="Recepción territorial, señales de tensión o cuestionamiento…"
            (input)="alCambiarNota($event)"
          ></textarea>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .clima-campo {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
    }
    .clima-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .clima-alineado {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .clima-tension {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .clima-cuestionado {
      background: #fdeceb;
      color: #a3402f;
    }
    .clima-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .clima-nota {
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.4;
    }
  `,
})
export class ClimaSocialSelectorComponent {
  readonly valor = input<ClimaSocial | string | null>(null);
  readonly nota = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly mostrarValor = input(true);
  readonly mostrarNota = input(true);
  readonly id = input('clima');

  readonly valorCambio = output<ClimaSocial | null>();
  readonly notaCambio = output<string>();

  readonly opciones = CLIMAS_SOCIALES;

  readonly etiqueta = () => etiquetaClima(this.valor());
  readonly clase = () => claseClima(this.valor());

  alCambiarValor(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.valorCambio.emit(climaSocialDe(valor));
  }

  alCambiarNota(evento: Event): void {
    this.notaCambio.emit((evento.target as HTMLTextAreaElement).value);
  }
}
