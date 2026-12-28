import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { DiffViewComponent } from './diff-view.component';
import {
  claseDe,
  etiquetaCampo,
  politicaFuenteDe,
  type ClaseCompromiso,
  type IaCampoPropuesta,
  type IaExtraccionAlta,
  type PoliticaFuente,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

type FuenteIa = {
  tipo: 'documento' | 'texto';
  documentoId?: string;
  titulo?: string;
  texto?: string;
  fecha?: string;
};

export type CamposIaAlta = {
  extraccionId: string;
  camposAprobados: string[];
  valores: Record<string, string>;
};

/**
 * Extracción asistida por IA para los modales de ALTA.
 *
 * Reutiliza el patrón del chat de modificación: fuentes + instrucción →
 * propuestas por campo con citas y confianza → aprobación humana campo por
 * campo → los campos aprobados se emiten al formulario del alta. La IA nunca
 * escribe en la base de datos ni guarda el registro.
 */
@Component({
  selector: 'app-ia-alta',
  imports: [DiffViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ia-alta" aria-label="Extracción asistida por IA para el alta">
      <header class="ia-cabecera">
        <div>
          <h4>Extraer con IA</h4>
          <p class="ia-ayuda">
            Extrae campos desde las fuentes; nunca guarda el registro. Usted aprueba campo por
            campo y luego guarda el alta.
          </p>
        </div>
        @if (politicaEfectiva(); as politica) {
          <span class="ia-politica" [class.ia-politica-suave]="!politica.requiereFuente">
            {{ politica.requiereFuente ? 'Requiere fuente verificable' : 'Fuente opcional' }}
          </span>
        }
      </header>

      @if (politicaEfectiva(); as politica) {
        <p class="ia-politica-mensaje">{{ politica.mensaje }}</p>
      }

      <div class="ia-paso">
        <h5>1 · Fuentes</h5>
        @if (fuentes().length > 0) {
          <ul class="ia-fuentes">
            @for (fuente of fuentes(); track $index) {
              <li>
                <span class="ia-fuente-tipo">{{ fuente.tipo === 'documento' ? 'Documento' : 'Texto' }}</span>
                <span>{{ fuente.titulo || fuente.documentoId || 'Fragmento' }}</span>
                @if (fuente.fecha) {
                  <small>{{ fuente.fecha }}</small>
                }
                <button type="button" class="link-button" (click)="quitarFuente($index)">Quitar</button>
              </li>
            }
          </ul>
        } @else {
          <p class="ia-ayuda">Sin fuentes seleccionadas. Puede añadir un documento o un fragmento de texto.</p>
        }

        <div class="ia-fuente-form">
          <div class="form-field">
            <label class="form-label" for="ia-alta-doc-id">ID de documento</label>
            <div class="ia-fila">
              <input
                id="ia-alta-doc-id"
                class="form-input"
                type="text"
                placeholder="UUID del documento del caso"
                [value]="documentoId()"
                (input)="documentoId.set(valorDe($event))"
              />
              <button type="button" class="button-secondary" (click)="agregarDocumento()">
                Añadir documento
              </button>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="ia-alta-texto-titulo">Título del fragmento</label>
            <input
              id="ia-alta-texto-titulo"
              class="form-input"
              type="text"
              placeholder="Ej. Relatoría de reunión 20-12-2026"
              [value]="textoTitulo()"
              (input)="textoTitulo.set(valorDe($event))"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="ia-alta-texto-fuente">Texto de la fuente</label>
            <textarea
              id="ia-alta-texto-fuente"
              class="form-textarea"
              rows="3"
              placeholder="Pegue aquí la relatoría, oficio o nota…"
              [value]="textoFuente()"
              (input)="textoFuente.set(valorDe($event))"
            ></textarea>
            <button type="button" class="button-secondary" (click)="agregarTexto()">
              Añadir fragmento
            </button>
          </div>
        </div>
      </div>

      <div class="ia-paso">
        <h5>2 · Instrucción</h5>
        <textarea
          class="form-textarea"
          rows="2"
          placeholder="Ej. Extrae los campos del compromiso desde la relatoría adjunta."
          [value]="instruccion()"
          [disabled]="soloLectura() || !puedeGenerar()"
          (input)="instruccion.set(valorDe($event))"
        ></textarea>
        <div class="ia-acciones">
          <button
            type="button"
            class="button-primary"
            [disabled]="generando() || soloLectura() || !puedeGenerar()"
            (click)="generar()"
          >
            {{ generando() ? 'Generando…' : 'Generar propuestas' }}
          </button>
          @if (!puedeGenerar()) {
            <span class="ia-ayuda">Su rol no puede generar propuestas IA.</span>
          }
        </div>
      </div>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (propuesta(); as actual) {
        <div class="ia-propuesta">
          <div class="ia-propuesta-cabecera">
            <h5>Propuestas ({{ propuestasVisibles().length }})</h5>
            <span class="ia-modelo">{{ actual.modelo || 'determinista' }}</span>
          </div>

          @for (campo of propuestasVisibles(); track campo.campo) {
            <article class="ia-campo" [class.ia-campo-bloqueado]="campo.bloqueado">
              <header class="ia-campo-cabecera">
                <label class="ia-check">
                  <input
                    type="checkbox"
                    [checked]="estaSeleccionado(campo.campo)"
                    [disabled]="!puedeSeleccionar(campo)"
                    (change)="alternarCampo(campo.campo, $event)"
                  />
                  <strong>{{ etiqueta(campo.campo) }}</strong>
                </label>
                <span class="ia-confianza">Confianza: {{ campo.confianza || '—' }}</span>
              </header>

              <div class="ia-politicas">
                @if (campo.requiereFuente) {
                  <span class="ia-badge ia-badge-fuente">Requiere fuente verificable</span>
                }
                @if (campo.sinEvidencia) {
                  <span class="ia-badge ia-badge-sin-evidencia">
                    Sin respaldo documental (reporte verbal / borrador)
                  </span>
                }
                @if (campo.bloqueado) {
                  <span class="ia-badge ia-badge-bloqueado">Bloqueado: falta fuente</span>
                }
              </div>

              <app-diff-view
                [diff]="campo.diff"
                [valorAnterior]="campo.valorAnterior"
                [valorPropuesto]="campo.valorPropuesto"
                [citas]="campo.citas"
              />
            </article>
          }

          <div class="ia-aplicar">
            <div class="ia-acciones">
              <button type="button" class="button-secondary" (click)="aprobarTodos()">
                Aprobar todos
              </button>
              <button type="button" class="button-secondary" (click)="limpiarSeleccion()">
                Limpiar selección
              </button>
            </div>

            <button
              type="button"
              class="button-primary"
              [disabled]="aplicando() || soloLectura() || !puedeAplicar() || seleccion().size === 0"
              (click)="aplicar()"
            >
              {{ aplicando() ? 'Aplicando…' : 'Aplicar aprobados' }}
            </button>
            @if (!puedeAplicar()) {
              <span class="ia-ayuda">Su rol puede generar propuestas, pero no aplicarlas al formulario.</span>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .ia-alta {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 10px;
      background: var(--paper, #fff);
    }
    .ia-cabecera {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .ia-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .ia-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .ia-politica {
      padding: 3px 8px;
      border-radius: 999px;
      background: #e7f4ec;
      color: #1f6b3a;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .ia-politica-suave {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .ia-politica-mensaje {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .ia-paso {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ia-paso h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12px;
      font-weight: 700;
    }
    .ia-fuentes {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .ia-fuentes li {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      font-size: 12px;
      color: var(--ink-2, #33475b);
    }
    .ia-fuente-tipo {
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .ia-fuente-form {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .ia-fila {
      display: flex;
      gap: 6px;
    }
    .ia-fila .form-input {
      flex: 1;
      min-width: 0;
    }
    .ia-acciones {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ia-propuesta {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ia-propuesta-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .ia-propuesta-cabecera h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .ia-modelo {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .ia-campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .ia-campo-bloqueado {
      opacity: 0.75;
    }
    .ia-campo-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ia-check {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      color: var(--ink, #17283a);
    }
    .ia-confianza {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .ia-politicas {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .ia-badge {
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .ia-badge-fuente {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .ia-badge-sin-evidencia {
      background: #fff4e0;
      color: #8a5a00;
    }
    .ia-badge-bloqueado {
      background: #fdeceb;
      color: #a3402f;
    }
    .ia-aplicar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--line, #dbe3ea);
    }
    @media (max-width: 640px) {
      .ia-fuente-form {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class IaAltaComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly clase = input.required<ClaseCompromiso | string>();
  readonly soloLectura = input(false);
  readonly puedeGenerar = input(true);
  readonly puedeAplicar = input(true);
  readonly camposPermitidos = input<readonly string[] | null>(null);

  readonly aplicado = output<CamposIaAlta>();

  readonly fuentes = signal<readonly FuenteIa[]>([]);
  readonly documentoId = signal('');
  readonly textoTitulo = signal('');
  readonly textoFuente = signal('');
  readonly instruccion = signal('');
  readonly propuesta = signal<IaExtraccionAlta | null>(null);
  readonly seleccion = signal<ReadonlySet<string>>(new Set());
  readonly generando = signal(false);
  readonly aplicando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly claseNormalizada = computed(() => claseDe(this.clase()));
  readonly politicaEfectiva = computed<PoliticaFuente>(
    () => this.propuesta()?.politicaFuente ?? politicaFuenteDe(this.claseNormalizada()),
  );
  readonly propuestasVisibles = computed<readonly IaCampoPropuesta[]>(() => {
    const actual = this.propuesta();
    if (!actual) return [];
    const permitidos = this.camposPermitidos();
    if (!permitidos) return actual.propuestas;
    return actual.propuestas.filter((campo) => permitidos.includes(campo.campo));
  });

  etiqueta(campo: string): string {
    return etiquetaCampo(campo);
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  agregarDocumento(): void {
    const documentoId = this.documentoId().trim();
    if (!documentoId) return;
    this.fuentes.update((actual) => [...actual, { tipo: 'documento', documentoId }]);
    this.documentoId.set('');
  }

  agregarTexto(): void {
    const texto = this.textoFuente().trim();
    if (!texto) return;
    this.fuentes.update((actual) => [
      ...actual,
      {
        tipo: 'texto',
        titulo: this.textoTitulo().trim() || 'Fragmento',
        texto,
      },
    ]);
    this.textoTitulo.set('');
    this.textoFuente.set('');
  }

  quitarFuente(indice: number): void {
    this.fuentes.update((actual) => actual.filter((_, pos) => pos !== indice));
  }

  async generar(): Promise<void> {
    if (this.generando()) return;
    const instruccion = this.instruccion().trim();
    if (!instruccion && this.fuentes().length === 0) {
      this.error.set('Escriba una instrucción o añada al menos una fuente.');
      return;
    }

    this.generando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    try {
      const resultado = await this.servicio.generarExtraccionAltaIa({
        clase: this.claseNormalizada(),
        instruccion,
        fuentes: this.fuentes().map((fuente) => ({ ...fuente })),
      });
      this.propuesta.set(resultado);
      const visibles = this.filtrar(resultado.propuestas);
      this.seleccion.set(
        new Set(visibles.filter((campo) => !campo.bloqueado).map((campo) => campo.campo)),
      );
      this.aviso.set(
        `Generé ${visibles.length} propuesta(s) con el modelo ${resultado.modelo || 'determinista'}. Revise el diff y apruebe los campos.`,
      );
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron generar las propuestas.').message);
    } finally {
      this.generando.set(false);
    }
  }

  estaSeleccionado(campo: string): boolean {
    return this.seleccion().has(campo);
  }

  puedeSeleccionar(campo: IaCampoPropuesta): boolean {
    return !campo.bloqueado && !this.soloLectura() && this.puedeAplicar();
  }

  alternarCampo(campo: string, evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.seleccion.update((actual) => {
      const siguiente = new Set(actual);
      if (marcado) siguiente.add(campo);
      else siguiente.delete(campo);
      return siguiente;
    });
  }

  aprobarTodos(): void {
    this.seleccion.set(
      new Set(
        this.propuestasVisibles()
          .filter((campo) => !campo.bloqueado)
          .map((campo) => campo.campo),
      ),
    );
  }

  limpiarSeleccion(): void {
    this.seleccion.set(new Set());
  }

  aplicar(): void {
    const actual = this.propuesta();
    if (!actual || this.aplicando()) return;
    const visibles = this.propuestasVisibles();
    const camposAprobados = [...this.seleccion()].filter((campo) => {
      const item = visibles.find((propuesta) => propuesta.campo === campo);
      return item !== undefined && item.valorPropuesto !== null && item.valorPropuesto !== undefined;
    });
    if (camposAprobados.length === 0) {
      this.error.set('Seleccione al menos un campo aprobado con valor propuesto.');
      return;
    }

    const valores: Record<string, string> = {};
    for (const campo of camposAprobados) {
      const item = visibles.find((propuesta) => propuesta.campo === campo);
      if (item?.valorPropuesto) valores[campo] = item.valorPropuesto;
    }

    this.aplicando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      this.aplicado.emit({
        extraccionId: actual.extraccionId,
        camposAprobados,
        valores,
      });
      this.aviso.set('Campos aprobados aplicados al formulario. Revise y guarde el alta.');
    } finally {
      this.aplicando.set(false);
    }
  }

  private filtrar(propuestas: readonly IaCampoPropuesta[]): readonly IaCampoPropuesta[] {
    const permitidos = this.camposPermitidos();
    if (!permitidos) return propuestas;
    return propuestas.filter((campo) => permitidos.includes(campo.campo));
  }
}
