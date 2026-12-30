import { HttpClient } from '@angular/common/http';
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
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';

import {
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import {
  ActorPanelAltaComponent,
} from '../directorio/actor-panel-alta.component';
import {
  aActorDirectorio,
  type ActorDirectorio,
} from '../directorio/directorio.mapeo';
import {
  TerritorioBuscadorComponent,
  type OpcionTerritorio,
} from '../../shared/ui/territorio-buscador.component';
import {
  aCaso,
  aDetalleCaso,
  esRegistro,
  leer,
  texto,
  type DemandaCaso,
} from '../../dominio/mapeo';
import { aReuniones } from '../resultados/resultados.mapeo';
import type { Caso } from '../../dominio/modelos';
import { BotonAccionComponent } from '../../shared/ui/boton-accion.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import {
  CampoInlineComponent,
  nuevoIdempotencyKey,
} from '../../shared/ui/campo-inline.component';
import { formatearFechaHora } from '../../shared/formato-fecha';
import { codigoHitoCorto, etiquetaHito as etiquetaHitoDe } from '../../shared/hito-texto';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
  incluirDetalleCompromiso,
} from '../../core/feature-flags/feature-flags.service';
import { CampoClasificacionComponent } from '../seguimiento/campos/campo-clasificacion.component';
import { CampoDescripcionesComponent } from '../seguimiento/campos/campo-descripciones.component';
import { CampoEstadoSeguimientoComponent } from '../seguimiento/campos/campo-estado-seguimiento.component';
import { CampoFuenteComponent } from '../seguimiento/campos/campo-fuente.component';
import { ClimaSocialSelectorComponent } from '../seguimiento/clima-social-selector.component';
import { ClimaReportesHistorialComponent } from './clima-reportes-historial.component';
import { EscalamientoModalComponent } from '../seguimiento/escalamiento-modal.component';
import { IaAltaComponent, type CamposIaAlta } from '../seguimiento/ia-alta.component';
import { PercepcionActoresComponent } from '../seguimiento/percepcion-actores.component';
import { RendicionCuentasComponent } from '../seguimiento/rendicion-cuentas.component';
import { SensemakingPanelComponent } from '../seguimiento/sensemaking-panel.component';
import { SesionMediacionComponent } from '../seguimiento/sesion-mediacion.component';
import { VinculoActoresComponent } from '../seguimiento/vinculo-actores.component';
import {
  CLIMAS_SOCIALES,
  ESTADOS_SEGUIMIENTO,
  FUENTES_TIPO,
  MADUREZ_PROBATORIA,
  esEstadoTerminal,
  etiquetaCadencia,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  requiereFuente,
  type ClimaSocial,
  type EstadoSeguimiento,
  type FuenteTipo,
  type HitoSeguimiento,
} from '../seguimiento/seguimiento.mapeo';
import {
  SeguimientoService,
  type CuerpoActualizacion,
} from '../seguimiento/seguimiento.service';
import {
  HistorialPuntosComponent,
  type ValorHistorial,
  type VersionHistorial,
} from './historial-puntos.component';
import { PanelEstadoService } from './panel-estado.service';
import { VinculosPanelComponent } from '../seguimiento/vinculos-panel.component';
import {
  ALCANCES,
  NIVELES_GOBIERNO,
  TIPOS_COMPROMISO,
  aCatalogosCompromiso,
  aCompromiso,
  aDetalleCompromiso,
  aEspacioDialogo,
  aHistorialCompromiso,
  avanceHitosDe,
  estadoCumplimientoDe,
  etiquetaDemandaVinculada,
  etiquetaFuente,
  etiquetaNivelGobierno,
  etiquetaPuntoFocal as etiquetaPuntoFocalDe,
  formatearFecha,
  formatearFechaLarga,
  fuenteDe,
  hitosVencidosDe,
  progresoHitosDe,
  resolverVencimiento,
  resumenValidacionHitos,
  situacionDe,
  type ActorVinculoDetalle,
  type CatalogosCompromiso,
  type Compromiso,
  type DetalleCompromiso,
  type EspacioDialogo,
  type EstadoCumplimiento,
  type EventoCompromiso,
  type FuenteCompromiso,
  type HistorialCompromiso,
  type OpcionCatalogo,
  type ResolucionVencimiento,
  type Situacion,
} from './compromiso.mapeo';

type DestinoCompromiso = 'caso' | 'reunion' | 'mesa';

export type ReunionOpcion = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string | null;
  casoId: string | null;
  casoCodigo: string | null;
  casoTitulo: string | null;
};

type FormularioCompromiso = {
  accion: string;
  descripcionInicial: string;
  fechaInicio: string;
  fechaVencimiento: string;
  tipo: string;
  clasificacionAlcance: string;
  formalVerbal: string;
  asumidoMinistro: boolean;
  nivelGobierno: string;
  estado: string;
  unidad: string;
  alcance: string;
  atiendeGenero: boolean;
  criteriosSmart: string;
  evidenciaUri: string;
  /** Demanda del caso elegido en el alta; obligatoria si el caso tiene demandas. */
  demandaId: string;
  /** Usuario del directorio elegido como punto focal; vacío si es texto libre. */
  puntoFocalUsuarioId: string;
  /** Nombre del punto focal: lo que se pinta y lo que viaja como texto libre. */
  puntoFocalTexto: string;
  /** Marca «Priorizado» editable sólo por la Dirección (migración 108). */
  priorizado: boolean;
  /** Extracción IA de alta que originó los campos aprobados (migración 117). */
  iaExtraccionId?: string | null;
  /** Campos aprobados desde la extracción IA al guardar el alta. */
  iaCamposAprobados?: string[];
};

/** Elección del Bloque 1: espacio existente o espacio nuevo. */
type ModoEspacio = 'nuevo' | 'existente';

type FormularioEspacio = {
  nombre: string;
  fechaSesion: string;
  tipoEspacio: string;
  nivelGobierno: string;
  alcance: string;
  region: string;
  provincia: string;
  distrito: string;
  distritoId: number | null;
  tipoDocumento: string;
  documentoNombre: string;
  documentoMime: string;
  documentoBase64: string;
};

function espacioVacio(): FormularioEspacio {
  return {
    nombre: '',
    fechaSesion: '',
    tipoEspacio: '',
    nivelGobierno: '',
    alcance: '',
    region: '',
    provincia: '',
    distrito: '',
    distritoId: null,
    tipoDocumento: '',
    documentoNombre: '',
    documentoMime: '',
    documentoBase64: '',
  };
}

/**
 * Valores de una versión de descripción: si inicial y actual coinciden o sólo
 * existe una, se muestra un único valor «Descripción actual».
 */
function valoresDescripcion(
  inicial: string | null | undefined,
  actual: string | null | undefined,
): readonly ValorHistorial[] {
  const textoInicial = (inicial ?? '').trim();
  const textoActual = (actual ?? '').trim();
  if (!textoInicial && !textoActual) {
    return [{ etiqueta: 'Descripción actual', valor: '—' }];
  }
  if (!textoInicial || !textoActual || textoInicial === textoActual) {
    return [{ etiqueta: 'Descripción actual', valor: textoActual || textoInicial }];
  }
  return [
    { etiqueta: 'Descripción inicial', valor: textoInicial },
    { etiqueta: 'Descripción actual', valor: textoActual },
  ];
}

/** Borrador de actor participante (Bloque 2). */
type BorradorActor = {
  actorId: string;
  nombre: string;
  institucion: string;
  cargo: string;
  rol: string;
  contacto: string;
  tipologias: string[];
};

function borradorActorVacio(): BorradorActor {
  return {
    actorId: '',
    nombre: '',
    institucion: '',
    cargo: '',
    rol: 'Integrante',
    contacto: '',
    tipologias: [],
  };
}


type ReporteAvance = {
  id: string;
  hitoId: string | null;
  hitoCodigo: string | null;
  hitoDescripcion: string | null;
  estadoReportado: string | null;
  comentario: string | null;
  reportadoPor: string | null;
  reportadoPorCargo: string | null;
  creadoEn: string | null;
};

function aReporteAvance(bruto: unknown): ReporteAvance | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto, ['id']) ?? '';
  if (!id) return null;
  return {
    id,
    hitoId: texto(bruto, ['hitoId', 'hito_id']),
    hitoCodigo: texto(bruto, ['hitoCodigo', 'hito_codigo']),
    hitoDescripcion: texto(bruto, ['hitoDescripcion', 'hito_descripcion']),
    estadoReportado: texto(bruto, ['estadoReportado', 'estado_reportado']),
    comentario: texto(bruto, ['comentario']),
    reportadoPor: texto(bruto, ['reportadoPor', 'reportado_por']),
    reportadoPorCargo: texto(bruto, ['reportadoPorCargo', 'reportado_por_cargo']),
    creadoEn: texto(bruto, ['creadoEn', 'creado_en', 'fecha']),
  };
}

function aReportesAvance(bruto: unknown): readonly ReporteAvance[] {
  if (!esRegistro(bruto)) return [];
  const crudos = leer(bruto, ['reportes']);
  if (!Array.isArray(crudos)) return [];
  return crudos
    .map(aReporteAvance)
    .filter((reporte): reporte is ReporteAvance => reporte !== null);
}

/** Un criterio SMART legible: rótulo deducido de la clave y valor en texto. */
type CriterioLegible = { clave: string; valor: string };

/** Caso elegido en el buscador de la cabecera del detalle. */
type CasoVinculo = {
  id: string;
  codigo: string;
  titulo: string;
  region: string | null;
};

/** Fila de la tabla de historial de clima social. */
type FilaClima = {
  fecha: string | null;
  version: number | null;
  clima: ClimaSocial | null;
  nota: string | null;
  estado: EstadoSeguimiento | null;
};

function formularioVacio(): FormularioCompromiso {
  return {
    accion: '',
    descripcionInicial: '',
    fechaInicio: '',
    fechaVencimiento: '',
    tipo: 'Articulación y gestión',
    clasificacionAlcance: '',
    formalVerbal: '',
    asumidoMinistro: false,
    nivelGobierno: '',
    estado: 'Vigente_Pendiente',
    unidad: '',
    alcance: '',
    atiendeGenero: false,
    criteriosSmart: '',
    evidenciaUri: '',
    demandaId: '',
    puntoFocalUsuarioId: '',
    puntoFocalTexto: '',
    priorizado: false,
  };
}

function leerValor(evento: Event): string {
  return (evento.target as HTMLInputElement | HTMLSelectElement).value;
}

/** Cabecera de relleno mientras no existe compromiso (modo alta). */
const COMPROMISO_VACIO: Compromiso = aCompromiso({});

@Component({
  selector: 'app-compromiso-panel',
  imports: [
    RouterLink,
    IconoComponent,
    BotonAccionComponent,
    AdjuntosPanelComponent,
    ActorPanelAltaComponent,
    TerritorioBuscadorComponent,
    CampoInlineComponent,
    CampoClasificacionComponent,
    CampoDescripcionesComponent,
    CampoEstadoSeguimientoComponent,
    CampoFuenteComponent,
    ClimaSocialSelectorComponent,
    ClimaReportesHistorialComponent,
    EscalamientoModalComponent,
    IaAltaComponent,
    PercepcionActoresComponent,
    RendicionCuentasComponent,
    SensemakingPanelComponent,
    SesionMediacionComponent,
    VinculoActoresComponent,
    VinculosPanelComponent,
    HistorialPuntosComponent,
  ],
  templateUrl: './compromiso-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .drawer-head {
      position: sticky;
      top: 0;
      z-index: 4;
      flex: 0 0 auto;
      background: #fff;
    }
    .drawer-body {
      flex: 1;
      min-height: 0;
    }
    .drawer-body .detail-section {
      padding: 14px 0;
      border-top: 1px solid #eef2f6;
    }
    .drawer-body .detail-section:first-of-type {
      padding-top: 0;
      border-top: 0;
    }
    .drawer-body .detail-section h3 {
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .panel-fecha {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 10px 0 4px;
    }
    .panel-linea {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 12px;
      font-size: 12.5px;
      color: #52677a;
    }
    /*
     * «H001 · Nombre» en una sola línea: el NBSP de etiquetaHito ya une el
     * código al nombre; aquí se impide que la descripción salte de línea y se
     * recorta con puntos suspensivos cuando no cabe (el title da el texto).
     */
    .hito-etiqueta {
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .panel-aviso {
      margin: 6px 0 0;
      padding: 8px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: #f8fafc;
      color: #475569;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .badge-priorizado {
      display: inline-flex;
      align-items: center;
      padding: 1px 8px;
      border: 1px solid #f0d9b5;
      border-radius: 999px;
      background: var(--amber-pale, #fff4e2);
      color: var(--amber, #aa6a11);
      font-size: 11px;
      font-weight: 700;
    }
    .badge-no-priorizado {
      color: var(--muted);
      font-weight: 600;
    }
    .panel-area-responsable {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .panel-area-valor {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .panel-punto-focal-info {
      width: 22px;
      height: 22px;
      min-height: 22px;
      padding: 0;
      color: var(--blue, #2455a2);
    }
    .punto-focal-popover {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      z-index: 6;
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: min(300px, 80vw);
      padding: 10px 12px;
      border: 1px solid var(--line, #e6ebef);
      border-radius: 8px;
      background: #fff;
      box-shadow: 0 12px 28px rgba(15, 35, 55, 0.16);
      font-size: 12px;
      color: var(--ink-2, #33475b);
    }
    .punto-focal-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .punto-focal-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .punto-focal-lista li {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line, #e6ebef);
    }
    .punto-focal-lista li:last-child {
      padding-bottom: 0;
      border-bottom: 0;
    }
    .punto-focal-nombre {
      margin: 0;
      font-weight: 600;
    }
    .punto-focal-contacto {
      color: var(--muted, #5d6d7c);
      font-size: 11.5px;
      overflow-wrap: anywhere;
    }
    .punto-focal-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .punto-focal-edicion {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .criterios-lista {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 4px 0 0;
    }
    .criterios-lista > div {
      display: grid;
      grid-template-columns: minmax(110px, max-content) minmax(0, 1fr);
      gap: 8px;
      padding: 3px 0;
      border-bottom: 1px solid var(--line);
    }
    .criterios-lista dt {
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
    }
    .criterios-lista dd {
      margin: 0;
      color: var(--ink-2);
      font-size: 12.5px;
      line-height: 1.45;
      overflow-wrap: anywhere;
    }
    /*
     * C3: el alta se lee sin recuadros. Cada campo es rótulo tenue y valor,
     * separados por espacio; los colores salen de variables de tema.
     */
    .form-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .panel-hito-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed #e2e8ee;
    }
    .panel-hito-adjuntos {
      margin-top: 10px;
    }
    .panel-hito-toggle {
      min-height: 24px;
      padding: 0 8px;
      border: 1px solid #dbe3ea;
      border-radius: 6px;
      background: #fff;
      color: #1d427f;
      font: 600 11.5px/1 var(--font-body, system-ui);
      cursor: pointer;
    }
    .panel-hito-toggle:hover {
      background: #eaf1fb;
    }
    .panel-hito-toggle:focus-visible {
      outline: 2px solid #2455a2;
      outline-offset: 1px;
    }
    .panel-evento-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px dashed #e2e8ee;
    }
    .panel-evento-form h4 {
      margin: 0;
      color: #3c4a59;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .panel-evento-form .form-field {
      padding: 0;
      border: 0;
      background: transparent;
    }
    .panel-hito-form h4 {
      margin: 0;
      color: #3c4a59;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .panel-hito-form .form-field {
      padding: 0;
      border: 0;
      background: transparent;
    }
    .hito-estado {
      display: inline-flex;
    }
    .hito-responsable {
      display: inline-flex;
    }
    .hito-responsable-input {
      min-width: 160px;
      max-width: 220px;
      height: 26px;
      padding: 0 8px;
      font-size: 13px;
    }
    .panel-campo-ancho {
      grid-column: 1 / -1;
    }
    /* Punto focal: campo y «Quitar» en la misma línea, sin recuadros nuevos. */
    .punto-focal-campo {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .punto-focal-campo .form-input {
      flex: 1 1 auto;
      min-width: 0;
    }
    .panel-check {
      display: flex;
      align-items: center;
      gap: 7px;
      color: #52677a;
      font-size: 12.5px;
    }
    .panel-permiso {
      margin: 0 auto 0 0;
      align-self: center;
    }
    .panel-cabecera-acciones {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-left: auto;
    }
    .panel-caso-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    .panel-caso-opcion {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: #fff;
      text-align: left;
      cursor: pointer;
    }
    .panel-caso-opcion:hover {
      border-color: var(--blue);
      background: #fafcfe;
    }
    .panel-caso-codigo {
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
    }
    .panel-caso-titulo {
      color: var(--muted);
      font-size: 12px;
      line-height: 1.45;
    }
    .panel-caso-region {
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.4px;
      text-transform: uppercase;
    }
    .panel-caso-elegido {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: #fbfcfd;
    }
    .panel-caso-elegido-copia {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .panel-caso-vinculado > div {
      grid-column: 1 / -1;
    }
    .panel-caso-edicion {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 10px;
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fbfcfd;
    }
    .panel-caso-edicion h4 {
      margin: 0;
      font-size: 12.5px;
    }
    .badge-enlace {
      text-decoration: none;
      cursor: pointer;
    }
    .badge-enlace:hover {
      text-decoration: underline;
    }
    .hitos-lista {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    .hito-fila {
      display: grid;
      grid-template-columns:
        minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.9fr)
        minmax(0, 0.8fr) auto;
      gap: 8px;
      align-items: center;
      padding: 6px 0;
      border-bottom: 1px solid var(--line);
      font-size: 12px;
    }
    .hito-campo {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .hito-campo-etiqueta {
      color: var(--muted);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .hito-texto strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hito-fila .hito-select {
      height: 26px;
      padding: 0 6px;
      font-size: 12px;
    }
    .hito-fila .hito-responsable-input {
      min-width: 0;
      width: 100%;
      height: 26px;
      padding: 0 6px;
      font-size: 12px;
    }
    .hito-adjuntos-panel {
      grid-column: 1 / -1;
    }
    .reportes-lista {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    .reporte-fila {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: #fbfcfd;
      font-size: 12.5px;
    }
    .reporte-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .reporte-meta time {
      margin-left: auto;
      color: var(--muted);
      font-size: 12px;
    }
    .reporte-hito {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      color: var(--ink-2);
    }
    .reporte-fila p {
      margin: 0;
      color: var(--ink-2);
      line-height: 1.45;
    }
    .panel-titulo {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 20px;
      line-height: 1.3;
      font-weight: 700;
      color: var(--ink, #17283a);
    }
    .panel-titulo-editar {
      flex: 0 0 auto;
    }
    .panel-titulo-edicion {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .panel-titulo-input {
      flex: 1 1 220px;
      min-width: 0;
    }
    .badge-vencido {
      width: max-content;
      margin-top: 2px;
      padding: 1px 7px;
      border-radius: 999px;
      background: #fdeceb;
      color: #a3402f;
      font-size: 10.5px;
      font-weight: 700;
    }
    .clima-filtros {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .clima-filtros .form-input {
      flex: 1 1 220px;
      min-width: 0;
    }
    .clima-orden {
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .clima-orden:hover {
      text-decoration: underline;
    }
    .clima-acciones {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 10px;
    }
    .cadena-pertenencia {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    .cadena-pertenencia li {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 10px;
      border: 1px solid var(--border, #d8e0e8);
      border-radius: 8px;
      background: var(--surface, #fff);
    }
    .cadena-pertenencia li > span {
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .cadena-pertenencia li > small {
      color: var(--muted);
      font-size: 11.5px;
    }
    @media (max-width: 640px) {
      .punto-focal-popover {
        position: static;
        width: auto;
        margin-top: 6px;
      }
    }
  `,
})
export class CompromisoPanelComponent {
  private readonly http = inject(HttpClient);
  private readonly flags = inject(FeatureFlagsService);
  private readonly router = inject(Router);
  private readonly seguimiento = inject(SeguimientoService);
  private readonly estadoPanel = inject(PanelEstadoService);
  readonly capacidades = inject(CapacidadesService);

  readonly compromiso = input<Compromiso | null>(null);
  /** Caso preseleccionado al abrir el alta desde la ficha del caso. */
  readonly casoInicial = input<Caso | null>(null);
  /** Reunión preseleccionada al abrir el alta desde la ficha de la reunión. */
  readonly reunionInicial = input<ReunionOpcion | null>(null);

  readonly cerrado = output<void>();
  readonly actualizado = output<void>();
  readonly creado = output<void>();
  readonly anular = output<void>();
  readonly compartir = output<void>();

  readonly nivelesGobierno: readonly string[] = NIVELES_GOBIERNO;
  /** Lecturas legibles de los vínculos nuevos; las plantillas no repiten reglas. */
  readonly etiquetaDemanda = etiquetaDemandaVinculada;
  /** Texto de hito compartido con las demás vistas (`shared/hito-texto`). */
  readonly codigoHitoCorto = codigoHitoCorto;
  readonly etiquetaHito = etiquetaHitoDe;

  readonly guardando = signal(false);
  readonly editError = signal<string | null>(null);

  /* Título editable en la cabecera (PATCH /v1/commitments/{id}). */
  readonly editandoTitulo = signal(false);
  readonly tituloBorrador = signal('');
  readonly guardandoTitulo = signal(false);
  readonly tituloError = signal<string | null>(null);

  /* Edición inline de los campos de la ficha (un campo a la vez). */
  readonly campoEditando = signal<string | null>(null);
  readonly borradorCampo = signal('');
  readonly guardandoCampo = signal(false);
  readonly errorCampo = signal<string | null>(null);
  readonly borradorEstado = signal<EstadoSeguimiento>('sin_informacion');
  readonly borradorMotivoReapertura = signal('');
  readonly borradorAplicarHitos = signal(false);
  readonly borradorFuenteTipo = signal<FuenteTipo | ''>('');
  readonly borradorFuenteTexto = signal('');
  readonly borradorDocumentoFuenteId = signal('');
  readonly borradorClima = signal<ClimaSocial | null>(null);
  readonly borradorClimaNota = signal('');
  readonly editandoEspacio = signal(false);

  readonly estadosSeguimiento = ESTADOS_SEGUIMIENTO;
  readonly climasSociales = CLIMAS_SOCIALES;
  readonly fuentesTipo = FUENTES_TIPO;
  readonly madureces = MADUREZ_PROBATORIA;
  readonly tiposCompromiso = TIPOS_COMPROMISO.map((valor) => ({ valor, etiqueta: valor }));
  readonly puedePriorizar = this.capacidades.esDireccion;

  /* Tabla de clima social: filtro y orden simple por columna. */
  readonly filtroClima = signal('');
  readonly ordenClima = signal<{
    campo: 'fecha' | 'version' | 'clima' | 'nota' | 'estado';
    direccion: 'asc' | 'desc';
  }>({ campo: 'fecha', direccion: 'desc' });

  readonly puedeEscribirSeguimiento = this.capacidades.puedeEscribirSeguimiento;
  readonly puedeGenerarIa = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeAplicarIa = this.capacidades.puedeAplicarPropuestaIA;

  readonly esReapertura = computed(() => {
    const inicial = this.cabecera().estadoSeguimiento;
    const actual = this.borradorEstado();
    return esEstadoTerminal(inicial) && actual !== inicial;
  });

  readonly requiereConfirmarHitos = computed(
    () =>
      this.hitos().length > 0 &&
      this.borradorEstado() !== this.cabecera().estadoSeguimiento &&
      !this.borradorAplicarHitos(),
  );

  readonly fuenteFaltante = computed(() => {
    const c = this.cabecera();
    return (
      requiereFuente(c.clase, c.estadoSeguimiento, c.madurezProbatoria) &&
      !this.borradorFuenteTexto().trim() &&
      !this.borradorDocumentoFuenteId().trim()
    );
  });

  /** Extensiones internas activas por feature flag (migración 115). */
  readonly extEscalamientos = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.escalamientos),
  );
  readonly extDevolucion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.devolucionActores),
  );
  readonly extSesionMediacion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sesionMediacion),
  );
  readonly extIa = computed(() => this.flags.activo(FEATURE_FLAGS_COMPROMISOS.ia));
  readonly camposIaAlta = ['accion', 'descripcionInicial', 'unidad'] as const;

  readonly extVinculoActores = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.vinculoActores),
  );
  readonly extTendenciaClima = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.tendenciaClima),
  );
  readonly extDescripcionIa = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.descripcionInicialIa),
  );
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  readonly extSensemaking = computed(() =>
    this.flags.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking),
  );
  readonly extRendicion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.rendicionCuentas),
  );

  /** Modal de escalamiento a Alta Dirección. */
  readonly escalamientoAbierto = signal(false);

  readonly etiquetaEstadoSeguimiento = etiquetaEstadoSeguimiento;
  readonly etiquetaClima = etiquetaClima;
  readonly etiquetaMadurez = etiquetaMadurez;
  readonly etiquetaCadencia = etiquetaCadencia;

  readonly hitoIaId = signal<string | null>(null);
  readonly iaAbierto = signal(false);

  /** Búsqueda del caso en el alta; se confirma con `casoElegido`. */
  readonly busquedaCaso = signal('');
  readonly casoElegido = signal<Caso | null>(null);
  private temporizadorCaso?: ReturnType<typeof setTimeout>;

  /** Destino del compromiso en el alta (F1: caso, reunión o mesa). */
  readonly destino = signal<DestinoCompromiso>('caso');
  readonly busquedaReunion = signal('');
  readonly reunionElegida = signal<ReunionOpcion | null>(null);
  private temporizadorReunion?: ReturnType<typeof setTimeout>;

  /* Edición de la reunión vinculada desde la ficha del detalle. */
  readonly editandoReunion = signal(false);
  readonly busquedaReunionVinculo = signal('');
  readonly reunionVinculoElegida = signal<ReunionOpcion | null>(null);
  readonly guardandoReunionVinculo = signal(false);
  readonly errorReunionVinculo = signal<string | null>(null);
  private temporizadorReunionVinculo?: ReturnType<typeof setTimeout>;

  /* Edición del caso vinculado desde la cabecera del detalle. */
  readonly editandoCaso = signal(false);
  readonly busquedaCasoVinculo = signal('');
  readonly casoVinculoElegido = signal<CasoVinculo | null>(null);
  readonly guardandoCasoVinculo = signal(false);
  readonly errorCasoVinculo = signal<string | null>(null);
  private temporizadorCasoVinculo?: ReturnType<typeof setTimeout>;

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly destruccion = inject(DestroyRef);

  /** Elemento que tenía el foco al abrir, para devolvérselo al cerrar. */
  private readonly focoPrevio =
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);

  /** Último compromiso cuyo historial se pintó; sirve para reiniciar la UI. */
  private ultimoCompromisoId = '';
  /** Compromiso cuyo estado en caché ya se intentó restaurar. */
  private estadoRestauradoId = '';

  readonly eventoTexto = signal('');
  readonly eventoGuardando = signal(false);
  readonly eventoError = signal<string | null>(null);

  /* Punto focal: popover informativo junto al área responsable. */
  readonly puntoFocalAbierto = signal(false);
  readonly editandoPuntoFocal = signal(false);
  readonly puntoFocalBorrador = signal('');
  readonly guardandoPuntoFocal = signal(false);
  readonly puntoFocalError = signal<string | null>(null);

  /* Creación de un espacio de diálogo desde el detalle del compromiso. */
  readonly espacioNuevoAbierto = signal(false);
  readonly guardandoEspacio = signal(false);
  readonly errorEspacio = signal<string | null>(null);


  private readonly recurso = consulta<DetalleCompromiso>({
    fuente: () => {
      const id = this.compromiso()?.id;
      return id
        ? urlConParametros(urlApi(`/v1/commitments/${encodeURIComponent(id)}`), {
            incluir: incluirDetalleCompromiso(this.flags),
          })
        : null;
    },
    esquema: aDetalleCompromiso,
  });

  private readonly catalogoRecurso = consulta<CatalogosCompromiso>({
    fuente: () =>
      this.compromiso() !== null || this.modoAlta() ? urlApi('/v1/catalogs') : null,
    esquema: aCatalogosCompromiso,
  });

  /** Casos para el alta; sólo se consulta en modo alta. */
  private readonly casosRecurso = consulta<Coleccion<Caso>>({
    fuente: () => {
      if (this.compromiso() !== null) return null;
      return urlConParametros(urlApi('/v1/cases'), {
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
        q: this.busquedaCaso(),
        sort: 'recent',
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return { ...coleccion, elementos: coleccion.elementos.map(aCaso) };
    },
  });

  readonly casosEncontrados = computed(() => this.casosRecurso.valor()?.elementos ?? []);
  readonly estadoCasos = this.casosRecurso.estado;
  readonly errorCasos = this.casosRecurso.error;

  /** Reuniones para el selector de destino del alta. */
  private readonly reunionesRecurso = consulta<readonly ReunionOpcion[]>({
    fuente: () => {
      if (!this.modoAlta() || this.destino() !== 'reunion') return null;
      return urlConParametros(urlApi('/v1/reuniones'), {
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
        q: this.busquedaReunion(),
      });
    },
    esquema: (bruto) =>
      aReuniones(bruto).map((reunion) => ({
        id: reunion.id,
        codigo: reunion.codigo,
        titulo: reunion.titulo,
        fecha: reunion.fecha,
        casoId: null,
        casoCodigo: reunion.casoCodigo,
        casoTitulo: reunion.casoNombre,
      })),
  });

  readonly reunionesEncontradas = computed(() => this.reunionesRecurso.valor() ?? []);
  readonly estadoReuniones = this.reunionesRecurso.estado;
  readonly errorReuniones = this.reunionesRecurso.error;

  /** Reuniones para cambiar el vínculo desde el detalle. */
  private readonly reunionesVinculoRecurso = consulta<readonly ReunionOpcion[]>({
    fuente: () => {
      if (!this.editandoReunion() || this.modoAlta() || this.reunionVinculoElegida()) return null;
      return urlConParametros(urlApi('/v1/reuniones'), {
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
        q: this.busquedaReunionVinculo(),
      });
    },
    esquema: (bruto) =>
      aReuniones(bruto).map((reunion) => ({
        id: reunion.id,
        codigo: reunion.codigo,
        titulo: reunion.titulo,
        fecha: reunion.fecha,
        casoId: null,
        casoCodigo: reunion.casoCodigo,
        casoTitulo: reunion.casoNombre,
      })),
  });

  readonly reunionesVinculoEncontradas = computed(
    () => this.reunionesVinculoRecurso.valor() ?? [],
  );
  readonly estadoReunionesVinculo = this.reunionesVinculoRecurso.estado;
  readonly errorReunionesVinculo = this.reunionesVinculoRecurso.error;

  /** Casos para cambiar el vínculo desde el detalle; sólo se consulta al editar. */
  private readonly casosVinculoRecurso = consulta<Coleccion<Caso>>({
    fuente: () => {
      if (!this.editandoCaso() || this.modoAlta() || this.casoVinculoElegido()) return null;
      return urlConParametros(urlApi('/v1/cases'), {
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
        q: this.busquedaCasoVinculo(),
        sort: 'recent',
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return { ...coleccion, elementos: coleccion.elementos.map(aCaso) };
    },
  });

  readonly casosVinculoEncontrados = computed(
    () => this.casosVinculoRecurso.valor()?.elementos ?? [],
  );
  readonly estadoCasosVinculo = this.casosVinculoRecurso.estado;
  readonly errorCasosVinculo = this.casosVinculoRecurso.error;

  /**
   * Demandas del caso elegido en el alta. Se leen de `GET /v1/cases/{codigo}`,
   * que ya las trae: no hay endpoint propio y el cliente no los inventa.
   */
  private readonly demandasRecurso = consulta<readonly DemandaCaso[]>({
    fuente: () => {
      const codigo = this.casoElegido()?.codigo;
      if (!codigo || !this.modoAlta()) return null;
      return urlApi(`/v1/cases/${encodeURIComponent(codigo)}`);
    },
    esquema: (bruto) => aDetalleCaso(bruto).demandas,
  });

  readonly demandasCaso = computed(() => this.demandasRecurso.valor() ?? []);
  readonly estadoDemandas = this.demandasRecurso.estado;
  readonly errorDemandas = this.demandasRecurso.error;

  /* ------------------------------------------------------------------ */
  /* Formulario de registro en 3 bloques (RF-05)                         */
  /* ------------------------------------------------------------------ */

  /** Bloque 1: elegir un espacio existente o crear uno nuevo. */
  readonly modoEspacio = signal<ModoEspacio>('nuevo');
  readonly formularioEspacio = signal<FormularioEspacio>(espacioVacio());
  readonly busquedaEspacio = signal('');
  readonly espacioElegido = signal<EspacioDialogo | null>(null);

  private readonly espaciosRecurso = consulta<readonly EspacioDialogo[]>({
    fuente: () => {
      const enAlta = this.modoAlta() && this.modoEspacio() === 'existente';
      if (!enAlta && !this.editandoEspacio()) return null;
      return urlConParametros(urlApi('/v1/commitments/espacios'), {
        ...paramsDePagina({ pagina: 1, tamano: 100 }),
        q: enAlta ? this.busquedaEspacio() : '',
      });
    },
    esquema: (bruto) =>
      normalizarColeccion<unknown>(bruto).elementos.map(aEspacioDialogo),
  });

  readonly espaciosEncontrados = computed(() => this.espaciosRecurso.valor() ?? []);
  readonly estadoEspacios = this.espaciosRecurso.estado;
  readonly errorEspacios = this.espaciosRecurso.error;

  readonly tiposEspacio = computed(() => this.catalogoRecurso.valor()?.tiposEspacio ?? []);
  readonly tiposDocumento = computed(
    () => this.catalogoRecurso.valor()?.tiposDocumento ?? [],
  );
  readonly regionesFormulario = computed(
    () => this.catalogoRecurso.valor()?.regiones ?? [],
  );

  /** Selección inicial del buscador territorial cuando ya hay distrito. */
  readonly lugarInicial = computed(() => {
    const form = this.formularioEspacio();
    if (form.distritoId === null || !form.distrito) return null;
    return {
      id: form.distritoId,
      nombre: form.distrito,
      ruta: [form.region, form.provincia, form.distrito]
        .filter(Boolean)
        .join(' › '),
    };
  });

  /** Aviso transitorio (4 s) cuando la región del espacio difiere de la del caso. */
  readonly avisoRegion = signal<string | null>(null);
  private temporizadorRegion?: ReturnType<typeof setTimeout>;

  /** Bloque 2: actores participantes. */
  readonly actorConsulta = signal('');
  readonly actorBorrador = signal<BorradorActor>(borradorActorVacio());
  readonly actoresBorrador = signal<readonly BorradorActor[]>([]);
  readonly nuevoActorAbierto = signal(false);
  readonly rolesEspacio = [
    'Presidente',
    'Secretario técnico',
    'Titular',
    'Alterno',
    'Integrante',
    'Invitado',
  ] as const;

  private readonly actoresRecurso = consulta<readonly ActorDirectorio[]>({
    fuente: () => {
      if (!this.modoAlta()) return null;
      const termino = this.actorConsulta().trim();
      if (termino.length < 2) return null;
      return urlConParametros(urlApi('/v1/actors'), {
        q: termino,
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
      });
    },
    esquema: (bruto) =>
      normalizarColeccion<unknown>(bruto).elementos.map(aActorDirectorio),
  });

  readonly actoresEncontrados = computed(() => this.actoresRecurso.valor() ?? []);
  readonly estadoActores = this.actoresRecurso.estado;
  readonly errorActores = this.actoresRecurso.error;

  /** Bloque 3: compromisos asumidos, uno a la vez. */
  readonly compromisosBorrador = signal<readonly FormularioCompromiso[]>([
    formularioVacio(),
  ]);

  readonly detalle = this.recurso.valor;
  readonly estadoCarga = this.recurso.estado;
  readonly errorCarga = this.recurso.error;
  /** Reportes de clima social vinculados que trae el detalle (migración 121). */
  readonly climaReportes = computed(() => this.detalle()?.climaReportes ?? null);

  readonly politicaFuente = computed(() => this.detalle()?.politicaFuente ?? null);
  readonly conflictos = computed(() => this.detalle()?.conflictos ?? []);
  readonly tieneConflictos = computed(() => this.conflictos().length > 0);
  readonly ultimoCorteId = computed(() => {
    const cortes = this.detalle()?.actualizaciones ?? [];
    return cortes.length > 0 ? cortes[0].id : null;
  });

  /**
   * Historia del compromiso: eventos de `core.compromiso_evento`, hitos con su
   * estado y adjuntos del compromiso y de sus hitos, en una sola respuesta.
   */
  private readonly historialRecurso = consulta<HistorialCompromiso>({
    fuente: () => {
      const id = this.compromiso()?.id;
      return id ? urlApi(`/v1/commitments/${encodeURIComponent(id)}/historial`) : null;
    },
    esquema: aHistorialCompromiso,
  });

  readonly historial = this.historialRecurso.valor;
  readonly estadoHistorial = this.historialRecurso.estado;
  readonly errorHistorial = this.historialRecurso.error;
  readonly eventosHistorial = computed(() => this.historial()?.eventos ?? []);
  readonly lineaHistorial = computed(() => this.historial()?.linea ?? []);

  /** Reportes de avance recibidos desde formularios compartidos (sólo lectura). */
  private readonly reportesRecurso = consulta<readonly ReporteAvance[]>({
    fuente: () => {
      const id = this.compromiso()?.id;
      return id ? urlApi(`/v1/commitments/${encodeURIComponent(id)}/reportes`) : null;
    },
    esquema: aReportesAvance,
  });

  readonly reportes = computed(() => this.reportesRecurso.valor() ?? []);
  readonly estadoReportes = this.reportesRecurso.estado;
  readonly errorReportes = this.reportesRecurso.error;

  readonly modoAlta = computed(() => this.compromiso() === null);
  readonly formularioVisible = computed(() => this.modoAlta());

  readonly cabecera = computed<Compromiso>(
    () => this.detalle()?.compromiso ?? this.compromiso() ?? COMPROMISO_VACIO,
  );
  readonly clase = computed(() => this.cabecera().clase);
  readonly tituloActual = computed(() => this.cabecera().titulo || this.cabecera().accion);

  /** Vigente = en proceso o incumplido; el resto no muestra cadencia. */
  readonly esVigente = computed(() => {
    const estado = this.cabecera().estadoSeguimiento;
    return estado === 'en_proceso' || estado === 'incumplido';
  });

  readonly cadenciaVencida = computed(() => {
    if (!this.esVigente()) return false;
    const c = this.cabecera();
    const cadencia = this.cadenciaDiasEfectiva();
    if (cadencia === null) return false;
    let dias = c.diasSinActualizacion;
    if (dias === null && c.fechaUltimaActualizacion) {
      const desde = new Date(c.fechaUltimaActualizacion).getTime();
      if (Number.isFinite(desde)) {
        dias = Math.floor((Date.now() - desde) / 86_400_000);
      }
    }
    return dias !== null && dias > cadencia;
  });

  /** Punto focal: actores vinculados marcados como tales; si no, el campo heredado. */
  readonly puntoFocalActores = computed<readonly ActorVinculoDetalle[]>(() => {
    const focales = this.detalle()?.puntoFocalActores ?? [];
    if (focales.length > 0) return focales;
    return (this.detalle()?.actores ?? []).filter((actor) => actor.esPuntoFocal);
  });

  readonly puntoFocalTexto = computed(() => {
    const focales = this.puntoFocalActores();
    if (focales.length > 0) return focales.map((actor) => actor.nombre).join(', ');
    return etiquetaPuntoFocalDe(this.cabecera());
  });

  /** Versiones de descripción: actual + cortes reales de actualización. */
  readonly versionesDescripciones = computed<readonly VersionHistorial[]>(() => {
    const c = this.cabecera();
    const versiones: VersionHistorial[] = [
      {
        etiqueta: 'Descripción actual',
        valores: valoresDescripcion(c.descripcionInicial, c.descripcionActual),
      },
    ];
    const cortes = [...(this.detalle()?.actualizaciones ?? [])]
      .filter((corte) => corte.descripcionInicial || corte.descripcionActual)
      .sort((a, b) => b.version - a.version);
    for (const corte of cortes) {
      if (corte.version === c.version) continue;
      versiones.push({
        etiqueta: `Descripción v${corte.version}${corte.creadoEn ? ' · ' + this.fechaLarga(corte.creadoEn) : ''}`,
        valores: valoresDescripcion(corte.descripcionInicial, corte.descripcionActual),
      });
    }
    return versiones;
  });

  /** Versiones de clima social para el componente de puntitos. */
  readonly versionesClima = computed<readonly VersionHistorial[]>(() => {
    const c = this.cabecera();
    const versiones: VersionHistorial[] = [
      {
        etiqueta: `Actual · v${c.version}`,
        valores: [
          { etiqueta: 'Clima', valor: etiquetaClima(c.climaSocial) },
          { etiqueta: 'Nota', valor: c.climaSocialNota || '—' },
          { etiqueta: 'Estado', valor: etiquetaEstadoSeguimiento(c.estadoSeguimiento) },
        ],
      },
    ];
    const cortes = [...(this.detalle()?.actualizaciones ?? [])]
      .filter((corte) => corte.climaSocial || corte.climaSocialNota)
      .sort((a, b) => b.version - a.version);
    for (const corte of cortes) {
      if (corte.version === c.version) continue;
      versiones.push({
        etiqueta: `v${corte.version}${corte.creadoEn ? ' · ' + this.fechaLarga(corte.creadoEn) : ''}`,
        valores: [
          { etiqueta: 'Clima', valor: etiquetaClima(corte.climaSocial) },
          { etiqueta: 'Nota', valor: corte.climaSocialNota || '—' },
          { etiqueta: 'Estado', valor: etiquetaEstadoSeguimiento(corte.estadoSeguimiento) },
        ],
      });
    }
    return versiones;
  });

  /** Historial de clima social para la tabla (cortes reales o historial del compromiso). */
  readonly filasClima = computed<readonly FilaClima[]>(() => {
    const cortes = (this.detalle()?.actualizaciones ?? [])
      .filter((corte) => corte.climaSocial || corte.climaSocialNota)
      .map((corte) => ({
        fecha: corte.creadoEn,
        version: corte.version,
        clima: corte.climaSocial,
        nota: corte.climaSocialNota,
        estado: corte.estadoSeguimiento,
      }));
    if (cortes.length > 0) return cortes;
    const historial = this.cabecera().climaHistorial ?? [];
    if (historial.length > 0) {
      return historial.map((item) => ({
        fecha: item.fecha,
        version: item.version,
        clima: item.climaSocial,
        nota: item.nota,
        estado: null,
      }));
    }
    const c = this.cabecera();
    if (c.climaSocial || c.climaSocialNota) {
      return [
        {
          fecha: c.fechaUltimaActualizacion,
          version: c.version,
          clima: c.climaSocial,
          nota: c.climaSocialNota,
          estado: c.estadoSeguimiento,
        },
      ];
    }
    return [];
  });

  readonly filasClimaVisibles = computed<readonly FilaClima[]>(() => {
    const filtro = this.filtroClima().trim().toLowerCase();
    const { campo, direccion } = this.ordenClima();
    const filas = this.filasClima().filter((fila) => {
      if (!filtro) return true;
      const textoFila = [
        fila.fecha ?? '',
        fila.version !== null ? String(fila.version) : '',
        etiquetaClima(fila.clima),
        fila.nota ?? '',
        fila.estado ? etiquetaEstadoSeguimiento(fila.estado) : '',
      ]
        .join(' ')
        .toLowerCase();
      return textoFila.includes(filtro);
    });
    return [...filas].sort((a, b) => {
      const va = this.valorOrdenClima(a, campo);
      const vb = this.valorOrdenClima(b, campo);
      const comparacion = va.localeCompare(vb, 'es', { numeric: true });
      return direccion === 'asc' ? comparacion : -comparacion;
    });
  });

  readonly hitos = computed(() => this.cabecera().hitos);
  readonly progresoHitos = computed(() => progresoHitosDe(this.hitos()));
  readonly hitosVencidos = computed(() => hitosVencidosDe(this.hitos()));
  readonly enlaceActores = computed<string[]>(() => {
    const casoId = this.cabecera().casoId;
    return casoId ? ['/casos', casoId] : ['/directorio/actores'];
  });
  readonly vencimiento = computed<ResolucionVencimiento>(() =>
    resolverVencimiento(this.cabecera()),
  );

  /** Semáforo del vencimiento efectivo (manual o derivado del próximo hito). */
  readonly situacion = computed<Situacion>(() => situacionDe(this.cabecera()));

  /** Fuente del compromiso: documento de origen y, si no hay, reunión. */
  readonly fuente = computed<FuenteCompromiso | null>(() =>
    fuenteDe(this.detalle()?.documento ?? null, this.detalle()?.reunion ?? null),
  );
  readonly fuenteTexto = computed(() => etiquetaFuente(this.fuente()));

  /**
   * Caso / espacio de diálogo como «código · título». Se prefiere el caso
   * resuelto por el detalle y, si no llega, el que ya trae la fila.
   */
  readonly casoTexto = computed<string>(() => {
    const caso = this.detalle()?.caso;
    const codigo = caso?.codigo ?? this.cabecera().casoCodigo;
    const titulo = caso?.titulo ?? this.cabecera().casoTitulo;
    if (codigo && titulo) return `${codigo} · ${titulo}`;
    return codigo ?? titulo ?? '—';
  });

  /** Caso vinculado para la zona superior; `null` si no hay ninguno. */
  readonly casoVinculado = computed<{
    id: string | null;
    codigo: string | null;
    titulo: string | null;
  } | null>(() => {
    const caso = this.detalle()?.caso;
    const id = this.cabecera().casoId ?? caso?.id ?? null;
    const codigo = caso?.codigo ?? this.cabecera().casoCodigo;
    const titulo = caso?.titulo ?? this.cabecera().casoTitulo;
    if (!id && !codigo && !titulo) return null;
    return { id, codigo, titulo };
  });

  /** Reunión vinculada (detalle o fila) para la cadena de pertenencia. */
  readonly reunionVinculada = computed<ReunionOpcion | null>(() => {
    const reunion = this.detalle()?.reunion;
    if (!reunion || (!reunion.id && !reunion.codigo && !reunion.titulo)) return null;
    return {
      id: reunion.id ?? '',
      codigo: reunion.codigo,
      titulo: reunion.titulo,
      fecha: reunion.fecha,
      casoId: null,
      casoCodigo: null,
      casoTitulo: null,
    };
  });

  /** Caso de la cadena: el directo o, si falta, el de la reunión. */
  readonly casoPertenencia = computed<{
    id: string | null;
    codigo: string | null;
    titulo: string | null;
  } | null>(() => {
    const caso = this.casoVinculado();
    if (caso) return caso;
    const reunion = this.reunionVinculada();
    if (reunion && (reunion.casoId || reunion.casoCodigo || reunion.casoTitulo)) {
      return {
        id: reunion.casoId,
        codigo: reunion.casoCodigo,
        titulo: reunion.casoTitulo,
      };
    }
    return null;
  });

  /** Mesa de la cadena (compromisos multisectoriales). */
  readonly mesaPertenencia = computed<{
    id: string | null;
    codigo: string | null;
    titulo: string | null;
  } | null>(() => {
    const c = this.cabecera();
    if (!c.mesaId && !c.mesaCodigo && !c.mesaTitulo) return null;
    return { id: c.mesaId, codigo: c.mesaCodigo, titulo: c.mesaTitulo };
  });

  readonly tituloBloque1 = computed(() => {
    switch (this.destino()) {
      case 'reunion':
        return 'Bloque 1 · Reunión';
      case 'mesa':
        return 'Bloque 1 · Espacio de diálogo';
      default:
        return 'Bloque 1 · Caso';
    }
  });

  /** Estado resumido de los hitos para la fila «Estado de hitos / validación». */
  readonly hitosResumen = computed(() => avanceHitosDe(this.hitos()));

  /** Cuántos hitos traen validación; `null` cuando el detalle no la registra. */
  readonly validacionResumen = computed(() => resumenValidacionHitos(this.hitos()));

  /** Estado de cumplimiento derivado; la regla vive en `estadoCumplimientoDe`. */
  readonly cumplimiento = computed<EstadoCumplimiento>(() => estadoCumplimientoDe(this.cabecera()));

  /**
   * Explica por qué la etiqueta derivada no coincide con el estado registrado,
   * para que «No cumplido» no parezca un dato inventado.
   */
  readonly motivoCumplimiento = computed<string | null>(() => {
    const estado = this.cabecera().estado;
    if (this.cumplimiento() !== 'No cumplido' || this.cumplimiento() === estado) return null;
    if (this.cabecera().terminal || estado === 'Redefinido' || estado === 'Desestimado') {
      return `Estado terminal «${estado}»: no se cumplió.`;
    }
    return 'Todos los hitos están en «No cumplido».';
  });

  readonly puedeModificar = computed(() =>
    this.capacidades.puedeEscribirSeguimiento() &&
    (this.modoAlta()
      ? true
      : this.capacidades.puedeModificar(this.cabecera().clasificacion)),
  );

  /** Quien puede editar el compromiso escribe sus hitos. */
  readonly puedeEscribirHitos = computed(
    () =>
      this.capacidades.puedeEscribirHitos() &&
      (this.modoAlta() || this.capacidades.puedeModificar(this.cabecera().clasificacion)),
  );

  /** El área técnica puede adjuntar archivos al compromiso sin editar hitos. */
  readonly puedeAdjuntarCompromiso = computed(() => {
    if (!this.capacidades.puedeAdjuntarCompromiso()) return false;
    if (this.modoAlta()) return true;
    const clasificacion = this.cabecera().clasificacion;
    return this.capacidades.esAdmin() || clasificacion <= this.capacidades.maxClasificacion();
  });

  /** Anular exige, además de escritura sobre la clasificación, el privilegio de anulación. */
  readonly puedeAnular = computed(
    () => !this.modoAlta() && this.capacidades.puedeEliminar() && this.puedeModificar(),
  );

  /**
   * Lectura legible de los criterios SMART: sólo se muestran cuando el dato es
   * un objeto plano de valores simples. Un objeto anidado o una lista no se
   * puede leer sin jerga, así que se oculta en vez de mostrar JSON crudo.
   */
  readonly criteriosLegibles = computed<readonly CriterioLegible[] | null>(() => {
    const valor = this.cabecera().criteriosSmart;
    if (valor === null || valor === undefined || typeof valor !== 'object') return null;
    if (Array.isArray(valor)) return null;

    const entradas = Object.entries(valor as Record<string, unknown>);
    if (entradas.length === 0) return null;

    const criterios: CriterioLegible[] = [];
    for (const [clave, dato] of entradas) {
      if (dato === null || dato === undefined || typeof dato === 'object') return null;
      criterios.push({
        clave: this.etiquetaCriterio(clave),
        valor: typeof dato === 'boolean' ? (dato ? 'Sí' : 'No') : String(dato),
      });
    }
    return criterios;
  });

  readonly unidadesFormulario = computed<OpcionCatalogo[]>(
    () => this.catalogoRecurso.valor()?.unidades ?? [],
  );

  readonly alcancesFormulario = computed<OpcionCatalogo[]>(() => {
    const base = this.catalogoRecurso.valor()?.alcances ?? [];
    if (base.length > 0) return base;
    return ALCANCES.map((valor) => ({ valor, etiqueta: valor }));
  });

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    // Al cambiar de compromiso se limpia el borrador de evento; el recurso de
    // historial ya se refresca por la URL, así que aquí sólo se restablece la UI.
    effect(() => {
      const id = this.compromiso()?.id ?? '';
      if (id === this.ultimoCompromisoId) return;
      this.ultimoCompromisoId = id;
      this.eventoTexto.set('');
      this.eventoError.set(null);
      this.hitoIaId.set(null);
      this.iaAbierto.set(false);
      this.escalamientoAbierto.set(false);
      this.puntoFocalAbierto.set(false);
      this.editandoPuntoFocal.set(false);
      this.puntoFocalError.set(null);
      this.campoEditando.set(null);
      this.errorCampo.set(null);
      this.editandoEspacio.set(false);
      this.espacioNuevoAbierto.set(false);
      this.errorEspacio.set(null);
      this.editandoCaso.set(false);
      this.busquedaCasoVinculo.set('');
      this.casoVinculoElegido.set(null);
      this.errorCasoVinculo.set(null);
      this.editandoReunion.set(false);
      this.busquedaReunionVinculo.set('');
      this.reunionVinculoElegida.set(null);
      this.errorReunionVinculo.set(null);
    });

    // Restaura el borrador guardado al salir a otra vista (p. ej. Clima social).
    // Idempotencia: si el borrador ya coincide con el servidor, se descarta.
    effect(() => {
      const id = this.compromiso()?.id ?? '';
      const detalle = this.detalle();
      if (!id || !detalle || this.estadoRestauradoId === id) return;
      this.estadoRestauradoId = id;
      const guardado = this.estadoPanel.leer(id);
      if (!guardado) return;
      const actual = detalle.compromiso.titulo ?? detalle.compromiso.accion;
      if (guardado.tituloBorrador && guardado.tituloBorrador !== actual) {
        this.tituloBorrador.set(guardado.tituloBorrador);
        this.editandoTitulo.set(true);
      }
      if (guardado.eventoTexto) {
        this.eventoTexto.set(guardado.eventoTexto);
      }
      if (!guardado.tituloBorrador || guardado.tituloBorrador === actual) {
        if (!guardado.eventoTexto) this.estadoPanel.limpiar(id);
      }
    });

    // Alta desde la ficha del caso: el caso llega ya elegido.
    effect(() => {
      const inicial = this.casoInicial();
      if (!inicial || !this.modoAlta()) return;
      if (this.casoElegido()?.codigo === inicial.codigo) return;
      this.destino.set('caso');
      this.casoElegido.set(inicial);
      this.busquedaCaso.set(inicial.codigo);
    });

    // Alta desde la ficha de la reunión: la reunión llega ya elegida.
    effect(() => {
      const inicial = this.reunionInicial();
      if (!inicial || !this.modoAlta()) return;
      if (this.reunionElegida()?.id === inicial.id) return;
      this.destino.set('reunion');
      this.reunionElegida.set(inicial);
      this.busquedaReunion.set(inicial.codigo ?? '');
    });

    // Escape cierra el panel aunque el foco esté dentro de un campo de texto.
    // La guarda de pila evita cerrar el compromiso cuando la anulación está
    // encima.
    const alEscape = (evento: KeyboardEvent): void => {
      if (evento.key !== 'Escape') return;
      if (!esDialogoSuperior(this.panel()?.nativeElement)) return;
      evento.preventDefault();
      this.cerrar();
    };
    document.addEventListener('keydown', alEscape);
    this.destruccion.onDestroy(() => {
      document.removeEventListener('keydown', alEscape);
      clearTimeout(this.temporizadorCaso);
      clearTimeout(this.temporizadorCasoVinculo);
      clearTimeout(this.temporizadorReunion);
      clearTimeout(this.temporizadorReunionVinculo);
      clearTimeout(this.temporizadorRegion);
      this.focoPrevio?.focus?.();
    });

    void this.flags.cargar();
  }

  cerrar(): void {
    // El panel se desmonta en el acto: la animación de salida se espera aquí,
    // mientras los datos siguen intactos.
    salirModal(this.panel()?.nativeElement, () => this.cerrado.emit());
  }

  /** En el alta cancela el panel. */
  cancelar(): void {
    this.cerrar();
  }

  /* ------------------------------------------------------------------ */
  /* Título editable (PATCH /v1/commitments/{id})                        */
  /* ------------------------------------------------------------------ */

  private cadenciaValor(c: Compromiso): number {
    return c.clase === 'accion_sensible'
      ? (c.cadenciaDias ?? 21)
      : (c.cadenciaMeses ?? 1);
  }

  iniciarCampo(campo: string): void {
    const c = this.cabecera();
    this.errorCampo.set(null);
    this.campoEditando.set(campo);
    switch (campo) {
      case 'priorizado':
        this.borradorCampo.set(String(c.priorizado));
        break;
      case 'cadencia':
        this.borradorCampo.set(String(this.cadenciaValor(c)));
        break;
      case 'unidad':
        this.borradorCampo.set(c.unidad ?? '');
        break;
      case 'tipo':
        this.borradorCampo.set(c.tipo ?? '');
        break;
      case 'madurezProbatoria':
        this.borradorCampo.set(c.madurezProbatoria ?? '');
        break;
      case 'descripcionInicial':
        this.borradorCampo.set(c.descripcionInicial ?? '');
        break;
      case 'descripcionActual':
        this.borradorCampo.set(c.descripcionActual ?? '');
        break;
      case 'estadoSeguimiento':
        this.borradorEstado.set(c.estadoSeguimiento);
        this.borradorMotivoReapertura.set('');
        this.borradorAplicarHitos.set(false);
        break;
      case 'fuente':
        this.borradorFuenteTipo.set(c.fuenteTipo ?? '');
        this.borradorFuenteTexto.set(c.fuenteActualizacion ?? '');
        this.borradorDocumentoFuenteId.set(c.documentoFuenteId ?? '');
        break;
      case 'clima':
        this.borradorClima.set(c.climaSocial);
        this.borradorClimaNota.set(c.climaSocialNota ?? '');
        break;
      case 'mesa':
        this.borradorCampo.set(c.mesaId ?? '');
        break;
    }
  }

  cancelarCampo(): void {
    this.campoEditando.set(null);
    this.errorCampo.set(null);
  }

  async guardarCampo(campo: string): Promise<void> {
    if (this.guardandoCampo()) return;
    const c = this.cabecera();
    const id = c.id;
    if (!id) return;
    this.errorCampo.set(null);
    this.guardandoCampo.set(true);
    try {
      switch (campo) {
        case 'priorizado': {
          if (!this.puedePriorizar()) return;
          const valor = this.borradorCampo() === 'true';
          if (valor === c.priorizado) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizarCanonico(id, {
            version: c.version,
            priorizado: valor,
          });
          break;
        }
        case 'unidad': {
          if (!this.puedeModificar()) return;
          const valor = this.borradorCampo().trim();
          if (!valor) {
            this.errorCampo.set('La unidad responsable es obligatoria.');
            return;
          }
          if (valor === (c.unidad ?? '')) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizarCanonico(id, {
            version: c.version,
            unidad: valor,
          });
          break;
        }
        case 'tipo': {
          if (!this.puedeModificar()) return;
          const valor = this.borradorCampo();
          if (!(TIPOS_COMPROMISO as readonly string[]).includes(valor)) {
            this.errorCampo.set('El tipo de compromiso no es válido.');
            return;
          }
          if (valor === c.tipo) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizarCanonico(id, {
            version: c.version,
            tipo: valor,
          });
          break;
        }
        case 'mesa': {
          if (!this.puedeModificar()) return;
          const valor = this.borradorCampo() || null;
          if (valor === (c.mesaId ?? null)) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizarCanonico(id, {
            version: c.version,
            mesaId: valor,
          });
          break;
        }
        case 'cadencia': {
          if (!this.puedeEscribirSeguimiento()) return;
          const numero = Number(this.borradorCampo());
          const esAccion = c.clase === 'accion_sensible';
          const max = esAccion ? 21 : 10;
          if (!Number.isInteger(numero) || numero < 1 || numero > max) {
            this.errorCampo.set(
              esAccion
                ? 'La cadencia debe ser un número entero entre 1 y 21 días.'
                : 'La cadencia debe ser un número entero entre 1 y 10 meses.',
            );
            return;
          }
          if (numero === this.cadenciaValor(c)) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizar(
            id,
            this.cuerpoActualizacion({
              cadenciaMeses: esAccion ? null : numero,
              cadenciaDias: esAccion ? numero : null,
            }),
          );
          break;
        }
        case 'madurezProbatoria': {
          if (!this.puedeEscribirSeguimiento()) return;
          const valor = this.borradorCampo() || null;
          if (valor === (c.madurezProbatoria ?? null)) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizar(
            id,
            this.cuerpoActualizacion({ madurezProbatoria: valor }),
          );
          break;
        }
        case 'descripcionInicial':
        case 'descripcionActual': {
          if (!this.puedeEscribirSeguimiento()) return;
          const valor = this.borradorCampo().trim();
          const actual =
            campo === 'descripcionInicial'
              ? (c.descripcionInicial ?? '')
              : (c.descripcionActual ?? '');
          if (valor === actual) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizar(
            id,
            this.cuerpoActualizacion({ [campo]: valor || null }),
          );
          break;
        }
        case 'estadoSeguimiento': {
          if (!this.puedeEscribirSeguimiento()) return;
          const nuevo = this.borradorEstado();
          if (nuevo === c.estadoSeguimiento) {
            this.cancelarCampo();
            return;
          }
          if (this.requiereConfirmarHitos()) {
            this.errorCampo.set(
              'El compromiso tiene hitos: marque «Aplicar estado a hitos» para cambiar el estado.',
            );
            return;
          }
          if (this.esReapertura() && !this.borradorMotivoReapertura().trim()) {
            this.errorCampo.set('Indique el motivo de reapertura del estado terminal.');
            return;
          }
          await this.seguimiento.actualizar(
            id,
            this.cuerpoActualizacion({
              estadoSeguimiento: nuevo,
              aplicarHitos: this.borradorAplicarHitos(),
              motivoReapertura: this.borradorMotivoReapertura().trim() || null,
            }),
          );
          break;
        }
        case 'fuente': {
          if (!this.puedeEscribirSeguimiento()) return;
          const tipo = this.borradorFuenteTipo() || null;
          const texto = this.borradorFuenteTexto().trim() || null;
          const doc = this.borradorDocumentoFuenteId().trim() || null;
          if (
            tipo === (c.fuenteTipo ?? null) &&
            texto === (c.fuenteActualizacion ?? null) &&
            doc === (c.documentoFuenteId ?? null)
          ) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizar(
            id,
            this.cuerpoActualizacion({
              fuenteTipo: tipo,
              fuenteActualizacion: texto,
              documentoFuenteId: doc,
            }),
          );
          break;
        }
        case 'clima': {
          if (!this.puedeEscribirSeguimiento()) return;
          const clima = this.borradorClima();
          const nota = this.borradorClimaNota().trim() || null;
          if (clima === c.climaSocial && nota === (c.climaSocialNota ?? null)) {
            this.cancelarCampo();
            return;
          }
          await this.seguimiento.actualizar(
            id,
            this.cuerpoActualizacion({ climaSocial: clima, climaSocialNota: nota }),
          );
          break;
        }
        default:
          return;
      }
      this.campoEditando.set(null);
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo guardar el campo.');
      if (api.estado === 409 && api.codigo === 'VERSION_CONFLICTO') {
        this.errorCampo.set(
          'VERSION_CONFLICTO: el compromiso cambió de versión. Se recargó el detalle.',
        );
        this.recargarTodo();
      } else if (api.estado === 422) {
        this.errorCampo.set(api.message);
        this.recargarTodo();
      } else {
        this.errorCampo.set(api.message);
      }
    } finally {
      this.guardandoCampo.set(false);
    }
  }

  private cuerpoActualizacion(cambios: Partial<CuerpoActualizacion>): CuerpoActualizacion {
    const c = this.cabecera();
    const esAccion = c.clase === 'accion_sensible';
    return {
      version: c.version,
      idempotencyKey: nuevoIdempotencyKey(),
      estadoSeguimiento: c.estadoSeguimiento,
      titulo: c.titulo ?? null,
      descripcionInicial: c.descripcionInicial ?? null,
      descripcionActual: c.descripcionActual ?? null,
      fuenteTipo: c.fuenteTipo ?? null,
      fuenteActualizacion: c.fuenteActualizacion ?? null,
      documentoFuenteId: c.documentoFuenteId ?? null,
      cadenciaMeses: esAccion ? null : (c.cadenciaMeses ?? null),
      cadenciaDias: esAccion ? (c.cadenciaDias ?? null) : null,
      madurezProbatoria: c.madurezProbatoria ?? null,
      climaSocial: c.climaSocial ?? null,
      climaSocialNota: c.climaSocialNota ?? null,
      nota: null,
      aplicarHitos: false,
      motivoReapertura: null,
      ...cambios,
    };
  }

  iniciarEdicionEspacio(): void {
    if (!this.puedeModificar()) return;
    this.errorCampo.set(null);
    this.borradorCampo.set(this.cabecera().mesaId ?? '');
    this.editandoEspacio.set(true);
  }

  cancelarEdicionEspacio(): void {
    this.editandoEspacio.set(false);
    this.errorCampo.set(null);
  }

  async guardarEspacioVinculado(): Promise<void> {
    if (this.guardandoCampo()) return;
    const c = this.cabecera();
    const id = c.id;
    if (!id) return;
    const valor = this.borradorCampo() || null;
    if (valor === (c.mesaId ?? null)) {
      this.cancelarEdicionEspacio();
      return;
    }
    this.guardandoCampo.set(true);
    this.errorCampo.set(null);
    try {
      await this.seguimiento.actualizarCanonico(id, { version: c.version, mesaId: valor });
      this.editandoEspacio.set(false);
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      const api = aErrorApi(fallo, 'No se pudo guardar el espacio de diálogo.');
      this.errorCampo.set(api.message);
      if (api.estado === 409 || api.estado === 422) this.recargarTodo();
    } finally {
      this.guardandoCampo.set(false);
    }
  }

  iniciarEdicionTitulo(): void {
    if (!this.puedeModificar()) return;
    this.tituloBorrador.set(this.tituloActual());
    this.tituloError.set(null);
    this.editandoTitulo.set(true);
  }

  actualizarTituloBorrador(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.tituloBorrador.set(valor);
    const id = this.cabecera().id;
    if (id) {
      const previo = this.estadoPanel.leer(id);
      this.estadoPanel.guardar(id, {
        ...previo,
        tituloBorrador: valor,
        actualizadoEn: new Date().toISOString(),
      });
    }
  }

  cancelarEdicionTitulo(): void {
    this.editandoTitulo.set(false);
    this.tituloError.set(null);
    const id = this.cabecera().id;
    if (id) this.estadoPanel.limpiar(id);
  }

  alTeclaTitulo(evento: KeyboardEvent): void {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      void this.guardarTitulo();
    } else if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cancelarEdicionTitulo();
    }
  }

  async guardarTitulo(): Promise<void> {
    if (!this.puedeModificar() || this.guardandoTitulo()) return;
    const id = this.cabecera().id;
    if (!id) {
      this.tituloError.set('El compromiso no tiene identificador.');
      return;
    }
    const titulo = this.tituloBorrador().trim();
    if (!titulo) {
      this.tituloError.set('El título no puede estar vacío.');
      return;
    }
    if (titulo === this.tituloActual()) {
      this.editandoTitulo.set(false);
      this.tituloError.set(null);
      this.estadoPanel.limpiar(id);
      return;
    }
    this.guardandoTitulo.set(true);
    this.tituloError.set(null);
    try {
      await this.seguimiento.actualizarCanonico(id, { titulo });
      this.editandoTitulo.set(false);
      this.estadoPanel.limpiar(id);
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      this.tituloError.set(this.mensajeDeError(fallo, 'Revise el título e intente de nuevo.'));
    } finally {
      this.guardandoTitulo.set(false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Clima social: tabla con filtro/orden y salida a /clima-social       */
  /* ------------------------------------------------------------------ */

  actualizarFiltroClima(evento: Event): void {
    this.filtroClima.set((evento.target as HTMLInputElement).value);
  }

  ordenarClima(campo: 'fecha' | 'version' | 'clima' | 'nota' | 'estado'): void {
    const actual = this.ordenClima();
    this.ordenClima.set({
      campo,
      direccion: actual.campo === campo && actual.direccion === 'asc' ? 'desc' : 'asc',
    });
  }

  /**
   * La vista de Clima social aún no tiene flujo de creación. Se guarda el
   * estado editable del panel y se navega a `/clima-social` para que el usuario
   * continúe allí; al reabrir el mismo compromiso se restaura el borrador.
   */
  abrirClimaSocial(evento?: Event): void {
    evento?.preventDefault();
    const id = this.cabecera().id;
    if (id && this.editandoTitulo()) {
      const previo = this.estadoPanel.leer(id);
      this.estadoPanel.guardar(id, {
        ...previo,
        tituloBorrador: this.tituloBorrador(),
        actualizadoEn: new Date().toISOString(),
      });
    }
    this.cerrado.emit();
    void this.router.navigate(['/clima-social']);
  }

  /** Cierra el panel y abre la vista de Clima social con el modal de alta. */
  crearClimaSocial(): void {
    const id = this.cabecera().id;
    if (id && this.editandoTitulo()) {
      const previo = this.estadoPanel.leer(id);
      this.estadoPanel.guardar(id, {
        ...previo,
        tituloBorrador: this.tituloBorrador(),
        actualizadoEn: new Date().toISOString(),
      });
    }
    this.cerrado.emit();
    void this.router.navigate(['/clima-social'], { queryParams: { crear: 1 } });
  }

  /* ------------------------------------------------------------------ */
  /* Punto focal: popover informativo junto al área responsable           */
  /* ------------------------------------------------------------------ */

  contactoPuntoFocal(actor: ActorVinculoDetalle): string {
    const partes = Array.from(
      new Set(
        [actor.contactoEmail, actor.contactoTelefono]
          .map((valor) => valor?.trim())
          .filter((valor): valor is string => Boolean(valor)),
      ),
    );
    if (partes.length > 0) return partes.join(' · ');
    return actor.contacto?.trim() || '—';
  }

  alternarPuntoFocal(): void {
    this.puntoFocalAbierto.update((abierto) => !abierto);
    if (!this.puntoFocalAbierto()) {
      this.editandoPuntoFocal.set(false);
      this.puntoFocalError.set(null);
    }
  }

  iniciarEdicionPuntoFocal(): void {
    this.puntoFocalBorrador.set(
      this.cabecera().puntoFocalTexto ?? this.cabecera().puntoFocal ?? '',
    );
    this.editandoPuntoFocal.set(true);
    this.puntoFocalError.set(null);
  }

  cancelarEdicionPuntoFocal(): void {
    this.editandoPuntoFocal.set(false);
    this.puntoFocalError.set(null);
  }

  actualizarPuntoFocalBorrador(evento: Event): void {
    this.puntoFocalBorrador.set((evento.target as HTMLInputElement).value);
  }

  async guardarPuntoFocal(): Promise<void> {
    if (this.guardandoPuntoFocal()) return;
    const id = this.cabecera().id;
    if (!id) return;
    const texto = this.puntoFocalBorrador().trim();
    this.guardandoPuntoFocal.set(true);
    this.puntoFocalError.set(null);
    try {
      const cuerpo: Record<string, unknown> = { puntoFocalTexto: texto || null };
      if (!texto) cuerpo['puntoFocalUsuarioId'] = null;
      await firstValueFrom(
        this.http.patch<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(id)}`), cuerpo),
      );
      this.editandoPuntoFocal.set(false);
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      this.puntoFocalError.set(
        aErrorApi(fallo, 'No se pudo guardar el punto focal.').message,
      );
    } finally {
      this.guardandoPuntoFocal.set(false);
    }
  }

  abrirActoresVinculados(): void {
    this.puntoFocalAbierto.set(false);
    if (typeof document === 'undefined') return;
    const resumen = document.getElementById('espacio-dialogo');
    const detalles = resumen?.closest('details');
    if (detalles) detalles.open = true;
    resumen?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ------------------------------------------------------------------ */
  /* Espacio de diálogo: crear y vincular desde el detalle                */
  /* ------------------------------------------------------------------ */

  abrirNuevoEspacio(): void {
    this.formularioEspacio.set(espacioVacio());
    this.errorEspacio.set(null);
    this.espacioNuevoAbierto.set(true);
  }

  cerrarNuevoEspacio(): void {
    this.espacioNuevoAbierto.set(false);
    this.errorEspacio.set(null);
  }

  async guardarNuevoEspacio(): Promise<void> {
    if (this.guardandoEspacio()) return;
    const form = this.formularioEspacio();
    if (!form.nombre.trim()) {
      this.errorEspacio.set('El nombre del espacio es obligatorio.');
      return;
    }
    if (!form.tipoEspacio) {
      this.errorEspacio.set('Seleccione el tipo de espacio.');
      return;
    }
    if (
      (form.tipoDocumento && !form.documentoBase64) ||
      (!form.tipoDocumento && form.documentoBase64)
    ) {
      this.errorEspacio.set(
        'El documento de respaldo requiere tipo de documento y archivo adjunto.',
      );
      return;
    }
    const id = this.cabecera().id;
    if (!id) {
      this.errorEspacio.set('El compromiso no tiene identificador.');
      return;
    }
    this.guardandoEspacio.set(true);
    this.errorEspacio.set(null);
    try {
      const cuerpo: Record<string, unknown> = {
        nombre: form.nombre.trim(),
        tipoEspacio: form.tipoEspacio,
      };
      if (form.fechaSesion) cuerpo['fechaSesion'] = form.fechaSesion;
      const casoCodigo = this.cabecera().casoCodigo ?? this.detalle()?.caso?.codigo;
      if (casoCodigo) cuerpo['casoConflictoCode'] = casoCodigo;
      if (form.nivelGobierno) cuerpo['nivelGobierno'] = form.nivelGobierno;
      if (form.alcance) cuerpo['alcance'] = form.alcance;
      if (form.region) cuerpo['region'] = form.region;
      if (form.provincia) cuerpo['provincia'] = form.provincia;
      if (form.distrito) cuerpo['distrito'] = form.distrito;
      if (form.distritoId !== null) cuerpo['distritoId'] = form.distritoId;
      if (form.tipoDocumento && form.documentoBase64) {
        cuerpo['documentoRespaldo'] = {
          tipo: form.tipoDocumento,
          titulo: `Documento de respaldo — ${form.nombre.trim()}`,
          nombre: form.documentoNombre || 'documento-de-respaldo',
          mime: form.documentoMime || undefined,
          contenidoBase64: form.documentoBase64,
        };
      }
      const respuesta = await firstValueFrom(
        this.http.post<unknown>(urlApi('/v1/commitments/espacios'), cuerpo),
      );
      const espacio = aEspacioDialogo(respuesta);
      const mesaRef = espacio.id || espacio.codigo;
      if (!mesaRef) throw new Error('No se pudo determinar el espacio creado.');
      await firstValueFrom(
        this.http.patch<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(id)}`), {
          mesaId: mesaRef,
        }),
      );
      this.espacioNuevoAbierto.set(false);
      this.formularioEspacio.set(espacioVacio());
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      this.errorEspacio.set(
        aErrorApi(fallo, 'No se pudo crear el espacio de diálogo.').message,
      );
    } finally {
      this.guardandoEspacio.set(false);
    }
  }

  private cadenciaDiasEfectiva(): number | null {
    const c = this.cabecera();
    if (c.clase === 'accion_sensible') return c.cadenciaDias ?? 21;
    if (c.cadenciaMeses !== null) return c.cadenciaMeses * 30;
    if (c.cadenciaDias !== null) return c.cadenciaDias;
    return null;
  }

  private valorOrdenClima(fila: FilaClima, campo: 'fecha' | 'version' | 'clima' | 'nota' | 'estado'): string {
    switch (campo) {
      case 'fecha':
        return fila.fecha ?? '';
      case 'version':
        return fila.version !== null ? String(fila.version).padStart(6, '0') : '';
      case 'clima':
        return etiquetaClima(fila.clima);
      case 'nota':
        return fila.nota ?? '';
      case 'estado':
        return fila.estado ? etiquetaEstadoSeguimiento(fila.estado) : '';
    }
  }

  alElegirDestino(destino: DestinoCompromiso): void {
    this.destino.set(destino);
    this.editError.set(null);
  }

  buscarReunion(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.reunionElegida.set(null);
    clearTimeout(this.temporizadorReunion);
    this.temporizadorReunion = setTimeout(() => this.busquedaReunion.set(valor), 300);
  }

  elegirReunion(reunion: ReunionOpcion): void {
    this.reunionElegida.set(reunion);
    this.busquedaReunion.set('');
    this.editError.set(null);
  }

  quitarReunion(): void {
    this.reunionElegida.set(null);
    this.busquedaReunion.set('');
  }

  buscarCaso(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.casoElegido.set(null);
    clearTimeout(this.temporizadorCaso);
    this.temporizadorCaso = setTimeout(() => this.busquedaCaso.set(valor), 300);
  }

  elegirCaso(caso: Caso): void {
    if (!caso.codigo) return;
    this.casoElegido.set(caso);
    this.busquedaCaso.set('');
    // La demanda pertenece al caso: al cambiarlo, la anterior deja de valer.
    this.limpiarDemandasBorrador();
    this.comprobarAvisoRegion(this.formularioEspacio().region);
    this.editError.set(null);
  }

  quitarCaso(): void {
    this.casoElegido.set(null);
    this.busquedaCaso.set('');
    this.limpiarDemandasBorrador();
    this.avisoRegion.set(null);
  }

  /* ------------------------------------------------------------------ */
  /* Reunión vinculada: edición desde la cabecera del detalle            */
  /* ------------------------------------------------------------------ */

  iniciarEdicionReunion(): void {
    this.reunionVinculoElegida.set(null);
    this.busquedaReunionVinculo.set('');
    this.errorReunionVinculo.set(null);
    this.editandoReunion.set(true);
  }

  cancelarEdicionReunion(): void {
    clearTimeout(this.temporizadorReunionVinculo);
    this.editandoReunion.set(false);
    this.busquedaReunionVinculo.set('');
    this.reunionVinculoElegida.set(null);
    this.errorReunionVinculo.set(null);
  }

  buscarReunionVinculo(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorReunionVinculo);
    this.temporizadorReunionVinculo = setTimeout(
      () => this.busquedaReunionVinculo.set(valor),
      300,
    );
  }

  elegirReunionVinculo(reunion: ReunionOpcion): void {
    if (!reunion.id) return;
    this.reunionVinculoElegida.set(reunion);
    this.busquedaReunionVinculo.set('');
    this.errorReunionVinculo.set(null);
  }

  quitarReunionVinculo(): void {
    this.reunionVinculoElegida.set(null);
  }

  readonly puedeGuardarReunionVinculo = computed(
    () => Boolean(this.reunionVinculoElegida()?.id) || Boolean(this.reunionVinculada()?.id),
  );

  async guardarReunionVinculo(): Promise<void> {
    if (this.guardandoReunionVinculo()) return;
    const id = this.cabecera().id;
    if (!id) return;
    const reunionId = this.reunionVinculoElegida()?.id || null;
    this.guardandoReunionVinculo.set(true);
    this.errorReunionVinculo.set(null);
    try {
      await firstValueFrom(
        this.http.patch<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(id)}`), {
          reunionId,
        }),
      );
      this.editandoReunion.set(false);
      this.busquedaReunionVinculo.set('');
      this.reunionVinculoElegida.set(null);
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      this.errorReunionVinculo.set(
        aErrorApi(fallo, 'No se pudo vincular la reunión.').message,
      );
    } finally {
      this.guardandoReunionVinculo.set(false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Caso vinculado: edición desde la cabecera del detalle               */
  /* ------------------------------------------------------------------ */

  iniciarEdicionCaso(): void {
    this.casoVinculoElegido.set(null);
    this.busquedaCasoVinculo.set('');
    this.errorCasoVinculo.set(null);
    this.editandoCaso.set(true);
  }

  cancelarEdicionCaso(): void {
    clearTimeout(this.temporizadorCasoVinculo);
    this.editandoCaso.set(false);
    this.busquedaCasoVinculo.set('');
    this.casoVinculoElegido.set(null);
    this.errorCasoVinculo.set(null);
  }

  buscarCasoVinculo(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorCasoVinculo);
    this.temporizadorCasoVinculo = setTimeout(
      () => this.busquedaCasoVinculo.set(valor),
      300,
    );
  }

  elegirCasoVinculo(caso: Caso): void {
    if (!caso.id) return;
    this.casoVinculoElegido.set({
      id: caso.id,
      codigo: caso.codigo,
      titulo: caso.titulo,
      region: caso.region,
    });
    this.busquedaCasoVinculo.set('');
    this.errorCasoVinculo.set(null);
  }

  quitarCasoVinculo(): void {
    this.casoVinculoElegido.set(null);
  }

  /** Permite guardar si hay un caso elegido o si se va a desvincular el actual. */
  readonly puedeGuardarCasoVinculo = computed(
    () => Boolean(this.casoVinculoElegido()?.id) || Boolean(this.casoVinculado()?.id),
  );

  async guardarCasoVinculo(): Promise<void> {
    if (this.guardandoCasoVinculo()) return;
    const id = this.cabecera().id;
    if (!id) return;
    const casoId = this.casoVinculoElegido()?.id || null;
    this.guardandoCasoVinculo.set(true);
    this.errorCasoVinculo.set(null);
    try {
      await firstValueFrom(
        this.http.patch<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(id)}`), {
          casoId,
        }),
      );
      this.editandoCaso.set(false);
      this.busquedaCasoVinculo.set('');
      this.casoVinculoElegido.set(null);
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      this.errorCasoVinculo.set(
        aErrorApi(fallo, 'No se pudo vincular el caso.').message,
      );
    } finally {
      this.guardandoCasoVinculo.set(false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Bloque 1 · Espacio de diálogo                                        */
  /* ------------------------------------------------------------------ */

  alElegirModoEspacio(modo: ModoEspacio): void {
    this.modoEspacio.set(modo);
    this.editError.set(null);
    if (modo === 'nuevo') {
      this.espacioElegido.set(null);
      this.busquedaEspacio.set('');
    }
  }

  buscarEspacio(evento: Event): void {
    this.busquedaEspacio.set(leerValor(evento));
  }

  async elegirEspacio(espacio: EspacioDialogo): Promise<void> {
    this.espacioElegido.set(espacio);
    this.busquedaEspacio.set('');
    this.editError.set(null);
    this.limpiarDemandasBorrador();
    const codigoConflicto = espacio.casoConflictoCodigo;
    if (!codigoConflicto) {
      this.casoElegido.set(null);
      return;
    }
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(urlApi(`/v1/cases/${encodeURIComponent(codigoConflicto)}`)),
      );
      this.casoElegido.set(aDetalleCaso(bruto).caso);
      this.comprobarAvisoRegion(this.formularioEspacio().region);
    } catch {
      // El espacio ya quedó elegido; si el caso de conflicto no se puede leer,
      // el selector de demandas queda vacío sin inventar demandas.
      this.casoElegido.set(null);
    }
  }

  quitarEspacio(): void {
    this.espacioElegido.set(null);
    this.busquedaEspacio.set('');
    this.limpiarDemandasBorrador();
  }

  actualizarEspacio(campo: Exclude<keyof FormularioEspacio, 'distritoId'>, evento: Event): void {
    const valor = leerValor(evento);
    this.formularioEspacio.update((actual) => ({ ...actual, [campo]: valor }));
    if (campo === 'region') this.comprobarAvisoRegion(valor);
  }

  alElegirLugar(opcion: OpcionTerritorio | null): void {
    if (!opcion) {
      this.formularioEspacio.update((actual) => ({
        ...actual,
        region: '',
        provincia: '',
        distrito: '',
        distritoId: null,
      }));
      this.avisoRegion.set(null);
      return;
    }
    const esDistrito = opcion.tipo === 'distrito';
    const region = opcion.region ?? '';
    const provincia = esDistrito ? (opcion.provincia ?? '') : '';
    const distrito = esDistrito ? opcion.nombre : opcion.distrito;
    this.formularioEspacio.update((actual) => ({
      ...actual,
      region,
      provincia,
      distrito,
      distritoId: esDistrito ? opcion.id : null,
    }));
    this.comprobarAvisoRegion(region);
  }

  alCambiarArchivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => {
      const resultado = typeof lector.result === 'string' ? lector.result : '';
      this.formularioEspacio.update((actual) => ({
        ...actual,
        documentoNombre: archivo.name,
        documentoMime: archivo.type || '',
        documentoBase64: resultado,
      }));
    };
    lector.readAsDataURL(archivo);
  }

  private limpiarDemandasBorrador(): void {
    this.compromisosBorrador.update((lista) =>
      lista.map((borrador) => ({ ...borrador, demandaId: '' })),
    );
  }

  /** Aviso transitorio de región (4 s), igual que en alertas y actores. */
  private comprobarAvisoRegion(region: string): void {
    const regionCaso = (this.casoElegido()?.region ?? '').trim();
    const actual = region.trim();
    if (regionCaso && actual && actual !== regionCaso) {
      this.mostrarAvisoRegion(
        `La región del espacio (${actual}) difiere de la del caso (${regionCaso}).`,
      );
    } else {
      this.avisoRegion.set(null);
    }
  }

  private mostrarAvisoRegion(texto: string): void {
    if (this.temporizadorRegion) clearTimeout(this.temporizadorRegion);
    this.avisoRegion.set(texto);
    this.temporizadorRegion = setTimeout(() => {
      this.temporizadorRegion = undefined;
      this.avisoRegion.set(null);
    }, 4000);
  }

  /* ------------------------------------------------------------------ */
  /* Bloque 2 · Actores participantes                                     */
  /* ------------------------------------------------------------------ */

  buscarActorDirectorio(evento: Event): void {
    this.actorConsulta.set(leerValor(evento));
  }

  elegirActorDirectorio(actor: ActorDirectorio): void {
    this.actorBorrador.set({
      actorId: actor.id,
      nombre: actor.nombre,
      institucion: actor.organizacionAncla ?? '',
      cargo: actor.cargo ?? '',
      rol: 'Integrante',
      contacto: actor.email ?? actor.telefono ?? '',
      tipologias: [actor.tipo, actor.funcion].filter(
        (valor): valor is string => Boolean(valor),
      ),
    });
    this.actorConsulta.set('');
    this.editError.set(null);
  }

  actualizarActorBorrador(campo: 'institucion' | 'cargo' | 'rol' | 'contacto', evento: Event): void {
    const valor = leerValor(evento);
    this.actorBorrador.update((actual) => ({ ...actual, [campo]: valor }));
  }

  agregarActorBorrador(): void {
    const borrador = this.actorBorrador();
    if (!borrador.actorId) {
      this.editError.set('Elija un actor del directorio o cree uno nuevo.');
      return;
    }
    if (this.actoresBorrador().some((actor) => actor.actorId === borrador.actorId)) {
      this.editError.set('El actor ya está agregado al espacio.');
      return;
    }
    this.actoresBorrador.update((lista) => [...lista, borrador]);
    this.actorBorrador.set(borradorActorVacio());
    this.editError.set(null);
  }

  quitarActorBorrador(indice: number): void {
    this.actoresBorrador.update((lista) => lista.filter((_, pos) => pos !== indice));
  }

  abrirNuevoActor(): void {
    this.nuevoActorAbierto.set(true);
  }

  cerrarNuevoActor(): void {
    this.nuevoActorAbierto.set(false);
  }

  alCrearActor(actor: ActorDirectorio): void {
    this.nuevoActorAbierto.set(false);
    this.elegirActorDirectorio(actor);
  }

  /* ------------------------------------------------------------------ */
  /* Bloque 3 · Compromisos asumidos                                      */
  /* ------------------------------------------------------------------ */

  agregarCompromisoBorrador(): void {
    this.compromisosBorrador.update((lista) => [...lista, formularioVacio()]);
  }

  quitarCompromisoBorrador(indice: number): void {
    this.compromisosBorrador.update((lista) =>
      lista.length <= 1 ? lista : lista.filter((_, pos) => pos !== indice),
    );
  }

  actualizarCompromisoBorrador(
    indice: number,
    campo: 'accion' | 'descripcionInicial' | 'unidad' | 'tipo' | 'demandaId',
    evento: Event,
  ): void {
    const valor = leerValor(evento);
    this.compromisosBorrador.update((lista) =>
      lista.map((borrador, pos) =>
        pos === indice ? { ...borrador, [campo]: valor } : borrador,
      ),
    );
  }

  actualizarCompromisoBorradorTexto(
    indice: number,
    campo: 'accion' | 'descripcionInicial' | 'unidad' | 'tipo',
    valor: string,
  ): void {
    this.compromisosBorrador.update((lista) =>
      lista.map((borrador, pos) =>
        pos === indice ? { ...borrador, [campo]: valor } : borrador,
      ),
    );
  }

  aplicarDescripcionInicialBorrador(indice: number, texto: string): void {
    this.compromisosBorrador.update((lista) =>
      lista.map((borrador, pos) =>
        pos === indice ? { ...borrador, descripcionInicial: texto } : borrador,
      ),
    );
  }

  aplicarIaAltaBorrador(indice: number, evento: CamposIaAlta): void {
    const valores = evento.valores;
    this.compromisosBorrador.update((lista) =>
      lista.map((borrador, pos) => {
        if (pos !== indice) return borrador;
        const siguiente = { ...borrador };
        if (valores['accion']) siguiente.accion = valores['accion'];
        if (valores['descripcionInicial']) {
          siguiente.descripcionInicial = valores['descripcionInicial'];
        }
        if (valores['unidad']) {
          const buscado = valores['unidad'].trim().toLowerCase();
          const unidad = this.unidadesFormulario().find(
            (opcion) =>
              opcion.valor.toLowerCase() === buscado ||
              opcion.etiqueta.toLowerCase() === buscado ||
              opcion.etiqueta.toLowerCase().includes(buscado),
          );
          if (unidad) siguiente.unidad = unidad.valor;
        }
        siguiente.iaExtraccionId = evento.extraccionId;
        siguiente.iaCamposAprobados = evento.camposAprobados;
        return siguiente;
      }),
    );
  }

  actualizarBooleanoBorrador(indice: number, campo: 'atiendeGenero', evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.compromisosBorrador.update((lista) =>
      lista.map((borrador, pos) =>
        pos === indice ? { ...borrador, [campo]: marcado } : borrador,
      ),
    );
  }

  /** Texto corto de una demanda del caso para el selector del alta. */
  etiquetaDemandaCaso(demanda: DemandaCaso): string {
    const textoDemanda = demanda.descripcion ?? demanda.problema ?? demanda.pedido;
    if (!textoDemanda) return 'Demanda sin descripción registrada';
    return textoDemanda.length > 110 ? `${textoDemanda.slice(0, 107)}…` : textoDemanda;
  }

  recargarDetalle(): void {
    this.recurso.recargar();
  }

  recargarTodo(): void {
    this.recurso.recargar();
    this.historialRecurso.recargar();
    this.reportesRecurso.recargar();
  }


  alAplicarIa(): void {
    this.recargarTodo();
    this.actualizado.emit();
  }

  abrirIaHito(hito: HitoSeguimiento): void {
    this.hitoIaId.set(hito.id);
    this.iaAbierto.set(true);
  }

  alAlternarIa(evento: Event): void {
    this.iaAbierto.set((evento.target as HTMLDetailsElement).open);
  }

  abrirEscalamiento(): void {
    this.escalamientoAbierto.set(true);
  }

  cerrarEscalamiento(): void {
    this.escalamientoAbierto.set(false);
  }

  alEscalar(): void {
    this.recargarTodo();
    this.actualizado.emit();
  }

  recargarHistorial(): void {
    this.historialRecurso.recargar();
  }

  recargarReportes(): void {
    this.reportesRecurso.recargar();
  }


  actualizarEventoTexto(evento: Event): void {
    const valor = (evento.target as HTMLTextAreaElement).value;
    this.eventoTexto.set(valor);
    const id = this.cabecera().id;
    if (id) {
      const previo = this.estadoPanel.leer(id);
      this.estadoPanel.guardar(id, {
        ...previo,
        eventoTexto: valor,
        actualizadoEn: new Date().toISOString(),
      });
    }
  }


  /**
   * `POST /v1/commitments/{id}/historial` con `{ tipo: 'nota', detalle }`.
   * Sólo se ofrece a quien puede modificar; la API vuelve a autorizar.
   */
  async registrarEvento(): Promise<void> {
    if (!this.puedeModificar()) {
      this.eventoError.set('No tiene permisos para registrar eventos en este compromiso.');
      return;
    }

    const texto = this.eventoTexto().trim();
    if (!texto) {
      this.eventoError.set('Escriba el detalle del evento.');
      return;
    }

    const id = this.cabecera().id;
    if (!id) {
      this.eventoError.set('El compromiso no tiene identificador.');
      return;
    }

    this.eventoGuardando.set(true);
    this.eventoError.set(null);

    try {
      await firstValueFrom(
        this.http.post<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(id)}/historial`), {
          tipo: 'nota',
          detalle: { texto },
        }),
      );
      this.eventoTexto.set('');
      const previo = this.estadoPanel.leer(id);
      if (previo) {
        this.estadoPanel.guardar(id, {
          ...previo,
          eventoTexto: undefined,
          actualizadoEn: new Date().toISOString(),
        });
      }
      this.historialRecurso.recargar();
    } catch (fallo) {
      this.eventoError.set(this.mensajeDeError(fallo));
    } finally {
      this.eventoGuardando.set(false);
    }
  }

  /** Etiqueta legible de un slug de evento; el slug se conserva si no hay traducción. */
  etiquetaEvento(tipo: string): string {
    const etiquetas: Record<string, string> = {
      nota: 'Nota',
      cambio_estado: 'Cambio de estado',
      hito_creado: 'Hito registrado',
      hito_actualizado: 'Hito actualizado',
      adjunto: 'Adjunto',
    };
    return etiquetas[tipo] ?? tipo.replace(/[_-]+/g, ' ');
  }

  /** Sólo se pinta el texto declarado en `detalle.texto`; no se resume un JSON. */
  detalleEvento(evento: EventoCompromiso): string {
    const detalle = evento.detalle;
    if (detalle && typeof detalle === 'object' && !Array.isArray(detalle)) {
      const valor = (detalle as Record<string, unknown>)['texto'];
      if (typeof valor === 'string' && valor.trim()) return valor.trim();
    }
    if (typeof detalle === 'string' && detalle.trim()) return detalle.trim();
    return '';
  }

  fechaHoraTexto(valor: string | null | undefined): string {
    return formatearFechaHora(valor);
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }


  /**
   * Alta en tres bloques (RF-05): crea o usa el espacio de diálogo, vincula a
   * los actores participantes y registra los compromisos asumidos uno a uno.
   *
   * El destino del compromiso (F1) puede ser un caso, una reunión (con o sin
   * caso) o una mesa/espacio de diálogo. El bloque 1 se adapta al destino.
   */
  private async guardarAlta(): Promise<void> {
    if (this.guardando()) return;

    const destino = this.destino();
    const modo = this.modoEspacio();
    const espacioForm = this.formularioEspacio();

    if (destino === 'mesa') {
      if (modo === 'existente' && !this.espacioElegido()) {
        this.editError.set('Seleccione el espacio de diálogo existente.');
        return;
      }
      if (modo === 'nuevo') {
        if (!espacioForm.nombre.trim()) {
          this.editError.set('El nombre del espacio es obligatorio.');
          return;
        }
        if (!espacioForm.tipoEspacio) {
          this.editError.set('Seleccione el tipo de espacio.');
          return;
        }
        if (!espacioForm.tipoDocumento || !espacioForm.documentoBase64) {
          this.editError.set(
            'El documento de respaldo requiere tipo de documento y archivo adjunto.',
          );
          return;
        }
      }
    } else if (destino === 'caso') {
      if (!this.casoElegido()?.codigo) {
        this.editError.set('Seleccione el caso al que pertenece el compromiso.');
        return;
      }
    } else if (!this.reunionElegida()?.id) {
      this.editError.set('Seleccione la reunión a la que pertenece el compromiso.');
      return;
    }

    const borradores = this.compromisosBorrador().filter(
      (borrador) => borrador.accion.trim().length > 0,
    );
    if (borradores.length === 0) {
      this.editError.set('Registre al menos un compromiso con su redacción.');
      return;
    }
    for (const borrador of borradores) {
      if (!(TIPOS_COMPROMISO as readonly string[]).includes(borrador.tipo)) {
        this.editError.set('El tipo de compromiso no es válido.');
        return;
      }
      if (
        destino !== 'reunion' &&
        this.demandasCaso().length > 0 &&
        !borrador.demandaId
      ) {
        this.editError.set('Seleccione la demanda que atiende el compromiso.');
        return;
      }
    }

    this.guardando.set(true);
    this.editError.set(null);
    let creado = false;
    try {
      let espacio = destino === 'mesa'
        ? (modo === 'existente' ? this.espacioElegido() : null)
        : null;
      if (destino === 'mesa' && modo === 'nuevo') {
        const cuerpoEspacio: Record<string, unknown> = {
          nombre: espacioForm.nombre.trim(),
          tipoEspacio: espacioForm.tipoEspacio,
        };
        if (espacioForm.fechaSesion) cuerpoEspacio['fechaSesion'] = espacioForm.fechaSesion;
        if (this.casoElegido()?.codigo) {
          cuerpoEspacio['casoConflictoCode'] = this.casoElegido()?.codigo;
        }
        if (espacioForm.nivelGobierno) cuerpoEspacio['nivelGobierno'] = espacioForm.nivelGobierno;
        if (espacioForm.alcance) cuerpoEspacio['alcance'] = espacioForm.alcance;
        if (espacioForm.region) cuerpoEspacio['region'] = espacioForm.region;
        if (espacioForm.provincia) cuerpoEspacio['provincia'] = espacioForm.provincia;
        if (espacioForm.distrito) cuerpoEspacio['distrito'] = espacioForm.distrito;
        if (espacioForm.distritoId !== null) cuerpoEspacio['distritoId'] = espacioForm.distritoId;
        cuerpoEspacio['documentoRespaldo'] = {
          tipo: espacioForm.tipoDocumento,
          titulo: `Documento de respaldo — ${espacioForm.nombre.trim()}`,
          nombre: espacioForm.documentoNombre || 'documento-de-respaldo',
          mime: espacioForm.documentoMime || undefined,
          contenidoBase64: espacioForm.documentoBase64,
        };

        const respuesta = await firstValueFrom(
          this.http.post<unknown>(urlApi('/v1/commitments/espacios'), cuerpoEspacio),
        );
        espacio = aEspacioDialogo(respuesta);
      }
      if (destino === 'mesa' && !espacio) {
        throw new Error('No se pudo determinar el espacio de diálogo.');
      }

      if (destino === 'mesa' && espacio) {
        const actores = this.actoresBorrador();
        if (actores.length > 0) {
          await firstValueFrom(
            this.http.post<unknown>(
              urlApi(`/v1/commitments/espacios/${encodeURIComponent(espacio.codigo)}/actores`),
              {
                actores: actores.map((actor) => ({
                  actorId: actor.actorId,
                  institucion: actor.institucion.trim() || undefined,
                  cargo: actor.cargo.trim() || undefined,
                  rol: actor.rol,
                  contacto: actor.contacto.trim() || undefined,
                })),
              },
            ),
          );
        }
      }

      const casoCode = destino === 'mesa'
        ? espacio?.casoCodigo ?? null
        : destino === 'caso'
          ? this.casoElegido()?.codigo ?? null
          : null;
      if (destino === 'mesa' && !casoCode) {
        throw new Error('El espacio de diálogo no tiene caso espejo asociado.');
      }
      const reunionId = destino === 'reunion' ? this.reunionElegida()?.id ?? null : null;
      const mesaId = destino === 'mesa' ? espacio?.id ?? null : null;

      for (const borrador of borradores) {
        const cuerpo: Record<string, unknown> = {
          accion: borrador.accion.trim(),
          tipo: borrador.tipo,
          atiendeGenero: borrador.atiendeGenero,
        };
        if (casoCode) cuerpo['casoCode'] = casoCode;
        if (reunionId) cuerpo['reunionId'] = reunionId;
        if (mesaId) cuerpo['mesaId'] = mesaId;
        if (borrador.descripcionInicial.trim()) {
          cuerpo['descripcionInicial'] = borrador.descripcionInicial.trim();
        }
        if (borrador.unidad.trim()) cuerpo['unidad'] = borrador.unidad.trim();
        if (borrador.demandaId) cuerpo['demandaId'] = borrador.demandaId;
        if (borrador.iaExtraccionId) {
          cuerpo['iaExtraccionId'] = borrador.iaExtraccionId;
          if (borrador.iaCamposAprobados && borrador.iaCamposAprobados.length > 0) {
            cuerpo['iaCamposAprobados'] = borrador.iaCamposAprobados;
          }
        }
        await firstValueFrom(
          this.http.post<unknown>(urlApi('/v1/commitments'), cuerpo),
        );
      }
      creado = true;
    } catch (fallo) {
      this.editError.set(aErrorApi(fallo).message);
    } finally {
      this.guardando.set(false);
    }

    if (creado) this.creado.emit();
  }

  async guardar(): Promise<void> {
    if (!this.puedeModificar()) {
      this.editError.set('No tiene permisos para registrar compromisos.');
      return;
    }
    await this.guardarAlta();
  }


  fechaTexto(valor: string | null | undefined): string {
    return formatearFecha(valor);
  }

  fechaLarga(valor: string | null | undefined): string {
    return formatearFechaLarga(valor);
  }


  /**
   * Los códigos de hito son largos (`CS-..._COMP001_H001`); la línea de tiempo
   * muestra sólo el sufijo (`H001`) para no romper la lectura.
   */
  codigoHito(codigo: string | null | undefined): string {
    const limpio = (codigo ?? '').trim();
    if (!limpio) return 'Hito';
    const partes = limpio.split('_');
    const sufijo = partes[partes.length - 1] ?? limpio;
    return /^H\d+$/i.test(sufijo) ? sufijo.toUpperCase() : limpio;
  }

  /** «Regional» se muestra como GORE; el valor del catálogo no cambia. */
  nivelTexto(valor: string | null | undefined): string {
    return etiquetaNivelGobierno(valor ?? null);
  }


  esEnlace(uri: string | null): boolean {
    return uri ? /^https?:\/\//i.test(uri) : false;
  }

  alFondo(evento: MouseEvent): void {
    // Sin guarda por cambios: el clic fuera cierra también en edición y alta.
    if (evento.target === evento.currentTarget) this.cerrar();
  }

  alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Tab') this.atraparFoco(evento);
  }

  /** El panel es modal: Tab y Shift+Tab ciclan dentro de él. */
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


  /** `plazo_entrega` / `plazoEntrega` → «Plazo entrega», sin jerga en la ficha. */
  private etiquetaCriterio(clave: string): string {
    const conEspacios = clave
      .replace(/[_-]+/g, ' ')
      .replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2')
      .trim();
    if (!conEspacios) return clave;
    return conEspacios.charAt(0).toUpperCase() + conEspacios.slice(1);
  }

  private mensajeDeError(
    fallo: unknown,
    pista = 'Revise la unidad, el alcance y las fechas.',
  ): string {
    const error = aErrorApi(fallo);
    if (error.esProhibido) {
      return 'No tiene permisos para modificar este compromiso (403).';
    }
    if (error.estado === 422) {
      return `El servidor rechazó los datos (422): ${error.message} ${pista}`;
    }
    if (error.estado === 404) {
      return 'El compromiso ya no existe; actualice el listado.';
    }
    if (error.esNoAutorizado) {
      return 'La sesión expiró. Vuelva a iniciar sesión.';
    }
    return error.message;
  }
}
