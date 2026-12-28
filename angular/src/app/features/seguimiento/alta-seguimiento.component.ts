import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import {
  normalizarColeccion,
  urlConParametros,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import {
  TIPOS_COMPROMISO,
  aCatalogosCompromiso,
  type CatalogosCompromiso,
} from '../compromisos/compromiso.mapeo';
import { aMesa, type Mesa } from '../mesas/mesa.mapeo';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import {
  ESTADOS_SEGUIMIENTO,
  FUENTES_TIPO,
  estadoSeguimientoDe,
  fuenteTipoDe,
  type ClimaSocial,
  type EstadoSeguimiento,
  type FuenteTipo,
  type MadurezProbatoria,
} from './seguimiento.mapeo';
import { SeguimientoService, type CuerpoAltaCompromiso } from './seguimiento.service';

/**
 * Alta rápida de acciones sensibles y compromisos multisectoriales.
 *
 * Reutiliza `POST /api/v1/commitments` (que soporta las tres clases) con los
 * campos propios de cada clase: unidad y cadencia en días para acciones
 * sensibles; mesa/espacio y cadencia en meses para multisectoriales.
 */
@Component({
  selector: 'app-alta-seguimiento',
  imports: [ClimaSocialSelectorComponent, MadurezProbatoriaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="drawer-scrim" (click)="alFondo($event)">
      <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="alta-seg-titulo">
        <header class="drawer-head">
          <div>
            <p class="micro-label">Nuevo registro</p>
            <h2 id="alta-seg-titulo">
              {{ clase() === 'accion_sensible' ? 'Nueva acción sensible' : 'Nuevo compromiso multisectorial' }}
            </h2>
          </div>
          <button type="button" class="icon-button" aria-label="Cerrar" (click)="cerrar()">
            ✕
          </button>
        </header>

        <div class="drawer-body">
          @if (error(); as mensaje) {
            <p class="form-error" role="alert">{{ mensaje }}</p>
          }

          <section class="detail-section">
            <div class="form-field">
              <label class="form-label" for="alta-seg-accion">Acción / compromiso</label>
              <textarea
                id="alta-seg-accion"
                class="form-textarea"
                rows="3"
                [value]="accion()"
                (input)="accion.set(valorDe($event))"
              ></textarea>
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-titulo-campo">Título (opcional)</label>
              <input
                id="alta-seg-titulo-campo"
                class="form-input"
                type="text"
                [value]="titulo()"
                (input)="titulo.set(valorDe($event))"
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-desc-inicial">Descripción inicial</label>
              <textarea
                id="alta-seg-desc-inicial"
                class="form-textarea"
                rows="2"
                [value]="descripcionInicial()"
                (input)="descripcionInicial.set(valorDe($event))"
              ></textarea>
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-desc-actual">Descripción actual</label>
              <textarea
                id="alta-seg-desc-actual"
                class="form-textarea"
                rows="2"
                [value]="descripcionActual()"
                (input)="descripcionActual.set(valorDe($event))"
              ></textarea>
            </div>

            @if (clase() === 'multisectorial') {
              <div class="form-field">
                <label class="form-label" for="alta-seg-mesa">Mesa / espacio de diálogo</label>
                <select
                  id="alta-seg-mesa"
                  class="form-select"
                  [value]="mesaId()"
                  (change)="mesaId.set(valorDe($event))"
                >
                  <option value="" [selected]="!mesaId()">Seleccione una mesa</option>
                  @for (mesa of mesas(); track mesa.id) {
                    <option [value]="mesa.id" [selected]="mesa.id === mesaId()">
                      {{ mesa.codigo }} · {{ mesa.titulo }}
                    </option>
                  }
                </select>
              </div>
            }

            <div class="form-field">
              <label class="form-label" for="alta-seg-unidad">
                Unidad responsable
                @if (clase() === 'accion_sensible') {
                  <span aria-hidden="true">*</span>
                }
              </label>
              <select
                id="alta-seg-unidad"
                class="form-select"
                [value]="unidad()"
                (change)="unidad.set(valorDe($event))"
              >
                <option value="" [selected]="!unidad()">Seleccione una unidad</option>
                @for (opcion of unidades(); track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === unidad()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-estado">Estado de seguimiento</label>
              <select
                id="alta-seg-estado"
                class="form-select"
                [value]="estadoSeguimiento()"
                (change)="estadoSeguimiento.set(estadoDe($event))"
              >
                @for (opcion of estados; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === estadoSeguimiento()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-tipo">Tipo</label>
              <select
                id="alta-seg-tipo"
                class="form-select"
                [value]="tipo()"
                (change)="tipo.set(valorDe($event))"
              >
                @for (opcion of tipos; track opcion) {
                  <option [value]="opcion" [selected]="opcion === tipo()">{{ opcion }}</option>
                }
              </select>
            </div>

            @if (clase() === 'accion_sensible') {
              <div class="form-field">
                <label class="form-label" for="alta-seg-cadencia-dias">Cadencia (días, 1–21)</label>
                <input
                  id="alta-seg-cadencia-dias"
                  class="form-input"
                  type="number"
                  min="1"
                  max="21"
                  [value]="cadenciaDias()"
                  (input)="cadenciaDias.set(numeroDe($event))"
                />
              </div>
              <app-madurez-probatoria
                [valor]="madurezProbatoria()"
                [id]="'alta-seg-madurez'"
                (valorCambio)="madurezProbatoria.set($event)"
              />
            } @else {
              <div class="form-field">
                <label class="form-label" for="alta-seg-cadencia-meses">Cadencia (meses, 1–10)</label>
                <input
                  id="alta-seg-cadencia-meses"
                  class="form-input"
                  type="number"
                  min="1"
                  max="10"
                  [value]="cadenciaMeses()"
                  (input)="cadenciaMeses.set(numeroDe($event))"
                />
              </div>
            }

            <app-clima-social-selector
              [valor]="climaSocial()"
              [nota]="climaSocialNota()"
              [id]="'alta-seg-clima'"
              (valorCambio)="climaSocial.set($event)"
              (notaCambio)="climaSocialNota.set($event)"
            />

            <div class="form-field">
              <label class="form-label" for="alta-seg-fuente-tipo">Tipo de fuente</label>
              <select
                id="alta-seg-fuente-tipo"
                class="form-select"
                [value]="fuenteTipo()"
                (change)="fuenteTipo.set(fuenteTipoDeSelect($event))"
              >
                <option value="" [selected]="!fuenteTipo()">Sin tipo</option>
                @for (opcion of fuentesTipo; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === fuenteTipo()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-fuente">Fuente (texto o URL)</label>
              <input
                id="alta-seg-fuente"
                class="form-input"
                type="text"
                [value]="fuenteActualizacion()"
                (input)="fuenteActualizacion.set(valorDe($event))"
              />
            </div>

            <div class="form-field">
              <label class="form-label" for="alta-seg-doc">Documento fuente (UUID)</label>
              <input
                id="alta-seg-doc"
                class="form-input"
                type="text"
                [value]="documentoFuenteId()"
                (input)="documentoFuenteId.set(valorDe($event))"
              />
            </div>
          </section>

          <div class="alta-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando() || !accion().trim()"
              (click)="guardar()"
            >
              {{ guardando() ? 'Guardando…' : 'Registrar' }}
            </button>
            <button type="button" class="button-secondary" (click)="cerrar()">Cancelar</button>
          </div>
        </div>
      </aside>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .alta-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
    }
  `,
})
export class AltaSeguimientoComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly clase = input.required<'accion_sensible' | 'multisectorial'>();
  readonly cerrado = output<void>();
  readonly creado = output<void>();

  readonly estados = ESTADOS_SEGUIMIENTO;
  readonly fuentesTipo = FUENTES_TIPO;
  readonly tipos = TIPOS_COMPROMISO;

  readonly accion = signal('');
  readonly titulo = signal('');
  readonly descripcionInicial = signal('');
  readonly descripcionActual = signal('');
  readonly mesaId = signal('');
  readonly unidad = signal('');
  readonly estadoSeguimiento = signal<EstadoSeguimiento>('sin_informacion');
  readonly tipo = signal<string>('Actividad');
  readonly cadenciaMeses = signal(1);
  readonly cadenciaDias = signal(21);
  readonly madurezProbatoria = signal<MadurezProbatoria | null>('verbal');
  readonly climaSocial = signal<ClimaSocial | null>(null);
  readonly climaSocialNota = signal('');
  readonly fuenteTipo = signal<FuenteTipo | ''>('');
  readonly fuenteActualizacion = signal('');
  readonly documentoFuenteId = signal('');
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);

  private readonly catalogoRecurso = consulta<CatalogosCompromiso>({
    fuente: () => urlApi('/v1/catalogs'),
    esquema: aCatalogosCompromiso,
  });

  readonly unidades = computed(() => this.catalogoRecurso.valor()?.unidades ?? []);

  private readonly mesasRecurso = consulta<Mesa[]>({
    fuente: () =>
      this.clase() === 'multisectorial'
        ? urlConParametros(urlApi('/v1/mesas'), { tamano: 100 })
        : null,
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aMesa),
  });

  readonly mesas = computed(() => this.mesasRecurso.valor() ?? []);

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  numeroDe(evento: Event): number {
    const valor = Number((evento.target as HTMLInputElement).value);
    return Number.isFinite(valor) ? Math.trunc(valor) : 0;
  }

  estadoDe(evento: Event): EstadoSeguimiento {
    return estadoSeguimientoDe((evento.target as HTMLSelectElement).value);
  }

  fuenteTipoDeSelect(evento: Event): FuenteTipo | '' {
    return fuenteTipoDe((evento.target as HTMLSelectElement).value) ?? '';
  }

  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrar();
  }

  cerrar(): void {
    this.cerrado.emit();
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    const accion = this.accion().trim();
    if (!accion) {
      this.error.set('La acción o compromiso es obligatorio.');
      return;
    }
    if (this.clase() === 'accion_sensible' && !this.unidad().trim()) {
      this.error.set('Seleccione la unidad responsable.');
      return;
    }
    if (this.clase() === 'multisectorial' && !this.mesaId().trim()) {
      this.error.set('Seleccione la mesa o espacio de diálogo.');
      return;
    }

    const cuerpo: CuerpoAltaCompromiso = {
      clase: this.clase(),
      accion,
      estadoSeguimiento: this.estadoSeguimiento(),
      tipo: this.tipo(),
    };
    if (this.titulo().trim()) cuerpo.titulo = this.titulo().trim();
    if (this.descripcionInicial().trim()) {
      cuerpo.descripcionInicial = this.descripcionInicial().trim();
    }
    if (this.descripcionActual().trim()) {
      cuerpo.descripcionActual = this.descripcionActual().trim();
    }
    if (this.unidad().trim()) cuerpo.unidad = this.unidad().trim();
    if (this.clase() === 'multisectorial') {
      cuerpo.mesaId = this.mesaId().trim();
      cuerpo.cadenciaMeses = this.cadenciaMeses();
    } else {
      cuerpo.cadenciaDias = this.cadenciaDias();
      cuerpo.madurezProbatoria = this.madurezProbatoria() ?? 'verbal';
    }
    if (this.climaSocial()) cuerpo.climaSocial = this.climaSocial()!;
    if (this.climaSocialNota().trim()) {
      cuerpo.climaSocialNota = this.climaSocialNota().trim();
    }
    if (this.fuenteTipo()) cuerpo.fuenteTipo = this.fuenteTipo();
    if (this.fuenteActualizacion().trim()) {
      cuerpo.fuenteActualizacion = this.fuenteActualizacion().trim();
    }
    if (this.documentoFuenteId().trim()) {
      cuerpo.documentoFuenteId = this.documentoFuenteId().trim();
    }

    this.guardando.set(true);
    this.error.set(null);
    try {
      await this.servicio.crearCompromiso(cuerpo);
      this.creado.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo crear el compromiso.').message);
    } finally {
      this.guardando.set(false);
    }
  }
}
