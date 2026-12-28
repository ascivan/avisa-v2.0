import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  MADUREZ_PROBATORIA,
  etiquetaMadurez,
  madurezProbatoriaDe,
  type MadurezProbatoria,
} from './seguimiento.mapeo';

/**
 * Insignia/selector de madurez probatoria (`verbal` / `borrador` /
 * `con_evidencia`). En acciones sensibles se muestra en el registro y en cada
 * hito; `verbal` y `borrador` declaran «Sin respaldo documental».
 */
@Component({
  selector: 'app-madurez-probatoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="madurez-campo">
      @if (soloLectura()) {
        <span [class]="'madurez-badge ' + clase()">{{ etiqueta() }}</span>
        @if (sinRespaldo()) {
          <small class="madurez-aviso">Sin respaldo documental</small>
        }
      } @else {
        <label class="form-label" [attr.for]="'madurez-' + id()">Madurez probatoria</label>
        <select
          class="form-select"
          [id]="'madurez-' + id()"
          [value]="valor() ?? ''"
          (change)="alCambiar($event)"
        >
          <option value="" [selected]="!valor()">Sin registrar</option>
          @for (opcion of opciones; track opcion.valor) {
            <option [value]="opcion.valor" [selected]="opcion.valor === valor()">
              {{ opcion.etiqueta }}
            </option>
          }
        </select>
        @if (sinRespaldo()) {
          <small class="madurez-aviso">Sin respaldo documental (reporte verbal / borrador)</small>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .madurez-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .madurez-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .madurez-verbal {
      background: #fdeceb;
      color: #a3402f;
    }
    .madurez-borrador {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .madurez-evidencia {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .madurez-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .madurez-aviso {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
  `,
})
export class MadurezProbatoriaComponent {
  readonly valor = input<MadurezProbatoria | string | null>(null);
  readonly soloLectura = input(false);
  readonly id = input('madurez');

  readonly valorCambio = output<MadurezProbatoria | null>();

  readonly opciones = MADUREZ_PROBATORIA;

  readonly normalizado = computed(() => madurezProbatoriaDe(this.valor()));
  readonly etiqueta = computed(() => etiquetaMadurez(this.normalizado()));
  readonly sinRespaldo = computed(
    () => this.normalizado() === 'verbal' || this.normalizado() === 'borrador',
  );
  readonly clase = computed(() => {
    switch (this.normalizado()) {
      case 'verbal':
        return 'madurez-verbal';
      case 'borrador':
        return 'madurez-borrador';
      case 'con_evidencia':
        return 'madurez-evidencia';
      default:
        return 'madurez-sin-dato';
    }
  });

  alCambiar(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.valorCambio.emit(madurezProbatoriaDe(valor));
  }
}
