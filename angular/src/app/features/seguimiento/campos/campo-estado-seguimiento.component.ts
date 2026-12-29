import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  ESTADOS_SEGUIMIENTO,
  esEstadoTerminal,
  estadoSeguimientoDe,
  type EstadoSeguimiento,
} from '../seguimiento.mapeo';

/**
 * Estado de seguimiento (5 valores) con aviso de estado terminal, motivo de
 * reapertura, propagación a hitos y error de confirmación.
 */
@Component({
  selector: 'app-campo-estado-seguimiento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form-field form-campo">
      <label class="form-label" [attr.for]="idPrefijo() + '-estado'">Estado de seguimiento</label>
      <select
        [id]="idPrefijo() + '-estado'"
        class="form-select"
        [value]="valor()"
        [disabled]="soloLectura()"
        (change)="alCambiarEstado($event)"
      >
        @for (opcion of estados; track opcion.valor) {
          <option [value]="opcion.valor" [selected]="opcion.valor === valor()">
            {{ opcion.etiqueta }}
          </option>
        }
      </select>

      @if (mostrarAvisoTerminal()) {
        <small class="act-ayuda">
          Estado terminal: reabrirlo exige motivo y rol Dirección OAIPCS / Administrador.
        </small>
      }

      @if (mostrarReapertura() && esReapertura()) {
        <div class="form-field form-campo">
          <label class="form-label" [attr.for]="idPrefijo() + '-motivo-reapertura'">
            Motivo de reapertura
          </label>
          <input
            [id]="idPrefijo() + '-motivo-reapertura'"
            class="form-input"
            type="text"
            [value]="motivoReapertura()"
            [disabled]="soloLectura()"
            (input)="alCambiarMotivo($event)"
          />
        </div>
      }

      @if (mostrarAplicarHitos() && hayHitos()) {
        <div class="form-field form-campo act-hitos-check">
          <label class="act-check">
            <input
              type="checkbox"
              [checked]="aplicarHitos()"
              [disabled]="soloLectura()"
              (change)="alCambiarAplicarHitos($event)"
            />
            Aplicar estado a hitos
          </label>
          <small class="act-ayuda">
            El compromiso tiene hitos: marque esta casilla para cambiar el estado del compromiso y
            propagarlo a los hitos.
          </small>
        </div>
      }

      @if (requiereConfirmarHitos()) {
        <p class="form-error" role="alert">
          El compromiso tiene hitos: marque «Aplicar estado a hitos» para cambiar el estado.
        </p>
      }
    </div>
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
    .act-ayuda {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      line-height: 1.4;
    }
    .act-check {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 600;
    }
  `,
})
export class CampoEstadoSeguimientoComponent {
  readonly valor = input<EstadoSeguimiento>('sin_informacion');
  readonly soloLectura = input(false);
  readonly idPrefijo = input('campo');
  readonly mostrarReapertura = input(false);
  readonly esReapertura = input(false);
  readonly motivoReapertura = input('');
  readonly mostrarAplicarHitos = input(false);
  readonly aplicarHitos = input(false);
  readonly hayHitos = input(false);
  readonly requiereConfirmarHitos = input(false);

  readonly valorCambio = output<EstadoSeguimiento>();
  readonly motivoCambio = output<string>();
  readonly aplicarHitosCambio = output<boolean>();

  readonly estados = ESTADOS_SEGUIMIENTO;

  readonly esTerminal = computed(() => esEstadoTerminal(this.valor()));
  readonly mostrarAvisoTerminal = computed(
    () => this.mostrarReapertura() && this.esTerminal(),
  );

  alCambiarEstado(evento: Event): void {
    this.valorCambio.emit(estadoSeguimientoDe((evento.target as HTMLSelectElement).value));
  }

  alCambiarMotivo(evento: Event): void {
    this.motivoCambio.emit((evento.target as HTMLInputElement).value);
  }

  alCambiarAplicarHitos(evento: Event): void {
    this.aplicarHitosCambio.emit((evento.target as HTMLInputElement).checked);
  }
}
