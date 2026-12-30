import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IconoComponent } from './icono.component';

export type TipoCampoInline =
  | 'texto'
  | 'textarea'
  | 'numero'
  | 'select'
  | 'booleano'
  | 'custom';

export type OpcionCampoInline = {
  valor: string;
  etiqueta: string;
};

/** Clave idempotente para los POST de actualización del seguimiento. */
export function nuevoIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Campo de ficha con edición inline: muestra etiqueta + valor y, al pulsar el
 * lápiz, sustituye el valor por el control de edición con Guardar/Cancelar.
 *
 * El estado de edición lo controla el contenedor (`editando`, `guardando`,
 * `error`) para que cada modal decida el endpoint y el permiso. Los campos
 * compuestos (fuente, clima, estado) proyectan su formulario en `[campoEdicion]`.
 */
@Component({
  selector: 'app-campo-inline',
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="campo-inline" [class.campo-inline-editable]="editable()">
      <span
        class="campo-inline-etiqueta"
        [class.campo-inline-clicable]="editable()"
        (click)="alClicEditar($event)"
      >
        {{ etiqueta() }}
      </span>
      @if (editando()) {
        <div class="campo-inline-edicion">
          @switch (tipo()) {
            @case ('select') {
              <select
                class="form-select"
                [attr.aria-label]="etiqueta()"
                [value]="valor()"
                (change)="alCambiar($event)"
              >
                @for (opcion of opciones(); track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === valor()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            }
            @case ('booleano') {
              <select
                class="form-select"
                [attr.aria-label]="etiqueta()"
                [value]="valor()"
                (change)="alCambiar($event)"
              >
                <option value="true" [selected]="valor() === 'true'">Sí</option>
                <option value="false" [selected]="valor() === 'false'">No</option>
              </select>
            }
            @case ('textarea') {
              <textarea
                class="form-textarea"
                rows="3"
                [attr.aria-label]="etiqueta()"
                [placeholder]="placeholder()"
                [value]="valor()"
                (input)="alCambiar($event)"
              ></textarea>
            }
            @case ('custom') {
              <ng-content select="[campoEdicion]" />
            }
            @default {
              <input
                class="form-input"
                [type]="tipo() === 'numero' ? 'number' : 'text'"
                [attr.aria-label]="etiqueta()"
                [placeholder]="placeholder()"
                [value]="valor()"
                (input)="alCambiar($event)"
                (keydown)="alTecla($event)"
              />
            }
          }
          @if (error(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }
          <div class="campo-inline-acciones">
            <button
              type="button"
              class="button-secondary"
              [disabled]="guardando()"
              (click)="cancelar.emit()"
            >
              Cancelar
            </button>
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando()"
              (click)="guardar.emit()"
            >
              {{ guardando() ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </div>
      } @else {
        <strong
          class="campo-inline-valor"
          [class.campo-inline-clicable]="editable()"
          (click)="alClicEditar($event)"
        >
          <ng-content />
          @if (editable()) {
            <button
              type="button"
              class="icon-button campo-inline-editar"
              [attr.aria-label]="'Editar ' + etiqueta()"
              [title]="'Editar ' + etiqueta()"
              (click)="iniciar.emit()"
            >
              <app-icono nombre="lapiz" [tamano]="13" />
            </button>
          }
        </strong>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .campo-inline {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
    }
    .campo-inline-etiqueta {
      color: #929da6;
      font-size: 12px;
    }
    .campo-inline-valor {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      color: #455a6a;
      font-size: 12.5px;
      font-weight: 600;
      min-width: 0;
    }
    .campo-inline-editar {
      width: 22px;
      height: 22px;
      min-height: 22px;
      padding: 0;
      color: var(--blue, #2455a2);
    }
    .campo-inline-clicable {
      cursor: pointer;
    }
    .campo-inline-edicion {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .campo-inline-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
  `,
})
export class CampoInlineComponent {
  readonly etiqueta = input.required<string>();
  readonly tipo = input<TipoCampoInline>('texto');
  readonly valor = input<string>('');
  readonly opciones = input<readonly OpcionCampoInline[]>([]);
  readonly editable = input(false);
  readonly editando = input(false);
  readonly guardando = input(false);
  readonly error = input<string | null>(null);
  readonly placeholder = input('');

  readonly iniciar = output<void>();
  readonly guardar = output<void>();
  readonly cancelar = output<void>();
  readonly valorCambio = output<string>();

  alCambiar(evento: Event): void {
    const objetivo = evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    this.valorCambio.emit(objetivo.value);
  }

  alClicEditar(evento: Event): void {
    if (!this.editable()) return;
    const objetivo = evento.target as HTMLElement | null;
    if (objetivo?.closest('button, a, input, select, textarea')) return;
    this.iniciar.emit();
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      this.guardar.emit();
    } else if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cancelar.emit();
    }
  }
}
