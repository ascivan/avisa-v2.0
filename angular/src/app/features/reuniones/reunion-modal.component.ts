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
import { firstValueFrom } from 'rxjs';

import { MAX_ADJUNTO_BYTES, AdjuntosService, type Adjunto } from '../../core/http/adjuntos.service';
import { aErrorApi } from '../../core/http/errores';
import { diaIso, hoyIso } from '../../core/fecha/zona-horaria';
import type { Caso } from '../../dominio/modelos';
import { formatearFecha } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  MensajePanelComponent,
  type DestinatarioMensaje,
} from '../../shared/ui/mensaje-panel.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import {
  ActorPanelAltaComponent,
  type NaturalezaAlta,
} from '../directorio/actor-panel-alta.component';
import type { ActorDirectorio } from '../directorio/directorio.mapeo';
import type { LocalDirectorio } from '../directorio/local.mapeo';
import {
  type ActorOpcion,
  type Extraccion,
  type ParticipanteReunion,
  type ReunionDetalle,
  type ReunionResumen,
} from '../resultados/resultados.mapeo';
import {
  ResultadosService,
  type AsistenteEnvio,
  type ReunionEnvio,
} from '../resultados/resultados.service';
import {
  ProgramarReunionComponent,
  type ProgramacionReunion,
} from './programar-reunion.component';
import {
  ReunionesBorradorService,
  type ArchivoListaCache,
  type ParticipanteBorrador,
} from './reuniones-borrador.service';

type OrigenParticipante = 'existente' | 'directorio' | 'extraido' | 'manual';
type DecisionActor = 'sin_verificar' | 'existente' | 'nuevo' | 'duplicado';

type FilaParticipante = ParticipanteBorrador;

type SnapshotFicha = {
  localId: string;
  localNombre: string;
  region: string;
  fechaInicio: string;
  casoCodigo: string;
  titulo: string;
};

/** Término mínimo para buscar a quién añadir a la reunión. */
const MIN_BUSQUEDA = 2;
/** Tope de candidatos que se listan al buscar participantes. */
const TAMANO_BUSQUEDA = 8;
/** Tope de propuestas que se contrastan con el directorio al extraer. */
const MAX_VERIFICACION = 30;

function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function formatearTamano(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function leerDataUrl(archivo: File): Promise<string> {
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
    lector.readAsDataURL(archivo);
  });
}

function archivoDesdeCache(cache: ArchivoListaCache): File {
  const coma = cache.dataUrl.indexOf(',');
  const base64 = coma >= 0 ? cache.dataUrl.slice(coma + 1) : cache.dataUrl;
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return new File([bytes], cache.nombre, { type: cache.mime || 'application/octet-stream' });
}

/**
 * Modal único de reunión de diálogo (crear, ver y editar).
 *
 * Orden de la ficha:
 * 1. Carga y vista previa de la lista de asistencia (sólo PDF o imagen). El
 *    archivo se cachea en `ReunionesBorradorService`; si la reunión ya existe se
 *    sube como adjunto y se pide la extracción al pipeline. El preview rellena
 *    los campos editables y advierte actores nuevos o duplicados.
 * 2. Local, región deducida del local, fecha de inicio y caso relacionado.
 * 3. Participantes: buscador, tabla editable y una sola fila con «Programar
 *    reunión» e «Iniciar reunión ahora».
 *
 * El alta de actor/autoridad reutiliza `app-actor-panel-alta` encima de este
 * modal; al volver se conservan los datos y el archivo en caché.
 *
 * Backend: `/v1/reuniones` (alta, ficha, programar, iniciar, participantes),
 * `/v1/resultados/extraccion`, `/v1/adjuntos`, `/v1/actors`, `/v1/locales`,
 * `/v1/cases` y `/v1/mensajes/correo`.
 */
@Component({
  selector: 'app-reunion-modal',
  imports: [
    IconoComponent,
    ActorPanelAltaComponent,
    MensajePanelComponent,
    ProgramarReunionComponent,
  ],
  templateUrl: './reunion-modal.component.html',
  styleUrl: './reunion-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'alEscape()',
  },
})
export class ReunionModalComponent {
  private readonly servicio = inject(ResultadosService);
  private readonly adjuntos = inject(AdjuntosService);
  private readonly borradorServicio = inject(ReunionesBorradorService);
  private readonly destruir = inject(DestroyRef);

  /** Reunión preseleccionada; si falta y no hay id, el modal crea una nueva. */
  readonly reunion = input<ReunionResumen | null>(null);
  /** Alternativa a `reunion`: id de la reunión a cargar. */
  readonly reunionId = input<string | null>(null);
  /** Regiones del ámbito vigente (se conserva por compatibilidad). */
  readonly regiones = input<readonly string[]>([]);
  /** Código de caso con el que abrir una reunión nueva (desde Mesas). */
  readonly casoInicial = input<string | null>(null);
  /** Nombre de local sugerido al abrir una reunión nueva. */
  readonly localInicial = input<string | null>(null);

  readonly cerrado = output<void>();
  readonly actualizado = output<void>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly archivoInput = viewChild<ElementRef<HTMLInputElement>>('archivoInput');

  readonly reunionActual = signal<ReunionDetalle | null>(null);
  readonly participantes = signal<FilaParticipante[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly busquedaActor = signal('');
  readonly resultadosActor = signal<ActorOpcion[]>([]);
  readonly buscandoActor = signal(false);
  readonly errorBusquedaActor = signal<string | null>(null);
  readonly mensajeParticipantes = signal<string | null>(null);

  readonly guardando = signal(false);
  readonly hayCambios = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly avisoTipo = signal<'ok' | 'info' | 'error'>('ok');
  readonly errorGuardado = signal<string | null>(null);

  readonly confirmandoInicio = signal(false);
  readonly iniciando = signal(false);
  readonly enlaceMeet = signal<string | null>(null);

  readonly mostrandoAltaActor = signal(false);
  readonly actorFilaObjetivo = signal<number | null>(null);
  readonly naturalezaAlta = signal<NaturalezaAlta>('persona');

  readonly mostrandoProgramar = signal(false);
  readonly programando = signal(false);
  readonly programacion = signal<ProgramacionReunion | null>(null);

  readonly mensajeAbierto = signal(false);
  readonly destinatariosMensaje = signal<DestinatarioMensaje[]>([]);

  /* ----------------------------- Ficha ----------------------------- */

  readonly localId = signal('');
  readonly localNombre = signal('');
  readonly region = signal('');
  readonly fechaInicio = signal(hoyIso());
  readonly casoCodigo = signal('');
  readonly casoTitulo = signal('');
  readonly titulo = signal('');

  readonly locales = signal<LocalDirectorio[]>([]);
  readonly cargandoLocales = signal(false);

  readonly busquedaCaso = signal('');
  readonly casosEncontrados = signal<Caso[]>([]);
  readonly buscandoCaso = signal(false);
  readonly errorCaso = signal<string | null>(null);

  readonly localSeleccionado = computed(
    () => this.locales().find((local) => local.id === this.localId()) ?? null,
  );
  readonly regionVisible = computed(() => this.localSeleccionado()?.region ?? this.region());

  private readonly fichaOriginal = signal<SnapshotFicha | null>(null);

  readonly hayCambiosFicha = computed(() => {
    const original = this.fichaOriginal();
    if (!original) return false;
    return (
      original.localId !== this.localId() ||
      original.localNombre !== this.localNombre() ||
      original.region !== this.regionVisible() ||
      original.fechaInicio !== this.fechaInicio() ||
      original.casoCodigo !== this.casoCodigo() ||
      original.titulo !== this.titulo()
    );
  });

  /* --------------------------- Archivo ----------------------------- */

  readonly archivoLista = signal<ArchivoListaCache | null>(null);
  readonly archivoAdjunto = signal<Adjunto | null>(null);
  readonly subiendoArchivo = signal(false);
  readonly extrayendo = signal(false);
  readonly errorArchivo = signal<string | null>(null);
  readonly avisoArchivo = signal<string | null>(null);
  readonly extraccion = signal<Extraccion | null>(null);

  readonly previewImagen = computed(() => {
    const archivo = this.archivoLista();
    return archivo?.esImagen ? archivo.dataUrl : null;
  });

  readonly formatearFecha = formatearFecha;
  readonly formatearTamano = formatearTamano;

  readonly conteoParticipantes = computed(
    () => this.participantes().filter((participante) => !participante.omitido).length,
  );

  readonly conteoAsistentes = computed(
    () =>
      this.participantes().filter(
        (participante) => !participante.omitido && participante.asistencia,
      ).length,
  );

  readonly participantesNuevos = computed(() =>
    this.participantes().filter(
      (participante) =>
        !participante.omitido && !participante.actorId && participante.decision === 'nuevo',
    ),
  );

  readonly participantesDuplicados = computed(() =>
    this.participantes().filter(
      (participante) =>
        !participante.omitido && !participante.actorId && participante.decision === 'duplicado',
    ),
  );

  readonly puedeGuardar = computed(() => {
    if (this.guardando() || this.cargando()) return false;
    if (!this.esEdicion()) return true;
    return this.hayCambios() || this.hayCambiosFicha();
  });

  readonly contextoMensaje = computed(() => {
    const reunion = this.reunionActual();
    if (!reunion) return this.titulo() || 'Reunión';
    const titulo = reunion.titulo ?? 'Reunión';
    return reunion.codigo ? `${reunion.codigo} · ${titulo}` : titulo;
  });

  private readonly modo = computed<'crear' | 'editar'>(() =>
    this.reunionId() || this.reunion()?.id || this.reunionActual()?.id
      ? 'editar'
      : 'crear',
  );

  readonly esEdicion = computed(() => this.modo() === 'editar');

  private secuencia = 0;
  private ultimaCarga: string | null = null;
  private timerActor: ReturnType<typeof setTimeout> | null = null;
  private timerCaso: ReturnType<typeof setTimeout> | null = null;
  private tokenBusqueda = 0;
  private tokenVerificacion = 0;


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
        untracked(() => this.iniciarNueva());
      }
    });

    this.cargarLocales();
    this.resolverCasoInicial();

    this.destruir.onDestroy(() => {
      if (this.timerActor) clearTimeout(this.timerActor);
      if (this.timerCaso) clearTimeout(this.timerCaso);
    });
  }

  /* ----------------------------- Reunión ----------------------------- */

  private cargarLocales(): void {
    this.cargandoLocales.set(true);
    this.servicio.listarLocales('', 100).subscribe({
      next: (locales) => {
        this.locales.set(locales);
        this.cargandoLocales.set(false);
        this.resolverLocalInicial();
      },
      error: () => {
        this.cargandoLocales.set(false);
      },
    });
  }

  private resolverLocalInicial(): void {
    const id = this.localId();
    const nombre = this.localNombre() || this.reunionActual()?.lugar || this.localInicial() || '';
    const lista = this.locales();
    if (!lista.length) return;

    const porId = id ? lista.find((local) => local.id === id) : null;
    const porNombre = nombre
      ? lista.find((local) => normalizarTexto(local.nombre) === normalizarTexto(nombre))
      : null;
    const encontrado = porId ?? porNombre;
    if (!encontrado) return;

    this.localId.set(encontrado.id);
    this.localNombre.set(encontrado.nombre);
    this.region.set(encontrado.region ?? '');
    if (!this.esEdicion()) this.fijarFichaOriginal();
  }

  private resolverCasoInicial(): void {
    const codigo = this.casoInicial();
    if (!codigo) return;
    if (!this.casoCodigo()) this.casoCodigo.set(codigo);
    this.buscarCasoTexto(codigo);
  }

  private iniciarNueva(): void {
    this.reunionActual.set(null);
    this.participantes.set([]);
    this.hayCambios.set(false);
    this.aviso.set(null);
    this.errorGuardado.set(null);
    this.mensajeParticipantes.set(null);
    this.enlaceMeet.set(null);
    this.archivoAdjunto.set(null);
    this.extraccion.set(null);

    const borrador = this.borradorServicio.leer();
    if (borrador && borrador.actualizadoEn > 0) {
      this.localId.set(borrador.localId);
      this.localNombre.set(borrador.localNombre);
      this.region.set(borrador.region);
      this.fechaInicio.set(borrador.fechaInicio || hoyIso());
      this.casoCodigo.set(borrador.casoCodigo);
      this.casoTitulo.set(borrador.casoTitulo);
      this.titulo.set(borrador.titulo);
      this.participantes.set(borrador.participantes.map((p) => ({ ...p })));
      this.archivoLista.set(borrador.archivo);
      this.extraccion.set(borrador.extraccion);
      this.programacion.set(borrador.programacion);
    } else {
      this.localId.set('');
      this.localNombre.set(this.localInicial() ?? '');
      this.region.set('');
      this.fechaInicio.set(hoyIso());
      this.casoCodigo.set(this.casoInicial() ?? '');
      this.casoTitulo.set('');
      this.titulo.set('');
      this.participantes.set([]);
      this.archivoLista.set(null);
      this.programacion.set(null);
    }

    this.fijarFichaOriginal();
    this.resolverLocalInicial();
    this.resolverCasoInicial();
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
    this.enlaceMeet.set(null);
    this.archivoAdjunto.set(null);
    this.extraccion.set(null);
    this.archivoLista.set(null);

    if (resumen) this.aplicarFichaResumen(resumen);

    this.servicio.listarParticipantes(id).subscribe({
      next: ({ items, reunion }) => {
        this.cargando.set(false);
        if (reunion) {
          this.reunionActual.set(reunion);
          this.aplicarFichaResumen(reunion);
        } else if (resumen) {
          this.reunionActual.set({ ...resumen, programada: null });
        }
        this.participantes.set(items.map((participante) => this.aFila(participante)));
        this.hayCambios.set(false);
        this.fijarFichaOriginal();
        this.resolverLocalInicial();
      },
      error: (fallo: unknown) => {
        this.cargando.set(false);
        this.error.set(
          aErrorApi(fallo, 'No se pudieron cargar los participantes de la reunión.').message,
        );
      },
    });
  }

  private aplicarFichaResumen(reunion: ReunionDetalle | ReunionResumen): void {
    this.titulo.set(reunion.titulo ?? '');
    this.localNombre.set(reunion.localNombre ?? reunion.lugar ?? '');
    this.localId.set(reunion.localId ?? '');
    this.region.set(reunion.region ?? '');
    this.fechaInicio.set(diaIso(reunion.fecha) ?? hoyIso());
    this.casoCodigo.set(reunion.casoCodigo ?? '');
    this.casoTitulo.set(reunion.casoNombre ?? '');
  }

  private fijarFichaOriginal(): void {
    this.fichaOriginal.set({
      localId: this.localId(),
      localNombre: this.localNombre(),
      region: this.regionVisible(),
      fechaInicio: this.fechaInicio(),
      casoCodigo: this.casoCodigo(),
      titulo: this.titulo(),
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
      institucionUid: participante.institucionUid ?? null,
      asistencia: participante.asistencia,
      tieneTelefono: participante.tieneTelefono,
      omitido: false,
      origen: 'existente',
      decision: 'existente',
      coincidencias: [],
      correo: participante.correo ?? null,
    };
  }

  private crearFila(datos: {
    actorId?: string | null;
    nombre: string;
    cargo?: string;
    organizacion?: string | null;
    institucionUid?: string | null;
    asistencia?: boolean;
    tieneTelefono?: boolean;
    origen?: OrigenParticipante;
    decision?: DecisionActor;
    coincidencias?: ActorOpcion[];
    correo?: string | null;
  }): FilaParticipante {
    this.secuencia += 1;
    return {
      id: this.secuencia,
      actorId: datos.actorId ?? null,
      nombre: datos.nombre,
      cargo: datos.cargo ?? '',
      organizacion: datos.organizacion ?? null,
      institucionUid: datos.institucionUid ?? null,
      asistencia: datos.asistencia ?? true,
      tieneTelefono: datos.tieneTelefono ?? false,
      omitido: false,
      origen: datos.origen ?? 'manual',
      decision: datos.decision ?? (datos.actorId ? 'existente' : 'sin_verificar'),
      coincidencias: datos.coincidencias ?? [],
      correo: datos.correo ?? null,
    };
  }

  /* ----------------------------- Ficha UI ---------------------------- */

  seleccionarLocal(evento: Event): void {
    const id = (evento.target as HTMLSelectElement).value;
    const local = this.locales().find((item) => item.id === id) ?? null;
    this.localId.set(local?.id ?? '');
    this.localNombre.set(local?.nombre ?? '');
    this.region.set(local?.region ?? '');
    this.guardarBorrador();
  }

  actualizarFechaInicio(evento: Event): void {
    this.fechaInicio.set((evento.target as HTMLInputElement).value);
    this.guardarBorrador();
  }

  buscarCaso(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaCaso.set(valor);
    if (this.timerCaso) clearTimeout(this.timerCaso);
    this.timerCaso = setTimeout(() => {
      this.timerCaso = null;
      this.buscarCasoTexto(valor);
    }, 250);
  }

  private buscarCasoTexto(termino: string): void {
    this.errorCaso.set(null);
    this.buscandoCaso.set(true);
    this.servicio.buscarCasos(termino.trim(), 6).subscribe({
      next: (casos) => {
        this.buscandoCaso.set(false);
        this.casosEncontrados.set(casos);
        if (!this.casoTitulo() && this.casoCodigo()) {
          const exacto = casos.find((caso) => caso.codigo === this.casoCodigo());
          if (exacto) this.casoTitulo.set(exacto.titulo);
        }
      },
      error: (fallo: unknown) => {
        this.buscandoCaso.set(false);
        this.casosEncontrados.set([]);
        this.errorCaso.set(aErrorApi(fallo, 'No se pudieron buscar casos.').message);
      },
    });
  }

  elegirCaso(caso: Caso): void {
    this.casoCodigo.set(caso.codigo);
    this.casoTitulo.set(caso.titulo);
    this.busquedaCaso.set('');
    this.casosEncontrados.set([]);
    if (!this.titulo()) this.titulo.set(caso.titulo);
    this.guardarBorrador();
  }

  quitarCaso(): void {
    this.casoCodigo.set('');
    this.casoTitulo.set('');
    this.guardarBorrador();
  }

  /* -------------------------- Archivo / lista ------------------------ */

  abrirSelectorArchivo(): void {
    const input = this.archivoInput()?.nativeElement;
    if (!input) return;
    input.value = '';
    input.click();
  }

  async alElegirArchivo(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    if (!archivo) return;

    const esImagen = archivo.type.startsWith('image/');
    const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name);
    if (!esImagen && !esPdf) {
      this.errorArchivo.set('La lista debe ser un PDF o una imagen (JPG, PNG o WEBP).');
      entrada.value = '';
      return;
    }
    if (archivo.size > MAX_ADJUNTO_BYTES) {
      this.errorArchivo.set('El archivo supera el máximo de 20 MB.');
      entrada.value = '';
      return;
    }
    if (archivo.size === 0) {
      this.errorArchivo.set('El archivo está vacío.');
      entrada.value = '';
      return;
    }

    this.errorArchivo.set(null);
    this.avisoArchivo.set(null);
    this.extraccion.set(null);
    this.archivoAdjunto.set(null);

    try {
      const dataUrl = await leerDataUrl(archivo);
      const cache: ArchivoListaCache = {
        nombre: archivo.name,
        mime: archivo.type || (esPdf ? 'application/pdf' : 'image/*'),
        tamano: archivo.size,
        dataUrl,
        esImagen,
      };
      this.archivoLista.set(cache);
      this.guardarBorrador();
      this.procesarArchivo();
    } catch (fallo) {
      this.errorArchivo.set(aErrorApi(fallo, 'No se pudo leer el archivo.').message);
    }
  }

  private procesarArchivo(): void {
    const archivo = this.archivoLista();
    if (!archivo) return;
    const reunion = this.reunionActual();
    if (!reunion?.id) {
      // Borrador: se pide la extracción sin reunión; el archivo sigue en caché
      // y se subirá como adjunto cuando la reunión se cree.
      this.extrayendo.set(true);
      this.avisoArchivo.set(null);
      this.servicio.extraerBorrador(archivo.dataUrl, archivo.mime, archivo.nombre).subscribe({
        next: (extraccion) => {
          this.extrayendo.set(false);
          this.aplicarExtraccion(extraccion);
        },
        error: (fallo: unknown) => {
          this.extrayendo.set(false);
          this.extraccion.set({
            disponible: false,
            motor: null,
            asistentes: [],
            nota: aErrorApi(fallo, 'No se pudo leer la lista de asistencia.').message,
          });
        },
      });
      return;
    }

    this.subiendoArchivo.set(true);
    this.avisoArchivo.set(null);
    this.adjuntos
      .subir('reunion', reunion.id, archivoDesdeCache(archivo), 'Lista de asistencia')
      .subscribe({
        next: (adjunto) => {
          this.subiendoArchivo.set(false);
          this.archivoAdjunto.set(adjunto);
          this.registrarDocumentoLista(reunion.id, archivo);
          this.extraerArchivo(reunion.id, adjunto.id);
        },
        error: (fallo: unknown) => {
          this.subiendoArchivo.set(false);
          this.errorArchivo.set(
            aErrorApi(fallo, 'No se pudo guardar la lista como adjunto.').message,
          );
        },
      });
  }

  /** Registra el archivo en `core.documentos` (tipo `lista_asistencia`, nivel 2). */
  private registrarDocumentoLista(reunionId: string, archivo: ArchivoListaCache): void {
    this.servicio.crearDocumentoLista(reunionId, archivo).subscribe({
      // El documento es un registro adicional: si falla, la lista y la
      // extracción siguen funcionando y el aviso queda para el usuario.
      error: () => {
        this.avisoArchivo.set(
          'La lista se guardó como adjunto, pero no se pudo registrar en documentos.',
        );
      },
    });
  }

  private extraerArchivo(reunionId: string, adjuntoId: string): void {
    this.extrayendo.set(true);
    this.servicio.extraer(reunionId, adjuntoId).subscribe({
      next: (extraccion) => {
        this.extrayendo.set(false);
        this.aplicarExtraccion(extraccion);
      },
      error: (fallo: unknown) => {
        this.extrayendo.set(false);
        this.extraccion.set({
          disponible: false,
          motor: null,
          asistentes: [],
          nota: aErrorApi(fallo, 'No se pudo leer la lista de asistencia.').message,
        });
      },
    });
  }

  private aplicarExtraccion(extraccion: Extraccion): void {
    this.extraccion.set(extraccion);

    const cabecera = extraccion.cabecera;
    if (cabecera) {
      if (cabecera.titulo) this.titulo.set(cabecera.titulo);
      if (cabecera.fecha) this.fechaInicio.set(diaIso(cabecera.fecha) ?? cabecera.fecha);
      if (cabecera.lugar) {
        this.localNombre.set(cabecera.lugar);
        const local = this.locales().find(
          (item) => normalizarTexto(item.nombre) === normalizarTexto(cabecera.lugar ?? ''),
        );
        if (local) {
          this.localId.set(local.id);
          this.localNombre.set(local.nombre);
          this.region.set(local.region ?? '');
        }
      }
      if (cabecera.region) this.region.set(cabecera.region);
      if (cabecera.casoCodigo) this.casoCodigo.set(cabecera.casoCodigo);
    }

    if (extraccion.asistentes.length > 0) {
      const actuales = [...this.participantes()];
      for (const propuesto of extraccion.asistentes) {
        const clave = normalizarTexto(propuesto.nombre);
        const existente = actuales.find((fila) => normalizarTexto(fila.nombre) === clave);
        if (existente) {
          if (!existente.cargo && propuesto.cargo) existente.cargo = propuesto.cargo;
          continue;
        }
        actuales.push(
          this.crearFila({
            nombre: propuesto.nombre,
            cargo: propuesto.cargo ?? '',
            origen: 'extraido',
            decision: 'sin_verificar',
          }),
        );
      }
      this.participantes.set(actuales);
      this.hayCambios.set(true);
      void this.verificarPropuestas();
    }

    this.guardarBorrador();
  }

  private async verificarPropuestas(): Promise<void> {
    const token = ++this.tokenVerificacion;
    const pendientes = this.participantes()
      .filter(
        (fila) =>
          !fila.omitido &&
          !fila.actorId &&
          fila.origen === 'extraido' &&
          fila.decision === 'sin_verificar',
      )
      .slice(0, MAX_VERIFICACION);

    for (const fila of pendientes) {
      if (token !== this.tokenVerificacion) return;
      const termino = fila.nombre.trim();
      if (termino.length < MIN_BUSQUEDA) continue;
      try {
        const candidatos = await firstValueFrom(this.servicio.buscarActores(termino, 5));
        if (token !== this.tokenVerificacion) return;
        const clave = normalizarTexto(fila.nombre);
        const exactos = candidatos.filter((c) => normalizarTexto(c.nombre) === clave);
        const decision: DecisionActor = exactos.length
          ? 'existente'
          : candidatos.length > 0
            ? 'duplicado'
            : 'nuevo';
        this.parchearFila(fila.id, {
          decision,
          coincidencias: exactos.length ? exactos : candidatos.slice(0, 3),
        });
      } catch {
        if (token !== this.tokenVerificacion) return;
        this.parchearFila(fila.id, { decision: 'sin_verificar' });
      }
    }
  }

  quitarArchivo(): void {
    this.archivoLista.set(null);
    this.archivoAdjunto.set(null);
    this.extraccion.set(null);
    this.errorArchivo.set(null);
    this.avisoArchivo.set(null);
    this.guardarBorrador();
  }

  /* --------------------------- Participantes -------------------------- */

  private parchearFila(id: number, cambios: Partial<FilaParticipante>): void {
    this.participantes.update((lista) =>
      lista.map((fila) => (fila.id === id ? { ...fila, ...cambios } : fila)),
    );
  }

  actualizarNombre(id: number, evento: Event): void {
    this.parchearFila(id, { nombre: (evento.target as HTMLInputElement).value });
    this.hayCambios.set(true);
  }

  actualizarCargo(id: number, evento: Event): void {
    this.parchearFila(id, { cargo: (evento.target as HTMLInputElement).value });
    this.hayCambios.set(true);
  }

  alternarAsistencia(id: number, evento: Event): void {
    this.parchearFila(id, { asistencia: (evento.target as HTMLInputElement).checked });
    this.hayCambios.set(true);
  }

  quitarParticipante(id: number): void {
    this.participantes.update((lista) => lista.filter((participante) => participante.id !== id));
    this.hayCambios.set(true);
    this.aviso.set(null);
    this.guardarBorrador();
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

    this.participantes.update((lista) => [
      ...lista,
      this.crearFila({
        actorId: candidato.id,
        nombre: candidato.nombre,
        cargo: candidato.cargo ?? '',
        organizacion: candidato.institucion,
        origen: 'directorio',
        decision: 'existente',
      }),
    ]);
    this.hayCambios.set(true);
    this.busquedaActor.set('');
    this.resultadosActor.set([]);
    this.mensajeParticipantes.set(
      `${candidato.nombre} se añadió a la lista. Guarda los cambios para vincularlo.`,
    );
    this.guardarBorrador();
  }

  agregarFilaManual(): void {
    this.participantes.update((lista) => [
      ...lista,
      this.crearFila({ nombre: '', origen: 'manual', decision: 'sin_verificar' }),
    ]);
    this.hayCambios.set(true);
    this.guardarBorrador();
  }

  vincularCandidato(filaId: number, actor: ActorOpcion): void {
    this.parchearFila(filaId, {
      actorId: actor.id,
      nombre: actor.nombre,
      cargo: actor.cargo ?? '',
      organizacion: actor.institucion,
      decision: 'existente',
      coincidencias: [],
      origen: 'directorio',
    });
    this.hayCambios.set(true);
    this.guardarBorrador();
  }

  /* --------------------------- Alta de actor ------------------------- */

  abrirAltaActor(filaId?: number): void {
    this.actorFilaObjetivo.set(filaId ?? null);
    this.naturalezaAlta.set('persona');
    this.guardarBorrador();
    this.mostrandoAltaActor.set(true);
  }

  cerrarAltaActor(): void {
    this.mostrandoAltaActor.set(false);
    this.actorFilaObjetivo.set(null);
  }

  alCrearActor(actor: ActorDirectorio): void {
    const objetivo = this.actorFilaObjetivo();
    if (objetivo !== null) {
      this.parchearFila(objetivo, {
        actorId: actor.id,
        nombre: actor.nombre,
        cargo: actor.cargo ?? '',
        organizacion: actor.organizacionAncla,
        decision: 'existente',
        coincidencias: [],
        origen: 'directorio',
        correo: actor.email ?? null,
      });
    } else {
      this.participantes.update((lista) => [
        ...lista,
        this.crearFila({
          actorId: actor.id,
          nombre: actor.nombre,
          cargo: actor.cargo ?? '',
          organizacion: actor.organizacionAncla,
          origen: 'directorio',
          decision: 'existente',
          correo: actor.email ?? null,
        }),
      ]);
    }
    this.hayCambios.set(true);
    this.cerrarAltaActor();
    this.avisoTipo.set('ok');
    this.aviso.set(`${actor.nombre} se creó en el directorio y quedó vinculado a la reunión.`);
    this.guardarBorrador();
  }

  /* ------------------------------ Guardar ---------------------------- */

  private payloadFicha(): ReunionEnvio {
    const activos = this.participantes().filter((participante) => !participante.omitido);
    return {
      titulo: this.titulo() || this.casoTitulo() || 'Reunión de diálogo',
      localId: this.localId() || null,
      localNombre: this.localNombre() || null,
      region: this.regionVisible() || null,
      fechaInicio: this.fechaInicio() || null,
      casoCodigo: this.casoCodigo() || null,
      origenDato: this.archivoLista() ? 'WORKFLOW' : 'MANUAL',
      participantes: activos.map((participante) => ({
        actorId: participante.actorId,
        nombre: participante.nombre.trim() || '(sin nombre)',
        cargo: participante.cargo.trim() || null,
        institucionUid: participante.institucionUid ?? null,
        asistencia: participante.asistencia,
      })),
    };
  }

  guardar(): void {
    if (this.guardando()) return;
    if (!this.esEdicion()) {
      void this.guardarNueva();
      return;
    }
    void this.guardarEdicion();
  }

  private async guardarNueva(): Promise<void> {
    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.guardarBorrador();
    try {
      const detalle = await firstValueFrom(this.servicio.crearReunion(this.payloadFicha()));
      this.reunionActual.set(detalle);
      this.titulo.set(detalle.titulo ?? this.titulo());
      this.fijarFichaOriginal();
      this.avisoTipo.set('ok');
      this.aviso.set('Reunión creada.');
      this.actualizado.emit();
      await this.subirArchivoPendiente(detalle.id);
    } catch (fallo) {
      const error = aErrorApi(fallo, 'No se pudo crear la reunión.');
      this.avisoTipo.set('info');
      this.aviso.set(`Borrador guardado en caché. ${error.message}`);
    } finally {
      this.guardando.set(false);
    }
  }

  private async subirArchivoPendiente(reunionId: string): Promise<void> {
    const archivo = this.archivoLista();
    if (!archivo) return;
    this.subiendoArchivo.set(true);
    try {
      const adjunto = await firstValueFrom(
        this.adjuntos.subir('reunion', reunionId, archivoDesdeCache(archivo), 'Lista de asistencia'),
      );
      this.archivoAdjunto.set(adjunto);
      this.registrarDocumentoLista(reunionId, archivo);
      this.extraerArchivo(reunionId, adjunto.id);
    } catch (fallo) {
      this.errorArchivo.set(aErrorApi(fallo, 'No se pudo guardar la lista.').message);
    } finally {
      this.subiendoArchivo.set(false);
    }
  }

  private async guardarEdicion(): Promise<void> {
    const reunion = this.reunionActual();
    if (!reunion) return;

    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    let notaFicha = '';

    if (this.hayCambiosFicha()) {
      try {
        const actualizada = await firstValueFrom(
          this.servicio.actualizarReunion(reunion.id, this.payloadFicha()),
        );
        if (actualizada) this.reunionActual.set(actualizada);
        this.fijarFichaOriginal();
      } catch (fallo) {
        const error = aErrorApi(fallo, 'No se pudo actualizar la ficha de la reunión.');
        if (error.codigo === 'NO_IMPLEMENTADO') {
          notaFicha = error.message;
        } else {
          this.guardando.set(false);
          this.errorGuardado.set(error.message);
          return;
        }
      }
    }

    if (!this.hayCambios()) {
      this.guardando.set(false);
      if (notaFicha) {
        this.avisoTipo.set('info');
        this.aviso.set(`Cambios de ficha en borrador local. ${notaFicha}`);
      } else {
        this.avisoTipo.set('ok');
        this.aviso.set('Sin cambios en participantes.');
      }
      return;
    }

    const activos = this.participantes().filter((participante) => !participante.omitido);
    if (activos.length === 0) {
      this.guardando.set(false);
      this.errorGuardado.set('La lista está vacía. Añade al menos un participante.');
      return;
    }
    if (!activos.some((participante) => participante.actorId)) {
      this.guardando.set(false);
      this.errorGuardado.set('Vincula o crea al menos un participante del directorio.');
      return;
    }
    const sinVincular = activos.filter((participante) => !participante.actorId);
    if (sinVincular.length > 0) {
      this.guardando.set(false);
      this.errorGuardado.set(
        `Hay ${sinVincular.length} participante(s) sin vincular. Búscalos en el directorio o crea el actor antes de guardar.`,
      );
      return;
    }

    const envio: AsistenteEnvio[] = activos.map((participante) => ({
      nombre: participante.nombre.trim() || '(sin nombre)',
      cargo: participante.cargo.trim() || null,
      actorId: participante.actorId,
      institucionUid: participante.institucionUid ?? null,
      asistio: participante.asistencia,
      omitido: false,
    }));

    try {
      // El reemplazo masivo persiste altas, cambios y bajas. Si el rol no puede
      // eliminar (sólo sectorista/administrador), se cae al UPSERT simple para
      // no perder los cambios y se avisa de que las bajas quedaron pendientes.
      let resultado;
      let notaBajas = '';
      try {
        resultado = await firstValueFrom(
          this.servicio.reemplazarParticipantes(reunion.id, envio),
        );
      } catch (fallo) {
        const error = aErrorApi(fallo, 'No se pudo guardar la lista de asistentes.');
        if (!error.esProhibido) throw fallo;
        resultado = await firstValueFrom(this.servicio.vincular(reunion.id, envio));
        notaBajas = ' Las bajas requieren un rol con permiso de eliminación (sectorista).';
      }
      this.hayCambios.set(false);
      const errores = resultado.resumen.errores
        ? ` · ${resultado.resumen.errores} con error`
        : '';
      const resumen = `Lista guardada: ${resultado.resumen.vinculados} vinculados · ${resultado.resumen.omitidos} omitidos${errores}.${notaBajas}`;
      this.avisoTipo.set(notaFicha ? 'info' : 'ok');
      this.aviso.set(notaFicha ? `${resumen} ${notaFicha}` : resumen);
      this.actualizado.emit();
      this.recargarParticipantes();
    } catch (fallo) {
      this.errorGuardado.set(
        aErrorApi(fallo, 'No se pudo guardar la lista de asistentes.').message,
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /* ------------------------------ Programar -------------------------- */

  abrirProgramar(): void {
    this.guardarBorrador();
    this.mostrandoProgramar.set(true);
  }

  volverDeProgramar(): void {
    this.mostrandoProgramar.set(false);
  }

  alProgramar(evento: ProgramacionReunion): void {
    this.mostrandoProgramar.set(false);
    this.programacion.set(evento);
    this.guardarBorrador();

    const reunion = this.reunionActual();
    if (!reunion) {
      // Si la reunión aún no existe, se crea primero con la ficha actual y
      // luego se programa. Así «Programar reunión» funciona desde el alta.
      this.programando.set(true);
      this.errorGuardado.set(null);
      void (async () => {
        try {
          const detalle = await firstValueFrom(
            this.servicio.crearReunion(this.payloadFicha()),
          );
          this.reunionActual.set(detalle);
          this.titulo.set(detalle.titulo ?? this.titulo());
          this.fijarFichaOriginal();
          this.actualizado.emit();
          await this.subirArchivoPendiente(detalle.id);
          const actualizada = await firstValueFrom(
            this.servicio.programarReunion(detalle.id, evento),
          );
          if (actualizada) this.reunionActual.set(actualizada);
          this.avisoTipo.set('ok');
          this.aviso.set('Reunión creada y programada.');
          this.actualizado.emit();
          if (evento.notificar) void this.enviarAvisoProgramacion(evento);
        } catch (fallo) {
          const error = aErrorApi(fallo, 'No se pudo programar la reunión.');
          this.avisoTipo.set('info');
          this.aviso.set(`Programación guardada en el borrador local. ${error.message}`);
          if (evento.notificar) void this.enviarAvisoProgramacion(evento);
        } finally {
          this.programando.set(false);
        }
      })();
      return;
    }

    this.programando.set(true);
    this.errorGuardado.set(null);
    this.servicio.programarReunion(reunion.id, evento).subscribe({
      next: (actualizada) => {
        this.programando.set(false);
        if (actualizada) this.reunionActual.set(actualizada);
        this.avisoTipo.set('ok');
        this.aviso.set('Reunión programada.');
        this.actualizado.emit();
        if (evento.notificar) void this.enviarAvisoProgramacion(evento);
      },
      error: (fallo: unknown) => {
        this.programando.set(false);
        const error = aErrorApi(fallo, 'No se pudo programar la reunión.');
        this.avisoTipo.set('info');
        this.aviso.set(`Programación guardada en el borrador local. ${error.message}`);
        if (evento.notificar) void this.enviarAvisoProgramacion(evento);
      },
    });
  }

  private async enviarAvisoProgramacion(evento: ProgramacionReunion): Promise<void> {
    const destinatarios = this.destinatariosActivos();
    if (destinatarios.length === 0) {
      this.avisoTipo.set('info');
      this.aviso.set('No hay participantes vinculados a los que avisar.');
      return;
    }
    if (evento.canal === 'whatsapp') {
      this.destinatariosMensaje.set(destinatarios);
      this.mensajeAbierto.set(true);
      return;
    }
    const resumen = await this.enviarCorreos(destinatarios, evento.asunto, evento.mensaje);
    this.avisoTipo.set(resumen.errores > 0 ? 'info' : 'ok');
    this.aviso.set(resumen.texto);
  }

  /* ------------------------------ Inicio ----------------------------- */

  pedirInicio(): void {
    if (!this.reunionActual()?.id) return;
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
        const enlace = actualizada?.enlaceMeet ?? 'https://meet.google.com/new';
        this.enlaceMeet.set(enlace);
        this.avisoTipo.set('ok');
        this.aviso.set('La reunión se marcó como iniciada. Enlace de Google Meet listo.');
        this.actualizado.emit();
        this.recargarParticipantes();
        void this.enviarCorreoInicio(enlace);
      },
      error: (fallo: unknown) => {
        this.iniciando.set(false);
        this.errorGuardado.set(aErrorApi(fallo, 'No se pudo iniciar la reunión.').message);
      },
    });
  }

  abrirMeet(): void {
    const enlace = this.enlaceMeet();
    if (!enlace) return;
    window.open(enlace, '_blank', 'noopener');
  }

  private async enviarCorreoInicio(enlace: string): Promise<void> {
    const destinatarios = this.destinatariosActivos();
    if (destinatarios.length === 0) return;
    const asunto = 'Reunión iniciada · Google Meet';
    const cuerpo = [
      `La reunión «${this.reunionActual()?.titulo ?? this.titulo() ?? 'Reunión de diálogo'}» ha iniciado.`,
      `Puedes incorporarte con este enlace de Google Meet: ${enlace}`,
    ].join('\n\n');
    const resumen = await this.enviarCorreos(destinatarios, asunto, cuerpo);
    if (resumen.errores > 0 || resumen.sinCorreo > 0) {
      this.avisoTipo.set('info');
      this.aviso.set(`Reunión iniciada. ${resumen.texto}`);
    }
  }

  destinatariosActivos(): DestinatarioMensaje[] {
    return this.participantes()
      .filter((participante) => !participante.omitido && participante.actorId)
      .map((participante) => ({
        actorId: participante.actorId,
        nombre: participante.nombre,
        correo: participante.correo,
      }));
  }

  private async enviarCorreos(
    destinatarios: readonly DestinatarioMensaje[],
    asunto: string,
    cuerpo: string,
  ): Promise<{ texto: string; errores: number; sinCorreo: number }> {
    let enviados = 0;
    let sinCorreo = 0;
    let errores = 0;

    for (const destinatario of destinatarios.slice(0, 30)) {
      let correo = destinatario.correo ?? null;
      if (!correo && destinatario.actorId) {
        try {
          correo = await firstValueFrom(this.servicio.obtenerCorreoActor(destinatario.actorId));
        } catch {
          correo = null;
        }
      }
      if (!correo) {
        sinCorreo += 1;
        continue;
      }
      try {
        await firstValueFrom(this.servicio.enviarCorreoInstitucional(correo, asunto, cuerpo));
        enviados += 1;
      } catch {
        errores += 1;
      }
    }

    const partes = [`Correos enviados: ${enviados}`];
    if (sinCorreo > 0) partes.push(`${sinCorreo} sin correo disponible`);
    if (errores > 0) partes.push(`${errores} con error`);
    return { texto: `${partes.join(' · ')}.`, errores, sinCorreo };
  }

  /* ------------------------------ Mensaje ---------------------------- */

  cerrarMensaje(): void {
    this.mensajeAbierto.set(false);
  }

  alCambiarDestinatarios(lista: DestinatarioMensaje[]): void {
    this.destinatariosMensaje.set(lista);
  }

  /* ------------------------------ Caché ------------------------------ */

  private guardarBorrador(): void {
    if (this.esEdicion()) return;
    this.borradorServicio.guardar({
      localId: this.localId(),
      localNombre: this.localNombre(),
      region: this.regionVisible(),
      fechaInicio: this.fechaInicio(),
      casoCodigo: this.casoCodigo(),
      casoTitulo: this.casoTitulo(),
      titulo: this.titulo(),
      participantes: this.participantes(),
      archivo: this.archivoLista(),
      extraccion: this.extraccion(),
      programacion: this.programacion(),
    });
  }

  /* ----------------------------- Ventana ----------------------------- */

  alFondo(evento: MouseEvent): void {
    if (evento.target !== evento.currentTarget) return;
    if (this.mostrandoAltaActor() || this.mostrandoProgramar() || this.mensajeAbierto()) return;
    this.cerrar();
  }

  alEscape(): void {
    if (this.mostrandoAltaActor() || this.mostrandoProgramar() || this.mensajeAbierto()) return;
    if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
    this.cerrar();
  }

  cerrar(): void {
    salirModal(this.panel()?.nativeElement, () => this.cerrado.emit());
  }
}
