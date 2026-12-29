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
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';
import { ReunionModalComponent } from './reunion-modal.component';

/** Término mínimo para buscar un actor en el historial de asistencia. */
const MIN_BUSQUEDA = 2;
/** Tope de candidatos que se listan al buscar actores. */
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

function mapearColeccion(bruto: unknown): Coleccion<ReunionFila> {
  const coleccion = normalizarColeccion<unknown>(bruto);
  return {
    ...coleccion,
    elementos: coleccion.elementos
      .map(aReunionFila)
      .filter((fila): fila is ReunionFila => fila !== null),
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

/**
 * Reuniones de diálogo como mesa de trabajo (CRM).
 *
 * El listado paginado se lee de `GET /v1/resultados/reuniones`. Al abrir una
 * reunión se monta `app-reunion-modal`, que concentra la ficha, la edición de
 * participantes, el botón «Tomar foto de la lista de asistencia» y el inicio de
 * la reunión. El mismo modal se abre sin preselección desde la vista de Eventos
 * y desde Espacios de diálogo (`/mesas`).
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
    ReunionModalComponent,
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

  /** Modal de reunión compartido: abierto con o sin reunión preseleccionada. */
  readonly modalReunionAbierto = signal(false);
  readonly reunionSeleccionada = signal<ReunionFila | null>(null);

  /** Vista activa: primero Eventos, luego Espacios de diálogo. */
  readonly vista = signal<'reuniones' | 'eventos'>('eventos');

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

  private tokenAsistencia = 0;
  private temporizadorAsistencia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizadorAsistencia);
    });
  }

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
    this.reunionSeleccionada.set(reunion);
    this.modalReunionAbierto.set(true);
  }

  /** Abre el modal sin reunión preseleccionada (vista de Eventos). */
  abrirModalReunion(): void {
    this.reunionSeleccionada.set(null);
    this.modalReunionAbierto.set(true);
  }

  /**
   * Clic en una fila de Eventos: abre el modal de reunión.
   *
   * `GET /v1/eventos` no expone una relación directa con `core.reuniones_dialogo`
   * ni un detalle por evento; por eso el modal abre en modo nueva reunión y el
   * evento queda como contexto visual, sin inventar un identificador de reunión.
   */
  abrirEvento(_evento: EventoFila): void {
    this.abrirModalReunion();
  }

  cerrarModalReunion(): void {
    this.modalReunionAbierto.set(false);
    this.reunionSeleccionada.set(null);
  }

  alActualizarReunion(): void {
    this.listado.recargar();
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
}
