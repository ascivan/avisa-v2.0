import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { ActorPanelAltaComponent } from '../directorio/actor-panel-alta.component';
import type { ActorDirectorio } from '../directorio/directorio.mapeo';
import {
  EXPECTATIVAS_CONFIANZA,
  expectativaConfianzaDe,
  type ExpectativaConfianza,
} from './seguimiento.mapeo';
import {
  POSICIONES_VINCULO_ACTOR,
  SeguimientoService,
  posicionVinculoActorDe,
  type ActorBusqueda,
  type ActorVinculadoDetalle,
  type CuerpoActualizarActorVinculo,
  type PosicionVinculoActor,
} from './seguimiento.service';

/**
 * Vínculo compromiso ↔ actores locales / clima social.
 *
 * Una sola fila busca actores por nombre, organización o institución usando
 * `core.buscar_actores` (migración 118) y permite crear uno nuevo con el modal
 * único `app-actor-panel-alta`. Debajo, la tabla muestra nombre, tipo, posición
 * y punto focal; expectativa/confianza y nota quedan en el detalle plegable de
 * cada fila. El borrado sigue siendo lógico (`DELETE`).
 */
@Component({
  selector: 'app-vinculo-actores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActorPanelAltaComponent],
  template: `
    <section class="actores" aria-label="Actores vinculados">
      <header class="actores-cabecera">
        <div>
          <h4>Actores vinculados</h4>
          <p class="actores-ayuda">
            Busque un actor por nombre, organización o institución y vincúlelo al compromiso.
          </p>
        </div>
        <button type="button" class="button-secondary" (click)="cargar()">Recargar</button>
      </header>

      @if (error(); as mensaje) {
        <p class="form-error" role="alert">{{ mensaje }}</p>
      }
      @if (aviso(); as mensaje) {
        <p class="form-hint" role="status">{{ mensaje }}</p>
      }

      @if (!soloLectura()) {
        <div class="actor-buscador">
          <div class="actor-buscador-fila">
            <div class="actor-buscador-campo">
              <label class="form-label actor-buscador-etiqueta" for="actor-buscar">
                Buscar actor
              </label>
              <input
                id="actor-buscar"
                class="form-input"
                type="search"
                autocomplete="off"
                placeholder="Nombre, organización o institución…"
                [value]="busqueda()"
                (input)="alEscribirBusqueda($event)"
                (keydown.escape)="limpiarBusqueda()"
              />

              @if (buscando()) {
                <p class="form-hint actor-buscador-estado" role="status">Buscando…</p>
              }

              @if (resultados().length > 0) {
                <ul class="actor-resultados" role="listbox" aria-label="Actores encontrados">
                  @for (item of resultados(); track item.actorUid) {
                    <li role="option">
                      <button
                        type="button"
                        class="actor-resultado"
                        [disabled]="guardando()"
                        (click)="elegirActor(item)"
                      >
                        <span class="actor-resultado-nombre">
                          <strong>{{ item.nombre }}</strong>
                          @if (item.abreviatura) {
                            <small>{{ item.abreviatura }}</small>
                          }
                        </span>
                        <span class="actor-resultado-meta">
                          <span class="actor-tipo">{{ item.tipoActor ?? item.tipo }}</span>
                          @if (item.cargo) {
                            <span>{{ item.cargo }}</span>
                          }
                          @if (item.organizacion) {
                            <span>{{ item.organizacion }}</span>
                          }
                        </span>
                      </button>
                    </li>
                  }
                </ul>
              }

              @if (sinResultados()) {
                <p class="form-hint actor-buscador-estado">
                  Sin coincidencias. Puede crear un actor nuevo.
                </p>
              }
            </div>
            <button
              type="button"
              class="button-secondary actor-crear"
              [disabled]="guardando()"
              (click)="abrirAltaActor()"
            >
              Crear actor
            </button>
          </div>
        </div>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando actores vinculados…</p>
      } @else if (actores().length === 0) {
        <p class="form-hint">Sin actores vinculados.</p>
      } @else {
        <div class="table-wrap">
          <table class="data-table actores-tabla" aria-label="Actores vinculados al compromiso">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Tipo</th>
                <th scope="col">Posición</th>
                <th scope="col">Punto focal</th>
                @if (!soloLectura()) {
                  <th scope="col">Acciones</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (actor of actores(); track actor.id) {
                <tr>
                  <td>
                    <div class="actor-nombre">
                      <strong>{{ actor.nombre }}</strong>
                      @if (actor.organizacion) {
                        <small>{{ actor.organizacion }}</small>
                      }
                    </div>
                    <details class="actor-detalle">
                      <summary>Detalle</summary>
                      <div class="actor-detalle-campos">
                        <p class="actor-detalle-linea">
                          <span>Cargo</span>
                          <strong>{{ actor.cargo || '—' }}</strong>
                        </p>
                        <p class="actor-detalle-linea">
                          <span>Rol funcional</span>
                          <strong>{{ actor.rolFuncional || '—' }}</strong>
                        </p>
                        @if (actor.rolActor) {
                          <p class="actor-detalle-linea">
                            <span>Rol actor</span>
                            <strong>{{ actor.rolActor }}</strong>
                          </p>
                        }
                        <div class="form-field">
                          <label
                            class="form-label"
                            [attr.for]="'actor-expectativa-' + actor.id"
                          >
                            Expectativa / confianza
                          </label>
                          <select
                            [id]="'actor-expectativa-' + actor.id"
                            class="form-select"
                            [value]="actor.expectativaConfianza ?? ''"
                            [disabled]="soloLectura() || guardando()"
                            (change)="actualizarExpectativa(actor, $event)"
                          >
                            <option value="" [selected]="!actor.expectativaConfianza">
                              Sin registrar
                            </option>
                            @for (opcion of expectativas; track opcion.valor) {
                              <option
                                [value]="opcion.valor"
                                [selected]="opcion.valor === actor.expectativaConfianza"
                              >
                                {{ opcion.etiqueta }}
                              </option>
                            }
                          </select>
                        </div>
                        <div class="form-field actor-detalle-ancho">
                          <label class="form-label" [attr.for]="'actor-nota-' + actor.id">
                            Nota
                          </label>
                          <input
                            [id]="'actor-nota-' + actor.id"
                            class="form-input"
                            type="text"
                            [value]="actor.nota ?? ''"
                            [readonly]="soloLectura()"
                            [disabled]="guardando()"
                            (change)="actualizarNota(actor, $event)"
                          />
                        </div>
                      </div>
                    </details>
                  </td>
                  <td>
                    <span class="actor-tipo" [title]="actor.tipoActor ?? actor.tipo ?? ''">
                      {{ etiquetaTipo(actor.tipoActor ?? actor.tipo) }}
                    </span>
                  </td>
                  <td>
                    <select
                      class="form-select actor-posicion"
                      [attr.aria-label]="'Posición de ' + actor.nombre"
                      [value]="actor.posicion"
                      [disabled]="soloLectura() || guardando()"
                      (change)="actualizarPosicion(actor, $event)"
                    >
                      @for (opcion of posiciones; track opcion.valor) {
                        <option
                          [value]="opcion.valor"
                          [selected]="opcion.valor === actor.posicion"
                        >
                          {{ opcion.etiqueta }}
                        </option>
                      }
                    </select>
                  </td>
                  <td>
                    <input
                      class="actor-focal-check"
                      type="checkbox"
                      [checked]="actor.esPuntoFocal"
                      [disabled]="soloLectura() || guardando()"
                      [attr.aria-label]="'Punto focal: ' + actor.nombre"
                      (change)="alternarPuntoFocal(actor, $event)"
                    />
                  </td>
                  @if (!soloLectura()) {
                    <td>
                      <button
                        type="button"
                        class="button-secondary"
                        [disabled]="guardando()"
                        (click)="desvincular(actor)"
                      >
                        Desvincular
                      </button>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (nuevoActorAbierto()) {
        <app-actor-panel-alta
          [compacto]="true"
          [regionCaso]="regionCaso()"
          (cerrar)="cerrarAltaActor()"
          (creado)="alCrearActor($event)"
        />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .actores {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .actores-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .actores-cabecera h4 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 13px;
      font-weight: 700;
    }
    .actores-ayuda {
      margin: 2px 0 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.45;
    }
    .actor-buscador-fila {
      display: flex;
      align-items: flex-end;
      gap: 8px;
    }
    .actor-buscador-campo {
      position: relative;
      flex: 1 1 auto;
      min-width: 0;
    }
    .actor-buscador-etiqueta {
      display: block;
      margin-bottom: 4px;
    }
    .actor-crear {
      flex: 0 0 auto;
      white-space: nowrap;
    }
    .actor-buscador-estado {
      margin: 4px 0 0;
    }
    .actor-resultados {
      position: absolute;
      z-index: 20;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      margin: 0;
      padding: 4px;
      list-style: none;
      max-height: 240px;
      overflow-y: auto;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      box-shadow: 0 6px 18px rgba(23, 40, 58, 0.12);
    }
    .actor-resultado {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      width: 100%;
      padding: 7px 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      text-align: left;
      cursor: pointer;
    }
    .actor-resultado:hover,
    .actor-resultado:focus-visible {
      background: var(--canvas, #f1f4f7);
    }
    .actor-resultado-nombre {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px;
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .actor-resultado-nombre small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .actor-resultado-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .actor-tipo {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--blue-pale, #e8f0fb);
      color: var(--blue, #2455a2);
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .actores-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .actores-tabla th,
    .actores-tabla td {
      padding: 7px 8px;
      border-bottom: 1px solid var(--line, #dbe3ea);
      text-align: left;
      vertical-align: top;
    }
    .actores-tabla th {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .actor-nombre {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .actor-nombre strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .actor-nombre small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .actor-detalle {
      margin-top: 4px;
    }
    .actor-detalle summary {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
      cursor: pointer;
    }
    .actor-detalle-campos {
      display: grid;
      grid-template-columns: minmax(120px, 1fr) minmax(140px, 1fr);
      gap: 6px;
      margin-top: 6px;
      padding: 8px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--canvas, #f1f4f7);
    }
    .actor-detalle-ancho {
      grid-column: 1 / -1;
    }
    .actor-detalle-linea {
      grid-column: 1 / -1;
      display: flex;
      gap: 6px;
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .actor-detalle-linea strong {
      color: var(--ink-2, #33475b);
    }
    .actor-posicion {
      min-width: 104px;
    }
    .actor-focal-check {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }
  `,
})
export class VinculoActoresComponent {
  private readonly servicio = inject(SeguimientoService);
  private readonly destruccion = inject(DestroyRef);

  readonly compromisoId = input.required<string>();
  readonly soloLectura = input(false);
  readonly regionCaso = input('');

  readonly cambio = output<void>();

  readonly actores = signal<readonly ActorVinculadoDetalle[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly busqueda = signal('');
  readonly resultados = signal<readonly ActorBusqueda[]>([]);
  readonly buscando = signal(false);
  readonly sinResultados = signal(false);
  readonly nuevoActorAbierto = signal(false);

  readonly expectativas = EXPECTATIVAS_CONFIANZA;
  readonly posiciones = POSICIONES_VINCULO_ACTOR;

  private ultimoId = '';
  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  private solicitudBusqueda = 0;

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });

    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorBusqueda);
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  etiquetaTipo(valor: string | null | undefined): string {
    const crudo = (valor ?? '').trim();
    return crudo || '—';
  }

  async cargar(): Promise<void> {
    const id = this.compromisoId();
    if (!id) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.actores.set(await this.servicio.listarActoresVinculados(id));
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudieron cargar los actores vinculados.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  alEscribirBusqueda(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busqueda.set(valor);
    clearTimeout(this.temporizadorBusqueda);
    const q = valor.trim();
    const token = ++this.solicitudBusqueda;
    if (q.length < 2) {
      this.resultados.set([]);
      this.sinResultados.set(false);
      this.buscando.set(false);
      return;
    }
    this.buscando.set(true);
    this.sinResultados.set(false);
    this.temporizadorBusqueda = setTimeout(() => void this.buscar(q, token), 300);
  }

  limpiarBusqueda(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.solicitudBusqueda += 1;
    this.busqueda.set('');
    this.resultados.set([]);
    this.buscando.set(false);
    this.sinResultados.set(false);
  }

  private async buscar(q: string, token: number): Promise<void> {
    try {
      const items = await this.servicio.buscarActores(q, 20);
      if (token !== this.solicitudBusqueda) return;
      this.resultados.set(items);
      this.sinResultados.set(items.length === 0);
    } catch (fallo) {
      if (token !== this.solicitudBusqueda) return;
      this.resultados.set([]);
      this.sinResultados.set(false);
      this.error.set(aErrorApi(fallo, 'No se pudieron buscar actores.').message);
    } finally {
      if (token === this.solicitudBusqueda) this.buscando.set(false);
    }
  }

  async elegirActor(actor: ActorBusqueda): Promise<void> {
    const vinculado = await this.vincularActorId(actor.actorUid);
    if (vinculado) this.limpiarBusqueda();
  }

  abrirAltaActor(): void {
    this.nuevoActorAbierto.set(true);
  }

  cerrarAltaActor(): void {
    this.nuevoActorAbierto.set(false);
  }

  async alCrearActor(actor: ActorDirectorio): Promise<void> {
    this.nuevoActorAbierto.set(false);
    const id = (actor.id ?? '').trim();
    if (!id) {
      this.error.set('El actor creado no tiene identificador.');
      return;
    }
    await this.vincularActorId(id);
  }

  private async vincularActorId(actorId: string): Promise<boolean> {
    if (this.guardando()) return false;
    const id = actorId.trim();
    if (!id) {
      this.error.set('Seleccione un actor de los resultados o cree uno nuevo.');
      return false;
    }
    if (this.actores().some((actor) => actor.actorId === id)) {
      this.error.set('El actor ya está vinculado a este compromiso.');
      return false;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creado = await this.servicio.vincularActor(this.compromisoId(), {
        actorId: id,
        rol: 'actor_local',
        posicion: 'neutral',
        esPuntoFocal: false,
      });
      this.actores.update((actual) => [creado, ...actual]);
      this.aviso.set('Actor vinculado.');
      this.cambio.emit();
      return true;
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo vincular el actor.').message);
      return false;
    } finally {
      this.guardando.set(false);
    }
  }

  private async actualizarVinculo(
    actor: ActorVinculadoDetalle,
    cuerpo: CuerpoActualizarActorVinculo,
  ): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const actualizado = await this.servicio.actualizarVinculoActor(
        this.compromisoId(),
        actor.id,
        cuerpo,
      );
      this.actores.update((lista) =>
        lista.map((item) =>
          item.id === actor.id
            ? {
                ...item,
                ...actualizado,
                nombre:
                  actualizado.nombre && actualizado.nombre !== 'Actor sin nombre'
                    ? actualizado.nombre
                    : item.nombre,
                actorId: actualizado.actorId ?? item.actorId,
              }
            : item,
        ),
      );
      this.aviso.set('Actor actualizado.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(
        aErrorApi(fallo, 'No se pudo actualizar el vínculo del actor.').message,
      );
    } finally {
      this.guardando.set(false);
    }
  }

  actualizarPosicion(actor: ActorVinculadoDetalle, evento: Event): void {
    const posicion: PosicionVinculoActor = posicionVinculoActorDe(
      (evento.target as HTMLSelectElement).value,
    );
    if (posicion === actor.posicion) return;
    void this.actualizarVinculo(actor, { posicion });
  }

  alternarPuntoFocal(actor: ActorVinculadoDetalle, evento: Event): void {
    const esPuntoFocal = (evento.target as HTMLInputElement).checked;
    if (esPuntoFocal === actor.esPuntoFocal) return;
    void this.actualizarVinculo(actor, { esPuntoFocal });
  }

  actualizarExpectativa(actor: ActorVinculadoDetalle, evento: Event): void {
    const expectativa: ExpectativaConfianza | null = expectativaConfianzaDe(
      (evento.target as HTMLSelectElement).value,
    );
    if (expectativa === actor.expectativaConfianza) return;
    void this.actualizarVinculo(actor, { expectativaConfianza: expectativa });
  }

  actualizarNota(actor: ActorVinculadoDetalle, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value.trim();
    if (valor === (actor.nota ?? '').trim()) return;
    void this.actualizarVinculo(actor, { nota: valor || null });
  }

  async desvincular(actor: ActorVinculadoDetalle): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      await this.servicio.desvincularActor(this.compromisoId(), actor.id);
      this.actores.update((actual) => actual.filter((item) => item.id !== actor.id));
      this.aviso.set('Actor desvinculado.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo desvincular el actor.').message);
    } finally {
      this.guardando.set(false);
    }
  }
}