import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  climaSocialDe,
  cumplidoEnPapelDe,
  estadoSeguimientoDe,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaLegitimidad,
  etiquetaPercepcionActores,
  legitimidadDe,
  percepcionActoresDe,
  riesgoRecurrenciaDe,
  type ClimaSocial,
  type EstadoSeguimiento,
  type Legitimidad,
  type PercepcionActores,
  type RiesgoRecurrencia,
} from './seguimiento.mapeo';

/**
 * Alerta «Cumplido en papel»: el estado administrativo dice `cumplido` pero el
 * clima, el riesgo de recurrencia o la falta de evidencia de recepción social
 * contradicen ese cierre.
 */
@Component({
  selector: 'app-cumplido-en-papel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (esCumplidoEnPapel()) {
      <div class="papel" role="alert">
        <strong class="papel-titulo">Cumplido en papel</strong>
        <p class="papel-texto">
          El estado administrativo es «Cumplido», pero hay señales de que el cierre no se sostiene
          en el territorio.
        </p>
        @if (motivos().length > 0) {
          <ul class="papel-motivos">
            @for (motivo of motivos(); track motivo) {
              <li>{{ motivo }}</li>
            }
          </ul>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .papel {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px;
      border: 1px solid #e6b8b0;
      border-left: 4px solid #a3402f;
      border-radius: 8px;
      background: #fdeceb;
    }
    .papel-titulo {
      color: #a3402f;
      font-size: 12.5px;
      font-weight: 700;
    }
    .papel-texto {
      margin: 0;
      color: #7c2f22;
      font-size: 12px;
      line-height: 1.45;
    }
    .papel-motivos {
      margin: 2px 0 0;
      padding-left: 18px;
      color: #7c2f22;
      font-size: 11.5px;
      line-height: 1.45;
    }
  `,
})
export class CumplidoEnPapelComponent {
  readonly estado = input<EstadoSeguimiento | string | null>(null);
  readonly climaSocial = input<ClimaSocial | string | null>(null);
  readonly percepcionActores = input<PercepcionActores | string | null>(null);
  readonly legitimidad = input<Legitimidad | string | null>(null);
  readonly riesgoRecurrencia = input<RiesgoRecurrencia | string | null>(null);
  readonly evidenciaRecepcionSocial = input<string | null>(null);
  readonly cumplidoEnPapel = input<boolean | null>(null);

  readonly esCumplidoEnPapel = computed(() => {
    const explicito = this.cumplidoEnPapel();
    if (explicito !== null) return explicito;
    return cumplidoEnPapelDe({
      estado: this.estado(),
      climaSocial: this.climaSocial(),
      riesgoRecurrencia: this.riesgoRecurrencia(),
      evidenciaRecepcionSocial: this.evidenciaRecepcionSocial(),
    });
  });

  readonly motivos = computed<string[]>(() => {
    if (!this.esCumplidoEnPapel()) return [];
    const motivos: string[] = [];
    const estado = estadoSeguimientoDe(this.estado());
    if (estado !== 'cumplido') {
      motivos.push(`Estado registrado: ${etiquetaEstadoSeguimiento(estado)}.`);
    }
    const clima = climaSocialDe(this.climaSocial());
    if (clima === 'cuestionado' || clima === 'tension_latente') {
      motivos.push(`Clima social: ${etiquetaClima(clima)}.`);
    }
    const percepcion = percepcionActoresDe(this.percepcionActores());
    if (percepcion === 'desfavorable') {
      motivos.push(`Percepción de actores: ${etiquetaPercepcionActores(percepcion)}.`);
    }
    const legitimidad = legitimidadDe(this.legitimidad());
    if (legitimidad === 'baja') {
      motivos.push(`Legitimidad: ${etiquetaLegitimidad(legitimidad)}.`);
    }
    const riesgo = riesgoRecurrenciaDe(this.riesgoRecurrencia());
    if (riesgo === 'alto') {
      motivos.push('Riesgo de recurrencia alto.');
    }
    if (!(this.evidenciaRecepcionSocial() ?? '').trim()) {
      motivos.push('Sin evidencia de recepción social registrada.');
    }
    return motivos;
  });
}
