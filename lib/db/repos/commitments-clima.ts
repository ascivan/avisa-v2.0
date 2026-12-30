import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import {
  extraerNivelRiesgoClima,
  normalizarNivelRiesgo,
  type NivelRiesgoClima,
} from "./commitments-clima-reglas";
import {
  asObject,
  isoOrNull,
  optionalText,
  resolveCompromiso,
  UUID,
} from "./commitments-extensiones-comun";
import { exigirRolEscrituraSeguimiento } from "./commitments-reglas";

export type ClimaReporteWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

export type ClimaReporteItem = {
  /** Id del vínculo (`core.compromiso_clima_reportes.id`). */
  id: string;
  documentoId: string;
  codigo: string | null;
  titulo: string | null;
  /** `YYYY-MM-DD` del documento. */
  fecha: string | null;
  /** Código del tipo (`clima_social_general` / `clima_social_focalizado`). */
  tipo: string | null;
  tipoNombre: string | null;
  nivelRiesgo: NivelRiesgoClima | null;
  urlPdf: string | null;
  /** Primer enlace disponible: `url_pdf`, `url_lista` o `url_foto`. */
  enlace: string | null;
  resumen: string | null;
  creadoPor: string | null;
  creadoEn: string | null;
};

const CLIMA_REPORTE_SELECT = `
  select r.id,
         r.compromiso_id,
         r.documento_id,
         r.nivel_riesgo,
         r.creado_por,
         r.creado_en,
         d.codigo as documento_codigo,
         d.titulo as documento_titulo,
         to_char(d.fecha, 'YYYY-MM-DD') as documento_fecha,
         td.codigo as tipo,
         td.nombre as tipo_nombre,
         d.url_pdf,
         d.url_lista,
         d.url_foto,
         d.resumen_ejecutivo
    from core.compromiso_clima_reportes r
    join core.documentos d on d.id = r.documento_id
    left join core.cat_tipos_documento td on td.id = d.tipo_id
`;

const TIPOS_CLIMA_SOCIAL = new Set([
  "clima_social_general",
  "clima_social_focalizado",
]);

function mapClimaReporte(row: Record<string, any>): ClimaReporteItem {
  const urlPdf = (row.url_pdf as string | null) ?? null;
  const enlace =
    urlPdf ??
    (row.url_lista as string | null) ??
    (row.url_foto as string | null) ??
    null;
  return {
    id: row.id,
    documentoId: row.documento_id,
    codigo: row.documento_codigo ?? null,
    titulo: row.documento_titulo ?? null,
    fecha: row.documento_fecha ?? null,
    tipo: row.tipo ?? null,
    tipoNombre: row.tipo_nombre ?? null,
    nivelRiesgo: normalizarNivelRiesgo(row.nivel_riesgo),
    urlPdf,
    enlace,
    resumen: row.resumen_ejecutivo ?? null,
    creadoPor: row.creado_por ?? null,
    creadoEn: isoOrNull(row.creado_en),
  };
}

export async function listClimaReportes(
  client: PoolClient,
  compromisoRef: string,
): Promise<{ items: ClimaReporteItem[]; total: number }> {
  const compromiso = await resolveCompromiso(client, compromisoRef);
  const result = await client.query(
    `${CLIMA_REPORTE_SELECT}
      where r.compromiso_id = $1::uuid
        and r.anulado_en is null
      order by d.fecha desc nulls last, r.creado_en desc, r.id`,
    [compromiso.id],
  );
  const items = result.rows.map(mapClimaReporte);
  return { items, total: items.length };
}

export async function linkClimaReporte(
  client: PoolClient,
  ctx: ClimaReporteWriteContext,
  compromisoRef: string,
  body: unknown,
): Promise<ClimaReporteItem> {
  exigirRolEscrituraSeguimiento(ctx);
  const input = asObject(body);
  const compromiso = await resolveCompromiso(client, compromisoRef);

  const documentoRef =
    optionalText(input, "documentoId") ??
    optionalText(input, "documento_id") ??
    null;
  if (!documentoRef) {
    throw new ApiError(
      422,
      "Indique el documento a vincular.",
      "INVALID_INPUT",
    );
  }
  if (!UUID.test(documentoRef)) {
    throw new ApiError(
      422,
      "El documento indicado no es válido.",
      "INVALID_INPUT",
    );
  }

  const docResult = await client.query(
    `select d.id,
            d.contenido_json,
            d.resumen_ejecutivo,
            d.anulado_en,
            td.codigo as tipo
       from core.documentos d
       left join core.cat_tipos_documento td on td.id = d.tipo_id
      where d.id = $1::uuid
      limit 1`,
    [documentoRef],
  );
  const doc = docResult.rows[0] as Record<string, any> | undefined;
  if (!doc) {
    throw new ApiError(
      422,
      "El documento indicado no existe.",
      "INVALID_INPUT",
    );
  }
  if (doc.anulado_en) {
    throw new ApiError(
      422,
      "El documento indicado está anulado.",
      "INVALID_INPUT",
    );
  }
  if (!TIPOS_CLIMA_SOCIAL.has(String(doc.tipo ?? ""))) {
    throw new ApiError(
      422,
      "El documento no es un reporte de clima social.",
      "INVALID_INPUT",
    );
  }

  const existente = await client.query<{ id: string }>(
    `select id
       from core.compromiso_clima_reportes
      where compromiso_id = $1::uuid
        and documento_id = $2::uuid
        and anulado_en is null
      limit 1`,
    [compromiso.id, doc.id],
  );
  if (existente.rows[0]) {
    throw new ApiError(
      409,
      "El reporte de clima social ya está vinculado al compromiso.",
      "VINCULO_DUPLICADO",
    );
  }

  const nivelRiesgo = extraerNivelRiesgoClima(
    doc.contenido_json,
    doc.resumen_ejecutivo,
  );

  const inserted = (
    await client.query(
      `insert into core.compromiso_clima_reportes
         (compromiso_id, documento_id, nivel_riesgo, creado_por, nivel_clasificacion)
       values ($1::uuid, $2::uuid, $3, $4::uuid, $5)
       returning *`,
      [
        compromiso.id,
        doc.id,
        nivelRiesgo,
        ctx.usuarioId || null,
        compromiso.nivelClasificacion,
      ],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_clima_reportes",
    registroId: inserted.id as string,
    accion: "INSERT",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    despues: inserted,
  });

  const result = await client.query(
    `${CLIMA_REPORTE_SELECT} where r.id = $1::uuid limit 1`,
    [inserted.id],
  );
  return mapClimaReporte(result.rows[0]);
}

export async function unlinkClimaReporte(
  client: PoolClient,
  ctx: ClimaReporteWriteContext,
  compromisoRef: string,
  ref: string,
  motivo?: string,
): Promise<{ ok: true }> {
  exigirRolEscrituraSeguimiento(ctx);
  const compromiso = await resolveCompromiso(client, compromisoRef);

  const currentResult = await client.query(
    `select *
       from core.compromiso_clima_reportes
      where (id::text = $1 or documento_id::text = $1)
        and compromiso_id = $2::uuid
        and anulado_en is null
      limit 1`,
    [ref, compromiso.id],
  );
  const current = currentResult.rows[0] as Record<string, any> | undefined;
  if (!current) {
    throw new ApiError(
      404,
      "El vínculo con el reporte de clima social no existe.",
      "NOT_FOUND",
    );
  }

  const updated = (
    await client.query(
      `update core.compromiso_clima_reportes
          set anulado_en = now(),
              anulado_por = $2::uuid,
              motivo_anulacion = $3
        where id = $1
        returning *`,
      [current.id, ctx.usuarioId || null, motivo?.trim() || null],
    )
  ).rows[0] as Record<string, any>;

  await auditChange(client, {
    tabla: "core.compromiso_clima_reportes",
    registroId: current.id as string,
    accion: "UPDATE",
    usuarioId: ctx.usuarioId,
    rolCodigo: ctx.rolCodigo,
    antes: current,
    despues: updated,
  });

  return { ok: true };
}
