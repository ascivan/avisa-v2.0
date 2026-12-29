import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

/** Alto de cada número de la rueda, en px. Debe coincidir con el CSS. */
const ALTO_ITEM = 36;
/** Números visibles a la vez; el activo queda en el centro. */
const VISIBLES = 5;
const OFFSET = Math.floor(VISIBLES / 2);

type OpcionRueda = { valor: number; etiqueta: string };

/**
 * Selector de rueda reutilizable.
 *
 * Presenta una columna de números y permite elegir con arrastre vertical
 * (pointer/touch), rueda del ratón, clic o teclado. El número activo queda
 * centrado y el desplazamiento entre posiciones es suave; durante el arrastre
 * se sigue al puntero sin transición para que el gesto se sienta continuo.
 *
 * Se usa en el modal de programar reunión para día, mes, hora y duración. No
 * conoce fechas ni reglas de negocio: sólo emite el valor elegido.
 */
@Component({
  selector: 'app-rueda-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="rueda"
      role="spinbutton"
      tabindex="0"
      [attr.aria-label]="etiqueta()"
      [attr.aria-valuemin]="minimo()"
      [attr.aria-valuemax]="maximo()"
      [attr.aria-valuenow]="valor()"
      [attr.aria-valuetext]="textoValor()"
      [attr.aria-disabled]="deshabilitado()"
      [class.rueda--arrastrando]="arrastrando()"
      (keydown)="alTecla($event)"
      (wheel)="alRueda($event)"
      (pointerdown)="alPulsar($event)"
      (pointermove)="alMover($event)"
      (pointerup)="alSoltar($event)"
      (pointercancel)="alSoltar($event)"
    >
      <span class="rueda-etiqueta">{{ etiqueta() }}</span>
      <div class="rueda-ventana" [style.height.px]="altoVentana()">
        <span class="rueda-marca" aria-hidden="true"></span>
        <div
          class="rueda-pista"
          [style.transform]="transformacion()"
          [style.transition]="arrastrando() ? 'none' : null"
        >
          @for (opcion of opciones(); track opcion.valor; let i = $index) {
            <button
              type="button"
              class="rueda-item"
              tabindex="-1"
              [class.rueda-item--activo]="i === indice()"
              [attr.aria-pressed]="i === indice()"
              (click)="seleccionar(i)"
            >
              {{ opcion.etiqueta }}
            </button>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 86px;
    }

    .rueda {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
      outline: none;
      user-select: none;
      touch-action: none;
      cursor: grab;
    }

    .rueda:focus-visible .rueda-ventana {
      outline: 2px solid #3576c5;
      outline-offset: 2px;
      border-radius: 8px;
    }

    .rueda--arrastrando {
      cursor: grabbing;
    }

    .rueda-etiqueta {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-align: center;
      text-transform: uppercase;
    }

    .rueda-ventana {
      position: relative;
      overflow: hidden;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: #fff;
      mask-image: linear-gradient(
        to bottom,
        transparent 0%,
        #000 22%,
        #000 78%,
        transparent 100%
      );
    }

    .rueda-marca {
      position: absolute;
      top: 50%;
      left: 0;
      right: 0;
      height: 36px;
      transform: translateY(-50%);
      border-top: 1px solid #dfe8f2;
      border-bottom: 1px solid #dfe8f2;
      background: #f4f8fd;
      pointer-events: none;
      z-index: 1;
    }

    .rueda-pista {
      display: flex;
      flex-direction: column;
      will-change: transform;
      transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .rueda-item {
      height: 36px;
      flex: none;
      padding: 0 8px;
      border: 0;
      background: transparent;
      color: var(--muted);
      font: inherit;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      text-align: center;
      cursor: pointer;
      position: relative;
      z-index: 2;
    }

    .rueda-item:hover {
      color: var(--ink-2);
    }

    .rueda-item--activo {
      color: #1d4b86;
      font-size: 15px;
      font-weight: 700;
    }

    @media (prefers-reduced-motion: reduce) {
      .rueda-pista {
        transition: none;
      }
    }
  `,
})
export class RuedaSelectorComponent {
  readonly etiqueta = input.required<string>();
  readonly valores = input.required<readonly number[]>();
  readonly valor = input.required<number>();
  readonly sufijo = input('');
  readonly etiquetas = input<readonly string[] | null>(null);
  readonly deshabilitado = input(false);

  readonly valorCambio = output<number>();

  readonly altoVentana = computed(() => ALTO_ITEM * VISIBLES);

  readonly opciones = computed<readonly OpcionRueda[]>(() => {
    const etiquetas = this.etiquetas();
    return this.valores().map((valor, indice) => ({
      valor,
      etiqueta: etiquetas?.[indice] ?? `${valor}${this.sufijo()}`,
    }));
  });

  readonly indice = computed(() => {
    const posicion = this.valores().indexOf(this.valor());
    return posicion >= 0 ? posicion : 0;
  });

  readonly minimo = computed(() => {
    const valores = this.valores();
    return valores.length > 0 ? Math.min(...valores) : 0;
  });

  readonly maximo = computed(() => {
    const valores = this.valores();
    return valores.length > 0 ? Math.max(...valores) : 0;
  });

  readonly textoValor = computed(() => {
    const opcion = this.opciones()[this.indice()];
    return opcion?.etiqueta ?? String(this.valor());
  });

  readonly arrastrando = signal(false);
  private readonly desplazamiento = signal(0);

  private inicioY = 0;
  private indiceInicio = 0;
  private arrastrado = false;
  private ignorarClick = false;
  private ultimaRueda = 0;

  readonly transformacion = computed(() => {
    const centro = OFFSET * ALTO_ITEM;
    const desplazado = centro - this.indice() * ALTO_ITEM + this.desplazamiento();
    return `translateY(${desplazado}px)`;
  });

  seleccionar(indice: number): void {
    if (this.deshabilitado()) return;
    if (this.ignorarClick) {
      this.ignorarClick = false;
      return;
    }
    this.mover(indice);
  }

  alPulsar(evento: PointerEvent): void {
    if (this.deshabilitado() || evento.button !== 0) return;
    this.arrastrando.set(true);
    this.inicioY = evento.clientY;
    this.indiceInicio = this.indice();
    this.desplazamiento.set(0);
    this.arrastrado = false;
    (evento.currentTarget as HTMLElement | null)?.setPointerCapture?.(evento.pointerId);
    evento.preventDefault();
  }

  alMover(evento: PointerEvent): void {
    if (!this.arrastrando()) return;
    const delta = evento.clientY - this.inicioY;
    if (Math.abs(delta) > 3) this.arrastrado = true;
    this.desplazamiento.set(delta);
  }

  alSoltar(evento: PointerEvent): void {
    if (!this.arrastrando()) return;
    const delta = evento.clientY - this.inicioY;
    this.arrastrando.set(false);
    this.desplazamiento.set(0);
    (evento.currentTarget as HTMLElement | null)?.releasePointerCapture?.(evento.pointerId);

    if (!this.arrastrado) return;

    // El clic que sigue al arrastre no debe seleccionar el ítem bajo el puntero.
    this.ignorarClick = true;
    const pasos = Math.round(-delta / ALTO_ITEM);
    if (pasos !== 0) this.mover(this.indiceInicio + pasos);
  }

  alRueda(evento: WheelEvent): void {
    if (this.deshabilitado()) return;
    evento.preventDefault();
    const ahora = Date.now();
    if (ahora - this.ultimaRueda < 55) return;
    this.ultimaRueda = ahora;
    this.mover(this.indice() + (evento.deltaY > 0 ? 1 : -1));
  }

  alTecla(evento: KeyboardEvent): void {
    if (this.deshabilitado()) return;
    let siguiente: number | null = null;
    switch (evento.key) {
      case 'ArrowDown':
        siguiente = this.indice() + 1;
        break;
      case 'ArrowUp':
        siguiente = this.indice() - 1;
        break;
      case 'PageDown':
        siguiente = this.indice() + VISIBLES;
        break;
      case 'PageUp':
        siguiente = this.indice() - VISIBLES;
        break;
      case 'Home':
        siguiente = 0;
        break;
      case 'End':
        siguiente = this.valores().length - 1;
        break;
      default:
        return;
    }
    evento.preventDefault();
    this.mover(siguiente);
  }

  private mover(indice: number): void {
    const valores = this.valores();
    if (valores.length === 0) return;
    const acotado = Math.min(valores.length - 1, Math.max(0, indice));
    const siguiente = valores[acotado];
    if (siguiente === this.valor()) return;
    this.valorCambio.emit(siguiente);
  }
}
