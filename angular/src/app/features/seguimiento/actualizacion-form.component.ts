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
import { firstValueFrom } from 'rxjs';

import { aErrorApi } from '../../core/http/errores';
import { DocumentoArchivoService } from '../documentos/documento-archivo.service';
import {
  ALCANCES,
  CLASIFICACIONES_ALCANCE,
  FORMAS_VERBALES,
  NIVELES_GOBIERNO,
  TIPOS_COMPROMISO,
  etiquetaNivelGobierno,
} from '../compromisos/compromiso.mapeo';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
} from '../../core/feature-flags/feature-flags.service';
import { formatearFecha } from '../../shared/formato-fecha';
import { AlertaActualizacionComponent } from './alerta-actualizacion.component';
import { CampoCadenciaComponent } from './campos/campo-cadencia.component';
import { CampoClasificacionComponent } from './campos/campo-clasificacion.component';
import { CampoDescripcionesComponent } from './campos/campo-descripciones.component';
import { CampoEstadoSeguimientoComponent } from './campos/campo-estado-seguimiento.component';
import { CampoFuenteComponent } from './campos/campo-fuente.component';
import { CampoPercepcionComponent } from './campos/campo-percepcion.component';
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
import {
  SeguimientoService,
  type CuerpoCompromisoCanonico,
  type CuerpoPropuestaPublica,
} from './seguimiento.service';

type FormularioActualizacion = {
  titulo: string;
  descripcionInicial: string;
  descripcionActual: string;
  /* Datos canónicos del compromiso (PATCH /v1/commitments/{id}) */
  accion: string;
  tipo: string;
  unidad: string;
  clasificacionAlcance: string;
  formalVerbal: string;
  asumidoMinistro: boolean;
  nivelGobierno: string;
  alcance: string;
  puntoFocalUsuarioId: string;
  puntoFocalTexto: string;
  evidenciaUri: string;
  priorizado: boolean;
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

function versionDeRespuesta(bruto: unknown): number | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const registro = bruto as Record<string, unknown>;
  for (const candidato of [registro['commitment'], registro['compromiso'], registro]) {
    if (!candidato || typeof candidato !== 'object') continue;
    const version = Number((candidato as Record<string, unknown>)['version']);
    if (Number.isFinite(version) && version > 0) return version;
  }
  return null;
}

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
    accion: '',
    tipo: 'Articulación y gestión',
    unidad: '',
    clasificacionAlcance: '',
    formalVerbal: '',
    asumidoMinistro: false,
    nivelGobierno: '',
    alcance: '',
    puntoFocalUsuarioId: '',
    puntoFocalTexto: '',
    evidenciaUri: '',
    priorizado: false,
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
    accion: compromiso.accion ?? '',
    tipo: compromiso.tipo ?? 'Articulación y gestión',
    unidad: compromiso.unidad ?? '',
    clasificacionAlcance: compromiso.clasificacionAlcance ?? '',
    formalVerbal: compromiso.formalVerbal ?? '',
    asumidoMinistro: compromiso.asumidoMinistro ?? false,
    nivelGobierno: compromiso.nivelGobierno ?? '',
    alcance: compromiso.alcance ?? '',
    puntoFocalUsuarioId: compromiso.puntoFocalUsuarioId ?? '',
    puntoFocalTexto: compromiso.puntoFocalUsuarioId
      ? (compromiso.puntoFocal ?? compromiso.puntoFocalTexto ?? '')
      : (compromiso.puntoFocalTexto ?? compromiso.puntoFocal ?? ''),
    evidenciaUri: compromiso.evidenciaUri ?? '',
    priorizado: compromiso.priorizado ?? false,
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
    CampoCadenciaComponent,
    CampoClasificacionComponent,
    CampoDescripcionesComponent,
    CampoEstadoSeguimientoComponent,
    CampoFuenteComponent,
    CampoPercepcionComponent,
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
          <app-campo-descripciones
            [accion]="form().accion"
            [titulo]="form().titulo"
            [descripcionInicial]="form().descripcionInicial"
            [descripcionActual]="form().descripcionActual"
            [mostrarAccion]="false"
            [mostrarTitulo]="permite('titulo')"
            [mostrarDescripcionInicial]="permite('descripcionInicial')"
            [mostrarDescripcionActual]="false"
            [soloLectura]="soloLectura()"
            [idPrefijo]="'act'"
            [ayudaDescripcionInicial]="'Editable por el humano; la IA nunca la sobrescribe.'"
            (tituloCambio)="form.update((actual) => ({ ...actual, titulo: $event }))"
            (descripcionInicialCambio)="form.update((actual) => ({ ...actual, descripcionInicial: $event }))"
          />

          @if (compromiso()?.accion; as acuerdoLiteral) {
            <details class="panel-plegable form-campo-ancho">
              <summary>Acuerdo literal original (solo lectura)</summary>
              <p>{{ acuerdoLiteral }}</p>
            </details>
          }

          <app-campo-descripciones
            [accion]="form().accion"
            [titulo]="form().titulo"
            [descripcionInicial]="form().descripcionInicial"
            [descripcionActual]="form().descripcionActual"
            [mostrarAccion]="false"
            [mostrarTitulo]="false"
            [mostrarDescripcionInicial]="false"
            [mostrarDescripcionActual]="permite('descripcionActual')"
            [soloLectura]="soloLectura()"
            [idPrefijo]="'act'"
            (descripcionActualCambio)="form.update((actual) => ({ ...actual, descripcionActual: $event }))"
          />

          @if (permite('estadoSeguimiento')) {
            <app-campo-estado-seguimiento
              [valor]="form().estadoSeguimiento"
              [soloLectura]="soloLectura()"
              [idPrefijo]="'act'"
              [mostrarReapertura]="true"
              [esReapertura]="esReapertura()"
              [motivoReapertura]="form().motivoReapertura"
              [mostrarAplicarHitos]="true"
              [aplicarHitos]="form().aplicarHitos"
              [hayHitos]="hayHitos()"
              [requiereConfirmarHitos]="requiereConfirmarHitos()"
              (valorCambio)="form.update((actual) => ({ ...actual, estadoSeguimiento: $event }))"
              (motivoCambio)="form.update((actual) => ({ ...actual, motivoReapertura: $event }))"
              (aplicarHitosCambio)="form.update((actual) => ({ ...actual, aplicarHitos: $event }))"
            />
          }

          @if (campoCadencia(); as campo) {
            <app-campo-cadencia
              [campo]="campo"
              [valor]="campo === 'cadenciaDias' ? form().cadenciaDias : form().cadenciaMeses"
              [soloLectura]="soloLectura()"
              [idPrefijo]="'act'"
              (valorCambio)="actualizarNumero(campo, $event)"
            />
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
        <div class="form-grid">
          <app-campo-fuente
            [fuenteTipo]="form().fuenteTipo"
            [fuenteActualizacion]="form().fuenteActualizacion"
            [documentoFuenteId]="form().documentoFuenteId"
            [soloLectura]="soloLectura()"
            [idPrefijo]="'act'"
            [politica]="politicaEfectiva()"
            [fuenteFaltante]="fuenteFaltante()"
            [modo]="modo()"
            [mostrarTipo]="permite('fuenteTipo')"
            [mostrarTexto]="permite('fuenteActualizacion')"
            [mostrarDocumento]="permite('documentoFuenteId')"
            (fuenteTipoCambio)="form.update((actual) => ({ ...actual, fuenteTipo: $event }))"
            (fuenteCambio)="form.update((actual) => ({ ...actual, fuenteActualizacion: $event }))"
            (documentoCambio)="form.update((actual) => ({ ...actual, documentoFuenteId: $event }))"
          />

          @if (claseNormalizada() === 'compromiso' && modo() === 'interno') {
            <div class="form-field form-campo form-campo-ancho">
              <label class="form-label" for="act-doc-evidencia">
                Adjuntar documento de evidencia
              </label>
              <input
                id="act-doc-evidencia"
                class="form-input"
                type="file"
                [disabled]="soloLectura() || subiendoDocumento()"
                (change)="adjuntarDocumento($event)"
              />
              <small class="act-ayuda">
                Se adjunta como documento fuente; no se extrae texto automáticamente.
              </small>
              @if (subiendoDocumento()) {
                <small class="act-ayuda" role="status">Subiendo documento…</small>
              }
              @if (nombreDocumento(); as nombreDoc) {
                <small class="act-ayuda">Documento adjunto: {{ nombreDoc }}</small>
              }
              @if (errorDocumento(); as errorDoc) {
                <p class="form-error" role="alert">{{ errorDoc }}</p>
              }
            </div>
          }
        </div>
      </div>

      @if (mostrarDatosCompromiso()) {
        <details class="panel-plegable">
          <summary>Datos del compromiso</summary>
          <div class="form-grid">
            <app-campo-descripciones
              [accion]="form().accion"
              [titulo]="form().titulo"
              [descripcionInicial]="form().descripcionInicial"
              [descripcionActual]="form().descripcionActual"
              [mostrarAccion]="true"
              [mostrarTitulo]="false"
              [mostrarDescripcionInicial]="false"
              [mostrarDescripcionActual]="false"
              [soloLectura]="soloLectura()"
              [idPrefijo]="'act'"
              (accionCambio)="form.update((actual) => ({ ...actual, accion: $event }))"
            />

            <app-campo-clasificacion
              [tipo]="form().tipo"
              [unidad]="form().unidad"
              [soloLectura]="soloLectura()"
              [idPrefijo]="'act'"
              [mostrarTipo]="true"
              [mostrarUnidad]="true"
              (tipoCambio)="form.update((actual) => ({ ...actual, tipo: $event }))"
              (unidadCambio)="form.update((actual) => ({ ...actual, unidad: $event }))"
            />

            @if (claseNormalizada() !== 'compromiso') {
              <div class="form-field form-campo">
                <label class="form-label" for="act-clasificacion">Clasificación del alcance</label>
                <select
                  id="act-clasificacion"
                  class="form-select"
                  [value]="form().clasificacionAlcance"
                  [disabled]="soloLectura()"
                  (change)="actualizar('clasificacionAlcance', $event)"
                >
                  <option value="" [selected]="!form().clasificacionAlcance">Sin declarar</option>
                  @for (clasificacion of clasificacionesAlcance; track clasificacion.valor) {
                    <option
                      [value]="clasificacion.valor"
                      [selected]="clasificacion.valor === form().clasificacionAlcance"
                    >
                      {{ clasificacion.etiqueta }}
                    </option>
                  }
                </select>
              </div>

              <div class="form-field form-campo">
                <label class="form-label" for="act-formal-verbal">Carácter del compromiso</label>
                <select
                  id="act-formal-verbal"
                  class="form-select"
                  [value]="form().formalVerbal"
                  [disabled]="soloLectura()"
                  (change)="actualizar('formalVerbal', $event)"
                >
                  <option value="" [selected]="!form().formalVerbal">Sin declarar</option>
                  @for (forma of formasVerbales; track forma.valor) {
                    <option [value]="forma.valor" [selected]="forma.valor === form().formalVerbal">
                      {{ forma.etiqueta }}
                    </option>
                  }
                </select>
              </div>
            }

            <div class="form-field form-campo">
              <label class="form-label" for="act-nivel">Nivel de gobierno</label>
              <select
                id="act-nivel"
                class="form-select"
                [value]="form().nivelGobierno"
                [disabled]="soloLectura()"
                (change)="actualizar('nivelGobierno', $event)"
              >
                <option value="" [selected]="!form().nivelGobierno">Sin especificar</option>
                @for (nivel of nivelesGobierno; track nivel) {
                  <option [value]="nivel" [selected]="nivel === form().nivelGobierno">
                    {{ nivelTexto(nivel) }}
                  </option>
                }
                @if (form().nivelGobierno && !nivelesGobierno.includes(form().nivelGobierno)) {
                  <option [value]="form().nivelGobierno" selected>
                    {{ nivelTexto(form().nivelGobierno) }}
                  </option>
                }
              </select>
            </div>

            <div class="form-field form-campo">
              <label class="form-label" for="act-alcance">Alcance geográfico</label>
              <select
                id="act-alcance"
                class="form-select"
                [value]="form().alcance"
                [disabled]="soloLectura()"
                (change)="actualizar('alcance', $event)"
              >
                <option value="" [selected]="!form().alcance">Sin especificar</option>
                @for (alcance of alcances; track alcance) {
                  <option [value]="alcance" [selected]="alcance === form().alcance">
                    {{ alcance }}
                  </option>
                }
                @if (form().alcance && !alcances.includes(form().alcance)) {
                  <option [value]="form().alcance" selected>{{ form().alcance }}</option>
                }
              </select>
            </div>

            @if (claseNormalizada() !== 'compromiso') {
              <div class="form-field form-campo">
                <label class="form-label" for="act-punto-focal">Punto focal</label>
                <input
                  id="act-punto-focal"
                  class="form-input"
                  type="text"
                  maxlength="200"
                  placeholder="Nombre del punto focal"
                  [value]="form().puntoFocalTexto"
                  [disabled]="soloLectura()"
                  (input)="actualizarPuntoFocal($event)"
                />
              </div>
            }

            <div class="form-field form-campo">
              <label class="form-label" for="act-evidencia">Medios de verificación</label>
              <input
                id="act-evidencia"
                class="form-input"
                type="text"
                placeholder="https://…"
                [value]="form().evidenciaUri"
                [disabled]="soloLectura()"
                (input)="actualizar('evidenciaUri', $event)"
              />
            </div>

            <div class="form-field form-campo">
              <span class="form-label">Asumido por el Señor Ministro</span>
              <label class="act-check">
                <input
                  type="checkbox"
                  [checked]="form().asumidoMinistro"
                  [disabled]="soloLectura()"
                  (change)="actualizarBooleano('asumidoMinistro', $event)"
                />
                Compromiso asumido por el Señor Ministro
              </label>
            </div>

            @if (puedePriorizar()) {
              <div class="form-field form-campo">
                <span class="form-label">Priorizado</span>
                <label class="act-check">
                  <input
                    type="checkbox"
                    [checked]="form().priorizado"
                    [disabled]="soloLectura()"
                    (change)="actualizarBooleano('priorizado', $event)"
                  />
                  Marcar como priorizado
                </label>
              </div>
            }
          </div>
        </details>
      }

      @if (mostrarExtensiones()) {
        <details class="panel-plegable">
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

              @if (mostrarPercepcion()) {
                <app-campo-percepcion
                  [percepcion]="form().percepcionActores"
                  [legitimidad]="form().legitimidadTerritorial"
                  [nota]="form().percepcionActoresNota"
                  [soloLectura]="soloLectura()"
                  [idPrefijo]="'act'"
                  (percepcionCambio)="form.update((actual) => ({ ...actual, percepcionActores: $event }))"
                  (legitimidadCambio)="form.update((actual) => ({ ...actual, legitimidadTerritorial: $event }))"
                  (notaCambio)="form.update((actual) => ({ ...actual, percepcionActoresNota: $event }))"
                />
              } @else if (mostrarLegitimidadCompromiso()) {
                <div class="form-field form-campo form-campo-ancho">
                  <label class="form-label" for="act-legitimidad">Legitimidad territorial</label>
                  <input
                    id="act-legitimidad"
                    class="form-input"
                    type="text"
                    placeholder="Nota de legitimidad territorial"
                    [value]="form().legitimidadTerritorial"
                    [disabled]="soloLectura()"
                    (input)="actualizar('legitimidadTerritorial', $event)"
                  />
                </div>
              }
            }
          </div>
        </details>
      }

      @if (claseNormalizada() !== 'compromiso' && diff().campos.length > 0) {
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
        <details class="panel-plegable">
          <summary>Hitos</summary>
          <app-hitos-panel
            [compromisoId]="compromisoId()"
            [clase]="claseNormalizada()"
            [editable]="!soloLectura()"
            [mostrarMadurez]="mostrarMadurezEfectivo()"
            (cambio)="recargar.emit()"
            (iaHito)="alProponerIaHito($event)"
          />
        </details>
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
        <details class="panel-plegable">
          <summary>Asistente IA</summary>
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
        </details>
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
          @if (modo() === 'interno') {
            <button
              type="button"
              class="button-secondary"
              [disabled]="guardando()"
              (click)="cancelar()"
            >
              Cancelar
            </button>
          }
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
      background: #f1f5f9;
      color: #334155;
      font-size: 12px;
      line-height: 1.45;
    }
    .act-politica {
      margin: 0;
      padding: 6px 8px;
      border-radius: 6px;
      background: #f8fafc;
      color: #475569;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .act-politica-suave {
      background: #f1f5f9;
      color: #475569;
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
      background: #f1f5f9;
      color: #475569;
    }
    .act-conflicto {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      background: #fef2f2;
      color: #991b1b;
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
  private readonly archivoService = inject(DocumentoArchivoService);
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
  /** Permiso para editar los datos canónicos del compromiso (R3). */
  readonly puedeModificar = input(false);
  /** Sólo la Dirección OAIPCS puede mover la marca «Priorizado». */
  readonly puedePriorizar = input(false);

  readonly onGuardado = output<RespuestaActualizacion>();
  readonly propuestaEnviada = output<RespuestaPropuestaPublica>();
  readonly recargar = output<void>();
  readonly cancelado = output<void>();

  readonly etiquetaClima = etiquetaClima;
  readonly etiquetaMadurez = etiquetaMadurez;
  readonly fecha = formatearFecha;
  readonly clasificacionesAlcance = CLASIFICACIONES_ALCANCE;
  readonly formasVerbales = FORMAS_VERBALES;
  readonly nivelesGobierno: readonly string[] = NIVELES_GOBIERNO;
  readonly alcances: readonly string[] = ALCANCES;
  readonly nivelTexto = etiquetaNivelGobierno;

  readonly form = signal<FormularioActualizacion>(formularioVacio('compromiso'));
  readonly version = signal(1);
  readonly idempotencyKey = signal(nuevoIdempotencyKey());
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly conflictoVersion = signal(false);
  readonly inicial = signal<FormularioActualizacion>(formularioVacio('compromiso'));
  readonly hitoIaId = signal<string | null>(null);
  readonly subiendoDocumento = signal(false);
  readonly errorDocumento = signal<string | null>(null);
  readonly nombreDocumento = signal<string | null>(null);

  readonly claseNormalizada = computed(() => claseDe(this.clase()));
  readonly mostrarExtensiones = computed(
    () =>
      this.modo() === 'interno' &&
      !this.compacto() &&
      this.claseNormalizada() !== 'compromiso' &&
      this.flags.activo(FEATURE_FLAGS_COMPROMISOS.flujoInterno),
  );
  readonly mostrarDatosCompromiso = computed(
    () => this.modo() === 'interno' && this.puedeModificar(),
  );

  /** Cambios en los campos canónicos que viajan por `PATCH /commitments/{id}`. */
  readonly cambiosCanonicos = computed<CuerpoCompromisoCanonico>(() => {
    if (!this.mostrarDatosCompromiso()) return {};
    const inicial = this.inicial();
    const actual = this.form();
    const cambios: CuerpoCompromisoCanonico = {};
    if (inicial.accion !== actual.accion) cambios['accion'] = actual.accion.trim();
    if (inicial.tipo !== actual.tipo) cambios['tipo'] = actual.tipo;
    if (inicial.unidad !== actual.unidad) cambios['unidad'] = actual.unidad.trim();
    if (inicial.clasificacionAlcance !== actual.clasificacionAlcance) {
      cambios['clasificacionAlcance'] = actual.clasificacionAlcance || null;
    }
    if (inicial.formalVerbal !== actual.formalVerbal) {
      cambios['formalVerbal'] = actual.formalVerbal || null;
    }
    if (inicial.asumidoMinistro !== actual.asumidoMinistro) {
      cambios['asumidoMinistro'] = actual.asumidoMinistro;
    }
    if (inicial.nivelGobierno !== actual.nivelGobierno) {
      cambios['nivelGobierno'] = actual.nivelGobierno || null;
    }
    if (inicial.alcance !== actual.alcance) cambios['alcance'] = actual.alcance || null;
    if (inicial.evidenciaUri !== actual.evidenciaUri) {
      cambios['evidenciaUri'] = actual.evidenciaUri.trim() || null;
    }
    if (this.puedePriorizar() && inicial.priorizado !== actual.priorizado) {
      cambios['priorizado'] = actual.priorizado;
    }
    if (
      inicial.puntoFocalUsuarioId !== actual.puntoFocalUsuarioId ||
      inicial.puntoFocalTexto !== actual.puntoFocalTexto
    ) {
      const usuarioId = actual.puntoFocalUsuarioId.trim();
      const texto = actual.puntoFocalTexto.trim();
      if (usuarioId) {
        cambios['puntoFocalUsuarioId'] = usuarioId;
        if (inicial.puntoFocalTexto) cambios['puntoFocalTexto'] = null;
      } else {
        cambios['puntoFocalTexto'] = texto || null;
        if (inicial.puntoFocalUsuarioId) cambios['puntoFocalUsuarioId'] = null;
      }
    }
    return cambios;
  });
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  /** Percepción de actores se retiró del modal de compromiso; queda en otras clases. */
  readonly mostrarPercepcion = computed(
    () => this.extPercepcion() && this.claseNormalizada() !== 'compromiso',
  );
  readonly mostrarLegitimidadCompromiso = computed(
    () => this.extPercepcion() && this.claseNormalizada() === 'compromiso',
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
    if (this.mostrarDatosCompromiso()) {
      agregar('accion', inicial.accion, actual.accion);
      agregar('tipo', inicial.tipo, actual.tipo);
      agregar('unidad', inicial.unidad, actual.unidad);
      agregar('clasificacionAlcance', inicial.clasificacionAlcance, actual.clasificacionAlcance);
      agregar('formalVerbal', inicial.formalVerbal, actual.formalVerbal);
      agregar('asumidoMinistro', String(inicial.asumidoMinistro), String(actual.asumidoMinistro));
      agregar('nivelGobierno', inicial.nivelGobierno, actual.nivelGobierno);
      agregar('alcance', inicial.alcance, actual.alcance);
      agregar('puntoFocalTexto', inicial.puntoFocalTexto, actual.puntoFocalTexto);
      agregar('evidenciaUri', inicial.evidenciaUri, actual.evidenciaUri);
      if (this.puedePriorizar()) {
        agregar('priorizado', String(inicial.priorizado), String(actual.priorizado));
      }
    }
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
      if (this.mostrarPercepcion()) {
        agregar(
          'percepcionActores',
          inicial.percepcionActores ?? '',
          actual.percepcionActores ?? '',
        );
        agregar('percepcionActoresNota', inicial.percepcionActoresNota, actual.percepcionActoresNota);
      }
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

  permite(campo: string): boolean {
    if (this.modo() !== 'publico') return true;
    const permitidos = this.camposPermitidos();
    const lista =
      permitidos && permitidos.length > 0 ? permitidos : CAMPOS_PROPUESTA_MULTISECTORIAL;
    return (lista as readonly string[]).includes(campo);
  }

  actualizar(
    campo:
      | 'clasificacionAlcance'
      | 'formalVerbal'
      | 'nivelGobierno'
      | 'alcance'
      | 'evidenciaUri'
      | 'nota'
      | 'legitimidadTerritorial',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.form.update((actual) => ({ ...actual, [campo]: valor }));
  }

  actualizarPuntoFocal(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.form.update((actual) => ({
      ...actual,
      puntoFocalUsuarioId: '',
      puntoFocalTexto: valor,
    }));
  }

  async adjuntarDocumento(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    this.subiendoDocumento.set(true);
    this.errorDocumento.set(null);
    try {
      const documento = await this.servicio.crearDocumento({
        titulo: archivo.name,
        tipo: 'otro',
      });
      if (!documento.id) {
        throw new Error('El documento creado no tiene identificador.');
      }
      await firstValueFrom(this.archivoService.subir(documento.id, archivo));
      this.form.update((actual) => ({ ...actual, documentoFuenteId: documento.id ?? '' }));
      this.nombreDocumento.set(archivo.name);
    } catch (fallo) {
      this.errorDocumento.set(
        aErrorApi(fallo, 'No se pudo adjuntar el documento de evidencia.').message,
      );
    } finally {
      this.subiendoDocumento.set(false);
      input.value = '';
    }
  }

  actualizarBooleano(campo: 'asumidoMinistro' | 'priorizado', evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.form.update((actual) => ({ ...actual, [campo]: marcado }));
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

  actualizarNumero(campo: 'cadenciaMeses' | 'cadenciaDias', valor: number): void {
    this.form.update((actual) => ({ ...actual, [campo]: valor }));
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

    const cambiosCanonicos = this.cambiosCanonicos();
    if ('accion' in cambiosCanonicos && !form.accion.trim()) {
      this.error.set('La acción comprometida es obligatoria.');
      return;
    }
    if ('unidad' in cambiosCanonicos && !form.unidad.trim()) {
      this.error.set('La unidad responsable es obligatoria.');
      return;
    }
    if (
      'tipo' in cambiosCanonicos &&
      !(TIPOS_COMPROMISO as readonly string[]).includes(form.tipo)
    ) {
      this.error.set('El tipo de compromiso no es válido.');
      return;
    }

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.conflictoVersion.set(false);

    let patchAplicado = false;
    let versionParaPost = this.version();

    try {
      if (Object.keys(cambiosCanonicos).length > 0) {
        const respuestaCanonica = await this.servicio.actualizarCanonico(this.compromisoId(), {
          version: this.version(),
          ...cambiosCanonicos,
        });
        patchAplicado = true;
        const versionCanonica = versionDeRespuesta(respuestaCanonica);
        if (versionCanonica !== null) {
          versionParaPost = versionCanonica;
          this.version.set(versionCanonica);
        }
        this.sincronizarInicialCanonico();
      }

      const resultado = await this.servicio.actualizar(this.compromisoId(), {
        version: versionParaPost,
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
                    ...(this.mostrarPercepcion()
                      ? {
                          percepcionActores: form.percepcionActores,
                          percepcionActoresNota: form.percepcionActoresNota.trim() || null,
                        }
                      : {}),
                    legitimidadTerritorial: form.legitimidadTerritorial.trim() || null,
                  }
                : {}),
            }
          : {}),
      });

      if (resultado.sinCambios) {
        this.aviso.set(
          patchAplicado
            ? 'Datos del compromiso guardados; sin cambios efectivos en el seguimiento.'
            : 'Sin cambios efectivos; no se actualizó la fecha.',
        );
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
      if (patchAplicado) {
        this.error.set(
          `Los datos del compromiso se guardaron, pero no se pudo registrar la actualización: ${api.message}. Se recargó el detalle para evitar un estado parcial.`,
        );
        this.recargar.emit();
      } else if (api.estado === 409 && api.codigo === 'VERSION_CONFLICTO') {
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

  cancelar(): void {
    this.form.set({ ...this.inicial() });
    this.error.set(null);
    this.aviso.set(null);
    this.conflictoVersion.set(false);
    this.idempotencyKey.set(nuevoIdempotencyKey());
    this.cancelado.emit();
  }

  private sincronizarInicialCanonico(): void {
    const actual = this.form();
    this.inicial.update((inicial) => ({
      ...inicial,
      accion: actual.accion,
      tipo: actual.tipo,
      unidad: actual.unidad,
      clasificacionAlcance: actual.clasificacionAlcance,
      formalVerbal: actual.formalVerbal,
      asumidoMinistro: actual.asumidoMinistro,
      nivelGobierno: actual.nivelGobierno,
      alcance: actual.alcance,
      puntoFocalUsuarioId: actual.puntoFocalUsuarioId,
      puntoFocalTexto: actual.puntoFocalTexto,
      evidenciaUri: actual.evidenciaUri,
      priorizado: actual.priorizado,
    }));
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
    if (this.mostrarPercepcion()) {
      agregarTexto('percepcionActoresNota', form.percepcionActoresNota);
    }
    agregarTexto('legitimidadTerritorial', form.legitimidadTerritorial);
    if (this.permite('riesgoRecurrencia') && form.riesgoRecurrencia) {
      campos['riesgoRecurrencia'] = form.riesgoRecurrencia;
    }
    if (this.permite('expectativaConfianza') && form.expectativaConfianza) {
      campos['expectativaConfianza'] = form.expectativaConfianza;
    }
    if (this.mostrarPercepcion() && this.permite('percepcionActores') && form.percepcionActores) {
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
