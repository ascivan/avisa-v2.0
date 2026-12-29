import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  computed,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { aErrorApi } from '../../core/http/errores';
import {
  DocumentoArchivoService,
  MAX_DOCUMENTO_BYTES,
} from '../documentos/documento-archivo.service';
import {
  type AltaDocumento,
  type Documento,
  type ExtraccionDocumento,
} from '../documentos/documento.mapeo';
import { DiffViewComponent } from '../seguimiento/diff-view.component';
import {
  climaSocialDe,
  etiquetaCampo as etiquetaCampoDe,
  madurezProbatoriaDe,
  politicaFuenteDe,
  claseDe,
  type ClaseCompromiso,
  type IaCampoPropuesta,
  type IaPropuesta,
  type PoliticaFuente,
  type RespuestaActualizacion,
} from '../seguimiento/seguimiento.mapeo';
import {
  SeguimientoService,
  type CuerpoActualizacion,
  type CuerpoAplicarIa,
} from '../seguimiento/seguimiento.service';
import type { DocumentoCompromiso } from './compromiso.mapeo';

type FuenteDocumento = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string | null;
};

type FuenteIa = {
  tipo: 'documento' | 'texto';
  documentoId?: string;
  titulo?: string;
  texto?: string;
  fecha?: string;
};

type EstadoCampo = 'pendiente' | 'aceptado' | 'editado' | 'rechazado';

type ModoZona = 'inicial' | 'buscar' | 'pegar' | 'documento' | 'texto';

/**
 * Zona de IA con documento o texto, previa a la sección «Detalle».
 *
 * - Sin chevron: empieza como una fila con borde punteado y se amplía cuando
 *   hay una fuente cargada.
 * - Fuentes: documento ya ligado, búsqueda (`GET /v1/documents?q=`), archivo
 *   soltado (alta + archivo + extracción) o texto pegado.
 * - La IA solo propone: los cambios se muestran en diff y el humano acepta,
 *   edita o rechaza campo por campo antes de aplicar.
 */
@Component({
  selector: 'app-ia-documento',
  imports: [RouterLink, DiffViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="ia-doc"
      [class.ia-doc-colapsado]="!expandido()"
      [class.ia-doc-expandido]="expandido()"
      [class.ia-doc-arrastrando]="arrastrando()"
      role="region"
      aria-label="Zona de IA con documento o texto"
      (dragover)="alArrastrarSobre($event)"
      (dragleave)="alSalirArrastre($event)"
      (drop)="alSoltar($event)"
    >
      <div class="ia-doc-fila">
        @if (!expandido()) {
          @if (documentoVinculado(); as doc) {
            <span class="ia-doc-etiqueta">Documento ligado</span>
            @if (doc.id) {
              <a
                class="ia-doc-link"
                [routerLink]="['/documentos']"
                [queryParams]="{ abrir: doc.id }"
              >
                {{ doc.titulo || doc.codigo || doc.id }}
              </a>
            } @else {
              <span class="ia-doc-link-texto">{{ doc.titulo || doc.codigo || 'Documento' }}</span>
            }
            <button
              type="button"
              class="ia-doc-opcion"
              [disabled]="!puedeGenerar() || soloLectura() || !doc.id"
              (click)="usarDocumentoVinculado()"
            >
              Usar con IA
            </button>
            <button type="button" class="ia-doc-accion" (click)="abrirBuscar()">
              Buscar otro
            </button>
            <button type="button" class="ia-doc-accion" (click)="abrirPegar()">
              Pegar texto
            </button>
          } @else {
            <span class="ia-doc-prompt">¿Con qué documento o texto trabajamos?</span>
            <button type="button" class="ia-doc-opcion" (click)="abrirBuscar()">
              Buscar documento
            </button>
            <label class="ia-doc-opcion ia-doc-soltar">
              Soltar aquí un documento
              <input
                type="file"
                class="ia-doc-file"
                (change)="alElegirArchivo($event)"
              />
            </label>
            <button type="button" class="ia-doc-opcion" (click)="abrirPegar()">
              Pegar texto
            </button>
          }
        } @else {
          <div class="ia-doc-fuente">
            @if (documentoElegido(); as doc) {
              <span class="ia-doc-chip">Documento</span>
              <a
                class="ia-doc-link"
                [routerLink]="['/documentos']"
                [queryParams]="{ abrir: doc.id }"
              >
                {{ doc.titulo || doc.codigo || doc.id }}
              </a>
            } @else if (textoPegado().trim()) {
              <span class="ia-doc-chip">Texto</span>
              <span class="ia-doc-link-texto">{{ tituloTexto() || 'Texto pegado' }}</span>
            } @else {
              <span class="ia-doc-prompt">Elige una fuente para la IA</span>
            }
            <button type="button" class="ia-doc-accion" (click)="abrirBuscar()">
              Cambiar
            </button>
            <button type="button" class="ia-doc-accion" (click)="abrirPegar()">
              Pegar texto
            </button>
            <button type="button" class="ia-doc-accion" (click)="limpiarFuente()">
              Quitar
            </button>
          </div>
          @if (politicaEfectiva(); as politica) {
            <span class="ia-doc-politica" [class.ia-doc-politica-suave]="!politica.requiereFuente">
              {{ politica.requiereFuente ? 'Requiere fuente verificable' : 'Fuente opcional' }}
            </span>
          }
        }
      </div>

      @if (expandido()) {
        @if (modo() === 'buscar') {
          <div class="ia-doc-buscar">
            <input
              class="ia-doc-buscar-input"
              type="search"
              placeholder="Buscar documento por título, código o UUID…"
              aria-label="Buscar documento"
              [value]="busqueda()"
              (input)="alBuscar($event)"
            />
            @if (buscando()) {
              <p class="ia-doc-hint" role="status">Buscando…</p>
            }
            @if (errorBusqueda(); as mensaje) {
              <p class="form-error" role="alert">{{ mensaje }}</p>
            }
            @if (resultados().length > 0) {
              <ul class="ia-doc-resultados">
                @for (doc of resultados(); track doc.id) {
                  <li>
                    <button type="button" class="ia-doc-resultado" (click)="elegirDocumento(doc)">
                      <strong>{{ doc.titulo || 'Documento sin título' }}</strong>
                      <span>{{ doc.codigo || doc.id }}</span>
                      @if (doc.fecha) {
                        <small>{{ doc.fecha }}</small>
                      }
                    </button>
                  </li>
                }
              </ul>
            } @else if (!buscando() && busqueda().trim().length > 0) {
              <p class="ia-doc-hint">Sin resultados.</p>
            }
          </div>
        }

        @if (modo() === 'pegar' || (modo() === 'texto' && textoPegado().trim().length > 0)) {
          <div class="ia-doc-pegar">
            <textarea
              class="ia-doc-textarea"
              rows="3"
              placeholder="Pega aquí la relatoría, el oficio o la nota…"
              aria-label="Texto para la IA"
              [value]="textoPegado()"
              [disabled]="soloLectura()"
              (input)="alPegarTexto($event)"
            ></textarea>
          </div>
        }

        @if (subiendo()) {
          <p class="ia-doc-hint" role="status">Procesando archivo…</p>
        }

        @if (fuente() !== null) {
          <div class="ia-doc-instruccion">
            <textarea
              class="ia-doc-instruccion-input"
              rows="1"
              placeholder="Dime qué cambio quieres que proponga con esto…"
              aria-label="Instrucción para la IA"
              [value]="instruccion()"
              [disabled]="soloLectura() || !puedeGenerar()"
              (input)="alInstruccion($event)"
              (keydown)="alTeclaInstruccion($event)"
            ></textarea>
            <button
              type="button"
              class="ia-doc-enviar"
              [disabled]="generando() || soloLectura() || !puedeGenerar()"
              (click)="generar()"
            >
              {{ generando() ? 'Procesando…' : 'Procesar' }}
            </button>
          </div>
          @if (!puedeGenerar()) {
            <p class="ia-doc-aviso">Tu rol no puede generar propuestas IA.</p>
          }
        }

        @if (error(); as mensaje) {
          <p class="form-error" role="alert">{{ mensaje }}</p>
        }
        @if (avisoFuente(); as mensaje) {
          <p class="ia-doc-hint" role="status">{{ mensaje }}</p>
        }
        @if (aviso(); as mensaje) {
          <p class="ia-doc-hint" role="status">{{ mensaje }}</p>
        }

        @if (propuesta(); as actual) {
          <div class="ia-doc-cambios">
            <header class="ia-doc-cambios-cabecera">
              <div>
                <strong>Cambios propuestos</strong>
                <span class="ia-doc-modelo">{{ actual.modelo || 'determinista' }}</span>
              </div>
              <div class="ia-doc-cambios-acciones">
                <button type="button" class="ia-doc-accion" (click)="aceptarTodos()">
                  Aceptar todos
                </button>
                <button type="button" class="ia-doc-accion" (click)="rechazarTodos()">
                  Rechazar todos
                </button>
              </div>
            </header>

            @if (actual.propuestas.length === 0) {
              <p class="ia-doc-hint">La IA no encontró cambios que proponer.</p>
            }

            @for (campo of actual.propuestas; track campo.campo) {
              <article [class]="'ia-doc-campo ia-doc-estado-' + estadoDe(campo.campo)">
                <header class="ia-doc-campo-cabecera">
                  <div class="ia-doc-campo-titulo">
                    <strong>{{ etiquetaCampo(campo.campo) }}</strong>
                    <span class="ia-doc-estado-badge">{{ etiquetaEstado(estadoDe(campo.campo)) }}</span>
                  </div>
                  <span class="ia-doc-confianza">Confianza: {{ campo.confianza || '—' }}</span>
                </header>

                <div class="ia-doc-badges">
                  @if (campo.requiereFuente) {
                    <span class="ia-doc-badge">Requiere fuente</span>
                  }
                  @if (campo.sinEvidencia) {
                    <span class="ia-doc-badge ia-doc-badge-alerta">Sin respaldo documental</span>
                  }
                  @if (campo.bloqueado) {
                    <span class="ia-doc-badge ia-doc-badge-bloqueado">Bloqueado: falta fuente</span>
                  }
                </div>

                <app-diff-view
                  [diff]="campo.diff"
                  [valorAnterior]="campo.valorAnterior"
                  [valorPropuesto]="campo.valorPropuesto"
                  [citas]="campo.citas"
                />

                <div class="ia-doc-valor">
                  @if (esValorLargo(campo.valorPropuesto)) {
                    <textarea
                      [id]="'ia-doc-valor-' + campo.campo"
                      [class]="'ia-doc-valor-input ia-doc-input-' + estadoDe(campo.campo)"
                      rows="3"
                      [attr.aria-label]="'Valor propuesto para ' + etiquetaCampo(campo.campo)"
                      [value]="valorDe(campo)"
                      [disabled]="!puedeEditarCampo(campo)"
                      (input)="alEditarValor(campo, $event)"
                    ></textarea>
                  } @else {
                    <input
                      [id]="'ia-doc-valor-' + campo.campo"
                      [class]="'ia-doc-valor-input ia-doc-input-' + estadoDe(campo.campo)"
                      type="text"
                      [attr.aria-label]="'Valor propuesto para ' + etiquetaCampo(campo.campo)"
                      [value]="valorDe(campo)"
                      [disabled]="!puedeEditarCampo(campo)"
                      (input)="alEditarValor(campo, $event)"
                    />
                  }
                </div>

                <div class="ia-doc-campo-acciones">
                  <button
                    type="button"
                    class="ia-doc-btn-aceptar"
                    [disabled]="!puedeEditarCampo(campo)"
                    (click)="aceptarCampo(campo)"
                  >
                    Aceptar
                  </button>
                  <button
                    type="button"
                    class="ia-doc-btn-editar"
                    [disabled]="!puedeEditarCampo(campo)"
                    (click)="editarCampo(campo)"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    class="ia-doc-btn-rechazar"
                    [disabled]="!puedeEditarCampo(campo)"
                    (click)="rechazarCampo(campo)"
                  >
                    Rechazar
                  </button>
                </div>
              </article>
            }

            <div class="ia-doc-aplicar">
              <button
                type="button"
                class="button-primary"
                [disabled]="aplicando() || soloLectura() || !puedeAplicar() || !hayAprobados()"
                (click)="aplicar()"
              >
                {{ aplicando() ? 'Aplicando…' : 'Aplicar cambios aprobados' }}
              </button>
              @if (!puedeAplicar()) {
                <span class="ia-doc-aviso">
                  Tu rol puede generar propuestas, pero no aplicarlas.
                </span>
              }
            </div>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .ia-doc {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px 12px;
      border: 1.5px dashed var(--line, #cbd5e1);
      border-radius: 10px;
      background: var(--paper, #fff);
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .ia-doc-colapsado {
      padding-top: 8px;
      padding-bottom: 8px;
    }
    .ia-doc-colapsado .ia-doc-fila {
      flex-wrap: nowrap;
      overflow-x: auto;
    }
    .ia-doc-expandido {
      padding: 12px;
      border-color: var(--blue, #2455a2);
      background: #fbfdff;
    }
    .ia-doc-arrastrando {
      border-color: var(--blue, #2455a2);
      background: #eef5ff;
    }
    .ia-doc-fila {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-height: 24px;
    }
    .ia-doc-fuente {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      flex: 1 1 auto;
      min-width: 0;
    }
    .ia-doc-prompt {
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
      white-space: nowrap;
    }
    .ia-doc-etiqueta {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .ia-doc-link {
      color: var(--blue, #2455a2);
      font-size: 12.5px;
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 2px;
      overflow-wrap: anywhere;
    }
    .ia-doc-link-texto {
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .ia-doc-chip {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .ia-doc-politica {
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .ia-doc-politica-suave {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .ia-doc-opcion,
    .ia-doc-accion {
      flex: none;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 999px;
      padding: 4px 10px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font: inherit;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .ia-doc-opcion:hover,
    .ia-doc-accion:hover {
      border-color: var(--blue, #2455a2);
      color: var(--blue, #2455a2);
    }
    .ia-doc-opcion:disabled,
    .ia-doc-accion:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .ia-doc-soltar {
      border-style: dashed;
      background: var(--canvas, #f8fafc);
    }
    .ia-doc-file {
      display: none;
    }
    .ia-doc-buscar,
    .ia-doc-pegar {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ia-doc-buscar-input,
    .ia-doc-textarea,
    .ia-doc-valor-input {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      padding: 8px 10px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      font: inherit;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .ia-doc-buscar-input:focus,
    .ia-doc-textarea:focus,
    .ia-doc-valor-input:focus,
    .ia-doc-instruccion-input:focus {
      outline: 2px solid var(--blue, #2455a2);
      outline-offset: 1px;
    }
    .ia-doc-resultados {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 220px;
      overflow-y: auto;
    }
    .ia-doc-resultado {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      padding: 7px 9px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      font: inherit;
      font-size: 12px;
      text-align: left;
      cursor: pointer;
    }
    .ia-doc-resultado:hover {
      border-color: var(--blue, #2455a2);
      background: #f3f8ff;
    }
    .ia-doc-resultado span,
    .ia-doc-resultado small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .ia-doc-hint {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .ia-doc-aviso {
      margin: 0;
      color: #8a5a12;
      font-size: 12px;
      line-height: 1.45;
    }
    .ia-doc-instruccion {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      padding: 5px 6px 5px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 999px;
      background: var(--canvas, #f8fafc);
    }
    .ia-doc-instruccion-input {
      flex: 1 1 auto;
      min-width: 0;
      border: 0;
      background: transparent;
      resize: none;
      padding: 4px 2px;
      color: var(--ink, #17283a);
      font: inherit;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .ia-doc-enviar {
      flex: none;
      border: 0;
      border-radius: 999px;
      padding: 6px 12px;
      background: var(--blue, #2455a2);
      color: #fff;
      font: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .ia-doc-enviar:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .ia-doc-cambios {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ia-doc-cambios-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .ia-doc-cambios-cabecera strong {
      color: var(--ink, #17283a);
      font-size: 13px;
    }
    .ia-doc-modelo {
      margin-left: 6px;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .ia-doc-cambios-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ia-doc-campo {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-left-width: 4px;
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .ia-doc-estado-pendiente {
      border-left-color: #64748b;
      background: #f8fafc;
    }
    .ia-doc-estado-aceptado {
      border-left-color: #2f7d4f;
      background: #eef8f1;
    }
    .ia-doc-estado-editado {
      border-left-color: #b26a00;
      background: #fff7e6;
    }
    .ia-doc-estado-rechazado {
      border-left-color: #b3402f;
      background: #fdeceb;
    }
    .ia-doc-campo-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .ia-doc-campo-titulo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .ia-doc-campo-titulo strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .ia-doc-estado-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .ia-doc-estado-pendiente .ia-doc-estado-badge {
      background: #e2e8f0;
      color: #334155;
    }
    .ia-doc-estado-aceptado .ia-doc-estado-badge {
      background: #d7efdf;
      color: #1f5f3a;
    }
    .ia-doc-estado-editado .ia-doc-estado-badge {
      background: #ffe8b8;
      color: #7a4a00;
    }
    .ia-doc-estado-rechazado .ia-doc-estado-badge {
      background: #f8d3ce;
      color: #8a2f22;
    }
    .ia-doc-confianza {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .ia-doc-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .ia-doc-badge {
      padding: 1px 7px;
      border-radius: 999px;
      background: #fdf3dc;
      color: #8a5a12;
      font-size: 10.5px;
      font-weight: 700;
    }
    .ia-doc-badge-alerta,
    .ia-doc-badge-bloqueado {
      background: #fdeceb;
      color: #a3402f;
    }
    .ia-doc-valor {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .ia-doc-input-pendiente {
      border-color: #94a3b8;
      background: #fff;
    }
    .ia-doc-input-aceptado {
      border-color: #2f7d4f;
      background: #f3fbf5;
    }
    .ia-doc-input-editado {
      border-color: #b26a00;
      background: #fffaf0;
    }
    .ia-doc-input-rechazado {
      border-color: #b3402f;
      background: #fff5f4;
      color: #8a2f22;
      text-decoration: line-through;
    }
    .ia-doc-campo-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ia-doc-btn-aceptar,
    .ia-doc-btn-editar,
    .ia-doc-btn-rechazar {
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 999px;
      padding: 4px 10px;
      background: var(--paper, #fff);
      font: inherit;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .ia-doc-btn-aceptar {
      color: #1f5f3a;
      border-color: #9cc9ad;
    }
    .ia-doc-btn-editar {
      color: #7a4a00;
      border-color: #e0b86b;
    }
    .ia-doc-btn-rechazar {
      color: #8a2f22;
      border-color: #d9a39b;
    }
    .ia-doc-btn-aceptar:disabled,
    .ia-doc-btn-editar:disabled,
    .ia-doc-btn-rechazar:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .ia-doc-aplicar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    @media (max-width: 640px) {
      .ia-doc-colapsado .ia-doc-fila {
        flex-wrap: wrap;
        overflow-x: visible;
      }
    }
  `,
})
export class IaDocumentoComponent {
  private readonly servicio = inject(SeguimientoService);
  private readonly archivoService = inject(DocumentoArchivoService);
  private readonly destruccion = inject(DestroyRef);

  readonly compromisoId = input.required<string>();
  readonly clase = input.required<ClaseCompromiso | string>();
  readonly documento = input<DocumentoCompromiso | null>(null);
  readonly casoCode = input<string | null>(null);
  readonly politicaFuente = input<PoliticaFuente | null>(null);
  readonly soloLectura = input(false);
  readonly puedeGenerar = input(true);
  readonly puedeAplicar = input(true);
  readonly version = input<number | null>(null);
  readonly tipoDocumento = input('otro');

  readonly aplicado = output<RespuestaActualizacion>();

  readonly modo = signal<ModoZona>('inicial');
  readonly documentoElegido = signal<FuenteDocumento | null>(null);
  readonly textoPegado = signal('');
  readonly tituloTexto = signal('');
  readonly busqueda = signal('');
  readonly resultados = signal<readonly Documento[]>([]);
  readonly buscando = signal(false);
  readonly errorBusqueda = signal<string | null>(null);
  readonly instruccion = signal('');
  readonly propuesta = signal<IaPropuesta | null>(null);
  readonly estados = signal<Readonly<Record<string, EstadoCampo>>>({});
  readonly valores = signal<Readonly<Record<string, string>>>({});
  readonly generando = signal(false);
  readonly aplicando = signal(false);
  readonly subiendo = signal(false);
  readonly arrastrando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly avisoFuente = signal<string | null>(null);

  readonly etiquetaCampo = etiquetaCampoDe;

  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  private temporizadorGeneracion?: ReturnType<typeof setTimeout>;
  private secuenciaBusqueda = 0;
  private ultimoCompromisoId = '';

  readonly documentoVinculado = computed(() => this.documento());

  readonly fuente = computed<FuenteIa | null>(() => {
    const doc = this.documentoElegido();
    if (doc) {
      return {
        tipo: 'documento',
        documentoId: doc.id,
        titulo: doc.titulo ?? doc.codigo ?? doc.id,
        fecha: doc.fecha ?? undefined,
      };
    }
    const texto = this.textoPegado().trim();
    if (texto) {
      return {
        tipo: 'texto',
        titulo: this.tituloTexto().trim() || 'Texto pegado',
        texto,
      };
    }
    return null;
  });

  readonly expandido = computed(() => this.modo() !== 'inicial' || this.fuente() !== null);

  readonly politicaEfectiva = computed<PoliticaFuente>(
    () => this.politicaFuente() ?? politicaFuenteDe(claseDe(this.clase())),
  );

  readonly hayAprobados = computed(() => {
    const actual = this.propuesta();
    if (!actual) return false;
    return actual.propuestas.some((campo) => this.estaAprobado(campo));
  });

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (id === this.ultimoCompromisoId) return;
      this.ultimoCompromisoId = id;
      untracked(() => this.reiniciar());
    });

    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorBusqueda);
      clearTimeout(this.temporizadorGeneracion);
    });
  }

  abrirBuscar(): void {
    this.modo.set('buscar');
    this.errorBusqueda.set(null);
    this.resultados.set([]);
    this.busqueda.set('');
    void this.buscarDocumentos('');
  }

  abrirPegar(): void {
    this.modo.set('pegar');
    this.error.set(null);
  }

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busqueda.set(valor);
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      void this.buscarDocumentos(valor);
    }, 300);
  }

  async buscarDocumentos(q: string): Promise<void> {
    const secuencia = ++this.secuenciaBusqueda;
    this.buscando.set(true);
    this.errorBusqueda.set(null);
    try {
      const documentos = await this.servicio.buscarDocumentos(q.trim());
      if (secuencia !== this.secuenciaBusqueda) return;
      this.resultados.set(documentos);
    } catch (fallo) {
      if (secuencia !== this.secuenciaBusqueda) return;
      this.errorBusqueda.set(
        aErrorApi(fallo, 'No se pudieron buscar documentos.').message,
      );
      this.resultados.set([]);
    } finally {
      if (secuencia === this.secuenciaBusqueda) this.buscando.set(false);
    }
  }

  elegirDocumento(documento: Documento): void {
    if (!documento.id) return;
    this.documentoElegido.set({
      id: documento.id,
      codigo: documento.codigo,
      titulo: documento.titulo,
      fecha: documento.fecha,
    });
    this.textoPegado.set('');
    this.tituloTexto.set('');
    this.modo.set('documento');
    this.resultados.set([]);
    this.busqueda.set('');
    this.error.set(null);
    this.aviso.set(null);
    this.avisoFuente.set(null);
    this.programarGeneracion(0);
  }

  usarDocumentoVinculado(): void {
    const doc = this.documento();
    if (!doc?.id) {
      this.error.set('El documento ligado no tiene identificador para la IA.');
      return;
    }
    this.documentoElegido.set({
      id: doc.id,
      codigo: doc.codigo,
      titulo: doc.titulo,
      fecha: doc.fecha,
    });
    this.textoPegado.set('');
    this.tituloTexto.set('');
    this.modo.set('documento');
    this.error.set(null);
    this.aviso.set(null);
    this.avisoFuente.set(null);
    this.programarGeneracion(0);
  }

  alPegarTexto(evento: Event): void {
    const valor = (evento.target as HTMLTextAreaElement).value;
    this.textoPegado.set(valor);
    if (valor.trim()) {
      this.documentoElegido.set(null);
      this.modo.set('texto');
      this.avisoFuente.set(null);
      this.programarGeneracion(800);
    } else {
      clearTimeout(this.temporizadorGeneracion);
      this.propuesta.set(null);
      this.estados.set({});
      this.valores.set({});
    }
  }

  alInstruccion(evento: Event): void {
    this.instruccion.set((evento.target as HTMLTextAreaElement).value);
  }

  alTeclaInstruccion(evento: KeyboardEvent): void {
    if (evento.key === 'Enter' && !evento.shiftKey) {
      evento.preventDefault();
      void this.generar();
    }
  }

  limpiarFuente(): void {
    clearTimeout(this.temporizadorGeneracion);
    this.documentoElegido.set(null);
    this.textoPegado.set('');
    this.tituloTexto.set('');
    this.modo.set('inicial');
    this.propuesta.set(null);
    this.estados.set({});
    this.valores.set({});
    this.instruccion.set('');
    this.error.set(null);
    this.aviso.set(null);
    this.avisoFuente.set(null);
    this.resultados.set([]);
    this.busqueda.set('');
  }

  alArrastrarSobre(evento: DragEvent): void {
    evento.preventDefault();
    evento.stopPropagation();
    this.arrastrando.set(true);
  }

  alSalirArrastre(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastrando.set(false);
  }

  alSoltar(evento: DragEvent): void {
    evento.preventDefault();
    evento.stopPropagation();
    this.arrastrando.set(false);
    const archivo = evento.dataTransfer?.files?.[0];
    if (archivo) void this.procesarArchivo(archivo);
  }

  alElegirArchivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (archivo) void this.procesarArchivo(archivo);
  }

  async procesarArchivo(archivo: File): Promise<void> {
    if (this.subiendo()) return;
    if (archivo.size > MAX_DOCUMENTO_BYTES) {
      this.error.set('El archivo supera el máximo de 20 MB.');
      return;
    }

    const esTexto = esArchivoTexto(archivo);
    let textoArchivo: string | null = null;
    if (esTexto) {
      try {
        textoArchivo = await leerTextoArchivo(archivo);
      } catch {
        textoArchivo = null;
      }
    }

    this.subiendo.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.avisoFuente.set(null);
    try {
      const cuerpo: AltaDocumento = {
        titulo: archivo.name,
        tipo: this.tipoDocumento(),
      };
      const casoCode = this.casoCode()?.trim();
      if (casoCode) cuerpo.casoCode = casoCode;
      if (textoArchivo) cuerpo.resumen = textoArchivo.slice(0, 8000);

      const documento = await this.servicio.crearDocumento(cuerpo);
      if (!documento.id) {
        throw new Error('El documento creado no tiene identificador.');
      }

      await firstValueFrom(this.archivoService.subir(documento.id, archivo));

      let avisoExtraccion: string | null = null;
      try {
        const extraccion: ExtraccionDocumento = await firstValueFrom(
          this.archivoService.extraer(documento.id, 'ocr'),
        );
        if (extraccion.estado === 'no_disponible') {
          avisoExtraccion =
            'El documento se guardó, pero el OCR no está disponible; la IA usará el texto disponible del documento.';
        } else if (extraccion.estado === 'error') {
          avisoExtraccion = `El documento se guardó, pero no se pudo extraer texto: ${extraccion.error || 'error de extracción'}.`;
        }
      } catch (fallo) {
        avisoExtraccion = `El documento se guardó, pero falló la extracción de texto: ${aErrorApi(fallo, 'error de extracción').message}`;
      }

      this.documentoElegido.set({
        id: documento.id,
        codigo: documento.codigo,
        titulo: documento.titulo ?? archivo.name,
        fecha: documento.fecha,
      });
      this.textoPegado.set('');
      this.tituloTexto.set('');
      this.modo.set('documento');
      this.avisoFuente.set(avisoExtraccion);
      this.programarGeneracion(0);
    } catch (fallo) {
      if (esTexto && textoArchivo) {
        this.documentoElegido.set(null);
        this.textoPegado.set(textoArchivo);
        this.tituloTexto.set(archivo.name);
        this.modo.set('texto');
        this.avisoFuente.set(
          'No se pudo registrar el documento; se usó el contenido de texto del archivo como fuente.',
        );
        this.programarGeneracion(0);
      } else {
        this.error.set(aErrorApi(fallo, 'No se pudo subir el documento.').message);
      }
    } finally {
      this.subiendo.set(false);
    }
  }

  programarGeneracion(retraso: number): void {
    clearTimeout(this.temporizadorGeneracion);
    if (!this.puedeGenerar() || this.soloLectura() || this.fuente() === null) return;
    if (retraso <= 0) {
      void this.generar();
      return;
    }
    this.temporizadorGeneracion = setTimeout(() => {
      void this.generar();
    }, retraso);
  }

  async generar(): Promise<void> {
    if (this.generando()) return;
    if (this.soloLectura()) return;
    if (!this.puedeGenerar()) {
      this.error.set('Tu rol no puede generar propuestas IA.');
      return;
    }
    const fuente = this.fuente();
    if (!fuente) {
      this.error.set('Carga un documento o pega un texto para que la IA lo procese.');
      return;
    }

    const instruccion =
      this.instruccion().trim() ||
      'Revisa la fuente y propone los cambios necesarios en el compromiso.';

    this.generando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    this.propuesta.set(null);
    this.estados.set({});
    this.valores.set({});

    try {
      const resultado = await this.servicio.generarPropuestasIa(this.compromisoId(), {
        tipo: 'actualizacion',
        instruccion,
        fuentes: [{ ...fuente }],
      });
      this.propuesta.set(resultado);
      const estados: Record<string, EstadoCampo> = {};
      const valores: Record<string, string> = {};
      for (const campo of resultado.propuestas) {
        estados[campo.campo] = 'pendiente';
        valores[campo.campo] = campo.valorPropuesto ?? '';
      }
      this.estados.set(estados);
      this.valores.set(valores);
      this.aviso.set(
        resultado.propuestas.length > 0
          ? `La IA propuso ${resultado.propuestas.length} cambio(s). Revísalos y acepta, edita o rechaza antes de aplicar.`
          : 'La IA no encontró cambios que proponer.',
      );
    } catch (fallo) {
      this.error.set(
        aErrorApi(fallo, 'No se pudieron generar las propuestas.').message,
      );
    } finally {
      this.generando.set(false);
    }
  }

  estadoDe(campo: string): EstadoCampo {
    return this.estados()[campo] ?? 'pendiente';
  }

  etiquetaEstado(estado: EstadoCampo): string {
    switch (estado) {
      case 'aceptado':
        return 'Aceptado';
      case 'editado':
        return 'Editado';
      case 'rechazado':
        return 'Rechazado';
      default:
        return 'Pendiente';
    }
  }

  valorDe(campo: IaCampoPropuesta): string {
    const valores = this.valores();
    if (campo.campo in valores) return valores[campo.campo];
    return campo.valorPropuesto ?? '';
  }

  esValorLargo(valor: string | null): boolean {
    const texto = valor ?? '';
    return texto.length > 80 || texto.includes('\n');
  }

  puedeEditarCampo(campo: IaCampoPropuesta): boolean {
    return !campo.bloqueado && !this.soloLectura() && this.puedeAplicar();
  }

  alEditarValor(campo: IaCampoPropuesta, evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.valores.update((actual) => ({ ...actual, [campo.campo]: valor }));
    const propuesto = campo.valorPropuesto ?? '';
    const cambioReal = normalizarValor(valor) !== normalizarValor(propuesto);
    this.estados.update((actual) => {
      const estadoActual = actual[campo.campo] ?? 'pendiente';
      const siguiente: EstadoCampo = cambioReal
        ? 'editado'
        : estadoActual === 'editado'
          ? 'pendiente'
          : estadoActual;
      return { ...actual, [campo.campo]: siguiente };
    });
  }

  aceptarCampo(campo: IaCampoPropuesta): void {
    if (!this.puedeEditarCampo(campo)) return;
    const valor = this.valorDe(campo);
    const propuesto = campo.valorPropuesto ?? '';
    const editado = normalizarValor(valor) !== normalizarValor(propuesto);
    this.estados.update((actual) => ({
      ...actual,
      [campo.campo]: editado ? 'editado' : 'aceptado',
    }));
  }

  editarCampo(campo: IaCampoPropuesta): void {
    if (!this.puedeEditarCampo(campo)) return;
    const elemento =
      typeof document === 'undefined'
        ? null
        : document.getElementById(`ia-doc-valor-${campo.campo}`);
    elemento?.focus();
    this.estados.update((actual) => {
      const estado = actual[campo.campo] ?? 'pendiente';
      if (estado === 'rechazado') {
        return { ...actual, [campo.campo]: 'pendiente' };
      }
      return actual;
    });
  }

  rechazarCampo(campo: IaCampoPropuesta): void {
    if (!this.puedeEditarCampo(campo)) return;
    this.estados.update((actual) => ({ ...actual, [campo.campo]: 'rechazado' }));
  }

  aceptarTodos(): void {
    const actual = this.propuesta();
    if (!actual) return;
    const estados = { ...this.estados() };
    for (const campo of actual.propuestas) {
      if (campo.bloqueado) continue;
      const valor = this.valorDe(campo);
      const propuesto = campo.valorPropuesto ?? '';
      estados[campo.campo] =
        normalizarValor(valor) !== normalizarValor(propuesto) ? 'editado' : 'aceptado';
    }
    this.estados.set(estados);
  }

  rechazarTodos(): void {
    const actual = this.propuesta();
    if (!actual) return;
    const estados = { ...this.estados() };
    for (const campo of actual.propuestas) {
      estados[campo.campo] = 'rechazado';
    }
    this.estados.set(estados);
  }

  estaAprobado(campo: IaCampoPropuesta): boolean {
    if (campo.bloqueado) return false;
    const estado = this.estadoDe(campo.campo);
    return estado === 'aceptado' || estado === 'editado';
  }

  async aplicar(): Promise<void> {
    const actual = this.propuesta();
    if (!actual || this.aplicando()) return;
    if (this.soloLectura()) return;
    if (!this.puedeAplicar()) {
      this.error.set('Tu rol puede generar propuestas, pero no aplicarlas.');
      return;
    }

    const aprobados = actual.propuestas.filter((campo) => this.estaAprobado(campo));
    if (aprobados.length === 0) {
      this.error.set('Acepta o edita al menos un campo antes de aplicar.');
      return;
    }

    const cuerpo: CuerpoAplicarIa = {
      camposAprobados: aprobados.map((campo) => campo.campo),
    };
    const fuente = this.fuente();
    if (fuente?.tipo === 'documento') {
      cuerpo.documentoFuenteId = fuente.documentoId ?? null;
      cuerpo.fuenteActualizacion = fuente.titulo ?? null;
    } else if (fuente?.tipo === 'texto') {
      cuerpo.fuenteActualizacion = fuente.titulo ?? 'Texto pegado';
    }
    if (this.version() !== null) cuerpo.version = this.version() ?? undefined;

    this.aplicando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    try {
      const resultado = await this.servicio.aplicarPropuestaIA(
        this.compromisoId(),
        actual.propuestaId,
        cuerpo,
      );

      const editados = aprobados.filter(
        (campo) => this.estadoDe(campo.campo) === 'editado',
      );
      let resultadoFinal = resultado;
      let advertencia: string | null = null;

      if (editados.length > 0) {
        const cuerpoEdicion = construirCuerpoEdicion(
          editados,
          this.valores(),
          fuente,
          versionDeRespuesta(resultado),
        );
        if (Object.keys(cuerpoEdicion).length > 0) {
          try {
            resultadoFinal = await this.servicio.actualizar(
              this.compromisoId(),
              cuerpoEdicion,
            );
          } catch (fallo) {
            advertencia = `La propuesta se aplicó, pero no se pudieron guardar los valores editados: ${aErrorApi(fallo, 'error al guardar').message}`;
          }
        }
      }

      this.aviso.set(
        advertencia ??
          (resultadoFinal.sinCambios
            ? 'Sin cambios efectivos; no se actualizó la fecha.'
            : editados.length > 0
              ? 'Cambios aplicados con los valores editados.'
              : 'Cambios aplicados con corte canónico.'),
      );
      this.propuesta.set(null);
      this.estados.set({});
      this.valores.set({});
      this.aplicado.emit(resultadoFinal);
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo aplicar la propuesta.').message);
    } finally {
      this.aplicando.set(false);
    }
  }

  private reiniciar(): void {
    clearTimeout(this.temporizadorBusqueda);
    clearTimeout(this.temporizadorGeneracion);
    this.modo.set('inicial');
    this.documentoElegido.set(null);
    this.textoPegado.set('');
    this.tituloTexto.set('');
    this.busqueda.set('');
    this.resultados.set([]);
    this.buscando.set(false);
    this.errorBusqueda.set(null);
    this.instruccion.set('');
    this.propuesta.set(null);
    this.estados.set({});
    this.valores.set({});
    this.generando.set(false);
    this.aplicando.set(false);
    this.subiendo.set(false);
    this.arrastrando.set(false);
    this.error.set(null);
    this.aviso.set(null);
    this.avisoFuente.set(null);
  }
}

function normalizarValor(valor: string): string {
  return valor.replace(/\s+/g, ' ').trim();
}

function esArchivoTexto(archivo: File): boolean {
  const nombre = archivo.name.toLowerCase();
  const mime = (archivo.type || '').toLowerCase();
  if (mime.startsWith('text/')) return true;
  if (
    ['application/json', 'application/xml', 'application/x-yaml'].includes(mime)
  ) {
    return true;
  }
  return ['.txt', '.csv', '.md', '.json', '.log', '.xml', '.yaml', '.yml'].some(
    (extension) => nombre.endsWith(extension),
  );
}

function leerTextoArchivo(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => {
      const resultado = lector.result;
      if (typeof resultado !== 'string') {
        rechazar(new Error('No se pudo leer el archivo.'));
        return;
      }
      resolver(resultado);
    };
    lector.readAsText(archivo);
  });
}

function versionDeRespuesta(resultado: RespuestaActualizacion): number | null {
  const versionCorte = resultado.actualizacion?.version;
  if (typeof versionCorte === 'number') return versionCorte;
  const versionCompromiso = resultado.compromiso?.['version'];
  return typeof versionCompromiso === 'number' ? versionCompromiso : null;
}

function construirCuerpoEdicion(
  campos: readonly IaCampoPropuesta[],
  valores: Readonly<Record<string, string>>,
  fuente: FuenteIa | null,
  version: number | null,
): CuerpoActualizacion {
  const cuerpo: CuerpoActualizacion = {};
  if (version !== null) cuerpo.version = version;

  for (const campo of campos) {
    const valor = (valores[campo.campo] ?? '').trim();
    switch (campo.campo) {
      case 'titulo':
        cuerpo.titulo = valor || null;
        break;
      case 'descripcionInicial':
        cuerpo.descripcionInicial = valor || null;
        break;
      case 'descripcionActual':
        cuerpo.descripcionActual = valor || null;
        break;
      case 'estadoSeguimiento':
        cuerpo.estadoSeguimiento = valor || undefined;
        break;
      case 'fuenteTipo':
        cuerpo.fuenteTipo = valor || null;
        break;
      case 'fuenteActualizacion':
        cuerpo.fuenteActualizacion = valor || null;
        break;
      case 'documentoFuenteId':
        cuerpo.documentoFuenteId = valor || null;
        break;
      case 'climaSocialNota':
        cuerpo.climaSocialNota = valor || null;
        break;
      case 'madurezProbatoria': {
        const madurez = madurezProbatoriaDe(valor);
        if (madurez) cuerpo.madurezProbatoria = madurez;
        break;
      }
      case 'climaSocial': {
        const clima = climaSocialDe(valor);
        if (clima) cuerpo.climaSocial = clima;
        break;
      }
      case 'cadenciaMeses': {
        const numero = Number.parseInt(valor, 10);
        if (Number.isFinite(numero)) cuerpo.cadenciaMeses = numero;
        break;
      }
      case 'cadenciaDias': {
        const numero = Number.parseInt(valor, 10);
        if (Number.isFinite(numero)) cuerpo.cadenciaDias = numero;
        break;
      }
      default:
        break;
    }
  }

  if (fuente?.tipo === 'documento') {
    if (!cuerpo.documentoFuenteId && fuente.documentoId) {
      cuerpo.documentoFuenteId = fuente.documentoId;
    }
    if (!cuerpo.fuenteActualizacion && fuente.titulo) {
      cuerpo.fuenteActualizacion = fuente.titulo;
    }
  } else if (fuente?.tipo === 'texto') {
    if (!cuerpo.fuenteActualizacion && fuente.titulo) {
      cuerpo.fuenteActualizacion = fuente.titulo;
    }
  }

  cuerpo.nota = 'Valores editados desde propuesta IA aprobada';
  return cuerpo;
}
