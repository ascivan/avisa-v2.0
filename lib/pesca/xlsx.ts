import { open, type FileHandle } from "node:fs/promises";
import { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { createInflateRaw } from "node:zlib";

/**
 * Lector mínimo de `.xlsx` para el reporte de pesca mayorista.
 *
 * El archivo pesa ~70 MB comprimido y la hoja `Mayoristas` descomprime a
 * ~580 MB con ~800 000 filas. Cargarlo entero con una librería de hojas de
 * cálculo agotaría la memoria de una función serverless, así que aquí se lee
 * el ZIP por su directorio central y se descomprime la hoja en streaming con
 * `zlib.createInflateRaw`. No se añade ninguna dependencia: el contenedor ZIP
 * y el OOXML se interpretan con lo justo que usa este libro.
 *
 * Sólo se leen las columnas que necesita el agregado (B, C, E, F, G, H, K, L,
 * M, N, O, P, Q, R). Las celdas se extraen con expresiones regulares porque el
 * XML que genera Excel es regular; no se pretende ser un parser XML genérico.
 *
 * `F` (Mercado) y `R` (Lugar_procedencia) alimentan el agregado por mercado
 * (`pesca.mayorista_mercado_mensual`); el agregado por departamento los ignora.
 */

export type FilaMayorista = {
  anio: number;
  mes: number;
  dia: number;
  departamento: string;
  codigoDepartamento: string | null;
  mercado: string | null;
  lugarProcedencia: string | null;
  especie: string;
  clasificacion: string | null;
  ambito: string | null;
  volumenKg: number | null;
  precioMin: number | null;
  precioMax: number | null;
  precioProm: number | null;
};

export type OpcionesLectura = {
  onFila: (fila: FilaMayorista) => void;
  onDescartada?: (motivo: string) => void;
};

export type ResultadoLectura = {
  filas: number;
  descartadas: number;
};

type EntradaZip = {
  metodo: number;
  comprimido: number;
  sinComprimir: number;
  offsetLocal: number;
};

type ZipAbierto = {
  manejador: FileHandle;
  entradas: Map<string, EntradaZip>;
};

const FIRMA_EOCD = 0x06054b50;
const FIRMA_DIRECTORIO = 0x02014b50;
const FIRMA_LOCAL = 0x04034b50;

/** Columnas que consume el agregado, por letra de Excel. */
const COLUMNAS: Record<string, number> = {
  B: 0, // Año
  C: 1, // Mes
  E: 2, // Día
  G: 3, // Departamento
  H: 4, // Código departamento
  K: 5, // Especie
  L: 6, // Clasificación
  M: 7, // Ámbito
  N: 8, // Volumen_kg
  O: 9, // Precio_min
  P: 10, // Precio_max
  Q: 11, // Precio_prom
  F: 12, // Mercado
  R: 13, // Lugar_procedencia
};

const TOTAL_COLUMNAS = 14;

const TAMANO_BLOQUE = 256 * 1024;

function decodificarEntidades(texto: string): string {
  if (!texto.includes("&")) return texto;
  return texto
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function textoLimpio(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.replace(/\s+/g, " ").trim();
  return limpio === "" ? null : limpio;
}

function aNumero(valor: string | null | undefined): number | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  if (limpio === "") return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

function aEntero(valor: string | null | undefined): number | null {
  const numero = aNumero(valor);
  if (numero === null) return null;
  return Number.isInteger(numero) ? numero : Math.trunc(numero);
}

async function abrirZip(ruta: string): Promise<ZipAbierto> {
  const manejador = await open(ruta, "r");
  try {
    const { size } = await manejador.stat();
    const cola = Math.min(size, 65_557);
    const bufferCola = Buffer.allocUnsafe(cola);
    await manejador.read(bufferCola, 0, cola, size - cola);

    let posicionEocd = -1;
    for (let i = bufferCola.length - 22; i >= 0; i -= 1) {
      if (bufferCola.readUInt32LE(i) === FIRMA_EOCD) {
        posicionEocd = i;
        break;
      }
    }
    if (posicionEocd < 0) {
      throw new Error("El archivo no es un ZIP válido: falta el directorio central.");
    }

    const totalEntradas = bufferCola.readUInt16LE(posicionEocd + 10);
    const tamanoDirectorio = bufferCola.readUInt32LE(posicionEocd + 12);
    const offsetDirectorio = bufferCola.readUInt32LE(posicionEocd + 16);

    if (totalEntradas === 0xffff || offsetDirectorio === 0xffffffff) {
      throw new Error("ZIP64 no soportado por el lector de pesca mayorista.");
    }

    const directorio = Buffer.allocUnsafe(tamanoDirectorio);
    await manejador.read(directorio, 0, tamanoDirectorio, offsetDirectorio);

    const entradas = new Map<string, EntradaZip>();
    let cursor = 0;
    while (cursor + 46 <= directorio.length) {
      if (directorio.readUInt32LE(cursor) !== FIRMA_DIRECTORIO) break;
      const metodo = directorio.readUInt16LE(cursor + 10);
      const comprimido = directorio.readUInt32LE(cursor + 20);
      const sinComprimir = directorio.readUInt32LE(cursor + 24);
      const largoNombre = directorio.readUInt16LE(cursor + 28);
      const largoExtra = directorio.readUInt16LE(cursor + 30);
      const largoComentario = directorio.readUInt16LE(cursor + 32);
      const offsetLocal = directorio.readUInt32LE(cursor + 42);
      const nombre = directorio.toString(
        "utf8",
        cursor + 46,
        cursor + 46 + largoNombre,
      );
      entradas.set(nombre, { metodo, comprimido, sinComprimir, offsetLocal });
      cursor += 46 + largoNombre + largoExtra + largoComentario;
    }

    return { manejador, entradas };
  } catch (error) {
    await manejador.close();
    throw error;
  }
}

async function* leerRango(
  manejador: FileHandle,
  inicio: number,
  longitud: number,
): AsyncGenerator<Buffer> {
  let offset = inicio;
  let restante = longitud;
  while (restante > 0) {
    const tamano = Math.min(TAMANO_BLOQUE, restante);
    const bloque = Buffer.allocUnsafe(tamano);
    const { bytesRead } = await manejador.read(bloque, 0, tamano, offset);
    if (bytesRead <= 0) break;
    yield bloque.subarray(0, bytesRead);
    offset += bytesRead;
    restante -= bytesRead;
  }
}

async function abrirEntrada(
  zip: ZipAbierto,
  nombre: string,
): Promise<Readable> {
  const entrada = zip.entradas.get(nombre);
  if (!entrada) {
    throw new Error(`El archivo no contiene la parte «${nombre}».`);
  }

  const cabecera = Buffer.allocUnsafe(30);
  await zip.manejador.read(cabecera, 0, 30, entrada.offsetLocal);
  if (cabecera.readUInt32LE(0) !== FIRMA_LOCAL) {
    throw new Error(`Cabecera local inválida para «${nombre}».`);
  }
  const largoNombre = cabecera.readUInt16LE(26);
  const largoExtra = cabecera.readUInt16LE(28);
  const inicioDatos = entrada.offsetLocal + 30 + largoNombre + largoExtra;

  const crudo = Readable.from(
    leerRango(zip.manejador, inicioDatos, entrada.comprimido),
  );

  if (entrada.metodo === 0) return crudo;
  if (entrada.metodo === 8) {
    const descompresor = createInflateRaw();
    crudo.on("error", (error) => descompresor.destroy(error));
    return crudo.pipe(descompresor);
  }
  throw new Error(
    `Método de compresión ZIP no soportado (${entrada.metodo}) en «${nombre}».`,
  );
}

async function leerTexto(zip: ZipAbierto, nombre: string): Promise<string> {
  const flujo = await abrirEntrada(zip, nombre);
  const partes: Buffer[] = [];
  for await (const bloque of flujo) {
    partes.push(Buffer.isBuffer(bloque) ? bloque : Buffer.from(bloque));
  }
  return Buffer.concat(partes).toString("utf8");
}

async function leerSharedStrings(zip: ZipAbierto): Promise<string[]> {
  if (!zip.entradas.has("xl/sharedStrings.xml")) return [];
  const xml = await leerTexto(zip, "xl/sharedStrings.xml");
  const cadenas: string[] = [];
  const regexSi = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let coincidencia: RegExpExecArray | null;
  while ((coincidencia = regexSi.exec(xml)) !== null) {
    const contenido = coincidencia[1] ?? "";
    const regexT = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g;
    let texto = "";
    let parte: RegExpExecArray | null;
    while ((parte = regexT.exec(contenido)) !== null) {
      texto += decodificarEntidades(parte[1] ?? "");
    }
    cadenas.push(texto);
  }
  return cadenas;
}

/**
 * Localiza la primera hoja del libro. Si no se puede leer el índice, cae a
 * `xl/worksheets/sheet1.xml`, que es la hoja de este reporte.
 */
async function rutaPrimeraHoja(zip: ZipAbierto): Promise<string> {
  try {
    const libro = await leerTexto(zip, "xl/workbook.xml");
    const relaciones = await leerTexto(zip, "xl/_rels/workbook.xml.rels");
    const hoja = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(libro);
    if (!hoja) return "xl/worksheets/sheet1.xml";
    const id = hoja[1];
    const relacion = new RegExp(
      `<Relationship\\b[^>]*\\bId="${id}"[^>]*\\bTarget="([^"]+)"`,
    ).exec(relaciones);
    if (!relacion) return "xl/worksheets/sheet1.xml";
    const destino = relacion[1].replace(/^\/+/, "");
    return destino.startsWith("xl/") ? destino : `xl/${destino}`;
  } catch {
    return "xl/worksheets/sheet1.xml";
  }
}

function valorDeCelda(
  atributos: string,
  interior: string,
  sharedStrings: readonly string[],
): string | null {
  const tipo = /\bt="([^"]+)"/.exec(atributos)?.[1] ?? "n";

  if (tipo === "inlineStr") {
    const t = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/.exec(interior);
    return t ? decodificarEntidades(t[1] ?? "") : null;
  }

  const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(interior);
  if (!v) return null;
  const crudo = v[1] ?? "";

  if (tipo === "s") {
    const indice = Number.parseInt(crudo, 10);
    return Number.isFinite(indice) ? (sharedStrings[indice] ?? null) : null;
  }
  if (tipo === "str") return decodificarEntidades(crudo);
  if (tipo === "b") return crudo === "1" ? "true" : "false";
  return crudo;
}

function procesarFila(
  filaXml: string,
  sharedStrings: readonly string[],
  opciones: OpcionesLectura,
): void {
  const numeroFila = /\br="(\d+)"/.exec(filaXml)?.[1];
  if (numeroFila === "1") return;

  const valores: (string | null)[] = new Array(TOTAL_COLUMNAS).fill(null);
  const regexCelda = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let celda: RegExpExecArray | null;
  while ((celda = regexCelda.exec(filaXml)) !== null) {
    const atributos = celda[1] ?? "";
    const columna = /\br="([A-Z]+)\d+"/.exec(atributos)?.[1];
    if (!columna) continue;
    const indice = COLUMNAS[columna];
    if (indice === undefined) continue;
    valores[indice] = valorDeCelda(atributos, celda[2] ?? "", sharedStrings);
  }

  const anio = aEntero(valores[0]);
  const mes = aEntero(valores[1]);
  const dia = aEntero(valores[2]);
  const departamento = textoLimpio(valores[3]);
  const especie = textoLimpio(valores[5]);

  if (
    anio === null ||
    mes === null ||
    dia === null ||
    anio < 2000 ||
    anio > 2100 ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31 ||
    !departamento ||
    !especie
  ) {
    opciones.onDescartada?.("fila sin año, mes, día, departamento o especie");
    return;
  }

  opciones.onFila({
    anio,
    mes,
    dia,
    departamento,
    codigoDepartamento: textoLimpio(valores[4]),
    mercado: textoLimpio(valores[12]),
    lugarProcedencia: textoLimpio(valores[13]),
    especie,
    clasificacion: textoLimpio(valores[6]),
    ambito: textoLimpio(valores[7]),
    volumenKg: aNumero(valores[8]),
    precioMin: aNumero(valores[9]),
    precioMax: aNumero(valores[10]),
    precioProm: aNumero(valores[11]),
  });
}

/**
 * Recorre la hoja de mayoristas en streaming y entrega cada fila válida.
 * La fila 1 (encabezados) se omite. Las filas vacías no llegan a `onFila`.
 */
export async function leerPescaMayoristaXlsx(
  ruta: string,
  opciones: OpcionesLectura,
): Promise<ResultadoLectura> {
  const zip = await abrirZip(ruta);
  try {
    const sharedStrings = await leerSharedStrings(zip);
    const rutaHoja = await rutaPrimeraHoja(zip);
    const flujo = await abrirEntrada(zip, rutaHoja);
    const decodificador = new StringDecoder("utf8");

    let buffer = "";
    let filas = 0;
    let descartadas = 0;

    const consumir = (bloque: string): void => {
      buffer += bloque;
      let fin = buffer.indexOf("</row>");
      while (fin >= 0) {
        const segmento = buffer.slice(0, fin);
        const inicio = segmento.lastIndexOf("<row");
        if (inicio >= 0) {
          const filaXml = segmento.slice(inicio);
          if (filaXml.includes("<c")) {
            procesarFila(filaXml, sharedStrings, {
              onFila: (fila) => {
                filas += 1;
                opciones.onFila(fila);
              },
              onDescartada: (motivo) => {
                descartadas += 1;
                opciones.onDescartada?.(motivo);
              },
            });
          }
        }
        buffer = buffer.slice(fin + 6);
        fin = buffer.indexOf("</row>");
      }
    };

    for await (const bloque of flujo) {
      consumir(decodificador.write(bloque as Buffer));
    }
    consumir(decodificador.end());

    return { filas, descartadas };
  } finally {
    await zip.manejador.close();
  }
}
