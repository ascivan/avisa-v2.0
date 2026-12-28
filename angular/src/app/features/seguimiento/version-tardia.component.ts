import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formatearFecha } from '../../shared/formato-fecha';

/**
 * Badge/aviso de «Versión tardía» para propuestas multisectoriales que llegan
 * cuando ya hay otra versión o un conflicto abierto.
 */
@Component({
  selector: 'app-version-tardia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (esTardiaEfectivo()) {
      <div class="tardia">
        <span class="tardia-badge">Versión tardía</span>
        @if (mostrarAviso()) {
          <p class="tardia-aviso">
            Llegó después de otra versión del área.
            @if (fecha()) {
              <span> · {{ fechaFormateada() }}</span>
            }
            @if (motivo()) {
              <span> · {{ motivo() }}</span>
            }
          </p>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .tardia {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .tardia-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .tardia-aviso {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
  `,
})
export class VersionTardiaComponent {
  readonly esTardia = input<boolean | null>(null);
  readonly fecha = input<string | null>(null);
  readonly motivo = input<string | null>(null);
  readonly mostrarAviso = input(true);

  readonly esTardiaEfectivo = computed(() => this.esTardia() === true);
  readonly fechaFormateada = computed(() => formatearFecha(this.fecha()));
}
