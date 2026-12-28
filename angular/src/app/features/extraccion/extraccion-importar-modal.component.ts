import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { formatearFechaHora } from '../../core/fecha/zona-horaria';
import { aErrorApi } from '../../core/http/errores';
import { AvisosService } from '../../shared/ui/avisos.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import { ExtraccionService } from './extraccion.service';
import {
  contarPalabras,
  filtrarMensajes,
  normalizarTermino,
  normalizarTexto,
  type ModoKeywords,
  type PalabraSugerida,
} from './extraccion.palabras';
import type {
  AmbitoExtraccion,
  CuerpoImportar,
  EtiquetaCorreo,
  GrupoWhatsapp,
  Keyword,
  MensajeCorreo,
  MensajeImportar,
  MensajeWhatsapp,
} from './extraccion.tipos';

type OpcionSeleccion = {
  readonly id: string;
  readonly nombre: string;
  readonly detalle: string;
  readonly meta: string;
};

type MensajeVista = {
  readonly id: string;
  readonly fecha: string;
  readonly autor: string;
  readonly asunto: string | null;
  readonly texto: string;
  readonly tieneMedia: boolean;
  readonly tieneAdjuntos: boolean;
  readonly cantidadAdjuntos: number;
  readonly original: MensajeWhatsapp | MensajeCorreo;
};

type EstadoMensajes = 'inactivo' | 'cargando' | 'error' | 'listo';

const LIMITE_TEXTO = 240;
const MAX_MENSAJES_LOTE = 200;

function abreviarId(id: string): string {
  if (id.length <= 28) return id;
  return `${id.slice(0, 12)}…${id.slice(-10)}`;
}

/**
 * Modal de importación de mensajes de WhatsApp o correo.
 *
 * Un solo componente parametrizado por `ambito` evita duplicar la selección de
 * origen, los filtros, las keywords, la lista de mensajes y el pie de
 * importación. Las diferencias (grupos vs. etiquetas, límites, asunto y
 * adjuntos) se resuelven con señales derivadas.
 */
@Component({
  selector: 'app-extraccion-importar-modal',
  imports: [IconoComponent],
  templateUrl: './extraccion-importar-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }

    .modal-scrim {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: var(--modal-velo, rgb(17 32 45 / 45%));
    }

    .modal {
      display: flex;
      flex-direction: column;
      width: min(980px, 100%);
      max-height: calc(100vh - 40px);
      border-radius: 14px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      box-shadow: 0 24px 60px rgb(16 28 40 / 28%);
      overflow: hidden;
    }

    .modal-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 18px 20px 14px;
      border-bottom: 1px solid var(--line, #e8edf1);
    }

    .modal-head h2 {
      margin: 0 0 6px;
      font-size: 16px;
      font-weight: 700;
    }

    .modal-head p {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .modal-body {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 16px 20px;
      overflow-y: auto;
    }

    .modal-foot {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      padding: 14px 20px;
      border-top: 1px solid var(--line, #e8edf1);
      background: var(--canvas, #f7f9fb);
    }

    .extraccion-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 10px;
      background: var(--paper, #fff);
    }

    .extraccion-bloque h3 {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      color: var(--ink-2, #33475b);
    }

    .extraccion-ayuda {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12px;
      line-height: 1.5;
    }

    .extraccion-aviso {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      padding: 12px;
      border: 1px solid #e6c98f;
      border-radius: 10px;
      background: #fff8e8;
      color: #6b4c12;
      font-size: 13px;
      line-height: 1.5;
    }

    .extraccion-aviso app-icono {
      color: #93621d;
    }

    .extraccion-aviso p {
      flex: 1 1 260px;
      margin: 0;
    }

    .extraccion-filtros {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      align-items: end;
    }

    .extraccion-filtros .form-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .extraccion-filtros .form-label {
      font-size: 11px;
    }

    .extraccion-buscar {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }

    .extraccion-opciones-busqueda {
      max-width: 360px;
    }

    .extraccion-opciones {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 190px;
      overflow-y: auto;
      padding: 2px;
    }

    .extraccion-opcion {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 8px;
      background: var(--paper, #fff);
      color: var(--ink, #17283a);
      text-align: left;
      cursor: pointer;
    }

    .extraccion-opcion:hover {
      border-color: #9db8d6;
      background: var(--canvas, #f7f9fb);
    }

    .extraccion-opcion[aria-pressed='true'] {
      border-color: var(--blue, #1f5597);
      background: #eef5fd;
    }

    .extraccion-opcion strong {
      font-size: 13px;
    }

    .extraccion-opcion small {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }

    .extraccion-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .extraccion-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 9px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 999px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-size: 12px;
      cursor: pointer;
    }

    .extraccion-chip[aria-pressed='true'],
    .extraccion-chip-activo {
      border-color: var(--blue, #1f5597);
      background: #eef5fd;
      color: var(--blue-dark, #173f73);
      font-weight: 600;
    }

    .extraccion-chip-quitar {
      padding: 0 2px;
      border: 0;
      background: none;
      color: inherit;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
    }

    .extraccion-modo {
      display: inline-flex;
      gap: 4px;
    }

    .extraccion-modo button {
      padding: 4px 10px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 999px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-size: 12px;
      cursor: pointer;
    }

    .extraccion-modo button[aria-pressed='true'] {
      border-color: var(--blue, #1f5597);
      background: var(--blue, #1f5597);
      color: #fff;
    }

    .extraccion-sugerencias {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 180px;
      overflow-y: auto;
    }

    .extraccion-sugerencia {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 6px;
      border-radius: 6px;
      background: var(--canvas, #f7f9fb);
      font-size: 12px;
    }

    .extraccion-sugerencia strong {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .extraccion-sugerencia small {
      color: var(--muted, #5d6d7c);
      white-space: nowrap;
    }

    .extraccion-sugerencia button {
      padding: 2px 7px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 6px;
      background: var(--paper, #fff);
      color: var(--ink-2, #33475b);
      font-size: 11.5px;
      cursor: pointer;
    }

    .extraccion-sugerencia button:disabled {
      opacity: 0.55;
      cursor: default;
    }

    .extraccion-lista-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
      font-size: 12.5px;
      color: var(--muted, #5d6d7c);
    }

    .extraccion-lista-cabecera label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--ink-2, #33475b);
      font-weight: 600;
      cursor: pointer;
    }

    .extraccion-contador {
      font-variant-numeric: tabular-nums;
    }

    .extraccion-mensajes {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 320px;
      overflow-y: auto;
      padding-right: 2px;
    }

    .extraccion-mensaje {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 8px;
      background: var(--paper, #fff);
    }

    .extraccion-mensaje input[type='checkbox'] {
      margin-top: 3px;
    }

    .extraccion-mensaje-cuerpo {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      flex: 1 1 auto;
    }

    .extraccion-mensaje-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
    }

    .extraccion-mensaje-meta strong {
      color: var(--ink-2, #33475b);
      font-size: 12.5px;
    }

    .extraccion-mensaje-texto {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 12.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .extraccion-mensaje-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .extraccion-badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--canvas, #eef2f6);
      color: var(--ink-2, #33475b);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    .extraccion-ver-mas {
      align-self: flex-start;
      padding: 0;
      border: 0;
      background: none;
      color: var(--blue, #1f5597);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .extraccion-estado {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
    }

    .extraccion-error-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    @media (max-width: 760px) {
      .modal-scrim {
        padding: 10px;
      }

      .modal {
        max-height: calc(100vh - 20px);
      }

      .extraccion-filtros {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class ExtraccionImportarModalComponent implements OnInit {
  readonly ambito = input.required<AmbitoExtraccion>();
  readonly configurado = input(true);
  readonly esAdmin = input(false);

  readonly cerrar = output<void>();
  readonly abrirConfig = output<void>();

  private readonly servicio = inject(ExtraccionService);
  private readonly avisos = inject(AvisosService);
  private readonly destruccion = inject(DestroyRef);
  private readonly dialogo = viewChild<ElementRef<HTMLElement>>('dialogo');

  readonly cargandoOpciones = signal(false);
  readonly errorOpciones = signal<string | null>(null);
  readonly grupos = signal<readonly GrupoWhatsapp[]>([]);
  readonly etiquetas = signal<readonly EtiquetaCorreo[]>([]);
  readonly busquedaOpcion = signal('');
  readonly opcionSeleccionadaId = signal<string | null>(null);

  readonly desde = signal('');
  readonly hasta = signal('');
  readonly q = signal('');
  readonly limiteSeleccionado = signal<number | null>(null);

  readonly keywordsGuardadas = signal<readonly Keyword[]>([]);
  readonly cargandoKeywords = signal(false);
  readonly errorKeywords = signal<string | null>(null);
  readonly terminosActivos = signal<ReadonlySet<string>>(new Set());
  readonly modo = signal<ModoKeywords>('cualquiera');
  readonly guardandoSugerencia = signal<string | null>(null);

  readonly mensajes = signal<readonly MensajeVista[]>([]);
  readonly estadoMensajes = signal<EstadoMensajes>('inactivo');
  readonly errorMensajes = signal<string | null>(null);
  readonly truncado = signal(false);
  readonly seleccionados = signal<ReadonlySet<string>>(new Set());
  readonly expandidos = signal<ReadonlySet<string>>(new Set());
  readonly importando = signal(false);
  readonly errorImportar = signal<string | null>(null);

  readonly esWhatsapp = computed(() => this.ambito() === 'whatsapp');

  readonly titulo = computed(() =>
    this.esWhatsapp() ? 'Importar datos de WhatsApp' : 'Importar correos',
  );

  readonly subtitulo = computed(() =>
    this.esWhatsapp()
      ? 'Elija un grupo, acote el rango y seleccione los mensajes que desea importar.'
      : 'Elija una etiqueta o carpeta, acote el rango y seleccione los correos que desea importar.',
  );

  readonly etiquetaOpcion = computed(() =>
    this.esWhatsapp() ? 'Grupo de WhatsApp' : 'Etiqueta o carpeta',
  );

  readonly placeholderBuscarOpcion = computed(() =>
    this.esWhatsapp() ? 'Buscar grupo por nombre o id' : 'Buscar etiqueta por nombre o id',
  );

  readonly textoCargandoOpciones = computed(() =>
    this.esWhatsapp() ? 'Cargando grupos de WhatsApp…' : 'Cargando etiquetas de correo…',
  );

  readonly textoVacioOpciones = computed(() =>
    this.esWhatsapp()
      ? 'No hay grupos disponibles en esta sesión de WAHA.'
      : 'No hay etiquetas disponibles en esta cuenta de Gmail.',
  );

  readonly textoNoConfigurado = computed(() =>
    this.esWhatsapp()
      ? 'El acceso a WhatsApp no está configurado. Configure WAHA para listar grupos e importar mensajes.'
      : 'El acceso a correo no está configurado. Configure Google/Gmail para listar etiquetas e importar mensajes.',
  );

  readonly textoInactivo = computed(() =>
    this.esWhatsapp()
      ? 'Elija un grupo y pulse «Buscar mensajes».'
      : 'Elija una etiqueta y pulse «Buscar mensajes».',
  );

  readonly opciones = computed<readonly OpcionSeleccion[]>(() => {
    if (this.esWhatsapp()) {
      return this.grupos().map((grupo) => ({
        id: grupo.id,
        nombre: grupo.nombre,
        detalle: abreviarId(grupo.id),
        meta:
          grupo.participantes !== null
            ? `${grupo.participantes} participantes`
            : 'Participantes sin dato',
      }));
    }

    const todas: OpcionSeleccion = {
      id: 'TODOS',
      nombre: 'Todas las etiquetas',
      detalle: 'Sin filtro de etiqueta',
      meta: '',
    };
    const etiquetas = this.etiquetas()
      .filter((etiqueta) => etiqueta.id !== 'SPAM' && etiqueta.id !== 'TRASH')
      .map((etiqueta) => ({
        id: etiqueta.id,
        nombre: etiqueta.nombre,
        detalle: etiqueta.tipo === 'system' ? 'Sistema' : 'Personalizada',
        meta:
          etiqueta.total !== null
            ? `${etiqueta.total} mensajes${
                etiqueta.noLeidos ? ` · ${etiqueta.noLeidos} sin leer` : ''
              }`
            : '',
      }));
    return [todas, ...etiquetas];
  });

  readonly opcionesFiltradas = computed<readonly OpcionSeleccion[]>(() => {
    const busqueda = normalizarTexto(this.busquedaOpcion());
    if (!busqueda) return this.opciones();
    return this.opciones().filter(
      (opcion) =>
        normalizarTexto(opcion.nombre).includes(busqueda) ||
        normalizarTexto(opcion.id).includes(busqueda),
    );
  });

  readonly opcionSeleccionada = computed<OpcionSeleccion | null>(
    () => this.opciones().find((opcion) => opcion.id === this.opcionSeleccionadaId()) ?? null,
  );

  readonly opcionesLimite = computed<readonly number[]>(() =>
    this.esWhatsapp() ? [100, 200, 500] : [25, 50, 100],
  );

  readonly limite = computed(
    () => this.limiteSeleccionado() ?? (this.esWhatsapp() ? 200 : 50),
  );

  readonly errorFechas = computed(() => {
    const desde = this.desde();
    const hasta = this.hasta();
    if (desde && hasta && desde > hasta) {
      return 'La fecha «desde» no puede ser posterior a «hasta».';
    }
    return null;
  });

  readonly puedeBuscar = computed(
    () =>
      this.configurado() &&
      this.opcionSeleccionada() !== null &&
      this.errorFechas() === null &&
      this.estadoMensajes() !== 'cargando',
  );

  readonly terminosActivosLista = computed(() => [...this.terminosActivos()]);

  readonly sugerencias = computed<readonly PalabraSugerida[]>(() => {
    const mensajes = this.mensajes();
    if (mensajes.length === 0) return [];

    const textos = mensajes.map((mensaje) =>
      mensaje.asunto ? `${mensaje.asunto} ${mensaje.texto}` : mensaje.texto,
    );
    const excluir = new Set<string>();
    for (const keyword of this.keywordsGuardadas()) excluir.add(keyword.terminoNormalizado);
    for (const termino of this.terminosActivos()) excluir.add(termino);

    return contarPalabras(textos, { excluir, minFrecuencia: 2, limite: 30 });
  });

  readonly mensajesFiltrados = computed(() =>
    filtrarMensajes(this.mensajes(), [...this.terminosActivos()], this.modo()),
  );

  readonly seleccionadosVisibles = computed<ReadonlySet<string>>(() => {
    const visibles = new Set(this.mensajesFiltrados().map((mensaje) => mensaje.id));
    return new Set([...this.seleccionados()].filter((id) => visibles.has(id)));
  });

  readonly cantidadSeleccionados = computed(() => this.seleccionadosVisibles().size);

  readonly excedeLote = computed(() => this.cantidadSeleccionados() > MAX_MENSAJES_LOTE);

  readonly todosVisiblesSeleccionados = computed(() => {
    const visibles = this.mensajesFiltrados();
    return visibles.length > 0 && visibles.every((mensaje) => this.seleccionados().has(mensaje.id));
  });

  readonly algunosVisiblesSeleccionados = computed(() => {
    const visibles = this.mensajesFiltrados();
    const marcados = visibles.filter((mensaje) => this.seleccionados().has(mensaje.id)).length;
    return marcados > 0 && marcados < visibles.length;
  });

  readonly etiquetaImportar = computed(() => {
    const cantidad = this.cantidadSeleccionados();
    return cantidad === 1 ? 'Importar 1 mensaje' : `Importar ${cantidad} mensajes`;
  });

  readonly textoTruncado = computed(
    () =>
      `Se muestran los últimos ${this.mensajes().length} mensajes; acote el rango para ver más.`,
  );

  constructor() {
    afterNextRender(() => this.dialogo()?.nativeElement.focus({ preventScroll: true }));

    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      if (!esDialogoSuperior(this.dialogo()?.nativeElement)) return;
      if (this.importando()) return;
      evento.preventDefault();
      this.cerrarConSalida();
    };
    document.addEventListener('keydown', alEscape);
    this.destruccion.onDestroy(() => document.removeEventListener('keydown', alEscape));
  }

  ngOnInit(): void {
    void this.cargarKeywords();
    if (this.configurado()) void this.cargarOpciones();
  }

  async cargarOpciones(): Promise<void> {
    this.cargandoOpciones.set(true);
    this.errorOpciones.set(null);
    try {
      if (this.esWhatsapp()) {
        const respuesta = await this.servicio.listarGruposWhatsapp();
        this.grupos.set(respuesta.grupos);
        const actual = this.opcionSeleccionadaId();
        if (actual && !this.opciones().some((opcion) => opcion.id === actual)) {
          this.opcionSeleccionadaId.set(null);
        }
      } else {
        const respuesta = await this.servicio.listarEtiquetasCorreo();
        this.etiquetas.set(respuesta.etiquetas);
        const actual = this.opcionSeleccionadaId();
        if (!actual || !this.opciones().some((opcion) => opcion.id === actual)) {
          const inbox = respuesta.etiquetas.find((etiqueta) => etiqueta.id === 'INBOX');
          this.seleccionarOpcion(inbox ? inbox.id : 'TODOS');
        }
      }
    } catch (error) {
      const api = aErrorApi(error);
      this.errorOpciones.set(api.message);
    } finally {
      this.cargandoOpciones.set(false);
    }
  }

  async cargarKeywords(): Promise<void> {
    this.cargandoKeywords.set(true);
    this.errorKeywords.set(null);
    try {
      const respuesta = await this.servicio.listarKeywords(this.ambito());
      this.keywordsGuardadas.set(respuesta.keywords);
    } catch (error) {
      const api = aErrorApi(error);
      this.errorKeywords.set(api.message);
      this.avisos.error('No se pudieron cargar las keywords', api.message, api.codigo);
    } finally {
      this.cargandoKeywords.set(false);
    }
  }

  seleccionarOpcion(id: string): void {
    if (this.opcionSeleccionadaId() === id) return;
    this.opcionSeleccionadaId.set(id);
    this.limpiarMensajes();
  }

  alElegirOpcion(id: string): void {
    this.seleccionarOpcion(id);
  }

  alCambiarBusquedaOpcion(evento: Event): void {
    this.busquedaOpcion.set((evento.target as HTMLInputElement).value);
  }

  alCambiarDesde(evento: Event): void {
    this.desde.set((evento.target as HTMLInputElement).value);
  }

  alCambiarHasta(evento: Event): void {
    this.hasta.set((evento.target as HTMLInputElement).value);
  }

  alCambiarQ(evento: Event): void {
    this.q.set((evento.target as HTMLInputElement).value.slice(0, 200));
  }

  alCambiarLimite(evento: Event): void {
    this.limiteSeleccionado.set(Number((evento.target as HTMLSelectElement).value));
  }

  async buscarMensajes(): Promise<void> {
    const opcion = this.opcionSeleccionada();
    if (!opcion) {
      this.errorMensajes.set(
        this.esWhatsapp() ? 'Seleccione un grupo.' : 'Seleccione una etiqueta.',
      );
      this.estadoMensajes.set('error');
      return;
    }
    if (this.errorFechas()) return;

    this.estadoMensajes.set('cargando');
    this.errorMensajes.set(null);
    this.errorImportar.set(null);
    this.seleccionados.set(new Set());
    this.expandidos.set(new Set());

    try {
      if (this.esWhatsapp()) {
        const respuesta = await this.servicio.listarMensajesWhatsapp({
          grupoId: opcion.id,
          desde: this.desde() || undefined,
          hasta: this.hasta() || undefined,
          q: this.q().trim() || undefined,
          limite: this.limite(),
        });
        this.mensajes.set(respuesta.mensajes.map((mensaje) => this.aVistaWhatsapp(mensaje)));
        this.truncado.set(respuesta.truncado);
      } else {
        const respuesta = await this.servicio.listarMensajesCorreo({
          etiquetaId: opcion.id,
          desde: this.desde() || undefined,
          hasta: this.hasta() || undefined,
          q: this.q().trim() || undefined,
          limite: this.limite(),
        });
        this.mensajes.set(respuesta.mensajes.map((mensaje) => this.aVistaCorreo(mensaje)));
        this.truncado.set(respuesta.truncado);
      }
      this.estadoMensajes.set('listo');
    } catch (error) {
      const api = aErrorApi(error);
      this.errorMensajes.set(api.message);
      this.estadoMensajes.set('error');
    }
  }

  alternarKeyword(keyword: Keyword): void {
    this.alternarTermino(keyword.terminoNormalizado);
  }

  alternarTermino(termino: string): void {
    const normalizado = normalizarTermino(termino);
    if (!normalizado) return;
    this.terminosActivos.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(normalizado)) siguiente.delete(normalizado);
      else siguiente.add(normalizado);
      return siguiente;
    });
  }

  activarTermino(termino: string): void {
    const normalizado = normalizarTermino(termino);
    if (!normalizado) return;
    this.terminosActivos.update((actual) => new Set([...actual, normalizado]));
  }

  estaActivo(termino: string): boolean {
    return this.terminosActivos().has(normalizarTermino(termino));
  }

  alCambiarModo(modo: ModoKeywords): void {
    this.modo.set(modo);
  }

  async guardarSugerencia(palabra: string): Promise<void> {
    if (this.guardandoSugerencia()) return;
    this.guardandoSugerencia.set(palabra);
    try {
      const { keyword } = await this.servicio.agregarKeyword(this.ambito(), palabra);
      this.keywordsGuardadas.update((lista) => [...lista, keyword]);
      this.activarTermino(keyword.terminoNormalizado);
    } catch (error) {
      const api = aErrorApi(error);
      if (api.codigo === 'KEYWORD_DUPLICADA') {
        this.activarTermino(palabra);
        this.avisos.info('La keyword ya estaba guardada', palabra);
      } else {
        this.avisos.error('No se pudo guardar la keyword', api.message, api.codigo);
      }
    } finally {
      this.guardandoSugerencia.set(null);
    }
  }

  alternarSeleccion(id: string): void {
    this.seleccionados.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  alternarTodosVisibles(): void {
    const visibles = this.mensajesFiltrados();
    const todos = this.todosVisiblesSeleccionados();
    this.seleccionados.update((actual) => {
      const siguiente = new Set(actual);
      for (const mensaje of visibles) {
        if (todos) siguiente.delete(mensaje.id);
        else siguiente.add(mensaje.id);
      }
      return siguiente;
    });
  }

  alternarExpandido(id: string): void {
    this.expandidos.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  esLargo(mensaje: MensajeVista): boolean {
    return mensaje.texto.length > LIMITE_TEXTO;
  }

  textoVisible(mensaje: MensajeVista): string {
    if (this.expandidos().has(mensaje.id) || mensaje.texto.length <= LIMITE_TEXTO) {
      return mensaje.texto;
    }
    return `${mensaje.texto.slice(0, LIMITE_TEXTO).trimEnd()}…`;
  }

  fechaHora(valor: string): string {
    return formatearFechaHora(valor);
  }

  async importar(): Promise<void> {
    const opcion = this.opcionSeleccionada();
    if (!opcion || this.importando() || this.cantidadSeleccionados() === 0) return;

    const ids = this.seleccionadosVisibles();
    const seleccionados = this.mensajesFiltrados().filter((mensaje) => ids.has(mensaje.id));
    if (seleccionados.length === 0) return;
    if (seleccionados.length > MAX_MENSAJES_LOTE) {
      this.errorImportar.set(
        `Puede importar como máximo ${MAX_MENSAJES_LOTE} mensajes por lote.`,
      );
      return;
    }

    const cuerpo: CuerpoImportar = {
      ambito: this.ambito(),
      grupoId: opcion.id,
      grupoNombre: opcion.nombre,
      mensajes: seleccionados.map((mensaje) => this.aMensajeImportar(mensaje)),
    };

    this.importando.set(true);
    this.errorImportar.set(null);
    try {
      const resultado = await this.servicio.importar(cuerpo);
      this.avisos.exito(
        'Importación completada',
        `${resultado.importados} importados · ${resultado.duplicados} duplicados de ${resultado.recibidos} recibidos.`,
      );
      this.seleccionados.set(new Set());
      this.importando.set(false);
      this.cerrarConSalida();
    } catch (error) {
      const api = aErrorApi(error);
      this.errorImportar.set(api.message);
      this.avisos.error('No se pudo importar', api.message, api.codigo);
      this.importando.set(false);
    }
  }

  irAConfig(): void {
    this.abrirConfig.emit();
  }

  cerrarConSalida(): void {
    if (this.importando()) return;
    salirModal(this.dialogo()?.nativeElement, () => this.cerrar.emit());
  }

  alFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrarConSalida();
  }

  private limpiarMensajes(): void {
    this.mensajes.set([]);
    this.seleccionados.set(new Set());
    this.expandidos.set(new Set());
    this.truncado.set(false);
    this.estadoMensajes.set('inactivo');
    this.errorMensajes.set(null);
    this.errorImportar.set(null);
  }

  private aVistaWhatsapp(mensaje: MensajeWhatsapp): MensajeVista {
    return {
      id: mensaje.id,
      fecha: mensaje.fecha,
      autor: mensaje.autor,
      asunto: null,
      texto: mensaje.texto,
      tieneMedia: mensaje.tieneMedia,
      tieneAdjuntos: false,
      cantidadAdjuntos: 0,
      original: mensaje,
    };
  }

  private aVistaCorreo(mensaje: MensajeCorreo): MensajeVista {
    return {
      id: mensaje.id,
      fecha: mensaje.fecha,
      autor: mensaje.autor,
      asunto: mensaje.asunto,
      texto: mensaje.texto,
      tieneMedia: false,
      tieneAdjuntos: mensaje.tieneAdjuntos,
      cantidadAdjuntos: mensaje.adjuntos.length,
      original: mensaje,
    };
  }

  private aMensajeImportar(mensaje: MensajeVista): MensajeImportar {
    if (this.esWhatsapp()) {
      const original = mensaje.original as MensajeWhatsapp;
      return {
        id: original.id,
        fecha: original.fecha,
        autor: original.autor,
        asunto: null,
        texto: original.texto,
        tieneAdjuntos: original.tieneMedia,
        adjuntos: [],
        payload: { tipo: original.tipo, autorId: original.autorId },
      };
    }

    const original = mensaje.original as MensajeCorreo;
    return {
      id: original.id,
      fecha: original.fecha,
      autor: original.autor,
      asunto: original.asunto,
      texto: original.texto,
      tieneAdjuntos: original.tieneAdjuntos,
      adjuntos: original.adjuntos.map((adjunto) => ({
        nombre: adjunto.nombre,
        mime: adjunto.mime,
        tamano: adjunto.tamano,
      })),
      payload: { destinatarios: original.destinatarios, etiquetas: original.etiquetas },
    };
  }
}
