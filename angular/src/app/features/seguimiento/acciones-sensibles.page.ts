import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { formatearFecha, formatearFechaHora } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';
import {
  aCatalogosCompromiso,
  aCompromiso,
  aDetalleCompromiso,
  type CatalogosCompromiso,
  type Compromiso,
  type DetalleCompromiso,
} from '../compromisos/compromiso.mapeo';
import { ActualizacionFormComponent } from './actualizacion-form.component';
import { AltaSeguimientoComponent } from './alta-seguimiento.component';
import { AlertaActualizacionComponent } from './alerta-actualizacion.component';
import { HitosPanelComponent } from './hitos-panel.component';
import { IaChatComponent } from './ia-chat.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import { MensajeRetornoComponent } from './mensaje-retorno.component';
import { VinculosPanelComponent } from './vinculos-panel.component';
import {
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  MADUREZ_PROBATORIA,
  claseClima,
  claseEstadoSeguimiento,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  type ClimaSocial,
  type EstadoSeguimiento,
  type HitoSeguimiento,
  type MadurezProbatoria,
} from './seguimiento.mapeo';

type Pestana = 'actualizacion' | 'hitos' | 'historial' | 'ia' | 'vinculos' | 'mensaje';

/**
 * Vista de acciones sensibles: inbox con hitos, historial, madurez probatoria,
 * alerta de 21 días, clima social y vínculos.
 */
@Component({
  selector: 'app-acciones-sensibles',
  imports: [
    IconoComponent,
    PaginacionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
    ActualizacionFormComponent,
    AltaSeguimientoComponent,
    AlertaActualizacionComponent,
    HitosPanelComponent,
    IaChatComponent,
    MadurezProbatoriaComponent,
    MensajeRetornoComponent,
    VinculosPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body" aria-labelledby="titulo-acciones-sensibles">
      <header class="view-head">
        <div>
          <h1 id="titulo-acciones-sensibles">Acciones sensibles</h1>
          <p class="view-sub">
            Responsabilidades concretas de áreas con seguimiento frecuente, hitos y alerta de 21
            días.
          </p>
        </div>
        @if (puedeEscribir()) {
          <button type="button" class="button-primary" (click)="altaAbierta.set(true)">
            Nueva acción sensible
          </button>
        }
      </header>

      <div class="filter-bar filter-bar-wrap">
        <label class="search-field">
          <app-icono nombre="buscar" [tamano]="14" />
          <input
            type="search"
            placeholder="Buscar por código o título"
            aria-label="Buscar acciones sensibles"
            [value]="q()"
            (input)="q.set(valorDe($event))"
          />
        </label>

        <label class="select-filter">
          Área
          <select aria-label="Filtrar por área" (change)="area.set(valorDe($event))">
            <option value="" [selected]="!area()">Todas</option>
            @for (unidad of unidades(); track unidad.valor) {
              <option [value]="unidad.valor" [selected]="unidad.valor === area()">
                {{ unidad.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Estado
          <select aria-label="Filtrar por estado de seguimiento" (change)="estado.set(estadoDe($event))">
            <option value="" [selected]="!estado()">Todos</option>
            @for (opcion of estados; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === estado()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Clima social
          <select aria-label="Filtrar por clima social" (change)="clima.set(climaDe($event))">
            <option value="" [selected]="!clima()">Todos</option>
            @for (opcion of climas; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === clima()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Madurez probatoria
          <select aria-label="Filtrar por madurez probatoria" (change)="madurez.set(madurezDe($event))">
            <option value="" [selected]="!madurez()">Todas</option>
            @for (opcion of madureces; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === madurez()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Alerta 21 días
          <select aria-label="Filtrar por alerta de actualización" (change)="alerta.set(valorDe($event))">
            <option value="" [selected]="!alerta()">Todas</option>
            <option value="true" [selected]="alerta() === 'true'">Con alerta</option>
            <option value="false" [selected]="alerta() === 'false'">Sin alerta</option>
          </select>
        </label>

        <label class="select-filter">
          Priorizado
          <select aria-label="Filtrar por priorizado" (change)="priorizado.set(valorDe($event))">
            <option value="" [selected]="!priorizado()">Todos</option>
            <option value="true" [selected]="priorizado() === 'true'">Sí</option>
            <option value="false" [selected]="priorizado() === 'false'">No</option>
          </select>
        </label>

        <button type="button" class="button-secondary" (click)="limpiar()">Limpiar filtros</button>
      </div>

      @if (error(); as mensaje) {
        <div class="empty-state" role="alert">
          <p>{{ mensaje }}</p>
          <button type="button" class="button-secondary" (click)="recargar()">Reintentar</button>
        </div>
      } @else {
        <app-tabla
          [columnas]="columnas"
          [filas]="filas()"
          [cargando]="cargando()"
          [clicable]="true"
          vacio="No hay acciones sensibles para los filtros seleccionados."
          (filaClic)="abrir($event)"
        >
          <ng-template appCeldaTabla="codigo" let-fila>
            <button
              type="button"
              class="table-link"
              (click)="abrirFila(fila); $event.stopPropagation()"
            >
              {{ fila.codigo }}
            </button>
          </ng-template>

          <ng-template appCeldaTabla="titulo" let-fila>
            <span>{{ fila.titulo || fila.accion || '—' }}</span>
          </ng-template>

          <ng-template appCeldaTabla="estado" let-fila>
            <span [class]="'seg-badge ' + claseEstado(fila.estadoSeguimiento)">
              {{ etiquetaEstado(fila.estadoSeguimiento) }}
            </span>
          </ng-template>

          <ng-template appCeldaTabla="madurez" let-fila>
            <app-madurez-probatoria [valor]="fila.madurezProbatoria" [soloLectura]="true" />
          </ng-template>

          <ng-template appCeldaTabla="clima" let-fila>
            <span [class]="'clima-badge ' + claseClima(fila.climaSocial)">
              {{ etiquetaClima(fila.climaSocial) }}
            </span>
          </ng-template>

          <ng-template appCeldaTabla="alerta" let-fila>
            <app-alerta-actualizacion
              clase="accion_sensible"
              [cadenciaDias]="fila.cadenciaDias"
              [diasSinActualizacion]="fila.diasSinActualizacion"
              [alerta]="fila.alertaActualizacion"
              [fechaUltimaActualizacion]="fila.fechaUltimaActualizacion"
            />
          </ng-template>

          <ng-template appCeldaTabla="ultima" let-fila>
            <span>{{ fecha(fila.fechaUltimaActualizacion) }}</span>
          </ng-template>
        </app-tabla>

        @if (total() > 0) {
          <app-paginacion
            [pagina]="pagina()"
            [tamano]="tamano()"
            [total]="total()"
            (paginaCambia)="pagina.set($event)"
            (tamanoCambia)="cambiarTamano($event)"
          />
        }
      }
    </section>

    @if (seleccionado(); as accion) {
      <div class="drawer-scrim" (click)="alFondo($event)">
        <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="panel-accion-titulo">
          <header class="drawer-head">
            <div>
              <div class="panel-badges">
                <span [class]="'seg-badge ' + claseEstado(accion.estadoSeguimiento)">
                  {{ etiquetaEstado(accion.estadoSeguimiento) }}
                </span>
                <span class="badge">Acción sensible</span>
                @if (accion.priorizado) {
                  <span class="badge">Priorizado</span>
                }
              </div>
              <p class="micro-label">{{ accion.codigo }}</p>
              <h2 id="panel-accion-titulo">{{ accion.titulo || accion.accion }}</h2>
            </div>
            <button type="button" class="icon-button" aria-label="Cerrar panel" (click)="cerrar()">
              <app-icono nombre="cerrar" [tamano]="18" />
            </button>
          </header>

          <div class="drawer-body">
            <div class="seg-tabs" role="tablist" aria-label="Secciones de la acción sensible">
              @for (tab of tabs; track tab.valor) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="pestana() === tab.valor"
                  [attr.aria-pressed]="pestana() === tab.valor"
                  (click)="pestana.set(tab.valor)"
                >
                  {{ tab.etiqueta }}
                </button>
              }
            </div>

            @if (detalle(); as datos) {
              @switch (pestana()) {
                @case ('actualizacion') {
                  <app-actualizacion-form
                    clase="accion_sensible"
                    [compromisoId]="accion.id"
                    [compromiso]="datos.compromiso"
                    [politicaFuente]="datos.politicaFuente"
                    [soloLectura]="!puedeEscribir()"
                    [mostrarHitos]="false"
                    [tieneHitos]="datos.compromiso.hitos.length > 0"
                    [mostrarVinculos]="false"
                    [mostrarIa]="false"
                    [mostrarMadurez]="true"
                    [puedeGenerarIa]="puedeGenerarIa()"
                    [puedeAplicarIa]="puedeAplicarIa()"
                    (onGuardado)="alGuardar()"
                    (recargar)="recargarDetalle()"
                  />
                }
                @case ('hitos') {
                  <app-hitos-panel
                    [compromisoId]="accion.id"
                    clase="accion_sensible"
                    [editable]="puedeEscribir()"
                    [mostrarMadurez]="true"
                    (cambio)="recargarDetalle()"
                    (iaHito)="abrirIaHito($event)"
                  />
                }
                @case ('historial') {
                  <section class="detail-section">
                    <h3>Cortes y trazabilidad</h3>
                    @if (datos.actualizaciones.length === 0) {
                      <p class="form-hint">Sin cortes registrados.</p>
                    } @else {
                      <ol class="seg-cortes">
                        @for (corte of datos.actualizaciones; track corte.id) {
                          <li>
                            <div class="seg-corte-cabecera">
                              <strong>v{{ corte.version }}</strong>
                              <span [class]="'seg-badge ' + claseEstado(corte.estadoSeguimiento)">
                                {{ etiquetaEstado(corte.estadoSeguimiento) }}
                              </span>
                              <small>{{ fechaHora(corte.creadoEn) }}</small>
                              <span class="seg-origen">{{ corte.origen }}</span>
                            </div>
                            @if (corte.descripcionActual) {
                              <p>{{ corte.descripcionActual }}</p>
                            }
                            <small>
                              Fuente: {{ corte.fuenteActualizacion || 'sin fuente' }}
                              @if (corte.climaSocial) {
                                · Clima: {{ etiquetaClima(corte.climaSocial) }}
                              }
                              @if (corte.madurezProbatoria) {
                                · Madurez: {{ etiquetaMadurez(corte.madurezProbatoria) }}
                              }
                            </small>
                          </li>
                        }
                      </ol>
                    }
                  </section>
                }
                @case ('ia') {
                  <div class="form-field">
                    <label class="form-label" for="accion-ia-hito">Aplicar propuesta a</label>
                    <select
                      id="accion-ia-hito"
                      class="form-select"
                      (change)="hitoIaId.set(valorDe($event) || null)"
                    >
                      <option value="" [selected]="!hitoIaId()">
                        Actualización general del compromiso
                      </option>
                      @for (hito of datos.compromiso.hitos; track hito.id) {
                        <option [value]="hito.id" [selected]="hito.id === hitoIaId()">
                          {{ hito.codigo || 'Hito' }} · {{ hito.descripcion || '—' }}
                        </option>
                      }
                    </select>
                  </div>
                  <app-ia-chat
                    [compromisoId]="accion.id"
                    clase="accion_sensible"
                    [politicaFuente]="datos.politicaFuente"
                    [soloLectura]="!puedeEscribir()"
                    [puedeGenerar]="puedeGenerarIa()"
                    [puedeAplicar]="puedeAplicarIa()"
                    [version]="datos.compromiso.version"
                    [hitoId]="hitoIaId()"
                    (aplicado)="alGuardar()"
                  />
                }
                @case ('vinculos') {
                  <app-vinculos-panel
                    [compromisoId]="accion.id"
                    [editable]="puedeEscribir()"
                    (cambio)="recargarDetalle()"
                  />
                }
                @case ('mensaje') {
                  <app-mensaje-retorno
                    [compromisoId]="accion.id"
                    [actualizacionId]="ultimoCorteId()"
                    [soloLectura]="!puedeEscribir()"
                  />
                }
              }
            } @else if (estadoDetalle() === 'error') {
              <div class="panel-aviso" role="alert">
                <p>{{ errorDetalle()?.message }}</p>
                <button type="button" class="button-secondary" (click)="recargarDetalle()">
                  Reintentar
                </button>
              </div>
            } @else {
              <p class="form-hint" role="status">Cargando detalle…</p>
            }
          </div>
        </aside>
      </div>
    }

    @if (altaAbierta()) {
      <app-alta-seguimiento
        clase="accion_sensible"
        (cerrado)="altaAbierta.set(false)"
        (creado)="alCrear()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .view-sub {
      margin: 4px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
    }
    .filter-bar {
      flex-wrap: wrap;
    }
    .seg-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .seg-cumplido {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .seg-desestimado {
      background: #f1f4f7;
      color: #5d6d7c;
    }
    .seg-incumplido {
      background: #fdeceb;
      color: #a3402f;
    }
    .seg-en-proceso {
      background: #e8f0fb;
      color: #2455a2;
    }
    .seg-sin-informacion {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .clima-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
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
    .seg-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 10px;
    }
    .seg-tabs button {
      padding: 5px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 999px;
      background: var(--paper, #fff);
      color: var(--muted, #5d6d7c);
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .seg-tabs button[aria-selected='true'] {
      background: var(--blue-pale, #e8f0fb);
      border-color: var(--blue, #2455a2);
      color: var(--blue, #2455a2);
    }
    .seg-cortes {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .seg-cortes li {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .seg-corte-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
    }
    .seg-corte-cabecera small,
    .seg-origen {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .seg-cortes p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
    }
    .seg-cortes small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
  `,
})
export class AccionesSensiblesPage {
  private readonly capacidades = inject(CapacidadesService);

  readonly estados = ESTADOS_SEGUIMIENTO;
  readonly climas = CLIMAS_SOCIALES;
  readonly madureces = MADUREZ_PROBATORIA;

  readonly tabs: readonly { valor: Pestana; etiqueta: string }[] = [
    { valor: 'actualizacion', etiqueta: 'Actualización' },
    { valor: 'hitos', etiqueta: 'Hitos' },
    { valor: 'historial', etiqueta: 'Historial' },
    { valor: 'ia', etiqueta: 'IA' },
    { valor: 'vinculos', etiqueta: 'Vínculos' },
    { valor: 'mensaje', etiqueta: 'Mensaje de retorno' },
  ];

  readonly q = signal('');
  readonly area = signal('');
  readonly estado = signal<EstadoSeguimiento | ''>('');
  readonly clima = signal<ClimaSocial | ''>('');
  readonly madurez = signal<MadurezProbatoria | ''>('');
  readonly alerta = signal('');
  readonly priorizado = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);

  readonly seleccionado = signal<Compromiso | null>(null);
  readonly pestana = signal<Pestana>('actualizacion');
  readonly altaAbierta = signal(false);
  readonly hitoIaId = signal<string | null>(null);

  readonly puedeEscribir = this.capacidades.puedeEscribirSeguimiento;
  readonly puedeGenerarIa = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeAplicarIa = this.capacidades.puedeAplicarPropuestaIA;

  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código', ancho: '150px' },
    { clave: 'titulo', titulo: 'Título', ancho: '280px' },
    { clave: 'unidad', titulo: 'Área', ancho: '110px' },
    { clave: 'estado', titulo: 'Estado', ancho: '130px' },
    { clave: 'madurez', titulo: 'Madurez', ancho: '140px' },
    { clave: 'clima', titulo: 'Clima', ancho: '130px' },
    { clave: 'ultima', titulo: 'Última actualización', ancho: '130px' },
    { clave: 'alerta', titulo: 'Alerta 21 días', ancho: '170px' },
  ];

  private readonly catalogoRecurso = consulta<CatalogosCompromiso>({
    fuente: () => urlApi('/v1/catalogs'),
    esquema: aCatalogosCompromiso,
  });

  readonly unidades = computed(() => this.catalogoRecurso.valor()?.unidades ?? []);

  private readonly recurso = consulta<Coleccion<Compromiso>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/commitments'), {
        ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
        clase: 'accion_sensible',
        q: this.q(),
        area: this.area(),
        estadoSeguimiento: this.estado(),
        climaSocial: this.clima(),
        madurezProbatoria: this.madurez(),
        alertaActualizacion: this.alerta(),
        priorizado: this.priorizado(),
      }),
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos.map(aCompromiso),
      } satisfies Coleccion<Compromiso>;
    },
  });

  readonly filas = computed(() => this.recurso.valor()?.elementos ?? []);
  readonly total = computed(() => this.recurso.valor()?.total ?? 0);
  readonly cargando = computed(
    () => this.recurso.estado() === 'cargando' || this.recurso.estado() === 'inactivo',
  );
  readonly error = computed(() => this.recurso.error()?.message ?? null);

  private readonly detalleRecurso = consulta<DetalleCompromiso>({
    fuente: () => {
      const id = this.seleccionado()?.id;
      if (!id) return null;
      return urlConParametros(
        urlApi(`/v1/commitments/${encodeURIComponent(id)}`),
        { incluir: 'hitos,vinculos,actualizaciones,alerta' },
      );
    },
    esquema: aDetalleCompromiso,
  });

  readonly detalle = this.detalleRecurso.valor;
  readonly estadoDetalle = this.detalleRecurso.estado;
  readonly errorDetalle = this.detalleRecurso.error;

  readonly ultimoCorteId = computed(() => {
    const cortes = this.detalle()?.actualizaciones ?? [];
    return cortes.length > 0 ? cortes[0].id : null;
  });

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  estadoDe(evento: Event): EstadoSeguimiento | '' {
    const valor = (evento.target as HTMLSelectElement).value;
    return (ESTADOS_SEGUIMIENTO.find((opcion) => opcion.valor === valor)?.valor ?? '') as
      | EstadoSeguimiento
      | '';
  }

  climaDe(evento: Event): ClimaSocial | '' {
    const valor = (evento.target as HTMLSelectElement).value;
    return (CLIMAS_SOCIALES.find((opcion) => opcion.valor === valor)?.valor ?? '') as
      | ClimaSocial
      | '';
  }

  madurezDe(evento: Event): MadurezProbatoria | '' {
    const valor = (evento.target as HTMLSelectElement).value;
    return (MADUREZ_PROBATORIA.find((opcion) => opcion.valor === valor)?.valor ?? '') as
      | MadurezProbatoria
      | '';
  }

  etiquetaEstado = etiquetaEstadoSeguimiento;
  etiquetaClima = etiquetaClima;
  etiquetaMadurez = etiquetaMadurez;
  claseEstado = claseEstadoSeguimiento;
  claseClima = claseClima;
  fecha = formatearFecha;
  fechaHora = formatearFechaHora;

  abrir(evento: ClicFila): void {
    const fila = evento.fila as unknown as Compromiso;
    this.seleccionado.set(fila);
    this.pestana.set('actualizacion');
    this.hitoIaId.set(null);
  }

  abrirFila(fila: unknown): void {
    this.seleccionado.set(fila as Compromiso);
    this.pestana.set('actualizacion');
    this.hitoIaId.set(null);
  }

  cerrar(): void {
    this.seleccionado.set(null);
    this.hitoIaId.set(null);
  }

  abrirIaHito(hito: HitoSeguimiento): void {
    this.hitoIaId.set(hito.id);
    this.pestana.set('ia');
  }

  alCrear(): void {
    this.altaAbierta.set(false);
    this.recurso.recargar();
  }

  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrar();
  }

  recargar(): void {
    this.recurso.recargar();
  }

  recargarDetalle(): void {
    this.detalleRecurso.recargar();
    this.recurso.recargar();
  }

  alGuardar(): void {
    this.detalleRecurso.recargar();
    this.recurso.recargar();
  }

  cambiarTamano(tamano: number): void {
    this.tamano.set(tamano);
    this.pagina.set(1);
  }

  limpiar(): void {
    this.q.set('');
    this.area.set('');
    this.estado.set('');
    this.clima.set('');
    this.madurez.set('');
    this.alerta.set('');
    this.priorizado.set('');
    this.pagina.set(1);
  }
}
