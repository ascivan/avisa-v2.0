import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { DiffViewComponent } from './diff-view.component';
import type { DiffCampo, DiffResumen } from './seguimiento.mapeo';

/**
 * Construye un diff campo por campo a partir de la propuesta y los valores
 * canónicos actuales. Se usa en el formulario público antes de enviar.
 */
export function diffDePropuesta(
  propuesta: Readonly<Record<string, string | number | null>> | null | undefined,
  valoresActuales: Readonly<Record<string, string | null>> | null | undefined,
): DiffResumen {
  const campos: DiffCampo[] = [];
  for (const [campo, valor] of Object.entries(propuesta ?? {})) {
    const anterior = valoresActuales?.[campo] ?? null;
    const propuesto = valor === null || valor === undefined ? null : String(valor);
    if ((anterior ?? '') === (propuesto ?? '')) continue;
    campos.push({
      campo,
      valorAnterior: anterior,
      valorPropuesto: propuesto,
      resumen: null,
      cambios: [],
    });
  }
  return {
    resumen: campos.length === 0 ? null : `${campos.length} campo(s) con cambios`,
    campos,
    cambios: [],
  };
}

/**
 * Vista previa del diff antes de enviar una propuesta pública. Acepta un diff
 * ya calculado o lo construye a partir de `propuesta` y `valoresActuales`.
 */
@Component({
  selector: 'app-diff-preview-publico',
  imports: [DiffViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="preview">
      <app-diff-view [diff]="diffEfectivo()" [titulo]="titulo()" />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .preview {
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
  `,
})
export class DiffPreviewPublicoComponent {
  readonly diff = input<DiffResumen | null>(null);
  readonly propuesta = input<Readonly<Record<string, string | number | null>> | null>(null);
  readonly valoresActuales = input<Readonly<Record<string, string | null>> | null>(null);
  readonly titulo = input('Vista previa de la propuesta');

  readonly diffEfectivo = computed<DiffResumen>(() => {
    const explicito = this.diff();
    if (explicito) return explicito;
    return diffDePropuesta(this.propuesta(), this.valoresActuales());
  });
}
