import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  RESPALDOS_DIRECTIVOS,
  claseRespaldoDirectivo,
  etiquetaRespaldoDirectivo,
  respaldoDirectivoDe,
  type RespaldoDirectivo,
} from './seguimiento.mapeo';

/**
 * «Quién comunica»: respaldo directivo visible para desbloquear acciones
 * sensibles. Se muestra como insignia/banner en solo lectura y como selector
 * cuando hay escritura.
 */
@Component({
  selector: 'app-respaldo-directivo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="respaldo">
      @if (soloLectura()) {
        <span [class]="'respaldo-badge ' + clase()">{{ etiqueta() }}</span>
        @if (mostrarBanner()) {
          <p class="respaldo-banner">{{ mensaje() }}</p>
        }
      } @else {
        <label class="form-label" [attr.for]="'respaldo-' + id()">Respaldo directivo</label>
        <select
          class="form-select"
          [id]="'respaldo-' + id()"
          [value]="normalizado()"
          (change)="alCambiar($event)"
        >
          @for (opcion of opciones; track opcion.valor) {
            <option [value]="opcion.valor" [selected]="opcion.valor === normalizado()">
              {{ opcion.etiqueta }}
            </option>
          }
        </select>
        <small class="respaldo-ayuda">{{ mensaje() }}</small>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .respaldo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .respaldo-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .respaldo-ninguno {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .respaldo-sectorista {
      background: #e8f0fb;
      color: #2455a2;
    }
    .respaldo-direccion {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .respaldo-alta {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .respaldo-banner,
    .respaldo-ayuda {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
  `,
})
export class RespaldoDirectivoComponent {
  readonly valor = input<RespaldoDirectivo | string | null>(null);
  readonly soloLectura = input(false);
  readonly mostrarBanner = input(true);
  readonly id = input('respaldo');

  readonly valorCambio = output<RespaldoDirectivo>();

  readonly opciones = RESPALDOS_DIRECTIVOS;

  readonly normalizado = computed(() => respaldoDirectivoDe(this.valor()));
  readonly etiqueta = computed(() => etiquetaRespaldoDirectivo(this.normalizado()));
  readonly clase = computed(() => claseRespaldoDirectivo(this.normalizado()));
  readonly mensaje = computed(() => {
    switch (this.normalizado()) {
      case 'alta_direccion':
        return 'Comunica Alta Dirección: el bloqueo trasciende el nivel sectorial.';
      case 'direccion':
        return 'Comunica la Dirección OAIPCS: respaldo institucional de dirección.';
      case 'sectorista':
        return 'Comunica el sectorista OAIPCS: gestión horizontal del requerimiento.';
      default:
        return 'Sin respaldo directivo: el sectorista comunica en su nivel.';
    }
  });

  alCambiar(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.valorCambio.emit(respaldoDirectivoDe(valor));
  }
}
