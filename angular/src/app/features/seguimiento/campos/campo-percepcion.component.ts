import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  PERCEPCIONES_ACTORES,
  percepcionActoresDe,
  type PercepcionActores,
} from '../seguimiento.mapeo';

/**
 * Percepción de actores, legitimidad territorial y nota de percepción.
 */
@Component({
  selector: 'app-campo-percepcion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form-field form-campo">
      <label class="form-label" [attr.for]="idPrefijo() + '-percepcion'">
        Percepción de actores
      </label>
      <select
        [id]="idPrefijo() + '-percepcion'"
        class="form-select"
        [value]="percepcion() ?? ''"
        [disabled]="soloLectura()"
        (change)="alCambiarPercepcion($event)"
      >
        <option value="" [selected]="!percepcion()">Sin registrar</option>
        @for (opcion of percepciones; track opcion.valor) {
          <option [value]="opcion.valor" [selected]="opcion.valor === percepcion()">
            {{ opcion.etiqueta }}
          </option>
        }
      </select>
    </div>

    <div class="form-field form-campo">
      <label class="form-label" [attr.for]="idPrefijo() + '-legitimidad'">
        Legitimidad territorial
      </label>
      <input
        [id]="idPrefijo() + '-legitimidad'"
        class="form-input"
        type="text"
        placeholder="Nota de legitimidad territorial"
        [value]="legitimidad()"
        [disabled]="soloLectura()"
        (input)="alCambiarLegitimidad($event)"
      />
    </div>

    <div class="form-field form-campo form-campo-ancho">
      <label class="form-label" [attr.for]="idPrefijo() + '-percepcion-nota'">
        Nota de percepción de actores
      </label>
      <input
        [id]="idPrefijo() + '-percepcion-nota'"
        class="form-input"
        type="text"
        [value]="nota()"
        [disabled]="soloLectura()"
        (input)="alCambiarNota($event)"
      />
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
  `,
})
export class CampoPercepcionComponent {
  readonly percepcion = input<PercepcionActores | null>(null);
  readonly legitimidad = input('');
  readonly nota = input('');
  readonly soloLectura = input(false);
  readonly idPrefijo = input('campo');

  readonly percepcionCambio = output<PercepcionActores | null>();
  readonly legitimidadCambio = output<string>();
  readonly notaCambio = output<string>();

  readonly percepciones = PERCEPCIONES_ACTORES;

  alCambiarPercepcion(evento: Event): void {
    this.percepcionCambio.emit(
      percepcionActoresDe((evento.target as HTMLSelectElement).value),
    );
  }

  alCambiarLegitimidad(evento: Event): void {
    this.legitimidadCambio.emit((evento.target as HTMLInputElement).value);
  }

  alCambiarNota(evento: Event): void {
    this.notaCambio.emit((evento.target as HTMLInputElement).value);
  }
}
