import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  claseLegitimidad,
  etiquetaClima,
  etiquetaExpectativaConfianza,
  etiquetaLegitimidad,
  etiquetaRiesgoNivel,
  expectativaConfianzaDe,
  legitimidadCalculada,
  legitimidadDe,
  riesgoPoliticoDe,
  type ClimaSocial,
  type ExpectativaConfianza,
  type Legitimidad,
  type RiesgoPolitico,
} from './seguimiento.mapeo';

/**
 * Semáforo de legitimidad territorial, separado del estado administrativo.
 * Si no llega `legitimidad` del backend, la estima con clima, expectativa y
 * cumplido en papel; `sinDevolucion` degrada una legitimidad alta a media.
 */
@Component({
  selector: 'app-indicador-legitimidad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="legitimidad">
      <span [class]="'legitimidad-badge ' + clase()">{{ etiqueta() }}</span>
      @if (deterioroSilencioso()) {
        <span class="legitimidad-alerta">Deterioro silencioso</span>
      }
      @if (mostrarDetalle()) {
        <ul class="legitimidad-detalle">
          <li>Clima social: {{ etiquetaClima(climaSocial()) }}</li>
          <li>Expectativa / confianza: {{ etiquetaExpectativa(expectativaNormalizada()) }}</li>
          <li>Cumplido en papel: {{ cumplidoEnPapel() ? 'Sí' : 'No' }}</li>
          <li>Devolución a actores: {{ sinDevolucion() ? 'Pendiente' : 'Registrada' }}</li>
          <li>Riesgo político inmediato: {{ etiquetaRiesgo(riesgoPolitico()) }}</li>
        </ul>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .legitimidad {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .legitimidad-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .legitimidad-alta {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .legitimidad-media {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .legitimidad-baja {
      background: #fdeceb;
      color: #a3402f;
    }
    .legitimidad-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .legitimidad-alerta {
      width: max-content;
      padding: 1px 7px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 10.5px;
      font-weight: 700;
    }
    .legitimidad-detalle {
      margin: 2px 0 0;
      padding-left: 16px;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.45;
    }
  `,
})
export class IndicadorLegitimidadComponent {
  readonly legitimidad = input<Legitimidad | string | null>(null);
  readonly climaSocial = input<ClimaSocial | string | null>(null);
  readonly cumplidoEnPapel = input<boolean | null>(null);
  readonly expectativaConfianza = input<ExpectativaConfianza | string | number | null>(null);
  readonly sinDevolucion = input(false);
  readonly riesgoPolitico = input<RiesgoPolitico | string | null>(null);
  readonly mostrarDetalle = input(true);

  readonly legitimidadEfectiva = computed<Legitimidad | null>(() => {
    const explicita = legitimidadDe(this.legitimidad());
    if (explicita) return explicita;
    const calculada = legitimidadCalculada({
      clima: this.climaSocial(),
      expectativa: this.expectativaConfianza(),
      cumplidoEnPapel: this.cumplidoEnPapel() ?? false,
    });
    if (this.sinDevolucion() && calculada === 'alta') return 'media';
    return calculada;
  });

  readonly etiqueta = computed(() => etiquetaLegitimidad(this.legitimidadEfectiva()));
  readonly clase = computed(() => claseLegitimidad(this.legitimidadEfectiva()));
  readonly deterioroSilencioso = computed(
    () =>
      this.legitimidadEfectiva() === 'baja' &&
      riesgoPoliticoDe(this.riesgoPolitico()) !== 'alto',
  );

  etiquetaClima = etiquetaClima;
  etiquetaExpectativa = etiquetaExpectativaConfianza;
  etiquetaRiesgo = etiquetaRiesgoNivel;

  expectativaNormalizada(): ExpectativaConfianza | null {
    return expectativaConfianzaDe(this.expectativaConfianza());
  }
}
