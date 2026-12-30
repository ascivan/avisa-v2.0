import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TIPOS_COMPROMISO, type OpcionCatalogo } from '../../compromisos/compromiso.mapeo';

/**
 * Clasificación del compromiso: tipo y unidad responsable. La unidad se muestra
 * como select cuando se pasa el catálogo (`unidades`) y como texto libre cuando
 * no se dispone de él.
 */
@Component({
  selector: 'app-campo-clasificacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mostrarTipo()) {
      <div class="form-field form-campo">
        <label class="form-label" [attr.for]="idPrefijo() + '-tipo'">Tipo de compromiso</label>
        <select
          [id]="idPrefijo() + '-tipo'"
          class="form-select"
          [value]="tipo()"
          [disabled]="soloLectura()"
          (change)="alCambiarTipo($event)"
        >
          @for (opcion of tipos; track opcion) {
            <option [value]="opcion" [selected]="opcion === tipo()">{{ opcion }}</option>
          }
        </select>
      </div>
    }

    @if (mostrarUnidad()) {
      <div class="form-field form-campo">
        <label class="form-label" [attr.for]="idPrefijo() + '-unidad'">
          Área / Dirección / Institución responsable
          @if (unidadObligatoria()) {
            <span aria-hidden="true">*</span>
          }
        </label>
        @if (unidades(); as lista) {
          <select
            [id]="idPrefijo() + '-unidad'"
            class="form-select"
            [value]="unidad()"
            [disabled]="soloLectura()"
            (change)="alCambiarUnidad($event)"
          >
            <option value="" [selected]="!unidad()">Seleccione una unidad</option>
            @for (opcion of lista; track opcion.valor) {
              <option [value]="opcion.valor" [selected]="opcion.valor === unidad()">
                {{ opcion.etiqueta }}
              </option>
            }
          </select>
        } @else {
          <input
            [id]="idPrefijo() + '-unidad'"
            class="form-input"
            type="text"
            placeholder="Siglas del área / dirección / institución"
            [value]="unidad()"
            [disabled]="soloLectura()"
            (input)="alCambiarUnidad($event)"
          />
        }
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
  `,
})
export class CampoClasificacionComponent {
  readonly tipo = input('Articulación y gestión');
  readonly unidad = input('');
  readonly unidades = input<readonly OpcionCatalogo[] | null>(null);
  readonly soloLectura = input(false);
  readonly idPrefijo = input('campo');
  readonly unidadObligatoria = input(false);
  readonly mostrarTipo = input(true);
  readonly mostrarUnidad = input(true);

  readonly tipoCambio = output<string>();
  readonly unidadCambio = output<string>();

  readonly tipos = TIPOS_COMPROMISO;

  alCambiarTipo(evento: Event): void {
    this.tipoCambio.emit((evento.target as HTMLSelectElement).value);
  }

  alCambiarUnidad(evento: Event): void {
    this.unidadCambio.emit(
      (evento.target as HTMLInputElement | HTMLSelectElement).value,
    );
  }
}
