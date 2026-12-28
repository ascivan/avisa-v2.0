import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formatearFecha } from '../../shared/formato-fecha';
import {
  claseDe,
  etiquetaCadencia,
  textoAlertaActualizacion,
  type ClaseCompromiso,
} from './seguimiento.mapeo';

/**
 * Insignia de cadencia y alerta de actualización.
 *
 * En acciones sensibles la alerta se activa a los 21 días (o `cadencia_dias`)
 * sin movimiento; en compromisos y multisectoriales, por cadencia en meses.
 */
@Component({
  selector: 'app-alerta-actualizacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="'alerta-badge ' + claseCss()" [attr.title]="texto()">
      {{ texto() }}
    </span>
    @if (fechaUltima()) {
      <small class="alerta-fecha">Última actualización: {{ fechaUltima() }}</small>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-direction: column;
      gap: 2px;
      align-items: flex-start;
    }
    .alerta-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .alerta-vencida {
      background: #fdeceb;
      color: #a3402f;
    }
    .alerta-ok {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .alerta-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .alerta-fecha {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
  `,
})
export class AlertaActualizacionComponent {
  readonly clase = input<ClaseCompromiso | string | null>('compromiso');
  readonly cadenciaMeses = input<number | null>(null);
  readonly cadenciaDias = input<number | null>(null);
  readonly diasSinActualizacion = input<number | null>(null);
  readonly alerta = input(false);
  readonly fechaUltimaActualizacion = input<string | null>(null);

  readonly normalizada = computed(() => claseDe(this.clase()));
  readonly texto = computed(() =>
    textoAlertaActualizacion({
      clase: this.normalizada(),
      alertaActualizacion: this.alerta(),
      diasSinActualizacion: this.diasSinActualizacion(),
      cadenciaMeses: this.cadenciaMeses(),
      cadenciaDias: this.cadenciaDias(),
    }),
  );
  readonly claseCss = computed(() => {
    if (this.alerta()) return 'alerta-vencida';
    if (this.diasSinActualizacion() === null) return 'alerta-sin-dato';
    return 'alerta-ok';
  });
  readonly fechaUltima = computed(() => {
    const fecha = this.fechaUltimaActualizacion();
    return fecha ? formatearFecha(fecha) : null;
  });
  readonly cadencia = computed(() =>
    etiquetaCadencia(this.normalizada(), this.cadenciaMeses(), this.cadenciaDias()),
  );
}
