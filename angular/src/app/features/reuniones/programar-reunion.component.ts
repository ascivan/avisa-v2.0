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

import { hoyIso } from '../../core/fecha/zona-horaria';
import { formatearFechaLarga } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import type { DestinatarioMensaje } from '../../shared/ui/mensaje-panel.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import { RuedaSelectorComponent } from '../../shared/ui/rueda-selector.component';

export type CanalAvisoReunion = 'correo' | 'whatsapp';

export type ProgramacionReunion = {
  /** Día ISO `YYYY-MM-DD`; el año se resuelve en el componente. */
  fecha: string;
  /** Hora de inicio en formato `HH:mm`. */
  horaInicio: string;
  duracionMinutos: number;
  notificar: boolean;
  canal: CanalAvisoReunion;
  asunto: string;
  mensaje: string;
};

const ASUNTO_DEFECTO = 'Convocatoria a reunión de diálogo';
const MESES_NOMBRES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Setiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;
const DURACIONES = [15, 30, 45, 60, 90, 120, 180, 240] as const;

function dos(valor: number): string {
  return String(valor).padStart(2, '0');
}

function fechaIsoValida(anio: number, mes: number, dia: number): string | null {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }
  return `${anio}-${dos(mes)}-${dos(dia)}`;
}

function partesDeFechaInicial(valor: string | null): { dia: number; mes: number } {
  const hoy = hoyIso();
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor ?? hoy);
  if (!coincidencia) {
    const [anio, mes, dia] = hoy.split('-').map(Number);
    return { dia: dia || 1, mes: mes || 1 };
  }
  return {
    dia: Number(coincidencia[3]) || 1,
    mes: Number(coincidencia[2]) || 1,
  };
}

function horaDeInicial(valor: string | null): number {
  const coincidencia = /^(\d{1,2})/.exec(valor ?? '');
  if (!coincidencia) return 9;
  const hora = Number(coincidencia[1]);
  return Number.isFinite(hora) && hora >= 0 && hora <= 23 ? hora : 9;
}

/**
 * Modal «Programar reunión».
 *
 * Se monta encima del modal de reunión. Ofrece:
 * - Botón para volver al modal de reunión.
 * - Ruedas de día, mes, hora de inicio y duración (drag/sweep, rueda del ratón,
 *   clic y teclado) mediante `app-rueda-selector`.
 * - Toggle para avisar a todos, canal correo/WhatsApp y texto por defecto.
 *
 * El componente no llama a la API: emite `confirmado` con el contrato de
 * programación para que el modal de reunión lo persista (hoy el backend no
 * expone el endpoint de programación; ver `ResultadosService.programarReunion`).
 */
@Component({
  selector: 'app-programar-reunion',
  imports: [IconoComponent, RuedaSelectorComponent],
  templateUrl: './programar-reunion.component.html',
  styleUrl: './programar-reunion.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'alEscape()',
  },
})
export class ProgramarReunionComponent {
  readonly titulo = input('Reunión');
  readonly local = input<string | null>(null);
  readonly caso = input<string | null>(null);
  readonly destinatarios = input<readonly DestinatarioMensaje[]>([]);
  readonly fechaInicial = input<string | null>(null);
  readonly horaInicial = input<string | null>(null);
  readonly duracionInicial = input<number>(60);

  readonly volver = output<void>();
  readonly confirmado = output<ProgramacionReunion>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly destruir = inject(DestroyRef);

  readonly dias = Array.from({ length: 31 }, (_, indice) => indice + 1);
  readonly meses = Array.from({ length: 12 }, (_, indice) => indice + 1);
  readonly mesesNombres = MESES_NOMBRES;
  readonly horas = Array.from({ length: 24 }, (_, indice) => indice);
  readonly duraciones = DURACIONES;

  readonly dia = signal(1);
  readonly mes = signal(1);
  readonly hora = signal(9);
  readonly duracion = signal(60);

  readonly notificar = signal(true);
  readonly canal = signal<CanalAvisoReunion>('correo');
  readonly asunto = signal(ASUNTO_DEFECTO);
  readonly mensaje = signal('');

  private readonly mensajeTocado = signal(false);
  private inicializado = false;

  readonly anio = computed(() => {
    const hoy = hoyIso();
    const anioActual = Number(hoy.slice(0, 4)) || new Date().getFullYear();
    const actual = fechaIsoValida(anioActual, this.mes(), this.dia());
    if (!actual) return anioActual;
    return actual < hoy ? anioActual + 1 : anioActual;
  });

  readonly fecha = computed(() => fechaIsoValida(this.anio(), this.mes(), this.dia()));

  readonly errorFecha = computed(() =>
    this.fecha() ? null : 'El día elegido no existe para el mes seleccionado.',
  );

  readonly fechaLarga = computed(() => {
    const fecha = this.fecha();
    return fecha ? formatearFechaLarga(fecha) : '—';
  });

  readonly horaTexto = computed(() => `${dos(this.hora())}:00`);

  readonly textoDestinatarios = computed(() => {
    const total = this.destinatarios().length;
    if (total === 0) return 'No hay participantes cargados en la reunión.';
    return `${total} ${total === 1 ? 'participante' : 'participantes'}`;
  });

  readonly puedeConfirmar = computed(
    () => this.fecha() !== null && (!this.notificar() || this.mensaje().trim().length > 0),
  );

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    effect(() => {
      const fechaInicial = this.fechaInicial();
      const horaInicial = this.horaInicial();
      const duracionInicial = this.duracionInicial();
      if (this.inicializado) return;
      this.inicializado = true;
      untracked(() => {
        const { dia, mes } = partesDeFechaInicial(fechaInicial);
        this.dia.set(dia);
        this.mes.set(mes);
        this.hora.set(horaDeInicial(horaInicial));
        if (DURACIONES.includes(duracionInicial as (typeof DURACIONES)[number])) {
          this.duracion.set(duracionInicial);
        }
        this.mensaje.set(this.mensajePorDefecto());
      });
    });

    effect(() => {
      // Mantiene el texto por defecto al día mientras la persona no lo edite.
      this.fechaLarga();
      this.horaTexto();
      this.duracion();
      this.titulo();
      this.local();
      this.caso();
      if (!this.inicializado || this.mensajeTocado()) return;
      untracked(() => this.mensaje.set(this.mensajePorDefecto()));
    });

    this.destruir.onDestroy(() => {
      // El foco previo lo devuelve el contenedor al desmontar el modal.
    });
  }

  cambiarMensaje(evento: Event): void {
    this.mensajeTocado.set(true);
    this.mensaje.set((evento.target as HTMLTextAreaElement).value);
  }

  restablecerMensaje(): void {
    this.mensajeTocado.set(false);
    this.mensaje.set(this.mensajePorDefecto());
  }

  volverAtras(): void {
    salirModal(this.panel()?.nativeElement, () => this.volver.emit());
  }

  confirmar(): void {
    const fecha = this.fecha();
    if (!fecha) return;
    this.confirmado.emit({
      fecha,
      horaInicio: this.horaTexto(),
      duracionMinutos: this.duracion(),
      notificar: this.notificar(),
      canal: this.canal(),
      asunto: this.asunto().trim() || ASUNTO_DEFECTO,
      mensaje: this.mensaje().trim(),
    });
  }

  alFondo(evento: MouseEvent): void {
    if (evento.target !== evento.currentTarget) return;
    this.volverAtras();
  }

  alEscape(): void {
    if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
    this.volverAtras();
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key !== 'Tab') return;
    this.atraparFoco(evento);
  }

  private atraparFoco(evento: KeyboardEvent): void {
    const panel = this.panel()?.nativeElement;
    if (!panel) return;

    const enfocables = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (!primero || !ultimo) return;

    const activo = document.activeElement;
    if (!evento.shiftKey && activo === ultimo) {
      evento.preventDefault();
      primero.focus();
      return;
    }
    if (evento.shiftKey && (activo === primero || !panel.contains(activo))) {
      evento.preventDefault();
      ultimo.focus();
    }
  }

  private mensajePorDefecto(): string {
    const fecha = this.fechaLarga();
    const hora = this.horaTexto();
    const duracion = this.duracion();
    const lineas = [
      'Estimado/a participante:',
      '',
      `Se le convoca a la reunión «${this.titulo() || 'Reunión de diálogo'}» programada para el ${fecha} a las ${hora} (duración estimada: ${duracion} minutos).`,
    ];
    if (this.local()) lineas.push(`Lugar: ${this.local()}`);
    if (this.caso()) lineas.push(`Caso relacionado: ${this.caso()}`);
    lineas.push('', 'Por favor, confirme su asistencia.');
    return lineas.join('\n');
  }
}
