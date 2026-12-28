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
import { formatearFecha, formatearFechaHora } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  aCompromiso,
  aDetalleCompromiso,
  type Compromiso,
  type DetalleCompromiso,
} from '../compromisos/compromiso.mapeo';
import { aMesa, type Mesa } from '../mesas/mesa.mapeo';
import { ActualizacionFormComponent } from './actualizacion-form.component';
import { AltaSeguimientoComponent } from './alta-seguimiento.component';
import { BloqueoCronicoComponent } from './bloqueo-cronico.component';
import { CalidadRespuestaComponent } from './calidad-respuesta.component';
import { CumplidoEnPapelComponent } from './cumplido-en-papel.component';
import { DevolucionActoresComponent } from './devolucion-actores.component';
import { DiffViewComponent } from './diff-view.component';
import { ExpectativaConfianzaComponent } from './expectativa-confianza.component';
import { IndicadorLegitimidadComponent } from './indicador-legitimidad.component';
import { MediacionPanelComponent } from './mediacion-panel.component';
import { MensajeRetornoComponent } from './mensaje-retorno.component';
import { PercepcionActoresComponent } from './percepcion-actores.component';
import { RendicionCuentasComponent } from './rendicion-cuentas.component';
import { RespaldoDirectivoComponent } from './respaldo-directivo.component';
import { ResultadoIntangibleComponent } from './resultado-intangible.component';
import { SensemakingPanelComponent } from './sensemaking-panel.component';
import { TendenciaClimaComponent } from './tendencia-clima.component';
import { VersionTardiaComponent } from './version-tardia.component';
import { VinculoActoresComponent } from './vinculo-actores.component';
import { VinculosPanelComponent } from './vinculos-panel.component';
import {
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  claseClima,
  claseEstadoSeguimiento,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  modoFormularioDe,
  type ClimaSocial,
  type Conflicto,
  type EnlaceExterno,
  type EstadoSeguimiento,
  type ModoFormulario,
  type Propuesta,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

type GrupoMesa = {
  clave: string;
  codigo: string;
  titulo: string;
  items: Compromiso[];
};

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Cae al respaldo heredado.
  }
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Vista de compromisos multisectoriales: agrupados por mesa/espacio de
 * diálogo, con propuestas de áreas, diff, conflictos y mediación, cortes,
 * enlace externo y mensaje de retorno.
 */
@Component({
  selector: 'app-multisectoriales',
  imports: [
    IconoComponent,
    PaginacionComponent,
    ActualizacionFormComponent,
    AltaSeguimientoComponent,
    BloqueoCronicoComponent,
    CalidadRespuestaComponent,
    CumplidoEnPapelComponent,
    DevolucionActoresComponent,
    DiffViewComponent,
    ExpectativaConfianzaComponent,
    IndicadorLegitimidadComponent,
    MediacionPanelComponent,
    MensajeRetornoComponent,
    PercepcionActoresComponent,
    RendicionCuentasComponent,
    RespaldoDirectivoComponent,
    ResultadoIntangibleComponent,
    SensemakingPanelComponent,
    TendenciaClimaComponent,
    VersionTardiaComponent,
    VinculoActoresComponent,
    VinculosPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="view-body" aria-labelledby="titulo-multisectoriales">
      <header class="view-head">
        <div>
          <h1 id="titulo-multisectoriales">Compromisos multisectoriales</h1>
          <p class="view-sub">
            Compromisos originados en espacios de diálogo. Las áreas proponen; OAIPCS consolida.
          </p>
        </div>
        @if (puedeEscribir()) {
          <button type="button" class="button-primary" (click)="altaAbierta.set(true)">
            Nuevo compromiso multisectorial
          </button>
        }
      </header>

      <div class="filter-bar filter-bar-wrap">
        <label class="search-field">
          <app-icono nombre="buscar" [tamano]="14" />
          <input
            type="search"
            placeholder="Buscar por código o título"
            aria-label="Buscar compromisos multisectoriales"
            [value]="q()"
            (input)="q.set(valorDe($event))"
          />
        </label>

        <label class="select-filter">
          Mesa / espacio
          <select aria-label="Filtrar por mesa" (change)="mesaId.set(valorDe($event))">
            <option value="" [selected]="!mesaId()">Todas</option>
            @for (mesa of mesas(); track mesa.id) {
              <option [value]="mesa.id" [selected]="mesa.id === mesaId()">
                {{ mesa.codigo }} · {{ mesa.titulo }}
              </option>
            }
          </select>
        </label>

        <label class="select-filter">
          Área
          <select aria-label="Filtrar por área" (change)="area.set(valorDe($event))">
            <option value="" [selected]="!area()">Todas</option>
            @for (unidad of areas(); track unidad) {
              <option [value]="unidad" [selected]="unidad === area()">{{ unidad }}</option>
            }
          </select>
        </label>

        <label class="select-filter">
          Estado
          <select aria-label="Filtrar por estado" (change)="estado.set(estadoDe($event))">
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
          Alerta
          <select aria-label="Filtrar por alerta" (change)="alerta.set(valorDe($event))">
            <option value="" [selected]="!alerta()">Todas</option>
            <option value="true" [selected]="alerta() === 'true'">Con alerta</option>
            <option value="false" [selected]="alerta() === 'false'">Sin alerta</option>
          </select>
        </label>

        <label class="select-filter">
          Conflicto abierto
          <select aria-label="Filtrar por conflicto abierto" (change)="conflictoAbierto.set(valorDe($event))">
            <option value="" [selected]="!conflictoAbierto()">Todos</option>
            <option value="true" [selected]="conflictoAbierto() === 'true'">Sí</option>
            <option value="false" [selected]="conflictoAbierto() === 'false'">No</option>
          </select>
        </label>

        <button type="button" class="button-secondary" (click)="limpiar()">Limpiar filtros</button>
      </div>

      @if (error(); as mensaje) {
        <div class="empty-state" role="alert">
          <p>{{ mensaje }}</p>
          <button type="button" class="button-secondary" (click)="recargar()">Reintentar</button>
        </div>
      } @else if (cargando()) {
        <div class="empty-state" role="status">Cargando compromisos multisectoriales…</div>
      } @else if (grupos().length === 0) {
        <div class="empty-state">
          No hay compromisos multisectoriales para los filtros seleccionados.
        </div>
      } @else {
        @for (grupo of grupos(); track grupo.clave) {
          <article class="mesa-grupo">
            <header class="mesa-grupo-cabecera">
              <div>
                <span class="mesa-grupo-codigo">{{ grupo.codigo }}</span>
                <h2>{{ grupo.titulo }}</h2>
              </div>
              <span class="mesa-grupo-cuenta">{{ grupo.items.length }} compromiso(s)</span>
            </header>
            <ul class="mesa-grupo-lista">
              @for (item of grupo.items; track item.id) {
                <li>
                  <button type="button" class="mesa-item" (click)="abrir(item)">
                    <span class="mesa-item-codigo">{{ item.codigo }}</span>
                    <span class="mesa-item-titulo">{{ item.titulo || item.accion }}</span>
                    <span [class]="'seg-badge ' + claseEstado(item.estadoSeguimiento)">
                      {{ etiquetaEstado(item.estadoSeguimiento) }}
                    </span>
                    <span [class]="'clima-badge ' + claseClima(item.climaSocial)">
                      {{ etiquetaClima(item.climaSocial) }}
                    </span>
                    @if (item.alertaActualizacion) {
                      <span class="alerta-mini">Alerta</span>
                    }
                    <span class="mesa-item-meta">{{ item.unidad || '—' }}</span>
                  </button>
                </li>
              }
            </ul>
          </article>
        }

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

    @if (seleccionado(); as item) {
      <div class="drawer-scrim" (click)="alFondo($event)">
        <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="panel-multi-titulo">
          <header class="drawer-head">
            <div>
              <p class="micro-label">{{ item.codigo }}</p>
              <h2 id="panel-multi-titulo">{{ item.titulo || item.accion }}</h2>
            </div>
            <button type="button" class="icon-button" aria-label="Cerrar panel" (click)="cerrar()">
              <app-icono nombre="cerrar" [tamano]="18" />
            </button>
          </header>

          <div class="drawer-body">
            @if (detalle(); as datos) {
              <section class="detail-section" aria-labelledby="resumen-multi">
                <h3 id="resumen-multi">Resumen</h3>
                <dl class="multi-datos">
                  <div>
                    <dt>Estado</dt>
                    <dd>{{ etiquetaEstado(datos.compromiso.estadoSeguimiento) }}</dd>
                  </div>
                  <div>
                    <dt>Fuente</dt>
                    <dd>{{ datos.compromiso.fuenteActualizacion || '—' }}</dd>
                  </div>
                  <div>
                    <dt>Clima social</dt>
                    <dd>{{ etiquetaClima(datos.compromiso.climaSocial) }}</dd>
                  </div>
                  <div>
                    <dt>Cadencia</dt>
                    <dd>{{ datos.compromiso.cadenciaMeses ?? 1 }} mes(es)</dd>
                  </div>
                  <div>
                    <dt>Mesa de origen</dt>
                    <dd>
                      {{ datos.mesa?.codigo || datos.compromiso.mesaCodigo || '—' }}
                      {{ datos.mesa?.titulo || datos.compromiso.mesaTitulo || '' }}
                    </dd>
                  </div>
                  <div>
                    <dt>Área responsable</dt>
                    <dd>{{ datos.compromiso.unidad || '—' }}</dd>
                  </div>
                </dl>
                <div class="multi-descripcion">
                  <span>Descripción inicial</span>
                  <p>{{ datos.compromiso.descripcionInicial || '—' }}</p>
                </div>
                <div class="multi-descripcion">
                  <span>Descripción actual</span>
                  <p>{{ datos.compromiso.descripcionActual || '—' }}</p>
                </div>

                <div class="panel-bloque">
                  <h4>Indicadores de extensión</h4>
                  <app-respaldo-directivo
                    [valor]="datos.compromiso.respaldoDirectivo"
                    [soloLectura]="true"
                  />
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
                </div>
              </section>

              <app-actualizacion-form
                clase="multisectorial"
                [compromisoId]="item.id"
                [compromiso]="datos.compromiso"
                [politicaFuente]="datos.politicaFuente"
                [soloLectura]="!puedeEscribir()"
                [mostrarHitos]="false"
                [tieneHitos]="false"
                [mostrarVinculos]="false"
                [mostrarIa]="false"
                [mostrarMadurez]="false"
                [puedeGenerarIa]="puedeGenerarIa()"
                [puedeAplicarIa]="puedeAplicarIa()"
                (onGuardado)="alGuardar()"
                (recargar)="recargarDetalle()"
              />

              <section class="detail-section" aria-labelledby="propuestas-conflictos">
                <h3 id="propuestas-conflictos">Propuestas y conflictos</h3>
                <h4>Propuestas de las áreas</h4>
                @if (errorPropuesta(); as mensaje) {
                  <p class="form-error" role="alert">{{ mensaje }}</p>
                }
                @if (propuestas().length === 0) {
                  <p class="form-hint">Sin propuestas registradas.</p>
                } @else {
                  <ul class="multi-propuestas">
                    @for (propuesta of propuestas(); track propuesta.id) {
                      <li class="multi-propuesta">
                        <header class="multi-propuesta-cabecera">
                          <strong>
                            {{
                              propuesta.area ||
                                propuesta.areaTexto ||
                                (propuesta.areaId ? 'Área #' + propuesta.areaId : 'Área')
                            }}
                          </strong>
                          <span class="multi-estado">{{ propuesta.estado }}</span>
                          <small>{{ fechaHora(propuesta.creadoEn) }}</small>
                          @if (propuesta.corteId) {
                            <small>Corte base: {{ propuesta.corteId }}</small>
                          }
                          @if (propuesta.conflictoId) {
                            <span class="multi-conflicto">Conflicto</span>
                          }
                          <app-version-tardia
                            [esTardia]="propuesta.esTardia"
                            [fecha]="propuesta.creadoEn"
                          />
                        </header>
                        @if (propuesta.reportadoPor) {
                          <small>
                            Reportado por {{ propuesta.reportadoPor }}
                            @if (propuesta.reportadoPorCargo) {
                              · {{ propuesta.reportadoPorCargo }}
                            }
                          </small>
                        }
                        <app-diff-view
                          [diff]="propuesta.diff"
                          [valorAnterior]="propuesta.textoAnterior"
                          [valorPropuesto]="propuesta.textoPropuesto"
                        />
                        @if (
                          puedeConsolidar() &&
                          (propuesta.estado === 'pendiente' || propuesta.estado === 'conflicto')
                        ) {
                          <div class="multi-propuesta-acciones">
                            <button
                              type="button"
                              class="button-primary"
                              [disabled]="guardandoPropuesta()"
                              (click)="consolidar(propuesta)"
                            >
                              Consolidar
                            </button>
                            <button
                              type="button"
                              class="button-secondary"
                              [disabled]="guardandoPropuesta()"
                              (click)="rechazar(propuesta)"
                            >
                              Rechazar
                            </button>
                          </div>
                        }
                      </li>
                    }
                  </ul>
                }

                <h4>Conflictos y mediación</h4>
                @if (conflictos().length === 0) {
                  <p class="form-hint">Sin conflictos registrados.</p>
                } @else {
                  @for (conflicto of conflictos(); track conflicto.id) {
                    <app-mediacion-panel
                      [compromisoId]="item.id"
                      [conflicto]="conflicto"
                      [soloLectura]="!puedeResolver()"
                      [version]="datos.compromiso.version"
                      [valoresActuales]="valoresActualesConflicto()"
                      [mostrarSesion]="extSesionMediacion()"
                      (resuelto)="alResolver()"
                    />
                  }
                }
              </section>

              <section class="detail-section" aria-labelledby="extensiones-multi">
                <details class="panel-plegable" open>
                  <summary id="extensiones-multi">Extensiones internas OAIPCS</summary>
                  <p class="form-hint">
                    Capa interna de seguimiento: resultados intangibles, percepción, expectativa,
                    entendimiento compartido, devolución y rendición de cuentas.
                  </p>
                  <div class="panel-bloque">
                    <h4>Resultados intangibles y recepción social</h4>
                    <app-resultado-intangible
                      [resultadosIntangibles]="datos.compromiso.resultadosIntangibles"
                      [evidenciaRecepcionSocial]="datos.compromiso.evidenciaRecepcionSocial"
                      [soloLectura]="true"
                    />
                  </div>
                  <div class="panel-bloque">
                    <h4>Expectativa y confianza</h4>
                    <app-expectativa-confianza
                      [valor]="datos.compromiso.expectativaConfianza"
                      [soloLectura]="true"
                    />
                  </div>
                </details>
              </section>

              @if (extPercepcion()) {
                <section class="detail-section" aria-labelledby="percepcion-multi">
                  <details class="panel-plegable">
                    <summary id="percepcion-multi">Percepción de actores</summary>
                    <app-percepcion-actores
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (extTendenciaClima()) {
                <section class="detail-section" aria-labelledby="tendencia-multi">
                  <details class="panel-plegable">
                    <summary id="tendencia-multi">Tendencia de clima social</summary>
                    <app-tendencia-clima
                      [compromisoId]="item.id"
                      [historial]="datos.compromiso.climaHistorial"
                    />
                  </details>
                </section>
              }

              @if (extVinculoActores()) {
                <section class="detail-section" aria-labelledby="actores-multi">
                  <details class="panel-plegable">
                    <summary id="actores-multi">Vínculo con actores</summary>
                    <app-vinculo-actores
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (extSensemaking()) {
                <section class="detail-section" aria-labelledby="sensemaking-multi">
                  <details class="panel-plegable">
                    <summary id="sensemaking-multi">Entendimiento compartido</summary>
                    <app-sensemaking-panel
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (extDevolucion()) {
                <section class="detail-section" aria-labelledby="devolucion-multi">
                  <details class="panel-plegable">
                    <summary id="devolucion-multi">Devolución a actores</summary>
                    <app-devolucion-actores
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (extRendicion()) {
                <section class="detail-section" aria-labelledby="rendicion-multi">
                  <details class="panel-plegable">
                    <summary id="rendicion-multi">Rendición de cuentas</summary>
                    <app-rendicion-cuentas
                      [compromiso]="datos.compromiso"
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      (percepcionEnviada)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

              @if (extEnlacesExternos()) {
              <section class="detail-section" aria-labelledby="enlace-multi">
                <h3 id="enlace-multi">Enlace externo</h3>
                <p class="form-hint">
                  Genere un enlace para que las áreas propongan actualizaciones. El token se
                  muestra una sola vez.
                </p>
                @if (puedeCrearEnlace()) {
                  <div class="multi-enlace-form">
                    <div class="form-field">
                      <label class="form-label" for="multi-enlace-titulo">Título</label>
                      <input
                        id="multi-enlace-titulo"
                        class="form-input"
                        type="text"
                        [value]="tituloEnlace()"
                        (input)="tituloEnlace.set(valorDe($event))"
                      />
                    </div>
                    <div class="form-field">
                      <label class="form-label" for="multi-enlace-expira">Expira</label>
                      <input
                        id="multi-enlace-expira"
                        class="form-input"
                        type="date"
                        [value]="expiraEnlace()"
                        (input)="expiraEnlace.set(valorDe($event))"
                      />
                    </div>
                    @if (extFormularioMinimo()) {
                      <div class="form-field">
                        <label class="form-label" for="multi-enlace-modo">Modo del formulario</label>
                        <select
                          id="multi-enlace-modo"
                          class="form-select"
                          [value]="modoEnlace()"
                          (change)="modoEnlace.set(modoDe($event))"
                        >
                          <option value="completo" [selected]="modoEnlace() === 'completo'">
                            Completo
                          </option>
                          <option value="minimo" [selected]="modoEnlace() === 'minimo'">
                            Mínimo
                          </option>
                        </select>
                      </div>
                    }
                    <button
                      type="button"
                      class="button-primary"
                      [disabled]="creandoEnlace()"
                      (click)="crearEnlace(item)"
                    >
                      {{ creandoEnlace() ? 'Creando…' : 'Crear enlace' }}
                    </button>
                  </div>
                }
                @if (errorEnlace(); as mensaje) {
                  <p class="form-error" role="alert">{{ mensaje }}</p>
                }
                @if (enlace(); as actual) {
                  <div class="multi-enlace-resultado">
                    <p><strong>Enlace creado.</strong></p>
                    <div class="multi-enlace-fila">
                      <input
                        class="form-input"
                        type="text"
                        readonly
                        [value]="urlEnlace(actual)"
                        (focus)="seleccionar($event)"
                      />
                      <button type="button" class="button-secondary" (click)="copiarEnlace(actual)">
                        {{ copiado() ? 'Copiado' : 'Copiar' }}
                      </button>
                    </div>
                    <small>
                      Expira: {{ actual.expiraEn || 'sin expiración' }} · Activo:
                      {{ actual.activo ? 'sí' : 'no' }}
                    </small>
                    @if (actual.activo) {
                      <button
                        type="button"
                        class="button-secondary"
                        [disabled]="revocando()"
                        (click)="revocarEnlace(actual)"
                      >
                        Revocar enlace
                      </button>
                    }
                  </div>
                }
              </section>
              }

              <section class="detail-section" aria-labelledby="cortes-multi">
                <details class="panel-plegable">
                  <summary id="cortes-multi">Cortes</summary>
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
                          </small>
                        </li>
                      }
                    </ol>
                  }
                </details>
              </section>

              <section class="detail-section" aria-labelledby="vinculos-multi">
                <details class="panel-plegable">
                  <summary id="vinculos-multi">Vínculos</summary>
                  <app-vinculos-panel
                    [compromisoId]="item.id"
                    [editable]="puedeEscribir()"
                    (cambio)="recargarDetalle()"
                  />
                </details>
              </section>

              <section class="detail-section" aria-labelledby="mensaje-multi">
                <details class="panel-plegable">
                  <summary id="mensaje-multi">Mensaje de retorno</summary>
                  <app-mensaje-retorno
                    [compromisoId]="item.id"
                    [actualizacionId]="ultimoCorteId()"
                    [soloLectura]="!puedeEscribir()"
                  />
                </details>
              </section>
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
        clase="multisectorial"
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
    .mesa-grupo {
      margin-bottom: 14px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 10px;
      background: var(--paper, #fff);
      overflow: hidden;
    }
    .mesa-grupo-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      background: var(--canvas, #f1f4f7);
      border-bottom: 1px solid var(--line, #dbe3ea);
    }
    .mesa-grupo-codigo {
      color: var(--blue, #2455a2);
      font-size: 11.5px;
      font-weight: 700;
    }
    .mesa-grupo-cabecera h2 {
      margin: 2px 0 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .mesa-grupo-cuenta {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }
    .mesa-grupo-lista {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .mesa-grupo-lista li {
      border-bottom: 1px solid var(--line, #dbe3ea);
    }
    .mesa-grupo-lista li:last-child {
      border-bottom: 0;
    }
    .mesa-item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 9px 12px;
      border: 0;
      background: transparent;
      color: inherit;
      font-family: inherit;
      font-size: 12.5px;
      text-align: left;
      cursor: pointer;
    }
    .mesa-item:hover {
      background: var(--canvas, #f1f4f7);
    }
    .mesa-item-codigo {
      color: var(--blue, #2455a2);
      font-size: 11.5px;
      font-weight: 700;
    }
    .mesa-item-titulo {
      flex: 1 1 220px;
      min-width: 0;
      color: var(--ink-2, #33475b);
      overflow-wrap: anywhere;
    }
    .mesa-item-meta {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .seg-badge {
      display: inline-flex;
      align-items: center;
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
      font-size: 10.5px;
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
    .alerta-mini {
      padding: 1px 6px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 10px;
      font-weight: 700;
    }
    .panel-plegable {
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 6px;
      background: #fbfcfd;
    }
    .panel-plegable > summary {
      cursor: pointer;
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
    }
    .panel-plegable[open] > summary {
      margin-bottom: 8px;
    }
    .detail-section h4 {
      margin: 12px 0 6px;
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
    }
    .multi-descripcion {
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin-top: 10px;
    }
    .multi-descripcion span {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .multi-descripcion p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.5;
      white-space: pre-wrap;
    }
    .multi-datos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px 16px;
      margin: 10px 0;
    }
    .multi-datos > div {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .multi-datos dt {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }
    .multi-datos dd {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .multi-propuestas {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .multi-propuesta {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .multi-propuesta-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
    }
    .multi-propuesta-cabecera small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .multi-estado {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--canvas, #f1f4f7);
      color: var(--ink-2, #33475b);
      font-size: 10.5px;
      font-weight: 700;
    }
    .multi-conflicto {
      padding: 1px 7px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 10.5px;
      font-weight: 700;
    }
    .multi-propuesta-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .multi-enlace-form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
      margin: 10px 0;
    }
    .multi-enlace-form .form-field {
      flex: 1 1 180px;
    }
    .multi-enlace-resultado {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .multi-enlace-fila {
      display: flex;
      gap: 6px;
    }
    .multi-enlace-fila .form-input {
      flex: 1 1 auto;
      min-width: 0;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 12px;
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
    @media (max-width: 640px) {
      .multi-datos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class MultisectorialesPage {
  private readonly http = inject(HttpClient);
  private readonly servicio = inject(SeguimientoService);
  private readonly capacidades = inject(CapacidadesService);
  private readonly flags = inject(FeatureFlagsService);

  /** Extensiones internas activas por feature flag (migración 115). */
  readonly extSesionMediacion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sesionMediacion),
  );
  readonly extDevolucion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.devolucionActores),
  );
  readonly extSensemaking = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking),
  );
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
  readonly extEnlacesExternos = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.enlacesExternos),
  );
  readonly extFormularioMinimo = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.formularioMinimo),
  );

  readonly estados = ESTADOS_SEGUIMIENTO;
  readonly climas = CLIMAS_SOCIALES;


  readonly q = signal('');
  readonly mesaId = signal('');
  readonly area = signal('');
  readonly estado = signal<EstadoSeguimiento | ''>('');
  readonly clima = signal<ClimaSocial | ''>('');
  readonly alerta = signal('');
  readonly conflictoAbierto = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);

  readonly seleccionado = signal<Compromiso | null>(null);
  readonly altaAbierta = signal(false);

  readonly puedeEscribir = this.capacidades.puedeEscribirSeguimiento;
  readonly puedeConsolidar = this.capacidades.puedeConsolidarPropuesta;
  readonly puedeResolver = this.capacidades.puedeResolverConflicto;
  readonly puedeCrearEnlace = this.capacidades.puedeCrearEnlaceExterno;
  readonly puedeGenerarIa = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeAplicarIa = this.capacidades.puedeAplicarPropuestaIA;

  readonly propuestas = signal<readonly Propuesta[]>([]);
  readonly conflictos = signal<readonly Conflicto[]>([]);
  readonly guardandoPropuesta = signal(false);
  readonly errorPropuesta = signal<string | null>(null);

  readonly tituloEnlace = signal('Actualización de compromisos multisectoriales');
  readonly expiraEnlace = signal('');
  readonly modoEnlace = signal<ModoFormulario>('completo');
  readonly creandoEnlace = signal(false);
  readonly revocando = signal(false);
  readonly errorEnlace = signal<string | null>(null);
  readonly enlace = signal<EnlaceExterno | null>(null);
  readonly copiado = signal(false);

  private readonly recurso = consulta<Coleccion<Compromiso>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/commitments'), {
        ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
        clase: 'multisectorial',
        q: this.q(),
        mesaId: this.mesaId(),
        area: this.area(),
        estadoSeguimiento: this.estado(),
        climaSocial: this.clima(),
        alertaActualizacion: this.alerta(),
      }),
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos.map(aCompromiso),
      } satisfies Coleccion<Compromiso>;
    },
  });

  private readonly mesasRecurso = consulta<Mesa[]>({
    fuente: () => urlConParametros(urlApi('/v1/mesas'), { tamano: 100 }),
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aMesa),
  });

  readonly mesas = computed(() => this.mesasRecurso.valor() ?? []);
  readonly items = computed(() => {
    const base = this.recurso.valor()?.elementos ?? [];
    const filtro = this.conflictoAbierto();
    if (filtro !== 'true' && filtro !== 'false') return base;
    const conConflicto = this.idsConConflicto();
    return base.filter((item) =>
      filtro === 'true' ? conConflicto.has(item.id) : !conConflicto.has(item.id),
    );
  });
  readonly total = computed(() => this.recurso.valor()?.total ?? 0);
  readonly cargando = computed(
    () => this.recurso.estado() === 'cargando' || this.recurso.estado() === 'inactivo',
  );
  readonly error = computed(() => this.recurso.error()?.message ?? null);

  readonly areas = computed(() => {
    const valores = new Set<string>();
    for (const item of this.items()) {
      if (item.unidad) valores.add(item.unidad);
    }
    return [...valores].sort((a, b) => a.localeCompare(b, 'es'));
  });

  readonly idsConConflicto = signal<ReadonlySet<string>>(new Set());

  readonly grupos = computed<GrupoMesa[]>(() => {
    const mapa = new Map<string, GrupoMesa>();
    for (const item of this.items()) {
      const clave = item.mesaOrigenId ?? item.mesaId ?? item.mesaCodigo ?? 'sin-mesa';
      const existente = mapa.get(clave);
      if (existente) {
        existente.items.push(item);
      } else {
        mapa.set(clave, {
          clave,
          codigo: item.mesaCodigo ?? 'Sin mesa',
          titulo: item.mesaTitulo ?? 'Sin espacio de diálogo',
          items: [item],
        });
      }
    }
    return [...mapa.values()];
  });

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

  /** Valores canónicos actuales para el «antes» del diff de mediación. */
  readonly valoresActualesConflicto = computed<Record<string, string | null>>(() => {
    const valores: Record<string, string | null> = {};
    const compromiso = this.detalle()?.compromiso;
    if (!compromiso) return valores;
    valores['titulo'] = compromiso.titulo;
    valores['descripcionInicial'] = compromiso.descripcionInicial;
    valores['descripcionActual'] = compromiso.descripcionActual;
    valores['estadoSeguimiento'] = compromiso.estadoSeguimiento;
    valores['fuenteActualizacion'] = compromiso.fuenteActualizacion;
    valores['climaSocial'] = compromiso.climaSocial;
    valores['madurezProbatoria'] = compromiso.madurezProbatoria;
    return valores;
  });

  constructor() {
    void this.flags.cargar();
    effect(() => {
      const datos = this.detalle();
      const id = this.seleccionado()?.id ?? '';
      if (!datos || !id || datos.compromiso.id !== id) return;
      untracked(() => {
        this.propuestas.set(datos.propuestas);
        this.conflictos.set(datos.conflictos);
        this.errorPropuesta.set(null);
      });
    });

    effect(() => {
      const items = this.recurso.valor()?.elementos ?? [];
      const filtro = this.conflictoAbierto();
      if (filtro !== 'true' && filtro !== 'false') return;
      const clave = items.map((item) => item.id).join(',');
      if (!clave) return;
      untracked(() => void this.cargarConflictosDe(items, clave));
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  modoDe(evento: Event): ModoFormulario {
    return modoFormularioDe(this.valorDe(evento));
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

  etiquetaEstado = etiquetaEstadoSeguimiento;
  etiquetaClima = etiquetaClima;
  claseEstado = claseEstadoSeguimiento;
  claseClima = claseClima;
  fecha = formatearFecha;
  fechaHora = formatearFechaHora;

  abrir(item: Compromiso): void {
    this.seleccionado.set(item);
    this.enlace.set(null);
    this.errorEnlace.set(null);
    this.errorPropuesta.set(null);
  }

  cerrar(): void {
    this.seleccionado.set(null);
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

  alCrear(): void {
    this.altaAbierta.set(false);
    this.recurso.recargar();
  }

  alResolver(): void {
    this.detalleRecurso.recargar();
    this.recurso.recargar();
  }

  cambiarTamano(tamano: number): void {
    this.tamano.set(tamano);
    this.pagina.set(1);
  }

  limpiar(): void {
    this.q.set('');
    this.mesaId.set('');
    this.area.set('');
    this.estado.set('');
    this.clima.set('');
    this.alerta.set('');
    this.conflictoAbierto.set('');
    this.pagina.set(1);
  }

  async consolidar(propuesta: Propuesta): Promise<void> {
    const item = this.seleccionado();
    if (!item || this.guardandoPropuesta()) return;
    this.guardandoPropuesta.set(true);
    this.errorPropuesta.set(null);
    try {
      await this.servicio.consolidarPropuesta(item.id, propuesta.id, {
        version: this.detalle()?.compromiso.version,
      });
      this.detalleRecurso.recargar();
      this.recurso.recargar();
    } catch (fallo) {
      this.errorPropuesta.set(aErrorApi(fallo, 'No se pudo consolidar la propuesta.').message);
    } finally {
      this.guardandoPropuesta.set(false);
    }
  }

  async rechazar(propuesta: Propuesta): Promise<void> {
    const item = this.seleccionado();
    if (!item || this.guardandoPropuesta()) return;
    const motivo = typeof window !== 'undefined'
      ? window.prompt('Motivo del rechazo', 'No corresponde al alcance del compromiso')
      : null;
    if (!motivo || !motivo.trim()) return;
    this.guardandoPropuesta.set(true);
    this.errorPropuesta.set(null);
    try {
      await this.servicio.rechazarPropuesta(item.id, propuesta.id, { motivo: motivo.trim() });
      this.detalleRecurso.recargar();
      this.recurso.recargar();
    } catch (fallo) {
      this.errorPropuesta.set(aErrorApi(fallo, 'No se pudo rechazar la propuesta.').message);
    } finally {
      this.guardandoPropuesta.set(false);
    }
  }

  async crearEnlace(item: Compromiso): Promise<void> {
    if (this.creandoEnlace()) return;
    this.creandoEnlace.set(true);
    this.errorEnlace.set(null);
    this.copiado.set(false);
    try {
      const resultado = await this.servicio.crearEnlaceExterno({
        titulo: this.tituloEnlace().trim() || undefined,
        clase: 'multisectorial',
        tipo: 'multisectorial',
        mesaId: item.mesaOrigenId ?? item.mesaId ?? undefined,
        permitePropuestas: true,
        camposPermitidos: [
          'descripcionActual',
          'fuenteActualizacion',
          'climaSocial',
          'madurezProbatoria',
        ],
        filtros: {
          clase: 'multisectorial',
          mesa: item.mesaCodigo ?? undefined,
          compromisos: [item.id],
        },
        modo: this.modoEnlace(),
        expiraEn: this.expiraEnlace().trim() || undefined,
      });
      this.enlace.set(resultado);
    } catch (fallo) {
      this.errorEnlace.set(aErrorApi(fallo, 'No se pudo crear el enlace externo.').message);
    } finally {
      this.creandoEnlace.set(false);
    }
  }

  urlEnlace(enlace: EnlaceExterno): string {
    if (enlace.url) return enlace.url;
    if (!enlace.token) return '';
    const origen = typeof window === 'undefined' ? '' : window.location.origin;
    return `${origen}/formulario-multisectorial/${enlace.token}`;
  }

  seleccionar(evento: Event): void {
    (evento.target as HTMLInputElement).select();
  }

  async copiarEnlace(enlace: EnlaceExterno): Promise<void> {
    const ok = await copiarTexto(this.urlEnlace(enlace));
    this.copiado.set(ok);
    if (!ok) this.errorEnlace.set('No se pudo copiar el enlace.');
  }

  async revocarEnlace(enlace: EnlaceExterno): Promise<void> {
    if (this.revocando()) return;
    this.revocando.set(true);
    this.errorEnlace.set(null);
    try {
      await firstValueFrom(
        this.http.patch<unknown>(
          urlApi(`/v1/commitments/formularios/${encodeURIComponent(enlace.id)}`),
          { activo: false },
        ),
      );
      this.enlace.set({ ...enlace, activo: false });
    } catch (fallo) {
      this.errorEnlace.set(aErrorApi(fallo, 'No se pudo revocar el enlace.').message);
    } finally {
      this.revocando.set(false);
    }
  }

  private async cargarConflictosDe(items: readonly Compromiso[], clave: string): Promise<void> {
    if (clave === this.ultimaClaveConflictos) return;
    this.ultimaClaveConflictos = clave;
    const ids = new Set<string>();
    await Promise.all(
      items.map(async (item) => {
        try {
          const bruto = await firstValueFrom(
            this.http.get<unknown>(
              urlApi(`/v1/commitments/${encodeURIComponent(item.id)}`),
              { params: { incluir: 'conflictos' } },
            ),
          );
          const registro = bruto as Record<string, unknown>;
          const conflictos = Array.isArray(registro['conflictos'])
            ? (registro['conflictos'] as unknown[])
            : [];
          const abiertos = conflictos
            .map((c) => c as Record<string, unknown>)
            .filter((c) => String(c['estado'] ?? '') !== 'resuelto');
          if (abiertos.length > 0) ids.add(item.id);
        } catch {
          // Un detalle que falla no bloquea el listado.
        }
      }),
    );
    this.idsConConflicto.set(ids);
  }

  private ultimaClaveConflictos = '';
}
