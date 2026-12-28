import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formatearFecha } from '../../shared/formato-fecha';
import {
  claseRiesgoNivel,
  etiquetaRiesgoNivel,
  riesgoRecurrenciaDe,
  type RiesgoRecurrencia,
} from './seguimiento.mapeo';

/**
 * Indicador de riesgo de recurrencia y próxima revisión. Se usa junto a
 * `app-causa-raiz` para evitar que un compromiso «cumplido» vuelva a abrirse
 * sin medida preventiva.
 */
@Component({
  selector: 'app-riesgo-recurrencia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="recurrencia">
      <span [class]="'recurrencia-badge ' + clase()">{{ etiqueta() }}</span>
      @if (mostrarFecha() && proximaRevision()) {
        <small class="recurrencia-fecha" [class.recurrencia-vencida]="vencida()">
          Próxima revisión: {{ fechaRevision() }}{{ vencida() ? ' · vencida' : '' }}
        </small>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .recurrencia {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .recurrencia-badge {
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
    .recurrencia-fecha {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .recurrencia-vencida {
      color: #a3402f;
      font-weight: 700;
    }
  `,
})
export class RiesgoRecurrenciaComponent {
  readonly riesgo = input<RiesgoRecurrencia | string | number | boolean | null>(null);
  readonly proximaRevision = input<string | null>(null);
  readonly mostrarFecha = input(true);

  readonly normalizado = computed(() => riesgoRecurrenciaDe(this.riesgo()));
  readonly etiqueta = computed(() => etiquetaRiesgoNivel(this.normalizado()));
  readonly clase = computed(() => claseRiesgoNivel(this.normalizado()));
  readonly fechaRevision = computed(() => formatearFecha(this.proximaRevision()));
  readonly vencida = computed(() => {
    const fecha = this.proximaRevision();
    if (!fecha) return false;
    const hoy = new Date().toISOString().slice(0, 10);
    return fecha.slice(0, 10) < hoy;
  });
}
