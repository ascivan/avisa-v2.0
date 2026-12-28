import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  etiquetaCampo,
  type DiffResumen,
  type IaCita,
} from './seguimiento.mapeo';

/**
 * Vista de diff campo por campo y línea por línea.
 *
 * Se usa en la bandeja de propuestas, en el chat IA y en el preparador de
 * mediación. Muestra antes/después, resumen y citas/fragmentos; nunca aplica
 * nada por sí sola.
 */
@Component({
  selector: 'app-diff-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="diff">
      @if (titulo()) {
        <h4 class="diff-titulo">{{ titulo() }}</h4>
      }
      @if (resumen()) {
        <p class="diff-resumen">{{ resumen() }}</p>
      }

      @if (valorAnterior() !== null || valorPropuesto() !== null) {
        <div class="diff-par">
          <div class="diff-lado diff-antes">
            <span class="diff-etiqueta">Antes</span>
            <p>{{ valorAnterior() || '—' }}</p>
          </div>
          <div class="diff-lado diff-despues">
            <span class="diff-etiqueta">Después</span>
            <p>{{ valorPropuesto() || '—' }}</p>
          </div>
        </div>
      }

      @if (cambios().length > 0) {
        <ul class="diff-lineas">
          @for (cambio of cambios(); track $index) {
            <li [class]="'diff-linea diff-' + cambio.tipo">
              <span class="diff-marca">{{ marca(cambio.tipo) }}</span>
              <span>{{ cambio.texto }}</span>
            </li>
          }
        </ul>
      }

      @for (campo of campos(); track campo.campo) {
        <div class="diff-campo">
          <h5>{{ etiqueta(campo.campo) }}</h5>
          <div class="diff-par">
            <div class="diff-lado diff-antes">
              <span class="diff-etiqueta">Antes</span>
              <p>{{ campo.valorAnterior || '—' }}</p>
            </div>
            <div class="diff-lado diff-despues">
              <span class="diff-etiqueta">Después</span>
              <p>{{ campo.valorPropuesto || '—' }}</p>
            </div>
          </div>
          @if (campo.resumen) {
            <p class="diff-resumen">{{ campo.resumen }}</p>
          }
          @if (campo.cambios.length > 0) {
            <ul class="diff-lineas">
              @for (cambio of campo.cambios; track $index) {
                <li [class]="'diff-linea diff-' + cambio.tipo">
                  <span class="diff-marca">{{ marca(cambio.tipo) }}</span>
                  <span>{{ cambio.texto }}</span>
                </li>
              }
            </ul>
          }
        </div>
      }

      @if (citas().length > 0) {
        <div class="diff-citas">
          <span class="diff-etiqueta">Citas / fragmentos</span>
          <ul>
            @for (cita of citas(); track $index) {
              <li>
                <q>{{ cita.texto }}</q>
                @if (cita.fuente) {
                  <small>— {{ cita.fuente }}</small>
                }
              </li>
            }
          </ul>
        </div>
      }

      @if (!hayContenido()) {
        <p class="diff-vacio">Sin diferencias que mostrar.</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .diff {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .diff-titulo {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .diff-resumen {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
      line-height: 1.5;
    }
    .diff-par {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .diff-lado {
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      min-width: 0;
    }
    .diff-antes {
      border-left: 3px solid #c98a7f;
    }
    .diff-despues {
      border-left: 3px solid #5b9a7a;
    }
    .diff-lado p {
      margin: 4px 0 0;
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .diff-etiqueta {
      color: var(--muted, #5d6d7c);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .diff-lineas {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .diff-linea {
      display: flex;
      gap: 6px;
      padding: 3px 6px;
      border-radius: 4px;
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .diff-agregado {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .diff-eliminado {
      background: #fdeceb;
      color: #a3402f;
    }
    .diff-igual {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .diff-marca {
      font-weight: 700;
      flex: none;
    }
    .diff-campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .diff-campo h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .diff-citas {
      padding: 8px 10px;
      border: 1px dashed var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .diff-citas ul {
      margin: 6px 0 0;
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .diff-citas q {
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
    }
    .diff-citas small {
      display: block;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .diff-vacio {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
    }
    @media (max-width: 640px) {
      .diff-par {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DiffViewComponent {
  readonly diff = input<DiffResumen | null>(null);
  readonly valorAnterior = input<string | null>(null);
  readonly valorPropuesto = input<string | null>(null);
  readonly citas = input<readonly IaCita[]>([]);
  readonly titulo = input('');

  readonly resumen = computed(() => this.diff()?.resumen ?? null);
  readonly campos = computed(() => this.diff()?.campos ?? []);
  readonly cambios = computed(() => this.diff()?.cambios ?? []);

  readonly hayContenido = computed(
    () =>
      Boolean(this.resumen()) ||
      this.campos().length > 0 ||
      this.cambios().length > 0 ||
      this.valorAnterior() !== null ||
      this.valorPropuesto() !== null ||
      this.citas().length > 0,
  );

  etiqueta(campo: string): string {
    return etiquetaCampo(campo);
  }

  marca(tipo: string): string {
    if (tipo === 'agregado') return '+';
    if (tipo === 'eliminado') return '−';
    return '=';
  }
}
