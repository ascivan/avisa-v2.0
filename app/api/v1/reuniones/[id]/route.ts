import { jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import {
  actualizarReunion,
  archivarReunion,
  iniciarReunion,
  obtenerReunion,
  type AsistenteEntrada,
  type ReunionEntrada,
} from "@/lib/db/repos/resultados";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/v1/reuniones/{id}` — ficha completa de la reunión.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    const reunion = await withSession(
      { usuarioId: session.uid, rolCodigo: session.rol },
      (client) => obtenerReunion(client, decoded),
    );

    return jsonOk(reunion);
  } catch (error) {
    return jsonError(error);
  }
}

function leerParticipantes(valor: unknown): AsistenteEntrada[] | undefined {
  if (!Array.isArray(valor)) return undefined;
  return valor.map((fila) => {
    const item = (fila && typeof fila === "object" ? fila : {}) as Record<
      string,
      unknown
    >;
    return {
      nombre: typeof item["nombre"] === "string" ? item["nombre"] : null,
      cargo: typeof item["cargo"] === "string" ? item["cargo"] : null,
      actorId: typeof item["actorId"] === "string" ? item["actorId"] : null,
      institucionUid:
        typeof item["institucionUid"] === "string"
          ? item["institucionUid"]
          : null,
      asistio:
        item["asistio"] === false || item["asistencia"] === false
          ? false
          : true,
      omitido: item["omitido"] === true,
    };
  });
}

/**
 * `PATCH /api/v1/reuniones/{id}` — dos operaciones sobre la misma ruta:
 *
 *  · Cuerpo vacío o `{ "iniciar": true }` → «Iniciar la reunión ahora»
 *    (mueve `fecha` a `now()` y `programada = false`). Es el contrato que ya
 *    usaba la SPA.
 *  · Cuerpo con campos de ficha (`titulo`, `localId`, `localNombre`, `region`,
 *    `fechaInicio`, `casoCodigo`, `tipoId`, `programada`) → edita la ficha sin
 *    mover la fecha al instante actual.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    let body: unknown = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const registro =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const claves = Object.keys(registro);
    const soloIniciar =
      claves.length === 0 ||
      (claves.length === 1 && registro["iniciar"] === true);

    if (soloIniciar) {
      const reunion = await withSession(ctx, (client) =>
        iniciarReunion(client, ctx, decoded),
      );
      return jsonOk(reunion);
    }

    const entrada: ReunionEntrada = {
      titulo:
        registro["titulo"] === undefined
          ? undefined
          : typeof registro["titulo"] === "string"
            ? registro["titulo"]
            : null,
      localId:
        registro["localId"] === undefined
          ? undefined
          : typeof registro["localId"] === "string"
            ? registro["localId"]
            : null,
      localNombre:
        registro["localNombre"] === undefined
          ? undefined
          : typeof registro["localNombre"] === "string"
            ? registro["localNombre"]
            : null,
      region:
        registro["region"] === undefined
          ? undefined
          : typeof registro["region"] === "string"
            ? registro["region"]
            : null,
      fechaInicio:
        registro["fechaInicio"] === undefined
          ? undefined
          : typeof registro["fechaInicio"] === "string"
            ? registro["fechaInicio"]
            : null,
      casoCodigo:
        registro["casoCodigo"] === undefined
          ? undefined
          : typeof registro["casoCodigo"] === "string"
            ? registro["casoCodigo"]
            : null,
      tipoId:
        registro["tipoId"] === undefined
          ? undefined
          : typeof registro["tipoId"] === "number"
            ? registro["tipoId"]
            : null,
      programada:
        typeof registro["programada"] === "boolean"
          ? registro["programada"]
          : undefined,
      origenDato:
        typeof registro["origenDato"] === "string"
          ? registro["origenDato"]
          : undefined,
      participantes: leerParticipantes(registro["participantes"]),
    };

    const reunion = await withSession(ctx, (client) =>
      actualizarReunion(client, ctx, decoded, entrada),
    );

    return jsonOk(reunion);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * `DELETE /api/v1/reuniones/{id}` — archiva la reunión (baja lógica).
 *
 * No borra la fila: `core.reuniones_dialogo` tiene `archivado_en` y la
 * eliminación física exige nivel 3 y `puede_eliminar`. El motivo se acepta por
 * `?motivo=` o `{ motivo }`.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = requireSession(request);
    const { id } = await context.params;
    const decoded = decodeURIComponent(id);

    let motivo: string | null = null;
    try {
      const body = (await request.json()) as Record<string, unknown>;
      if (body && typeof body["motivo"] === "string") {
        motivo = body["motivo"];
      }
    } catch {
      motivo = null;
    }
    if (!motivo) {
      const url = new URL(request.url);
      motivo = url.searchParams.get("motivo");
    }

    const ctx = { usuarioId: session.uid, rolCodigo: session.rol };
    const resultado = await withSession(ctx, (client) =>
      archivarReunion(client, ctx, decoded, motivo),
    );

    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}
