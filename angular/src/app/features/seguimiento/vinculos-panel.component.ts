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
import { formatearFecha } from '../../shared/formato-fecha';
import {
  VINCULOS_TIPO,
  claseEstadoSeguimiento,
  etiquetaClase,
  etiquetaEstadoSeguimiento,
  etiquetaVinculo,
  vinculoTipoDe,
  type Vinculo,
  type VinculoTipo,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Panel de vínculos suaves (`deriva_de` / `vinculado_a`).
 *
 * Lista los vínculos salientes y entrantes, permite crear uno nuevo por UUID o
 * código y anularlo. No bloquea el borrado del compromiso ni crea relación 1:1
 * con casos.
 */
@Component({
  selector: 'app-vinculos-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vinculos" aria-label="Vínculos del compromiso">
      <header class="vinculos-cabecera">
        <div>
          <h4>Vínculos</h4>
          <p class="vinculos-ayuda">
            Relaciones suaves con compromisos, acciones sensibles o multisectoriales.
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

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando vínculos…</p>
      } @else if (vinculos().length === 0) {
        <p class="form-hint">Sin vínculos registrados.</p>
      } @else {
        <ul class="vinculos-lista">
          @for (vinculo of vinculos(); track vinculo.id) {
            <li class="vinculo-fila">
              <div class="vinculo-info">
                <span class="vinculo-tipo">{{ etiquetaVinculo(vinculo.tipo) }}</span>
                <span class="vinculo-direccion">
                  {{ vinculo.direccion === 'saliente' ? 'Saliente' : 'Entrante' }}
                </span>
                <strong>{{ vinculo.otro.codigo }}</strong>
                <span class="vinculo-titulo">{{ vinculo.otro.titulo || '—' }}</span>
                <span class="vinculo-meta">
                  {{ etiquetaClase(vinculo.otro.clase) }} ·
                  {{ etiquetaEstadoSeguimiento(vinculo.otro.estadoSeguimiento) }}
                </span>
                @if (vinculo.nota) {
                  <small>{{ vinculo.nota }}</small>
                }
                @if (vinculo.creadoEn) {
                  <small>{{ fecha(vinculo.creadoEn) }}</small>
                }
              </div>
              @if (editable()) {
                <button
                  type="button"
                  class="button-secondary"
                  [disabled]="guardando()"
                  (click)="quitar(vinculo)"
                >
                  Anular
                </button>
              }
            </li>
          }
        </ul>
      }

      @if (editable()) {
        <div class="vinculos-form">
          <div class="form-field">
            <label class="form-label" for="vinculo-destino">Destino (UUID o código)</label>
            <input
              id="vinculo-destino"
              class="form-input"
              type="text"
              placeholder="CS-2026-0001_COMP001"
              [value]="destinoId()"
              (input)="destinoId.set(valorDe($event))"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="vinculo-tipo">Tipo</label>
            <select
              id="vinculo-tipo"
              class="form-select"
              [value]="tipo()"
              (change)="tipo.set(tipoDe($event))"
            >
              @for (opcion of tipos; track opcion.valor) {
                <option [value]="opcion.valor" [selected]="opcion.valor === tipo()">
                  {{ opcion.etiqueta }}
                </option>
              }
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="vinculo-nota">Nota (opcional)</label>
            <input
              id="vinculo-nota"
              class="form-input"
              type="text"
              [value]="nota()"
              (input)="nota.set(valorDe($event))"
            />
          </div>
          <button
            type="button"
            class="button-primary"
            [disabled]="guardando() || !destinoId().trim()"
            (click)="agregar()"
          >
            {{ guardando() ? 'Guardando…' : 'Crear vínculo' }}
          </button>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .vinculos {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .vinculos-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .vinculos-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .vinculos-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .vinculos-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .vinculo-fila {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .vinculo-info {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      font-size: 12px;
    }
    .vinculo-tipo {
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
    }
    .vinculo-direccion {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculo-titulo {
      color: var(--ink-2, #33475b);
    }
    .vinculo-meta {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculo-info small {
      flex-basis: 100%;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .vinculos-form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .vinculos-form .form-field {
      flex: 1 1 160px;
    }
  `,
})
export class VinculosPanelComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly editable = input(false);
  readonly cambio = output<void>();

  readonly tipos = VINCULOS_TIPO;

  readonly vinculos = signal<readonly Vinculo[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly destinoId = signal('');
  readonly tipo = signal<VinculoTipo>('deriva_de');
  readonly nota = signal('');

  private ultimoId = '';

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  tipoDe(evento: Event): VinculoTipo {
    return vinculoTipoDe((evento.target as HTMLSelectElement).value);
  }

  fecha(valor: string | null): string {
    return formatearFecha(valor);
  }

  etiquetaVinculo = etiquetaVinculo;
  etiquetaClase = etiquetaClase;
  etiquetaEstadoSeguimiento = etiquetaEstadoSeguimiento;
  claseEstadoSeguimiento = claseEstadoSeguimiento;

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.vinculos.set(await this.servicio.listarVinculos(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar los vínculos.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  async agregar(): Promise<void> {
    if (this.guardando()) return;
    const destinoId = this.destinoId().trim();
    if (!destinoId) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.crearVinculo(this.compromisoId(), {
        destinoId,
        tipo: this.tipo(),
        nota: this.nota().trim() || null,
      });
      this.destinoId.set('');
      this.nota.set('');
      this.aviso.set('Vínculo creado.');
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo crear el vínculo.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async quitar(vinculo: Vinculo): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.eliminarVinculo(this.compromisoId(), vinculo.id);
      this.aviso.set('Vínculo anulado.');
      await this.cargar();
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo anular el vínculo.').message);
    } finally {
      this.guardando.set(false);
    }
  }
}
