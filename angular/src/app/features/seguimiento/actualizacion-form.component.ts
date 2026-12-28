import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
} from '../../core/feature-flags/feature-flags.service';
import { formatearFecha } from '../../shared/formato-fecha';
import { AlertaActualizacionComponent } from './alerta-actualizacion.component';
import { CausaRaizComponent, type CausaRaizValor } from './causa-raiz.component';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { DiffPreviewPublicoComponent } from './diff-preview-publico.component';
import { DiffViewComponent } from './diff-view.component';
import { ExpectativaConfianzaComponent } from './expectativa-confianza.component';
import { HitosPanelComponent } from './hitos-panel.component';
import { IaChatComponent } from './ia-chat.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import {
  RequerimientoOaipcsComponent,
  type RequerimientoOaipcsValor,
} from './requerimiento-oaipcs.component';
import { RespaldoDirectivoComponent } from './respaldo-directivo.component';
import {
  ResultadoIntangibleComponent,
  type ResultadoIntangibleValor,
} from './resultado-intangible.component';
import { VinculosPanelComponent } from './vinculos-panel.component';
import {
  CAMPOS_PROPUESTA_MULTISECTORIAL,
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  EXPECTATIVAS_CONFIANZA,
  FUENTES_TIPO,
  PERCEPCIONES_ACTORES,
  RESPALDOS_DIRECTIVOS,
  RIESGOS_NIVEL,
  claseDe,
  climaSocialDe,
  esEstadoTerminal,
  estadoSeguimientoDe,
  etiquetaClima,
  etiquetaMadurez,
  expectativaConfianzaDe,
  fuenteTipoDe,
  madurezProbatoriaDe,
  percepcionActoresDe,
  politicaFuenteDe,
  requiereFuente,
  respaldoDirectivoDe,
  riesgoRecurrenciaDe,
  type ClaseCompromiso,
  type ClimaSocial,
  type CompromisoActualizable,
  type DiffCampo,
  type DiffResumen,
  type EstadoSeguimiento,
  type ExpectativaConfianza,
  type FuenteTipo,
  type HitoSeguimiento,
  type MadurezProbatoria,
  type PercepcionActores,
  type PoliticaFuente,
  type RespaldoDirectivo,
  type RespuestaActualizacion,
  type RespuestaPropuestaPublica,
  type RiesgoRecurrencia,
} from './seguimiento.mapeo';
import { SeguimientoService, type CuerpoPropuestaPublica } from './seguimiento.service';

type FormularioActualizacion = {
  titulo: string;
  descripcionInicial: string;
  descripcionActual: string;
  estadoSeguimiento: EstadoSeguimiento;
  fuenteTipo: FuenteTipo | '';
  fuenteActualizacion: string;
  documentoFuenteId: string;
  cadenciaMeses: number;
  cadenciaDias: number;
  madurezProbatoria: MadurezProbatoria | null;
  climaSocial: ClimaSocial | null;
  climaSocialNota: string;
  nota: string;
  motivoReapertura: string;
  aplicarHitos: boolean;
  /* Extensiones internas (migración 115) */
  respaldoDirectivo: RespaldoDirectivo;
  requerimientoOficio: string;
  requerimientoFecha: string;
  requerimientoDestinatario: string;
  causaRaiz: string;
  medidaPreventiva: string;
  riesgoRecurrencia: RiesgoRecurrencia | null;
  proximaRevisionRecurrencia: string;
  resultadosIntangibles: string;
  evidenciaRecepcionSocial: string;
  expectativaConfianza: ExpectativaConfianza | null;
  percepcionActores: PercepcionActores | null;
  percepcionActoresNota: string;
  legitimidadTerritorial: string;
};

function nuevoIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formularioVacio(clase: ClaseCompromiso): FormularioActualizacion {
  return {
    titulo: '',
    descripcionInicial: '',
    descripcionActual: '',
    estadoSeguimiento: 'sin_informacion',
    fuenteTipo: '',
    fuenteActualizacion: '',
    documentoFuenteId: '',
    cadenciaMeses: 1,
    cadenciaDias: 21,
    madurezProbatoria: clase === 'accion_sensible' ? 'verbal' : null,
    climaSocial: null,
    climaSocialNota: '',
    nota: '',
    motivoReapertura: '',
    aplicarHitos: false,
    respaldoDirectivo: 'ninguno',
    requerimientoOficio: '',
    requerimientoFecha: '',
    requerimientoDestinatario: '',
    causaRaiz: '',
    medidaPreventiva: '',
    riesgoRecurrencia: null,
    proximaRevisionRecurrencia: '',
    resultadosIntangibles: '',
    evidenciaRecepcionSocial: '',
    expectativaConfianza: null,
    percepcionActores: null,
    percepcionActoresNota: '',
    legitimidadTerritorial: '',
  };
}

function formularioDe(compromiso: CompromisoActualizable, clase: ClaseCompromiso): FormularioActualizacion {
  return {
    titulo: compromiso.titulo ?? '',
    descripcionInicial: compromiso.descripcionInicial ?? '',
    descripcionActual: compromiso.descripcionActual ?? compromiso.accion ?? '',
    estadoSeguimiento: estadoSeguimientoDe(compromiso.estadoSeguimiento),
    fuenteTipo: fuenteTipoDe(compromiso.fuenteTipo) ?? '',
    fuenteActualizacion: compromiso.fuenteActualizacion ?? '',
    documentoFuenteId: compromiso.documentoFuenteId ?? '',
    cadenciaMeses: compromiso.cadenciaMeses ?? 1,
    cadenciaDias: compromiso.cadenciaDias ?? 21,
    madurezProbatoria:
      madurezProbatoriaDe(compromiso.madurezProbatoria) ??
      (clase === 'accion_sensible' ? 'verbal' : null),
    climaSocial: climaSocialDe(compromiso.climaSocial),
    climaSocialNota: compromiso.climaSocialNota ?? '',
    nota: '',
    motivoReapertura: '',
    aplicarHitos: false,
    respaldoDirectivo: respaldoDirectivoDe(compromiso.respaldoDirectivo),
    requerimientoOficio: compromiso.requerimientoOficio ?? '',
    requerimientoFecha: compromiso.requerimientoFecha ?? '',
    requerimientoDestinatario: compromiso.requerimientoDestinatario ?? '',
    causaRaiz: compromiso.causaRaiz ?? '',
    medidaPreventiva: compromiso.medidaPreventiva ?? '',
    riesgoRecurrencia: riesgoRecurrenciaDe(compromiso.riesgoRecurrencia),
    proximaRevisionRecurrencia: compromiso.proximaRevisionRecurrencia ?? '',
    resultadosIntangibles: compromiso.resultadosIntangibles ?? '',
    evidenciaRecepcionSocial: compromiso.evidenciaRecepcionSocial ?? '',
    expectativaConfianza: expectativaConfianzaDe(compromiso.expectativaConfianza),
    percepcionActores: percepcionActoresDe(compromiso.percepcionActores),
    percepcionActoresNota: compromiso.percepcionActoresNota ?? '',
    legitimidadTerritorial: compromiso.legitimidadTerritorial ?? '',
  };
}

/**
 * Formulario reutilizable de actualización con corte idempotente.
 *
 * Se usa en las tres vistas internas y en el formulario público multisectorial
 * (`modo='publico'`). La IA nunca sobrescribe el canónico: propone en diff y el
 * humano aprueba. La fuente se exige según la clase y la madurez probatoria.
 */
@Component({
  selector: 'app-actualizacion-form',
  imports: [
    AlertaActualizacionComponent,
    CausaRaizComponent,
    ClimaSocialSelectorComponent,
    DiffPreviewPublicoComponent,
    DiffViewComponent,
    ExpectativaConfianzaComponent,
    HitosPanelComponent,
    IaChatComponent,
    MadurezProbatoriaComponent,
    RequerimientoOaipcsComponent,
    RespaldoDirectivoComponent,
    ResultadoIntangibleComponent,
    VinculosPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="detail-section form-alta act-form" aria-label="Actualización del compromiso">
      <h3>Actualización</h3>

      @if (compromiso(); as actual) {
        <div class="act-alerta">
          <app-alerta-actualizacion
            [clase]="claseNormalizada()"
            [cadenciaMeses]="actual.cadenciaMeses ?? null"
            [cadenciaDias]="actual.cadenciaDias ?? null"
            [diasSinActualizacion]="actual.diasSinActualizacion ?? null"
            [alerta]="actual.alertaActualizacion ?? false"
            [fechaUltimaActualizacion]="actual.fechaUltimaActualizacion ?? null"
          />
        </div>
      }

      @if (modo() === 'publico') {
        <div class="act-publico-aviso">
          <strong>Modo público:</strong> lo que envíe se registra como propuesta. OAIPCS la revisará
          y consolidará; no se sobrescribe el compromiso.
        </div>
      }

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint act-aviso" role="status">{{ mensaje }}</p>
      }
      @if (conflictoVersion()) {
        <div class="act-conflicto" role="alert">
          <p>La versión cambió mientras editaba. Recargue el detalle actual antes de guardar.</p>
          <button type="button" class="button-secondary" (click)="recargar.emit()">
            Recargar detalle
          </button>
        </div>
      }

      @if (mostrarInformacionPrevia() && compromiso(); as actual) {
        <details class="panel-plegable act-info-previa">
          <summary>Información previa (referencia)</summary>
          <div class="panel-linea">
            <span class="form-label">Descripción inicial</span>
            <span>{{ actual.descripcionInicial || '—' }}</span>
          </div>
          <div class="panel-linea">
            <span class="form-label">Descripción actual</span>
            <span>{{ actual.descripcionActual || '—' }}</span>
          </div>
          <div class="detail-data-row">
            <div>
              <span>Fuente</span>
              <strong>{{ actual.fuenteActualizacion || '—' }}</strong>
            </div>
            <div>
              <span>Clima social</span>
              <strong>{{ etiquetaClima(actual.climaSocial) }}</strong>
            </div>
            <div>
              <span>Madurez probatoria</span>
              <strong>{{ etiquetaMadurez(actual.madurezProbatoria) }}</strong>
            </div>
            <div>
              <span>Última actualización</span>
              <strong>{{ fecha(actual.fechaUltimaActualizacion) }}</strong>
            </div>
          </div>
        </details>
      }

      <div class="panel-bloque">
        <h4>Datos básicos</h4>
        <div class="form-grid">
          @if (permite('titulo')) {
            <div class="form-field form-campo form-campo-ancho">
              <label class="form-label" for="act-titulo">Título</label>
              <input
                id="act-titulo"
                class="form-input"
                type="text"
                [value]="form().titulo"
                [disabled]="soloLectura()"
                (input)="actualizar('titulo', $event)"
              />
            </div>
          }

          @if (permite('descripcionInicial')) {
            <div class="form-field form-campo form-campo-ancho">
              <label class="form-label" for="act-desc-inicial">Descripción inicial</label>
              <textarea
                id="act-desc-inicial"
                class="form-textarea"
                rows="2"
                [value]="form().descripcionInicial"
                [disabled]="soloLectura()"
                (input)="actualizar('descripcionInicial', $event)"
              ></textarea>
              <small class="act-ayuda">
                Editable por el humano; la IA nunca la sobrescribe.
              </small>
            </div>
          }

          @if (compromiso()?.accion; as acuerdoLiteral) {
            <details class="panel-plegable form-campo-ancho">
              <summary>Acuerdo literal original (solo lectura)</summary>
              <p>{{ acuerdoLiteral }}</p>
            </details>
          }

          @if (permite('descripcionActual')) {
            <div class="form-field form-campo form-campo-ancho">
              <label class="form-label" for="act-desc-actual">Descripción actual</label>
              <textarea
                id="act-desc-actual"
                class="form-textarea"
                rows="4"
                [value]="form().descripcionActual"
                [disabled]="soloLectura()"
                (input)="actualizar('descripcionActual', $event)"
              ></textarea>
            </div>
          }

          @if (permite('estadoSeguimiento')) {
            <div class="form-field form-campo">
              <label class="form-label" for="act-estado">Estado de seguimiento</label>
              <select
                id="act-estado"
                class="form-select"
                [value]="form().estadoSeguimiento"
                [disabled]="soloLectura()"
                (change)="actualizarEstado($event)"
              >
                @for (opcion of estados; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === form().estadoSeguimiento">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
              @if (esTerminal(form().estadoSeguimiento)) {
                <small class="act-ayuda">
                  Estado terminal: reabrirlo exige motivo y rol Dirección OAIPCS / Administrador.
                </small>
              }
              @if (esReapertura()) {
                <div class="form-field form-campo">
                  <label class="form-label" for="act-motivo-reapertura">Motivo de reapertura</label>
                  <input
                    id="act-motivo-reapertura"
                    class="form-input"
                    type="text"
                    [value]="form().motivoReapertura"
                    [disabled]="soloLectura()"
                    (input)="actualizar('motivoReapertura', $event)"
                  />
                </div>
              }
              @if (hayHitos()) {
                <div class="form-field form-campo act-hitos-check">
                  <label class="act-check">
                    <input
                      type="checkbox"
                      [checked]="form().aplicarHitos"
                      [disabled]="soloLectura()"
                      (change)="actualizarAplicarHitos($event)"
                    />
                    Aplicar estado a hitos
                  </label>
                  <small class="act-ayuda">
                    El compromiso tiene hitos: marque esta casilla para cambiar el estado del
                    compromiso y propagarlo a los hitos.
                  </small>
                </div>
              }
              @if (requiereConfirmarHitos()) {
                <p class="form-error" role="alert">
                  El compromiso tiene hitos: marque «Aplicar estado a hitos» para cambiar el estado.
                </p>
              }
            </div>
          }

          @if (campoCadencia(); as campo) {
            <div class="form-field form-campo">
              @if (campo === 'cadenciaDias') {
                <label class="form-label" for="act-cadencia-dias">Cadencia (días, 1–21)</label>
                <input
                  id="act-cadencia-dias"
                  class="form-input"
                  type="number"
                  min="1"
                  max="21"
                  [value]="form().cadenciaDias"
                  [disabled]="soloLectura()"
                  (input)="actualizarNumero('cadenciaDias', $event)"
                />
              } @else {
                <label class="form-label" for="act-cadencia-meses">Cadencia (meses, 1–10)</label>
                <input
                  id="act-cadencia-meses"
                  class="form-input"
                  type="number"
                  min="1"
                  max="10"
                  [value]="form().cadenciaMeses"
                  [disabled]="soloLectura()"
                  (input)="actualizarNumero('cadenciaMeses', $event)"
                />
              }
            </div>
          }

          @if (mostrarClimaEfectivo()) {
            <app-clima-social-selector
              class="form-campo-ancho"
              [valor]="form().climaSocial"
              [nota]="form().climaSocialNota"
              [soloLectura]="soloLectura()"
              [mostrarValor]="permite('climaSocial')"
              [mostrarNota]="permite('climaSocialNota')"
              [id]="'act-clima'"
              (valorCambio)="form.update((actual) => ({ ...actual, climaSocial: $event }))"
              (notaCambio)="form.update((actual) => ({ ...actual, climaSocialNota: $event }))"
            />
          }

          @if (mostrarMadurezEfectivo()) {
            <app-madurez-probatoria
              class="form-campo-ancho"
              [valor]="form().madurezProbatoria"
              [soloLectura]="soloLectura()"
              [id]="'act-madurez'"
              (valorCambio)="form.update((actual) => ({ ...actual, madurezProbatoria: $event }))"
            />
          }

          @if (modo() === 'interno') {
            <div class="form-field form-campo form-campo-ancho">
              <label class="form-label" for="act-nota">Nota del corte (opcional)</label>
              <input
                id="act-nota"
                class="form-input"
                type="text"
                [value]="form().nota"
                [disabled]="soloLectura()"
                (input)="actualizar('nota', $event)"
              />
            </div>
          }
        </div>
      </div>

      <div class="panel-bloque">
        <h4>Fuente</h4>
        <p class="act-politica" [class.act-politica-suave]="!politicaEfectiva().requiereFuente">
          {{ politicaEfectiva().mensaje }}
        </p>
        <div class="form-grid">
          @if (permite('fuenteTipo')) {
            <div class="form-field form-campo">
              <label class="form-label" for="act-fuente-tipo">Tipo de fuente</label>
              <select
                id="act-fuente-tipo"
                class="form-select"
                [value]="form().fuenteTipo"
                [disabled]="soloLectura()"
                (change)="actualizarFuenteTipo($event)"
              >
                <option value="" [selected]="!form().fuenteTipo">Sin tipo</option>
                @for (opcion of fuentesTipo; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === form().fuenteTipo">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
          }
          @if (permite('fuenteActualizacion')) {
            <div class="form-field form-campo">
              <label class="form-label" for="act-fuente">Fuente (texto o URL)</label>
              <input
                id="act-fuente"
                class="form-input"
                type="text"
                placeholder="Relatoría 20-12-2026, Oficio 123-2026…"
                [value]="form().fuenteActualizacion"
                [disabled]="soloLectura()"
                (input)="actualizar('fuenteActualizacion', $event)"
              />
            </div>
          }
          @if (permite('documentoFuenteId')) {
            <div class="form-field form-campo form-campo-ancho">
              <label class="form-label" for="act-doc-fuente">Documento fuente (UUID)</label>
              <input
                id="act-doc-fuente"
                class="form-input"
                type="text"
                [value]="form().documentoFuenteId"
                [disabled]="soloLectura()"
                (input)="actualizar('documentoFuenteId', $event)"
              />
            </div>
          }
        </div>
        @if (fuenteFaltante() && modo() === 'interno') {
          <p class="form-error" role="alert">
            FUENTE_REQUERIDA: el estado seleccionado exige fuente verificable.
          </p>
        } @else if (fuenteFaltante() && modo() === 'publico') {
          <p class="act-ayuda">
            Sin fuente: la propuesta se registrará y OAIPCS la marcará para revisión.
          </p>
        }
      </div>

      @if (mostrarExtensiones()) {
        <details class="panel-plegable panel-bloque">
          <summary>Extensiones internas OAIPCS</summary>
          <p class="act-ayuda">
            Capa interna de seguimiento: respaldo directivo, requerimiento, causa raíz, resultados
            intangibles y percepción. No forma parte del núcleo interoperable.
          </p>
          <div class="form-grid">
            <app-respaldo-directivo
              class="form-campo-ancho"
              [valor]="form().respaldoDirectivo"
              [soloLectura]="soloLectura()"
              [id]="'act-respaldo'"
              (valorCambio)="form.update((actual) => ({ ...actual, respaldoDirectivo: $event }))"
            />

            <app-requerimiento-oaipcs
              class="form-campo-ancho"
              [oficio]="form().requerimientoOficio"
              [fecha]="form().requerimientoFecha"
              [destinatario]="form().requerimientoDestinatario"
              [soloLectura]="soloLectura()"
              [id]="'act-requerimiento'"
              (cambio)="actualizarRequerimiento($event)"
            />

            <app-causa-raiz
              class="form-campo-ancho"
              [causaRaiz]="form().causaRaiz"
              [medidaPreventiva]="form().medidaPreventiva"
              [riesgoRecurrencia]="form().riesgoRecurrencia"
              [proximaRevisionRecurrencia]="form().proximaRevisionRecurrencia"
              [soloLectura]="soloLectura()"
              [id]="'act-causa'"
              (cambio)="actualizarCausaRaiz($event)"
            />

            <app-resultado-intangible
              class="form-campo-ancho"
              [resultadosIntangibles]="form().resultadosIntangibles"
              [evidenciaRecepcionSocial]="form().evidenciaRecepcionSocial"
              [soloLectura]="soloLectura()"
              [id]="'act-intangible'"
              (cambio)="actualizarIntangible($event)"
            />

            @if (extPercepcion()) {
              <app-expectativa-confianza
                class="form-campo-ancho"
                [valor]="form().expectativaConfianza"
                [soloLectura]="soloLectura()"
                [id]="'act-expectativa'"
                (valorCambio)="form.update((actual) => ({ ...actual, expectativaConfianza: $event }))"
              />

              <div class="form-field form-campo">
                <label class="form-label" for="act-percepcion-actores">Percepción de actores</label>
                <select
                  id="act-percepcion-actores"
                  class="form-select"
                  [value]="form().percepcionActores ?? ''"
                  [disabled]="soloLectura()"
                  (change)="actualizarPercepcionActores($event)"
                >
                  <option value="" [selected]="!form().percepcionActores">Sin registrar</option>
                  @for (opcion of percepciones; track opcion.valor) {
                    <option
                      [value]="opcion.valor"
                      [selected]="opcion.valor === form().percepcionActores"
                    >
                      {{ opcion.etiqueta }}
                    </option>
                  }
                </select>
              </div>

              <div class="form-field form-campo">
                <label class="form-label" for="act-legitimidad-territorial">Legitimidad territorial</label>
                <input
                  id="act-legitimidad-territorial"
                  class="form-input"
                  type="text"
                  placeholder="Nota de legitimidad territorial"
                  [value]="form().legitimidadTerritorial"
                  [disabled]="soloLectura()"
                  (input)="actualizar('legitimidadTerritorial', $event)"
                />
              </div>

              <div class="form-field form-campo form-campo-ancho">
                <label class="form-label" for="act-percepcion-nota">Nota de percepción de actores</label>
                <input
                  id="act-percepcion-nota"
                  class="form-input"
                  type="text"
                  [value]="form().percepcionActoresNota"
                  [disabled]="soloLectura()"
                  (input)="actualizar('percepcionActoresNota', $event)"
                />
              </div>
            }
          </div>
        </details>
      }

      @if (diff().campos.length > 0) {
        <div class="panel-bloque">
          @if (modo() === 'publico') {
            <app-diff-preview-publico
              [diff]="diff()"
              [titulo]="'Vista previa de la propuesta'"
            />
          } @else {
            <h4>Cambios propuestos</h4>
            <app-diff-view [diff]="diff()" />
          }
        </div>
      }

      @if (modo() === 'interno' && mostrarHitosEfectivo() && compromisoId()) {
        <div class="panel-bloque">
          <app-hitos-panel
            [compromisoId]="compromisoId()"
            [clase]="claseNormalizada()"
            [editable]="!soloLectura()"
            [mostrarMadurez]="mostrarMadurezEfectivo()"
            (cambio)="recargar.emit()"
            (iaHito)="alProponerIaHito($event)"
          />
        </div>
      }

      @if (modo() === 'interno' && mostrarVinculosEfectivo() && compromisoId()) {
        <div class="panel-bloque">
          <app-vinculos-panel
            [compromisoId]="compromisoId()"
            [editable]="!soloLectura()"
            (cambio)="recargar.emit()"
          />
        </div>
      }

      @if (modo() === 'interno' && mostrarIaEfectivo() && compromisoId()) {
        <div class="panel-bloque">
          <app-ia-chat
            [compromisoId]="compromisoId()"
            [clase]="claseNormalizada()"
            [politicaFuente]="politicaEfectiva()"
            [soloLectura]="soloLectura()"
            [puedeGenerar]="puedeGenerarIa()"
            [puedeAplicar]="puedeAplicarIa()"
            [version]="version()"
            [hitoId]="hitoIaId()"
            (aplicado)="alAplicarIa($event)"
          />
        </div>
      }

      @if (!soloLectura()) {
        <footer class="drawer-foot act-foot">
          <div class="act-foot-ayudas">
            @if (fuenteFaltante()) {
              <span class="act-ayuda">Agregue una fuente para habilitar el guardado.</span>
            }
            @if (modo() === 'interno') {
              <span class="act-ayuda">
                Guardado idempotente: el mismo contenido no cambia la fecha ni crea un corte.
              </span>
            }
          </div>
          <button
            type="button"
            class="button-primary"
            [disabled]="!puedeGuardar()"
            (click)="guardar()"
          >
            {{ guardando() ? 'Guardando…' : modo() === 'publico' ? 'Enviar propuesta' : 'Guardar actualización' }}
          </button>
        </footer>
      } @else {
        <p class="form-hint">Solo lectura: su rol no puede actualizar este compromiso.</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .act-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    :host-context(.drawer-body) .act-form {
      padding: 14px 0;
      border-top: 1px solid #eef2f6;
    }
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .detail-section.form-alta .form-field {
      gap: 6px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
    }
    .detail-section.form-alta .form-field > .form-label {
      text-align: left;
    }
    .detail-section.form-alta .form-grid {
      gap: 18px 16px;
    }
    :host-context(.drawer-body) .detail-section.form-alta .form-grid .form-input,
    :host-context(.drawer-body) .detail-section.form-alta .form-grid .form-select,
    :host-context(.drawer-body) .detail-section.form-alta .form-grid .form-textarea {
      padding-left: 0;
      padding-right: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--ink);
    }
    .form-campo-ancho {
      grid-column: 1 / -1;
    }
    .panel-linea {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 12px;
      font-size: 12.5px;
      color: #52677a;
    }
    .act-info-previa {
      margin-bottom: 2px;
    }
    .act-alerta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .act-publico-aviso {
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--blue-pale, #e8f0fb);
      color: #23384d;
      font-size: 12px;
      line-height: 1.45;
    }
    .act-politica {
      margin: 0;
      padding: 6px 8px;
      border-radius: 6px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .act-politica-suave {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .panel-plegable {
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .panel-plegable summary {
      cursor: pointer;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      font-weight: 700;
    }
    .panel-plegable p {
      margin: 6px 0 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.5;
      white-space: pre-wrap;
    }
    .act-ayuda {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
    .act-check {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 600;
    }
    .act-aviso {
      padding: 6px 8px;
      border-radius: 6px;
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .act-conflicto {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 12px;
    }
    .act-conflicto p {
      margin: 0;
    }
    .act-foot {
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
    }
    .act-foot-ayudas {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-right: auto;
    }
    @media (max-width: 640px) {
      .act-form .form-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ActualizacionFormComponent {
  private readonly servicio = inject(SeguimientoService);
  private readonly flags = inject(FeatureFlagsService);

  readonly clase = input.required<ClaseCompromiso | string>();
  readonly compromisoId = input.required<string>();
  readonly modo = input<'interno' | 'publico'>('interno');
  /** Variante mínima para compromisos: oculta las extensiones internas. */
  readonly compacto = input(false);
  readonly camposPermitidos = input<readonly string[] | null>(null);
  readonly mostrarIa = input<boolean | null>(null);
  readonly mostrarHitos = input<boolean | null>(null);
  readonly tieneHitos = input<boolean | null>(null);
  readonly mostrarVinculos = input<boolean | null>(null);
  readonly mostrarClima = input(true);
  readonly mostrarMadurez = input<boolean | null>(null);
  readonly mostrarCadencia = input(true);
  /** Plegable de referencia con la información previa (multisectorial). */
  readonly mostrarInformacionPrevia = input(false);
  readonly soloLectura = input(false);
  readonly compromiso = input<CompromisoActualizable | null>(null);
  readonly reportadoPor = input<string>('');
  readonly reportadoPorCargo = input<string>('');
  readonly politicaFuente = input<PoliticaFuente | null>(null);
  readonly token = input<string | null>(null);
  readonly areaId = input<number | null>(null);
  readonly corteId = input<string | null>(null);
  readonly puedeGenerarIa = input(true);
  readonly puedeAplicarIa = input(true);

  readonly onGuardado = output<RespuestaActualizacion>();
  readonly propuestaEnviada = output<RespuestaPropuestaPublica>();
  readonly recargar = output<void>();

  readonly estados = ESTADOS_SEGUIMIENTO;
  readonly fuentesTipo = FUENTES_TIPO;
  readonly etiquetaClima = etiquetaClima;
  readonly etiquetaMadurez = etiquetaMadurez;
  readonly fecha = formatearFecha;
  readonly climas = CLIMAS_SOCIALES;
  readonly respaldos = RESPALDOS_DIRECTIVOS;
  readonly riesgos = RIESGOS_NIVEL;
  readonly expectativas = EXPECTATIVAS_CONFIANZA;
  readonly percepciones = PERCEPCIONES_ACTORES;

  readonly form = signal<FormularioActualizacion>(formularioVacio('compromiso'));
  readonly version = signal(1);
  readonly idempotencyKey = signal(nuevoIdempotencyKey());
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly conflictoVersion = signal(false);
  readonly inicial = signal<FormularioActualizacion>(formularioVacio('compromiso'));
  readonly hitoIaId = signal<string | null>(null);

  readonly claseNormalizada = computed(() => claseDe(this.clase()));
  readonly mostrarExtensiones = computed(
    () =>
      this.modo() === 'interno' &&
      !this.compacto() &&
      this.flags.activo(FEATURE_FLAGS_COMPROMISOS.flujoInterno),
  );
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  readonly mostrarIaEfectivo = computed(() => {
    const explicito = this.mostrarIa();
    if (explicito !== null) return explicito;
    return this.modo() === 'interno';
  });
  readonly mostrarHitosEfectivo = computed(() => {
    const explicito = this.mostrarHitos();
    if (explicito !== null) return explicito;
    return this.claseNormalizada() === 'accion_sensible';
  });
  readonly mostrarVinculosEfectivo = computed(() => {
    const explicito = this.mostrarVinculos();
    if (explicito !== null) return explicito;
    return (
      this.modo() === 'interno' &&
      (this.claseNormalizada() === 'compromiso' ||
        this.claseNormalizada() === 'accion_sensible')
    );
  });
  readonly mostrarMadurezEfectivo = computed(() => {
    const explicito = this.mostrarMadurez();
    const base = explicito !== null ? explicito : this.claseNormalizada() === 'accion_sensible';
    if (!base) return false;
    return this.modo() === 'publico' ? this.permite('madurezProbatoria') : true;
  });
  readonly mostrarClimaEfectivo = computed(() => {
    if (!this.mostrarClima()) return false;
    if (this.modo() !== 'publico') return true;
    return this.permite('climaSocial') || this.permite('climaSocialNota');
  });
  readonly campoCadencia = computed<'cadenciaDias' | 'cadenciaMeses' | null>(() => {
    if (!this.mostrarCadencia()) return null;
    const dias = this.permite('cadenciaDias');
    const meses = this.permite('cadenciaMeses');
    if (this.claseNormalizada() === 'accion_sensible') {
      if (dias) return 'cadenciaDias';
      if (meses) return 'cadenciaMeses';
      return null;
    }
    if (meses) return 'cadenciaMeses';
    if (dias) return 'cadenciaDias';
    return null;
  });
  readonly hayHitos = computed(() => {
    if (this.modo() === 'publico') return false;
    const explicito = this.tieneHitos();
    if (explicito !== null) return explicito;
    return this.mostrarHitosEfectivo();
  });
  readonly requiereConfirmarHitos = computed(
    () =>
      this.hayHitos() &&
      this.form().estadoSeguimiento !== this.inicial().estadoSeguimiento &&
      !this.form().aplicarHitos,
  );

  readonly politicaEfectiva = computed<PoliticaFuente>(
    () => this.politicaFuente() ?? politicaFuenteDe(this.claseNormalizada()),
  );

  readonly requiereFuenteAhora = computed(() =>
    requiereFuente(
      this.claseNormalizada(),
      this.form().estadoSeguimiento,
      this.form().madurezProbatoria,
    ),
  );

  readonly fuenteFaltante = computed(
    () =>
      this.requiereFuenteAhora() &&
      !this.form().fuenteActualizacion.trim() &&
      !this.form().documentoFuenteId.trim(),
  );

  readonly esReapertura = computed(() => {
    const inicial = this.inicial().estadoSeguimiento;
    const actual = this.form().estadoSeguimiento;
    return esEstadoTerminal(inicial) && actual !== inicial;
  });

  readonly bloqueoFuente = computed(
    () => this.modo() === 'interno' && this.fuenteFaltante(),
  );

  readonly puedeGuardar = computed(
    () =>
      !this.soloLectura() &&
      !this.guardando() &&
      !this.bloqueoFuente() &&
      !(this.esReapertura() && !this.form().motivoReapertura.trim()),
  );

  readonly diff = computed<DiffResumen>(() => {
    const inicial = this.inicial();
    const actual = this.form();
    const campos: DiffCampo[] = [];
    const agregar = (campo: string, antes: string, despues: string): void => {
      if (antes === despues) return;
      campos.push({
        campo,
        valorAnterior: antes || null,
        valorPropuesto: despues || null,
        resumen: null,
        cambios: [],
      });
    };
    agregar('titulo', inicial.titulo, actual.titulo);
    agregar('descripcionInicial', inicial.descripcionInicial, actual.descripcionInicial);
    agregar('descripcionActual', inicial.descripcionActual, actual.descripcionActual);
    agregar('estadoSeguimiento', inicial.estadoSeguimiento, actual.estadoSeguimiento);
    agregar('fuenteTipo', inicial.fuenteTipo, actual.fuenteTipo);
    agregar('fuenteActualizacion', inicial.fuenteActualizacion, actual.fuenteActualizacion);
    agregar('documentoFuenteId', inicial.documentoFuenteId, actual.documentoFuenteId);
    agregar('cadenciaMeses', String(inicial.cadenciaMeses), String(actual.cadenciaMeses));
    agregar('cadenciaDias', String(inicial.cadenciaDias), String(actual.cadenciaDias));
    agregar(
      'madurezProbatoria',
      inicial.madurezProbatoria ?? '',
      actual.madurezProbatoria ?? '',
    );
    agregar('climaSocial', inicial.climaSocial ?? '', actual.climaSocial ?? '');
    agregar('climaSocialNota', inicial.climaSocialNota, actual.climaSocialNota);
    if (this.mostrarExtensiones()) {
      agregar('respaldoDirectivo', inicial.respaldoDirectivo, actual.respaldoDirectivo);
      agregar('requerimientoOficio', inicial.requerimientoOficio, actual.requerimientoOficio);
      agregar('requerimientoFecha', inicial.requerimientoFecha, actual.requerimientoFecha);
      agregar(
        'requerimientoDestinatario',
        inicial.requerimientoDestinatario,
        actual.requerimientoDestinatario,
      );
      agregar('causaRaiz', inicial.causaRaiz, actual.causaRaiz);
      agregar('medidaPreventiva', inicial.medidaPreventiva, actual.medidaPreventiva);
      agregar(
        'riesgoRecurrencia',
        inicial.riesgoRecurrencia ?? '',
        actual.riesgoRecurrencia ?? '',
      );
      agregar(
        'proximaRevisionRecurrencia',
        inicial.proximaRevisionRecurrencia,
        actual.proximaRevisionRecurrencia,
      );
      agregar('resultadosIntangibles', inicial.resultadosIntangibles, actual.resultadosIntangibles);
      agregar(
        'evidenciaRecepcionSocial',
        inicial.evidenciaRecepcionSocial,
        actual.evidenciaRecepcionSocial,
      );
      agregar(
        'expectativaConfianza',
        inicial.expectativaConfianza ?? '',
        actual.expectativaConfianza ?? '',
      );
      agregar(
        'percepcionActores',
        inicial.percepcionActores ?? '',
        actual.percepcionActores ?? '',
      );
      agregar('percepcionActoresNota', inicial.percepcionActoresNota, actual.percepcionActoresNota);
      agregar(
        'legitimidadTerritorial',
        inicial.legitimidadTerritorial,
        actual.legitimidadTerritorial,
      );
    }
    return {
      resumen: campos.length === 0 ? null : `${campos.length} campo(s) con cambios`,
      campos,
      cambios: [],
    };
  });

  private ultimoCompromisoId = '';

  constructor() {
    effect(() => {
      const compromiso = this.compromiso();
      const id = this.compromisoId();
      const clave = `${id}:${compromiso?.version ?? 0}:${compromiso?.estadoSeguimiento ?? ''}`;
      if (clave === this.ultimoCompromisoId) return;
      this.ultimoCompromisoId = clave;
      untracked(() => {
        const clase = this.claseNormalizada();
        const inicial = compromiso
          ? formularioDe(compromiso, clase)
          : formularioVacio(clase);
        this.inicial.set(inicial);
        this.form.set({ ...inicial });
        this.version.set(compromiso?.version ?? 1);
        this.idempotencyKey.set(nuevoIdempotencyKey());
        this.error.set(null);
        this.aviso.set(null);
        this.conflictoVersion.set(false);
        this.hitoIaId.set(null);
      });
    });

    void this.flags.cargar();
  }

  esTerminal(estado: EstadoSeguimiento): boolean {
    return esEstadoTerminal(estado);
  }

  permite(campo: string): boolean {
    if (this.modo() !== 'publico') return true;
    const permitidos = this.camposPermitidos();
    const lista =
      permitidos && permitidos.length > 0 ? permitidos : CAMPOS_PROPUESTA_MULTISECTORIAL;
    return (lista as readonly string[]).includes(campo);
  }

  actualizar(
    campo:
      | 'titulo'
      | 'descripcionInicial'
      | 'descripcionActual'
      | 'fuenteActualizacion'
      | 'documentoFuenteId'
      | 'climaSocialNota'
      | 'nota'
      | 'motivoReapertura'
      | 'legitimidadTerritorial'
      | 'percepcionActoresNota',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.form.update((actual) => ({ ...actual, [campo]: valor }));
  }

  actualizarRequerimiento(valor: RequerimientoOaipcsValor): void {
    this.form.update((actual) => ({
      ...actual,
      requerimientoOficio: valor.requerimientoOficio,
      requerimientoFecha: valor.requerimientoFecha ?? '',
      requerimientoDestinatario: valor.requerimientoDestinatario,
    }));
  }

  actualizarCausaRaiz(valor: CausaRaizValor): void {
    this.form.update((actual) => ({
      ...actual,
      causaRaiz: valor.causaRaiz,
      medidaPreventiva: valor.medidaPreventiva,
      riesgoRecurrencia: valor.riesgoRecurrencia,
      proximaRevisionRecurrencia: valor.proximaRevisionRecurrencia ?? '',
    }));
  }

  actualizarIntangible(valor: ResultadoIntangibleValor): void {
    this.form.update((actual) => ({
      ...actual,
      resultadosIntangibles: valor.resultadosIntangibles,
      evidenciaRecepcionSocial: valor.evidenciaRecepcionSocial,
    }));
  }

  actualizarPercepcionActores(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.form.update((actual) => ({
      ...actual,
      percepcionActores: percepcionActoresDe(valor),
    }));
  }

  actualizarNumero(campo: 'cadenciaMeses' | 'cadenciaDias', evento: Event): void {
    const valor = Number((evento.target as HTMLInputElement).value);
    if (!Number.isFinite(valor)) return;
    this.form.update((actual) => ({ ...actual, [campo]: Math.trunc(valor) }));
  }

  actualizarEstado(evento: Event): void {
    const estado = estadoSeguimientoDe((evento.target as HTMLSelectElement).value);
    this.form.update((actual) => ({ ...actual, estadoSeguimiento: estado }));
  }

  actualizarAplicarHitos(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.form.update((actual) => ({ ...actual, aplicarHitos: marcado }));
  }

  actualizarFuenteTipo(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.form.update((actual) => ({ ...actual, fuenteTipo: fuenteTipoDe(valor) ?? '' }));
  }

  alProponerIaHito(hito: HitoSeguimiento): void {
    this.hitoIaId.set(hito.id);
  }

  alAplicarIa(resultado: RespuestaActualizacion): void {
    if (resultado.compromiso) {
      const version = Number((resultado.compromiso as Record<string, unknown>)['version']);
      if (Number.isFinite(version)) this.version.set(version);
    }
    this.aviso.set('Propuesta IA aplicada con corte canónico.');
    this.onGuardado.emit(resultado);
    this.recargar.emit();
  }

  async guardar(): Promise<void> {
    if (!this.puedeGuardar()) {
      if (this.bloqueoFuente()) {
        this.error.set('FUENTE_REQUERIDA: el estado seleccionado exige fuente verificable.');
      } else if (this.esReapertura()) {
        this.error.set('Indique el motivo de reapertura del estado terminal.');
      }
      return;
    }

    const form = this.form();
    const clase = this.claseNormalizada();

    if (this.modo() === 'publico') {
      await this.enviarPropuesta(form, clase);
      return;
    }

    if (
      this.hayHitos() &&
      form.estadoSeguimiento !== this.inicial().estadoSeguimiento &&
      !form.aplicarHitos
    ) {
      this.error.set(
        'El compromiso tiene hitos: marque «Aplicar estado a hitos» para cambiar el estado, o actualice los hitos directamente.',
      );
      return;
    }

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.conflictoVersion.set(false);

    try {
      const resultado = await this.servicio.actualizar(this.compromisoId(), {
        version: this.version(),
        idempotencyKey: this.idempotencyKey(),
        estadoSeguimiento: form.estadoSeguimiento,
        titulo: form.titulo.trim() || null,
        descripcionInicial: form.descripcionInicial.trim() || null,
        descripcionActual: form.descripcionActual.trim() || null,
        fuenteTipo: form.fuenteTipo || null,
        fuenteActualizacion: form.fuenteActualizacion.trim() || null,
        documentoFuenteId: form.documentoFuenteId.trim() || null,
        cadenciaMeses: clase === 'accion_sensible' ? null : form.cadenciaMeses,
        cadenciaDias: clase === 'accion_sensible' ? form.cadenciaDias : null,
        madurezProbatoria: form.madurezProbatoria,
        climaSocial: form.climaSocial,
        climaSocialNota: form.climaSocialNota.trim() || null,
        nota: form.nota.trim() || null,
        aplicarHitos: form.aplicarHitos,
        motivoReapertura: form.motivoReapertura.trim() || null,
        ...(this.mostrarExtensiones()
          ? {
              respaldoDirectivo: form.respaldoDirectivo,
              requerimientoOficio: form.requerimientoOficio.trim() || null,
              requerimientoFecha: form.requerimientoFecha.trim() || null,
              requerimientoDestinatario: form.requerimientoDestinatario.trim() || null,
              causaRaiz: form.causaRaiz.trim() || null,
              medidaPreventiva: form.medidaPreventiva.trim() || null,
              riesgoRecurrencia: form.riesgoRecurrencia,
              proximaRevisionRecurrencia: form.proximaRevisionRecurrencia.trim() || null,
              resultadosIntangibles: form.resultadosIntangibles.trim() || null,
              evidenciaRecepcionSocial: form.evidenciaRecepcionSocial.trim() || null,
              ...(this.extPercepcion()
                ? {
                    expectativaConfianza: form.expectativaConfianza,
                    percepcionActores: form.percepcionActores,
                    percepcionActoresNota: form.percepcionActoresNota.trim() || null,
                    legitimidadTerritorial: form.legitimidadTerritorial.trim() || null,
                  }
                : {}),
            }
          : {}),
      });

      if (resultado.sinCambios) {
        this.aviso.set('Sin cambios efectivos; no se actualizó la fecha.');
      } else {
        const version =
          Number((resultado.compromiso as Record<string, unknown> | null)?.['version']) ||
          resultado.actualizacion?.version ||
          this.version() + 1;
        this.version.set(version);
        this.aviso.set(`Actualización guardada (corte v${version}).`);
      }
      this.idempotencyKey.set(nuevoIdempotencyKey());
      this.inicial.set({ ...form });
      this.onGuardado.emit(resultado);
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo guardar la actualización.');
      if (api.estado === 409 && api.codigo === 'VERSION_CONFLICTO') {
        this.conflictoVersion.set(true);
        this.error.set('VERSION_CONFLICTO: el compromiso cambió de versión.');
      } else if (api.codigo === 'FUENTE_REQUERIDA') {
        this.error.set('FUENTE_REQUERIDA: el estado sustantivo exige fuente verificable.');
      } else {
        this.error.set(api.message);
      }
    } finally {
      this.guardando.set(false);
    }
  }

  private async enviarPropuesta(
    form: FormularioActualizacion,
    clase: ClaseCompromiso,
  ): Promise<void> {
    const token = this.token();
    if (!token) {
      this.error.set('Falta el token del formulario público.');
      return;
    }

    if (
      clase === 'accion_sensible' &&
      form.madurezProbatoria === 'con_evidencia' &&
      !form.fuenteActualizacion.trim() &&
      !form.documentoFuenteId.trim()
    ) {
      this.error.set('FUENTE_REQUERIDA: «Con evidencia» exige fuente.');
      return;
    }

    const campos: Record<string, string | number | null> = {};
    const agregarTexto = (campo: string, valor: string): void => {
      if (!this.permite(campo)) return;
      const limpio = valor.trim();
      if (limpio) campos[campo] = limpio;
    };
    agregarTexto('titulo', form.titulo);
    agregarTexto('descripcionInicial', form.descripcionInicial);
    agregarTexto('descripcionActual', form.descripcionActual);
    agregarTexto('fuenteActualizacion', form.fuenteActualizacion);
    agregarTexto('documentoFuenteId', form.documentoFuenteId);
    agregarTexto('climaSocialNota', form.climaSocialNota);
    agregarTexto('respaldoDirectivo', form.respaldoDirectivo);
    agregarTexto('requerimientoOficio', form.requerimientoOficio);
    agregarTexto('requerimientoFecha', form.requerimientoFecha);
    agregarTexto('requerimientoDestinatario', form.requerimientoDestinatario);
    agregarTexto('causaRaiz', form.causaRaiz);
    agregarTexto('medidaPreventiva', form.medidaPreventiva);
    agregarTexto('proximaRevisionRecurrencia', form.proximaRevisionRecurrencia);
    agregarTexto('resultadosIntangibles', form.resultadosIntangibles);
    agregarTexto('evidenciaRecepcionSocial', form.evidenciaRecepcionSocial);
    agregarTexto('percepcionActoresNota', form.percepcionActoresNota);
    agregarTexto('legitimidadTerritorial', form.legitimidadTerritorial);
    if (this.permite('riesgoRecurrencia') && form.riesgoRecurrencia) {
      campos['riesgoRecurrencia'] = form.riesgoRecurrencia;
    }
    if (this.permite('expectativaConfianza') && form.expectativaConfianza) {
      campos['expectativaConfianza'] = form.expectativaConfianza;
    }
    if (this.permite('percepcionActores') && form.percepcionActores) {
      campos['percepcionActores'] = form.percepcionActores;
    }
    if (this.permite('estadoSeguimiento')) {
      campos['estadoSeguimiento'] = form.estadoSeguimiento;
    }
    if (this.permite('fuenteTipo') && form.fuenteTipo) {
      campos['fuenteTipo'] = form.fuenteTipo;
    }
    if (this.permite('climaSocial') && form.climaSocial) {
      campos['climaSocial'] = form.climaSocial;
    }
    if (this.permite('madurezProbatoria') && form.madurezProbatoria) {
      campos['madurezProbatoria'] = form.madurezProbatoria;
    }
    if (this.permite('cadenciaMeses')) campos['cadenciaMeses'] = form.cadenciaMeses;
    if (this.permite('cadenciaDias')) campos['cadenciaDias'] = form.cadenciaDias;

    const propuesta: CuerpoPropuestaPublica['propuestas'][number] = {
      compromisoId: this.compromisoId(),
      corteId: this.corteId(),
      idempotencyKey: this.idempotencyKey(),
      campos,
    };
    if (this.permite('descripcionActual')) {
      const texto = form.descripcionActual.trim();
      if (texto) propuesta.textoPropuesto = texto;
    }

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resultado = await this.servicio.enviarPropuestaPublica(token, {
        reportadoPor: this.reportadoPor().trim() || undefined,
        reportadoPorCargo: this.reportadoPorCargo().trim() || undefined,
        areaId: this.areaId() ?? undefined,
        propuestas: [propuesta],
      });
      this.aviso.set('Propuesta registrada; OAIPCS la revisará.');
      this.idempotencyKey.set(nuevoIdempotencyKey());
      this.propuestaEnviada.emit(resultado);
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo enviar la propuesta.');
      this.error.set(api.message);
    } finally {
      this.guardando.set(false);
    }
  }
}
