import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { formatearFecha, formatearFechaHora } from '../../shared/formato-fecha';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import {
  FUENTES_TIPO,
  claseDe,
  fuenteTipoDe,
  madurezProbatoriaDe,
  type ClaseCompromiso,
  type FuenteTipo,
  type HitoHistoricoItem,
  type HitoSeguimiento,
  type MadurezProbatoria,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

const ESTADOS_HITO = ['Pendiente', 'Vencido', 'Cumplido', 'Desestimado'] as const;

type FormularioHito = {
  descripcion: string;
  estado: string;
  responsableTexto: string;
  unidad: string;
  madurezProbatoria: MadurezProbatoria | null;
  fuenteTipo: FuenteTipo | null;
  fuenteActualizacion: string;
};

function hitoVacio(): FormularioHito {
  return {
    descripcion: '',
    estado: 'Pendiente',
    responsableTexto: '',
    unidad: '',
    madurezProbatoria: null,
    fuenteTipo: null,
    fuenteActualizacion: '',
  };
}

/**
 * Gestión de hitos y línea de tiempo de estados.
 *
 * En acciones sensibles es el núcleo de la vista: alta, edición de estado,
 * responsable, unidad, madurez probatoria y fuente, baja lógica e historial por
 * hito. Sin fechas de hito (migración 103): la fecha de movimiento es
 * `actualizadoEn`.
 */
@Component({
  selector: 'app-hitos-panel',
  imports: [MadurezProbatoriaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="hitos"
      [class.hitos-compacto]="compacto()"
      aria-label="Hitos del compromiso"
    >
      <header class="hitos-cabecera">
        <div>
          <h4>Hitos</h4>
          @if (!compacto()) {
            <p class="hitos-ayuda">
              Gestión de hitos y trazabilidad de estados. Un hito movido cuenta como movimiento para
              la alerta de cadencia.
            </p>
          }
        </div>
        <button type="button" class="button-secondary" (click)="cargar()">Recargar</button>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando hitos…</p>
      } @else if (hitos().length === 0) {
        <p class="form-hint">Sin hitos registrados.</p>
      } @else {
        <ul class="hitos-lista">
          @for (hito of hitos(); track hito.id) {
            <li class="hito-fila">
              <div class="hito-cabecera">
                <span class="hito-codigo">{{ hito.codigo || 'Hito' }}</span>
                <span class="hito-estado">{{ hito.estado }}</span>
                @if (hito.actualizadoEn) {
                  <small>{{ fechaHora(hito.actualizadoEn) }}</small>
                }
              </div>

              <div class="hito-campos">
                <div class="form-field">
                  <label class="form-label">Descripción</label>
                  <input
                    class="form-input"
                    type="text"
                    [value]="hito.descripcion || ''"
                    [disabled]="!editable() || cambiando() === hito.id"
                    (change)="cambiarDescripcion(hito, $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label">Responsable / área</label>
                  <input
                    class="form-input"
                    type="text"
                    [value]="hito.responsableTexto || hito.unidad || ''"
                    [disabled]="!editable() || cambiando() === hito.id"
                    (change)="cambiarResponsable(hito, $event)"
                  />
                </div>
                <div class="form-field">
                  <label class="form-label">Estado</label>
                  <select
                    class="form-select"
                    [disabled]="!editable() || cambiando() === hito.id"
                    (change)="cambiarEstado(hito, $event)"
                  >
                    @for (estado of estados; track estado) {
                      <option [value]="estado" [selected]="estado === hito.estado">
                        {{ estado }}
                      </option>
                    }
                  </select>
                </div>
                @if (mostrarMadurez()) {
                  <app-madurez-probatoria
                    [valor]="hito.madurezProbatoria"
                    [soloLectura]="!editable()"
                    [id]="'hito-madurez-' + hito.id"
                    (valorCambio)="cambiarMadurez(hito, $event)"
                  />
                }
                <div class="form-field">
                  <label class="form-label">Fuente</label>
                  <input
                    class="form-input"
                    type="text"
                    placeholder="Oficio, relatoría, acta…"
                    [value]="hito.fuenteActualizacion || ''"
                    [disabled]="!editable() || cambiando() === hito.id"
                    (change)="cambiarFuente(hito, $event)"
                  />
                </div>
              </div>

              <div class="hito-acciones">
                <button
                  type="button"
                  class="button-secondary"
                  [attr.aria-expanded]="historialAbiertoDe(hito.id)"
                  (click)="alternarHistorial(hito)"
                >
                  {{ historialAbiertoDe(hito.id) ? 'Ocultar historial' : 'Ver historial' }}
                </button>
                @if (editable()) {
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="cambiando() === hito.id"
                    (click)="proponerIa(hito)"
                  >
                    Proponer con IA
                  </button>
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="cambiando() === hito.id"
                    (click)="iniciarQuitar(hito)"
                  >
                    Anular hito
                  </button>
                }
              </div>

              @if (anulandoId() === hito.id) {
                <div class="hito-anulacion">
                  <div class="form-field">
                    <label class="form-label" [attr.for]="'hito-motivo-' + hito.id">
                      Motivo de anulación
                    </label>
                    <input
                      class="form-input"
                      type="text"
                      [id]="'hito-motivo-' + hito.id"
                      placeholder="Ej. Hito duplicado o reemplazado"
                      [value]="motivoAnulacion()"
                      (input)="motivoAnulacion.set(valorDe($event))"
                    />
                  </div>
                  <div class="hito-acciones">
                    <button
                      type="button"
                      class="button-primary"
                      [disabled]="guardando()"
                      (click)="confirmarQuitar(hito)"
                    >
                      {{ guardando() ? 'Anulando…' : 'Confirmar anulación' }}
                    </button>
                    <button type="button" class="button-secondary" (click)="cancelarQuitar()">
                      Cancelar
                    </button>
                  </div>
                </div>
              }

              @if (historialAbiertoDe(hito.id)) {
                <ol class="hito-historial">
                  @for (item of historialDe(hito.id); track item.id) {
                    <li>
                      <strong>{{ item.estado || '—' }}</strong>
                      @if (item.observacion) {
                        <span> · {{ item.observacion }}</span>
                      }
                      <small>
                        {{ fechaHora(item.registradoEn) }}
                        @if (item.registradoPorNombre) {
                          · {{ item.registradoPorNombre }}
                        }
                        @if (item.madurezProbatoria) {
                          · {{ item.madurezProbatoria }}
                        }
                        @if (item.fuenteActualizacion) {
                          · {{ item.fuenteActualizacion }}
                        }
                      </small>
                    </li>
                  } @empty {
                    <li class="form-hint">Sin movimientos registrados.</li>
                  }
                </ol>
              }
            </li>
          }
        </ul>
      }

      @if (editable() && !compacto()) {
        <div class="hito-nuevo">
          <h5>Nuevo hito</h5>
          <div class="hito-campos">
            <div class="form-field hito-ancho">
              <label class="form-label" for="hito-nuevo-descripcion">Descripción</label>
              <textarea
                id="hito-nuevo-descripcion"
                class="form-textarea"
                rows="2"
                [value]="nuevo().descripcion"
                (input)="actualizarNuevo('descripcion', $event)"
              ></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="hito-nuevo-responsable">Responsable / área</label>
              <input
                id="hito-nuevo-responsable"
                class="form-input"
                type="text"
                [value]="nuevo().responsableTexto"
                (input)="actualizarNuevo('responsableTexto', $event)"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="hito-nuevo-estado">Estado</label>
              <select
                id="hito-nuevo-estado"
                class="form-select"
                [value]="nuevo().estado"
                (change)="actualizarNuevo('estado', $event)"
              >
                @for (estado of estados; track estado) {
                  <option [value]="estado" [selected]="estado === nuevo().estado">
                    {{ estado }}
                  </option>
                }
              </select>
            </div>
            @if (mostrarMadurez()) {
              <app-madurez-probatoria
                [valor]="nuevo().madurezProbatoria"
                [id]="'hito-nuevo-madurez'"
                (valorCambio)="nuevo.update((actual) => ({ ...actual, madurezProbatoria: $event }))"
              />
            }
            <div class="form-field">
              <label class="form-label" for="hito-nuevo-fuente-tipo">Tipo de fuente</label>
              <select
                id="hito-nuevo-fuente-tipo"
                class="form-select"
                [value]="nuevo().fuenteTipo || ''"
                (change)="actualizarFuenteTipo($event)"
              >
                <option value="">Sin tipo</option>
                @for (opcion of fuentesTipo; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === nuevo().fuenteTipo">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="hito-nuevo-fuente">Fuente</label>
              <input
                id="hito-nuevo-fuente"
                class="form-input"
                type="text"
                [value]="nuevo().fuenteActualizacion"
                (input)="actualizarNuevo('fuenteActualizacion', $event)"
              />
            </div>
          </div>
          <button
            type="button"
            class="button-primary"
            [disabled]="guardando() || !nuevo().descripcion.trim()"
            (click)="agregar()"
          >
            {{ guardando() ? 'Agregando…' : 'Agregar hito' }}
          </button>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .hitos {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .hitos-compacto {
      gap: 8px;
    }
    .hitos-compacto .hito-fila {
      padding: 8px;
    }
    .hitos-compacto .hito-campos {
      gap: 6px;
    }
    .hitos-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .hitos-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .hitos-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .hitos-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .hito-fila {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .hito-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
    }
    .hito-codigo {
      color: var(--blue, #2455a2);
      font-size: 11.5px;
      font-weight: 700;
    }
    .hito-estado {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--canvas, #f1f4f7);
      color: var(--ink-2, #33475b);
      font-size: 11px;
      font-weight: 700;
    }
    .hito-cabecera small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .hito-campos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .hito-ancho {
      grid-column: 1 / -1;
    }
    .hito-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .hito-anulacion {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .hito-historial {
      margin: 0;
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: var(--ink-2, #33475b);
    }
    .hito-historial small {
      display: block;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .hito-nuevo {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .hito-nuevo h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    @media (max-width: 640px) {
      .hito-campos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class HitosPanelComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly clase = input<ClaseCompromiso | string>('compromiso');
  readonly editable = input(false);
  readonly mostrarMadurez = input(false);
  /** Variante compacta para filas expandibles: sin ayuda ni alta de hito. */
  readonly compacto = input(false);
  readonly cambio = output<void>();
  readonly iaHito = output<HitoSeguimiento>();

  readonly estados = ESTADOS_HITO;
  readonly fuentesTipo = FUENTES_TIPO;

  readonly hitos = signal<readonly HitoSeguimiento[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly cambiando = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly nuevo = signal<FormularioHito>(hitoVacio());
  readonly historialAbierto = signal<ReadonlySet<string>>(new Set());
  readonly historial = signal<Record<string, HitoHistoricoItem[]>>({});
  readonly anulandoId = signal<string | null>(null);
  readonly motivoAnulacion = signal('');

  private ultimoId = '';

  readonly claseNormalizada = () => claseDe(this.clase());

  private nuevoHitoVacio(): FormularioHito {
    return {
      ...hitoVacio(),
      madurezProbatoria: this.claseNormalizada() === 'accion_sensible' ? 'verbal' : null,
    };
  }

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => {
        this.historialAbierto.set(new Set());
        this.historial.set({});
        this.anulandoId.set(null);
        this.motivoAnulacion.set('');
        this.nuevo.set(this.nuevoHitoVacio());
        void this.cargar();
      });
    });
  }

  fechaHora(valor: string | null): string {
    return formatearFechaHora(valor);
  }

  fecha(valor: string | null): string {
    return formatearFecha(valor);
  }

  historialAbiertoDe(id: string): boolean {
    return this.historialAbierto().has(id);
  }

  historialDe(id: string): readonly HitoHistoricoItem[] {
    return this.historial()[id] ?? [];
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  actualizarNuevo(campo: 'descripcion' | 'responsableTexto' | 'estado' | 'fuenteActualizacion', evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.nuevo.update((actual) => ({ ...actual, [campo]: valor }));
  }

  actualizarFuenteTipo(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.nuevo.update((actual) => ({ ...actual, fuenteTipo: fuenteTipoDe(valor) }));
  }

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.hitos.set(await this.servicio.listarHitos(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar los hitos.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async agregar(): Promise<void> {
    if (this.guardando()) return;
    const form = this.nuevo();
    const descripcion = form.descripcion.trim();
    if (!descripcion) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.crearHito(this.compromisoId(), {
        descripcion,
        estado: form.estado,
        responsableTexto: form.responsableTexto.trim() || null,
        unidad: form.unidad.trim() || null,
        madurezProbatoria:
          form.madurezProbatoria ??
          (this.claseNormalizada() === 'accion_sensible' ? 'verbal' : null),
        fuenteTipo: form.fuenteTipo,
        fuenteActualizacion: form.fuenteActualizacion.trim() || null,
      });
      this.nuevo.set(this.nuevoHitoVacio());
      this.aviso.set('Hito registrado.');
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar el hito.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async cambiarEstado(hito: HitoSeguimiento, evento: Event): Promise<void> {
    const estado = (evento.target as HTMLSelectElement).value;
    if (estado === hito.estado) return;
    await this.actualizar(hito, { estado });
  }

  async cambiarResponsable(hito: HitoSeguimiento, evento: Event): Promise<void> {
    const responsableTexto = (evento.target as HTMLInputElement).value.trim();
    if (responsableTexto === (hito.responsableTexto ?? '')) return;
    await this.actualizar(hito, { responsableTexto: responsableTexto || null });
  }

  async cambiarDescripcion(hito: HitoSeguimiento, evento: Event): Promise<void> {
    const descripcion = (evento.target as HTMLInputElement).value.trim();
    if (!descripcion || descripcion === (hito.descripcion ?? '')) return;
    await this.actualizar(hito, { descripcion });
  }

  async cambiarFuente(hito: HitoSeguimiento, evento: Event): Promise<void> {
    const fuenteActualizacion = (evento.target as HTMLInputElement).value.trim();
    if (fuenteActualizacion === (hito.fuenteActualizacion ?? '')) return;
    await this.actualizar(hito, { fuenteActualizacion: fuenteActualizacion || null });
  }

  async cambiarMadurez(hito: HitoSeguimiento, madurez: MadurezProbatoria | null): Promise<void> {
    if (madurez === hito.madurezProbatoria) return;
    await this.actualizar(hito, { madurezProbatoria: madurez });
  }

  proponerIa(hito: HitoSeguimiento): void {
    this.iaHito.emit(hito);
  }

  iniciarQuitar(hito: HitoSeguimiento): void {
    this.anulandoId.set(hito.id);
    this.motivoAnulacion.set('');
    this.error.set(null);
    this.aviso.set(null);
  }

  cancelarQuitar(): void {
    this.anulandoId.set(null);
    this.motivoAnulacion.set('');
  }

  async confirmarQuitar(hito: HitoSeguimiento): Promise<void> {
    if (this.guardando()) return;
    const motivo = this.motivoAnulacion().trim();
    if (!motivo) {
      this.error.set('Indique el motivo de la anulación del hito.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.eliminarHito(this.compromisoId(), hito.id, motivo);
      this.anulandoId.set(null);
      this.motivoAnulacion.set('');
      this.aviso.set('Hito anulado.');
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo anular el hito.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async alternarHistorial(hito: HitoSeguimiento): Promise<void> {
    const abierto = this.historialAbierto().has(hito.id);
    this.historialAbierto.update((actual) => {
      const siguiente = new Set(actual);
      if (abierto) siguiente.delete(hito.id);
      else siguiente.add(hito.id);
      return siguiente;
    });
    if (abierto) return;
    try {
      const items = await this.servicio.historicoHito(this.compromisoId(), hito.id);
      this.historial.update((actual) => ({ ...actual, [hito.id]: items }));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo cargar el historial del hito.').message);
    }
  }

  private async actualizar(
    hito: HitoSeguimiento,
    cuerpo: {
      descripcion?: string;
      estado?: string;
      responsableTexto?: string | null;
      madurezProbatoria?: MadurezProbatoria | null;
      fuenteActualizacion?: string | null;
    },
  ): Promise<void> {
    if (!this.editable()) return;
    this.cambiando.set(hito.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.actualizarHito(this.compromisoId(), hito.id, cuerpo);
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo actualizar el hito.').message);
    } finally {
      this.cambiando.set(null);
    }
  }
}
