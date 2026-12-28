import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { formatearFecha } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  MensajePanelComponent,
  type DestinatarioMensaje,
} from '../../shared/ui/mensaje-panel.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import { ListaAsistenciaComponent } from '../resultados/lista-asistencia.component';
import {
  type ActorOpcion,
  type ParticipanteReunion,
  type ReunionDetalle,
  type ReunionResumen,
} from '../resultados/resultados.mapeo';
import { ResultadosService, type AsistenteEnvio } from '../resultados/resultados.service';

type OrigenParticipante = 'existente' | 'directorio';

type FilaParticipante = {
  id: number;
  actorId: string | null;
  nombre: string;
  cargo: string;
  organizacion: string | null;
  asistencia: boolean;
  tieneTelefono: boolean;
  omitido: boolean;
  origen: OrigenParticipante;
};

/** Término mínimo para buscar a quién añadir a la reunión. */
const MIN_BUSQUEDA = 2;
/** Tope de candidatos que se listan al buscar participantes. */
const TAMANO_BUSQUEDA = 8;

/**
 * Modal único de reunión de diálogo.
 *
 * Se abre desde el listado de reuniones (con la reunión preseleccionada), desde
 * la vista de Eventos y desde Espacios de diálogo (`/mesas`). Si no recibe una
 * reunión, muestra el selector con `GET /v1/resultados/reuniones`; al elegir
 * una carga sus participantes con `GET /v1/reuniones/{id}/participantes`.
 *
 * La lista se edita en local (añadir desde el directorio, cambiar cargo,
 * quitar) y el contador se recalcula en cada cambio. «Guardar cambios» usa el
 * contrato existente `POST /v1/resultados/asistentes` (UPSERT por actor). El
 * botón «Tomar foto de la lista de asistencia» abre `app-lista-asistencia` con
 * la reunión ya seleccionada; al cerrar, se recargan los participantes.
 */
@Component({
  selector: 'app-reunion-modal',
  imports: [IconoComponent, ListaAsistenciaComponent, MensajePanelComponent],
  templateUrl: './reunion-modal.component.html',
  styleUrl: './reunion-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'alEscape()',
  },
})
export class ReunionModalComponent {
  private readonly servicio = inject(ResultadosService);
  private readonly destruir = inject(DestroyRef);

  /** Reunión preseleccionada; si falta, el modal muestra el selector. */
  readonly reunion = input<ReunionResumen | null>(null);
  /** Alternativa a `reunion`: id de la reunión a cargar. */
  readonly reunionId = input<string | null>(null);
  /** Regiones del ámbito vigente para acotar el selector de reuniones. */
  readonly regiones = input<readonly string[]>([]);

  readonly cerrado = output<void>();
  readonly actualizado = output<void>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly reunionActual = signal<ReunionDetalle | null>(null);
  readonly participantes = signal<FilaParticipante[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly busquedaReunion = signal('');
  readonly reuniones = signal<ReunionResumen[]>([]);
  readonly cargandoReuniones = signal(false);
  readonly errorReuniones = signal<string | null>(null);

  readonly busquedaActor = signal('');
  readonly resultadosActor = signal<ActorOpcion[]>([]);
  readonly buscandoActor = signal(false);
  readonly errorBusquedaActor = signal<string | null>(null);
  readonly mensajeParticipantes = signal<string | null>(null);

  readonly guardando = signal(false);
  readonly hayCambios = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly errorGuardado = signal<string | null>(null);

  readonly confirmandoInicio = signal(false);
  readonly iniciando = signal(false);

  readonly mostrandoLista = signal(false);
  readonly mensajeAbierto = signal(false);
  readonly destinatariosMensaje = signal<DestinatarioMensaje[]>([]);

  readonly formatearFecha = formatearFecha;

  private secuencia = 0;
  private ultimaCarga: string | null = null;
  private timerReunion: ReturnType<typeof setTimeout> | null = null;
  private timerActor: ReturnType<typeof setTimeout> | null = null;
  private tokenBusqueda = 0;

  /** Contador visible: filas activas de la lista editable. */
  readonly conteoParticipantes = computed(
    () => this.participantes().filter((participante) => !participante.omitido).length,
  );

  /** Asistentes confirmados (`asistencia = true`) entre las filas activas. */
  readonly conteoAsistentes = computed(
    () =>
      this.participantes().filter(
        (participante) => !participante.omitido && participante.asistencia,
      ).length,
  );

  readonly puedeGuardar = computed(
    () =>
      this.reunionActual() !== null &&
      !this.guardando() &&
      this.hayCambios() &&
      this.participantes().some((participante) => !participante.omitido && participante.actorId),
  );

  readonly reunionParaLista = computed<ReunionResumen | null>(() => {
    const reunion = this.reunionActual();
    if (!reunion) return null;
    return {
      id: reunion.id,
      codigo: reunion.codigo,
      titulo: reunion.titulo,
      fecha: reunion.fecha,
      lugar: reunion.lugar,
      casoCodigo: reunion.casoCodigo,
      casoNombre: reunion.casoNombre,
      asistentes: this.conteoParticipantes(),
    };
  });

  readonly contextoMensaje = computed(() => {
    const reunion = this.reunionActual();
    if (!reunion) return 'Reunión';
    const titulo = reunion.titulo ?? 'Reunión';
    return reunion.codigo ? `${reunion.codigo} · ${titulo}` : titulo;
  });

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    effect(() => {
      const resumen = this.reunion();
      const id = this.reunionId() ?? resumen?.id ?? null;
      if (id) {
        if (this.ultimaCarga !== id) {
          this.ultimaCarga = id;
          untracked(() => this.cargarReunion(id, resumen));
        }
      } else if (this.ultimaCarga !== '') {
        this.ultimaCarga = '';
        untracked(() => this.cargarReuniones(''));
      }
    });

    this.destruir.onDestroy(() => {
      if (this.timerReunion) clearTimeout(this.timerReunion);
      if (this.timerActor) clearTimeout(this.timerActor);
    });
  }

  /* ----------------------------- Reunión ----------------------------- */

  private cargarReuniones(q: string): void {
    this.cargandoReuniones.set(true);
    this.errorReuniones.set(null);
    this.servicio.listarReuniones(q, 20, this.regiones()).subscribe({
      next: (reuniones) => {
        this.reuniones.set(reuniones);
        this.cargandoReuniones.set(false);
      },
      error: () => {
        this.reuniones.set([]);
        this.cargandoReuniones.set(false);
        this.errorReuniones.set('No se pudieron cargar las reuniones.');
      },
    });
  }

  private cargarReunion(id: string, resumen: ReunionResumen | null): void {
    this.cargando.set(true);
    this.error.set(null);
    this.reunionActual.set(resumen ? { ...resumen, programada: null } : null);
    this.participantes.set([]);
    this.hayCambios.set(false);
    this.aviso.set(null);
    this.errorGuardado.set(null);
    this.mensajeParticipantes.set(null);

    this.servicio.listarParticipantes(id).subscribe({
      next: ({ items, reunion }) => {
        this.cargando.set(false);
        if (reunion) this.reunionActual.set(reunion);
        else if (resumen) this.reunionActual.set({ ...resumen, programada: null });
        this.participantes.set(items.map((participante) => this.aFila(participante)));
      },
      error: (fallo: unknown) => {
        this.cargando.set(false);
        this.error.set(
          aErrorApi(fallo, 'No se pudieron cargar los participantes de la reunión.').message,
        );
      },
    });
  }

  private recargarParticipantes(): void {
    const reunion = this.reunionActual();
    if (!reunion) return;
    this.servicio.listarParticipantes(reunion.id).subscribe({
      next: ({ items, reunion: detalle }) => {
        if (detalle) this.reunionActual.set(detalle);
        this.participantes.set(items.map((participante) => this.aFila(participante)));
        this.hayCambios.set(false);
      },
      error: () => {
        // La recarga es silenciosa: si falla, se conserva la lista local.
      },
    });
  }

  private aFila(participante: ParticipanteReunion): FilaParticipante {
    this.secuencia += 1;
    return {
      id: this.secuencia,
      actorId: participante.actorId,
      nombre: participante.nombre,
      cargo: participante.cargo ?? '',
      organizacion: participante.organizacion,
      asistencia: participante.asistencia,
      tieneTelefono: participante.tieneTelefono,
      omitido: false,
      origen: 'existente',
    };
  }

  alBuscarReunion(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaReunion.set(valor);
    if (this.timerReunion) clearTimeout(this.timerReunion);
    this.timerReunion = setTimeout(() => {
      this.timerReunion = null;
      this.cargarReuniones(valor.trim());
    }, 250);
  }

  elegirReunion(reunion: ReunionResumen): void {
    this.ultimaCarga = reunion.id;
    this.cargarReunion(reunion.id, reunion);
  }

  recargar(): void {
    const reunion = this.reunionActual();
    if (reunion) this.cargarReunion(reunion.id, reunion);
    else this.cargarReuniones(this.busquedaReunion());
  }

  /* --------------------------- Participantes -------------------------- */

  actualizarNombre(id: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.participantes.update((lista) =>
      lista.map((participante) =>
        participante.id === id ? { ...participante, nombre: valor } : participante,
      ),
    );
    this.hayCambios.set(true);
  }

  actualizarCargo(id: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.participantes.update((lista) =>
      lista.map((participante) =>
        participante.id === id ? { ...participante, cargo: valor } : participante,
      ),
    );
    this.hayCambios.set(true);
  }

  quitarParticipante(id: number): void {
    this.participantes.update((lista) => lista.filter((participante) => participante.id !== id));
    this.hayCambios.set(true);
    this.aviso.set(null);
  }

  alBuscarActor(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaActor.set(valor);
    if (this.timerActor) clearTimeout(this.timerActor);
    this.timerActor = setTimeout(() => {
      this.timerActor = null;
      this.buscarActor(valor.trim());
    }, 250);
  }

  private buscarActor(termino: string): void {
    this.tokenBusqueda += 1;
    const token = this.tokenBusqueda;
    this.errorBusquedaActor.set(null);

    if (termino.length < MIN_BUSQUEDA) {
      this.resultadosActor.set([]);
      this.buscandoActor.set(false);
      return;
    }

    this.buscandoActor.set(true);
    this.servicio.buscarActores(termino, TAMANO_BUSQUEDA).subscribe({
      next: (actores) => {
        if (token !== this.tokenBusqueda) return;
        this.resultadosActor.set(actores);
        this.buscandoActor.set(false);
      },
      error: (fallo: unknown) => {
        if (token !== this.tokenBusqueda) return;
        this.resultadosActor.set([]);
        this.buscandoActor.set(false);
        this.errorBusquedaActor.set(aErrorApi(fallo, 'No se pudo buscar participantes.').message);
      },
    });
  }

  agregarParticipante(candidato: ActorOpcion): void {
    if (this.participantes().some((p) => p.actorId === candidato.id && !p.omitido)) {
      this.mensajeParticipantes.set(`${candidato.nombre} ya está en la lista.`);
      return;
    }

    this.secuencia += 1;
    this.participantes.update((lista) => [
      ...lista,
      {
        id: this.secuencia,
        actorId: candidato.id,
        nombre: candidato.nombre,
        cargo: candidato.cargo ?? '',
        organizacion: candidato.institucion,
        asistencia: true,
        tieneTelefono: false,
        omitido: false,
        origen: 'directorio',
      },
    ]);
    this.hayCambios.set(true);
    this.busquedaActor.set('');
    this.resultadosActor.set([]);
    this.mensajeParticipantes.set(
      `${candidato.nombre} se añadió a la lista. Guarda los cambios para vincularlo.`,
    );
  }

  guardar(): void {
    const reunion = this.reunionActual();
    if (!reunion || this.guardando()) return;

    const activos = this.participantes().filter((participante) => !participante.omitido);
    if (activos.length === 0) {
      this.errorGuardado.set('La lista está vacía. Añade al menos un participante.');
      return;
    }
    if (!activos.some((participante) => participante.actorId)) {
      this.errorGuardado.set('Vincula al menos un participante del directorio.');
      return;
    }

    const envio: AsistenteEnvio[] = activos.map((participante) => ({
      nombre: participante.nombre.trim() || '(sin nombre)',
      cargo: participante.cargo.trim() || null,
      actorId: participante.actorId,
      omitido: !participante.actorId,
    }));

    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);

    this.servicio.vincular(reunion.id, envio).subscribe({
      next: (resultado) => {
        this.guardando.set(false);
        this.hayCambios.set(false);
        const errores = resultado.resumen.errores
          ? ` · ${resultado.resumen.errores} con error`
          : '';
        this.aviso.set(
          `Lista guardada: ${resultado.resumen.vinculados} vinculados · ` +
            `${resultado.resumen.omitidos} omitidos${errores}.`,
        );
        this.actualizado.emit();
        this.recargarParticipantes();
      },
      error: (fallo: unknown) => {
        this.guardando.set(false);
        this.errorGuardado.set(
          aErrorApi(fallo, 'No se pudo guardar la lista de asistentes.').message,
        );
      },
    });
  }

  /* ------------------------------ Inicio ----------------------------- */

  pedirInicio(): void {
    this.confirmandoInicio.set(true);
    this.aviso.set(null);
    this.errorGuardado.set(null);
  }

  cancelarInicio(): void {
    this.confirmandoInicio.set(false);
  }

  iniciar(): void {
    const reunion = this.reunionActual();
    if (!reunion || this.iniciando()) return;

    this.iniciando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);

    this.servicio.iniciarReunion(reunion.id).subscribe({
      next: (actualizada) => {
        this.iniciando.set(false);
        this.confirmandoInicio.set(false);
        if (actualizada) this.reunionActual.set(actualizada);
        this.aviso.set('La reunión se marcó como iniciada.');
        this.actualizado.emit();
        this.recargarParticipantes();
      },
      error: (fallo: unknown) => {
        this.iniciando.set(false);
        this.errorGuardado.set(aErrorApi(fallo, 'No se pudo iniciar la reunión.').message);
      },
    });
  }

  /* ------------------------------ Mensaje ---------------------------- */

  avisarATodos(): void {
    const participantes = this.participantes().filter((participante) => participante.actorId);
    if (participantes.length === 0) return;
    this.destinatariosMensaje.set(
      participantes.map((participante) => ({
        actorId: participante.actorId,
        nombre: participante.nombre,
      })),
    );
    this.mensajeAbierto.set(true);
  }

  cerrarMensaje(): void {
    this.mensajeAbierto.set(false);
  }

  alCambiarDestinatarios(lista: DestinatarioMensaje[]): void {
    this.destinatariosMensaje.set(lista);
  }

  /* --------------------------- Lista / foto -------------------------- */

  abrirLista(): void {
    if (!this.reunionActual()) return;
    this.mostrandoLista.set(true);
  }

  cerrarLista(): void {
    this.mostrandoLista.set(false);
    this.recargarParticipantes();
    this.actualizado.emit();
  }

  /* ----------------------------- Ventana ----------------------------- */

  alFondo(evento: MouseEvent): void {
    if (evento.target !== evento.currentTarget) return;
    if (this.mostrandoLista() || this.mensajeAbierto()) return;
    this.cerrar();
  }

  alEscape(): void {
    if (this.mostrandoLista() || this.mensajeAbierto()) return;
    if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
    this.cerrar();
  }

  cerrar(): void {
    salirModal(this.panel()?.nativeElement, () => this.cerrado.emit());
  }
}
