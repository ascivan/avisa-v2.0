import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/**
 * Indicador y filtro opcional de «Bloqueo crónico» en acciones sensibles
 * (p. ej. ≥ 2 ciclos de 21 días sin movimiento o reincidencia).
 */
@Component({
  selector: 'app-bloqueo-cronico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bloqueo">
      @if (bloqueoCronico()) {
        <span class="bloqueo-badge" [attr.title]="detalle()">Bloqueo crónico</span>
        @if (detalle()) {
          <small class="bloqueo-detalle">{{ detalle() }}</small>
        }
      }
      @if (mostrarFiltro()) {
        <button
          type="button"
          class="bloqueo-chip"
          [class.bloqueo-chip-activo]="filtroActivo()"
          [attr.aria-pressed]="filtroActivo()"
          (click)="alternarFiltro()"
        >
          {{ filtroActivo() ? 'Filtro: bloqueo crónico' : 'Filtrar bloqueo crónico' }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
    }
    .bloqueo {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .bloqueo-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .bloqueo-detalle {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .bloqueo-chip {
      padding: 3px 9px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 999px;
      background: var(--paper, #fff);
      color: var(--muted, #5d6d7c);
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .bloqueo-chip-activo {
      border-color: #a3402f;
      background: #fdeceb;
      color: #a3402f;
    }
  `,
})
export class BloqueoCronicoComponent {
  readonly bloqueoCronico = input(false);
  readonly diasSinActualizacion = input<number | null>(null);
  readonly ciclos = input<number | null>(null);
  readonly mostrarFiltro = input(false);
  readonly filtroActivo = input(false);

  readonly filtroCambio = output<boolean>();

  readonly detalle = computed(() => {
    const ciclos = this.ciclos();
    if (ciclos !== null && ciclos > 0) {
      return `${ciclos} ciclo${ciclos === 1 ? '' : 's'} de 21 días sin movimiento`;
    }
    const dias = this.diasSinActualizacion();
    if (dias !== null && dias >= 42) {
      return `${dias} días sin movimiento (≥ 2 ciclos de 21 días)`;
    }
    return '';
  });

  alternarFiltro(): void {
    this.filtroCambio.emit(!this.filtroActivo());
  }
}
