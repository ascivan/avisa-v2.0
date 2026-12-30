import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { aErrorApi } from '../../core/http/errores';
import { formatearFecha } from '../../shared/formato-fecha';
import type { Documento } from '../documentos/documento.mapeo';
import {
  claseRiesgoNivel,
  claseTendenciaRiesgoClima,
  etiquetaRiesgoNivel,
  etiquetaTendenciaRiesgoClima,
  etiquetaTipoClimaReporte,
  tendenciaRiesgoClimaDe,
  type ClimaReporte,
} from '../seguimiento/seguimiento.mapeo';
import { SeguimientoService } from '../seguimiento/seguimiento.service';

/**
 * Historial de reportes de clima social vinculados a un compromiso.
 *
 * Los reportes son documentos de `core.documentos` (Anexo 04/05) vinculados
 * mediante `core.compromiso_clima_reportes` (migración 121). El bloque permite
 * abrir el detalle del documento, vincular un reporte existente, desvincularlo
 * y crear uno nuevo en la vista de Clima social.
 */
@Component({
  selector: 'app-clima-reportes-historial',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="detail-section" aria-labelledby="historial-clima-reportes">
      <div class="clima-reportes-cabecera">
        <div>
          <h3 id="historial-clima-reportes">Historial de Clima Social</h3>
          <p class="form-hint">Reportes de clima social vinculados al compromiso.</p>
        </div>
        <div class="clima-reportes-acciones">
          @if (puedeEscribir()) {
            <button type="button" class="button-secondary" (click)="abrirVinculo()">
              Vincular reporte
            </button>
          }
          <button type="button" class="button-primary" (click)="crearNuevo()">
            Crear nuevo Clima Social
          </button>
        </div>
      </div>

      <div [class]="'clima-reportes-tendencia ' + claseTendencia()">
        <span>Tendencia de riesgo</span>
        <strong>{{ etiquetaTendencia() }}</strong>
      </div>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando reportes de clima social…</p>
      } @else if (ordenados().length === 0) {
        <p class="form-hint">Sin reportes de clima social vinculados.</p>
      } @else {
        <ul class="clima-reportes-lista">
          @for (reporte of ordenados(); track reporte.id) {
            <li class="clima-reporte">
              <div class="clima-reporte-cabecera">
                <a
                  class="clima-reporte-titulo"
                  [routerLink]="['/documentos']"
                  [queryParams]="{ abrir: reporte.documentoId }"
                >
                  <span class="clima-reporte-codigo">{{ reporte.codigo || 'Sin código' }}</span>
                  <span>{{ reporte.titulo || 'Sin título' }}</span>
                </a>
                <span [class]="'clima-riesgo ' + claseRiesgo(reporte.nivelRiesgo)">
                  {{ etiquetaRiesgo(reporte.nivelRiesgo) }}
                </span>
              </div>
              <div class="clima-reporte-meta">
                <span>Fecha de emisión: {{ fechaTexto(reporte.fecha) }}</span>
                <span>Tipo: {{ etiquetaTipo(reporte) }}</span>
              </div>
              @if (reporte.resumen) {
                <p class="form-hint">{{ reporte.resumen }}</p>
              }
              <div class="clima-reporte-acciones">
                <a
                  class="badge-enlace"
                  [routerLink]="['/documentos']"
                  [queryParams]="{ abrir: reporte.documentoId }"
                >
                  Abrir detalle
                </a>
                @if (reporte.enlace) {
                  <a class="badge-enlace" [href]="reporte.enlace" target="_blank" rel="noopener">
                    Ver PDF
                  </a>
                }
                @if (puedeEscribir()) {
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="desvinculandoId() === reporte.id"
                    (click)="desvincular(reporte)"
                  >
                    {{ desvinculandoId() === reporte.id ? 'Desvinculando…' : 'Desvincular' }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }

      @if (errorDesvinculo(); as mensajeDesvinculo) {
        <p class="form-error" role="alert">{{ mensajeDesvinculo }}</p>
      }

      @if (buscando()) {
        <div class="clima-vinculo-form">
          <h4>Vincular reporte de clima social existente</h4>
          <label class="form-label" for="clima-reporte-buscar">Buscar reporte</label>
          <input
            id="clima-reporte-buscar"
            class="form-input"
            type="search"
            placeholder="Código o título del reporte"
            [value]="busqueda()"
            (input)="alBuscar($event)"
          />
          @if (buscandoReportes()) {
            <p class="form-hint" role="status">Buscando reportes…</p>
          } @else if (errorBusqueda(); as mensajeBusqueda) {
            <p class="form-error" role="alert">{{ mensajeBusqueda }}</p>
          } @else if (resultados().length === 0) {
            <p class="form-hint">Sin reportes de clima social disponibles.</p>
          } @else {
            <ul class="clima-reporte-resultados">
              @for (documento of resultados(); track documento.id) {
                <li>
                  <button
                    type="button"
                    class="clima-reporte-opcion"
                    [disabled]="vinculando()"
                    (click)="vincular(documento)"
                  >
                    <span class="clima-reporte-codigo">{{ documento.codigo || 'Sin código' }}</span>
                    <span class="clima-reporte-titulo-texto">
                      {{ documento.titulo || 'Sin título' }}
                    </span>
                    <span class="clima-reporte-meta-texto">
                      {{ fechaTexto(documento.fecha) }} ·
                      {{ documento.tipoNombre || documento.tipo || 'Clima social' }}
                    </span>
                  </button>
                </li>
              }
            </ul>
          }
          @if (errorVinculo(); as mensajeVinculo) {
            <p class="form-error" role="alert">{{ mensajeVinculo }}</p>
          }
          <div class="clima-reportes-acciones">
            <button
              type="button"
              class="button-secondary"
              [disabled]="vinculando()"
              (click)="cerrarVinculo()"
            >
              Cancelar
            </button>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .clima-reportes-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .clima-reportes-cabecera h3 {
      margin: 0;
    }
    .clima-reportes-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .clima-reportes-tendencia {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 8px 0;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
    }
    .clima-reportes-tendencia span {
      font-weight: 500;
    }
    .tendencia-riesgo-aumento {
      background: #fdeceb;
      color: #a3402f;
    }
    .tendencia-riesgo-descenso {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .tendencia-riesgo-estable {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .tendencia-riesgo-sin-datos {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .clima-reportes-lista,
    .clima-reporte-resultados {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    .clima-reporte {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .clima-reporte-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .clima-reporte-titulo {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      text-decoration: none;
    }
    .clima-reporte-titulo:hover {
      text-decoration: underline;
    }
    .clima-reporte-codigo {
      font-weight: 700;
    }
    .clima-reporte-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }
    .clima-reporte-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .clima-riesgo {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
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
    .clima-vinculo-form {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 10px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: #fbfcfd;
    }
    .clima-vinculo-form h4 {
      margin: 0;
      font-size: 12.5px;
    }
    .clima-reporte-opcion {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 6px;
      background: #fff;
      text-align: left;
      cursor: pointer;
    }
    .clima-reporte-opcion:hover {
      border-color: var(--blue, #2f6fb0);
      background: #fafcfe;
    }
    .clima-reporte-titulo-texto {
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .clima-reporte-meta-texto {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.3px;
      text-transform: uppercase;
    }
  `,
})
export class ClimaReportesHistorialComponent {
  private readonly servicio = inject(SeguimientoService);
  private readonly destruccion = inject(DestroyRef);

  readonly compromisoId = input<string>('');
  readonly reportes = input<readonly ClimaReporte[] | null>(null);
  readonly puedeEscribir = input(false);

  readonly cambio = output<void>();
  readonly crear = output<void>();

  readonly items = signal<readonly ClimaReporte[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly buscando = signal(false);
  readonly busqueda = signal('');
  readonly resultados = signal<readonly Documento[]>([]);
  readonly buscandoReportes = signal(false);
  readonly errorBusqueda = signal<string | null>(null);
  readonly vinculando = signal(false);
  readonly errorVinculo = signal<string | null>(null);
  readonly desvinculandoId = signal<string | null>(null);
  readonly errorDesvinculo = signal<string | null>(null);

  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  private ultimoId = '';

  readonly reportesEfectivos = computed(() => this.reportes() ?? this.items());
  readonly ordenados = computed(() =>
    [...this.reportesEfectivos()].sort((a, b) =>
      (b.fecha ?? '').localeCompare(a.fecha ?? ''),
    ),
  );
  readonly tendencia = computed(() => tendenciaRiesgoClimaDe(this.reportesEfectivos()));
  readonly etiquetaTendencia = computed(() => etiquetaTendenciaRiesgoClima(this.tendencia()));
  readonly claseTendencia = computed(() => claseTendenciaRiesgoClima(this.tendencia()));

  readonly fechaTexto = formatearFecha;
  readonly etiquetaRiesgo = etiquetaRiesgoNivel;
  readonly claseRiesgo = claseRiesgoNivel;
  readonly etiquetaTipo = (reporte: ClimaReporte): string =>
    etiquetaTipoClimaReporte(reporte.tipo, reporte.tipoNombre);

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      const reportes = this.reportes();
      if (!id || reportes !== null || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });

    this.destruccion.onDestroy(() => clearTimeout(this.temporizadorBusqueda));
  }

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.servicio.listarClimaReportes(id));
    } catch (fallo) {
      this.error.set(
        aErrorApi(fallo, 'No se pudieron cargar los reportes de clima social.').message,
      );
    } finally {
      this.cargando.set(false);
    }
  }

  abrirVinculo(): void {
    this.buscando.set(true);
    this.errorVinculo.set(null);
    this.errorBusqueda.set(null);
    this.busqueda.set('');
    void this.buscar('');
  }

  cerrarVinculo(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.buscando.set(false);
    this.busqueda.set('');
    this.resultados.set([]);
    this.errorBusqueda.set(null);
    this.errorVinculo.set(null);
  }

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busqueda.set(valor);
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => void this.buscar(valor), 300);
  }

  async buscar(texto: string): Promise<void> {
    this.buscandoReportes.set(true);
    this.errorBusqueda.set(null);
    try {
      this.resultados.set(await this.servicio.buscarReportesClima(texto));
    } catch (fallo) {
      this.resultados.set([]);
      this.errorBusqueda.set(
        aErrorApi(fallo, 'No se pudieron buscar reportes de clima social.').message,
      );
    } finally {
      this.buscandoReportes.set(false);
    }
  }

  async vincular(documento: Documento): Promise<void> {
    if (this.vinculando()) return;
    const id = this.compromisoId();
    if (!id || !documento.id) return;
    this.vinculando.set(true);
    this.errorVinculo.set(null);
    try {
      const reporte = await this.servicio.vincularClimaReporte(id, documento.id);
      this.items.update((lista) => [
        reporte,
        ...lista.filter((item) => item.id !== reporte.id),
      ]);
      this.buscando.set(false);
      this.busqueda.set('');
      this.resultados.set([]);
      this.cambio.emit();
    } catch (fallo) {
      const error = aErrorApi(fallo, 'No se pudo vincular el reporte de clima social.');
      this.errorVinculo.set(
        error.codigo === 'VINCULO_DUPLICADO'
          ? 'El reporte de clima social ya está vinculado al compromiso.'
          : error.message,
      );
    } finally {
      this.vinculando.set(false);
    }
  }

  async desvincular(reporte: ClimaReporte): Promise<void> {
    if (this.desvinculandoId()) return;
    const id = this.compromisoId();
    if (!id) return;
    this.desvinculandoId.set(reporte.id);
    this.errorDesvinculo.set(null);
    try {
      await this.servicio.desvincularClimaReporte(id, reporte.id);
      this.items.update((lista) => lista.filter((item) => item.id !== reporte.id));
      this.cambio.emit();
    } catch (fallo) {
      this.errorDesvinculo.set(
        aErrorApi(fallo, 'No se pudo desvincular el reporte de clima social.').message,
      );
    } finally {
      this.desvinculandoId.set(null);
    }
  }

  crearNuevo(): void {
    this.crear.emit();
  }
}
