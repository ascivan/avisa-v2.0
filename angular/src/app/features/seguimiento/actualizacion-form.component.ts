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
import { formatearFecha } from '../../shared/formato-fecha';
import { AlertaActualizacionComponent } from './alerta-actualizacion.component';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { DiffViewComponent } from './diff-view.component';
import { HitosPanelComponent } from './hitos-panel.component';
import { IaChatComponent } from './ia-chat.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import { VinculosPanelComponent } from './vinculos-panel.component';
import {
  CAMPOS_PROPUESTA_MULTISECTORIAL,
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  FUENTES_TIPO,
  claseClima,
  claseDe,
  climaSocialDe,
  esEstadoSustantivo,
  esEstadoTerminal,
  estadoSeguimientoDe,
  etiquetaCampo,
  etiquetaClase,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  fuenteTipoDe,
  madurezProbatoriaDe,
  politicaFuenteDe,
  requiereFuente,
  type ClaseCompromiso,
  type ClimaSocial,
  type CompromisoActualizable,
  type DiffCampo,
  type DiffResumen,
  type EstadoSeguimiento,
  type FuenteTipo,
  type HitoSeguimiento,
  type MadurezProbatoria,
  type PoliticaFuente,
  type RespuestaActualizacion,
  type RespuestaPropuestaPublica,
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
    ClimaSocialSelectorComponent,
    DiffViewComponent,
    HitosPanelComponent,
    IaChatComponent,
    MadurezProbatoriaComponent,
    VinculosPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="act-form" aria-label="Actualización del compromiso">
      @if (compromiso(); as actual) {
        <header class="act-cabecera">
          <div class="act-cabecera-texto">
            <span class="act-codigo">{{ actual.codigo }}</span>
            <span class="act-clase">{{ etiquetaClase(claseNormalizada()) }}</span>
            <h4>{{ actual.titulo || actual.accion || 'Compromiso' }}</h4>
          </div>
          <div class="act-badges">
            <span [class]="'act-estado ' + claseEstado(form().estadoSeguimiento)">
              {{ etiquetaEstado(form().estadoSeguimiento) }}
            </span>
            @if (actual.esLegado) {
              <span class="act-legado">Legado sin fuente</span>
            }
            @if (form().climaSocial) {
              <span [class]="'act-clima ' + claseClima(form().climaSocial)">
                {{ etiquetaClima(form().climaSocial) }}
              </span>
            }
            @if (mostrarMadurezEfectivo() && form().madurezProbatoria) {
              <span class="act-madurez">{{ etiquetaMadurez(form().madurezProbatoria) }}</span>
            }
            <app-alerta-actualizacion
              [clase]="claseNormalizada()"
              [cadenciaMeses]="actual.cadenciaMeses ?? null"
              [cadenciaDias]="actual.cadenciaDias ?? null"
              [diasSinActualizacion]="actual.diasSinActualizacion ?? null"
              [alerta]="actual.alertaActualizacion ?? false"
              [fechaUltimaActualizacion]="actual.fechaUltimaActualizacion ?? null"
            />
          </div>
        </header>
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

      <div class="act-bloque">
        <h5>Datos básicos</h5>

        @if (permite('titulo')) {
          <div class="form-field">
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
          <div class="form-field">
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
          <details class="act-plegable">
            <summary>Acuerdo literal original (solo lectura)</summary>
            <p>{{ acuerdoLiteral }}</p>
          </details>
        }

        @if (permite('descripcionActual')) {
          <div class="form-field">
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
          <div class="form-field">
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
              <div class="form-field">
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
              <div class="form-field act-hitos-check">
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

        <div class="act-fuente">
          <h6>Fuente</h6>
          <p class="act-politica" [class.act-politica-suave]="!politicaEfectiva().requiereFuente">
            {{ politicaEfectiva().mensaje }}
          </p>
          @if (permite('fuenteTipo')) {
            <div class="form-field">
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
            <div class="form-field">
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
            <div class="form-field">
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

        @if (campoCadencia(); as campo) {
          <div class="act-cadencia">
            @if (campo === 'cadenciaDias') {
              <div class="form-field">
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
              </div>
            } @else {
              <div class="form-field">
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
              </div>
            }
          </div>
        }

        @if (mostrarClimaEfectivo()) {
          <app-clima-social-selector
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
            [valor]="form().madurezProbatoria"
            [soloLectura]="soloLectura()"
            [id]="'act-madurez'"
            (valorCambio)="form.update((actual) => ({ ...actual, madurezProbatoria: $event }))"
          />
        }

        @if (modo() === 'interno') {
          <div class="form-field">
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

      @if (diff().campos.length > 0) {
        <div class="act-bloque">
          <h5>{{ modo() === 'publico' ? 'Vista previa de la propuesta' : 'Cambios propuestos' }}</h5>
          <app-diff-view [diff]="diff()" />
        </div>
      }

      @if (modo() === 'interno' && mostrarHitosEfectivo() && compromisoId()) {
        <div class="act-bloque">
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
        <div class="act-bloque">
          <app-vinculos-panel
            [compromisoId]="compromisoId()"
            [editable]="!soloLectura()"
            (cambio)="recargar.emit()"
          />
        </div>
      }

      @if (modo() === 'interno' && mostrarIaEfectivo() && compromisoId()) {
        <div class="act-bloque">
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
        <div class="act-acciones">
          <button
            type="button"
            class="button-primary"
            [disabled]="!puedeGuardar()"
            (click)="guardar()"
          >
            {{ guardando() ? 'Guardando…' : modo() === 'publico' ? 'Enviar propuesta' : 'Guardar actualización' }}
          </button>
          @if (fuenteFaltante()) {
            <span class="act-ayuda">Agregue una fuente para habilitar el guardado.</span>
          }
          @if (modo() === 'interno') {
            <span class="act-ayuda">
              Guardado idempotente: el mismo contenido no cambia la fecha ni crea un corte.
            </span>
          }
        </div>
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
      gap: 12px;
    }
    .act-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .act-cabecera-texto {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
    }
    .act-codigo {
      color: var(--blue, #2455a2);
      font-size: 11.5px;
      font-weight: 700;
    }
    .act-clase {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
    }
    .act-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13.5px;
      font-weight: 700;
      flex-basis: 100%;
    }
    .act-badges {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 6px;
    }
    .act-estado {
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
    .act-legado {
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .act-clima,
    .act-madurez {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .act-madurez {
      background: var(--canvas, #f1f4f7);
      color: var(--ink-2, #33475b);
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
    .act-publico-aviso {
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--blue-pale, #e8f0fb);
      color: #23384d;
      font-size: 12px;
      line-height: 1.45;
    }
    .act-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .act-bloque h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .act-bloque h6 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12px;
      font-weight: 700;
    }
    .act-fuente {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px;
      border: 1px dashed var(--line, #dbe3ea);
      border-radius: 8px;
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
    .act-cadencia {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .act-plegable {
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .act-plegable summary {
      cursor: pointer;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      font-weight: 700;
    }
    .act-plegable p {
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
    .act-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    @media (max-width: 640px) {
      .act-cadencia {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ActualizacionFormComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly clase = input.required<ClaseCompromiso | string>();
  readonly compromisoId = input.required<string>();
  readonly modo = input<'interno' | 'publico'>('interno');
  readonly camposPermitidos = input<readonly string[] | null>(null);
  readonly mostrarIa = input<boolean | null>(null);
  readonly mostrarHitos = input<boolean | null>(null);
  readonly tieneHitos = input<boolean | null>(null);
  readonly mostrarVinculos = input<boolean | null>(null);
  readonly mostrarClima = input(true);
  readonly mostrarMadurez = input<boolean | null>(null);
  readonly mostrarCadencia = input(true);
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
  readonly climas = CLIMAS_SOCIALES;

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
  }

  etiquetaClase = etiquetaClase;
  etiquetaEstado = etiquetaEstadoSeguimiento;
  etiquetaClima = etiquetaClima;
  etiquetaMadurez = etiquetaMadurez;
  claseClima = claseClima;
  etiquetaCampo = etiquetaCampo;

  esTerminal(estado: EstadoSeguimiento): boolean {
    return esEstadoTerminal(estado);
  }

  esSustantivo(estado: EstadoSeguimiento): boolean {
    return esEstadoSustantivo(estado);
  }

  claseEstado(estado: EstadoSeguimiento): string {
    switch (estado) {
      case 'cumplido':
        return 'seg-cumplido';
      case 'desestimado':
        return 'seg-desestimado';
      case 'incumplido':
        return 'seg-incumplido';
      case 'en_proceso':
        return 'seg-en-proceso';
      default:
        return 'seg-sin-informacion';
    }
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
      | 'motivoReapertura',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.form.update((actual) => ({ ...actual, [campo]: valor }));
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
