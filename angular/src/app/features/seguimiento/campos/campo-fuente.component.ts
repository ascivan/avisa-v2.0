import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  FUENTES_TIPO,
  fuenteTipoDe,
  type FuenteTipo,
  type PoliticaFuente,
} from '../seguimiento.mapeo';

/**
 * Fuente verificable: tipo, texto/URL y documento UUID, con la política de
 * fuente y los avisos de fuente faltante según el modo (interno o público).
 */
@Component({
  selector: 'app-campo-fuente',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (politica(); as p) {
      <p class="act-politica form-campo-ancho" [class.act-politica-suave]="!p.requiereFuente">
        {{ p.mensaje }}
      </p>
    }

    @if (mostrarTipo()) {
      <div class="form-field form-campo">
        <label class="form-label" [attr.for]="idPrefijo() + '-fuente-tipo'">Tipo de fuente</label>
        <select
          [id]="idPrefijo() + '-fuente-tipo'"
          class="form-select"
          [value]="fuenteTipo()"
          [disabled]="soloLectura()"
          (change)="alCambiarTipo($event)"
        >
          <option value="" [selected]="!fuenteTipo()">Sin tipo</option>
          @for (opcion of fuentesTipo; track opcion.valor) {
            <option [value]="opcion.valor" [selected]="opcion.valor === fuenteTipo()">
              {{ opcion.etiqueta }}
            </option>
          }
        </select>
      </div>
    }

    @if (mostrarTexto()) {
      <div class="form-field form-campo">
        <label class="form-label" [attr.for]="idPrefijo() + '-fuente'">Fuente (texto o URL)</label>
        <input
          [id]="idPrefijo() + '-fuente'"
          class="form-input"
          type="text"
          placeholder="Relatoría 20-12-2026, Oficio 123-2026…"
          [value]="fuenteActualizacion()"
          [disabled]="soloLectura()"
          (input)="alCambiarFuente($event)"
        />
      </div>
    }

    @if (mostrarDocumento()) {
      <div class="form-field form-campo form-campo-ancho">
        <label class="form-label" [attr.for]="idPrefijo() + '-doc-fuente'">
          Documento fuente (UUID)
        </label>
        <input
          [id]="idPrefijo() + '-doc-fuente'"
          class="form-input"
          type="text"
          [value]="documentoFuenteId()"
          [disabled]="soloLectura()"
          (input)="alCambiarDocumento($event)"
        />
      </div>
    }

    @if (fuenteFaltante() && modo() === 'interno') {
      <p class="form-error form-campo-ancho" role="alert">
        FUENTE_REQUERIDA: el estado seleccionado exige fuente verificable.
      </p>
    } @else if (fuenteFaltante() && modo() === 'publico') {
      <p class="act-ayuda form-campo-ancho">
        Sin fuente: la propuesta se registrará y OAIPCS la marcará para revisión.
      </p>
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
    .act-politica {
      margin: 0;
      padding: 6px 8px;
      border-radius: 6px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .act-politica-suave {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .act-ayuda {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
  `,
})
export class CampoFuenteComponent {
  readonly fuenteTipo = input<FuenteTipo | ''>('');
  readonly fuenteActualizacion = input('');
  readonly documentoFuenteId = input('');
  readonly soloLectura = input(false);
  readonly idPrefijo = input('campo');
  readonly politica = input<PoliticaFuente | null>(null);
  readonly fuenteFaltante = input(false);
  readonly modo = input<'interno' | 'publico'>('interno');
  readonly mostrarTipo = input(true);
  readonly mostrarTexto = input(true);
  readonly mostrarDocumento = input(true);

  readonly fuenteTipoCambio = output<FuenteTipo | ''>();
  readonly fuenteCambio = output<string>();
  readonly documentoCambio = output<string>();

  readonly fuentesTipo = FUENTES_TIPO;

  alCambiarTipo(evento: Event): void {
    this.fuenteTipoCambio.emit(fuenteTipoDe((evento.target as HTMLSelectElement).value) ?? '');
  }

  alCambiarFuente(evento: Event): void {
    this.fuenteCambio.emit((evento.target as HTMLInputElement).value);
  }

  alCambiarDocumento(evento: Event): void {
    this.documentoCambio.emit((evento.target as HTMLInputElement).value);
  }
}
