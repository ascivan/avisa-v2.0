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
import {
  ESTADOS_CONSENTIMIENTO,
  ESTADOS_SESION_MEDIACION,
  claseEstadoConsentimiento,
  estadoConsentimientoDe,
  estadoSesionMediacionDe,
  etiquetaEstadoConsentimiento,
  etiquetaEstadoSesionMediacion,
  participacionDeSesion,
  participacionSimetrica,
  type AcuerdoSesion,
  type ConsentimientoArea,
  type EstadoConsentimiento,
  type PosicionArea,
  type SesionMediacion,
} from './seguimiento.mapeo';
import { SeguimientoService, type CuerpoSesionMediacion } from './seguimiento.service';

function separarLista(texto: string): string[] {
  return texto
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function posicionVacia(): PosicionArea {
  return { areaId: null, area: '', posicion: '', restriccion: '', fuente: null, fecha: null };
}

function acuerdoVacio(): AcuerdoSesion {
  return { id: null, descripcion: '', sintesis: '', responsable: null, fecha: null, estado: 'propuesto' };
}

function consentimientoVacio(): ConsentimientoArea {
  return { areaId: null, area: '', estado: 'pendiente', nota: '', fecha: null };
}

/**
 * Convocatoria y sesión de mediación con diálogo simétrico.
 *
 * Registra fecha, hora, lugar/enlace, agenda, convocados y asistentes; la ronda
 * de posiciones y restricciones por área; los acuerdos de sesión; y el
 * consentimiento/validación por área antes de consolidar. Muestra un indicador
 * de participación simétrica (convocados vs. asistentes).
 */
@Component({
  selector: 'app-sesion-mediacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sesion" aria-label="Sesión de mediación">
      <header class="sesion-cabecera">
        <div>
          <h4>Sesión de mediación</h4>
          <p class="sesion-ayuda">
            Convocatoria, posiciones y restricciones por área, acuerdos y consentimiento antes de
            consolidar. La participación simétrica compara convocados con asistentes.
          </p>
        </div>
        <button type="button" class="button-secondary" (click)="cargar()">Recargar</button>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (!soloLectura()) {
        <div class="panel-bloque">
          <h5>Nueva convocatoria / sesión</h5>
          <div class="form-grid">
            <div class="form-field sesion-ancho">
              <label class="form-label" for="sesion-titulo">Título de la sesión</label>
              <input
                id="sesion-titulo"
                class="form-input"
                type="text"
                placeholder="Sesión de mediación"
                [value]="titulo()"
                (input)="titulo.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="sesion-fecha">Fecha</label>
              <input
                id="sesion-fecha"
                class="form-input"
                type="date"
                [value]="fecha()"
                (input)="fecha.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="sesion-hora">Hora</label>
              <input
                id="sesion-hora"
                class="form-input"
                type="time"
                [value]="hora()"
                (input)="hora.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="sesion-lugar">Lugar</label>
              <input
                id="sesion-lugar"
                class="form-input"
                type="text"
                placeholder="Sala / sede"
                [value]="lugar()"
                (input)="lugar.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="sesion-enlace">Enlace de reunión</label>
              <input
                id="sesion-enlace"
                class="form-input"
                type="url"
                placeholder="https://…"
                [value]="enlace()"
                (input)="enlace.set(valorDe($event))"
              />
            </div>
            <div class="form-field sesion-ancho">
              <label class="form-label" for="sesion-agenda">Agenda</label>
              <textarea
                id="sesion-agenda"
                class="form-textarea"
                rows="2"
                placeholder="Puntos de la sesión…"
                [value]="agenda()"
                (input)="agenda.set(valorDe($event))"
              ></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="sesion-convocados">Convocados (uno por línea)</label>
              <textarea
                id="sesion-convocados"
                class="form-textarea"
                rows="2"
                placeholder="DCI&#10;DAM"
                [value]="convocadosTexto()"
                (input)="convocadosTexto.set(valorDe($event))"
              ></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="sesion-asistentes">Asistentes (uno por línea)</label>
              <textarea
                id="sesion-asistentes"
                class="form-textarea"
                rows="2"
                placeholder="DCI&#10;DAM"
                [value]="asistentesTexto()"
                (input)="asistentesTexto.set(valorDe($event))"
              ></textarea>
            </div>
          </div>

          <div class="participacion" [class.participacion-ok]="participacionFormulario().simetrica">
            <strong>{{ participacionFormulario().etiqueta }}</strong>
            <small>
              Convocados: {{ participacionFormulario().convocados }} · Asistentes:
              {{ participacionFormulario().asistentes }}
            </small>
          </div>

          <div class="sesion-subbloque">
            <h6>Posiciones y restricciones por área</h6>
            @for (posicion of posiciones(); track $index) {
              <div class="sesion-fila">
                <div class="form-field">
                  <label class="form-label" [attr.for]="'pos-area-' + $index">Área</label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'pos-area-' + $index"
                    placeholder="DCI"
                    [value]="posicion.area ?? ''"
                    (input)="actualizarPosicion($index, 'area', $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" [attr.for]="'pos-posicion-' + $index">Posición</label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'pos-posicion-' + $index"
                    [value]="posicion.posicion ?? ''"
                    (input)="actualizarPosicion($index, 'posicion', $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" [attr.for]="'pos-restriccion-' + $index">
                    Restricción
                  </label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'pos-restriccion-' + $index"
                    [value]="posicion.restriccion ?? ''"
                    (input)="actualizarPosicion($index, 'restriccion', $event)"
                  />
                </div>
                <button
                  type="button"
                  class="button-secondary"
                  (click)="quitarPosicion($index)"
                >
                  Quitar
                </button>
              </div>
            }
            <button type="button" class="button-secondary" (click)="agregarPosicion()">
              Añadir posición
            </button>
          </div>

          <div class="sesion-subbloque">
            <h6>Acuerdos de sesión</h6>
            @for (acuerdo of acuerdos(); track $index) {
              <div class="sesion-fila">
                <div class="form-field">
                  <label class="form-label" [attr.for]="'acuerdo-desc-' + $index">Acuerdo</label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'acuerdo-desc-' + $index"
                    [value]="acuerdo.descripcion"
                    (input)="actualizarAcuerdo($index, 'descripcion', $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" [attr.for]="'acuerdo-sintesis-' + $index">
                    Síntesis
                  </label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'acuerdo-sintesis-' + $index"
                    [value]="acuerdo.sintesis ?? ''"
                    (input)="actualizarAcuerdo($index, 'sintesis', $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" [attr.for]="'acuerdo-estado-' + $index">Estado</label>
                  <select
                    class="form-select"
                    [id]="'acuerdo-estado-' + $index"
                    [value]="acuerdo.estado ?? 'propuesto'"
                    (change)="actualizarAcuerdoEstado($index, $event)"
                  >
                    <option value="propuesto" [selected]="acuerdo.estado === 'propuesto'">
                      Propuesto
                    </option>
                    <option value="acordado" [selected]="acuerdo.estado === 'acordado'">
                      Acordado
                    </option>
                    <option value="rechazado" [selected]="acuerdo.estado === 'rechazado'">
                      Rechazado
                    </option>
                  </select>
                </div>
                <button type="button" class="button-secondary" (click)="quitarAcuerdo($index)">
                  Quitar
                </button>
              </div>
            }
            <button type="button" class="button-secondary" (click)="agregarAcuerdo()">
              Añadir acuerdo
            </button>
          </div>

          <div class="sesion-subbloque">
            <h6>Consentimiento / validación por área</h6>
            @for (consentimiento of consentimientos(); track $index) {
              <div class="sesion-fila">
                <div class="form-field">
                  <label class="form-label" [attr.for]="'cons-area-' + $index">Área</label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'cons-area-' + $index"
                    [value]="consentimiento.area ?? ''"
                    (input)="actualizarConsentimientoForm($index, 'area', $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label" [attr.for]="'cons-estado-' + $index">Estado</label>
                  <select
                    class="form-select"
                    [id]="'cons-estado-' + $index"
                    [value]="consentimiento.estado"
                    (change)="actualizarConsentimientoEstado($index, $event)"
                  >
                    @for (opcion of estadosConsentimiento; track opcion.valor) {
                      <option
                        [value]="opcion.valor"
                        [selected]="opcion.valor === consentimiento.estado"
                      >
                        {{ opcion.etiqueta }}
                      </option>
                    }
                  </select>
                </div>
                <div class="form-field">
                  <label class="form-label" [attr.for]="'cons-nota-' + $index">Nota</label>
                  <input
                    class="form-input"
                    type="text"
                    [id]="'cons-nota-' + $index"
                    [value]="consentimiento.nota ?? ''"
                    (input)="actualizarConsentimientoForm($index, 'nota', $event)"
                  />
                </div>
                <button
                  type="button"
                  class="button-secondary"
                  (click)="quitarConsentimientoForm($index)"
                >
                  Quitar
                </button>
              </div>
            }
            <button type="button" class="button-secondary" (click)="agregarConsentimiento()">
              Añadir consentimiento
            </button>
          </div>

          <div class="sesion-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando() || !fecha().trim()"
              (click)="crear()"
            >
              {{ guardando() ? 'Registrando…' : 'Registrar sesión' }}
            </button>
          </div>
        </div>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando sesiones de mediación…</p>
      } @else if (sesiones().length === 0) {
        <p class="form-hint">Sin sesiones de mediación registradas.</p>
      } @else {
        <ul class="sesion-lista">
          @for (sesion of sesiones(); track sesion.id) {
            <li class="sesion-item">
              <header class="sesion-item-cabecera">
                <strong>
                  {{ sesion.titulo || 'Sesión de mediación' }} ·
                  {{ fechaTexto(sesion.fecha) }} {{ sesion.hora || '' }}
                </strong>
                <span class="sesion-estado">{{ etiquetaEstado(sesion.estado) }}</span>
              </header>
              @if (sesion.lugar || sesion.enlace) {
                <div class="sesion-meta">
                  @if (sesion.lugar) {
                    <span>Lugar: {{ sesion.lugar }}</span>
                  }
                  @if (sesion.enlace) {
                    <a [href]="sesion.enlace" target="_blank" rel="noopener">Enlace de reunión</a>
                  }
                </div>
              }
              @if (sesion.agenda) {
                <p class="sesion-agenda">{{ sesion.agenda }}</p>
              }
              <div
                class="participacion"
                [class.participacion-ok]="participacionDe(sesion).simetrica"
              >
                <strong>{{ participacionDe(sesion).etiqueta }}</strong>
                <small>Convocados: {{ sesion.convocados.join(', ') || '—' }}</small>
                <small>Asistentes: {{ sesion.asistentes.join(', ') || '—' }}</small>
              </div>

              @if (sesion.posiciones.length > 0) {
                <div class="sesion-detalle">
                  <span class="sesion-etiqueta">Posiciones por área</span>
                  <ul>
                    @for (posicion of sesion.posiciones; track $index) {
                      <li>
                        <strong>{{ posicion.area || 'Área' }}</strong>
                        <span>{{ posicion.posicion || '—' }}</span>
                        @if (posicion.restriccion) {
                          <small>Restricción: {{ posicion.restriccion }}</small>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }

              @if (sesion.acuerdos.length > 0) {
                <div class="sesion-detalle">
                  <span class="sesion-etiqueta">Acuerdos</span>
                  <ul>
                    @for (acuerdo of sesion.acuerdos; track $index) {
                      <li>
                        <span>{{ acuerdo.descripcion }}</span>
                        @if (acuerdo.sintesis) {
                          <small>Síntesis: {{ acuerdo.sintesis }}</small>
                        }
                        @if (acuerdo.estado) {
                          <small>Estado: {{ acuerdo.estado }}</small>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }

              @if (sesion.consentimientos.length > 0) {
                <div class="sesion-detalle">
                  <span class="sesion-etiqueta">Consentimiento por área</span>
                  <ul>
                    @for (consentimiento of sesion.consentimientos; track $index) {
                      <li class="sesion-consentimiento">
                        <strong>{{ consentimiento.area || 'Área' }}</strong>
                        @if (soloLectura()) {
                          <span [class]="'consentimiento-badge ' + claseConsentimiento(consentimiento.estado)">
                            {{ etiquetaConsentimiento(consentimiento.estado) }}
                          </span>
                        } @else {
                          <select
                            class="form-select"
                            [value]="consentimiento.estado"
                            [attr.aria-label]="'Consentimiento de ' + (consentimiento.area || 'área')"
                            (change)="actualizarConsentimiento(sesion, $index, $event)"
                          >
                            @for (opcion of estadosConsentimiento; track opcion.valor) {
                              <option
                                [value]="opcion.valor"
                                [selected]="opcion.valor === consentimiento.estado"
                              >
                                {{ opcion.etiqueta }}
                              </option>
                            }
                          </select>
                        }
                        @if (consentimiento.nota) {
                          <small>{{ consentimiento.nota }}</small>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .sesion {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .sesion-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .sesion-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .sesion-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .panel-bloque {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .panel-bloque h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .sesion-ancho {
      grid-column: 1 / -1;
    }
    .sesion-subbloque {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 8px;
      border-top: 1px solid var(--line, #dbe3ea);
    }
    .sesion-subbloque h6 {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      font-weight: 700;
    }
    .sesion-fila {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
    }
    .sesion-fila .form-field {
      flex: 1 1 140px;
    }
    .sesion-acciones {
      display: flex;
      justify-content: flex-end;
    }
    .participacion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 10px;
      border: 1px solid #e6b8b0;
      border-radius: 8px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 12px;
    }
    .participacion-ok {
      border-color: #b9dcc6;
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .participacion small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .sesion-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .sesion-item {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .sesion-item-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }
    .sesion-item-cabecera strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .sesion-estado {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
    }
    .sesion-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }
    .sesion-meta a {
      color: var(--blue, #2455a2);
    }
    .sesion-agenda {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
    }
    .sesion-detalle {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .sesion-etiqueta {
      color: var(--muted, #5d6d7c);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .sesion-detalle ul {
      margin: 0;
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
    }
    .sesion-detalle li {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
    }
    .sesion-detalle small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .sesion-consentimiento select {
      max-width: 160px;
    }
    .consentimiento-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .consentimiento-confirmado {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .consentimiento-reservas {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .consentimiento-rechazado {
      background: #fdeceb;
      color: #a3402f;
    }
    .consentimiento-pendiente {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    @media (max-width: 640px) {
      .sesion-fila {
        flex-direction: column;
        align-items: stretch;
      }
    }
  `,
})
export class SesionMediacionComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly conflictoId = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly cargarAlIniciar = input(true);

  readonly cambio = output<void>();
  readonly sesionCreada = output<SesionMediacion>();

  readonly sesiones = signal<readonly SesionMediacion[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly titulo = signal('');
  readonly fecha = signal(new Date().toISOString().slice(0, 10));
  readonly hora = signal('');
  readonly lugar = signal('');
  readonly enlace = signal('');
  readonly agenda = signal('');
  readonly convocadosTexto = signal('');
  readonly asistentesTexto = signal('');
  readonly posiciones = signal<readonly PosicionArea[]>([posicionVacia()]);
  readonly acuerdos = signal<readonly AcuerdoSesion[]>([acuerdoVacio()]);
  readonly consentimientos = signal<readonly ConsentimientoArea[]>([consentimientoVacio()]);

  readonly estadosConsentimiento = ESTADOS_CONSENTIMIENTO;
  readonly estadosSesion = ESTADOS_SESION_MEDIACION;

  readonly participacionFormulario = computed(() =>
    participacionSimetrica({
      convocados: separarLista(this.convocadosTexto()),
      asistentes: separarLista(this.asistentesTexto()),
    }),
  );

  private ultimoId = '';

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      const cargar = this.cargarAlIniciar();
      if (!id || !cargar || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  fechaTexto = formatearFecha;
  etiquetaEstado = etiquetaEstadoSesionMediacion;
  etiquetaConsentimiento = etiquetaEstadoConsentimiento;
  claseConsentimiento = claseEstadoConsentimiento;

  participacionDe(sesion: SesionMediacion) {
    return participacionDeSesion(sesion);
  }

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.sesiones.set(await this.servicio.listarSesionesMediacion(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar las sesiones de mediación.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  agregarPosicion(): void {
    this.posiciones.update((actual) => [...actual, posicionVacia()]);
  }

  quitarPosicion(indice: number): void {
    this.posiciones.update((actual) => actual.filter((_, i) => i !== indice));
  }

  actualizarPosicion(
    indice: number,
    campo: 'area' | 'posicion' | 'restriccion' | 'fuente' | 'fecha',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.posiciones.update((actual) =>
      actual.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)),
    );
  }

  agregarAcuerdo(): void {
    this.acuerdos.update((actual) => [...actual, acuerdoVacio()]);
  }

  quitarAcuerdo(indice: number): void {
    this.acuerdos.update((actual) => actual.filter((_, i) => i !== indice));
  }

  actualizarAcuerdo(
    indice: number,
    campo: 'descripcion' | 'sintesis' | 'fecha' | 'estado',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.acuerdos.update((actual) =>
      actual.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)),
    );
  }

  actualizarAcuerdoEstado(indice: number, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.acuerdos.update((actual) =>
      actual.map((item, i) => (i === indice ? { ...item, estado: valor } : item)),
    );
  }

  agregarConsentimiento(): void {
    this.consentimientos.update((actual) => [...actual, consentimientoVacio()]);
  }

  quitarConsentimientoForm(indice: number): void {
    this.consentimientos.update((actual) => actual.filter((_, i) => i !== indice));
  }

  actualizarConsentimientoForm(
    indice: number,
    campo: 'area' | 'nota' | 'fecha',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.consentimientos.update((actual) =>
      actual.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)),
    );
  }

  actualizarConsentimientoEstado(indice: number, evento: Event): void {
    const estado = estadoConsentimientoDe((evento.target as HTMLSelectElement).value);
    this.consentimientos.update((actual) =>
      actual.map((item, i) => (i === indice ? { ...item, estado } : item)),
    );
  }

  async crear(): Promise<void> {
    if (this.guardando()) return;
    if (!this.fecha().trim()) {
      this.error.set('Indique la fecha de la sesión.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creada = await this.servicio.crearSesionMediacion(
        this.compromisoId(),
        this.cuerpoDeFormulario(),
      );
      this.sesiones.update((actual) => [creada, ...actual]);
      this.aviso.set('Sesión de mediación registrada.');
      this.limpiarFormulario();
      this.sesionCreada.emit(creada);
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar la sesión de mediación.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async actualizarConsentimiento(
    sesion: SesionMediacion,
    indice: number,
    evento: Event,
  ): Promise<void> {
    const estado = estadoConsentimientoDe((evento.target as HTMLSelectElement).value);
    const consentimiento = sesion.consentimientos[indice];
    if (!consentimiento) return;
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.servicio.registrarConsentimientoSesion(
        this.compromisoId(),
        sesion.id,
        {
          areaId: consentimiento.areaId,
          areaTexto: consentimiento.area,
          estado,
          nota: consentimiento.nota,
        },
      );
      this.sesiones.update((actual) =>
        actual.map((item) =>
          item.id === sesion.id
            ? {
                ...item,
                consentimientos: item.consentimientos.map((c, i) =>
                  i === indice ? actualizado : c,
                ),
              }
            : item,
        ),
      );
      this.aviso.set('Consentimiento actualizado.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo actualizar el consentimiento.').message);
    }
  }

  private cuerpoDeFormulario(): CuerpoSesionMediacion {
    const convocados = separarLista(this.convocadosTexto());
    const asistentes = separarLista(this.asistentesTexto());
    const nombres = Array.from(new Set([...convocados, ...asistentes]));
    const participantes = nombres.map((nombre) => ({
      nombre,
      asistio: asistentes.includes(nombre),
    }));
    const fechaBase = this.fecha().trim();
    const hora = this.hora().trim();
    const fecha = fechaBase ? (hora ? `${fechaBase}T${hora}:00` : fechaBase) : null;
    const posiciones = this.posiciones()
      .filter((item) => (item.posicion ?? '').trim() && (item.area ?? '').trim())
      .map((item) => ({
        areaId: item.areaId,
        areaTexto: (item.area ?? '').trim() || null,
        posicion: (item.posicion ?? '').trim(),
        restriccion: (item.restriccion ?? '').trim() || null,
        fuente: (item.fuente ?? '').trim() || null,
      }));
    const acuerdos = this.acuerdos()
      .filter((item) => item.descripcion.trim())
      .map((item) => ({
        descripcion: item.descripcion.trim(),
        sintesis: (item.sintesis ?? '').trim() || null,
        estado: (item.estado ?? 'propuesto').trim() || 'propuesto',
        conflictoId: this.conflictoId(),
      }));
    const consentimientos = this.consentimientos()
      .filter((item) => (item.area ?? '').trim())
      .map((item) => ({
        areaId: item.areaId,
        areaTexto: (item.area ?? '').trim() || null,
        estado: item.estado,
        nota: (item.nota ?? '').trim() || null,
      }));
    return {
      conflictoId: this.conflictoId(),
      titulo: this.titulo().trim() || null,
      fecha,
      lugar: this.lugar().trim() || null,
      agenda: this.agenda().trim() || null,
      enlaceReunion: this.enlace().trim() || null,
      participantes,
      estado: 'convocada',
      posiciones,
      acuerdos,
      consentimientos,
    };
  }

  private limpiarFormulario(): void {
    this.titulo.set('');
    this.fecha.set(new Date().toISOString().slice(0, 10));
    this.hora.set('');
    this.lugar.set('');
    this.enlace.set('');
    this.agenda.set('');
    this.convocadosTexto.set('');
    this.asistentesTexto.set('');
    this.posiciones.set([posicionVacia()]);
    this.acuerdos.set([acuerdoVacio()]);
    this.consentimientos.set([consentimientoVacio()]);
  }
}
