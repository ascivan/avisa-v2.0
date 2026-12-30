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
import { Router, RouterLink } from '@angular/router';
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
import {
  formatearFecha,
  formatearFechaHora,
  formatearFechaLarga,
} from '../../shared/formato-fecha';
import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import {
  CampoInlineComponent,
  nuevoIdempotencyKey,
} from '../../shared/ui/campo-inline.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  TIPOS_COMPROMISO,
  aCompromiso,
  aDetalleCompromiso,
  etiquetaDemandaVinculada,
  etiquetaPuntoFocal as etiquetaPuntoFocalDe,
  type ActorVinculoDetalle,
  type Compromiso,
  type DetalleCompromiso,
} from '../compromisos/compromiso.mapeo';
import { ClimaReportesHistorialComponent } from '../compromisos/clima-reportes-historial.component';
import {
  HistorialPuntosComponent,
  type ValorHistorial,
  type VersionHistorial,
} from '../compromisos/historial-puntos.component';
import { aMesa, type Mesa } from '../mesas/mesa.mapeo';
import { AltaSeguimientoComponent } from './alta-seguimiento.component';
import { CampoEstadoSeguimientoComponent } from './campos/campo-estado-seguimiento.component';
import { CampoFuenteComponent } from './campos/campo-fuente.component';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { BloqueoCronicoComponent } from './bloqueo-cronico.component';
import { CalidadRespuestaComponent } from './calidad-respuesta.component';
import { CumplidoEnPapelComponent } from './cumplido-en-papel.component';
import { DiffViewComponent } from './diff-view.component';
import { IndicadorLegitimidadComponent } from './indicador-legitimidad.component';
import { MediacionPanelComponent } from './mediacion-panel.component';
import { PercepcionActoresComponent } from './percepcion-actores.component';
import { RendicionCuentasComponent } from './rendicion-cuentas.component';
import { SensemakingPanelComponent } from './sensemaking-panel.component';
import { SesionMediacionComponent } from './sesion-mediacion.component';
import { VersionTardiaComponent } from './version-tardia.component';
import { VinculoActoresComponent } from './vinculo-actores.component';
import { VinculosPanelComponent } from './vinculos-panel.component';
import {
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  FUENTES_TIPO,
  claseClima,
  claseEstadoSeguimiento,
  esEstadoTerminal,
  etiquetaCadencia,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  modoFormularioDe,
  requiereFuente,
  type ClaseCompromiso,
  type ClimaSocial,
  type Conflicto,
  type EnlaceExterno,
  type EstadoSeguimiento,
  type FuenteTipo,
  type ModoFormulario,
  type Propuesta,
} from './seguimiento.mapeo';
import {
  SeguimientoService,
  type CuerpoActualizacion,
} from './seguimiento.service';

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
 * Vista de compromisos multisectoriales: agrupados por mesa/espacio de
 * diálogo, con propuestas de áreas, diff, conflictos y mediación, cortes,
 * enlace externo y mensaje de retorno.
 */
@Component({
  selector: 'app-multisectoriales',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    AdjuntosPanelComponent,
    CampoInlineComponent,
    CampoEstadoSeguimientoComponent,
    CampoFuenteComponent,
    ClimaSocialSelectorComponent,
    AltaSeguimientoComponent,
    BloqueoCronicoComponent,
    CalidadRespuestaComponent,
    ClimaReportesHistorialComponent,
    CumplidoEnPapelComponent,
    DiffViewComponent,
    HistorialPuntosComponent,
    IndicadorLegitimidadComponent,
    MediacionPanelComponent,
    PercepcionActoresComponent,
    RendicionCuentasComponent,
    SensemakingPanelComponent,
    SesionMediacionComponent,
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
              @if (editandoTitulo()) {
                <div class="panel-titulo-edicion">
                  <input
                    id="panel-multi-titulo-input"
                    class="form-input panel-titulo-input"
                    type="text"
                    aria-label="Título del compromiso multisectorial"
                    [value]="tituloBorrador()"
                    (input)="actualizarTituloBorrador($event)"
                  />
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="guardandoTitulo()"
                    (click)="guardarTitulo()"
                  >
                    {{ guardandoTitulo() ? 'Guardando…' : 'Guardar' }}
                  </button>
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="guardandoTitulo()"
                    (click)="cancelarEdicionTitulo()"
                  >
                    Cancelar
                  </button>
                </div>
                @if (tituloError(); as errorTitulo) {
                  <p class="form-error" role="alert">{{ errorTitulo }}</p>
                }
              } @else {
                <h2 id="panel-multi-titulo" class="panel-titulo">
                  {{ tituloActual() }}
                  @if (puedeModificar()) {
                    <button
                      type="button"
                      class="icon-button panel-titulo-editar"
                      aria-label="Editar título"
                      title="Editar título"
                      (click)="iniciarEdicionTitulo()"
                    >
                      <app-icono nombre="lapiz" [tamano]="16" />
                    </button>
                  }
                </h2>
              }
            </div>
            <div class="drawer-head-acciones">
              <button type="button" class="icon-button" aria-label="Cerrar panel" (click)="cerrar()">
                <app-icono nombre="cerrar" [tamano]="18" />
              </button>
            </div>
          </header>

          <div class="drawer-body">
            @if (detalle(); as datos) {
              <section class="detail-section panel-cabecera-datos" aria-label="Cabecera del compromiso multisectorial">
                <div class="detail-data-row">
                  <div>
                    <app-campo-inline
                      etiqueta="Priorizado"
                      tipo="booleano"
                      [valor]="borradorCampo()"
                      [editable]="puedePriorizar()"
                      [editando]="campoEditando() === 'priorizado'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('priorizado')"
                      (valorCambio)="borradorCampo.set($event)"
                      (guardar)="guardarCampo('priorizado')"
                      (cancelar)="cancelarCampo()"
                    >
                      @if (datos.compromiso.priorizado) {
                        <span class="badge-priorizado">
                          {{ datos.compromiso.priorizadoOrigen === 'AUTOMATICO' ? 'Sí (automático)' : 'Sí' }}
                        </span>
                      } @else {
                        <span class="badge-no-priorizado">No</span>
                      }
                    </app-campo-inline>
                  </div>
                  <div>
                    <span>Última actualización</span>
                    <strong>{{ fechaLarga(datos.compromiso.ultimaActualizacion) }}</strong>
                  </div>
                  <div>
                    <app-campo-inline
                      etiqueta="Cadencia"
                      tipo="numero"
                      [valor]="borradorCampo()"
                      [editable]="puedeEscribir()"
                      [editando]="campoEditando() === 'cadencia'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('cadencia')"
                      (valorCambio)="borradorCampo.set($event)"
                      (guardar)="guardarCampo('cadencia')"
                      (cancelar)="cancelarCampo()"
                    >
                      @if (esVigente(datos.compromiso)) {
                        {{ etiquetaCadencia(datos.compromiso.clase, datos.compromiso.cadenciaMeses, datos.compromiso.cadenciaDias) }}
                        @if (cadenciaVencida(datos.compromiso)) {
                          <span class="badge-vencido">Vencido</span>
                        }
                      } @else {
                        —
                      }
                    </app-campo-inline>
                  </div>
                </div>
                <div class="detail-data-row">
                  <div>
                    <span>Región</span>
                    <strong>{{ datos.compromiso.region || '—' }}</strong>
                  </div>
                  <div class="panel-area-responsable">
                    <app-campo-inline
                      etiqueta="Área / Dirección / Institución responsable"
                      tipo="texto"
                      [valor]="borradorCampo()"
                      [editable]="puedeModificar()"
                      [editando]="campoEditando() === 'unidad'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('unidad')"
                      (valorCambio)="borradorCampo.set($event)"
                      (guardar)="guardarCampo('unidad')"
                      (cancelar)="cancelarCampo()"
                    >
                      <span class="panel-area-valor">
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
                      </span>
                    </app-campo-inline>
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
                              <label class="form-label" for="multi-punto-focal-input">
                                Nombre del punto focal
                              </label>
                              <input
                                id="multi-punto-focal-input"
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
                    <app-campo-inline
                      etiqueta="Tipo de compromiso / acción"
                      tipo="select"
                      [opciones]="tiposCompromiso"
                      [valor]="borradorCampo()"
                      [editable]="puedeModificar()"
                      [editando]="campoEditando() === 'tipo'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('tipo')"
                      (valorCambio)="borradorCampo.set($event)"
                      (guardar)="guardarCampo('tipo')"
                      (cancelar)="cancelarCampo()"
                    >
                      {{ datos.compromiso.tipo }}
                    </app-campo-inline>
                  </div>
                </div>
                @if (clase === 'multisectorial') {
                  <div class="detail-data-row">
                    <div>
                      <app-campo-inline
                        etiqueta="Mesa de origen"
                        tipo="custom"
                        [editable]="puedeModificar()"
                        [editando]="campoEditando() === 'mesa'"
                        [guardando]="guardandoCampo()"
                        [error]="errorCampo()"
                        (iniciar)="iniciarCampo('mesa')"
                        (guardar)="guardarCampo('mesa')"
                        (cancelar)="cancelarCampo()"
                      >
                        {{ datos.mesa?.codigo || datos.compromiso.mesaCodigo || '—' }}
                        {{
                          (datos.mesa?.codigo || datos.compromiso.mesaCodigo) &&
                          (datos.mesa?.titulo || datos.compromiso.mesaTitulo)
                            ? ' · '
                            : ''
                        }}
                        {{ datos.mesa?.titulo || datos.compromiso.mesaTitulo || '' }}
                        <div campoEdicion>
                          <select
                            class="form-select"
                            aria-label="Mesa de origen"
                            [value]="borradorCampo()"
                            (change)="borradorCampo.set(valorDe($event))"
                          >
                            <option value="" [selected]="!borradorCampo()">Sin mesa</option>
                            @for (mesa of mesas(); track mesa.id) {
                              <option [value]="mesa.id" [selected]="mesa.id === borradorCampo()">
                                {{ mesa.codigo }} · {{ mesa.titulo }}
                              </option>
                            }
                          </select>
                        </div>
                      </app-campo-inline>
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
                <div class="detail-data-row panel-descripciones-edicion">
                  <div>
                    <app-campo-inline
                      etiqueta="Descripción inicial"
                      tipo="textarea"
                      [valor]="borradorCampo()"
                      [editable]="puedeEscribir()"
                      [editando]="campoEditando() === 'descripcionInicial'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('descripcionInicial')"
                      (valorCambio)="borradorCampo.set($event)"
                      (guardar)="guardarCampo('descripcionInicial')"
                      (cancelar)="cancelarCampo()"
                    >
                      {{ datos.compromiso.descripcionInicial || '—' }}
                    </app-campo-inline>
                  </div>
                  <div>
                    <app-campo-inline
                      etiqueta="Descripción actual"
                      tipo="textarea"
                      [valor]="borradorCampo()"
                      [editable]="puedeEscribir()"
                      [editando]="campoEditando() === 'descripcionActual'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('descripcionActual')"
                      (valorCambio)="borradorCampo.set($event)"
                      (guardar)="guardarCampo('descripcionActual')"
                      (cancelar)="cancelarCampo()"
                    >
                      {{ datos.compromiso.descripcionActual || '—' }}
                    </app-campo-inline>
                  </div>
                </div>
                <div class="panel-linea panel-descripciones">
                  <app-historial-puntos
                    [versiones]="versionesDescripciones()"
                    titulo="Descripciones"
                  />
                </div>
              </section>

              <section class="detail-section" aria-labelledby="detalle-multi">
                <h3 id="detalle-multi">Detalle</h3>
                <div class="detail-data-row">
                  <div>
                    <app-campo-inline
                      etiqueta="Estado de seguimiento"
                      tipo="custom"
                      [editable]="puedeEscribir()"
                      [editando]="campoEditando() === 'estadoSeguimiento'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('estadoSeguimiento')"
                      (guardar)="guardarCampo('estadoSeguimiento')"
                      (cancelar)="cancelarCampo()"
                    >
                      {{ etiquetaEstado(datos.compromiso.estadoSeguimiento) }}
                      <div campoEdicion>
                        <app-campo-estado-seguimiento
                          [valor]="borradorEstado()"
                          [soloLectura]="false"
                          [idPrefijo]="'inline-estado-multi'"
                          [mostrarReapertura]="true"
                          [esReapertura]="esReapertura()"
                          [motivoReapertura]="borradorMotivoReapertura()"
                          [mostrarAplicarHitos]="true"
                          [aplicarHitos]="borradorAplicarHitos()"
                          [hayHitos]="datos.compromiso.hitos.length > 0"
                          [requiereConfirmarHitos]="requiereConfirmarHitos()"
                          (valorCambio)="borradorEstado.set($event)"
                          (motivoCambio)="borradorMotivoReapertura.set($event)"
                          (aplicarHitosCambio)="borradorAplicarHitos.set($event)"
                        />
                      </div>
                    </app-campo-inline>
                  </div>
                  <div>
                    <app-campo-inline
                      etiqueta="Fuente"
                      tipo="custom"
                      [editable]="puedeEscribir()"
                      [editando]="campoEditando() === 'fuente'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('fuente')"
                      (guardar)="guardarCampo('fuente')"
                      (cancelar)="cancelarCampo()"
                    >
                      {{ datos.compromiso.fuenteActualizacion || '—' }}
                      <div campoEdicion>
                        <app-campo-fuente
                          [fuenteTipo]="borradorFuenteTipo()"
                          [fuenteActualizacion]="borradorFuenteTexto()"
                          [documentoFuenteId]="borradorDocumentoFuenteId()"
                          [soloLectura]="false"
                          [idPrefijo]="'inline-fuente-multi'"
                          [politica]="datos.politicaFuente"
                          [fuenteFaltante]="fuenteFaltante()"
                          [modo]="'interno'"
                          (fuenteTipoCambio)="borradorFuenteTipo.set($event)"
                          (fuenteCambio)="borradorFuenteTexto.set($event)"
                          (documentoCambio)="borradorDocumentoFuenteId.set($event)"
                        />
                      </div>
                    </app-campo-inline>
                  </div>
                  <div>
                    <app-campo-inline
                      etiqueta="Clima social"
                      tipo="custom"
                      [editable]="puedeEscribir()"
                      [editando]="campoEditando() === 'clima'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('clima')"
                      (guardar)="guardarCampo('clima')"
                      (cancelar)="cancelarCampo()"
                    >
                      {{ etiquetaClima(datos.compromiso.climaSocial) }}
                      @if (datos.compromiso.climaSocialNota) {
                        <small class="form-hint">{{ datos.compromiso.climaSocialNota }}</small>
                      }
                      <div campoEdicion>
                        <app-clima-social-selector
                          [valor]="borradorClima()"
                          [nota]="borradorClimaNota()"
                          [soloLectura]="false"
                          [mostrarValor]="true"
                          [mostrarNota]="true"
                          [id]="'inline-clima-multi'"
                          (valorCambio)="borradorClima.set($event)"
                          (notaCambio)="borradorClimaNota.set($event)"
                        />
                      </div>
                    </app-campo-inline>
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
                </div>
              </section>


              @if (extSesionMediacion() && conflictos().length > 0) {
                <section class="detail-section" aria-labelledby="sesion-multi">
                  <details class="panel-plegable">
                    <summary id="sesion-multi">Sesión de mediación</summary>
                    <app-sesion-mediacion
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      (cambio)="recargarDetalle()"
                    />
                  </details>
                </section>
              }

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

              @if (clase === 'multisectorial') {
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
                            @if (rechazandoId() === propuesta.id) {
                              <div class="multi-rechazo">
                                <div class="form-field">
                                  <label
                                    class="form-label"
                                    [attr.for]="'motivo-rechazo-' + propuesta.id"
                                  >
                                    Motivo del rechazo
                                  </label>
                                  <input
                                    class="form-input"
                                    type="text"
                                    [id]="'motivo-rechazo-' + propuesta.id"
                                    placeholder="Ej. No corresponde al alcance del compromiso"
                                    [value]="motivoRechazo()"
                                    (input)="motivoRechazo.set(valorDe($event))"
                                  />
                                </div>
                                <div class="multi-propuesta-acciones">
                                  <button
                                    type="button"
                                    class="button-primary"
                                    [disabled]="guardandoPropuesta()"
                                    (click)="confirmarRechazo(propuesta)"
                                  >
                                    {{ guardandoPropuesta() ? 'Rechazando…' : 'Confirmar rechazo' }}
                                  </button>
                                  <button
                                    type="button"
                                    class="button-secondary"
                                    [disabled]="guardandoPropuesta()"
                                    (click)="cancelarRechazo()"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            } @else {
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
                                  (click)="iniciarRechazo(propuesta)"
                                >
                                  Rechazar
                                </button>
                              </div>
                            }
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
                        [mostrarSesion]="false"
                        (resuelto)="alResolver()"
                      />
                    }
                  }
                </section>
              }

              <section class="detail-section" aria-labelledby="contexto-multi">
                <h3 id="contexto-multi">Contexto</h3>
                <div class="panel-linea">
                  <span class="form-label">Demanda que atiende</span>
                  @if (datos.compromiso.casoId) {
                    <a [routerLink]="['/casos', datos.compromiso.casoId]">{{ etiquetaDemanda(datos.compromiso) }}</a>
                  } @else {
                    <span>{{ etiquetaDemanda(datos.compromiso) }}</span>
                  }
                </div>
                <app-clima-reportes-historial
                  [compromisoId]="item.id"
                  [reportes]="datos.climaReportes"
                  [puedeEscribir]="puedeEscribir()"
                  (cambio)="recargarDetalle()"
                  (crear)="crearClimaSocial()"
                />
              </section>

              @if (clase === 'multisectorial') {
                <section class="detail-section" aria-labelledby="espacio-dialogo-multi">
                  <h3 id="espacio-dialogo-multi">Espacio de diálogo</h3>
                  <div class="panel-linea">
                    <app-campo-inline
                      etiqueta="Espacio vinculado"
                      tipo="custom"
                      [editable]="puedeModificar()"
                      [editando]="campoEditando() === 'mesa'"
                      [guardando]="guardandoCampo()"
                      [error]="errorCampo()"
                      (iniciar)="iniciarCampo('mesa')"
                      (guardar)="guardarCampo('mesa')"
                      (cancelar)="cancelarCampo()"
                    >
                      @if (
                        datos.mesa?.codigo ||
                        datos.mesa?.titulo ||
                        datos.compromiso.mesaCodigo ||
                        datos.compromiso.mesaTitulo
                      ) {
                        {{ datos.mesa?.codigo || datos.compromiso.mesaCodigo }}
                        {{
                          (datos.mesa?.codigo || datos.compromiso.mesaCodigo) &&
                          (datos.mesa?.titulo || datos.compromiso.mesaTitulo)
                            ? ' · '
                            : ''
                        }}
                        {{ datos.mesa?.titulo || datos.compromiso.mesaTitulo }}
                      } @else {
                        <span class="form-hint">Sin espacio de diálogo vinculado.</span>
                      }
                      <div campoEdicion>
                        <select
                          class="form-select"
                          aria-label="Espacio de diálogo vinculado"
                          [value]="borradorCampo()"
                          (change)="borradorCampo.set(valorDe($event))"
                        >
                          <option value="" [selected]="!borradorCampo()">Sin espacio de diálogo</option>
                          @for (mesa of mesas(); track mesa.id) {
                            <option [value]="mesa.id" [selected]="mesa.id === borradorCampo()">
                              {{ mesa.codigo }} · {{ mesa.titulo }}
                            </option>
                          }
                        </select>
                      </div>
                    </app-campo-inline>
                  </div>
                  @if (extVinculoActores()) {
                    <app-vinculo-actores
                      [compromisoId]="item.id"
                      [soloLectura]="!puedeEscribir()"
                      [regionCaso]="datos.compromiso.region || ''"
                      (cambio)="recargarDetalle()"
                    />
                  }
                </section>
              }

              <section class="detail-section" aria-labelledby="adjuntos-multi">
                <h3 id="adjuntos-multi">Adjuntos del compromiso</h3>
                <p class="form-hint">
                  Archivos que respaldan el compromiso y sus hitos, incluido el documento de evidencia.
                </p>
                <app-adjuntos-panel
                  entidadTipo="compromiso"
                  [entidadId]="item.id"
                  titulo="Adjuntos del compromiso"
                  [editable]="puedeEscribir()"
                />
              </section>

              @if (clase !== 'compromiso' && extPercepcion()) {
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

              @if (clase !== 'compromiso' && extSensemaking()) {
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

              @if (clase !== 'compromiso' && extRendicion()) {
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

              @if (clase === 'multisectorial' && extEnlacesExternos()) {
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
    .drawer-head-acciones {
      display: flex;
      align-items: center;
      gap: 8px;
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
    .detail-section h4 {
      margin: 12px 0 6px;
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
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
    .multi-rechazo {
      display: flex;
      flex-direction: column;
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
    .panel-titulo-editar {
      flex: 0 0 auto;
    }
    .panel-titulo-edicion {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .panel-titulo-input {
      flex: 1 1 220px;
      min-width: 0;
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
export class MultisectorialesPage {
  private readonly http = inject(HttpClient);
  private readonly servicio = inject(SeguimientoService);
  private readonly capacidades = inject(CapacidadesService);
  private readonly flags = inject(FeatureFlagsService);
  private readonly router = inject(Router);

  readonly clase: ClaseCompromiso = 'multisectorial';
  readonly etiquetaDemanda = etiquetaDemandaVinculada;
  readonly fechaLarga = formatearFechaLarga;
  readonly etiquetaCadencia = etiquetaCadencia;
  readonly etiquetaMadurez = etiquetaMadurez;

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

  /* Punto focal: popover informativo junto al área responsable. */
  readonly puntoFocalAbierto = signal(false);
  readonly editandoPuntoFocal = signal(false);
  readonly puntoFocalBorrador = signal('');
  readonly guardandoPuntoFocal = signal(false);
  readonly puntoFocalError = signal<string | null>(null);

  /* Edición inline de los campos de la ficha (un campo a la vez). */
  readonly campoEditando = signal<string | null>(null);
  readonly borradorCampo = signal('');
  readonly guardandoCampo = signal(false);
  readonly errorCampo = signal<string | null>(null);
  readonly borradorEstado = signal<EstadoSeguimiento>('sin_informacion');
  readonly borradorMotivoReapertura = signal('');
  readonly borradorAplicarHitos = signal(false);
  readonly borradorFuenteTipo = signal<FuenteTipo | ''>('');
  readonly borradorFuenteTexto = signal('');
  readonly borradorDocumentoFuenteId = signal('');
  readonly borradorClima = signal<ClimaSocial | null>(null);
  readonly borradorClimaNota = signal('');

  /* Título editable en la cabecera (PATCH /v1/commitments/{id}). */
  readonly editandoTitulo = signal(false);
  readonly tituloBorrador = signal('');
  readonly guardandoTitulo = signal(false);
  readonly tituloError = signal<string | null>(null);

  readonly tiposCompromiso = TIPOS_COMPROMISO.map((valor) => ({ valor, etiqueta: valor }));
  readonly fuentesTipo = FUENTES_TIPO;

  readonly puedeEscribir = this.capacidades.puedeEscribirSeguimiento;
  readonly puedePriorizar = this.capacidades.esDireccion;
  readonly puedeModificar = computed(() => {
    const c = this.detalle()?.compromiso;
    return this.puedeEscribir() && this.capacidades.puedeModificar(c?.clasificacion);
  });

  readonly tituloActual = computed(() => {
    const c = this.detalle()?.compromiso;
    return (
      c?.titulo ||
      c?.accion ||
      this.seleccionado()?.titulo ||
      this.seleccionado()?.accion ||
      ''
    );
  });

  readonly esReapertura = computed(() => {
    const inicial = this.detalle()?.compromiso.estadoSeguimiento ?? 'sin_informacion';
    const actual = this.borradorEstado();
    return esEstadoTerminal(inicial) && actual !== inicial;
  });

  readonly requiereConfirmarHitos = computed(() => {
    const c = this.detalle()?.compromiso;
    if (!c) return false;
    return (
      c.hitos.length > 0 &&
      this.borradorEstado() !== c.estadoSeguimiento &&
      !this.borradorAplicarHitos()
    );
  });

  readonly fuenteFaltante = computed(() => {
    const c = this.detalle()?.compromiso;
    if (!c) return false;
    return (
      requiereFuente(c.clase, c.estadoSeguimiento, c.madurezProbatoria) &&
      !this.borradorFuenteTexto().trim() &&
      !this.borradorDocumentoFuenteId().trim()
    );
  });
  readonly puedeConsolidar = this.capacidades.puedeConsolidarPropuesta;
  readonly puedeResolver = this.capacidades.puedeResolverConflicto;
  readonly puedeCrearEnlace = this.capacidades.puedeCrearEnlaceExterno;
  readonly extIa = computed(() => this.flags.activo(FEATURE_FLAGS_COMPROMISOS.ia));
  readonly puedeGenerarIa = computed(
    () => this.capacidades.puedeGenerarPropuestaIA() && this.extIa(),
  );
  readonly puedeAplicarIa = computed(
    () => this.capacidades.puedeAplicarPropuestaIA() && this.extIa(),
  );

  readonly propuestas = signal<readonly Propuesta[]>([]);
  readonly conflictos = signal<readonly Conflicto[]>([]);
  readonly guardandoPropuesta = signal(false);
  readonly errorPropuesta = signal<string | null>(null);
  readonly rechazandoId = signal<string | null>(null);
  readonly motivoRechazo = signal('');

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
    const resumen = document.getElementById('espacio-dialogo-multi');
    resumen?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private cadenciaValor(c: Compromiso): number {
    return c.clase === 'accion_sensible' ? (c.cadenciaDias ?? 21) : (c.cadenciaMeses ?? 1);
  }

  iniciarEdicionTitulo(): void {
    if (!this.puedeModificar()) return;
    this.tituloBorrador.set(this.tituloActual());
    this.tituloError.set(null);
    this.editandoTitulo.set(true);
  }

  cancelarEdicionTitulo(): void {
    this.editandoTitulo.set(false);
    this.tituloError.set(null);
  }

  actualizarTituloBorrador(evento: Event): void {
    this.tituloBorrador.set((evento.target as HTMLInputElement).value);
  }

  async guardarTitulo(): Promise<void> {
    if (!this.puedeModificar() || this.guardandoTitulo()) return;
    const c = this.detalle()?.compromiso;
    const id = c?.id ?? this.seleccionado()?.id;
    if (!c || !id) return;
    const titulo = this.tituloBorrador().trim();
    if (!titulo) {
      this.tituloError.set('El título no puede estar vacío.');
      return;
    }
    if (titulo === this.tituloActual()) {
      this.editandoTitulo.set(false);
      this.tituloError.set(null);
      return;
    }
    this.guardandoTitulo.set(true);
    this.tituloError.set(null);
    try {
      await this.servicio.actualizarCanonico(id, { version: c.version, titulo });
      this.editandoTitulo.set(false);
      this.recargarDetalle();
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo guardar el título.');
      this.tituloError.set(api.message);
      if (api.estado === 409 || api.estado === 422) this.recargarDetalle();
    } finally {
      this.guardandoTitulo.set(false);
    }
  }

  iniciarCampo(campo: string): void {
    const c = this.detalle()?.compromiso;
    if (!c) return;
    this.errorCampo.set(null);
    this.campoEditando.set(campo);
    switch (campo) {
      case 'priorizado':
        this.borradorCampo.set(String(c.priorizado));
        break;
      case 'cadencia':
        this.borradorCampo.set(String(this.cadenciaValor(c)));
        break;
      case 'unidad':
        this.borradorCampo.set(c.unidad ?? '');
        break;
      case 'tipo':
        this.borradorCampo.set(c.tipo ?? '');
        break;
      case 'descripcionInicial':
        this.borradorCampo.set(c.descripcionInicial ?? '');
        break;
      case 'descripcionActual':
        this.borradorCampo.set(c.descripcionActual ?? '');
        break;
      case 'estadoSeguimiento':
        this.borradorEstado.set(c.estadoSeguimiento);
        this.borradorMotivoReapertura.set('');
        this.borradorAplicarHitos.set(false);
        break;
      case 'fuente':
        this.borradorFuenteTipo.set(c.fuenteTipo ?? '');
        this.borradorFuenteTexto.set(c.fuenteActualizacion ?? '');
        this.borradorDocumentoFuenteId.set(c.documentoFuenteId ?? '');
        break;
      case 'clima':
        this.borradorClima.set(c.climaSocial);
        this.borradorClimaNota.set(c.climaSocialNota ?? '');
        break;
      case 'mesa':
        this.borradorCampo.set(c.mesaId ?? c.mesaOrigenId ?? '');
        break;
    }
  }

  cancelarCampo(): void {
    this.campoEditando.set(null);
    this.errorCampo.set(null);
  }

  async guardarCampo(campo: string): Promise<void> {
    if (this.guardandoCampo()) return;
    const c = this.detalle()?.compromiso;
    const id = c?.id ?? this.seleccionado()?.id;
    if (!c || !id) return;
    this.errorCampo.set(null);
    this.guardandoCampo.set(true);
    try {
      switch (campo) {
        case 'priorizado': {
          if (!this.puedePriorizar()) return;
          const valor = this.borradorCampo() === 'true';
          if (valor === c.priorizado) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizarCanonico(id, {
            version: c.version,
            priorizado: valor,
          });
          break;
        }
        case 'unidad': {
          if (!this.puedeModificar()) return;
          const valor = this.borradorCampo().trim();
          if (!valor) {
            this.errorCampo.set('La unidad responsable es obligatoria.');
            return;
          }
          if (valor === (c.unidad ?? '')) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizarCanonico(id, {
            version: c.version,
            unidad: valor,
          });
          break;
        }
        case 'tipo': {
          if (!this.puedeModificar()) return;
          const valor = this.borradorCampo();
          if (!(TIPOS_COMPROMISO as readonly string[]).includes(valor)) {
            this.errorCampo.set('El tipo de compromiso no es válido.');
            return;
          }
          if (valor === c.tipo) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizarCanonico(id, {
            version: c.version,
            tipo: valor,
          });
          break;
        }
        case 'mesa': {
          if (!this.puedeModificar()) return;
          const valor = this.borradorCampo() || null;
          const actual = c.mesaId ?? c.mesaOrigenId ?? null;
          if (valor === actual) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizarCanonico(id, {
            version: c.version,
            mesaId: valor,
          });
          break;
        }
        case 'cadencia': {
          if (!this.puedeEscribir()) return;
          const numero = Number(this.borradorCampo());
          const esAccion = c.clase === 'accion_sensible';
          const max = esAccion ? 21 : 10;
          if (!Number.isInteger(numero) || numero < 1 || numero > max) {
            this.errorCampo.set(
              esAccion
                ? 'La cadencia debe ser un número entero entre 1 y 21 días.'
                : 'La cadencia debe ser un número entero entre 1 y 10 meses.',
            );
            return;
          }
          if (numero === this.cadenciaValor(c)) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizar(
            id,
            this.cuerpoActualizacion({
              cadenciaMeses: esAccion ? null : numero,
              cadenciaDias: esAccion ? numero : null,
            }),
          );
          break;
        }
        case 'descripcionInicial':
        case 'descripcionActual': {
          if (!this.puedeEscribir()) return;
          const valor = this.borradorCampo().trim();
          const actual =
            campo === 'descripcionInicial'
              ? (c.descripcionInicial ?? '')
              : (c.descripcionActual ?? '');
          if (valor === actual) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizar(
            id,
            this.cuerpoActualizacion({ [campo]: valor || null }),
          );
          break;
        }
        case 'estadoSeguimiento': {
          if (!this.puedeEscribir()) return;
          const nuevo = this.borradorEstado();
          if (nuevo === c.estadoSeguimiento) {
            this.cancelarCampo();
            return;
          }
          if (this.requiereConfirmarHitos()) {
            this.errorCampo.set(
              'El compromiso tiene hitos: marque «Aplicar estado a hitos» para cambiar el estado.',
            );
            return;
          }
          if (this.esReapertura() && !this.borradorMotivoReapertura().trim()) {
            this.errorCampo.set('Indique el motivo de reapertura del estado terminal.');
            return;
          }
          await this.servicio.actualizar(
            id,
            this.cuerpoActualizacion({
              estadoSeguimiento: nuevo,
              aplicarHitos: this.borradorAplicarHitos(),
              motivoReapertura: this.borradorMotivoReapertura().trim() || null,
            }),
          );
          break;
        }
        case 'fuente': {
          if (!this.puedeEscribir()) return;
          const tipo = this.borradorFuenteTipo() || null;
          const texto = this.borradorFuenteTexto().trim() || null;
          const doc = this.borradorDocumentoFuenteId().trim() || null;
          if (
            tipo === (c.fuenteTipo ?? null) &&
            texto === (c.fuenteActualizacion ?? null) &&
            doc === (c.documentoFuenteId ?? null)
          ) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizar(
            id,
            this.cuerpoActualizacion({
              fuenteTipo: tipo,
              fuenteActualizacion: texto,
              documentoFuenteId: doc,
            }),
          );
          break;
        }
        case 'clima': {
          if (!this.puedeEscribir()) return;
          const clima = this.borradorClima();
          const nota = this.borradorClimaNota().trim() || null;
          if (clima === c.climaSocial && nota === (c.climaSocialNota ?? null)) {
            this.cancelarCampo();
            return;
          }
          await this.servicio.actualizar(
            id,
            this.cuerpoActualizacion({ climaSocial: clima, climaSocialNota: nota }),
          );
          break;
        }
        default:
          return;
      }
      this.campoEditando.set(null);
      this.recargarDetalle();
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo guardar el campo.');
      if (api.estado === 409 && api.codigo === 'VERSION_CONFLICTO') {
        this.errorCampo.set(
          'VERSION_CONFLICTO: el compromiso cambió de versión. Se recargó el detalle.',
        );
        this.recargarDetalle();
      } else if (api.estado === 422) {
        this.errorCampo.set(api.message);
        this.recargarDetalle();
      } else {
        this.errorCampo.set(api.message);
      }
    } finally {
      this.guardandoCampo.set(false);
    }
  }

  private cuerpoActualizacion(cambios: Partial<CuerpoActualizacion>): CuerpoActualizacion {
    const c = this.detalle()?.compromiso;
    if (!c) return { ...cambios };
    const esAccion = c.clase === 'accion_sensible';
    return {
      version: c.version,
      idempotencyKey: nuevoIdempotencyKey(),
      estadoSeguimiento: c.estadoSeguimiento,
      titulo: c.titulo ?? null,
      descripcionInicial: c.descripcionInicial ?? null,
      descripcionActual: c.descripcionActual ?? null,
      fuenteTipo: c.fuenteTipo ?? null,
      fuenteActualizacion: c.fuenteActualizacion ?? null,
      documentoFuenteId: c.documentoFuenteId ?? null,
      cadenciaMeses: esAccion ? null : (c.cadenciaMeses ?? null),
      cadenciaDias: esAccion ? (c.cadenciaDias ?? null) : null,
      madurezProbatoria: c.madurezProbatoria ?? null,
      climaSocial: c.climaSocial ?? null,
      climaSocialNota: c.climaSocialNota ?? null,
      nota: null,
      aplicarHitos: false,
      motivoReapertura: null,
      ...cambios,
    };
  }

  crearClimaSocial(): void {
    this.cerrar();
    void this.router.navigate(['/clima-social'], { queryParams: { crear: 1 } });
  }

  abrir(item: Compromiso): void {
    this.seleccionado.set(item);
    this.enlace.set(null);
    this.errorEnlace.set(null);
    this.errorPropuesta.set(null);
    this.rechazandoId.set(null);
    this.motivoRechazo.set('');
    this.campoEditando.set(null);
    this.errorCampo.set(null);
    this.editandoTitulo.set(false);
    this.tituloError.set(null);
  }

  cerrar(): void {
    this.seleccionado.set(null);
    this.rechazandoId.set(null);
    this.motivoRechazo.set('');
    this.campoEditando.set(null);
    this.errorCampo.set(null);
    this.editandoTitulo.set(false);
    this.tituloError.set(null);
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

  iniciarRechazo(propuesta: Propuesta): void {
    this.rechazandoId.set(propuesta.id);
    this.motivoRechazo.set('');
    this.errorPropuesta.set(null);
  }

  cancelarRechazo(): void {
    this.rechazandoId.set(null);
    this.motivoRechazo.set('');
  }

  async confirmarRechazo(propuesta: Propuesta): Promise<void> {
    const item = this.seleccionado();
    if (!item || this.guardandoPropuesta()) return;
    const motivo = this.motivoRechazo().trim();
    if (!motivo) {
      this.errorPropuesta.set('Indique el motivo del rechazo.');
      return;
    }
    this.guardandoPropuesta.set(true);
    this.errorPropuesta.set(null);
    try {
      await this.servicio.rechazarPropuesta(item.id, propuesta.id, { motivo });
      this.rechazandoId.set(null);
      this.motivoRechazo.set('');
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
