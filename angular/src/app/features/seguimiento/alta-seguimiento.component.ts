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
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
} from '../../core/feature-flags/feature-flags.service';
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
import { AutoDescripcionInicialComponent } from './auto-descripcion-inicial.component';
import { CausaRaizComponent, type CausaRaizValor } from './causa-raiz.component';
import { IaAltaComponent, type CamposIaAlta } from './ia-alta.component';
import { ClimaSocialSelectorComponent } from './clima-social-selector.component';
import { ExpectativaConfianzaComponent } from './expectativa-confianza.component';
import { MadurezProbatoriaComponent } from './madurez-probatoria.component';
import {
  RequerimientoOaipcsComponent,
  type RequerimientoOaipcsValor,
} from './requerimiento-oaipcs.component';
import { RespaldoDirectivoComponent } from './respaldo-directivo.component';
import {
  ResultadoIntangibleComponent,
  type ResultadoIntangibleValor,
} from './resultado-intangible.component';
import {
  ESTADOS_SEGUIMIENTO,
  EXPECTATIVAS_CONFIANZA,
  FUENTES_TIPO,
  PERCEPCIONES_ACTORES,
  RESPALDOS_DIRECTIVOS,
  RIESGOS_NIVEL,
  climaSocialDe,
  estadoSeguimientoDe,
  expectativaConfianzaDe,
  fuenteTipoDe,
  madurezProbatoriaDe,
  percepcionActoresDe,
  respaldoDirectivoDe,
  riesgoRecurrenciaDe,
  type ClimaSocial,
  type EstadoSeguimiento,
  type ExpectativaConfianza,
  type FuenteTipo,
  type MadurezProbatoria,
  type PercepcionActores,
  type RespaldoDirectivo,
  type RiesgoRecurrencia,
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
  imports: [
    AutoDescripcionInicialComponent,
    CausaRaizComponent,
    IaAltaComponent,
    ClimaSocialSelectorComponent,
    ExpectativaConfianzaComponent,
    MadurezProbatoriaComponent,
    RequerimientoOaipcsComponent,
    RespaldoDirectivoComponent,
    ResultadoIntangibleComponent,
  ],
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

          @if (extIaAlta()) {
            <details class="panel-plegable">
              <summary>Extraer con IA</summary>
              <app-ia-alta
                [clase]="clase()"
                [soloLectura]="false"
                [puedeGenerar]="true"
                [puedeAplicar]="true"
                (aplicado)="aplicarIaAlta($event)"
              />
            </details>
          }

          <section class="detail-section form-alta">
            <div class="panel-bloque">
              <h4>Datos del compromiso</h4>
              <div class="form-grid">
                <div class="form-field form-campo form-campo-ancho">
                  <label class="form-label" for="alta-seg-accion">Acción / compromiso</label>
                  <textarea
                    id="alta-seg-accion"
                    class="form-textarea"
                    rows="3"
                    [value]="accion()"
                    (input)="accion.set(valorDe($event))"
                  ></textarea>
                </div>

                <div class="form-field form-campo form-campo-ancho">
                  <label class="form-label" for="alta-seg-titulo-campo">Título (opcional)</label>
                  <input
                    id="alta-seg-titulo-campo"
                    class="form-input"
                    type="text"
                    [value]="titulo()"
                    (input)="titulo.set(valorDe($event))"
                  />
                </div>

                <div class="form-field form-campo form-campo-ancho">
                  <label class="form-label" for="alta-seg-desc-inicial">Descripción inicial</label>
                  <textarea
                    id="alta-seg-desc-inicial"
                    class="form-textarea"
                    rows="2"
                    [value]="descripcionInicial()"
                    (input)="descripcionInicial.set(valorDe($event))"
                  ></textarea>
                  @if (extDescripcionIa()) {
                    <app-auto-descripcion-inicial
                      [accion]="accion()"
                      [titulo]="titulo()"
                      [soloLectura]="false"
                      [puedeGenerar]="true"
                      (descripcionGenerada)="descripcionInicial.set($event)"
                    />
                  }
                </div>

                <div class="form-field form-campo form-campo-ancho">
                  <label class="form-label" for="alta-seg-desc-actual">Descripción actual</label>
                  <textarea
                    id="alta-seg-desc-actual"
                    class="form-textarea"
                    rows="2"
                    [value]="descripcionActual()"
                    (input)="descripcionActual.set(valorDe($event))"
                  ></textarea>
                </div>
              </div>
            </div>

            <div class="panel-bloque">
              <h4>Clasificación y seguimiento</h4>
              <div class="form-grid">
                @if (clase() === 'multisectorial') {
                  <div class="form-field form-campo">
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

                <div class="form-field form-campo">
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

                <div class="form-field form-campo">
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

                <div class="form-field form-campo">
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
                  <div class="form-field form-campo">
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
                    class="form-campo-ancho"
                    [valor]="madurezProbatoria()"
                    [id]="'alta-seg-madurez'"
                    (valorCambio)="madurezProbatoria.set($event)"
                  />
                } @else {
                  <div class="form-field form-campo">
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
                  class="form-campo-ancho"
                  [valor]="climaSocial()"
                  [nota]="climaSocialNota()"
                  [id]="'alta-seg-clima'"
                  (valorCambio)="climaSocial.set($event)"
                  (notaCambio)="climaSocialNota.set($event)"
                />
              </div>
            </div>

            @if (extFlujoInterno()) {
              <details class="panel-plegable">
                <summary>Extensiones internas OAIPCS</summary>
                <p class="form-hint">
                  Capa interna de seguimiento: respaldo directivo, requerimiento, causa raíz,
                  resultados intangibles, percepción y expectativa.
                </p>
                <div class="form-grid">
                  <app-respaldo-directivo
                    class="form-campo-ancho"
                    [valor]="respaldoDirectivo()"
                    [soloLectura]="false"
                    [id]="'alta-seg-respaldo'"
                    (valorCambio)="respaldoDirectivo.set($event)"
                  />

                  <app-requerimiento-oaipcs
                    class="form-campo-ancho"
                    [oficio]="requerimientoOficio()"
                    [fecha]="requerimientoFecha()"
                    [destinatario]="requerimientoDestinatario()"
                    [soloLectura]="false"
                    [id]="'alta-seg-requerimiento'"
                    (cambio)="alCambiarRequerimiento($event)"
                  />

                  <app-causa-raiz
                    class="form-campo-ancho"
                    [causaRaiz]="causaRaiz()"
                    [medidaPreventiva]="medidaPreventiva()"
                    [riesgoRecurrencia]="riesgoRecurrencia()"
                    [proximaRevisionRecurrencia]="proximaRevisionRecurrencia()"
                    [soloLectura]="false"
                    [id]="'alta-seg-causa'"
                    (cambio)="alCambiarCausaRaiz($event)"
                  />

                  <app-resultado-intangible
                    class="form-campo-ancho"
                    [resultadosIntangibles]="resultadosIntangibles()"
                    [evidenciaRecepcionSocial]="evidenciaRecepcionSocial()"
                    [soloLectura]="false"
                    [id]="'alta-seg-intangible'"
                    (cambio)="alCambiarIntangible($event)"
                  />

                  @if (extPercepcion()) {
                    <app-expectativa-confianza
                      class="form-campo-ancho"
                      [valor]="expectativaConfianza()"
                      [soloLectura]="false"
                      [id]="'alta-seg-expectativa'"
                      (valorCambio)="expectativaConfianza.set($event)"
                    />

                    <div class="form-field form-campo">
                      <label class="form-label" for="alta-seg-percepcion">Percepción de actores</label>
                      <select
                        id="alta-seg-percepcion"
                        class="form-select"
                        [value]="percepcionActores() ?? ''"
                        (change)="percepcionActores.set(percepcionDe($event))"
                      >
                        <option value="" [selected]="!percepcionActores()">Sin registrar</option>
                        @for (opcion of percepciones; track opcion.valor) {
                          <option
                            [value]="opcion.valor"
                            [selected]="opcion.valor === percepcionActores()"
                          >
                            {{ opcion.etiqueta }}
                          </option>
                        }
                      </select>
                    </div>

                    <div class="form-field form-campo">
                      <label class="form-label" for="alta-seg-legitimidad">Legitimidad territorial</label>
                      <input
                        id="alta-seg-legitimidad"
                        class="form-input"
                        type="text"
                        [value]="legitimidadTerritorial()"
                        (input)="legitimidadTerritorial.set(valorDe($event))"
                      />
                    </div>

                    <div class="form-field form-campo form-campo-ancho">
                      <label class="form-label" for="alta-seg-percepcion-nota">Nota de percepción</label>
                      <input
                        id="alta-seg-percepcion-nota"
                        class="form-input"
                        type="text"
                        [value]="percepcionActoresNota()"
                        (input)="percepcionActoresNota.set(valorDe($event))"
                      />
                    </div>
                  }
                </div>
              </details>
            }

            <div class="panel-bloque">
              <h4>Fuente</h4>
              <div class="form-grid">
                <div class="form-field form-campo">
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

                <div class="form-field form-campo">
                  <label class="form-label" for="alta-seg-fuente">Fuente (texto o URL)</label>
                  <input
                    id="alta-seg-fuente"
                    class="form-input"
                    type="text"
                    [value]="fuenteActualizacion()"
                    (input)="fuenteActualizacion.set(valorDe($event))"
                  />
                </div>

                <div class="form-field form-campo form-campo-ancho">
                  <label class="form-label" for="alta-seg-doc">Documento fuente (UUID)</label>
                  <input
                    id="alta-seg-doc"
                    class="form-input"
                    type="text"
                    [value]="documentoFuenteId()"
                    (input)="documentoFuenteId.set(valorDe($event))"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <footer class="drawer-foot">
          <button type="button" class="button-secondary" (click)="cerrar()">Cancelar</button>
          <button
            type="button"
            class="button-primary"
            [disabled]="guardando() || !accion().trim()"
            (click)="guardar()"
          >
            {{ guardando() ? 'Guardando…' : 'Registrar' }}
          </button>
        </footer>
      </aside>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .drawer-body {
      flex: 1;
      min-height: 0;
    }
    .detail-section.form-alta .form-field {
      gap: 6px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
    }
    .detail-section.form-alta .form-field > .form-label {
      text-align: left;
    }
    .detail-section.form-alta .form-grid {
      gap: 18px 16px;
    }
    .detail-section.form-alta .form-grid .form-input,
    .detail-section.form-alta .form-grid .form-select,
    .detail-section.form-alta .form-grid .form-textarea {
      padding-left: 0;
      padding-right: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--ink);
    }
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .form-campo-ancho {
      grid-column: 1 / -1;
    }
    .panel-plegable {
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 6px;
      background: #fbfcfd;
    }
    .panel-plegable > summary {
      cursor: pointer;
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
    }
    .panel-plegable[open] > summary {
      margin-bottom: 8px;
    }
  `,
})
export class AltaSeguimientoComponent {
  private readonly servicio = inject(SeguimientoService);
  private readonly flags = inject(FeatureFlagsService);

  readonly clase = input.required<'accion_sensible' | 'multisectorial'>();
  readonly cerrado = output<void>();
  readonly creado = output<void>();

  readonly estados = ESTADOS_SEGUIMIENTO;
  readonly fuentesTipo = FUENTES_TIPO;
  readonly tipos = TIPOS_COMPROMISO;
  readonly respaldos = RESPALDOS_DIRECTIVOS;
  readonly riesgos = RIESGOS_NIVEL;
  readonly expectativas = EXPECTATIVAS_CONFIANZA;
  readonly percepciones = PERCEPCIONES_ACTORES;

  readonly extFlujoInterno = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.flujoInterno),
  );
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  readonly extDescripcionIa = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.descripcionInicialIa),
  );
  readonly extIaAlta = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.iaChat),
  );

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
  readonly respaldoDirectivo = signal<RespaldoDirectivo>('ninguno');
  readonly requerimientoOficio = signal('');
  readonly requerimientoFecha = signal('');
  readonly requerimientoDestinatario = signal('');
  readonly causaRaiz = signal('');
  readonly medidaPreventiva = signal('');
  readonly riesgoRecurrencia = signal<RiesgoRecurrencia | null>(null);
  readonly proximaRevisionRecurrencia = signal('');
  readonly resultadosIntangibles = signal('');
  readonly evidenciaRecepcionSocial = signal('');
  readonly expectativaConfianza = signal<ExpectativaConfianza | null>(null);
  readonly percepcionActores = signal<PercepcionActores | null>(null);
  readonly percepcionActoresNota = signal('');
  readonly legitimidadTerritorial = signal('');
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly iaExtraccionId = signal<string | null>(null);
  readonly iaCamposAprobados = signal<readonly string[]>([]);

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

  constructor() {
    void this.flags.cargar();
  }

  alCambiarRequerimiento(valor: RequerimientoOaipcsValor): void {
    this.requerimientoOficio.set(valor.requerimientoOficio);
    this.requerimientoFecha.set(valor.requerimientoFecha ?? '');
    this.requerimientoDestinatario.set(valor.requerimientoDestinatario);
  }

  alCambiarCausaRaiz(valor: CausaRaizValor): void {
    this.causaRaiz.set(valor.causaRaiz);
    this.medidaPreventiva.set(valor.medidaPreventiva);
    this.riesgoRecurrencia.set(valor.riesgoRecurrencia);
    this.proximaRevisionRecurrencia.set(valor.proximaRevisionRecurrencia ?? '');
  }

  alCambiarIntangible(valor: ResultadoIntangibleValor): void {
    this.resultadosIntangibles.set(valor.resultadosIntangibles);
    this.evidenciaRecepcionSocial.set(valor.evidenciaRecepcionSocial);
  }

  aplicarIaAlta(evento: CamposIaAlta): void {
    const valores = evento.valores;
    if (valores['accion']) this.accion.set(valores['accion']);
    if (valores['titulo']) this.titulo.set(valores['titulo']);
    if (valores['descripcionInicial']) {
      this.descripcionInicial.set(valores['descripcionInicial']);
    }
    if (valores['descripcionActual']) {
      this.descripcionActual.set(valores['descripcionActual']);
    }
    if (valores['estadoSeguimiento']) {
      const estado = estadoSeguimientoDe(valores['estadoSeguimiento']);
      if (estado) this.estadoSeguimiento.set(estado);
    }
    if (valores['fuenteTipo']) {
      const tipo = fuenteTipoDe(valores['fuenteTipo']);
      if (tipo) this.fuenteTipo.set(tipo);
    }
    if (valores['fuenteActualizacion']) {
      this.fuenteActualizacion.set(valores['fuenteActualizacion']);
    }
    if (valores['climaSocial']) {
      const clima = climaSocialDe(valores['climaSocial']);
      if (clima) this.climaSocial.set(clima);
    }
    if (valores['climaSocialNota']) {
      this.climaSocialNota.set(valores['climaSocialNota']);
    }
    if (valores['madurezProbatoria']) {
      const madurez = madurezProbatoriaDe(valores['madurezProbatoria']);
      if (madurez) this.madurezProbatoria.set(madurez);
    }
    if (valores['cadenciaMeses']) {
      const meses = Number(valores['cadenciaMeses']);
      if (Number.isFinite(meses)) this.cadenciaMeses.set(Math.trunc(meses));
    }
    if (valores['cadenciaDias']) {
      const dias = Number(valores['cadenciaDias']);
      if (Number.isFinite(dias)) this.cadenciaDias.set(Math.trunc(dias));
    }
    if (valores['unidad']) {
      const buscado = valores['unidad'].trim().toLowerCase();
      const unidad = this.unidades().find(
        (opcion) =>
          opcion.valor.toLowerCase() === buscado ||
          opcion.etiqueta.toLowerCase() === buscado ||
          opcion.etiqueta.toLowerCase().includes(buscado),
      );
      if (unidad) this.unidad.set(unidad.valor);
    }
    if (valores['mesa']) {
      const buscado = valores['mesa'].trim().toLowerCase();
      const mesa = this.mesas().find(
        (opcion) =>
          opcion.codigo.toLowerCase() === buscado ||
          opcion.titulo.toLowerCase() === buscado ||
          opcion.titulo.toLowerCase().includes(buscado) ||
          buscado.includes(opcion.codigo.toLowerCase()),
      );
      if (mesa) this.mesaId.set(mesa.id);
    }
    this.iaExtraccionId.set(evento.extraccionId);
    this.iaCamposAprobados.set(evento.camposAprobados);
  }

  percepcionDe(evento: Event): PercepcionActores | null {
    return percepcionActoresDe((evento.target as HTMLSelectElement).value);
  }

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
    if (this.iaExtraccionId()) {
      cuerpo.iaExtraccionId = this.iaExtraccionId()!;
      if (this.iaCamposAprobados().length > 0) {
        cuerpo.iaCamposAprobados = [...this.iaCamposAprobados()];
      }
    }
    if (this.extFlujoInterno()) {
      cuerpo.respaldoDirectivo = this.respaldoDirectivo();
      if (this.requerimientoOficio().trim()) {
        cuerpo.requerimientoOficio = this.requerimientoOficio().trim();
      }
      if (this.requerimientoFecha().trim()) {
        cuerpo.requerimientoFecha = this.requerimientoFecha().trim();
      }
      if (this.requerimientoDestinatario().trim()) {
        cuerpo.requerimientoDestinatario = this.requerimientoDestinatario().trim();
      }
      if (this.causaRaiz().trim()) cuerpo.causaRaiz = this.causaRaiz().trim();
      if (this.medidaPreventiva().trim()) {
        cuerpo.medidaPreventiva = this.medidaPreventiva().trim();
      }
      if (this.riesgoRecurrencia()) cuerpo.riesgoRecurrencia = this.riesgoRecurrencia()!;
      if (this.proximaRevisionRecurrencia().trim()) {
        cuerpo.proximaRevisionRecurrencia = this.proximaRevisionRecurrencia().trim();
      }
      if (this.resultadosIntangibles().trim()) {
        cuerpo.resultadosIntangibles = this.resultadosIntangibles().trim();
      }
      if (this.evidenciaRecepcionSocial().trim()) {
        cuerpo.evidenciaRecepcionSocial = this.evidenciaRecepcionSocial().trim();
      }
      if (this.extPercepcion()) {
        if (this.expectativaConfianza()) {
          cuerpo.expectativaConfianza = this.expectativaConfianza()!;
        }
        if (this.percepcionActores()) cuerpo.percepcionActores = this.percepcionActores()!;
        if (this.percepcionActoresNota().trim()) {
          cuerpo.percepcionActoresNota = this.percepcionActoresNota().trim();
        }
        if (this.legitimidadTerritorial().trim()) {
          cuerpo.legitimidadTerritorial = this.legitimidadTerritorial().trim();
        }
      }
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
