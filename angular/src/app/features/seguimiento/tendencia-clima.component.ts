import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { formatearFecha } from '../../shared/formato-fecha';
import {
  claseClima,
  claseTendenciaClima,
  etiquetaClima,
  etiquetaTendenciaClima,
  tendenciaClimaDe,
  type ClimaHistorialItem,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Historial y tendencia del clima social por compromiso, a partir de los cortes.
 * Acepta el historial ya cargado o lo pide a `/clima-historial`.
 */
@Component({
  selector: 'app-tendencia-clima',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="tendencia" aria-label="Tendencia de clima social">
      <header class="tendencia-cabecera">
        <div>
          <h4>Tendencia de clima social</h4>
          <p class="tendencia-ayuda">Evolución del clima social registrado en los cortes.</p>
        </div>
        @if (compromisoId() && !historial()) {
          <button type="button" class="button-secondary" (click)="cargar()">Recargar</button>
        }
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }

      <div [class]="'tendencia-badge ' + claseTendencia()">{{ etiquetaTendencia() }}</div>

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando historial de clima…</p>
      } @else if (historialEfectivo().length === 0) {
        <p class="form-hint">Sin historial de clima social.</p>
      } @else {
        <ol class="tendencia-lista">
          @for (item of historialEfectivo(); track $index) {
            <li class="tendencia-item">
              <span class="tendencia-fecha">{{ fechaTexto(item.fecha) }}</span>
              <span [class]="'tendencia-clima ' + clase(item.climaSocial)">
                {{ etiqueta(item.climaSocial) }}
              </span>
              @if (item.nota) {
                <small>{{ item.nota }}</small>
              }
            </li>
          }
        </ol>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .tendencia {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .tendencia-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .tendencia-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .tendencia-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .tendencia-badge {
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
    }
    .tendencia-mejora {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .tendencia-deterioro {
      background: #fdeceb;
      color: #a3402f;
    }
    .tendencia-estable {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .tendencia-sin-datos {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .tendencia-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .tendencia-item {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      padding: 6px 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      font-size: 12px;
    }
    .tendencia-fecha {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .tendencia-clima {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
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
    .tendencia-item small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
  `,
})
export class TendenciaClimaComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input<string | null>(null);
  readonly historial = input<readonly ClimaHistorialItem[] | null>(null);
  readonly cargarAlIniciar = input(true);

  readonly items = signal<readonly ClimaHistorialItem[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly historialEfectivo = computed(() => this.historial() ?? this.items());
  readonly tendencia = computed(() => tendenciaClimaDe(this.historialEfectivo()));
  readonly etiquetaTendencia = computed(() => etiquetaTendenciaClima(this.tendencia()));
  readonly claseTendencia = computed(() => claseTendenciaClima(this.tendencia()));

  private ultimoId = '';

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      const historial = this.historial();
      const cargar = this.cargarAlIniciar();
      if (!id || historial || !cargar || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  fechaTexto = formatearFecha;
  etiqueta = etiquetaClima;
  clase = claseClima;

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.servicio.listarClimaHistorial(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo cargar el historial de clima.').message);
    } finally {
      this.cargando.set(false);
    }
  }
}
