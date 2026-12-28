import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { formatearFecha } from '../../shared/formato-fecha';
import { IndicadorLegitimidadComponent } from './indicador-legitimidad.component';
import { PercepcionPublicaComponent } from './percepcion-publica.component';
import {
  claseClima,
  claseEstadoSeguimiento,
  clasePercepcionActores,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaPercepcionActores,
  type ClimaSocial,
  type EstadoSeguimiento,
  type ExpectativaConfianza,
  type Legitimidad,
  type PercepcionActor,
  type PercepcionActores,
} from './seguimiento.mapeo';

export type RendicionCuentasCompromiso = {
  codigo?: string | null;
  titulo?: string | null;
  accion?: string | null;
  estadoSeguimiento?: EstadoSeguimiento | string | null;
  descripcionActual?: string | null;
  climaSocial?: ClimaSocial | string | null;
  legitimidad?: Legitimidad | string | null;
  expectativaConfianza?: ExpectativaConfianza | string | number | null;
  proximaRevisionRecurrencia?: string | null;
  resultadosIntangibles?: string | null;
  evidenciaRecepcionSocial?: string | null;
  percepcionActores?: PercepcionActores | string | null;
  cumplidoEnPapel?: boolean | null;
};

/**
 * Vista «Rendición de cuentas» orientada a actores: lenguaje claro, estado,
 * avance, próximo paso y captura de percepción pública.
 */
@Component({
  selector: 'app-rendicion-cuentas',
  imports: [IndicadorLegitimidadComponent, PercepcionPublicaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rendicion" aria-label="Rendición de cuentas">
      <header class="rendicion-cabecera">
        <div>
          <p class="micro-label">{{ compromiso().codigo || 'Compromiso' }}</p>
          <h3>{{ titulo() }}</h3>
        </div>
        <div class="rendicion-badges">
          <span [class]="'rendicion-badge ' + claseEstado()">{{ etiquetaEstado() }}</span>
          <span [class]="'rendicion-badge ' + claseClima()">{{ etiquetaClima() }}</span>
        </div>
      </header>

      <div class="rendicion-bloque">
        <h4>¿Qué se ha hecho?</h4>
        <p>{{ avance() }}</p>
      </div>

      <div class="rendicion-bloque">
        <h4>Próximo paso</h4>
        <p>{{ proximoPaso() }}</p>
      </div>

      @if (compromiso().resultadosIntangibles || compromiso().evidenciaRecepcionSocial) {
        <div class="rendicion-bloque">
          <h4>Resultados intangibles y recepción social</h4>
          @if (compromiso().resultadosIntangibles) {
            <p>{{ compromiso().resultadosIntangibles }}</p>
          }
          @if (compromiso().evidenciaRecepcionSocial) {
            <small>Evidencia: {{ compromiso().evidenciaRecepcionSocial }}</small>
          }
        </div>
      }

      <div class="rendicion-bloque">
        <h4>Legitimidad y percepción</h4>
        <app-indicador-legitimidad
          [legitimidad]="compromiso().legitimidad ?? null"
          [climaSocial]="compromiso().climaSocial ?? null"
          [cumplidoEnPapel]="compromiso().cumplidoEnPapel ?? null"
          [expectativaConfianza]="compromiso().expectativaConfianza ?? null"
          [mostrarDetalle]="true"
        />
        @if (compromiso().percepcionActores) {
          <span [class]="'rendicion-badge ' + clasePercepcion()">
            Percepción de actores: {{ etiquetaPercepcion() }}
          </span>
        }
      </div>

      @if (compromisoId(); as id) {
        <app-percepcion-publica
          [compromisoId]="id"
          [soloLectura]="soloLectura()"
          (enviada)="percepcionEnviada.emit($event)"
        />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .rendicion {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .rendicion-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .rendicion-cabecera h3 {
      margin: 2px 0 0;
      color: var(--ink, #17283a);
      font-size: 15px;
      font-weight: 700;
    }
    .rendicion-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .rendicion-badge {
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .seg-cumplido {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .seg-desestimado {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .seg-incumplido {
      background: #fdeceb;
      color: #a3402f;
    }
    .seg-en-proceso {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .seg-sin-informacion {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .clima-alineado {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .clima-tension {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .clima-cuestionado {
      background: #fdeceb;
      color: #a3402f;
    }
    .clima-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .percepcion-favorable {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .percepcion-neutra {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .percepcion-desfavorable {
      background: #fdeceb;
      color: #a3402f;
    }
    .percepcion-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .rendicion-bloque {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .rendicion-bloque h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .rendicion-bloque p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .rendicion-bloque small {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }
  `,
})
export class RendicionCuentasComponent {
  readonly compromiso = input.required<RendicionCuentasCompromiso>();
  readonly compromisoId = input<string | null>(null);
  readonly soloLectura = input(false);

  readonly percepcionEnviada = output<PercepcionActor>();

  readonly titulo = computed(
    () => this.compromiso().titulo || this.compromiso().accion || 'Compromiso sin título',
  );
  readonly avance = computed(
    () =>
      this.compromiso().descripcionActual ||
      this.compromiso().accion ||
      'Sin avance registrado.',
  );
  readonly proximoPaso = computed(() => {
    const fecha = this.compromiso().proximaRevisionRecurrencia;
    return fecha
      ? `Próxima revisión de recurrencia: ${formatearFecha(fecha)}.`
      : 'Sin próximo paso registrado.';
  });

  readonly etiquetaEstado = computed(() =>
    etiquetaEstadoSeguimiento(this.compromiso().estadoSeguimiento),
  );
  readonly claseEstado = computed(() =>
    claseEstadoSeguimiento(this.compromiso().estadoSeguimiento),
  );
  readonly etiquetaClima = computed(() => etiquetaClima(this.compromiso().climaSocial));
  readonly claseClima = computed(() => claseClima(this.compromiso().climaSocial));
  readonly etiquetaPercepcion = computed(() =>
    etiquetaPercepcionActores(this.compromiso().percepcionActores),
  );
  readonly clasePercepcion = computed(() =>
    clasePercepcionActores(this.compromiso().percepcionActores),
  );
}
