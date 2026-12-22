import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

import { AyudasService } from '../../core/ayudas/ayudas.service';

/**
 * Ayuda emergente de una columna de plantilla de carga masiva.
 *
 * Al mantener el cursor (o el foco) un segundo sobre el rótulo, muestra si la
 * columna es obligatoria u opcional y qué debe contener. Respeta la preferencia
 * «ventanas emergentes» de `AyudasService`: desactivada, no programa el
 * temporizador ni pinta el popover.
 */
@Component({
  selector: 'app-ayuda-columna',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(mouseenter)': 'iniciar()',
    '(mouseleave)': 'cancelar()',
    '(focusin)': 'iniciar()',
    '(focusout)': 'cancelar()',
    '(document:keydown.escape)': 'cancelar()',
    '(window:scroll)': 'cancelar()',
    '(window:resize)': 'cancelar()',
  },
  template: `
    <span class="ayuda-columna" tabindex="0" [attr.aria-label]="etiqueta()">
      <ng-content />
      @if (visible()) {
        <span
          class="ayuda-columna-popover"
          role="note"
          [style.top.px]="posicion().top"
          [style.left.px]="posicion().left"
        >
          <strong>{{ rotulo() }}</strong>
          <span class="ayuda-columna-tipo">{{ obligatoria() ? 'Obligatoria' : 'Opcional' }}</span>
          <span class="ayuda-columna-texto">{{ ayuda() || 'Sin descripción adicional.' }}</span>
        </span>
      }
    </span>
  `,
  styles: `
    :host {
      display: inline;
    }

    .ayuda-columna {
      position: relative;
      display: inline;
      cursor: help;
      border-bottom: 1px dotted currentColor;
    }

    .ayuda-columna:focus-visible {
      outline: 2px solid #5b8fd6;
      outline-offset: 2px;
    }

    .ayuda-columna-popover {
      position: fixed;
      z-index: 95;
      display: flex;
      flex-direction: column;
      gap: 3px;
      width: 260px;
      padding: 9px 11px;
      border: 1px solid #dfe6ed;
      border-radius: 8px;
      background: #fff;
      box-shadow:
        0 16px 34px -14px rgba(16, 38, 58, 0.34),
        0 2px 6px rgba(16, 38, 58, 0.08);
      color: #4d6070;
      font-size: 12.5px;
      font-weight: 400;
      line-height: 1.45;
      text-align: left;
      white-space: normal;
    }

    .ayuda-columna-popover strong {
      color: #22303f;
      font-size: 13px;
    }

    .ayuda-columna-tipo {
      color: #7b8894;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .ayuda-columna-texto {
      color: #4d6070;
    }
  `,
})
export class AyudaColumnaComponent {
  readonly rotulo = input.required<string>();
  readonly obligatoria = input(false);
  readonly ayuda = input('');

  private readonly ayudas = inject(AyudasService);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly visible = signal(false);
  readonly posicion = signal({ top: 0, left: 0 });

  readonly etiqueta = computed(
    () =>
      `${this.rotulo()}: ${this.obligatoria() ? 'obligatoria' : 'opcional'}. ${this.ayuda() || 'Sin descripción adicional.'}`,
  );

  private temporizador?: ReturnType<typeof setTimeout>;

  iniciar(): void {
    if (!this.ayudas.ventanasEmergentes() || this.visible()) return;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.mostrar(), 1000);
  }

  cancelar(): void {
    clearTimeout(this.temporizador);
    this.visible.set(false);
  }

  private mostrar(): void {
    if (!this.ayudas.ventanasEmergentes() || typeof window === 'undefined') return;

    const caja = this.elemento.nativeElement.getBoundingClientRect();
    const ancho = 260;
    const margen = 8;
    const izquierda = Math.min(
      Math.max(margen, caja.left),
      Math.max(margen, window.innerWidth - ancho - margen),
    );
    const arriba = Math.min(caja.bottom + margen, Math.max(margen, window.innerHeight - 120));

    this.posicion.set({ top: arriba, left: izquierda });
    this.visible.set(true);
  }
}
