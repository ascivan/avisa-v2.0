import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { diaIso, hoyIso } from '../../core/fecha/zona-horaria';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { SectorService } from '../../core/sector/sector.service';
import {
  ayudaAmbitoSectorista,
  parametroRegiones,
} from '../../core/sector/sector-filtro';
import { REGIONES_UBIGEO } from '../../core/territorio/ubigeo';
import { formatearFecha } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  MensajePanelComponent,
  type DestinatarioMensaje,
} from '../../shared/ui/mensaje-panel.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';

/** Término mínimo para buscar a quién añadir a la reunión. */
const MIN_BUSQUEDA = 2;
/** Tope de candidatos que se listan al buscar participantes. */
const TAMANO_BUSQUEDA = 8;

type ReunionFila = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  /** `YYYY-MM-DD` en horario de Lima (lo emite el endpoint de resultados). */
  fecha: string;
  lugar: string | null;
  casoCodigo: string | null;
  casoNombre: string | null;
  asistentes: number;
};

/**
 * `programada` llega en el detalle de participantes y en el PATCH, no en el
 * listado. Mientras se carga es `null` para no ofrecer «Iniciar» a ciegas.
 */
type ReunionDetalleVista = ReunionFila & { programada: boolean | null };

type ParticipanteReunionFila = {
  actorId: string;
  nombre: string;
  cargo: string | null;
  organizacion: string | null;
  asistencia: boolean;
  /** Metadato (`telefono_cifrado is not null`): nunca el número. */
  tieneTelefono: boolean;
};

type Candidato = {
  actorId: string;
  nombre: string;
  cargo: string | null;
};

type EventoFila = {
  eventoCanonicoId: string;
  fecha: string | null;
  lugar: string | null;
  tema: string | null;
  totalAsistencias: number | null;
  actoresUnicos: number | null;
  totalFirmas: number | null;
  ospasDistintas: number | null;
};

type AsistenciaEvento = {
  eventoCanonicoId: string;
  fecha: string | null;
  lugar: string | null;
  tema: string | null;
  asistio: boolean;
};

function aEventoFila(bruto: unknown): EventoFila | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const r = bruto as Record<string, unknown>;
  const id = texto(r['eventoCanonicoId']);
  if (!id) return null;
  const numeroONull = (valor: unknown): number | null =>
    typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
  return {
    eventoCanonicoId: id,
    fecha: textoONull(r['fecha']),
    lugar: textoONull(r['lugar']),
    tema: textoONull(r['tema']),
    totalAsistencias: numeroONull(r['totalAsistencias']),
    actoresUnicos: numeroONull(r['actoresUnicos']),
    totalFirmas: numeroONull(r['totalFirmas']),
    ospasDistintas: numeroONull(r['ospasDistintas']),
  };
}

function aAsistenciaEvento(bruto: unknown): AsistenciaEvento | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const r = bruto as Record<string, unknown>;
  const id = texto(r['eventoCanonicoId']);
  if (!id) return null;
  return {
    eventoCanonicoId: id,
    fecha: textoONull(r['fecha']),
    lugar: textoONull(r['lugar']),
    tema: textoONull(r['tema']),
    asistio: r['asistio'] === true,
  };
}

type Aviso = { tipo: 'exito' | 'error'; texto: string };

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

function textoONull(valor: unknown): string | null {
  const limpio = texto(valor).trim();
  return limpio ? limpio : null;
}

function numero(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : 0;
}

/** Una fila del listado; se descarta la que no traiga identificador. */
function aReunionFila(bruto: unknown): ReunionFila | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const registro = bruto as Record<string, unknown>;
  const id = texto(registro['id']);
  if (!id) return null;
  return {
    id,
    codigo: textoONull(registro['codigo']),
    titulo: textoONull(registro['titulo']),
    fecha: texto(registro['fecha']),
    lugar: textoONull(registro['lugar']),
    casoCodigo: textoONull(registro['casoCodigo']),
    casoNombre: textoONull(registro['casoNombre']),
    asistentes: numero(registro['asistentes']),
  };
}

function aProgramada(valor: unknown): boolean | null {
  return typeof valor === 'boolean' ? valor : null;
}

function aReunionDetalle(bruto: unknown): ReunionDetalleVista | null {
  const base = aReunionFila(bruto);
  if (!base) return null;
  const registro = bruto as Record<string, unknown>;
  return { ...base, programada: aProgramada(registro['programada']) };
}

function mapearColeccion(bruto: unknown): Coleccion<ReunionFila> {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return {
    ...coleccion,
    elementos: coleccion.elementos
      .map(aReunionFila)
      .filter((fila): fila is ReunionFila => fila !== null),
  };
}

function aParticipante(bruto: unknown): ParticipanteReunionFila | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const registro = bruto as Record<string, unknown>;
  const actorId = texto(registro['actorId']);
  if (!actorId) return null;
  return {
    actorId,
    nombre: texto(registro['nombre']) || 'Sin nombre',
    cargo: textoONull(registro['cargo']),
    organizacion: textoONull(registro['organizacion']),
    asistencia: registro['asistencia'] === true,
    tieneTelefono: registro['tieneTelefono'] === true,
  };
}

function aParticipantesRespuesta(bruto: unknown): {
  items: ParticipanteReunionFila[];
  reunion: ReunionDetalleVista | null;
} {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
    return { items: [], reunion: null };
  }
  const registro = bruto as Record<string, unknown>;
  const itemsBrutos = Array.isArray(registro['items']) ? registro['items'] : [];
  return {
    items: itemsBrutos
      .map(aParticipante)
      .filter((item): item is ParticipanteReunionFila => item !== null),
    reunion: aReunionDetalle(registro['reunion']),
  };
}

function aCandidato(bruto: unknown): Candidato | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const registro = bruto as Record<string, unknown>;
  const actorId = texto(registro['id']);
  if (!actorId) return null;
  return {
    actorId,
    nombre: texto(registro['nombre']) || 'Sin nombre',
    cargo: textoONull(registro['cargo']),
  };
}

/** Lee el resumen de `POST /v1/resultados/asistentes`, sin confiar en su forma. */
function leerResumen(bruto: unknown): { vinculados: number; errores: number } | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const resumen = (bruto as Record<string, unknown>)['resumen'];
  if (!resumen || typeof resumen !== 'object' || Array.isArray(resumen)) return null;
  const registro = resumen as Record<string, unknown>;
  return { vinculados: numero(registro['vinculados']), errores: numero(registro['errores']) };
}

/**
 * Reuniones de diálogo como mesa de trabajo (CRM).
 *
 * Antes esta pantalla era un compositor de mensajes que declaraba «sin
 * reuniones registradas»: un vacío falso, porque `core.reuniones_dialogo` ya
 * tiene filas. Ahora es lo que el endpoint existente ofrece: un listado paginado
 * por fecha descendente con acciones sobre cada reunión.
 *
 * La base NO tiene una columna de estado de reunión. Lo más cercano es el par
 * `fecha` + `programada`: «iniciar la reunión ahora» mueve `fecha` al instante
 * actual y marca `programada = false` (ver `PATCH /api/v1/reuniones/{id}`).
 *
 * Las reuniones con fecha anterior a hoy se atenúan con `var(--muted)` sin tocar
 * la selección del texto: siguen siendo legibles y copiables.
 */
@Component({
  selector: 'app-reuniones',
  imports: [
    RouterLink,
    IconoComponent,
    PaginacionComponent,
    MensajePanelComponent,
    ThOrdenDirective,
  ],
  templateUrl: './reuniones.page.html',
  styleUrl: './reuniones.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReunionesPage {
  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);
  private readonly sector = inject(SectorService);

  readonly q = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(TAMANO_PAGINA);
  /** `null` = ámbito del sectorista; `''` = todas; nombre = región concreta. */
  readonly region = signal<string | null>(null);
  readonly regiones = REGIONES_UBIGEO.map((region) => region.nombre);

  readonly regionesEfectivas = computed(() => {
    const region = this.region();
    if (region === null) return this.sector.regiones();
    return region === '' ? [] : [region];
  });
  readonly ambitoSectorista = computed(() => this.sector.regiones());
  readonly usaAmbito = computed(
    () => this.region() === null && this.ambitoSectorista().length > 0,
  );
  readonly etiquetaAmbito = computed(() =>
    ayudaAmbitoSectorista(this.sector.nombreActivo(), this.sector.regiones()),
  );
  readonly valorRegion = computed(() => {
    const region = this.region();
    if (region === null) return this.sector.regiones().length > 0 ? '__ambito__' : '';
    return region;
  });
  /** Orden en el servidor: `sort=clave:dir,clave:dir` sobre todos los registros. */
  readonly ordenUrl = signal('');

  readonly orden = crearOrdenServidorUrl({
    leer: () => this.ordenUrl(),
    escribir: (sort) => {
      this.ordenUrl.set(sort);
      this.pagina.set(1);
    },
  });

  private readonly listado = consulta<Coleccion<ReunionFila>>({
    fuente: () => this.urlListado(),
    esquema: mapearColeccion,
  });

  readonly estado = this.listado.estado;
  readonly error = this.listado.error;
  readonly reuniones = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);

  /** Reunión abierta en el panel lateral. */
  readonly seleccionada = signal<ReunionFila | null>(null);
  readonly participantes = signal<ParticipanteReunionFila[]>([]);
  readonly reunionActual = signal<ReunionDetalleVista | null>(null);

  readonly cargandoParticipantes = signal(false);
  readonly errorParticipantes = signal<string | null>(null);

  readonly confirmandoInicio = signal(false);
  readonly iniciando = signal(false);
  readonly accionAviso = signal<Aviso | null>(null);
  readonly accionError = signal<string | null>(null);

  /** Buscador de candidatos para añadir a la reunión. */
  readonly busquedaActor = signal('');
  readonly resultadosActor = signal<Candidato[]>([]);
  readonly buscandoActor = signal(false);
  readonly errorBusquedaActor = signal<string | null>(null);
  readonly agregandoId = signal<string | null>(null);
  readonly mensajeParticipantes = signal<string | null>(null);

  /** Panel «Enviar mensaje» montado sobre el cajón de la reunión. */
  readonly mensajeAbierto = signal(false);
  readonly destinatariosMensaje = signal<DestinatarioMensaje[]>([]);

  /** Vista activa: reuniones de diálogo o eventos/asistencia. */
  readonly vista = signal<'reuniones' | 'eventos'>('reuniones');

  /** Buscador de actor para su historial de asistencia. */
  readonly busquedaAsistencia = signal('');
  readonly resultadosAsistencia = signal<Candidato[]>([]);
  readonly buscandoAsistencia = signal(false);
  readonly errorAsistencia = signal<string | null>(null);
  readonly actorAsistencia = signal<Candidato | null>(null);
  readonly asistenciaEventos = signal<AsistenciaEvento[]>([]);
  readonly cargandoAsistencia = signal(false);

  private readonly eventosRecurso = consulta<Coleccion<EventoFila>>({
    fuente: () =>
      urlConParametros(urlApi('/v1/eventos'), paramsDePagina({ pagina: 1, tamano: 100 })),
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos
          .map(aEventoFila)
          .filter((evento): evento is EventoFila => evento !== null),
      } satisfies Coleccion<EventoFila>;
    },
  });

  readonly eventos = computed(() => this.eventosRecurso.valor()?.elementos ?? []);
  readonly estadoEventos = this.eventosRecurso.estado;
  readonly errorEventos = this.eventosRecurso.error;

  private tokenBusqueda = 0;
  private tokenAsistencia = 0;
  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  private temporizadorAsistencia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorBusqueda);
      clearTimeout(this.temporizadorAsistencia);
    });
  }

  readonly contextoMensaje = computed(() => {
    const reunion = this.seleccionada();
    if (!reunion) return 'Reunión';
    const titulo = reunion.titulo ?? 'Reunión';
    return reunion.codigo ? `${reunion.codigo} · ${titulo}` : titulo;
  });

  /** `true` si la reunión es anterior a hoy en Lima (se pinta atenuada). */
  esPasada(fecha: string | null | undefined): boolean {
    const dia = diaIso(fecha);
    return !!dia && dia < hoyIso();
  }

  fechaTexto(valor: string | null | undefined): string {
    return formatearFecha(valor);
  }

  buscar(evento: Event): void {
    this.q.set((evento.target as HTMLInputElement).value);
    this.pagina.set(1);
  }

  cambiarPagina(pagina: number): void {
    this.pagina.set(pagina);
  }

  cambiarTamano(tamano: number): void {
    this.tamano.set(tamano);
    this.pagina.set(1);
  }

  recargar(): void {
    this.listado.recargar();
  }

  abrir(reunion: ReunionFila): void {
    this.seleccionada.set(reunion);
    // Mientras llega el detalle, `programada` es desconocida: no se ofrece iniciar.
    this.reunionActual.set({ ...reunion, programada: null });
    this.participantes.set([]);
    this.confirmandoInicio.set(false);
    this.iniciando.set(false);
    this.accionAviso.set(null);
    this.accionError.set(null);
    this.mensajeParticipantes.set(null);
    this.busquedaActor.set('');
    this.resultadosActor.set([]);
    this.errorBusquedaActor.set(null);
    void this.cargarParticipantes(reunion.id);
  }

  cerrarPanel(): void {
    this.seleccionada.set(null);
    this.mensajeAbierto.set(false);
    this.confirmandoInicio.set(false);
  }

  /** Clic en el velo: sólo cierra si nació fuera del cajón. */
  alFondo(evento: Event): void {
    if (evento.target !== evento.currentTarget) return;
    this.cerrarPanel();
  }

  /** Escape cierra el cajón salvo que el panel de mensaje esté encima. */
  alEscape(): void {
    if (this.mensajeAbierto()) return;
    this.cerrarPanel();
  }

  pedirInicio(): void {
    this.confirmandoInicio.set(true);
    this.accionAviso.set(null);
    this.accionError.set(null);
  }

  cancelarInicio(): void {
    this.confirmandoInicio.set(false);
  }

  /** «Iniciar la reunión ahora»: `fecha = now()`, `programada = false`. */
  async iniciar(): Promise<void> {
    const reunion = this.seleccionada();
    if (!reunion || this.iniciando()) return;

    this.iniciando.set(true);
    this.accionError.set(null);
    this.accionAviso.set(null);

    try {
      const bruto = await firstValueFrom(
        this.http.patch<unknown>(urlApi(`/v1/reuniones/${encodeURIComponent(reunion.id)}`), {}),
      );
      const actualizada = aReunionDetalle(bruto);
      if (actualizada) this.reunionActual.set(actualizada);
      this.confirmandoInicio.set(false);
      this.accionAviso.set({ tipo: 'exito', texto: 'La reunión se marcó como iniciada.' });
      this.listado.recargar();
      await this.cargarParticipantes(reunion.id);
    } catch (fallo) {
      this.accionError.set(aErrorApi(fallo, 'No se pudo iniciar la reunión.').message);
    } finally {
      this.iniciando.set(false);
    }
  }

  avisarATodos(): void {
    const participantes = this.participantes();
    if (participantes.length === 0) return;
    this.destinatariosMensaje.set(
      participantes.map((p) => ({ actorId: p.actorId, nombre: p.nombre })),
    );
    this.mensajeAbierto.set(true);
  }

  cerrarMensaje(): void {
    this.mensajeAbierto.set(false);
  }

  alCambiarDestinatarios(lista: DestinatarioMensaje[]): void {
    this.destinatariosMensaje.set(lista);
  }

  alBuscarActor(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaActor.set(valor);
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => void this.buscarActor(valor), 250);
  }

  async agregarParticipante(candidato: Candidato): Promise<void> {
    const reunion = this.seleccionada();
    if (!reunion || this.agregandoId()) return;

    this.agregandoId.set(candidato.actorId);
    this.accionError.set(null);
    this.mensajeParticipantes.set(null);

    try {
      const bruto = await firstValueFrom(
        this.http.post<unknown>(urlApi('/v1/resultados/asistentes'), {
          reunionId: reunion.id,
          asistentes: [
            { actorId: candidato.actorId, nombre: candidato.nombre, cargo: candidato.cargo },
          ],
        }),
      );
      const resumen = leerResumen(bruto);
      if (resumen && resumen.vinculados > 0) {
        this.mensajeParticipantes.set(`${candidato.nombre} se añadió a la reunión.`);
      } else if (resumen && resumen.errores > 0) {
        this.accionError.set('No se pudo añadir al participante a la reunión.');
      } else {
        this.mensajeParticipantes.set(`${candidato.nombre} ya figuraba en la lista.`);
      }
      this.busquedaActor.set('');
      this.resultadosActor.set([]);
      this.listado.recargar();
      await this.cargarParticipantes(reunion.id);
    } catch (fallo) {
      this.accionError.set(aErrorApi(fallo, 'No se pudo añadir al participante.').message);
    } finally {
      this.agregandoId.set(null);
    }
  }

  private urlListado(): string {
    return urlConParametros(urlApi('/v1/resultados/reuniones'), {
      q: this.q().trim(),
      regiones: parametroRegiones(this.regionesEfectivas()) ?? '',
      sort: this.ordenUrl(),
      ...paramsDePagina({ pagina: this.pagina(), tamano: this.tamano() }),
    });
  }

  cambiarRegion(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.region.set(valor === '__ambito__' ? null : valor);
    this.pagina.set(1);
    this.listado.recargar();
  }

  private async cargarParticipantes(reunionId: string): Promise<void> {
    this.cargandoParticipantes.set(true);
    this.errorParticipantes.set(null);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlApi(`/v1/reuniones/${encodeURIComponent(reunionId)}/participantes`),
        ),
      );
      const { items, reunion } = aParticipantesRespuesta(bruto);
      // Si la reunión ya no está abierta cuando responde, se descarta la lectura.
      if (this.seleccionada()?.id !== reunionId) return;
      this.participantes.set(items);
      if (reunion) this.reunionActual.set(reunion);
    } catch (fallo) {
      if (this.seleccionada()?.id !== reunionId) return;
      this.errorParticipantes.set(
        aErrorApi(fallo, 'No se pudieron cargar los participantes.').message,
      );
    } finally {
      if (this.seleccionada()?.id === reunionId) this.cargandoParticipantes.set(false);
    }
  }

  cambiarVista(vista: 'reuniones' | 'eventos'): void {
    this.vista.set(vista);
  }

  buscarAsistencia(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaAsistencia.set(valor);
    clearTimeout(this.temporizadorAsistencia);
    this.temporizadorAsistencia = setTimeout(() => void this.buscarActorAsistencia(valor), 250);
  }

  private async buscarActorAsistencia(textoBruto: string): Promise<void> {
    const termino = textoBruto.trim();
    this.tokenAsistencia += 1;
    const token = this.tokenAsistencia;
    this.errorAsistencia.set(null);

    if (termino.length < MIN_BUSQUEDA) {
      this.resultadosAsistencia.set([]);
      this.buscandoAsistencia.set(false);
      return;
    }

    this.buscandoAsistencia.set(true);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlConParametros(urlApi('/v1/actors'), {
            q: termino,
            ...paramsDePagina({ pagina: 1, tamano: TAMANO_BUSQUEDA }),
          }),
        ),
      );
      if (token !== this.tokenAsistencia) return;
      const coleccion = normalizarColeccion<unknown>(bruto);
      this.resultadosAsistencia.set(
        coleccion.elementos
          .map(aCandidato)
          .filter((candidato): candidato is Candidato => candidato !== null),
      );
    } catch (fallo) {
      if (token !== this.tokenAsistencia) return;
      this.errorAsistencia.set(aErrorApi(fallo, 'No se pudo buscar el actor.').message);
    } finally {
      if (token === this.tokenAsistencia) this.buscandoAsistencia.set(false);
    }
  }

  async verAsistencia(candidato: Candidato): Promise<void> {
    this.actorAsistencia.set(candidato);
    this.asistenciaEventos.set([]);
    this.errorAsistencia.set(null);
    this.cargandoAsistencia.set(true);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlConParametros(urlApi('/v1/eventos/asistencia'), { actor: candidato.actorId }),
        ),
      );
      const registro = (bruto ?? {}) as Record<string, unknown>;
      const lista = Array.isArray(registro['eventos']) ? registro['eventos'] : [];
      this.asistenciaEventos.set(
        lista
          .map(aAsistenciaEvento)
          .filter((evento): evento is AsistenciaEvento => evento !== null),
      );
    } catch (fallo) {
      this.errorAsistencia.set(
        aErrorApi(fallo, 'No se pudo cargar el historial de asistencia.').message,
      );
    } finally {
      this.cargandoAsistencia.set(false);
    }
  }

  private async buscarActor(textoBruto: string): Promise<void> {
    const termino = textoBruto.trim();
    this.tokenBusqueda += 1;
    const token = this.tokenBusqueda;
    this.errorBusquedaActor.set(null);

    if (termino.length < MIN_BUSQUEDA) {
      this.resultadosActor.set([]);
      this.buscandoActor.set(false);
      return;
    }

    this.buscandoActor.set(true);
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlConParametros(urlApi('/v1/actors'), {
            q: termino,
            ...paramsDePagina({ pagina: 1, tamano: TAMANO_BUSQUEDA }),
          }),
        ),
      );
      if (token !== this.tokenBusqueda) return;
      const coleccion = normalizarColeccion<unknown>(bruto);
      this.resultadosActor.set(
        coleccion.elementos
          .map(aCandidato)
          .filter((candidato): candidato is Candidato => candidato !== null),
      );
    } catch (fallo) {
      if (token !== this.tokenBusqueda) return;
      this.errorBusquedaActor.set(aErrorApi(fallo, 'No se pudo buscar participantes.').message);
    } finally {
      if (token === this.tokenBusqueda) this.buscandoActor.set(false);
    }
  }
}
