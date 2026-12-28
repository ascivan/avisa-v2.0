import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { SeguimientoService } from './seguimiento.service';

/**
 * Botón/ayuda «Sugerir descripción inicial» para el alta de compromisos.
 * La IA propone un texto editable; el humano decide si lo usa.
 */
@Component({
  selector: 'app-auto-descripcion-inicial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auto">
      @if (!soloLectura() && puedeGenerar()) {
        <button
          type="button"
          class="button-secondary"
          [disabled]="generando() || !accion().trim()"
          (click)="sugerir()"
        >
          {{ generando() ? 'Sugiriendo…' : 'Sugerir descripción inicial' }}
        </button>
      }

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (descripcion()) {
        <div class="auto-preview">
          <label class="form-label" for="auto-descripcion-texto">Descripción sugerida (editable)</label>
          <textarea
            id="auto-descripcion-texto"
            class="form-textarea"
            rows="3"
            [value]="descripcion()"
            (input)="descripcion.set(valorDe($event))"
          ></textarea>
          @if (fuentes().length > 0) {
            <ul class="auto-fuentes">
              @for (fuente of fuentes(); track fuente) {
                <li>{{ fuente }}</li>
              }
            </ul>
          }
          <div class="auto-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="!descripcion().trim()"
              (click)="usar()"
            >
              Usar esta descripción
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .auto {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .auto-preview {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .auto-fuentes {
      margin: 0;
      padding-left: 16px;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.45;
    }
    .auto-acciones {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class AutoDescripcionInicialComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly accion = input('');
  readonly titulo = input<string | null>(null);
  readonly contexto = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly puedeGenerar = input(true);

  readonly descripcionGenerada = output<string>();

  readonly descripcion = signal('');
  readonly fuentes = signal<readonly string[]>([]);
  readonly generando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  valorDe(evento: Event): string {
    return (evento.target as HTMLTextAreaElement).value;
  }

  async sugerir(): Promise<void> {
    if (this.generando()) return;
    const accion = this.accion().trim();
    if (!accion) {
      this.error.set('Escriba la acción o acuerdo literal antes de sugerir.');
      return;
    }
    this.generando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const resultado = await this.servicio.sugerirDescripcionInicial({
        accion,
        titulo: this.titulo(),
        contexto: this.contexto(),
      });
      this.descripcion.set(resultado.descripcion);
      this.fuentes.set(resultado.fuentes);
      this.aviso.set('Descripción sugerida. Revísela y edítela antes de usarla.');
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo sugerir la descripción inicial.').message);
    } finally {
      this.generando.set(false);
    }
  }

  usar(): void {
    const texto = this.descripcion().trim();
    if (!texto) return;
    this.descripcionGenerada.emit(texto);
    this.aviso.set('Descripción aplicada al formulario.');
  }
}
