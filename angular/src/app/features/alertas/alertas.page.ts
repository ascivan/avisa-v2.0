import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  parametrosConValor,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { SectorService } from '../../core/sector/sector.service';
import {
  ayudaAmbitoSectorista,
  leerRegiones,
  parametroRegiones,
} from '../../core/sector/sector-filtro';
import { aCaso, formatearFechaCorta } from '../../dominio/mapeo';
import type { Riesgo } from '../../dominio/modelos';
import {
  AnularPanelComponent,
  type ResultadoAnulacion,
} from '../../shared/ui/anular-panel.component';
import { BarraSeleccionComponent } from '../../shared/ui/barra-seleccion.component';

import { BotonAccionComponent } from '../../shared/ui/boton-accion.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { SeleccionTabla } from '../../shared/ui/seleccion-tabla';
import {
  TerritorioBuscadorComponent,
  type OpcionTerritorio,
} from '../../shared/ui/territorio-buscador.component';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';
import { AccionesFilaComponent, type AccionMenu } from './acciones-fila.component';
import { AlertaArchivoComponent } from './alerta-archivo.component';
import { aDuplicadosAlerta, type CandidatoDuplicadoAlerta } from './alerta-duplicados.mapeo';
import { AlertaModificacionComponent } from './alerta-modificacion.component';
import {
  AlertaPanelComponent,
  type CasoOpcion,
  type ModoPanelAlerta,
} from './alerta-panel.component';
import { AlertaWhatsappComponent } from './alerta-whatsapp.component';
import {
  AlertaTriajeComponent,
  type ModoTriaje,
  type ResultadoTriaje,
} from './alerta-triaje.component';
import {
  FILTROS_ESTADO_ALERTA,
  ORDENES_ALERTA,
  PASO_APROBACION_DEFINITIVA,
  PASO_ARCHIVO,
  PASO_ELABORACION,
  PASO_REMISION,
  PASO_REVISION,
  REGIONES_PERU,
  RIESGOS_ESCALAMIENTO,
  aAlerta,
  aCuotaWhatsapp,
  aDetalleAlerta,
  aristaPermitida,
  claseEstado,
  claveRiesgo,
  etapaDeFlujo,
  etiquetaEstado,
  geografiaAlerta,
  plantillaWhatsapp,
  puedeDifundirAlerta,
  tituloLimpio,
  type Alerta,
  type AltaAlerta,
  type DetalleAlerta,
  type PatchAlerta,
} from './alerta.mapeo';
import { copiarAlPortapapeles } from './portapapeles';
import {
  casoVinculadoDesde,
  leerCasoVinculado,
  recordarCasoVinculado,
  type CasoVinculado,
} from './caso-vinculado';

type FiltrosAlertas = {
  q: string;
  riesgo: string;
  estado: string;
  orden: string;
  pagina: number;
  tamano: number;
  /** Sólo llega por URL: filtra el listado y presiembra el alta. */
  caso: string;
  /** `true` sólo sin caso, `false` sólo con caso; vacío, todos. */
  sinCaso: string;
  /** `true` muestra las archivadas; vacío, la cola de trabajo. */
  archivados: string;
  /** `true` muestra la papelera de anuladas. */
  anulados: string;
  /** Nombre de región o `Nacional`. */
  region: string;
  /** Regiones efectivas del filtro (lista separada por comas). */
  regiones: string;
  /** `true` cuando el filtro territorial viene del ámbito de la cabecera. */
  usaAmbito: boolean;
  /** `core.distritos.id` del buscador territorial. */
  distrito: string;
};

const FILTROS_INICIALES: FiltrosAlertas = {
  q: '',
  riesgo: '',
  estado: '',
  orden: 'recent',
  pagina: 1,
  tamano: TAMANO_PAGINA,
  caso: '',
  sinCaso: '',
  archivados: '',
  anulados: '',
  region: '',
  regiones: '',
  usaAmbito: false,
  distrito: '',
};

/**
 * Claves que cualquier perfil puede editar sin exigir la clasificación del
 * contenido narrativo. Backend debe aceptarlas en `PATCH /v1/alerts/:id`.
 */
const CLAVES_METADATOS = new Set([
  'riesgo',
  'alcance',
  'region',
  'provincia',
  'casoCode',
  'distritoId',
  'plantillaWhatsapp',
  'prioridad',
]);

/** `total` del sobre paginado sin construir las filas (consultas de indicadores). */
function totalDe(bruto: unknown): number {
  return normalizarColeccion<unknown>(bruto).total;
}

/**
 * Alertas tempranas (RED-RADAR PRODUCE).
 *
 * Listado con paginación de servidor y filtros en la URL (`replaceUrl`). Al
 * pulsar una fila no se navega: se abre `AlertaPanelComponent` como panel
 * El eje de riesgo es el del caso vinculado: Bajo · Medio · Alto.
 */
@Component({
  selector: 'app-alertas',
  imports: [
    IconoComponent,
    BotonAccionComponent,
    PaginacionComponent,
    TerritorioBuscadorComponent,
    AccionesFilaComponent,
    AlertaPanelComponent,
    AlertaArchivoComponent,
    AlertaModificacionComponent,
    AlertaWhatsappComponent,
    AlertaTriajeComponent,
    AnularPanelComponent,
    BarraSeleccionComponent,
    TablaComponent,
    CeldaTablaDirectiva,
    RouterLink,
  ],
  templateUrl: './alertas.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .view-body {
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }

    .view-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 18px;
    }

    .view-head h1 {
      margin: 0;
    }

    /*
     * Indicadores en la cabecera: cuatro tarjetas compactas en una fila, entre
     * el título y las acciones. La barra global reserva 91 px de alto, que aquí
     * empujaban el listado una banda entera; el número manda (18 px) y el
     * rótulo queda al lado para no repetir esa banda.
     */
    .view-head .executive-kpis {
      flex: 1 1 420px;
      min-width: 0;
      margin-bottom: 0;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
    }

    .view-head .stat-card {
      min-height: 0;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
    }

    .view-head .stat-icon {
      width: 24px;
      height: 24px;
      border-radius: 6px;
    }

    .view-head .stat-copy {
      gap: 0;
    }

    .view-head .stat-copy > span {
      font-size: 11.5px;
      line-height: 1.2;
    }

    .view-head .stat-copy > strong {
      font-size: 18px;
    }

    /* En pantallas estrechas los cuatro indicadores se envuelven en 2 × 2. */
    @media (max-width: 980px) {
      .view-head .executive-kpis {
        flex-basis: 100%;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    .alerta-titulo {
      display: block;
      min-width: 288px;
      max-width: 480px;
      white-space: normal;
    }

    /* El listado lo nombra el título, no el código: el código conserva su ancho. */
    :host ::ng-deep app-tabla .tabla tbody td.celda-principal {
      min-width: 0;
      white-space: nowrap;
    }

    .alerta-titulo strong {
      display: block;
      color: var(--ink);
      font-size: 13.5px;
      font-weight: 700;
      line-height: 1.35;
    }

    .alerta-priorizada {
      display: inline-block;
      margin-left: 6px;
      padding: 1px 6px;
      border-radius: 999px;
      background: #fde8e8;
      color: #ad4d46;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      vertical-align: middle;
    }

    .alerta-meta {
      display: block;
      margin-top: 4px;
      font-size: 11px;
    }

    .alerta-geografia {
      display: inline;
      color: var(--muted);
      font-size: 11px;
      font-weight: 400;
    }

    /* Separador «·» del título: 8 px fijos para que no toque los extremos. */
    .sep {
      display: inline-block;
      width: 8px;
      color: var(--muted);
      text-align: center;
    }

    .alerta-riesgo {
      display: inline;
      padding: 0;
      border-radius: 0;
      font-weight: 400;
      font-size: 11px;
    }

    .alerta-riesgo.risk-bajo {
      color: #1f5597;
      background: none;
    }

    .alerta-riesgo.risk-medio {
      color: #93621d;
      background: none;
    }

    .alerta-riesgo.risk-alto {
      color: #ad4d46;
      background: none;
    }

    /* El riesgo es texto sobre la fila: en oscuro usa los tonos del tema. */
    :host-context(html[data-theme='dark']) .alerta-riesgo.risk-bajo {
      color: var(--blue);
    }

    :host-context(html[data-theme='dark']) .alerta-riesgo.risk-medio {
      color: var(--amber);
    }

    :host-context(html[data-theme='dark']) .alerta-riesgo.risk-alto {
      color: var(--red);
    }

    /*
     * Caso vinculado: el código enlaza al expediente y un botón lo copia; debajo
     * va el título recortado a dos líneas. El atributo title conserva el texto
     * completo cuando el recorte lo esconde.
     */
    .alerta-caso {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .alerta-caso-linea {
      display: flex;
      align-items: center;
      gap: 2px;
      min-width: 0;
    }

    .alerta-caso-enlace {
      display: block;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      color: var(--ink-2);
      font-size: 12px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .alerta-caso-enlace:hover {
      color: var(--blue-dark);
      text-decoration: underline;
    }

    .alerta-caso-titulo {
      display: -webkit-box;
      overflow: hidden;
      color: var(--muted);
      font-size: 11px;
      line-height: 1.3;
      white-space: normal;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }

    .sin-caso {
      color: var(--muted);
      font-size: 12.5px;
      font-style: italic;
    }

    .alerta-archivada {
      display: block;
      margin-top: 4px;
      width: fit-content;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--canvas);
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .alerta-revisor {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .alerta-revisor strong {
      color: var(--ink-2);
      font-size: 12.5px;
      font-weight: 600;
    }

    .table-link {
      cursor: pointer;
      font-family: inherit;
      text-align: left;
    }

    /*
     * Filtros avanzados: un desplegable anclado al botón que lo abre. No es un
     * modal: se cierra con el clic de fuera o con Escape (lo escucha la
     * página), no con un fondo oscurecido.
     */
    .filtro-avanzado {
      position: relative;
      margin-left: auto;
    }

    .filtro-avanzado .avanzado-enlace {
      white-space: nowrap;
    }

    .panel-avanzado {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px 10px;
      width: max-content;
      max-width: min(560px, calc(100vw - 32px));
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      box-shadow: 0 12px 32px rgb(26 43 62 / 14%);
    }

    .alerta-actualizando {
      margin: 0;
      color: #8d99a6;
      font-size: 12px;
    }

    .aviso-ok {
      color: var(--green);
      font-size: 13.5px;
    }

    @media (max-width: 720px) {
      .view-body {
        padding: 18px 16px 40px;
      }
    }
  `,
})
export class AlertasPage {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly registroSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('registrar'))),
    { initialValue: null },
  );

  /** Código de alerta que pide abrir la URL (`?abrir=CODIGO`). */
  private readonly abrirSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('abrir'))),
    { initialValue: null },
  );
  private readonly http = inject(HttpClient);
  private readonly destruccion = inject(DestroyRef);
  private readonly capacidades = inject(CapacidadesService);
  private readonly sector = inject(SectorService);

  readonly filtrosEstado = FILTROS_ESTADO_ALERTA;
  readonly ordenes = ORDENES_ALERTA;
  readonly riesgos = RIESGOS_ESCALAMIENTO;
  readonly regiones = REGIONES_PERU;

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((params) => ({
        q: params.get('q') ?? '',
        riesgo: params.get('riesgo') ?? '',
        estado: params.get('estado') ?? '',
        orden: params.get('orden') ?? 'recent',
        pagina: Math.max(1, Number(params.get('pagina') ?? '1') || 1),
        tamano: Math.max(1, Number(params.get('tamano') ?? String(TAMANO_PAGINA)) || TAMANO_PAGINA),
        caso: params.get('caso') ?? '',
        sinCaso: params.get('sinCaso') ?? '',
        archivados: params.get('archivados') ?? '',
        anulados: params.get('anulados') ?? '',
        region: params.get('region') ?? '',
        regiones: params.get('regiones') ?? '',
        usaAmbito: false,
        distrito: params.get('distrito') ?? '',
      })),
    ),
    { initialValue: FILTROS_INICIALES },
  );

  /** Filtros efectivos: la URL manda; si no, el ámbito de la cabecera. */
  readonly filtros = computed<FiltrosAlertas>(() => {
    const raw = this.parametros();
    const seleccion = leerRegiones(raw.regiones);
    const delSectorista = this.sector.regiones();
    const explicito = Boolean(raw.region) || seleccion.presente;
    const regionesEfectivas = explicito
      ? seleccion.presente
        ? seleccion.regiones
        : []
      : delSectorista;
    const regiones = seleccion.presente
      ? seleccion.todas
        ? ''
        : seleccion.regiones.join(',')
      : !explicito
        ? (parametroRegiones(regionesEfectivas) ?? '')
        : '';
    return {
      ...raw,
      regiones,
      usaAmbito: !explicito && regionesEfectivas.length > 0,
    };
  });

  /** Regiones del sectorista activo, para el selector de la barra. */
  readonly ambitoSectorista = computed(() => this.sector.regiones());
  readonly etiquetaAmbito = computed(() =>
    ayudaAmbitoSectorista(this.sector.nombreActivo(), this.ambitoSectorista()),
  );
  readonly valorRegion = computed(() => {
    const filtros = this.filtros();
    if (filtros.usaAmbito) return '__ambito__';
    if (filtros.region) return filtros.region;
    if (filtros.regiones) return '__multi__';
    return '';
  });

  /** Filtros vigentes con los nombres que acepta `GET /api/v1/alerts`. */
  readonly filtrosExportacion = computed(() => {
    const filtros = this.filtros();
    return parametrosConValor({
      q: filtros.q,
      riesgo: filtros.riesgo,
      estado: filtros.estado,
      sort: filtros.orden,
      caso: filtros.caso,
      sinCaso: filtros.sinCaso,
      region: filtros.region,
      regiones: filtros.regiones,
      distritoId: filtros.distrito,
      // La exportación reenvía los filtros al listado; `archivados` y `anulados`
      // importan para que exportar desde el Archivo no devuelva las alertas de trabajo.
      archivados: filtros.archivados,
      anulados: filtros.anulados,
    });
  });

  private readonly listado = consulta<Coleccion<Alerta>>({
    fuente: () => {
      const filtros = this.filtros();
      return urlConParametros(urlApi('/v1/alerts'), {
        ...paramsDePagina({ pagina: filtros.pagina, tamano: filtros.tamano }),
        q: filtros.q,
        riesgo: filtros.riesgo,
        estado: filtros.estado,
        sort: filtros.orden,
        caso: filtros.caso,
        sinCaso: filtros.sinCaso,
        archivados: filtros.archivados,
        anulados: filtros.anulados,
        region: filtros.region,
        regiones: filtros.regiones,
        distritoId: filtros.distrito,
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return { ...coleccion, elementos: coleccion.elementos.map(aAlerta) };
    },
  });

  readonly alertas = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly estadoListado = this.listado.estado;
  readonly errorListado = this.listado.error;

  /** Indicadores: totales del servidor con el mismo recorte de filtros. */
  private contar(extra: Record<string, string>) {
    return consulta<number>({
      fuente: () => {
        const filtros = this.filtros();
        return urlConParametros(urlApi('/v1/alerts'), {
          ...paramsDePagina({ pagina: 1, tamano: 1 }),
          q: filtros.q,
          riesgo: filtros.riesgo,
          estado: filtros.estado,
          sort: filtros.orden,
          caso: filtros.caso,
          sinCaso: filtros.sinCaso,
          archivados: filtros.archivados,
          anulados: filtros.anulados,
          region: filtros.region,
          regiones: filtros.regiones,
          distritoId: filtros.distrito,
          ...extra,
        });
      },
      esquema: totalDe,
    });
  }

  private readonly atendidasRec = this.contar({ estado: 'Atendida' });
  // «Pendientes» usa el mismo filtro binario que el `<select>`: todo lo que no
  // ha llegado a `paso_actual >= 3` (Atendida), incluido «En modificación».
  private readonly pendientesRec = this.contar({ estado: 'Pendiente' });

  // Segmento «Con caso» / «Sin caso»: respeta el resto de filtros y el archivo
  // vigente; el propio segmento se ignora para que los conteos sean comparables.
  private readonly conCasoRec = this.contar({ sinCaso: 'false' });
  private readonly sinCasoRec = this.contar({ sinCaso: 'true' });

  readonly atendidas = computed(() => this.atendidasRec.valor() ?? null);
  readonly pendientes = computed(() => this.pendientesRec.valor() ?? null);
  readonly conCaso = computed(() => this.conCasoRec.valor() ?? null);
  readonly sinCaso = computed(() => this.sinCasoRec.valor() ?? null);

  /** Total del segmento «Todos»: con caso + sin caso bajo los filtros vigentes. */
  readonly totalActivas = computed(() => {
    const conCaso = this.conCaso();
    const sinCaso = this.sinCaso();
    return conCaso === null || sinCaso === null ? null : conCaso + sinCaso;
  });

  /** Alerta abierta en el panel; `null` cierra el panel. */
  readonly alertaAbierta = signal<Alerta | null>(null);

  /** `true` mientras el panel muestra el formulario de alta. */
  readonly altaAbierta = signal(false);

  /** Modo con el que el panel abre la alerta. */
  readonly modoPanel = signal<ModoPanelAlerta>('ver');

  /** Identificador de la fila abierta; se usa para resaltarla en la tabla. */
  readonly seleccionadaId = signal<string | null>(null);

  /** El panel se abre para editar una alerta o para registrar una nueva. */
  readonly panelAbierto = computed(() => this.altaAbierta() || this.alertaPanel() !== null);

  private readonly detalle = consulta<DetalleAlerta>({
    fuente: () => {
      const id = this.seleccionadaId();
      return id ? urlApi(`/v1/alerts/${encodeURIComponent(id)}`) : null;
    },
    esquema: aDetalleAlerta,
  });

  private readonly detalleVigente = computed(() => {
    const abierta = this.alertaAbierta();
    const detalle = this.detalle.valor();
    if (!abierta || !detalle) return null;
    return detalle.alerta.id === abierta.id ? detalle : null;
  });

  readonly alertaPanel = computed(() => this.detalleVigente()?.alerta ?? this.alertaAbierta());
  readonly cargandoDetalle = computed(
    () => this.detalle.estado() === 'cargando' && this.detalleVigente() === null,
  );
  readonly errorDetalle = this.detalle.error;

  /** Casos para el selector «Caso vinculado»; se piden al abrir el panel. */
  private readonly catalogoCasos = consulta<readonly CasoOpcion[]>({
    fuente: () =>
      this.panelAbierto()
        ? urlConParametros(urlApi('/v1/cases'), { ...paramsDePagina({ pagina: 1, tamano: 200 }) })
        : null,
    esquema: (bruto) =>
      normalizarColeccion<unknown>(bruto)
        .elementos.map(aCaso)
        .map((caso) => ({
          codigo: caso.codigo,
          titulo: caso.titulo,
          subsector: caso.subsector,
          region: caso.region,
        }))
        .filter((caso) => caso.codigo.length > 0),
  });

  readonly casos = computed(() => this.catalogoCasos.valor() ?? []);

  /** Código de caso con el que se presiembra el alta, si la URL trae `caso`. */
  readonly casoInicial = computed(() => this.filtros().caso);

  /** Editar contenido exige la clasificación; editar metadatos no. */
  readonly puedeModificarAbierta = computed(() => {
    const alerta = this.alertaPanel();
    return alerta ? this.capacidades.puedeModificar(alerta.clasificacion) : false;
  });

  readonly puedePanel = computed(() =>
    this.altaAbierta() ? this.capacidades.puedeEditar() : this.puedeModificarAbierta(),
  );

  readonly guardando = signal(false);
  readonly errorGuardado = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  /** Confirmación del alta en el listado (el panel se cierra al guardar). */
  readonly avisoAlta = signal<string | null>(null);

  /** Feedback de las acciones por fila. */
  readonly avisoFila = signal<{ id: string; texto: string; tipo: 'ok' | 'error' } | null>(null);
  readonly enviandoFila = signal<string | null>(null);

  /** Aprobación disparada desde una fila que espera confirmación explícita. */
  readonly aprobacionFila = signal<{ alerta: Alerta; paso: number } | null>(null);

  /** Envío a revisión disparado desde una fila que espera confirmación explícita. */
  readonly revisionFila = signal<{ alerta: Alerta; paso: number } | null>(null);

  /** Devolución a elaboración disparada desde una fila que espera confirmación. */
  readonly devolucionFila = signal<{ alerta: Alerta; paso: number } | null>(null);

  /** Paso al que puede volver una fila tras un cambio de flujo exitoso. */
  readonly deshacerFila = signal<{ id: string; pasoPrevio: number; codigo: string } | null>(null);

  readonly puedeDeshacerFila = computed(() => {
    const pendiente = this.deshacerFila();
    if (!pendiente) return false;
    const alerta = this.alertas().find((fila) => fila.id === pendiente.id);
    return alerta ? this.capacidades.puedeModificar(alerta.clasificacion) : false;
  });

  /** «Solicitar modificación»: alerta abierta en su ventana dedicada. */
  readonly alertaModificacion = signal<Alerta | null>(null);
  readonly enviandoModificacion = signal(false);
  readonly errorModificacion = signal<string | null>(null);

  /** Alerta abierta en la ventana de WhatsApp. */
  readonly alertaWhatsapp = signal<Alerta | null>(null);

  /**
   * Caso vinculado de la alerta que se envía por WhatsApp. Es el mismo
   * `GET /cases/{codigo}` que usa la ficha; se pide sólo al abrir la ventana y
   * se recuerda en una caché acotada para no repetirlo al reabrir la alerta.
   */
  private readonly casoWhatsappRecurso = consulta<CasoVinculado>({
    fuente: () => {
      const codigo = this.alertaWhatsapp()?.casoCodigo?.trim();
      if (!codigo || leerCasoVinculado(codigo)) return null;
      return urlApi(`/v1/cases/${encodeURIComponent(codigo)}`);
    },
    esquema: casoVinculadoDesde,
  });

  /** Caso vinculado para anexar al mensaje; `null` mientras carga o si falla. */
  readonly casoWhatsapp = computed(() => {
    const codigo = this.alertaWhatsapp()?.casoCodigo?.trim();
    if (!codigo) return null;
    const cargado = this.casoWhatsappRecurso.valor();
    if (cargado?.codigo === codigo) return cargado;
    return leerCasoVinculado(codigo);
  });

  /** Alerta que se está anulando en el panel compartido. */
  readonly alertaAnulacion = signal<Alerta | null>(null);
  readonly enviandoAnulacion = signal(false);
  readonly errorAnulacion = signal<string | null>(null);
  readonly avisoAnulacion = signal<string | null>(null);

  /** Alerta que se está archivando o devolviendo a las colas de trabajo. */
  readonly alertaArchivo = signal<Alerta | null>(null);
  readonly enviandoArchivo = signal(false);
  readonly errorArchivo = signal<string | null>(null);
  readonly avisoArchivo = signal<string | null>(null);

  /** Alerta que se está triando (descartar o marcar duplicada). */
  readonly alertaTriaje = signal<{ alerta: Alerta; modo: ModoTriaje } | null>(null);
  readonly enviandoTriaje = signal(false);
  readonly errorTriaje = signal<string | null>(null);
  /** Posibles originales al marcar duplicada; sólo aplica a ese modo. */
  readonly candidatosTriaje = signal<readonly CandidatoDuplicadoAlerta[]>([]);
  readonly verificandoTriaje = signal(false);
  readonly errorCandidatosTriaje = signal<string | null>(null);
  private turnoTriaje = 0;

  /** Fallo al abrir una alerta pedida por `?abrir=`; vacío si no hubo. */
  readonly errorAbrir = signal<string | null>(null);
  /** Código ya abierto por URL, para no reabrir el panel al limpiar el parámetro. */
  private codigoAbierto: string | null = null;

  /** Último fallo del botón de exportación; vacío si no hubo. */
  readonly exportarError = signal<string | null>(null);

  /**
   * Dirección de la vista de alertas: `direccion_oaipcs`, alta dirección y
   * administrador (el cuadro `DIRECCION` de `CapacidadesService`). La sección
   * del menú de fila se llama igual; el resto del flujo ve «Flujo».
   */
  readonly esDirectora = this.capacidades.esDirectora;

  /** Distrito elegido en el filtro territorial de esta sesión. */
  readonly distritoElegido = signal<{ id: number; nombre: string; ruta: string } | null>(null);

  /** Distrito ya elegido, para restaurar la etiqueta del buscador. */
  readonly distritoInicial = computed(() => {
    const id = Number(this.filtros().distrito);
    if (!Number.isInteger(id) || id <= 0) return null;
    const elegido = this.distritoElegido();
    if (elegido?.id === id) return elegido;
    const fila = this.alertas().find((alerta) => alerta.distritoId === id && alerta.distrito);
    if (!fila || !fila.distrito) return null;
    return { id, nombre: fila.distrito, ruta: fila.distritoRuta ?? fila.distrito };
  });

  /** Valor del selector «Archivo (Activas)»: activas, archivadas o anuladas. */
  readonly archivoSeleccionado = computed(() => {
    const filtros = this.filtros();
    if (filtros.anulados === 'true') return 'anuladas';
    if (filtros.archivados === 'true') return 'archivadas';
    return 'activas';
  });

  /** La papelera sólo se ofrece a quien puede anular y restaurar alertas. */
  readonly puedeVerAnulados = computed(() => this.capacidades.puedeAnularAlertas());

  /** Selección de la tabla (página visible) para exportar o anular en lote. */
  readonly seleccion = new SeleccionTabla();

  /** Ids marcados, en una referencia estable para `app-tabla`. */
  readonly idsSeleccionados = computed(() => this.seleccion.lista());

  /** Orden en el servidor: `orden=columna:asc|desc` sobre todos los registros. */
  readonly orden = crearOrdenServidorUrl({
    leer: () => this.filtros().orden,
    escribir: (sort) => void this.actualizar({ orden: sort, pagina: 1 }),
    legado: {
      recent: { clave: 'fecha', direccion: 'desc' },
      riesgo: { clave: 'riesgo', direccion: 'desc' },
      prioridad: { clave: 'prioridad', direccion: 'asc' },
    },
  });

  /** Columnas del listado, con el código estrecho y el título como eje. */
  readonly columnas: readonly ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código', ancho: '54px', ordenable: true },
    { clave: 'titulo', titulo: 'Título', ordenable: true },
    { clave: 'caso', titulo: 'Caso vinculado', ancho: '112px', ordenable: true },
    {
      clave: 'fecha',
      titulo: 'Fecha reporte',
      ancho: '120px',
      alineacion: 'centro',
      ordenable: true,
      acceso: (fila) => (fila as Alerta).fechaReporte,
      formato: (valor) => this.fechaReporte(valor as string | null),
    },
    { clave: 'estado', titulo: 'Estado', ancho: '130px', ordenable: true },
    { clave: 'revisor', titulo: 'Último revisor', ancho: '150px', ordenable: true },
    { clave: 'acciones', titulo: 'Acciones', ancho: '72px', alineacion: 'centro' },
  ];

  readonly filasVisibles = computed(() => this.alertas());

  /** Refleja en `SeleccionTabla` lo que marca la tabla (barra de selección). */
  alCambiarSeleccion(ids: readonly string[]): void {
    const marcadas = new Set(ids);
    for (const id of this.seleccion.lista()) {
      if (!marcadas.has(id)) this.seleccion.alternar(id);
    }
    for (const id of ids) {
      if (!this.seleccion.esta(id)) this.seleccion.alternar(id);
    }
  }

  alClicFila(evento: ClicFila): void {
    this.abrir(evento.fila as Alerta);
  }

  private temporizador?: ReturnType<typeof setTimeout>;
  private temporizadorCopia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destruccion.onDestroy(() => {
      clearTimeout(this.temporizador);
      clearTimeout(this.temporizadorCopia);
      document.removeEventListener('click', this.cerrarAvanzadaFuera);
      document.removeEventListener('keydown', this.cerrarAvanzadaConEscape);
    });

    // Desplegable de filtros: el clic fuera cierra; el de dentro, no.
    document.addEventListener('click', this.cerrarAvanzadaFuera);
    document.addEventListener('keydown', this.cerrarAvanzadaConEscape);

    effect(() => {
      if (this.registroSolicitado() !== 'alerta') return;
      this.abrirAlta();
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { registrar: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    // Apertura directa por URL (`?abrir=CODIGO`). Funciona aunque la alerta no
    // esté en la página visible: se pide el detalle por código y se abre por el
    // mismo camino que un clic en la fila. Al limpiar el parámetro se olvida el
    // código procesado para que un nuevo enlace pueda reabrirla.
    effect(() => {
      const codigo = this.abrirSolicitado();
      if (!codigo) {
        this.codigoAbierto = null;
        return;
      }
      const limpio = codigo.trim();
      if (!limpio || limpio === this.codigoAbierto) return;
      this.codigoAbierto = limpio;
      this.abrirPorCodigo(limpio);
    });

    // El caso del mensaje se recuerda para no volver a pedirlo al reabrir.
    effect(() => {
      const caso = this.casoWhatsappRecurso.valor();
      if (caso) recordarCasoVinculado(caso);
    });
  }

  private readonly cerrarAvanzadaFuera = (evento: MouseEvent): void => {
    if (!this.avanzadaAbierta()) return;
    const destino = evento.target as Node | null;
    const contenedor = this.filtrosAvanzados()?.nativeElement;
    if (destino && contenedor?.contains(destino)) return;
    this.avanzadaAbierta.set(false);
  };

  private readonly cerrarAvanzadaConEscape = (evento: KeyboardEvent): void => {
    if (evento.key === 'Escape') this.avanzadaAbierta.set(false);
  };

  /* ---------------------------------------------------------------------- *
   * Presentación
   * ---------------------------------------------------------------------- */

  fechaReporte(valor: string | null): string {
    return formatearFechaCorta(valor);
  }

  tituloAlerta(alerta: Alerta): string {
    return `🔔 ${tituloLimpio(alerta.titulo) || 'Sin título'}`;
  }

  geografia(alerta: Alerta): string {
    return geografiaAlerta(alerta);
  }

  etiquetaEstadoAlerta(alerta: Alerta): string {
    return etiquetaEstado(alerta.estado);
  }

  claseEstadoAlerta(alerta: Alerta): string {
    return `status-badge ${claseEstado(alerta.estado)}`;
  }

  claseRiesgo(alerta: Alerta): string {
    return `alerta-riesgo risk-${claveRiesgo(alerta.riesgo)}`;
  }

  etiquetaRiesgo(riesgo: Riesgo): string {
    return riesgo === 'Alto' ? 'Alto' : riesgo === 'Medio' ? 'Moderado' : 'Bajo';
  }

  /** Código del caso copiado hace un instante; la marca caduca sola. */
  readonly copiadoCaso = signal<string | null>(null);

  /** Copia el código del caso sin abrir la ficha de la fila. */
  async copiarCaso(codigo: string | null | undefined, evento?: Event): Promise<void> {
    evento?.stopPropagation();
    if (!codigo) return;

    const ok = await copiarAlPortapapeles(codigo);
    if (!ok) return;

    clearTimeout(this.temporizadorCopia);
    this.copiadoCaso.set(codigo);
    this.temporizadorCopia = setTimeout(() => {
      if (this.copiadoCaso() === codigo) this.copiadoCaso.set(null);
    }, 1600);
  }

  private pesoRiesgo(riesgo: Riesgo): number {
    switch (riesgo) {
      case 'Alto':
        return 0;
      case 'Medio':
        return 1;
      default:
        return 2;
    }
  }

  /* ---------------------------------------------------------------------- *
   * Acciones de fila
   * ---------------------------------------------------------------------- */

  /**
   * Menú de acciones de la fila, en secciones:
   *
   * · «Dirección OAIPCS», sólo para la Dirección: aprobar, solicitar
   *   modificación y archivar sin caso (el «Anular» lo añade
   *   `app-acciones-fila` al final del menú).
   * · «Flujo», sólo para quien no es Dirección: enviar a revisión (validación
   *   previa, paso 2).
   * · «Otras acciones»: modificar y mensajería instantánea.
   *
   * Las dos acciones de flujo se filtran con `aristaPermitida`, espejo del guardia
   * `validarTransicionPaso` de la API. Sin ese filtro se ofrecía «Aprobar» desde
   * elaboración (arista 1→3 inexistente) y el PATCH contestaba 409: la vista
   * prometía una acción que el backend rechaza.
   */
  accionesFila(alerta: Alerta): readonly AccionMenu[] {
    const acciones: AccionMenu[] = [];
    const roles = this.capacidades.codigosRoles();
    const puedeAprobar = aristaPermitida(roles, alerta.pasoActual, PASO_APROBACION_DEFINITIVA);
    const puedeDevolver = aristaPermitida(roles, alerta.pasoActual, PASO_REVISION);

    if (this.puedeRestaurar(alerta)) {
      acciones.push({ id: 'restaurar', etiqueta: 'Restaurar', seccion: 'Otras acciones' });
    }

    if (this.esDirectora()) {
      if (puedeAprobar) {
        acciones.push({ id: 'aprobar', etiqueta: 'Aprobar alerta', seccion: 'Dirección OAIPCS' });
      }
      if (puedeDevolver) {
        acciones.push({
          id: 'solicitar-modificacion',
          etiqueta: 'Solicitar modificación',
          seccion: 'Dirección OAIPCS',
        });
      }
      if (aristaPermitida(roles, alerta.pasoActual, PASO_ELABORACION)) {
        // Arista 3→1: la Dirección devuelve el candidato a elaboración cuando lo
        // que falta es la alerta misma, no la corrección de forma.
        acciones.push({
          id: 'devolver-elaboracion',
          etiqueta: 'Devolver a elaboración',
          seccion: 'Dirección OAIPCS',
        });
      }
      if (this.puedeArchivar(alerta)) {
        acciones.push({
          id: 'archivar',
          etiqueta: alerta.archivadoEn ? 'Quitar del archivo' : 'Archivar sin caso',
          seccion: 'Dirección OAIPCS',
        });
      }
    } else {
      if (puedeDevolver) {
        acciones.push({
          id: 'enviar-revision',
          etiqueta: 'Enviar a revisión',
          seccion: 'Flujo',
        });
      }
      if (aristaPermitida(roles, alerta.pasoActual, PASO_REMISION)) {
        // Arista 3→4: sin esta acción el circuito no podía salir de la aprobación
        // definitiva desde la interfaz, porque el servicio de agente no es
        // «Dirección» y «Enviar a revisión» no es su movimiento.
        acciones.push({
          id: 'remitir',
          etiqueta: 'Ordenar remisión',
          seccion: 'Flujo',
        });
      }
      if (aristaPermitida(roles, alerta.pasoActual, PASO_ELABORACION)) {
        // Arista 2→1: el sectorista devuelve a elaboración un candidato que no
        // sustenta la alerta (la Dirección usa la misma acción desde el paso 3).
        acciones.push({
          id: 'devolver-elaboracion',
          etiqueta: 'Devolver a elaboración',
          seccion: 'Flujo',
        });
      }
      if (aristaPermitida(roles, alerta.pasoActual, PASO_ARCHIVO)) {
        // Arista 4→5: cierre del expediente. Faltaba en la UI y el circuito no
        // tenía forma de archivar desde la remisión; el sectorista es su dueño.
        acciones.push({
          id: 'archivar-flujo',
          etiqueta: 'Archivar alerta',
          seccion: 'Flujo',
        });
      }
    }

    acciones.push(
      { id: 'modificar', etiqueta: 'Modificar', seccion: 'Otras acciones' },
      { id: 'whatsapp', etiqueta: 'Enviar por mensajería instantánea', seccion: 'Otras acciones' },
    );

    // El triaje es escritura: sólo se ofrece a quien ya puede modificar la
    // alerta. El endpoint exige además motivo, que el diálogo recoge.
    if (this.capacidades.puedeModificar(alerta.clasificacion)) {
      acciones.push(
        { id: 'descartar', etiqueta: 'Descartar alerta', seccion: 'Otras acciones' },
        { id: 'marcar-duplicada', etiqueta: 'Marcar como duplicada', seccion: 'Otras acciones' },
      );
    }

    return acciones;
  }

  accionFila(alerta: Alerta, id: AccionMenu['id']): void {
    if (!alerta.id) return;

    switch (id) {
      case 'aprobar':
        this.pedirAprobacionFila(alerta);
        break;
      case 'solicitar-modificacion':
        this.abrirModificacion(alerta);
        break;
      case 'enviar-revision':
        this.pedirRevisionFila(alerta);
        break;
      case 'remitir':
        this.enviarAccionFila(alerta, PASO_REMISION, alerta.pasoActual);
        break;
      case 'devolver-elaboracion':
        this.pedirDevolucionFila(alerta);
        break;
      case 'modificar':
        this.abrir(alerta, 'editar');
        break;
      case 'whatsapp':
        this.abrirWhatsapp(alerta);
        break;
      case 'archivar':
        this.abrirArchivo(alerta);
        break;
      case 'archivar-flujo':
        this.enviarAccionFila(alerta, PASO_ARCHIVO, alerta.pasoActual);
        break;
      case 'descartar':
        this.abrirTriaje(alerta, 'descartar');
        break;
      case 'marcar-duplicada':
        this.abrirTriaje(alerta, 'duplicada');
        break;
      case 'restaurar':
        this.restaurarFila(alerta);
        break;
    }
  }

  abrir(alerta: Alerta, modo: ModoPanelAlerta = 'ver'): void {
    if (!alerta.id) return;
    this.altaAbierta.set(false);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.aprobacionFila.set(null);
    this.revisionFila.set(null);
    this.devolucionFila.set(null);
    this.deshacerFila.set(null);
    this.modoPanel.set(modo);
    this.alertaAbierta.set(alerta);
    this.seleccionadaId.set(alerta.id);
  }

  /** Abre el alta (panel con `alerta === null`). */
  abrirAlta(): void {
    if (!this.capacidades.puedeEditar()) return;
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.aprobacionFila.set(null);
    this.revisionFila.set(null);
    this.devolucionFila.set(null);
    this.deshacerFila.set(null);
    this.avisoAlta.set(null);
    this.modoPanel.set('ver');
    this.alertaAbierta.set(null);
    this.seleccionadaId.set(null);
    this.altaAbierta.set(true);
  }

  /** Restaurar una alerta anulada exige el privilegio de anulación y su clasificación. */
  puedeRestaurar(alerta: Alerta): boolean {
    return (
      Boolean(alerta.anuladoEn) &&
      this.capacidades.puedeAnularAlertas() &&
      this.capacidades.puedeModificar(alerta.clasificacion)
    );
  }

  /** Las alertas se anulan con el privilegio de anulación y sobre su clasificación. */
  puedeAnular(alerta: Alerta): boolean {
    if (alerta.anuladoEn) return false;
    // La acción queda reservada a la Dirección (o al administrador), aunque la
    // base se la permitiera a otro perfil. `puedeAnularAlertas` incluye a
    // `direccion_oaipcs`, a quien la matriz de roles le niega `puede_eliminar`.
    if (!this.esDirectora() && !this.capacidades.esAdmin()) return false;
    return (
      this.capacidades.puedeAnularAlertas() && this.capacidades.puedeModificar(alerta.clasificacion)
    );
  }

  /**
   * Archivar sólo aplica a alertas sin caso vinculado y vigentes (no anuladas).
   * Desarchivar siempre se permite: devuelve la fila a las colas aunque mientras
   * tanto haya ganado un caso. Archivar no es anular: no exige el privilegio de
   * borrado, sino el de escritura, y sólo lo ofrece la Dirección.
   */
  puedeArchivar(alerta: Alerta): boolean {
    if (!this.esDirectora() && !this.capacidades.esAdmin()) return false;
    if (!this.capacidades.puedeModificar(alerta.clasificacion)) return false;
    if (alerta.archivadoEn) return !alerta.anuladoEn;
    return !alerta.casoId && !alerta.anuladoEn;
  }

  /* ---------------------------------------------------------------------- *
   * Aprobación / envío a revisión
   * ---------------------------------------------------------------------- */

  private pedirAprobacionFila(alerta: Alerta): void {
    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite aprobar esta alerta.',
        tipo: 'error',
      });
      return;
    }
    this.deshacerFila.set(null);
    this.avisoFila.set(null);
    this.revisionFila.set(null);
    this.devolucionFila.set(null);
    this.aprobacionFila.set({ alerta, paso: PASO_APROBACION_DEFINITIVA });
  }

  confirmarAprobacionFila(): void {
    const pendiente = this.aprobacionFila();
    if (!pendiente || this.enviandoFila()) return;

    const { alerta, paso } = pendiente;
    this.aprobacionFila.set(null);
    if (!alerta.id) return;

    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite aprobar esta alerta.',
        tipo: 'error',
      });
      return;
    }

    this.deshacerFila.set(null);
    this.enviarAccionFila(alerta, paso, alerta.pasoActual);
  }

  cancelarAprobacionFila(): void {
    this.aprobacionFila.set(null);
  }

  private pedirRevisionFila(alerta: Alerta): void {
    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite enviar esta alerta a revisión.',
        tipo: 'error',
      });
      return;
    }
    this.deshacerFila.set(null);
    this.avisoFila.set(null);
    this.aprobacionFila.set(null);
    this.devolucionFila.set(null);
    this.revisionFila.set({ alerta, paso: PASO_REVISION });
  }

  confirmarRevisionFila(): void {
    const pendiente = this.revisionFila();
    if (!pendiente || this.enviandoFila()) return;

    const { alerta } = pendiente;
    this.revisionFila.set(null);
    if (!alerta.id) return;

    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite enviar esta alerta a revisión.',
        tipo: 'error',
      });
      return;
    }

    this.deshacerFila.set(null);
    this.enviarAccionFila(alerta, PASO_REVISION, alerta.pasoActual);
  }

  cancelarRevisionFila(): void {
    this.revisionFila.set(null);
  }

  private pedirDevolucionFila(alerta: Alerta): void {
    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite devolver esta alerta a elaboración.',
        tipo: 'error',
      });
      return;
    }
    this.deshacerFila.set(null);
    this.avisoFila.set(null);
    this.aprobacionFila.set(null);
    this.revisionFila.set(null);
    this.devolucionFila.set({ alerta, paso: PASO_ELABORACION });
  }

  confirmarDevolucionFila(): void {
    const pendiente = this.devolucionFila();
    if (!pendiente || this.enviandoFila()) return;

    const { alerta, paso } = pendiente;
    this.devolucionFila.set(null);
    if (!alerta.id) return;

    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite devolver esta alerta a elaboración.',
        tipo: 'error',
      });
      return;
    }

    this.deshacerFila.set(null);
    this.enviarAccionFila(alerta, paso, alerta.pasoActual);
  }

  cancelarDevolucionFila(): void {
    this.devolucionFila.set(null);
  }

  deshacerAccionFila(): void {
    const pendiente = this.deshacerFila();
    if (!pendiente || this.enviandoFila() || !this.puedeDeshacerFila()) return;

    const alerta = this.alertas().find((fila) => fila.id === pendiente.id);
    if (!alerta) {
      this.deshacerFila.set(null);
      return;
    }

    this.deshacerFila.set(null);
    this.aprobacionFila.set(null);
    this.enviandoFila.set(alerta.id);
    this.avisoFila.set(null);

    this.patchAlerta(alerta.id, { pasoActual: pendiente.pasoPrevio }).subscribe({
      next: () => {
        this.enviandoFila.set(null);
        const etapa = etapaDeFlujo(pendiente.pasoPrevio);
        const destino = etapa
          ? `paso ${pendiente.pasoPrevio} · ${etapa.nombre}`
          : `paso ${pendiente.pasoPrevio}`;
        this.avisoFila.set({
          id: alerta.id,
          texto: `${pendiente.codigo}: restaurado a ${destino}.`,
          tipo: 'ok',
        });
        this.listado.recargar();
        if (this.seleccionadaId() === alerta.id) this.detalle.recargar();
      },
      error: (fallo: unknown) => {
        this.enviandoFila.set(null);
        this.avisoFila.set({ id: alerta.id, texto: this.mensajeDeError(fallo), tipo: 'error' });
      },
    });
  }

  /**
   * PATCH común de las acciones de flujo de la fila.
   *
   * La API valida la transición (`validarTransicionPaso`): un paso que no
   * corresponde al rol responde 409 con `TRANSICION_NO_PERMITIDA`. El menú ya
   * filtra con `aristaPermitida`, así que este error debería ser excepcional —lo
   * provoca, por ejemplo, que el paso de la fila esté desactualizado respecto de
   * la base—; se muestra en el aviso de la fila igual que cualquier otro fallo.
   */
  private enviarAccionFila(alerta: Alerta, paso: number, pasoPrevio: number): void {
    if (!alerta.id) return;
    this.enviandoFila.set(alerta.id);
    this.avisoFila.set(null);

    this.patchAlerta(alerta.id, { pasoActual: paso }).subscribe({
      next: () => {
        this.enviandoFila.set(null);
        const etapa = etapaDeFlujo(paso);
        const codigo = alerta.codigo || alerta.titulo || 'La alerta';
        const destino = etapa ? `paso ${paso} · ${etapa.nombre}` : `paso ${paso}`;
        this.avisoFila.set({
          id: alerta.id,
          texto: `${codigo}: ${destino}. Puede deshacer este cambio de paso.`,
          tipo: 'ok',
        });
        this.deshacerFila.set({ id: alerta.id, pasoPrevio, codigo });
        this.listado.recargar();
        if (this.seleccionadaId() === alerta.id) this.detalle.recargar();
      },
      error: (fallo: unknown) => {
        this.enviandoFila.set(null);
        this.avisoFila.set({ id: alerta.id, texto: this.mensajeDeError(fallo), tipo: 'error' });
      },
    });
  }

  /* ---------------------------------------------------------------------- *
   * Ventanas dedicadas
   * ---------------------------------------------------------------------- */

  abrirModificacion(alerta: Alerta): void {
    if (!alerta.id || !this.esDirectora()) return;
    this.errorModificacion.set(null);
    this.alertaModificacion.set(alerta);
  }

  cerrarModificacion(): void {
    if (this.enviandoModificacion()) return;
    this.alertaModificacion.set(null);
    this.errorModificacion.set(null);
  }

  enviarModificacion(motivo: string): void {
    const alerta = this.alertaModificacion();
    if (!alerta || !motivo.trim() || this.enviandoModificacion()) return;

    this.enviandoModificacion.set(true);
    this.errorModificacion.set(null);

    this.patchAlerta(alerta.id, { pasoActual: PASO_REVISION, motivo: motivo.trim() }).subscribe({
      next: () => {
        this.enviandoModificacion.set(false);
        this.alertaModificacion.set(null);
        this.avisoFila.set({
          id: alerta.id,
          texto: `${alerta.codigo || 'La alerta'}: se solicitó la modificación.`,
          tipo: 'ok',
        });
        this.listado.recargar();
        if (this.seleccionadaId() === alerta.id) this.detalle.recargar();
      },
      error: (fallo: unknown) => {
        this.enviandoModificacion.set(false);
        this.errorModificacion.set(this.mensajeDeError(fallo));
      },
    });
  }

  abrirWhatsapp(alerta: Alerta): void {
    if (!alerta.id) return;
    if (!puedeDifundirAlerta(alerta)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'La alerta no puede difundirse sin la aprobación de la Dirección.',
        tipo: 'error',
      });
      return;
    }
    this.http.get<unknown>(urlApi('/v1/alerts/whatsapp/cuota')).subscribe({
      next: (bruto) => {
        const cuota = aCuotaWhatsapp(bruto);
        if (!cuota.habilitado) {
          this.avisoFila.set({
            id: alerta.id,
            texto: cuota.motivo ?? 'Se alcanzó el tope mensual de mensajes configurado.',
            tipo: 'error',
          });
          return;
        }
        this.alertaWhatsapp.set(alerta);
      },
      error: (fallo: unknown) => {
        this.avisoFila.set({ id: alerta.id, texto: this.mensajeDeError(fallo), tipo: 'error' });
      },
    });
  }

  cerrarWhatsapp(): void {
    this.alertaWhatsapp.set(null);
  }

  /** Registra el uso de mensajería en la API y actualiza la cuota. */
  registrarUsoWhatsapp(alerta: Alerta): void {
    if (!alerta.id) return;
    this.http
      .post<unknown>(urlApi(`/v1/alerts/${encodeURIComponent(alerta.id)}/whatsapp`), {})
      .subscribe({
        next: () => {},
        error: (fallo: unknown) => {
          this.avisoFila.set({ id: alerta.id, texto: this.mensajeDeError(fallo), tipo: 'error' });
        },
      });
  }

  /**
   * Texto inicial de la ventana de WhatsApp: la plantilla guardada o la
   * generada. Si ya llegó el caso vinculado, la plantilla anexa su sección.
   */
  mensajeWhatsapp(alerta: Alerta): string {
    return alerta.plantillaWhatsapp ?? plantillaWhatsapp(alerta, this.casoWhatsapp());
  }

  /* ---------------------------------------------------------------------- *
   * Archivo (sin caso, sin anular)
   * ---------------------------------------------------------------------- */

  abrirArchivo(alerta: Alerta): void {
    if (!alerta.id || !this.puedeArchivar(alerta)) return;
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    this.errorArchivo.set(null);
    this.avisoArchivo.set(null);
    this.alertaArchivo.set(alerta);
  }

  cerrarArchivo(): void {
    if (this.enviandoArchivo()) return;
    this.alertaArchivo.set(null);
    this.errorArchivo.set(null);
  }

  confirmarArchivo(motivo: string | null): void {
    const alerta = this.alertaArchivo();
    if (!alerta || !alerta.id) return;

    const archivar = !alerta.archivadoEn;
    if (archivar && !(motivo ?? '').trim()) return;

    this.enviandoArchivo.set(true);
    this.errorArchivo.set(null);

    const ruta = urlApi(`/v1/alerts/${encodeURIComponent(alerta.id)}/archivar`);
    const peticion = archivar
      ? this.http.post<unknown>(ruta, { motivo: (motivo ?? '').trim() })
      : this.http.delete<unknown>(ruta);

    peticion.subscribe({
      next: () => {
        this.enviandoArchivo.set(false);
        this.alertaArchivo.set(null);
        if (this.alertaAbierta()?.id === alerta.id) this.cerrarPanel();
        this.avisoArchivo.set(
          archivar
            ? `Alerta ${alerta.codigo || 'seleccionada'} archivada. No se anuló: puede consultarse en las archivadas.`
            : `Alerta ${alerta.codigo || 'seleccionada'} devuelta a las colas de trabajo.`,
        );
        this.recargarIndicadores();
        this.listado.recargar();
      },
      error: (fallo: unknown) => {
        this.enviandoArchivo.set(false);
        this.errorArchivo.set(this.mensajeDeError(fallo));
      },
    });
  }

  private recargarIndicadores(): void {
    this.atendidasRec.recargar();
    this.pendientesRec.recargar();
    this.conCasoRec.recargar();
    this.sinCasoRec.recargar();
  }

  /* ---------------------------------------------------------------------- *
   * Triaje (descartar / marcar duplicada)
   * ---------------------------------------------------------------------- */

  abrirTriaje(alerta: Alerta, modo: ModoTriaje): void {
    if (!alerta.id) return;
    if (!this.capacidades.puedeModificar(alerta.clasificacion)) {
      this.avisoFila.set({
        id: alerta.id,
        texto: 'Su rol no permite triar esta alerta.',
        tipo: 'error',
      });
      return;
    }

    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    this.errorTriaje.set(null);
    this.candidatosTriaje.set([]);
    this.errorCandidatosTriaje.set(null);
    this.verificandoTriaje.set(false);
    this.alertaTriaje.set({ alerta, modo });

    // En modo duplicada se ofrecen candidatos antes de escribir el código.
    if (modo === 'duplicada') this.buscarCandidatosTriaje(alerta);
  }

  cerrarTriaje(): void {
    if (this.enviandoTriaje()) return;
    this.turnoTriaje += 1; // Invalida respuestas de una búsqueda en vuelo.
    this.alertaTriaje.set(null);
    this.errorTriaje.set(null);
    this.candidatosTriaje.set([]);
    this.errorCandidatosTriaje.set(null);
    this.verificandoTriaje.set(false);
  }

  /**
   * Pide `GET /v1/alerts/duplicados` con el código actual como `alerta` para que
   * el servidor excluya la propia fila. El endpoint exige además un título: se
   * reenvía el de la alerta; sin título la API responde 422 y el modal lo muestra
   * como aviso, sin bloquear la escritura manual del código.
   */
  buscarCandidatosTriaje(alerta: Alerta): void {
    const turno = ++this.turnoTriaje;
    this.verificandoTriaje.set(true);
    this.errorCandidatosTriaje.set(null);
    this.candidatosTriaje.set([]);

    const clave = (alerta.codigo || alerta.id).trim();
    const url = urlConParametros(urlApi('/v1/alerts/duplicados'), {
      titulo: alerta.titulo ?? '',
      alerta: clave,
    });

    this.http.get<unknown>(url).subscribe({
      next: (bruto) => {
        if (turno !== this.turnoTriaje) return;
        this.verificandoTriaje.set(false);
        this.candidatosTriaje.set(aDuplicadosAlerta(bruto).candidatos);
      },
      error: (fallo: unknown) => {
        if (turno !== this.turnoTriaje) return;
        this.verificandoTriaje.set(false);
        this.errorCandidatosTriaje.set(this.mensajeDeError(fallo));
      },
    });
  }

  /**
   * `{id}` de `/v1/red-radar/{id}/triaje` acepta uuid o código legible; se envía
   * el código por legibilidad y se recarga el listado para reflejar el estado.
   */
  confirmarTriaje(resultado: ResultadoTriaje): void {
    const pendiente = this.alertaTriaje();
    if (!pendiente || this.enviandoTriaje()) return;

    const { alerta, modo } = pendiente;
    const motivo = resultado.motivo.trim();
    const clave = (alerta.codigo || alerta.id).trim();
    if (!motivo || !clave) return;

    const cuerpo: Record<string, unknown> = {
      estado: modo === 'duplicada' ? 'duplicada' : 'descartada',
      motivo,
    };
    const codigoOriginal = resultado.duplicadaDeCodigo?.trim();
    if (modo === 'duplicada' && codigoOriginal) cuerpo['duplicadaDeCodigo'] = codigoOriginal;

    this.enviandoTriaje.set(true);
    this.errorTriaje.set(null);

    this.http
      .patch<unknown>(urlApi(`/v1/red-radar/${encodeURIComponent(clave)}/triaje`), cuerpo)
      .subscribe({
        next: () => {
          this.enviandoTriaje.set(false);
          this.alertaTriaje.set(null);
          this.candidatosTriaje.set([]);
          this.avisoFila.set({
            id: alerta.id,
            texto:
              modo === 'duplicada'
                ? `${alerta.codigo || 'La alerta'} quedó marcada como duplicada.`
                : `${alerta.codigo || 'La alerta'} quedó descartada.`,
            tipo: 'ok',
          });
          this.listado.recargar();
          if (this.seleccionadaId() === alerta.id) this.detalle.recargar();
        },
        error: (fallo: unknown) => {
          this.enviandoTriaje.set(false);
          this.errorTriaje.set(this.mensajeDeError(fallo));
        },
      });
  }

  /** Abre el panel de una alerta pedida por `?abrir=` aunque no esté en la página. */
  private abrirPorCodigo(codigo: string): void {
    this.errorAbrir.set(null);
    this.http.get<unknown>(urlApi(`/v1/alerts/${encodeURIComponent(codigo)}`)).subscribe({
      next: (bruto) => {
        const detalle = aDetalleAlerta(bruto);
        if (!detalle.alerta.id) {
          this.errorAbrir.set(`No se encontró la alerta «${codigo}».`);
          return;
        }
        this.abrir(detalle.alerta);
      },
      error: (fallo: unknown) => {
        this.errorAbrir.set(
          `No se pudo abrir la alerta «${codigo}»: ${this.mensajeDeError(fallo)}`,
        );
      },
    });
  }

  /* ---------------------------------------------------------------------- *
   * Anulación
   * ---------------------------------------------------------------------- */

  abrirAnulacion(alerta: Alerta): void {
    if (!alerta.id || !this.puedeAnular(alerta)) return;
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    this.errorAnulacion.set(null);
    this.avisoAnulacion.set(null);
    this.alertaAnulacion.set(alerta);
  }

  cerrarAnulacion(): void {
    this.alertaAnulacion.set(null);
    this.errorAnulacion.set(null);
  }

  confirmarAnulacion(resultado: ResultadoAnulacion): void {
    const alerta = this.alertaAnulacion();
    if (!alerta || resultado.modo !== 'anular') return;

    const motivo = (resultado.motivo ?? '').trim();
    if (!motivo) return;

    this.enviandoAnulacion.set(true);
    this.errorAnulacion.set(null);

    this.http
      .delete<unknown>(urlApi(`/v1/alerts/${encodeURIComponent(alerta.id)}`), {
        body: { motivo },
      })
      .subscribe({
        next: () => {
          this.enviandoAnulacion.set(false);
          this.alertaAnulacion.set(null);
          if (this.alertaAbierta()?.id === alerta.id) this.cerrarPanel();
          this.aprobacionFila.set(null);
          this.deshacerFila.set(null);
          this.avisoAnulacion.set(
            `Alerta ${alerta.codigo || 'seleccionada'} anulada. Puede restaurarse desde el Archivo.`,
          );
          this.listado.recargar();
        },
        error: (fallo: unknown) => {
          this.enviandoAnulacion.set(false);
          this.errorAnulacion.set(aErrorApi(fallo).message);
        },
      });
  }

  cerrarPanel(): void {
    this.altaAbierta.set(false);
    this.seleccionadaId.set(null);
    this.alertaAbierta.set(null);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.modoPanel.set('ver');
    this.errorAbrir.set(null);

    // La apertura por `?abrir=` se limpia al cerrar para que recargar la página
    // no vuelva a abrir el panel.
    if (this.ruta.snapshot.queryParamMap.has('abrir')) {
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { abrir: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  recargarListado(): void {
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    this.listado.recargar();
  }

  /** Restaura una alerta anulada (POST al endpoint de restauración). */
  restaurarFila(alerta: Alerta): void {
    if (!alerta.id || !this.puedeRestaurar(alerta) || this.enviandoFila()) return;
    this.enviandoFila.set(alerta.id);
    this.avisoFila.set(null);
    this.http
      .post<unknown>(urlApi(`/v1/alerts/${encodeURIComponent(alerta.id)}/restaurar`), {})
      .subscribe({
        next: () => {
          this.enviandoFila.set(null);
          this.avisoFila.set({
            id: alerta.id,
            texto: `${alerta.codigo || 'La alerta'} restaurada.`,
            tipo: 'ok',
          });
          this.recargarIndicadores();
          this.listado.recargar();
        },
        error: (fallo: unknown) => {
          this.enviandoFila.set(null);
          this.avisoFila.set({ id: alerta.id, texto: this.mensajeDeError(fallo), tipo: 'error' });
        },
      });
  }

  alAnularLote(cantidad: number): void {
    this.seleccion.limpiar();
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    this.avisoAnulacion.set(
      cantidad === 1
        ? '1 registro anulado. Puede restaurarse desde el Archivo.'
        : `${cantidad} registros anulados. Pueden restaurarse desde el Archivo.`,
    );
    this.recargarListado();
  }

  alFallarExportacion(mensaje: string): void {
    this.exportarError.set(mensaje);
  }

  recargarDetalle(): void {
    this.detalle.recargar();
  }

  /* ---------------------------------------------------------------------- *
   * Persistencia
   * ---------------------------------------------------------------------- */

  guardar(cambios: PatchAlerta): void {
    const alerta = this.alertaPanel();
    if (!alerta) return;

    const claves = Object.entries(cambios)
      .filter(([, valor]) => valor !== undefined)
      .map(([clave]) => clave);

    if (claves.length === 0) {
      this.errorGuardado.set('No hay cambios que guardar.');
      return;
    }

    // Los metadatos los edita cualquier perfil; el contenido exige clasificación.
    const soloMetadatos = claves.every((clave) => CLAVES_METADATOS.has(clave));
    if (!this.puedeModificarAbierta() && !soloMetadatos) {
      this.errorGuardado.set('Su rol no permite modificar esta alerta.');
      return;
    }

    const cuerpo: Record<string, unknown> = {};
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor !== undefined) cuerpo[clave] = valor;
    }

    this.enviar(alerta.id, cuerpo);
  }

  private mensajeAlta(respuesta: unknown): string {
    const { alerta } = aDetalleAlerta(respuesta);
    if (alerta.distritoCoincideConCaso === false) {
      return `Alerta ${alerta.codigo} registrada. El distrito de la alerta (${alerta.distrito}) no coincide con el del caso (${alerta.casoDistrito}): revise la vinculación.`;
    }
    if (alerta.distrito) {
      return `Alerta ${alerta.codigo} registrada en ${alerta.distrito}.`;
    }
    return 'Alerta registrada. El listado se actualizó.';
  }

  registrarAlerta(cuerpo: AltaAlerta): void {
    if (!this.capacidades.puedeEditar()) {
      this.errorGuardado.set('Su rol no permite registrar alertas.');
      return;
    }

    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.avisoAlta.set(null);

    this.http.post<unknown>(urlApi('/v1/alerts'), cuerpo).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        this.altaAbierta.set(false);
        this.errorGuardado.set(null);
        this.listado.recargar();
        this.avisoAlta.set(this.mensajeAlta(respuesta));
      },
      error: (fallo: unknown) => {
        this.guardando.set(false);
        this.errorGuardado.set(aErrorApi(fallo).message);
      },
    });
  }

  /* ---------------------------------------------------------------------- *
   * Filtros
   * ---------------------------------------------------------------------- */

  /**
   * Desplegable de «Búsqueda avanzada»: caso, archivo y limpieza. Se cierra con
   * el clic de fuera o con Escape; un clic dentro no lo cierra, porque los
   * selects y «Limpiar filtros» se usan con el panel abierto.
   */
  readonly avanzadaAbierta = signal(false);

  /** Contenedor del botón y del panel: distingue el clic de dentro del de fuera. */
  private readonly filtrosAvanzados = viewChild<ElementRef<HTMLElement>>('filtrosAvanzados');

  /** «Búsqueda avanzada · activos»: los filtros del panel que no están vacíos. */
  readonly filtrosAvanzadosActivos = computed(() => {
    const filtros = this.filtros();
    return (
      filtros.sinCaso !== '' ||
      filtros.archivados !== '' ||
      filtros.anulados !== '' ||
      filtros.region !== '' ||
      (filtros.regiones !== '' && !filtros.usaAmbito) ||
      filtros.distrito !== ''
    );
  });

  alternarAvanzada(): void {
    this.avanzadaAbierta.update((abierto) => !abierto);
  }

  buscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      void this.actualizar({ q: valor, pagina: 1 });
    }, 300);
  }

  cambiarRiesgo(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    void this.actualizar({ riesgo: valor, pagina: 1 });
  }

  cambiarEstado(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    void this.actualizar({ estado: valor, pagina: 1 });
  }

  cambiarCaso(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    void this.actualizar({ sinCaso: valor, pagina: 1 });
  }

  cambiarArchivo(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    if (valor === 'anuladas') {
      void this.actualizar({ anulados: 'true', archivados: '', pagina: 1 });
    } else if (valor === 'archivadas') {
      void this.actualizar({ anulados: '', archivados: 'true', pagina: 1 });
    } else {
      void this.actualizar({ anulados: '', archivados: '', pagina: 1 });
    }
  }

  cambiarRegion(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    if (valor === '__multi__') return;
    this.distritoElegido.set(null);
    if (valor === '__ambito__') {
      void this.actualizar({ region: '', regiones: '', distrito: '', pagina: 1 });
      return;
    }
    if (valor === '') {
      // «Todas» limpia el ámbito de forma explícita.
      void this.actualizar({ region: '', regiones: 'todos', distrito: '', pagina: 1 });
      return;
    }
    void this.actualizar({ region: valor, regiones: '', distrito: '', pagina: 1 });
  }

  elegirDistrito(opcion: OpcionTerritorio | null): void {
    if (!opcion || opcion.tipo !== 'distrito') {
      this.distritoElegido.set(null);
      void this.actualizar({ distrito: '', pagina: 1 });
      return;
    }
    this.distritoElegido.set({ id: opcion.id, nombre: opcion.nombre, ruta: opcion.ruta });
    void this.actualizar({ distrito: String(opcion.id), pagina: 1 });
  }

  cambiarOrden(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    void this.actualizar({ orden: valor, pagina: 1 });
  }

  cambiarPagina(pagina: number): void {
    void this.actualizar({ pagina });
  }

  cambiarTamano(tamano: number): void {
    void this.actualizar({ tamano, pagina: 1 });
  }

  limpiar(): void {
    clearTimeout(this.temporizador);
    this.avisoFila.set(null);
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {},
    });
  }

  /* ---------------------------------------------------------------------- *
   * Internos
   * ---------------------------------------------------------------------- */

  /**
   * `pasoPrevio` sólo viaja cuando el PATCH es un cambio de paso: es el paso
   * desde el que se ofrece «Deshacer». En una edición queda ausente.
   */
  private enviar(id: string, cuerpo: Record<string, unknown>, pasoPrevio?: number): void {
    this.guardando.set(true);
    this.errorGuardado.set(null);
    this.aviso.set(null);
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);

    this.patchAlerta(id, cuerpo).subscribe({
      next: () => {
        this.guardando.set(false);
        if (pasoPrevio === undefined) {
          this.aviso.set('Cambios guardados.');
        } else {
          const destino = cuerpo['pasoActual'];
          const etapa = typeof destino === 'number' ? etapaDeFlujo(destino) : null;
          const codigo = this.alertaPanel()?.codigo || 'La alerta';
          const destinoTexto = etapa
            ? `Paso ${String(destino)} · ${etapa.nombre}`
            : `Paso ${String(destino)}`;
          this.aviso.set(`${codigo}: ${destinoTexto}. Puede deshacer este cambio de paso.`);
        }
        this.listado.recargar();
        this.detalle.recargar();
      },
      error: (fallo: unknown) => {
        this.guardando.set(false);
        this.errorGuardado.set(this.mensajeDeError(fallo));
      },
    });
  }

  private patchAlerta(id: string, cuerpo: Record<string, unknown>) {
    return this.http.patch<unknown>(urlApi(`/v1/alerts/${encodeURIComponent(id)}`), cuerpo);
  }

  private mensajeDeError(fallo: unknown): string {
    const error = aErrorApi(fallo);

    if (error.estado === 409 && error.codigo === 'ALERT_VISIBILITY') {
      return 'La alerta ya está publicada y no cumple el control de visibilidad (G21): falta la validación previa o la aprobación definitiva de la Dirección. No se guardó ningún cambio.';
    }

    if (error.esProhibido) return 'Su rol no permite modificar esta alerta.';

    return error.message;
  }

  private actualizar(cambios: Partial<FiltrosAlertas>): void {
    const siguiente = { ...this.filtros(), ...cambios };
    this.avisoFila.set(null);
    this.aprobacionFila.set(null);
    this.deshacerFila.set(null);
    const regionUrl = this.ruta.snapshot.queryParamMap.get('region');
    const regionesUrl = this.ruta.snapshot.queryParamMap.get('regiones');

    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {
        q: siguiente.q || null,
        riesgo: siguiente.riesgo || null,
        estado: siguiente.estado || null,
        orden: siguiente.orden !== 'recent' ? siguiente.orden : null,
        caso: siguiente.caso || null,
        sinCaso: siguiente.sinCaso || null,
        archivados: siguiente.archivados || null,
        anulados: siguiente.anulados || null,
        region:
          cambios.region !== undefined ? siguiente.region || null : regionUrl,
        regiones:
          cambios.regiones !== undefined ? siguiente.regiones || null : regionesUrl,
        distrito: siguiente.distrito || null,
        pagina: siguiente.pagina > 1 ? siguiente.pagina : null,
        tamano: siguiente.tamano !== TAMANO_PAGINA ? siguiente.tamano : null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
