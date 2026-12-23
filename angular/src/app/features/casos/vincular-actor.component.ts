import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { urlConParametros } from '../../core/http/coleccion';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from '../../shared/ui/icono.component';
import { POSICIONAMIENTOS_ACTOR } from '../directorio/directorio.mapeo';
import { CuerpoVincularActor, type CasoActorVinculoFlags } from './nudos-matriz.mapeo';

/** Actor del Directorio tal como lo devuelve `GET /api/v1/actors`. */
export type ActorOpcion = {
  id: string;
  nombre: string;
  tipo: string | null;
  institucion: string | null;
  /** `cargo_actual` del actor; puede faltar. */
  cargo: string | null;
  /**
   * Teléfono del actor. La lista lo trae cuando está disponible; se usa para
   * componer la línea de «Actores clave» y nunca se envía por WhatsApp.
   */
  telefono: string | null;
};

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return limpio === '' ? null : limpio;
}

function aOpcion(valor: unknown): ActorOpcion | null {
  const fila = esRegistro(valor) ? valor : {};
  const id = texto(fila['id']);
  const nombre = texto(fila['nombre']);
  if (!id || !nombre) return null;
  return {
    id,
    nombre,
    tipo: texto(fila['tipo']),
    institucion: texto(fila['organizacionAncla']) ?? texto(fila['distrito']),
    cargo: texto(fila['cargo']),
    telefono: texto(fila['telefono']),
  };
}

/** Normaliza la respuesta de `GET /api/v1/actors` a opciones del buscador. */
export function aOpciones(bruto: unknown): readonly ActorOpcion[] {
  const registro = esRegistro(bruto) ? bruto : {};
  const items = Array.isArray(registro['items']) ? registro['items'] : [];
  const opciones: ActorOpcion[] = [];
  for (const item of items) {
    const opcion = aOpcion(item);
    if (opcion) opciones.push(opcion);
  }
  return opciones;
}

/**
 * Panel de alta de actor en el caso.
 *
 * No conoce HTTP de escritura: emite `guardar` con el cuerpo ya validado y el
 * contenedor decide. La búsqueda sí es local porque sólo lee el Directorio.
 */
@Component({
  selector: 'app-vincular-actor',
  imports: [IconoComponent],
  templateUrl: './vincular-actor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .actor-resultados {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 240px;
      overflow-y: auto;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }

    .actor-opcion {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--canvas);
      text-align: left;
      cursor: pointer;
      font: inherit;
    }

    .actor-opcion:hover,
    .actor-opcion[aria-pressed='true'] {
      border-color: var(--blue);
    }

    .actor-opcion-nombre {
      font-weight: 600;
    }

    .actor-opcion-meta {
      font-size: 12.5px;
      color: var(--muted);
    }

    .actor-elegido {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--canvas);
    }

    .actor-alta-rapida {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px dashed var(--line);
    }
  `,
})
export class VincularActorComponent {
  private readonly http = inject(HttpClient);
  private readonly destruir = inject(DestroyRef);

  readonly codigoCaso = input.required<string>();
  /** Región heredada del caso; el usuario puede cambiarla antes de guardar. */
  readonly regionCaso = input<string>('');
  readonly vinculo = input<CasoActorVinculoFlags | null>(null);
  readonly vinculados = input<readonly string[]>([]);
  readonly guardando = input(false);
  readonly errorEnvio = input<string | null>(null);

  readonly cerrar = output<void>();
  readonly guardar = output<CuerpoVincularActor>();

  readonly busqueda = signal('');
  readonly resultados = signal<readonly ActorOpcion[]>([]);
  readonly buscando = signal(false);
  readonly buscandoAlgo = signal(false);
  readonly seleccionado = signal<ActorOpcion | null>(null);
  readonly posicion = signal('');
  readonly rolEnCaso = signal('');
  readonly institucion = signal('');
  readonly cargo = signal('');
  readonly region = signal('');
  readonly agenda = signal('');
  readonly vigenteDesde = signal('');
  readonly errorLocal = signal<string | null>(null);

  /** Alta rápida de actor/organización sin salir del vínculo al caso (A-S9). */
  readonly altaRapidaAbierta = signal(false);
  readonly altaNombre = signal('');
  readonly altaNaturaleza = signal<'persona' | 'organizacion'>('persona');
  readonly altaOrganizacion = signal('');
  readonly altaTipo = signal('');
  readonly altaEnviando = signal(false);
  readonly altaError = signal<string | null>(null);

  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private turno = 0;

  constructor() {
    // La región se hereda del caso (o «Nacional» si el caso es de ámbito
    // nacional) y el usuario puede editarla antes de guardar.
    effect(() => {
      const heredada = this.regionCaso().trim() || 'Nacional';
      if (!this.region()) this.region.set(heredada);
    });

    // Escape cierra el panel aunque el foco esté en el buscador de actores.
    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      this.cerrar.emit();
    };
    document.addEventListener('keydown', alEscape);
    this.destruir.onDestroy(() => {
      document.removeEventListener('keydown', alEscape);
      if (this.temporizador) clearTimeout(this.temporizador);
    });
  }

  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrar.emit();
  }

  // Guía §8.2.4: Dialogante, Legitimante o Conflictivo. Es el mismo vocabulario
  // que valida `vincularActorCaso` en la API (migración 77).
  readonly posiciones = POSICIONAMIENTOS_ACTOR;

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busqueda.set(valor);
    this.seleccionado.set(null);

    if (this.temporizador) clearTimeout(this.temporizador);
    const consulta = valor.trim();
    if (consulta.length < 2) {
      this.resultados.set([]);
      this.buscando.set(false);
      this.buscandoAlgo.set(false);
      return;
    }

    this.buscando.set(true);
    this.buscandoAlgo.set(true);
    this.temporizador = setTimeout(() => this.buscar(consulta), 300);
  }

  private buscar(consulta: string): void {
    const turnoActual = ++this.turno;
    const region = this.region().trim();
    const url = urlConParametros(urlApi('/v1/actors'), {
      q: consulta,
      pageSize: '20',
      region: region && region.toLowerCase() !== 'nacional' ? region : undefined,
    });

    this.http.get<unknown>(url).subscribe({
      next: (bruto) => {
        if (turnoActual !== this.turno) return;
        const yaVinculados = new Set(this.vinculados());
        this.resultados.set(aOpciones(bruto).filter((opcion) => !yaVinculados.has(opcion.id)));
        this.buscando.set(false);
      },
      error: () => {
        if (turnoActual !== this.turno) return;
        this.resultados.set([]);
        this.buscando.set(false);
        this.errorLocal.set('No se pudo consultar el Directorio de actores.');
      },
    });
  }

  elegir(actor: ActorOpcion): void {
    this.seleccionado.set(actor);
    this.institucion.set(actor.institucion ?? '');
    this.cargo.set(actor.cargo ?? '');
    this.errorLocal.set(null);
  }

  quitarSeleccion(): void {
    this.seleccionado.set(null);
    this.institucion.set('');
    this.cargo.set('');
  }

  alCambiarInstitucion(evento: Event): void {
    this.institucion.set((evento.target as HTMLInputElement).value);
  }

  alCambiarCargo(evento: Event): void {
    this.cargo.set((evento.target as HTMLInputElement).value);
  }

  alCambiarPosicion(evento: Event): void {
    this.posicion.set((evento.target as HTMLSelectElement).value);
  }

  alCambiarRol(evento: Event): void {
    this.rolEnCaso.set((evento.target as HTMLInputElement).value);
  }

  alCambiarRegion(evento: Event): void {
    this.region.set((evento.target as HTMLInputElement).value);
  }

  alCambiarAgenda(evento: Event): void {
    this.agenda.set((evento.target as HTMLTextAreaElement).value);
  }

  alCambiarVigencia(evento: Event): void {
    this.vigenteDesde.set((evento.target as HTMLInputElement).value);
  }

  abrirAltaRapida(): void {
    this.altaError.set(null);
    this.altaRapidaAbierta.set(true);
  }

  cerrarAltaRapida(): void {
    if (this.altaEnviando()) return;
    this.altaRapidaAbierta.set(false);
  }

  alCambiarAltaNombre(evento: Event): void {
    this.altaNombre.set((evento.target as HTMLInputElement).value);
  }

  alCambiarAltaNaturaleza(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.altaNaturaleza.set(valor === 'organizacion' ? 'organizacion' : 'persona');
  }

  alCambiarAltaOrganizacion(evento: Event): void {
    this.altaOrganizacion.set((evento.target as HTMLInputElement).value);
  }

  alCambiarAltaTipo(evento: Event): void {
    this.altaTipo.set((evento.target as HTMLInputElement).value);
  }

  guardarAltaRapida(evento: Event): void {
    evento.preventDefault();
    const nombre = this.altaNombre().trim();
    if (!nombre || this.altaEnviando()) return;

    const region = this.region().trim();
    const cuerpo: Record<string, unknown> = {
      nombre,
      naturaleza: this.altaNaturaleza(),
      region: region && region.toLowerCase() !== 'nacional' ? region : undefined,
      porCompletar: true,
    };
    if (this.altaNaturaleza() === 'persona' && this.altaOrganizacion().trim()) {
      cuerpo['organizacion'] = this.altaOrganizacion().trim();
    }
    if (this.altaTipo().trim()) cuerpo['tipo'] = this.altaTipo().trim();

    this.altaEnviando.set(true);
    this.altaError.set(null);
    this.http.post<unknown>(urlApi('/v1/actors'), cuerpo).subscribe({
      next: (bruto) => {
        const opcion = aOpcion(bruto);
        this.altaEnviando.set(false);
        this.altaRapidaAbierta.set(false);
        this.altaNombre.set('');
        this.altaOrganizacion.set('');
        this.altaTipo.set('');
        if (opcion) {
          this.seleccionado.set(opcion);
          this.busqueda.set(opcion.nombre);
          this.institucion.set(opcion.institucion ?? '');
          this.cargo.set(opcion.cargo ?? '');
        }
      },
      error: (fallo: unknown) => {
        this.altaEnviando.set(false);
        this.altaError.set(aErrorApi(fallo).message);
      },
    });
  }

  readonly requierePosicion = () => this.vinculo()?.posicionObligatoria ?? true;

  puedeGuardar(): boolean {
    if (this.guardando()) return false;
    if (!this.seleccionado()) return false;
    if (this.requierePosicion() && !this.posicion()) return false;
    return true;
  }

  enviar(evento: Event): void {
    evento.preventDefault();
    const actor = this.seleccionado();
    if (!actor) return;

    if (this.requierePosicion() && !this.posicion()) {
      this.errorLocal.set('Declara el posicionamiento del actor.');
      return;
    }

    const cuerpo: CuerpoVincularActor = { actorId: actor.id };
    if (this.posicion()) cuerpo.posicion = this.posicion();
    if (this.rolEnCaso().trim()) cuerpo.rolEnCaso = this.rolEnCaso().trim();
    if (this.institucion().trim()) cuerpo.institucion = this.institucion().trim();
    if (this.cargo().trim()) cuerpo.cargo = this.cargo().trim();
    if (this.region().trim()) cuerpo.region = this.region().trim();
    if (this.agenda().trim()) cuerpo.agenda = this.agenda().trim();
    if (this.vigenteDesde().trim()) {
      cuerpo.vigenteDesde = this.vigenteDesde().trim();
    }

    this.errorLocal.set(null);
    this.guardar.emit(cuerpo);
  }

  mensajeError(): string | null {
    const externo = this.errorEnvio();
    if (externo) return externo;
    return this.errorLocal();
  }

  /** Un fallo de red al buscar no debe confundirse con un error de guardado. */
  limpiarErrorLocal(): void {
    this.errorLocal.set(null);
  }

  static mensajeDeFallo(fallo: unknown): string {
    return aErrorApi(fallo).message;
  }
}
