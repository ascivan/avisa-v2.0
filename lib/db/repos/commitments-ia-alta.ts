import type { PoolClient } from "pg";

import { auditChange } from "../audit";
import { ApiError } from "../errors";
import { normalizarClase, type ClaseCompromiso } from "./commitments-reglas";
import {
  MAX_FUENTES,
  MAX_INSTRUCCION,
  MAX_TEXTO_FUENTE,
  asObject,
  cargarDocumentoFuente,
  convertirError,
  optionalText,
  puedeGenerarIa,
  type IaWriteContext,
} from "./commitments-ia";
import { exigirFeatureFlag } from "./feature-flags";
import {
  extraerAltaIa,
  type ResultadoExtraccionAlta,
} from "../../ia/extraccion-alta";
import type { FuenteIaResuelta } from "../../ia/extraccion-actualizacion";

export type ResultadoExtraccionAltaRepo = ResultadoExtraccionAlta & {
  extraccionId: string;
};

/**
 * Genera y persiste una extracción IA para el alta de una de las tres clases.
 *
 * No crea ni modifica el compromiso: sólo guarda la auditoría de la propuesta
 * (`core.compromiso_ia_extracciones`) y devuelve las propuestas con citas y
 * confianza para que el humano apruebe en el formulario.
 */
export async function crearExtraccionAltaIa(
  client: PoolClient,
  ctx: IaWriteContext,
  body: unknown,
): Promise<ResultadoExtraccionAltaRepo> {
  try {
    if (!puedeGenerarIa(ctx.rolCodigo)) {
      throw new ApiError(
        403,
        "Sin permiso para generar extracciones de IA.",
        "SIN_PERMISO",
      );
    }
    await exigirFeatureFlag(client, "ia_chat");

    const input = asObject(body);
    const claseRaw = optionalText(input, "clase") ?? "compromiso";
    const clase: ClaseCompromiso | null = normalizarClase(claseRaw);
    if (!clase) {
      throw new ApiError(422, "Clase inválida.", "INVALID_INPUT");
    }

    const instruccion = optionalText(input, "instruccion") ?? null;
    if (instruccion && instruccion.length > MAX_INSTRUCCION) {
      throw new ApiError(
        422,
        "La instrucción supera el máximo permitido.",
        "INVALID_INPUT",
      );
    }

    const fuentesRaw = input.fuentes;
    if (!Array.isArray(fuentesRaw) || fuentesRaw.length === 0) {
      throw new ApiError(
        422,
        "Debe indicar al menos una fuente.",
        "INVALID_INPUT",
      );
    }
    if (fuentesRaw.length > MAX_FUENTES) {
      throw new ApiError(
        422,
        "Demasiadas fuentes para una extracción IA.",
        "INVALID_INPUT",
      );
    }

    const fuentes: FuenteIaResuelta[] = [];
    for (const fuenteCruda of fuentesRaw) {
      if (
        !fuenteCruda ||
        typeof fuenteCruda !== "object" ||
        Array.isArray(fuenteCruda)
      ) {
        throw new ApiError(422, "Fuente inválida.", "INVALID_INPUT");
      }
      const registro = fuenteCruda as Record<string, unknown>;
      const fuenteTipo = optionalText(registro, "tipo");
      if (fuenteTipo === "documento") {
        const documentoId = optionalText(registro, "documentoId");
        if (!documentoId) {
          throw new ApiError(
            422,
            "La fuente documento requiere documentoId.",
            "INVALID_INPUT",
          );
        }
        fuentes.push(await cargarDocumentoFuente(client, documentoId));
      } else if (fuenteTipo === "texto") {
        const texto = optionalText(registro, "texto");
        if (!texto) {
          throw new ApiError(
            422,
            "La fuente de texto requiere contenido.",
            "INVALID_INPUT",
          );
        }
        fuentes.push({
          tipo: "texto",
          documentoId: null,
          titulo: optionalText(registro, "titulo") ?? "Texto",
          texto: texto.slice(0, MAX_TEXTO_FUENTE),
          fecha: optionalText(registro, "fecha") ?? null,
        });
      } else {
        throw new ApiError(
          422,
          "Cada fuente debe ser de tipo documento o texto.",
          "INVALID_INPUT",
        );
      }
    }

    const resultado = await extraerAltaIa({
      clase,
      instruccion,
      fuentes,
    });

    const entrada = {
      clase,
      instruccion,
      fuentes: fuentes.map((fuente) => ({
        tipo: fuente.tipo,
        documentoId: fuente.documentoId,
        titulo: fuente.titulo,
        fecha: fuente.fecha,
        longitud: fuente.texto.length,
      })),
    };
    const propuesta = {
      politicaFuente: resultado.politicaFuente,
      propuestas: resultado.propuestas,
      modelo: resultado.modelo,
      versionModelo: resultado.versionModelo,
      generadoEn: resultado.generadoEn,
    };

    const inserted = (
      await client.query(
        `insert into core.compromiso_ia_extracciones
           (clase, entrada, propuesta, fuentes, modelo, version_modelo,
            estado, creado_por, nivel_clasificacion)
         values ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5, $6,
                 'borrador', $7::uuid, $8)
         returning *`,
        [
          clase,
          JSON.stringify(entrada),
          JSON.stringify(propuesta),
          JSON.stringify(resultado.fuentes),
          resultado.modelo,
          resultado.versionModelo,
          ctx.usuarioId || null,
          2,
        ],
      )
    ).rows[0] as Record<string, any>;

    await auditChange(client, {
      tabla: "core.compromiso_ia_extracciones",
      registroId: inserted.id as string,
      accion: "INSERT",
      usuarioId: ctx.usuarioId,
      rolCodigo: ctx.rolCodigo,
      despues: inserted,
    });

    return {
      extraccionId: inserted.id as string,
      clase,
      politicaFuente: resultado.politicaFuente,
      propuestas: resultado.propuestas,
      fuentes: resultado.fuentes,
      modelo: resultado.modelo,
      versionModelo: resultado.versionModelo,
      generadoEn: resultado.generadoEn,
    };
  } catch (error) {
    convertirError(error);
  }
}
