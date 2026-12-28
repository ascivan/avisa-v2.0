import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  claseCalidadRespuesta,
  calidadRespuestaDe,
  etiquetaCalidadRespuesta,
  type CalidadRespuesta,
} from './seguimiento.mapeo';

/**
 * Indicador de calidad de respuesta: distingue una respuesta sustantiva de un
 * posible cumplimiento cosmético o de un cambio sin efecto real.
 */
@Component({
  selector: 'app-calidad-respuesta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="calidad">
      <span [class]="'calidad-badge ' + clase()">{{ etiqueta() }}</span>
      @if (mostrarDetalle()) {
        <small class="calidad-detalle">{{ detalle() }}</small>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .calidad {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .calidad-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .calidad-sustantiva {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .calidad-cosmetica {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .calidad-sin-cambio {
      background: #fdeceb;
      color: #a3402f;
    }
    .calidad-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .calidad-detalle {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      line-height: 1.4;
    }
  `,
})
export class CalidadRespuestaComponent {
  readonly calidad = input<CalidadRespuesta | string | null>(null);
  readonly mostrarDetalle = input(true);

  readonly normalizado = computed(() => calidadRespuestaDe(this.calidad()));
  readonly etiqueta = computed(() => etiquetaCalidadRespuesta(this.normalizado()));
  readonly clase = computed(() => claseCalidadRespuesta(this.normalizado()));
  readonly detalle = computed(() => {
    switch (this.normalizado()) {
      case 'sustantiva':
        return 'La respuesta cambia el estado o el contenido de forma verificable.';
      case 'cosmetica':
        return 'Posible cumplimiento cosmético: cambio de forma sin efecto sustantivo.';
      case 'sin_cambio':
        return 'Sin cambio sustantivo respecto del corte anterior.';
      default:
        return 'Sin evaluación de calidad de respuesta.';
    }
  });
}
