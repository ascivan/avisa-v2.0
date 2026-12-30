import type { PoolClient } from "pg";
import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { nextSequentialCode } from "../codes";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";
import { anularRegistro, restaurarRegistro } from "./anulacion";
import { createAdjunto } from "./adjuntos";
import { createDocument } from "./documents";
import { filtroRegionesSql } from "./regiones-filtro";
import {
  ESTADO_SEGUIMIENTO_META,
  ReglaError,
  esEstadoTerminal,
  estadoLegadoDesdeSeguimiento,
  estadoSeguimientoDesdeLegado,
  estadoSeguimientoPorId,
  exigirRolEscrituraSeguimiento,
  hashContenido,
  normalizarClase,
  normalizarClave,
  normalizarClimaSocial,
  normalizarEstadoSeguimiento,
  normalizarFuenteTipo,
  normalizarMadurezProbatoria,
  politicaFuente,
  resolveEstadoLegadoId,
  validarCadencia,
  validarClima,
  validarDocumentoFuenteId,
  validarFuente,
  validarFuenteTipo,
  validarMadurez,
  validarTransicion,
  type CamposEfectivos,
  type ClaseCompromiso,
  type EstadoSeguimientoCodigo,
} from "./commitments-reglas";
import {
  camposEfectivosDesdeFila,
  insertarCorte,
  listActualizaciones,
  resolverEstadoSeguimientoBody,
  type ActualizacionCorte,
} from "./commitments-seguimiento";
import {
  aplicarEstadoAHitosConHistorial,
  recalcularEstadoSeguimiento,
} from "./commitments-hitos";
import { listVinculos, type VinculoItem } from "./commitments-vinculos";
import {
  calcularBloqueoCronico,
  calcularCumplidoEnPapel,
  calcularLegitimidad,
  calcularRiesgoPolitico,
  evaluarCalidadRespuesta,
  normalizarExpectativaConfianza,
  normalizarLegitimidad,
  normalizarPercepcionActores,
  normalizarRespaldoDirectivo,
  normalizarRiesgoRecurrencia,
  type CalidadRespuesta,
  type ExpectativaConfianza,
  type Legitimidad,
  type PercepcionActores,
  type RespaldoDirectivo,
  type RiesgoRecurrencia,
} from "./commitments-extensiones-reglas";
import {
  listEscalamientos,
  type EscalamientoItem,
} from "./commitments-escalamientos";
import {
  listSesionesMediacion,
  type SesionMediacionItem,
} from "./commitments-mediacion";
import {
  getRendicionCuentas,
  listDevoluciones,
  listPercepciones,
  type DevolucionItem,
  type PercepcionItem,
  type RendicionCuentas,
} from "./commitments-devoluciones";
import {
  listSensemaking,
  type SensemakingItem,
} from "./commitments-sensemaking";
import {
  getClimaHistorial,
  listActoresVinculo,
  type ActorVinculoItem,
} from "./commitments-actores";
import {
  listClimaReportes,
  type ClimaReporteItem,
} from "./commitments-clima";
import {
  calcularTendenciaClima,
  type ClimaHistorialItem,
  type TendenciaClima,
} from "./commitments-extensiones-reglas";
import { getFeatureFlags } from "./feature-flags";
import {
  featureFlagActivo,
  resolverIncludesExtension,
} from "./feature-flags-reglas";

/**
 * Columnas de un compromiso compartidas por list y detail.
 *
 * `fecha_vencimiento` es la fecha manual (puede ser null). El vencimiento
 * efectivo combina esa fecha con el próximo hito no terminal: ver
 * `fechaVencimientoEfectiva` / `origenVencimiento` en mapItem.
 */
const FECHA_EFECTIVA_SQL =
  "greatest(cmp.fecha_ultima_actualizacion, hm.max_hito)";
const DIAS_SIN_ACTUALIZACION_SQL = `case
  when ${FECHA_EFECTIVA_SQL} is null then null
  else greatest(0, floor(extract(epoch from (now() - ${FECHA_EFECTIVA_SQL})) / 86400))::int
end`;
const ALERTA_ACTUALIZACION_SQL = `case
  when cmp.clase = 'accion_sensible' then
    coalesce(
      case
        when ${FECHA_EFECTIVA_SQL} is null then false
        else greatest(0, floor(extract(epoch from (now() - ${FECHA_EFECTIVA_SQL})) / 86400))::int >= coalesce(cmp.cadencia_dias, 21)
      end,
      false
    )
  else
    coalesce(
      ${FECHA_EFECTIVA_SQL}
        + make_interval(months => coalesce(cmp.cadencia_meses, 1)::int)
        <= now(),
      false
    )
end`;

const BLOQUEO_CRONICO_SQL = `(
  cmp.clase = 'accion_sensible'
  and ${DIAS_SIN_ACTUALIZACION_SQL} is not null
  and ${DIAS_SIN_ACTUALIZACION_SQL} >= 2 * coalesce(cmp.cadencia_dias, 21)
)`;

// Regla canónica compartida con el frontend (`cumplidoEnPapelDe`): clima en
// riesgo, riesgo de recurrencia alto o ausencia de evidencia de recepción
// social. La percepción y la legitimidad no forman parte de la regla.
const CUMPLIDO_EN_PAPEL_SQL = `(
  es.codigo = 'cumplido'
  and (
    cmp.clima_social in ('cuestionado', 'tension_latente')
    or cmp.riesgo_recurrencia = 'alto'
    or coalesce(btrim(cmp.evidencia_recepcion_social), '') = ''
  )
)`;

const RIESGO_POLITICO_SQL = `(
  cmp.priorizado = true
  or (${ALERTA_ACTUALIZACION_SQL}) = true
  or exists (
    select 1 from core.compromiso_conflictos cf
     where cf.compromiso_id = cmp.id
       and cf.estado in ('abierto', 'en_mediacion')
  )
  or core.normalizar_ref(coalesce(nr.codigo, '')) = core.normalizar_ref('Alto')
)`;

const LEGITIMIDAD_SQL = `case
  when cmp.legitimidad_territorial is not null then cmp.legitimidad_territorial
  when cmp.clima_social = 'cuestionado'
    or cmp.expectativa_confianza = 'baja'
    or cmp.percepcion_actores = 'desfavorable'
    or (${CUMPLIDO_EN_PAPEL_SQL})
    then 'baja'
  when cmp.clima_social = 'tension_latente'
    or cmp.expectativa_confianza = 'media'
    or cmp.percepcion_actores = 'neutra'
    then 'media'
  else 'alta'
end`;

const COMMITMENT_COLUMNS = `
  cmp.id,
  cmp.codigo_compromiso as codigo,
  cmp.accion_compromiso as accion,
  cmp.caso_id as caso_id,
  c.codigo_caso as caso_code,
  c.nombre_caso as caso_titulo,
  -- Región heredada del caso: la principal de caso_regiones o, si falta,
  -- casos.region_principal_id.
  coalesce(reg.nombre, rp.nombre) as region,
  -- Espacio de diálogo real del caso, derivado por la 1:1 mesas_dialogo.caso_id
  -- (migración 81). Un caso común no tiene mesa y estos campos vienen nulos.
  m.id as mesa_caso_id,
  m.codigo as mesa_caso_codigo,
  m.titulo as mesa_caso_titulo,
  m.tipo_espacio_id as mesa_caso_tipo_espacio_id,
  te_esp.nombre as mesa_caso_tipo_espacio,
  -- Mesa de origen del compromiso multisectorial (migración 114).
  cmp.mesa_id as mesa_origen_id,
  mo.codigo as mesa_origen_codigo,
  mo.titulo as mesa_origen_titulo,
  mo.tipo_espacio_id as mesa_origen_tipo_espacio_id,
  te_mo.nombre as mesa_origen_tipo_espacio,
  cmp.tipo_compromiso as tipo,
  replace(cmp.nivel_gobierno, '_', ' ') as nivel_gobierno,
  ec.codigo as estado,
  ec.categoria as estado_categoria,
  ec.es_terminal as terminal,
  es.codigo as estado_seguimiento,
  es.es_terminal as estado_seguimiento_terminal,
  to_char(cmp.fecha_inicio, 'YYYY-MM-DD') as fecha_inicio,
  to_char(cmp.fecha_vencimiento, 'YYYY-MM-DD') as fecha_vencimiento,
  uo.siglas as unidad,
  -- Institución dueña del área responsable: la unidad orgánica pertenece a una
  -- entidad (tenant), así que el compromiso hereda siglas y nombre de ella.
  en.siglas as entidad_siglas,
  en.nombre as entidad_nombre,
  ag.codigo as alcance,
  te.nombre as tematica,
  -- Vínculo a la demanda y punto focal del compromiso (migración 41).
  cmp.demanda_id as demanda_id,
  dm.codigo_legado as demanda_codigo,
  cmp.punto_focal_usuario_id as punto_focal_usuario_id,
  cmp.punto_focal_texto as punto_focal_texto,
  pf.nombre as punto_focal_usuario_nombre,
  cmp.atiende_brecha_genero as atiende_genero,
  cmp.clasificacion_alcance as clasificacion_alcance,
  cmp.formal_verbal as formal_verbal,
  cmp.asumido_ministro as asumido_ministro,
  cmp.evidencia_cumplimiento_uri as evidencia_uri,
  cmp.criterios_smart as criterios_smart,
  cmp.documento_origen_id as documento_origen_id,
  cmp.origen_dato as origen,
  cmp.confidence::float8 as confianza,
  cmp.es_validado_humano as validado,
  cmp.nivel_clasificacion as clasificacion,
  cmp.priorizado as priorizado,
  cmp.priorizado_origen as priorizado_origen,
  cmp.anulado_en as anulado_en,
  cmp.motivo_anulacion as motivo_anulacion,
  cmp.anulado_por as anulado_por,
  ua.nombre as anulado_por_nombre,
  cmp.anulacion_id as anulacion_id,
  cmp.clase as clase,
  cmp.titulo as titulo,
  cmp.descripcion_inicial as descripcion_inicial,
  cmp.descripcion_actual as descripcion_actual,
  cmp.fecha_ultima_actualizacion as fecha_ultima_actualizacion,
  ${FECHA_EFECTIVA_SQL} as fecha_ultima_actualizacion_efectiva,
  ${DIAS_SIN_ACTUALIZACION_SQL} as dias_sin_actualizacion,
  ${ALERTA_ACTUALIZACION_SQL} as alerta_actualizacion,
  cmp.fuente_tipo as fuente_tipo,
  cmp.fuente_actualizacion as fuente_actualizacion,
  cmp.documento_fuente_id as documento_fuente_id,
  cmp.cadencia_meses as cadencia_meses,
  cmp.cadencia_dias as cadencia_dias,
  cmp.madurez_probatoria as madurez_probatoria,
  cmp.clima_social as clima_social,
  cmp.clima_social_nota as clima_social_nota,
  cmp.version as version,
  cmp.es_legado as es_legado,
  cmp.ia_extraccion_id as ia_extraccion_id,
  cmp.ia_campos_aprobados as ia_campos_aprobados,
  cmp.respaldo_directivo as respaldo_directivo,
  cmp.requerimiento_oficio as requerimiento_oficio,
  to_char(cmp.requerimiento_fecha, 'YYYY-MM-DD') as requerimiento_fecha,
  cmp.requerimiento_destinatario as requerimiento_destinatario,
  cmp.causa_raiz as causa_raiz,
  cmp.medida_preventiva as medida_preventiva,
  cmp.riesgo_recurrencia as riesgo_recurrencia,
  to_char(cmp.proxima_revision_recurrencia, 'YYYY-MM-DD') as proxima_revision_recurrencia,
  cmp.resultados_intangibles as resultados_intangibles,
  cmp.evidencia_recepcion_social as evidencia_recepcion_social,
  cmp.expectativa_confianza as expectativa_confianza,
  cmp.percepcion_actores as percepcion_actores,
  cmp.percepcion_actores_nota as percepcion_actores_nota,
  cmp.legitimidad_territorial as legitimidad_territorial,
  nr.codigo as caso_nivel_riesgo,
  ${BLOQUEO_CRONICO_SQL} as bloqueo_cronico,
  ${CUMPLIDO_EN_PAPEL_SQL} as cumplido_en_papel,
  ${RIESGO_POLITICO_SQL} as riesgo_politico,
  ${LEGITIMIDAD_SQL} as legitimidad,
  -- Última actualización: el cambio más reciente del compromiso, de sus hitos
  -- o de sus adjuntos (migración 94 añade hitos_compromiso.actualizado_en).
  greatest(
    cmp.updated_at,
    coalesce((select max(h.actualizado_en) from core.hitos_compromiso h where h.compromiso_id = cmp.id), cmp.updated_at)
  ) as ultima_actualizacion,
  to_char(current_date, 'YYYY-MM-DD') as today
`;

const COMMITMENT_FROM = `
  from core.compromisos cmp
  left join core.casos c on c.id = cmp.caso_id
  left join core.cat_niveles_riesgo nr on nr.id = c.nivel_riesgo_id
  left join core.regiones rp on rp.id = c.region_principal_id
  left join lateral (
    select rg.nombre
      from core.caso_regiones cr
      join core.regiones rg on rg.id = cr.region_id
     where cr.caso_id = c.id
     order by cr.es_principal desc, rg.nombre
     limit 1
  ) reg on true
  left join core.mesas_dialogo m on m.caso_id = cmp.caso_id
  left join core.cat_tipos_espacio_dialogo te_esp on te_esp.id = m.tipo_espacio_id
  left join core.mesas_dialogo mo on mo.id = cmp.mesa_id
  left join core.cat_tipos_espacio_dialogo te_mo on te_mo.id = mo.tipo_espacio_id
  left join core.cat_estados_compromiso ec on ec.id = cmp.estado_id
  left join core.cat_estados_seguimiento es on es.id = cmp.estado_seguimiento_id
  left join core.cat_unidades_organicas uo on uo.id = cmp.unidad_responsable_id
  left join core.entidades en on en.id = uo.entidad_id
  left join core.cat_alcances_geograficos ag on ag.id = cmp.alcance_id
  left join core.cat_tematicas te on te.id = cmp.tematica_id
  left join core.demandas dm on dm.id = cmp.demanda_id
  left join core.usuarios pf on pf.id = cmp.punto_focal_usuario_id
  left join core.usuarios ua on ua.id = cmp.anulado_por
  left join lateral (
    select max(h.actualizado_en) as max_hito
      from core.hitos_compromiso h
     where h.compromiso_id = cmp.id
       and h.anulado_en is null
  ) hm on true
`;

/**
 * Vencimiento efectivo de un compromiso: la fecha manual prevalece y, si
 * falta, se usa la del próximo hito no terminal (el más temprano con fecha).
 * Es la misma regla que `mapItem` y la que muestra la columna «Vencimiento»
 * de la tabla, de modo que el calendario y el listado no se contradicen.
 *
 * Vive en el WHERE y en el ORDER BY del rango de fechas, nunca se concatena
 * un valor: los límites van como parámetros `$n`.
 */
// Los hitos no llevan fecha ni plazo: el vencimiento es sólo el manual del
// compromiso (`core.compromisos.fecha_vencimiento`).
const VENCIMIENTO_EFECTIVO = "cmp.fecha_vencimiento";

const HITOS_LIST_JSON = `
  coalesce((
    select json_agg(json_build_object(
             'id', h.id,
             'codigo', h.codigo_hito,
             'descripcion', h.descripcion_hito,
             'fecha', null::text,
             'fechaReal', null::text,
             'estado', replace(eh.codigo, '_', ' '),
             'terminal', eh.es_terminal,
             'responsableTexto', h.responsable_texto,
             'responsableUsuarioId', h.responsable_usuario_id,
             'unidadResponsableId', h.unidad_responsable_id,
             'unidad', uo.siglas,
             'madurezProbatoria', h.madurez_probatoria,
             'fuenteTipo', h.fuente_tipo,
             'fuenteActualizacion', h.fuente_actualizacion,
             'documentoFuenteId', h.documento_fuente_id,
             'fechaTexto', null::text,
             'fechaRealTexto', null::text,
             'actualizadoEn', h.actualizado_en,
             'actualizadoPor', h.actualizado_por,
             'actualizadoPorNombre', hu.nombre
           ) order by h.codigo_hito)
      from core.hitos_compromiso h
      left join core.cat_estados_hito eh on eh.id = h.estado_id
      left join core.cat_unidades_organicas uo on uo.id = h.unidad_responsable_id
      left join core.usuarios hu on hu.id = h.actualizado_por
     where h.compromiso_id = cmp.id
  ), '[]'::json)
`;

const HITOS_DETAIL_JSON = `
  coalesce((
    select json_agg(json_build_object(
             'id', h.id,
             'codigo', h.codigo_hito,
             'descripcion', h.descripcion_hito,
             'fecha', null::text,
             'fechaReal', null::text,
             'estado', replace(eh.codigo, '_', ' '),
             'terminal', eh.es_terminal,
             'validacion', null::text,
             'descripcionEvidencia', null::text,
             'linkEvidencia', null::text,
             'responsableTexto', h.responsable_texto,
             'responsableUsuarioId', h.responsable_usuario_id,
             'unidadResponsableId', h.unidad_responsable_id,
             'unidad', uo.siglas,
             'madurezProbatoria', h.madurez_probatoria,
             'fuenteTipo', h.fuente_tipo,
             'fuenteActualizacion', h.fuente_actualizacion,
             'documentoFuenteId', h.documento_fuente_id,
             'fechaTexto', null::text,
             'fechaRealTexto', null::text,
             'actualizadoEn', h.actualizado_en,
             'actualizadoPor', h.actualizado_por,
             'actualizadoPorNombre', hu.nombre
           ) order by h.codigo_hito)
      from core.hitos_compromiso h
      left join core.cat_estados_hito eh on eh.id = h.estado_id
      left join core.cat_unidades_organicas uo on uo.id = h.unidad_responsable_id
      left join core.usuarios hu on hu.id = h.actualizado_por
     where h.compromiso_id = cmp.id
  ), '[]'::json)
`;

export type CommitmentListQuery = {
  q?: string;
  caso?: string;
  /** Código de la mesa de diálogo (`core.mesas_dialogo.codigo`, p. ej. `OAIPCS-001`). */
  mesa?: string;
  /**
   * `true` restringe a los compromisos cuyo caso está enlazado a una mesa de
   * diálogo (`core.mesas_dialogo.caso_id`, migración 81). Es el filtro «solo
   * mesas»; un caso común sin mesa queda fuera. Sin el campo no se filtra.
   */
  soloMesas?: boolean;
  /**
   * `true` restringe a los compromisos que no cuelgan de una mesa de diálogo
   * (`core.mesas_dialogo.caso_id` nulo), es decir, los compromisos de casos
   * comunes. Es el complemento de `soloMesas`; sin el campo no se filtra.
   */
  soloCasos?: boolean;
  estado?: string;
  unidad?: string;
  tipo?: string;
  nivelGobierno?: string;
  atiendeGenero?: string;
  /** Región heredada del caso (`core.regiones.nombre`). */
  region?: string;
  /** Varias regiones (regiones del sectorista elegido en la cabecera). */
  regiones?: string[];
  /** Compromiso concreto (id o código) para el formulario compartido. */
  compromiso?: string;
  /** Lista de compromisos seleccionados (ids o códigos) para el formulario compartido. */
  compromisos?: string[];
  /** Temática del compromiso (`core.cat_tematicas.nombre`). */
  tematica?: string;
  /** `true`/`false` para filtrar por la marca «Priorizado» (migración 108). */
  priorizado?: string;
  /**
   * Pestaña del listado: `vigentes` (no terminales), `cumplidos`,
   * `desestimados` o `todos`. Sin valor no se filtra.
   */
  tab?: string;
  /**
   * Origen derivado del tipo de espacio: `espacio` (espacio sin norma) o
   * `mesa` (espacio constituido por norma). Sin valor no se filtra.
   */
  origen?: string;
  /** Orden por columna en el servidor (`columna:asc|desc`). */
  sort?: string;
  /** `YYYY-MM-DD` inclusive; filtra por el vencimiento efectivo. */
  vencimientoDesde?: string;
  /** `YYYY-MM-DD` inclusive; filtra por el vencimiento efectivo. */
  vencimientoHasta?: string;
  /**
   * `true` lista la papelera: añade `anulado_en is not null`. Requiere abrir
   * la RLS con `withSession(..., { verAnulados: true })`; si no, la política
   * sigue ocultando las filas y el listado sale vacío.
   */
  incluirAnulados?: boolean;
  /** `true` excluye los compromisos en estado terminal (cumplido, desestimado…). */
  excluirTerminales?: boolean;
  /** Clase del registro: `compromiso` (default), `accion_sensible`, `multisectorial` o `all`. */
  clase?: string;
  /** Estado de seguimiento de 5 valores. */
  estadoSeguimiento?: string;
  /** Clima social: alineado, tension_latente o cuestionado. */
  climaSocial?: string;
  /** Madurez probatoria: verbal, borrador o con_evidencia. */
  madurezProbatoria?: string;
  /** Booleano tolerante para filtrar por alerta de cadencia. */
  alertaActualizacion?: string;
  /** Respaldo directivo: ninguno, sectorista, direccion o alta_direccion. */
  respaldoDirectivo?: string;
  /** Booleano tolerante: acción sensible con dos ciclos sin movimiento. */
  bloqueoCronico?: string;
  /** Booleano tolerante: cumplido con clima en riesgo o sin evidencia social. */
  cumplidoEnPapel?: string;
  /** Booleano tolerante: priorizado, alerta, conflicto abierto o caso de riesgo alto. */
  riesgoPolitico?: string;
  /** Semáforo de legitimidad: alta, media o baja. */
  legitimidad?: string;
  /** Riesgo de recurrencia: bajo, medio o alto. */
  riesgoRecurrencia?: string;
  /** Expectativa/confianza de actores: alta, media o baja. */
  expectativaConfianza?: string;
  /** Percepción de actores: favorable, neutra o desfavorable. */
  percepcionActores?: string;
  /** UUID de la mesa de origen (compromisos multisectoriales). */
  mesaId?: string;
  /** Siglas del área responsable (alias de `unidad`). */
  area?: string;
  /** Tipo de vínculo: deriva_de o vinculado_a. */
  vinculo?: string;
  /** Compromiso (id o código) con el que debe existir el vínculo. */
  vinculoId?: string;
  page?: number;
  pageSize?: number;
};

export type CommitmentHito = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  fecha: string | null;
  fechaReal: string | null;
  estado: string | null;
  terminal: boolean | null;
  /** Responsable escrito en el origen, sin usuario resuelto. */
  responsableTexto: string | null;
  /** Usuario del equipo resuelto como responsable; excluyente con el texto. */
  responsableUsuarioId: string | null;
  /** Unidad orgánica responsable del hito. */
  unidadResponsableId?: number | null;
  unidad?: string | null;
  madurezProbatoria?: string | null;
  fuenteTipo?: string | null;
  fuenteActualizacion?: string | null;
  documentoFuenteId?: string | null;
  /** Fecha sin tipar (`No aplica`, `Julio 2026`); convive con `fecha` nula. */
  fechaTexto: string | null;
  fechaRealTexto: string | null;
  /** Marca automática de la última actualización del hito. */
  actualizadoEn: string | null;
  /** Usuario que actualizó el hito; `null` si no se puede resolver. */
  actualizadoPor: string | null;
  actualizadoPorNombre: string | null;
};

export type CommitmentHitoDetail = CommitmentHito & {
  validacion: string | null;
  descripcionEvidencia: string | null;
  linkEvidencia: string | null;
};

export type CommitmentProximoHito = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  fecha: string;
  estado: string | null;
};

export type CommitmentListItem = {
  id: string;
  codigo: string;
  accion: string;
  casoId: string | null;
  casoCode: string | null;
  casoTitulo: string | null;
  /** Región heredada del caso (`core.regiones.nombre`). */
  region: string | null;
  /** Espacio de diálogo real del caso (`core.mesas_dialogo`), si el caso lo es. */
  mesaId: string | null;
  mesaCodigo: string | null;
  mesaTitulo: string | null;
  /** Tipo de espacio del que se deriva el Origen (Espacio de diálogo / Mesa). */
  mesaTipoEspacioId: number | null;
  mesaTipoEspacio: string | null;
  tipo: string | null;
  /** Item 16: progresivo_parcial | entendimiento_operativo | condicionado. */
  clasificacionAlcance: ClasificacionAlcance | null;
  /** Item 24: formal | verbal. */
  formalVerbal: FormalVerbal | null;
  /** Item 123: dimensión «asumido por el Señor Ministro». */
  asumidoMinistro: boolean;
  nivelGobierno: string | null;
  estado: string | null;
  estadoCategoria: string | null;
  terminal: boolean | null;
  fechaInicio: string | null;
  fechaVencimiento: string | null;
  fechaVencimientoEfectiva: string | null;
  origenVencimiento: "manual" | "hito" | null;
  unidad: string | null;
  /** Siglas de la institución dueña del área responsable (`core.entidades`). */
  institucionSiglas: string | null;
  /** Nombre completo de la institución dueña del área responsable. */
  institucionNombre: string | null;
  alcance: string | null;
  tematica: string | null;
  /** Demanda del caso que este compromiso atiende (`core.compromisos.demanda_id`). */
  demandaId: string | null;
  /** Código legado de la demanda (`core.demandas.codigo_legado`, p. ej. DEM-2026-0003). */
  demandaCodigo: string | null;
  /** Usuario punto focal resuelto; excluyente con `puntoFocalTexto`. */
  puntoFocalUsuarioId: string | null;
  /** Punto focal en texto libre; excluyente con `puntoFocalUsuarioId`. */
  puntoFocalTexto: string | null;
  /** Nombre del punto focal: usuario resuelto o, si no hay, el texto libre. */
  puntoFocal: string | null;
  atiendeGenero: boolean | null;
  evidenciaUri: string | null;
  criteriosSmart: unknown;
  documentoOrigenId: string | null;
  origen: string | null;
  confianza: number | null;
  validado: boolean | null;
  clasificacion: number | null;
  /** Marca «Priorizado» (migración 108). */
  priorizado: boolean;
  /** `MANUAL` o `AUTOMATICO`: origen de la marca «Priorizado». */
  priorizadoOrigen: string | null;
  /** Fecha de anulación en ISO 8601, o `null` si el registro está vigente. */
  anuladoEn: string | null;
  /** Motivo declarado al anular; sólo se puebla en la papelera. */
  motivoAnulacion: string | null;
  /** Usuario que anuló (id); sólo se puebla en la papelera. */
  anuladoPor: string | null;
  /** Nombre legible de quien anuló; `null` si no se puede resolver. */
  anuladoPorNombre: string | null;
  /** Lote de anulación al que pertenece la fila. */
  anulacionId: string | null;
  /** Fecha de última actualización del compromiso, sus hitos o adjuntos. */
  ultimaActualizacion: string | null;
  /** Clase del registro (migración 114). */
  clase: ClaseCompromiso;
  titulo: string | null;
  descripcionInicial: string | null;
  descripcionActual: string | null;
  estadoSeguimiento: EstadoSeguimientoCodigo;
  estadoSeguimientoTerminal: boolean;
  fechaUltimaActualizacion: string | null;
  fechaUltimaActualizacionEfectiva: string | null;
  diasSinActualizacion: number | null;
  alertaActualizacion: boolean;
  fuenteTipo: string | null;
  fuenteActualizacion: string | null;
  documentoFuenteId: string | null;
  cadenciaMeses: number | null;
  cadenciaDias: number | null;
  madurezProbatoria: string | null;
  climaSocial: string | null;
  climaSocialNota: string | null;
  version: number;
  esLegado: boolean;
  /** Extracción IA de alta que originó los campos aprobados (migración 117). */
  iaExtraccionId: string | null;
  /** Campos aprobados desde la extracción IA al guardar el alta. */
  iaCamposAprobados: string[] | null;
  respaldoDirectivo: RespaldoDirectivo;
  requerimientoOficio: string | null;
  requerimientoFecha: string | null;
  requerimientoDestinatario: string | null;
  causaRaiz: string | null;
  medidaPreventiva: string | null;
  riesgoRecurrencia: RiesgoRecurrencia | null;
  proximaRevisionRecurrencia: string | null;
  resultadosIntangibles: string | null;
  evidenciaRecepcionSocial: string | null;
  expectativaConfianza: ExpectativaConfianza | null;
  percepcionActores: PercepcionActores | null;
  percepcionActoresNota: string | null;
  legitimidadTerritorial: Legitimidad | null;
  bloqueoCronico: boolean;
  cumplidoEnPapel: boolean;
  riesgoPolitico: boolean;
  legitimidad: Legitimidad;
  calidadRespuesta: CalidadRespuesta;
  /** Mesa de origen del compromiso multisectorial (`core.compromisos.mesa_id`). */
  mesaOrigenId: string | null;
  hitos: CommitmentHito[];
  proximoHito: CommitmentProximoHito | null;
  vencido: boolean;
};

export type CommitmentListResult = {
  items: CommitmentListItem[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
};

export type CommitmentCaso = {
  id: string;
  code: string;
  title: string;
  estado: string | null;
};

export type CommitmentDocumento = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string | null;
};

export type CommitmentDetail = {
  commitment: CommitmentListItem & { hitos: CommitmentHitoDetail[] };
  caso: CommitmentCaso | null;
  documentoOrigen: CommitmentDocumento | null;
  mesa: { id: string; codigo: string | null; titulo: string | null } | null;
  vinculos?: VinculoItem[];
  actualizaciones?: ActualizacionCorte[];
  propuestas?: Record<string, unknown>[];
  conflictos?: Record<string, unknown>[];
  climaHistorial?: ClimaHistorialItem[];
  tendenciaClima?: TendenciaClima;
  /** Reportes de clima social vinculados al compromiso. */
  climaReportes?: ClimaReporteItem[];
  escalamientos?: EscalamientoItem[];
  sesionesMediacion?: SesionMediacionItem[];
  devoluciones?: DevolucionItem[];
  sensemaking?: SensemakingItem[];
  percepciones?: PercepcionItem[];
  actores?: ActorVinculoItem[];
  /**
   * Punto focal derivado: vínculos activos con `esPuntoFocal = true`.
   * Se expone cuando se pide `include=actores`. No sustituye a los campos
   * heredados `puntoFocalUsuarioId` / `puntoFocalTexto`, que siguen intactos.
   */
  puntoFocalActores?: ActorVinculoItem[];
  rendicionCuentas?: RendicionCuentas | null;
  alertaActualizacion?: boolean;
  iaExtraccion?: {
    id: string;
    clase: string;
    estado: string;
    modelo: string | null;
    creadoEn: string | null;
    aprobadoEn: string | null;
    camposAprobados: string[] | null;
  } | null;
  politicaFuente?: {
    clase: ClaseCompromiso;
    requiereFuente: boolean;
    mensaje: string;
  };
  generatedAt: string;
};

/** `estado` viaja como "En proceso" o "En_proceso"; el catálogo usa guiones bajos. */
function normalizeEnum(value: string): string {
  return value.trim().replace(/\s+/g, "_");
}

function parseBool(value: string): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

/**
 * `pg` devuelve `timestamptz` como `Date`; se normaliza a ISO para el payload.
 * Cualquier valor no convertible se trata como ausente.
 */
function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * El primer hito con fecha y no terminal. Los hitos vienen ordenados por
 * fecha_vencimiento ascendente (nulls last), así que el primero que cumple
 * es el más próximo de forma determinista.
 */
function pickProximoHito(
  hitos: CommitmentHito[],
): CommitmentProximoHito | null {
  for (const hito of hitos) {
    if (hito.fecha && !hito.terminal) {
      return {
        id: hito.id,
        codigo: hito.codigo,
        descripcion: hito.descripcion,
        fecha: hito.fecha,
        estado: hito.estado,
      };
    }
  }
  return null;
}

type CommitmentRow = Record<string, any>;

function mapItem(row: CommitmentRow): CommitmentListItem {
  const hitos = (row.hitos ?? []) as CommitmentHito[];
  const proximoHito = pickProximoHito(hitos);
  const today = row.today as string;
  const fechaVencimiento = (row.fecha_vencimiento as string | null) ?? null;
  // coalesce(fecha_vencimiento, fecha del próximo hito no terminal)
  const fechaVencimientoEfectiva =
    fechaVencimiento ?? proximoHito?.fecha ?? null;
  // Vencido por fecha (comparación lexicográfica de YYYY-MM-DD) o por estado.
  const vencido =
    (fechaVencimientoEfectiva ? fechaVencimientoEfectiva < today : false) ||
    String(row.estado ?? "").toLowerCase().includes("vencid") ||
    hitos.some((hito) => String(hito.estado ?? "").toLowerCase().includes("vencid"));

  const clase = normalizarClase(row.clase) ?? "compromiso";
  const estadoSeguimiento =
    normalizarEstadoSeguimiento(row.estado_seguimiento) ??
    estadoSeguimientoDesdeLegado(row.estado);
  const estadoSeguimientoTerminal =
    row.estado_seguimiento_terminal === null ||
    row.estado_seguimiento_terminal === undefined
      ? esEstadoTerminal(estadoSeguimiento)
      : Boolean(row.estado_seguimiento_terminal);
  const diasSinActualizacion =
    row.dias_sin_actualizacion === null ||
    row.dias_sin_actualizacion === undefined
      ? null
      : Number(row.dias_sin_actualizacion);
  const cadenciaMeses =
    row.cadencia_meses === null || row.cadencia_meses === undefined
      ? null
      : Number(row.cadencia_meses);
  const cadenciaDias =
    row.cadencia_dias === null || row.cadencia_dias === undefined
      ? null
      : Number(row.cadencia_dias);

  const respaldoDirectivo =
    normalizarRespaldoDirectivo(row.respaldo_directivo) ?? "ninguno";
  const riesgoRecurrencia = normalizarRiesgoRecurrencia(
    row.riesgo_recurrencia,
  );
  const expectativaConfianza = normalizarExpectativaConfianza(
    row.expectativa_confianza,
  );
  const percepcionActores = normalizarPercepcionActores(
    row.percepcion_actores,
  );
  const legitimidadTerritorial = normalizarLegitimidad(
    row.legitimidad_territorial,
  );
  const bloqueoCronico =
    row.bloqueo_cronico === null || row.bloqueo_cronico === undefined
      ? calcularBloqueoCronico({
          clase,
          diasSinActualizacion,
          cadenciaDias,
        })
      : Boolean(row.bloqueo_cronico);
  const cumplidoEnPapel =
    row.cumplido_en_papel === null || row.cumplido_en_papel === undefined
      ? calcularCumplidoEnPapel({
          estadoSeguimiento,
          climaSocial: row.clima_social,
          evidenciaRecepcionSocial: row.evidencia_recepcion_social,
          riesgoRecurrencia,
        })
      : Boolean(row.cumplido_en_papel);
  const riesgoPolitico =
    row.riesgo_politico === null || row.riesgo_politico === undefined
      ? calcularRiesgoPolitico({
          priorizado: row.priorizado,
          alertaActualizacion: row.alerta_actualizacion,
          conflictoAbierto: false,
          nivelRiesgoCaso: row.caso_nivel_riesgo,
        })
      : Boolean(row.riesgo_politico);
  const legitimidad =
    normalizarLegitimidad(row.legitimidad) ??
    calcularLegitimidad({
      legitimidadTerritorial,
      climaSocial: row.clima_social,
      expectativaConfianza,
      percepcionActores,
      cumplidoEnPapel,
    });
  // Regla única para listado y detalle: calidad de la respuesta comparando la
  // descripción inicial con la actual. El detalle no la recalcula con los
  // últimos cortes para no divergir del listado.
  const calidadRespuesta = evaluarCalidadRespuesta(
    row.descripcion_inicial,
    row.descripcion_actual,
  );

  return {
    id: row.id,
    codigo: row.codigo,
    accion: row.accion,
    casoId: row.caso_id,
    casoCode: row.caso_code,
    casoTitulo: row.caso_titulo,
    region: row.region ?? null,
    mesaId: row.mesa_origen_id ?? row.mesa_caso_id ?? null,
    mesaCodigo: row.mesa_origen_codigo ?? row.mesa_caso_codigo ?? null,
    mesaTitulo: row.mesa_origen_titulo ?? row.mesa_caso_titulo ?? null,
    mesaTipoEspacioId:
      row.mesa_origen_tipo_espacio_id ?? row.mesa_caso_tipo_espacio_id ?? null,
    mesaTipoEspacio:
      row.mesa_origen_tipo_espacio ?? row.mesa_caso_tipo_espacio ?? null,
    tipo: row.tipo,
    clasificacionAlcance: row.clasificacion_alcance ?? null,
    formalVerbal: row.formal_verbal ?? null,
    asumidoMinistro: Boolean(row.asumido_ministro),
    nivelGobierno: row.nivel_gobierno,
    estado: row.estado,
    estadoCategoria: row.estado_categoria,
    terminal: row.terminal,
    fechaInicio: row.fecha_inicio,
    fechaVencimiento,
    fechaVencimientoEfectiva,
    origenVencimiento: fechaVencimiento
      ? "manual"
      : proximoHito
        ? "hito"
        : null,
    unidad: row.unidad,
    institucionSiglas: row.entidad_siglas ?? null,
    institucionNombre: row.entidad_nombre ?? null,
    alcance: row.alcance,
    tematica: row.tematica,
    demandaId: row.demanda_id ?? null,
    demandaCodigo: row.demanda_codigo ?? null,
    puntoFocalUsuarioId: row.punto_focal_usuario_id ?? null,
    puntoFocalTexto: row.punto_focal_texto ?? null,
    puntoFocal: row.punto_focal_usuario_nombre ?? row.punto_focal_texto ?? null,
    atiendeGenero: row.atiende_genero,
    evidenciaUri: row.evidencia_uri,
    criteriosSmart: row.criterios_smart,
    documentoOrigenId: row.documento_origen_id,
    origen: row.origen,
    confianza: row.confianza,
    validado: row.validado,
    clasificacion: row.clasificacion,
    priorizado: row.priorizado === true,
    priorizadoOrigen: (row.priorizado_origen as string | null) ?? null,
    anuladoEn: isoOrNull(row.anulado_en),
    motivoAnulacion: row.motivo_anulacion,
    anuladoPor: row.anulado_por,
    anuladoPorNombre: row.anulado_por_nombre,
    anulacionId: row.anulacion_id,
    ultimaActualizacion: isoOrNull(row.ultima_actualizacion),
    clase,
    titulo: row.titulo ?? null,
    descripcionInicial: row.descripcion_inicial ?? null,
    descripcionActual: row.descripcion_actual ?? null,
    estadoSeguimiento,
    estadoSeguimientoTerminal,
    fechaUltimaActualizacion: isoOrNull(row.fecha_ultima_actualizacion),
    fechaUltimaActualizacionEfectiva: isoOrNull(
      row.fecha_ultima_actualizacion_efectiva,
    ),
    diasSinActualizacion,
    alertaActualizacion: Boolean(row.alerta_actualizacion),
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    documentoFuenteId: row.documento_fuente_id ?? null,
    cadenciaMeses,
    cadenciaDias,
    madurezProbatoria: row.madurez_probatoria ?? null,
    climaSocial: row.clima_social ?? null,
    climaSocialNota: row.clima_social_nota ?? null,
    version: Number(row.version ?? 1),
    esLegado: Boolean(row.es_legado),
    iaExtraccionId: row.ia_extraccion_id ?? null,
    iaCamposAprobados: Array.isArray(row.ia_campos_aprobados)
      ? row.ia_campos_aprobados.map(String)
      : null,
    respaldoDirectivo,
    requerimientoOficio: row.requerimiento_oficio ?? null,
    requerimientoFecha: row.requerimiento_fecha ?? null,
    requerimientoDestinatario: row.requerimiento_destinatario ?? null,
    causaRaiz: row.causa_raiz ?? null,
    medidaPreventiva: row.medida_preventiva ?? null,
    riesgoRecurrencia,
    proximaRevisionRecurrencia: row.proxima_revision_recurrencia ?? null,
    resultadosIntangibles: row.resultados_intangibles ?? null,
    evidenciaRecepcionSocial: row.evidencia_recepcion_social ?? null,
    expectativaConfianza,
    percepcionActores,
    percepcionActoresNota: row.percepcion_actores_nota ?? null,
    legitimidadTerritorial,
    bloqueoCronico,
    cumplidoEnPapel,
    riesgoPolitico,
    legitimidad,
    calidadRespuesta,
    mesaOrigenId: row.mesa_origen_id ?? null,
    hitos,
    proximoHito,
    vencido,
  };
}

const SORTS_COMPROMISOS: Record<string, string> = {
  codigo: ordenTexto("cmp.codigo_compromiso"),
  region: ordenTexto("coalesce(reg.nombre, rp.nombre, '')"),
  compromiso: ordenTexto("cmp.accion_compromiso"),
  tipo: ordenTexto("coalesce(cmp.tipo_compromiso, '')"),
  estado: ordenTexto("coalesce(ec.codigo, '')"),
  area: ordenTexto("coalesce(uo.siglas, '')"),
  tematica: ordenTexto("coalesce(te.nombre, '')"),
  puntoFocal: ordenTexto("coalesce(pf.nombre, cmp.punto_focal_texto, '')"),
  fecha: "cmp.fecha_inicio",
  vencimiento: VENCIMIENTO_EFECTIVO,
  caso: ordenTexto("coalesce(c.codigo_caso, '')"),
  anulado: "cmp.anulado_en",
  motivo: ordenTexto("coalesce(cmp.motivo_anulacion, '')"),
  anulo: ordenTexto("coalesce(ua.nombre, '')"),
  priorizado: "cmp.priorizado",
  clase: ordenTexto("cmp.clase"),
  estadoSeguimiento: ordenTexto("coalesce(es.codigo, '')"),
  clima: ordenTexto("coalesce(cmp.clima_social, '')"),
  actualizacion: "cmp.fecha_ultima_actualizacion",
  respaldo: ordenTexto("coalesce(cmp.respaldo_directivo, '')"),
  legitimidad: ordenTexto("coalesce(cmp.legitimidad_territorial, '')"),
  riesgoRecurrencia: ordenTexto("coalesce(cmp.riesgo_recurrencia, '')"),
  expectativa: ordenTexto("coalesce(cmp.expectativa_confianza, '')"),
};

function ordenCompromisos(sort: string | undefined): string {
  return parsearOrden(
    sort,
    SORTS_COMPROMISOS,
    "cmp.fecha_inicio desc nulls last, cmp.codigo_compromiso",
    { desempate: "cmp.codigo_compromiso asc" },
  );
}

async function resolveCompromisoIdOptional(
  client: PoolClient,
  ref: string,
): Promise<string | null> {
  const result = await client.query<{ id: string }>(
    `select id from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  return result.rows[0]?.id ?? null;
}

export async function listCommitments(
  client: PoolClient,
  query: CommitmentListQuery,
): Promise<CommitmentListResult> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    ["cmp.codigo_compromiso", "cmp.accion_compromiso"],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (query.caso) where.push(`c.codigo_caso = ${bind(query.caso)}`);
  if (query.compromiso) {
    const ref = bind(query.compromiso);
    where.push(`(cmp.id::text = ${ref} or cmp.codigo_compromiso = ${ref})`);
  }
  if (query.compromisos && query.compromisos.length > 0) {
    const refs = bind(query.compromisos);
    where.push(
      `(cmp.id::text = any(${refs}::text[]) or cmp.codigo_compromiso = any(${refs}::text[]))`,
    );
  }
  if (query.mesa) {
    const ref = bind(query.mesa);
    where.push(`(m.codigo = ${ref} or mo.codigo = ${ref})`);
  }
  if (query.mesaId) {
    if (!UUID.test(query.mesaId)) {
      throw new ApiError(422, "mesaId inválido.", "INVALID_INPUT");
    }
    const ref = bind(query.mesaId);
    where.push(`(cmp.mesa_id = ${ref}::uuid or m.id = ${ref}::uuid)`);
  }
  // «Solo mesas»: el caso tiene que estar enlazado a una mesa. Se apoya en el
  // left join a `core.mesas_dialogo` que ya forma parte de COMMITMENT_FROM.
  if (query.soloMesas) where.push("m.id is not null");
  // «Solo casos»: complemento de «solo mesas», excluye los casos enlazados a
  // una mesa de diálogo.
  if (query.soloCasos) where.push("m.id is null");
  if (query.estado) {
    where.push(
      `core.normalizar_ref(ec.codigo) = core.normalizar_ref(${bind(query.estado)})`,
    );
  }
  if (query.unidad) where.push(`uo.siglas = ${bind(query.unidad)}`);
  if (query.area) where.push(`uo.siglas = ${bind(query.area)}`);

  // Clase: por defecto `compromiso`; `all` solo lo usa el tablero político.
  const claseQuery = query.clase?.trim().toLowerCase();
  if (claseQuery && claseQuery !== "all") {
    const clase = normalizarClase(claseQuery);
    if (!clase) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }
    where.push(`cmp.clase = ${bind(clase)}`);
  } else if (!claseQuery) {
    where.push("cmp.clase = 'compromiso'");
  }

  if (query.estadoSeguimiento) {
    const estado = normalizarEstadoSeguimiento(query.estadoSeguimiento);
    if (!estado) {
      throw new ApiError(
        422,
        "Estado de seguimiento inválido.",
        "ESTADO_INVALIDO",
      );
    }
    where.push(`es.codigo = ${bind(estado)}`);
  }
  if (query.climaSocial) {
    const clima = normalizarClimaSocial(query.climaSocial);
    if (!clima) {
      throw new ApiError(422, "Clima social inválido.", "CLIMA_INVALIDO");
    }
    where.push(`cmp.clima_social = ${bind(clima)}`);
  }
  if (query.madurezProbatoria) {
    const madurez = normalizarMadurezProbatoria(query.madurezProbatoria);
    if (!madurez) {
      throw new ApiError(
        422,
        "Madurez probatoria inválida.",
        "MADUREZ_INVALIDA",
      );
    }
    where.push(`cmp.madurez_probatoria = ${bind(madurez)}`);
  }
  if (query.alertaActualizacion !== undefined) {
    const alerta = parseBool(query.alertaActualizacion);
    if (alerta !== undefined) {
      where.push(`(${ALERTA_ACTUALIZACION_SQL}) = ${bind(alerta)}`);
    }
  }
  if (query.respaldoDirectivo) {
    const respaldo = normalizarRespaldoDirectivo(query.respaldoDirectivo);
    if (!respaldo) {
      throw new ApiError(422, "Respaldo directivo inválido.", "INVALID_INPUT");
    }
    where.push(`cmp.respaldo_directivo = ${bind(respaldo)}`);
  }
  if (query.bloqueoCronico !== undefined) {
    const bloqueo = parseBool(query.bloqueoCronico);
    if (bloqueo !== undefined) {
      where.push(`(${BLOQUEO_CRONICO_SQL}) = ${bind(bloqueo)}`);
    }
  }
  if (query.cumplidoEnPapel !== undefined) {
    const cumplido = parseBool(query.cumplidoEnPapel);
    if (cumplido !== undefined) {
      where.push(`(${CUMPLIDO_EN_PAPEL_SQL}) = ${bind(cumplido)}`);
    }
  }
  if (query.riesgoPolitico !== undefined) {
    const riesgo = parseBool(query.riesgoPolitico);
    if (riesgo !== undefined) {
      where.push(`(${RIESGO_POLITICO_SQL}) = ${bind(riesgo)}`);
    }
  }
  if (query.legitimidad) {
    const legitimidad = normalizarLegitimidad(query.legitimidad);
    if (!legitimidad) {
      throw new ApiError(422, "Legitimidad inválida.", "INVALID_INPUT");
    }
    where.push(`(${LEGITIMIDAD_SQL}) = ${bind(legitimidad)}`);
  }
  if (query.riesgoRecurrencia) {
    const riesgo = normalizarRiesgoRecurrencia(query.riesgoRecurrencia);
    if (!riesgo) {
      throw new ApiError(422, "Riesgo de recurrencia inválido.", "INVALID_INPUT");
    }
    where.push(`cmp.riesgo_recurrencia = ${bind(riesgo)}`);
  }
  if (query.expectativaConfianza) {
    const expectativa = normalizarExpectativaConfianza(
      query.expectativaConfianza,
    );
    if (!expectativa) {
      throw new ApiError(422, "Expectativa inválida.", "INVALID_INPUT");
    }
    where.push(`cmp.expectativa_confianza = ${bind(expectativa)}`);
  }
  if (query.percepcionActores) {
    const percepcion = normalizarPercepcionActores(query.percepcionActores);
    if (!percepcion) {
      throw new ApiError(422, "Percepción inválida.", "INVALID_INPUT");
    }
    where.push(`cmp.percepcion_actores = ${bind(percepcion)}`);
  }
  if (query.vinculo) {
    const tipo = query.vinculo.trim().toLowerCase();
    if (tipo !== "deriva_de" && tipo !== "vinculado_a") {
      throw new ApiError(422, "Vínculo inválido.", "INVALID_INPUT");
    }
    let sinResultados = false;
    let extra = "";
    if (query.vinculoId) {
      const resuelto = await resolveCompromisoIdOptional(
        client,
        query.vinculoId,
      );
      if (!resuelto) {
        sinResultados = true;
      } else {
        const ref = bind(resuelto);
        extra = ` and (v.origen_id = ${ref}::uuid or v.destino_id = ${ref}::uuid)`;
      }
    }
    if (sinResultados) {
      where.push("false");
    } else {
      const tipoRef = bind(tipo);
      where.push(
        `exists (select 1 from core.compromiso_vinculos v where v.anulado_en is null and v.tipo = ${tipoRef} and (v.origen_id = cmp.id or v.destino_id = cmp.id)${extra})`,
      );
    }
  }
  if (query.tipo) where.push(`cmp.tipo_compromiso = ${bind(query.tipo)}`);
  if (query.nivelGobierno) {
    where.push(
      `cmp.nivel_gobierno = ${bind(normalizeEnum(query.nivelGobierno))}`,
    );
  }
  if (query.atiendeGenero) {
    const atiende = parseBool(query.atiendeGenero);
    if (atiende !== undefined) {
      where.push(`cmp.atiende_brecha_genero = ${bind(atiende)}`);
    }
  }
  if (query.region) {
    where.push(`coalesce(reg.nombre, rp.nombre) = ${bind(query.region)}`);
  }
  const porRegiones = filtroRegionesSql(
    "coalesce(reg.nombre, rp.nombre)",
    query.regiones,
    bind,
  );
  if (porRegiones) where.push(porRegiones);
  if (query.tematica) {
    where.push(`lower(te.nombre) = lower(${bind(query.tematica)})`);
  }
  if (query.priorizado !== undefined) {
    const priorizado = parseBool(query.priorizado);
    if (priorizado !== undefined) {
      where.push(`cmp.priorizado = ${bind(priorizado)}`);
    }
  }
  if (query.tab) {
    const tab = query.tab.trim().toLowerCase();
    if (tab === "vigentes") {
      where.push("coalesce(es.es_terminal, ec.es_terminal, false) = false");
    } else if (tab === "cumplidos") {
      where.push(
        `core.normalizar_ref(ec.codigo) = core.normalizar_ref(${bind("Cumplido")})`,
      );
    } else if (tab === "desestimados") {
      where.push(
        `core.normalizar_ref(ec.codigo) = core.normalizar_ref(${bind("Desestimado")})`,
      );
    }
  }
  if (query.origen) {
    const origen = query.origen.trim().toLowerCase();
    if (origen === "espacio") {
      where.push("m.id is not null and m.tipo_espacio_id = 4");
    } else if (origen === "mesa") {
      where.push(
        "m.id is not null and coalesce(m.tipo_espacio_id, 0) <> 4",
      );
    }
  }

  // Papelera: abrir la RLS es cosa de `app.ver_anulados`; aquí sólo se acota
  // el resultado a las filas anuladas. Sin `incluirAnulados` no se añade
  // `anulado_en is null`: `p_clasificacion` ya lo impone.
  if (query.incluirAnulados) {
    where.push("cmp.anulado_en is not null");
  }
  // Cola de vencidos: un compromiso terminal no se cuenta como pendiente.
  if (query.excluirTerminales) {
    where.push("coalesce(es.es_terminal, ec.es_terminal, false) = false");
  }

  // Rango de vencimiento para la vista de calendario. Las fechas ya llegan
  // validadas desde la ruta; aquí se comprueba otra vez para que el repo no
  // dependa de ese contrato y para no castear texto libre a `date` (un valor
  // mal formado provocaría un 500).
  const desde = query.vencimientoDesde?.trim();
  const hasta = query.vencimientoHasta?.trim();
  const desdeValido = desde && isIsoDate(desde) ? desde : null;
  const hastaValido = hasta && isIsoDate(hasta) ? hasta : null;
  if (desdeValido) {
    where.push(`${VENCIMIENTO_EFECTIVO} >= ${bind(desdeValido)}::date`);
  }
  if (hastaValido) {
    where.push(`${VENCIMIENTO_EFECTIVO} <= ${bind(hastaValido)}::date`);
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));

  // Con rango de fechas interesa que el tope de filas conserve las fechas más
  // próximas; sin rango se mantiene el orden histórico del listado.
  // Sin rango, el orden por defecto muestra primero los vencidos (atrasados),
  // después los vigentes pendientes y al final los terminales.
  const orden = query.sort
    ? ordenCompromisos(query.sort)
    : desdeValido || hastaValido
      ? `${VENCIMIENTO_EFECTIVO} asc nulls last, cmp.codigo_compromiso`
      : `case
           when coalesce(es.es_terminal, ec.es_terminal, false) = false
            and ${VENCIMIENTO_EFECTIVO} < current_date then 0
           when coalesce(es.es_terminal, ec.es_terminal, false) = false then 1
           else 2
         end,
         cmp.fecha_inicio desc nulls last, cmp.codigo_compromiso`;

  const sql = `
    select ${COMMITMENT_COLUMNS},
           ${HITOS_LIST_JSON} as hitos,
           count(*) over()::int as total
    ${COMMITMENT_FROM}
    ${where.length ? `where ${where.join(" and ")}` : ""}
    order by ${orden}
    limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  const result = await client.query(sql, params);
  const total = result.rows[0]?.total ?? 0;

  return {
    items: result.rows.map(mapItem),
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
  };
}

export async function getCommitmentById(
  client: PoolClient,
  id: string,
  opciones: { incluir?: string[] } = {},
): Promise<CommitmentDetail | null> {
  const result = await client.query(
    `select ${COMMITMENT_COLUMNS},
            ${HITOS_DETAIL_JSON} as hitos,
            replace(eca.codigo, '_', ' ') as caso_estado,
            d.id as doc_id,
            d.codigo as doc_codigo,
            d.titulo as doc_titulo,
            to_char(d.fecha, 'YYYY-MM-DD') as doc_fecha
     ${COMMITMENT_FROM}
     left join core.cat_estados_caso eca on eca.id = c.estado_id
     left join core.documentos d on d.id = cmp.documento_origen_id
     where cmp.id::text = $1 or cmp.codigo_compromiso = $1`,
    [id],
  );

  const row = result.rows[0];
  if (!row) return null;

  const base = mapItem(row);
  const incluir = new Set(
    opciones.incluir && opciones.incluir.length > 0
      ? opciones.incluir
      : ["hitos", "vinculos", "alerta"],
  );

  const detail: CommitmentDetail = {
    commitment: {
      ...base,
      hitos: (row.hitos ?? []) as CommitmentHitoDetail[],
    },
    caso: row.caso_id
      ? {
          id: row.caso_id,
          code: row.caso_code,
          title: row.caso_titulo,
          estado: row.caso_estado,
        }
      : null,
    documentoOrigen: row.doc_id
      ? {
          id: row.doc_id,
          codigo: row.doc_codigo,
          titulo: row.doc_titulo,
          fecha: row.doc_fecha,
        }
      : null,
    mesa: row.mesa_origen_id
      ? {
          id: row.mesa_origen_id,
          codigo: row.mesa_origen_codigo ?? null,
          titulo: row.mesa_origen_titulo ?? null,
        }
      : null,
    generatedAt: new Date().toISOString(),
  };

  if (row.ia_extraccion_id) {
    const extraccion = await client.query(
      `select id, clase, estado, modelo, creado_en, aprobado_en
         from core.compromiso_ia_extracciones
        where id = $1::uuid
        limit 1`,
      [row.ia_extraccion_id],
    );
    const ex = extraccion.rows[0];
    if (ex) {
      detail.iaExtraccion = {
        id: ex.id,
        clase: ex.clase,
        estado: ex.estado,
        modelo: ex.modelo ?? null,
        creadoEn: isoOrNull(ex.creado_en),
        aprobadoEn: isoOrNull(ex.aprobado_en),
        camposAprobados: Array.isArray(row.ia_campos_aprobados)
          ? row.ia_campos_aprobados.map(String)
          : null,
      };
    }
  }

  const { mapa: featureFlags } = await getFeatureFlags(client);
  const incluirHabilitado = resolverIncludesExtension(featureFlags, incluir);
  const tendenciaHabilitada = featureFlagActivo(
    featureFlags,
    "tendencia_clima",
  );

  if (tendenciaHabilitada) {
    const climaResult = await client.query(
      `select a.version,
              a.creado_en,
              a.clima_social,
              a.clima_social_nota,
              es.codigo as estado_seguimiento
         from core.compromiso_actualizaciones a
         left join core.cat_estados_seguimiento es
           on es.id = a.estado_seguimiento_id
        where a.compromiso_id = $1::uuid
        order by a.version asc`,
      [row.id],
    );
    const climaHistorial: ClimaHistorialItem[] = climaResult.rows.map((c) => ({
      version: Number(c.version),
      fecha: isoOrNull(c.creado_en),
      climaSocial: normalizarClimaSocial(c.clima_social),
      climaSocialNota: c.clima_social_nota ?? null,
      estadoSeguimiento: normalizarEstadoSeguimiento(c.estado_seguimiento),
    }));
    detail.climaHistorial = climaHistorial;
    detail.tendenciaClima = calcularTendenciaClima(climaHistorial);
  } else {
    detail.climaHistorial = [];
    detail.tendenciaClima = "sin_datos";
  }

  detail.climaReportes = (
    await listClimaReportes(client, String(row.id))
  ).items;

  // Degradación por feature flag: si una extensión está apagada, el detalle
  // devuelve su colección vacía (o `null`) en vez de fallar con 503.
  const incluirExtension = async <T>(
    include: string,
    cargar: () => Promise<T>,
    vacio: T,
  ): Promise<T> => {
    if (!incluirHabilitado.has(include)) return vacio;
    try {
      return await cargar();
    } catch (error) {
      if (error instanceof ApiError && error.code === "FEATURE_DISABLED") {
        return vacio;
      }
      throw error;
    }
  };

  if (incluir.has("vinculos")) {
    const vinculos = await listVinculos(client, String(row.id));
    detail.vinculos = vinculos.items;
  }
  if (incluir.has("actualizaciones")) {
    const actualizaciones = await listActualizaciones(client, String(row.id));
    detail.actualizaciones = actualizaciones.items;
  }
  if (incluir.has("escalamientos")) {
    detail.escalamientos = await incluirExtension(
      "escalamientos",
      async () => (await listEscalamientos(client, String(row.id))).items,
      [],
    );
  }
  if (incluir.has("sesiones") || incluir.has("sesionesMediacion")) {
    const includeSesiones = incluir.has("sesiones")
      ? "sesiones"
      : "sesionesMediacion";
    detail.sesionesMediacion = await incluirExtension(
      includeSesiones,
      async () => (await listSesionesMediacion(client, String(row.id))).items,
      [],
    );
  }
  if (incluir.has("devoluciones")) {
    detail.devoluciones = await incluirExtension(
      "devoluciones",
      async () => (await listDevoluciones(client, String(row.id))).items,
      [],
    );
  }
  if (incluir.has("sensemaking")) {
    detail.sensemaking = await incluirExtension(
      "sensemaking",
      async () => (await listSensemaking(client, String(row.id))).items,
      [],
    );
  }
  if (incluir.has("percepciones")) {
    detail.percepciones = await incluirExtension(
      "percepciones",
      async () => (await listPercepciones(client, String(row.id))).items,
      [],
    );
  }
  if (incluir.has("actores")) {
    const actoresVinculados = await incluirExtension(
      "actores",
      async () => (await listActoresVinculo(client, String(row.id))).items,
      [],
    );
    detail.actores = actoresVinculados;
    detail.puntoFocalActores = actoresVinculados.filter(
      (actor) => actor.esPuntoFocal,
    );
  }
  if (incluir.has("rendicionCuentas") || incluir.has("rendicion-cuentas")) {
    const includeRendicion = incluir.has("rendicionCuentas")
      ? "rendicionCuentas"
      : "rendicion-cuentas";
    detail.rendicionCuentas = await incluirExtension(
      includeRendicion,
      () => getRendicionCuentas(client, String(row.id)),
      null,
    );
  }
  if (incluir.has("alerta")) {
    detail.alertaActualizacion = base.alertaActualizacion;
    detail.politicaFuente = politicaFuente(base.clase);
  }
  if (incluir.has("propuestas")) {
    const propuestas = await client.query(
      `select id, area_id, area_texto, corte_id, version_base, estado,
              diff, texto_anterior, texto_propuesto, reportado_por,
              reportado_por_cargo, creado_en, conflicto_id
         from core.compromiso_propuestas
        where compromiso_id = $1
        order by creado_en desc, id`,
      [row.id],
    );
    detail.propuestas = propuestas.rows.map((p) => ({
      id: p.id,
      areaId: p.area_id ?? null,
      areaTexto: p.area_texto ?? null,
      corteId: p.corte_id ?? null,
      versionBase: p.version_base ?? null,
      estado: p.estado,
      diff: p.diff ?? null,
      textoAnterior: p.texto_anterior ?? null,
      textoPropuesto: p.texto_propuesto ?? null,
      reportadoPor: p.reportado_por ?? null,
      reportadoPorCargo: p.reportado_por_cargo ?? null,
      creadoEn: isoOrNull(p.creado_en),
      conflictoId: p.conflicto_id ?? null,
    }));
  }
  if (incluir.has("conflictos")) {
    const conflictos = await client.query(
      `select id, corte_id, propuesta_ids, tipo, resumen, intereses,
              preguntas, sintesis, sintesis_propuesta, estado, modelo,
              creado_en, resuelto_en, resolucion
         from core.compromiso_conflictos
        where compromiso_id = $1
        order by creado_en desc, id`,
      [row.id],
    );
    detail.conflictos = conflictos.rows.map((c) => ({
      id: c.id,
      corteId: c.corte_id ?? null,
      propuestaIds: c.propuesta_ids ?? [],
      tipo: c.tipo,
      resumen: c.resumen ?? null,
      intereses: c.intereses ?? null,
      preguntas: c.preguntas ?? null,
      sintesis: c.sintesis ?? null,
      sintesisPropuesta: c.sintesis_propuesta ?? null,
      estado: c.estado,
      modelo: c.modelo ?? null,
      creadoEn: isoOrNull(c.creado_en),
      resueltoEn: isoOrNull(c.resuelto_en),
      resolucion: c.resolucion ?? null,
    }));
  }

  return detail;
}

/* ------------------------------------------------------------------ */
/* Escrituras                                                          */
/* ------------------------------------------------------------------ */

export type CommitmentWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Roles que pueden marcar manualmente un compromiso como priorizado. Es el
 * mismo conjunto que `esDireccion` en la SPA y el de `core.casos.priorizado`
 * (migración 76).
 */
const ROLES_PRIORIZADO = new Set([
  "administrador",
  "direccion_oaipcs",
  "alta_direccion",
]);

const NIVELES_GOBIERNO = [
  "Nacional",
  "Regional",
  "Local",
  "Empresa",
  "Sociedad_Civil",
] as const;

/** Item 16. Valores del CHECK de `core.compromisos.clasificacion_alcance`. */
type ClasificacionAlcance =
  "progresivo_parcial" | "entendimiento_operativo" | "condicionado";

/** Item 24. Valores del CHECK de `core.compromisos.formal_verbal`. */
type FormalVerbal = "formal" | "verbal";

/**
 * Clave tolerante para leer valores de la interfaz: sin acentos, sin mayúsculas
 * y sin separadores. Así «Progresivo y parcial» y «progresivo_parcial» se
 * aceptan como el mismo valor del CHECK.
 */
function claveEnum(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

const CLASIFICACION_ALCANCE_POR_CLAVE: Record<string, ClasificacionAlcance> = {
  progresivoparcial: "progresivo_parcial",
  progresivoyparcial: "progresivo_parcial",
  progresivooparcial: "progresivo_parcial",
  entendimientooperativo: "entendimiento_operativo",
  condicionado: "condicionado",
};

function invalid(): never {
  throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
}

function convertirRegla(error: unknown): never {
  if (error instanceof ReglaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid();
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function requiredText(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

/**
 * Referencia a catálogo: acepta el id numérico o un texto (id o nombre). Se
 * normaliza a texto para `resolveTematica`.
 */
function optionalRef(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) invalid();
  return trimmed;
}

function optionalBoolean(
  body: Record<string, unknown>,
  key: string,
): boolean | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "boolean") invalid();
  return value;
}

function optionalInt(
  body: Record<string, unknown>,
  key: string,
): number | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  invalid();
}

function optionalDate(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !isIsoDate(value)) invalid();
  return value;
}

function optionalUuid(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !UUID.test(value)) invalid();
  return value;
}

function optionalJson(body: Record<string, unknown>, key: string): unknown {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "object") invalid();
  return value;
}

function jsonParam(value: unknown): string | null {
  return value === undefined || value === null ? null : JSON.stringify(value);
}

/**
 * Normaliza la clasificación de alcance contra el CHECK de la migración 45.
 * Un valor fuera del vocabulario devuelve 422 con un código legible, no un
 * error de base de datos.
 */
function clasificacionAlcanceValor(value: string): ClasificacionAlcance {
  const valor = CLASIFICACION_ALCANCE_POR_CLAVE[claveEnum(value)];
  if (!valor) {
    throw new ApiError(
      422,
      "La clasificación de alcance debe ser «progresivo_parcial», «entendimiento_operativo» o «condicionado».",
      "INVALID_CLASIFICACION_ALCANCE",
    );
  }
  return valor;
}

/** Normaliza el carácter formal/verbal contra el CHECK de la migración 45. */
function formalVerbalValor(value: string): FormalVerbal {
  const clave = claveEnum(value);
  if (clave === "formal") return "formal";
  if (clave === "verbal") return "verbal";
  throw new ApiError(
    422,
    "El carácter del compromiso debe ser «formal» o «verbal».",
    "INVALID_FORMAL_VERBAL",
  );
}

function optionalClasificacionAlcance(
  body: Record<string, unknown>,
  key: string,
): ClasificacionAlcance | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !value.trim()) invalid();
  return clasificacionAlcanceValor(value);
}

function optionalFormalVerbal(
  body: Record<string, unknown>,
  key: string,
): FormalVerbal | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string" || !value.trim()) invalid();
  return formalVerbalValor(value);
}

/**
 * Repite el INSERT una vez si choca con el UNIQUE del código correlativo.
 * El savepoint es imprescindible: en PostgreSQL un error aborta la transacción
 * completa y sin él no se podría reintentar dentro de `withSession`.
 */
async function retryUnique<T>(
  client: PoolClient,
  run: () => Promise<T>,
): Promise<T> {
  await client.query("savepoint code_retry");
  try {
    const result = await run();
    await client.query("release savepoint code_retry");
    return result;
  } catch (error) {
    if ((error as { code?: string }).code !== "23505") throw error;
    await client.query("rollback to savepoint code_retry");
    const result = await run();
    await client.query("release savepoint code_retry");
    return result;
  }
}

async function resolveCaso(
  client: PoolClient,
  ref: string,
): Promise<{
  id: string;
  codigo: string;
  unidadId: number;
  priorizado: boolean;
  nivelRiesgo: string | null;
  tematicaId: number | null;
  regionId: number | null;
  distritoId: number | null;
  clasificacion: number;
}> {
  const result = await client.query<{
    id: string;
    codigo_caso: string;
    unidad_responsable_id: number;
    priorizado: boolean;
    nivel_riesgo: string | null;
    tematica_id: number | null;
    region_principal_id: number | null;
    distrito_principal_id: number | null;
    nivel_clasificacion: number;
  }>(
    `select c.id, c.codigo_caso, c.unidad_responsable_id,
            coalesce(c.priorizado, false) as priorizado,
            nr.codigo as nivel_riesgo,
            c.tematica_id, c.region_principal_id, c.distrito_principal_id,
            c.nivel_clasificacion
       from core.casos c
       left join core.cat_niveles_riesgo nr on nr.id = c.nivel_riesgo_id
      where c.id::text = $1 or c.codigo_caso = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return {
    id: row.id,
    codigo: row.codigo_caso,
    unidadId: row.unidad_responsable_id,
    priorizado: row.priorizado === true,
    nivelRiesgo: row.nivel_riesgo ?? null,
    tematicaId: row.tematica_id ?? null,
    regionId: row.region_principal_id ?? null,
    distritoId: row.distrito_principal_id ?? null,
    clasificacion: row.nivel_clasificacion ?? 2,
  };
}

async function resolveUnidad(
  client: PoolClient,
  siglas: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_unidades_organicas where siglas = $1 limit 1`,
    [siglas],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

async function resolveUnidadPorDefecto(client: PoolClient): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_unidades_organicas
      where core.normalizar_ref(siglas) = core.normalizar_ref('OAIPCS')
         or core.normalizar_ref(nombre_completo) like '%OAIPCS%'
      order by case
        when core.normalizar_ref(siglas) = core.normalizar_ref('OAIPCS') then 0
        else 1
      end, id
      limit 1`,
  );
  const id = result.rows[0]?.id;
  if (id === undefined) invalid();
  return Number(id);
}

async function resolveMesa(
  client: PoolClient,
  ref: string,
): Promise<{
  id: string;
  codigo: string;
  titulo: string | null;
  casoId: string | null;
}> {
  const result = await client.query<{
    id: string;
    codigo: string;
    titulo: string | null;
    caso_id: string | null;
  }>(
    `select id, codigo, titulo, caso_id
       from core.mesas_dialogo
      where id::text = $1 or codigo = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(422, `Mesa inexistente: ${ref}.`, "INVALID_INPUT");
  }
  return {
    id: row.id,
    codigo: row.codigo,
    titulo: row.titulo ?? null,
    casoId: row.caso_id ?? null,
  };
}

async function anioActualLima(client: PoolClient): Promise<string> {
  const result = await client.query<{ anio: string }>(
    `select to_char(now() at time zone 'America/Lima', 'YYYY') as anio`,
  );
  return result.rows[0]?.anio ?? String(new Date().getFullYear());
}

async function resolveEstadoCompromiso(
  client: PoolClient,
  codigo: string,
): Promise<number> {
  const buscar = async (valor: string) => {
    const result = await client.query<{ id: number }>(
      `select id from core.cat_estados_compromiso
        where core.normalizar_ref(codigo) = core.normalizar_ref($1) limit 1`,
      [valor],
    );
    return result.rows[0]?.id;
  };

  const directo = await buscar(codigo);
  if (directo !== undefined) return directo;

  // El catálogo real usa cuatro estados (Vigente_Pendiente, Vigente_Vencido,
  // Cumplido, Desestimado). Se aceptan los nombres anteriores de la interfaz.
  const clave = claveEnum(codigo);
  const alias: Record<string, string[]> = {
    poriniciar: ["Vigente_Pendiente", "Por iniciar", "Por_iniciar"],
    enproceso: ["Vigente_Pendiente", "En proceso", "En_proceso"],
    vigentependiente: ["Vigente_Pendiente", "Por iniciar", "Por_iniciar"],
    vigentevencido: ["Vigente_Vencido", "En proceso", "En_proceso"],
    cumplido: ["Cumplido"],
    desestimado: ["Desestimado"],
    redefinido: ["Desestimado", "Redefinido"],
  };
  for (const candidato of alias[clave] ?? []) {
    const id = await buscar(candidato);
    if (id !== undefined) return id;
  }
  invalid();
}

async function resolveEstadoHito(
  client: PoolClient,
  codigo: string,
): Promise<number> {
  const buscar = async (valor: string) => {
    const result = await client.query<{ id: number }>(
      `select id from core.cat_estados_hito
        where core.normalizar_ref(codigo) = core.normalizar_ref($1) limit 1`,
      [valor],
    );
    return result.rows[0]?.id;
  };

  const directo = await buscar(codigo);
  if (directo !== undefined) return directo;

  // El modelo de seguimiento usa cuatro estados (Pendiente, Vencido, Cumplido,
  // Desestimado). Si la base conserva el catálogo anterior, se acepta su
  // equivalente más cercano para que la interfaz pueda enviar los cuatro.
  const clave = claveEnum(codigo);
  const alias: Record<string, string[]> = {
    pendiente: ["Pendiente", "Registrado", "En ejecución", "En ejecucion"],
    vencido: ["Vencido", "No cumplido", "Paralizado"],
    cumplido: ["Cumplido"],
    desestimado: ["Desestimado"],
  };
  for (const candidato of alias[clave] ?? []) {
    const id = await buscar(candidato);
    if (id !== undefined) return id;
  }
  invalid();
}

type EstadoHitoCuatro = "Pendiente" | "Vencido" | "Cumplido" | "Desestimado";
type EstadoCompromisoCuatro =
  | "Vigente_Pendiente"
  | "Vigente_Vencido"
  | "Cumplido"
  | "Desestimado";

type HitoEstadoRow = { id: string; estado_codigo: string | null };

function claveEstadoHito(codigo: string | null): EstadoHitoCuatro {
  const clave = claveEnum(codigo ?? "");
  if (clave === "cumplido") return "Cumplido";
  if (clave === "desestimado") return "Desestimado";
  if (clave === "vencido" || clave === "nocumplido" || clave === "paralizado") {
    return "Vencido";
  }
  return "Pendiente";
}

function claveEstadoCompromiso(codigo: string): EstadoCompromisoCuatro {
  const clave = claveEnum(codigo);
  if (clave === "cumplido") return "Cumplido";
  if (clave === "desestimado" || clave === "redefinido") return "Desestimado";
  if (clave === "vigentevencido") return "Vigente_Vencido";
  return "Vigente_Pendiente";
}

async function fetchHitosEstado(
  client: PoolClient,
  compromisoId: string,
): Promise<HitoEstadoRow[]> {
  const result = await client.query<HitoEstadoRow>(
    `select h.id, eh.codigo as estado_codigo
       from core.hitos_compromiso h
       left join core.cat_estados_hito eh on eh.id = h.estado_id
      where h.compromiso_id = $1 and h.anulado_en is null
      order by h.codigo_hito`,
    [compromisoId],
  );
  return result.rows;
}

function calcularEstadoCompromiso(
  hitos: readonly HitoEstadoRow[],
): EstadoCompromisoCuatro {
  if (hitos.length === 0) return "Vigente_Pendiente";
  const estados = hitos.map((hito) => claveEstadoHito(hito.estado_codigo));
  if (estados.every((estado) => estado === "Desestimado")) return "Desestimado";
  if (
    estados.every(
      (estado) => estado === "Cumplido" || estado === "Desestimado",
    ) &&
    estados.some((estado) => estado === "Cumplido")
  ) {
    return "Cumplido";
  }
  if (estados.some((estado) => estado === "Vencido")) {
    return "Vigente_Vencido";
  }
  return "Vigente_Pendiente";
}

/** Recalcula el estado del compromiso a partir de sus hitos vigentes. */
async function recalcularEstadoCompromiso(
  client: PoolClient,
  compromisoId: string,
): Promise<void> {
  await recalcularEstadoSeguimiento(client, compromisoId);
}

/**
 * Actualización inversa: aplica el estado del compromiso a sus hitos.
 *
 * · Vigente_Vencido / Vigente_Pendiente: sólo hitos abiertos (Pendiente o
 *   Vencido); los Cumplido y Desestimado se preservan.
 * · Cumplido: todos los no desestimados pasan a Cumplido.
 * · Desestimado: todos pasan a Desestimado.
 */
async function aplicarEstadoAHitos(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  compromisoId: string,
  estadoCodigo: string,
): Promise<void> {
  const hitos = await fetchHitosEstado(client, compromisoId);
  if (hitos.length === 0) return;

  const objetivo = claveEstadoCompromiso(estadoCodigo);
  for (const hito of hitos) {
    const actual = claveEstadoHito(hito.estado_codigo);
    let nuevo: EstadoHitoCuatro | null = null;

    if (objetivo === "Vigente_Vencido" || objetivo === "Vigente_Pendiente") {
      if (actual === "Cumplido" || actual === "Desestimado") continue;
      nuevo = objetivo === "Vigente_Vencido" ? "Vencido" : "Pendiente";
    } else if (objetivo === "Cumplido") {
      if (actual === "Desestimado") continue;
      nuevo = "Cumplido";
    } else {
      nuevo = "Desestimado";
    }

    if (nuevo === actual) continue;
    const estadoId = await resolveEstadoHito(client, nuevo);
    await client.query(
      `update core.hitos_compromiso
          set estado_id = $1, actualizado_en = now(), actualizado_por = $2::uuid
        where id = $3`,
      [estadoId, ctx.usuarioId || null, hito.id],
    );
  }
}

async function resolveAlcance(
  client: PoolClient,
  codigo: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_alcances_geograficos where codigo = $1 limit 1`,
    [codigo],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

async function resolveTematica(
  client: PoolClient,
  ref: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_tematicas
      where id::text = $1 or lower(nombre) = lower($1)
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

/**
 * Resuelve una demanda por id o por su código legado (`DEM-2026-0003`).
 * Devuelve también su `tematica_id` para poder heredarla (B5) cuando el
 * compromiso no declara temática propia.
 */
async function resolveDemanda(
  client: PoolClient,
  ref: string,
): Promise<{ id: string; tematicaId: number | null }> {
  const result = await client.query<{
    id: string;
    tematica_id: number | null;
  }>(
    `select id, tematica_id from core.demandas
      where id::text = $1 or codigo_legado = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return { id: row.id, tematicaId: row.tematica_id ?? null };
}

/** Resuelve un usuario de AVISA por id; si no existe, 422. */
async function resolveUsuario(
  client: PoolClient,
  ref: string,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `select id from core.usuarios where id::text = $1 limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

/**
 * `punto_focal_usuario_id` y `punto_focal_texto` son excluyentes, igual que
 * `responsable_usuario_id` / `responsable_texto` en `core.hitos_compromiso`.
 * Ambos nulos o uno solo son válidos; los dos con valor responden 422.
 */
function validarPuntoFocalExcluyente(
  usuarioId: string | null | undefined,
  texto: string | null | undefined,
): void {
  const tieneUsuario = usuarioId !== undefined && usuarioId !== null;
  const tieneTexto = texto !== undefined && texto !== null;
  if (tieneUsuario && tieneTexto) {
    throw new ApiError(
      422,
      "«puntoFocalUsuarioId» y «puntoFocalTexto» son excluyentes: envía sólo uno.",
      "PUNTO_FOCAL_EXCLUYENTE",
    );
  }
}

function mapCommitmentTipo(value: string): string {
  const clave = normalizarClave(value);
  // Compatibilidad con la tipología histórica: Actividad → Articulación y
  // gestión; PIP → Proyectos e intervenciones.
  if (clave === "actividad" || clave === "articulacionygestion") {
    return "Articulación y gestión";
  }
  if (clave === "pip" || clave === "proyectoseintervenciones") {
    return "Proyectos e intervenciones";
  }
  if (clave === "regulacionynormativa") {
    return "Regulación y normativa";
  }
  return invalid();
}

async function fetchCommitmentRow(
  client: PoolClient,
  ref: string,
  forUpdate = false,
): Promise<Record<string, any> | undefined> {
  const result = await client.query(
    `select c.*,
            ec.codigo as estado_codigo,
            es.codigo as estado_seguimiento_codigo
       from core.compromisos c
       left join core.cat_estados_compromiso ec on ec.id = c.estado_id
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
      where c.id::text = $1 or c.codigo_compromiso = $1
      limit 1
      ${forUpdate ? "for update of c" : ""}`,
    [ref],
  );
  return result.rows[0] as Record<string, any> | undefined;
}

export async function createCommitment(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  body: unknown,
): Promise<CommitmentDetail> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const input = asObject(body);

    const claseInput = optionalText(input, "clase");
    const clase: ClaseCompromiso | null = claseInput
      ? normalizarClase(claseInput)
      : "compromiso";
    if (!clase) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }

    const accion =
      optionalText(input, "accion") ??
      optionalText(input, "descripcionInicial") ??
      optionalText(input, "titulo");
    if (!accion) invalid();

    const casoRef =
      optionalText(input, "casoCode") ?? optionalText(input, "casoId");
    if (clase === "compromiso" && !casoRef) invalid();

    const mesaRef =
      optionalText(input, "mesaId") ?? optionalText(input, "mesa");
    if (clase === "multisectorial" && !mesaRef) invalid();

    const mesa = mesaRef ? await resolveMesa(client, mesaRef) : null;

    let caso = casoRef ? await resolveCaso(client, casoRef) : null;
    if (!caso && mesa?.casoId) {
      caso = await resolveCaso(client, mesa.casoId);
    }

    const unidadSiglas = optionalText(input, "unidad");
    let unidadId: number;
    if (unidadSiglas) {
      unidadId = await resolveUnidad(client, unidadSiglas);
    } else if (caso) {
      unidadId = caso.unidadId;
    } else if (clase === "multisectorial") {
      unidadId = await resolveUnidadPorDefecto(client);
    } else {
      invalid();
    }

    const estadoEntrada = await resolverEstadoSeguimientoBody(
      client,
      input,
      "sin_informacion",
    );
    if (!estadoEntrada) invalid();
    const estadoCodigo = estadoEntrada.codigo;
    const estadoSeguimientoId = estadoEntrada.id;
    const estadoLegadoId = await resolveEstadoLegadoId(
      client,
      estadoLegadoDesdeSeguimiento(estadoCodigo),
    );

    const tipo = mapCommitmentTipo(
      optionalText(input, "tipo") ?? "Articulación y gestión",
    );

    const nivelRef = optionalText(input, "nivelGobierno");
    const nivelGobierno = nivelRef ? normalizeEnum(nivelRef) : null;
    if (
      nivelGobierno &&
      !(NIVELES_GOBIERNO as readonly string[]).includes(nivelGobierno)
    ) {
      invalid();
    }

    const clasificacionAlcance =
      optionalClasificacionAlcance(input, "clasificacionAlcance") ?? null;
    const formalVerbal = optionalFormalVerbal(input, "formalVerbal") ?? null;
    const asumidoMinistro = optionalBoolean(input, "asumidoMinistro") ?? false;

    const alcanceCodigo = optionalText(input, "alcance");
    const alcanceId = alcanceCodigo
      ? await resolveAlcance(client, alcanceCodigo)
      : null;

    const tematicaIdRef = optionalRef(input, "tematicaId");
    const tematicaNombreRef = optionalText(input, "tematica");
    const tematicaRef =
      tematicaIdRef !== undefined ? tematicaIdRef : tematicaNombreRef;
    let tematicaId = tematicaRef
      ? await resolveTematica(client, tematicaRef)
      : null;

    const demandaRef = optionalText(input, "demandaId");
    const demanda = demandaRef ? await resolveDemanda(client, demandaRef) : null;
    const demandaId = demanda?.id ?? null;

    const puntoFocalUsuarioRef = optionalUuid(input, "puntoFocalUsuarioId");
    const puntoFocalTexto = optionalText(input, "puntoFocalTexto");
    validarPuntoFocalExcluyente(puntoFocalUsuarioRef, puntoFocalTexto);
    const puntoFocalUsuarioId = puntoFocalUsuarioRef
      ? await resolveUsuario(client, puntoFocalUsuarioRef)
      : null;
    const puntoFocalTextoFinal = puntoFocalUsuarioId
      ? null
      : (puntoFocalTexto ?? null);

    if (tematicaRef === undefined && demanda) {
      tematicaId = demanda.tematicaId;
    }

    const atiendeGenero = optionalBoolean(input, "atiendeGenero") ?? false;
    const criteriosSmart = optionalJson(input, "criteriosSmart");
    const evidenciaUri = optionalText(input, "evidenciaUri");
    const documentoOrigenId = optionalUuid(input, "documentoOrigenId");

    const iaExtraccionId = optionalUuid(input, "iaExtraccionId") ?? null;
    const iaCamposAprobadosRaw = optionalJson(input, "iaCamposAprobados");
    let iaCamposAprobados: string[] | null = null;
    if (iaCamposAprobadosRaw !== undefined && iaCamposAprobadosRaw !== null) {
      if (
        !Array.isArray(iaCamposAprobadosRaw) ||
        !iaCamposAprobadosRaw.every((valor) => typeof valor === "string")
      ) {
        throw new ApiError(422, "iaCamposAprobados inválido.", "INVALID_INPUT");
      }
      iaCamposAprobados = iaCamposAprobadosRaw
        .map((valor) => (valor as string).trim())
        .filter(Boolean);
    }
    if (iaExtraccionId) {
      const extraccion = await client.query<{ id: string; clase: string }>(
        `select id, clase
           from core.compromiso_ia_extracciones
          where id = $1::uuid
          limit 1`,
        [iaExtraccionId],
      );
      const fila = extraccion.rows[0];
      if (!fila) {
        throw new ApiError(
          422,
          "La extracción IA indicada no existe.",
          "INVALID_INPUT",
        );
      }
      if (fila.clase !== clase) {
        throw new ApiError(
          422,
          "La extracción IA no corresponde a la clase del compromiso.",
          "INVALID_INPUT",
        );
      }
    }

    const fechaInicio = optionalDate(input, "fechaInicio");
    if (fechaInicio === null) invalid();
    const fechaVencimiento = optionalDate(input, "fechaVencimiento");

    const priorizadoInput = optionalBoolean(input, "priorizado");
    if (priorizadoInput !== undefined && !ROLES_PRIORIZADO.has(ctx.rolCodigo)) {
      throw new ApiError(
        403,
        "Sólo la Dirección OAIPCS puede marcar un compromiso como priorizado.",
        "SIN_PERMISO",
      );
    }
    const riesgoAlto = caso
      ? claveEnum(caso.nivelRiesgo ?? "") === "alto"
      : false;
    const priorizado = priorizadoInput ?? (caso?.priorizado || riesgoAlto);
    const priorizadoOrigen =
      priorizadoInput !== undefined ? "MANUAL" : "AUTOMATICO";

    const titulo = optionalText(input, "titulo") ?? accion.slice(0, 160);
    const descripcionInicial =
      optionalText(input, "descripcionInicial") ?? accion;
    const descripcionActual =
      optionalText(input, "descripcionActual") ?? descripcionInicial;

    const fuenteTipoRaw = optionalText(input, "fuenteTipo");
    let fuenteTipo: string | null = null;
    if (fuenteTipoRaw !== undefined && fuenteTipoRaw !== null) {
      const tipoFuente = normalizarFuenteTipo(fuenteTipoRaw);
      if (!tipoFuente) {
        throw new ApiError(422, "Tipo de fuente inválido.", "INVALID_INPUT");
      }
      fuenteTipo = tipoFuente;
    }
    const fuenteActualizacion =
      optionalText(input, "fuenteActualizacion") ?? null;
    const documentoFuenteId = optionalUuid(input, "documentoFuenteId") ?? null;
    await validarDocumentoFuenteId(client, documentoFuenteId);

    const cadenciaMesesRaw = optionalInt(input, "cadenciaMeses");
    const cadenciaDiasRaw = optionalInt(input, "cadenciaDias");
    const cadenciaMeses =
      clase === "accion_sensible" ? null : (cadenciaMesesRaw ?? 1);
    const cadenciaDias =
      clase === "accion_sensible" ? (cadenciaDiasRaw ?? 21) : null;

    const madurezRaw = optionalText(input, "madurezProbatoria");
    let madurez: string | null;
    if (madurezRaw === undefined) {
      madurez = clase === "accion_sensible" ? "verbal" : null;
    } else if (madurezRaw === null) {
      madurez = null;
    } else {
      const normalizada = normalizarMadurezProbatoria(madurezRaw);
      if (!normalizada) {
        throw new ApiError(
          422,
          "Madurez probatoria inválida.",
          "MADUREZ_INVALIDA",
        );
      }
      madurez = normalizada;
    }

    const climaRaw = optionalText(input, "climaSocial");
    let clima: string | null = null;
    if (climaRaw !== undefined && climaRaw !== null) {
      const normalizado = normalizarClimaSocial(climaRaw);
      if (!normalizado) {
        throw new ApiError(422, "Clima social inválido.", "CLIMA_INVALIDO");
      }
      clima = normalizado;
    }
    const climaNota = optionalText(input, "climaSocialNota") ?? null;

    const respaldoRaw = optionalText(input, "respaldoDirectivo");
    const respaldoDirectivo: RespaldoDirectivo =
      respaldoRaw === undefined || respaldoRaw === null
        ? "ninguno"
        : (normalizarRespaldoDirectivo(respaldoRaw) ?? null) ??
          (() => {
            throw new ApiError(
              422,
              "Respaldo directivo inválido.",
              "INVALID_INPUT",
            );
          })();
    const requerimientoOficio =
      optionalText(input, "requerimientoOficio") ?? null;
    const requerimientoFecha =
      optionalDate(input, "requerimientoFecha") ?? null;
    const requerimientoDestinatario =
      optionalText(input, "requerimientoDestinatario") ?? null;
    const causaRaiz = optionalText(input, "causaRaiz") ?? null;
    const medidaPreventiva = optionalText(input, "medidaPreventiva") ?? null;
    const riesgoRecurrenciaRaw = optionalText(input, "riesgoRecurrencia");
    let riesgoRecurrencia: RiesgoRecurrencia | null = null;
    if (riesgoRecurrenciaRaw !== undefined && riesgoRecurrenciaRaw !== null) {
      riesgoRecurrencia = normalizarRiesgoRecurrencia(riesgoRecurrenciaRaw);
      if (!riesgoRecurrencia) {
        throw new ApiError(
          422,
          "Riesgo de recurrencia inválido.",
          "INVALID_INPUT",
        );
      }
    }
    const proximaRevisionRecurrencia =
      optionalDate(input, "proximaRevisionRecurrencia") ?? null;
    const resultadosIntangibles =
      optionalText(input, "resultadosIntangibles") ?? null;
    const evidenciaRecepcionSocial =
      optionalText(input, "evidenciaRecepcionSocial") ?? null;
    const expectativaRaw = optionalText(input, "expectativaConfianza");
    let expectativaConfianza: ExpectativaConfianza | null = null;
    if (expectativaRaw !== undefined && expectativaRaw !== null) {
      expectativaConfianza = normalizarExpectativaConfianza(expectativaRaw);
      if (!expectativaConfianza) {
        throw new ApiError(422, "Expectativa inválida.", "INVALID_INPUT");
      }
    }
    const percepcionRaw = optionalText(input, "percepcionActores");
    let percepcionActores: PercepcionActores | null = null;
    if (percepcionRaw !== undefined && percepcionRaw !== null) {
      percepcionActores = normalizarPercepcionActores(percepcionRaw);
      if (!percepcionActores) {
        throw new ApiError(422, "Percepción inválida.", "INVALID_INPUT");
      }
    }
    const percepcionActoresNota =
      optionalText(input, "percepcionActoresNota") ?? null;
    const legitimidadRaw = optionalText(input, "legitimidadTerritorial");
    let legitimidadTerritorial: Legitimidad | null = null;
    if (legitimidadRaw !== undefined && legitimidadRaw !== null) {
      legitimidadTerritorial = normalizarLegitimidad(legitimidadRaw);
      if (!legitimidadTerritorial) {
        throw new ApiError(422, "Legitimidad inválida.", "INVALID_INPUT");
      }
    }

    validarCadencia(clase, cadenciaMeses, cadenciaDias);
    validarClima(clima ? normalizarClimaSocial(clima) : null, climaNota);
    validarMadurez(madurez ? normalizarMadurezProbatoria(madurez) : null);
    validarFuenteTipo(fuenteTipo ? normalizarFuenteTipo(fuenteTipo) : null);
    validarFuente({
      clase,
      estado: estadoCodigo,
      fuenteActualizacion,
      documentoFuenteId,
      madurezProbatoria: madurez
        ? normalizarMadurezProbatoria(madurez)
        : null,
      esLegado: false,
    });

    const codigoPrefix =
      clase === "compromiso"
        ? `${caso!.codigo}_COMP`
        : clase === "multisectorial"
          ? `${mesa!.codigo}_COMP`
          : `AS-${await anioActualLima(client)}_COMP`;

    const sql = `
      insert into core.compromisos
        (codigo_compromiso, caso_id, documento_origen_id, unidad_responsable_id,
         alcance_id, tematica_id, fecha_inicio, fecha_vencimiento,
         accion_compromiso, tipo_compromiso, nivel_gobierno, estado_id,
         evidencia_cumplimiento_uri, atiende_brecha_genero, criterios_smart,
         origen_dato, clasificacion_alcance, formal_verbal, asumido_ministro,
         demanda_id, punto_focal_usuario_id, punto_focal_texto,
         priorizado, priorizado_origen,
         clase, titulo, descripcion_inicial, descripcion_actual,
         fuente_tipo, fuente_actualizacion, documento_fuente_id,
         cadencia_meses, cadencia_dias, madurez_probatoria,
         clima_social, clima_social_nota, estado_seguimiento_id,
         mesa_id, es_legado, version,
         respaldo_directivo, requerimiento_oficio, requerimiento_fecha,
         requerimiento_destinatario, causa_raiz, medida_preventiva,
         riesgo_recurrencia, proxima_revision_recurrencia,
         resultados_intangibles, evidencia_recepcion_social,
         expectativa_confianza, percepcion_actores, percepcion_actores_nota,
         legitimidad_territorial, ia_extraccion_id, ia_campos_aprobados)
      values ($1, $2, $3, $4, $5, $6, coalesce($7::date, current_date), $8::date,
              $9, $10, $11, $12, $13, $14, $15::jsonb, 'MANUAL',
              $16, $17, $18, $19, $20, $21, $22, $23,
              $24, $25, $26, $27, $28, $29, $30::uuid,
              $31, $32, $33, $34, $35, $36, $37::uuid, $38, $39,
              $40, $41, $42::date, $43, $44, $45, $46, $47::date,
              $48, $49, $50, $51, $52, $53, $54::uuid, $55::jsonb)
      returning *
    `;

    const inserted = await retryUnique(client, async () => {
      const codigo = await nextSequentialCode(
        client,
        "core.compromisos",
        "codigo_compromiso",
        codigoPrefix,
        3,
      );
      const result = await client.query(sql, [
        codigo,
        caso?.id ?? null,
        documentoOrigenId ?? null,
        unidadId,
        alcanceId,
        tematicaId,
        fechaInicio ?? null,
        fechaVencimiento ?? null,
        accion,
        tipo,
        nivelGobierno,
        estadoLegadoId,
        evidenciaUri ?? null,
        atiendeGenero,
        jsonParam(criteriosSmart),
        clasificacionAlcance,
        formalVerbal,
        asumidoMinistro,
        demandaId,
        puntoFocalUsuarioId,
        puntoFocalTextoFinal,
        priorizado,
        priorizadoOrigen,
        clase,
        titulo,
        descripcionInicial,
        descripcionActual,
        fuenteTipo,
        fuenteActualizacion,
        documentoFuenteId,
        cadenciaMeses,
        cadenciaDias,
        madurez,
        clima,
        climaNota,
        estadoSeguimientoId,
        mesa?.id ?? null,
        false,
        1,
        respaldoDirectivo,
        requerimientoOficio,
        requerimientoFecha,
        requerimientoDestinatario,
        causaRaiz,
        medidaPreventiva,
        riesgoRecurrencia,
        proximaRevisionRecurrencia,
        resultadosIntangibles,
        evidenciaRecepcionSocial,
        expectativaConfianza,
        percepcionActores,
        percepcionActoresNota,
        legitimidadTerritorial,
        iaExtraccionId,
        jsonParam(iaCamposAprobados),
      ]);
      return result.rows[0] as Record<string, any>;
    });

    await insertarCorte(client, ctx, inserted, {
      origen: "manual",
      nota: "Alta del compromiso",
    });

    await auditChange(client, {
      tabla: "core.compromisos",
      registroId: inserted.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: inserted,
    });

    if (iaExtraccionId) {
      const antes = await client.query(
        `select * from core.compromiso_ia_extracciones where id = $1::uuid`,
        [iaExtraccionId],
      );
      const actualizada = await client.query(
        `update core.compromiso_ia_extracciones
            set estado = 'aplicada',
                aprobado_por = $2::uuid,
                aprobado_en = now()
          where id = $1::uuid
          returning *`,
        [iaExtraccionId, ctx.usuarioId || null],
      );
      if (actualizada.rows[0]) {
        await auditChange(client, {
          tabla: "core.compromiso_ia_extracciones",
          registroId: iaExtraccionId,
          accion: "UPDATE",
          usuarioId: ctx.usuarioId,
          rolCodigo: ctx.rolCodigo,
          antes: antes.rows[0] ?? null,
          despues: actualizada.rows[0],
        });
      }
    }

    const detail = await getCommitmentById(client, inserted.id as string);
    if (!detail) throw new Error("No se pudo leer el compromiso recién creado.");
    return detail;
  } catch (error) {
    convertirRegla(error);
  }
}

export async function updateCommitment(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  ref: string,
  body: unknown,
): Promise<CommitmentDetail> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const input = asObject(body);
    const current = await fetchCommitmentRow(client, ref, true);
    if (!current) {
      throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
    }

    const versionInput = optionalInt(input, "version");
    if (
      versionInput !== undefined &&
      versionInput !== null &&
      versionInput !== Number(current.version)
    ) {
      throw new ApiError(
        409,
        `La versión actual es ${current.version}.`,
        "VERSION_CONFLICTO",
      );
    }

    const clase: ClaseCompromiso =
      normalizarClase(current.clase) ?? "compromiso";
    if (has(input, "clase")) {
      const claseInput = normalizarClase(input.clase);
      if (!claseInput || claseInput !== clase) {
        throw new ApiError(
          422,
          "La clase del compromiso no se puede cambiar.",
          "INVALID_INPUT",
        );
      }
    }

    const estadoActual =
      estadoSeguimientoPorId(Number(current.estado_seguimiento_id)) ??
      estadoSeguimientoDesdeLegado(current.estado_codigo);
    const camposActuales = camposEfectivosDesdeFila(current);
    const nuevosCampos: CamposEfectivos = { ...camposActuales };
    let estadoCambioAplicado = false;
    let aplicarHitosFinal = false;
    let estadoResultante = estadoActual;

    const sets: string[] = [];
    const params: unknown[] = [];
    const add = (column: string, value: unknown, cast = "") => {
      params.push(value);
      sets.push(`${column} = $${params.length}${cast}`);
    };

    const accion = optionalText(input, "accion");
    if (accion === null) invalid();
    if (accion !== undefined) add("accion_compromiso", accion);

    const fechaInicio = optionalDate(input, "fechaInicio");
    if (fechaInicio === null) invalid();
    if (fechaInicio !== undefined) add("fecha_inicio", fechaInicio, "::date");

    const fechaVencimiento = optionalDate(input, "fechaVencimiento");
    if (fechaVencimiento !== undefined) {
      add("fecha_vencimiento", fechaVencimiento, "::date");
    }

    const tipo = optionalText(input, "tipo");
    if (tipo === null) invalid();
    if (tipo !== undefined) add("tipo_compromiso", mapCommitmentTipo(tipo));

    if (has(input, "nivelGobierno")) {
      const raw = optionalText(input, "nivelGobierno");
      if (raw === null) {
        add("nivel_gobierno", null);
      } else if (raw !== undefined) {
        const nivel = normalizeEnum(raw);
        if (!(NIVELES_GOBIERNO as readonly string[]).includes(nivel)) invalid();
        add("nivel_gobierno", nivel);
      }
    }

    const estadoEntrada = await resolverEstadoSeguimientoBody(client, input);
    if (estadoEntrada) {
      const hitos = await fetchHitosEstado(client, String(current.id));
      const aplicarHitos = optionalBoolean(input, "aplicarHitos") ?? false;
      const motivoReapertura = optionalText(input, "motivoReapertura") ?? null;
      const nota = optionalText(input, "nota") ?? null;
      if (hitos.length === 0 || aplicarHitos) {
        validarTransicion(estadoActual, estadoEntrada.codigo, {
          rolCodigo: ctx.rolCodigo,
          motivoReapertura,
          nota,
          aplicarHitos,
          tieneHitos: hitos.length > 0,
        });
        add("estado_seguimiento_id", estadoEntrada.id);
        nuevosCampos.estadoSeguimientoId = estadoEntrada.id;
        estadoResultante = estadoEntrada.codigo;
        estadoCambioAplicado = true;
        aplicarHitosFinal = hitos.length > 0 && aplicarHitos;
      }
    }
    if (nuevosCampos.estadoSeguimientoId === null) {
      nuevosCampos.estadoSeguimientoId =
        ESTADO_SEGUIMIENTO_META[estadoResultante].id;
    }
    if (
      nuevosCampos.estadoSeguimientoId !== camposActuales.estadoSeguimientoId &&
      !sets.some((set) => set.startsWith("estado_seguimiento_id"))
    ) {
      add("estado_seguimiento_id", nuevosCampos.estadoSeguimientoId);
    }

    const titulo = optionalText(input, "titulo");
    if (titulo !== undefined) {
      add("titulo", titulo);
      nuevosCampos.titulo = titulo;
    }
    const descripcionInicial = optionalText(input, "descripcionInicial");
    if (descripcionInicial !== undefined) {
      add("descripcion_inicial", descripcionInicial);
      nuevosCampos.descripcionInicial = descripcionInicial;
    }
    const descripcionActual = optionalText(input, "descripcionActual");
    if (descripcionActual !== undefined) {
      add("descripcion_actual", descripcionActual);
      nuevosCampos.descripcionActual = descripcionActual;
    }

    const fuenteTipoRaw = optionalText(input, "fuenteTipo");
    if (fuenteTipoRaw !== undefined) {
      let tipoFuente: string | null = null;
      if (fuenteTipoRaw !== null) {
        const normalizado = normalizarFuenteTipo(fuenteTipoRaw);
        if (!normalizado) {
          throw new ApiError(422, "Tipo de fuente inválido.", "INVALID_INPUT");
        }
        tipoFuente = normalizado;
      }
      add("fuente_tipo", tipoFuente);
      nuevosCampos.fuenteTipo = tipoFuente;
    }
    const fuenteActualizacion = optionalText(input, "fuenteActualizacion");
    if (fuenteActualizacion !== undefined) {
      add("fuente_actualizacion", fuenteActualizacion);
      nuevosCampos.fuenteActualizacion = fuenteActualizacion;
    }
    const documentoFuenteId = optionalUuid(input, "documentoFuenteId");
    if (documentoFuenteId !== undefined) {
      await validarDocumentoFuenteId(client, documentoFuenteId);
      add("documento_fuente_id", documentoFuenteId, "::uuid");
      nuevosCampos.documentoFuenteId = documentoFuenteId;
    }

    const cadenciaMeses = optionalInt(input, "cadenciaMeses");
    if (cadenciaMeses !== undefined) {
      add("cadencia_meses", cadenciaMeses);
      nuevosCampos.cadenciaMeses = cadenciaMeses;
    }
    const cadenciaDias = optionalInt(input, "cadenciaDias");
    if (cadenciaDias !== undefined) {
      add("cadencia_dias", cadenciaDias);
      nuevosCampos.cadenciaDias = cadenciaDias;
    }

    const madurezRaw = optionalText(input, "madurezProbatoria");
    if (madurezRaw !== undefined) {
      let madurez: string | null = null;
      if (madurezRaw !== null) {
        const normalizada = normalizarMadurezProbatoria(madurezRaw);
        if (!normalizada) {
          throw new ApiError(
            422,
            "Madurez probatoria inválida.",
            "MADUREZ_INVALIDA",
          );
        }
        madurez = normalizada;
      }
      add("madurez_probatoria", madurez);
      nuevosCampos.madurezProbatoria = madurez;
    }

    const climaRaw = optionalText(input, "climaSocial");
    if (climaRaw !== undefined) {
      let clima: string | null = null;
      if (climaRaw !== null) {
        const normalizado = normalizarClimaSocial(climaRaw);
        if (!normalizado) {
          throw new ApiError(422, "Clima social inválido.", "CLIMA_INVALIDO");
        }
        clima = normalizado;
      }
      add("clima_social", clima);
      nuevosCampos.climaSocial = clima;
    }
    const climaNota = optionalText(input, "climaSocialNota");
    if (climaNota !== undefined) {
      add("clima_social_nota", climaNota);
      nuevosCampos.climaSocialNota = climaNota;
    }

    if (has(input, "respaldoDirectivo")) {
      const raw = optionalText(input, "respaldoDirectivo");
      if (raw === null) {
        add("respaldo_directivo", "ninguno");
        nuevosCampos.respaldoDirectivo = "ninguno";
      } else if (raw !== undefined) {
        const respaldo = normalizarRespaldoDirectivo(raw);
        if (!respaldo) {
          throw new ApiError(
            422,
            "Respaldo directivo inválido.",
            "INVALID_INPUT",
          );
        }
        add("respaldo_directivo", respaldo);
        nuevosCampos.respaldoDirectivo = respaldo;
      }
    }
    const requerimientoOficio = optionalText(input, "requerimientoOficio");
    if (requerimientoOficio !== undefined) {
      add("requerimiento_oficio", requerimientoOficio);
      nuevosCampos.requerimientoOficio = requerimientoOficio;
    }
    const requerimientoFecha = optionalDate(input, "requerimientoFecha");
    if (requerimientoFecha !== undefined) {
      add("requerimiento_fecha", requerimientoFecha, "::date");
      nuevosCampos.requerimientoFecha = requerimientoFecha;
    }
    const requerimientoDestinatario = optionalText(
      input,
      "requerimientoDestinatario",
    );
    if (requerimientoDestinatario !== undefined) {
      add("requerimiento_destinatario", requerimientoDestinatario);
      nuevosCampos.requerimientoDestinatario = requerimientoDestinatario;
    }
    const causaRaiz = optionalText(input, "causaRaiz");
    if (causaRaiz !== undefined) {
      add("causa_raiz", causaRaiz);
      nuevosCampos.causaRaiz = causaRaiz;
    }
    const medidaPreventiva = optionalText(input, "medidaPreventiva");
    if (medidaPreventiva !== undefined) {
      add("medida_preventiva", medidaPreventiva);
      nuevosCampos.medidaPreventiva = medidaPreventiva;
    }
    const riesgoRecurrenciaRaw = optionalText(input, "riesgoRecurrencia");
    if (riesgoRecurrenciaRaw !== undefined) {
      let riesgo: RiesgoRecurrencia | null = null;
      if (riesgoRecurrenciaRaw !== null) {
        riesgo = normalizarRiesgoRecurrencia(riesgoRecurrenciaRaw);
        if (!riesgo) {
          throw new ApiError(
            422,
            "Riesgo de recurrencia inválido.",
            "INVALID_INPUT",
          );
        }
      }
      add("riesgo_recurrencia", riesgo);
      nuevosCampos.riesgoRecurrencia = riesgo;
    }
    const proximaRevisionRecurrencia = optionalDate(
      input,
      "proximaRevisionRecurrencia",
    );
    if (proximaRevisionRecurrencia !== undefined) {
      add(
        "proxima_revision_recurrencia",
        proximaRevisionRecurrencia,
        "::date",
      );
      nuevosCampos.proximaRevisionRecurrencia = proximaRevisionRecurrencia;
    }
    const resultadosIntangibles = optionalText(input, "resultadosIntangibles");
    if (resultadosIntangibles !== undefined) {
      add("resultados_intangibles", resultadosIntangibles);
      nuevosCampos.resultadosIntangibles = resultadosIntangibles;
    }
    const evidenciaRecepcionSocial = optionalText(
      input,
      "evidenciaRecepcionSocial",
    );
    if (evidenciaRecepcionSocial !== undefined) {
      add("evidencia_recepcion_social", evidenciaRecepcionSocial);
      nuevosCampos.evidenciaRecepcionSocial = evidenciaRecepcionSocial;
    }
    const expectativaRaw = optionalText(input, "expectativaConfianza");
    if (expectativaRaw !== undefined) {
      let expectativa: ExpectativaConfianza | null = null;
      if (expectativaRaw !== null) {
        expectativa = normalizarExpectativaConfianza(expectativaRaw);
        if (!expectativa) {
          throw new ApiError(422, "Expectativa inválida.", "INVALID_INPUT");
        }
      }
      add("expectativa_confianza", expectativa);
      nuevosCampos.expectativaConfianza = expectativa;
    }
    const percepcionRaw = optionalText(input, "percepcionActores");
    if (percepcionRaw !== undefined) {
      let percepcion: PercepcionActores | null = null;
      if (percepcionRaw !== null) {
        percepcion = normalizarPercepcionActores(percepcionRaw);
        if (!percepcion) {
          throw new ApiError(422, "Percepción inválida.", "INVALID_INPUT");
        }
      }
      add("percepcion_actores", percepcion);
      nuevosCampos.percepcionActores = percepcion;
    }
    const percepcionActoresNota = optionalText(
      input,
      "percepcionActoresNota",
    );
    if (percepcionActoresNota !== undefined) {
      add("percepcion_actores_nota", percepcionActoresNota);
      nuevosCampos.percepcionActoresNota = percepcionActoresNota;
    }
    const legitimidadRaw = optionalText(input, "legitimidadTerritorial");
    if (legitimidadRaw !== undefined) {
      let legitimidad: Legitimidad | null = null;
      if (legitimidadRaw !== null) {
        legitimidad = normalizarLegitimidad(legitimidadRaw);
        if (!legitimidad) {
          throw new ApiError(422, "Legitimidad inválida.", "INVALID_INPUT");
        }
      }
      add("legitimidad_territorial", legitimidad);
      nuevosCampos.legitimidadTerritorial = legitimidad;
    }

    if (has(input, "casoId") || has(input, "casoCode")) {
      const casoCode = optionalText(input, "casoCode");
      const casoId = optionalText(input, "casoId");
      const casoRef = casoCode ?? casoId ?? null;
      if (casoRef === null) {
        if (clase === "compromiso") {
          throw new ApiError(
            422,
            "El compromiso exige un caso vinculado.",
            "INVALID_INPUT",
          );
        }
        add("caso_id", null, "::uuid");
      } else {
        const caso = await resolveCaso(client, casoRef);
        add("caso_id", caso.id, "::uuid");
      }
    }

    const mesaRef = optionalText(input, "mesaId");
    if (mesaRef !== undefined) {
      if (mesaRef === null) {
        if (clase === "multisectorial") {
          throw new ApiError(
            422,
            "El compromiso multisectorial exige mesa de origen.",
            "INVALID_INPUT",
          );
        }
        add("mesa_id", null, "::uuid");
      } else {
        const mesa = await resolveMesa(client, mesaRef);
        add("mesa_id", mesa.id, "::uuid");
      }
    }

    const unidadSiglas = optionalText(input, "unidad");
    if (unidadSiglas === null) invalid();
    if (unidadSiglas !== undefined) {
      add("unidad_responsable_id", await resolveUnidad(client, unidadSiglas));
    }

    const alcanceCodigo = optionalText(input, "alcance");
    if (alcanceCodigo !== undefined) {
      add(
        "alcance_id",
        alcanceCodigo === null
          ? null
          : await resolveAlcance(client, alcanceCodigo),
      );
    }

    if (has(input, "demandaId")) {
      const demandaRef = optionalText(input, "demandaId");
      const demanda = demandaRef
        ? await resolveDemanda(client, demandaRef)
        : null;
      add("demanda_id", demanda?.id ?? null);
      if (demanda && !has(input, "tematicaId") && !has(input, "tematica")) {
        add("tematica_id", demanda.tematicaId);
      }
    }

    const tematicaIdRef = optionalRef(input, "tematicaId");
    const tematicaNombreRef = optionalText(input, "tematica");
    const tematicaRef =
      tematicaIdRef !== undefined ? tematicaIdRef : tematicaNombreRef;
    if (tematicaRef !== undefined) {
      add(
        "tematica_id",
        tematicaRef === null ? null : await resolveTematica(client, tematicaRef),
      );
    }

    const puntoFocalUsuarioRef = optionalUuid(input, "puntoFocalUsuarioId");
    const puntoFocalTexto = optionalText(input, "puntoFocalTexto");
    validarPuntoFocalExcluyente(puntoFocalUsuarioRef, puntoFocalTexto);
    const usuarioConValor =
      puntoFocalUsuarioRef !== undefined && puntoFocalUsuarioRef !== null;
    const textoConValor =
      puntoFocalTexto !== undefined && puntoFocalTexto !== null;
    if (puntoFocalUsuarioRef !== undefined && !textoConValor) {
      add(
        "punto_focal_usuario_id",
        usuarioConValor
          ? await resolveUsuario(client, puntoFocalUsuarioRef as string)
          : null,
      );
      if (usuarioConValor && puntoFocalTexto === undefined) {
        add("punto_focal_texto", null);
      }
    }
    if (puntoFocalTexto !== undefined) {
      add("punto_focal_texto", puntoFocalTexto);
      if (textoConValor) add("punto_focal_usuario_id", null);
    }

    const clasificacionAlcance = optionalClasificacionAlcance(
      input,
      "clasificacionAlcance",
    );
    if (clasificacionAlcance !== undefined) {
      add("clasificacion_alcance", clasificacionAlcance);
    }

    const formalVerbal = optionalFormalVerbal(input, "formalVerbal");
    if (formalVerbal !== undefined) {
      add("formal_verbal", formalVerbal);
    }

    const asumidoMinistro = optionalBoolean(input, "asumidoMinistro");
    if (asumidoMinistro !== undefined) {
      add("asumido_ministro", asumidoMinistro);
    }

    const atiendeGenero = optionalBoolean(input, "atiendeGenero");
    if (atiendeGenero !== undefined) {
      add("atiende_brecha_genero", atiendeGenero);
    }

    const criteriosSmart = optionalJson(input, "criteriosSmart");
    if (criteriosSmart !== undefined) {
      add("criterios_smart", jsonParam(criteriosSmart), "::jsonb");
    }

    const evidenciaUri = optionalText(input, "evidenciaUri");
    if (evidenciaUri !== undefined) {
      add("evidencia_cumplimiento_uri", evidenciaUri);
    }

    if (has(input, "priorizado")) {
      const priorizado = optionalBoolean(input, "priorizado");
      if (priorizado === undefined) invalid();
      if (!ROLES_PRIORIZADO.has(ctx.rolCodigo)) {
        throw new ApiError(
          403,
          "Sólo la Dirección OAIPCS puede marcar un compromiso como priorizado.",
          "SIN_PERMISO",
        );
      }
      add("priorizado", priorizado);
      add("priorizado_origen", "MANUAL");
    }

    validarCadencia(
      clase,
      nuevosCampos.cadenciaMeses,
      nuevosCampos.cadenciaDias,
    );
    validarClima(
      nuevosCampos.climaSocial
        ? normalizarClimaSocial(nuevosCampos.climaSocial)
        : null,
      nuevosCampos.climaSocialNota,
    );
    validarMadurez(
      nuevosCampos.madurezProbatoria
        ? normalizarMadurezProbatoria(nuevosCampos.madurezProbatoria)
        : null,
    );
    validarFuenteTipo(
      nuevosCampos.fuenteTipo
        ? normalizarFuenteTipo(nuevosCampos.fuenteTipo)
        : null,
    );

    const hashActual = hashContenido(camposActuales);
    const hashNuevo = hashContenido(nuevosCampos);
    const cambioEfectivo = hashNuevo !== hashActual;
    if (cambioEfectivo) {
      validarFuente({
        clase,
        estado: estadoResultante,
        fuenteActualizacion: nuevosCampos.fuenteActualizacion,
        documentoFuenteId: nuevosCampos.documentoFuenteId,
        madurezProbatoria: nuevosCampos.madurezProbatoria
          ? normalizarMadurezProbatoria(nuevosCampos.madurezProbatoria)
          : null,
        esLegado: false,
      });
      if (current.es_legado === true) add("es_legado", false);
    }

    if (sets.length === 0) invalid();

    params.push(current.id);
    const updated = (
      await client.query(
        `update core.compromisos
            set ${sets.join(", ")}
          where id = $${params.length}
          returning *`,
        params,
      )
    ).rows[0] as Record<string, any> | undefined;
    if (!updated) {
      throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
    }

    if (estadoCambioAplicado && aplicarHitosFinal) {
      await aplicarEstadoAHitosConHistorial(
        client,
        ctx,
        String(current.id),
        estadoResultante,
      );
    }

    if (cambioEfectivo) {
      await insertarCorte(client, ctx, updated, {
        origen: "manual",
        nota: optionalText(input, "nota") ?? null,
        hashContenido: hashNuevo,
      });
    }

    await auditChange(client, {
      tabla: "core.compromisos",
      registroId: current.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: current,
      despues: updated,
    });

    const detail = await getCommitmentById(client, current.id as string);
    if (!detail) throw new Error("No se pudo leer el compromiso actualizado.");
    return detail;
  } catch (error) {
    convertirRegla(error);
  }
}

export async function deleteCommitment(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  ref: string,
  motivo?: string,
): Promise<void> {
  const current = await fetchCommitmentRow(client, ref);
  if (!current) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }

  const anulacion = await anularRegistro(
    client,
    "compromisos",
    String(current.id),
    motivo,
  );

  await auditChange(client, {
    tabla: "core.compromisos",
    registroId: current.id as string,
    accion: "DELETE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: { anuladoEn: anulacion.anuladoEn, motivo: anulacion.motivo },
  });
}

export async function restoreCommitment(
  client: PoolClient,
  ref: string,
): Promise<void> {
  const current = await fetchCommitmentRow(client, ref);
  if (!current) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }

  await restaurarRegistro(client, "compromisos", String(current.id));
}

/* ------------------------------------------------------------------ */
/* Espacios de diálogo y actores participantes (RF-05 · Bloque 1 y 2)  */
/* ------------------------------------------------------------------ */

export type EspacioDialogoResumen = {
  id: string;
  codigo: string;
  titulo: string;
  tipoEspacioId: number | null;
  tipoEspacio: string | null;
  fechaSesion: string | null;
  casoId: string | null;
  casoCodigo: string | null;
  casoConflictoId: string | null;
  casoConflictoCodigo: string | null;
  nivelGobierno: string | null;
  alcance: string | null;
  region: string | null;
  provincia: string | null;
  distrito: string | null;
  documentoRespaldoId: string | null;
  priorizado: boolean;
  priorizadoOrigen: string | null;
};

export type ActorParticipanteEspacio = {
  id: string;
  actorId: string | null;
  nombre: string;
  rol: string;
  institucion: string | null;
  cargo: string | null;
  contacto: string | null;
  tipologias: string[];
  desde: string | null;
  hasta: string | null;
};

const ROLES_ESPACIO: Record<string, string> = {
  presidente: "Presidente",
  secretariotecnico: "Secretario_tecnico",
  secretario: "Secretario_tecnico",
  titular: "Titular",
  alterno: "Alterno",
  integrante: "Integrante",
  invitado: "Invitado",
};

function normalizarRolEspacio(valor: string | undefined): string {
  if (!valor) return "Integrante";
  return ROLES_ESPACIO[claveEnum(valor)] ?? "Integrante";
}

const ESPACIO_SELECT = `
  select m.id,
         m.codigo,
         m.titulo,
         m.tipo_espacio_id as tipo_espacio_id,
         te.nombre as tipo_espacio,
         to_char(m.fecha_sesion, 'YYYY-MM-DD') as fecha_sesion,
         m.caso_id,
         c.codigo_caso as caso_codigo,
         m.caso_conflicto_id,
         cc.codigo_caso as caso_conflicto_codigo,
         m.nivel_gobierno,
         ag.codigo as alcance,
         r.nombre as region,
         p.nombre as provincia,
         d.nombre as distrito,
         m.documento_respaldo_id,
         m.priorizado,
         m.priorizado_origen
    from core.mesas_dialogo m
    left join core.cat_tipos_espacio_dialogo te on te.id = m.tipo_espacio_id
    left join core.casos c on c.id = m.caso_id
    left join core.casos cc on cc.id = m.caso_conflicto_id
    left join core.cat_alcances_geograficos ag on ag.id = m.alcance_id
    left join core.regiones r on r.id = m.region_id
    left join core.provincias p on p.id = m.provincia_id
    left join core.distritos d on d.id = m.distrito_id
`;

function mapEspacio(row: Record<string, any>): EspacioDialogoResumen {
  return {
    id: row.id,
    codigo: row.codigo,
    titulo: row.titulo,
    tipoEspacioId: row.tipo_espacio_id ?? null,
    tipoEspacio: row.tipo_espacio ?? null,
    fechaSesion: row.fecha_sesion ?? null,
    casoId: row.caso_id ?? null,
    casoCodigo: row.caso_codigo ?? null,
    casoConflictoId: row.caso_conflicto_id ?? null,
    casoConflictoCodigo: row.caso_conflicto_codigo ?? null,
    nivelGobierno: row.nivel_gobierno ?? null,
    alcance: row.alcance ?? null,
    region: row.region ?? null,
    provincia: row.provincia ?? null,
    distrito: row.distrito ?? null,
    documentoRespaldoId: row.documento_respaldo_id ?? null,
    priorizado: row.priorizado === true,
    priorizadoOrigen: row.priorizado_origen ?? null,
  };
}

async function getEspacioDialogoRow(
  client: PoolClient,
  ref: string,
): Promise<EspacioDialogoResumen | null> {
  const result = await client.query(
    `${ESPACIO_SELECT}
      where m.id::text = $1
         or m.codigo = $1
         or c.codigo_caso = $1`,
    [ref],
  );
  const row = result.rows[0];
  return row ? mapEspacio(row) : null;
}

export type EspacioDialogoQuery = {
  q?: string;
  priorizado?: string;
  page?: number;
  pageSize?: number;
};

export async function listEspaciosDialogo(
  client: PoolClient,
  query: EspacioDialogoQuery = {},
): Promise<{
  items: EspacioDialogoResumen[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const porTexto = filtroTexto(
    ["e.codigo", "e.titulo", "e.caso_codigo", "e.caso_conflicto_codigo"],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (query.priorizado !== undefined) {
    const priorizado = parseBool(query.priorizado);
    if (priorizado !== undefined) {
      where.push(`e.priorizado = ${bind(priorizado)}`);
    }
  }
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const whereSql = where.length ? `where ${where.join(" and ")}` : "";
  const resultado = await client.query(
    `select * from (${ESPACIO_SELECT}) e
     ${whereSql}
     order by e.codigo
     limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}`,
    params,
  );
  const totalResult = await client.query<{ total: number }>(
    `select count(*)::int as total from (${ESPACIO_SELECT}) e ${whereSql}`,
    params.slice(0, params.length - 2),
  );
  return {
    items: resultado.rows.map(mapEspacio),
    total: totalResult.rows[0]?.total ?? resultado.rows.length,
    page,
    pageSize,
  };
}

async function resolveTipoEspacio(
  client: PoolClient,
  ref: string,
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `select id from core.cat_tipos_espacio_dialogo
      where id::text = $1
         or core.normalizar_ref(nombre) = core.normalizar_ref($1)
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row.id;
}

async function resolveTipoDocumentoRespaldo(
  client: PoolClient,
  ref: string,
): Promise<{ id: number; codigo: string }> {
  const result = await client.query<{ id: number; codigo: string }>(
    `select id, codigo from core.cat_tipos_documento
      where id::text = $1
         or core.normalizar_ref(codigo) = core.normalizar_ref($1)
         or core.normalizar_ref(nombre) = core.normalizar_ref($1)
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) invalid();
  return row;
}

type LugarResuelto = {
  regionId: number | null;
  provinciaId: number | null;
  distritoId: number | null;
  regionNombre: string | null;
  provinciaNombre: string | null;
  distritoNombre: string | null;
};

/**
 * Resuelve el lugar por distrito (id o nombre) y los nombres de respaldo. La
 * provincia y la región se derivan del catálogo territorial cuando hay
 * distrito; si sólo llegan nombres, se guarda el texto sin inventar ids.
 */
async function resolverLugar(
  client: PoolClient,
  input: Record<string, unknown>,
): Promise<LugarResuelto> {
  const distritoRef =
    optionalRef(input, "distritoId") ?? optionalText(input, "distrito");
  const provinciasRef = optionalText(input, "provincia");
  const regionRef = optionalText(input, "region");

  if (distritoRef !== null && distritoRef !== undefined) {
    const result = await client.query<{
      distrito_id: number;
      distrito: string;
      provincia_id: number;
      provincia: string;
      region_id: number;
      region: string;
    }>(
      `select d.id as distrito_id, d.nombre as distrito,
              p.id as provincia_id, p.nombre as provincia,
              r.id as region_id, r.nombre as region
         from core.distritos d
         left join core.provincias p on p.id = d.provincia_id
         left join core.regiones r on r.id = p.region_id
        where d.id::text = $1
           or core.normalizar_ref(d.nombre) = core.normalizar_ref($1)
        order by (d.id::text = $1) desc
        limit 1`,
      [distritoRef],
    );
    const row = result.rows[0];
    if (row) {
      return {
        regionId: row.region_id ?? null,
        provinciaId: row.provincia_id ?? null,
        distritoId: row.distrito_id,
        regionNombre: row.region ?? regionRef ?? null,
        provinciaNombre: row.provincia ?? provinciasRef ?? null,
        distritoNombre: row.distrito,
      };
    }
  }

  let regionId: number | null = null;
  if (regionRef) {
    const result = await client.query<{ id: number }>(
      `select id from core.regiones
        where core.normalizar_ref(nombre) = core.normalizar_ref($1)
        limit 1`,
      [regionRef],
    );
    regionId = result.rows[0]?.id ?? null;
  }

  return {
    regionId,
    provinciaId: null,
    distritoId: null,
    regionNombre: regionRef ?? null,
    provinciaNombre: provinciasRef ?? null,
    distritoNombre: optionalText(input, "distrito") ?? null,
  };
}

export async function createEspacioDialogo(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  body: unknown,
): Promise<EspacioDialogoResumen> {
  const input = asObject(body);
  const nombre = requiredText(input, "nombre");
  const tipoRef =
    optionalText(input, "tipoEspacio") ?? optionalRef(input, "tipoEspacioId");
  if (!tipoRef) invalid();
  const tipoEspacioId = await resolveTipoEspacio(client, tipoRef);

  const fechaSesion = optionalDate(input, "fechaSesion");
  if (fechaSesion === null) invalid();

  const nivelRef = optionalText(input, "nivelGobierno");
  const nivelGobierno = nivelRef ? normalizeEnum(nivelRef) : null;
  if (
    nivelGobierno &&
    !(NIVELES_GOBIERNO as readonly string[]).includes(nivelGobierno)
  ) {
    invalid();
  }

  const alcanceRef = optionalText(input, "alcance");
  const alcanceId = alcanceRef ? await resolveAlcance(client, alcanceRef) : null;

  const casoConflictoRef =
    optionalText(input, "casoConflictoCode") ??
    optionalText(input, "casoConflictoId") ??
    optionalText(input, "casoConflicto");
  const conflicto = casoConflictoRef
    ? await resolveCaso(client, casoConflictoRef)
    : null;

  const lugar = await resolverLugar(client, input);

  const priorizadoInput = optionalBoolean(input, "priorizado");
  if (priorizadoInput !== undefined && !ROLES_PRIORIZADO.has(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sólo la Dirección OAIPCS puede marcar un espacio como priorizado.",
      "SIN_PERMISO",
    );
  }
  const riesgoAltoConflicto =
    conflicto !== null && claveEnum(conflicto.nivelRiesgo ?? "") === "alto";
  const priorizado =
    priorizadoInput ??
    (conflicto ? conflicto.priorizado || riesgoAltoConflicto : false);
  const priorizadoOrigen =
    priorizadoInput !== undefined ? "MANUAL" : "AUTOMATICO";

  const codigoResult = await client.query<{ codigo: string }>(
    `select core.siguiente_codigo_mesa() as codigo`,
  );
  const codigoInicial = codigoResult.rows[0]?.codigo;
  if (!codigoInicial) throw new Error("No se pudo generar el código del espacio.");
  let codigo = codigoInicial;

  const mesaInsert = await client.query<{ id: string }>(
    `insert into core.mesas_dialogo
       (codigo, titulo, tipo_espacio_id, fecha_sesion, caso_conflicto_id,
        nivel_gobierno, alcance_id, region_id, provincia_id, distrito_id,
        ambito_departamento, estado_vigencia, origen_dato, nivel_clasificacion,
        priorizado, priorizado_origen)
     values ($1, left($2, 255), $3, $4::date, $5, $6, $7, $8, $9, $10,
             $11, 'Vigente', 'MANUAL', $12, $13, $14)
     returning id`,
    [
      codigo,
      nombre,
      tipoEspacioId,
      fechaSesion ?? null,
      conflicto?.id ?? null,
      nivelGobierno,
      alcanceId,
      lugar.regionId,
      lugar.provinciaId,
      lugar.distritoId,
      lugar.regionNombre,
      conflicto?.clasificacion ?? 2,
      priorizado,
      priorizadoOrigen,
    ],
  );
  const mesaId = mesaInsert.rows[0]?.id;
  if (!mesaId) throw new Error("No se pudo crear el espacio de diálogo.");

  const casoResult = await client.query<{ caso_id: string }>(
    `select core.crear_caso_de_mesa_autorizado($1::uuid) as caso_id`,
    [mesaId],
  );
  const casoId = casoResult.rows[0]?.caso_id;
  if (!casoId) throw new Error("No se pudo crear el caso espejo del espacio.");

  // El código visible del espacio es el del caso espejo `MD-<año>-<NNNN>`;
  // así el código del compromiso (`<código>_COMP00#`) coincide con el del
  // espacio y ambos comparten la serie correlativa.
  const casoCodigoRes = await client.query<{ codigo_caso: string }>(
    `select codigo_caso from core.casos where id = $1`,
    [casoId],
  );
  const codigoFinal = casoCodigoRes.rows[0]?.codigo_caso;
  if (codigoFinal && codigoFinal !== codigo) {
    await client.query(
      `update core.mesas_dialogo set codigo = $1 where id = $2`,
      [codigoFinal, mesaId],
    );
    await client.query(
      `update core.casos set codigo_legado = null
        where id = $1 and codigo_legado = $2`,
      [casoId, codigo],
    );
    codigo = codigoFinal;
  }

  // El caso espejo hereda la ubicación, el alcance y (si existe) la temática y
  // el riesgo del caso de conflicto relacionado.
  await client.query(
    `update core.casos m
        set region_principal_id = coalesce($3::int, m.region_principal_id),
            provincia_principal_id = coalesce($4::int, m.provincia_principal_id),
            distrito_principal_id = coalesce($5::int, m.distrito_principal_id),
            alcance_override = coalesce($6::smallint, m.alcance_override),
            fecha_inicio = coalesce($7::date, m.fecha_inicio),
            tematica_id = coalesce(c.tematica_id, m.tematica_id),
            unidad_responsable_id = coalesce(c.unidad_responsable_id, m.unidad_responsable_id),
            nivel_riesgo_id = coalesce(c.nivel_riesgo_id, m.nivel_riesgo_id),
            nivel_conflicto_id = coalesce(c.nivel_conflicto_id, m.nivel_conflicto_id),
            priorizado = (m.priorizado or coalesce(c.priorizado, false) or $8::boolean)
       from (select $1::uuid as caso_id) x
       left join core.casos c on c.id = $2::uuid
      where m.id = x.caso_id`,
    [
      casoId,
      conflicto?.id ?? null,
      lugar.regionId,
      lugar.provinciaId,
      lugar.distritoId,
      alcanceId,
      fechaSesion ?? null,
      riesgoAltoConflicto,
    ],
  );

  // Documento de respaldo: tipo + archivo adjunto. Se registra como documento
  // tipado del caso espejo y su binario como adjunto del documento.
  const documento = asObject(
    has(input, "documentoRespaldo") && input.documentoRespaldo
      ? input.documentoRespaldo
      : {},
  );
  const tipoDocRef =
    optionalText(documento, "tipo") ??
    optionalText(input, "tipoDocumento") ??
    optionalRef(input, "tipoDocumentoId");
  const archivoBase64 =
    optionalText(documento, "contenidoBase64") ??
    optionalText(documento, "archivo") ??
    optionalText(input, "documentoArchivoBase64");
  if (tipoDocRef || archivoBase64) {
    if (!tipoDocRef || !archivoBase64) {
      throw new ApiError(
        422,
        "El documento de respaldo requiere tipo de documento y archivo adjunto.",
        "DOCUMENTO_INCOMPLETO",
      );
    }
    const tipoDoc = await resolveTipoDocumentoRespaldo(client, tipoDocRef);
    const casoCodigo = codigo;
    const tituloDoc =
      optionalText(documento, "titulo") ??
      optionalText(input, "documentoTitulo") ??
      `Documento de respaldo — ${nombre}`;
    const nombreArchivo =
      optionalText(documento, "nombre") ??
      optionalText(input, "documentoNombre") ??
      "documento-de-respaldo";
    const mime =
      optionalText(documento, "mime") ?? optionalText(input, "documentoMime");

    const createdDoc = await createDocument(client, ctx, {
      titulo: tituloDoc,
      tipo: tipoDoc.codigo,
      casoCode: casoCodigo,
      fecha: fechaSesion ?? undefined,
    });
    const documentoId = createdDoc.document?.id;
    if (!documentoId) {
      throw new Error("No se pudo leer el documento de respaldo recién creado.");
    }
    await createAdjunto(client, ctx, {
      entidadTipo: "documento",
      entidadId: documentoId,
      nombre: nombreArchivo,
      mime: mime ?? null,
      contenidoBase64: archivoBase64,
    });
    await client.query(
      `update core.mesas_dialogo
          set tipo_documento_id = $2,
              documento_respaldo_id = $3
        where id = $1`,
      [mesaId, tipoDoc.id, documentoId],
    );
  }

  await auditChange(client, {
    tabla: "core.mesas_dialogo",
    registroId: mesaId,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: { id: mesaId, codigo, titulo: nombre },
  });

  const espacio = await getEspacioDialogoRow(client, mesaId);
  if (!espacio) throw new Error("No se pudo leer el espacio recién creado.");
  return espacio;
}

export async function updateEspacioDialogo(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  ref: string,
  body: unknown,
): Promise<EspacioDialogoResumen> {
  const input = asObject(body);
  const actual = await getEspacioDialogoRow(client, ref);
  if (!actual) {
    throw new ApiError(404, "El espacio de diálogo no existe.", "NOT_FOUND");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const nombre = optionalText(input, "nombre") ?? optionalText(input, "titulo");
  if (nombre === null) invalid();
  if (nombre !== undefined) add("titulo", nombre.slice(0, 255));

  const tipoRef =
    optionalText(input, "tipoEspacio") ?? optionalRef(input, "tipoEspacioId");
  if (tipoRef !== undefined && tipoRef !== null) {
    add("tipo_espacio_id", await resolveTipoEspacio(client, tipoRef));
  }

  const fechaSesion = optionalDate(input, "fechaSesion");
  if (fechaSesion !== undefined) add("fecha_sesion", fechaSesion, "::date");

  const nivelRef = optionalText(input, "nivelGobierno");
  if (nivelRef !== undefined) {
    if (nivelRef === null) {
      add("nivel_gobierno", null);
    } else {
      const nivel = normalizeEnum(nivelRef);
      if (!(NIVELES_GOBIERNO as readonly string[]).includes(nivel)) invalid();
      add("nivel_gobierno", nivel);
    }
  }

  const alcanceRef = optionalText(input, "alcance");
  if (alcanceRef !== undefined) {
    add(
      "alcance_id",
      alcanceRef === null ? null : await resolveAlcance(client, alcanceRef),
    );
  }

  const casoConflictoRef =
    optionalText(input, "casoConflictoCode") ??
    optionalText(input, "casoConflictoId") ??
    optionalText(input, "casoConflicto");
  if (casoConflictoRef !== undefined) {
    const conflicto = casoConflictoRef
      ? await resolveCaso(client, casoConflictoRef)
      : null;
    add("caso_conflicto_id", conflicto?.id ?? null);
  }

  if (
    has(input, "distritoId") ||
    has(input, "distrito") ||
    has(input, "provincia") ||
    has(input, "region")
  ) {
    const lugar = await resolverLugar(client, input);
    add("region_id", lugar.regionId);
    add("provincia_id", lugar.provinciaId);
    add("distrito_id", lugar.distritoId);
    add("ambito_departamento", lugar.regionNombre);
  }

  if (has(input, "priorizado")) {
    const priorizado = optionalBoolean(input, "priorizado");
    if (priorizado === undefined) invalid();
    if (!ROLES_PRIORIZADO.has(ctx.rolCodigo)) {
      throw new ApiError(
        403,
        "Sólo la Dirección OAIPCS puede marcar un espacio como priorizado.",
        "SIN_PERMISO",
      );
    }
    add("priorizado", priorizado);
    add("priorizado_origen", "MANUAL");
    if (actual.casoId) {
      await client.query(
        `update core.casos set priorizado = $1 where id = $2`,
        [priorizado, actual.casoId],
      );
      await client.query(
        `update core.compromisos
            set priorizado = $1
          where caso_id = $2 and priorizado_origen <> 'MANUAL'`,
        [priorizado, actual.casoId],
      );
    }
  }

  if (sets.length === 0) invalid();
  params.push(actual.id);
  await client.query(
    `update core.mesas_dialogo set ${sets.join(", ")} where id = $${params.length}`,
    params,
  );

  await auditChange(client, {
    tabla: "core.mesas_dialogo",
    registroId: actual.id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: actual,
    despues: { ...actual, ...input },
  });

  const espacio = await getEspacioDialogoRow(client, actual.id);
  if (!espacio) throw new Error("No se pudo leer el espacio actualizado.");
  return espacio;
}

export async function listActoresEspacioDialogo(
  client: PoolClient,
  ref: string,
): Promise<ActorParticipanteEspacio[]> {
  const espacio = await getEspacioDialogoRow(client, ref);
  if (!espacio) {
    throw new ApiError(404, "El espacio de diálogo no existe.", "NOT_FOUND");
  }
  const result = await client.query<{
    id: string;
    actor_id: string | null;
    nombre: string | null;
    rol: string;
    institucion: string | null;
    cargo: string | null;
    contacto: string | null;
    tipo: string | null;
    perfil: string | null;
    desde: string | null;
    hasta: string | null;
  }>(
    `select mm.id,
            mm.actor_uid as actor_id,
            coalesce(act.nombre_actual, mm.nombre_texto) as nombre,
            mm.rol,
            coalesce(ca.institucion_sesion, act.abreviatura, org.nombre_actual) as institucion,
            coalesce(ca.cargo_sesion, act.cargo_actual) as cargo,
            coalesce(mm.contacto, act.email_contacto, act.telefono_contacto) as contacto,
            ta.nombre as tipo,
            pa.nombre as perfil,
            to_char(mm.valid_from, 'YYYY-MM-DD') as desde,
            to_char(mm.valid_to, 'YYYY-MM-DD') as hasta
       from core.mesa_miembros mm
       left join core.actores act on act.actor_uid = mm.actor_uid
       left join core.actores org on org.actor_uid = act.organizacion_ancla_uid
       left join core.cat_tipos_actor ta on ta.id = act.tipo_actor_id
       left join core.cat_perfiles_actor pa on pa.id = act.perfil_id
       left join core.casos_actores ca
         on ca.caso_id = $2 and ca.actor_id = mm.actor_uid
      where mm.mesa_id = $1
      order by case mm.rol
                 when 'Presidente' then 1
                 when 'Secretario_tecnico' then 2
                 when 'Titular' then 3
                 when 'Alterno' then 4
                 else 5
               end,
               coalesce(act.nombre_actual, mm.nombre_texto)`,
    [espacio.id, espacio.casoId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    actorId: row.actor_id ?? null,
    nombre: row.nombre ?? "Sin nombre",
    rol: row.rol,
    institucion: row.institucion ?? null,
    cargo: row.cargo ?? null,
    contacto: row.contacto ?? null,
    tipologias: [row.tipo, row.perfil].filter(
      (valor): valor is string => Boolean(valor),
    ),
    desde: row.desde ?? null,
    hasta: row.hasta ?? null,
  }));
}

export async function vincularActoresEspacioDialogo(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  ref: string,
  body: unknown,
): Promise<ActorParticipanteEspacio[]> {
  const input = asObject(body);
  const espacio = await getEspacioDialogoRow(client, ref);
  if (!espacio) {
    throw new ApiError(404, "El espacio de diálogo no existe.", "NOT_FOUND");
  }

  const crudos = Array.isArray(input.actores)
    ? (input.actores as unknown[])
    : [input];
  if (crudos.length === 0) invalid();

  for (const crudo of crudos) {
    const actorInput = asObject(crudo);
    const actorRef =
      optionalText(actorInput, "actorId") ??
      optionalText(actorInput, "actorUid") ??
      optionalText(actorInput, "id");
    if (!actorRef) invalid();

    const actorResult = await client.query<{
      actor_uid: string;
      nombre_actual: string;
    }>(
      `select actor_uid, nombre_actual from core.actores
        where actor_uid::text = $1 limit 1`,
      [actorRef],
    );
    const actor = actorResult.rows[0];
    if (!actor) invalid();

    const rol = normalizarRolEspacio(optionalText(actorInput, "rol") ?? undefined);
    const institucion =
      optionalText(actorInput, "institucion") ??
      optionalText(actorInput, "organizacion");
    const cargo = optionalText(actorInput, "cargo");
    const contacto = optionalText(actorInput, "contacto");

    const existente = await client.query<{ id: string }>(
      `select id from core.mesa_miembros
        where mesa_id = $1 and actor_uid = $2 and rol = $3
        limit 1`,
      [espacio.id, actor.actor_uid, rol],
    );
    let miembroId = existente.rows[0]?.id;
    if (miembroId) {
      await client.query(
        `update core.mesa_miembros
            set nombre_texto = $2, contacto = coalesce($3, contacto), valid_to = null
          where id = $1`,
        [miembroId, actor.nombre_actual, contacto ?? null],
      );
    } else {
      const inserted = await client.query<{ id: string }>(
        `insert into core.mesa_miembros
           (mesa_id, rol, actor_uid, nombre_texto, contacto, valid_from)
         values ($1, $2, $3, $4, $5, current_date)
         returning id`,
        [espacio.id, rol, actor.actor_uid, actor.nombre_actual, contacto ?? null],
      );
      miembroId = inserted.rows[0]?.id;
    }

    if (espacio.casoId) {
      await client.query(
        `insert into core.casos_actores
           (caso_id, actor_id, nivel_influencia, posicion, rol_en_caso,
            region, institucion_sesion, cargo_sesion, vigente_desde)
         values ($1, $2, 50, 'Neutral', $3, $4, $5, $6, current_date)
         on conflict (caso_id, actor_id) do update
           set rol_en_caso = excluded.rol_en_caso,
               institucion_sesion = coalesce(excluded.institucion_sesion, core.casos_actores.institucion_sesion),
               cargo_sesion = coalesce(excluded.cargo_sesion, core.casos_actores.cargo_sesion),
               region = coalesce(excluded.region, core.casos_actores.region),
               anulado_en = null`,
        [
          espacio.casoId,
          actor.actor_uid,
          rol,
          espacio.region ?? null,
          institucion ?? null,
          cargo ?? null,
        ],
      );
    }

    if (espacio.priorizado) {
      await client.query(
        `update core.actores
            set priorizado = true
          where actor_uid = $1 and priorizado_origen <> 'MANUAL'`,
        [actor.actor_uid],
      );
    }

    if (miembroId) {
      await auditChange(client, {
        tabla: "core.mesa_miembros",
        registroId: miembroId,
        accion: existente.rows[0] ? "UPDATE" : "INSERT",
        usuarioId: ctx.usuarioId,
        rolCodigo: ctx.rolCodigo,
        despues: {
          mesaId: espacio.id,
          actorId: actor.actor_uid,
          rol,
          institucion: institucion ?? null,
          cargo: cargo ?? null,
        },
      });
    }
  }

  return listActoresEspacioDialogo(client, espacio.id);
}

export async function getEspacioDialogo(
  client: PoolClient,
  ref: string,
): Promise<{ espacio: EspacioDialogoResumen; actores: ActorParticipanteEspacio[] } | null> {
  const espacio = await getEspacioDialogoRow(client, ref);
  if (!espacio) return null;
  const actores = await listActoresEspacioDialogo(client, espacio.id);
  return { espacio, actores };
}

/* ------------------------------------------------------------------ */
/* Hitos                                                               */
/* ------------------------------------------------------------------ */

const HITO_DETAIL_SELECT = `
  select h.id,
         h.codigo_hito as codigo,
         h.descripcion_hito as descripcion,
         null::text as fecha,
         null::text as fecha_real,
         replace(eh.codigo, '_', ' ') as estado,
         eh.es_terminal as terminal,
         null::text as validacion,
         null::text as descripcion_evidencia,
         null::text as link_evidencia,
         h.responsable_texto as responsable_texto,
         h.responsable_usuario_id as responsable_usuario_id,
         null::text as fecha_vencimiento_texto,
         null::text as fecha_real_texto,
         h.actualizado_en as actualizado_en,
         h.actualizado_por as actualizado_por,
         hu.nombre as actualizado_por_nombre
    from core.hitos_compromiso h
    left join core.cat_estados_hito eh on eh.id = h.estado_id
    left join core.usuarios hu on hu.id = h.actualizado_por
`;

function mapHitoRow(row: Record<string, any>): CommitmentHitoDetail {
  return {
    id: row.id,
    codigo: row.codigo ?? null,
    descripcion: row.descripcion ?? null,
    fecha: row.fecha ?? null,
    fechaReal: row.fecha_real ?? null,
    estado: row.estado ?? null,
    terminal: row.terminal ?? null,
    validacion: row.validacion ?? null,
    descripcionEvidencia: row.descripcion_evidencia ?? null,
    linkEvidencia: row.link_evidencia ?? null,
    responsableTexto: row.responsable_texto ?? null,
    responsableUsuarioId: row.responsable_usuario_id ?? null,
    fechaTexto: row.fecha_vencimiento_texto ?? null,
    fechaRealTexto: row.fecha_real_texto ?? null,
    actualizadoEn: isoOrNull(row.actualizado_en),
    actualizadoPor: row.actualizado_por ?? null,
    actualizadoPorNombre: row.actualizado_por_nombre ?? null,
  };
}

async function resolveCommitmentId(
  client: PoolClient,
  ref: string,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `select id from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return row.id;
}

async function resolveCommitmentTarget(
  client: PoolClient,
  ref: string,
): Promise<{ id: string; codigo: string }> {
  const result = await client.query<{ id: string; codigo: string }>(
    `select id, codigo_compromiso as codigo from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return row;
}

async function fetchHitoFormatted(
  client: PoolClient,
  id: string,
): Promise<CommitmentHitoDetail | null> {
  const result = await client.query(`${HITO_DETAIL_SELECT} where h.id = $1`, [
    id,
  ]);
  const row = result.rows[0];
  return row ? mapHitoRow(row) : null;
}

export async function createHito(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  commitmentRef: string,
  body: unknown,
): Promise<CommitmentHitoDetail> {
  // El código del hito se deriva del compromiso (Anexo 12/14):
  // <codigo_compromiso>_H001.
  const compromiso = await resolveCommitmentTarget(client, commitmentRef);
  const compromisoId = compromiso.id;
  const input = asObject(body);

  const descripcion = requiredText(input, "descripcion");
  const estadoCodigo = optionalText(input, "estado");
  const estadoFinal = estadoCodigo ?? "Pendiente";
  const estadoId = await resolveEstadoHito(client, estadoFinal);
  const responsableTexto = optionalText(input, "responsableTexto");

  const inserted = await retryUnique(client, async () => {
    const codigo = await nextSequentialCode(
      client,
      "core.hitos_compromiso",
      "codigo_hito",
      `${compromiso.codigo}_H`,
      3,
    );
    const result = await client.query(
      `insert into core.hitos_compromiso
         (compromiso_id, codigo_hito, descripcion_hito, estado_id, origen_dato,
          responsable_texto, actualizado_en, actualizado_por)
       values ($1, $2, $3, $4, 'MANUAL', $5, now(), $6::uuid)
       returning *`,
      [
        compromisoId,
        codigo,
        descripcion,
        estadoId,
        responsableTexto ?? null,
        ctx.usuarioId || null,
      ],
    );
    return result.rows[0] as Record<string, any>;
  });

  await auditChange(client, {
    tabla: "core.hitos_compromiso",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  await recalcularEstadoCompromiso(client, compromisoId);

  const hito = await fetchHitoFormatted(client, inserted.id as string);
  if (!hito) throw new Error("No se pudo leer el hito recién creado.");
  return hito;
}

export async function updateHito(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  commitmentRef: string,
  hitoRef: string,
  body: unknown,
): Promise<CommitmentHitoDetail> {
  const compromisoId = await resolveCommitmentId(client, commitmentRef);
  const input = asObject(body);

  const currentResult = await client.query(
    `select * from core.hitos_compromiso
      where compromiso_id = $1
        and (id::text = $2 or codigo_hito = $2)
      limit 1`,
    [compromisoId, hitoRef],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "El hito no existe.", "NOT_FOUND");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast = "") => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast}`);
  };

  const descripcion = optionalText(input, "descripcion");
  if (descripcion === null) invalid();
  if (descripcion !== undefined) add("descripcion_hito", descripcion);

  const estadoCodigo = optionalText(input, "estado");
  if (estadoCodigo === null) invalid();
  if (estadoCodigo !== undefined) {
    add("estado_id", await resolveEstadoHito(client, estadoCodigo));
  }

  const responsableTexto = optionalText(input, "responsableTexto");
  if (responsableTexto !== undefined) {
    add("responsable_texto", responsableTexto);
    // Las dos columnas son mutuamente excluyentes
    // (chk_hitos_compromiso_responsable_excl): declarar el responsable en texto
    // retira la resolución a usuario.
    if (responsableTexto !== null) add("responsable_usuario_id", null);
  }

  if (sets.length === 0) invalid();

  // Marca automática de la última actualización del hito.
  add("actualizado_en", new Date().toISOString(), "::timestamptz");
  add("actualizado_por", ctx.usuarioId || null, "::uuid");

  params.push(current.id);
  const updated = (
    await client.query(
      `update core.hitos_compromiso
          set ${sets.join(", ")}
        where id = $${params.length}
        returning *`,
      params,
    )
  ).rows[0] as Record<string, any> | undefined;
  if (!updated) {
    throw new ApiError(404, "El hito no existe.", "NOT_FOUND");
  }

  await auditChange(client, {
    tabla: "core.hitos_compromiso",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  await recalcularEstadoCompromiso(client, compromisoId);

  const hito = await fetchHitoFormatted(client, current.id as string);
  if (!hito) throw new Error("No se pudo leer el hito actualizado.");
  return hito;
}

export async function deleteHito(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  commitmentRef: string,
  hitoRef: string,
  motivo?: string,
): Promise<void> {
  const compromisoId = await resolveCommitmentId(client, commitmentRef);
  const currentResult = await client.query(
    `select * from core.hitos_compromiso
      where compromiso_id = $1
        and (id::text = $2 or codigo_hito = $2)
      limit 1`,
    [compromisoId, hitoRef],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(404, "El hito no existe.", "NOT_FOUND");
  }

  // La anulación es un CRUD del hito: también actualiza su marca de tiempo
  // para que «Última actualización» del compromiso lo refleje.
  await client.query(
    `update core.hitos_compromiso
        set actualizado_en = now(), actualizado_por = $2::uuid
      where id = $1`,
    [current.id, ctx.usuarioId || null],
  );

  const anulacion = await anularRegistro(
    client,
    "hitos_compromiso",
    String(current.id),
    motivo,
  );

  await auditChange(client, {
    tabla: "core.hitos_compromiso",
    registroId: current.id as string,
    accion: "DELETE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: { anuladoEn: anulacion.anuladoEn, motivo: anulacion.motivo },
  });

  await recalcularEstadoCompromiso(client, compromisoId);
}

/**
 * Sobre de conteos para el Resumen operativo. No devuelve filas: sólo los
 * agregados que la vista necesita.
 *
 * El plazo se mide por hitos porque `core.compromisos` no tiene fecha de
 * vencimiento propia: un compromiso "con plazo" es el que tiene al menos un
 * hito vigente con `fecha_vencimiento`. Se usan subselects en una sola
 * consulta para que todos los bloques se lean con la misma instantánea y
 * bajo la misma RLS de la transacción.
 */
export type CommitmentSummary = {
  compromisos: number;
  hitos: number;
  hitosConFecha: number;
  hitosCumplidos: number;
  hitosCumplidosConFecha: number;
  compromisosConPlazo: number;
  clase: string;
  porClase: { clase: string; total: number }[];
  porEstadoSeguimiento: { estado: string; total: number }[];
  alertasActualizacion: number;
  bloqueoCronico: number;
  cumplidoEnPapel: number;
  riesgoPolitico: number;
  porClima: { clima: string; total: number }[];
  porLegitimidad: { legitimidad: string; total: number }[];
  porRespaldoDirectivo: { respaldo: string; total: number }[];
  escalamientos: number;
  devoluciones: number;
  percepciones: number;
  generatedAt: string;
};

type CommitmentSummaryRow = {
  compromisos: number;
  hitos: number;
  hitos_con_fecha: number;
  hitos_cumplidos: number;
  hitos_cumplidos_con_fecha: number;
  compromisos_con_plazo: number;
  alertas_actualizacion: number;
  bloqueo_cronico: number;
  cumplido_en_papel: number;
  riesgo_politico: number;
  escalamientos: number;
  devoluciones: number;
  percepciones: number;
  por_clase: { clase: string; total: number }[] | null;
  por_estado_seguimiento: { estado: string; total: number }[] | null;
  por_clima: { clima: string; total: number }[] | null;
  por_legitimidad: { legitimidad: string; total: number }[] | null;
  por_respaldo_directivo: { respaldo: string; total: number }[] | null;
};

export async function getCommitmentsSummary(
  client: PoolClient,
  regiones?: readonly string[],
  opciones: { clase?: string } = {},
): Promise<CommitmentSummary> {
  const params: unknown[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const porRegiones = filtroRegionesSql(
    "coalesce(reg.nombre, rp.nombre)",
    regiones,
    bind,
  );
  const filtroRegiones = porRegiones ? `and ${porRegiones}` : "";

  const claseRaw = opciones.clase?.trim().toLowerCase();
  let claseFiltro: string | null = null;
  if (!claseRaw) {
    claseFiltro = "compromiso";
  } else if (claseRaw !== "all") {
    const clase = normalizarClase(claseRaw);
    if (!clase) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }
    claseFiltro = clase;
  }
  const filtroClase = claseFiltro
    ? `and c.clase = ${bind(claseFiltro)}`
    : "";

  const result = await client.query<CommitmentSummaryRow>(
    `
    with filtrados as (
      select c.id,
             c.clase,
             c.estado_seguimiento_id,
             c.clima_social,
             c.fecha_ultima_actualizacion,
             c.cadencia_meses,
             c.cadencia_dias,
             c.respaldo_directivo,
             c.riesgo_recurrencia,
             c.expectativa_confianza,
             c.percepcion_actores,
             c.legitimidad_territorial,
             c.evidencia_recepcion_social,
             c.priorizado,
             es.codigo as estado_seguimiento,
             nr.codigo as nivel_riesgo,
             exists (
               select 1 from core.compromiso_conflictos cf
                where cf.compromiso_id = c.id
                  and cf.estado in ('abierto', 'en_mediacion')
             ) as conflicto_abierto,
             greatest(
               c.fecha_ultima_actualizacion,
               (
                 select max(h.actualizado_en)
                   from core.hitos_compromiso h
                  where h.compromiso_id = c.id
                    and h.anulado_en is null
               )
             ) as fecha_efectiva
        from core.compromisos c
        left join core.casos cs on cs.id = c.caso_id
        left join core.cat_niveles_riesgo nr on nr.id = cs.nivel_riesgo_id
        left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
        left join core.regiones rp on rp.id = cs.region_principal_id
        left join lateral (
          select rg.nombre
            from core.caso_regiones cr
            join core.regiones rg on rg.id = cr.region_id
           where cr.caso_id = cs.id
           order by cr.es_principal desc, rg.nombre
           limit 1
        ) reg on true
       where c.anulado_en is null
         ${filtroRegiones}
         ${filtroClase}
    ),
    marcados as (
      select f.*,
        case
          when f.clase = 'accion_sensible' then
            coalesce(
              case
                when f.fecha_efectiva is null then false
                else greatest(0, floor(extract(epoch from (now() - f.fecha_efectiva)) / 86400))::int >= coalesce(f.cadencia_dias, 21)
              end,
              false
            )
          else
            coalesce(
              f.fecha_efectiva
                + make_interval(months => coalesce(f.cadencia_meses, 1)::int)
                <= now(),
              false
            )
        end as alerta_actualizacion,
        (
          f.clase = 'accion_sensible'
          and f.fecha_efectiva is not null
          and greatest(0, floor(extract(epoch from (now() - f.fecha_efectiva)) / 86400))::int >= 2 * coalesce(f.cadencia_dias, 21)
        ) as bloqueo_cronico,
        (
          f.estado_seguimiento = 'cumplido'
          and (
            f.clima_social in ('cuestionado', 'tension_latente')
            or coalesce(btrim(f.evidencia_recepcion_social), '') = ''
            or f.riesgo_recurrencia = 'alto'
          )
        ) as cumplido_en_papel
      from filtrados f
    ),
    marcados2 as (
      select m.*,
        (
          m.priorizado = true
          or m.alerta_actualizacion = true
          or m.conflicto_abierto = true
          or core.normalizar_ref(coalesce(m.nivel_riesgo, '')) = core.normalizar_ref('Alto')
        ) as riesgo_politico,
        case
          when m.legitimidad_territorial is not null then m.legitimidad_territorial
          when m.clima_social = 'cuestionado'
            or m.expectativa_confianza = 'baja'
            or m.percepcion_actores = 'desfavorable'
            or m.cumplido_en_papel
            then 'baja'
          when m.clima_social = 'tension_latente'
            or m.expectativa_confianza = 'media'
            or m.percepcion_actores = 'neutra'
            then 'media'
          else 'alta'
        end as legitimidad
      from marcados m
    )
    select
      (select count(*)::int from marcados2) as compromisos,
      (select count(*)::int
         from core.hitos_compromiso h
         join marcados2 f on f.id = h.compromiso_id
        where h.anulado_en is null) as hitos,
      0::int as hitos_con_fecha,
      (select count(*)::int
         from core.hitos_compromiso h
         join marcados2 f on f.id = h.compromiso_id
         join core.cat_estados_hito e on e.id = h.estado_id
        where h.anulado_en is null
          and e.codigo = 'Cumplido') as hitos_cumplidos,
      0::int as hitos_cumplidos_con_fecha,
      (select count(*)::int
         from core.compromisos c
         join marcados2 f on f.id = c.id
        where c.fecha_vencimiento is not null) as compromisos_con_plazo,
      (select count(*)::int from marcados2 f where f.alerta_actualizacion) as alertas_actualizacion,
      (select count(*)::int from marcados2 f where f.bloqueo_cronico) as bloqueo_cronico,
      (select count(*)::int from marcados2 f where f.cumplido_en_papel) as cumplido_en_papel,
      (select count(*)::int from marcados2 f where f.riesgo_politico) as riesgo_politico,
      (select count(*)::int
         from core.compromiso_escalamientos e
         join marcados2 f on f.id = e.compromiso_id) as escalamientos,
      (select count(*)::int
         from core.compromiso_devoluciones d
         join marcados2 f on f.id = d.compromiso_id) as devoluciones,
      (select count(*)::int
         from core.compromiso_percepciones p
         join marcados2 f on f.id = p.compromiso_id) as percepciones,
      coalesce((
        select json_agg(json_build_object('clase', x.clase, 'total', x.total) order by x.clase)
          from (
            select f.clase, count(*)::int as total
              from marcados2 f
             group by f.clase
          ) x
      ), '[]'::json) as por_clase,
      coalesce((
        select json_agg(json_build_object('estado', x.estado, 'total', x.total) order by x.orden)
          from (
            select es.codigo as estado, es.orden, count(*)::int as total
              from marcados2 f
              join core.cat_estados_seguimiento es on es.id = f.estado_seguimiento_id
             group by es.codigo, es.orden
          ) x
      ), '[]'::json) as por_estado_seguimiento,
      coalesce((
        select json_agg(json_build_object('clima', x.clima, 'total', x.total) order by x.total desc, x.clima)
          from (
            select coalesce(f.clima_social, 'sin_dato') as clima, count(*)::int as total
              from marcados2 f
             group by 1
          ) x
      ), '[]'::json) as por_clima,
      coalesce((
        select json_agg(json_build_object('legitimidad', x.legitimidad, 'total', x.total) order by x.total desc, x.legitimidad)
          from (
            select f.legitimidad, count(*)::int as total
              from marcados2 f
             group by f.legitimidad
          ) x
      ), '[]'::json) as por_legitimidad,
      coalesce((
        select json_agg(json_build_object('respaldo', x.respaldo, 'total', x.total) order by x.total desc, x.respaldo)
          from (
            select coalesce(f.respaldo_directivo, 'ninguno') as respaldo, count(*)::int as total
              from marcados2 f
             group by 1
          ) x
      ), '[]'::json) as por_respaldo_directivo
  `,
    params,
  );

  const row = result.rows[0];

  return {
    compromisos: row?.compromisos ?? 0,
    hitos: row?.hitos ?? 0,
    hitosConFecha: row?.hitos_con_fecha ?? 0,
    hitosCumplidos: row?.hitos_cumplidos ?? 0,
    hitosCumplidosConFecha: row?.hitos_cumplidos_con_fecha ?? 0,
    compromisosConPlazo: row?.compromisos_con_plazo ?? 0,
    clase: claseRaw ?? "compromiso",
    porClase: row?.por_clase ?? [],
    porEstadoSeguimiento: row?.por_estado_seguimiento ?? [],
    alertasActualizacion: row?.alertas_actualizacion ?? 0,
    bloqueoCronico: row?.bloqueo_cronico ?? 0,
    cumplidoEnPapel: row?.cumplido_en_papel ?? 0,
    riesgoPolitico: row?.riesgo_politico ?? 0,
    porClima: row?.por_clima ?? [],
    porLegitimidad: row?.por_legitimidad ?? [],
    porRespaldoDirectivo: row?.por_respaldo_directivo ?? [],
    escalamientos: row?.escalamientos ?? 0,
    devoluciones: row?.devoluciones ?? 0,
    percepciones: row?.percepciones ?? 0,
    generatedAt: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Estadísticas: conteos, ranking por área y situación de plazo        */
/* ------------------------------------------------------------------ */

/** Conteo por estado del catálogo `core.cat_estados_compromiso`. */
export type CommitmentEstadisticaEstado = {
  estado: string;
  categoria: string;
  total: number;
};

/** Fila del ranking por área responsable (unidad orgánica). */
export type CommitmentEstadisticaArea = {
  area: string;
  nombre: string;
  total: number;
  cumplidos: number;
  noCumplidos: number;
  /** Porcentaje de cumplimiento redondeado a un decimal; 0 si no hay filas. */
  porcentajeCumplimiento: number;
};

/** Conteo de hitos por estado (`core.cat_estados_hito`). */
export type CommitmentEstadisticaEstadoHito = {
  estado: string;
  total: number;
};

/**
 * Sobre de estadísticas de compromisos (Guía §8.3.2 / C1).
 *
 * Los bloques se derivan del catálogo real `core.cat_estados_compromiso`
 * (Por iniciar · En proceso · Cumplido · Redefinido · Desestimado):
 *   · `vigentes`    = estados no terminales (abiertos).
 *   · `cumplidos`   = estado `Cumplido`.
 *   · `noCumplidos` = estados terminales distintos de `Cumplido`
 *                     (`Redefinido`, `Desestimado`). Es la misma regla que
 *                     aplica `estadoCumplimientoDe` en la SPA para pintar la
 *                     columna «Estado de cumplimiento».
 *   · `enProceso`   = estado `En proceso`.
 *   · `pendientes`  = estado `Por iniciar`.
 *
 * El plazo se mide con `hitos_compromiso.fecha_vencimiento`, igual que
 * `getCommitmentsSummary`: `core.compromisos` no guarda un vencimiento propio
 * del que fiarse para este corte.
 */
export type CommitmentsEstadisticas = {
  total: number;
  /** Clase filtrada: compromiso (default), accion_sensible, multisectorial o all. */
  clase: string;
  /** Métrica agregada: Desestimados + Cumplidos + Vigentes. */
  establecidos: number;
  vigentes: number;
  /** Vigentes sin hitos vencidos. */
  vigentesPendientes: number;
  /** Vigentes con al menos un hito vencido. */
  vigentesVencidos: number;
  cumplidos: number;
  desestimados: number;
  noCumplidos: number;
  enProceso: number;
  pendientes: number;
  porEstado: CommitmentEstadisticaEstado[];
  porArea: CommitmentEstadisticaArea[];
  porTipo: { tipo: string; total: number }[];
  porTematica: { tematica: string; total: number }[];
  porPlazo: {
    /** Compromisos con al menos un hito vencido y sin cumplir. */
    vencidos: number;
    /** Con plazo y sin hitos vencidos pendientes. */
    alDia: number;
    /** Sin ningún hito con `fecha_vencimiento` (no se puede medir el plazo). */
    sinPlazo: number;
  };
  porEstadoHito: CommitmentEstadisticaEstadoHito[];
  bloqueoCronico: number;
  cumplidoEnPapel: number;
  riesgoPolitico: number;
  porLegitimidad: { legitimidad: string; total: number }[];
  porRespaldoDirectivo: { respaldo: string; total: number }[];
  escalamientos: number;
  devoluciones: number;
  percepciones: number;
  generatedAt: string;
};

type CommitmentsEstadisticasRow = {
  total: number;
  vigentes: number;
  vigentes_pendientes: number;
  vigentes_vencidos: number;
  cumplidos: number;
  desestimados: number;
  no_cumplidos: number;
  en_proceso: number;
  pendientes: number;
  plazo_vencidos: number;
  plazo_al_dia: number;
  plazo_sin_plazo: number;
  bloqueo_cronico: number;
  cumplido_en_papel: number;
  riesgo_politico: number;
  escalamientos: number;
  devoluciones: number;
  percepciones: number;
  por_estado: CommitmentEstadisticaEstado[] | null;
  por_area:
    | {
        area: string;
        nombre: string;
        total: number;
        cumplidos: number;
        noCumplidos: number;
      }[]
    | null;
  por_tipo: { tipo: string; total: number }[] | null;
  por_tematica: { tematica: string; total: number }[] | null;
  por_estado_hito: CommitmentEstadisticaEstadoHito[] | null;
  por_legitimidad: { legitimidad: string; total: number }[] | null;
  por_respaldo_directivo: { respaldo: string; total: number }[] | null;
};

/**
 * Porcentaje de cumplimiento de un área, redondeado a un decimal.
 * Un total de cero no produce `NaN`: se declara 0.
 */
function porcentajeCumplimiento(cumplidos: number, total: number): number {
  if (!total) return 0;
  return Math.round((cumplidos / total) * 1000) / 10;
}

/**
 * Opciones de `getCommitmentsEstadisticas`. Hoy sólo el filtro «solo mesas».
 */
export type CommitmentsEstadisticasOpciones = {
  /**
   * `true` limita los agregados a los compromisos cuyo caso está enlazado a una
   * mesa de diálogo (`core.mesas_dialogo.caso_id`, migración 81). Mismo
   * contrato que `soloMesas` en el listado; sin el campo no se filtra.
   */
  soloMesas?: boolean;
  /** Filtros combinables del listado; la franja de resumen los respeta. */
  filtros?: CommitmentListQuery;
};

/**
 * Estadísticas agregadas de compromisos para la pestaña «Estadísticas».
 *
 * Se resuelve en **una sola consulta** con una CTE `base` que marca, por
 * compromiso, su estado y si tiene hitos vencidos o con plazo. Así todos los
 * bloques leen la misma instantánea y, sobre todo, la misma RLS: la función
 * recibe el cliente de `withSession` (nunca abre uno propio ni eleva el rol),
 * y `core.compromisos` / `core.hitos_compromiso` siguen protegidos por sus
 * políticas.
 *
 * Los `json_agg(... order by ...)` ya devuelven el ranking y el orden del
 * catálogo listos; el porcentaje se calcula aquí, en JS, para no depender de
 * cómo serialice `numeric` el driver.
 */
export async function getCommitmentsEstadisticas(
  client: PoolClient,
  opciones: CommitmentsEstadisticasOpciones = {},
): Promise<CommitmentsEstadisticas> {
  const filtros = opciones.filtros ?? {};
  const params: unknown[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const where: string[] = [
    filtros.incluirAnulados
      ? "c.anulado_en is not null"
      : "c.anulado_en is null",
  ];
  const FECHA_EFECTIVA_C = `greatest(c.fecha_ultima_actualizacion, coalesce((select max(h.actualizado_en) from core.hitos_compromiso h where h.compromiso_id = c.id and h.anulado_en is null), c.fecha_ultima_actualizacion))`;
  const DIAS_C = `case when ${FECHA_EFECTIVA_C} is null then null else greatest(0, floor(extract(epoch from (now() - ${FECHA_EFECTIVA_C})) / 86400))::int end`;
  const ALERTA_C = `case when c.clase = 'accion_sensible' then coalesce(case when ${FECHA_EFECTIVA_C} is null then false else ${DIAS_C} >= coalesce(c.cadencia_dias, 21) end, false) else coalesce(${FECHA_EFECTIVA_C} + make_interval(months => coalesce(c.cadencia_meses, 1)::int) <= now(), false) end`;
  const CUMPLIDO_PAPEL_C = `(es.codigo = 'cumplido' and (c.clima_social in ('cuestionado', 'tension_latente') or coalesce(btrim(c.evidencia_recepcion_social), '') = '' or c.riesgo_recurrencia = 'alto'))`;
  const LEGITIMIDAD_C = `case when c.legitimidad_territorial is not null then c.legitimidad_territorial when c.clima_social = 'cuestionado' or c.expectativa_confianza = 'baja' or c.percepcion_actores = 'desfavorable' or ${CUMPLIDO_PAPEL_C} then 'baja' when c.clima_social = 'tension_latente' or c.expectativa_confianza = 'media' or c.percepcion_actores = 'neutra' then 'media' else 'alta' end`;

  const claseRaw = filtros.clase?.trim().toLowerCase();
  let claseFiltro: string | null = null;
  if (!claseRaw) {
    claseFiltro = "compromiso";
  } else if (claseRaw !== "all") {
    const clase = normalizarClase(claseRaw);
    if (!clase) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }
    claseFiltro = clase;
  }
  if (claseFiltro) where.push(`c.clase = ${bind(claseFiltro)}`);

  if (opciones.soloMesas) where.push("m.id is not null");
  if (filtros.soloCasos) where.push("m.id is null");
  const porTexto = filtroTexto(
    ["c.codigo_compromiso", "c.accion_compromiso"],
    filtros.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (filtros.caso) where.push(`cs.codigo_caso = ${bind(filtros.caso)}`);
  if (filtros.compromiso) {
    const ref = bind(filtros.compromiso);
    where.push(`(c.id::text = ${ref} or c.codigo_compromiso = ${ref})`);
  }
  if (filtros.compromisos && filtros.compromisos.length > 0) {
    const refs = bind(filtros.compromisos);
    where.push(
      `(c.id::text = any(${refs}::text[]) or c.codigo_compromiso = any(${refs}::text[]))`,
    );
  }
  if (filtros.mesa) where.push(`m.codigo = ${bind(filtros.mesa)}`);
  if (filtros.estado) {
    where.push(
      `core.normalizar_ref(ec.codigo) = core.normalizar_ref(${bind(filtros.estado)})`,
    );
  }
  if (filtros.unidad) where.push(`uo.siglas = ${bind(filtros.unidad)}`);
  if (filtros.tipo) where.push(`c.tipo_compromiso = ${bind(filtros.tipo)}`);
  if (filtros.nivelGobierno) {
    where.push(
      `c.nivel_gobierno = ${bind(normalizeEnum(filtros.nivelGobierno))}`,
    );
  }
  if (filtros.atiendeGenero) {
    const atiende = parseBool(filtros.atiendeGenero);
    if (atiende !== undefined) {
      where.push(`c.atiende_brecha_genero = ${bind(atiende)}`);
    }
  }
  if (filtros.region) {
    where.push(`coalesce(reg.nombre, rp.nombre) = ${bind(filtros.region)}`);
  }
  const porRegiones = filtroRegionesSql(
    "coalesce(reg.nombre, rp.nombre)",
    filtros.regiones,
    bind,
  );
  if (porRegiones) where.push(porRegiones);
  if (filtros.tematica) {
    where.push(`lower(te.nombre) = lower(${bind(filtros.tematica)})`);
  }
  if (filtros.tab) {
    const tab = filtros.tab.trim().toLowerCase();
    if (tab === "vigentes") {
      where.push("coalesce(ec.es_terminal, false) = false");
    } else if (tab === "cumplidos") {
      where.push(
        `core.normalizar_ref(ec.codigo) = core.normalizar_ref(${bind("Cumplido")})`,
      );
    } else if (tab === "desestimados") {
      where.push(
        `core.normalizar_ref(ec.codigo) = core.normalizar_ref(${bind("Desestimado")})`,
      );
    }
  }
  if (filtros.origen) {
    const origen = filtros.origen.trim().toLowerCase();
    if (origen === "espacio") {
      where.push("m.id is not null and m.tipo_espacio_id = 4");
    } else if (origen === "mesa") {
      where.push("m.id is not null and coalesce(m.tipo_espacio_id, 0) <> 4");
    }
  }
  if (filtros.excluirTerminales) {
    where.push("coalesce(ec.es_terminal, false) = false");
  }
  if (filtros.respaldoDirectivo) {
    const respaldo = normalizarRespaldoDirectivo(filtros.respaldoDirectivo);
    if (!respaldo) {
      throw new ApiError(422, "Respaldo directivo inválido.", "INVALID_INPUT");
    }
    where.push(`c.respaldo_directivo = ${bind(respaldo)}`);
  }
  if (filtros.bloqueoCronico !== undefined) {
    const bloqueo = parseBool(filtros.bloqueoCronico);
    if (bloqueo !== undefined) {
      where.push(
        `(c.clase = 'accion_sensible' and ${DIAS_C} is not null and ${DIAS_C} >= 2 * coalesce(c.cadencia_dias, 21)) = ${bind(bloqueo)}`,
      );
    }
  }
  if (filtros.cumplidoEnPapel !== undefined) {
    const cumplido = parseBool(filtros.cumplidoEnPapel);
    if (cumplido !== undefined) {
      where.push(`(${CUMPLIDO_PAPEL_C}) = ${bind(cumplido)}`);
    }
  }
  if (filtros.riesgoPolitico !== undefined) {
    const riesgo = parseBool(filtros.riesgoPolitico);
    if (riesgo !== undefined) {
      where.push(
        `(c.priorizado = true or (${ALERTA_C}) = true or exists (select 1 from core.compromiso_conflictos cf where cf.compromiso_id = c.id and cf.estado in ('abierto', 'en_mediacion')) or core.normalizar_ref(coalesce(nr.codigo, '')) = core.normalizar_ref('Alto')) = ${bind(riesgo)}`,
      );
    }
  }
  if (filtros.legitimidad) {
    const legitimidad = normalizarLegitimidad(filtros.legitimidad);
    if (!legitimidad) {
      throw new ApiError(422, "Legitimidad inválida.", "INVALID_INPUT");
    }
    where.push(`(${LEGITIMIDAD_C}) = ${bind(legitimidad)}`);
  }
  if (filtros.riesgoRecurrencia) {
    const riesgo = normalizarRiesgoRecurrencia(filtros.riesgoRecurrencia);
    if (!riesgo) {
      throw new ApiError(422, "Riesgo de recurrencia inválido.", "INVALID_INPUT");
    }
    where.push(`c.riesgo_recurrencia = ${bind(riesgo)}`);
  }
  if (filtros.expectativaConfianza) {
    const expectativa = normalizarExpectativaConfianza(
      filtros.expectativaConfianza,
    );
    if (!expectativa) {
      throw new ApiError(422, "Expectativa inválida.", "INVALID_INPUT");
    }
    where.push(`c.expectativa_confianza = ${bind(expectativa)}`);
  }
  if (filtros.percepcionActores) {
    const percepcion = normalizarPercepcionActores(filtros.percepcionActores);
    if (!percepcion) {
      throw new ApiError(422, "Percepción inválida.", "INVALID_INPUT");
    }
    where.push(`c.percepcion_actores = ${bind(percepcion)}`);
  }
  const desde = filtros.vencimientoDesde?.trim();
  const hasta = filtros.vencimientoHasta?.trim();
  if (desde && isIsoDate(desde)) {
    where.push(`c.fecha_vencimiento >= ${bind(desde)}::date`);
  }
  if (hasta && isIsoDate(hasta)) {
    where.push(`c.fecha_vencimiento <= ${bind(hasta)}::date`);
  }

  const result = await client.query<CommitmentsEstadisticasRow>(
    `
    with base as (
      select
        c.id,
        c.unidad_responsable_id,
        ec.id as estado_id,
        ec.codigo as estado_codigo,
        ec.categoria as estado_categoria,
        ec.es_terminal as terminal,
        c.tipo_compromiso as tipo,
        te.nombre as tematica,
        c.clase,
        c.clima_social,
        c.respaldo_directivo,
        c.riesgo_recurrencia,
        c.expectativa_confianza,
        c.percepcion_actores,
        c.legitimidad_territorial,
        c.evidencia_recepcion_social,
        c.priorizado,
        c.fecha_ultima_actualizacion,
        c.cadencia_meses,
        c.cadencia_dias,
        es.codigo as estado_seguimiento,
        nr.codigo as nivel_riesgo,
        exists (
          select 1 from core.compromiso_conflictos cf
           where cf.compromiso_id = c.id
             and cf.estado in ('abierto', 'en_mediacion')
        ) as conflicto_abierto,
        exists (
          select 1
            from core.hitos_compromiso h
            join core.cat_estados_hito eh on eh.id = h.estado_id
           where h.compromiso_id = c.id
             and h.anulado_en is null
             and core.normalizar_ref(eh.codigo) = core.normalizar_ref('Vencido')
        ) as vencido,
        (c.fecha_vencimiento is not null) as con_plazo,
        greatest(
          c.fecha_ultima_actualizacion,
          coalesce(
            (select max(h.actualizado_en) from core.hitos_compromiso h
              where h.compromiso_id = c.id and h.anulado_en is null),
            c.fecha_ultima_actualizacion
          )
        ) as fecha_efectiva
      from core.compromisos c
      join core.cat_estados_compromiso ec on ec.id = c.estado_id
      left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
      left join core.casos cs on cs.id = c.caso_id
      left join core.cat_niveles_riesgo nr on nr.id = cs.nivel_riesgo_id
      left join core.regiones rp on rp.id = cs.region_principal_id
      left join lateral (
        select rg.nombre
          from core.caso_regiones cr
          join core.regiones rg on rg.id = cr.region_id
         where cr.caso_id = cs.id
         order by cr.es_principal desc, rg.nombre
         limit 1
      ) reg on true
      left join core.mesas_dialogo m on m.caso_id = c.caso_id
      left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
      left join core.cat_tematicas te on te.id = c.tematica_id
     where ${where.join(" and ")}
    ),
    marcados as (
      select b.*,
        case
          when b.clase = 'accion_sensible' then
            coalesce(
              case
                when b.fecha_efectiva is null then false
                else greatest(0, floor(extract(epoch from (now() - b.fecha_efectiva)) / 86400))::int >= coalesce(b.cadencia_dias, 21)
              end,
              false
            )
          else
            coalesce(
              b.fecha_efectiva
                + make_interval(months => coalesce(b.cadencia_meses, 1)::int)
                <= now(),
              false
            )
        end as alerta_actualizacion,
        (
          b.clase = 'accion_sensible'
          and b.fecha_efectiva is not null
          and greatest(0, floor(extract(epoch from (now() - b.fecha_efectiva)) / 86400))::int >= 2 * coalesce(b.cadencia_dias, 21)
        ) as bloqueo_cronico,
        (
          b.estado_seguimiento = 'cumplido'
          and (
            b.clima_social in ('cuestionado', 'tension_latente')
            or coalesce(btrim(b.evidencia_recepcion_social), '') = ''
            or b.riesgo_recurrencia = 'alto'
          )
        ) as cumplido_en_papel
      from base b
    ),
    marcados2 as (
      select m.*,
        (
          m.priorizado = true
          or m.alerta_actualizacion = true
          or m.conflicto_abierto = true
          or core.normalizar_ref(coalesce(m.nivel_riesgo, '')) = core.normalizar_ref('Alto')
        ) as riesgo_politico,
        case
          when m.legitimidad_territorial is not null then m.legitimidad_territorial
          when m.clima_social = 'cuestionado'
            or m.expectativa_confianza = 'baja'
            or m.percepcion_actores = 'desfavorable'
            or m.cumplido_en_papel
            then 'baja'
          when m.clima_social = 'tension_latente'
            or m.expectativa_confianza = 'media'
            or m.percepcion_actores = 'neutra'
            then 'media'
          else 'alta'
        end as legitimidad
      from marcados m
    )
    select
      (select count(*)::int from marcados2) as total,
      (select count(*)::int from marcados2 b where not b.terminal) as vigentes,
      (select count(*)::int from marcados2 b
        where not b.terminal and not b.vencido) as vigentes_pendientes,
      (select count(*)::int from marcados2 b
        where not b.terminal and b.vencido) as vigentes_vencidos,
      (select count(*)::int from marcados2 b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Cumplido')) as cumplidos,
      (select count(*)::int from marcados2 b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Desestimado')) as desestimados,
      (select count(*)::int from marcados2 b
        where b.terminal and core.normalizar_ref(b.estado_codigo) <> core.normalizar_ref('Cumplido')) as no_cumplidos,
      (select count(*)::int from marcados2 b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Vigente_Vencido')) as en_proceso,
      (select count(*)::int from marcados2 b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Vigente_Pendiente')) as pendientes,
      (select count(*)::int from marcados2 b where b.vencido) as plazo_vencidos,
      (select count(*)::int from marcados2 b
        where b.con_plazo and not b.vencido) as plazo_al_dia,
      (select count(*)::int from marcados2 b where not b.con_plazo) as plazo_sin_plazo,
      (select count(*)::int from marcados2 b where b.bloqueo_cronico) as bloqueo_cronico,
      (select count(*)::int from marcados2 b where b.cumplido_en_papel) as cumplido_en_papel,
      (select count(*)::int from marcados2 b where b.riesgo_politico) as riesgo_politico,
      (select count(*)::int
         from core.compromiso_escalamientos e
         join marcados2 b on b.id = e.compromiso_id) as escalamientos,
      (select count(*)::int
         from core.compromiso_devoluciones d
         join marcados2 b on b.id = d.compromiso_id) as devoluciones,
      (select count(*)::int
         from core.compromiso_percepciones p
         join marcados2 b on b.id = p.compromiso_id) as percepciones,
      coalesce((
        select json_agg(json_build_object(
                 'estado', e.estado_codigo,
                 'categoria', e.estado_categoria,
                 'total', e.total
               ) order by e.estado_id)
          from (
            select
              b.estado_id,
              b.estado_codigo,
              b.estado_categoria,
              count(*)::int as total
              from marcados2 b
             group by b.estado_id, b.estado_codigo, b.estado_categoria
          ) e
      ), '[]'::json) as por_estado,
      coalesce((
        select json_agg(json_build_object(
                 'area', a.area,
                 'nombre', a.nombre,
                 'total', a.total,
                 'cumplidos', a.cumplidos,
                 'noCumplidos', a.no_cumplidos
               ) order by a.total desc, a.area)
          from (
            select
              uo.siglas as area,
              uo.nombre_completo as nombre,
              count(*)::int as total,
              (count(*) filter (
                 where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Cumplido')
               ))::int as cumplidos,
              (count(*) filter (
                 where b.terminal and core.normalizar_ref(b.estado_codigo) <> core.normalizar_ref('Cumplido')
               ))::int as no_cumplidos
              from marcados2 b
              join core.cat_unidades_organicas uo
                on uo.id = b.unidad_responsable_id
             group by uo.id, uo.siglas, uo.nombre_completo
          ) a
      ), '[]'::json) as por_area,
      coalesce((
        select json_agg(json_build_object('tipo', t.tipo, 'total', t.total)
                        order by t.total desc, t.tipo)
          from (
            select coalesce(b.tipo, '—') as tipo, count(*)::int as total
              from marcados2 b
             group by 1
          ) t
      ), '[]'::json) as por_tipo,
      coalesce((
        select json_agg(json_build_object('tematica', t.tematica, 'total', t.total)
                        order by t.total desc, t.tematica)
          from (
            select coalesce(b.tematica, '—') as tematica, count(*)::int as total
              from marcados2 b
             group by 1
          ) t
      ), '[]'::json) as por_tematica,
      coalesce((
        select json_agg(json_build_object(
                 'estado', eh.codigo,
                 'total', h.total
               ) order by eh.id)
          from (
            select hh.estado_id, count(*)::int as total
              from marcados2 b
              join core.hitos_compromiso hh on hh.compromiso_id = b.id
             where hh.anulado_en is null
             group by hh.estado_id
          ) h
          join core.cat_estados_hito eh on eh.id = h.estado_id
      ), '[]'::json) as por_estado_hito,
      coalesce((
        select json_agg(json_build_object('legitimidad', x.legitimidad, 'total', x.total)
                        order by x.total desc, x.legitimidad)
          from (
            select b.legitimidad, count(*)::int as total
              from marcados2 b
             group by b.legitimidad
          ) x
      ), '[]'::json) as por_legitimidad,
      coalesce((
        select json_agg(json_build_object('respaldo', x.respaldo, 'total', x.total)
                        order by x.total desc, x.respaldo)
          from (
            select coalesce(b.respaldo_directivo, 'ninguno') as respaldo, count(*)::int as total
              from marcados2 b
             group by 1
          ) x
      ), '[]'::json) as por_respaldo_directivo
  `,
    params,
  );

  const row = result.rows[0];

  const porArea: CommitmentEstadisticaArea[] = (row?.por_area ?? []).map(
    (fila) => ({
      area: fila.area,
      nombre: fila.nombre,
      total: fila.total,
      cumplidos: fila.cumplidos,
      noCumplidos: fila.noCumplidos,
      porcentajeCumplimiento: porcentajeCumplimiento(
        fila.cumplidos,
        fila.total,
      ),
    }),
  );

  const total = row?.total ?? 0;
  return {
    total,
    establecidos: total,
    vigentes: row?.vigentes ?? 0,
    vigentesPendientes: row?.vigentes_pendientes ?? 0,
    vigentesVencidos: row?.vigentes_vencidos ?? 0,
    cumplidos: row?.cumplidos ?? 0,
    desestimados: row?.desestimados ?? 0,
    noCumplidos: row?.no_cumplidos ?? 0,
    enProceso: row?.en_proceso ?? 0,
    pendientes: row?.pendientes ?? 0,
    porEstado: row?.por_estado ?? [],
    porArea,
    porTipo: row?.por_tipo ?? [],
    porTematica: row?.por_tematica ?? [],
    porPlazo: {
      vencidos: row?.plazo_vencidos ?? 0,
      alDia: row?.plazo_al_dia ?? 0,
      sinPlazo: row?.plazo_sin_plazo ?? 0,
    },
    porEstadoHito: row?.por_estado_hito ?? [],
    bloqueoCronico: row?.bloqueo_cronico ?? 0,
    cumplidoEnPapel: row?.cumplido_en_papel ?? 0,
    riesgoPolitico: row?.riesgo_politico ?? 0,
    porLegitimidad: row?.por_legitimidad ?? [],
    porRespaldoDirectivo: row?.por_respaldo_directivo ?? [],
    escalamientos: row?.escalamientos ?? 0,
    devoluciones: row?.devoluciones ?? 0,
    percepciones: row?.percepciones ?? 0,
    clase: claseRaw ?? "compromiso",
    generatedAt: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Historial: eventos, hitos y adjuntos de un compromiso               */
/* ------------------------------------------------------------------ */

/** Evento declarado en `core.compromiso_evento` (migración 49). */
export type CommitmentEvento = {
  id: string;
  /** Slug libre y corto: `nota`, `cambio_estado`, `hito_creado`… */
  tipo: string;
  /** Cuerpo libre del evento; la forma la decide quien lo escribe. */
  detalle: unknown;
  /** Nombre legible de quien registró el evento; `null` si no se resuelve. */
  autor: string | null;
  usuarioId: string | null;
  createdAt: string | null;
};

/** Hito dentro de la línea de tiempo, con su conteo de adjuntos vigentes. */
export type CommitmentHistorialHito = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  fecha: string | null;
  fechaReal: string | null;
  estado: string | null;
  terminal: boolean | null;
  responsableTexto: string | null;
  adjuntos: number;
};

/** Adjunto vigente de un compromiso o de uno de sus hitos. */
export type CommitmentHistorialAdjunto = {
  id: string;
  entidadTipo: "compromiso" | "hito";
  entidadId: string;
  nombre: string;
  mime: string | null;
  tamanoBytes: number | null;
  descripcion: string | null;
  subidoPor: string | null;
  createdAt: string | null;
  /** Código del hito cuando el adjunto cuelga de uno; `null` si es del compromiso. */
  hitoCodigo: string | null;
};

/**
 * Ítem de la línea de tiempo unificada. `evento`, `hito` y `adjunto` son
 * opcionales a propósito: la plantilla discrimina por `tipo` sin uniones
 * anidadas que TypeScript no pueda estrechar.
 */
export type CommitmentHistorialItem = {
  tipo: "evento" | "hito" | "adjunto";
  id: string;
  /** ISO 8601 para ordenar; `null` si el hito no declara fecha. */
  fecha: string | null;
  evento?: CommitmentEvento;
  hito?: CommitmentHistorialHito;
  adjunto?: CommitmentHistorialAdjunto;
};

export type CommitmentHistorial = {
  compromisoId: string;
  codigo: string | null;
  eventos: CommitmentEvento[];
  hitos: CommitmentHistorialHito[];
  adjuntos: CommitmentHistorialAdjunto[];
  /** Eventos, hitos y adjuntos en una sola secuencia ascendente. */
  linea: CommitmentHistorialItem[];
  generatedAt: string;
};

const ORDEN_TIPO_HISTORIAL: Record<CommitmentHistorialItem["tipo"], number> = {
  evento: 0,
  hito: 1,
  adjunto: 2,
};

/**
 * Historial completo de un compromiso en cuatro lecturas constantes (sin
 * N+1): el compromiso, sus eventos con autor, sus hitos con el conteo de
 * adjuntos y los adjuntos del compromiso y de sus hitos.
 *
 * La tabla `core.compromiso_evento` puede estar vacía: se devuelve `[]` y la
 * línea sigue mostrando hitos y adjuntos. El orden es cronológico ascendente;
 * dentro del mismo instante, evento → hito → adjunto y luego por id.
 */
export async function getCommitmentHistorial(
  client: PoolClient,
  ref: string,
): Promise<CommitmentHistorial | null> {
  const target = await client.query<{ id: string; codigo: string | null }>(
    `select id, codigo_compromiso as codigo
       from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const compromiso = target.rows[0];
  if (!compromiso) return null;

  const [eventosResult, hitosResult, adjuntosResult] = await Promise.all([
    // Eventos con el nombre del autor resuelto en el mismo viaje.
    client.query<{
      id: string;
      tipo: string;
      detalle: unknown;
      usuario_id: string | null;
      created_at: Date | string | null;
      autor: string | null;
    }>(
      `select e.id,
              e.tipo,
              e.detalle,
              e.usuario_id,
              e.created_at,
              u.nombre as autor
         from core.compromiso_evento e
         left join core.usuarios u on u.id = e.usuario_id
        where e.compromiso_id = $1::uuid
        order by e.created_at asc, e.id`,
      [compromiso.id],
    ),

    // Hitos vigentes con el estado del Anexo 14 y cuántos adjuntos tienen.
    client.query<{
      id: string;
      codigo: string | null;
      descripcion: string | null;
      fecha: string | null;
      fecha_real: string | null;
      estado: string | null;
      terminal: boolean | null;
      responsable_texto: string | null;
      adjuntos: number;
    }>(
      `select h.id,
              h.codigo_hito as codigo,
              h.descripcion_hito as descripcion,
              null::text as fecha,
              null::text as fecha_real,
              replace(eh.codigo, '_', ' ') as estado,
              eh.es_terminal as terminal,
              h.responsable_texto as responsable_texto,
              coalesce((
                select count(*)::int
                  from core.adjunto a
                 where a.entidad_tipo = 'hito'
                   and a.entidad_id = h.id
                   and a.anulado_en is null
              ), 0) as adjuntos
         from core.hitos_compromiso h
         left join core.cat_estados_hito eh on eh.id = h.estado_id
        where h.compromiso_id = $1::uuid
          and h.anulado_en is null
        order by h.codigo_hito`,
      [compromiso.id],
    ),

    // Adjuntos del compromiso y de sus hitos vigentes.
    client.query<{
      id: string;
      entidad_tipo: "compromiso" | "hito";
      entidad_id: string;
      nombre: string;
      mime: string | null;
      tamano_bytes: string | number | null;
      descripcion: string | null;
      subido_por: string | null;
      created_at: Date | string | null;
      hito_codigo: string | null;
    }>(
      `select a.id,
              a.entidad_tipo,
              a.entidad_id,
              a.nombre,
              a.mime,
              a.tamano_bytes,
              a.descripcion,
              a.subido_por,
              a.created_at,
              h.codigo_hito as hito_codigo
         from core.adjunto a
         left join core.hitos_compromiso h
                on h.id = a.entidad_id
               and a.entidad_tipo = 'hito'
               and h.compromiso_id = $1::uuid
               and h.anulado_en is null
        where a.anulado_en is null
          and (
            (a.entidad_tipo = 'compromiso' and a.entidad_id = $1::uuid)
            or (a.entidad_tipo = 'hito' and h.compromiso_id = $1::uuid)
          )
        order by a.created_at asc, a.id`,
      [compromiso.id],
    ),
  ]);

  const eventos: CommitmentEvento[] = eventosResult.rows.map((row) => ({
    id: row.id,
    tipo: row.tipo,
    detalle: row.detalle ?? null,
    autor: row.autor ?? null,
    usuarioId: row.usuario_id ?? null,
    createdAt: isoOrNull(row.created_at),
  }));

  const hitos: CommitmentHistorialHito[] = hitosResult.rows.map((row) => ({
    id: row.id,
    codigo: row.codigo ?? null,
    descripcion: row.descripcion ?? null,
    fecha: row.fecha ?? null,
    fechaReal: row.fecha_real ?? null,
    estado: row.estado ?? null,
    terminal: row.terminal ?? null,
    responsableTexto: row.responsable_texto ?? null,
    adjuntos: Number(row.adjuntos ?? 0),
  }));

  const adjuntos: CommitmentHistorialAdjunto[] = adjuntosResult.rows.map(
    (row) => ({
      id: row.id,
      entidadTipo: row.entidad_tipo,
      entidadId: row.entidad_id,
      nombre: row.nombre,
      mime: row.mime ?? null,
      tamanoBytes: row.tamano_bytes === null ? null : Number(row.tamano_bytes),
      descripcion: row.descripcion ?? null,
      subidoPor: row.subido_por ?? null,
      createdAt: isoOrNull(row.created_at),
      hitoCodigo: row.hito_codigo ?? null,
    }),
  );

  const linea: CommitmentHistorialItem[] = [
    ...eventos.map<CommitmentHistorialItem>((evento) => ({
      tipo: "evento",
      id: evento.id,
      fecha: evento.createdAt,
      evento,
    })),
    ...hitos.map<CommitmentHistorialItem>((hito) => {
      const fecha = hito.fechaReal ?? hito.fecha;
      return {
        tipo: "hito",
        id: hito.id,
        // La fecha del hito es un día sin hora: se fija a medianoche UTC.
        fecha: fecha ? `${fecha}T00:00:00.000Z` : null,
        hito,
      };
    }),
    ...adjuntos.map<CommitmentHistorialItem>((adjunto) => ({
      tipo: "adjunto",
      id: adjunto.id,
      fecha: adjunto.createdAt,
      adjunto,
    })),
  ];

  linea.sort((izquierda, derecha) => {
    if (izquierda.fecha === null && derecha.fecha === null) {
      return ordenarEmpate(izquierda, derecha);
    }
    if (izquierda.fecha === null) return 1;
    if (derecha.fecha === null) return -1;
    const porFecha = izquierda.fecha.localeCompare(derecha.fecha);
    return porFecha !== 0 ? porFecha : ordenarEmpate(izquierda, derecha);
  });

  return {
    compromisoId: compromiso.id,
    codigo: compromiso.codigo ?? null,
    eventos,
    hitos,
    adjuntos,
    linea,
    generatedAt: new Date().toISOString(),
  };
}

/** Desempate estable dentro del mismo instante: tipo y luego id. */
function ordenarEmpate(
  izquierda: CommitmentHistorialItem,
  derecha: CommitmentHistorialItem,
): number {
  const porTipo =
    ORDEN_TIPO_HISTORIAL[izquierda.tipo] - ORDEN_TIPO_HISTORIAL[derecha.tipo];
  return porTipo !== 0 ? porTipo : izquierda.id.localeCompare(derecha.id);
}

/** Slugs aceptados en `core.compromiso_evento.tipo` (varchar(30)). */
const TIPO_EVENTO = /^[a-z0-9][a-z0-9_-]{0,29}$/;

/**
 * Registra un evento manual en `core.compromiso_evento`.
 *
 * La tabla no tiene RLS propia, así que la autorización se replica en un CTE:
 * sólo se inserta si el compromiso existe bajo la RLS vigente, el rol puede
 * editar y su nivel de clasificación alcanza el del compromiso. Si no se
 * inserta, se distingue 404 (no existe) de 403 (sin permiso) sin exponer datos.
 */
export async function createCommitmentEvento(
  client: PoolClient,
  ctx: CommitmentWriteContext,
  ref: string,
  body: unknown,
): Promise<CommitmentEvento> {
  const input = asObject(body);
  const tipo = requiredText(input, "tipo").toLowerCase();
  if (!TIPO_EVENTO.test(tipo)) invalid();
  const detalle = has(input, "detalle")
    ? optionalJson(input, "detalle")
    : undefined;
  // El detalle es un objeto libre; un arreglo o un escalar no es un evento.
  if (Array.isArray(detalle)) invalid();

  const inserted = await client.query<{
    id: string;
    tipo: string;
    detalle: unknown;
    usuario_id: string | null;
    created_at: Date | string | null;
    autor: string | null;
  }>(
    `with autorizado as (
       select id
         from core.compromisos
        where (id::text = $1 or codigo_compromiso = $1)
          and core.puede_editar()
          and core.clasificacion_max() >= 2
          and nivel_clasificacion <= core.clasificacion_max()
     ), creado as (
       insert into core.compromiso_evento (compromiso_id, tipo, detalle, usuario_id)
       select id, $2, $3::jsonb, $4::uuid from autorizado
       returning id, tipo, detalle, usuario_id, created_at
     )
     select c.id,
            c.tipo,
            c.detalle,
            c.usuario_id,
            c.created_at,
            u.nombre as autor
       from creado c
       left join core.usuarios u on u.id = c.usuario_id`,
    [ref, tipo, jsonParam(detalle), ctx.usuarioId],
  );

  const row = inserted.rows[0];
  if (!row) {
    const existe = await client.query<{ id: string }>(
      `select id from core.compromisos
        where id::text = $1 or codigo_compromiso = $1
        limit 1`,
      [ref],
    );
    if (existe.rowCount === 0) {
      throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
    }
    throw new ApiError(
      403,
      "Sin permiso para registrar eventos en este compromiso.",
      "SIN_PERMISO",
    );
  }

  return {
    id: row.id,
    tipo: row.tipo,
    detalle: row.detalle ?? null,
    autor: row.autor ?? null,
    usuarioId: row.usuario_id ?? null,
    createdAt: isoOrNull(row.created_at),
  };
}
