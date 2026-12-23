import type { PoolClient } from "pg";

/**
 * Cambios del caso que se propagan a sus entidades vinculadas.
 * La sesión (usuarioId/rolCodigo) es opcional; si se entrega, se usa en la
 * bitácora `audit.cambios`.
 */
export type HerenciaCasoInput = {
  regionAnterior?: number | null;
  regionNueva?: number | null;
  clasificacionAnterior?: number | null;
  clasificacionNueva?: number | null;
  usuarioId?: string | null;
  rolCodigo?: string | null;
};

export type HerenciaResumen = {
  regionActualizada: boolean;
  clasificacionActualizada: boolean;
  actores: number;
  alertas: number;
  compromisos: number;
  hitos: number;
  documentos: number;
};

/**
 * Propaga la región principal y el nivel de clasificación del caso a actores,
 * alertas tempranas, compromisos, hitos (vía compromiso) y documentos.
 *
 * - Región: solo actualiza filas con `region_heredada = true`.
 * - Clasificación: aplica el nuevo valor a todas las entidades vinculadas del
 *   caso cuando cambia (las subidas siempre; las bajadas quedan sujetas a las
 *   políticas RLS/catálogo del rol que ejecuta la petición).
 *
 * Corre en la misma transacción que el PATCH del caso.
 */
export async function propagarHerenciaCaso(
  client: PoolClient,
  casoId: string,
  input: HerenciaCasoInput,
): Promise<HerenciaResumen> {
  const regionAnterior = input.regionAnterior ?? null;
  const regionNueva = input.regionNueva ?? null;
  const clasificacionAnterior = input.clasificacionAnterior ?? null;
  const clasificacionNueva = input.clasificacionNueva ?? null;

  const regionActualizada = regionAnterior !== regionNueva;
  const clasificacionActualizada =
    clasificacionNueva !== null && clasificacionNueva !== clasificacionAnterior;

  const resumen: HerenciaResumen = {
    regionActualizada,
    clasificacionActualizada,
    actores: 0,
    alertas: 0,
    compromisos: 0,
    hitos: 0,
    documentos: 0,
  };

  if (!regionActualizada && !clasificacionActualizada) return resumen;

  const params = [
    casoId,
    regionActualizada,
    regionNueva,
    clasificacionActualizada,
    clasificacionNueva,
  ];

  const actualizar = async (
    tabla: string,
    sql: string,
    columnaId: string,
  ): Promise<number> => {
    const result = await client.query(sql, params);
    const cantidad = result.rowCount ?? 0;
    if (cantidad > 0) {
      await client.query(
        `insert into audit.cambios
           (tabla, registro_id, accion, usuario_id, rol_codigo,
            datos_antes, datos_despues)
         values ($1, $2, 'UPDATE', $3, $4, $5::jsonb, $6::jsonb)`,
        [
          tabla,
          casoId,
          input.usuarioId ?? null,
          input.rolCodigo ?? null,
          JSON.stringify({
            casoId,
            regionAnterior: regionActualizada ? regionAnterior : undefined,
            clasificacionAnterior: clasificacionActualizada
              ? clasificacionAnterior
              : undefined,
          }),
          JSON.stringify({
            casoId,
            regionNueva: regionActualizada ? regionNueva : undefined,
            clasificacionNueva: clasificacionActualizada
              ? clasificacionNueva
              : undefined,
            actualizados: cantidad,
            ids: result.rows.map((row) => String(row[columnaId])),
          }),
        ],
      );
    }
    return cantidad;
  };

  // Actores vinculados por core.casos_actores y/o core.actores.caso_ancla_id.
  resumen.actores = await actualizar(
    "core.actores",
    `update core.actores a
        set region_id = case
              when $2::boolean and a.region_heredada
              then $3::integer
              else a.region_id
            end,
            nivel_clasificacion = case
              when $4::boolean
              then $5::smallint
              else a.nivel_clasificacion
            end
      where (
              a.caso_ancla_id = $1::uuid
              or exists (
                select 1
                  from core.casos_actores ca
                 where ca.caso_id = $1::uuid
                   and ca.actor_id = a.actor_uid
              )
            )
        and (
              ($2::boolean and a.region_heredada
               and a.region_id is distinct from $3::integer)
              or ($4::boolean
                  and a.nivel_clasificacion is distinct from $5::smallint)
            )
     returning a.actor_uid`,
    "actor_uid",
  );

  resumen.alertas = await actualizar(
    "core.alertas_tempranas",
    `update core.alertas_tempranas
        set region_id = case
              when $2::boolean and region_heredada then $3::integer
              else region_id
            end,
            nivel_clasificacion = case
              when $4::boolean then $5::smallint
              else nivel_clasificacion
            end
      where caso_id = $1::uuid
        and (
              ($2::boolean and region_heredada
               and region_id is distinct from $3::integer)
              or ($4::boolean
                  and nivel_clasificacion is distinct from $5::smallint)
            )
     returning id`,
    "id",
  );

  resumen.compromisos = await actualizar(
    "core.compromisos",
    `update core.compromisos
        set region_id = case
              when $2::boolean and region_heredada then $3::integer
              else region_id
            end,
            nivel_clasificacion = case
              when $4::boolean then $5::smallint
              else nivel_clasificacion
            end
      where caso_id = $1::uuid
        and (
              ($2::boolean and region_heredada
               and region_id is distinct from $3::integer)
              or ($4::boolean
                  and nivel_clasificacion is distinct from $5::smallint)
            )
     returning id`,
    "id",
  );

  // Hitos: la región y clasificación del caso llegan a través del compromiso.
  resumen.hitos = await actualizar(
    "core.hitos_compromiso",
    `update core.hitos_compromiso h
        set region_id = case
              when $2::boolean and h.region_heredada then $3::integer
              else h.region_id
            end,
            nivel_clasificacion = case
              when $4::boolean then $5::smallint
              else h.nivel_clasificacion
            end
       from core.compromisos c
      where c.id = h.compromiso_id
        and c.caso_id = $1::uuid
        and (
              ($2::boolean and h.region_heredada
               and h.region_id is distinct from $3::integer)
              or ($4::boolean
                  and h.nivel_clasificacion is distinct from $5::smallint)
            )
     returning h.id`,
    "id",
  );

  resumen.documentos = await actualizar(
    "core.documentos",
    `update core.documentos
        set region_id = case
              when $2::boolean and region_heredada then $3::integer
              else region_id
            end,
            nivel_clasificacion = case
              when $4::boolean then $5::smallint
              else nivel_clasificacion
            end
      where caso_id = $1::uuid
        and (
              ($2::boolean and region_heredada
               and region_id is distinct from $3::integer)
              or ($4::boolean
                  and nivel_clasificacion is distinct from $5::smallint)
            )
     returning id`,
    "id",
  );

  return resumen;
}
