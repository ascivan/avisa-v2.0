import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  EXPECTATIVAS_CONFIANZA,
  claseExpectativaConfianza,
  etiquetaExpectativaConfianza,
  expectativaConfianzaDe,
  type ExpectativaConfianza,
} from './seguimiento.mapeo';

/**
 * Nivel de expectativa / confianza de actores locales (alta / media / baja).
 * Acepta también una escala 1–5 y la normaliza.
 */
@Component({
  selector: 'app-expectativa-confianza',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="expectativa">
      @if (soloLectura()) {
        <span [class]="'expectativa-badge ' + clase()">{{ etiqueta() }}</span>
      } @else {
        <label class="form-label" [attr.for]="'expectativa-' + id()">Expectativa / confianza</label>
        <select
          class="form-select"
          [id]="'expectativa-' + id()"
          [value]="normalizado() ?? ''"
          (change)="alCambiar($event)"
        >
          <option value="" [selected]="!normalizado()">Sin registrar</option>
          @for (opcion of opciones; track opcion.valor) {
            <option [value]="opcion.valor" [selected]="opcion.valor === normalizado()">
              {{ opcion.etiqueta }}
            </option>
          }
        </select>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .expectativa {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .expectativa-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .expectativa-alta {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .expectativa-media {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .expectativa-baja {
      background: #fdeceb;
      color: #a3402f;
    }
    .expectativa-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
  `,
})
export class ExpectativaConfianzaComponent {
  readonly valor = input<ExpectativaConfianza | string | number | null>(null);
  readonly soloLectura = input(false);
  readonly id = input('expectativa');

  readonly valorCambio = output<ExpectativaConfianza | null>();

  readonly opciones = EXPECTATIVAS_CONFIANZA;

  readonly normalizado = computed(() => expectativaConfianzaDe(this.valor()));
  readonly etiqueta = computed(() => etiquetaExpectativaConfianza(this.normalizado()));
  readonly clase = computed(() => claseExpectativaConfianza(this.normalizado()));

  alCambiar(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.valorCambio.emit(expectativaConfianzaDe(valor));
  }
}
