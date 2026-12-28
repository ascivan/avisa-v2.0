import type { PoolClient } from "pg";

import { ApiError } from "../errors";
import { puedeGenerarIa } from "./commitments-ia";
import {
  asObject,
  optionalText,
} from "./commitments-extensiones-comun";
import { exigirFeatureFlag } from "./feature-flags";
import {
  generarDescripcionInicial,
  type FuenteDescripcion,
  type ResultadoDescripcionInicial,
} from "../../ia/descripcion-inicial";

export type DescripcionWriteContext = {
  usuarioId: string;
  rolCodigo: string;
};

const MAX_FUENTES = 10;
const MAX_TEXTO_FUENTE = 20_000;

export async function generarDescripcionInicialRepo(
  client: PoolClient,
  ctx: DescripcionWriteContext,
  body: unknown,
): Promise<ResultadoDescripcionInicial> {
  if (!puedeGenerarIa(ctx.rolCodigo)) {
    throw new ApiError(
      403,
      "Sin permiso para generar la descripción inicial.",
      "SIN_PERMISO",
    );
  }
  await exigirFeatureFlag(client, "descripcion_inicial_ia");

  const input = asObject(body);
  let titulo = optionalText(input, "titulo") ?? null;
  let accion = optionalText(input, "accion") ?? null;
  let caso = optionalText(input, "caso") ?? null;
  let mesa = optionalText(input, "mesa") ?? null;
  let tematica = optionalText(input, "tematica") ?? null;
  let unidad = optionalText(input, "unidad") ?? null;
  const fuente = optionalText(input, "fuente") ?? null;
  const contexto = optionalText(input, "contexto") ?? null;
  const instruccion = optionalText(input, "instruccion") ?? null;

  const compromisoRef =
    optionalText(input, "compromisoId") ?? optionalText(input, "compromiso");
  if (compromisoRef) {
    const result = await client.query(
      `select c.titulo,
              c.accion_compromiso,
              c.descripcion_actual,
              cs.codigo_caso,
              cs.nombre_caso,
              m.codigo as mesa_codigo,
              m.titulo as mesa_titulo,
              te.nombre as tematica,
              uo.siglas as unidad
         from core.compromisos c
         left join core.casos cs on cs.id = c.caso_id
         left join core.mesas_dialogo m on m.id = c.mesa_id
         left join core.cat_tematicas te on te.id = c.tematica_id
         left join core.cat_unidades_organicas uo on uo.id = c.unidad_responsable_id
        where c.id::text = $1 or c.codigo_compromiso = $1
        limit 1`,
      [compromisoRef],
    );
    const row = result.rows[0] as Record<string, any> | undefined;
    if (!row) {
      throw new ApiError(404, "El compromiso no existe.", "NOT_FOUND");
    }
    titulo = titulo ?? row.titulo ?? null;
    accion =
      accion ?? row.descripcion_actual ?? row.accion_compromiso ?? null;
    caso =
      caso ??
      (row.codigo_caso
        ? `${row.codigo_caso}${row.nombre_caso ? ` — ${row.nombre_caso}` : ""}`
        : null);
    mesa =
      mesa ??
      (row.mesa_codigo
        ? `${row.mesa_codigo}${row.mesa_titulo ? ` — ${row.mesa_titulo}` : ""}`
        : null);
    tematica = tematica ?? row.tematica ?? null;
    unidad = unidad ?? row.unidad ?? null;
  }

  const fuentesRaw = input.fuentes;
  const fuentes: FuenteDescripcion[] = [];
  if (fuentesRaw !== undefined && fuentesRaw !== null) {
    if (!Array.isArray(fuentesRaw)) {
      throw new ApiError(422, "fuentes inválido.", "INVALID_INPUT");
    }
    if (fuentesRaw.length > MAX_FUENTES) {
      throw new ApiError(422, "Demasiadas fuentes.", "INVALID_INPUT");
    }
    for (const item of fuentesRaw) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new ApiError(422, "Fuente inválida.", "INVALID_INPUT");
      }
      const registro = item as Record<string, unknown>;
      const tituloFuente = optionalText(registro, "titulo") ?? null;
      const textoFuente = optionalText(registro, "texto") ?? null;
      if (!tituloFuente && !textoFuente) continue;
      fuentes.push({
        titulo: tituloFuente,
        texto: textoFuente ? textoFuente.slice(0, MAX_TEXTO_FUENTE) : null,
      });
    }
  }

  const resultado = await generarDescripcionInicial({
    titulo,
    accion,
    caso,
    mesa,
    tematica,
    unidad,
    fuente,
    contexto,
    instruccion,
    fuentes,
  });

  if (!resultado.descripcion) {
    throw new ApiError(
      422,
      "Debe indicar al menos título, acción, contexto o una fuente.",
      "INVALID_INPUT",
    );
  }

  return resultado;
}
