import { ApiError, jsonError } from "@/lib/db/errors";
import { jsonOk, requireSession } from "@/lib/db/http";
import { obtenerImagenDeReunion } from "@/lib/db/repos/resultados";
import { withSession } from "@/lib/db/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type AsistentePropuesto = {
  nombre: string;
  cargo: string | null;
};

export type ExtraccionCabecera = {
  titulo: string | null;
  fecha: string | null;
  lugar: string | null;
  region: string | null;
  casoCodigo: string | null;
};

export type ExtraccionResultado = {
  /** `false` cuando no hay motor configurado o no respondió. */
  disponible: boolean;
  motor: string | null;
  asistentes: AsistentePropuesto[];
  /** Datos de cabecera leídos por el pipeline (título, fecha, lugar, región, caso). */
  cabecera: ExtraccionCabecera | null;
  nota: string | null;
};

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Extracción de nombres desde la foto/PDF de la lista de asistencia.
 *
 * Este proyecto **no trae motor de OCR**. El endpoint es el punto de enganche:
 * si la instalación configura `AVISA_EXTRACCION_URL`, se envía el archivo y se
 * espera `{ asistentes: [{ nombre, cargo? }], cabecera?: {...} }`. Si la
 * variable no está definida —o el servicio no responde— se devuelve
 * `disponible: false` y la SPA arranca con la lista vacía para escribirla a
 * mano. Nunca se inventan nombres: sin motor, la lista siempre está vacía.
 *
 * Acepta dos orígenes:
 *  1. `{ reunionId, adjuntoId }`: el binario ya guardado como adjunto de la
 *     reunión (se verifica que el adjunto pertenezca a esa reunión).
 *  2. `{ contenidoBase64, nombre?, mime? }`: el archivo recién elegido en el
 *     modal, antes de que la reunión exista (borrador). No escribe en la base.
 */
export async function POST(request: Request) {
  try {
    const session = requireSession(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError(400, "Solicitud inválida.", "INVALID_BODY");
    }

    const registro = body as Record<string, unknown>;
    const reunionId =
      typeof registro["reunionId"] === "string"
        ? registro["reunionId"].trim()
        : "";
    const adjuntoId =
      typeof registro["adjuntoId"] === "string"
        ? registro["adjuntoId"].trim()
        : "";
    const contenidoBase64 =
      typeof registro["contenidoBase64"] === "string"
        ? registro["contenidoBase64"].trim()
        : "";
    const mimeDeclarado =
      typeof registro["mime"] === "string" ? registro["mime"].trim() : null;

    let contenido: Buffer | null = null;
    let mime: string | null = mimeDeclarado;

    if (reunionId && adjuntoId) {
      const imagen = await withSession(
        { usuarioId: session.uid, rolCodigo: session.rol },
        (client) => obtenerImagenDeReunion(client, reunionId, adjuntoId),
      );
      if (!imagen) {
        throw new ApiError(
          404,
          "El adjunto no pertenece a esta reunión o no existe.",
          "ADJUNTO_NO_ENCONTRADO",
        );
      }
      contenido = imagen.contenido;
      mime = imagen.mime ?? mimeDeclarado;
    } else if (contenidoBase64) {
      contenido = decodificarBase64(contenidoBase64);
    } else {
      throw new ApiError(
        422,
        "Falta el archivo a procesar (adjunto de la reunión o contenidoBase64).",
        "DATOS_INCOMPLETOS",
      );
    }

    const url = process.env.AVISA_EXTRACCION_URL?.trim();
    if (!url) {
      const sinMotor: ExtraccionResultado = {
        disponible: false,
        motor: null,
        asistentes: [],
        cabecera: null,
        nota:
          "No hay motor de OCR configurado. El archivo quedó guardado, " +
          "pero los nombres no se extraen: escríbelos y revísalos a mano.",
      };
      return jsonOk(sinMotor);
    }

    const extraido = await llamarMotor(
      url,
      contenido.toString("base64"),
      mime,
    );
    if (!extraido) {
      const sinRespuesta: ExtraccionResultado = {
        disponible: false,
        motor: null,
        asistentes: [],
        cabecera: null,
        nota:
          "El motor de extracción no respondió. El archivo quedó guardado; " +
          "escribe y revisa la lista a mano.",
      };
      return jsonOk(sinRespuesta);
    }

    const resultado: ExtraccionResultado = {
      disponible: true,
      motor: "configurado",
      asistentes: extraido.asistentes,
      cabecera: extraido.cabecera,
      nota:
        extraido.asistentes.length === 0
          ? "El motor no reconoció nombres legibles. Revisa el archivo y escribe la lista a mano."
          : "Revisa y corrige cada nombre: la extracción automática puede confundir apellidos.",
    };
    return jsonOk(resultado);
  } catch (error) {
    return jsonError(error);
  }
}

function decodificarBase64(contenidoBase64: string): Buffer {
  const limpio = contenidoBase64
    .replace(/^data:[^;]+;base64,/, "")
    .replace(/\s+/g, "");
  if (!limpio || !/^[A-Za-z0-9+/]*={0,2}$/.test(limpio)) {
    throw new ApiError(
      400,
      "El contenido del archivo no es base64 válido.",
      "BASE64_INVALIDO",
    );
  }
  const buffer = Buffer.from(limpio, "base64");
  if (buffer.length === 0) {
    throw new ApiError(400, "El archivo está vacío.", "ARCHIVO_VACIO");
  }
  if (buffer.length > MAX_BYTES) {
    throw new ApiError(
      413,
      "El archivo supera el máximo de 20 MB.",
      "ARCHIVO_DEMASIADO_GRANDE",
    );
  }
  return buffer;
}

function textoOpcional(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, 255) : null;
}

function leerCabecera(bruto: unknown): ExtraccionCabecera | null {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
  const item = bruto as Record<string, unknown>;
  const cabecera: ExtraccionCabecera = {
    titulo: textoOpcional(item["titulo"]),
    fecha: textoOpcional(item["fecha"]),
    lugar: textoOpcional(item["lugar"]),
    region: textoOpcional(item["region"] ?? item["regionTexto"]),
    casoCodigo: textoOpcional(item["casoCodigo"] ?? item["caso"]),
  };
  return Object.values(cabecera).some((valor) => valor !== null)
    ? cabecera
    : null;
}

/**
 * Adaptador genérico. Se acepta `{ asistentes: [...], cabecera?: {...} }` o un
 * array suelto; de cada fila sólo se toman `nombre` (obligatorio) y `cargo`
 * (opcional) como texto. Cualquier fila sin nombre se descarta.
 */
async function llamarMotor(
  url: string,
  imagenBase64: string,
  mime: string | null,
): Promise<{
  asistentes: AsistentePropuesto[];
  cabecera: ExtraccionCabecera | null;
} | null> {
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), TIMEOUT_MS);
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ imagenBase64, mime }),
      signal: control.signal,
    });
    if (!respuesta.ok) return null;

    const bruto: unknown = await respuesta.json();
    const lista = Array.isArray(bruto)
      ? bruto
      : bruto && typeof bruto === "object"
        ? (bruto as Record<string, unknown>)["asistentes"]
        : undefined;
    const cabecera =
      bruto && typeof bruto === "object" && !Array.isArray(bruto)
        ? leerCabecera(
            (bruto as Record<string, unknown>)["cabecera"] ??
              (bruto as Record<string, unknown>)["reunion"] ??
              (bruto as Record<string, unknown>)["datos"],
          )
        : null;

    if (!Array.isArray(lista)) return { asistentes: [], cabecera };

    const asistentes: AsistentePropuesto[] = [];
    for (const fila of lista) {
      if (!fila || typeof fila !== "object") continue;
      const item = fila as Record<string, unknown>;
      const nombre =
        typeof item["nombre"] === "string" ? item["nombre"].trim() : "";
      if (!nombre) continue;
      const cargo =
        typeof item["cargo"] === "string" && item["cargo"].trim()
          ? item["cargo"].trim()
          : null;
      asistentes.push({ nombre: nombre.slice(0, 255), cargo });
      if (asistentes.length >= 300) break;
    }
    return { asistentes, cabecera };
  } catch {
    return null;
  } finally {
    clearTimeout(temporizador);
  }
}
