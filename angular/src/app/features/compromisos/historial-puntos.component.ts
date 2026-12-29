import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
} from '@angular/core';

/** Un par rótulo/valor dentro de una versión del historial. */
export type ValorHistorial = {
  etiqueta: string;
  valor: string;
};

/** Una versión del historial: etiqueta visible y sus valores. */
export type VersionHistorial = {
  etiqueta: string;
  valores: readonly ValorHistorial[];
};

/**
 * Historial con «puntitos» para alternar entre versiones.
 *
 * Patrón reutilizable para secciones con historial (descripciones, clima
 * social, etc.): se le pasa la lista de versiones ordenada de la más reciente
 * a la más antigua y el componente muestra un punto por versión. El punto
 * activo pinta los valores de esa versión. No conoce el dominio: cualquier
 * sección puede construir sus `VersionHistorial` y reutilizarlo.
 */
@Component({
  selector: 'app-historial-puntos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="historial-puntos">
      @if (versiones().length === 0) {
        <p class="form-hint">Sin historial registrado.</p>
      } @else {
        <div class="historial-puntos-cabecera">
          <span class="historial-puntos-titulo">{{ titulo() }}</span>
          <div
            class="historial-puntos-puntos"
            role="tablist"
            [attr.aria-label]="'Versiones de ' + titulo()"
          >
            @for (version of versiones(); track $index) {
              <button
                type="button"
                class="historial-punto"
                role="tab"
                [class.activo]="$index === indice()"
                [attr.aria-selected]="$index === indice()"
                [attr.aria-label]="version.etiqueta"
                [attr.title]="version.etiqueta"
                (click)="seleccionar($index)"
              ></button>
            }
          </div>
        </div>
        @if (versionActual(); as actual) {
          <div class="historial-puntos-contenido" role="tabpanel">
            <p class="historial-puntos-meta">{{ actual.etiqueta }}</p>
            @for (valor of actual.valores; track valor.etiqueta) {
              <div class="historial-puntos-valor">
                <span class="form-label">{{ valor.etiqueta }}</span>
                <span>{{ valor.valor || '—' }}</span>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .historial-puntos {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .historial-puntos-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .historial-puntos-titulo {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .historial-puntos-puntos {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .historial-punto {
      width: 10px;
      height: 10px;
      padding: 0;
      border: 1px solid #9fb3c8;
      border-radius: 50%;
      background: #fff;
      cursor: pointer;
    }
    .historial-punto.activo {
      border-color: #2455a2;
      background: #2455a2;
    }
    .historial-punto:focus-visible {
      outline: 2px solid #2455a2;
      outline-offset: 2px;
    }
    .historial-puntos-contenido {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 6px;
      background: var(--paper, #fff);
      font-size: 12.5px;
      color: var(--ink-2, #3c4a59);
    }
    .historial-puntos-meta {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      font-weight: 600;
    }
    .historial-puntos-valor {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .historial-puntos-valor > span:last-child {
      line-height: 1.45;
      overflow-wrap: anywhere;
    }
  `,
})
export class HistorialPuntosComponent {
  readonly versiones = input<readonly VersionHistorial[]>([]);
  readonly titulo = input('Historial');

  readonly indice = signal(0);
  readonly versionActual = computed(() => this.versiones()[this.indice()] ?? null);

  constructor() {
    effect(() => {
      const total = this.versiones().length;
      if (total === 0) {
        if (this.indice() !== 0) this.indice.set(0);
        return;
      }
      if (this.indice() >= total) this.indice.set(0);
    });
  }

  seleccionar(indice: number): void {
    this.indice.set(indice);
  }
}
