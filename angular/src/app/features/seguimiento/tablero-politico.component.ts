import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { normalizarColeccion, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { aCaso } from '../../dominio/mapeo';
import type { Caso } from '../../dominio/modelos';
import { formatearFecha } from '../../shared/formato-fecha';
import { aCompromiso, type Compromiso } from '../compromisos/compromiso.mapeo';
import {
  aConflicto,
  claseClima,
  claseEstadoSeguimiento,
  etiquetaClase,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  type Conflicto,
} from './seguimiento.mapeo';

type ConflictoAbierto = {
  compromiso: Compromiso;
  conflicto: Conflicto;
};

/**
 * Tablero político de compromisos y escalamientos.
 *
 * Visible para Alta Dirección, Dirección OAIPCS, sectoristas (lectura) y
 * Administrador. Reúne compromisos priorizados, clima social en riesgo,
 * cadencia vencida, acciones sensibles vinculadas y conflictos abiertos.
 * Solo lectura: no escribe nada.
 */
@Component({
  selector: 'app-tablero-politico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="tablero" aria-label="Tablero político de compromisos y escalamientos">
      <header class="tablero-cabecera">
        <div>
          <h3>Tablero político</h3>
          <p class="tablero-ayuda">
            Compromisos priorizados, clima social en riesgo, cadencia vencida, acciones sensibles
            vinculadas y conflictos abiertos. Vista de solo lectura.
          </p>
        </div>
        <button type="button" class="button-secondary" (click)="recargar()">Recargar</button>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando tablero político…</p>
      } @else {
        <div class="tablero-grid">
          <article class="tablero-card">
            <h4>Priorizados ({{ priorizados().length }})</h4>
            @if (priorizados().length === 0) {
              <p class="form-hint">Sin compromisos priorizados.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of priorizados(); track item.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.codigo }}</span>
                    <span class="tablero-titulo">{{ item.titulo || item.accion }}</span>
                    <span class="tablero-meta">{{ etiquetaClase(item.clase) }} · {{ item.unidad || '—' }}</span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Clima social en riesgo ({{ climaRiesgo().length }})</h4>
            @if (climaRiesgo().length === 0) {
              <p class="form-hint">Sin compromisos con clima cuestionado o tensión latente.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of climaRiesgo(); track item.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.codigo }}</span>
                    <span class="tablero-titulo">{{ item.titulo || item.accion }}</span>
                    <span [class]="'tablero-clima ' + claseClima(item.climaSocial)">
                      {{ etiquetaClima(item.climaSocial) }}
                    </span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Cadencia vencida ({{ vencidos().length }})</h4>
            @if (vencidos().length === 0) {
              <p class="form-hint">Sin alertas de cadencia.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of vencidos(); track item.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.codigo }}</span>
                    <span class="tablero-titulo">{{ item.titulo || item.accion }}</span>
                    <span class="tablero-meta">
                      {{ item.diasSinActualizacion ?? '—' }} días sin movimiento
                    </span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Acciones sensibles vinculadas ({{ accionesVinculadas().length }})</h4>
            @if (accionesVinculadas().length === 0) {
              <p class="form-hint">Sin acciones sensibles derivadas de compromisos.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of accionesVinculadas(); track item.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.codigo }}</span>
                    <span class="tablero-titulo">{{ item.titulo || item.accion }}</span>
                    <span class="tablero-meta">{{ etiquetaEstadoSeguimiento(item.estadoSeguimiento) }}</span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Casos de riesgo alto ({{ casosRiesgo().length }})</h4>
            @if (casosRiesgo().length === 0) {
              <p class="form-hint">Sin casos de riesgo alto.</p>
            } @else {
              <ul class="tablero-lista">
                @for (caso of casosRiesgo(); track caso.id) {
                  <li>
                    <span class="tablero-codigo">{{ caso.codigo }}</span>
                    <span class="tablero-titulo">{{ caso.titulo }}</span>
                    <span class="tablero-meta">{{ caso.region || '—' }}</span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card tablero-card-ancha">
            <h4>Conflictos abiertos ({{ conflictosAbiertos().length }})</h4>
            @if (conflictosAbiertos().length === 0) {
              <p class="form-hint">Sin conflictos abiertos en compromisos multisectoriales.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of conflictosAbiertos(); track item.conflicto.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.compromiso.codigo }}</span>
                    <span class="tablero-titulo">{{ item.compromiso.titulo || item.compromiso.accion }}</span>
                    <span class="tablero-meta">
                      Conflicto {{ item.conflicto.estado }} · {{ item.conflicto.tipo || 'sin tipo' }}
                    </span>
                  </li>
                }
              </ul>
            }
          </article>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .tablero {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .tablero-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .tablero-cabecera h3 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 14px;
      font-weight: 700;
    }
    .tablero-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .tablero-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .tablero-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 10px;
      background: var(--paper, #fff);
      min-width: 0;
    }
    .tablero-card-ancha {
      grid-column: 1 / -1;
    }
    .tablero-card h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .tablero-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .tablero-lista li {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line, #dbe3ea);
      font-size: 12px;
    }
    .tablero-lista li:last-child {
      border-bottom: 0;
      padding-bottom: 0;
    }
    .tablero-codigo {
      color: var(--blue, #2455a2);
      font-size: 11px;
      font-weight: 700;
    }
    .tablero-titulo {
      color: var(--ink-2, #33475b);
      flex: 1 1 160px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .tablero-meta {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .tablero-clima {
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
    @media (max-width: 760px) {
      .tablero-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class TableroPoliticoComponent {
  private readonly http = inject(HttpClient);
  private readonly capacidades = inject(CapacidadesService);

  readonly puedeVer = this.capacidades.puedeVerTableroPolitico;

  readonly conflictosAbiertos = signal<readonly ConflictoAbierto[]>([]);
  readonly cargandoConflictos = signal(false);
  readonly errorConflictos = signal<string | null>(null);

  private readonly recurso = consulta<Compromiso[]>({
    fuente: () => {
      if (!this.puedeVer()) return null;
      return urlConParametros(urlApi('/v1/commitments'), {
        clase: 'all',
        tamano: 100,
        sort: 'priorizado:desc',
      });
    },
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aCompromiso),
  });

  private readonly casosRecurso = consulta<Caso[]>({
    fuente: () => {
      if (!this.puedeVer()) return null;
      return urlConParametros(urlApi('/v1/cases'), {
        riesgo: 'Alto',
        tamano: 10,
        sort: 'recent',
      });
    },
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aCaso),
  });

  /** Acciones sensibles con al menos un vínculo `deriva_de` activo. */
  private readonly vinculadasRecurso = consulta<Compromiso[]>({
    fuente: () => {
      if (!this.puedeVer()) return null;
      return urlConParametros(urlApi('/v1/commitments'), {
        clase: 'accion_sensible',
        vinculo: 'deriva_de',
        tamano: 100,
      });
    },
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aCompromiso),
  });

  readonly casosRiesgo = computed(() => this.casosRecurso.valor() ?? []);
  readonly items = computed(() => this.recurso.valor() ?? []);
  readonly cargando = computed(
    () => this.recurso.estado() === 'cargando' || this.recurso.estado() === 'inactivo',
  );
  readonly error = computed(() => {
    const api = this.recurso.error();
    return api ? api.message : this.errorConflictos();
  });

  readonly priorizados = computed(() => this.items().filter((item) => item.priorizado));
  readonly climaRiesgo = computed(() =>
    this.items().filter(
      (item) => item.climaSocial === 'cuestionado' || item.climaSocial === 'tension_latente',
    ),
  );
  readonly vencidos = computed(() => this.items().filter((item) => item.alertaActualizacion));
  readonly accionesVinculadas = computed(() => this.vinculadasRecurso.valor() ?? []);

  private ultimaCarga = '';

  constructor() {
    effect(() => {
      const items = this.items();
      const clave = items.map((item) => item.id).join(',');
      if (!clave || clave === this.ultimaCarga) return;
      this.ultimaCarga = clave;
      untracked(() => void this.cargarConflictos(items));
    });
  }

  etiquetaClase = etiquetaClase;
  etiquetaClima = etiquetaClima;
  etiquetaEstadoSeguimiento = etiquetaEstadoSeguimiento;
  claseClima = claseClima;
  claseEstadoSeguimiento = claseEstadoSeguimiento;
  fecha = formatearFecha;

  recargar(): void {
    this.recurso.recargar();
    this.casosRecurso.recargar();
    this.vinculadasRecurso.recargar();
    this.ultimaCarga = '';
    void this.cargarConflictos(this.items());
  }

  private async cargarConflictos(items: readonly Compromiso[]): Promise<void> {
    const multisectoriales = items
      .filter((item) => item.clase === 'multisectorial')
      .slice(0, 25);
    if (multisectoriales.length === 0) {
      this.conflictosAbiertos.set([]);
      return;
    }
    this.cargandoConflictos.set(true);
    this.errorConflictos.set(null);
    try {
      const resultados = await Promise.all(
        multisectoriales.map(async (compromiso) => {
          try {
            const bruto = await firstValueFrom(
              this.http.get<unknown>(
                urlApi(`/v1/commitments/${encodeURIComponent(compromiso.id)}`),
                { params: { incluir: 'conflictos' } },
              ),
            );
            const registro = bruto as Record<string, unknown>;
            const crudos = Array.isArray(registro['conflictos'])
              ? (registro['conflictos'] as unknown[])
              : [];
            return crudos
              .map(aConflicto)
              .filter((conflicto) => conflicto.estado !== 'resuelto')
              .map((conflicto) => ({ compromiso, conflicto }));
          } catch {
            return [];
          }
        }),
      );
      this.conflictosAbiertos.set(resultados.flat());
    } catch (fallo) {
      this.errorConflictos.set(aErrorApi(fallo, 'No se pudieron cargar los conflictos.').message);
    } finally {
      this.cargandoConflictos.set(false);
    }
  }
}
