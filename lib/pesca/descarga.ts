import { createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * Descarga del reporte de pesca mayorista desde Google Drive.
 *
 * El enlace público de un archivo grande no devuelve el binario en la primera
 * petición: Google responde una página HTML («Virus scan warning») con un
 * formulario que trae `confirm=t` y un `uuid`. Aquí se detecta ese caso, se
 * leen los campos ocultos del formulario y se repite la descarga con ellos.
 * Si la segunda respuesta sigue siendo HTML se falla con un mensaje claro en
 * vez de guardar una página como si fuera un `.xlsx`.
 */

export const URL_PESCA_MAYORISTA =
  "https://drive.usercontent.google.com/download?id=1M8-jfB6yrtK5b6UL7HIubNqy5kcLa8U7&export=download&authuser=0";

export type ResultadoDescarga = {
  bytes: number;
  urlFinal: string;
  contentType: string;
};

export type OpcionesDescarga = {
  url?: string;
  /** Tiempo máximo total de la descarga; por defecto 4 minutos. */
  timeoutMs?: number;
};

function camposOcultos(html: string): { accion: string | null; campos: Map<string, string> } {
  const campos = new Map<string, string>();
  const accion = /<form\b[^>]*\baction="([^"]+)"/i.exec(html)?.[1] ?? null;

  const regexInput = /<input\b[^>]*>/gi;
  let input: RegExpExecArray | null;
  while ((input = regexInput.exec(html)) !== null) {
    const etiqueta = input[0];
    const nombre = /\bname="([^"]+)"/i.exec(etiqueta)?.[1];
    const valor = /\bvalue="([^"]*)"/i.exec(etiqueta)?.[1] ?? "";
    if (nombre) campos.set(nombre, valor);
  }
  return { accion, campos };
}

function urlConfirmada(
  base: string,
  accion: string | null,
  campos: Map<string, string>,
): string {
  const destino = new URL(accion ?? base, base);
  for (const [clave, valor] of campos) {
    destino.searchParams.set(clave, valor);
  }
  if (!destino.searchParams.has("confirm")) {
    destino.searchParams.set("confirm", "t");
  }
  return destino.toString();
}

async function pedir(url: string, signal: AbortSignal): Promise<Response> {
  const respuesta = await fetch(url, {
    redirect: "follow",
    signal,
    headers: {
      "User-Agent": "AVISA-pesca-mayorista/1.0",
      Accept: "*/*",
    },
  });
  if (!respuesta.ok) {
    throw new Error(
      `Google Drive respondió ${respuesta.status} ${respuesta.statusText} al descargar el reporte.`,
    );
  }
  return respuesta;
}

export async function descargarPescaMayorista(
  destino: string,
  opciones: OpcionesDescarga = {},
): Promise<ResultadoDescarga> {
  const url = opciones.url ?? URL_PESCA_MAYORISTA;
  const signal = AbortSignal.timeout(opciones.timeoutMs ?? 240_000);

  let respuesta = await pedir(url, signal);
  let contentType = respuesta.headers.get("content-type") ?? "";

  if (contentType.toLowerCase().includes("text/html")) {
    const html = await respuesta.text();
    const { accion, campos } = camposOcultos(html);
    if (!campos.has("confirm") && campos.size === 0) {
      throw new Error(
        "Google Drive devolvió una página HTML sin formulario de confirmación; el enlace puede haber cambiado o requerir sesión.",
      );
    }
    const confirmada = urlConfirmada(url, accion, campos);
    respuesta = await pedir(confirmada, signal);
    contentType = respuesta.headers.get("content-type") ?? "";
    if (contentType.toLowerCase().includes("text/html")) {
      throw new Error(
        "Google Drive siguió devolviendo HTML después de confirmar la descarga; no se guardó el archivo.",
      );
    }
  }

  if (!respuesta.body) {
    throw new Error("La respuesta de Google Drive no trae cuerpo para descargar.");
  }

  await pipeline(
    Readable.fromWeb(
      respuesta.body as unknown as Parameters<typeof Readable.fromWeb>[0],
    ),
    createWriteStream(destino),
  );

  const { size } = await stat(destino);
  if (size === 0) {
    throw new Error("La descarga terminó vacía (0 bytes).");
  }

  return { bytes: size, urlFinal: respuesta.url, contentType };
}
