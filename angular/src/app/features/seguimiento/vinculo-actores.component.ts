import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import {
  EXPECTATIVAS_CONFIANZA,
  ROLES_ACTOR_VINCULO,
  claseExpectativaConfianza,
  etiquetaExpectativaConfianza,
  etiquetaRolActorVinculo,
  expectativaConfianzaDe,
  rolActorVinculoDe,
  type ActorVinculado,
  type ExpectativaConfianza,
  type RolActorVinculo,
} from './seguimiento.mapeo';
import { SeguimientoService } from './seguimiento.service';

/**
 * Vínculo compromiso ↔ actores locales / clima social. Asocia un actor del
 * directorio (UUID) con su rol y expectativa/confianza. El clima social del
 * compromiso se registra en el propio compromiso.
 */
@Component({
  selector: 'app-vinculo-actores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="actores" aria-label="Actores vinculados">
      <header class="actores-cabecera">
        <div>
          <h4>Actores vinculados</h4>
          <p class="actores-ayuda">
            Relacione el compromiso con actores locales del directorio y su expectativa / confianza.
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
        <div class="panel-bloque">
          <h5>Vincular actor</h5>
          <div class="form-grid">
            <div class="form-field">
              <label class="form-label" for="actor-id">Actor (UUID del directorio)</label>
              <input
                id="actor-id"
                class="form-input"
                type="text"
                placeholder="UUID del actor"
                [value]="actorId()"
                (input)="actorId.set(valorDe($event))"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="actor-rol">Rol en el compromiso</label>
              <select
                id="actor-rol"
                class="form-select"
                [value]="rol()"
                (change)="rol.set(rolDe($event))"
              >
                @for (opcion of roles; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === rol()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="actor-expectativa">Expectativa / confianza</label>
              <select
                id="actor-expectativa"
                class="form-select"
                [value]="expectativa() ?? ''"
                (change)="expectativa.set(expectativaDe($event))"
              >
                <option value="" [selected]="!expectativa()">Sin registrar</option>
                @for (opcion of expectativas; track opcion.valor) {
                  <option [value]="opcion.valor" [selected]="opcion.valor === expectativa()">
                    {{ opcion.etiqueta }}
                  </option>
                }
              </select>
            </div>
            <div class="form-field actores-ancho">
              <label class="form-label" for="actor-nota">Nota</label>
              <input
                id="actor-nota"
                class="form-input"
                type="text"
                [value]="nota()"
                (input)="nota.set(valorDe($event))"
              />
            </div>
          </div>
          <div class="actores-acciones">
            <button
              type="button"
              class="button-primary"
              [disabled]="guardando() || !actorId().trim()"
              (click)="vincular()"
            >
              {{ guardando() ? 'Vinculando…' : 'Vincular actor' }}
            </button>
          </div>
        </div>
      }

      @if (cargando()) {
        <p class="form-hint" role="status">Cargando actores vinculados…</p>
      } @else if (actores().length === 0) {
        <p class="form-hint">Sin actores vinculados.</p>
      } @else {
        <ul class="actores-lista">
          @for (actor of actores(); track actor.id) {
            <li class="actor-item">
              <div class="actor-info">
                <strong>{{ actor.nombre }}</strong>
                <small>{{ etiquetaRol(actor.rol) }}</small>
                <div class="actor-badges">
                  @if (actor.expectativaConfianza) {
                    <span [class]="'actor-badge ' + claseExpectativa(actor.expectativaConfianza)">
                      Expectativa: {{ etiquetaExpectativa(actor.expectativaConfianza) }}
                    </span>
                  }
                </div>
                @if (actor.nota) {
                  <p>{{ actor.nota }}</p>
                }
              </div>
              @if (!soloLectura()) {
                <button
                  type="button"
                  class="button-secondary"
                  [disabled]="guardando()"
                  (click)="desvincular(actor)"
                >
                  Desvincular
                </button>
              }
            </li>
          }
        </ul>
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
    .panel-bloque {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
    }
    .panel-bloque h5 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      font-weight: 700;
    }
    .actores-ancho {
      grid-column: 1 / -1;
    }
    .actores-acciones {
      display: flex;
      justify-content: flex-end;
    }
    .actores-lista {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .actor-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }
    .actor-info {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .actor-info strong {
      color: var(--ink, #17283a);
      font-size: 12.5px;
    }
    .actor-info small {
      color: var(--muted, #5d6d7c);
      font-size: 11px;
    }
    .actor-info p {
      margin: 0;
      color: var(--ink-2, #33475b);
      font-size: 12px;
      line-height: 1.45;
    }
    .actor-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .actor-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .expectativa-alta {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .expectativa-media {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .expectativa-baja {
      background: #fdeceb;
      color: #a3402f;
    }
    .expectativa-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
  `,
})
export class VinculoActoresComponent {
  private readonly servicio = inject(SeguimientoService);

  readonly compromisoId = input.required<string>();
  readonly soloLectura = input(false);

  readonly cambio = output<void>();

  readonly actores = signal<readonly ActorVinculado[]>([]);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly actorId = signal('');
  readonly rol = signal<RolActorVinculo>('actor_local');
  readonly expectativa = signal<ExpectativaConfianza | null>(null);
  readonly nota = signal('');

  readonly roles = ROLES_ACTOR_VINCULO;
  readonly expectativas = EXPECTATIVAS_CONFIANZA;

  private ultimoId = '';

  constructor() {
    effect(() => {
      const id = this.compromisoId();
      if (!id || id === this.ultimoId) return;
      this.ultimoId = id;
      untracked(() => void this.cargar());
    });
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  rolDe(evento: Event): RolActorVinculo {
    return rolActorVinculoDe((evento.target as HTMLSelectElement).value);
  }

  expectativaDe(evento: Event): ExpectativaConfianza | null {
    return expectativaConfianzaDe((evento.target as HTMLSelectElement).value);
  }

  etiquetaRol = etiquetaRolActorVinculo;
  etiquetaExpectativa = etiquetaExpectativaConfianza;
  claseExpectativa = claseExpectativaConfianza;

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

  async vincular(): Promise<void> {
    if (this.guardando()) return;
    const actorId = this.actorId().trim();
    if (!actorId) {
      this.error.set('Indique el UUID del actor.');
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const creado = await this.servicio.vincularActor(this.compromisoId(), {
        actorId,
        rol: this.rol(),
        expectativaConfianza: this.expectativa(),
        nota: this.nota().trim() || null,
      });
      this.actores.update((actual) => [creado, ...actual]);
      this.actorId.set('');
      this.rol.set('actor_local');
      this.expectativa.set(null);
      this.nota.set('');
      this.aviso.set('Actor vinculado.');
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(aErrorApi(fallo, 'No se pudo vincular el actor.').message);
    } finally {
      this.guardando.set(false);
    }
  }

  async desvincular(actor: ActorVinculado): Promise<void> {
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
