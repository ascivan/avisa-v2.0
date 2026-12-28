import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import {
  PERCEPCIONES_ACTORES,
  percepcionActoresDe,
  type PercepcionActor,
  type PercepcionActores,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Captura corta de percepción pública / de actores. Se puede incrustar en la
 * rendición de cuentas o compartir como formulario breve.
 */
@Component({
  selector: 'app-percepcion-publica',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="publica" aria-label="Captura de percepción pública">
      <header class="publica-cabecera">
        <h4>¿Cómo percibe este compromiso?</h4>
        <p class="publica-ayuda">
          Respuesta breve para actores y público interesado. No requiere iniciar sesión.
        </p>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (!soloLectura()) {
        <div class="publica-form">
          <div class="form-field">
            <label class="form-label" for="publica-percepcion">Percepción</label>
            <select
              id="publica-percepcion"
              class="form-select"
              [value]="percepcion() ?? ''"
              (change)="percepcion.set(percepcionDe($event))"
            >
              <option value="" [selected]="!percepcion()">Seleccione</option>
              @for (opcion of opciones; track opcion.valor) {
                <option [value]="opcion.valor" [selected]="opcion.valor === percepcion()">
                  {{ opcion.etiqueta }}
                </option>
              }
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="publica-actor">Actor / organización (opcional)</label>
            <input
              id="publica-actor"
              class="form-input"
              type="text"
              [value]="actor()"
              (input)="actor.set(valorDe($event))"
            />
          </div>
          <div class="form-field publica-ancho">
            <label class="form-label" for="publica-nota">Comentario (opcional)</label>
            <textarea
              id="publica-nota"
              class="form-textarea"
              rows="2"
              [value]="nota()"
              (input)="nota.set(valorDe($event))"
            ></textarea>
          </div>
          <div class="publica-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="enviando() || !percepcion()"
              (click)="enviar()"
            >
              {{ enviando() ? 'Enviando…' : 'Enviar percepción' }}
            </button>
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .publica {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .publica-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .publica-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .publica-form {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .publica-ancho {
      grid-column: 1 / -1;
    }
    .publica-acciones {
      grid-column: 1 / -1;
      display: flex;
      justify-content: flex-end;
    }
    @media (max-width: 640px) {
      .publica-form {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PercepcionPublicaComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly token = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly origen = input('publico');

  readonly enviada = output<PercepcionActor>();

  readonly percepcion = signal<PercepcionActores | null>(null);
  readonly actor = signal('');
  readonly nota = signal('');
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly opciones = PERCEPCIONES_ACTORES;

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  percepcionDe(evento: Event): PercepcionActores | null {
    return percepcionActoresDe((evento.target as HTMLSelectElement).value);
  }

  async enviar(): Promise<void> {
    if (this.enviando()) return;
    const percepcion = this.percepcion();
    if (!percepcion) {
      this.error.set('Seleccione una percepción.');
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const token = this.token();
      const cuerpo = {
        actorNombre: this.actor().trim() || null,
        percepcion,
        nota: this.nota().trim() || null,
        origen: this.origen(),
      };
      const creada = token
        ? await this.servicio.enviarPercepcionPublica(token, {
            ...cuerpo,
            compromisoId: this.compromisoId(),
          })
        : await this.servicio.crearPercepcion(this.compromisoId(), cuerpo);
      this.percepcion.set(null);
      this.actor.set('');
      this.nota.set('');
      this.aviso.set('Gracias. Su percepción fue registrada.');
      this.enviada.emit(creada);
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo registrar la percepción.').message);
    } finally {
      this.enviando.set(false);
    }
  }
}
