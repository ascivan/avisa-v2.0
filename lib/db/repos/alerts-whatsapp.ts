import type { PoolClient } from "pg";

import { ApiError } from "../errors";

/**
 * Control de costos de la mensajería instantánea de alertas.
 *
 * El tope es un parámetro global de `core.configuracion`
 * (`alertas.whatsapp.tope_mensajes`, número de mensajes por mes). Si no existe
 * o es cero, no hay tope. El consumo del mes vigente se guarda en
 * `alertas.whatsapp.consumo` como `{ periodo: 'YYYY-MM', usado: n }`.
 */
const CLAVE_TOPE = "alertas.whatsapp.tope_mensajes";
const CLAVE_CONSUMO = "alertas.whatsapp.consumo";

export type CuotaWhatsapp = {
  habilitado: boolean;
  tope: number | null;
  usado: number;
  restante: number | null;
  periodo: string;
  motivo: string | null;
};

function periodoActual(): string {
  return new Date().toISOString().slice(0, 7);
}

function leerNumero(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isFinite(valor)) return valor;
  if (typeof valor === "string" && valor.trim()) {
    const numero = Number(valor);
    if (Number.isFinite(numero)) return numero;
  }
  return null;
}

function leerConsumo(valor: unknown, periodo: string): number {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return 0;
  const registro = valor as Record<string, unknown>;
  if (registro.periodo !== periodo) return 0;
  const usado = leerNumero(registro.usado);
  return usado !== null && usado >= 0 ? Math.trunc(usado) : 0;
}

export async function leerCuotaWhatsapp(
  client: PoolClient,
): Promise<CuotaWhatsapp> {
  const result = await client.query<{ clave: string; valor: unknown }>(
    `select clave, valor
       from core.configuracion
      where clave = any($1::text[])`,
    [[CLAVE_TOPE, CLAVE_CONSUMO]],
  );
  const valores = new Map(result.rows.map((row) => [row.clave, row.valor]));
  const topeCrudo = leerNumero(valores.get(CLAVE_TOPE));
  const tope = topeCrudo !== null && topeCrudo > 0 ? Math.trunc(topeCrudo) : null;
  const periodo = periodoActual();
  const usado = leerConsumo(valores.get(CLAVE_CONSUMO), periodo);
  const habilitado = tope === null || usado < tope;

  return {
    habilitado,
    tope,
    usado,
    restante: tope === null ? null : Math.max(0, tope - usado),
    periodo,
    motivo: habilitado
      ? null
      : "Se alcanzó el tope mensual de mensajes de WhatsApp configurado.",
  };
}

/**
 * Registra un uso de mensajería sobre una alerta aprobada.
 *
 * La regla de visibilidad se valida aquí: una alerta sin aprobación de la
 * Dirección no puede difundirse. El consumo se incrementa en la misma
 * transacción que abrió `withSession`.
 */
export async function registrarUsoWhatsapp(
  client: PoolClient,
  alertaIdOrCode: string,
  usuarioId: string,
): Promise<CuotaWhatsapp> {
  const alerta = await client.query<{
    id: string;
    aprobada_por: string | null;
    aprobada_en: unknown;
    paso_actual: number | null;
  }>(
    `select id, aprobada_por, aprobada_en, paso_actual
       from core.alertas_tempranas
      where id::text = $1 or codigo_alerta = $1
      limit 1`,
    [alertaIdOrCode],
  );
  const row = alerta.rows[0];
  if (!row) {
    throw new ApiError(404, "La alerta no existe.", "NOT_FOUND");
  }
  if (
    !row.aprobada_por &&
    !row.aprobada_en &&
    Number(row.paso_actual ?? 0) < 5
  ) {
    throw new ApiError(
      409,
      "La alerta no puede difundirse sin la aprobación de la Dirección.",
      "ALERT_NOT_APPROVED",
    );
  }

  const cuota = await leerCuotaWhatsapp(client);
  if (!cuota.habilitado) {
    throw new ApiError(
      429,
      cuota.motivo ?? "Se alcanzó el tope de mensajes configurado.",
      "WHATSAPP_TOPE_ALCANZADO",
    );
  }

  const result = await client.query<{ valor: unknown }>(
    `select valor from core.configuracion where clave = $1 for update`,
    [CLAVE_CONSUMO],
  );
  const usado = leerConsumo(result.rows[0]?.valor, cuota.periodo) + 1;
  const valor = JSON.stringify({ periodo: cuota.periodo, usado });

  if (result.rows[0]) {
    await client.query(
      `update core.configuracion
          set valor = $2::jsonb, updated_at = now(), updated_by = $3::uuid
        where clave = $1`,
      [CLAVE_CONSUMO, valor, usuarioId],
    );
  } else {
    await client.query(
      `insert into core.configuracion (clave, valor, updated_at, updated_by)
       values ($1, $2::jsonb, now(), $3::uuid)`,
      [CLAVE_CONSUMO, valor, usuarioId],
    );
  }

  return leerCuotaWhatsapp(client);
}
