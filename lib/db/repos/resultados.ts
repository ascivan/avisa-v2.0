import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { filtroTexto } from "../busqueda";
import { ApiError } from "../errors";
import { ordenTexto, parsearOrden } from "../orden";
import type { DbSession } from "../tenant";
import { filtroRegionesSql } from "./regiones-filtro";

/**
 * Resultados de reunión: padrón de asistencia.
 *
 * Este repositorio cubre dos cosas que la pantalla `/resultados` necesita y que
 * ninguna otra ruta sirve:
 *
 *  1. Listar reuniones de diálogo para elegir a cuál se le carga la lista de
 *     asistencia (el alta de reunión y su ficha todavía no existen: no hay
 *     `/api/v1/reuniones`, item 72).
 *  2. Vincular, en una sola transacción, la lista confirmada de asistentes a
 *     `core.reunion_participantes`. Cada fila se aísla con un SAVEPOINT para
 *     poder devolver el detalle por asistente sin abortar el resto.
 *
 * No hay OCR: el texto de la foto de la lista no se reconoce aquí. La lista la
 * escribe y corrige la persona. Lo único que esta capa guarda es el vínculo.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Roles con `core.roles.puede_editar = true`. Es el mismo conjunto que usan los
 * adjuntos (`lib/db/repos/adjuntos.ts`). La tabla `reunion_participantes` no
 * tiene RLS propia (no guarda `nivel_clasificacion`), así que el permiso de
 * escritura se corta aquí antes de tocar la base.
 */
const ROLES_ESCRITURA = new Set([
  "administrador",
  "sectorista",
  "direccion_oaipcs",
  "servicio_agente",
  "auditor",
  "analista_cualitativo",
  "curador_politica",
]);

function puedeEditar(rolCodigo: string): boolean {
  return ROLES_ESCRITURA.has(rolCodigo);
}

/** Roles con `core.roles.puede_eliminar = true`: sólo sectorista y administrador. */
const ROLES_ELIMINAR = new Set(["administrador", "sectorista"]);

function puedeEliminar(rolCodigo: string): boolean {
  return ROLES_ELIMINAR.has(rolCodigo);
}

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
const MAX_ASISTENTES = 300;

export type ReunionResumen = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  /** `YYYY-MM-DD` en horario de Lima. */
  fecha: string;
  lugar: string | null;
  casoCodigo: string | null;
  casoNombre: string | null;
  asistentes: number;
};

export type ReunionesResultado = {
  items: ReunionResumen[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
};

export type ReunionesQuery = {
  q?: string;
  /** Región heredada del caso vinculado. */
  region?: string;
  /** Varias regiones (regiones del sectorista elegido en la cabecera). */
  regiones?: string[];
  sort?: string;
  page?: number;
  pageSize?: number;
};

const REUNION_REGION = "coalesce(reg.nombre, rp.nombre)";
const REUNION_FROM = `
  from core.reuniones_dialogo r
  left join core.casos c on c.id = r.caso_id
  left join core.regiones rp on rp.id = c.region_principal_id
  left join lateral (
    select rg.nombre
      from core.caso_regiones cr
      join core.regiones rg on rg.id = cr.region_id
     where cr.caso_id = c.id
     order by cr.es_principal desc, rg.nombre
     limit 1
  ) reg on true`;

/** Columnas ordenables (`sort=columna:asc|desc`) sobre todos los registros. */
const SORTS_REUNIONES: Record<string, string> = {
  codigo: ordenTexto("coalesce(r.codigo_reunion, '')"),
  titulo: ordenTexto("coalesce(r.titulo, '')"),
  fecha: "r.fecha",
  lugar: ordenTexto("coalesce(r.lugar, '')"),
  caso: ordenTexto("coalesce(c.codigo_caso, '')"),
  asistentes:
    "(select count(*)::int from core.reunion_participantes p where p.reunion_id = r.id and p.asistio)",
};

type FilaReunion = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string;
  lugar: string | null;
  caso_codigo: string | null;
  caso_nombre: string | null;
  asistentes: string | number;
};

/**
 * Lista reuniones ordenadas por fecha descendente. Sin filtro devuelve las más
 * recientes: la pantalla de asistencia suele cargar la reunión de hoy.
 */
export async function listarReuniones(
  client: PoolClient,
  query: ReunionesQuery,
): Promise<ReunionesResultado> {
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.trunc(query.pageSize ?? DEFAULT_PAGE_SIZE)),
  );

  const termino = (query.q ?? "").trim();
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (valor: unknown) => {
    params.push(valor);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    [
      "coalesce(r.codigo_reunion, '')",
      "coalesce(r.titulo, '')",
      "coalesce(r.lugar, '')",
      "coalesce(c.codigo_caso, '')",
      "coalesce(c.nombre_caso, '')",
    ],
    termino,
    bind,
  );
  if (porTexto) where.push(porTexto);

  const region = query.region?.trim();
  if (region) {
    where.push(
      `core.normalizar_ref(${REUNION_REGION}) = core.normalizar_ref(${bind(region)})`,
    );
  }
  const porRegiones = filtroRegionesSql(
    REUNION_REGION,
    query.regiones,
    bind,
  );
  if (porRegiones) where.push(porRegiones);

  const filtro = where.length ? `where ${where.join(" and ")}` : "";

  const totalRes = await client.query<{ total: number }>(
    `select count(*)::int as total
       ${REUNION_FROM}
       ${filtro}`,
    params,
  );
  const total = totalRes.rows[0]?.total ?? 0;

  const offset = (page - 1) * pageSize;
  const order = parsearOrden(query.sort, SORTS_REUNIONES, "r.fecha desc, r.id", {
    desempate: "r.id asc",
  });
  const { rows } = await client.query<FilaReunion>(
    `select
        r.id::text as id,
        r.codigo_reunion as codigo,
        r.titulo,
        to_char((r.fecha at time zone 'America/Lima')::date, 'YYYY-MM-DD') as fecha,
        r.lugar,
        c.codigo_caso as caso_codigo,
        c.nombre_caso as caso_nombre,
        (select count(*)::int
           from core.reunion_participantes p
          where p.reunion_id = r.id and p.asistio) as asistentes
       ${REUNION_FROM}
       ${filtro}
      order by ${order}
      limit ${pageSize} offset ${offset}`,
    params,
  );

  return {
    items: rows.map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      titulo: fila.titulo,
      fecha: fila.fecha,
      lugar: fila.lugar,
      casoCodigo: fila.caso_codigo,
      casoNombre: fila.caso_nombre,
      asistentes: Number(fila.asistentes ?? 0),
    })),
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
  };
}

export type AsistenteEntrada = {
  nombre?: string | null;
  cargo?: string | null;
  actorId?: string | null;
  /** Organización o institución del participante (un actor o null). */
  institucionUid?: string | null;
  /** `true` si asistió; por defecto `true`. */
  asistio?: boolean;
  omitido?: boolean;
};

export type EstadoAsistente = "vinculado" | "omitido" | "error";

export type ResultadoAsistente = {
  nombre: string;
  actorId: string | null;
  estado: EstadoAsistente;
  motivo: string | null;
};

export type VinculacionResultado = {
  reunionId: string;
  items: ResultadoAsistente[];
  resumen: {
    total: number;
    vinculados: number;
    omitidos: number;
    errores: number;
  };
  generatedAt: string;
};

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

/**
 * Vincula los asistentes confirmados a la reunión.
 *
 * Reglas por fila:
 *  - `omitido` (o sin `actorId`) → se declara «omitido», no toca la base.
 *  - `actorId` válido → UPSERT en `core.reunion_participantes`; si el actor no
 *    existe (FK 23503) la fila se marca «error» y las demás continúan.
 *
 * Todo ocurre dentro de la transacción que abre `withSession`; los SAVEPOINT
 * aíslan el fallo de una fila para poder devolver el detalle por asistente.
 * Al final se marca `asistencia_registrada = true` (si la columna existe).
 */
export async function vincularAsistentes(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  asistentes: readonly AsistenteEntrada[],
): Promise<VinculacionResultado> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para registrar la asistencia de la reunión.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }
  if (!Array.isArray(asistentes) || asistentes.length === 0) {
    throw new ApiError(
      422,
      "La lista de asistentes está vacía.",
      "ASISTENTES_VACIO",
    );
  }
  if (asistentes.length > MAX_ASISTENTES) {
    throw new ApiError(
      422,
      `La lista supera el máximo de ${MAX_ASISTENTES} asistentes por envío.`,
      "ASISTENTES_DEMASIADOS",
    );
  }

  const reunion = await client.query(
    `select 1 from core.reuniones_dialogo where id = $1::uuid`,
    [reunionId],
  );
  if (reunion.rowCount === 0) {
    throw new ApiError(
      404,
      "La reunión no existe o no es accesible con la sesión actual.",
      "REUNION_NO_ENCONTRADA",
    );
  }

  const items: ResultadoAsistente[] = [];
  let vinculados = 0;

  for (let i = 0; i < asistentes.length; i += 1) {
    const entrada = asistentes[i] ?? {};
    const nombre = texto(entrada.nombre).slice(0, 255);
    const cargo = texto(entrada.cargo).slice(0, 100) || null;
    const actorId = texto(entrada.actorId) || null;
    const institucionUid = texto(entrada.institucionUid) || null;
    const asistio = entrada.asistio === false ? false : true;
    const etiqueta = nombre || "(sin nombre)";

    if (entrada.omitido || !actorId) {
      items.push({
        nombre: etiqueta,
        actorId,
        estado: "omitido",
        motivo: entrada.omitido
          ? "Omitido por quien revisó la lista."
          : "Sin actor del directorio vinculado.",
      });
      continue;
    }

    if (!UUID_RE.test(actorId)) {
      items.push({
        nombre: etiqueta,
        actorId,
        estado: "error",
        motivo: "El identificador de actor no es válido.",
      });
      continue;
    }
    if (institucionUid && !UUID_RE.test(institucionUid)) {
      items.push({
        nombre: etiqueta,
        actorId,
        estado: "error",
        motivo: "El identificador de institución no es válido.",
      });
      continue;
    }

    const savepoint = `sp_asistente_${i}`;
    await client.query(`savepoint ${savepoint}`);
    try {
      await client.query(
        `insert into core.reunion_participantes
            (reunion_id, actor_uid, institucion_uid, cargo, asistio)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5)
         on conflict (reunion_id, actor_uid) do update
            set institucion_uid = coalesce(excluded.institucion_uid, core.reunion_participantes.institucion_uid),
                cargo = coalesce(excluded.cargo, core.reunion_participantes.cargo),
                asistio = excluded.asistio`,
        [reunionId, actorId, institucionUid, cargo, asistio],
      );
      await client.query(`release savepoint ${savepoint}`);
      await auditChange(client, {
        tabla: "core.reunion_participantes",
        registroId: `${reunionId}:${actorId}`,
        accion: "UPDATE",
        usuarioId: scope.usuarioId,
        rolCodigo: scope.rolCodigo,
        despues: {
          reunionId,
          actorUid: actorId,
          institucionUid,
          cargo,
          asistio,
        },
      });
      items.push({
        nombre: etiqueta,
        actorId,
        estado: "vinculado",
        motivo: null,
      });
      vinculados += 1;
    } catch (error) {
      await client.query(`rollback to savepoint ${savepoint}`);
      const codigo = (error as { code?: string }).code;
      items.push({
        nombre: etiqueta,
        actorId,
        estado: "error",
        motivo:
          codigo === "23503"
            ? "El actor no existe en el directorio."
            : "No se pudo vincular al actor.",
      });
    }
  }

  // La marca de la matriz (`asistencia_registrada`, migración 42) es un extra:
  // si la columna no existe todavía, la transacción sigue sin fallar.
  if (vinculados > 0) {
    await client.query(`savepoint sp_marca_asistencia`);
    try {
      await client.query(
        `update core.reuniones_dialogo
            set asistencia_registrada = true
          where id = $1::uuid`,
        [reunionId],
      );
      await client.query(`release savepoint sp_marca_asistencia`);
    } catch {
      await client.query(`rollback to savepoint sp_marca_asistencia`);
    }
  }

  const omitidos = items.filter((item) => item.estado === "omitido").length;
  const errores = items.filter((item) => item.estado === "error").length;

  return {
    reunionId,
    items,
    resumen: {
      total: items.length,
      vinculados,
      omitidos,
      errores,
    },
    generatedAt: new Date().toISOString(),
  };
}

export type ImagenAdjuntoReunion = {
  id: string;
  nombre: string;
  mime: string | null;
  contenido: Buffer;
};

/**
 * Devuelve el binario de un adjunto sólo si pertenece a la reunión indicada.
 * Lo usa el adaptador de extracción: nunca se procesa una imagen de otra
 * entidad ni de otra sesión.
 */
export async function obtenerImagenDeReunion(
  client: PoolClient,
  reunionId: string,
  adjuntoId: string,
): Promise<ImagenAdjuntoReunion | null> {
  if (!UUID_RE.test(reunionId) || !UUID_RE.test(adjuntoId)) return null;

  const { rows } = await client.query<{
    id: string;
    nombre: string;
    mime: string | null;
    contenido: Buffer | null;
  }>(
    `select id::text as id, nombre, mime, contenido
       from core.adjunto
      where id = $1::uuid
        and entidad_tipo = 'reunion'
        and entidad_id = $2::uuid
        and anulado_en is null`,
    [adjuntoId, reunionId],
  );

  const fila = rows[0];
  if (!fila || !fila.contenido) return null;

  return {
    id: fila.id,
    nombre: fila.nombre,
    mime: fila.mime,
    contenido: fila.contenido,
  };
}

/** Participante de una reunión, sin datos personales: `tieneTelefono` es metadato. */
export type ParticipanteReunion = {
  actorId: string;
  nombre: string;
  cargo: string | null;
  organizacion: string | null;
  /** Organización o institución explícita del participante (o null). */
  institucionUid: string | null;
  asistencia: boolean;
  /** `telefono_cifrado is not null`: indica si hay contacto, nunca su valor. */
  tieneTelefono: boolean;
};

/** Resumen con la marca de programación, que el listado no expone. */
export type ReunionDetalle = ReunionResumen & {
  programada: boolean;
  region?: string | null;
  duracionMinutos?: number | null;
};

export type ParticipantesReunionResultado = {
  items: ParticipanteReunion[];
  reunion: ReunionDetalle;
  generatedAt: string;
};

type FilaReunionDetalle = {
  id: string;
  codigo: string | null;
  titulo: string | null;
  fecha: string;
  lugar: string | null;
  programada: boolean;
  region: string | null;
  duracion_minutos: number | null;
  caso_codigo: string | null;
  caso_nombre: string | null;
  asistentes: string | number;
};

type FilaParticipante = {
  actor_id: string;
  nombre: string;
  cargo: string | null;
  organizacion: string | null;
  institucion_uid: string | null;
  asistencia: boolean;
  tiene_telefono: boolean;
};

/**
 * Participantes de una reunión con su metadato de contacto.
 *
 * El teléfono real NO se lee aquí: sólo se pregunta si existe
 * (`telefono_cifrado is not null`), porque el descifrado tiene su propio
 * endpoint auditado (`POST /api/v1/actors/pii`). Bajo RLS, los perfiles sin
 * nivel de clasificación bastante ven el metadato en `false`.
 */
export async function listarParticipantesReunion(
  client: PoolClient,
  reunionId: string,
): Promise<ParticipantesReunionResultado> {
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }

  const reunion = await client.query<FilaReunionDetalle>(
    `select
        r.id::text as id,
        r.codigo_reunion as codigo,
        r.titulo,
        to_char((r.fecha at time zone 'America/Lima')::date, 'YYYY-MM-DD') as fecha,
        r.lugar,
        r.programada,
        r.region_texto as region,
        r.duracion_minutos,
        c.codigo_caso as caso_codigo,
        c.nombre_caso as caso_nombre,
        (select count(*)::int
           from core.reunion_participantes p
          where p.reunion_id = r.id and p.asistio) as asistentes
       from core.reuniones_dialogo r
       left join core.casos c on c.id = r.caso_id
      where r.id = $1::uuid`,
    [reunionId],
  );

  const cabecera = reunion.rows[0];
  if (!cabecera) {
    throw new ApiError(
      404,
      "La reunión no existe o no es accesible con la sesión actual.",
      "REUNION_NO_ENCONTRADA",
    );
  }

  const { rows } = await client.query<FilaParticipante>(
    `select
        p.actor_uid::text as actor_id,
        a.nombre_actual as nombre,
        coalesce(nullif(btrim(p.cargo), ''), nullif(btrim(a.cargo_actual), '')) as cargo,
        coalesce(inst.nombre_actual, org.nombre_actual) as organizacion,
        p.institucion_uid::text as institucion_uid,
        p.asistio as asistencia,
        exists (
          select 1 from core.actor_datos_personales d
           where d.actor_uid = p.actor_uid
             and d.telefono_cifrado is not null
        ) as tiene_telefono
       from core.reunion_participantes p
       join core.actores a on a.actor_uid = p.actor_uid
       left join core.actores inst on inst.actor_uid = p.institucion_uid
       left join lateral (
         select m.organizacion_uid
           from core.actor_membresia m
          where m.persona_uid = p.actor_uid
            and (m.valid_from is null or m.valid_from <= current_date)
            and (m.valid_to is null or m.valid_to > current_date)
          order by m.valid_from desc nulls last
          limit 1
       ) memb on true
       left join core.actores org on org.actor_uid = memb.organizacion_uid
      where p.reunion_id = $1::uuid
      order by a.nombre_actual`,
    [reunionId],
  );

  return {
    items: rows.map((fila) => ({
      actorId: fila.actor_id,
      nombre: fila.nombre,
      cargo: fila.cargo,
      organizacion: fila.organizacion,
      institucionUid: fila.institucion_uid,
      asistencia: fila.asistencia,
      tieneTelefono: fila.tiene_telefono,
    })),
    reunion: {
      id: cabecera.id,
      codigo: cabecera.codigo,
      titulo: cabecera.titulo,
      fecha: cabecera.fecha,
      lugar: cabecera.lugar,
      casoCodigo: cabecera.caso_codigo,
      casoNombre: cabecera.caso_nombre,
      asistentes: Number(cabecera.asistentes ?? 0),
      programada: cabecera.programada,
      region: cabecera.region,
      duracionMinutos: cabecera.duracion_minutos,
    },
    generatedAt: new Date().toISOString(),
  };
}

/**
 * «Iniciar la reunión ahora».
 *
 * `core.reuniones_dialogo` no tiene columna de estado; el par que sí existe es
 * `fecha` + `programada`. Iniciar la reunión es moverla al instante actual y
 * marcarla como no programada (`programada = false`). No se inventa un estado
 * que la tabla no guarda.
 */
export async function iniciarReunion(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
): Promise<ReunionDetalle> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para iniciar la reunión.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }

  const { rows } = await client.query<FilaReunionDetalle>(
    `with actualizada as (
       update core.reuniones_dialogo
          set fecha = now(),
              programada = false,
              updated_at = now()
        where id = $1::uuid
       returning id, codigo_reunion, titulo, fecha, lugar, programada, caso_id, region_texto, duracion_minutos
     )
     select
         a.id::text as id,
         a.codigo_reunion as codigo,
         a.titulo,
         to_char((a.fecha at time zone 'America/Lima')::date, 'YYYY-MM-DD') as fecha,
         a.lugar,
         a.programada,
         a.region_texto as region,
         a.duracion_minutos,
         c.codigo_caso as caso_codigo,
         c.nombre_caso as caso_nombre,
         (select count(*)::int
            from core.reunion_participantes p
           where p.reunion_id = a.id and p.asistio) as asistentes
       from actualizada a
       left join core.casos c on c.id = a.caso_id`,
    [reunionId],
  );

  const fila = rows[0];
  if (!fila) {
    // Sin filas puede ser «no existe» o una RLS que niega la escritura. Se
    // distingue preguntando por la existencia: prometer un 404 cuando el
    // registro existe pero está protegido confunde a quien lo intenta.
    const existe = await client.query(
      `select 1 from core.reuniones_dialogo where id = $1::uuid`,
      [reunionId],
    );
    if (existe.rowCount === 0) {
      throw new ApiError(
        404,
        "La reunión no existe o no es accesible con la sesión actual.",
        "REUNION_NO_ENCONTRADA",
      );
    }
    throw new ApiError(
      403,
      "Sin permiso para modificar esta reunión.",
      "SIN_PERMISO",
    );
  }

  return {
    id: fila.id,
    codigo: fila.codigo,
    titulo: fila.titulo,
    fecha: fila.fecha,
    lugar: fila.lugar,
    casoCodigo: fila.caso_codigo,
    casoNombre: fila.caso_nombre,
    asistentes: Number(fila.asistentes ?? 0),
    programada: fila.programada,
    region: fila.region,
    duracionMinutos: fila.duracion_minutos,
  };
}

/* ------------------------------------------------------------------ */
/* Alta, ficha, programación y participantes                          */
/* ------------------------------------------------------------------ */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ORIGENES_DATO = new Set([
  "MANUAL",
  "KAG",
  "WORKFLOW",
  "AVISA_HISTORICO",
  "WHATSAPP",
]);

function esFechaIso(valor: string): boolean {
  if (!ISO_DATE_RE.test(valor)) return false;
  const fecha = new Date(`${valor}T12:00:00Z`);
  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

function validarOrigen(valor: unknown): string | null {
  const textoValor = texto(valor).toUpperCase();
  return textoValor && ORIGENES_DATO.has(textoValor) ? textoValor : null;
}

/** Entrada de alta/edición de reunión (la misma que usa el modal). */
export type ReunionEntrada = {
  titulo?: string | null;
  localId?: string | null;
  localNombre?: string | null;
  region?: string | null;
  /** `YYYY-MM-DD`; se interpreta al mediodía de Lima. */
  fechaInicio?: string | null;
  casoCodigo?: string | null;
  tipoId?: number | null;
  programada?: boolean;
  origenDato?: string | null;
  participantes?: readonly AsistenteEntrada[];
};

/** Ficha completa de reunión (contrato de `GET /api/v1/reuniones/{id}`). */
export type ReunionFicha = ReunionDetalle & {
  casoId: string | null;
  convocanteUnidadId: number | null;
  tipoId: number | null;
  tipoNombre: string | null;
  responsableUsuarioId: string | null;
  nivelClasificacion: number | null;
  origenDato: string | null;
  confidence: number | null;
  esValidadoHumano: boolean;
  asistenciaRegistrada: boolean | null;
  actaAm: boolean | null;
  relatoriaRegistrada: boolean | null;
  publicacionRegistrada: boolean | null;
  notaPublicacionUrl: string | null;
  archivadoEn: string | null;
};

type FilaReunionFicha = FilaReunionDetalle & {
  caso_id: string | null;
  convocante_unidad_id: number | null;
  tipo_id: number | null;
  tipo_nombre: string | null;
  responsable_usuario_id: string | null;
  nivel_clasificacion: number | null;
  origen_dato: string | null;
  confidence: string | number | null;
  es_validado_humano: boolean;
  asistencia_registrada: boolean | null;
  acta_am: boolean | null;
  relatoria_registrada: boolean | null;
  publicacion_registrada: boolean | null;
  nota_publicacion_url: string | null;
  archivado_en: Date | string | null;
};

async function resolverCasoId(
  client: PoolClient,
  codigo: unknown,
): Promise<string | null> {
  const ref = texto(codigo);
  if (!ref) return null;
  const { rows } = await client.query<{ id: string }>(
    `select id::text as id
       from core.casos
      where codigo_caso = $1 or id::text = $1
      limit 1`,
    [ref],
  );
  if (!rows[0]) {
    throw new ApiError(
      422,
      `El caso «${ref}» no existe.`,
      "CASO_NO_ENCONTRADO",
    );
  }
  return rows[0].id;
}

async function resolverLocal(
  client: PoolClient,
  localId: unknown,
  localNombre: unknown,
): Promise<{ nombre: string | null; region: string | null }> {
  const id = texto(localId);
  const nombre = texto(localNombre);
  if (id && UUID_RE.test(id)) {
    const { rows } = await client.query<{
      nombre: string;
      region: string | null;
    }>(
      `select l.nombre, rg.nombre as region
         from core.locales l
         left join core.distritos d on d.id = l.distrito_id
         left join core.provincias p on p.id = d.provincia_id
         left join core.regiones rg on rg.id = p.region_id
        where l.id = $1::uuid
        limit 1`,
      [id],
    );
    if (rows[0]) {
      return { nombre: rows[0].nombre, region: rows[0].region };
    }
  }
  return { nombre: nombre || null, region: null };
}

async function leerReunionDetalle(
  client: PoolClient,
  reunionId: string,
): Promise<ReunionDetalle> {
  const { rows } = await client.query<FilaReunionDetalle>(
    `select
        r.id::text as id,
        r.codigo_reunion as codigo,
        r.titulo,
        to_char((r.fecha at time zone 'America/Lima')::date, 'YYYY-MM-DD') as fecha,
        r.lugar,
        r.programada,
        r.region_texto as region,
        r.duracion_minutos,
        c.codigo_caso as caso_codigo,
        c.nombre_caso as caso_nombre,
        (select count(*)::int
           from core.reunion_participantes p
          where p.reunion_id = r.id and p.asistio) as asistentes
       from core.reuniones_dialogo r
       left join core.casos c on c.id = r.caso_id
      where r.id = $1::uuid`,
    [reunionId],
  );
  const fila = rows[0];
  if (!fila) {
    throw new ApiError(
      404,
      "La reunión no existe o no es accesible con la sesión actual.",
      "REUNION_NO_ENCONTRADA",
    );
  }
  return {
    id: fila.id,
    codigo: fila.codigo,
    titulo: fila.titulo,
    fecha: fila.fecha,
    lugar: fila.lugar,
    casoCodigo: fila.caso_codigo,
    casoNombre: fila.caso_nombre,
    asistentes: Number(fila.asistentes ?? 0),
    programada: fila.programada,
    region: fila.region,
    duracionMinutos: fila.duracion_minutos,
  };
}

/**
 * Crea una reunión de diálogo con código único (`RD-<año>-NNN`).
 *
 * El código lo emite `core.siguiente_codigo_reunion()` (contador monótono por
 * año). Si dos altas concurrentes chocan en el UNIQUE, se reintenta con el
 * siguiente número: el contador nunca se reutiliza.
 *
 * Los participantes del cuerpo se vinculan en la misma transacción con
 * `vincularAsistentes` (UPSERT por `(reunion_id, actor_uid)`).
 */
export async function crearReunion(
  client: PoolClient,
  scope: DbSession,
  entrada: ReunionEntrada,
): Promise<ReunionDetalle> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para crear reuniones.",
      "SIN_PERMISO",
    );
  }

  const titulo = texto(entrada.titulo).slice(0, 255) || "Reunión de diálogo";
  const fechaIso = texto(entrada.fechaInicio);
  if (fechaIso && !esFechaIso(fechaIso)) {
    throw new ApiError(
      422,
      "La fecha de inicio no es válida (use YYYY-MM-DD).",
      "FECHA_INVALIDA",
    );
  }

  const casoId = await resolverCasoId(client, entrada.casoCodigo);
  const local = await resolverLocal(
    client,
    entrada.localId,
    entrada.localNombre,
  );
  const region = texto(entrada.region) || local.region || null;
  const tipoId =
    typeof entrada.tipoId === "number" && Number.isInteger(entrada.tipoId)
      ? entrada.tipoId
      : null;
  const programada = entrada.programada === false ? false : true;
  const origen = validarOrigen(entrada.origenDato) ?? "WORKFLOW";

  let codigo: string | null = null;
  let reunionId: string | null = null;
  for (let intento = 0; intento < 5 && !reunionId; intento += 1) {
    await client.query("savepoint sp_reunion_codigo");
    try {
      const codigoRes = await client.query<{ codigo: string }>(
        `select core.siguiente_codigo_reunion() as codigo`,
      );
      codigo = codigoRes.rows[0]?.codigo ?? null;
      const insert = await client.query<{ id: string }>(
        `insert into core.reuniones_dialogo
            (codigo_reunion, titulo, fecha, lugar, region_texto, caso_id,
             tipo_id, programada, origen_dato, nivel_clasificacion,
             es_validado_humano, responsable_usuario_id)
         values ($1, $2,
                 coalesce(($3::date + time '12:00') at time zone 'America/Lima', now()),
                 $4, $5, $6::uuid, $7, $8, $9, 2, false,
                 (select id from core.usuarios where id = $10::uuid))
         returning id::text as id`,
        [
          codigo,
          titulo,
          fechaIso || null,
          local.nombre,
          region,
          casoId,
          tipoId,
          programada,
          origen,
          scope.usuarioId,
        ],
      );
      await client.query("release savepoint sp_reunion_codigo");
      reunionId = insert.rows[0]?.id ?? null;
    } catch (error) {
      await client.query("rollback to savepoint sp_reunion_codigo");
      const code = (error as { code?: string }).code;
      if (code !== "23505" || intento === 4) throw error;
    }
  }
  if (!reunionId) {
    throw new ApiError(
      500,
      "No se pudo generar un código único para la reunión.",
      "CODIGO_NO_GENERADO",
    );
  }

  const participantes = entrada.participantes ?? [];
  if (participantes.length > 0) {
    await vincularAsistentes(client, scope, reunionId, participantes);
  }

  await auditChange(client, {
    tabla: "core.reuniones_dialogo",
    registroId: reunionId,
    accion: "INSERT",
    usuarioId: scope.usuarioId,
    rolCodigo: scope.rolCodigo,
    despues: {
      codigo,
      titulo,
      fecha: fechaIso || null,
      lugar: local.nombre,
      region,
      casoId,
      tipoId,
      programada,
      origen,
    },
  });

  return leerReunionDetalle(client, reunionId);
}

/**
 * Actualiza la ficha de una reunión sin mover la fecha al instante actual.
 *
 * Sólo se tocan los campos presentes en `entrada`; `null` limpia el valor.
 * `fechaInicio` se interpreta al mediodía de Lima para que el día no se corra
 * al convertir a `timestamptz`.
 */
export async function actualizarReunion(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  entrada: ReunionEntrada,
): Promise<ReunionDetalle> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para editar reuniones.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }

  const actual = await client.query<{ id: string }>(
    `select id::text as id from core.reuniones_dialogo where id = $1::uuid`,
    [reunionId],
  );
  if (actual.rowCount === 0) {
    throw new ApiError(
      404,
      "La reunión no existe o no es accesible con la sesión actual.",
      "REUNION_NO_ENCONTRADA",
    );
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (columna: string, valor: unknown, cast = "") => {
    params.push(valor);
    sets.push(`${columna} = $${params.length}${cast}`);
  };

  if (entrada.titulo !== undefined) {
    const titulo = texto(entrada.titulo).slice(0, 255);
    if (!titulo) {
      throw new ApiError(
        422,
        "El título de la reunión no puede quedar vacío.",
        "TITULO_VACIO",
      );
    }
    add("titulo", titulo);
  }

  if (entrada.fechaInicio !== undefined) {
    const fechaIso = texto(entrada.fechaInicio);
    if (fechaIso) {
      if (!esFechaIso(fechaIso)) {
        throw new ApiError(
          422,
          "La fecha de inicio no es válida (use YYYY-MM-DD).",
          "FECHA_INVALIDA",
        );
      }
      params.push(fechaIso);
      sets.push(
        `fecha = ($${params.length}::date + time '12:00') at time zone 'America/Lima'`,
      );
    }
  }

  if (entrada.localId !== undefined || entrada.localNombre !== undefined) {
    const local = await resolverLocal(
      client,
      entrada.localId,
      entrada.localNombre,
    );
    add("lugar", local.nombre);
    if (entrada.region === undefined && local.region) {
      add("region_texto", local.region);
    }
  }

  if (entrada.region !== undefined) {
    add("region_texto", texto(entrada.region) || null);
  }

  if (entrada.casoCodigo !== undefined) {
    const casoId = await resolverCasoId(client, entrada.casoCodigo);
    add("caso_id", casoId, "::uuid");
  }

  if (entrada.tipoId !== undefined) {
    add("tipo_id", entrada.tipoId);
  }

  if (entrada.programada !== undefined) {
    add("programada", entrada.programada);
  }

  if (sets.length === 0) {
    return leerReunionDetalle(client, reunionId);
  }

  params.push(reunionId);
  await client.query(
    `update core.reuniones_dialogo
        set ${sets.join(", ")}, updated_at = now()
      where id = $${params.length}::uuid`,
    params,
  );

  await auditChange(client, {
    tabla: "core.reuniones_dialogo",
    registroId: reunionId,
    accion: "UPDATE",
    usuarioId: scope.usuarioId,
    rolCodigo: scope.rolCodigo,
    despues: {
      titulo: entrada.titulo,
      fechaInicio: entrada.fechaInicio,
      localId: entrada.localId,
      localNombre: entrada.localNombre,
      region: entrada.region,
      casoCodigo: entrada.casoCodigo,
      tipoId: entrada.tipoId,
      programada: entrada.programada,
    },
  });

  return leerReunionDetalle(client, reunionId);
}

/** Entrada de programación (fecha, hora, duración y lugar opcional). */
export type ProgramacionEntrada = {
  fecha?: string | null;
  horaInicio?: string | null;
  duracionMinutos?: number | null;
  lugar?: string | null;
};

/**
 * Programa la reunión: fija fecha/hora (hora de Lima), duración y lugar.
 *
 * El aviso a participantes (correo/WhatsApp) lo dispara la SPA después de
 * guardar la programación; este repositorio sólo persiste el estado.
 */
export async function programarReunion(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  entrada: ProgramacionEntrada,
): Promise<ReunionDetalle> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para programar reuniones.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }

  const fechaIso = texto(entrada.fecha);
  if (!fechaIso || !esFechaIso(fechaIso)) {
    throw new ApiError(
      422,
      "La fecha de programación no es válida (use YYYY-MM-DD).",
      "FECHA_INVALIDA",
    );
  }
  const hora = texto(entrada.horaInicio);
  if (!hora || !HORA_RE.test(hora)) {
    throw new ApiError(
      422,
      "La hora de inicio no es válida (use HH:MM).",
      "HORA_INVALIDA",
    );
  }
  const duracion = entrada.duracionMinutos;
  if (
    duracion !== undefined &&
    duracion !== null &&
    (!Number.isInteger(duracion) || duracion <= 0 || duracion > 1440)
  ) {
    throw new ApiError(
      422,
      "La duración debe ser un entero entre 1 y 1440 minutos.",
      "DURACION_INVALIDA",
    );
  }
  const lugar = texto(entrada.lugar) || null;

  const { rows } = await client.query<{ id: string }>(
    `update core.reuniones_dialogo
        set fecha = ($2::date + $3::time) at time zone 'America/Lima',
            programada = true,
            duracion_minutos = coalesce($4, duracion_minutos),
            lugar = coalesce($5, lugar),
            updated_at = now()
      where id = $1::uuid
      returning id::text as id`,
    [reunionId, fechaIso, hora, duracion ?? null, lugar],
  );
  if (!rows[0]) {
    const existe = await client.query(
      `select 1 from core.reuniones_dialogo where id = $1::uuid`,
      [reunionId],
    );
    if (existe.rowCount === 0) {
      throw new ApiError(
        404,
        "La reunión no existe o no es accesible con la sesión actual.",
        "REUNION_NO_ENCONTRADA",
      );
    }
    throw new ApiError(
      403,
      "Sin permiso para modificar esta reunión.",
      "SIN_PERMISO",
    );
  }

  await auditChange(client, {
    tabla: "core.reuniones_dialogo",
    registroId: reunionId,
    accion: "UPDATE",
    usuarioId: scope.usuarioId,
    rolCodigo: scope.rolCodigo,
    despues: {
      fecha: fechaIso,
      horaInicio: hora,
      duracionMinutos: duracion ?? null,
      lugar,
      programada: true,
    },
  });

  return leerReunionDetalle(client, reunionId);
}

/** Ficha completa de una reunión (cabecera + metadatos de clasificación). */
export async function obtenerReunion(
  client: PoolClient,
  reunionId: string,
): Promise<ReunionFicha> {
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }

  const { rows } = await client.query<FilaReunionFicha>(
    `select
        r.id::text as id,
        r.codigo_reunion as codigo,
        r.titulo,
        to_char((r.fecha at time zone 'America/Lima')::date, 'YYYY-MM-DD') as fecha,
        r.lugar,
        r.programada,
        r.region_texto as region,
        r.duracion_minutos,
        r.caso_id::text as caso_id,
        r.convocante_unidad_id,
        r.tipo_id,
        tr.nombre as tipo_nombre,
        r.responsable_usuario_id::text as responsable_usuario_id,
        r.nivel_clasificacion,
        r.origen_dato,
        r.confidence,
        r.es_validado_humano,
        r.asistencia_registrada,
        r.acta_am,
        r.relatoria_registrada,
        r.publicacion_registrada,
        r.nota_publicacion_url,
        r.archivado_en,
        c.codigo_caso as caso_codigo,
        c.nombre_caso as caso_nombre,
        (select count(*)::int
           from core.reunion_participantes p
          where p.reunion_id = r.id and p.asistio) as asistentes
       from core.reuniones_dialogo r
       left join core.casos c on c.id = r.caso_id
       left join core.cat_tipos_reunion tr on tr.id = r.tipo_id
      where r.id = $1::uuid`,
    [reunionId],
  );
  const fila = rows[0];
  if (!fila) {
    throw new ApiError(
      404,
      "La reunión no existe o no es accesible con la sesión actual.",
      "REUNION_NO_ENCONTRADA",
    );
  }

  return {
    id: fila.id,
    codigo: fila.codigo,
    titulo: fila.titulo,
    fecha: fila.fecha,
    lugar: fila.lugar,
    casoCodigo: fila.caso_codigo,
    casoNombre: fila.caso_nombre,
    asistentes: Number(fila.asistentes ?? 0),
    programada: fila.programada,
    region: fila.region,
    duracionMinutos: fila.duracion_minutos,
    casoId: fila.caso_id,
    convocanteUnidadId: fila.convocante_unidad_id,
    tipoId: fila.tipo_id,
    tipoNombre: fila.tipo_nombre,
    responsableUsuarioId: fila.responsable_usuario_id,
    nivelClasificacion: fila.nivel_clasificacion,
    origenDato: fila.origen_dato,
    confidence:
      fila.confidence === null ? null : Number(fila.confidence),
    esValidadoHumano: fila.es_validado_humano,
    asistenciaRegistrada: fila.asistencia_registrada,
    actaAm: fila.acta_am,
    relatoriaRegistrada: fila.relatoria_registrada,
    publicacionRegistrada: fila.publicacion_registrada,
    notaPublicacionUrl: fila.nota_publicacion_url,
    archivadoEn:
      fila.archivado_en === null
        ? null
        : fila.archivado_en instanceof Date
          ? fila.archivado_en.toISOString()
          : String(fila.archivado_en),
  };
}

/** Baja lógica de reunión (`archivado_en`), no DELETE físico. */
export async function archivarReunion(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  motivo?: string | null,
): Promise<{ id: string; archivadoEn: string }> {
  if (!puedeEliminar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para archivar reuniones.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }
  const motivoTexto = texto(motivo).slice(0, 500) || null;

  const { rows } = await client.query<{ id: string; archivado_en: Date }>(
    `update core.reuniones_dialogo
        set archivado_en = now(),
            archivado_por = (select id from core.usuarios where id = $2::uuid),
            motivo_archivo = $3,
            updated_at = now()
      where id = $1::uuid
        and archivado_en is null
      returning id::text as id, archivado_en`,
    [reunionId, scope.usuarioId, motivoTexto],
  );
  const fila = rows[0];
  if (!fila) {
    const existe = await client.query(
      `select 1 from core.reuniones_dialogo where id = $1::uuid`,
      [reunionId],
    );
    if (existe.rowCount === 0) {
      throw new ApiError(
        404,
        "La reunión no existe o no es accesible con la sesión actual.",
        "REUNION_NO_ENCONTRADA",
      );
    }
    throw new ApiError(
      409,
      "La reunión ya estaba archivada.",
      "REUNION_ARCHIVADA",
    );
  }

  await auditChange(client, {
    tabla: "core.reuniones_dialogo",
    registroId: reunionId,
    accion: "UPDATE",
    usuarioId: scope.usuarioId,
    rolCodigo: scope.rolCodigo,
    despues: { archivadoEn: fila.archivado_en, motivo: motivoTexto },
  });

  return {
    id: fila.id,
    archivadoEn:
      fila.archivado_en instanceof Date
        ? fila.archivado_en.toISOString()
        : String(fila.archivado_en),
  };
}

/** Entrada de un participante para el reemplazo masivo. */
export type ParticipanteEntrada = {
  actorUid?: string | null;
  actorId?: string | null;
  nombre?: string | null;
  cargo?: string | null;
  institucionUid?: string | null;
  asistio?: boolean | null;
  asistencia?: boolean | null;
  omitido?: boolean | null;
};

export type ReemplazoParticipantesResultado = {
  reunionId: string;
  total: number;
  vinculados: number;
  actualizados: number;
  eliminados: number;
  errores: { actorUid: string | null; nombre: string | null; motivo: string }[];
  /** Sobre compatible con `POST /v1/resultados/asistentes` (`aVinculacion`). */
  resumen: {
    total: number;
    vinculados: number;
    omitidos: number;
    errores: number;
  };
  generatedAt: string;
};

/**
 * Reemplaza la lista de participantes de una reunión (PUT masivo).
 *
 * - UPSERT de los presentes (por `(reunion_id, actor_uid)`).
 * - DELETE de los que ya no están: exige `puede_eliminar` (sectorista/admin).
 * - Cada fila se aísla con SAVEPOINT para devolver el error sin abortar el resto.
 */
export async function reemplazarParticipantes(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  asistentes: readonly ParticipanteEntrada[],
): Promise<ReemplazoParticipantesResultado> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para registrar la asistencia de la reunión.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId)) {
    throw new ApiError(
      400,
      "El identificador de la reunión no es válido.",
      "REUNION_INVALIDA",
    );
  }
  if (!Array.isArray(asistentes)) {
    throw new ApiError(
      422,
      "La lista de asistentes no tiene el formato esperado.",
      "ASISTENTES_INVALIDO",
    );
  }
  if (asistentes.length > MAX_ASISTENTES) {
    throw new ApiError(
      422,
      `La lista supera el máximo de ${MAX_ASISTENTES} asistentes por envío.`,
      "ASISTENTES_DEMASIADOS",
    );
  }

  const reunion = await client.query(
    `select 1 from core.reuniones_dialogo where id = $1::uuid`,
    [reunionId],
  );
  if (reunion.rowCount === 0) {
    throw new ApiError(
      404,
      "La reunión no existe o no es accesible con la sesión actual.",
      "REUNION_NO_ENCONTRADA",
    );
  }

  const actualesRes = await client.query<{ actor_uid: string }>(
    `select actor_uid::text as actor_uid
       from core.reunion_participantes
      where reunion_id = $1::uuid`,
    [reunionId],
  );
  const actuales = new Set(actualesRes.rows.map((fila) => fila.actor_uid));

  const errores: ReemplazoParticipantesResultado["errores"] = [];
  const deseados = new Map<
    string,
    {
      actorUid: string;
      cargo: string | null;
      institucionUid: string | null;
      asistio: boolean;
    }
  >();

  for (const entrada of asistentes) {
    const item = entrada ?? {};
    const actorUid = texto(item.actorUid) || texto(item.actorId);
    const nombre = texto(item.nombre) || null;
    if (item.omitido === true) continue;
    if (!actorUid) {
      errores.push({
        actorUid: null,
        nombre,
        motivo: "Sin actor del directorio vinculado.",
      });
      continue;
    }
    if (!UUID_RE.test(actorUid)) {
      errores.push({
        actorUid,
        nombre,
        motivo: "El identificador de actor no es válido.",
      });
      continue;
    }
    const institucionUid = texto(item.institucionUid) || null;
    if (institucionUid && !UUID_RE.test(institucionUid)) {
      errores.push({
        actorUid,
        nombre,
        motivo: "El identificador de institución no es válido.",
      });
      continue;
    }
    const asistio =
      item.asistio === false || item.asistencia === false ? false : true;
    deseados.set(actorUid, {
      actorUid,
      cargo: texto(item.cargo).slice(0, 100) || null,
      institucionUid,
      asistio,
    });
  }

  const aEliminar = [...actuales].filter((actorUid) => !deseados.has(actorUid));
  if (aEliminar.length > 0 && !puedeEliminar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para eliminar participantes de la reunión.",
      "SIN_PERMISO",
    );
  }

  let vinculados = 0;
  let actualizados = 0;
  let eliminados = 0;
  let indiceUpsert = 0;

  for (const deseado of deseados.values()) {
    indiceUpsert += 1;
    const savepoint = `sp_part_${indiceUpsert}`;
    await client.query(`savepoint ${savepoint}`);
    try {
      await client.query(
        `insert into core.reunion_participantes
            (reunion_id, actor_uid, institucion_uid, cargo, asistio)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5)
         on conflict (reunion_id, actor_uid) do update
            set institucion_uid = coalesce(excluded.institucion_uid, core.reunion_participantes.institucion_uid),
                cargo = coalesce(excluded.cargo, core.reunion_participantes.cargo),
                asistio = excluded.asistio`,
        [
          reunionId,
          deseado.actorUid,
          deseado.institucionUid,
          deseado.cargo,
          deseado.asistio,
        ],
      );
      await client.query(`release savepoint ${savepoint}`);
      if (actuales.has(deseado.actorUid)) actualizados += 1;
      else vinculados += 1;
      await auditChange(client, {
        tabla: "core.reunion_participantes",
        registroId: `${reunionId}:${deseado.actorUid}`,
        accion: actuales.has(deseado.actorUid) ? "UPDATE" : "INSERT",
        usuarioId: scope.usuarioId,
        rolCodigo: scope.rolCodigo,
        despues: {
          reunionId,
          actorUid: deseado.actorUid,
          institucionUid: deseado.institucionUid,
          cargo: deseado.cargo,
          asistio: deseado.asistio,
        },
      });
    } catch (error) {
      await client.query(`rollback to savepoint ${savepoint}`);
      const code = (error as { code?: string }).code;
      errores.push({
        actorUid: deseado.actorUid,
        nombre: null,
        motivo:
          code === "23503"
            ? "El actor o la institución no existe en el directorio."
            : "No se pudo vincular al actor.",
      });
    }
  }

  let indiceDelete = 0;
  for (const actorUid of aEliminar) {
    indiceDelete += 1;
    const savepoint = `sp_del_${indiceDelete}`;
    await client.query(`savepoint ${savepoint}`);
    try {
      await client.query(
        `delete from core.reunion_participantes
          where reunion_id = $1::uuid and actor_uid = $2::uuid`,
        [reunionId, actorUid],
      );
      await client.query(`release savepoint ${savepoint}`);
      eliminados += 1;
      await auditChange(client, {
        tabla: "core.reunion_participantes",
        registroId: `${reunionId}:${actorUid}`,
        accion: "DELETE",
        usuarioId: scope.usuarioId,
        rolCodigo: scope.rolCodigo,
        antes: { reunionId, actorUid },
      });
    } catch {
      await client.query(`rollback to savepoint ${savepoint}`);
      errores.push({
        actorUid,
        nombre: null,
        motivo: "No se pudo eliminar al participante.",
      });
    }
  }

  await client.query(
    `update core.reuniones_dialogo
        set asistencia_registrada = $2,
            updated_at = now()
      where id = $1::uuid`,
    [reunionId, vinculados + actualizados > 0],
  );

  return {
    reunionId,
    total: deseados.size,
    vinculados,
    actualizados,
    eliminados,
    errores,
    resumen: {
      total: deseados.size,
      vinculados,
      omitidos: 0,
      errores: errores.length,
    },
    generatedAt: new Date().toISOString(),
  };
}

/** Cambios parciales de un participante (`PATCH` por actor). */
export type ParticipanteCambios = {
  cargo?: string | null;
  institucionUid?: string | null;
  asistio?: boolean;
};

export type ParticipanteActualizado = {
  reunionId: string;
  actorUid: string;
  cargo: string | null;
  institucionUid: string | null;
  asistio: boolean;
};

export async function actualizarParticipante(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  actorUid: string,
  cambios: ParticipanteCambios,
): Promise<ParticipanteActualizado> {
  if (!puedeEditar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para editar participantes de la reunión.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId) || !UUID_RE.test(actorUid)) {
    throw new ApiError(
      400,
      "El identificador de la reunión o del actor no es válido.",
      "PARTICIPANTE_INVALIDO",
    );
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const add = (columna: string, valor: unknown, cast = "") => {
    params.push(valor);
    sets.push(`${columna} = $${params.length}${cast}`);
  };

  if (cambios.cargo !== undefined) {
    add("cargo", texto(cambios.cargo).slice(0, 100) || null);
  }
  if (cambios.institucionUid !== undefined) {
    const institucionUid = texto(cambios.institucionUid) || null;
    if (institucionUid && !UUID_RE.test(institucionUid)) {
      throw new ApiError(
        422,
        "El identificador de institución no es válido.",
        "INSTITUCION_INVALIDA",
      );
    }
    add("institucion_uid", institucionUid, "::uuid");
  }
  if (cambios.asistio !== undefined) {
    add("asistio", cambios.asistio === true);
  }
  if (sets.length === 0) {
    throw new ApiError(
      422,
      "No hay cambios que aplicar al participante.",
      "SIN_CAMBIOS",
    );
  }

  params.push(reunionId, actorUid);
  const { rows } = await client.query<{
    cargo: string | null;
    institucion_uid: string | null;
    asistio: boolean;
  }>(
    `update core.reunion_participantes
        set ${sets.join(", ")}
      where reunion_id = $${params.length - 1}::uuid
        and actor_uid = $${params.length}::uuid
      returning cargo, institucion_uid::text as institucion_uid, asistio`,
    params,
  );
  const fila = rows[0];
  if (!fila) {
    throw new ApiError(
      404,
      "El participante no existe en esta reunión.",
      "PARTICIPANTE_NO_ENCONTRADO",
    );
  }

  await auditChange(client, {
    tabla: "core.reunion_participantes",
    registroId: `${reunionId}:${actorUid}`,
    accion: "UPDATE",
    usuarioId: scope.usuarioId,
    rolCodigo: scope.rolCodigo,
    despues: {
      reunionId,
      actorUid,
      cargo: fila.cargo,
      institucionUid: fila.institucion_uid,
      asistio: fila.asistio,
    },
  });

  return {
    reunionId,
    actorUid,
    cargo: fila.cargo,
    institucionUid: fila.institucion_uid,
    asistio: fila.asistio,
  };
}

export async function eliminarParticipante(
  client: PoolClient,
  scope: DbSession,
  reunionId: string,
  actorUid: string,
): Promise<{ reunionId: string; actorUid: string; eliminado: boolean }> {
  if (!puedeEliminar(scope.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para eliminar participantes de la reunión.",
      "SIN_PERMISO",
    );
  }
  if (!UUID_RE.test(reunionId) || !UUID_RE.test(actorUid)) {
    throw new ApiError(
      400,
      "El identificador de la reunión o del actor no es válido.",
      "PARTICIPANTE_INVALIDO",
    );
  }

  const { rows } = await client.query<{ actor_uid: string }>(
    `delete from core.reunion_participantes
      where reunion_id = $1::uuid
        and actor_uid = $2::uuid
      returning actor_uid::text as actor_uid`,
    [reunionId, actorUid],
  );
  if (!rows[0]) {
    throw new ApiError(
      404,
      "El participante no existe en esta reunión.",
      "PARTICIPANTE_NO_ENCONTRADO",
    );
  }

  const restantes = await client.query<{ total: number }>(
    `select count(*)::int as total
       from core.reunion_participantes
      where reunion_id = $1::uuid`,
    [reunionId],
  );
  await client.query(
    `update core.reuniones_dialogo
        set asistencia_registrada = $2,
            updated_at = now()
      where id = $1::uuid`,
    [reunionId, (restantes.rows[0]?.total ?? 0) > 0],
  );

  await auditChange(client, {
    tabla: "core.reunion_participantes",
    registroId: `${reunionId}:${actorUid}`,
    accion: "DELETE",
    usuarioId: scope.usuarioId,
    rolCodigo: scope.rolCodigo,
    antes: { reunionId, actorUid },
  });

  return { reunionId, actorUid, eliminado: true };
}
