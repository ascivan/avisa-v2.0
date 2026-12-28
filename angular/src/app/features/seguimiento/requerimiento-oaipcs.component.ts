import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { formatearFecha } from '../../shared/formato-fecha';

export type RequerimientoOaipcsValor = {
  requerimientoOficio: string;
  requerimientoFecha: string | null;
  requerimientoDestinatario: string;
};

/**
 * Campos del requerimiento OAIPCS en acciones sensibles: número de oficio,
 * fecha y destinatario. Se muestran en solo lectura o como formulario.
 */
@Component({
  selector: 'app-requerimiento-oaipcs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="requerimiento">
      @if (soloLectura()) {
        <div class="requerimiento-datos">
          <div>
            <span>Oficio</span>
            <strong>{{ oficio() || '—' }}</strong>
          </div>
          <div>
            <span>Fecha</span>
            <strong>{{ fechaFormateada() }}</strong>
          </div>
          <div>
            <span>Destinatario</span>
            <strong>{{ destinatario() || '—' }}</strong>
          </div>
        </div>
      } @else {
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label" [attr.for]="'req-oficio-' + id()">Oficio / requerimiento</label>
            <input
              class="form-input"
              type="text"
              [id]="'req-oficio-' + id()"
              placeholder="Oficio 123-2026-OAIPCS"
              [value]="oficioEdit()"
              (input)="alCambiarOficio($event)"
            />
          </div>
          <div class="form-field">
            <label class="form-label" [attr.for]="'req-fecha-' + id()">Fecha del requerimiento</label>
            <input
              class="form-input"
              type="date"
              [id]="'req-fecha-' + id()"
              [value]="fechaEdit()"
              (input)="alCambiarFecha($event)"
            />
          </div>
          <div class="form-field">
            <label class="form-label" [attr.for]="'req-destinatario-' + id()">Destinatario</label>
            <input
              class="form-input"
              type="text"
              [id]="'req-destinatario-' + id()"
              placeholder="Dirección / unidad responsable"
              [value]="destinatarioEdit()"
              (input)="alCambiarDestinatario($event)"
            />
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .requerimiento-datos {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .requerimiento-datos > div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .requerimiento-datos span {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .requerimiento-datos strong {
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    @media (max-width: 640px) {
      .requerimiento-datos {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class RequerimientoOaipcsComponent {
  readonly oficio = input<string | null>(null);
  readonly fecha = input<string | null>(null);
  readonly destinatario = input<string | null>(null);
  readonly soloLectura = input(false);
  readonly id = input('requerimiento');

  readonly cambio = output<RequerimientoOaipcsValor>();

  readonly oficioEdit = signal('');
  readonly fechaEdit = signal('');
  readonly destinatarioEdit = signal('');

  readonly fechaFormateada = () => formatearFecha(this.fecha());

  constructor() {
    effect(() => {
      const oficio = this.oficio() ?? '';
      const fecha = this.fecha() ?? '';
      const destinatario = this.destinatario() ?? '';
      untracked(() => {
        this.oficioEdit.set(oficio);
        this.fechaEdit.set(fecha);
        this.destinatarioEdit.set(destinatario);
      });
    });
  }

  alCambiarOficio(evento: Event): void {
    this.oficioEdit.set((evento.target as HTMLInputElement).value);
    this.emitir();
  }

  alCambiarFecha(evento: Event): void {
    this.fechaEdit.set((evento.target as HTMLInputElement).value);
    this.emitir();
  }

  alCambiarDestinatario(evento: Event): void {
    this.destinatarioEdit.set((evento.target as HTMLInputElement).value);
    this.emitir();
  }

  private emitir(): void {
    this.cambio.emit({
      requerimientoOficio: this.oficioEdit().trim(),
      requerimientoFecha: this.fechaEdit().trim() || null,
      requerimientoDestinatario: this.destinatarioEdit().trim(),
    });
  }
}
