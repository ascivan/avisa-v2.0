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
import { CampoInlineComponent } from '../../shared/ui/campo-inline.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  HistorialPuntosComponent,
  type VersionHistorial,
} from '../compromisos/historial-puntos.component';
import {
  claseDe,
  type ClaseCompromiso,
  type HitoHistoricoItem,
  type HitoSeguimiento,
  type MadurezProbatoria,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

const ESTADOS_HITO = ['Pendiente', 'Vencido', 'Cumplido', 'Desestimado'] as const;

type FormularioHito = {
  descripcion: string;
  estado: string;
};

function hitoVacio(): FormularioHito {
  return {
    descripcion: '',
    estado: 'Pendiente',
  };
}

/**
 * Gestión de hitos y línea de tiempo de estados.
 *
 * En acciones sensibles es el núcleo de la vista: alta, edición de estado,
 * descripción editable con versiones (puntitos), baja lógica e historial por
 * hito. Sin fechas de hito (migración 103): la fecha de movimiento es
 * `actualizadoEn`.
 */
@Component({
  selector: 'app-hitos-panel',
  imports: [
    CampoInlineComponent,
    HistorialPuntosComponent,
    IconoComponent,
  ],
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
          @for (hito of hitos(); track hito.id; let i = $index) {
            <li class="hito-fila">
              <span class="hito-numero">#{{ numeroHito(hito, i) }}</span>

              <div class="hito-descripcion">
                @if (versionesHito(hito).length > 1) {
                  <app-historial-puntos
                    [versiones]="versionesHito(hito)"
                    titulo="Versiones"
                  />
                }
                <app-campo-inline
                  etiqueta="Descripción"
                  tipo="textarea"
                  [valor]="hitoEditando() === hito.id ? hitoBorrador() : (hito.descripcion || '')"
                  [editable]="editable() && cambiando() !== hito.id"
                  [editando]="hitoEditando() === hito.id"
                  [guardando]="hitoGuardando()"
                  [error]="hitoEditando() === hito.id ? hitoError() : null"
                  (iniciar)="iniciarEdicionDescripcion(hito)"
                  (valorCambio)="hitoBorrador.set($event)"
                  (guardar)="guardarDescripcion(hito)"
                  (cancelar)="cancelarEdicionDescripcion()"
                >
                  {{ hito.descripcion || '—' }}
                </app-campo-inline>
              </div>

              <select
                class="form-select hito-estado"
                [attr.aria-label]="'Estado del hito ' + numeroHito(hito, i)"
                [disabled]="!editable() || cambiando() === hito.id"
                (change)="cambiarEstado(hito, $event)"
              >
                @for (estado of estados; track estado) {
                  <option [value]="estado" [selected]="estado === hito.estado">
                    {{ estado }}
                  </option>
                }
              </select>

              @if (editable()) {
                <button
                  type="button"
                  class="icon-button hito-eliminar"
                  [attr.aria-label]="'Anular hito ' + numeroHito(hito, i)"
                  title="Anular hito"
                  [disabled]="cambiando() === hito.id"
                  (click)="iniciarQuitar(hito)"
                >
                  <app-icono nombre="papelera" [tamano]="16" />
                </button>
              }
            </li>

            @if (anulandoId() === hito.id) {
              <li class="hito-anulacion">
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
              </li>
            }
          }
        </ul>
      }

      @if (editable() && !compacto()) {
        <div class="hito-fila hito-nuevo">
          <span class="hito-numero">#</span>
          <div class="hito-descripcion">
            <textarea
              id="hito-nuevo-descripcion"
              class="form-textarea"
              rows="1"
              placeholder="Descripción del nuevo hito"
              aria-label="Descripción del nuevo hito"
              [value]="nuevo().descripcion"
              (input)="actualizarNuevo('descripcion', $event)"
            ></textarea>
          </div>
          <select
            id="hito-nuevo-estado"
            class="form-select hito-estado"
            aria-label="Estado del nuevo hito"
            [value]="nuevo().estado"
            (change)="actualizarNuevo('estado', $event)"
          >
            @for (estado of estados; track estado) {
              <option [value]="estado" [selected]="estado === nuevo().estado">
                {{ estado }}
              </option>
            }
          </select>
          <button
            type="button"
            class="icon-button hito-agregar"
            aria-label="Agregar hito"
            title="Agregar hito"
            [disabled]="guardando() || !nuevo().descripcion.trim()"
            (click)="agregar()"
          >
            <app-icono nombre="check" [tamano]="16" />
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
    }
    .hito-fila {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      gap: 8px;
      align-items: start;
      padding: 6px 0;
      border-bottom: 1px solid var(--line, #dbe3ea);
      font-size: 12px;
    }
    .hito-numero {
      padding-top: 2px;
      color: var(--blue, #2455a2);
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .hito-descripcion {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .hito-estado {
      height: 26px;
      padding: 0 6px;
      font-size: 12px;
    }
    .hito-eliminar {
      color: var(--muted, #5d6d7c);
    }
    .hito-eliminar:hover {
      color: var(--red, #ad4d46);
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
    .hito-nuevo {
      padding: 6px 0;
      border-bottom: 1px solid var(--line, #dbe3ea);
    }
    @media (max-width: 640px) {
      .hito-fila {
        grid-template-columns: auto minmax(0, 1fr) auto;
      }
      .hito-eliminar {
        grid-column: 1 / -1;
        justify-self: end;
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

  /** Edición inline de la descripción de un hito. */
  readonly hitoEditando = signal<string | null>(null);
  readonly hitoBorrador = signal('');
  readonly hitoGuardando = signal(false);
  readonly hitoError = signal<string | null>(null);

  private ultimoId = '';

  readonly claseNormalizada = () => claseDe(this.clase());

  private nuevoHitoVacio(): FormularioHito {
    return hitoVacio();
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
        this.hitoEditando.set(null);
        this.hitoBorrador.set('');
        this.hitoError.set(null);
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

  /** Número visible del hito: `#1`, `#2`… a partir del sufijo `_H00N` del código. */
  numeroHito(hito: HitoSeguimiento, indice: number): string {
    const coincidencia = /_H(\d+)$/i.exec(hito.codigo ?? '');
    if (coincidencia) return String(Number(coincidencia[1]));
    return String(indice + 1);
  }

  /** Versiones de la descripción del hito (actual + historial con descripción). */
  versionesHito(hito: HitoSeguimiento): readonly VersionHistorial[] {
    const versiones: VersionHistorial[] = [
      {
        etiqueta: 'Descripción actual',
        valores: [{ etiqueta: 'Descripción', valor: hito.descripcion || '—' }],
      },
    ];
    const historial = [...(hito.historial ?? [])]
      .filter((item) => item.descripcion)
      .sort((a, b) => (b.registradoEn ?? '').localeCompare(a.registradoEn ?? ''));
    let ultima = hito.descripcion ?? '';
    for (const item of historial) {
      const descripcion = item.descripcion ?? '';
      if (!descripcion || descripcion === ultima) continue;
      versiones.push({
        etiqueta: `Descripción v${versiones.length}${
          item.registradoEn ? ' · ' + this.fechaHora(item.registradoEn) : ''
        }`,
        valores: [{ etiqueta: 'Descripción', valor: descripcion }],
      });
      ultima = descripcion;
    }
    return versiones;
  }

  iniciarEdicionDescripcion(hito: HitoSeguimiento): void {
    if (!this.editable()) return;
    this.hitoEditando.set(hito.id);
    this.hitoBorrador.set(hito.descripcion ?? '');
    this.hitoError.set(null);
  }

  cancelarEdicionDescripcion(): void {
    this.hitoEditando.set(null);
    this.hitoBorrador.set('');
    this.hitoError.set(null);
  }

  async guardarDescripcion(hito: HitoSeguimiento): Promise<void> {
    if (this.hitoGuardando()) return;
    const descripcion = this.hitoBorrador().trim();
    if (!descripcion) {
      this.hitoError.set('La descripción es obligatoria.');
      return;
    }
    if (descripcion === (hito.descripcion ?? '')) {
      this.cancelarEdicionDescripcion();
      return;
    }
    this.hitoGuardando.set(true);
    this.hitoError.set(null);
    try {
      await this.servicio.actualizarHito(this.compromisoId(), hito.id, { descripcion });
      this.hitoEditando.set(null);
      this.hitoBorrador.set('');
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.hitoError.set(aErrorApi(fallo, 'No se pudo actualizar el hito.').message);
    } finally {
      this.hitoGuardando.set(false);
    }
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

  actualizarNuevo(campo: 'descripcion' | 'estado', evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.nuevo.update((actual) => ({ ...actual, [campo]: valor }));
  }

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.hitos.set(await this.servicio.listarHitos(id, true));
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
