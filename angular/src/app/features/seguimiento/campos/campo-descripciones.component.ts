import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { AutoDescripcionInicialComponent } from '../auto-descripcion-inicial.component';

/**
 * Campos de redacción comunes al alta, la actualización y los borradores de
 * compromiso: acción, título, descripción inicial y descripción actual.
 *
 * Una sola fuente de verdad para etiquetas, ids, widgets y ayuda. El host usa
 * `display: contents` para que sus campos participen de la rejilla del padre.
 */
@Component({
  selector: 'app-campo-descripciones',
  imports: [AutoDescripcionInicialComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mostrarAccion()) {
      <div class="form-field form-campo form-campo-ancho">
        <label class="form-label" [attr.for]="idPrefijo() + '-accion'">Acción / compromiso</label>
        <textarea
          [id]="idPrefijo() + '-accion'"
          class="form-textarea"
          rows="3"
          [value]="accion()"
          [disabled]="soloLectura()"
          (input)="alCambiarAccion($event)"
        ></textarea>
      </div>
    }

    @if (mostrarTitulo()) {
      <div class="form-field form-campo form-campo-ancho">
        <label class="form-label" [attr.for]="idPrefijo() + '-titulo'">Título (opcional)</label>
        <input
          [id]="idPrefijo() + '-titulo'"
          class="form-input"
          type="text"
          [value]="titulo()"
          [disabled]="soloLectura()"
          (input)="alCambiarTitulo($event)"
        />
      </div>
    }

    @if (mostrarDescripcionInicial()) {
      <div class="form-field form-campo form-campo-ancho">
        <label class="form-label" [attr.for]="idPrefijo() + '-desc-inicial'">
          Descripción inicial
        </label>
        <textarea
          [id]="idPrefijo() + '-desc-inicial'"
          class="form-textarea"
          rows="2"
          [value]="descripcionInicial()"
          [disabled]="soloLectura()"
          (input)="alCambiarDescripcionInicial($event)"
        ></textarea>
        @if (ayudaDescripcionInicial(); as ayuda) {
          <small class="act-ayuda">{{ ayuda }}</small>
        }
        @if (mostrarAutoDescripcion()) {
          <app-auto-descripcion-inicial
            [accion]="accion()"
            [titulo]="titulo()"
            [soloLectura]="soloLectura()"
            [puedeGenerar]="puedeGenerarIa()"
            (descripcionGenerada)="descripcionGenerada.emit($event)"
          />
        }
      </div>
    }

    @if (mostrarDescripcionActual()) {
      <div class="form-field form-campo form-campo-ancho">
        <label class="form-label" [attr.for]="idPrefijo() + '-desc-actual'">
          Descripción actual
        </label>
        <textarea
          [id]="idPrefijo() + '-desc-actual'"
          class="form-textarea"
          rows="2"
          [value]="descripcionActual()"
          [disabled]="soloLectura()"
          (input)="alCambiarDescripcionActual($event)"
        ></textarea>
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .act-ayuda {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
  `,
})
export class CampoDescripcionesComponent {
  readonly accion = input('');
  readonly titulo = input('');
  readonly descripcionInicial = input('');
  readonly descripcionActual = input('');
  readonly mostrarAccion = input(true);
  readonly mostrarTitulo = input(true);
  readonly mostrarDescripcionInicial = input(true);
  readonly mostrarDescripcionActual = input(true);
  readonly soloLectura = input(false);
  readonly idPrefijo = input('campo');
  readonly mostrarAutoDescripcion = input(false);
  readonly puedeGenerarIa = input(true);
  readonly ayudaDescripcionInicial = input<string | null>(null);

  readonly accionCambio = output<string>();
  readonly tituloCambio = output<string>();
  readonly descripcionInicialCambio = output<string>();
  readonly descripcionActualCambio = output<string>();
  readonly descripcionGenerada = output<string>();

  alCambiarAccion(evento: Event): void {
    this.accionCambio.emit((evento.target as HTMLTextAreaElement).value);
  }

  alCambiarTitulo(evento: Event): void {
    this.tituloCambio.emit((evento.target as HTMLInputElement).value);
  }

  alCambiarDescripcionInicial(evento: Event): void {
    this.descripcionInicialCambio.emit((evento.target as HTMLTextAreaElement).value);
  }

  alCambiarDescripcionActual(evento: Event): void {
    this.descripcionActualCambio.emit((evento.target as HTMLTextAreaElement).value);
  }
}
