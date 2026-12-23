import type { PoolClient } from "pg";
import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";
import { normalizarMotivo } from "./anulacion";
import { excluirCasosMesa, soloCasosMesa } from "./casos-filtro";

const CASE_SELECT = `
  c.id,
  c.codigo_caso as code,
  c.nombre_caso as title,
  c.resumen_ejecutivo as summary,
  c.descripcion_riesgo,
  -- Marca de la Dirección OAIPCS (migración 76): alimenta «Casos priorizados»
  -- del panorama territorial.
  c.priorizado,
  -- Demandas activas del caso: alimenta la columna «Demandas» del cajón del mapa.
  (select count(*)::int
     from core.demandas d
    where d.caso_id = c.id
      and d.anulado_en is null) as demandas,
  c.pct_avance::float8 as progress,
  to_char(c.fecha_ultima_actualizacion at time zone 'America/Lima', 'YYYY-MM-DD') as updated,
  c.fecha_ultima_actualizacion as updated_at,
  to_char(c.fecha_inicio, 'YYYY-MM-DD') as fecha_inicio,
  to_char(c.fecha_cierre, 'YYYY-MM-DD') as fecha_cierre,
  coalesce(reg.nombre, rp.nombre) as region,
  replace(ec.codigo, '_', ' ') as estado,
  nr.codigo as risk,
  pa.codigo as prioridad,
  ag.codigo as alcance,
  nc.nombre as nivel_conflicto,
  ci.nombre as stage,
  te.nombre as tematica,
  null::text as naturaleza,
  su.nombre as subsector,
  uo.siglas as unidad_responsable,
  c.origen_dato as origen,
  c.nivel_clasificacion as clasificacion,
  -- Nombre para mostrar y ubigeo como llave: hay 15 «Santa Rosa» y sólo el
  -- ubigeo empareja con «territorio.distrito» sin ambigüedad.
  dp.nombre as distrito,
  dp.ubigeo::text as distrito_ubigeo,
  c.anulado_en as anulado_en,
  c.motivo_anulacion as motivo_anulacion,
  c.anulado_por as anulado_por,
  ua.nombre as anulado_por_nombre,
  c.anulacion_id as anulacion_id,
  -- El sectorista del caso es quien ocupa «punto_focal_usuario_id»; no existe
  -- una columna «sectorista_usuario_id».
  c.punto_focal_usuario_id as sectorista_usuario_id,
  sector.nombre as sectorista
`;

const CASE_FROM = `
  from core.casos c
  left join core.cat_estados_caso ec on ec.id = c.estado_id
  left join core.cat_niveles_riesgo nr on nr.id = c.nivel_riesgo_id
  left join core.cat_prioridades_atencion pa on pa.id = c.prioridad_id
  left join core.cat_alcances_geograficos ag on ag.id = core.alcance_caso(c.id)
  left join core.cat_niveles_conflicto nc on nc.id = c.nivel_conflicto_id
  left join core.cat_ciclos_intervencion ci on ci.id = c.ciclo_intervencion_id
  left join core.cat_tematicas te on te.id = c.tematica_id
  left join core.cat_subsectores su on su.id = c.subsector_id
  left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
  left join core.regiones rp on rp.id = c.region_principal_id
  left join core.usuarios ua on ua.id = c.anulado_por
  left join core.usuarios sector on sector.id = c.punto_focal_usuario_id
  -- El distrito principal viaja con el caso para que la coropleta distrital
  -- una por ubigeo y no por nombre. «dp.id» es PK: el join no duplica filas.
  left join core.distritos dp on dp.id = c.distrito_principal_id
  left join lateral (
    select rg.id, rg.nombre
      from core.caso_regiones cr
      join core.regiones rg on rg.id = cr.region_id
     where cr.caso_id = c.id
     order by cr.es_principal desc, rg.nombre
     limit 1
  ) reg on true
`;

export type CaseListQuery = {
  q?: string;
  estado?: string;
  riesgo?: string;
  prioridad?: string;
  /** Nivel de conflictividad (`core.cat_niveles_conflicto.codigo`). */
  nivel?: string;
  alcance?: string;
  tematica?: string;
  /**
   * Naturaleza declarada del caso (`core.cat_naturalezas_caso.codigo`) o el
   * literal «Sin declarar», que aísla los casos con `naturaleza_id` nulo.
   */
  naturaleza?: string;
  unidad?: string;
  region?: string;
  /**
   * Ámbito territorial por defecto (regiones asignadas al sectorista). El caso
   * entra si su región principal está entre estas; la ruta sólo lo rellena
   * cuando el usuario no pidió un filtro territorial explícito.
   */
  regiones?: string[];
  /** Texto a buscar (`ilike`) en el nombre del usuario sectorista del caso. */
  sectorista?: string;
  /** UUID del usuario sectorista (`core.casos.punto_focal_usuario_id`). */
  sectoristaId?: string;
  /**
   * `true` deja sólo los casos sin región principal: es el complemento de
   * `region` y alimenta la fila «Sin región» del panorama territorial.
   */
  sinRegion?: boolean;
  /** `true` lista la papelera: sólo casos con `anulado_en` no nulo. */
  anulados?: boolean;
  /**
   * `true` se queda con los estados abiertos del catálogo (`es_activo`), no con
   * una etiqueta concreta: tras la migración 33 sólo `Abierto` lo es, pero la
   * regla no depende de su grafía.
   */
  abiertos?: boolean;
  /**
   * `true` añade al resultado el bloque `conteos` de la barra de estados. Se
   * calcula con los mismos filtros de la consulta pero ignorando `estado` y
   * `abiertos`, para que los chips muestren cuántos casos hay al cambiar de chip.
   */
  conteos?: boolean;
  /**
   * Espacio lógico del listado. `"mesas"` se queda sólo con los casos espejo
   * de mesas de diálogo (`MD-AAAA-NNNN`); por defecto (o `"casos"`) se excluyen
   * como siempre. Es el switch «Casos / Mesas de diálogo» de la barra.
   */
  espacio?: "casos" | "mesas";
  page?: number;
  pageSize?: number;
  sort?: string;
};

/**
 * Geografía principal del caso. `distrito` es el nombre para mostrar;
 * `distritoUbigeo` es la llave INEI de 6 dígitos. Ambos `null` cuando el caso
 * no declara distrito principal.
 */
export type CaseGeografia = {
  distrito: string | null;
  distritoUbigeo: string | null;
};

export type CaseListItem = {
  id: string;
  code: string;
  title: string;
  summary: string | null;
  /** Descripción concreta del riesgo (`core.casos.descripcion_riesgo`). */
  descripcionRiesgo: string | null;
  /** Cantidad de demandas activas del caso (`core.demandas.anulado_en is null`). */
  demandas: number;
  progress: number | null;
  updated: string | null;
  updatedAt: string | Date | null;
  region: string | null;
  /**
   * Distrito principal: nombre para mostrar y ubigeo como llave. Hay 15 «Santa
   * Rosa», así que sólo el ubigeo une con la capa GIS sin emparejar por nombre.
   */
  geografia: CaseGeografia;
  estado: string | null;
  risk: string | null;
  riskSource: "casos.nivel_riesgo_id";
  riskDerived: false;
  prioridad: string | null;
  alcance: string | null;
  /** Marca de la Dirección OAIPCS (`core.casos.priorizado`), no derivada del riesgo. */
  priorizado: boolean;
  nivelConflicto: string | null;
  stage: string | null;
  tematica: string | null;
  /**
   * Naturaleza declarada (Territorial / Nacional o sectorial) o `null` si aún
   * no se declaró. No se deriva del alcance geográfico.
   */
  naturaleza: string | null;
  subsector: string | null;
  unidadResponsable: string | null;
  /**
   * Usuario sectorista del caso: `core.casos.punto_focal_usuario_id`. No existe
   * una columna `sectorista_usuario_id`; el nombre se resuelve con `core.usuarios`.
   */
  sectoristaUsuarioId: string | null;
  /** Nombre para mostrar del sectorista (`core.usuarios.nombre`). */
  sectorista: string | null;
  origen: string | null;
  clasificacion: number;
  /** Fecha real del caso (la del legado), no la de carga. */
  fechaInicio: string | null;
  anuladoEn: string | Date | null;
  /** Motivo declarado al anular; sólo se puebla en la papelera. */
  motivoAnulacion: string | null;
  /** Usuario que anuló (id); sólo se puebla en la papelera. */
  anuladoPor: string | null;
  /** Nombre legible de quien anuló; `null` si no se puede resolver. */
  anuladoPorNombre: string | null;
  /** Lote de anulación al que pertenece la fila. */
  anulacionId: string | null;
};

/**
 * Conteos de la barra de filtros de estado. Se calculan con los filtros
 * vigentes (búsqueda, ámbito, temática, unidad, prioridad, región, anulados)
 * pero sin aplicar `estado` ni `abiertos`.
 */
export type CaseConteos = {
  /** Filas visibles no anuladas con los filtros vigentes. */
  todos: number;
  /** Estados con `es_activo = true` (tras la migración 33, sólo `Abierto`). */
  abiertos: number;
  /** Casos en el estado canónico `Resuelto`. */
  resueltos: number;
  /** Casos en el estado canónico `Archivado`. */
  archivados: number;
};

export type CaseListResult = {
  items: CaseListItem[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
  /** Sólo presente cuando la consulta pidió `conteos=true`. */
  conteos?: CaseConteos;
};

const SORTS_CASOS: Record<string, string> = {
  codigo: ordenTexto("c.codigo_caso"),
  titulo: ordenTexto("c.nombre_caso"),
  region: ordenTexto("coalesce(reg.nombre, rp.nombre, '')"),
  sectorista: ordenTexto("coalesce(sector.nombre, '')"),
  riesgo: "nr.orden",
  estado: ordenTexto("coalesce(ec.codigo, '')"),
  anulado: "c.anulado_en",
  prioridad: "pa.orden",
  inicio: "c.fecha_inicio",
  motivo: ordenTexto("coalesce(c.motivo_anulacion, '')"),
  anulo: ordenTexto("coalesce(ua.nombre, '')"),
};

function ordenCasos(sort: string | undefined): string {
  const valor = (sort ?? "").trim();
  if (!valor) return "c.fecha_inicio desc nulls last, c.codigo_caso asc";
  if (valor === "recent") return "c.fecha_inicio desc nulls last, c.codigo_caso asc";
  if (valor === "risk") return "nr.orden desc nulls last, c.codigo_caso asc";
  if (valor === "priority") return "pa.orden asc nulls last, c.codigo_caso asc";
  if (valor === "code") return "c.codigo_caso asc";
  return parsearOrden(valor, SORTS_CASOS, "c.fecha_inicio desc nulls last, c.codigo_caso asc", {
    desempate: "c.codigo_caso asc",
  });
}

/**
 * Acepta los valores booleanos de la API (`true`) y también los que reenvía la
 * exportación como texto (`"true"`). `"false"` no activa el filtro.
 */
function esVerdadero(valor: unknown): boolean {
  if (typeof valor === "boolean") return valor;
  if (typeof valor === "string") {
    return ["true", "1", "si", "sí", "on"].includes(valor.trim().toLowerCase());
  }
  return false;
}

/**
 * Constructor único de `WHERE` del listado de casos.
 *
 * `sinEstado` omite los filtros `estado` y `abiertos`: es lo que usan los
 * conteos de la barra para no depender del chip activo. El resto de filtros
 * (búsqueda, ámbito/RLS, temática, unidad, prioridad, región, anulados) se
 * aplican igual que en la consulta paginada.
 */
async function construirWhere(
  client: PoolClient,
  query: CaseListQuery,
  opciones: { sinEstado?: boolean } = {},
): Promise<{ where: string[]; params: unknown[] }> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  // Los casos espejo de mesas (`MD-AAAA-NNNN`) no entran en el listado oficial ni
  // en los chips: no declaran distrito, nivel ni prioridad y sólo inflarían
  // totales. El modo «Mesas de diálogo» los pide a propósito (`espacio=mesas`),
  // y entonces el resto de filtros sigue aplicándose con normalidad.
  // `getCaseByCode` los resuelve siempre porque no pasa por este constructor.
  where.push(
    query.espacio === "mesas" ? soloCasosMesa("c") : excluirCasosMesa("c"),
  );

  // Se exige que aparezcan todas las palabras del término: un único `like` con
  // el término completo sólo encontraba las palabras contiguas y en ese orden.
  const porTexto = filtroTexto(
    ["c.codigo_caso", "c.nombre_caso", "coalesce(c.resumen_ejecutivo, '')"],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);

  // La RLS de `core.casos` ya oculta las filas anuladas; el filtro explícito sólo
  // se añade al abrir la papelera (`anulados=true`).
  if (query.anulados) where.push("c.anulado_en is not null");

  if (!opciones.sinEstado) {
    // «Abiertos» se define por catálogo, no por una etiqueta: la migración 33
    // unificó `Activo` y `En seguimiento` en `Abierto` con `es_activo = true`,
    // así que el indicador no depende del nombre que tome el estado abierto.
    if (esVerdadero(query.abiertos)) where.push("ec.es_activo is true");

    // Cada filtro de catálogo se resuelve a su id y se compara la columna FK, no
    // la etiqueta. Así un valor fuera de catálogo se rechaza (422) en vez de
    // llegar al SQL, y el mismo valor sirve aunque la etiqueta cambie de grafía
    // (`En seguimiento` / `En_seguimiento`).
    await filtrarPorCatalogo(
      client,
      where,
      bind,
      "estado",
      "estado",
      "c.estado_id",
      query.estado,
    );
  }

  await filtrarPorCatalogo(
    client,
    where,
    bind,
    "riesgo",
    "riesgo",
    "c.nivel_riesgo_id",
    query.riesgo,
  );
  await filtrarPorCatalogo(
    client,
    where,
    bind,
    "prioridad",
    "prioridad",
    "c.prioridad_id",
    query.prioridad,
  );
  await filtrarPorCatalogo(
    client,
    where,
    bind,
    "nivel",
    "nivelConflicto",
    "c.nivel_conflicto_id",
    query.nivel,
  );
  await filtrarPorCatalogo(
    client,
    where,
    bind,
    "alcance",
    "alcance",
    "ag.id",
    query.alcance,
  );
  await filtrarPorCatalogo(
    client,
    where,
    bind,
    "tematica",
    "tematica",
    "c.tematica_id",
    query.tematica,
  );

  // «Sin declarar» no es un valor del catálogo sino la ausencia de valor: se
  // reconoce aquí para poder aislar los casos con `naturaleza_id` nulo.
  const naturaleza = query.naturaleza?.trim();
  if (naturaleza) {
    const sinDeclarar = await client.query<{ coincide: boolean }>(
      `select core.normalizar_ref($1) = 'sindeclarar' as coincide`,
      [naturaleza],
    );
    if (!sinDeclarar.rows[0]?.coincide) {
      where.push("false");
    }
  }
  await filtrarPorCatalogo(
    client,
    where,
    bind,
    "unidad",
    "unidadResponsable",
    "c.unidad_responsable_id",
    query.unidad,
  );

  // La región del caso es la misma que pinta la columna «Región»: la principal
  // de `core.caso_regiones` y, si no hay ninguna, la `region_principal_id`.
  // Se compara por id, no por nombre, para que el etiquetado no dependa de la
  // grafía y para compartir el criterio con el ámbito por defecto.
  if (esVerdadero(query.sinRegion)) {
    where.push(`coalesce(reg.id, rp.id) is null`);
  } else if (query.region) {
    const region = await resolverRegion(client, query.region);
    where.push(`coalesce(reg.id, rp.id) = ${bind(region.id)}`);
  }

  // Ámbito territorial de la sesión: el caso entra si su región principal está
  // entre las asignadas al sectorista. `resolveRegions` entrega ids de
  // `core.regiones`, así que el filtro no viaja nunca como texto libre. La ruta
  // sólo rellena `regiones` cuando el usuario no pidió otro territorio, de modo
  // que este filtro y el de `region` no compiten en la práctica.
  if (query.regiones && query.regiones.length > 0) {
    const ambito = await resolveRegions(client, query.regiones);
    const ids = [...new Set(ambito.map((region) => region.id))];
    if (ids.length > 0) {
      where.push(`coalesce(reg.id, rp.id) = any(${bind(ids)}::int[])`);
    }
  }

  // Sectorista: por id (UUID) o por texto sobre el nombre del usuario. Se usa
  // `ilike` con el valor atado para que el patrón no llegue interpolado al SQL.
  if (query.sectoristaId) {
    const id = query.sectoristaId.trim();
    if (!UUID_RE.test(id)) {
      throw new ApiError(
        422,
        "El filtro sectoristaId debe ser un identificador UUID.",
        "FILTRO_INVALIDO",
      );
    }
    where.push(`c.punto_focal_usuario_id = ${bind(id)}::uuid`);
  }
  const sectoristaTexto = query.sectorista?.trim();
  if (sectoristaTexto) {
    where.push(`sector.nombre ilike ${bind(`%${sectoristaTexto}%`)}`);
  }

  return { where, params };
}

async function contarCasos(
  client: PoolClient,
  query: CaseListQuery,
): Promise<CaseConteos> {
  // Sin `estado` ni `abiertos`: los chips se pintan siempre sobre el resto de la
  // barra. Una sola consulta agregada, no una por chip.
  const { where, params } = await construirWhere(client, query, {
    sinEstado: true,
  });

  const sql = `
    select
      count(*)::int as todos,
      count(*) filter (where ec.es_activo is true)::int as abiertos,
      count(*) filter (where ec.codigo = 'Resuelto')::int as resueltos,
      count(*) filter (where ec.codigo = 'Archivado')::int as archivados
    ${CASE_FROM}
    ${where.length ? `where ${where.join(" and ")}` : ""}
  `;

  const row = (await client.query(sql, params)).rows[0] ?? {};
  return {
    todos: Number(row.todos ?? 0),
    abiertos: Number(row.abiertos ?? 0),
    resueltos: Number(row.resueltos ?? 0),
    archivados: Number(row.archivados ?? 0),
  };
}

export async function listCases(
  client: PoolClient,
  query: CaseListQuery,
): Promise<CaseListResult> {
  const { where, params } = await construirWhere(client, query);

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const baseOrder = ordenCasos(query.sort);
  // Los archivados van al final en todos los órdenes. El prefijo booleano se
  // resuelve por fila y no toca `count(*) over()`, así que la paginación y el
  // `total` no cambian. `coalesce` evita que un estado nulo se cuele como «sí».
  const order = `coalesce(ec.codigo = 'Archivado', false), ${baseOrder}`;

  const limit = `$${params.length + 1}`;
  const offset = `$${params.length + 2}`;
  params.push(pageSize, (page - 1) * pageSize);

  const sql = `
    select ${CASE_SELECT},
           count(*) over()::int as total
    ${CASE_FROM}
    ${where.length ? `where ${where.join(" and ")}` : ""}
    order by ${order}
    limit ${limit} offset ${offset}
  `;

  const result = await client.query(sql, params);
  const total = result.rows[0]?.total ?? 0;

  const items: CaseListItem[] = result.rows.map((row) => ({
    id: row.id,
    code: row.code,
    title: row.title,
    summary: row.summary,
    descripcionRiesgo: row.descripcion_riesgo ?? null,
    demandas: Number(row.demandas ?? 0),
    progress: row.progress,
    updated: row.updated,
    updatedAt: row.updated_at,
    region: row.region,
    geografia: {
      distrito: row.distrito,
      distritoUbigeo: row.distrito_ubigeo,
    },
    estado: row.estado,
    risk: row.risk,
    riskSource: "casos.nivel_riesgo_id",
    riskDerived: false,
    prioridad: row.prioridad,
    alcance: row.alcance,
    priorizado: row.priorizado === true,
    nivelConflicto: row.nivel_conflicto,
    stage: row.stage,
    tematica: row.tematica,
    naturaleza: row.naturaleza,
    subsector: row.subsector,
    unidadResponsable: row.unidad_responsable,
    sectoristaUsuarioId: row.sectorista_usuario_id ?? null,
    sectorista: row.sectorista ?? null,
    origen: row.origen,
    clasificacion: row.clasificacion,
    fechaInicio: row.fecha_inicio,
    anuladoEn: row.anulado_en,
    motivoAnulacion: row.motivo_anulacion,
    anuladoPor: row.anulado_por,
    anuladoPorNombre: row.anulado_por_nombre,
    anulacionId: row.anulacion_id,
  }));

  const conteos = query.conteos ? await contarCasos(client, query) : undefined;

  return {
    items,
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
    // Aditivo: sólo aparece cuando la consulta pide `conteos=true`.
    ...(conteos ? { conteos } : {}),
  };
}

export type CaseActor = {
  id: string;
  nombre: string;
  /**
   * `core.actores` sólo guarda el nombre completo (`nombre_actual`); ni la tabla
   * viva ni `legacy.dim_actores` separan apellidos y nombres. Se devuelven nulos
   * y no se parten por espacios: el dato no existe.
   */
  apellidos: string | null;
  nombres: string | null;
  naturaleza: string;
  tipo: string | null;
  funcion: string | null;
  posicionamiento: string | null;
  correo: string | null;
  /**
   * Organización a la que se ancla el actor (`core.actores.organizacion_ancla_uid`
   * o su membresía vigente). `null` si el actor ya es una organización o no
   * tiene vínculo. Campo aditivo para la tabla del caso.
   */
  organizacion: string | null;
  /** Cargo declarado del actor (`core.actores.cargo_actual`); aditivo. */
  cargo: string | null;
  /** Teléfono de contacto público, no PII (`core.actores.telefono_contacto`); aditivo. */
  telefono: string | null;
};

export type CaseEvent = {
  id: string;
  fecha: string;
  tipo: string | null;
  descripcion: string;
  validado: boolean;
  critico: boolean;
  evidencia: string | null;
  /** `core.caso_cronologia.actor_uid`; nulo si el hecho no tiene actor. */
  actorId: string | null;
  /** Nombre del actor del hecho resuelto desde `core.actores`. */
  actor: string | null;
};

/** Alerta vinculada al caso, con el estado derivado de su flujo de revisión. */
export type CaseAlert = {
  id: string;
  codigo: string;
  titulo: string | null;
  nivel: string | null;
  prioridad: string | null;
  estado: string;
  fechaReporte: string | null;
  anulada: boolean;
};

/** Tramo de `core.caso_estado_historial`. */
export type CaseStateHistoryEntry = {
  id: string;
  estado: string | null;
  desde: string | Date | null;
  hasta: string | Date | null;
  motivo: string | null;
  /** Nombre de `core.usuarios`; nulo cuando el tramo no registra usuario. */
  usuario: string | null;
};

/**
 * Conteos ya persistidos para el indicador de completitud (item 68). Son
 * recuentos y banderas: no hay puntuación ni porcentaje.
 */
export type CaseCompleteness = {
  hechos: { total: number; validados: number };
  actores: { total: number; conTipoYFuncion: number };
  demandas: { total: number; con3PCompletos: number };
  geografia: {
    tieneGeografia: boolean;
    regiones: number;
    distrito: string | null;
  };
  /**
   * Robustez de `analytics.vw_marco_situacional_robustez`. La vista devuelve una
   * fila por caso, así que `null` sólo ocurriría si la vista deja de cubrirlo.
   */
  marcoSituacional: {
    consistencia: boolean;
    correspondencia: boolean;
    coherenciaContextual: boolean;
    saturacion: boolean;
    trazabilidad: boolean;
  } | null;
};

export type CaseDemanda = {
  id: string;
  problema: string | null;
  propuesta: string | null;
  pedido: string | null;
  descripcion: string | null;
  estado: string;
  motivo: string | null;
  /** Id del catálogo `core.cat_tematicas` (integer); puede ser nulo en el legado. */
  tematicaId: number | null;
  /** Nombre de la temática (`core.cat_tematicas.nombre`). */
  tematica: string | null;
  documento_origen_id: string | null;
  documento_origen_codigo: string | null;
  documento_origen_titulo: string | null;
};

export type CaseHito = {
  id: string;
  codigo: string;
  descripcion: string;
  fecha: string | null;
  fechaTexto: string | null;
  fechaReal: string | null;
  fechaRealTexto: string | null;
  estado: string | null;
  terminal: boolean;
  validacion: string | null;
  descripcionEvidencia: string | null;
  linkEvidencia: string | null;
  responsableTexto: string | null;
  responsableUsuarioId: string | null;
};

export type CaseCommitment = {
  id: string;
  codigo: string;
  accion: string;
  tipo: string;
  nivelGobierno: string | null;
  fechaInicio: string | null;
  estado: string | null;
  unidad: string | null;
  evidenciaUri: string | null;
  atiendeGenero: boolean;
  hitos: CaseHito[];
};

export type CaseDocument = {
  id: string;
  codigo: string | null;
  titulo: string;
  fecha: string | null;
  tipo: string | null;
  tipoNombre: string | null;
  estado: string | null;
  resumen: string | null;
  archivo: string | null;
  origen: string | null;
  confianza: number | null;
};

/**
 * Mesa de diálogo vinculada al caso (`core.mesas_dialogo`, migración 81).
 *
 * Cada mesa tiene su caso espejo `MD-AAAA-NNNN` enlazado por
 * `mesas_dialogo.caso_id` (único, 1:1). Un caso común no tiene mesa: el campo
 * llega `null` y la ficha no pinta el bloque.
 */
export type CaseMesa = {
  id: string;
  codigo: string;
  titulo: string;
  naturaleza: string | null;
  estadoVigencia: string | null;
  fechaInstalacion: string | null;
  fechaFinVigencia: string | null;
  tipoInstrumento: string | null;
  baseLegal: string | null;
  ambitoDepartamento: string | null;
  objetivo: string | null;
  miembros: number;
};

/** Normaliza a camelCase la fila de `core.mesas_dialogo` del detalle. */
function mapCaseMesa(row: Record<string, unknown>): CaseMesa {
  return {
    id: String(row.id),
    codigo: String(row.codigo),
    titulo: String(row.titulo),
    naturaleza: (row.naturaleza as string | null) ?? null,
    estadoVigencia: (row.estado_vigencia as string | null) ?? null,
    fechaInstalacion: (row.fecha_instalacion as string | null) ?? null,
    fechaFinVigencia: (row.fecha_fin_vigencia as string | null) ?? null,
    tipoInstrumento: (row.tipo_instrumento as string | null) ?? null,
    baseLegal: (row.base_legal as string | null) ?? null,
    ambitoDepartamento: (row.ambito_departamento as string | null) ?? null,
    objetivo: (row.objetivo as string | null) ?? null,
    miembros: Number(row.miembros ?? 0),
  };
}

export type CaseDetail = {
  case: CaseListItem & {
    regiones: string[];
    fechaInicio: string | null;
    fechaCierre: string | null;
    descripcionRiesgo: string | null;
  };
  /** Mesa de diálogo enlazada; `null` si el caso no es espejo de una mesa. */
  mesa: CaseMesa | null;
  actors: CaseActor[];
  events: CaseEvent[];
  demandas: CaseDemanda[];
  commitments: CaseCommitment[];
  documents: CaseDocument[];
  alerts: CaseAlert[];
  stateHistory: CaseStateHistoryEntry[];
  completeness: CaseCompleteness;
  generatedAt: string;
};

export async function getCaseByCode(
  client: PoolClient,
  code: string,
): Promise<CaseDetail | null> {
  const result = await client.query(
    `select ${CASE_SELECT},
            (select array_agg(rg.nombre order by rg.nombre)
               from core.caso_regiones cr
               join core.regiones rg on rg.id = cr.region_id
              where cr.caso_id = c.id) as regiones
     ${CASE_FROM}
     where c.codigo_caso = $1`,
    [code],
  );

  const row = result.rows[0];
  if (!row) return null;

  const presencia = await presenciaSoportes(client);
  const institucionExpr = presencia.actoresSesion
    ? "coalesce(ca.institucion_sesion, oa.nombre_actual, om.nombre_actual)"
    : "coalesce(oa.nombre_actual, om.nombre_actual)";
  const cargoExpr = presencia.actoresSesion
    ? "coalesce(ca.cargo_sesion, a.cargo_actual)"
    : "a.cargo_actual";

  const [
    actors,
    events,
    demandas,
    commitments,
    documents,
    alerts,
    stateHistory,
    completeness,
    mesaVinculada,
  ] = await Promise.all([
    client.query(
      `select a.actor_uid as id,
              a.nombre_actual as nombre,
              -- Sin columnas separadas: el dato no existe, no se deriva.
              null::text as apellidos,
              null::text as nombres,
              a.naturaleza,
              ta.nombre as tipo,
              ra.nombre as funcion,
              pf.nombre as posicionamiento,
              a.email_contacto as correo,
              -- Datos de ficha que la tabla del caso muestra bajo el nombre: la
              -- organización de la que depende la persona y su cargo. El ancla
              -- se resuelve como en el directorio (ACTOR_FROM de actors.ts):
              -- primero organizacion_ancla_uid y, si no está, la membresía
              -- vigente más reciente. ADITIVO: no quita campos existentes.
              ${institucionExpr} as organizacion,
              ${cargoExpr} as cargo,
              -- Teléfono de contacto público (no PII), columna de la migración 55.
              a.telefono_contacto as telefono
         from core.casos_actores ca
         join core.actores a on a.actor_uid = ca.actor_id
         left join core.cat_tipos_actor ta on ta.id = a.tipo_actor_id
         left join core.cat_roles_actor ra on ra.id = a.rol_actor_id
         left join core.cat_perfiles_actor pf on pf.id = a.perfil_id
         left join core.actores oa on oa.actor_uid = a.organizacion_ancla_uid
         left join lateral (
           select org.nombre_actual
             from core.actor_membresia m
             join core.actores org on org.actor_uid = m.organizacion_uid
            where m.persona_uid = a.actor_uid
              and (m.valid_from is null or m.valid_from <= current_date)
              -- valid_to es fin EXCLUSIVO: una membresía cerrada hoy ya no rige
              -- (coherente con actors.ts y con config.parametro/domain.artefacto).
              and (m.valid_to is null or m.valid_to > current_date)
            order by m.valid_from desc nulls last
            limit 1
         ) om on true
        where ca.caso_id = $1
          -- El servidor excluye los vínculos dados de baja lógica; el cliente ya
          -- no tiene que filtrarlos.
          and ca.anulado_en is null
        order by a.nombre_actual`,
      [row.id],
    ),
    client.query(
      `select ev.id,
              to_char(ev.fecha_evento, 'YYYY-MM-DD') as fecha,
              th.nombre as tipo,
              ev.descripcion_hecho as descripcion,
              ev.es_validado_humano as validado,
              ev.es_hecho_critico as critico,
              ev.link_evidencia as evidencia,
              ev.actor_uid as actor_id,
              act.nombre_actual as actor
         from core.caso_cronologia ev
         left join core.cat_tipos_hecho th on th.id = ev.tipo_hecho_id
         left join core.actores act on act.actor_uid = ev.actor_uid
        where ev.caso_id = $1
          -- «Quitar hecho» hace baja lógica; sin este filtro el hecho seguiría
          -- apareciendo en la cronología del expediente.
          and ev.anulado_en is null
        order by ev.fecha_evento desc, ev.created_at desc`,
      [row.id],
    ),
    client.query(
      `select d.id,
              d.problema_3p as problema,
              d.propuesta_3p as propuesta,
              d.pedido_3p as pedido,
              to_char(d.fecha_registro, 'YYYY-MM-DD') as fecha_registro,
              d.descripcion_demanda as descripcion,
              replace(d.estado_atencion, '_', ' ') as estado,
              d.motivo_no_atencion as motivo,
              d.tematica_id as "tematicaId",
              te.nombre as "tematica",
              d.documento_origen_id as documento_origen_id,
              doc.codigo as documento_origen_codigo,
              doc.titulo as documento_origen_titulo
         from core.demandas d
         left join core.documentos doc on doc.id = d.documento_origen_id
         left join core.cat_tematicas te on te.id = d.tematica_id
        where d.caso_id = $1
          -- «Eliminar demanda» también es baja lógica; el expediente sólo debe
          -- listar las vigentes.
          and d.anulado_en is null
        order by d.fecha_registro desc nulls last`,
      [row.id],
    ),
    client.query(
      `select cmp.id,
              cmp.codigo_compromiso as codigo,
              cmp.accion_compromiso as accion,
              cmp.tipo_compromiso as tipo,
              replace(cmp.nivel_gobierno, '_', ' ') as nivel_gobierno,
              to_char(cmp.fecha_inicio, 'YYYY-MM-DD') as fecha_inicio,
              ec.codigo as estado,
              uo.siglas as unidad,
              cmp.evidencia_cumplimiento_uri as evidencia_uri,
              cmp.atiende_brecha_genero as atiende_genero,
              coalesce((
                select json_agg(json_build_object(
                         'id', h.id,
                         'codigo', h.codigo_hito,
                         'descripcion', h.descripcion_hito,
                         'estado', replace(eh.codigo, '_', ' '),
                         'terminal', coalesce(eh.es_terminal, false),
                         'responsableTexto', h.responsable_texto,
                         'responsableUsuarioId', h.responsable_usuario_id::text
                       ) order by h.codigo_hito)
                  from core.hitos_compromiso h
                  left join core.cat_estados_hito eh on eh.id = h.estado_id
                 where h.compromiso_id = cmp.id
                   and h.anulado_en is null
              ), '[]'::json) as hitos
         from core.compromisos cmp
         left join core.cat_estados_compromiso ec on ec.id = cmp.estado_id
         left join core.cat_unidades_organicas uo on uo.id = cmp.unidad_responsable_id
        where cmp.caso_id = $1
        order by cmp.fecha_inicio desc, cmp.codigo_compromiso`,
      [row.id],
    ),
    client.query(
      `select d.id,
              d.codigo,
              d.titulo,
              to_char(d.fecha, 'YYYY-MM-DD') as fecha,
              td.codigo as tipo,
              td.nombre as tipo_nombre,
              d.estado,
              d.resumen_ejecutivo as resumen,
              d.url_pdf as archivo,
              d.origen_dato as origen,
              d.confidence::float8 as confianza
         from core.documentos d
         left join core.cat_tipos_documento td on td.id = d.tipo_id
        where d.caso_id = $1
        order by d.fecha desc, d.codigo`,
      [row.id],
    ),
    // El estado de la alerta no es columna: se deriva igual que en `alerts.ts`.
    client.query(
      `select a.id,
              a.codigo_alerta as codigo,
              -- Título bajo el código en «Alertas vinculadas» del expediente.
              a.titulo,
              na.nombre as nivel,
              pa.codigo as prioridad,
              case
                when a.paso_actual >= 5 then 'Atendida'
                when a.aprobada_por is not null then 'Aprobada'
                when a.validada_por is not null then 'Validada'
                when a.paso_actual >= 3 then 'En revisión'
                else 'Pendiente de revisión'
              end as estado,
              to_char(a.fecha_reporte, 'YYYY-MM-DD') as fecha_reporte,
              (a.anulado_en is not null) as anulada
         from core.alertas_tempranas a
         left join core.cat_prioridades_alerta pa on pa.id = a.prioridad_id
         left join core.cat_niveles_alerta na on na.id = a.nivel_alerta_id
        where a.caso_id = $1
        order by a.fecha_reporte desc nulls last, a.codigo_alerta`,
      [row.id],
    ),
    client.query(
      `select h.id,
              replace(ec.codigo, '_', ' ') as estado,
              h.desde,
              h.hasta,
              h.motivo,
              u.nombre as usuario
         from core.caso_estado_historial h
         left join core.cat_estados_caso ec on ec.id = h.estado_id
         left join core.usuarios u on u.id = h.usuario_id
        where h.caso_id = $1
        order by h.desde asc nulls last, h.id`,
      [row.id],
    ),
    // Conteos persistidos para el item 68; sin puntuación derivada.
    client.query(
      `select
              (select count(*)::int from core.caso_cronologia ev
                where ev.caso_id = c.id and ev.anulado_en is null) as hechos,
              (select count(*)::int from core.caso_cronologia ev
                where ev.caso_id = c.id and ev.anulado_en is null
                  and ev.es_validado_humano) as hechos_validados,
              (select count(*)::int from core.casos_actores ca
                where ca.caso_id = c.id) as actores_total,
              -- 'No determinado' ('categoria.vacia') es la ausencia declarada:
              -- no cuenta como función determinada.
              (select count(*)::int
                 from core.casos_actores ca
                 join core.actores a on a.actor_uid = ca.actor_id
                 left join core.cat_roles_actor ra on ra.id = a.rol_actor_id
                where ca.caso_id = c.id
                  and a.tipo_actor_id is not null
                  and a.rol_actor_id is not null
                  and coalesce(ra.codigo_legado, '') <> 'categoria.vacia')
                as actores_con_tipo_funcion,
              (select count(*)::int from core.demandas d
                where d.caso_id = c.id and d.anulado_en is null) as demandas_total,
              (select count(*)::int
                 from core.demandas d
                where d.caso_id = c.id and d.anulado_en is null
                  and nullif(btrim(d.problema_3p), '') is not null
                  and nullif(btrim(d.propuesta_3p), '') is not null
                  and nullif(btrim(d.pedido_3p), '') is not null)
                as demandas_con_3p,
              (select count(*)::int from core.caso_regiones cr
                where cr.caso_id = c.id) as regiones,
              dp.nombre as distrito,
              ms.consistencia,
              ms.correspondencia,
              ms.coherencia_contextual,
              ms.saturacion,
              ms.trazabilidad
         from core.casos c
         left join core.distritos dp on dp.id = c.distrito_principal_id
         left join analytics.vw_marco_situacional_robustez ms on ms.caso_id = c.id
        where c.codigo_caso = $1`,
      [code],
    ),
    // Mesa de diálogo enlazada (migración 81). Una sola consulta por apertura y
    // por el mismo `client` de `withSession`: la RLS sigue aplicando. `caso_id`
    // es único, así que devuelve como máximo una fila.
    client.query(
      `select m.id,
              m.codigo,
              m.titulo,
              m.naturaleza,
              m.estado_vigencia,
              to_char(m.fecha_instalacion, 'YYYY-MM-DD') as fecha_instalacion,
              to_char(m.fecha_fin_vigencia, 'YYYY-MM-DD') as fecha_fin_vigencia,
              m.tipo_instrumento,
              m.base_legal,
              m.ambito_departamento,
              m.objetivo,
              (select count(*)::int
                 from core.mesa_miembros mm
                where mm.mesa_id = m.id) as miembros
         from core.mesas_dialogo m
        where m.caso_id = $1
        limit 1`,
      [row.id],
    ),
  ]);

  const item: CaseListItem = {
    id: row.id,
    code: row.code,
    title: row.title,
    summary: row.summary,
    descripcionRiesgo: row.descripcion_riesgo ?? null,
    demandas: Number(row.demandas ?? 0),
    progress: row.progress,
    updated: row.updated,
    updatedAt: row.updated_at,
    region: row.region,
    geografia: {
      distrito: row.distrito,
      distritoUbigeo: row.distrito_ubigeo,
    },
    estado: row.estado,
    risk: row.risk,
    riskSource: "casos.nivel_riesgo_id",
    riskDerived: false,
    prioridad: row.prioridad,
    alcance: row.alcance,
    priorizado: row.priorizado === true,
    nivelConflicto: row.nivel_conflicto,
    stage: row.stage,
    tematica: row.tematica,
    naturaleza: row.naturaleza,
    subsector: row.subsector,
    unidadResponsable: row.unidad_responsable,
    sectoristaUsuarioId: row.sectorista_usuario_id ?? null,
    sectorista: row.sectorista ?? null,
    origen: row.origen,
    clasificacion: row.clasificacion,
    fechaInicio: row.fecha_inicio,
    anuladoEn: row.anulado_en,
    motivoAnulacion: row.motivo_anulacion,
    anuladoPor: row.anulado_por,
    anuladoPorNombre: row.anulado_por_nombre,
    anulacionId: row.anulacion_id,
  };

  const c = completeness.rows[0];

  return {
    case: {
      ...item,
      regiones: (row.regiones ?? []) as string[],
      fechaInicio: row.fecha_inicio,
      fechaCierre: row.fecha_cierre,
      descripcionRiesgo: row.descripcion_riesgo,
    },
    mesa: mesaVinculada.rows[0] ? mapCaseMesa(mesaVinculada.rows[0]) : null,
    actors: actors.rows as CaseActor[],
    events: events.rows as CaseEvent[],
    demandas: demandas.rows as CaseDemanda[],
    commitments: commitments.rows as CaseCommitment[],
    documents: documents.rows as CaseDocument[],
    alerts: alerts.rows as CaseAlert[],
    stateHistory: stateHistory.rows as CaseStateHistoryEntry[],
    completeness: {
      hechos: { total: c.hechos, validados: c.hechos_validados },
      actores: {
        total: c.actores_total,
        conTipoYFuncion: c.actores_con_tipo_funcion,
      },
      demandas: { total: c.demandas_total, con3PCompletos: c.demandas_con_3p },
      geografia: {
        tieneGeografia: c.regiones > 0 || c.distrito !== null,
        regiones: c.regiones,
        distrito: c.distrito,
      },
      marcoSituacional:
        c.consistencia === null
          ? null
          : {
              consistencia: c.consistencia,
              correspondencia: c.correspondencia,
              coherenciaContextual: c.coherencia_contextual,
              saturacion: c.saturacion,
              trazabilidad: c.trazabilidad,
            },
    },
    generatedAt: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------------- *
 * Escrituras
 * ------------------------------------------------------------------------- */

export type WriteSession = {
  usuarioId: string;
  rolCodigo: string;
};

const MAX_TITLE_LENGTH = 255;
const MAX_URL_LENGTH = 2048;
const MAX_TEXT_LENGTH = 20000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Roles que pueden marcar un caso como priorizado (`core.casos.priorizado`,
 * migración 76). Es el mismo conjunto que `esDireccion` en la SPA: si allí se
 * agrega un rol, aquí también.
 */
const ROLES_PRIORIZADO = new Set([
  "administrador",
  "direccion_oaipcs",
  "alta_direccion",
]);
const ORIGEN_VALUES = new Set([
  "MANUAL",
  "KAG",
  "WORKFLOW",
  "AVISA_HISTORICO",
  "WHATSAPP",
]);

const CASE_WRITE_COLUMNS = [
  "codigo_caso",
  "nombre_caso",
  "resumen_ejecutivo",
  "descripcion_riesgo",
  "pct_avance",
  "fecha_inicio",
  "fecha_cierre",
  "estado_id",
  "nivel_riesgo_id",
  "prioridad_id",
  "nivel_conflicto_id",
  "ciclo_intervencion_id",
  "tematica_id",
  "subsector_id",
  "unidad_responsable_id",
  "region_principal_id",
  "distrito_principal_id",
  "origen_dato",
  "priorizado",
] as const;

type CatalogKey =
  | "estado"
  | "riesgo"
  | "prioridad"
  | "alcance"
  | "nivelConflicto"
  | "ciclo"
  | "tematica"
  | "naturaleza"
  | "subsector"
  | "unidadResponsable";

/**
 * Tabla y columnas de código literales: el body nunca elige identificadores.
 * `alt` permite aceptar la etiqueta visible (nombre/siglas) además del código.
 */
const CASE_CATALOGS: Record<
  CatalogKey,
  { table: string; code: string; alt?: string }
> = {
  estado: { table: "core.cat_estados_caso", code: "codigo" },
  riesgo: { table: "core.cat_niveles_riesgo", code: "codigo" },
  prioridad: { table: "core.cat_prioridades_atencion", code: "codigo" },
  alcance: { table: "core.cat_alcances_geograficos", code: "codigo" },
  nivelConflicto: { table: "core.cat_niveles_conflicto", code: "codigo" },
  ciclo: {
    table: "core.cat_ciclos_intervencion",
    code: "codigo_legado",
    alt: "nombre",
  },
  tematica: {
    table: "core.cat_tematicas",
    code: "codigo_legado",
    alt: "nombre",
  },
  naturaleza: {
    table: "core.cat_naturalezas_caso",
    code: "codigo",
  },
  subsector: {
    table: "core.cat_subsectores",
    code: "codigo_legado",
    alt: "nombre",
  },
  unidadResponsable: {
    table: "core.cat_unidades_organicas",
    code: "siglas",
    alt: "nombre_completo",
  },
};

type SqlField = { column: string; value: unknown; cast?: string };
type RegionRow = { id: number; nombre: string };

function invalid(): never {
  throw new ApiError(422, "Datos inválidos.", "INVALID_INPUT");
}

function readField(
  body: Record<string, unknown>,
  keys: readonly string[],
): { present: boolean; value: unknown } {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      return { present: true, value: body[key] };
    }
  }
  return { present: false, value: undefined };
}

/**
 * Booleano estricto para columnas lógicas: acepta `true`/`false` y sus formas
 * textuales (incluidas las que envía un formulario HTML), pero nunca coacciona
 * `null`, `""` ni un número distinto de 0/1 a `false` en silencio.
 */
function booleanEstricto(value: unknown, etiqueta: string): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  throw new ApiError(
    422,
    `El campo ${etiqueta} debe ser verdadero o falso.`,
    "INVALID_INPUT",
  );
}

/**
 * El alcance es derivado (`core.alcance_caso`), no un campo de escritura. Se
 * rechaza cualquier intento de fijarlo para no dar la falsa impresión de que el
 * valor enviado se respeta: la columna `core.casos.alcance_id` ya no existe.
 */
function rechazarAlcanceManual(body: Record<string, unknown>): void {
  const alcance = readField(body, ["alcance", "alcanceId", "alcance_id"]);
  if (alcance.present) {
    throw new ApiError(
      422,
      "El alcance se deriva de las regiones del caso y no se puede fijar manualmente.",
      "ALCANCE_DERIVADO",
    );
  }
}

function text(value: unknown, max: number, required: boolean): string | null {
  if (value === null || value === undefined) {
    if (required) invalid();
    return null;
  }
  if (typeof value !== "string") invalid();
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) invalid();
    return null;
  }
  if (trimmed.length > max) invalid();
  return trimmed;
}

function requiredText(value: unknown, max: number): string {
  const out = text(value, max, true);
  if (out === null) invalid();
  return out;
}

/**
 * URL opcional del tablero de análisis. Sólo se aceptan `http`/`https` para que
 * el enlace guardado no pueda ejecutar código al abrirse en la interfaz.
 * Vacío o `null` borra el enlace.
 */
function urlOpcional(value: unknown): string | null {
  const limpio = text(value, MAX_URL_LENGTH, false);
  if (limpio === null) return null;
  // El formulario acepta el enlace sin esquema («www.canva.com/…»). Se antepone
  // `https://` para guardar una URL absoluta; el chequeo de protocolo de abajo
  // sigue rechazando esquemas peligrosos como `javascript:`.
  const conProtocolo = /^[a-z][a-z0-9+.-]*:\/\//i.test(limpio)
    ? limpio
    : `https://${limpio}`;
  let url: URL;
  try {
    url = new URL(conProtocolo);
  } catch {
    invalid();
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") invalid();
  return conProtocolo;
}

/**
 * Sectorista del caso, almacenado en `core.casos.punto_focal_usuario_id`.
 * Sólo se acepta un usuario activo con el rol `sectorista` vigente; cualquier
 * otro id —o un usuario inexistente— se rechaza con 422 para no guardar un
 * foco inválido que luego no se pueda resolver en la ficha.
 */
async function resolveSectoristaId(
  client: PoolClient,
  value: unknown,
): Promise<string | null> {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !UUID_RE.test(value.trim())) {
    throw new ApiError(
      422,
      "El sectorista debe ser un identificador UUID.",
      "SECTORISTA_INVALIDO",
    );
  }
  const id = value.trim();
  // La validación se hace con `core.es_sectorista` (migración 74) porque
  // `core.usuarios` y `core.usuario_roles` tienen RLS: con el rol de la API la
  // consulta directa no ve filas ajenas y rechazaba con 422 toda asignación
  // distinta de la del propio usuario. Si la migración no está aplicada se cae
  // a la consulta directa para no romper el `PATCH` (mismo comportamiento que
  // había antes).
  let esSectorista: boolean;
  try {
    const result = await client.query<{ ok: boolean }>(
      `select core.es_sectorista($1::uuid) as ok`,
      [id],
    );
    esSectorista = result.rows[0]?.ok === true;
  } catch (error) {
    if ((error as { code?: unknown })?.code !== "42883") throw error;
    const result = await client.query(
      `select 1
         from core.usuarios u
         join core.usuario_roles ur on ur.usuario_id = u.id
         join core.roles r on r.id = ur.rol_id
        where u.id = $1::uuid
          and u.activo
          and r.codigo = 'sectorista'
          and (ur.hasta is null or ur.hasta >= current_date)
        limit 1`,
      [id],
    );
    esSectorista = (result.rowCount ?? 0) > 0;
  }
  if (!esSectorista) {
    throw new ApiError(
      422,
      "El sectorista indicado no existe, no está activo o no tiene el rol sectorista.",
      "SECTORISTA_INVALIDO",
    );
  }
  return id;
}

function numericIn(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) invalid();
  if (value < min || value > max) invalid();
  return value;
}

function dateOnly(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !DATE_RE.test(value)) invalid();
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) invalid();
  // Rechaza fechas imposibles como 2026-02-30 (que Date normaliza).
  if (parsed.toISOString().slice(0, 10) !== value) invalid();
  return value;
}

function origenValue(value: unknown): string {
  if (typeof value !== "string") invalid();
  const normalized = value.trim().toUpperCase();
  if (!ORIGEN_VALUES.has(normalized)) invalid();
  return normalized;
}

function pick(
  row: Record<string, unknown>,
  columns: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const column of columns) {
    if (column in row) out[column] = row[column];
  }
  return out;
}

/**
 * Busca el id de un valor de catálogo por código o por etiqueta visible.
 * Las etiquetas llevan espacio y tilde (`En ejecución`), pero la API también
 * acepta `En_ejecucion`; `core.normalizar_ref` iguala ambas formas. Devuelve
 * `null` si el valor no existe: el llamador decide si eso es un error.
 */
async function lookupCatalog(
  client: PoolClient,
  key: CatalogKey,
  value: string,
): Promise<number | null> {
  const spec = CASE_CATALOGS[key];
  const matches = [
    `core.normalizar_ref(${spec.code}) = core.normalizar_ref($1)`,
  ];
  if (spec.alt)
    matches.push(`core.normalizar_ref(${spec.alt}) = core.normalizar_ref($1)`);
  const result = await client.query(
    `select id from ${spec.table} where ${matches.join(" or ")} order by id limit 1`,
    [value],
  );
  const id = result.rows[0]?.id;
  return id === undefined || id === null ? null : Number(id);
}

/** Un filtro de listado fuera de catálogo se rechaza antes de llegar al SQL. */
function filtroInvalido(clave: string): never {
  throw new ApiError(
    422,
    `El filtro «${clave}» no coincide con el catálogo.`,
    "FILTRO_INVALIDO",
  );
}

async function resolverFiltroCatalogo(
  client: PoolClient,
  key: CatalogKey,
  clave: string,
  raw: string,
): Promise<number> {
  const value = raw.trim();
  if (!value) filtroInvalido(clave);
  const id = await lookupCatalog(client, key, value);
  if (id === null) filtroInvalido(clave);
  return id;
}

/**
 * Añade a `where` el filtro de un catálogo sólo si llegó un valor. La columna
 * es siempre una FK literal del repositorio; el valor va parametrizado.
 */
async function filtrarPorCatalogo(
  client: PoolClient,
  where: string[],
  bind: (value: unknown) => string,
  clave: string,
  key: CatalogKey,
  columna: string,
  raw: string | undefined,
): Promise<void> {
  if (!raw) return;
  const id = await resolverFiltroCatalogo(client, key, clave, raw);
  where.push(`${columna} = ${bind(id)}`);
}

/**
 * Llave de ubigeo que corresponde a un valor de filtro: dos dígitos para una
 * región y los dos primeros de un ubigeo distrital de seis. Cualquier otra
 * forma —incluido un nombre— se resuelve por nombre.
 */
function ubigeoDeRegion(value: string): string | null {
  if (/^\d{1,2}$/.test(value)) return value.padStart(2, "0");
  if (/^\d{6}$/.test(value)) return value.slice(0, 2);
  return null;
}

async function resolverRegion(
  client: PoolClient,
  raw: string,
): Promise<RegionRow> {
  const value = raw.trim();
  if (!value) filtroInvalido("region");
  // El filtro `?region=` sigue aceptando el nombre de siempre y, además, el
  // ubigeo INEI. El `order by` deja la coincidencia por ubigeo por delante de
  // la de nombre, sin duplicar filas (una sola fila por `limit 1`).
  const ubigeo = ubigeoDeRegion(value);
  const result = await client.query<RegionRow>(
    `select id, nombre
       from core.regiones
      where ($1::text is not null and btrim(ubigeo::text) = $1)
         or core.normalizar_ref(nombre) = core.normalizar_ref($2)
      order by ($1::text is not null and btrim(ubigeo::text) = $1) desc, id
      limit 1`,
    [ubigeo, value],
  );
  const region = result.rows[0];
  if (!region) filtroInvalido("region");
  return { id: Number(region.id), nombre: String(region.nombre) };
}

async function resolveCatalog(
  client: PoolClient,
  key: CatalogKey,
  raw: unknown,
): Promise<number> {
  if (typeof raw !== "string") invalid();
  const value = raw.trim();
  if (!value) invalid();
  const id = await lookupCatalog(client, key, value);
  if (id === null) invalid();
  return id;
}

async function catalogValue(
  client: PoolClient,
  key: CatalogKey,
  raw: unknown,
): Promise<number> {
  if (raw === null || raw === undefined) invalid();
  return resolveCatalog(client, key, raw);
}

/**
 * Catálogo anulable: `null`, `undefined` o cadena vacía significan «pendiente»
 * y se guardan como NULL. Cualquier otro valor debe existir en el catálogo;
 * si no, es un dato inválido (422) y no un borrado encubierto.
 *
 * `tematica` (migración 0003) y `naturaleza` (migración 40) son anulables: en
 * ambas, NULL significa «pendiente» y la interfaz lo pinta como tal. El resto de
 * columnas de catálogo de `core.casos` siguen siendo NOT NULL.
 */
async function resolveOptionalCatalog(
  client: PoolClient,
  key: CatalogKey,
  raw: unknown,
): Promise<number | null> {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string" && !raw.trim()) return null;
  return resolveCatalog(client, key, raw);
}

async function resolveCatalogOrDefault(
  client: PoolClient,
  key: CatalogKey,
  raw: unknown,
  fallback: string,
): Promise<number> {
  return resolveCatalog(
    client,
    key,
    raw === null || raw === undefined ? fallback : raw,
  );
}

function readRegionNames(
  body: Record<string, unknown>,
  required: boolean,
): string[] | null {
  const single = readField(body, ["region"]);
  const multi = readField(body, ["regiones"]);
  if (!single.present && !multi.present) {
    if (required) invalid();
    return null;
  }

  const names: string[] = [];
  if (multi.present) {
    if (!Array.isArray(multi.value)) invalid();
    for (const item of multi.value) {
      if (typeof item !== "string") invalid();
      const trimmed = item.trim();
      if (!trimmed) invalid();
      names.push(trimmed);
    }
  }
  if (single.present) {
    if (typeof single.value !== "string") invalid();
    const trimmed = single.value.trim();
    if (!trimmed) invalid();
    names.unshift(trimmed);
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(name);
    }
  }

  if (unique.length === 0) {
    if (required) invalid();
    return [];
  }
  return unique;
}

async function resolveRegions(
  client: PoolClient,
  names: string[],
): Promise<RegionRow[]> {
  if (names.length === 0) return [];

  // Cada valor puede ser un nombre o un ubigeo: dos dígitos de región o seis del
  // distrito, que hereda los dos primeros. La preferencia ubigeo > nombre se
  // resuelve en el `order by` del lateral y una sola consulta devuelve a lo sumo
  // una fila por entrada; la deduplicación por id se hace después en memoria
  // para que «Lima» y «15» no creen dos vínculos a la misma región.
  const result = await client.query<{
    entrada: string;
    id: number;
    nombre: string;
  }>(
    `with entradas as (
       select v.valor as entrada,
              case
                when v.valor ~ '^[0-9]{1,2}$' then lpad(v.valor, 2, '0')
                when v.valor ~ '^[0-9]{6}$' then left(v.valor, 2)
              end as ubigeo
         from unnest($1::text[]) as v(valor)
     )
     select e.entrada, r.id, r.nombre
       from entradas e
       join lateral (
         select id, nombre
           from core.regiones
          where (e.ubigeo is not null and btrim(ubigeo::text) = e.ubigeo)
             or core.normalizar_ref(nombre) = core.normalizar_ref(e.entrada)
          order by (e.ubigeo is not null and btrim(ubigeo::text) = e.ubigeo) desc, id
          limit 1
       ) r on true`,
    [names.map((name) => name.trim())],
  );

  const byEntrada = new Map<string, RegionRow>();
  for (const row of result.rows) {
    byEntrada.set(String(row.entrada), {
      id: Number(row.id),
      nombre: String(row.nombre),
    });
  }

  const resolved: RegionRow[] = [];
  const vistos = new Set<number>();
  for (const name of names) {
    const found = byEntrada.get(name.trim());
    if (!found) invalid();
    if (!vistos.has(found.id)) {
      vistos.add(found.id);
      resolved.push(found);
    }
  }
  return resolved;
}

function enteroCrudo(raw: unknown): number {
  const numero =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim()
        ? Number(raw)
        : Number.NaN;
  if (!Number.isInteger(numero) || numero <= 0) invalid();
  return numero;
}

/**
 * El distrito se valida contra `core.distritos` (1 891 filas del INEI): un id
 * inexistente es 422 y no una clave ajena que reviente con un 500.
 */
async function resolveDistritoId(
  client: PoolClient,
  raw: unknown,
): Promise<number> {
  const id = enteroCrudo(raw);
  const found = await client.query(
    `select id from core.distritos where id = $1`,
    [id],
  );
  if (!found.rows[0]) {
    throw new ApiError(
      422,
      "El distrito indicado no existe en el catálogo del INEI.",
      "DISTRITO_INVALIDO",
    );
  }
  return id;
}

/**
 * Un lugar operativo —puerto, caleta, desembarcadero— no es un distrito aunque
 * esté dentro de uno: Matarani es puerto del distrito de Islay. Se guarda en
 * `core.caso_lugares` y nunca se degrada al distrito que lo contiene.
 */
async function resolveLugarId(
  client: PoolClient,
  raw: unknown,
): Promise<string> {
  if (typeof raw !== "string" || !raw.trim()) invalid();
  const id = raw.trim();
  // Sin castear a uuid: un id mal formado debe ser 422, no un error de tipo.
  const found = await client.query(
    `select id::text as id from territorio.lugares where id::text = $1`,
    [id],
  );
  const lugar = found.rows[0]?.id;
  if (!lugar) {
    throw new ApiError(
      422,
      "El lugar indicado no existe en el catálogo de territorios.",
      "LUGAR_INVALIDO",
    );
  }
  return String(lugar);
}

async function linkCaseLugar(
  client: PoolClient,
  casoId: string,
  lugarId: string,
): Promise<void> {
  await client.query(
    `insert into core.caso_lugares (caso_id, lugar_id) values ($1, $2)
     on conflict do nothing`,
    [casoId, lugarId],
  );
}

/**
 * `core.caso_lugares` es un conjunto, no una columna: un caso puede señalar el
 * puerto y la caleta donde ocurrió. El cuerpo admite una forma corta (`lugarId`,
 * la que usa el alta de la SPA) y una completa (`lugares`).
 */
function readLugarIds(body: Record<string, unknown>): {
  present: boolean;
  values: unknown[];
} {
  const multiple = readField(body, ["lugares", "lugarIds", "lugar_ids"]);
  const single = readField(body, ["lugarId", "lugar_id"]);
  if (!multiple.present && !single.present) {
    return { present: false, values: [] };
  }

  const values: unknown[] = [];
  if (multiple.present && multiple.value !== null) {
    if (!Array.isArray(multiple.value)) invalid();
    values.push(...multiple.value);
  }
  if (single.present && single.value !== null) values.push(single.value);
  return { present: true, values };
}

async function resolveLugarIds(
  client: PoolClient,
  values: readonly unknown[],
): Promise<string[]> {
  const out: string[] = [];
  const vistos = new Set<string>();
  for (const value of values) {
    const id = await resolveLugarId(client, value);
    if (vistos.has(id)) continue;
    vistos.add(id);
    out.push(id);
  }
  return out;
}

async function replaceCaseLugares(
  client: PoolClient,
  casoId: string,
  lugarIds: readonly string[],
): Promise<void> {
  await client.query(`delete from core.caso_lugares where caso_id = $1`, [
    casoId,
  ]);
  for (const lugarId of lugarIds) {
    await linkCaseLugar(client, casoId, lugarId);
  }
}

async function listCaseLugares(
  client: PoolClient,
  casoId: string,
): Promise<string[]> {
  const result = await client.query(
    `select lugar_id::text as id from core.caso_lugares where caso_id = $1 order by 1`,
    [casoId],
  );
  return result.rows.map((row) => String(row.id));
}

async function replaceCaseRegions(
  client: PoolClient,
  casoId: string,
  regions: RegionRow[],
): Promise<void> {
  await client.query(`delete from core.caso_regiones where caso_id = $1`, [
    casoId,
  ]);
  for (let index = 0; index < regions.length; index += 1) {
    await client.query(
      `insert into core.caso_regiones (caso_id, region_id, es_principal)
       values ($1, $2, $3)`,
      [casoId, regions[index].id, index === 0],
    );
  }
}

function insertSql(
  table: string,
  fields: SqlField[],
): { sql: string; params: unknown[] } {
  const params = fields.map((field) => field.value);
  const columns = fields.map((field) => field.column).join(", ");
  const values = fields
    .map(
      (field, index) => `$${index + 1}${field.cast ? `::${field.cast}` : ""}`,
    )
    .join(", ");
  return {
    sql: `insert into ${table} (${columns}) values (${values}) returning *`,
    params,
  };
}

/**
 * El código lo emite el contador persistente de la base (`core.secuencia_codigo`
 * a través de `core.siguiente_codigo_caso`), que es atómico: dos altas
 * simultáneas reciben números distintos. Se conserva el savepoint para que un
 * 23505 inesperado no aborte toda la transacción.
 */
async function insertCaseRow(
  client: PoolClient,
  subsectorId: number | null,
  tematicaId: number | null,
  build: (codigo: string) => SqlField[],
): Promise<Record<string, any>> {
  let retried = false;
  for (;;) {
    await client.query("savepoint caso_insert");
    try {
      const coded = await client.query<{ codigo: string }>(
        `select core.siguiente_codigo_caso($1::int, $2::int) as codigo`,
        [subsectorId, tematicaId],
      );
      const codigo = coded.rows[0].codigo;
      const { sql, params } = insertSql("core.casos", build(codigo));
      const result = await client.query(sql, params);
      await client.query("release savepoint caso_insert");
      return result.rows[0];
    } catch (error) {
      if (!retried && (error as { code?: string }).code === "23505") {
        retried = true;
        await client.query("rollback to savepoint caso_insert");
        continue;
      }
      throw error;
    }
  }
}

export async function createCase(
  client: PoolClient,
  session: WriteSession,
  body: Record<string, unknown>,
): Promise<CaseDetail> {
  rechazarAlcanceManual(body);

  const title = requiredText(
    readField(body, ["titulo", "nombreCaso", "nombre_caso"]).value,
    MAX_TITLE_LENGTH,
  );
  const regionNames = readRegionNames(body, true);
  if (!regionNames) invalid();
  const regions = await resolveRegions(client, regionNames);

  // El código del caso se compone con estos dos catálogos, así que se resuelven
  // antes de construir las columnas.
  //
  // `core.casos.tematica_id` es anulable (migración 0003): omitir la temática
  // guarda NULL y `core.siguiente_codigo_caso` emite el sufijo `GEN`
  // (`core.codigo_tematica(NULL) = 'GEN'`). No se siembra un «sin clasificar»
  // en el catálogo: el código del caso es inmutable y quedaría marcado para
  // siempre.
  const tematica = readField(body, ["tematica"]);
  const tematicaId = await resolveOptionalCatalog(
    client,
    "tematica",
    tematica.value,
  );
  // Naturaleza declarada: opcional. Omitirla guarda NULL («sin declarar»), que
  // es un estado legítimo y no un valor por defecto.

  const subsectorId = await resolveCatalogOrDefault(
    client,
    "subsector",
    readField(body, ["subsector"]).value,
    "Sector-01",
  );

  const riesgoRaw = readField(body, ["riesgo"]).value;
  const riesgoAlto =
    typeof riesgoRaw === "string" && normalizarClave(riesgoRaw) === "alto";

  const fields: SqlField[] = [
    { column: "nombre_caso", value: title },
    { column: "region_principal_id", value: regions[0]?.id ?? null },
    {
      column: "nivel_riesgo_id",
      value: await resolveCatalogOrDefault(
        client,
        "riesgo",
        riesgoRaw,
        "Bajo",
      ),
    },
    // Regla RF-03: un caso con riesgo Alto se marca automáticamente como
    // priorizado, sin tocar los demás campos.
    ...(riesgoAlto ? [{ column: "priorizado", value: true }] : []),
    { column: "tematica_id", value: tematicaId },
    { column: "subsector_id", value: subsectorId },
    {
      column: "unidad_responsable_id",
      value: await resolveCatalogOrDefault(
        client,
        "unidadResponsable",
        readField(body, ["unidadResponsable", "unidad"]).value,
        "OAIPCS",
      ),
    },
  ];

  const resumen = readField(body, [
    "resumenEjecutivo",
    "resumen_ejecutivo",
    "resumen",
  ]);
  if (resumen.present) {
    fields.push({
      column: "resumen_ejecutivo",
      value: text(resumen.value, MAX_TEXT_LENGTH, false),
    });
  }

  const descripcion = readField(body, [
    "descripcionRiesgo",
    "descripcion_riesgo",
  ]);
  if (descripcion.present) {
    fields.push({
      column: "descripcion_riesgo",
      value: text(descripcion.value, MAX_TEXT_LENGTH, false),
    });
  }

  const avance = readField(body, ["pctAvance", "pct_avance", "avance"]);
  if (avance.present) {
    fields.push({
      column: "pct_avance",
      value: avance.value === null ? null : numericIn(avance.value, 0, 100),
    });
  }

  const inicio = readField(body, ["fechaInicio", "fecha_inicio"]);
  if (inicio.present)
    fields.push({ column: "fecha_inicio", value: dateOnly(inicio.value) });

  const cierre = readField(body, ["fechaCierre", "fecha_cierre"]);
  if (cierre.present)
    fields.push({ column: "fecha_cierre", value: dateOnly(cierre.value) });

  const estado = readField(body, ["estado"]);
  if (estado.present && estado.value !== null) {
    fields.push({
      column: "estado_id",
      value: await resolveCatalog(client, "estado", estado.value),
    });
  }

  const prioridad = readField(body, ["prioridad"]);
  if (prioridad.present && prioridad.value !== null) {
    fields.push({
      column: "prioridad_id",
      value: await resolveCatalog(client, "prioridad", prioridad.value),
    });
  }

  const conflicto = readField(body, ["nivelConflicto", "nivel_conflicto"]);
  if (conflicto.present && conflicto.value !== null) {
    fields.push({
      column: "nivel_conflicto_id",
      value: await resolveCatalog(client, "nivelConflicto", conflicto.value),
    });
  }

  const ciclo = readField(body, ["ciclo"]);
  if (ciclo.present && ciclo.value !== null) {
    fields.push({
      column: "ciclo_intervencion_id",
      value: await resolveCatalog(client, "ciclo", ciclo.value),
    });
  }

  const origen = readField(body, ["origenDato", "origen_dato"]);
  if (origen.present && origen.value !== null) {
    fields.push({ column: "origen_dato", value: origenValue(origen.value) });
  }

  // Ubicación del caso. El distrito es del catálogo INEI y el lugar es un punto
  // operativo dentro de un distrito (Matarani es puerto de Islay): se guardan en
  // columnas distintas para no confundir un puerto con un distrito.
  const distrito = readField(body, [
    "distritoPrincipalId",
    "distrito_principal_id",
    "distritoId",
    "distrito_id",
  ]);
  if (distrito.present && distrito.value !== null) {
    fields.push({
      column: "distrito_principal_id",
      value: await resolveDistritoId(client, distrito.value),
    });
  }

  const lugar = readLugarIds(body);
  const lugarIds = lugar.present
    ? await resolveLugarIds(client, lugar.values)
    : null;

  const row = await insertCaseRow(client, subsectorId, tematicaId, (codigo) => [
    { column: "codigo_caso", value: codigo },
    ...fields,
  ]);

  await replaceCaseRegions(client, String(row.id), regions);
  if (lugarIds) await replaceCaseLugares(client, String(row.id), lugarIds);

  await auditChange(client, {
    tabla: "core.casos",
    registroId: String(row.id),
    accion: "INSERT",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: null,
    despues: {
      ...pick(row, CASE_WRITE_COLUMNS),
      regiones: regions.map((region) => region.nombre),
      ...(lugarIds ? { lugares: lugarIds } : {}),
    },
  });

  const detail = await getCaseByCode(client, String(row.codigo_caso));
  if (!detail) {
    throw new ApiError(
      500,
      "No se pudo leer el caso creado.",
      "READ_BACK_FAILED",
    );
  }
  return detail;
}

export async function updateCase(
  client: PoolClient,
  session: WriteSession,
  code: string,
  body: Record<string, unknown>,
): Promise<CaseDetail> {
  rechazarAlcanceManual(body);

  const current = await client.query(
    `select * from core.casos where codigo_caso = $1`,
    [code],
  );
  const row = current.rows[0];
  if (!row) throw new ApiError(404, "El caso no existe.", "NOT_FOUND");

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast?: string) => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast ? `::${cast}` : ""}`);
  };

  const title = readField(body, ["titulo", "nombreCaso", "nombre_caso"]);
  if (title.present)
    add("nombre_caso", requiredText(title.value, MAX_TITLE_LENGTH));

  const resumen = readField(body, [
    "resumenEjecutivo",
    "resumen_ejecutivo",
    "resumen",
  ]);
  if (resumen.present)
    add("resumen_ejecutivo", text(resumen.value, MAX_TEXT_LENGTH, false));


  const descripcion = readField(body, [
    "descripcionRiesgo",
    "descripcion_riesgo",
  ]);
  if (descripcion.present)
    add("descripcion_riesgo", text(descripcion.value, MAX_TEXT_LENGTH, false));

  // Sectorista: `null` limpia la asignación. Se valida contra usuarios activos
  // con rol `sectorista` antes de escribir la columna.
  const sectorista = readField(body, [
    "sectoristaId",
    "sectorista_usuario_id",
    "puntoFocalUsuarioId",
    "punto_focal_usuario_id",
  ]);
  if (sectorista.present) {
    add(
      "punto_focal_usuario_id",
      await resolveSectoristaId(client, sectorista.value),
    );
  }

  const avance = readField(body, ["pctAvance", "pct_avance", "avance"]);
  if (avance.present) {
    add(
      "pct_avance",
      avance.value === null ? null : numericIn(avance.value, 0, 100),
    );
  }

  const inicio = readField(body, ["fechaInicio", "fecha_inicio"]);
  if (inicio.present) add("fecha_inicio", dateOnly(inicio.value));

  const cierre = readField(body, ["fechaCierre", "fecha_cierre"]);
  if (cierre.present) add("fecha_cierre", dateOnly(cierre.value));

  // Columnas NOT NULL: un null explícito es un dato inválido, no un borrado.
  const estado = readField(body, ["estado"]);
  if (estado.present) {
    add("estado_id", await catalogValue(client, "estado", estado.value));
  }

  const riesgo = readField(body, ["riesgo"]);
  if (riesgo.present) {
    add("nivel_riesgo_id", await catalogValue(client, "riesgo", riesgo.value));
    // Regla RF-03: si el riesgo pasa a Alto, el caso queda priorizado. No se
    // pisa un `priorizado` explícito enviado en el mismo PATCH.
    if (
      typeof riesgo.value === "string" &&
      normalizarClave(riesgo.value) === "alto" &&
      !readField(body, ["priorizado"]).present
    ) {
      add("priorizado", true);
    }
  }

  const tematica = readField(body, ["tematica"]);
  if (tematica.present) {
    add(
      "tematica_id",
      await resolveOptionalCatalog(client, "tematica", tematica.value),
    );
  }

  const subsector = readField(body, ["subsector"]);
  if (subsector.present) {
    add(
      "subsector_id",
      await catalogValue(client, "subsector", subsector.value),
    );
  }

  const unidad = readField(body, ["unidadResponsable", "unidad"]);
  if (unidad.present) {
    add(
      "unidad_responsable_id",
      await catalogValue(client, "unidadResponsable", unidad.value),
    );
  }

  // Columnas anulables: null limpia la relación.
  const prioridad = readField(body, ["prioridad"]);
  if (prioridad.present) {
    add(
      "prioridad_id",
      prioridad.value === null
        ? null
        : await resolveCatalog(client, "prioridad", prioridad.value),
    );
  }

  const conflicto = readField(body, ["nivelConflicto", "nivel_conflicto"]);
  if (conflicto.present) {
    add(
      "nivel_conflicto_id",
      conflicto.value === null
        ? null
        : await resolveCatalog(client, "nivelConflicto", conflicto.value),
    );
  }

  const ciclo = readField(body, ["ciclo"]);
  if (ciclo.present) {
    add(
      "ciclo_intervencion_id",
      ciclo.value === null
        ? null
        : await resolveCatalog(client, "ciclo", ciclo.value),
    );
  }

  const origen = readField(body, ["origenDato", "origen_dato"]);
  if (origen.present) add("origen_dato", origenValue(origen.value));

  // Ubicación: `null` limpia la relación, igual que `prioridad` o `ciclo`.
  const distrito = readField(body, [
    "distritoPrincipalId",
    "distrito_principal_id",
    "distritoId",
    "distrito_id",
  ]);
  if (distrito.present) {
    add(
      "distrito_principal_id",
      distrito.value === null
        ? null
        : await resolveDistritoId(client, distrito.value),
    );
  }

  const lugares = readLugarIds(body);
  let lugarIds: string[] | null = null;
  let previousLugares: string[] = [];
  if (lugares.present) {
    previousLugares = await listCaseLugares(client, String(row.id));
    lugarIds = await resolveLugarIds(client, lugares.values);
  }

  const regionNames = readRegionNames(body, false);
  let regions: RegionRow[] | null = null;
  let previousRegions: string[] = [];
  if (regionNames) {
    const previous = await client.query(
      `select rg.nombre
         from core.caso_regiones cr
         join core.regiones rg on rg.id = cr.region_id
        where cr.caso_id = $1
        order by cr.es_principal desc, rg.nombre`,
      [row.id],
    );
    previousRegions = previous.rows.map((item) => String(item.nombre));
    regions = await resolveRegions(client, regionNames);
    add("region_principal_id", regions[0]?.id ?? null);
  }

  // «Priorizado» es una decisión de la Dirección OAIPCS (migración 76). Se corta
  // antes de escribir: si el rol no pertenece al conjunto, se responde 403 en vez
  // de ignorar el campo en silencio, porque el cliente creería que se guardó.
  const priorizado = readField(body, ["priorizado"]);
  if (priorizado.present) {
    if (!ROLES_PRIORIZADO.has(session.rolCodigo)) {
      throw new ApiError(
        403,
        "Sólo la Dirección OAIPCS puede marcar un caso como priorizado.",
        "SIN_PERMISO_PRIORIZAR",
      );
    }
    add("priorizado", booleanEstricto(priorizado.value, "priorizado"));
  }

  if (sets.length === 0) invalid();
  sets.push("fecha_ultima_actualizacion = now()");
  params.push(row.id);

  const updated = await client.query(
    `update core.casos set ${sets.join(", ")} where id = $${params.length} returning *`,
    params,
  );
  const updatedRow = updated.rows[0];
  if (!updatedRow) throw new ApiError(404, "El caso no existe.", "NOT_FOUND");

  if (regions) await replaceCaseRegions(client, String(row.id), regions);
  if (lugarIds) await replaceCaseLugares(client, String(row.id), lugarIds);

  const antes: Record<string, unknown> = pick(row, CASE_WRITE_COLUMNS);
  const despues: Record<string, unknown> = pick(updatedRow, CASE_WRITE_COLUMNS);
  if (regions) {
    antes.regiones = previousRegions;
    despues.regiones = regions.map((region) => region.nombre);
  }
  if (lugarIds) {
    antes.lugares = previousLugares;
    despues.lugares = lugarIds;
  }

  await auditChange(client, {
    tabla: "core.casos",
    registroId: String(row.id),
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes,
    despues,
  });

  const detail = await getCaseByCode(client, String(updatedRow.codigo_caso));
  if (!detail) {
    throw new ApiError(
      500,
      "No se pudo leer el caso actualizado.",
      "READ_BACK_FAILED",
    );
  }
  return detail;
}

export async function anularCase(
  client: PoolClient,
  session: WriteSession,
  code: string,
  motivo?: string,
): Promise<{ anulacionId: string }> {
  const razon = normalizarMotivo(motivo);

  const current = await client.query(
    `select * from core.casos where codigo_caso = $1`,
    [code],
  );
  const row = current.rows[0];
  if (!row) throw new ApiError(404, "El caso no existe.", "NOT_FOUND");

  const result = await client.query<{ data: { anulacionId?: string } }>(
    `select core.anular_caso($1::uuid, $2) as data`,
    [String(row.id), razon],
  );
  const anulacionId = result.rows[0]?.data?.anulacionId;
  if (!anulacionId) {
    throw new ApiError(500, "No se pudo anular el caso.", "ANULAR_FAILED");
  }

  const after = await client.query<{ anulado_en: unknown }>(
    `select anulado_en from core.casos where id = $1::uuid`,
    [String(row.id)],
  );

  await auditChange(client, {
    tabla: "core.casos",
    registroId: String(row.id),
    accion: "DELETE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: pick(row, CASE_WRITE_COLUMNS),
    despues: { anuladoEn: after.rows[0]?.anulado_en ?? null, motivo: razon },
  });

  return { anulacionId: String(anulacionId) };
}

export async function deleteCase(
  client: PoolClient,
  session: WriteSession,
  code: string,
  motivo?: string,
): Promise<void> {
  await anularCase(client, session, code, motivo);
}

export async function restoreCase(
  client: PoolClient,
  code: string,
): Promise<void> {
  const current = await client.query(
    `select id from core.casos where codigo_caso = $1`,
    [code],
  );
  const row = current.rows[0];
  if (!row) throw new ApiError(404, "El caso no existe.", "NOT_FOUND");

  await client.query(`select core.restaurar_caso($1::uuid)`, [String(row.id)]);
}

/* ------------------------------------------------------------------------- *
 * Nudos críticos, duplicados, matriz demandas–intervenciones y actores
 * (soportes del 2026-11-24)
 *
 * Reglas comunes de este bloque:
 *  · El dato ausente se declara, no se estima. Un cero es un recuento real;
 *    una dimensión sin vínculo en el esquema devuelve `null` y su declaración.
 *  · Las migraciones 41–49 pueden no estar aplicadas en la base viva. Cada
 *    lectura comprueba el esquema antes de consultarlo (`presenciaSoportes`)
 *    y, si falta una pieza imprescindible, responde 503 `ESQUEMA_PENDIENTE`.
 *  · No se borra nada: la baja de actores es lógica y los nudos anulados se
 *    excluyen por `anulado_en`.
 * ------------------------------------------------------------------------- */

type PresenciaSoportes = {
  nudos: boolean;
  duplicados: boolean;
  compromisoDemanda: boolean;
  compromisoReunion: boolean;
  demandaAlerta: boolean;
  demandaDocumento: boolean;
  demandaTematica: boolean;
  hitosAnulado: boolean;
  actores: boolean;
  actoresRol: boolean;
  actoresVigencia: boolean;
  actoresBaja: boolean;
  actoresRegion: boolean;
  actoresAgenda: boolean;
  /** `institucion_sesion` / `cargo_sesion` (migración 97). */
  actoresSesion: boolean;
  /** `core.actores.priorizado_origen` (migración 99). */
  actoresPriorizadoOrigen: boolean;
  actoresPosicionObligatoria: boolean;
  actoresInfluenciaObligatoria: boolean;
};

const MENSAJE_ESQUEMA_SOPORTES =
  "El soporte todavía no está disponible: falta aplicar migraciones en la base de datos.";

function errorSoportePendiente(faltantes: readonly string[]): ApiError {
  return new ApiError(
    503,
    `${MENSAJE_ESQUEMA_SOPORTES} Falta: ${faltantes.join(", ")}.`,
    "ESQUEMA_PENDIENTE",
  );
}

async function presenciaSoportes(
  client: PoolClient,
): Promise<PresenciaSoportes> {
  const result = await client.query<{
    nudos: boolean;
    duplicados: boolean;
    compromiso_demanda: boolean;
    compromiso_reunion: boolean;
    demanda_alerta: boolean;
    demanda_documento: boolean;
    demanda_tematica: boolean;
    hitos_anulado: boolean;
    actores: boolean;
    actores_rol: boolean;
    actores_vigencia: boolean;
    actores_baja: boolean;
    actores_region: boolean;
    actores_agenda: boolean;
    actores_sesion: boolean;
    actores_priorizado_origen: boolean;
    actores_posicion_obligatoria: boolean;
    actores_influencia_obligatoria: boolean;
  }>(`
    select to_regclass('core.caso_nudo_critico') is not null as nudos,
           to_regclass('core.caso_duplicado_descartado') is not null as duplicados,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'compromisos'
                and column_name = 'demanda_id'
           ) as compromiso_demanda,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'compromisos'
                and column_name = 'reunion_id'
           ) as compromiso_reunion,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'demandas'
                and column_name = 'alerta_id'
           ) as demanda_alerta,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'demandas'
                and column_name = 'documento_origen_id'
           ) as demanda_documento,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'demandas'
                and column_name = 'tematica_id'
           ) as demanda_tematica,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'hitos_compromiso'
                and column_name = 'anulado_en'
           ) as hitos_anulado,
           to_regclass('core.casos_actores') is not null as actores,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'rol_en_caso'
           ) as actores_rol,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'vigente_desde'
           ) as actores_vigencia,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'anulado_en'
           ) as actores_baja,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'region'
           ) as actores_region,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'agenda'
           ) as actores_agenda,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'institucion_sesion'
           ) as actores_sesion,
           exists (
             select 1 from information_schema.columns
              where table_schema = 'core' and table_name = 'actores'
                and column_name = 'priorizado_origen'
           ) as actores_priorizado_origen,
           coalesce((
             select is_nullable = 'NO' from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'posicion'
           ), false) as actores_posicion_obligatoria,
           coalesce((
             select is_nullable = 'NO' from information_schema.columns
              where table_schema = 'core' and table_name = 'casos_actores'
                and column_name = 'nivel_influencia'
           ), false) as actores_influencia_obligatoria
  `);

  const row = result.rows[0];
  return {
    nudos: row?.nudos === true,
    duplicados: row?.duplicados === true,
    compromisoDemanda: row?.compromiso_demanda === true,
    compromisoReunion: row?.compromiso_reunion === true,
    demandaAlerta: row?.demanda_alerta === true,
    demandaDocumento: row?.demanda_documento === true,
    demandaTematica: row?.demanda_tematica === true,
    hitosAnulado: row?.hitos_anulado === true,
    actores: row?.actores === true,
    actoresRol: row?.actores_rol === true,
    actoresVigencia: row?.actores_vigencia === true,
    actoresBaja: row?.actores_baja === true,
    actoresRegion: row?.actores_region === true,
    actoresAgenda: row?.actores_agenda === true,
    actoresSesion: row?.actores_sesion === true,
    actoresPriorizadoOrigen: row?.actores_priorizado_origen === true,
    actoresPosicionObligatoria: row?.actores_posicion_obligatoria === true,
    actoresInfluenciaObligatoria: row?.actores_influencia_obligatoria === true,
  };
}

async function casoPorCodigo(
  client: PoolClient,
  code: string,
): Promise<{ id: string; codigo: string; titulo: string }> {
  const result = await client.query(
    `select id, codigo_caso as codigo, nombre_caso as titulo
       from core.casos
      where codigo_caso = $1`,
    [code],
  );
  const row = result.rows[0];
  if (!row) throw new ApiError(404, "El caso no existe.", "NOT_FOUND");
  return {
    id: String(row.id),
    codigo: String(row.codigo),
    titulo: String(row.titulo ?? ""),
  };
}

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "set",
  "oct",
  "nov",
  "dic",
];

function partesFecha(iso: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Rótulo del periodo con la grafía del expediente:
 * «del 23 al 29 nov 2026» o «del 27 nov al 03 dic 2026» si cambia el mes.
 * No calcula semanas: sólo rotula las fechas que declara la fuente.
 */
export function etiquetaPeriodo(desde: string, hasta: string): string {
  const a = partesFecha(desde);
  const b = partesFecha(hasta);
  if (!a || !b) return desde === hasta ? desde : `${desde} – ${hasta}`;

  const [anioA, mesA, diaA] = a;
  const [anioB, mesB, diaB] = b;
  const dia = (valor: number) => String(valor).padStart(2, "0");

  if (anioA === anioB && mesA === mesB) {
    return `del ${dia(diaA)} al ${dia(diaB)} ${MESES_CORTOS[mesA - 1]} ${anioA}`;
  }
  if (anioA === anioB) {
    return `del ${dia(diaA)} ${MESES_CORTOS[mesA - 1]} al ${dia(diaB)} ${MESES_CORTOS[mesB - 1]} ${anioA}`;
  }
  return `del ${dia(diaA)} ${MESES_CORTOS[mesA - 1]} ${anioA} al ${dia(diaB)} ${MESES_CORTOS[mesB - 1]} ${anioB}`;
}

/** Estados de trabajo del nudo: Registrado, En ejecución y Paralizado. */
const ESTADOS_NUDO_ABIERTO = new Set([
  "Registrado",
  "En ejecucion",
  "Paralizado",
]);

export type NudoCritico = {
  id: string;
  semanaDesde: string;
  semanaHasta: string;
  descripcion: string | null;
  seguimiento: string | null;
  estado: string | null;
  terminal: boolean;
  abierto: boolean;
  autor: string | null;
  autorTexto: string | null;
  origen: string;
  compromisoId: string | null;
  compromisoCodigo: string | null;
  creado: string | null;
};

export type SemanaNudos = {
  desde: string;
  hasta: string;
  etiqueta: string;
  nudos: NudoCritico[];
  conNudo: number;
  conSeguimiento: number;
  abiertos: number;
};

export type CaseNudosResult = {
  caso: { id: string; codigo: string; titulo: string };
  semanas: SemanaNudos[];
  cobertura: {
    semanas: number;
    filas: number;
    conNudo: number;
    conSeguimiento: number;
    abiertos: number;
    primera: string | null;
    ultima: string | null;
  };
  disponible: boolean;
  generadoEn: string;
};

const NUDO_SELECT = `
  n.id,
  to_char(n.semana_desde, 'YYYY-MM-DD') as semana_desde,
  to_char(n.semana_hasta, 'YYYY-MM-DD') as semana_hasta,
  n.descripcion,
  n.seguimiento,
  replace(eh.codigo, '_', ' ') as estado,
  coalesce(eh.es_terminal, false) as terminal,
  u.nombre as autor,
  n.autor_texto,
  n.origen_dato as origen,
  n.compromiso_id,
  cmp.codigo_compromiso as compromiso_codigo,
  to_char(n.created_at at time zone 'America/Lima', 'YYYY-MM-DD') as creado
`;

const NUDO_FROM = `
  from core.caso_nudo_critico n
  left join core.compromisos cmp on cmp.id = n.compromiso_id
  left join core.cat_estados_hito eh on eh.id = n.estado_id
  left join core.usuarios u on u.id = n.autor_usuario_id
`;

function mapNudo(row: Record<string, unknown>): NudoCritico {
  const estado = (row.estado as string | null) ?? null;
  // `replace(codigo, '_', ' ')` deja «En ejecucion» sin tilde: la BD guarda
  // el código, no la etiqueta. Se declara abierto con la misma grafía.
  return {
    id: String(row.id),
    semanaDesde: String(row.semana_desde),
    semanaHasta: String(row.semana_hasta),
    descripcion: (row.descripcion as string | null) ?? null,
    seguimiento: (row.seguimiento as string | null) ?? null,
    estado,
    terminal: row.terminal === true,
    abierto: estado !== null && ESTADOS_NUDO_ABIERTO.has(estado),
    autor: (row.autor as string | null) ?? null,
    autorTexto: (row.autor_texto as string | null) ?? null,
    origen: String(row.origen ?? "sin declarar"),
    compromisoId: row.compromiso_id ? String(row.compromiso_id) : null,
    compromisoCodigo: (row.compromiso_codigo as string | null) ?? null,
    creado: (row.creado as string | null) ?? null,
  };
}

/**
 * «Nudos de la semana» del expediente: todas las semanas registradas, en
 * orden descendente, agrupadas por el periodo real que declara la fuente.
 * Un nudo sin descripción o sin seguimiento se conserva como par descuadrado.
 */
export async function listCaseNudos(
  client: PoolClient,
  code: string,
): Promise<CaseNudosResult> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);
  if (!presencia.nudos) {
    throw errorSoportePendiente(["core.caso_nudo_critico (migración 41)"]);
  }

  const result = await client.query(
    `select ${NUDO_SELECT}
     ${NUDO_FROM}
      where n.caso_id = $1
        and n.anulado_en is null
      order by n.semana_desde desc, n.created_at`,
    [caso.id],
  );

  const porSemana = new Map<string, SemanaNudos>();
  for (const row of result.rows) {
    const nudo = mapNudo(row);
    const clave = `${nudo.semanaDesde}|${nudo.semanaHasta}`;
    let semana = porSemana.get(clave);
    if (!semana) {
      semana = {
        desde: nudo.semanaDesde,
        hasta: nudo.semanaHasta,
        etiqueta: etiquetaPeriodo(nudo.semanaDesde, nudo.semanaHasta),
        nudos: [],
        conNudo: 0,
        conSeguimiento: 0,
        abiertos: 0,
      };
      porSemana.set(clave, semana);
    }
    semana.nudos.push(nudo);
    if (nudo.descripcion) semana.conNudo += 1;
    if (nudo.seguimiento) semana.conSeguimiento += 1;
    if (nudo.abierto) semana.abiertos += 1;
  }

  const semanas = [...porSemana.values()];
  // Se cuentan semanas con al menos una fila con cada mitad, como pide el
  // encabezado de cobertura del expediente («8 semanas · 5 con nudo · 6 con
  // seguimiento»). No son promedios ni estimaciones.
  const conNudo = semanas.filter((semana) => semana.conNudo > 0).length;
  const conSeguimiento = semanas.filter(
    (semana) => semana.conSeguimiento > 0,
  ).length;

  return {
    caso,
    semanas,
    cobertura: {
      semanas: semanas.length,
      filas: result.rows.length,
      conNudo,
      conSeguimiento,
      abiertos: semanas.reduce((total, semana) => total + semana.abiertos, 0),
      primera: semanas.length > 0 ? semanas[semanas.length - 1].desde : null,
      ultima: semanas.length > 0 ? semanas[0].desde : null,
    },
    disponible: true,
    generadoEn: new Date().toISOString(),
  };
}

export type NudosSemanaItem = {
  casoId: string;
  codigo: string;
  titulo: string;
  region: string | null;
  nudos: NudoCritico[];
  abiertos: number;
};

export type NudosSemanaResult = {
  periodo: { desde: string; hasta: string; etiqueta: string };
  items: NudosSemanaItem[];
  filas: number;
  casosConNudo: number;
  casosConNudoAbierto: number;
  casosDelAmbito: number;
  periodoSinRegistro: boolean;
  generadoEn: string;
};

const FECHA_SIMPLE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Indicador «Casos con nudo abierto esta semana» para `/casos`. El periodo se
 * toma del parámetro `semana` (cualquier día) o, si falta, de la semana en
 * curso en America/Lima. Si no hay ninguna celda cargada se declara
 * `periodoSinRegistro`, nunca un cero sin contexto.
 */
export async function listNudosSemana(
  client: PoolClient,
  semana?: string,
): Promise<NudosSemanaResult> {
  const presencia = await presenciaSoportes(client);
  if (!presencia.nudos) {
    throw errorSoportePendiente(["core.caso_nudo_critico (migración 41)"]);
  }

  if (semana !== undefined && !FECHA_SIMPLE.test(semana)) {
    throw new ApiError(
      422,
      "La semana debe llegar como fecha AAAA-MM-DD.",
      "INVALID_INPUT",
    );
  }

  const periodoResult = await client.query<{ desde: string; hasta: string }>(
    `select to_char(
              date_trunc('week', coalesce($1::date, (now() at time zone 'America/Lima')::date))::date,
              'YYYY-MM-DD') as desde,
            to_char(
              date_trunc('week', coalesce($1::date, (now() at time zone 'America/Lima')::date))::date + 6,
              'YYYY-MM-DD') as hasta`,
    [semana ?? null],
  );
  const periodo = periodoResult.rows[0];
  if (!periodo) {
    throw new ApiError(500, "No se pudo resolver el periodo.", "PERIODO");
  }

  const [casos, filas] = await Promise.all([
    client.query<{ total: number }>(
      `select count(*)::int as total
         from core.casos
        where anulado_en is null
          and ${excluirCasosMesa()}`,
    ),
    client.query(
      `select ${NUDO_SELECT},
              c.id::text as caso_id,
              c.codigo_caso as codigo,
              c.nombre_caso as titulo,
              coalesce(reg.nombre, rp.nombre) as region
       ${NUDO_FROM}
        join core.casos c on c.id = n.caso_id
        left join core.regiones rp on rp.id = c.region_principal_id
        left join lateral (
          select rg.nombre
            from core.caso_regiones cr
            join core.regiones rg on rg.id = cr.region_id
           where cr.caso_id = c.id
           order by cr.es_principal desc, rg.nombre
           limit 1
        ) reg on true
        where n.anulado_en is null
          and c.anulado_en is null
          and n.semana_desde <= $2::date
          and n.semana_hasta >= $1::date
        order by c.codigo_caso, n.semana_desde desc, n.created_at`,
      [periodo.desde, periodo.hasta],
    ),
  ]);

  const porCaso = new Map<string, NudosSemanaItem>();
  for (const row of filas.rows) {
    const nudo = mapNudo(row);
    const casoId = String(row.caso_id);
    let item = porCaso.get(casoId);
    if (!item) {
      item = {
        casoId,
        codigo: String(row.codigo),
        titulo: String(row.titulo ?? ""),
        region: (row.region as string | null) ?? null,
        nudos: [],
        abiertos: 0,
      };
      porCaso.set(casoId, item);
    }
    item.nudos.push(nudo);
    if (nudo.abierto) item.abiertos += 1;
  }

  const items = [...porCaso.values()];

  return {
    periodo: {
      desde: periodo.desde,
      hasta: periodo.hasta,
      etiqueta: etiquetaPeriodo(periodo.desde, periodo.hasta),
    },
    items,
    filas: filas.rows.length,
    casosConNudo: items.length,
    casosConNudoAbierto: items.filter((item) => item.abiertos > 0).length,
    casosDelAmbito: casos.rows[0]?.total ?? 0,
    periodoSinRegistro: filas.rows.length === 0,
    generadoEn: new Date().toISOString(),
  };
}

export type CriterioDuplicado =
  "titulo" | "distrito" | "organizacion" | "demanda";

export type DuplicadoCandidato = {
  id: string;
  codigo: string;
  titulo: string;
  estado: string | null;
  distrito: string | null;
  coincidencias: CriterioDuplicado[];
  similitudTitulo: number;
  tokensCompartidos: number;
};

export type BusquedaDuplicados = {
  titulo: string;
  distritoId?: number;
  organizacion?: string;
  demanda?: string;
  caso?: string;
};

export type DuplicadosResult = {
  criterios: {
    titulo: string;
    distritoId: number | null;
    organizacion: string | null;
    demanda: string | null;
    caso: string | null;
  };
  candidatos: DuplicadoCandidato[];
  descartesConsiderados: number;
  descartesDisponibles: boolean;
  generadoEn: string;
};

/**
 * Posibles duplicados de un caso antes de registrarlo. Compara título
 * (solapamiento de palabras de 4+ letras), distrito principal, organización
 * del caso (actor con ficha en `core.organizaciones`) y texto de demandas.
 * Devuelve los motivos que coincidieron; nunca decide ni borra.
 */
export async function buscarDuplicados(
  client: PoolClient,
  busqueda: BusquedaDuplicados,
): Promise<DuplicadosResult> {
  const titulo = busqueda.titulo.trim();
  if (!titulo) {
    throw new ApiError(
      422,
      "El título es obligatorio para buscar duplicados.",
      "INVALID_INPUT",
    );
  }

  const presencia = await presenciaSoportes(client);
  const distritoId =
    typeof busqueda.distritoId === "number" &&
    Number.isInteger(busqueda.distritoId)
      ? busqueda.distritoId
      : null;
  const organizacion = busqueda.organizacion?.trim() || null;
  const demanda = busqueda.demanda?.trim() || null;
  const caso = busqueda.caso?.trim() || null;

  let autoId: string | null = null;
  let descartesConsiderados = 0;
  if (caso) {
    const propio = await client.query(
      `select id from core.casos where codigo_caso = $1`,
      [caso],
    );
    autoId = propio.rows[0]?.id ? String(propio.rows[0].id) : null;
  }

  const descartes = presencia.duplicados && autoId !== null;
  const params: unknown[] = [titulo, distritoId, organizacion, demanda, caso];
  let filtroDescartes = "";
  if (descartes) {
    params.push(autoId);
    filtroDescartes = `and not exists (
         select 1 from core.caso_duplicado_descartado x
          where (x.caso_a_id = $6::uuid and x.caso_b_id = c.id)
             or (x.caso_b_id = $6::uuid and x.caso_a_id = c.id)
       )`;
  }

  const result = await client.query(
    `with p as (
       select core.normalizar_ref($1::text) as titulo,
              $2::int as distrito_id,
              nullif(core.normalizar_ref($3::text), '') as organizacion,
              nullif(core.normalizar_ref($4::text), '') as demanda
     ),
     t as (
       select coalesce(
                array(
                  select distinct tok
                    from unnest(regexp_split_to_array((select titulo from p), '[[:space:]]+')) as tok
                   where char_length(tok) >= 4
                ),
                '{}'::text[]
              ) as arr
     ),
     cand as (
       select c.id,
              c.codigo_caso as codigo,
              c.nombre_caso as titulo,
              replace(ec.codigo, '_', ' ') as estado,
              dp.nombre as distrito,
              (core.normalizar_ref(c.nombre_caso) = (select titulo from p)) as titulo_exacto,
              (select count(*)::int
                 from (select unnest(regexp_split_to_array(coalesce(core.normalizar_ref(c.nombre_caso), ''), '[[:space:]]+'))
                       intersect
                       select unnest((select arr from t))) x) as titulo_comun,
              (select count(*)::int from unnest((select arr from t))) as titulo_tokens,
              (c.distrito_principal_id is not null
               and c.distrito_principal_id = (select distrito_id from p)) as mismo_distrito,
              (select count(*)::int
                 from core.casos_actores ca
                 join core.actores a on a.actor_uid = ca.actor_id
                 join core.organizaciones o on o.actor_uid = ca.actor_id
                where ca.caso_id = c.id
                  and (select organizacion from p) is not null
                  and core.normalizar_ref(a.nombre_actual) like '%' || (select organizacion from p) || '%') as org_comun,
              (select count(*)::int
                 from core.demandas d
                where d.caso_id = c.id
                  and (select demanda from p) is not null
                  and core.normalizar_ref(
                        coalesce(d.descripcion_demanda, '') || ' ' ||
                        coalesce(d.problema_3p, '') || ' ' ||
                        coalesce(d.pedido_3p, '')
                      ) like '%' || (select demanda from p) || '%') as demanda_comun
         from core.casos c
         left join core.distritos dp on dp.id = c.distrito_principal_id
         left join core.cat_estados_caso ec on ec.id = c.estado_id
        where c.anulado_en is null
          and ($5::text is null or c.codigo_caso <> $5::text)
          ${filtroDescartes}
     )
     select *
       from cand
      where titulo_exacto
         or titulo_comun >= 2
         or mismo_distrito
         or org_comun > 0
         or demanda_comun > 0
      order by titulo_exacto desc, titulo_comun desc, mismo_distrito desc,
               org_comun desc, demanda_comun desc, codigo
      limit 15`,
    params,
  );

  if (descartes) {
    const cuenta = await client.query<{ total: number }>(
      `select count(*)::int as total
         from core.caso_duplicado_descartado
        where caso_a_id = $1::uuid or caso_b_id = $1::uuid`,
      [autoId],
    );
    descartesConsiderados = cuenta.rows[0]?.total ?? 0;
  }

  const candidatos: DuplicadoCandidato[] = result.rows.map((row) => {
    const comunes = Number(row.titulo_comun) || 0;
    const tokens = Number(row.titulo_tokens) || 0;
    const exacto = row.titulo_exacto === true;
    const coincidencias: CriterioDuplicado[] = [];
    if (exacto || comunes >= 2) coincidencias.push("titulo");
    if (row.mismo_distrito === true) coincidencias.push("distrito");
    if ((Number(row.org_comun) || 0) > 0) coincidencias.push("organizacion");
    if ((Number(row.demanda_comun) || 0) > 0) coincidencias.push("demanda");

    return {
      id: String(row.id),
      codigo: String(row.codigo),
      titulo: String(row.titulo ?? ""),
      estado: (row.estado as string | null) ?? null,
      distrito: (row.distrito as string | null) ?? null,
      coincidencias,
      similitudTitulo: exacto
        ? 1
        : tokens > 0
          ? Math.min(1, comunes / tokens)
          : 0,
      tokensCompartidos: comunes,
    };
  });

  return {
    criterios: {
      titulo,
      distritoId,
      organizacion,
      demanda,
      caso,
    },
    candidatos,
    descartesConsiderados,
    descartesDisponibles: presencia.duplicados,
    generadoEn: new Date().toISOString(),
  };
}

export type DescarteDuplicado = {
  casoA: string;
  casoB: string;
  motivo: string;
};

export type DescarteDuplicadoResult = {
  id: string;
  casoA: { id: string; codigo: string };
  casoB: { id: string; codigo: string };
  motivo: string;
  descartadoPor: string;
  creadoEn: string;
};

/**
 * Registra que dos casos no son duplicados. No borra ni fusiona nada: deja la
 * constancia para que el aviso deje de repetirse. La pareja se ordena por id
 * porque la tabla exige `caso_a_id <> caso_b_id` y `UNIQUE (a, b)`.
 */
export async function descartarDuplicado(
  client: PoolClient,
  session: WriteSession,
  descarte: DescarteDuplicado,
): Promise<DescarteDuplicadoResult> {
  const presencia = await presenciaSoportes(client);
  if (!presencia.duplicados) {
    throw new ApiError(
      503,
      `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.caso_duplicado_descartado (migración 49).`,
      "MIGRACION_PENDIENTE",
    );
  }

  const motivo = descarte.motivo.trim();
  if (!motivo) {
    throw new ApiError(
      400,
      "El motivo del descarte es obligatorio.",
      "MOTIVO_REQUERIDO",
    );
  }

  const resolver = async (valor: string) => {
    const result = await client.query(
      `select id, codigo_caso as codigo
         from core.casos
        where codigo_caso = $1 or id::text = $1`,
      [valor],
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiError(404, `El caso «${valor}» no existe.`, "NOT_FOUND");
    }
    return { id: String(row.id), codigo: String(row.codigo) };
  };

  const [a, b] = await Promise.all([
    resolver(descarte.casoA),
    resolver(descarte.casoB),
  ]);
  if (a.id === b.id) {
    throw new ApiError(
      422,
      "Un caso no puede descartarse como duplicado de sí mismo.",
      "INVALID_INPUT",
    );
  }

  const [primero, segundo] = [a, b].sort((x, y) => (x.id < y.id ? -1 : 1));
  const result = await client.query(
    `insert into core.caso_duplicado_descartado
       (caso_a_id, caso_b_id, motivo, descartado_por)
     values ($1::uuid, $2::uuid, $3, $4::uuid)
     on conflict (caso_a_id, caso_b_id) do update
        set motivo = excluded.motivo,
            descartado_por = excluded.descartado_por,
            created_at = now()
     returning id,
               to_char(created_at at time zone 'America/Lima', 'YYYY-MM-DD') as creado`,
    [primero.id, segundo.id, motivo.slice(0, 2000), session.usuarioId],
  );
  const row = result.rows[0];

  await auditChange(client, {
    tabla: "core.caso_duplicado_descartado",
    registroId: String(row.id),
    accion: "INSERT",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    despues: {
      casoA: primero.codigo,
      casoB: segundo.codigo,
      motivo,
    },
  });

  return {
    id: String(row.id),
    casoA: primero,
    casoB: segundo,
    motivo,
    descartadoPor: session.usuarioId,
    creadoEn: String(row.creado),
  };
}

/* ------------------------------------------------------------------------- *
 * Matriz demandas — intervenciones
 *
 * Una fila por demanda del caso y una columna por dimensión verificable en el
 * esquema. El vínculo se declara en la base, no se deduce:
 *   · compromisos ← core.compromisos.demanda_id
 *   · hitos       ← hitos de esos compromisos
 *   · reuniones   ← core.compromisos.reunion_id
 *   · nudos       ← core.caso_nudo_critico.compromiso_id
 *   · alertas     ← core.demandas.alerta_id
 *   · documentos  ← core.demandas.documento_origen_id
 *   · hechos      ← no existe vínculo declarado: la columna se declara vacía
 *
 * Toda la matriz se resuelve en dos sentencias (filas y totales del caso); no
 * hay consultas por demanda. Una dimensión sin columna en la base no se
 * rellena con ceros: devuelve `total: null` y su declaración.
 * ------------------------------------------------------------------------- */

export type MatrizDimensionClave =
  | "compromisos"
  | "hitos"
  | "reuniones"
  | "nudos"
  | "alertas"
  | "documentos"
  | "hechos";

export type MatrizDimension = {
  clave: MatrizDimensionClave;
  etiqueta: string;
  base: string;
  vinculoDeclarado: boolean;
  declaracion: string | null;
};

export type MatrizCelda = {
  total: number | null;
  declaracion: string | null;
};

export type MatrizFilaDemanda = {
  demandaId: string;
  numero: number;
  demanda: string;
  estado: string | null;
  tematica: string | null;
  fecha: string | null;
  celdas: Record<MatrizDimensionClave, MatrizCelda>;
  totalVinculado: number;
  sinVinculo: boolean;
};

export type MatrizTotales = {
  demandas: number;
  compromisos: number;
  hitos: number;
  reuniones: number;
  nudos: number | null;
  hechos: number;
};

export type MatrizDemandasIntervenciones = {
  caso: { id: string; codigo: string; titulo: string };
  columnas: MatrizDimension[];
  filas: MatrizFilaDemanda[];
  totales: MatrizTotales;
  sumas: Record<MatrizDimensionClave, number | null>;
  demandasSinVinculo: number;
  sinDemandas: boolean;
  declaraciones: string[];
  generadoEn: string;
};

const DECLARACION_SIN_VINCULO = "Sin vínculo declarado";

export async function matrizDemandasIntervenciones(
  client: PoolClient,
  code: string,
): Promise<MatrizDemandasIntervenciones> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);

  const declaradaCompromiso = presencia.compromisoDemanda;
  const declaradaHito = presencia.compromisoDemanda;
  const declaradaReunion =
    presencia.compromisoDemanda && presencia.compromisoReunion;
  const declaradaNudo = presencia.compromisoDemanda && presencia.nudos;
  const declaradaAlerta = presencia.demandaAlerta;
  const declaradaDocumento = presencia.demandaDocumento;

  const columnas: MatrizDimension[] = [
    {
      clave: "compromisos",
      etiqueta: "Compromisos",
      base: "core.compromisos.demanda_id",
      vinculoDeclarado: declaradaCompromiso,
      declaracion: declaradaCompromiso ? null : DECLARACION_SIN_VINCULO,
    },
    {
      clave: "hitos",
      etiqueta: "Hitos",
      base: "hitos de los compromisos vinculados",
      vinculoDeclarado: declaradaHito,
      declaracion: declaradaHito ? null : DECLARACION_SIN_VINCULO,
    },
    {
      clave: "reuniones",
      etiqueta: "Reuniones",
      base: "core.compromisos.reunion_id",
      vinculoDeclarado: declaradaReunion,
      declaracion: declaradaReunion ? null : DECLARACION_SIN_VINCULO,
    },
    {
      clave: "nudos",
      etiqueta: "Nudos",
      base: "nudos de los compromisos vinculados",
      vinculoDeclarado: declaradaNudo,
      declaracion: declaradaNudo ? null : DECLARACION_SIN_VINCULO,
    },
    {
      clave: "alertas",
      etiqueta: "Alertas",
      base: "core.demandas.alerta_id",
      vinculoDeclarado: declaradaAlerta,
      declaracion: declaradaAlerta ? null : DECLARACION_SIN_VINCULO,
    },
    {
      clave: "documentos",
      etiqueta: "Documentos",
      base: "core.demandas.documento_origen_id",
      vinculoDeclarado: declaradaDocumento,
      declaracion: declaradaDocumento ? null : DECLARACION_SIN_VINCULO,
    },
    {
      clave: "hechos",
      etiqueta: "Hechos",
      base: "core.caso_cronologia",
      vinculoDeclarado: false,
      declaracion: DECLARACION_SIN_VINCULO,
    },
  ];

  const demandaIdExpr = declaradaCompromiso ? "c.demanda_id" : "null::uuid";
  const reunionExpr = declaradaReunion ? "c.reunion_id" : "null::uuid";
  const tematicaExpr = presencia.demandaTematica ? "te.nombre" : "null::text";
  const tematicaJoin = presencia.demandaTematica
    ? "left join core.cat_tematicas te on te.id = d.tematica_id"
    : "";
  const alertaExpr = declaradaAlerta ? "d.alerta_id" : "null::uuid";
  const documentoExpr = declaradaDocumento
    ? "d.documento_origen_id"
    : "null::uuid";
  const hitoAnulado = presencia.hitosAnulado ? "and h.anulado_en is null" : "";

  const ctes: string[] = [
    `caso as (
       select id, codigo_caso as codigo, nombre_caso as titulo
         from core.casos
        where codigo_caso = $1
     )`,
    `dem as (
       select d.id,
              coalesce(nullif(btrim(d.descripcion_demanda), ''), d.problema_3p) as demanda,
              replace(d.estado_atencion, '_', ' ') as estado,
              ${tematicaExpr} as tematica,
              to_char(d.fecha_registro, 'YYYY-MM-DD') as fecha,
              ${alertaExpr} as alerta_id,
              ${documentoExpr} as documento_id
         from core.demandas d
         join caso on caso.id = d.caso_id
         ${tematicaJoin}
        where d.anulado_en is null
     )`,
    `cmp as (
       select c.id, ${demandaIdExpr} as demanda_id, ${reunionExpr} as reunion_id
         from core.compromisos c
         join caso on caso.id = c.caso_id
        where c.anulado_en is null
     )`,
    `hit as (
       select h.id, h.compromiso_id
         from core.hitos_compromiso h
         join cmp on cmp.id = h.compromiso_id
        where true ${hitoAnulado}
     )`,
    `a_cmp as (
       select demanda_id, count(*)::int as total
         from cmp
        where demanda_id is not null
        group by demanda_id
     )`,
    `a_hit as (
       select cmp.demanda_id, count(*)::int as total
         from hit
         join cmp on cmp.id = hit.compromiso_id
        where cmp.demanda_id is not null
        group by cmp.demanda_id
     )`,
  ];

  if (declaradaNudo) {
    ctes.push(`nud as (
       select n.id, n.compromiso_id
         from core.caso_nudo_critico n
         join cmp on cmp.id = n.compromiso_id
        where n.anulado_en is null
     )`);
    ctes.push(`a_nud as (
       select cmp.demanda_id, count(*)::int as total
         from nud
         join cmp on cmp.id = nud.compromiso_id
        where cmp.demanda_id is not null
        group by cmp.demanda_id
     )`);
  }
  if (declaradaReunion) {
    ctes.push(`a_reun as (
       select demanda_id, count(distinct reunion_id)::int as total
         from cmp
        where demanda_id is not null and reunion_id is not null
        group by demanda_id
     )`);
  }

  const joins: string[] = [
    "left join a_cmp on a_cmp.demanda_id = dem.id",
    "left join a_hit on a_hit.demanda_id = dem.id",
  ];
  if (declaradaNudo) joins.push("left join a_nud on a_nud.demanda_id = dem.id");
  if (declaradaReunion) {
    joins.push("left join a_reun on a_reun.demanda_id = dem.id");
  }

  const filasResult = await client.query(
    `with ${ctes.join(",\n")}
     select dem.id,
            dem.demanda,
            dem.estado,
            dem.tematica,
            dem.fecha,
            coalesce(a_cmp.total, 0) as compromisos,
            coalesce(a_hit.total, 0) as hitos,
            ${declaradaNudo ? "coalesce(a_nud.total, 0)" : "null::int"} as nudos,
            ${declaradaReunion ? "coalesce(a_reun.total, 0)" : "null::int"} as reuniones,
            (dem.alerta_id is not null)::int as alertas,
            (dem.documento_id is not null)::int as documentos
       from dem
       ${joins.join("\n       ")}
      order by dem.fecha desc nulls last, dem.id`,
    [caso.id],
  );

  const conteos = await client.query<{
    demandas: number;
    compromisos: number;
    hitos: number;
    reuniones: number;
    nudos: number | null;
    hechos: number;
  }>(
    `select
       (select count(*)::int from core.demandas d
         where d.caso_id = $1 and d.anulado_en is null) as demandas,
       (select count(*)::int from core.compromisos cm
         where cm.caso_id = $1 and cm.anulado_en is null) as compromisos,
       (select count(*)::int
          from core.hitos_compromiso h
          join core.compromisos cm on cm.id = h.compromiso_id
         where cm.caso_id = $1 and cm.anulado_en is null
           ${presencia.hitosAnulado ? "and h.anulado_en is null" : ""}) as hitos,
       (select count(*)::int from core.reuniones_dialogo r
         where r.caso_id = $1) as reuniones,
       ${presencia.nudos ? "(select count(*)::int from core.caso_nudo_critico n where n.caso_id = $1 and n.anulado_en is null)" : "null::int"} as nudos,
       (select count(*)::int from core.caso_cronologia ev
         where ev.caso_id = $1 and ev.anulado_en is null) as hechos`,
    [caso.id],
  );

  const suma: Record<string, number | null> = {};
  for (const columna of columnas) {
    suma[columna.clave] = columna.vinculoDeclarado ? 0 : null;
  }

  const filas: MatrizFilaDemanda[] = filasResult.rows.map((row, indice) => {
    const celdas = {} as Record<MatrizDimensionClave, MatrizCelda>;
    let totalVinculado = 0;
    for (const columna of columnas) {
      const bruto = row[columna.clave];
      if (!columna.vinculoDeclarado || bruto === null || bruto === undefined) {
        celdas[columna.clave] = {
          total: null,
          declaracion: columna.declaracion ?? DECLARACION_SIN_VINCULO,
        };
        continue;
      }
      const total = Number(bruto) || 0;
      celdas[columna.clave] = { total, declaracion: null };
      totalVinculado += total;
      const acumulado = suma[columna.clave];
      if (typeof acumulado === "number") {
        suma[columna.clave] = acumulado + total;
      }
    }

    return {
      demandaId: String(row.id),
      numero: indice + 1,
      demanda: String(row.demanda ?? ""),
      estado: (row.estado as string | null) ?? null,
      tematica: (row.tematica as string | null) ?? null,
      fecha: (row.fecha as string | null) ?? null,
      celdas,
      totalVinculado,
      sinVinculo: totalVinculado === 0,
    };
  });

  const c = conteos.rows[0];
  const declaraciones = columnas
    .filter((columna) => !columna.vinculoDeclarado)
    .map(
      (columna) =>
        `${columna.etiqueta}: ${columna.declaracion ?? DECLARACION_SIN_VINCULO} en el esquema (${columna.base}).`,
    );

  return {
    caso,
    columnas,
    filas,
    totales: {
      demandas: c?.demandas ?? filas.length,
      compromisos: c?.compromisos ?? 0,
      hitos: c?.hitos ?? 0,
      reuniones: c?.reuniones ?? 0,
      nudos: c?.nudos ?? null,
      hechos: c?.hechos ?? 0,
    },
    sumas: suma as Record<MatrizDimensionClave, number | null>,
    demandasSinVinculo: filas.filter((fila) => fila.sinVinculo).length,
    sinDemandas: filas.length === 0,
    declaraciones,
    generadoEn: new Date().toISOString(),
  };
}

/** Escapa una celda CSV según RFC 4180. */
function celdaCsv(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  const texto = typeof valor === "string" ? valor : String(valor);
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Genera el CSV de la matriz en formato largo listo para exportar. */
export async function matrizCsv(
  client: PoolClient,
  code: string,
): Promise<{ caso: { codigo: string }; filas: number; contenido: string }> {
  const matriz = await matrizDemandasIntervenciones(client, code);
  const cabecera = [
    "codigo_caso",
    "demanda_n",
    "demanda",
    "estado_demanda",
    "tematica",
    "fecha_registro",
    "dimension",
    "dimension_etiqueta",
    "base_vinculo",
    "vinculo_declarado",
    "total",
    "declaracion",
  ];

  const registros: string[][] = [];
  for (const fila of matriz.filas) {
    for (const columna of matriz.columnas) {
      const celda = fila.celdas[columna.clave];
      registros.push([
        matriz.caso.codigo,
        String(fila.numero),
        fila.demanda,
        fila.estado ?? "",
        fila.tematica ?? "",
        fila.fecha ?? "",
        columna.clave,
        columna.etiqueta,
        columna.base,
        columna.vinculoDeclarado ? "sí" : "no",
        celda.total === null ? "" : String(celda.total),
        celda.declaracion ?? "",
      ]);
    }
  }

  const lineas = [cabecera, ...registros].map((fila) =>
    fila.map(celdaCsv).join(","),
  );

  return {
    caso: { codigo: matriz.caso.codigo },
    filas: registros.length,
    contenido: `${lineas.join("\r\n")}\r\n`,
  };
}

/* ------------------------------------------------------------------------- *
 * Actores del caso: alta y baja lógica
 *
 * La tabla viva `core.casos_actores` sólo tiene `caso_id`, `actor_id`,
 * `nivel_influencia` y `posicion`, ambas NOT NULL. El rol en el caso, la
 * vigencia y la baja lógica requieren la migración 50 (ver informe). Mientras
 * no esté aplicada, la API responde 503 `MIGRACION_PENDIENTE` en vez de
 * inventar valores por defecto.
 * ------------------------------------------------------------------------- */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const POSICIONES = new Map<string, string>([
  // Guía §8.2.4: es el vocabulario que envía el formulario desde la migración 77.
  ["dialogante", "Dialogante"],
  ["legitimante", "Legitimante"],
  ["conflictivo", "Conflictivo"],
  // Legado: vínculos creados antes de la 77. Se siguen aceptando y la lectura
  // los devuelve tal cual para no reescribir historia.
  ["apoyo", "Apoyo"],
  ["oposicion", "Oposicion"],
  ["neutral", "Neutral"],
  ["no_dialogante", "No_dialogante"],
]);

/**
 * Influencia neutra para los vínculos que no declaran nivel. El formulario dejó
 * de pedirlo (lo reemplazó el posicionamiento), pero la columna es NOT NULL: sin
 * este valor, todo vínculo nuevo fallaría con 23502.
 */
const INFLUENCIA_NEUTRA = 50;

function normalizarClave(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export type CasoActorVinculo = {
  rolEnCaso: boolean;
  vigencia: boolean;
  bajaLogica: boolean;
  region: boolean;
  agenda: boolean;
  posicionObligatoria: boolean;
  influenciaObligatoria: boolean;
};

export type CasoActor = {
  id: string;
  nombre: string;
  abreviatura: string | null;
  tipo: string | null;
  funcion: string | null;
  naturaleza: string | null;
  posicionamiento: string | null;
  correo: string | null;
  /** Organización e institución conservadas al vincular (migración 97). */
  organizacion?: string | null;
  cargo?: string | null;
  /** Teléfono de contacto público, no PII (`core.actores.telefono_contacto`); aditivo. */
  telefono: string | null;
  posicion: string | null;
  nivelInfluencia: number | null;
  rolEnCaso: string | null;
  region: string | null;
  agenda: string | null;
  vigenteDesde: string | null;
  vigenteHasta: string | null;
  vigente: boolean;
  desvinculadoEn: string | null;
  motivoBaja: string | null;
};

export type CasoActoresResult = {
  caso: { id: string; codigo: string; titulo: string };
  actores: CasoActor[];
  vigentes: number;
  desvinculados: number;
  vinculo: CasoActorVinculo;
  generadoEn: string;
};

/**
 * Órdenes de la tabla de actores del caso.
 *
 * `contacto` sigue el orden de la columna de la ficha (teléfono arriba, correo
 * debajo) y deja los huecos al final; `nombre` es el orden histórico. Cualquier
 * otro valor —o su ausencia— conserva el orden por nombre.
 */
const ORDENES_ACTORES: Record<string, string> = {
  nombre: "a.nombre_actual",
  contacto: `nullif(btrim(coalesce(a.telefono_contacto, '')), '') nulls last,
             nullif(btrim(coalesce(a.email_contacto, '')), '') nulls last,
             a.nombre_actual`,
};

function ordenActores(sort: string | undefined): string {
  const clave = (sort ?? "").trim().toLowerCase();
  return ORDENES_ACTORES[clave] ?? ORDENES_ACTORES.nombre;
}

export async function listarActoresCaso(
  client: PoolClient,
  code: string,
  sort?: string,
): Promise<CasoActoresResult> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);
  if (!presencia.actores) {
    throw errorSoportePendiente(["core.casos_actores"]);
  }

  const rolExpr = presencia.actoresRol ? "ca.rol_en_caso" : "null::text";
  const regionExpr = presencia.actoresRegion ? "ca.region" : "null::text";
  const agendaExpr = presencia.actoresAgenda ? "ca.agenda" : "null::text";
  const desdeExpr = presencia.actoresVigencia
    ? "to_char(ca.vigente_desde, 'YYYY-MM-DD')"
    : "null::text";
  const hastaExpr = presencia.actoresVigencia
    ? "to_char(ca.vigente_hasta, 'YYYY-MM-DD')"
    : "null::text";
  const bajaExpr = presencia.actoresBaja
    ? "to_char(ca.anulado_en at time zone 'America/Lima', 'YYYY-MM-DD')"
    : "null::text";
  const motivoExpr = presencia.actoresBaja
    ? "ca.motivo_anulacion"
    : "null::text";
  const vigenteExpr = presencia.actoresBaja ? "ca.anulado_en is null" : "true";
  const institucionExpr = presencia.actoresSesion
    ? "coalesce(ca.institucion_sesion, oa.nombre_actual, om.nombre_actual)"
    : "coalesce(oa.nombre_actual, om.nombre_actual)";
  const cargoExpr = presencia.actoresSesion
    ? "coalesce(ca.cargo_sesion, a.cargo_actual)"
    : "a.cargo_actual";

  const result = await client.query(
    `select a.actor_uid as id,
            a.nombre_actual as nombre,
            a.abreviatura,
            ta.nombre as tipo,
            ra.nombre as funcion,
            a.naturaleza,
            pf.nombre as posicionamiento,
            a.email_contacto as correo,
            a.telefono_contacto as telefono,
            ${institucionExpr} as organizacion,
            ${cargoExpr} as cargo,
            ca.nivel_influencia,
            replace(ca.posicion, '_', ' ') as posicion,
            ${rolExpr} as rol_en_caso,
            ${desdeExpr} as vigente_desde,
            ${hastaExpr} as vigente_hasta,
            ${bajaExpr} as desvinculado_en,
            ${motivoExpr} as motivo_baja,
            ${vigenteExpr} as vigente
       from core.casos_actores ca
       join core.actores a on a.actor_uid = ca.actor_id
       left join core.cat_tipos_actor ta on ta.id = a.tipo_actor_id
       left join core.cat_roles_actor ra on ra.id = a.rol_actor_id
       left join core.cat_perfiles_actor pf on pf.id = a.perfil_id
       left join core.actores oa on oa.actor_uid = a.organizacion_ancla_uid
       left join lateral (
         select org.nombre_actual
           from core.actor_membresia m
           join core.actores org on org.actor_uid = m.organizacion_uid
          where m.persona_uid = a.actor_uid
            and (m.valid_from is null or m.valid_from <= current_date)
            and (m.valid_to is null or m.valid_to > current_date)
          order by m.valid_from desc nulls last
          limit 1
       ) om on true
      where ca.caso_id = $1
      order by ${presencia.actoresBaja ? "(ca.anulado_en is null) desc, " : ""}${ordenActores(sort)}`,
    [caso.id],
  );

  const actores: CasoActor[] = result.rows.map((row) => ({
    id: String(row.id),
    nombre: String(row.nombre ?? ""),
    abreviatura: (row.abreviatura as string | null) ?? null,
    tipo: (row.tipo as string | null) ?? null,
    funcion: (row.funcion as string | null) ?? null,
    naturaleza: (row.naturaleza as string | null) ?? null,
    posicionamiento: (row.posicionamiento as string | null) ?? null,
    correo: (row.correo as string | null) ?? null,
    organizacion: (row.organizacion as string | null) ?? null,
    cargo: (row.cargo as string | null) ?? null,
    telefono: (row.telefono as string | null) ?? null,
    posicion: (row.posicion as string | null) ?? null,
    nivelInfluencia:
      row.nivel_influencia === null || row.nivel_influencia === undefined
        ? null
        : Number(row.nivel_influencia),
    rolEnCaso: (row.rol_en_caso as string | null) ?? null,
    region: (row.region as string | null) ?? null,
    agenda: (row.agenda as string | null) ?? null,
    vigenteDesde: (row.vigente_desde as string | null) ?? null,
    vigenteHasta: (row.vigente_hasta as string | null) ?? null,
    vigente: row.vigente === true,
    desvinculadoEn: (row.desvinculado_en as string | null) ?? null,
    motivoBaja: (row.motivo_baja as string | null) ?? null,
  }));

  return {
    caso,
    actores,
    vigentes: actores.filter((actor) => actor.vigente).length,
    desvinculados: actores.filter((actor) => !actor.vigente).length,
    vinculo: {
      rolEnCaso: presencia.actoresRol,
      vigencia: presencia.actoresVigencia,
      bajaLogica: presencia.actoresBaja,
      region: presencia.actoresRegion,
      agenda: presencia.actoresAgenda,
      posicionObligatoria: presencia.actoresPosicionObligatoria,
      influenciaObligatoria: presencia.actoresInfluenciaObligatoria,
    },
    generadoEn: new Date().toISOString(),
  };
}

export type VincularActorInput = {
  actorId?: unknown;
  posicion?: unknown;
  nivelInfluencia?: unknown;
  rolEnCaso?: unknown;
  region?: unknown;
  agenda?: unknown;
  vigenteDesde?: unknown;
  vigenteHasta?: unknown;
  /** Institución y cargo conservados para esta sesión (A-S8). */
  institucion?: unknown;
  cargo?: unknown;
};

export async function vincularActorCaso(
  client: PoolClient,
  session: WriteSession,
  code: string,
  body: VincularActorInput,
): Promise<CasoActoresResult & { reactivado: boolean; actor: CasoActor }> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);
  if (!presencia.actores) {
    throw errorSoportePendiente(["core.casos_actores"]);
  }

  const actorId = typeof body.actorId === "string" ? body.actorId.trim() : "";
  if (!UUID_RE.test(actorId)) {
    throw new ApiError(
      422,
      "El actor debe llegar como identificador UUID del Directorio.",
      "INVALID_INPUT",
    );
  }

  const actorResult = await client.query(
    `select a.actor_uid,
            a.cargo_actual as cargo,
            coalesce(oa.nombre_actual, om.nombre_actual) as institucion
       from core.actores a
       left join core.actores oa on oa.actor_uid = a.organizacion_ancla_uid
       left join lateral (
         select org.nombre_actual
           from core.actor_membresia m
           join core.actores org on org.actor_uid = m.organizacion_uid
          where m.persona_uid = a.actor_uid
            and (m.valid_from is null or m.valid_from <= current_date)
            and (m.valid_to is null or m.valid_to > current_date)
          order by m.valid_from desc nulls last
          limit 1
       ) om on true
      where a.actor_uid = $1::uuid`,
    [actorId],
  );
  if (!actorResult.rows[0]) {
    throw new ApiError(
      404,
      "El actor no existe en el Directorio.",
      "NOT_FOUND",
    );
  }
  const actorActual = actorResult.rows[0] as {
    cargo: string | null;
    institucion: string | null;
  };

  let posicion: string | null = null;
  if (
    body.posicion !== undefined &&
    body.posicion !== null &&
    body.posicion !== ""
  ) {
    if (typeof body.posicion !== "string") {
      throw new ApiError(422, "Posicionamiento inválido.", "INVALID_INPUT");
    }
    const normalizado = POSICIONES.get(normalizarClave(body.posicion));
    if (!normalizado) {
      throw new ApiError(
        422,
        "El posicionamiento debe ser Dialogante, Legitimante o Conflictivo.",
        "INVALID_INPUT",
      );
    }
    posicion = normalizado;
  }
  if (posicion === null && presencia.actoresPosicionObligatoria) {
    throw new ApiError(
      422,
      "Declara el posicionamiento del actor: la base no admite el vínculo sin ese dato.",
      "INVALID_INPUT",
    );
  }

  let nivelInfluencia: number | null = null;
  if (
    body.nivelInfluencia !== undefined &&
    body.nivelInfluencia !== null &&
    body.nivelInfluencia !== ""
  ) {
    const numero = Number(body.nivelInfluencia);
    if (!Number.isInteger(numero) || numero < 1 || numero > 100) {
      throw new ApiError(
        422,
        "El nivel de influencia debe ser un entero entre 1 y 100.",
        "INVALID_INPUT",
      );
    }
    nivelInfluencia = numero;
  }
  if (nivelInfluencia === null && presencia.actoresInfluenciaObligatoria) {
    // El campo salió del formulario: se persiste el valor neutro en vez de
    // rechazar el alta. La columna histórica es NOT NULL y no admite nulos.
    nivelInfluencia = INFLUENCIA_NEUTRA;
  }

  const rolEnCaso =
    typeof body.rolEnCaso === "string" && body.rolEnCaso.trim() !== ""
      ? body.rolEnCaso.trim().slice(0, 120)
      : null;
  const institucionSesion =
    typeof body.institucion === "string" && body.institucion.trim() !== ""
      ? body.institucion.trim().slice(0, 255)
      : (actorActual.institucion ?? null);
  const cargoSesion =
    typeof body.cargo === "string" && body.cargo.trim() !== ""
      ? body.cargo.trim().slice(0, 150)
      : (actorActual.cargo ?? null);
  const region =
    typeof body.region === "string" && body.region.trim() !== ""
      ? body.region.trim().slice(0, 120)
      : null;
  const agenda =
    typeof body.agenda === "string" && body.agenda.trim() !== ""
      ? body.agenda.trim().slice(0, 2000)
      : null;
  const vigenteDesde =
    typeof body.vigenteDesde === "string" && body.vigenteDesde.trim() !== ""
      ? body.vigenteDesde.trim()
      : null;
  const vigenteHasta =
    typeof body.vigenteHasta === "string" && body.vigenteHasta.trim() !== ""
      ? body.vigenteHasta.trim()
      : null;

  if ((rolEnCaso || vigenteDesde || vigenteHasta) && !presencia.actoresRol) {
    throw new ApiError(
      503,
      `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.casos_actores.rol_en_caso y vigencia (migración 50).`,
      "MIGRACION_PENDIENTE",
    );
  }
  if (region && !presencia.actoresRegion) {
    throw new ApiError(
      503,
      `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.casos_actores.region (migración 97/98).`,
      "MIGRACION_PENDIENTE",
    );
  }
  if (agenda && !presencia.actoresAgenda) {
    throw new ApiError(
      503,
      `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.casos_actores.agenda (migración 97/98).`,
      "MIGRACION_PENDIENTE",
    );
  }
  if ((vigenteDesde || vigenteHasta) && !presencia.actoresVigencia) {
    throw new ApiError(
      503,
      `${MENSAJE_ESQUEMA_SOPORTES} Falta: vigencia en core.casos_actores (migración 50).`,
      "MIGRACION_PENDIENTE",
    );
  }
  for (const fecha of [vigenteDesde, vigenteHasta]) {
    if (fecha && !FECHA_SIMPLE.test(fecha)) {
      throw new ApiError(
        422,
        "Las fechas de vigencia deben llegar como AAAA-MM-DD.",
        "INVALID_INPUT",
      );
    }
  }

  const existente = await client.query(
    `select ${presencia.actoresBaja ? "(anulado_en is null)" : "true"} as vigente
       from core.casos_actores
      where caso_id = $1 and actor_id = $2::uuid`,
    [caso.id, actorId],
  );
  const fila = existente.rows[0];
  let reactivado = false;

  if (fila && fila.vigente === true) {
    throw new ApiError(
      409,
      "El actor ya está vinculado al caso.",
      "ALREADY_LINKED",
    );
  }

  const columnas: string[] = [];
  const valores: string[] = [];
  const params: unknown[] = [caso.id, actorId];
  const agregar = (columna: string, cast: string, valor: unknown) => {
    params.push(valor);
    columnas.push(columna);
    valores.push(`$${params.length}${cast}`);
  };

  if (posicion !== null) agregar("posicion", "", posicion);
  if (nivelInfluencia !== null) {
    agregar("nivel_influencia", "::smallint", nivelInfluencia);
  }
  if (rolEnCaso !== null) agregar("rol_en_caso", "", rolEnCaso);
  if (region !== null) agregar("region", "", region);
  if (agenda !== null) agregar("agenda", "", agenda);
  if (presencia.actoresSesion) {
    if (institucionSesion !== null) {
      agregar("institucion_sesion", "", institucionSesion);
    }
    if (cargoSesion !== null) agregar("cargo_sesion", "", cargoSesion);
  }
  if (vigenteDesde !== null) agregar("vigente_desde", "::date", vigenteDesde);
  if (vigenteHasta !== null) agregar("vigente_hasta", "::date", vigenteHasta);

  if (fila) {
    // Reactivación de una baja lógica: se conserva el histórico y se limpia
    // la marca de baja. Nunca se borra la fila.
    if (!presencia.actoresBaja) {
      throw new ApiError(
        503,
        `${MENSAJE_ESQUEMA_SOPORTES} Falta: baja lógica en core.casos_actores (migración 50).`,
        "MIGRACION_PENDIENTE",
      );
    }
    const sets = [
      "anulado_en = null",
      "anulado_por = null",
      "motivo_anulacion = null",
    ];
    columnas.forEach((columna, indice) => {
      sets.push(`${columna} = ${valores[indice]}`);
    });
    await client.query(
      `update core.casos_actores
          set ${sets.join(", ")}
        where caso_id = $1 and actor_id = $2::uuid`,
      params,
    );
    reactivado = true;
  } else {
    await client.query(
      `insert into core.casos_actores (caso_id, actor_id${columnas.length ? `, ${columnas.join(", ")}` : ""})
       values ($1, $2::uuid${valores.length ? `, ${valores.join(", ")}` : ""})`,
      params,
    );
  }

  // A-S6: el vínculo con un caso activa la marca «Priorizado» del actor, salvo
  // que el usuario la haya fijado manualmente (origen MANUAL).
  if (presencia.actoresPriorizadoOrigen) {
    await client.query(
      `update core.actores
          set priorizado = true,
              priorizado_origen = 'AUTOMATICO'
        where actor_uid = $1::uuid
          and priorizado_origen <> 'MANUAL'`,
      [actorId],
    );
  }

  await auditChange(client, {
    tabla: "core.casos_actores",
    registroId: `${caso.id}/${actorId}`,
    accion: reactivado ? "UPDATE" : "INSERT",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    despues: {
      caso: caso.codigo,
      actorId,
      posicion,
      nivelInfluencia,
      rolEnCaso,
      region,
      agenda,
      vigenteDesde,
      vigenteHasta,
      reactivado,
    },
  });

  const resultado = await listarActoresCaso(client, code);
  const actor = resultado.actores.find((item) => item.id === actorId) ?? null;
  if (!actor) {
    throw new ApiError(
      500,
      "El vínculo se guardó pero no pudo releerse.",
      "LECTURA",
    );
  }
  return { ...resultado, reactivado, actor };
}

/**
 * Actualiza el vínculo vigente de un actor en el caso. Cada cambio queda en
 * `audit.cambios` con el estado anterior y el nuevo, que es la fuente del
 * historial versionado de posiciones defendidas.
 */
export async function actualizarActorCaso(
  client: PoolClient,
  session: WriteSession,
  code: string,
  actorId: string,
  body: VincularActorInput,
): Promise<CasoActoresResult> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);
  if (!presencia.actores) {
    throw errorSoportePendiente(["core.casos_actores"]);
  }
  const actor = actorId.trim();
  if (!UUID_RE.test(actor)) {
    throw new ApiError(
      422,
      "El actor debe llegar como identificador UUID del Directorio.",
      "INVALID_INPUT",
    );
  }

  const actual = await client.query(
    `select * from core.casos_actores
      where caso_id = $1 and actor_id = $2::uuid
        ${presencia.actoresBaja ? "and anulado_en is null" : ""}`,
    [caso.id, actor],
  );
  const row = actual.rows[0];
  if (!row) {
    throw new ApiError(404, "El actor no está vinculado al caso.", "NOT_FOUND");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (column: string, value: unknown, cast?: string) => {
    params.push(value);
    sets.push(`${column} = $${params.length}${cast ? `::${cast}` : ""}`);
  };

  if (body.posicion !== undefined) {
    if (body.posicion === null || body.posicion === "") {
      add("posicion", null);
    } else {
      if (typeof body.posicion !== "string") {
        throw new ApiError(422, "Posicionamiento inválido.", "INVALID_INPUT");
      }
      const normalizado = POSICIONES.get(normalizarClave(body.posicion));
      if (!normalizado) {
        throw new ApiError(
          422,
          "El posicionamiento debe ser Dialogante, Legitimante o Conflictivo.",
          "INVALID_INPUT",
        );
      }
      add("posicion", normalizado);
    }
  }

  if (body.nivelInfluencia !== undefined) {
    if (body.nivelInfluencia === null || body.nivelInfluencia === "") {
      add("nivel_influencia", null, "smallint");
    } else {
      const numero = Number(body.nivelInfluencia);
      if (!Number.isInteger(numero) || numero < 1 || numero > 100) {
        throw new ApiError(
          422,
          "El nivel de influencia debe ser un entero entre 1 y 100.",
          "INVALID_INPUT",
        );
      }
      add("nivel_influencia", numero, "smallint");
    }
  }

  if (body.rolEnCaso !== undefined) {
    const valor =
      typeof body.rolEnCaso === "string" && body.rolEnCaso.trim() !== ""
        ? body.rolEnCaso.trim().slice(0, 120)
        : null;
    if (valor !== null && !presencia.actoresRol) {
      throw new ApiError(
        503,
        `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.casos_actores.rol_en_caso (migración 50).`,
        "MIGRACION_PENDIENTE",
      );
    }
    add("rol_en_caso", valor);
  }

  if (body.region !== undefined) {
    const valor =
      typeof body.region === "string" && body.region.trim() !== ""
        ? body.region.trim().slice(0, 120)
        : null;
    if (valor !== null && !presencia.actoresRegion) {
      throw new ApiError(
        503,
        `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.casos_actores.region (migración 97/98).`,
        "MIGRACION_PENDIENTE",
      );
    }
    add("region", valor);
  }

  if (body.agenda !== undefined) {
    const valor =
      typeof body.agenda === "string" && body.agenda.trim() !== ""
        ? body.agenda.trim().slice(0, 2000)
        : null;
    if (valor !== null && !presencia.actoresAgenda) {
      throw new ApiError(
        503,
        `${MENSAJE_ESQUEMA_SOPORTES} Falta: core.casos_actores.agenda (migración 97/98).`,
        "MIGRACION_PENDIENTE",
      );
    }
    add("agenda", valor);
  }

  if (body.vigenteDesde !== undefined) {
    const valor =
      typeof body.vigenteDesde === "string" && body.vigenteDesde.trim() !== ""
        ? body.vigenteDesde.trim()
        : null;
    if (valor && !FECHA_SIMPLE.test(valor)) {
      throw new ApiError(
        422,
        "Las fechas de vigencia deben llegar como AAAA-MM-DD.",
        "INVALID_INPUT",
      );
    }
    if (valor !== null && !presencia.actoresVigencia) {
      throw new ApiError(
        503,
        `${MENSAJE_ESQUEMA_SOPORTES} Falta: vigencia en core.casos_actores (migración 50).`,
        "MIGRACION_PENDIENTE",
      );
    }
    add("vigente_desde", valor, "date");
  }

  if (body.vigenteHasta !== undefined) {
    const valor =
      typeof body.vigenteHasta === "string" && body.vigenteHasta.trim() !== ""
        ? body.vigenteHasta.trim()
        : null;
    if (valor && !FECHA_SIMPLE.test(valor)) {
      throw new ApiError(
        422,
        "Las fechas de vigencia deben llegar como AAAA-MM-DD.",
        "INVALID_INPUT",
      );
    }
    if (valor !== null && !presencia.actoresVigencia) {
      throw new ApiError(
        503,
        `${MENSAJE_ESQUEMA_SOPORTES} Falta: vigencia en core.casos_actores (migración 50).`,
        "MIGRACION_PENDIENTE",
      );
    }
    add("vigente_hasta", valor, "date");
  }

  if (sets.length === 0) {
    throw new ApiError(422, "No hay cambios que guardar.", "INVALID_INPUT");
  }

  params.push(caso.id, actor);
  const updated = await client.query(
    `update core.casos_actores
        set ${sets.join(", ")}
      where caso_id = $${params.length - 1} and actor_id = $${params.length}::uuid
      returning *`,
    params,
  );
  const updatedRow = updated.rows[0] ?? {};

  await auditChange(client, {
    tabla: "core.casos_actores",
    registroId: `${caso.id}/${actor}`,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    antes: {
      posicion: row.posicion ?? null,
      nivelInfluencia: row.nivel_influencia ?? null,
      rolEnCaso: row.rol_en_caso ?? null,
      region: row.region ?? null,
      agenda: row.agenda ?? null,
      vigenteDesde: row.vigente_desde ?? null,
      vigenteHasta: row.vigente_hasta ?? null,
    },
    despues: {
      posicion: updatedRow.posicion ?? null,
      nivelInfluencia: updatedRow.nivel_influencia ?? null,
      rolEnCaso: updatedRow.rol_en_caso ?? null,
      region: updatedRow.region ?? null,
      agenda: updatedRow.agenda ?? null,
      vigenteDesde: updatedRow.vigente_desde ?? null,
      vigenteHasta: updatedRow.vigente_hasta ?? null,
    },
  });

  return listarActoresCaso(client, code);
}

export type PosicionHistorialEntrada = {
  id: string;
  fecha: string | null;
  usuario: string | null;
  accion: string;
  posicion: string | null;
  rolEnCaso: string | null;
  agenda: string | null;
  region: string | null;
};

export type PosicionHistorialGrupo = {
  actorId: string;
  nombre: string;
  naturaleza: string | null;
  posicion: string | null;
  rolEnCaso: string | null;
  agenda: string | null;
  region: string | null;
  entradas: PosicionHistorialEntrada[];
};

export type HistorialPosicionesCaso = {
  caso: { id: string; codigo: string; titulo: string };
  grupos: PosicionHistorialGrupo[];
  generadoEn: string;
};

function registroJson(valor: unknown): Record<string, unknown> {
  if (typeof valor === "string") {
    try {
      const parsed: unknown = JSON.parse(valor);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
}

function textoJson(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio === "" ? null : limpio;
}

/**
 * Historial versionado de posiciones, roles y agendas de los actores del caso.
 *
 * La fuente es `audit.cambios`: cada alta o actualización de
 * `core.casos_actores` guarda el estado anterior y el nuevo. Así se conservan
 * íntegramente las posturas previas sin crear una tabla paralela.
 */
export async function historialPosicionesCaso(
  client: PoolClient,
  code: string,
): Promise<HistorialPosicionesCaso> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);
  if (!presencia.actores) {
    throw errorSoportePendiente(["core.casos_actores"]);
  }

  const rolExpr = presencia.actoresRol ? "ca.rol_en_caso" : "null::text";
  const regionExpr = presencia.actoresRegion ? "ca.region" : "null::text";
  const agendaExpr = presencia.actoresAgenda ? "ca.agenda" : "null::text";
  const actuales = await client.query(
    `select a.actor_uid as id,
            a.nombre_actual as nombre,
            a.naturaleza,
            replace(ca.posicion, '_', ' ') as posicion,
            ${rolExpr} as rol_en_caso,
            ${regionExpr} as region,
            ${agendaExpr} as agenda
       from core.casos_actores ca
       join core.actores a on a.actor_uid = ca.actor_id
      where ca.caso_id = $1
        ${presencia.actoresBaja ? "and ca.anulado_en is null" : ""}
      order by a.nombre_actual`,
    [caso.id],
  );

  const grupos = new Map<string, PosicionHistorialGrupo>();
  for (const row of actuales.rows) {
    const id = String(row.id);
    grupos.set(id, {
      actorId: id,
      nombre: String(row.nombre ?? "Sin nombre"),
      naturaleza: (row.naturaleza as string | null) ?? null,
      posicion: (row.posicion as string | null) ?? null,
      rolEnCaso: (row.rol_en_caso as string | null) ?? null,
      agenda: (row.agenda as string | null) ?? null,
      region: (row.region as string | null) ?? null,
      entradas: [],
    });
  }

  const cambios = await client.query(
    `select ac.id,
            ac.accion,
            ac.datos_antes,
            ac.datos_despues,
            to_char(ac.created_at at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI') as fecha,
            u.nombre as usuario,
            split_part(ac.registro_id, '/', 2) as actor_id
       from audit.cambios ac
       left join core.usuarios u on u.id = ac.usuario_id
      where ac.tabla = 'core.casos_actores'
        and ac.registro_id like $1
      order by ac.created_at desc`,
    [`${caso.id}/%`],
  );

  for (const row of cambios.rows) {
    const actorId = String(row.actor_id ?? "");
    if (!actorId) continue;
    let grupo = grupos.get(actorId);
    if (!grupo) {
      const actor = await client.query(
        `select nombre_actual as nombre, naturaleza
           from core.actores
          where actor_uid = $1::uuid`,
        [actorId],
      );
      grupo = {
        actorId,
        nombre: String(actor.rows[0]?.nombre ?? "Actor"),
        naturaleza: (actor.rows[0]?.naturaleza as string | null) ?? null,
        posicion: null,
        rolEnCaso: null,
        agenda: null,
        region: null,
        entradas: [],
      };
      grupos.set(actorId, grupo);
    }

    const despues = registroJson(row.datos_despues);
    const antes = registroJson(row.datos_antes);
    const fuente = Object.keys(despues).length > 0 ? despues : antes;
    const posicion = textoJson(fuente.posicion);
    const rolEnCaso = textoJson(fuente.rolEnCaso);
    const agenda = textoJson(fuente.agenda);
    const region = textoJson(fuente.region);
    if (!posicion && !rolEnCaso && !agenda && !region && row.accion !== "INSERT") {
      continue;
    }
    grupo.entradas.push({
      id: String(row.id),
      fecha: (row.fecha as string | null) ?? null,
      usuario: (row.usuario as string | null) ?? null,
      accion: String(row.accion ?? ""),
      posicion,
      rolEnCaso,
      agenda,
      region,
    });
  }

  return {
    caso,
    grupos: [...grupos.values()],
    generadoEn: new Date().toISOString(),
  };
}

export async function desvincularActorCaso(
  client: PoolClient,
  session: WriteSession,
  code: string,
  actorId: string,
  motivoRaw: string | undefined,
): Promise<CasoActoresResult> {
  const caso = await casoPorCodigo(client, code);
  const presencia = await presenciaSoportes(client);
  if (!presencia.actores) {
    throw errorSoportePendiente(["core.casos_actores"]);
  }
  if (!presencia.actoresBaja) {
    throw new ApiError(
      503,
      `${MENSAJE_ESQUEMA_SOPORTES} Falta: baja lógica en core.casos_actores (migración 50). No se borra la relación.`,
      "MIGRACION_PENDIENTE",
    );
  }
  const actor = actorId.trim();
  if (!UUID_RE.test(actor)) {
    throw new ApiError(
      422,
      "El actor debe llegar como identificador UUID del Directorio.",
      "INVALID_INPUT",
    );
  }
  const motivo = motivoRaw?.trim() ? motivoRaw.trim() : null;

  const result = await client.query(
    `update core.casos_actores
        set anulado_en = now(),
            anulado_por = $3::uuid,
            motivo_anulacion = $4
      where caso_id = $1 and actor_id = $2::uuid
        and anulado_en is null`,
    [caso.id, actor, session.usuarioId, motivo],
  );

  if ((result.rowCount ?? 0) === 0) {
    const existe = await client.query(
      `select 1 from core.casos_actores where caso_id = $1 and actor_id = $2::uuid`,
      [caso.id, actor],
    );
    if (existe.rows[0]) {
      throw new ApiError(
        409,
        "El actor ya estaba desvinculado del caso.",
        "ALREADY_UNLINKED",
      );
    }
    throw new ApiError(404, "El actor no está vinculado al caso.", "NOT_FOUND");
  }

  // A-S6: al desvincular, la marca automática se recalcula; la manual se conserva.
  if (presencia.actoresPriorizadoOrigen) {
    await client.query(
      `update core.actores a
          set priorizado = exists (
                select 1 from core.casos_actores ca
                 where ca.actor_id = a.actor_uid
                   and ca.anulado_en is null
              ),
              priorizado_origen = 'AUTOMATICO'
        where a.actor_uid = $1::uuid
          and a.priorizado_origen = 'AUTOMATICO'`,
      [actor],
    );
  }

  await auditChange(client, {
    tabla: "core.casos_actores",
    registroId: `${caso.id}/${actor}`,
    accion: "UPDATE",
    usuarioId: session.usuarioId,
    rolCodigo: session.rolCodigo,
    despues: {
      caso: caso.codigo,
      actorId: actor,
      motivo,
      accion: "baja-lógica",
    },
  });

  return listarActoresCaso(client, code);
}
