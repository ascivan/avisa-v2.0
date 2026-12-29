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
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  parametrosConValor,
  paramsDePagina,
  rangoPagina,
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
import {
  AnularPanelComponent,
  type ModoAnulacion,
  type ResultadoAnulacion,
} from '../../shared/ui/anular-panel.component';
import { BarraSeleccionComponent } from '../../shared/ui/barra-seleccion.component';

import { GlosarioComponent } from '../../shared/ui/glosario.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { crearOrdenServidorUrl } from '../../shared/ui/orden-tabla';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { SeleccionTabla } from '../../shared/ui/seleccion-tabla';
import {
  CeldaTablaDirectiva,
  TablaComponent,
  type ClicFila,
  type ColumnaTabla,
} from '../../shared/ui/tabla.component';
import {
  ESTADOS_COMPROMISO,
  TIPOS_COMPROMISO,
  aCatalogosCompromiso,
  aCompromiso,
  aDetalleCompromiso,
  estadoCumplimientoDe,
  estadoCuatroDe,
  etiquetaEstadoCuatro,
  etiquetaPuntoFocal,
  formatearFecha,
  formatearFechaHora,
  avanceHitosDe,
  hitosVencidosDe,
  progresoHitosDe,
  resolverVencimiento,
  situacionDe,
  type Compromiso,
  type CatalogosCompromiso,
  type EstadoCumplimiento,
  type EstadoHito,
  type Hito,
  type OrigenVencimiento,
  type ResolucionVencimiento,
  type Situacion,
} from './compromiso.mapeo';
import { AccionesFilaCompromisoComponent, type AccionMenuCompromiso, type IdAccionCompromiso } from './acciones-fila-compromiso.component';
import { CompartirFormularioComponent } from './compartir-formulario.component';
import { CompromisoPanelComponent } from './compromiso-panel.component';
import { EstadisticasCompromisosComponent } from './estadisticas-compromisos.component';
import {
  aEstadisticasCompromisos,
  type EstadisticasCompromisos,
} from './estadisticas-compromisos';

import { REGIONES_UBIGEO } from '../../core/territorio/ubigeo';
import { aMesa, type Mesa } from '../mesas/mesa.mapeo';
import {
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  EXPECTATIVAS_CONFIANZA,
  LEGITIMIDADES,
  PERCEPCIONES_ACTORES,
  RESPALDOS_DIRECTIVOS,
  RIESGOS_NIVEL,
  claseClima,
  claseEstadoSeguimiento,
  claseExpectativaConfianza,
  claseLegitimidad,
  clasePercepcionActores,
  claseRespaldoDirectivo,
  claseRiesgoNivel,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaExpectativaConfianza,
  etiquetaLegitimidad,
  etiquetaPercepcionActores,
  etiquetaRespaldoDirectivo,
  etiquetaRiesgoNivel,
  type ClimaSocial,
  type EstadoSeguimiento,
} from '../seguimiento/seguimiento.mapeo';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
} from '../../core/feature-flags/feature-flags.service';
import { TableroPoliticoComponent } from '../seguimiento/tablero-politico.component';

type FiltrosCompromisos = {
  q: string;
  pagina: number;
  tamano: number;
  estado: string;
  tipo: string;
  /** Código de la mesa de diálogo (`OAIPCS-XXX`); vacío = todas. */
  mesa: string;
  nivelGobierno: string;
  atiendeGenero: string;
  /** Siglas de la unidad orgánica responsable; vacío = todas. */
  unidad: string;
  /** Región heredada del caso; vacío = todas. */
  region: string;
  /** Regiones efectivas del filtro (lista separada por comas). */
  regiones: string;
  /** `true` cuando el filtro territorial viene del ámbito de la cabecera. */
  usaAmbito: boolean;
  /** Temática del compromiso; vacío = todas. */
  tematica: string;
  /** Pestaña del listado: vigentes, cumplidos, desestimados o todos. */
  tab: string;
  /** Origen derivado del tipo de espacio: espacio o mesa. */
  origen: string;
  /** «Priorizado»: vacío = todos, `true` / `false` (migración 108). */
  priorizado: string;
  /** Estado de seguimiento de 5 valores (migración 114). */
  estadoSeguimiento: string;
  /** Clima social: alineado, tension_latente o cuestionado. */
  climaSocial: string;
  /** Alerta de cadencia: vacío = todas, `true` / `false`. */
  alertaActualizacion: string;
  /** Respaldo directivo (migración 115). */
  respaldoDirectivo: string;
  /** Bloqueo crónico: vacío = todos, `true` / `false`. */
  bloqueoCronico: string;
  /** Cumplido en papel: vacío = todos, `true` / `false`. */
  cumplidoEnPapel: string;
  /** Riesgo político inmediato: vacío = todos, `true` / `false`. */
  riesgoPolitico: string;
  /** Semáforo de legitimidad: alta, media o baja. */
  legitimidad: string;
  /** Riesgo de recurrencia: alto, medio o bajo. */
  riesgoRecurrencia: string;
  /** Expectativa / confianza: alta, media o baja. */
  expectativaConfianza: string;
  /** Percepción de actores: favorable, neutra o desfavorable. */
  percepcionActores: string;
  /** Cadencia en meses (1–10); filtro de UI sobre la página visible. */
  cadencia: string;
  /** `?vencidos=1`: sólo compromisos con vencimiento efectivo anterior a hoy. */
  vencidos: boolean;
  ver: VerRegistros;
  /** Orden por columna en el servidor (`columna:asc|desc`). */
  sort: string;
};


type ModoVista = 'tabla' | 'calendario' | 'estadisticas' | 'tablero';

/** La papelera lista sólo lo anulado; «activos» es la vista de siempre. */
type VerRegistros = 'activos' | 'anulados';

type MesCalendario = { anio: number; mes: number };

type PlazoCompromiso = { texto: string; clase: string };

type CompromisoDia = {
  compromiso: Compromiso;
  plazo: PlazoCompromiso;
  /** Etiqueta accesible de la pastilla: código, caso, fecha y plazo. */
  etiqueta: string;
};

type DiaCalendario = {
  fecha: string;
  dia: number;
  delMes: boolean;
  esHoy: boolean;
  nombreFecha: string;
  etiqueta: string;
  visibles: CompromisoDia[];
  restantes: number;
  expandido: boolean;
  total: number;
};

type Calendario = {
  titulo: string;
  dias: DiaCalendario[];
  /** Compromisos cuyo vencimiento cae en el mes visible (no en los ajenos). */
  totalMes: number;
  truncado: boolean;
  desde: string;
  hasta: string;
};

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const DIAS_SEMANA = [
  { corto: 'L', largo: 'Lunes' },
  { corto: 'M', largo: 'Martes' },
  { corto: 'X', largo: 'Miércoles' },
  { corto: 'J', largo: 'Jueves' },
  { corto: 'V', largo: 'Viernes' },
  { corto: 'S', largo: 'Sábado' },
  { corto: 'D', largo: 'Domingo' },
] as const;

/** Pastillas visibles por celda antes del «+N más». */
const MAX_PASTILLAS = 3;

/** Tope de la vista de calendario: coincide con el máximo de la API. */
const TAMANO_CALENDARIO = 100;

const MS_DIA = 86_400_000;

/** Fecha de una rejilla construida en UTC (`YYYY-MM-DD`). */
function isoDia(fecha: Date): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Fecha local de hoy, sin pasar por `toISOString` para no cruzar de día. */
function isoHoy(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Fecha local de ayer en `YYYY-MM-DD`, sin cruzar de día por UTC. */
function isoAyer(): string {
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  const anio = ayer.getFullYear();
  const mes = String(ayer.getMonth() + 1).padStart(2, '0');
  const dia = String(ayer.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}


@Component({
  selector: 'app-compromisos',
  imports: [
    GlosarioComponent,
    IconoComponent,
    PaginacionComponent,
    CompromisoPanelComponent,
    CompartirFormularioComponent,
    AccionesFilaCompromisoComponent,
    AnularPanelComponent,
    BarraSeleccionComponent,
    EstadisticasCompromisosComponent,
    TableroPoliticoComponent,

    TablaComponent,
    CeldaTablaDirectiva,
  ],
  templateUrl: './compromisos.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .filter-bar {
      position: relative;
      flex-wrap: nowrap;
    }
    .filter-bar .search-field {
      min-width: 180px;
    }
    .filter-bar .select-filter {
      flex: 0 0 auto;
    }
    .busqueda-avanzada-boton {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .busqueda-avanzada-boton[aria-expanded='true'] {
      border-color: #96acd0;
      background: var(--blue-pale);
      color: var(--blue);
    }
    .busqueda-avanzada-contador {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--blue);
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
    }
    .busqueda-avanzada-panel {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 10px;
      width: min(760px, calc(100vw - 32px));
      max-height: min(70vh, 560px);
      padding: 14px;
      overflow-y: auto;
      border: 1px solid #dce3e8;
      border-radius: 10px;
      background: #fff;
      box-shadow:
        0 18px 38px -12px rgb(16 38 58 / 30%),
        0 2px 8px rgb(16 38 58 / 8%);
    }
    .busqueda-avanzada-panel .select-filter {
      flex-direction: column;
      align-items: stretch;
      gap: 4px;
      height: auto;
      padding: 0;
      border: 0;
      background: transparent;
    }
    .busqueda-avanzada-panel .select-filter select {
      width: 100%;
      max-width: none;
      height: 34px;
      padding: 0 8px;
      border: 1px solid #e0e5e9;
      border-radius: 6px;
      background: #fff;
    }
    .busqueda-avanzada-panel .filtro-oficina {
      grid-column: 1 / -1;
      justify-self: start;
    }
    .busqueda-avanzada-pie {
      grid-column: 1 / -1;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .tabs-estado {
      margin-left: auto;
    }
    /* El ranking de la franja fija la oficina por URL; el chip la hace visible
       y permite quitarla aunque el panel de ranking no esté a la vista. */
    .filtro-oficina {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--blue-pale);
      color: #23384d;
      font-size: 12.5px;
    }
    .filtro-oficina .link-button {
      padding: 0;
      font-size: 12px;
    }
    /*
     * Franja de cifras: una sola línea de indicadores pulsables, con el idioma
     * visual de la franja de realidad del caso (celdas separadas por la línea
     * del tema). Cada botón filtra la tabla y se marca con aria-pressed.
     */
    .reality-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 1px;
      margin: 0 0 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--line);
      overflow: hidden;
    }
    .reality-strip button {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      min-width: 0;
      padding: 10px 12px;
      border: 0;
      background: var(--paper);
      color: var(--muted);
      font: inherit;
      font-size: 12.5px;
      text-align: left;
      cursor: pointer;
    }
    .reality-strip button:hover {
      background: var(--blue-pale);
    }
    .reality-strip button:focus-visible {
      outline: 2px solid var(--blue);
      outline-offset: -2px;
    }
    .reality-strip button[aria-pressed='true'] {
      background: var(--blue-pale);
      box-shadow: inset 0 -2px 0 var(--blue);
    }
    .reality-strip b {
      color: var(--ink);
      font-size: 18px;
      font-variant-numeric: tabular-nums;
      line-height: 1.1;
    }
    .reality-strip span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .resumen-metrica {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      min-width: 0;
      padding: 10px 12px;
      background: var(--paper);
      color: var(--muted);
      font-size: 12.5px;
    }
    .resumen-etiqueta {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .resumen-metrica b {
      color: var(--ink);
      font-size: 18px;
      font-variant-numeric: tabular-nums;
      line-height: 1.1;
    }
    .resumen-metrica small {
      color: var(--muted);
      font-size: 11.5px;
      white-space: normal;
    }
    .resumen-barra {
      display: flex;
      width: 100%;
      height: 6px;
      overflow: hidden;
      border-radius: 4px;
      background: var(--line);
    }
    .resumen-barra i {
      display: block;
      height: 100%;
    }
    .resumen-barra i.pendientes {
      background: var(--green);
    }
    .resumen-barra i.vencidos {
      background: var(--red);
    }
    .resumen-barra i.cumplidos {
      background: #8b97a1;
    }
    .resumen-barra i.desestimados {
      background: var(--muted);
    }
    .aviso-ok {
      margin: 0;
      color: var(--green);
      font-size: 13.5px;
    }

    /*
     * app-tabla gobierna el hover y la fila abierta; aquí sólo quedan los
     * bloques de celda, que ahora viven dentro del ng-template (el td es
     * nowrap, así que el salto de línea se declara en el bloque interno).
     */
    .celda-compromiso {
      display: block;
      max-width: 320px;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .celda-compromiso .compromiso-titulo {
      display: block;
      color: var(--ink);
      font-weight: 600;
      line-height: 1.35;
    }
    .celda-compromiso .compromiso-codigo {
      display: inline-block;
      margin: 2px 0 0;
      font-size: 12px;
    }
    .compromiso-accion {
      display: block;
    }
    .actualizado-si {
      color: var(--green);
      font-weight: 600;
    }
    .actualizado-no {
      color: var(--red);
      font-weight: 600;
    }
    .celda-indicadores {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
    }
    .indicador-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .indicador-riesgo {
      background: #fdeceb;
      color: #a3402f;
    }
    .indicador-ok {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .indicador-badge.percepcion-favorable {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .indicador-badge.percepcion-neutra {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .indicador-badge.percepcion-desfavorable {
      background: #fdeceb;
      color: #a3402f;
    }
    /*
     * Franja de hitos de una fila: un punto por hito, en orden de fecha. El
     * color sale de las variables de tema y el tamaño del punto lo aporta la
     * clase global status-dot; el anillo rojo marca el hito vencido y el
     * tachado el desestimado.
     */
    .hitos-franja {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
      margin-top: 4px;
      cursor: help;
    }
    .hito-punto {
      position: relative;
      flex: none;
    }
    .hito-registrado {
      color: var(--muted);
    }
    .hito-ejecucion {
      color: var(--blue);
    }
    .hito-paralizado {
      color: var(--amber);
    }
    .hito-cumplido {
      color: var(--green);
    }
    .hito-desestimado {
      color: var(--muted);
    }
    .hito-desestimado::after {
      content: '';
      position: absolute;
      top: 50%;
      left: -1px;
      right: -1px;
      height: 1px;
      background: currentColor;
      transform: translateY(-50%);
    }
    .hito-vencido {
      box-shadow: 0 0 0 1px var(--red);
    }
    .celda-vencimiento {
      display: block;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .celda-vencimiento small {
      display: block;
      margin-top: 2px;
      color: var(--muted);
      font-size: 12px;
    }
    .celda-vencimiento .due-state {
      margin-left: 4px;
    }
    .celda-punto-focal {
      display: block;
      max-width: 160px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* Caso y título en dos líneas: el código manda y el título sólo contextualiza. */
    .celda-caso {
      display: block;
      max-width: 220px;
      white-space: normal;
    }
    .celda-caso small {
      display: block;
      margin-top: 2px;
      color: var(--muted);
      font-size: 12px;
    }
    /* El código del caso espejo (MD-…) es referencia secundaria bajo la mesa. */
    .celda-caso .celda-caso-ref {
      font-size: 11px;
      opacity: 0.8;
    }
    /* Espacio de diálogo en el modo mesas: código primero, título debajo. */
    .celda-mesa {
      display: block;
      max-width: 220px;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .celda-mesa small {
      display: block;
      margin-top: 2px;
      color: var(--muted);
      font-size: 12px;
    }
    .celda-avance {
      color: var(--muted);
      font-size: 12.5px;
    }
    .celda-estado-cuatro {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 150px;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .estado-cuatro-texto {
      color: var(--ink-2);
      font-size: 12.5px;
      font-weight: 600;
    }
    .estado-cuatro-barra {
      display: block;
      height: 6px;
      overflow: hidden;
      border-radius: 4px;
      background: var(--line);
    }
    .estado-cuatro-barra i {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: var(--green);
    }
    .celda-estado-cuatro small {
      color: var(--muted);
      font-size: 11.5px;
    }
    .estado-cuatro-vencidos {
      color: var(--red);
    }
    .celda-area {
      display: flex;
      flex-direction: column;
      gap: 2px;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .celda-area small {
      color: var(--muted);
      font-size: 11.5px;
    }
    /* La franja dejó el bloque de redacción: ahora acompaña al resumen de hitos. */
    .celda-hitos {
      display: flex;
      flex-direction: column;
      gap: 4px;
      white-space: normal;
    }
    .celda-hitos-texto {
      color: var(--muted);
      font-size: 12px;
    }
    .celda-evidencia {
      display: block;
      max-width: 180px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .aviso-fecha {
      color: var(--amber);
    }
    .anexo-observaciones {
      display: block;
      min-width: 220px;
      max-width: 320px;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    /* La papelera la nombra el código, no una acción: conserva su ancho menor. */
    :host ::ng-deep .tabla-papelera app-tabla .tabla tbody td.celda-principal {
      min-width: 132px;
      white-space: nowrap;
    }
    .calendario-barra {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin: 0 0 12px;
    }
    .calendario-nav {
      display: inline-flex;
      gap: 6px;
    }
    .calendario-titulo {
      margin: 0;
      font-size: 16px;
      color: #1c2a38;
    }
    .calendario-aviso {
      margin: 0 0 10px;
      padding: 8px 10px;
      border: 1px solid #f0d9b5;
      border-radius: 6px;
      background: #fff8ec;
      color: #8a5a1f;
      font-size: 12.5px;
      line-height: 1.45;
    }
    /* Si la rejilla no cabe se desplaza en horizontal antes que apilar días. */
    .calendario-wrap {
      overflow-x: auto;
      border: 1px solid #e6ecf1;
      border-radius: 8px;
    }
    .calendario-rejilla {
      width: 100%;
      min-width: 760px;
      table-layout: fixed;
    }
    .calendario-rejilla th {
      padding: 7px 6px;
      border-bottom: 1px solid #e6ecf1;
      color: #647487;
      font-size: 12px;
      font-weight: 700;
      text-align: center;
      text-transform: uppercase;
    }
    .calendario-rejilla td {
      height: 96px;
      padding: 5px;
      border: 1px solid #eef2f6;
      vertical-align: top;
    }
    .calendario-rejilla td:focus-visible {
      outline: 2px solid #1d4b86;
      outline-offset: -2px;
    }
    .calendario-dia-ajeno {
      opacity: 0.55;
    }
    .calendario-dia-hoy {
      outline: 2px solid #1d4b86;
      outline-offset: -2px;
    }
    .calendario-dia-hoy .calendario-numero {
      color: #1d4b86;
    }
    .calendario-numero {
      display: block;
      margin-bottom: 4px;
      color: #52677a;
      font-size: 12.5px;
      font-weight: 600;
    }
    .calendario-pastillas {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .calendario-pastilla {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      width: 100%;
      padding: 2px 5px;
      border: 0;
      border-left: 3px solid transparent;
      border-radius: 4px;
      font-size: 12px;
      line-height: 1.3;
      text-align: left;
      cursor: pointer;
    }
    .calendario-pastilla.due-vencido {
      border-left-color: #ad4d46;
    }
    .calendario-pastilla.due-por-vencer {
      border-left-color: #93621d;
    }
    .calendario-pastilla.due-en-plazo {
      border-left-color: #34785b;
    }
    .calendario-pastilla:hover {
      filter: brightness(0.97);
    }
    .calendario-pastilla:focus-visible {
      outline: 2px solid #1d4b86;
      outline-offset: 1px;
    }
    .calendario-pastilla-codigo {
      overflow: hidden;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .calendario-pastilla-plazo {
      flex: none;
      font-size: 12px;
      font-weight: 700;
    }
    .calendario-mas {
      padding: 1px 2px;
      border: 0;
      background: transparent;
      color: #1d4b86;
      font-size: 12px;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
    }
    .calendario-mas:hover {
      text-decoration: underline;
    }
    .calendario-mas:focus-visible {
      outline: 2px solid #1d4b86;
      outline-offset: 1px;
    }
    .desglose-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }
    .desglose-card {
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
    }
    .desglose-card h3 {
      margin: 0 0 9px;
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .desglose-lista {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .desglose-fila {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 3px 10px;
      font-size: 12.5px;
    }
    .desglose-etiqueta {
      overflow: hidden;
      color: var(--ink-2);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .desglose-barra {
      grid-column: 1 / -1;
      height: 3px;
      border-radius: 2px;
      background: var(--line);
    }
    .desglose-barra i {
      display: block;
      height: 100%;
      border-radius: 2px;
      background: var(--blue);
    }
    .desglose-cuenta {
      color: var(--ink);
      font-weight: 700;
      white-space: nowrap;
    }
    .desglose-cuenta small {
      margin-left: 3px;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
    }
    .desglose-nota {
      margin: 0;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.5;
    }
    .seg-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .seg-cumplido {
      background: #f5f7f8;
      color: #8b97a1;
    }
    .seg-desestimado {
      background: #eef1f4;
      color: #5d6d7c;
    }
    .seg-incumplido {
      background: var(--red-pale, #fbeceb);
      color: var(--red, #ad4d46);
    }
    .seg-en-proceso {
      background: var(--green-pale, #e9f5ef);
      color: var(--green, #34785b);
    }
    .seg-sin-informacion {
      background: transparent;
      color: var(--muted);
    }
    .seg-signo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      margin-right: 4px;
      border-radius: 50%;
      background: var(--red, #ad4d46);
      color: #fff;
      font-size: 10px;
      font-weight: 800;
      line-height: 1;
    }
    .clima-badge {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .clima-alineado {
      background: #e7f4ec;
      color: #1f6b3a;
    }
    .clima-tension {
      background: #fdf3dc;
      color: #8a5a12;
    }
    .clima-cuestionado {
      background: #fdeceb;
      color: #a3402f;
    }
    .clima-sin-dato {
      background: var(--canvas, #f1f4f7);
      color: var(--muted, #5d6d7c);
    }
    .alerta-mini {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .alerta-ok-mini {
      display: inline-flex;
      align-items: center;
      width: max-content;
      padding: 2px 8px;
      border-radius: 999px;
      background: #e7f4ec;
      color: #1f6b3a;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
    }
    .legado-sin-fuente {
      color: #8a5a12;
      font-size: 11.5px;
      font-weight: 600;
    }
    .celda-fuente {
      max-width: 220px;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  `,
})
export class CompromisosPage {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly registroSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('registrar'))),
    { initialValue: null },
  );

  /**
   * `?abrir=<id o código>`: abre el panel de ese compromiso aunque no esté en
   * la página visible. Es el destino de los enlaces externos que apuntan a un
   * registro concreto.
   */
  private readonly compromisoSolicitado = toSignal(
    this.ruta.queryParamMap.pipe(map((params) => params.get('abrir'))),
    { initialValue: null },
  );

  /** Última referencia pedida por URL; evita relanzar la petición en cada emisión. */
  private aperturaEnCurso: string | null = null;

  /** Error al resolver `?abrir`; se puede reintentar sin recargar la página. */
  readonly errorApertura = signal<string | null>(null);

  private readonly http = inject(HttpClient);
  private readonly capacidades = inject(CapacidadesService);
  private readonly sector = inject(SectorService);

  /** La papelera sólo se ofrece a quien puede anular y restaurar. */
  readonly puedeVerPapelera = this.capacidades.puedeEliminar;

  readonly estados = ESTADOS_COMPROMISO as readonly string[];
  readonly tipos = TIPOS_COMPROMISO as readonly string[];
  readonly estadosSeguimiento = ESTADOS_SEGUIMIENTO;
  readonly climasSociales = CLIMAS_SOCIALES;
  readonly respaldosDirectivos = RESPALDOS_DIRECTIVOS;
  readonly legitimidades = LEGITIMIDADES;
  readonly riesgosNivel = RIESGOS_NIVEL;
  readonly expectativasConfianza = EXPECTATIVAS_CONFIANZA;
  readonly percepcionesActores = PERCEPCIONES_ACTORES;
  readonly puedeVerTablero = this.capacidades.puedeVerTableroPolitico;

  private readonly flags = inject(FeatureFlagsService);
  /** Extensiones internas activas por feature flag (migración 115). */
  readonly extAlertas21d = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.alertas21d),
  );
  readonly extEscalamientos = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.escalamientos),
  );
  readonly extDevolucion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.devolucionActores),
  );
  readonly extSensemaking = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking),
  );
  readonly extSesionMediacion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sesionMediacion),
  );
  readonly extIa = computed(() => this.flags.activo(FEATURE_FLAGS_COMPROMISOS.ia));
  readonly extEnlacesExternos = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.enlacesExternos),
  );

  readonly seleccionado = signal<Compromiso | null>(null);

  /** Alta abierta en el panel; el panel sin compromiso es el modo alta. */
  readonly altaAbierta = signal(false);

  /** Panel de filtros adicionales de la barra de búsqueda. */
  readonly busquedaAvanzadaAbierta = signal(false);
  private readonly filtrosBarra = viewChild<ElementRef<HTMLElement>>('filtrosBarra');
  private readonly botonBusquedaAvanzada =
    viewChild<ElementRef<HTMLButtonElement>>('botonBusquedaAvanzada');

  /** Modal para generar un enlace de formulario de avance. */
  readonly compartirAbierto = signal(false);
  /** Compromisos seleccionados para el enlace de compartir. */
  readonly compartirCompromisos = signal<readonly string[]>([]);

  /** Regiones del catálogo INEI para el filtro y el modal de compartir. */
  readonly regiones = REGIONES_UBIGEO.map((region) => region.nombre);

  /** Pestañas del listado: Vigentes · Cumplidos · Desestimados · Todos. */
  readonly tabs = [
    { valor: 'vigentes', etiqueta: 'Vigentes' },
    { valor: 'cumplidos', etiqueta: 'Cumplidos' },
    { valor: 'desestimados', etiqueta: 'Desestimados' },
    { valor: '', etiqueta: 'Todos' },
  ] as const;

  /** Catálogos para los filtros de área y temática y para el modal de compartir. */
  private readonly catalogoRecurso = consulta<CatalogosCompromiso>({
    fuente: () => urlApi('/v1/catalogs'),
    esquema: aCatalogosCompromiso,
  });

  readonly unidades = computed(() => this.catalogoRecurso.valor()?.unidades ?? []);
  readonly tematicas = computed(() => this.catalogoRecurso.valor()?.tematicas ?? []);

  /** Filtros activos que se copian al formulario compartido. */
  readonly filtrosCompartir = computed(() =>
    parametrosConValor({
      q: this.filtros().q,
      estado: this.filtros().estado,
      tipo: this.filtros().tipo,
      mesa: this.filtros().mesa,
      unidad: this.filtros().unidad,
      region: this.filtros().region,
      tematica: this.filtros().tematica,
      tab: this.filtros().tab,
      origen: this.filtros().origen,
      priorizado: this.filtros().priorizado,
      estadoSeguimiento: this.filtros().estadoSeguimiento,
      climaSocial: this.filtros().climaSocial,
      alertaActualizacion: this.filtros().alertaActualizacion,
      respaldoDirectivo: this.filtros().respaldoDirectivo,
      bloqueoCronico: this.filtros().bloqueoCronico,
      cumplidoEnPapel: this.filtros().cumplidoEnPapel,
      riesgoPolitico: this.filtros().riesgoPolitico,
      legitimidad: this.filtros().legitimidad,
      riesgoRecurrencia: this.filtros().riesgoRecurrencia,
      expectativaConfianza: this.filtros().expectativaConfianza,
      percepcionActores: this.filtros().percepcionActores,
    }),
  );


  /** Aviso posterior a un alta correcta. */
  readonly avisoCreacion = signal<string | null>(null);

  /** El alta se ofrece a quien puede escribir el seguimiento (migración 114). */
  readonly puedeRegistrar = this.capacidades.puedeEscribirSeguimiento;

  /** Selección de la tabla (página visible) para exportar o anular en lote. */
  readonly seleccion = new SeleccionTabla();

  /** Orden en el servidor: `sort=columna:asc|desc` sobre todos los registros. */
  readonly orden = crearOrdenServidorUrl({
    leer: () => this.filtros().sort,
    escribir: (sort) => void this.actualizar({ sort, pagina: 1 }),
  });

  readonly filasVisibles = computed(() => {
    const cadencia = this.filtros().cadencia.trim();
    if (!cadencia) return this.compromisos();
    const meses = Number(cadencia);
    if (!Number.isFinite(meses)) return this.compromisos();
    return this.compromisos().filter((item) => (item.cadenciaMeses ?? 1) === meses);
  });

  /** Ids marcados, en una referencia estable para `app-tabla`. */
  readonly idsSeleccionados = computed(() => this.seleccion.lista());


  /** Columnas de la papelera: mismo orden que el listado de anulados. */
  readonly columnasPapelera: readonly ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código', ancho: '150px', ordenable: true },
    { clave: 'compromiso', titulo: 'Compromiso', ancho: '320px', ordenable: true },
    { clave: 'caso', titulo: 'Caso', ancho: '150px', ordenable: true },
    {
      clave: 'anulado',
      titulo: 'Fecha de anulación',
      ancho: '150px',
      ordenable: true,
      acceso: (fila) => (fila as Compromiso).anuladoEn,
      formato: (valor) => this.fechaHoraTexto(valor as string | null),
    },
    { clave: 'accion', titulo: 'Acción', ancho: '72px' },
  ];

  /**
   * Columnas del listado activo: compromiso (título + código), priorizado,
   * estado, actualizado, área responsable, compartir y el menú de acciones.
   *
   * El resto de la información (región, tipo, clima, legitimidad, respaldo,
   * cumplido en papel, alerta de cadencia, fuente, plazo, hitos, etc.) sigue
   * accesible en el panel de detalle del compromiso.
   */
  readonly columnasListado: readonly ColumnaTabla[] = [
    { clave: 'compromiso', titulo: 'Compromiso', ancho: '360px', ordenable: true },
    { clave: 'priorizado', titulo: 'Priorizado', ancho: '100px', ordenable: true },
    { clave: 'estadoSeguimiento', titulo: 'Estado', ancho: '130px', ordenable: true },
    { clave: 'actualizacion', titulo: 'Actualizado', ancho: '110px', ordenable: true },
    { clave: 'area', titulo: 'Área responsable', ancho: '150px', ordenable: true },
    { clave: 'compartir', titulo: 'Compartir', ancho: '72px' },
    { clave: 'acciones', titulo: '', ancho: '48px', alineacion: 'centro' },
  ];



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
    this.abrir(evento.fila as Compromiso);
  }

  /** Compromiso que se está anulando en el panel compartido. */
  readonly compromisoAnulacion = signal<Compromiso | null>(null);
  readonly enviandoAnulacion = signal(false);
  readonly errorAnulacion = signal<string | null>(null);
  readonly avisoAnulacion = signal<string | null>(null);

  /** Modo del panel compartido: anular pide motivo, restaurar no. */
  readonly modoAnulacion = signal<ModoAnulacion>('anular');

  /** Último fallo del botón de exportación; vacío si no hubo. */
  readonly exportarError = signal<string | null>(null);

  /** Vista activa: tabla paginada, calendario mensual o desglose por responsable y nivel. */
  readonly modo = signal<ModoVista>('tabla');

  private readonly hoy = new Date();
  readonly mesVisible = signal<MesCalendario>({
    anio: this.hoy.getFullYear(),
    mes: this.hoy.getMonth() + 1,
  });

  /** Días con «+N más» desplegado; se reinicia al cambiar de mes. */
  private readonly diasExpandidos = signal<ReadonlySet<string>>(new Set());

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((params): FiltrosCompromisos => ({
        q: params.get('q') ?? '',
        pagina: Math.max(1, Number(params.get('pagina') ?? '1') || 1),
        tamano: Math.max(1, Number(params.get('tamano') ?? String(TAMANO_PAGINA)) || TAMANO_PAGINA),
        estado: params.get('estado') ?? '',
        tipo: params.get('tipo') ?? '',
        mesa: params.get('mesa') ?? '',
        nivelGobierno: params.get('nivelGobierno') ?? '',
        atiendeGenero: params.get('atiendeGenero') ?? '',
        unidad: params.get('unidad') ?? '',
        region: params.get('region') ?? '',
        regiones: params.get('regiones') ?? '',
        usaAmbito: false,
        tematica: params.get('tematica') ?? '',
        tab: params.get('tab') ?? '',
        origen: params.get('origen') ?? '',
        priorizado: params.get('priorizado') ?? '',
        estadoSeguimiento: params.get('estadoSeguimiento') ?? '',
        climaSocial: params.get('climaSocial') ?? '',
        alertaActualizacion: params.get('alertaActualizacion') ?? '',
        respaldoDirectivo: params.get('respaldoDirectivo') ?? '',
        bloqueoCronico: params.get('bloqueoCronico') ?? '',
        cumplidoEnPapel: params.get('cumplidoEnPapel') ?? '',
        riesgoPolitico: params.get('riesgoPolitico') ?? '',
        legitimidad: params.get('legitimidad') ?? '',
        riesgoRecurrencia: params.get('riesgoRecurrencia') ?? '',
        expectativaConfianza: params.get('expectativaConfianza') ?? '',
        percepcionActores: params.get('percepcionActores') ?? '',
        cadencia: params.get('cadencia') ?? '',
        vencidos: params.get('vencidos') === '1',
        ver: params.get('ver') === 'anulados' ? 'anulados' : 'activos',
        sort: params.get('sort') ?? '',
      })),
    ),
    {
      initialValue: {
        q: '',
        pagina: 1,
        tamano: TAMANO_PAGINA,
        estado: '',
        tipo: '',
        mesa: '',
        nivelGobierno: '',
        atiendeGenero: '',
        unidad: '',
        region: '',
        regiones: '',
        usaAmbito: false,
        tematica: '',
        tab: '',
        origen: '',
        priorizado: '',
        estadoSeguimiento: '',
        climaSocial: '',
        alertaActualizacion: '',
        respaldoDirectivo: '',
        bloqueoCronico: '',
        cumplidoEnPapel: '',
        riesgoPolitico: '',
        legitimidad: '',
        riesgoRecurrencia: '',
        expectativaConfianza: '',
        percepcionActores: '',
        cadencia: '',
        vencidos: false,
        ver: 'activos',
        sort: '',
      } satisfies FiltrosCompromisos,
    },
  );

  /** Filtros efectivos: la URL manda; si no, el ámbito de la cabecera. */
  readonly filtros = computed<FiltrosCompromisos>(() => {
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

  /** Cuántos filtros de la búsqueda avanzada están activos. */
  readonly filtrosAvanzadosActivos = computed(() => {
    const filtros = this.filtros();
    return [
      filtros.tipo,
      filtros.origen,
      filtros.priorizado,
      filtros.estadoSeguimiento,
      filtros.climaSocial,
      filtros.alertaActualizacion,
      filtros.respaldoDirectivo,
      filtros.legitimidad,
      filtros.riesgoPolitico,
      filtros.bloqueoCronico,
      filtros.cumplidoEnPapel,
      filtros.riesgoRecurrencia,
      filtros.expectativaConfianza,
      filtros.percepcionActores,
      filtros.cadencia,
      filtros.mesa,
      filtros.tematica,
    ].filter(Boolean).length;
  });

  /**
   * Filtros, búsqueda y orden vigentes, con los nombres que acepta
   * `GET /api/v1/commitments`. En el calendario se suman las fechas del mes
   * visible, que son el rango que la pantalla está consultando; el desglose usa
   * sólo los filtros, porque agrega el conjunto completo.
   */
  readonly filtrosExportacion = computed(() => {
    const filtros = this.filtros();
    const parametros: Record<string, string | null | undefined> = {
      q: filtros.q,
      estado: filtros.estado,
      tipo: filtros.tipo,
      nivelGobierno: filtros.nivelGobierno,
      atiendeGenero: filtros.atiendeGenero,
      unidad: filtros.unidad,
      region: filtros.region,
      regiones: filtros.regiones,
      tematica: filtros.tematica,
      tab: filtros.tab,
      origen: filtros.origen,
      priorizado: filtros.priorizado,
      estadoSeguimiento: filtros.estadoSeguimiento,
      climaSocial: filtros.climaSocial,
      alertaActualizacion: filtros.alertaActualizacion,
      respaldoDirectivo: filtros.respaldoDirectivo,
      bloqueoCronico: filtros.bloqueoCronico,
      cumplidoEnPapel: filtros.cumplidoEnPapel,
      riesgoPolitico: filtros.riesgoPolitico,
      legitimidad: filtros.legitimidad,
      riesgoRecurrencia: filtros.riesgoRecurrencia,
      expectativaConfianza: filtros.expectativaConfianza,
      percepcionActores: filtros.percepcionActores,
      mesa: filtros.mesa,
    };

    if (this.vistaCalendario()) {
      const calendario = this.calendario();
      parametros['vencimiento_desde'] = calendario.desde;
      parametros['vencimiento_hasta'] = calendario.hasta;
    }

    return parametrosConValor(parametros);
  });

  /**
   * Franja de resumen: Vigentes (pendientes y vencidos), Cerrado
   * (cumplidos y desestimados) y Establecidos (vigentes + cerrados). Usa el
   * mismo sobre agregado que la vista de Indicadores y respeta los filtros
   * activos.
   */
  private readonly resumenRecurso = consulta<EstadisticasCompromisos>({
    fuente: () => {
      if (this.verPapelera() || this.vistaEstadisticas() || this.vistaTablero()) return null;
      return urlConParametros(urlApi('/v1/commitments/estadisticas'), this.filtrosExportacion());
    },
    esquema: aEstadisticasCompromisos,
  });

  readonly resumen = computed(() => this.resumenRecurso.valor());

  readonly resumenVigentes = computed(() => {
    const datos = this.resumen();
    const pendientes = datos?.vigentesPendientes ?? 0;
    const vencidos = datos?.vigentesVencidos ?? 0;
    const total = pendientes + vencidos || datos?.vigentes || 0;
    return {
      total,
      pendientes,
      vencidos,
      porcentajePendientes: total ? Math.round((pendientes / total) * 100) : 0,
      porcentajeVencidos: total ? Math.round((vencidos / total) * 100) : 0,
    };
  });

  /** Cerrado = Cumplidos + Desestimados. */
  readonly resumenCerrados = computed(() => {
    const datos = this.resumen();
    const cumplidos = datos?.cumplidos ?? 0;
    const desestimados = datos?.desestimados ?? 0;
    const total = cumplidos + desestimados;
    return {
      total,
      cumplidos,
      desestimados,
      porcentajeCumplidos: total ? Math.round((cumplidos / total) * 100) : 0,
      porcentajeDesestimados: total ? Math.round((desestimados / total) * 100) : 0,
    };
  });

  /** Establecidos = vigentes + cerrados. */
  readonly resumenEstablecidos = computed(() => {
    const datos = this.resumen();
    const vigentes = this.resumenVigentes().total;
    const cerrados = this.resumenCerrados().total;
    return {
      total: datos?.establecidos ?? vigentes + cerrados,
      vigentes,
      cerrados,
    };
  });

  /** Descargas específicas de Compromisos que se ofrecen dentro del menú Exportar. */
  readonly extrasExportacion = computed(() => {
    const parametros = new URLSearchParams({ formato: 'xlsx' });
    for (const [clave, valor] of Object.entries(this.filtrosExportacion())) {
      if (valor) parametros.set(clave, valor);
    }
    const consulta = parametros.toString();
    return [
      {
        etiqueta: 'Reporte Mensual',
        descripcion: 'Excel (.xlsx)',
        url: `${urlApi('/v1/export/reporte-mensual')}?${consulta}`,
        nombre: 'avisa_reporte_mensual.xlsx',
      },
    ];
  });

  /** `?ver=anulados`: la tabla muestra la papelera y el calendario no aplica. */
  readonly verPapelera = computed(() => this.filtros().ver === 'anulados');

  /** El calendario no existe para registros anulados. */
  readonly vistaCalendario = computed(() => !this.verPapelera() && this.modo() === 'calendario');



  /** La pestaña de estadísticas agrega el conjunto; tampoco lista la papelera. */
  readonly vistaEstadisticas = computed(
    () => !this.verPapelera() && this.modo() === 'estadisticas',
  );

  /** Tablero político: pestaña visible para Alta Dirección, Dirección, sectorista y admin. */
  readonly vistaTablero = computed(
    () => !this.verPapelera() && this.modo() === 'tablero' && this.puedeVerTablero(),
  );


  /**
   * Rejilla del mes visible, de lunes a domingo. Incluye los días de los meses
   * vecinos que completan la primera y la última semana, para que el rango
   * consultado y lo dibujado coincidan.
   */
  private readonly rejilla = computed(() => {
    const { anio, mes } = this.mesVisible();
    const primero = new Date(Date.UTC(anio, mes - 1, 1));
    const inicio = new Date(primero.getTime() - ((primero.getUTCDay() + 6) % 7) * MS_DIA);
    const ultimo = new Date(Date.UTC(anio, mes, 0));
    const fin = new Date(ultimo.getTime() + (6 - ((ultimo.getUTCDay() + 6) % 7)) * MS_DIA);
    return { inicio, fin, desde: isoDia(inicio), hasta: isoDia(fin) };
  });

  private readonly recurso = consulta<Coleccion<Compromiso>>({
    fuente: () => {
      const filtros = this.filtros();
      return urlConParametros(urlApi('/v1/commitments'), {
        ...paramsDePagina({ pagina: filtros.pagina, tamano: filtros.tamano }),
        anulados: filtros.ver === 'anulados' ? 'true' : '',
        q: filtros.q,
        estado: filtros.estado,
        tipo: filtros.tipo,
        mesa: filtros.mesa,
        nivelGobierno: filtros.nivelGobierno,
        atiendeGenero: filtros.atiendeGenero,
        unidad: filtros.unidad,
        region: filtros.region,
        regiones: filtros.regiones,
        tematica: filtros.tematica,
        tab: filtros.tab,
        origen: filtros.origen,
        priorizado: filtros.priorizado,
        estadoSeguimiento: filtros.estadoSeguimiento,
        climaSocial: filtros.climaSocial,
        alertaActualizacion: filtros.alertaActualizacion,
        respaldoDirectivo: filtros.respaldoDirectivo,
        bloqueoCronico: filtros.bloqueoCronico,
        cumplidoEnPapel: filtros.cumplidoEnPapel,
        riesgoPolitico: filtros.riesgoPolitico,
        legitimidad: filtros.legitimidad,
        riesgoRecurrencia: filtros.riesgoRecurrencia,
        expectativaConfianza: filtros.expectativaConfianza,
        percepcionActores: filtros.percepcionActores,
        sort: filtros.sort,
        // «Vencidos» es el mismo corte que usa el semáforo de la fila:
        // vencimiento efectivo anterior a hoy (la API compara <= hasta).
        vencimiento_hasta: filtros.vencidos ? isoAyer() : '',
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos.map(aCompromiso),
      } satisfies Coleccion<Compromiso>;
    },
  });

  readonly compromisos = computed(() => this.recurso.valor()?.elementos ?? []);
  readonly total = computed(() => this.recurso.valor()?.total ?? 0);
  readonly estado = this.recurso.estado;
  readonly error = this.recurso.error;
  readonly rango = computed(() => {
    const valor = this.recurso.valor();
    return valor ? rangoPagina(valor) : { desde: 0, hasta: 0 };
  });

  readonly resumenTabla = computed(() => {
    const rango = this.rango();
    return `${this.total()} compromisos · ${rango.desde}–${rango.hasta} · el vencimiento manual prevalece sobre el derivado del próximo hito.`;
  });

  /** Pie de la papelera: sólo lo que devuelve la API, sin estimar nada. */
  readonly resumenPapelera = computed(() => {
    const rango = this.rango();
    return `${this.total()} compromisos anulados · ${rango.desde}–${rango.hasta}`;
  });

  /**
   * Mesas de diálogo para el filtro. La petición es independiente del listado:
   * si falla o vuelve vacía, `mesas()` queda vacío, la plantilla oculta el
   * selector y la vista sigue funcionando sin él.
   */
  private readonly recursoMesas = consulta<Mesa[]>({
    fuente: () => urlConParametros(urlApi('/v1/mesas'), { tamano: 100 }),
    esquema: (bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aMesa),
  });

  readonly mesas = computed(() => this.recursoMesas.valor() ?? []);


  /**
   * El calendario no pagina de 25 en 25: pide el rango completo de la rejilla
   * (con los filtros activos) y se queda con el tope de la API. `total` avisa
   * si se cortó.
   */
  private readonly recursoCalendario = consulta<Coleccion<Compromiso>>({
    fuente: () => {
      if (!this.vistaCalendario()) return null;

      const filtros = this.filtros();
      const rango = this.rejilla();

      return urlConParametros(urlApi('/v1/commitments'), {
        ...paramsDePagina({ pagina: 1, tamano: TAMANO_CALENDARIO }),
        vencimiento_desde: rango.desde,
        vencimiento_hasta: rango.hasta,
        q: filtros.q,
        estado: filtros.estado,
        tipo: filtros.tipo,
        mesa: filtros.mesa,
        nivelGobierno: filtros.nivelGobierno,
        atiendeGenero: filtros.atiendeGenero,
        unidad: filtros.unidad,
        region: filtros.region,
        regiones: filtros.regiones,
        tematica: filtros.tematica,
        tab: filtros.tab,
        origen: filtros.origen,
        priorizado: filtros.priorizado,
        estadoSeguimiento: filtros.estadoSeguimiento,
        climaSocial: filtros.climaSocial,
        alertaActualizacion: filtros.alertaActualizacion,
        respaldoDirectivo: filtros.respaldoDirectivo,
        bloqueoCronico: filtros.bloqueoCronico,
        cumplidoEnPapel: filtros.cumplidoEnPapel,
        riesgoPolitico: filtros.riesgoPolitico,
        legitimidad: filtros.legitimidad,
        riesgoRecurrencia: filtros.riesgoRecurrencia,
        expectativaConfianza: filtros.expectativaConfianza,
        percepcionActores: filtros.percepcionActores,
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos.map(aCompromiso),
      } satisfies Coleccion<Compromiso>;
    },
  });

  readonly compromisosCalendario = computed(() => this.recursoCalendario.valor()?.elementos ?? []);
  readonly totalCalendario = computed(() => this.recursoCalendario.valor()?.total ?? 0);
  readonly estadoCalendario = this.recursoCalendario.estado;
  readonly errorCalendario = this.recursoCalendario.error;


  readonly maxPastillas = MAX_PASTILLAS;
  readonly diasSemana = DIAS_SEMANA;

  readonly calendario = computed<Calendario>(() => {
    const { anio, mes } = this.mesVisible();
    const rejilla = this.rejilla();
    const hoy = isoHoy();
    const expandidos = this.diasExpandidos();

    const porFecha = new Map<string, CompromisoDia[]>();
    for (const compromiso of this.compromisosCalendario()) {
      const { fecha } = resolverVencimiento(compromiso);
      if (!fecha) continue;

      const clave = fecha.slice(0, 10);
      const plazo = this.plazoDe(compromiso);
      const caso = compromiso.casoCodigo ? `caso ${compromiso.casoCodigo}` : 'sin caso asociado';
      const item: CompromisoDia = {
        compromiso,
        plazo,
        etiqueta: `Compromiso ${compromiso.codigo}, ${caso}, vence el ${formatearFecha(
          clave,
        )}: ${plazo.texto}. ${compromiso.accion}`,
      };

      const lista = porFecha.get(clave);
      if (lista) lista.push(item);
      else porFecha.set(clave, [item]);
    }

    const totalDias = Math.round((rejilla.fin.getTime() - rejilla.inicio.getTime()) / MS_DIA) + 1;
    const dias: DiaCalendario[] = [];
    let totalMes = 0;

    for (let i = 0; i < totalDias; i += 1) {
      const fecha = new Date(rejilla.inicio.getTime() + i * MS_DIA);
      const clave = isoDia(fecha);
      const delMes = fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1;
      const items = porFecha.get(clave) ?? [];
      if (delMes) totalMes += items.length;

      const expandido = expandidos.has(clave);
      const visibles = expandido ? items : items.slice(0, MAX_PASTILLAS);
      const nombreFecha = `${fecha.getUTCDate()} de ${MESES[
        fecha.getUTCMonth()
      ].toLowerCase()} de ${fecha.getUTCFullYear()}`;
      const cuenta =
        items.length === 0
          ? 'sin compromisos'
          : items.length === 1
            ? '1 compromiso'
            : `${items.length} compromisos`;

      dias.push({
        fecha: clave,
        dia: fecha.getUTCDate(),
        delMes,
        esHoy: clave === hoy,
        nombreFecha,
        etiqueta: `${delMes ? 'Día ' : ''}${nombreFecha}, ${cuenta}`,
        visibles,
        restantes: Math.max(0, items.length - MAX_PASTILLAS),
        expandido,
        total: items.length,
      });
    }

    return {
      titulo: `${MESES[mes - 1]} ${anio}`,
      dias,
      totalMes,
      truncado: this.totalCalendario() > this.compromisosCalendario().length,
      desde: rejilla.desde,
      hasta: rejilla.hasta,
    };
  });

  /** Filas de la tabla: siempre bloques de siete días. */
  readonly semanas = computed(() => {
    const dias = this.calendario().dias;
    const semanas: DiaCalendario[][] = [];
    for (let i = 0; i < dias.length; i += 7) {
      semanas.push(dias.slice(i, i + 7));
    }
    return semanas;
  });

  private temporizador?: ReturnType<typeof setTimeout>;

  buscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      void this.actualizar({ q: valor, pagina: 1 });
    }, 300);
  }

  /** Abre o cierra el panel de filtros adicionales de la barra. */
  alternarBusquedaAvanzada(evento: MouseEvent): void {
    evento.stopPropagation();
    if (this.busquedaAvanzadaAbierta()) {
      this.cerrarBusquedaAvanzada(true);
      return;
    }
    this.busquedaAvanzadaAbierta.set(true);
    this.escucharBusquedaAvanzada(true);
  }

  cerrarBusquedaAvanzada(enfocar = false): void {
    if (!this.busquedaAvanzadaAbierta()) return;
    this.escucharBusquedaAvanzada(false);
    this.busquedaAvanzadaAbierta.set(false);
    if (enfocar) this.botonBusquedaAvanzada()?.nativeElement.focus();
  }

  private readonly cerrarAvanzadaFuera = (evento: MouseEvent): void => {
    const destino = evento.target as Node | null;
    const barra = this.filtrosBarra()?.nativeElement;
    if (!destino || !barra || !barra.contains(destino)) this.cerrarBusquedaAvanzada();
  };

  private readonly cerrarAvanzadaTecla = (evento: KeyboardEvent): void => {
    if (evento.key !== 'Escape') return;
    evento.stopPropagation();
    this.cerrarBusquedaAvanzada(true);
  };

  private escucharBusquedaAvanzada(activo: boolean): void {
    if (activo) {
      document.addEventListener('click', this.cerrarAvanzadaFuera);
      document.addEventListener('keydown', this.cerrarAvanzadaTecla);
      return;
    }
    document.removeEventListener('click', this.cerrarAvanzadaFuera);
    document.removeEventListener('keydown', this.cerrarAvanzadaTecla);
  }

  filtrarEstado(evento: Event): void {
    // Elegir un estado a mano descarta el corte de «vencidos» de la franja.
    void this.actualizar({ estado: this.valorDe(evento), vencidos: false, pagina: 1 });
  }

  filtrarTipo(evento: Event): void {
    void this.actualizar({ tipo: this.valorDe(evento), pagina: 1 });
  }

  filtrarMesa(evento: Event): void {
    void this.actualizar({ mesa: this.valorDe(evento), pagina: 1 });
  }

  filtrarRegion(evento: Event): void {
    const valor = this.valorDe(evento);
    if (valor === '__multi__') return;
    if (valor === '__ambito__') {
      void this.actualizar({ region: '', regiones: '', pagina: 1 });
      return;
    }
    if (valor === '') {
      void this.actualizar({ region: '', regiones: 'todos', pagina: 1 });
      return;
    }
    void this.actualizar({ region: valor, regiones: '', pagina: 1 });
  }

  filtrarTematica(evento: Event): void {
    void this.actualizar({ tematica: this.valorDe(evento), pagina: 1 });
  }

  filtrarOrigen(evento: Event): void {
    void this.actualizar({ origen: this.valorDe(evento), pagina: 1 });
  }

  filtrarPriorizado(evento: Event): void {
    void this.actualizar({ priorizado: this.valorDe(evento), pagina: 1 });
  }

  filtrarUnidad(evento: Event): void {
    void this.actualizar({ unidad: this.valorDe(evento), pagina: 1 });
  }

  filtrarEstadoSeguimiento(evento: Event): void {
    void this.actualizar({ estadoSeguimiento: this.valorDe(evento), pagina: 1 });
  }

  filtrarClima(evento: Event): void {
    void this.actualizar({ climaSocial: this.valorDe(evento), pagina: 1 });
  }

  filtrarAlerta(evento: Event): void {
    void this.actualizar({ alertaActualizacion: this.valorDe(evento), pagina: 1 });
  }

  filtrarCadencia(evento: Event): void {
    void this.actualizar({ cadencia: this.valorDe(evento), pagina: 1 });
  }

  filtrarRespaldo(evento: Event): void {
    void this.actualizar({ respaldoDirectivo: this.valorDe(evento), pagina: 1 });
  }

  filtrarBloqueoCronico(evento: Event): void {
    void this.actualizar({ bloqueoCronico: this.valorDe(evento), pagina: 1 });
  }

  filtrarCumplidoEnPapel(evento: Event): void {
    void this.actualizar({ cumplidoEnPapel: this.valorDe(evento), pagina: 1 });
  }

  filtrarRiesgoPolitico(evento: Event): void {
    void this.actualizar({ riesgoPolitico: this.valorDe(evento), pagina: 1 });
  }

  filtrarLegitimidad(evento: Event): void {
    void this.actualizar({ legitimidad: this.valorDe(evento), pagina: 1 });
  }

  filtrarRiesgoRecurrencia(evento: Event): void {
    void this.actualizar({ riesgoRecurrencia: this.valorDe(evento), pagina: 1 });
  }

  filtrarExpectativa(evento: Event): void {
    void this.actualizar({ expectativaConfianza: this.valorDe(evento), pagina: 1 });
  }

  filtrarPercepcion(evento: Event): void {
    void this.actualizar({ percepcionActores: this.valorDe(evento), pagina: 1 });
  }

  readonly etiquetaEstadoSeg = etiquetaEstadoSeguimiento;
  readonly etiquetaClimaSeg = etiquetaClima;
  readonly claseEstadoSeg = claseEstadoSeguimiento;

  /**
   * Rótulo del badge de estado: usa las mismas categorías que la franja de
   * resumen (pendiente / vencido / cumplido / desestimado). «Sin información»
   * no pinta badge.
   */
  etiquetaEstadoBadge(estado: EstadoSeguimiento): string {
    switch (estado) {
      case 'en_proceso':
        return 'Pendiente';
      case 'incumplido':
        return 'Vencido';
      case 'cumplido':
        return 'Cumplido';
      case 'desestimado':
        return 'Desestimado';
      default:
        return '';
    }
  }

  /**
   * «Actualizado» sólo aplica a compromisos vigentes (en proceso o vencido).
   * Para el resto queda vacío. En vigentes: «Sí» si no hay alerta de cadencia
   * vencida y «No» si la hay.
   */
  actualizadoTexto(compromiso: Compromiso): string {
    const vigente =
      compromiso.estadoSeguimiento === 'en_proceso' ||
      compromiso.estadoSeguimiento === 'incumplido';
    if (!vigente) return '';
    return compromiso.alertaActualizacion ? 'No' : 'Sí';
  }

  actualizadoClase(compromiso: Compromiso): string {
    const texto = this.actualizadoTexto(compromiso);
    if (texto === 'Sí') return 'actualizado-si';
    if (texto === 'No') return 'actualizado-no';
    return '';
  }

  /** Acciones del menú hamburguesa de una fila, según permisos. */
  accionesFila(compromiso: Compromiso): readonly AccionMenuCompromiso[] {
    const acciones: AccionMenuCompromiso[] = [
      { id: 'ver', etiqueta: 'Ver registro', seccion: 'Registro' },
    ];
    if (this.puedeEditarCompromiso(compromiso)) {
      acciones.push({ id: 'editar', etiqueta: 'Edición', seccion: 'Registro' });
    }
    if (this.extEnlacesExternos()) {
      acciones.push({ id: 'compartir', etiqueta: 'Compartir', seccion: 'Otras acciones' });
    }
    return acciones;
  }

  puedeEditarCompromiso(compromiso: Compromiso): boolean {
    return (
      this.puedeRegistrar() && this.capacidades.puedeModificar(compromiso.clasificacion)
    );
  }

  accionFila(compromiso: Compromiso, id: IdAccionCompromiso): void {
    switch (id) {
      case 'ver':
        this.abrir(compromiso);
        break;
      case 'editar':
        this.abrirEdicion(compromiso);
        break;
      case 'compartir':
        this.abrirCompartir(compromiso);
        break;
    }
  }

  /** Abre el panel y lleva la vista a la sección de actualización. */
  abrirEdicion(compromiso: Compromiso): void {
    if (!this.puedeEditarCompromiso(compromiso)) return;
    this.abrir(compromiso);
    setTimeout(() => {
      document
        .querySelector('.act-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  }
  readonly claseClimaSeg = claseClima;
  readonly etiquetaRespaldo = etiquetaRespaldoDirectivo;
  readonly claseRespaldo = claseRespaldoDirectivo;
  readonly etiquetaLegitimidad = etiquetaLegitimidad;
  readonly claseLegitimidad = claseLegitimidad;
  readonly etiquetaRiesgo = etiquetaRiesgoNivel;
  readonly claseRiesgo = claseRiesgoNivel;
  readonly etiquetaExpectativa = etiquetaExpectativaConfianza;
  readonly claseExpectativa = claseExpectativaConfianza;
  readonly etiquetaPercepcion = etiquetaPercepcionActores;
  readonly clasePercepcion = clasePercepcionActores;

  cambiarTab(tab: string): void {
    void this.actualizar({ tab, pagina: 1 });
  }

  abrirCompartir(compromiso?: Compromiso): void {
    this.compartirCompromisos.set(compromiso ? [compromiso.id] : []);
    this.compartirAbierto.set(true);
  }

  /** Comparte un formulario sólo con los compromisos marcados en la tabla. */
  abrirCompartirSeleccion(): void {
    const ids = this.seleccion.lista();
    if (ids.length === 0) return;
    this.compartirCompromisos.set(ids);
    this.compartirAbierto.set(true);
  }

  cerrarCompartir(): void {
    this.compartirAbierto.set(false);
    this.compartirCompromisos.set([]);
  }

  /** Estado del compromiso en el modelo de cuatro estados. */
  estadoCuatro(compromiso: Compromiso): string {
    return etiquetaEstadoCuatro(estadoCuatroDe(compromiso));
  }

  /** Porcentaje de avance: cumplidos ÷ hitos no desestimados × 100. */
  progreso(compromiso: Compromiso): number {
    return progresoHitosDe(compromiso.hitos);
  }

  /** Cantidad de hitos vencidos del compromiso. */
  hitosVencidos(compromiso: Compromiso): number {
    return hitosVencidosDe(compromiso.hitos);
  }

  /** Quita el filtro de oficina que pudo llegar desde el ranking de la franja. */
  quitarUnidad(): void {
    void this.actualizar({ unidad: '', pagina: 1 });
  }

  cambiarPagina(pagina: number): void {
    void this.actualizar({ pagina });
  }

  cambiarTamano(tamano: number): void {
    void this.actualizar({ tamano, pagina: 1 });
  }

  cambiarModo(modo: ModoVista): void {
    this.modo.set(modo);
    // La selección sólo existe en la tabla; al salir de ella no debe quedar
    // una barra de acciones ni el botón de compartir apuntando a filas ocultas.
    if (modo !== 'tabla') this.seleccion.limpiar();
    const cambios: Partial<FiltrosCompromisos> = {};
    // «Vencidos» sólo filtra las vistas que listan la tabla; en calendario o
    // indicadores no aplica.
    if (modo !== 'tabla' && this.filtros().vencidos) {
      cambios.vencidos = false;
    }
    if (Object.keys(cambios).length > 0) void this.actualizar(cambios);
  }

  /** Cambia entre activos y papelera; reinicia a la primera página. */
  cambiarVer(ver: VerRegistros): void {
    this.cerrarPanel();
    this.cerrarAlta();
    this.cerrarAnulacion();
    this.seleccion.limpiar();
    // La papelera oculta la franja: no puede quedar un filtro de vencidos invisible.
    void this.actualizar({ ver, vencidos: false, pagina: 1 });
  }

  mesAnterior(): void {
    this.desplazarMes(-1);
  }

  mesSiguiente(): void {
    this.desplazarMes(1);
  }

  irAHoy(): void {
    const hoy = new Date();
    this.mesVisible.set({ anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 });
    this.diasExpandidos.set(new Set());
  }

  alternarDia(fecha: string): void {
    this.diasExpandidos.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(fecha)) siguiente.delete(fecha);
      else siguiente.add(fecha);
      return siguiente;
    });
  }

  recargarCalendario(): void {
    this.recursoCalendario.recargar();
  }


  limpiar(): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      // `ver` no es un filtro: se conserva la pestaña (activos o papelera).
      queryParams: { ver: this.verPapelera() ? 'anulados' : null },
      replaceUrl: true,
    });
  }

  recargar(): void {
    this.recurso.recargar();
  }

  alAnularLote(cantidad: number): void {
    this.seleccion.limpiar();
    this.avisoAnulacion.set(
      cantidad === 1 ? '1 registro anulado.' : `${cantidad} registros anulados.`,
    );
    this.alActualizar();
  }

  alFallarExportacion(mensaje: string): void {
    this.exportarError.set(mensaje);
  }

  abrir(compromiso: Compromiso): void {
    this.cerrarAlta();
    this.seleccionado.set(compromiso);
  }

  cerrarPanel(): void {
    this.seleccionado.set(null);
    this.aperturaEnCurso = null;
    // El enlace directo ya cumplió su función al abrir el panel: se limpia sin
    // dejar una entrada más en el historial.
    if (this.ruta.snapshot.queryParamMap.has('abrir')) {
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { abrir: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  constructor() {
    // Una navegación de filtro pendiente no debe ejecutarse tras salir.
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.temporizador);
      this.escucharBusquedaAvanzada(false);
    });

    effect(() => {
      if (this.registroSolicitado() !== 'compromiso') return;
      this.abrirAlta();
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { registrar: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    effect(() => {
      const referencia = this.compromisoSolicitado();
      if (!referencia) {
        // Cerrado el panel, un nuevo enlace con la misma referencia debe volver
        // a resolverla.
        this.aperturaEnCurso = null;
        return;
      }
      if (referencia === this.aperturaEnCurso) return;
      this.aperturaEnCurso = referencia;
      this.abrirPorReferencia(referencia);
    });

    void this.flags.cargar();
  }

  /**
   * Resuelve `?abrir=` contra `GET /v1/commitments/{id}`. Se abre aunque el
   * compromiso no esté en la página visible: la referencia manda, no la tabla.
   * Si el registro se anuló, la API responde 404 y se avisa sin abrir nada.
   */
  private abrirPorReferencia(referencia: string): void {
    this.errorApertura.set(null);
    this.http.get<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(referencia)}`)).subscribe({
      next: (bruto) => {
        // Si mientras cargaba se cerró o cambió el enlace, no se abre nada.
        if (this.compromisoSolicitado() !== referencia) return;
        const compromiso = aDetalleCompromiso(bruto).compromiso;
        if (!compromiso.id) {
          this.errorApertura.set('El compromiso solicitado no está disponible.');
          return;
        }
        this.cerrarAnulacion();
        this.abrir(compromiso);
      },
      error: (fallo: unknown) => {
        this.aperturaEnCurso = null;
        this.errorApertura.set(aErrorApi(fallo).message);
      },
    });
  }

  /** Reintenta el enlace directo sin recargar la página ni perder el parámetro. */
  reintentarApertura(): void {
    const referencia = this.compromisoSolicitado();
    if (!referencia) return;
    this.aperturaEnCurso = referencia;
    this.abrirPorReferencia(referencia);
  }

  abrirAlta(): void {
    if (!this.puedeRegistrar()) return;
    this.cerrarPanel();
    this.cerrarAnulacion();
    this.avisoCreacion.set(null);
    this.altaAbierta.set(true);
  }

  cerrarAlta(): void {
    this.altaAbierta.set(false);
  }

  /** Tras el `POST` correcto: cierra el panel, recarga el listado y avisa. */
  alCrear(): void {
    this.altaAbierta.set(false);
    this.avisoCreacion.set('Compromiso registrado.');
    if (this.verPapelera()) {
      void this.actualizar({ ver: 'activos', pagina: 1 });
      return;
    }
    this.alActualizar();
  }


  alActualizar(): void {
    this.recurso.recargar();
    if (this.vistaCalendario()) this.recursoCalendario.recargar();
  }

  /** Anular exige el privilegio de anulación y escritura sobre la clasificación. */
  puedeAnular(compromiso: Compromiso): boolean {
    return (
      this.capacidades.puedeEliminar() && this.capacidades.puedeModificar(compromiso.clasificacion)
    );
  }

  abrirAnulacion(compromiso: Compromiso): void {
    if (!compromiso.id || !this.puedeAnular(compromiso)) return;
    this.errorAnulacion.set(null);
    this.avisoAnulacion.set(null);
    // El panel del compromiso y el de anulación escuchan Escape en `document`:
    // se deja abierto uno solo.
    this.cerrarPanel();
    this.modoAnulacion.set('anular');
    this.compromisoAnulacion.set(compromiso);
  }

  /**
   * Restaurar desde la papelera: no pide motivo. No se abre el panel de detalle
   * porque `GET /v1/commitments/{id}` responde 404 mientras el registro está
   * anulado; la acción vive en la propia fila.
   */
  abrirRestauracion(compromiso: Compromiso): void {
    if (!compromiso.id || !this.puedeVerPapelera()) return;
    this.errorAnulacion.set(null);
    this.avisoAnulacion.set(null);
    this.cerrarPanel();
    this.modoAnulacion.set('restaurar');
    this.compromisoAnulacion.set(compromiso);
  }

  cerrarAnulacion(): void {
    this.compromisoAnulacion.set(null);
    this.errorAnulacion.set(null);
  }

  /**
   * `DELETE /v1/commitments/{id}` con `{ motivo }` es la anulación lógica: la fila
   * deja de devolverse y sus hitos caen en cascada. Restaurar no lleva cuerpo.
   *
   * Al terminar se recarga el listado: no hay navegación, así que los filtros y
   * la página que viven en la URL se conservan.
   */
  confirmarAnulacion(resultado: ResultadoAnulacion): void {
    const compromiso = this.compromisoAnulacion();
    if (!compromiso?.id) return;

    const anular = resultado.modo === 'anular';
    const motivo = (resultado.motivo ?? '').trim();
    if (anular && !motivo) return;

    const id = encodeURIComponent(compromiso.id);
    const peticion = anular
      ? this.http.delete<unknown>(urlApi(`/v1/commitments/${id}`), { body: { motivo } })
      : this.http.post<unknown>(urlApi(`/v1/commitments/${id}/restaurar`), null);

    this.enviandoAnulacion.set(true);
    this.errorAnulacion.set(null);

    peticion.subscribe({
      next: () => {
        this.enviandoAnulacion.set(false);
        this.compromisoAnulacion.set(null);
        this.avisoAnulacion.set(
          anular
            ? `Compromiso ${compromiso.codigo} anulado. Sus hitos quedaron anulados en cascada.`
            : `Compromiso ${compromiso.codigo} restaurado.`,
        );
        this.alActualizar();
      },
      error: (fallo: unknown) => {
        this.enviandoAnulacion.set(false);
        this.errorAnulacion.set(aErrorApi(fallo).message);
      },
    });
  }

  /**
   * Traduce la situación de la tabla al vocabulario del calendario, sin
   * cambiar la regla: `situacionDe` sigue decidiendo vencido / por vencer.
   */
  private plazoDe(compromiso: Compromiso): PlazoCompromiso {
    const { clase } = situacionDe(compromiso);
    if (clase === 'due-vencido') return { texto: 'Vencido', clase };
    if (clase === 'due-por-vencer') return { texto: 'Por vencer', clase };
    if (clase === 'due-en-plazo') return { texto: 'Vigente', clase };
    return { texto: 'Sin fecha', clase };
  }

  private desplazarMes(delta: number): void {
    const { anio, mes } = this.mesVisible();
    const indice = anio * 12 + (mes - 1) + delta;
    const siguienteAnio = Math.floor(indice / 12);
    const siguienteMes = (indice % 12) + 1;
    this.mesVisible.set({ anio: siguienteAnio, mes: siguienteMes });
    this.diasExpandidos.set(new Set());
  }

  vencimiento(compromiso: Compromiso): ResolucionVencimiento {
    return resolverVencimiento(compromiso);
  }

  /** Semáforo de la fila: vencido, por vencer, en plazo o sin fecha. */
  situacion(compromiso: Compromiso): Situacion {
    return situacionDe(compromiso);
  }

  /**
   * Hitos de la franja, en orden de fecha. Los que no tienen fecha tipada (por
   * ejemplo «Julio 2026») van al final, ordenados por código.
   */
  hitosOrdenados(compromiso: Compromiso): Hito[] {
    return [...compromiso.hitos].sort((izquierda, derecha) => {
      const fechaIzquierda = izquierda.fecha ?? '';
      const fechaDerecha = derecha.fecha ?? '';
      if (fechaIzquierda && fechaDerecha && fechaIzquierda !== fechaDerecha) {
        return fechaIzquierda < fechaDerecha ? -1 : 1;
      }
      if (fechaIzquierda && !fechaDerecha) return -1;
      if (!fechaIzquierda && fechaDerecha) return 1;
      return (izquierda.codigo ?? '').localeCompare(derecha.codigo ?? '', 'es');
    });
  }

  /** Vencido es fecha planificada pasada en un hito que todavía no es terminal. */
  hitoVencido(hito: Hito): boolean {
    if (!hito.fecha || hito.terminal) return false;
    return hito.fecha.slice(0, 10) < isoHoy();
  }

  /** Clases del punto: base de `status-dot`, color por estado y anillo si venció. */
  clasesHito(hito: Hito): string {
    const clases = ['hito-punto', 'status-dot', this.claseEstadoHito(hito.estado)];
    if (this.hitoVencido(hito)) clases.push('hito-vencido');
    return clases.join(' ');
  }

  /** Texto accesible de la franja: estado y fecha de cada hito, en orden. */
  resumenHitos(compromiso: Compromiso): string {
    const hitos = this.hitosOrdenados(compromiso);
    const partes = hitos.map((hito) => {
      const fecha = hito.fecha ? this.fechaTexto(hito.fecha) : hito.fechaTexto || 'sin fecha';
      return `${hito.estado} (${fecha})${this.hitoVencido(hito) ? ', vencido' : ''}`;
    });
    return `Hitos: ${partes.join('; ')}`;
  }

  private claseEstadoHito(estado: EstadoHito): string {
    if (estado === 'En ejecución') return 'hito-ejecucion';
    if (estado === 'Paralizado') return 'hito-paralizado';
    if (estado === 'Cumplido') return 'hito-cumplido';
    if (estado === 'Desestimado') return 'hito-desestimado';
    return 'hito-registrado';
  }

  /**
   * Estado de cumplimiento derivado para la matriz del Anexo 14: misma regla
   * que la versión ampliada (`estadoCumplimientoDe`).
   */
  estadoCumplimiento(compromiso: Compromiso): EstadoCumplimiento {
    return estadoCumplimientoDe(compromiso);
  }


  /**
   * Avance del Anexo 14: hitos cumplidos sobre hitos registrados del
   * compromiso. Sin hitos no se estima nada: se declara «Sin hitos».
   */
  avanceTexto(compromiso: Compromiso): string {
    const total = compromiso.hitos.length;
    if (total === 0) return 'Sin hitos';
    const cumplidos = compromiso.hitos.filter((hito) => hito.estado === 'Cumplido').length;
    return `${cumplidos}/${total} hitos cumplidos`;
  }


  origenTexto(origen: OrigenVencimiento): string {
    if (origen === 'manual') return 'Fecha manual';
    if (origen === 'hito') return 'Derivada del próximo hito';
    return 'Sin fecha';
  }

  fechaTexto(valor: string | null | undefined): string {
    return formatearFecha(valor);
  }

  /** Texto visible del punto focal en la tabla: nombre resuelto o texto libre. */
  puntoFocalTexto(compromiso: Compromiso): string {
    return etiquetaPuntoFocal(compromiso);
  }

  /**
   * `title` completo de la celda «Caso / Espacio de diálogo»: código de mesa,
   * título una sola vez y código del caso espejo `MD-…` como referencia.
   */
  tituloCeldaCaso(compromiso: Compromiso): string {
    if (compromiso.mesaCodigo) {
      return [
        compromiso.mesaCodigo,
        compromiso.mesaTitulo ?? compromiso.casoTitulo,
        compromiso.casoCodigo,
      ]
        .filter((parte): parte is string => Boolean(parte))
        .join(' · ');
    }
    return compromiso.casoTitulo || compromiso.casoCodigo || 'Sin caso asociado';
  }

  /** Resumen de los hitos para la columna «Estado de hitos / validación». */
  hitosTexto(compromiso: Compromiso): string {
    return avanceHitosDe(compromiso.hitos);
  }

  /** Un medio de verificación es enlace si empieza por http(s). */
  esEnlace(valor: string | null | undefined): boolean {
    return typeof valor === 'string' && /^https?:\/\//i.test(valor.trim());
  }

  fechaHoraTexto(valor: string | null | undefined): string {
    return formatearFechaHora(valor);
  }

  private valorDe(evento: Event): string {
    return (evento.target as HTMLSelectElement).value;
  }

  private actualizar(cambios: Partial<FiltrosCompromisos>): void {
    const siguiente = { ...this.filtros(), ...cambios };
    const regionUrl = this.ruta.snapshot.queryParamMap.get('region');
    const regionesUrl = this.ruta.snapshot.queryParamMap.get('regiones');

    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {
        q: siguiente.q || null,
        pagina: siguiente.pagina > 1 ? siguiente.pagina : null,
        tamano: siguiente.tamano !== TAMANO_PAGINA ? siguiente.tamano : null,
        estado: siguiente.estado || null,
        tipo: siguiente.tipo || null,
        mesa: siguiente.mesa || null,
        nivelGobierno: siguiente.nivelGobierno || null,
        atiendeGenero: siguiente.atiendeGenero || null,
        unidad: siguiente.unidad || null,
        region:
          cambios.region !== undefined ? siguiente.region || null : regionUrl,
        regiones:
          cambios.regiones !== undefined ? siguiente.regiones || null : regionesUrl,
        tematica: siguiente.tematica || null,
        tab: siguiente.tab || null,
        origen: siguiente.origen || null,
        priorizado: siguiente.priorizado || null,
        estadoSeguimiento: siguiente.estadoSeguimiento || null,
        climaSocial: siguiente.climaSocial || null,
        alertaActualizacion: siguiente.alertaActualizacion || null,
        respaldoDirectivo: siguiente.respaldoDirectivo || null,
        bloqueoCronico: siguiente.bloqueoCronico || null,
        cumplidoEnPapel: siguiente.cumplidoEnPapel || null,
        riesgoPolitico: siguiente.riesgoPolitico || null,
        legitimidad: siguiente.legitimidad || null,
        riesgoRecurrencia: siguiente.riesgoRecurrencia || null,
        expectativaConfianza: siguiente.expectativaConfianza || null,
        percepcionActores: siguiente.percepcionActores || null,
        cadencia: siguiente.cadencia || null,
        vencidos: siguiente.vencidos ? '1' : null,
        ver: siguiente.ver === 'anulados' ? 'anulados' : null,
        sort: siguiente.sort || null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
