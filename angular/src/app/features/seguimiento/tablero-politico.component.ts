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
import {
  FeatureFlagsService,
  incluirDetalleCompromiso,
} from '../../core/feature-flags/feature-flags.service';
import { normalizarColeccion, urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { aCaso } from '../../dominio/mapeo';
import type { Caso } from '../../dominio/modelos';
import { formatearFecha } from '../../shared/formato-fecha';
import { aCompromiso, type Compromiso } from '../compromisos/compromiso.mapeo';
import { IndicadorLegitimidadComponent } from './indicador-legitimidad.component';
import {
  aClimaHistorialItem,
  aConflicto,
  aEscalamiento,
  claseClima,
  claseEstadoSeguimiento,
  claseTendenciaClima,
  etiquetaClase,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaTendenciaClima,
  tendenciaClimaDe,
  type ClimaHistorialItem,
  type Conflicto,
  type Escalamiento,
  type TendenciaClima,
} from './seguimiento.mapeo';

type ConflictoAbierto = {
  compromiso: Compromiso;
  conflicto: Conflicto;
};

type EscalamientoAbierto = {
  compromiso: Compromiso;
  escalamiento: Escalamiento;
};

type IndicadorItem = {
  compromiso: Compromiso;
  motivos: string[];
};

type TendenciaItem = {
  compromiso: Compromiso;
  historial: readonly ClimaHistorialItem[];
  tendencia: TendenciaClima;
};

/**
 * Tablero político de compromisos y escalamientos.
 *
 * Visible para Alta Dirección, Dirección OAIPCS, sectoristas (lectura) y
 * Administrador. Separa dos indicadores que no son lo mismo:
 * - **Riesgo político inmediato**: priorizado, cadencia vencida, conflicto
 *   abierto o caso de riesgo alto.
 * - **Deterioro silencioso de legitimidad**: clima en riesgo, cumplido en papel,
 *   expectativa baja o legitimidad baja, con o sin devolución a actores.
 *
 * Incluye semáforo de legitimidad, escalamientos, cumplido en papel y tendencia
 * de clima. Solo lectura: no escribe nada.
 */
@Component({
  selector: 'app-tablero-politico',
  imports: [IndicadorLegitimidadComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="tablero" aria-label="Tablero político de compromisos y escalamientos">
      <header class="tablero-cabecera">
        <div>
          <h3>Tablero político</h3>
          <p class="tablero-ayuda">
            Riesgo político inmediato y deterioro silencioso de legitimidad, semáforo de
            legitimidad, escalamientos, cumplido en papel y tendencia de clima. Vista de solo
            lectura.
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
          <article class="tablero-card tablero-card-riesgo">
            <h4>Riesgo político inmediato ({{ riesgoPoliticoInmediato().length }})</h4>
            <p class="tablero-ayuda">
              Priorizado, cadencia vencida, conflicto abierto o caso de riesgo alto.
            </p>
            @if (riesgoPoliticoInmediato().length === 0) {
              <p class="form-hint">Sin señales de riesgo político inmediato.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of riesgoPoliticoInmediato(); track item.compromiso.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.compromiso.codigo }}</span>
                    <span class="tablero-titulo">
                      {{ item.compromiso.titulo || item.compromiso.accion }}
                    </span>
                    <span class="tablero-meta">{{ item.motivos.join(' · ') }}</span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card tablero-card-legitimidad">
            <h4>Deterioro silencioso de legitimidad ({{ deterioroSilencioso().length }})</h4>
            <p class="tablero-ayuda">
              Clima en riesgo, cumplido en papel, expectativa o legitimidad baja, sin devolución.
            </p>
            @if (deterioroSilencioso().length === 0) {
              <p class="form-hint">Sin señales de deterioro silencioso.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of deterioroSilencioso(); track item.compromiso.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.compromiso.codigo }}</span>
                    <span class="tablero-titulo">
                      {{ item.compromiso.titulo || item.compromiso.accion }}
                    </span>
                    <span class="tablero-meta">{{ item.motivos.join(' · ') }}</span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Semáforo de legitimidad</h4>
            <div class="tablero-semaforo" role="group" aria-label="Conteo de legitimidad">
              <span class="tablero-semaforo-item legitimidad-alta">
                Alta <b>{{ semaforoLegitimidad().alta }}</b>
              </span>
              <span class="tablero-semaforo-item legitimidad-media">
                Media <b>{{ semaforoLegitimidad().media }}</b>
              </span>
              <span class="tablero-semaforo-item legitimidad-baja">
                Baja <b>{{ semaforoLegitimidad().baja }}</b>
              </span>
              <span class="tablero-semaforo-item legitimidad-sin-dato">
                Sin dato <b>{{ semaforoLegitimidad().sinDato }}</b>
              </span>
            </div>
            <ul class="tablero-lista">
              @for (item of items(); track item.id) {
                <li>
                  <span class="tablero-codigo">{{ item.codigo }}</span>
                  <span class="tablero-titulo">{{ item.titulo || item.accion }}</span>
                  <app-indicador-legitimidad
                    [legitimidad]="item.legitimidad"
                    [climaSocial]="item.climaSocial"
                    [cumplidoEnPapel]="item.cumplidoEnPapel"
                    [expectativaConfianza]="item.expectativaConfianza"
                    [sinDevolucion]="!tieneDevolucion(item.id)"
                    [riesgoPolitico]="item.riesgoPolitico"
                    [mostrarDetalle]="false"
                  />
                </li>
              }
            </ul>
          </article>

          <article class="tablero-card">
            <h4>Escalamientos ({{ escalamientos().length }})</h4>
            @if (escalamientos().length === 0) {
              <p class="form-hint">Sin escalamientos registrados.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of escalamientos(); track item.escalamiento.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.compromiso.codigo }}</span>
                    <span class="tablero-titulo">
                      {{ item.escalamiento.destinatario || 'Alta Dirección' }}
                    </span>
                    <span class="tablero-meta">
                      {{ item.escalamiento.motivo || 'Sin motivo' }}
                      @if (item.escalamiento.fecha) {
                        · {{ fecha(item.escalamiento.fecha) }}
                      }
                    </span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Cumplido en papel ({{ cumplidoEnPapel().length }})</h4>
            @if (cumplidoEnPapel().length === 0) {
              <p class="form-hint">Sin compromisos cumplidos en papel.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of cumplidoEnPapel(); track item.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.codigo }}</span>
                    <span class="tablero-titulo">{{ item.titulo || item.accion }}</span>
                    <span class="tablero-clima clima-cuestionado">Cumplido en papel</span>
                  </li>
                }
              </ul>
            }
          </article>

          <article class="tablero-card">
            <h4>Tendencia de clima ({{ tendenciaClima().length }})</h4>
            @if (tendenciaClima().length === 0) {
              <p class="form-hint">Sin historial de clima suficiente.</p>
            } @else {
              <ul class="tablero-lista">
                @for (item of tendenciaClima(); track item.compromiso.id) {
                  <li>
                    <span class="tablero-codigo">{{ item.compromiso.codigo }}</span>
                    <span class="tablero-titulo">
                      {{ item.compromiso.titulo || item.compromiso.accion }}
                    </span>
                    <span [class]="'tablero-clima ' + claseTendencia(item.tendencia)">
                      {{ etiquetaTendencia(item.tendencia) }}
                    </span>
                  </li>
                }
              </ul>
            }
          </article>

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
    .tablero-card-riesgo {
      border-left: 4px solid #a3402f;
    }
    .tablero-card-legitimidad {
      border-left: 4px solid #8a5a12;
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
    .clima-alineado,
    .tendencia-mejora {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .clima-tension,
    .tendencia-estable {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .clima-cuestionado,
    .tendencia-deterioro {
      background: #fdeceb;
      color: #a3402f;
    }
    .clima-sin-dato,
    .tendencia-sin-datos {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .tablero-semaforo {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tablero-semaforo-item {
      display: inline-flex;
      align-items: baseline;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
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
  private readonly flags = inject(FeatureFlagsService);

  readonly puedeVer = this.capacidades.puedeVerTableroPolitico;
  readonly incluirDetalle = computed(() => incluirDetalleCompromiso(this.flags));

  readonly conflictosAbiertos = signal<readonly ConflictoAbierto[]>([]);
  readonly escalamientos = signal<readonly EscalamientoAbierto[]>([]);
  readonly idsConDevolucion = signal<ReadonlySet<string>>(new Set());
  readonly climaHistorialPorId = signal<Readonly<Record<string, readonly ClimaHistorialItem[]>>>({});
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

  /** Riesgo político inmediato: priorizado, cadencia vencida, conflicto o caso de riesgo alto. */
  readonly riesgoPoliticoInmediato = computed<readonly IndicadorItem[]>(() => {
    const conflictosPorCompromiso = new Map<string, number>();
    for (const item of this.conflictosAbiertos()) {
      conflictosPorCompromiso.set(
        item.compromiso.id,
        (conflictosPorCompromiso.get(item.compromiso.id) ?? 0) + 1,
      );
    }
    const casosRiesgo = new Set(this.casosRiesgo().map((caso) => caso.id));
    return this.items()
      .map((compromiso) => {
        const motivos: string[] = [];
        if (compromiso.priorizado) motivos.push('Priorizado');
        if (compromiso.alertaActualizacion) motivos.push('Cadencia vencida');
        if ((conflictosPorCompromiso.get(compromiso.id) ?? 0) > 0) {
          motivos.push('Conflicto abierto');
        }
        if (compromiso.casoId && casosRiesgo.has(compromiso.casoId)) {
          motivos.push('Caso de riesgo alto');
        }
        return { compromiso, motivos };
      })
      .filter((item) => item.motivos.length > 0);
  });

  /** Deterioro silencioso: clima en riesgo, cumplido en papel, expectativa o legitimidad baja. */
  readonly deterioroSilencioso = computed<readonly IndicadorItem[]>(() => {
    const conDevolucion = this.idsConDevolucion();
    return this.items()
      .map((compromiso) => {
        const motivos: string[] = [];
        if (
          compromiso.climaSocial === 'cuestionado' ||
          compromiso.climaSocial === 'tension_latente'
        ) {
          motivos.push(`Clima: ${etiquetaClima(compromiso.climaSocial)}`);
        }
        if (compromiso.cumplidoEnPapel) motivos.push('Cumplido en papel');
        if (compromiso.expectativaConfianza === 'baja') motivos.push('Expectativa baja');
        if (compromiso.legitimidad === 'baja') motivos.push('Legitimidad baja');
        if (motivos.length === 0) return { compromiso, motivos };
        if (!conDevolucion.has(compromiso.id)) motivos.push('Sin devolución');
        return { compromiso, motivos };
      })
      .filter((item) => item.motivos.length > 0);
  });

  readonly semaforoLegitimidad = computed(() => {
    const conteo = { alta: 0, media: 0, baja: 0, sinDato: 0 };
    for (const item of this.items()) {
      if (item.legitimidad === 'alta') conteo.alta += 1;
      else if (item.legitimidad === 'media') conteo.media += 1;
      else if (item.legitimidad === 'baja') conteo.baja += 1;
      else conteo.sinDato += 1;
    }
    return conteo;
  });

  readonly cumplidoEnPapel = computed(() =>
    this.items().filter((item) => item.cumplidoEnPapel),
  );

  readonly tendenciaClima = computed<readonly TendenciaItem[]>(() => {
    const mapa = this.climaHistorialPorId();
    return this.items()
      .map((compromiso) => {
        const historial = mapa[compromiso.id] ?? [];
        return { compromiso, historial, tendencia: tendenciaClimaDe(historial) };
      })
      .filter((item) => item.tendencia !== 'sin_datos');
  });

  private ultimaCarga = '';

  constructor() {
    void this.flags.cargar();
    effect(() => {
      const items = this.items();
      const incluir = this.incluirDetalle();
      const clave = `${items.map((item) => item.id).join(',')}|${incluir}`;
      if (!clave || clave === this.ultimaCarga) return;
      this.ultimaCarga = clave;
      untracked(() => void this.cargarDetalles(items));
    });
  }

  etiquetaClase = etiquetaClase;
  etiquetaClima = etiquetaClima;
  etiquetaEstadoSeguimiento = etiquetaEstadoSeguimiento;
  claseClima = claseClima;
  claseEstadoSeguimiento = claseEstadoSeguimiento;
  claseTendencia = claseTendenciaClima;
  etiquetaTendencia = etiquetaTendenciaClima;
  fecha = formatearFecha;

  tieneDevolucion(id: string): boolean {
    return this.idsConDevolucion().has(id);
  }

  recargar(): void {
    this.recurso.recargar();
    this.casosRecurso.recargar();
    this.vinculadasRecurso.recargar();
    this.ultimaCarga = '';
    void this.cargarDetalles(this.items());
  }

  private async cargarDetalles(items: readonly Compromiso[]): Promise<void> {
    const visibles = items.slice(0, 25);
    if (visibles.length === 0) {
      this.conflictosAbiertos.set([]);
      this.escalamientos.set([]);
      this.idsConDevolucion.set(new Set());
      this.climaHistorialPorId.set({});
      return;
    }
    this.cargandoConflictos.set(true);
    this.errorConflictos.set(null);
    try {
      const resultados = await Promise.all(
        visibles.map(async (compromiso) => {
          try {
            const bruto = await firstValueFrom(
              this.http.get<unknown>(
                urlApi(`/v1/commitments/${encodeURIComponent(compromiso.id)}`),
                { params: { incluir: this.incluirDetalle() } },
              ),
            );
            const registro = bruto as Record<string, unknown>;
            const conflictos = Array.isArray(registro['conflictos'])
              ? (registro['conflictos'] as unknown[])
              : [];
            const escalamientos = Array.isArray(registro['escalamientos'])
              ? (registro['escalamientos'] as unknown[])
              : [];
            const devoluciones = Array.isArray(registro['devoluciones'])
              ? (registro['devoluciones'] as unknown[])
              : [];
            const clima = Array.isArray(registro['climaHistorial'])
              ? (registro['climaHistorial'] as unknown[]).map(aClimaHistorialItem)
              : [];
            return {
              compromiso,
              conflictos: conflictos
                .map(aConflicto)
                .filter((conflicto) => conflicto.estado !== 'resuelto'),
              escalamientos: escalamientos.map(aEscalamiento),
              tieneDevolucion: devoluciones.length > 0,
              clima,
            };
          } catch {
            return {
              compromiso,
              conflictos: [],
              escalamientos: [],
              tieneDevolucion: false,
              clima: [],
            };
          }
        }),
      );
      this.conflictosAbiertos.set(
        resultados.flatMap((resultado) =>
          resultado.conflictos.map((conflicto) => ({
            compromiso: resultado.compromiso,
            conflicto,
          })),
        ),
      );
      this.escalamientos.set(
        resultados.flatMap((resultado) =>
          resultado.escalamientos.map((escalamiento) => ({
            compromiso: resultado.compromiso,
            escalamiento,
          })),
        ),
      );
      const conDevolucion = new Set<string>();
      const climaPorId: Record<string, readonly ClimaHistorialItem[]> = {};
      for (const resultado of resultados) {
        if (resultado.tieneDevolucion) conDevolucion.add(resultado.compromiso.id);
        if (resultado.clima.length > 0) climaPorId[resultado.compromiso.id] = resultado.clima;
      }
      this.idsConDevolucion.set(conDevolucion);
      this.climaHistorialPorId.set(climaPorId);
    } catch (fallo) {
      this.errorConflictos.set(
        aErrorApi(fallo, 'No se pudieron cargar los detalles del tablero.').message,
      );
    } finally {
      this.cargandoConflictos.set(false);
    }
  }
}
