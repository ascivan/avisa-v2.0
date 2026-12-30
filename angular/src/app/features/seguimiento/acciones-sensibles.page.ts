import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
  incluirDetalleCompromiso,
} from '../../core/feature-flags/feature-flags.service';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import {
  formatearFecha,
  formatearFechaHora,
  formatearFechaLarga,
} from '../../shared/formato-fecha';
import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { type ColumnaTabla } from '../../shared/ui/tabla.component';
import {
  aCatalogosCompromiso,
  aCompromiso,
  aDetalleCompromiso,
  etiquetaDemandaVinculada,
  etiquetaPuntoFocal as etiquetaPuntoFocalDe,
  type ActorVinculoDetalle,
  type CatalogosCompromiso,
  type Compromiso,
  type DetalleCompromiso,
} from '../compromisos/compromiso.mapeo';
import { ClimaReportesHistorialComponent } from '../compromisos/clima-reportes-historial.component';
import {
  HistorialPuntosComponent,
  type ValorHistorial,
  type VersionHistorial,
} from '../compromisos/historial-puntos.component';
import { ActualizacionFormComponent } from './actualizacion-form.component';
import { AltaSeguimientoComponent } from './alta-seguimiento.component';
import { AlertaActualizacionComponent } from './alerta-actualizacion.component';
import { BloqueoCronicoComponent } from './bloqueo-cronico.component';
import { CalidadRespuestaComponent } from './calidad-respuesta.component';
import { CumplidoEnPapelComponent } from './cumplido-en-papel.component';
import { EscalamientoModalComponent } from './escalamiento-modal.component';
import { ExpectativaConfianzaComponent } from './expectativa-confianza.component';
import { HitosPanelComponent } from './hitos-panel.component';
import { IndicadorLegitimidadComponent } from './indicador-legitimidad.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import { PercepcionActoresComponent } from './percepcion-actores.component';
import { RendicionCuentasComponent } from './rendicion-cuentas.component';
import { RespaldoDirectivoComponent } from './respaldo-directivo.component';
import { RiesgoRecurrenciaComponent } from './riesgo-recurrencia.component';
import { SensemakingPanelComponent } from './sensemaking-panel.component';
import { SesionMediacionComponent } from './sesion-mediacion.component';
import { VinculoActoresComponent } from './vinculo-actores.component';
import { VinculosPanelComponent } from './vinculos-panel.component';
import { SeguimientoService } from './seguimiento.service';
import {
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  EXPECTATIVAS_CONFIANZA,
  LEGITIMIDADES,
  MADUREZ_PROBATORIA,
  PERCEPCIONES_ACTORES,
  RESPALDOS_DIRECTIVOS,
  RIESGOS_NIVEL,
  claseClima,
  claseEstadoSeguimiento,
  claseExpectativaConfianza,
  claseLegitimidad,
  clasePercepcionActores,
  claseRespaldoDirectivo,
  claseRiesgoNivel,
  etiquetaCadencia,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaExpectativaConfianza,
  etiquetaLegitimidad,
  etiquetaMadurez,
  etiquetaPercepcionActores,
  etiquetaRespaldoDirectivo,
  etiquetaRiesgoNivel,
  type ClaseCompromiso,
  type ClimaSocial,
  type EstadoSeguimiento,
  type HitoSeguimiento,
  type MadurezProbatoria,
} from './seguimiento.mapeo';

function valoresDescripcion(
  inicial: string | null | undefined,
  actual: string | null | undefined,
): readonly ValorHistorial[] {
  const textoInicial = (inicial ?? '').trim();
  const textoActual = (actual ?? '').trim();
  if (!textoInicial && !textoActual) {
    return [{ etiqueta: 'Descripción actual', valor: '—' }];
  }
  if (!textoInicial || !textoActual || textoInicial === textoActual) {
    return [{ etiqueta: 'Descripción actual', valor: textoActual || textoInicial }];
  }
  return [
    { etiqueta: 'Descripción inicial', valor: textoInicial },
    { etiqueta: 'Descripción actual', valor: textoActual },
  ];
}

/**
 * Vista de acciones sensibles: inbox con hitos, historial, madurez probatoria,
 * alerta de 21 días, clima social y vínculos.
 */
@Component({
  selector: 'app-acciones-sensibles',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    ActualizacionFormComponent,
    AdjuntosPanelComponent,
    AltaSeguimientoComponent,
    AlertaActualizacionComponent,
    BloqueoCronicoComponent,
    CalidadRespuestaComponent,
    ClimaReportesHistorialComponent,
    CumplidoEnPapelComponent,
    EscalamientoModalComponent,
    ExpectativaConfianzaComponent,
    HitosPanelComponent,
    HistorialPuntosComponent,
    IndicadorLegitimidadComponent,
    MadurezProbatoriaComponent,
    PercepcionActoresComponent,
    RendicionCuentasComponent,
    RespaldoDirectivoComponent,
    RiesgoRecurrenciaComponent,
    SensemakingPanelComponent,
    SesionMediacionComponent,
    VinculoActoresComponent,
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

        @if (extAlertas21d()) {
          <label class="select-filter">
            Alerta 21 días
            <select aria-label="Filtrar por alerta de actualización" (change)="alerta.set(valorDe($event))">
              <option value="" [selected]="!alerta()">Todas</option>
              <option value="true" [selected]="alerta() === 'true'">Con alerta</option>
              <option value="false" [selected]="alerta() === 'false'">Sin alerta</option>
            </select>
          </label>
        }

        <label class="select-filter">
          Priorizado
          <select aria-label="Filtrar por priorizado" (change)="priorizado.set(valorDe($event))">
            <option value="" [selected]="!priorizado()">Todos</option>
            <option value="true" [selected]="priorizado() === 'true'">Sí</option>
            <option value="false" [selected]="priorizado() === 'false'">No</option>
          </select>
        </label>

        <label class="select-filter">
          Respaldo directivo
          <select aria-label="Filtrar por respaldo directivo" (change)="respaldo.set(valorDe($event))">
            <option value="" [selected]="!respaldo()">Todos</option>
            @for (opcion of respaldos; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === respaldo()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Bloqueo crónico
          <select aria-label="Filtrar por bloqueo crónico" (change)="bloqueoCronico.set(valorDe($event))">
            <option value="" [selected]="!bloqueoCronico()">Todos</option>
            <option value="true" [selected]="bloqueoCronico() === 'true'">Sí</option>
            <option value="false" [selected]="bloqueoCronico() === 'false'">No</option>
          </select>
        </label>

        <label class="select-filter">
          Cumplido en papel
          <select aria-label="Filtrar por cumplido en papel" (change)="cumplidoEnPapel.set(valorDe($event))">
            <option value="" [selected]="!cumplidoEnPapel()">Todos</option>
            <option value="true" [selected]="cumplidoEnPapel() === 'true'">Sí</option>
            <option value="false" [selected]="cumplidoEnPapel() === 'false'">No</option>
          </select>
        </label>

        <label class="select-filter">
          Riesgo político
          <select aria-label="Filtrar por riesgo político" (change)="riesgoPolitico.set(valorDe($event))">
            <option value="" [selected]="!riesgoPolitico()">Todos</option>
            <option value="true" [selected]="riesgoPolitico() === 'true'">Sí</option>
            <option value="false" [selected]="riesgoPolitico() === 'false'">No</option>
          </select>
        </label>

        <label class="select-filter">
          Legitimidad
          <select aria-label="Filtrar por legitimidad" (change)="legitimidad.set(valorDe($event))">
            <option value="" [selected]="!legitimidad()">Todas</option>
            @for (opcion of legitimidades; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === legitimidad()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Riesgo de recurrencia
          <select aria-label="Filtrar por riesgo de recurrencia" (change)="riesgoRecurrencia.set(valorDe($event))">
            <option value="" [selected]="!riesgoRecurrencia()">Todos</option>
            @for (opcion of riesgos; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === riesgoRecurrencia()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Expectativa / confianza
          <select aria-label="Filtrar por expectativa y confianza" (change)="expectativa.set(valorDe($event))">
            <option value="" [selected]="!expectativa()">Todas</option>
            @for (opcion of expectativas; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === expectativa()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Percepción de actores
          <select aria-label="Filtrar por percepción de actores" (change)="percepcion.set(valorDe($event))">
            <option value="" [selected]="!percepcion()">Todas</option>
            @for (opcion of percepciones; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === percepcion()">
                {{ opcion.etiqueta }}
              </option>
            }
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
        <div class="table-wrap tabla-acciones">
          <table class="data-table" aria-label="Acciones sensibles">
            <thead>
              <tr>
                @for (col of columnas(); track col.clave) {
                  <th scope="col" [style.width]="col.ancho ?? null">{{ col.titulo }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @if (cargando() && filas().length === 0) {
                <tr>
                  <td [attr.colspan]="columnas().length">
                    <div class="tabla-estado" role="status">Cargando…</div>
                  </td>
                </tr>
              } @else if (filas().length === 0) {
                <tr>
                  <td [attr.colspan]="columnas().length">
                    <div class="tabla-estado" role="status">
                      No hay acciones sensibles para los filtros seleccionados.
                    </div>
                  </td>
                </tr>
              } @else {
                @for (fila of filas(); track fila.id) {
                  <tr
                    class="fila-accion"
                    [class.fila-expandida]="expandidaId() === fila.id"
                    tabindex="0"
                    (click)="alternarHitos(fila)"
                    (keydown.enter)="alTeclaFila($event, fila)"
                    (keydown.space)="alTeclaFila($event, fila)"
                  >
                    @for (col of columnas(); track col.clave) {
                      <td [class.celda-principal]="$first">
                        @switch (col.clave) {
                          @case ('codigo') {
                            <div class="codigo-celda">
                              <button
                                type="button"
                                class="expandir-boton"
                                [attr.aria-expanded]="expandidaId() === fila.id"
                                [attr.aria-controls]="'hitos-fila-' + fila.id"
                                [attr.aria-label]="
                                  (expandidaId() === fila.id ? 'Ocultar' : 'Mostrar') +
                                  ' hitos de ' +
                                  fila.codigo
                                "
                                (click)="alternarHitos(fila, $event)"
                              >
                                <span
                                  class="expandir-chevron"
                                  [class.abierto]="expandidaId() === fila.id"
                                  aria-hidden="true"
                                >
                                  ▸
                                </span>
                              </button>
                              <button
                                type="button"
                                class="table-link"
                                (click)="abrirFila(fila); $event.stopPropagation()"
                              >
                                {{ fila.codigo }}
                              </button>
                            </div>
                          }
                          @case ('titulo') {
                            <div class="seg-titulo">
                              <button
                                type="button"
                                class="titulo-enlace"
                                (click)="abrirFila(fila); $event.stopPropagation()"
                              >
                                {{ fila.titulo || fila.accion || '—' }}
                              </button>
                              <div class="seg-indicadores">
                                @if (fila.riesgoPolitico === 'alto') {
                                  <span class="seg-indicador seg-indicador-riesgo">Riesgo político</span>
                                }
                                @if (fila.riesgoRecurrencia) {
                                  <app-riesgo-recurrencia
                                    [riesgo]="fila.riesgoRecurrencia"
                                    [mostrarFecha]="false"
                                  />
                                }
                                @if (fila.expectativaConfianza) {
                                  <app-expectativa-confianza
                                    [valor]="fila.expectativaConfianza"
                                    [soloLectura]="true"
                                  />
                                }
                                @if (fila.percepcionActores) {
                                  <span [class]="'seg-indicador ' + clasePercepcion(fila.percepcionActores)">
                                    Percepción: {{ etiquetaPercepcion(fila.percepcionActores) }}
                                  </span>
                                }
                              </div>
                            </div>
                          }
                          @case ('unidad') {
                            {{ fila.unidad || '—' }}
                          }
                          @case ('estado') {
                            <span [class]="'seg-badge ' + claseEstado(fila.estadoSeguimiento)">
                              {{ etiquetaEstado(fila.estadoSeguimiento) }}
                            </span>
                          }
                          @case ('madurez') {
                            <app-madurez-probatoria [valor]="fila.madurezProbatoria" [soloLectura]="true" />
                          }
                          @case ('clima') {
                            <span [class]="'clima-badge ' + claseClima(fila.climaSocial)">
                              {{ etiquetaClima(fila.climaSocial) }}
                            </span>
                          }
                          @case ('legitimidad') {
                            <app-indicador-legitimidad
                              [legitimidad]="fila.legitimidad"
                              [climaSocial]="fila.climaSocial"
                              [cumplidoEnPapel]="fila.cumplidoEnPapel"
                              [expectativaConfianza]="fila.expectativaConfianza"
                              [riesgoPolitico]="fila.riesgoPolitico"
                              [mostrarDetalle]="false"
                            />
                          }
                          @case ('respaldo') {
                            <app-respaldo-directivo
                              [valor]="fila.respaldoDirectivo"
                              [soloLectura]="true"
                              [mostrarBanner]="false"
                            />
                          }
                          @case ('bloqueo') {
                            <app-bloqueo-cronico
                              [bloqueoCronico]="fila.bloqueoCronico"
                              [diasSinActualizacion]="fila.diasSinActualizacion"
                            />
                          }
                          @case ('cumplido') {
                            @if (fila.cumplidoEnPapel) {
                              <span class="seg-indicador seg-indicador-riesgo">Cumplido en papel</span>
                            } @else {
                              <span class="seg-indicador">No</span>
                            }
                          }
                          @case ('ultima') {
                            <span>{{ fecha(fila.fechaUltimaActualizacion) }}</span>
                          }
                          @case ('alerta') {
                            <app-alerta-actualizacion
                              clase="accion_sensible"
                              [cadenciaDias]="fila.cadenciaDias"
                              [diasSinActualizacion]="fila.diasSinActualizacion"
                              [alerta]="fila.alertaActualizacion"
                              [fechaUltimaActualizacion]="fila.fechaUltimaActualizacion"
                            />
                          }
                        }
                      </td>
                    }
                  </tr>
                  @if (expandidaId() === fila.id) {
                    <tr class="fila-hitos" [id]="'hitos-fila-' + fila.id">
                      <td [attr.colspan]="columnas().length">
                        <app-hitos-panel
                          [compromisoId]="fila.id"
                          clase="accion_sensible"
                          [editable]="puedeEscribir()"
                          [mostrarMadurez]="true"
                          [compacto]="true"
                          (cambio)="recargarDetalle()"
                          (iaHito)="abrirIaHitoDeFila(fila, $event)"
                        />
                      </td>
                    </tr>
                  }
                }
              }
            </tbody>
          </table>
        </div>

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
              <p class="micro-label">{{ accion.codigo }}</p>
              <h2 id="panel-accion-titulo">{{ accion.titulo || accion.accion }}</h2>
            </div>
            <button type="button" class="icon-button" aria-label="Cerrar panel" (click)="cerrar()">
              <app-icono nombre="cerrar" [tamano]="18" />
            </button>
          </header>

          <div class="drawer-body">
            @if (detalle(); as datos) {
              <section class="detail-section panel-cabecera-datos" aria-label="Cabecera de la acción sensible">
                <div class="detail-data-row">
                  <div>
                    <span>Priorizado</span>
                    <strong>
                      @if (datos.compromiso.priorizado) {
                        <span class="badge-priorizado">
                          {{ datos.compromiso.priorizadoOrigen === 'AUTOMATICO' ? 'Sí (automático)' : 'Sí' }}
                        </span>
                      } @else {
                        <span class="badge-no-priorizado">No</span>
                      }
                    </strong>
                  </div>
                  <div>
                    <span>Última actualización</span>
                    <strong>{{ fechaLarga(datos.compromiso.ultimaActualizacion) }}</strong>
                  </div>
                  <div>
                    <span>Cadencia</span>
                    @if (esVigente(datos.compromiso)) {
                      <strong>
                        {{ etiquetaCadencia(datos.compromiso.clase, datos.compromiso.cadenciaMeses, datos.compromiso.cadenciaDias) }}
                      </strong>
                      @if (cadenciaVencida(datos.compromiso)) {
                        <span class="badge-vencido">Vencido</span>
                      }
                    } @else {
                      <strong>—</strong>
                    }
                  </div>
                </div>
                <div class="detail-data-row">
                  <div>
                    <span>Región</span>
                    <strong>{{ datos.compromiso.region || '—' }}</strong>
                  </div>
                  <div class="panel-area-responsable">
                    <span>Área / Dirección / Institución responsable</span>
                    <strong class="panel-area-valor">
                      {{ datos.compromiso.unidad || '—' }}
                      <button
                        type="button"
                        class="icon-button panel-punto-focal-info"
                        aria-label="Ver punto focal"
                        title="Punto focal"
                        [attr.aria-expanded]="puntoFocalAbierto()"
                        (click)="alternarPuntoFocal()"
                      >
                        <app-icono nombre="info" [tamano]="15" />
                      </button>
                    </strong>
                    @if (puntoFocalAbierto()) {
                      <div class="punto-focal-popover" role="dialog" aria-label="Punto focal">
                        <div class="punto-focal-cabecera">
                          <strong>Punto focal</strong>
                          <button
                            type="button"
                            class="icon-button"
                            aria-label="Cerrar punto focal"
                            (click)="alternarPuntoFocal()"
                          >
                            <app-icono nombre="cerrar" [tamano]="14" />
                          </button>
                        </div>
                        @if (puntoFocalActores().length > 0) {
                          <ul class="punto-focal-lista">
                            @for (actor of puntoFocalActores(); track actor.id) {
                              <li>
                                <strong>{{ actor.nombre }}</strong>
                                @if (actor.cargo || actor.organizacion) {
                                  <span class="form-hint">
                                    {{ actor.cargo || ''
                                    }}{{ actor.cargo && actor.organizacion ? ' · ' : ''
                                    }}{{ actor.organizacion || '' }}
                                  </span>
                                }
                                <span class="punto-focal-contacto">
                                  Contacto: {{ contactoPuntoFocal(actor) }}
                                </span>
                              </li>
                            }
                          </ul>
                        } @else {
                          <p class="punto-focal-nombre">{{ puntoFocalTexto() }}</p>
                          <p class="form-hint">Contacto: —</p>
                        }
                        @if (puedeEscribir()) {
                          @if (editandoPuntoFocal()) {
                            <div class="punto-focal-edicion">
                              <label class="form-label" for="accion-punto-focal-input">
                                Nombre del punto focal
                              </label>
                              <input
                                id="accion-punto-focal-input"
                                class="form-input"
                                type="text"
                                [value]="puntoFocalBorrador()"
                                (input)="actualizarPuntoFocalBorrador($event)"
                              />
                              @if (puntoFocalError(); as errorPuntoFocal) {
                                <p class="form-error" role="alert">{{ errorPuntoFocal }}</p>
                              }
                              <div class="punto-focal-acciones">
                                <button
                                  type="button"
                                  class="button-secondary"
                                  [disabled]="guardandoPuntoFocal()"
                                  (click)="cancelarEdicionPuntoFocal()"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  class="button-primary"
                                  [disabled]="guardandoPuntoFocal()"
                                  (click)="guardarPuntoFocal()"
                                >
                                  {{ guardandoPuntoFocal() ? 'Guardando…' : 'Guardar' }}
                                </button>
                              </div>
                            </div>
                          } @else {
                            <div class="punto-focal-acciones">
                              @if (puntoFocalActores().length > 0) {
                                <button
                                  type="button"
                                  class="button-secondary"
                                  (click)="abrirActoresVinculados()"
                                >
                                  Editar en Actores vinculados
                                </button>
                              } @else {
                                <button
                                  type="button"
                                  class="button-secondary"
                                  (click)="iniciarEdicionPuntoFocal()"
                                >
                                  Editar
                                </button>
                              }
                            </div>
                          }
                        }
                      </div>
                    }
                  </div>
                  <div>
                    <span>Tipo de compromiso / acción</span>
                    <strong>{{ datos.compromiso.tipo }}</strong>
                  </div>
                </div>
                @if (clase === 'accion_sensible') {
                  <div class="detail-data-row">
                    <div>
                      <span>Madurez probatoria</span>
                      <strong>{{ etiquetaMadurez(datos.compromiso.madurezProbatoria) }}</strong>
                    </div>
                  </div>
                }
                <div class="detail-data-row panel-caso-vinculado">
                  <div>
                    <span>Caso vinculado</span>
                    @if (datos.compromiso.casoId || datos.compromiso.casoCodigo || datos.compromiso.casoTitulo) {
                      <strong>
                        @if (datos.compromiso.casoId) {
                          <a [routerLink]="['/casos', datos.compromiso.casoId]">{{ casoTexto(datos.compromiso) }}</a>
                        } @else {
                          {{ casoTexto(datos.compromiso) }}
                        }
                      </strong>
                    } @else {
                      <strong>Sin caso vinculado</strong>
                    }
                  </div>
                </div>
                <div class="panel-linea panel-descripciones">
                  <app-historial-puntos
                    [versiones]="versionesDescripciones()"
                    titulo="Descripciones"
                  />
                </div>
              </section>

              <section class="detail-section" aria-labelledby="detalle-accion">
                <h3 id="detalle-accion">Detalle</h3>
                <div class="detail-data-row">
                  <div>
                    <span>Estado de seguimiento</span>
                    <strong>{{ etiquetaEstado(datos.compromiso.estadoSeguimiento) }}</strong>
                  </div>
                  <div>
                    <span>Fuente</span>
                    <strong>{{ datos.compromiso.fuenteActualizacion || '—' }}</strong>
                  </div>
                  <div>
                    <span>Clima social</span>
                    <strong>{{ etiquetaClima(datos.compromiso.climaSocial) }}</strong>
                    @if (datos.compromiso.climaSocialNota) {
                      <small class="form-hint">{{ datos.compromiso.climaSocialNota }}</small>
                    }
                  </div>
                </div>

                <div class="panel-bloque">
                  <h4>Indicadores de extensión</h4>
                  @if (datos.compromiso.bloqueoCronico) {
                    <app-bloqueo-cronico
                      [bloqueoCronico]="true"
                      [diasSinActualizacion]="datos.compromiso.diasSinActualizacion"
                    />
                  }
                  <app-cumplido-en-papel
                    [estado]="datos.compromiso.estadoSeguimiento"
                    [climaSocial]="datos.compromiso.climaSocial"
                    [percepcionActores]="datos.compromiso.percepcionActores"
                    [legitimidad]="datos.compromiso.legitimidad"
                    [riesgoRecurrencia]="datos.compromiso.riesgoRecurrencia"
                    [evidenciaRecepcionSocial]="datos.compromiso.evidenciaRecepcionSocial"
                    [cumplidoEnPapel]="datos.compromiso.cumplidoEnPapel"
                  />
                  <app-indicador-legitimidad
                    [legitimidad]="datos.compromiso.legitimidad"
                    [climaSocial]="datos.compromiso.climaSocial"
                    [cumplidoEnPapel]="datos.compromiso.cumplidoEnPapel"
                    [expectativaConfianza]="datos.compromiso.expectativaConfianza"
                    [riesgoPolitico]="datos.compromiso.riesgoPolitico"
                  />
                  <app-calidad-respuesta [calidad]="datos.compromiso.calidadRespuesta" />
                  @if (extEscalamientos()) {
                    <button
                      type="button"
                      class="button-secondary"
                      (click)="abrirEscalamiento()"
                    >
                      Escalar a Alta Dirección
                    </button>
                  }
                </div>
              </section>

              <app-clima-reportes-historial
                [compromisoId]="accion.id"
                [reportes]="datos.climaReportes"
                [puedeEscribir]="puedeEscribir()"
                (cambio)="recargarDetalle()"
                (crear)="crearClimaSocial()"
              />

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

              @if (extVinculoActores()) {
                <section class="detail-section" aria-labelledby="actores-accion">
                  <details class="panel-plegable">
                    <summary id="actores-accion">Actores vinculados</summary>
                    <app-vinculo-actores
                      [compromisoId]="accion.id"
                      [soloLectura]="!puedeEscribir()"
                      [regionCaso]="datos.compromiso.region || ''"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (extSesionMediacion() && datos.conflictos.length > 0) {
                <section class="detail-section" aria-labelledby="sesion-accion">
                  <details class="panel-plegable">
                    <summary id="sesion-accion">Sesión de mediación</summary>
                    <app-sesion-mediacion
                      [compromisoId]="accion.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (clase === 'accion_sensible') {
                <app-hitos-panel
                  [compromisoId]="accion.id"
                  clase="accion_sensible"
                  [editable]="puedeEscribir()"
                  [mostrarMadurez]="true"
                  (cambio)="recargarDetalle()"
                  (iaHito)="abrirIaHito($event)"
                />
              }

              <section class="detail-section" aria-labelledby="vinculos-accion">
                <details class="panel-plegable">
                  <summary id="vinculos-accion">Vínculos</summary>
                  <app-vinculos-panel
                    [compromisoId]="accion.id"
                    [editable]="puedeEscribir()"
                    (cambio)="recargarDetalle()"
                  />
                </details>
              </section>

              <section class="detail-section" aria-labelledby="historial-accion">
                <details class="panel-plegable">
                  <summary id="historial-accion">Historial</summary>
                  <h4>Cortes y trazabilidad</h4>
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
                </details>
              </section>

              <section class="detail-section" aria-labelledby="contexto-accion">
                <h3 id="contexto-accion">Contexto</h3>
                <div class="panel-linea">
                  <span class="form-label">Demanda que atiende</span>
                  @if (datos.compromiso.casoId) {
                    <a [routerLink]="['/casos', datos.compromiso.casoId]">{{ etiquetaDemanda(datos.compromiso) }}</a>
                  } @else {
                    <span>{{ etiquetaDemanda(datos.compromiso) }}</span>
                  }
                </div>
              </section>

              <section class="detail-section" aria-labelledby="adjuntos-accion">
                <h3 id="adjuntos-accion">Adjuntos</h3>
                <app-adjuntos-panel
                  entidadTipo="compromiso"
                  [entidadId]="accion.id"
                  titulo="Adjuntos"
                  [editable]="puedeEscribir()"
                />
              </section>

              @if (clase !== 'compromiso' && extPercepcion()) {
                <section class="detail-section" aria-labelledby="percepcion-accion">
                  <details class="panel-plegable">
                    <summary id="percepcion-accion">Percepción de actores</summary>
                    <app-percepcion-actores
                      [compromisoId]="accion.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (clase !== 'compromiso' && extSensemaking()) {
                <section class="detail-section" aria-labelledby="sensemaking-accion">
                  <details class="panel-plegable">
                    <summary id="sensemaking-accion">Entendimiento compartido</summary>
                    <app-sensemaking-panel
                      [compromisoId]="accion.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (clase !== 'compromiso' && extRendicion()) {
                <section class="detail-section" aria-labelledby="rendicion-accion">
                  <details class="panel-plegable">
                    <summary id="rendicion-accion">Rendición de cuentas</summary>
                    <app-rendicion-cuentas
                      [compromiso]="datos.compromiso"
                      [compromisoId]="accion.id"
                      [soloLectura]="!puedeEscribir()"
                      (percepcionEnviada)="recargarDetalle()"
                    />
                  </details>
                </section>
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

    @if (seleccionado(); as accionEscalar) {
      @if (escalamientoAbierto()) {
        <app-escalamiento-modal
          [compromisoId]="accionEscalar.id"
          [abierto]="escalamientoAbierto()"
          [soloLectura]="!puedeEscribir()"
          (cerrado)="cerrarEscalamiento()"
          (escalado)="alEscalar()"
        />
      }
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
    .panel-plegable h4 {
      margin: 0 0 8px;
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
    }
    .seg-titulo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      white-space: normal;
    }
    .tabla-acciones {
      overflow-x: auto;
    }
    .tabla-acciones .data-table td {
      vertical-align: middle;
    }
    .tabla-acciones .data-table td.celda-principal {
      min-width: 220px;
      white-space: normal;
    }
    .fila-accion {
      cursor: pointer;
    }
    .fila-accion:hover td {
      background: var(--blue-pale, #e8f0fb);
    }
    .fila-accion:focus-visible {
      outline: 2px solid var(--blue, #2455a2);
      outline-offset: -2px;
    }
    .fila-expandida td {
      background: var(--blue-pale, #e8f0fb);
    }
    .codigo-celda {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .expandir-boton {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 4px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      cursor: pointer;
    }
    .expandir-boton:hover {
      background: var(--canvas, #f1f4f7);
    }
    .expandir-boton:focus-visible {
      outline: 2px solid var(--blue, #2455a2);
      outline-offset: 1px;
    }
    .expandir-chevron {
      display: inline-block;
      font-size: 12px;
      line-height: 1;
      transition: transform 120ms ease;
    }
    .expandir-chevron.abierto {
      transform: rotate(90deg);
    }
    .titulo-enlace {
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ink-2, #33475b);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .titulo-enlace:hover {
      text-decoration: underline;
    }
    .titulo-enlace:focus-visible {
      outline: 2px solid var(--blue, #2455a2);
      outline-offset: 2px;
      border-radius: 3px;
    }
    .fila-hitos td {
      height: auto;
      padding: 12px 14px;
      white-space: normal;
      background: var(--canvas, #f1f4f7);
    }
    .tabla-estado {
      padding: 26px 16px;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
      line-height: 1.45;
      text-align: center;
    }
    .seg-indicadores {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .seg-indicador {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .seg-indicador-riesgo {
      background: #fdeceb;
      color: #a3402f;
    }
    .seg-indicador.percepcion-favorable {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .seg-indicador.percepcion-neutra {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .seg-indicador.percepcion-desfavorable {
      background: #fdeceb;
      color: #a3402f;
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
    .badge-priorizado {
      display: inline-flex;
      align-items: center;
      padding: 1px 8px;
      border: 1px solid #f0d9b5;
      border-radius: 999px;
      background: var(--amber-pale, #fff4e2);
      color: var(--amber, #aa6a11);
      font-size: 11px;
      font-weight: 700;
    }
    .badge-no-priorizado {
      color: var(--muted);
      font-weight: 600;
    }
    .badge-vencido {
      width: max-content;
      margin-top: 2px;
      padding: 1px 7px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 10.5px;
      font-weight: 700;
    }
    .panel-area-responsable {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .panel-area-valor {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .panel-punto-focal-info {
      width: 22px;
      height: 22px;
      min-height: 22px;
      padding: 0;
      color: var(--blue, #2455a2);
    }
    .punto-focal-popover {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      z-index: 6;
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: min(300px, 80vw);
      padding: 10px 12px;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 8px;
      background: #fff;
      box-shadow: 0 12px 28px rgba(15, 35, 55, 0.16);
      font-size: 12px;
      color: var(--ink-2, #33475b);
    }
    .punto-focal-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .punto-focal-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .punto-focal-lista li {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line, #e6ebef);
    }
    .punto-focal-lista li:last-child {
      padding-bottom: 0;
      border-bottom: 0;
    }
    .punto-focal-nombre {
      margin: 0;
      font-weight: 600;
    }
    .punto-focal-contacto {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      overflow-wrap: anywhere;
    }
    .punto-focal-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .punto-focal-edicion {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    @media (max-width: 640px) {
      .punto-focal-popover {
        position: static;
        width: auto;
        margin-top: 6px;
      }
    }
  `,
})
export class AccionesSensiblesPage {
  private readonly capacidades = inject(CapacidadesService);
  private readonly flags = inject(FeatureFlagsService);
  private readonly router = inject(Router);
  private readonly servicio = inject(SeguimientoService);

  readonly clase: ClaseCompromiso = 'accion_sensible';
  readonly etiquetaDemanda = etiquetaDemandaVinculada;
  readonly fechaLarga = formatearFechaLarga;
  readonly etiquetaCadencia = etiquetaCadencia;

  readonly estados = ESTADOS_SEGUIMIENTO;
  readonly climas = CLIMAS_SOCIALES;
  readonly madureces = MADUREZ_PROBATORIA;
  readonly respaldos = RESPALDOS_DIRECTIVOS;
  readonly legitimidades = LEGITIMIDADES;
  readonly riesgos = RIESGOS_NIVEL;
  readonly expectativas = EXPECTATIVAS_CONFIANZA;
  readonly percepciones = PERCEPCIONES_ACTORES;

  /** Extensiones internas activas por feature flag (migración 115). */
  readonly extAlertas21d = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.alertas21d),
  );
  readonly extEscalamientos = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.escalamientos),
  );
  readonly extDevolucion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.devolucionActores),
  );
  readonly extSensemaking = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking),
  );
  readonly extSesionMediacion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sesionMediacion),
  );
  readonly extIa = computed(() => this.flags.activo(FEATURE_FLAGS_COMPROMISOS.ia));
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  readonly extVinculoActores = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.vinculoActores),
  );
  readonly extTendenciaClima = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.tendenciaClima),
  );
  readonly extRendicion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.rendicionCuentas),
  );

  readonly q = signal('');
  readonly area = signal('');
  readonly estado = signal<EstadoSeguimiento | ''>('');
  readonly clima = signal<ClimaSocial | ''>('');
  readonly madurez = signal<MadurezProbatoria | ''>('');
  readonly alerta = signal('');
  readonly priorizado = signal('');
  readonly respaldo = signal('');
  readonly bloqueoCronico = signal('');
  readonly cumplidoEnPapel = signal('');
  readonly riesgoPolitico = signal('');
  readonly legitimidad = signal('');
  readonly riesgoRecurrencia = signal('');
  readonly expectativa = signal('');
  readonly percepcion = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);

  readonly seleccionado = signal<Compromiso | null>(null);
  /** Fila expandida en la lista (una a la vez) para ver sus hitos. */
  readonly expandidaId = signal<string | null>(null);
  readonly altaAbierta = signal(false);
  readonly hitoIaId = signal<string | null>(null);
  readonly iaAbierto = signal(false);
  readonly escalamientoAbierto = signal(false);

  /* Punto focal: popover informativo junto al área responsable. */
  readonly puntoFocalAbierto = signal(false);
  readonly editandoPuntoFocal = signal(false);
  readonly puntoFocalBorrador = signal('');
  readonly guardandoPuntoFocal = signal(false);
  readonly puntoFocalError = signal<string | null>(null);

  readonly puedeEscribir = this.capacidades.puedeEscribirSeguimiento;
  readonly puedeGenerarIa = computed(
    () => this.capacidades.puedeGenerarPropuestaIA() && this.extIa(),
  );
  readonly puedeAplicarIa = computed(
    () => this.capacidades.puedeAplicarPropuestaIA() && this.extIa(),
  );

  readonly columnas = computed<readonly ColumnaTabla[]>(() => {
    const base: ColumnaTabla[] = [
      { clave: 'codigo', titulo: 'Código', ancho: '150px' },
      { clave: 'titulo', titulo: 'Título', ancho: '280px' },
      { clave: 'unidad', titulo: 'Área', ancho: '110px' },
      { clave: 'estado', titulo: 'Estado', ancho: '130px' },
      { clave: 'madurez', titulo: 'Madurez', ancho: '140px' },
      { clave: 'clima', titulo: 'Clima', ancho: '130px' },
      { clave: 'legitimidad', titulo: 'Legitimidad', ancho: '130px' },
      { clave: 'respaldo', titulo: 'Respaldo directivo', ancho: '150px' },
      { clave: 'bloqueo', titulo: 'Bloqueo crónico', ancho: '140px' },
      { clave: 'cumplido', titulo: 'Cumplido en papel', ancho: '140px' },
      { clave: 'ultima', titulo: 'Última actualización', ancho: '130px' },
    ];
    if (this.extAlertas21d()) {
      base.push({ clave: 'alerta', titulo: 'Alerta 21 días', ancho: '170px' });
    }
    return base;
  });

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
        respaldoDirectivo: this.respaldo(),
        bloqueoCronico: this.bloqueoCronico(),
        cumplidoEnPapel: this.cumplidoEnPapel(),
        riesgoPolitico: this.riesgoPolitico(),
        legitimidad: this.legitimidad(),
        riesgoRecurrencia: this.riesgoRecurrencia(),
        expectativaConfianza: this.expectativa(),
        percepcionActores: this.percepcion(),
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
        { incluir: incluirDetalleCompromiso(this.flags) },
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

  /** Punto focal: actores vinculados marcados como tales; si no, el campo heredado. */
  readonly puntoFocalActores = computed<readonly ActorVinculoDetalle[]>(() => {
    const focales = this.detalle()?.puntoFocalActores ?? [];
    if (focales.length > 0) return focales;
    return (this.detalle()?.actores ?? []).filter((actor) => actor.esPuntoFocal);
  });

  readonly puntoFocalTexto = computed(() => {
    const focales = this.puntoFocalActores();
    if (focales.length > 0) return focales.map((actor) => actor.nombre).join(', ');
    const compromiso = this.detalle()?.compromiso;
    return compromiso ? etiquetaPuntoFocalDe(compromiso) : 'Sin punto focal';
  });

  /** Versiones de descripción: actual + cortes reales de actualización. */
  readonly versionesDescripciones = computed<readonly VersionHistorial[]>(() => {
    const detalle = this.detalle();
    const c = detalle?.compromiso;
    if (!c) return [];
    const versiones: VersionHistorial[] = [
      {
        etiqueta: 'Descripción actual',
        valores: valoresDescripcion(c.descripcionInicial, c.descripcionActual),
      },
    ];
    const cortes = [...(detalle?.actualizaciones ?? [])]
      .filter((corte) => corte.descripcionInicial || corte.descripcionActual)
      .sort((a, b) => b.version - a.version);
    for (const corte of cortes) {
      if (corte.version === c.version) continue;
      versiones.push({
        etiqueta: `Descripción v${corte.version}${corte.creadoEn ? ' · ' + this.fechaLarga(corte.creadoEn) : ''}`,
        valores: valoresDescripcion(corte.descripcionInicial, corte.descripcionActual),
      });
    }
    return versiones;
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
  etiquetaRespaldo = etiquetaRespaldoDirectivo;
  claseRespaldo = claseRespaldoDirectivo;
  etiquetaLegitimidad = etiquetaLegitimidad;
  claseLegitimidad = claseLegitimidad;
  etiquetaRiesgo = etiquetaRiesgoNivel;
  claseRiesgo = claseRiesgoNivel;
  etiquetaExpectativa = etiquetaExpectativaConfianza;
  claseExpectativa = claseExpectativaConfianza;
  etiquetaPercepcion = etiquetaPercepcionActores;
  clasePercepcion = clasePercepcionActores;
  fecha = formatearFecha;
  fechaHora = formatearFechaHora;

  constructor() {
    void this.flags.cargar();
  }

  esVigente(compromiso: Compromiso): boolean {
    const estado = compromiso.estadoSeguimiento;
    return estado === 'en_proceso' || estado === 'incumplido';
  }

  cadenciaVencida(compromiso: Compromiso): boolean {
    if (!this.esVigente(compromiso)) return false;
    const cadencia = this.cadenciaDiasEfectiva(compromiso);
    if (cadencia === null) return false;
    let dias = compromiso.diasSinActualizacion;
    if (dias === null && compromiso.fechaUltimaActualizacion) {
      const desde = new Date(compromiso.fechaUltimaActualizacion).getTime();
      if (Number.isFinite(desde)) {
        dias = Math.floor((Date.now() - desde) / 86_400_000);
      }
    }
    return dias !== null && dias > cadencia;
  }

  private cadenciaDiasEfectiva(compromiso: Compromiso): number | null {
    if (compromiso.clase === 'accion_sensible') return compromiso.cadenciaDias ?? 21;
    if (compromiso.cadenciaMeses !== null) return compromiso.cadenciaMeses * 30;
    if (compromiso.cadenciaDias !== null) return compromiso.cadenciaDias;
    return null;
  }

  casoTexto(compromiso: Compromiso): string {
    const codigo = compromiso.casoCodigo;
    const titulo = compromiso.casoTitulo;
    if (codigo && titulo) return `${codigo} · ${titulo}`;
    return codigo ?? titulo ?? '—';
  }

  contactoPuntoFocal(actor: ActorVinculoDetalle): string {
    const partes = Array.from(
      new Set(
        [actor.contactoEmail, actor.contactoTelefono]
          .map((valor) => valor?.trim())
          .filter((valor): valor is string => Boolean(valor)),
      ),
    );
    if (partes.length > 0) return partes.join(' · ');
    return actor.contacto?.trim() || '—';
  }

  alternarPuntoFocal(): void {
    this.puntoFocalAbierto.update((abierto) => !abierto);
    if (!this.puntoFocalAbierto()) {
      this.editandoPuntoFocal.set(false);
      this.puntoFocalError.set(null);
    }
  }

  iniciarEdicionPuntoFocal(): void {
    const compromiso = this.detalle()?.compromiso;
    this.puntoFocalBorrador.set(
      compromiso?.puntoFocalTexto ?? compromiso?.puntoFocal ?? '',
    );
    this.editandoPuntoFocal.set(true);
    this.puntoFocalError.set(null);
  }

  cancelarEdicionPuntoFocal(): void {
    this.editandoPuntoFocal.set(false);
    this.puntoFocalError.set(null);
  }

  actualizarPuntoFocalBorrador(evento: Event): void {
    this.puntoFocalBorrador.set((evento.target as HTMLInputElement).value);
  }

  async guardarPuntoFocal(): Promise<void> {
    if (this.guardandoPuntoFocal()) return;
    const id = this.seleccionado()?.id;
    if (!id) return;
    const texto = this.puntoFocalBorrador().trim();
    this.guardandoPuntoFocal.set(true);
    this.puntoFocalError.set(null);
    try {
      const cuerpo: Record<string, unknown> = { puntoFocalTexto: texto || null };
      if (!texto) cuerpo['puntoFocalUsuarioId'] = null;
      await this.servicio.actualizarCanonico(id, cuerpo);
      this.editandoPuntoFocal.set(false);
      this.recargarDetalle();
    } catch (fallo) {
      this.puntoFocalError.set(
        aErrorApi(fallo, 'No se pudo guardar el punto focal.').message,
      );
    } finally {
      this.guardandoPuntoFocal.set(false);
    }
  }

  abrirActoresVinculados(): void {
    this.puntoFocalAbierto.set(false);
    if (typeof document === 'undefined') return;
    const resumen = document.getElementById('actores-accion');
    const detalles = resumen?.closest('details');
    if (detalles) detalles.open = true;
    resumen?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  crearClimaSocial(): void {
    this.cerrar();
    void this.router.navigate(['/clima-social'], { queryParams: { crear: 1 } });
  }

  abrirEscalamiento(): void {
    this.escalamientoAbierto.set(true);
  }

  cerrarEscalamiento(): void {
    this.escalamientoAbierto.set(false);
  }

  alEscalar(): void {
    this.detalleRecurso.recargar();
    this.recurso.recargar();
  }

  /**
   * Alterna la fila expandida de hitos. El clic en la fila expande/contrae;
   * el detalle se abre desde el código o el título para no mezclar acciones.
   */
  alternarHitos(fila: Compromiso, evento?: Event): void {
    evento?.stopPropagation();
    this.expandidaId.update((actual) => (actual === fila.id ? null : fila.id));
  }

  alTeclaFila(evento: Event, fila: Compromiso): void {
    if (evento.target !== evento.currentTarget) return;
    evento.preventDefault();
    this.alternarHitos(fila);
  }

  abrirFila(fila: unknown): void {
    this.seleccionado.set(fila as Compromiso);
    this.hitoIaId.set(null);
    this.iaAbierto.set(false);
    this.escalamientoAbierto.set(false);
  }

  cerrar(): void {
    this.seleccionado.set(null);
    this.hitoIaId.set(null);
    this.iaAbierto.set(false);
    this.escalamientoAbierto.set(false);
  }

  abrirIaHito(hito: HitoSeguimiento): void {
    this.hitoIaId.set(hito.id);
    this.iaAbierto.set(true);
  }

  /** Abre el detalle con el asistente IA enfocado en un hito de la fila expandida. */
  abrirIaHitoDeFila(fila: Compromiso, hito: HitoSeguimiento): void {
    this.seleccionado.set(fila);
    this.hitoIaId.set(hito.id);
    this.iaAbierto.set(true);
    this.escalamientoAbierto.set(false);
  }

  alAlternarIa(evento: Event): void {
    this.iaAbierto.set((evento.target as HTMLDetailsElement).open);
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
    this.respaldo.set('');
    this.bloqueoCronico.set('');
    this.cumplidoEnPapel.set('');
    this.riesgoPolitico.set('');
    this.legitimidad.set('');
    this.riesgoRecurrencia.set('');
    this.expectativa.set('');
    this.percepcion.set('');
    this.expandidaId.set(null);
    this.pagina.set(1);
  }
}
