import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import { listCommitments, type CommitmentListQuery } from "./commitments";
import {
  ReglaError,
  exigirRolEscrituraSeguimiento,
  normalizarClase,
  validarDocumentoFuenteId,
  type ClaseCompromiso,
} from "./commitments-reglas";
import { aplicarActualizacionCanonica } from "./commitments-seguimiento";
import {
  actualizarConflictoTrasConsolidacion,
  buscarConflictoAbierto,
  insertarConflicto,
} from "./commitments-conflictos";
import {
  calcularEsTardia,
  evaluarCalidadRespuesta,
  type CalidadRespuesta,
} from "./commitments-extensiones-reglas";
import { exigirFeatureFlag } from "./feature-flags";
import {
  CAMPOS_PROPUESTA_DEFAULT,
  PropuestaReglaError,
  compararPropuestasContradictorias,
  construirDiffPropuesta,
  construirPayloadConsolidacion,
  detectarTipoConflicto,
  esPropuestaResoluble,
  evaluarIdempotencia,
  hashPropuesta,
  normalizarCamposPropuesta,
  type PropuestaComparable,
  type TipoConflicto,
} from "./commitments-propuestas-reglas";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PropuestaWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type PropuestaItem = {
  id: string;
  compromisoId: string;
  formularioId: string | null;
  areaId: number | null;
  area: string | null;
  areaTexto: string | null;
  corteId: string | null;
  versionBase: number | null;
  estado: string;
  diff: unknown;
  textoAnterior: string | null;
  textoPropuesto: string | null;
  propuesta: Record<string, unknown>;
  reportadoPor: string | null;
  reportadoPorCargo: string | null;
  creadoEn: string | null;
  conflictoId: string | null;
  esTardia: boolean;
  calidadRespuesta: CalidadRespuesta;
  resueltoPor: string | null;
  resueltoEn: string | null;
  notaResolucion: string | null;
};

export type FormularioAlcance = {
  id: string;
  titulo: string;
  filtros: CommitmentListQuery;
  clase: ClaseCompromiso;
  tipo: "avance" | "multisectorial";
  mesaId: string | null;
  areaId: number | null;
  permitePropuestas: boolean;
  camposPermitidos: string[] | null;
  usos: number;
  usosMaximos: number | null;
};

function convertirError(error: unknown): never {
  if (error instanceof ReglaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  if (error instanceof PropuestaReglaError) {
    throw new ApiError(error.status, error.message, error.code);
  }
  throw error;
}

function asObject(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
  }
  return body as Record<string, unknown>;
}

function has(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!has(body, key)) return undefined;
  const value = body[key];
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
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
  throw new ApiError(422, "Dato inválido.", "INVALID_INPUT");
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function resolveCompromisoId(
  client: PoolClient,
  ref: string,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `select id from core.compromisos
      where id::text = $1 or codigo_compromiso = $1
      limit 1`,
    [ref],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return id;
}

async function cargarCompromisoActual(
  client: PoolClient,
  id: string,
): Promise<Record<string, any>> {
  const result = await client.query(
    `select c.id, c.codigo_compromiso, c.clase, c.titulo, c.descripcion_inicial,
            c.descripcion_actual, c.accion_compromiso, c.version,
            c.fuente_tipo, c.fuente_actualizacion, c.documento_fuente_id,
            c.cadencia_meses, c.cadencia_dias, c.madurez_probatoria,
            c.clima_social, c.clima_social_nota, c.estado_seguimiento_id,
            c.nivel_clasificacion, c.es_legado,
            es.codigo as estado_seguimiento
       from core.compromisos c
       left join core.cat_estados_seguimiento es on es.id = c.estado_seguimiento_id
      where c.id = $1::uuid
      limit 1`,
    [id],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) {
    throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
  }
  return row;
}

function camposActualesDeFila(
  row: Record<string, any>,
): Record<string, unknown> {
  return {
    titulo: row.titulo ?? null,
    descripcionInicial: row.descripcion_inicial ?? null,
    descripcionActual: row.descripcion_actual ?? row.accion_compromiso ?? null,
    fuenteTipo: row.fuente_tipo ?? null,
    fuenteActualizacion: row.fuente_actualizacion ?? null,
    documentoFuenteId: row.documento_fuente_id ?? null,
    cadenciaMeses: row.cadencia_meses ?? null,
    cadenciaDias: row.cadencia_dias ?? null,
    madurezProbatoria: row.madurez_probatoria ?? null,
    climaSocial: row.clima_social ?? null,
    climaSocialNota: row.clima_social_nota ?? null,
    estadoSeguimiento: row.estado_seguimiento ?? null,
  };
}

async function cargarUltimoCorte(
  client: PoolClient,
  compromisoId: string,
): Promise<{ id: string; version: number; creadoEn: string | null } | null> {
  const result = await client.query(
    `select id, version, creado_en
       from core.compromiso_actualizaciones
      where compromiso_id = $1::uuid
      order by version desc
      limit 1`,
    [compromisoId],
  );
  const row = result.rows[0] as Record<string, any> | undefined;
  if (!row) return null;
  return {
    id: row.id,
    version: Number(row.version),
    creadoEn: isoOrNull(row.creado_en),
  };
}

async function cargarPropuestasVigentes(
  client: PoolClient,
  compromisoId: string,
): Promise<PropuestaComparable[]> {
  const result = await client.query(
    `select p.id,
            p.area_id,
            p.area_texto,
            uo.siglas as area_siglas,
            p.propuesta,
            p.texto_propuesto
       from core.compromiso_propuestas p
       left join core.cat_unidades_organicas uo on uo.id = p.area_id
      where p.compromiso_id = $1::uuid
        and p.estado in ('pendiente', 'conflicto')
      order by p.creado_en desc`,
    [compromisoId],
  );
  return result.rows.map((row) => {
    const campos =
      row.propuesta &&
      typeof row.propuesta === "object" &&
      !Array.isArray(row.propuesta)
        ? (row.propuesta as Record<string, unknown>)
        : {};
    const areaKey =
      row.area_id !== null && row.area_id !== undefined
        ? `id:${row.area_id}`
        : `texto:${row.area_texto ?? ""}`;
    const areaLabel = row.area_siglas ?? row.area_texto ?? "Área externa";
    return {
      id: row.id,
      areaKey,
      areaLabel,
      campos,
      textoPropuesto: row.texto_propuesto ?? null,
    } satisfies PropuestaComparable;
  });
}

function mapPropuesta(row: Record<string, any>): PropuestaItem {
  return {
    id: row.id,
    compromisoId: row.compromiso_id,
    formularioId: row.formulario_id ?? null,
    areaId: row.area_id ?? null,
    area: row.area_siglas ?? row.area_texto ?? null,
    areaTexto: row.area_texto ?? null,
    corteId: row.corte_id ?? null,
    versionBase: row.version_base ?? null,
    estado: row.estado,
    diff: row.diff ?? null,
    textoAnterior: row.texto_anterior ?? null,
    textoPropuesto: row.texto_propuesto ?? null,
    propuesta:
      row.propuesta &&
      typeof row.propuesta === "object" &&
      !Array.isArray(row.propuesta)
        ? (row.propuesta as Record<string, unknown>)
        : {},
    reportadoPor: row.reportado_por ?? null,
    reportadoPorCargo: row.reportado_por_cargo ?? null,
    creadoEn: isoOrNull(row.creado_en),
    conflictoId: row.conflicto_id ?? null,
    esTardia:
      row.es_tardia === undefined || row.es_tardia === null
        ? calcularEsTardia({
            corteId: row.corte_id,
            versionBase: row.version_base,
            versionActual: row.version_actual,
          })
        : Boolean(row.es_tardia),
    calidadRespuesta: evaluarCalidadRespuesta(
      row.texto_anterior,
      row.texto_propuesto,
    ),
    resueltoPor: row.resuelto_por ?? null,
    resueltoEn: isoOrNull(row.resuelto_en),
    notaResolucion: row.nota_resolucion ?? null,
  };
}

const PROPUESTA_SELECT = `
  select p.id,
         p.compromiso_id,
         p.formulario_id,
         p.area_id,
         p.area_texto,
         uo.siglas as area_siglas,
         p.corte_id,
         p.version_base,
         p.estado,
         p.diff,
         p.texto_anterior,
         p.texto_propuesto,
         p.propuesta,
         p.reportado_por,
         p.reportado_por_cargo,
         p.creado_en,
         c.version as version_actual,
         case
           when p.corte_id is not null
             and p.corte_id is distinct from (
               select a.id
                 from core.compromiso_actualizaciones a
                where a.compromiso_id = p.compromiso_id
                order by a.version desc
                limit 1
             ) then true
           when p.version_base is not null and p.version_base < c.version then true
           else false
         end as es_tardia,
         coalesce(
           p.conflicto_id,
           (
             select c.id
               from core.compromiso_conflictos c
              where p.id = any(c.propuesta_ids)
                and c.estado in ('abierto', 'en_mediacion')
              order by c.creado_en desc
              limit 1
           )
         ) as conflicto_id,
         p.resuelto_por,
         p.resuelto_en,
         p.nota_resolucion
    from core.compromiso_propuestas p
    left join core.cat_unidades_organicas uo on uo.id = p.area_id
    left join core.compromisos c on c.id = p.compromiso_id
`;

/**
 * Recalcula el alcance del formulario con sus filtros, mesa y área. El `clase`
 * del formulario siempre manda para que un token no pueda ver otra clase.
 */
export async function construirAlcanceFormulario(
  client: PoolClient,
  formulario: FormularioAlcance,
): Promise<CommitmentListQuery> {
  const filtros: CommitmentListQuery = { ...formulario.filtros };
  if (formulario.clase) filtros.clase = formulario.clase;
  if (formulario.mesaId) filtros.mesaId = formulario.mesaId;
  if (formulario.areaId) {
    const area = await client.query<{ siglas: string | null }>(
      `select siglas from core.cat_unidades_organicas where id = $1`,
      [formulario.areaId],
    );
    const siglas = area.rows[0]?.siglas;
    if (siglas) filtros.area = siglas;
  }
  return filtros;
}

async function cargarIdsAlcance(
  client: PoolClient,
  alcance: CommitmentListQuery,
): Promise<Set<string>> {
  const ids = new Set<string>();
  let page = 1;
  while (page <= 50) {
    const lote = await listCommitments(client, {
      ...alcance,
      page,
      pageSize: 100,
    });
    for (const item of lote.items) ids.add(item.id);
    if (lote.items.length < 100 || ids.size >= lote.total) break;
    page += 1;
  }
  return ids;
}

export async function listPropuestas(
  client: PoolClient,
  compromisoRef: string,
  filtros: { estado?: string } = {},
): Promise<{ items: PropuestaItem[]; total: number }> {
  const compromisoId = await resolveCompromisoId(client, compromisoRef);
  const params: unknown[] = [compromisoId];
  let where = "where p.compromiso_id = $1::uuid";
  if (filtros.estado) {
    const estado = filtros.estado.trim().toLowerCase();
    if (
      !["pendiente", "aceptada", "rechazada", "consolidada", "conflicto"].includes(
        estado,
      )
    ) {
      throw new ApiError(422, "Estado de propuesta inválido.", "INVALID_INPUT");
    }
    params.push(estado);
    where += ` and p.estado = $${params.length}`;
  }
  const result = await client.query(
    `${PROPUESTA_SELECT} ${where} order by p.creado_en desc, p.id`,
    params,
  );
  const items = result.rows.map(mapPropuesta);
  return { items, total: items.length };
}

export async function getPropuestaById(
  client: PoolClient,
  compromisoRef: string,
  propuestaId: string,
): Promise<{ propuesta: PropuestaItem }> {
  const compromisoId = await resolveCompromisoId(client, compromisoRef);
  const result = await client.query(
    `${PROPUESTA_SELECT}
      where p.compromiso_id = $1::uuid
        and p.id::text = $2
      limit 1`,
    [compromisoId, propuestaId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiError(404, "La propuesta no existe.", "NOT_FOUND");
  }
  return { propuesta: mapPropuesta(row) };
}

function construirResumenConflicto(
  tipo: TipoConflicto,
  campos: string[],
  areas: string[],
): string {
  const areasTexto = areas.length > 0 ? areas.join(", ") : "las áreas";
  if (tipo === "tardia") {
    return "Propuesta tardía: se envía contra un corte anterior al vigente.";
  }
  if (tipo === "multiple") {
    return `Múltiples versiones de áreas sobre el mismo compromiso (${areasTexto}).`;
  }
  const camposTexto = campos.length > 0 ? campos.join(", ") : "la descripción";
  return `Versiones contradictorias sobre ${camposTexto} entre ${areasTexto}.`;
}

type ResultadoPropuestaPublica = {
  id: string;
  compromisoId: string;
  areaId: number | null;
  corteId: string | null;
  estado: string;
  diff: unknown;
  conflictoId: string | null;
  esTardia: boolean;
  calidadRespuesta: CalidadRespuesta;
};

/**
 * Envío público de propuestas multisectoriales. No escribe el canónico:
 * inserta en `compromiso_propuestas`, calcula el diff servidor-side, detecta
 * conflictos e inserta en `compromiso_conflictos`. El rol público
 * (`servicio_agente`) no hace UPDATE sobre propuestas ni conflictos.
 */
export async function submitPropuestasPublicas(
  client: PoolClient,
  formulario: FormularioAlcance,
  body: unknown,
): Promise<{
  ok: true;
  propuestas: ResultadoPropuestaPublica[];
  conflictos: {
    id: string;
    tipo: string;
    resumen: string | null;
    estado: string;
    propuestaIds: string[];
    corteId: string | null;
    creadoEn: string | null;
  }[];
}> {
  await exigirFeatureFlag(client, "enlaces_externos");
  const input = asObject(body);
  const reportadoPor = optionalText(input, "reportadoPor") ?? null;
  const reportadoPorCargo = optionalText(input, "reportadoPorCargo") ?? null;
  const crudas = input.propuestas;
  if (!Array.isArray(crudas) || crudas.length === 0) {
    throw new ApiError(
      422,
      "Debe informar al menos una propuesta.",
      "SIN_PROPUESTAS",
    );
  }
  if (crudas.length > 200) {
    throw new ApiError(
      422,
      "Demasiadas propuestas en un envío.",
      "INVALID_INPUT",
    );
  }

  const alcance = await construirAlcanceFormulario(client, formulario);
  const idsPermitidos = await cargarIdsAlcance(client, alcance);

  let areaId: number | null = formulario.areaId;
  let areaTexto: string | null = null;
  if (areaId === null) {
    const bodyArea = input.areaId;
    let candidato: number | null = null;
    if (typeof bodyArea === "number" && Number.isInteger(bodyArea)) {
      candidato = bodyArea;
    } else if (
      typeof bodyArea === "string" &&
      /^\d+$/.test(bodyArea.trim())
    ) {
      candidato = Number(bodyArea.trim());
    }
    if (candidato !== null) {
      const existe = await client.query<{ id: number }>(
        `select id from core.cat_unidades_organicas where id = $1 limit 1`,
        [candidato],
      );
      if (existe.rows[0]) areaId = candidato;
    }
    if (areaId === null) {
      areaTexto = reportadoPor ?? "Área externa";
    }
  }

  const camposPermitidos =
    formulario.camposPermitidos && formulario.camposPermitidos.length > 0
      ? formulario.camposPermitidos
      : [...CAMPOS_PROPUESTA_DEFAULT];

  const resultados: ResultadoPropuestaPublica[] = [];
  const conflictoIds = new Set<string>();
  let nuevas = 0;

  for (const cruda of crudas) {
    if (!cruda || typeof cruda !== "object" || Array.isArray(cruda)) {
      throw new ApiError(422, "Propuesta inválida.", "INVALID_INPUT");
    }
    const registro = cruda as Record<string, unknown>;
    const compromisoId = optionalText(registro, "compromisoId");
    if (!compromisoId || !UUID.test(compromisoId)) {
      throw new ApiError(422, "Compromiso inválido.", "INVALID_INPUT");
    }
    if (!idsPermitidos.has(compromisoId)) {
      throw new ApiError(
        422,
        "El compromiso no pertenece al alcance de este formulario.",
        "PROPUESTA_FUERA_DE_ALCANCE",
      );
    }

    const current = await cargarCompromisoActual(client, compromisoId);
    const claseActual = normalizarClase(current.clase) ?? "multisectorial";

    let campos: Record<string, unknown>;
    try {
      campos = normalizarCamposPropuesta(
        registro.campos ?? {},
        camposPermitidos,
        claseActual,
      );
    } catch (error) {
      convertirError(error);
    }
    if (typeof campos.documentoFuenteId === "string") {
      try {
        await validarDocumentoFuenteId(client, campos.documentoFuenteId);
      } catch (error) {
        convertirError(error);
      }
    }

    const textoPropuestoRaw = optionalText(registro, "textoPropuesto") ?? null;
    if (textoPropuestoRaw !== null) {
      if (!camposPermitidos.includes("descripcionActual")) {
        throw new ApiError(
          422,
          "El formulario no permite proponer la descripción actual.",
          "INVALID_INPUT",
        );
      }
      if (
        campos.descripcionActual === undefined ||
        campos.descripcionActual === null
      ) {
        campos.descripcionActual = textoPropuestoRaw;
      }
    }
    if (Object.keys(campos).length === 0) {
      throw new ApiError(
        422,
        "La propuesta no contiene campos.",
        "INVALID_INPUT",
      );
    }

    const corteIdRaw = optionalText(registro, "corteId");
    let corteId: string | null = null;
    if (corteIdRaw) {
      if (!UUID.test(corteIdRaw)) {
        throw new ApiError(422, "corteId inválido.", "INVALID_INPUT");
      }
      const existeCorte = await client.query<{ id: string }>(
        `select id from core.compromiso_actualizaciones
          where id = $1::uuid and compromiso_id = $2::uuid
          limit 1`,
        [corteIdRaw, compromisoId],
      );
      if (!existeCorte.rows[0]) {
        throw new ApiError(
          422,
          "El corte indicado no pertenece al compromiso.",
          "INVALID_INPUT",
        );
      }
      corteId = corteIdRaw;
    }
    const ultimoCorte = await cargarUltimoCorte(client, compromisoId);
    const corteBaseId = corteId ?? ultimoCorte?.id ?? null;
    const corteEsUltimo =
      corteId === null ||
      (ultimoCorte !== null && corteId === ultimoCorte.id);

    const textoAnterior =
      current.descripcion_actual ?? current.accion_compromiso ?? null;
    const textoPropuesto =
      textoPropuestoRaw ??
      (typeof campos.descripcionActual === "string"
        ? campos.descripcionActual
        : null);
    const diff = construirDiffPropuesta(
      camposActualesDeFila(current),
      campos,
      textoPropuesto,
    );
    const hash = hashPropuesta({ compromisoId, campos, textoPropuesto });

    const idempotencyKey = optionalText(registro, "idempotencyKey");
    if (idempotencyKey) {
      const existente = await client.query(
        `select * from core.compromiso_propuestas
          where formulario_id = $1::uuid and idempotency_key = $2
          limit 1`,
        [formulario.id, idempotencyKey],
      );
      const row = existente.rows[0] as Record<string, any> | undefined;
      const evaluacion = evaluarIdempotencia(
        row ? { hashPropuesta: row.hash_propuesta ?? null } : null,
        hash,
      );
      if (evaluacion === "reutilizar" && row) {
        resultados.push({
          id: row.id,
          compromisoId: row.compromiso_id,
          areaId: row.area_id ?? null,
          corteId: row.corte_id ?? null,
          estado: row.estado,
          diff: row.diff ?? null,
          conflictoId: row.conflicto_id ?? null,
          esTardia: calcularEsTardia({
            corteId: row.corte_id,
            ultimoCorteId: ultimoCorte?.id ?? null,
            versionBase: row.version_base,
            versionActual: Number(current.version ?? 1),
          }),
          calidadRespuesta: evaluarCalidadRespuesta(
            row.texto_anterior,
            row.texto_propuesto,
          ),
        });
        if (row.conflicto_id) conflictoIds.add(row.conflicto_id);
        continue;
      }
      if (evaluacion === "conflicto") {
        throw new ApiError(
          409,
          "La clave de idempotencia ya existe con otro contenido.",
          "IDEMPOTENCY_CONFLICT",
        );
      }
    }

    const propuestaId = randomUUID();
    const areaKeyNueva =
      areaId !== null ? `id:${areaId}` : `texto:${areaTexto ?? ""}`;
    const vigentes = await cargarPropuestasVigentes(client, compromisoId);
    const comparacion = compararPropuestasContradictorias(
      { campos, textoPropuesto },
      vigentes,
      areaKeyNueva,
    );
    const areasDistintas = new Set([
      areaKeyNueva,
      ...vigentes.map((item) => item.areaKey),
    ]).size;
    const tipoConflicto = detectarTipoConflicto({
      corteEsUltimo,
      contradiccion: comparacion.contradiccion,
      areasDistintas,
    });

    let conflictoId: string | null = null;
    if (tipoConflicto) {
      const abierto = await buscarConflictoAbierto(
        client,
        compromisoId,
        corteBaseId,
      );
      if (abierto) {
        conflictoId = abierto.id;
      } else {
        conflictoId = randomUUID();
        const areas =
          comparacion.areas.length > 0
            ? comparacion.areas
            : vigentes.map((item) => item.areaLabel);
        const resumen = construirResumenConflicto(
          tipoConflicto,
          comparacion.campos,
          areas,
        );
        await insertarConflicto(
          client,
          { usuarioId: "", rolCodigo: "servicio_agente" },
          {
            id: conflictoId,
            compromisoId,
            corteId: corteBaseId,
            propuestaIds: [propuestaId, ...vigentes.map((item) => item.id)],
            tipo: tipoConflicto,
            resumen,
            nivelClasificacion: Number(current.nivel_clasificacion ?? 2),
            auditar: false,
          },
        );
      }
      conflictoIds.add(conflictoId);
    }

    const estadoPropuesta = conflictoId ? "conflicto" : "pendiente";
    let inserted: Record<string, any>;
    try {
      const result = await client.query(
        `insert into core.compromiso_propuestas
           (id, compromiso_id, formulario_id, area_id, area_texto, corte_id,
            version_base, propuesta, texto_anterior, texto_propuesto, diff,
            estado, conflicto_id, reportado_por, reportado_por_cargo,
            idempotency_key, hash_propuesta, nivel_clasificacion)
         values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid,
                 $7, $8::jsonb, $9, $10, $11::jsonb,
                 $12, $13::uuid, $14, $15,
                 $16, $17, $18)
         returning *`,
        [
          propuestaId,
          compromisoId,
          formulario.id,
          areaId,
          areaTexto,
          corteBaseId,
          Number(current.version ?? 1),
          JSON.stringify(campos),
          textoAnterior,
          textoPropuesto,
          JSON.stringify(diff),
          estadoPropuesta,
          conflictoId,
          reportadoPor,
          reportadoPorCargo,
          idempotencyKey ?? null,
          hash,
          Number(current.nivel_clasificacion ?? 2),
        ],
      );
      inserted = result.rows[0] as Record<string, any>;
    } catch (error) {
      if ((error as { code?: string }).code === "23505" && idempotencyKey) {
        const existente = await client.query(
          `select * from core.compromiso_propuestas
            where formulario_id = $1::uuid and idempotency_key = $2
            limit 1`,
          [formulario.id, idempotencyKey],
        );
        const row = existente.rows[0] as Record<string, any> | undefined;
        if (row && row.hash_propuesta === hash) {
          resultados.push({
            id: row.id,
            compromisoId: row.compromiso_id,
            areaId: row.area_id ?? null,
            corteId: row.corte_id ?? null,
            estado: row.estado,
            diff: row.diff ?? null,
            conflictoId: row.conflicto_id ?? null,
            esTardia: calcularEsTardia({
              corteId: row.corte_id,
              ultimoCorteId: ultimoCorte?.id ?? null,
              versionBase: row.version_base,
              versionActual: Number(current.version ?? 1),
            }),
            calidadRespuesta: evaluarCalidadRespuesta(
              row.texto_anterior,
              row.texto_propuesto,
            ),
          });
          if (row.conflicto_id) conflictoIds.add(row.conflicto_id);
          continue;
        }
        throw new ApiError(
          409,
          "La clave de idempotencia ya existe con otro contenido.",
          "IDEMPOTENCY_CONFLICT",
        );
      }
      throw error;
    }

    await client.query(
      `insert into core.compromiso_avance_reportes
         (formulario_id, compromiso_id, hito_id, estado_reportado, comentario,
          reportado_por, reportado_por_cargo, propuesta_id, corte_id, area_id,
          tipo, diff, clima_social, madurez_probatoria, fuente_tipo,
          fuente_actualizacion, documento_fuente_id, nivel_clasificacion)
       values ($1::uuid, $2::uuid, null, null, $3,
               $4, $5, $6::uuid, $7::uuid, $8,
               'propuesta', $9::jsonb, $10, $11, $12,
               $13, $14::uuid, $15)`,
      [
        formulario.id,
        compromisoId,
        textoPropuesto,
        reportadoPor,
        reportadoPorCargo,
        propuestaId,
        corteBaseId,
        areaId,
        JSON.stringify(diff),
        campos.climaSocial ?? null,
        campos.madurezProbatoria ?? null,
        campos.fuenteTipo ?? null,
        campos.fuenteActualizacion ?? null,
        campos.documentoFuenteId ?? null,
        Number(current.nivel_clasificacion ?? 2),
      ],
    );

    nuevas += 1;
    resultados.push({
      id: inserted.id,
      compromisoId: inserted.compromiso_id,
      areaId: inserted.area_id ?? null,
      corteId: inserted.corte_id ?? null,
      estado: estadoPropuesta,
      diff: inserted.diff ?? diff,
      conflictoId,
      esTardia: !corteEsUltimo,
      calidadRespuesta: evaluarCalidadRespuesta(
        textoAnterior,
        textoPropuesto,
      ),
    });
  }

  if (nuevas > 0) {
    await client.query(
      `update core.compromiso_formularios
          set usos = usos + 1
        where id = $1::uuid`,
      [formulario.id],
    );
  }

  let conflictos: {
    id: string;
    tipo: string;
    resumen: string | null;
    estado: string;
    propuestaIds: string[];
    corteId: string | null;
    creadoEn: string | null;
  }[] = [];
  if (conflictoIds.size > 0) {
    const result = await client.query(
      `select id, tipo, resumen, estado, propuesta_ids, corte_id, creado_en
         from core.compromiso_conflictos
        where id = any($1::uuid[])
        order by creado_en desc`,
      [Array.from(conflictoIds)],
    );
    conflictos = result.rows.map((row) => ({
      id: row.id,
      tipo: row.tipo,
      resumen: row.resumen ?? null,
      estado: row.estado,
      propuestaIds: Array.isArray(row.propuesta_ids) ? row.propuesta_ids : [],
      corteId: row.corte_id ?? null,
      creadoEn: isoOrNull(row.creado_en),
    }));
  }

  return { ok: true, propuestas: resultados, conflictos };
}

export async function consolidarPropuesta(
  client: PoolClient,
  ctx: PropuestaWriteContext,
  compromisoRef: string,
  propuestaId: string,
  body: unknown,
): Promise<{ propuesta: PropuestaItem; resultado: Record<string, unknown> }> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const propuestaResult = await client.query(
      `select *
         from core.compromiso_propuestas
        where id::text = $1
          and compromiso_id = $2::uuid
        limit 1
        for update`,
      [propuestaId, compromisoId],
    );
    const propuesta = propuestaResult.rows[0] as Record<string, any> | undefined;
    if (!propuesta) {
      throw new ApiError(404, "La propuesta no existe.", "NOT_FOUND");
    }
    if (!esPropuestaResoluble(propuesta.estado)) {
      throw new ApiError(
        409,
        "La propuesta ya fue consolidada o rechazada.",
        "PROPUESTA_YA_CONSOLIDADA",
      );
    }

    const input = asObject(body);
    const versionInput = optionalInt(input, "version") ?? null;
    const nota = optionalText(input, "nota") ?? null;
    const camposAprobadosRaw = input.camposAprobados;
    let camposAprobados: string[] | null = null;
    if (camposAprobadosRaw !== undefined && camposAprobadosRaw !== null) {
      if (
        !Array.isArray(camposAprobadosRaw) ||
        !camposAprobadosRaw.every((item) => typeof item === "string")
      ) {
        throw new ApiError(422, "camposAprobados inválido.", "INVALID_INPUT");
      }
      camposAprobados = camposAprobadosRaw
        .map((item) => item.trim())
        .filter(Boolean);
    }

    const currentResult = await client.query<{ version: number }>(
      `select version from core.compromisos where id = $1::uuid`,
      [compromisoId],
    );
    const currentVersion = Number(currentResult.rows[0]?.version ?? 1);
    if (versionInput !== null && versionInput !== currentVersion) {
      throw new ApiError(
        409,
        `La versión actual es ${currentVersion}.`,
        "VERSION_CONFLICTO",
      );
    }

    let payload: Record<string, unknown>;
    try {
      payload = construirPayloadConsolidacion(
        propuesta.propuesta,
        camposAprobados,
        versionInput ?? currentVersion,
        nota,
      );
    } catch (error) {
      convertirError(error);
    }

    const resultado = await aplicarActualizacionCanonica(
      client,
      ctx,
      compromisoId,
      payload,
      { origen: "propuesta_consolidada", propuestaId, nota },
    );

    const updated = (
      await client.query(
        `update core.compromiso_propuestas
            set estado = 'consolidada',
                resuelto_por = $2::uuid,
                resuelto_en = now(),
                nota_resolucion = $3
          where id = $1
          returning *`,
        [propuesta.id, ctx.usuarioId || null, nota],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_propuestas",
      registroId: propuesta.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: propuesta,
      despues: updated,
    });

    await actualizarConflictoTrasConsolidacion(
      client,
      propuesta.conflicto_id ?? null,
    );

    const mapped = await getPropuestaById(client, compromisoId, propuesta.id);
    return {
      propuesta: mapped.propuesta,
      resultado: resultado as unknown as Record<string, unknown>,
    };
  } catch (error) {
    convertirError(error);
  }
}

export async function rechazarPropuesta(
  client: PoolClient,
  ctx: PropuestaWriteContext,
  compromisoRef: string,
  propuestaId: string,
  body: unknown,
): Promise<{ ok: true; propuesta: PropuestaItem }> {
  try {
    exigirRolEscrituraSeguimiento(ctx);
    const compromisoId = await resolveCompromisoId(client, compromisoRef);
    const propuestaResult = await client.query(
      `select *
         from core.compromiso_propuestas
        where id::text = $1
          and compromiso_id = $2::uuid
        limit 1
        for update`,
      [propuestaId, compromisoId],
    );
    const propuesta = propuestaResult.rows[0] as Record<string, any> | undefined;
    if (!propuesta) {
      throw new ApiError(404, "La propuesta no existe.", "NOT_FOUND");
    }
    if (!esPropuestaResoluble(propuesta.estado)) {
      throw new ApiError(
        409,
        "La propuesta ya fue consolidada o rechazada.",
        "PROPUESTA_YA_CONSOLIDADA",
      );
    }

    const input = asObject(body);
    const motivo = optionalText(input, "motivo");
    if (!motivo) {
      throw new ApiError(
        422,
        "El motivo del rechazo es obligatorio.",
        "INVALID_INPUT",
      );
    }

    const updated = (
      await client.query(
        `update core.compromiso_propuestas
            set estado = 'rechazada',
                resuelto_por = $2::uuid,
                resuelto_en = now(),
                nota_resolucion = $3
          where id = $1
          returning *`,
        [propuesta.id, ctx.usuarioId || null, motivo],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_propuestas",
      registroId: propuesta.id as string,
      accion: "UPDATE",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      antes: propuesta,
      despues: updated,
    });

    await actualizarConflictoTrasConsolidacion(
      client,
      propuesta.conflicto_id ?? null,
    );

    const mapped = await getPropuestaById(client, compromisoId, propuesta.id);
    return { ok: true, propuesta: mapped.propuesta };
  } catch (error) {
    convertirError(error);
  }
}
