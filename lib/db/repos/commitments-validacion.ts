import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";

/**
 * Bandeja de validación de compromisos con plazo de 24 horas.
 *
 * Cada compromiso nace con `validacion_estado = 'PENDIENTE'` y
 * `validacion_limite = created_at + 24 h` (migración 110). La bandeja lista los
 * pendientes por área responsable; cuando el límite ya pasó se etiqueta
 * «Por validar · fuera de plazo». El sectorista registra el resultado de la
 * consulta con `PATCH /api/v1/commitments/validacion`.
 *
 * Recordatorios y reporte mensual: el proyecto no tiene cron ni un destinatario
 * por área en `core.cat_unidades_organicas`. Los endpoints de
 * `recordatorios` y `reporte-mensual` devuelven la estructura calculada y
 * declaran `envioAutomatico: false`; no simulan envíos.
 */

export type EstadoValidacion = "PENDIENTE" | "VALIDADO" | "OBSERVADO";

export const ESTADOS_VALIDACION: readonly EstadoValidacion[] = [
  "PENDIENTE",
  "VALIDADO",
  "OBSERVADO",
];

export type ValidacionItem = {
  id: string;
  codigo: string;
  accion: string;
  casoCodigo: string | null;
  casoTitulo: string | null;
  unidadId: number | null;
  unidadSiglas: string | null;
  unidadNombre: string | null;
  fechaInicio: string | null;
  fechaVencimiento: string | null;
  estadoCompromiso: string | null;
  registradoEn: string | null;
  validacionEstado: EstadoValidacion;
  validacionLimite: string | null;
  validacionRespondidaEn: string | null;
  validacionResultado: string | null;
  validacionObservacion: string | null;
  validacionUsuarioId: string | null;
  validacionUsuarioNombre: string | null;
  fueraDePlazo: boolean;
  etiquetaEstado: string;
};

export type ValidacionUnidad = {
  id: number;
  siglas: string;
  nombre: string;
};

export type ValidacionConteos = {
  pendientes: number;
  fueraDePlazo: number;
  validadas: number;
  observadas: number;
};

export type ValidacionLista = {
  elementos: ValidacionItem[];
  total: number;
  page: number;
  pageSize: number;
  pagina: number;
  tamanoPagina: number;
  conteos: ValidacionConteos;
  unidades: ValidacionUnidad[];
  generadoEn: string;
};

export type ValidacionListQuery = {
  /** `pendiente` | `vencida` | `validado` | `observado` | `todas`. */
  estado?: string;
  /** Siglas de la unidad responsable (`core.cat_unidades_organicas.siglas`). */
  unidad?: string;
  q?: string;
  page?: number;
  pageSize?: number;
};

export type ValidacionWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type RegistrarResultadoInput = {
  id?: unknown;
  estado?: unknown;
  resultado?: unknown;
  observacion?: unknown;
};

type ValidacionRow = {
  id: string;
  codigo: string;
  accion: string;
  caso_codigo: string | null;
  caso_titulo: string | null;
  unidad_id: number | null;
  unidad_siglas: string | null;
  unidad_nombre: string | null;
  fecha_inicio: string | null;
  fecha_vencimiento: string | null;
  estado_compromiso: string | null;
  registrado_en: string | Date | null;
  validacion_estado: string | null;
  validacion_limite: string | Date | null;
  validacion_respondida_en: string | Date | null;
  validacion_resultado: string | null;
  validacion_observacion: string | null;
  validacion_usuario_id: string | null;
  validacion_usuario_nombre: string | null;
  fuera_de_plazo: boolean | null;
  total?: number;
};

type ConteosRow = {
  pendientes: number;
  fuera_de_plazo: number;
  validadas: number;
  observadas: number;
  unidades: ValidacionUnidad[] | null;
};

const SELECT_VALIDACION = `
  select
    c.id::text as id,
    c.codigo_compromiso as codigo,
    c.accion_compromiso as accion,
    cs.codigo_caso as caso_codigo,
    cs.nombre_caso as caso_titulo,
    c.unidad_responsable_id as unidad_id,
    uo.siglas as unidad_siglas,
    uo.nombre_completo as unidad_nombre,
    to_char(c.fecha_inicio, 'YYYY-MM-DD') as fecha_inicio,
    to_char(c.fecha_vencimiento, 'YYYY-MM-DD') as fecha_vencimiento,
    ec.codigo as estado_compromiso,
    c.created_at as registrado_en,
    c.validacion_estado,
    c.validacion_limite,
    c.validacion_respondida_en,
    c.validacion_resultado,
    c.validacion_observacion,
    c.validacion_usuario_id::text as validacion_usuario_id,
    vu.nombre as validacion_usuario_nombre,
    (
      c.validacion_estado = 'PENDIENTE'
      and c.validacion_limite is not null
      and c.validacion_limite < now()
    ) as fuera_de_plazo,
    count(*) over()::int as total
  from core.compromisos c
  join core.cat_estados_compromiso ec on ec.id = c.estado_id
  left join core.casos cs on cs.id = c.caso_id
  left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
  left join core.usuarios vu on vu.id = c.validacion_usuario_id
`;

function iso(valor: string | Date | null): string | null {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
  }
  return valor;
}

function estadoValidacionDe(valor: string | null): EstadoValidacion {
  const limpio = (valor ?? "").trim().toUpperCase();
  return (ESTADOS_VALIDACION as readonly string[]).includes(limpio)
    ? (limpio as EstadoValidacion)
    : "PENDIENTE";
}

function etiquetaEstado(
  estado: EstadoValidacion,
  fueraDePlazo: boolean,
): string {
  if (estado === "PENDIENTE") {
    return fueraDePlazo ? "Por validar · fuera de plazo" : "Por validar";
  }
  if (estado === "VALIDADO") return "Validado";
  return "Observado";
}

function mapItem(row: ValidacionRow): ValidacionItem {
  const estado = estadoValidacionDe(row.validacion_estado);
  const fueraDePlazo = Boolean(row.fuera_de_plazo);
  return {
    id: row.id,
    codigo: row.codigo,
    accion: row.accion,
    casoCodigo: row.caso_codigo,
    casoTitulo: row.caso_titulo,
    unidadId: row.unidad_id,
    unidadSiglas: row.unidad_siglas,
    unidadNombre: row.unidad_nombre,
    fechaInicio: row.fecha_inicio,
    fechaVencimiento: row.fecha_vencimiento,
    estadoCompromiso: row.estado_compromiso,
    registradoEn: iso(row.registrado_en),
    validacionEstado: estado,
    validacionLimite: iso(row.validacion_limite),
    validacionRespondidaEn: iso(row.validacion_respondida_en),
    validacionResultado: row.validacion_resultado,
    validacionObservacion: row.validacion_observacion,
    validacionUsuarioId: row.validacion_usuario_id,
    validacionUsuarioNombre: row.validacion_usuario_nombre,
    fueraDePlazo,
    etiquetaEstado: etiquetaEstado(estado, fueraDePlazo),
  };
}

function normalizarEstadoFiltro(
  valor: string | undefined,
): "pendiente" | "vencida" | "validado" | "observado" | "todas" {
  const limpio = (valor ?? "").trim().toLowerCase();
  if (
    limpio === "pendiente" ||
    limpio === "vencida" ||
    limpio === "validado" ||
    limpio === "observado"
  ) {
    return limpio;
  }
  return "todas";
}

function construirFiltros(
  query: ValidacionListQuery,
  bind: (valor: unknown) => string,
  incluirEstado: boolean,
): string[] {
  const where: string[] = ["c.anulado_en is null", "c.clase = 'compromiso'"];

  if (query.unidad?.trim()) {
    where.push(`uo.siglas = ${bind(query.unidad.trim())}`);
  }

  const porTexto = filtroTexto(
    [
      "c.codigo_compromiso",
      "c.accion_compromiso",
      "cs.codigo_caso",
      "cs.nombre_caso",
      "uo.siglas",
      "uo.nombre_completo",
    ],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);

  if (incluirEstado) {
    const estado = normalizarEstadoFiltro(query.estado);
    if (estado === "pendiente") {
      where.push("c.validacion_estado = 'PENDIENTE'");
    } else if (estado === "vencida") {
      where.push(
        "c.validacion_estado = 'PENDIENTE' and c.validacion_limite is not null and c.validacion_limite < now()",
      );
    } else if (estado === "validado") {
      where.push("c.validacion_estado = 'VALIDADO'");
    } else if (estado === "observado") {
      where.push("c.validacion_estado = 'OBSERVADO'");
    }
  }

  return where;
}

/**
 * Lista los compromisos de la bandeja de validación, paginados.
 *
 * El orden pone primero los pendientes fuera de plazo, luego los pendientes
 * por vencer y, al final, los ya respondidos. Los conteos y el selector de
 * áreas se calculan sin aplicar el filtro de estado, para que los chips no se
 * recorten entre sí.
 */
export async function listValidacionCompromisos(
  client: PoolClient,
  query: ValidacionListQuery = {},
): Promise<ValidacionLista> {
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));

  const params: unknown[] = [];
  const bind = (valor: unknown) => {
    params.push(valor);
    return `$${params.length}`;
  };

  const whereItems = construirFiltros(query, bind, true);
  const limit = bind(pageSize);
  const offset = bind((page - 1) * pageSize);

  const itemsResult = await client.query<ValidacionRow>(
    `
    ${SELECT_VALIDACION}
    where ${whereItems.join(" and ")}
    order by
      (
        c.validacion_estado = 'PENDIENTE'
        and c.validacion_limite is not null
        and c.validacion_limite < now()
      ) desc,
      c.validacion_limite asc nulls last,
      c.created_at asc
    limit ${limit} offset ${offset}
    `,
    params,
  );

  let total = itemsResult.rows[0]?.total ?? 0;
  if (itemsResult.rows.length === 0 && page > 1) {
    const paramsTotal: unknown[] = [];
    const bindTotal = (valor: unknown) => {
      paramsTotal.push(valor);
      return `$${paramsTotal.length}`;
    };
    const whereTotal = construirFiltros(query, bindTotal, true);
    const totalResult = await client.query<{ total: number }>(
      `
      select count(*)::int as total
        from core.compromisos c
        join core.cat_estados_compromiso ec on ec.id = c.estado_id
        left join core.casos cs on cs.id = c.caso_id
        left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
       where ${whereTotal.join(" and ")}
      `,
      paramsTotal,
    );
    total = totalResult.rows[0]?.total ?? 0;
  }

  const paramsConteos: unknown[] = [];
  const bindConteos = (valor: unknown) => {
    paramsConteos.push(valor);
    return `$${paramsConteos.length}`;
  };
  const whereConteos = construirFiltros(query, bindConteos, false);

  const conteosResult = await client.query<ConteosRow>(
    `
    with base as (
      select
        c.validacion_estado,
        c.validacion_limite,
        c.unidad_responsable_id
      from core.compromisos c
      join core.cat_estados_compromiso ec on ec.id = c.estado_id
      left join core.casos cs on cs.id = c.caso_id
      left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
      where ${whereConteos.join(" and ")}
    )
    select
      (select count(*)::int from base where validacion_estado = 'PENDIENTE') as pendientes,
      (select count(*)::int from base
        where validacion_estado = 'PENDIENTE'
          and validacion_limite is not null
          and validacion_limite < now()) as fuera_de_plazo,
      (select count(*)::int from base where validacion_estado = 'VALIDADO') as validadas,
      (select count(*)::int from base where validacion_estado = 'OBSERVADO') as observadas,
      coalesce((
        select json_agg(json_build_object(
                 'id', u.id,
                 'siglas', u.siglas,
                 'nombre', u.nombre_completo
               ) order by u.siglas)
          from core.cat_unidades_organicas u
         where u.id in (
           select distinct unidad_responsable_id
             from base
            where unidad_responsable_id is not null
         )
      ), '[]'::json) as unidades
    `,
    paramsConteos,
  );

  const conteosRow = conteosResult.rows[0];
  const conteos: ValidacionConteos = {
    pendientes: conteosRow?.pendientes ?? 0,
    fueraDePlazo: conteosRow?.fuera_de_plazo ?? 0,
    validadas: conteosRow?.validadas ?? 0,
    observadas: conteosRow?.observadas ?? 0,
  };

  return {
    elementos: itemsResult.rows.map(mapItem),
    total,
    page,
    pageSize,
    pagina: page,
    tamanoPagina: pageSize,
    conteos,
    unidades: conteosRow?.unidades ?? [],
    generadoEn: new Date().toISOString(),
  };
}

/**
 * Registra el resultado de la consulta de validación.
 *
 * Sólo se aceptan `VALIDADO` u `OBSERVADO`; el resultado es obligatorio. La
 * escritura actualiza `es_validado_humano` (true para VALIDADO) y se audita en
 * la misma transacción. La RLS de `core.compromisos` sigue siendo la última
 * barrera: el rol debe tener `puede_editar`.
 */
export async function registrarResultadoValidacion(
  client: PoolClient,
  ctx: ValidacionWriteContext,
  input: RegistrarResultadoInput,
): Promise<ValidacionItem> {
  const id =
    typeof input.id === "string" && input.id.trim() ? input.id.trim() : "";
  if (!id) {
    throw new ApiError(
      400,
      "Indique el compromiso a validar.",
      "INVALID_BODY",
    );
  }

  const estado =
    typeof input.estado === "string"
      ? input.estado.trim().toUpperCase()
      : "";
  if (estado !== "VALIDADO" && estado !== "OBSERVADO") {
    throw new ApiError(
      400,
      "El estado de validación debe ser VALIDADO u OBSERVADO.",
      "INVALID_BODY",
    );
  }

  const resultado =
    typeof input.resultado === "string" ? input.resultado.trim() : "";
  if (!resultado) {
    throw new ApiError(
      400,
      "El resultado de la consulta es obligatorio.",
      "INVALID_BODY",
    );
  }
  if (resultado.length > 4000) {
    throw new ApiError(
      400,
      "El resultado no puede superar 4000 caracteres.",
      "INVALID_BODY",
    );
  }

  const observacion =
    typeof input.observacion === "string" ? input.observacion.trim() : "";
  if (observacion.length > 4000) {
    throw new ApiError(
      400,
      "La observación no puede superar 4000 caracteres.",
      "INVALID_BODY",
    );
  }

  const antesResult = await client.query<{
    id: string;
    codigo_compromiso: string;
    validacion_estado: string | null;
    validacion_resultado: string | null;
    validacion_observacion: string | null;
    validacion_respondida_en: string | Date | null;
    es_validado_humano: boolean;
  }>(
    `
    select
      c.id::text as id,
      c.codigo_compromiso,
      c.validacion_estado,
      c.validacion_resultado,
      c.validacion_observacion,
      c.validacion_respondida_en,
      c.es_validado_humano
    from core.compromisos c
    where (c.id::text = $1 or c.codigo_compromiso = $1)
      and c.anulado_en is null
      and c.clase = 'compromiso'
    for update
    `,
    [id],
  );

  const antes = antesResult.rows[0];
  if (!antes) {
    throw new ApiError(
      404,
      "El compromiso no existe o no está disponible para validar.",
      "NOT_FOUND",
    );
  }

  const actualizadoResult = await client.query<{
    validacion_respondida_en: string | Date;
  }>(
    `
    update core.compromisos
       set validacion_estado = $1,
           validacion_resultado = $2,
           validacion_observacion = $3,
           validacion_respondida_en = now(),
           validacion_usuario_id = $4,
           es_validado_humano = $6,
           updated_at = now(),
           updated_by = $4
     where id = $5
     returning validacion_respondida_en
    `,
    [
      estado,
      resultado,
      observacion || null,
      ctx.usuarioId,
      antes.id,
      estado === "VALIDADO",
    ],
  );

  const respondidaEn = actualizadoResult.rows[0]?.validacion_respondida_en ?? null;

  await auditChange(client, {
    tabla: "core.compromisos",
    registroId: antes.id,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: {
      validacion_estado: antes.validacion_estado,
      validacion_resultado: antes.validacion_resultado,
      validacion_observacion: antes.validacion_observacion,
      validacion_respondida_en: iso(antes.validacion_respondida_en),
      es_validado_humano: antes.es_validado_humano,
    },
    despues: {
      validacion_estado: estado,
      validacion_resultado: resultado,
      validacion_observacion: observacion || null,
      validacion_respondida_en: iso(respondidaEn),
      es_validado_humano: estado === "VALIDADO",
    },
  });

  const itemResult = await client.query<ValidacionRow>(
    `${SELECT_VALIDACION} where c.id = $1`,
    [antes.id],
  );
  const item = itemResult.rows[0];
  if (!item) {
    throw new ApiError(
      404,
      "El compromiso no existe o no está disponible para validar.",
      "NOT_FOUND",
    );
  }
  return mapItem(item);
}

/* ------------------------------------------------------------------ */
/* Recordatorios y reporte mensual (estructura, sin envío automático)  */
/* ------------------------------------------------------------------ */

export type RecordatorioCompromiso = {
  id: string;
  codigo: string;
  accion: string;
  registradoEn: string | null;
  validacionLimite: string | null;
  fueraDePlazo: boolean;
};

export type RecordatorioArea = {
  unidadId: number | null;
  unidadSiglas: string | null;
  unidadNombre: string | null;
  pendientes: number;
  fueraDePlazo: number;
  compromisos: RecordatorioCompromiso[];
};

export type RecordatoriosValidacion = {
  generadoEn: string;
  totalPendientes: number;
  totalFueraDePlazo: number;
  areas: RecordatorioArea[];
  envioAutomatico: false;
  limitacion: string;
};

const LIMITACION_ENVIO =
  "No hay tarea programada (cron) en el proyecto ni un correo de destinatario por área en core.cat_unidades_organicas. Este endpoint devuelve la estructura de recordatorios calculada; no envía correos ni marca envíos como realizados.";

/**
 * Estructura de recordatorios de validación: pendientes agrupados por área
 * responsable, con el plazo de 24 h y la marca de fuera de plazo.
 *
 * No envía nada: el proyecto no tiene cron ni destinatario por área. El campo
 * `envioAutomatico` es siempre `false` y `limitacion` explica el motivo.
 */
export async function listarRecordatoriosValidacion(
  client: PoolClient,
): Promise<RecordatoriosValidacion> {
  const result = await client.query<{
    id: string;
    codigo: string;
    accion: string;
    unidad_id: number | null;
    unidad_siglas: string | null;
    unidad_nombre: string | null;
    registrado_en: string | Date | null;
    validacion_limite: string | Date | null;
    fuera_de_plazo: boolean | null;
  }>(
    `
    select
      c.id::text as id,
      c.codigo_compromiso as codigo,
      c.accion_compromiso as accion,
      c.unidad_responsable_id as unidad_id,
      uo.siglas as unidad_siglas,
      uo.nombre_completo as unidad_nombre,
      c.created_at as registrado_en,
      c.validacion_limite,
      (
        c.validacion_limite is not null
        and c.validacion_limite < now()
      ) as fuera_de_plazo
    from core.compromisos c
    left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
    where c.anulado_en is null
      and c.clase = 'compromiso'
      and c.validacion_estado = 'PENDIENTE'
    order by
      uo.siglas nulls last,
      (c.validacion_limite is not null and c.validacion_limite < now()) desc,
      c.validacion_limite asc nulls last,
      c.created_at asc
    `,
  );

  const areas = new Map<string, RecordatorioArea>();
  let totalPendientes = 0;
  let totalFueraDePlazo = 0;

  for (const row of result.rows) {
    const clave = String(row.unidad_id ?? "sin-unidad");
    let area = areas.get(clave);
    if (!area) {
      area = {
        unidadId: row.unidad_id,
        unidadSiglas: row.unidad_siglas,
        unidadNombre: row.unidad_nombre,
        pendientes: 0,
        fueraDePlazo: 0,
        compromisos: [],
      };
      areas.set(clave, area);
    }

    const fueraDePlazo = Boolean(row.fuera_de_plazo);
    area.pendientes += 1;
    if (fueraDePlazo) area.fueraDePlazo += 1;
    totalPendientes += 1;
    if (fueraDePlazo) totalFueraDePlazo += 1;

    area.compromisos.push({
      id: row.id,
      codigo: row.codigo,
      accion: row.accion,
      registradoEn: iso(row.registrado_en),
      validacionLimite: iso(row.validacion_limite),
      fueraDePlazo,
    });
  }

  return {
    generadoEn: new Date().toISOString(),
    totalPendientes,
    totalFueraDePlazo,
    areas: [...areas.values()],
    envioAutomatico: false,
    limitacion: LIMITACION_ENVIO,
  };
}

export type ReporteMensualArea = {
  unidadId: number | null;
  unidadSiglas: string | null;
  unidadNombre: string | null;
  total: number;
  pendientes: number;
  fueraDePlazo: number;
  validadas: number;
  observadas: number;
};

export type ReporteMensualValidacion = {
  anio: number;
  mes: number;
  desde: string;
  hasta: string;
  total: number;
  pendientes: number;
  fueraDePlazo: number;
  validadas: number;
  observadas: number;
  porArea: ReporteMensualArea[];
  generadoEn: string;
  envioAutomatico: false;
  limitacion: string;
};

function dos(valor: number): string {
  return String(valor).padStart(2, "0");
}

function mesActualLima(): { anio: number; mes: number } {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const anio = Number(partes.find((parte) => parte.type === "year")?.value);
  const mes = Number(partes.find((parte) => parte.type === "month")?.value);
  return {
    anio: Number.isFinite(anio) && anio > 0 ? anio : new Date().getUTCFullYear(),
    mes: Number.isFinite(mes) && mes >= 1 && mes <= 12 ? mes : 1,
  };
}

/**
 * Reporte mensual de validación: compromisos registrados en el mes (hora de
 * Lima) con su estado de validación y desglose por área responsable.
 *
 * No envía nada: `envioAutomatico` es `false` y `limitacion` explica que falta
 * un cron y un destinatario por área.
 */
export async function getReporteMensualValidacion(
  client: PoolClient,
  opciones: { anio?: number; mes?: number } = {},
): Promise<ReporteMensualValidacion> {
  const actual = mesActualLima();
  const anio = opciones.anio ?? actual.anio;
  const mes = opciones.mes ?? actual.mes;

  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    throw new ApiError(400, "El año debe estar entre 2000 y 2100.", "INVALID_DATE");
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    throw new ApiError(400, "El mes debe estar entre 1 y 12.", "INVALID_DATE");
  }

  const result = await client.query<{
    unidad_id: number | null;
    unidad_siglas: string | null;
    unidad_nombre: string | null;
    total: number;
    pendientes: number;
    fuera_de_plazo: number;
    validadas: number;
    observadas: number;
  }>(
    `
    select
      c.unidad_responsable_id as unidad_id,
      uo.siglas as unidad_siglas,
      uo.nombre_completo as unidad_nombre,
      count(*)::int as total,
      (count(*) filter (where c.validacion_estado = 'PENDIENTE'))::int as pendientes,
      (count(*) filter (
         where c.validacion_estado = 'PENDIENTE'
           and c.validacion_limite is not null
           and c.validacion_limite < now()
       ))::int as fuera_de_plazo,
      (count(*) filter (where c.validacion_estado = 'VALIDADO'))::int as validadas,
      (count(*) filter (where c.validacion_estado = 'OBSERVADO'))::int as observadas
    from core.compromisos c
    left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
    where c.anulado_en is null
      and c.clase = 'compromiso'
      and c.created_at >= make_timestamptz($1, $2, 1, 0, 0, 0, 'America/Lima')
      and c.created_at < make_timestamptz($1, $2, 1, 0, 0, 0, 'America/Lima') + interval '1 month'
    group by c.unidad_responsable_id, uo.siglas, uo.nombre_completo
    order by total desc, uo.siglas nulls last
    `,
    [anio, mes],
  );

  const porArea: ReporteMensualArea[] = result.rows.map((row) => ({
    unidadId: row.unidad_id,
    unidadSiglas: row.unidad_siglas,
    unidadNombre: row.unidad_nombre,
    total: row.total,
    pendientes: row.pendientes,
    fueraDePlazo: row.fuera_de_plazo,
    validadas: row.validadas,
    observadas: row.observadas,
  }));

  const total = porArea.reduce((suma, area) => suma + area.total, 0);
  const pendientes = porArea.reduce((suma, area) => suma + area.pendientes, 0);
  const fueraDePlazo = porArea.reduce(
    (suma, area) => suma + area.fueraDePlazo,
    0,
  );
  const validadas = porArea.reduce((suma, area) => suma + area.validadas, 0);
  const observadas = porArea.reduce((suma, area) => suma + area.observadas, 0);

  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();

  return {
    anio,
    mes,
    desde: `${anio}-${dos(mes)}-01`,
    hasta: `${anio}-${dos(mes)}-${dos(ultimoDia)}`,
    total,
    pendientes,
    fueraDePlazo,
    validadas,
    observadas,
    porArea,
    generadoEn: new Date().toISOString(),
    envioAutomatico: false,
    limitacion: LIMITACION_ENVIO,
  };
}
