import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { DiffViewComponent } from './diff-view.component';
import {
  FUENTES_TIPO,
  claseDe,
  madurezProbatoriaDe,
  climaSocialDe,
  politicaFuenteDe,
  type ClaseCompromiso,
  type FuenteTipo,
  type IaCampoPropuesta,
  type IaPropuesta,
  type PoliticaFuente,
  type RespuestaActualizacion,
} from './seguimiento.mapeo';
import { SeguimientoService, type CuerpoAplicarIa } from './seguimiento.service';

type FuenteIa = {
  tipo: 'documento' | 'texto';
  documentoId?: string;
  titulo?: string;
  texto?: string;
  fecha?: string;
};

type MensajeChat = {
  rol: 'usuario' | 'asistente';
  texto: string;
};

/**
 * Chat opcional de IA para proponer una actualización.
 *
 * La IA nunca escribe el canónico: devuelve propuestas en diff view, campo por
 * campo, con citas, confianza y política de fuente. El humano aprueba campos y
 * «Aplicar aprobados» llama al endpoint de aplicación, que a su vez pasa por la
 * lógica canónica de cortes.
 */
@Component({
  selector: 'app-ia-chat',
  imports: [DiffViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ia-chat" aria-label="Asistente de actualización con IA">
      <header class="ia-cabecera">
        <div>
          <h4>Asistente IA</h4>
          <p class="ia-ayuda">
            Propone cambios en diff; nunca sobrescribe el compromiso. Usted aprueba campo por campo.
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
            <label class="form-label" for="ia-doc-id">ID de documento</label>
            <div class="ia-fila">
              <input
                id="ia-doc-id"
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
            <label class="form-label" for="ia-texto-titulo">Título del fragmento</label>
            <input
              id="ia-texto-titulo"
              class="form-input"
              type="text"
              placeholder="Ej. Nota de reunión 20-12-2026"
              [value]="textoTitulo()"
              (input)="textoTitulo.set(valorDe($event))"
            />
          </div>
          <div class="form-field">
            <label class="form-label" for="ia-texto-fuente">Texto de la fuente</label>
            <textarea
              id="ia-texto-fuente"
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
          placeholder="Ej. Actualiza con la relatoría adjunta y propone clima social."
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

      @if (mensajes().length > 0) {
        <div class="ia-historial" aria-label="Historial de la sesión">
          @for (mensaje of mensajes(); track $index) {
            <p [class]="'ia-mensaje ia-' + mensaje.rol">{{ mensaje.texto }}</p>
          }
        </div>
      }

      @if (propuesta(); as actual) {
        <div class="ia-propuesta">
          <div class="ia-propuesta-cabecera">
            <h5>Propuestas ({{ actual.propuestas.length }})</h5>
            <span class="ia-modelo">{{ actual.modelo || 'determinista' }}</span>
          </div>

          @for (campo of actual.propuestas; track campo.campo) {
            <article class="ia-campo" [class.ia-campo-bloqueado]="campo.bloqueado">
              <header class="ia-campo-cabecera">
                <label class="ia-check">
                  <input
                    type="checkbox"
                    [checked]="estaSeleccionado(campo.campo)"
                    [disabled]="!puedeSeleccionar(campo)"
                    (change)="alternarCampo(campo.campo, $event)"
                  />
                  <strong>{{ etiquetaCampo(campo.campo) }}</strong>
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

            <div class="ia-fuente-form">
              <div class="form-field">
                <label class="form-label" for="ia-fuente-tipo">Tipo de fuente</label>
                <select
                  id="ia-fuente-tipo"
                  class="form-select"
                  [value]="fuenteTipo()"
                  (change)="fuenteTipo.set(fuenteTipoDe($event))"
                >
                  <option value="">Sin tipo</option>
                  @for (opcion of fuentesTipo; track opcion.valor) {
                    <option [value]="opcion.valor" [selected]="opcion.valor === fuenteTipo()">
                      {{ opcion.etiqueta }}
                    </option>
                  }
                </select>
              </div>
              <div class="form-field">
                <label class="form-label" for="ia-fuente-texto">Fuente</label>
                <input
                  id="ia-fuente-texto"
                  class="form-input"
                  type="text"
                  placeholder="Relatoría 20-12-2026"
                  [value]="fuenteActualizacion()"
                  (input)="fuenteActualizacion.set(valorDe($event))"
                />
              </div>
              <div class="form-field">
                <label class="form-label" for="ia-doc-fuente">Documento fuente (UUID)</label>
                <input
                  id="ia-doc-fuente"
                  class="form-input"
                  type="text"
                  [value]="documentoFuenteId()"
                  (input)="documentoFuenteId.set(valorDe($event))"
                />
              </div>
              <div class="form-field">
                <label class="form-label" for="ia-nota">Nota</label>
                <input
                  id="ia-nota"
                  class="form-input"
                  type="text"
                  placeholder="Aplicado desde propuesta IA aprobada"
                  [value]="nota()"
                  (input)="nota.set(valorDe($event))"
                />
              </div>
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
              <span class="ia-ayuda">Su rol puede generar propuestas, pero no aplicarlas.</span>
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
    .ia-chat {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ia-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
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
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .ia-politica-suave {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .ia-politica-mensaje {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
    }
    .ia-paso {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .ia-paso h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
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
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 12px;
    }
    .ia-fuente-tipo {
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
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
      flex: 1 1 auto;
      min-width: 0;
    }
    .ia-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .ia-historial {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ia-mensaje {
      margin: 0;
      padding: 7px 10px;
      border-radius: 8px;
      font-size: 12px;
      line-height: 1.45;
    }
    .ia-usuario {
      background: var(--blue-pale, #e8f0fb);
      color: #23384d;
    }
    .ia-asistente {
      background: var(--canvas, #f1f4f7);
      color: var(--ink-2, #33475b);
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
      border-color: #e0b4ae;
      background: #fff8f7;
    }
    .ia-campo-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .ia-check {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
    }
    .ia-confianza {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .ia-politicas {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .ia-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .ia-badge-fuente {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .ia-badge-sin-evidencia {
      background: #fdeceb;
      color: #a3402f;
    }
    .ia-badge-bloqueado {
      background: #fdeceb;
      color: #a3402f;
    }
    .ia-aplicar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    @media (max-width: 640px) {
      .ia-fuente-form {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class IaChatComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly clase = input.required<ClaseCompromiso | string>();
  readonly politicaFuente = input<PoliticaFuente | null>(null);
  readonly soloLectura = input(false);
  readonly puedeGenerar = input(true);
  readonly puedeAplicar = input(true);
  readonly version = input<number | null>(null);
  readonly hitoId = input<string | null>(null);

  readonly aplicado = output<RespuestaActualizacion>();

  readonly fuentesTipo = FUENTES_TIPO;

  readonly fuentes = signal<readonly FuenteIa[]>([]);
  readonly documentoId = signal('');
  readonly textoTitulo = signal('');
  readonly textoFuente = signal('');
  readonly instruccion = signal('');
  readonly mensajes = signal<readonly MensajeChat[]>([]);
  readonly propuesta = signal<IaPropuesta | null>(null);
  readonly seleccion = signal<ReadonlySet<string>>(new Set());
  readonly generando = signal(false);
  readonly aplicando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly fuenteTipo = signal<FuenteTipo | ''>('');
  readonly fuenteActualizacion = signal('');
  readonly documentoFuenteId = signal('');
  readonly nota = signal('');

  private ultimoHitoId: string | null | undefined = undefined;

  constructor() {
    effect(() => {
      const hitoId = this.hitoId();
      if (hitoId === this.ultimoHitoId) return;
      this.ultimoHitoId = hitoId;
      untracked(() => {
        this.propuesta.set(null);
        this.seleccion.set(new Set());
        this.error.set(null);
        this.aviso.set(null);
      });
    });
  }

  readonly claseNormalizada = computed(() => claseDe(this.clase()));
  readonly politicaEfectiva = computed<PoliticaFuente>(
    () => this.politicaFuente() ?? politicaFuenteDe(this.claseNormalizada()),
  );

  readonly etiquetaCampo = (campo: string): string => {
    const mapa: Record<string, string> = {
      titulo: 'Título',
      descripcionInicial: 'Descripción inicial',
      descripcionActual: 'Descripción actual',
      estadoSeguimiento: 'Estado de seguimiento',
      fuenteTipo: 'Tipo de fuente',
      fuenteActualizacion: 'Fuente',
      cadenciaMeses: 'Cadencia (meses)',
      cadenciaDias: 'Cadencia (días)',
      madurezProbatoria: 'Madurez probatoria',
      climaSocial: 'Clima social',
      climaSocialNota: 'Nota de clima social',
      descripcion: 'Descripción',
      estado: 'Estado',
      responsableTexto: 'Responsable / área',
      unidad: 'Unidad',
      observacion: 'Observación',
    };
    return mapa[campo] ?? campo;
  };

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  fuenteTipoDe(evento: Event): FuenteTipo | '' {
    const valor = (evento.target as HTMLSelectElement).value;
    return (FUENTES_TIPO.find((opcion) => opcion.valor === valor)?.valor ?? '') as FuenteTipo | '';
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
    this.mensajes.update((actual) => [
      ...actual,
      { rol: 'usuario', texto: instruccion || 'Genera una propuesta con las fuentes adjuntas.' },
    ]);

    try {
      const resultado = await this.servicio.generarPropuestasIa(this.compromisoId(), {
        tipo: this.hitoId() ? 'hito' : 'actualizacion',
        hitoId: this.hitoId(),
        instruccion,
        fuentes: this.fuentes().map((fuente) => ({ ...fuente })),
      });
      this.propuesta.set(resultado);
      const seleccionables = resultado.propuestas
        .filter((campo) => !campo.bloqueado)
        .map((campo) => campo.campo);
      this.seleccion.set(new Set(seleccionables));
      this.mensajes.update((actual) => [
        ...actual,
        {
          rol: 'asistente',
          texto: `Generé ${resultado.propuestas.length} propuesta(s) con el modelo ${resultado.modelo || 'determinista'}. Revise el diff y apruebe los campos.`,
        },
      ]);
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
    const actual = this.propuesta();
    if (!actual) return;
    this.seleccion.set(
      new Set(actual.propuestas.filter((campo) => !campo.bloqueado).map((campo) => campo.campo)),
    );
  }

  limpiarSeleccion(): void {
    this.seleccion.set(new Set());
  }

  async aplicar(): Promise<void> {
    const actual = this.propuesta();
    if (!actual || this.aplicando()) return;
    const camposAprobados = [...this.seleccion()].filter((campo) => {
      const item = actual.propuestas.find((propuesta) => propuesta.campo === campo);
      return item !== undefined && item.valorPropuesto !== null && item.valorPropuesto !== undefined;
    });
    if (camposAprobados.length === 0) {
      this.error.set('Seleccione al menos un campo aprobado con valor propuesto.');
      return;
    }

    const cuerpo: CuerpoAplicarIa = { camposAprobados };
    if (this.fuenteTipo()) cuerpo.fuenteTipo = this.fuenteTipo();
    const fuenteActualizacion = this.fuenteActualizacion().trim();
    if (fuenteActualizacion) cuerpo.fuenteActualizacion = fuenteActualizacion;
    const documentoFuenteId = this.documentoFuenteId().trim();
    if (documentoFuenteId) cuerpo.documentoFuenteId = documentoFuenteId;
    if (this.seleccion().has('madurezProbatoria')) {
      const madurez = madurezProbatoriaDe(this.valorAprobado(actual, 'madurezProbatoria'));
      if (madurez) cuerpo.madurezProbatoria = madurez;
    }
    if (this.seleccion().has('climaSocial')) {
      const clima = climaSocialDe(this.valorAprobado(actual, 'climaSocial'));
      if (clima) cuerpo.climaSocial = clima;
    }
    if (this.version() !== null) cuerpo.version = this.version() ?? undefined;
    const nota = this.nota().trim();
    if (nota) cuerpo.nota = nota;

    this.aplicando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    try {
      const resultado = await this.servicio.aplicarPropuestaIA(
        this.compromisoId(),
        actual.propuestaId,
        cuerpo,
      );
      const esHito = actual.tipo === 'hito' || this.hitoId() !== null;
      this.aviso.set(
        resultado.sinCambios
          ? 'Sin cambios efectivos; no se actualizó la fecha.'
          : esHito
            ? 'Propuesta aplicada al hito.'
            : 'Propuesta aplicada con corte canónico.',
      );
      this.propuesta.set(null);
      this.seleccion.set(new Set());
      this.aplicado.emit(resultado);
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo aplicar la propuesta.').message);
    } finally {
      this.aplicando.set(false);
    }
  }

  private valorAprobado(actual: IaPropuesta, campo: string): string | null {
    if (!this.seleccion().has(campo)) return null;
    return actual.propuestas.find((item) => item.campo === campo)?.valorPropuesto ?? null;
  }
}
