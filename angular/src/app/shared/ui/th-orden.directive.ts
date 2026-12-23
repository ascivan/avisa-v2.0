import { Directive, input } from '@angular/core';

import {
  ariaSortDe,
  indicadorDe,
  prioridadDe,
  type ControlOrden,
} from './orden-tabla';

/**
 * Convierte un `<th>` en cabecera ordenable.
 *
 * Uso: `<th scope="col" [appThOrden]="'codigo'" [orden]="orden">Código</th>`
 *
 * Clic: asc → desc → sin orden. Shift+clic: añade/quita la columna de una
 * ordenación acumulada. Expone `aria-sort` y la prioridad para lectores de
 * pantalla. No debe aplicarse a la columna de selección ni a «Acciones».
 */
@Directive({
  selector: 'th[appThOrden]',
  host: {
    class: 'th-orden',
    tabindex: '0',
    '[attr.aria-sort]': 'ariaSort()',
    '[attr.data-prioridad]': 'prioridad()',
    '[class.th-orden-asc]': 'indicador() === "asc"',
    '[class.th-orden-desc]': 'indicador() === "desc"',
    '(click)': 'alternar($event)',
    '(keydown.enter)': 'alternar($event)',
    '(keydown.space)': 'alternarTeclado($event)',
  },
})
export class ThOrdenDirective {
  readonly appThOrden = input.required<string>();
  readonly orden = input.required<ControlOrden>();

  protected ariaSort(): 'ascending' | 'descending' | 'none' | 'other' {
    return ariaSortDe(this.orden().ordenes(), this.appThOrden());
  }

  protected indicador(): 'asc' | 'desc' | '' {
    return indicadorDe(this.orden().ordenes(), this.appThOrden());
  }

  protected prioridad(): number | null {
    return prioridadDe(this.orden().ordenes(), this.appThOrden());
  }

  protected alternar(evento: MouseEvent | KeyboardEvent): void;
  protected alternar(evento: Event): void;
  protected alternar(evento: Event): void {
    const shiftKey =
      'shiftKey' in evento && (evento as { shiftKey?: boolean }).shiftKey === true;
    this.orden().alternar(this.appThOrden(), { acumular: shiftKey });
  }

  protected alternarTeclado(evento: Event): void {
    evento.preventDefault();
    this.alternar(evento);
  }
}
