import { NgTemplateOutlet } from '@angular/common';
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
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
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
import type { Caso } from '../../dominio/modelos';
import { GlosarioComponent } from '../../shared/ui/glosario.component';
import { BotonAccionComponent } from '../../shared/ui/boton-accion.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { esDialogoSuperior, salirModal } from '../../shared/ui/modal-salida';
import { AdjuntosPanelComponent } from '../../shared/ui/adjuntos-panel.component';
import { formatearFechaHora } from '../../shared/formato-fecha';
import { codigoHitoCorto, etiquetaHito as etiquetaHitoDe } from '../../shared/hito-texto';
import {
  FEATURE_FLAGS_BACKEND,
  FEATURE_FLAGS_COMPROMISOS,
  FeatureFlagsService,
  incluirDetalleCompromiso,
} from '../../core/feature-flags/feature-flags.service';
import { ActualizacionFormComponent } from '../seguimiento/actualizacion-form.component';
import { AutoDescripcionInicialComponent } from '../seguimiento/auto-descripcion-inicial.component';
import { BloqueoCronicoComponent } from '../seguimiento/bloqueo-cronico.component';
import { CalidadRespuestaComponent } from '../seguimiento/calidad-respuesta.component';
import { CausaRaizComponent, type CausaRaizValor } from '../seguimiento/causa-raiz.component';
import { CumplidoEnPapelComponent } from '../seguimiento/cumplido-en-papel.component';
import { DevolucionActoresComponent } from '../seguimiento/devolucion-actores.component';
import { EscalamientoModalComponent } from '../seguimiento/escalamiento-modal.component';
import { ExpectativaConfianzaComponent } from '../seguimiento/expectativa-confianza.component';
import { IaAltaComponent, type CamposIaAlta } from '../seguimiento/ia-alta.component';
import { IaChatComponent } from '../seguimiento/ia-chat.component';
import { IndicadorLegitimidadComponent } from '../seguimiento/indicador-legitimidad.component';
import { MensajeRetornoComponent } from '../seguimiento/mensaje-retorno.component';
import { PercepcionActoresComponent } from '../seguimiento/percepcion-actores.component';
import { RendicionCuentasComponent } from '../seguimiento/rendicion-cuentas.component';
import {
  RequerimientoOaipcsComponent,
  type RequerimientoOaipcsValor,
} from '../seguimiento/requerimiento-oaipcs.component';
import { RespaldoDirectivoComponent } from '../seguimiento/respaldo-directivo.component';
import {
  ResultadoIntangibleComponent,
  type ResultadoIntangibleValor,
} from '../seguimiento/resultado-intangible.component';
import { RiesgoRecurrenciaComponent } from '../seguimiento/riesgo-recurrencia.component';
import { SensemakingPanelComponent } from '../seguimiento/sensemaking-panel.component';
import { SesionMediacionComponent } from '../seguimiento/sesion-mediacion.component';
import { TendenciaClimaComponent } from '../seguimiento/tendencia-clima.component';
import { VinculoActoresComponent } from '../seguimiento/vinculo-actores.component';
import {
  etiquetaCadencia,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
} from '../seguimiento/seguimiento.mapeo';
import {
  SeguimientoService,
  type CuerpoActualizacion,
} from '../seguimiento/seguimiento.service';
import { VinculosPanelComponent } from '../seguimiento/vinculos-panel.component';
import {
  ALCANCES,
  CLASIFICACIONES_ALCANCE,
  ESTADOS_COMPROMISO_CUATRO,
  ETIQUETA_ASUMIDO_MINISTRO,
  FORMAS_VERBALES,
  NIVELES_GOBIERNO,
  TIPOS_COMPROMISO,
  aCatalogosCompromiso,
  aCompromiso,
  aDetalleCompromiso,
  aEspacioDialogo,
  aHistorialCompromiso,
  aSugerenciaUsuario,
  avanceHitosDe,
  estadoCuatroDe,
  estadoCumplimientoDe,
  estadoHitoCuatroDe,
  etiquetaClasificacionAlcance,
  etiquetaDemandaVinculada,
  etiquetaFormalVerbal,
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
  type CatalogosCompromiso,
  type Compromiso,
  type DetalleCompromiso,
  type EspacioDialogo,
  type EstadoCumplimiento,
  type EstadoHitoCuatro,
  type EventoCompromiso,
  type FuenteCompromiso,
  type Hito,
  type HistorialCompromiso,
  type OpcionCatalogo,
  type ResolucionVencimiento,
  type Situacion,
  type SugerenciaUsuario,
} from './compromiso.mapeo';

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

type CampoTexto = Exclude<
  keyof FormularioCompromiso,
  'atiendeGenero' | 'asumidoMinistro' | 'priorizado' | 'iaExtraccionId' | 'iaCamposAprobados'
>;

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

type FormularioHito = {
  descripcion: string;
  estado: EstadoHitoCuatro;
  responsableTexto: string;
};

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

type ResultadoCriterios = { ok: true; valor: unknown } | { ok: false };

/** Un criterio SMART legible: rótulo deducido de la clave y valor en texto. */
type CriterioLegible = { clave: string; valor: string };

function formularioVacio(): FormularioCompromiso {
  return {
    accion: '',
    descripcionInicial: '',
    fechaInicio: '',
    fechaVencimiento: '',
    tipo: 'Actividad',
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

function formularioDe(compromiso: Compromiso): FormularioCompromiso {
  let criterios = '';
  if (compromiso.criteriosSmart !== null && compromiso.criteriosSmart !== undefined) {
    try {
      criterios = JSON.stringify(compromiso.criteriosSmart, null, 2);
    } catch {
      criterios = '';
    }
  }

  return {
    accion: compromiso.accion,
    descripcionInicial: compromiso.descripcionInicial ?? '',
    fechaInicio: compromiso.fechaInicio ?? '',
    fechaVencimiento: compromiso.fechaVencimiento ?? '',
    tipo: compromiso.tipo,
    clasificacionAlcance: compromiso.clasificacionAlcance ?? '',
    formalVerbal: compromiso.formalVerbal ?? '',
    asumidoMinistro: compromiso.asumidoMinistro,
    nivelGobierno: compromiso.nivelGobierno ?? '',
    estado: estadoCuatroDe(compromiso),
    unidad: compromiso.unidad ?? '',
    alcance: compromiso.alcance ?? '',
    atiendeGenero: compromiso.atiendeGenero,
    criteriosSmart: criterios,
    evidenciaUri: compromiso.evidenciaUri ?? '',
    demandaId: compromiso.demandaId ?? '',
    puntoFocalUsuarioId: compromiso.puntoFocalUsuarioId ?? '',
    puntoFocalTexto:
      compromiso.puntoFocalUsuarioId !== null
        ? (compromiso.puntoFocal ?? '')
        : (compromiso.puntoFocalTexto ?? compromiso.puntoFocal ?? ''),
    priorizado: compromiso.priorizado,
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
    GlosarioComponent,
    AdjuntosPanelComponent,
    ActorPanelAltaComponent,
    TerritorioBuscadorComponent,
    NgTemplateOutlet,
    ActualizacionFormComponent,
    AutoDescripcionInicialComponent,
    BloqueoCronicoComponent,
    CalidadRespuestaComponent,
    CausaRaizComponent,
    CumplidoEnPapelComponent,
    DevolucionActoresComponent,
    EscalamientoModalComponent,
    ExpectativaConfianzaComponent,
    IaAltaComponent,
    IaChatComponent,
    IndicadorLegitimidadComponent,
    MensajeRetornoComponent,
    PercepcionActoresComponent,
    RendicionCuentasComponent,
    RequerimientoOaipcsComponent,
    RespaldoDirectivoComponent,
    ResultadoIntangibleComponent,
    RiesgoRecurrenciaComponent,
    SensemakingPanelComponent,
    SesionMediacionComponent,
    TendenciaClimaComponent,
    VinculoActoresComponent,
    VinculosPanelComponent,
  ],
  templateUrl: './compromiso-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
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
      border: 1px solid #f0d9b5;
      border-radius: 6px;
      background: #fff8ec;
      color: #8a5a1f;
      font-size: 12.5px;
      line-height: 1.45;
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
    .detail-section.form-alta .form-field {
      gap: 6px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
    }
    .detail-section.form-alta .form-field > .form-label {
      text-align: left;
    }
    .detail-section.form-alta .form-grid {
      gap: 18px 16px;
    }
    .detail-section.form-alta .form-grid .form-input,
    .detail-section.form-alta .form-grid .form-select,
    .detail-section.form-alta .form-grid .form-textarea {
      padding-left: 0;
      padding-right: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--ink);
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
    .badge-enlace {
      text-decoration: none;
      cursor: pointer;
    }
    .badge-enlace:hover {
      text-decoration: underline;
    }
    .panel-plegable {
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: #fbfcfd;
    }
    .panel-plegable > summary {
      cursor: pointer;
      color: var(--ink);
      font-size: 12.5px;
      font-weight: 700;
    }
    .panel-plegable[open] > summary {
      margin-bottom: 8px;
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
  `,
})
export class CompromisoPanelComponent {
  private readonly http = inject(HttpClient);
  private readonly servicio = inject(SeguimientoService);
  private readonly flags = inject(FeatureFlagsService);
  readonly capacidades = inject(CapacidadesService);

  readonly compromiso = input<Compromiso | null>(null);
  /** Caso preseleccionado al abrir el alta desde la ficha del caso. */
  readonly casoInicial = input<Caso | null>(null);

  readonly cerrado = output<void>();
  readonly actualizado = output<void>();
  readonly creado = output<void>();
  readonly anular = output<void>();
  readonly compartir = output<void>();

  readonly estadosCompromiso: readonly string[] = ESTADOS_COMPROMISO_CUATRO;
  readonly estadosHitoCuatro: readonly EstadoHitoCuatro[] = [
    'Pendiente',
    'Vencido',
    'Cumplido',
    'Desestimado',
  ];
  readonly tiposCompromiso: readonly string[] = TIPOS_COMPROMISO;
  readonly nivelesGobierno: readonly string[] = NIVELES_GOBIERNO;
  readonly clasificacionesAlcance = CLASIFICACIONES_ALCANCE;
  readonly formasVerbales = FORMAS_VERBALES;
  readonly etiquetaAsumidoMinistro = ETIQUETA_ASUMIDO_MINISTRO;
  /** Lecturas legibles de los vínculos nuevos; las plantillas no repiten reglas. */
  readonly etiquetaDemanda = etiquetaDemandaVinculada;
  readonly etiquetaPuntoFocal = etiquetaPuntoFocalDe;
  /** Texto de hito compartido con las demás vistas (`shared/hito-texto`). */
  readonly codigoHitoCorto = codigoHitoCorto;
  readonly etiquetaHito = etiquetaHitoDe;

  readonly editando = signal(false);
  readonly guardando = signal(false);
  readonly editError = signal<string | null>(null);
  readonly formulario = signal<FormularioCompromiso>(formularioVacio());

  readonly puedeEscribirSeguimiento = this.capacidades.puedeEscribirSeguimiento;
  readonly puedeGenerarIa = this.capacidades.puedeGenerarPropuestaIA;
  readonly puedeAplicarIa = this.capacidades.puedeAplicarPropuestaIA;

  /** Extensiones internas activas por feature flag (migración 115). */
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
  readonly extPercepcion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores),
  );
  readonly extVinculoActores = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.vinculoActores),
  );
  readonly extTendenciaClima = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.tendenciaClima),
  );
  readonly extRendicion = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.rendicionCuentas),
  );
  readonly extDescripcionIa = computed(() =>
    this.flags.activo(FEATURE_FLAGS_BACKEND.descripcionInicialIa),
  );

  /** Modal de escalamiento a Alta Dirección. */
  readonly escalamientoAbierto = signal(false);
  /** Cambios pendientes en las extensiones internas del compromiso. */
  readonly cambiosExtensiones = signal<Partial<CuerpoActualizacion>>({});
  readonly guardandoExtensiones = signal(false);
  readonly extensionesError = signal<string | null>(null);
  readonly tieneCambiosExtensiones = computed(
    () => Object.keys(this.cambiosExtensiones()).length > 0,
  );

  readonly etiquetaEstadoSeguimiento = etiquetaEstadoSeguimiento;
  readonly etiquetaClima = etiquetaClima;
  readonly etiquetaMadurez = etiquetaMadurez;
  readonly etiquetaCadencia = etiquetaCadencia;

  readonly hitoIaId = signal<string | null>(null);

  /** Búsqueda del caso en el alta; se confirma con `casoElegido`. */
  readonly busquedaCaso = signal('');
  readonly casoElegido = signal<Caso | null>(null);
  private temporizadorCaso?: ReturnType<typeof setTimeout>;

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly destruccion = inject(DestroyRef);

  /** Elemento que tenía el foco al abrir, para devolvérselo al cerrar. */
  private readonly focoPrevio =
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);

  readonly hitoNuevo = signal<FormularioHito>({
    descripcion: '',
    estado: 'Pendiente',
    responsableTexto: '',
  });
  readonly hitoGuardando = signal(false);
  readonly hitoCambiando = signal<string | null>(null);
  readonly hitosError = signal<string | null>(null);
  /** Hitos que se crearán al guardar el compromiso en el alta. */
  readonly hitosNuevos = signal<readonly FormularioHito[]>([]);

  /** Último compromiso cuyo historial se pintó; sirve para reiniciar la UI. */
  private ultimoCompromisoId = '';

  /** Hitos con el panel de adjuntos desplegado; se monta sólo al expandir. */
  readonly adjuntosHito = signal<ReadonlySet<string>>(new Set());
  readonly eventoTexto = signal('');
  readonly eventoGuardando = signal(false);
  readonly eventoError = signal<string | null>(null);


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
      this.compromiso() !== null || this.editando() || this.modoAlta()
        ? urlApi('/v1/catalogs')
        : null,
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
      if (!this.modoAlta() || this.modoEspacio() !== 'existente') return null;
      return urlConParametros(urlApi('/v1/commitments/espacios'), {
        ...paramsDePagina({ pagina: 1, tamano: 100 }),
        q: this.busquedaEspacio(),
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

  /** Texto con el que se consulta el directorio de usuarios del punto focal. */
  readonly puntoFocalConsulta = signal('');
  readonly puntoFocalAbierto = signal(false);
  private temporizadorPuntoFocal?: ReturnType<typeof setTimeout>;

  /**
   * Sugerencias del punto focal. No existe todavía un directorio legible por
   * todos los roles: `POST/PATCH /v1/commitments` acepta `puntoFocalUsuarioId`,
   * pero la única búsqueda de usuarios (`/v1/admin/usuarios`) exige ADMIN. Con
   * otro perfil el campo sigue siendo texto libre y no se lanza la petición.
   */
  private readonly usuariosRecurso = consulta<readonly SugerenciaUsuario[]>({
    fuente: () => {
      if (!this.formularioVisible() || !this.capacidades.esAdmin()) return null;
      const termino = this.puntoFocalConsulta().trim();
      if (termino.length < 2) return null;
      return urlConParametros(urlApi('/v1/admin/usuarios'), {
        q: termino,
        ...paramsDePagina({ pagina: 1, tamano: 8 }),
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return coleccion.elementos
        .map(aSugerenciaUsuario)
        .filter((usuario): usuario is SugerenciaUsuario => usuario !== null);
    },
  });

  readonly puntoFocalSugerencias = computed(() => this.usuariosRecurso.valor() ?? []);
  readonly puntoFocalListaVisible = computed(
    () => this.puntoFocalAbierto() && this.puntoFocalSugerencias().length > 0,
  );

  readonly detalle = this.recurso.valor;
  readonly estadoCarga = this.recurso.estado;
  readonly errorCarga = this.recurso.error;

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
  readonly formularioVisible = computed(() => this.modoAlta() || this.editando());

  readonly cabecera = computed<Compromiso>(
    () => this.detalle()?.compromiso ?? this.compromiso() ?? COMPROMISO_VACIO,
  );
  readonly unidadCabecera = computed(() => this.cabecera().unidad ?? '');

  readonly hitos = computed(() => this.cabecera().hitos);
  readonly proximoHito = computed(() => this.cabecera().proximoHito);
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
   * Institución de la oficina responsable. La API todavía no expone la entidad
   * (`core.cat_unidades_organicas.entidad_id` → `core.entidades`), de modo que
   * se pinta el hueco con «—» y se avisa, sin inventar el dato.
   */
  readonly institucion = computed<string | null>(
    () => this.cabecera().institucionNombre ?? this.cabecera().institucionSiglas ?? null,
  );
  readonly institucionTexto = computed(() => this.institucion() ?? '—');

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

  /**
   * Aviso visible mientras se edita: sin fecha manual y sin próximo hito del
   * que derivarla, el compromiso se guardará sin vencimiento. No se inventa
   * ninguna fecha; el aviso es la única barrera.
   */
  readonly avisoFecha = computed<string | null>(() => {
    if (!this.formularioVisible() || this.modoAlta()) return null;
    if (this.formulario().fechaVencimiento.trim()) return null;
    if (this.proximoHito()?.fecha) return null;
    return 'Sin fecha de vencimiento manual ni próximo hito con fecha: el compromiso se guardará sin vencimiento. Añada una fecha manual si desea fijarlo.';
  });

  readonly unidadesFormulario = computed<OpcionCatalogo[]>(() => {
    const base = this.catalogoRecurso.valor()?.unidades ?? [];
    const actual = this.formulario().unidad.trim();
    if (!actual || base.some((opcion) => opcion.valor === actual)) return base;
    return [{ valor: actual, etiqueta: actual }, ...base];
  });

  readonly alcancesFormulario = computed<OpcionCatalogo[]>(() => {
    const base = this.catalogoRecurso.valor()?.alcances ?? [];
    if (base.length > 0) return base;
    return ALCANCES.map((valor) => ({ valor, etiqueta: valor }));
  });

  constructor() {
    afterNextRender(() => this.panel()?.nativeElement.focus({ preventScroll: true }));

    // Al cambiar de compromiso se cierran los paneles de adjuntos por hito y se
    // limpia el borrador de evento; el recurso de historial ya se refresca por
    // la URL, así que aquí sólo se restablece la UI.
    effect(() => {
      const id = this.compromiso()?.id ?? '';
      if (id === this.ultimoCompromisoId) return;
      this.ultimoCompromisoId = id;
      this.adjuntosHito.set(new Set());
      this.eventoTexto.set('');
      this.eventoError.set(null);
      this.hitoIaId.set(null);
      this.escalamientoAbierto.set(false);
      this.cambiosExtensiones.set({});
      this.extensionesError.set(null);

      this.hitoNuevo.set({
        descripcion: '',
        estado: 'Pendiente',
        responsableTexto: this.compromiso()?.unidad ?? '',
      });
    });

    // El área encargada del nuevo hito arranca con la unidad del compromiso.
    effect(() => {
      const unidad = this.unidadCabecera();
      if (!unidad) return;
      const actual = untracked(this.hitoNuevo);
      if (!actual.responsableTexto.trim()) {
        this.hitoNuevo.set({ ...actual, responsableTexto: unidad });
      }
    });

    // Alta desde la ficha del caso: el caso llega ya elegido.
    effect(() => {
      const inicial = this.casoInicial();
      if (!inicial || !this.modoAlta()) return;
      if (this.casoElegido()?.codigo === inicial.codigo) return;
      this.casoElegido.set(inicial);
      this.busquedaCaso.set(inicial.codigo);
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
      clearTimeout(this.temporizadorPuntoFocal);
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

  /** En el alta cancela el panel; en edición sólo descarta el formulario. */
  cancelar(): void {
    if (this.modoAlta()) {
      this.cerrar();
      return;
    }
    this.cancelarEdicion();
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
    this.formulario.update((actual) => ({ ...actual, demandaId: '' }));
    this.limpiarDemandasBorrador();
    this.comprobarAvisoRegion(this.formularioEspacio().region);
    this.editError.set(null);
  }

  quitarCaso(): void {
    this.casoElegido.set(null);
    this.busquedaCaso.set('');
    this.formulario.update((actual) => ({ ...actual, demandaId: '' }));
    this.limpiarDemandasBorrador();
    this.avisoRegion.set(null);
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

  /** Sugiere usuarios mientras se escribe y vuelve a texto libre al teclear. */
  alEscribirPuntoFocal(evento: Event): void {
    const valor = leerValor(evento);
    this.formulario.update((actual) => ({
      ...actual,
      puntoFocalUsuarioId: '',
      puntoFocalTexto: valor,
    }));
    this.puntoFocalAbierto.set(true);
    clearTimeout(this.temporizadorPuntoFocal);
    this.temporizadorPuntoFocal = setTimeout(() => this.puntoFocalConsulta.set(valor), 250);
  }

  abrirSugerenciasPuntoFocal(): void {
    if (this.formulario().puntoFocalTexto.trim().length >= 2) this.puntoFocalAbierto.set(true);
  }

  elegirPuntoFocal(usuario: SugerenciaUsuario): void {
    this.formulario.update((actual) => ({
      ...actual,
      puntoFocalUsuarioId: usuario.id,
      puntoFocalTexto: usuario.nombre,
    }));
    this.cerrarSugerenciasPuntoFocal();
  }

  quitarPuntoFocal(): void {
    this.formulario.update((actual) => ({
      ...actual,
      puntoFocalUsuarioId: '',
      puntoFocalTexto: '',
    }));
    this.cerrarSugerenciasPuntoFocal();
  }

  /** Cierra la lista y cancela la consulta pendiente (también al salir del campo). */
  cerrarSugerenciasPuntoFocal(): void {
    clearTimeout(this.temporizadorPuntoFocal);
    this.temporizadorPuntoFocal = undefined;
    this.puntoFocalConsulta.set('');
    this.puntoFocalAbierto.set(false);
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

  alGuardarSeguimiento(): void {
    this.recargarTodo();
    this.actualizado.emit();
  }

  alAplicarIa(): void {
    this.recargarTodo();
    this.actualizado.emit();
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

  /** Acumula un cambio de extensión para guardarlo con el botón dedicado. */
  marcarExtension(campo: keyof CuerpoActualizacion, valor: unknown): void {
    this.cambiosExtensiones.update((actual) => ({ ...actual, [campo]: valor }));
  }

  marcarExtensiones(cambios: Partial<CuerpoActualizacion>): void {
    this.cambiosExtensiones.update((actual) => ({ ...actual, ...cambios }));
  }

  alCambiarRespaldo(valor: string): void {
    this.marcarExtension('respaldoDirectivo', valor);
  }

  alCambiarRequerimiento(valor: RequerimientoOaipcsValor): void {
    this.marcarExtensiones({
      requerimientoOficio: valor.requerimientoOficio,
      requerimientoFecha: valor.requerimientoFecha,
      requerimientoDestinatario: valor.requerimientoDestinatario,
    });
  }

  alCambiarCausaRaiz(valor: CausaRaizValor): void {
    this.marcarExtensiones({
      causaRaiz: valor.causaRaiz,
      medidaPreventiva: valor.medidaPreventiva,
      riesgoRecurrencia: valor.riesgoRecurrencia,
      proximaRevisionRecurrencia: valor.proximaRevisionRecurrencia,
    });
  }

  alCambiarIntangible(valor: ResultadoIntangibleValor): void {
    this.marcarExtensiones({
      resultadosIntangibles: valor.resultadosIntangibles,
      evidenciaRecepcionSocial: valor.evidenciaRecepcionSocial,
    });
  }

  alCambiarExpectativa(valor: string | null): void {
    this.marcarExtension('expectativaConfianza', valor);
  }

  async guardarExtensiones(): Promise<void> {
    const id = this.cabecera().id;
    if (!id || this.guardandoExtensiones() || !this.tieneCambiosExtensiones()) return;
    this.guardandoExtensiones.set(true);
    this.extensionesError.set(null);
    try {
      await this.servicio.actualizar(id, {
        version: this.cabecera().version,
        ...this.cambiosExtensiones(),
      });
      this.cambiosExtensiones.set({});
      this.recargarTodo();
      this.actualizado.emit();
    } catch (fallo) {
      this.extensionesError.set(
        aErrorApi(fallo, 'No se pudieron guardar las extensiones internas.').message,
      );
    } finally {
      this.guardandoExtensiones.set(false);
    }
  }

  aplicarDescripcionInicial(texto: string): void {
    this.formulario.update((actual) => ({ ...actual, descripcionInicial: texto }));
  }

  recargarHistorial(): void {
    this.historialRecurso.recargar();
  }

  recargarReportes(): void {
    this.reportesRecurso.recargar();
  }

  /** Expande o contrae los adjuntos de un hito; el panel se monta bajo `@if`. */
  alternarAdjuntosHito(id: string): void {
    this.adjuntosHito.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  adjuntosHitoAbiertos(id: string): boolean {
    return this.adjuntosHito().has(id);
  }

  actualizarEventoTexto(evento: Event): void {
    this.eventoTexto.set((evento.target as HTMLTextAreaElement).value);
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

  abrirEdicion(): void {
    if (this.modoAlta() || !this.puedeModificar()) return;
    this.formulario.set(formularioDe(this.cabecera()));
    this.editError.set(null);
    this.editando.set(true);
  }

  cancelarEdicion(): void {
    this.editando.set(false);
    this.editError.set(null);
  }

  actualizarTexto(campo: CampoTexto, evento: Event): void {
    const valor = leerValor(evento);
    this.formulario.update((actual) => {
      const siguiente = { ...actual };
      siguiente[campo] = valor;
      return siguiente;
    });
  }

  actualizarBooleano(
    campo: 'atiendeGenero' | 'asumidoMinistro' | 'priorizado',
    evento: Event,
  ): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.formulario.update((actual) => {
      if (campo === 'atiendeGenero') return { ...actual, atiendeGenero: marcado };
      if (campo === 'asumidoMinistro') return { ...actual, asumidoMinistro: marcado };
      return { ...actual, priorizado: marcado };
    });
  }

  actualizarHito(campo: 'descripcion' | 'responsableTexto', evento: Event): void {
    const valor = leerValor(evento);
    if (campo === 'descripcion') {
      this.hitoNuevo.update((actual) => ({ ...actual, descripcion: valor }));
      return;
    }
    this.hitoNuevo.update((actual) => ({ ...actual, responsableTexto: valor }));
  }

  actualizarEstadoHitoNuevo(evento: Event): void {
    const valor = leerValor(evento);
    if (!this.esEstadoHitoCuatro(valor)) return;
    this.hitoNuevo.update((actual) => ({ ...actual, estado: valor }));
  }

  /**
   * Alta en tres bloques (RF-05): crea o usa el espacio de diálogo, vincula a
   * los actores participantes y registra los compromisos asumidos uno a uno.
   */
  private async guardarAlta(): Promise<void> {
    if (this.guardando()) return;

    const modo = this.modoEspacio();
    const espacioForm = this.formularioEspacio();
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
      if (this.demandasCaso().length > 0 && !borrador.demandaId) {
        this.editError.set('Seleccione la demanda que atiende el compromiso.');
        return;
      }
    }

    this.guardando.set(true);
    this.editError.set(null);
    let creado = false;
    try {
      let espacio = modo === 'existente' ? this.espacioElegido() : null;
      if (modo === 'nuevo') {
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
      if (!espacio) throw new Error('No se pudo determinar el espacio de diálogo.');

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

      const casoCode = espacio.casoCodigo;
      if (!casoCode) {
        throw new Error('El espacio de diálogo no tiene caso espejo asociado.');
      }
      for (const borrador of borradores) {
        const cuerpo: Record<string, unknown> = {
          casoCode,
          accion: borrador.accion.trim(),
          tipo: borrador.tipo,
          atiendeGenero: borrador.atiendeGenero,
        };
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
      this.editError.set(
        this.modoAlta()
          ? 'No tiene permisos para registrar compromisos.'
          : 'No tiene permisos para modificar este compromiso.',
      );
      return;
    }

    if (this.modoAlta()) {
      await this.guardarAlta();
      return;
    }

    const form = this.formulario();
    const accion = form.accion.trim();
    if (!accion) {
      this.editError.set('La acción comprometida es obligatoria.');
      return;
    }

    if (this.modoAlta()) {
      const caso = this.casoElegido();
      if (!caso?.codigo) {
        this.editError.set('Seleccione el caso al que pertenece el compromiso.');
        return;
      }

      // La demanda es obligatoria cuando el caso tiene alguna. Si el recurso
      // falla o el caso no registra demandas, no se bloquea el alta.
      if (this.estadoDemandas() === 'cargando' || this.estadoDemandas() === 'inactivo') {
        this.editError.set('Cargando las demandas del caso; vuelva a intentarlo en un instante.');
        return;
      }
      if (this.demandasCaso().length > 0 && !form.demandaId) {
        this.editError.set('Seleccione la demanda que atiende el compromiso.');
        return;
      }
    } else {
      if (!form.unidad.trim()) {
        this.editError.set('La unidad responsable es obligatoria.');
        return;
      }

      if (!(ESTADOS_COMPROMISO_CUATRO as readonly string[]).includes(form.estado)) {
        this.editError.set('El estado del compromiso no es válido.');
        return;
      }

      if (!this.cabecera().id) {
        this.editError.set('El compromiso no tiene identificador.');
        return;
      }
    }

    if (!(TIPOS_COMPROMISO as readonly string[]).includes(form.tipo)) {
      this.editError.set('El tipo de compromiso no es válido.');
      return;
    }

    const criterios = this.parsearCriterios(form.criteriosSmart);
    if (!criterios.ok) {
      this.editError.set('Los criterios SMART deben ser un objeto JSON válido.');
      return;
    }

    this.guardando.set(true);
    this.editError.set(null);

    let creado = false;

    try {
      if (this.modoAlta()) {
        const respuesta = await firstValueFrom(
          this.http.post<unknown>(urlApi('/v1/commitments'), this.cuerpoAlta(criterios.valor)),
        );
        creado = true;
        const idCreado = aDetalleCompromiso(respuesta).compromiso.id;
        if (idCreado) {
          for (const hito of this.hitosNuevos()) {
            try {
              await firstValueFrom(
                this.http.post<unknown>(
                  urlApi(`/v1/commitments/${encodeURIComponent(idCreado)}/hitos`),
                  this.cuerpoHito(hito),
                ),
              );
            } catch {
              // El compromiso ya existe: se cierra el alta y el hito fallido
              // puede añadirse desde la ficha del compromiso.
            }
          }
        }
      } else {
        const id = this.cabecera().id;
        const estadoActual = estadoCuatroDe(this.cabecera());
        const cambiaEstado = form.estado !== estadoActual;
        const tieneHitos = this.hitos().length > 0;
        let aplicarHitos = false;

        if (cambiaEstado && tieneHitos) {
          aplicarHitos =
            typeof window !== 'undefined' &&
            window.confirm('¿Aplicar estado a todos los hitos registrados?');
        }

        const cuerpo: Record<string, unknown> = {
          accion,
          descripcionInicial: form.descripcionInicial.trim() || null,
          tipo: form.tipo,
          clasificacionAlcance: form.clasificacionAlcance || null,
          formalVerbal: form.formalVerbal || null,
          asumidoMinistro: form.asumidoMinistro,
          unidad: form.unidad.trim(),
          nivelGobierno: form.nivelGobierno || null,
          alcance: form.alcance || null,
          atiendeGenero: form.atiendeGenero,
          criteriosSmart: criterios.valor,
          evidenciaUri: form.evidenciaUri.trim() || null,
          fechaVencimiento: form.fechaVencimiento.trim() || null,
          ...this.camposPuntoFocal(form),
        };

        // La marca manual sólo la envía un rol autorizado (Dirección OAIPCS).
        if (this.capacidades.esDireccion()) {
          cuerpo['priorizado'] = form.priorizado;
        }

        // Si el usuario no confirma, el cambio de estado no se envía y el
        // compromiso conserva el estado calculado por sus hitos.
        if (cambiaEstado && (!tieneHitos || aplicarHitos)) {
          cuerpo['estado'] = form.estado;
          if (tieneHitos) cuerpo['aplicarHitos'] = true;
        }

        if (form.fechaInicio.trim()) {
          cuerpo['fechaInicio'] = form.fechaInicio.trim();
        }

        await firstValueFrom(
          this.http.patch<unknown>(urlApi(`/v1/commitments/${encodeURIComponent(id)}`), cuerpo),
        );
        this.editando.set(false);
        this.recurso.recargar();
        this.historialRecurso.recargar();
        this.actualizado.emit();
      }
    } catch (fallo) {
      this.editError.set(this.modoAlta() ? aErrorApi(fallo).message : this.mensajeDeError(fallo));
    } finally {
      this.guardando.set(false);
    }

    if (creado) this.creado.emit();
  }

  /**
   * Cuerpo de `POST /api/v1/commitments`. El servidor exige `accion` y una
   * referencia de caso, genera el código y deriva el estado inicial
   * (`Por iniciar`), así que no se envía `estado`. Sólo viajan los campos con
   * valor y los que `createCommitment` lee de verdad.
   */
  private cuerpoAlta(criterios: unknown): Record<string, unknown> {
    const form = this.formulario();
    const caso = this.casoElegido();
    const cuerpo: Record<string, unknown> = {
      casoCode: caso?.codigo ?? '',
      accion: form.accion.trim(),
      tipo: form.tipo,
      atiendeGenero: form.atiendeGenero,
      asumidoMinistro: form.asumidoMinistro,
    };

    if (form.descripcionInicial.trim()) {
      cuerpo['descripcionInicial'] = form.descripcionInicial.trim();
    }
    if (form.demandaId) cuerpo['demandaId'] = form.demandaId;

    const unidad = form.unidad.trim();
    if (unidad) cuerpo['unidad'] = unidad;
    if (form.clasificacionAlcance) cuerpo['clasificacionAlcance'] = form.clasificacionAlcance;
    if (form.formalVerbal) cuerpo['formalVerbal'] = form.formalVerbal;
    if (form.nivelGobierno) cuerpo['nivelGobierno'] = form.nivelGobierno;
    if (form.alcance) cuerpo['alcance'] = form.alcance;

    const evidenciaUri = form.evidenciaUri.trim();
    if (evidenciaUri) cuerpo['evidenciaUri'] = evidenciaUri;

    const fechaInicio = form.fechaInicio.trim();
    if (fechaInicio) cuerpo['fechaInicio'] = fechaInicio;

    const fechaVencimiento = form.fechaVencimiento.trim();
    if (fechaVencimiento) cuerpo['fechaVencimiento'] = fechaVencimiento;

    if (criterios !== null) cuerpo['criteriosSmart'] = criterios;

    // El punto focal viaja por una sola vía: cuenta o texto libre, nunca ambas.
    const usuarioId = form.puntoFocalUsuarioId.trim();
    const textoPuntoFocal = form.puntoFocalTexto.trim();
    if (usuarioId) cuerpo['puntoFocalUsuarioId'] = usuarioId;
    else if (textoPuntoFocal) cuerpo['puntoFocalTexto'] = textoPuntoFocal;

    return cuerpo;
  }

  /**
   * Campos del punto focal para el `PATCH`: se envía la vía elegida y se limpia
   * la contraria si el registro traía valor, para no dejar ambos poblados.
   */
  private camposPuntoFocal(form: FormularioCompromiso): Record<string, unknown> {
    const usuarioId = form.puntoFocalUsuarioId.trim();
    const textoLibre = form.puntoFocalTexto.trim();
    const actual = this.cabecera();

    if (usuarioId) {
      const cambios: Record<string, unknown> = { puntoFocalUsuarioId: usuarioId };
      if (actual.puntoFocalTexto) cambios['puntoFocalTexto'] = null;
      return cambios;
    }

    const cambios: Record<string, unknown> = { puntoFocalTexto: textoLibre || null };
    if (actual.puntoFocalUsuarioId) cambios['puntoFocalUsuarioId'] = null;
    return cambios;
  }

  private cuerpoHito(form: FormularioHito): Record<string, unknown> {
    const cuerpo: Record<string, unknown> = {
      descripcion: form.descripcion.trim(),
      estado: form.estado,
    };
    if (form.responsableTexto.trim()) {
      cuerpo['responsableTexto'] = form.responsableTexto.trim();
    }
    return cuerpo;
  }

  private limpiarHitoNuevo(): void {
    this.hitoNuevo.set({
      descripcion: '',
      estado: 'Pendiente',
      responsableTexto: this.cabecera().unidad ?? '',
    });
  }

  async anadirHito(): Promise<void> {
    if (!this.puedeEscribirHitos()) {
      this.hitosError.set('No tiene permisos para registrar hitos.');
      return;
    }

    const form = this.hitoNuevo();
    const descripcion = form.descripcion.trim();
    if (!descripcion) {
      this.hitosError.set('La descripción del hito es obligatoria.');
      return;
    }

    // En el alta el compromiso aún no existe: el hito se guarda en memoria y
    // se crea justo después de `POST /v1/commitments`.
    if (this.modoAlta()) {
      this.hitosNuevos.update((actuales) => [...actuales, { ...form, descripcion }]);
      this.hitosError.set(null);
      this.limpiarHitoNuevo();
      return;
    }

    const id = this.cabecera().id;
    if (!id) {
      this.hitosError.set('El compromiso no tiene identificador.');
      return;
    }

    this.hitoGuardando.set(true);
    this.hitosError.set(null);

    try {
      await firstValueFrom(
        this.http.post<unknown>(
          urlApi(`/v1/commitments/${encodeURIComponent(id)}/hitos`),
          this.cuerpoHito(form),
        ),
      );
      this.limpiarHitoNuevo();
      this.recurso.recargar();
      this.historialRecurso.recargar();
      this.actualizado.emit();
    } catch (fallo) {
      this.hitosError.set(this.mensajeDeError(fallo, 'Revise la fecha real del hito.'));
    } finally {
      this.hitoGuardando.set(false);
    }
  }

  quitarHitoPendiente(indice: number): void {
    this.hitosNuevos.update((actuales) => actuales.filter((_, i) => i !== indice));
  }

  async cambiarEstadoHito(hito: Hito, evento: Event): Promise<void> {
    const select = evento.target as HTMLSelectElement;
    const nuevo = select.value;
    const estadoActual = estadoHitoCuatroDe(hito);

    if (!this.esEstadoHitoCuatro(nuevo) || nuevo === estadoActual) return;

    if (!this.puedeEscribirHitos()) {
      select.value = estadoActual;
      this.hitosError.set('No tiene permisos para cambiar el estado de un hito.');
      return;
    }

    const id = this.cabecera().id;
    if (!id) {
      select.value = estadoActual;
      this.hitosError.set('El compromiso no tiene identificador.');
      return;
    }

    this.hitoCambiando.set(hito.id);
    this.hitosError.set(null);

    try {
      await firstValueFrom(
        this.http.patch<unknown>(
          urlApi(`/v1/commitments/${encodeURIComponent(id)}/hitos/${encodeURIComponent(hito.id)}`),
          { estado: nuevo },
        ),
      );
      this.recurso.recargar();
      this.historialRecurso.recargar();
      this.actualizado.emit();
    } catch (fallo) {
      select.value = estadoActual;
      this.hitosError.set(this.mensajeDeError(fallo));
    } finally {
      this.hitoCambiando.set(null);
    }
  }

  async cambiarResponsableHito(hito: Hito, evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const nuevo = input.value.trim();
    const actual = (hito.responsableTexto ?? '').trim();

    if (nuevo === actual) return;

    if (!this.puedeModificar()) {
      input.value = actual;
      this.hitosError.set('No tiene permisos para modificar este compromiso.');
      return;
    }

    const id = this.cabecera().id;
    if (!id) {
      input.value = actual;
      this.hitosError.set('El compromiso no tiene identificador.');
      return;
    }

    this.hitoCambiando.set(hito.id);
    this.hitosError.set(null);

    try {
      await firstValueFrom(
        this.http.patch<unknown>(
          urlApi(`/v1/commitments/${encodeURIComponent(id)}/hitos/${encodeURIComponent(hito.id)}`),
          { responsableTexto: nuevo || null },
        ),
      );
      this.recurso.recargar();
      this.historialRecurso.recargar();
      this.actualizado.emit();
    } catch (fallo) {
      input.value = actual;
      this.hitosError.set(this.mensajeDeError(fallo));
    } finally {
      this.hitoCambiando.set(null);
    }
  }

  async cambiarDescripcionHito(hito: Hito, evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const nuevo = input.value.trim();
    const actual = (hito.descripcion ?? '').trim();

    if (nuevo === actual) return;
    if (!nuevo) {
      input.value = actual;
      this.hitosError.set('La descripción del hito es obligatoria.');
      return;
    }
    if (!this.puedeModificar()) {
      input.value = actual;
      this.hitosError.set('No tiene permisos para modificar este compromiso.');
      return;
    }

    const id = this.cabecera().id;
    if (!id) {
      input.value = actual;
      this.hitosError.set('El compromiso no tiene identificador.');
      return;
    }

    this.hitoCambiando.set(hito.id);
    this.hitosError.set(null);

    try {
      await firstValueFrom(
        this.http.patch<unknown>(
          urlApi(`/v1/commitments/${encodeURIComponent(id)}/hitos/${encodeURIComponent(hito.id)}`),
          { descripcion: nuevo },
        ),
      );
      this.recurso.recargar();
      this.historialRecurso.recargar();
      this.actualizado.emit();
    } catch (fallo) {
      input.value = actual;
      this.hitosError.set(this.mensajeDeError(fallo));
    } finally {
      this.hitoCambiando.set(null);
    }
  }


  fechaTexto(valor: string | null | undefined): string {
    return formatearFecha(valor);
  }

  fechaLarga(valor: string | null | undefined): string {
    return formatearFechaLarga(valor);
  }

  estadoHitoCuatro(hito: Hito): EstadoHitoCuatro {
    return estadoHitoCuatroDe(hito);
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

  /** Item 16: etiqueta legible de la clasificación de alcance. */
  clasificacionAlcanceTexto(valor: string | null | undefined): string {
    return etiquetaClasificacionAlcance(valor);
  }

  /** Item 16: etiqueta legible del carácter formal o verbal. */
  formalVerbalTexto(valor: string | null | undefined): string {
    return etiquetaFormalVerbal(valor);
  }

  esAlcanceConocido(valor: string): boolean {
    return this.alcancesFormulario().some((opcion) => opcion.valor === valor);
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

  private esEstadoHitoCuatro(valor: string): valor is EstadoHitoCuatro {
    return (this.estadosHitoCuatro as readonly string[]).includes(valor);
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

  private parsearCriterios(textoCrudo: string): ResultadoCriterios {
    const limpio = textoCrudo.trim();
    if (!limpio) return { ok: true, valor: null };

    try {
      const valor: unknown = JSON.parse(limpio);
      if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
        return { ok: false };
      }
      return { ok: true, valor };
    } catch {
      return { ok: false };
    }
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
