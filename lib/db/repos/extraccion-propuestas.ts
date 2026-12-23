import { createHash } from "node:crypto";
import { inflateRawSync, inflateSync } from "node:zlib";
import type { PoolClient } from "pg";

import { ApiError } from "../errors";

/**
 * Motor determinista de propuestas de extracción documental.
 *
 * No hay LLM configurado en este despliegue. Este módulo lee el texto
 * disponible del documento (`resumen_ejecutivo`, `texto_ocr` si la columna
 * existe, la última extracción OCR de `core.documento_extraccion`,
 * `contenido_json` y el binario `contenido` cuando es texto/PDF/Office) y
 * aplica reglas y heurísticas locales para proponer actores, organizaciones,
 * compromisos, hitos y hechos.
 *
 * Cada propuesta conserva su confianza (`alto`/`medio`/`bajo`), el fragmento
 * exacto que la originó, la fuente textual y el documento. Nada se escribe en
 * la base: la revisión y el alta ocurren en la SPA con los endpoints
 * existentes.
 */

export const TIPOS_PROPUESTA = [
  "actores",
  "organizaciones",
  "compromisos",
  "hitos",
  "hechos",
] as const;

export type TipoPropuesta = (typeof TIPOS_PROPUESTA)[number];
export type ConfianzaPropuesta = "alto" | "medio" | "bajo";

export type PropuestaExtraccion = {
  id: string;
  tipo: TipoPropuesta;
  titulo: string;
  confianza: ConfianzaPropuesta;
  fragmento: string;
  documentoId: string;
  documentoCodigo: string;
  documentoEnlace: string;
  fuente: string;
  datos: Record<string, unknown>;
};

export type ExtraccionPropuestasResult = {
  documento: {
    id: string;
    codigo: string | null;
    titulo: string;
    casoId: string | null;
    casoCodigo: string | null;
  };
  fuentes: string[];
  items: PropuestaExtraccion[];
  total: number;
  generadoEn: string;
  nota: string | null;
};

const TIPOS_SET = new Set<string>(TIPOS_PROPUESTA);
const MAX_TEXTO = 200_000;
const MAX_PROPUESTAS_POR_TIPO = 25;

const ORDEN_TIPO: Record<TipoPropuesta, number> = {
  actores: 0,
  organizaciones: 1,
  compromisos: 2,
  hitos: 3,
  hechos: 4,
};

const RANGO_CONFIANZA: Record<ConfianzaPropuesta, number> = {
  bajo: 0,
  medio: 1,
  alto: 2,
};

/**
 * Normaliza la lista de tipos recibida por la ruta (`POST { tipos }` o
 * `GET ?tipos=a,b`). Sin valor se devuelven todos los tipos.
 */
export function parsearTipos(valor: unknown): TipoPropuesta[] {
  if (valor === undefined || valor === null) return [...TIPOS_PROPUESTA];

  let crudos: unknown[];
  if (typeof valor === "string") {
    crudos = valor
      .split(",")
      .map((parte) => parte.trim())
      .filter(Boolean);
  } else if (Array.isArray(valor)) {
    crudos = valor;
  } else {
    throw new ApiError(
      422,
      "El campo «tipos» debe ser una lista de tipos de propuesta.",
      "TIPOS_INVALIDOS",
    );
  }

  if (crudos.length === 0) return [...TIPOS_PROPUESTA];

  const resultado: TipoPropuesta[] = [];
  for (const crudo of crudos) {
    if (typeof crudo !== "string") {
      throw new ApiError(
        422,
        "Cada tipo de propuesta debe ser texto.",
        "TIPOS_INVALIDOS",
      );
    }
    const tipo = crudo.trim().toLowerCase();
    if (!TIPOS_SET.has(tipo)) {
      throw new ApiError(
        422,
        `Tipo de propuesta no válido: «${crudo}». Use actores, organizaciones, compromisos, hitos o hechos.`,
        "TIPO_INVALIDO",
      );
    }
    if (!resultado.includes(tipo as TipoPropuesta)) {
      resultado.push(tipo as TipoPropuesta);
    }
  }
  return resultado;
}

type DocumentoExtraido = {
  id: string;
  codigo: string | null;
  titulo: string;
  fecha: string | null;
  casoId: string | null;
  casoCodigo: string | null;
  resumen: string | null;
  contenido: Buffer | null;
  mime: string | null;
  contenidoJson: unknown;
};

type FuenteTexto = { nombre: string; texto: string };

type Unidad = {
  texto: string;
  fuente: string;
  indice: number;
};

type ContextoExtraccion = {
  catalogoHechos: Map<string, string>;
  compromisoCodigo: string | null;
};

/**
 * Punto de entrada del repositorio. Se ejecuta dentro de `withSession`, así
 * que la RLS de `core.documentos` y `core.compromisos` se aplica igual que en
 * el resto de la API.
 */
export async function extraerPropuestas(
  client: PoolClient,
  ref: string,
  tipos: readonly TipoPropuesta[] = TIPOS_PROPUESTA,
): Promise<ExtraccionPropuestasResult> {
  const doc = await leerDocumento(client, ref);
  if (!doc) {
    throw new ApiError(404, "El documento no existe.", "NOT_FOUND");
  }

  const fuentes = await reunirFuentes(client, doc);
  const unidades = construirUnidades(fuentes);
  const contexto = await cargarContexto(client, doc);

  const activos = new Set(tipos);
  const items: PropuestaExtraccion[] = [];

  if (activos.has("organizaciones")) {
    items.push(...extraerOrganizaciones(unidades, doc));
  }
  if (activos.has("actores")) {
    items.push(...extraerActores(unidades, doc));
  }
  if (activos.has("compromisos")) {
    items.push(...extraerCompromisos(unidades, doc));
  }
  if (activos.has("hitos")) {
    items.push(...extraerHitos(unidades, doc, contexto));
  }
  if (activos.has("hechos")) {
    items.push(...extraerHechos(unidades, doc, contexto));
  }

  items.sort(
    (a, b) =>
      ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] ||
      RANGO_CONFIANZA[b.confianza] - RANGO_CONFIANZA[a.confianza],
  );

  const nota =
    fuentes.length === 0
      ? "El documento no tiene texto legible (resumen ejecutivo, OCR, contenido_json ni contenido). No se generaron propuestas."
      : items.length === 0
        ? "No se encontraron coincidencias con las reglas de extracción para los tipos seleccionados."
        : null;

  return {
    documento: {
      id: doc.id,
      codigo: doc.codigo,
      titulo: doc.titulo,
      casoId: doc.casoId,
      casoCodigo: doc.casoCodigo,
    },
    fuentes: fuentes.map((fuente) => fuente.nombre),
    items,
    total: items.length,
    generadoEn: new Date().toISOString(),
    nota,
  };
}

/* ------------------------------------------------------------------ */
/* Lectura del documento y sus fuentes de texto                       */
/* ------------------------------------------------------------------ */

async function leerDocumento(
  client: PoolClient,
  ref: string,
): Promise<DocumentoExtraido | null> {
  const result = await client.query<{
    id: string;
    codigo: string | null;
    titulo: string;
    fecha: string | null;
    caso_id: string | null;
    caso_codigo: string | null;
    resumen: string | null;
    contenido: Buffer | null;
    mime: string | null;
    contenido_json: unknown;
  }>(
    `select d.id::text as id,
            d.codigo,
            d.titulo,
            to_char(d.fecha, 'YYYY-MM-DD') as fecha,
            d.caso_id::text as caso_id,
            c.codigo_caso as caso_codigo,
            d.resumen_ejecutivo as resumen,
            d.contenido,
            d.mime,
            d.contenido_json
       from core.documentos d
       left join core.casos c on c.id = d.caso_id
      where (d.id::text = $1 or d.codigo = $1)
        and d.anulado_en is null
      limit 1`,
    [ref],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    codigo: row.codigo,
    titulo: row.titulo,
    fecha: row.fecha,
    casoId: row.caso_id,
    casoCodigo: row.caso_codigo,
    resumen: row.resumen,
    contenido: row.contenido,
    mime: row.mime,
    contenidoJson: row.contenido_json,
  };
}

async function leerTextoOcrColumna(
  client: PoolClient,
  documentoId: string,
): Promise<string | null> {
  const existe = await client.query(
    `select 1
       from information_schema.columns
      where table_schema = 'core'
        and table_name = 'documentos'
        and column_name = 'texto_ocr'
      limit 1`,
  );
  if ((existe.rowCount ?? 0) === 0) return null;

  const result = await client.query<{ texto_ocr: unknown }>(
    `select texto_ocr from core.documentos where id = $1::uuid`,
    [documentoId],
  );
  const valor = result.rows[0]?.texto_ocr;
  return typeof valor === "string" ? valor : null;
}

async function leerOcrExtraccion(
  client: PoolClient,
  documentoId: string,
): Promise<string | null> {
  const result = await client.query<{ texto: string | null }>(
    `select texto
       from core.documento_extraccion
      where documento_id = $1::uuid
        and tipo = 'ocr'
        and estado = 'listo'
        and texto is not null
        and btrim(texto) <> ''
      order by created_at desc
      limit 1`,
    [documentoId],
  );
  return result.rows[0]?.texto ?? null;
}

async function reunirFuentes(
  client: PoolClient,
  doc: DocumentoExtraido,
): Promise<FuenteTexto[]> {
  const fuentes: FuenteTexto[] = [];
  const vistas = new Set<string>();

  const agregar = (nombre: string, texto: string | null | undefined): void => {
    const limpio = limpiarTexto((texto ?? "").slice(0, MAX_TEXTO));
    if (!limpio) return;
    const clave = normalizar(limpio);
    if (vistas.has(clave)) return;
    vistas.add(clave);
    fuentes.push({ nombre, texto: limpio });
  };

  agregar("resumen_ejecutivo", doc.resumen);
  agregar("texto_ocr", await leerTextoOcrColumna(client, doc.id));
  agregar("documento_extraccion.ocr", await leerOcrExtraccion(client, doc.id));

  for (const bloque of bloquesDeContenido(doc.contenidoJson)) {
    agregar(`contenido_json.${bloque.clave}`, bloque.texto);
  }

  agregar(
    `contenido${doc.mime ? ` (${doc.mime})` : ""}`,
    extraerTextoDeContenido(doc.contenido, doc.mime),
  );

  return fuentes;
}

async function cargarContexto(
  client: PoolClient,
  doc: DocumentoExtraido,
): Promise<ContextoExtraccion> {
  const [hechos, compromisos] = await Promise.all([
    client.query<{ nombre: string }>(
      `select nombre from core.cat_tipos_hecho order by id`,
    ),
    client.query<{ codigo: string }>(
      `select codigo_compromiso as codigo
         from core.compromisos
        where documento_origen_id = $1::uuid
          and anulado_en is null
        order by created_at desc
        limit 2`,
      [doc.id],
    ),
  ]);

  const catalogoHechos = new Map<string, string>();
  for (const row of hechos.rows) {
    catalogoHechos.set(normalizar(row.nombre), row.nombre);
  }

  // Sólo se usa como vínculo automático cuando el documento originó un único
  // compromiso; con varios no se adivina a cuál pertenecen los hitos.
  const compromisoCodigo =
    compromisos.rows.length === 1 ? compromisos.rows[0].codigo : null;

  return { catalogoHechos, compromisoCodigo };
}

function bloquesDeContenido(
  valor: unknown,
): { clave: string; texto: string }[] {
  if (!valor || typeof valor !== "object") return [];
  if (Array.isArray(valor)) {
    return valor
      .map((item, indice) =>
        typeof item === "string" && item.trim()
          ? { clave: String(indice + 1), texto: item.trim() }
          : null,
      )
      .filter((item): item is { clave: string; texto: string } => item !== null);
  }

  return Object.entries(valor as Record<string, unknown>)
    .filter(
      ([, contenido]) =>
        typeof contenido === "string" && contenido.trim() !== "",
    )
    .sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true }))
    .map(([clave, contenido]) => ({
      clave,
      texto: String(contenido).trim(),
    }));
}

function limpiarTexto(texto: string): string {
  return texto
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .split("\n")
    .map((linea) => linea.replace(/[ \t]+/g, " ").trim())
    .filter((linea) => linea.length > 0)
    .join("\n")
    .trim();
}

function construirUnidades(fuentes: readonly FuenteTexto[]): Unidad[] {
  const unidades: Unidad[] = [];
  let indice = 0;

  for (const fuente of fuentes) {
    for (const linea of fuente.texto.split("\n")) {
      const limpia = linea
        .replace(/^\s*(?:[-•·*–—]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/, "")
        .trim();
      if (!limpia) continue;

      for (const parte of dividirOraciones(limpia)) {
        const texto = parte.replace(/\s+/g, " ").trim();
        if (texto.length < 12) continue;
        unidades.push({
          texto: texto.slice(0, 600),
          fuente: fuente.nombre,
          indice: indice++,
        });
      }
    }
  }

  return unidades;
}

function dividirOraciones(texto: string): string[] {
  const resultado: string[] = [];
  let inicio = 0;
  const re = /[.!?;]+(?:\s+|$)/g;
  let match: RegExpExecArray | null;

  while ((match = re.exec(texto))) {
    const fin = match.index + match[0].length;
    const antes = texto.slice(0, match.index);
    if (
      match[0].startsWith(".") &&
      /(?:^|\s)(?:sr|sra|srta|dr|dra|ing|lic|abog|av|art|inc|nro|n°|etc)\.$/i.test(
        antes,
      )
    ) {
      continue;
    }
    const candidato = texto.slice(inicio, fin).trim();
    if (candidato) resultado.push(candidato);
    inicio = fin;
  }

  const resto = texto.slice(inicio).trim();
  if (resto) resultado.push(resto);
  return resultado.length > 0 ? resultado : [texto];
}

/* ------------------------------------------------------------------ */
/* Extracción de texto desde `contenido` (texto, PDF y Office)        */
/* ------------------------------------------------------------------ */

function extraerTextoDeContenido(
  contenido: Buffer | null,
  mime: string | null,
): string | null {
  if (!contenido || contenido.length === 0) return null;

  const tipo = (mime ?? "").toLowerCase();
  if (
    tipo === "application/pdf" ||
    contenido.subarray(0, 5).toString("latin1") === "%PDF-"
  ) {
    return extraerTextoPdf(contenido);
  }

  if (
    tipo.includes("wordprocessingml") ||
    tipo.includes("spreadsheetml") ||
    tipo.includes("presentationml") ||
    (contenido.length > 4 &&
      contenido[0] === 0x50 &&
      contenido[1] === 0x4b)
  ) {
    const zip = extraerTextoZip(contenido);
    if (zip) return zip;
  }

  if (
    tipo.startsWith("text/") ||
    tipo.includes("json") ||
    tipo.includes("xml") ||
    tipo.includes("csv")
  ) {
    return textoPlano(contenido.toString("utf8"));
  }

  const muestra = contenido.subarray(0, Math.min(contenido.length, 4096));
  let imprimibles = 0;
  for (const byte of muestra) {
    if (
      byte === 9 ||
      byte === 10 ||
      byte === 13 ||
      (byte >= 32 && byte < 127) ||
      byte >= 160
    ) {
      imprimibles += 1;
    }
  }
  if (muestra.length > 0 && imprimibles / muestra.length > 0.85) {
    return textoPlano(contenido.toString("utf8"));
  }

  return null;
}

function textoPlano(texto: string): string | null {
  const limpio = texto
    .slice(0, MAX_TEXTO)
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return limpio.length >= 10 ? limpio : null;
}

function extraerTextoPdf(buffer: Buffer): string | null {
  const raw = buffer.toString("latin1");
  const partes: string[] = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRe.exec(raw))) {
    const inicio = match.index;
    const dict = raw.slice(Math.max(0, inicio - 600), inicio);
    const bytes = Buffer.from(match[1], "latin1");
    let contenido: Buffer | null = null;

    if (/\/FlateDecode/.test(dict)) {
      try {
        contenido = inflateSync(bytes, { maxOutputLength: MAX_TEXTO * 4 });
      } catch {
        contenido = null;
      }
    } else if (!/\/Filter/.test(dict)) {
      contenido = bytes;
    }

    if (!contenido) continue;
    const texto = extraerTextoDeStreamPdf(contenido.toString("latin1"));
    if (texto) partes.push(texto);
  }

  if (partes.length === 0) {
    const texto = extraerTextoDeStreamPdf(raw);
    if (texto) partes.push(texto);
  }

  return textoPlano(partes.join("\n"));
}

function extraerTextoDeStreamPdf(stream: string): string | null {
  const partes: string[] = [];
  const bloqueRe = /BT([\s\S]*?)ET/g;
  let bloque: RegExpExecArray | null;

  while ((bloque = bloqueRe.exec(stream))) {
    const contenido = bloque[1];
    const tokenRe =
      /\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|\[(?:[^\[\]]|\[[^\]]*\])*\]\s*TJ|<[0-9A-Fa-f\s]+>\s*Tj/g;
    let token: RegExpExecArray | null;
    while ((token = tokenRe.exec(contenido))) {
      const texto = decodificarTokenPdf(token[0]);
      if (texto) partes.push(texto);
    }
  }

  if (partes.length === 0) {
    const tokenRe =
      /\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|\[(?:[^\[\]]|\[[^\]]*\])*\]\s*TJ/g;
    let token: RegExpExecArray | null;
    while ((token = tokenRe.exec(stream))) {
      const texto = decodificarTokenPdf(token[0]);
      if (texto) partes.push(texto);
    }
  }

  const unido = partes.join(" ").replace(/\s+/g, " ").trim();
  return unido.length >= 2 ? unido : null;
}

function decodificarTokenPdf(token: string): string {
  if (token.startsWith("[")) {
    const cadenas: string[] = [];
    const re = /\((?:\\.|[^\\()])*\)/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(token))) {
      cadenas.push(
        decodificarCadenaPdf(match[0].slice(1, -1)),
      );
    }
    return cadenas.join("");
  }

  if (token.startsWith("<")) {
    const hex = token.slice(1, token.indexOf(">"));
    return decodificarHexPdf(hex);
  }

  const inicio = token.indexOf("(");
  const fin = token.lastIndexOf(")");
  if (inicio < 0 || fin <= inicio) return "";
  return decodificarCadenaPdf(token.slice(inicio + 1, fin));
}

function decodificarCadenaPdf(cadena: string): string {
  let salida = "";
  for (let i = 0; i < cadena.length; i += 1) {
    const ch = cadena[i];
    if (ch !== "\\") {
      salida += ch;
      continue;
    }
    i += 1;
    const esc = cadena[i];
    if (esc === undefined) break;
    if (esc === "n") salida += "\n";
    else if (esc === "r") salida += "\r";
    else if (esc === "t") salida += "\t";
    else if (esc === "b") salida += "\b";
    else if (esc === "f") salida += "\f";
    else if (esc === "(" || esc === ")" || esc === "\\") salida += esc;
    else if (esc >= "0" && esc <= "7") {
      let octal = esc;
      for (
        let j = 0;
        j < 2 &&
        i + 1 < cadena.length &&
        cadena[i + 1] >= "0" &&
        cadena[i + 1] <= "7";
        j += 1
      ) {
        i += 1;
        octal += cadena[i];
      }
      salida += String.fromCharCode(parseInt(octal, 8));
    } else if (esc === "\n") {
      // continuación de línea
    } else {
      salida += esc;
    }
  }
  return salida;
}

function decodificarHexPdf(hex: string): string {
  const limpio = hex.replace(/\s+/g, "");
  if (limpio.length % 2 !== 0) return "";
  const bytes = Buffer.from(limpio, "hex");
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let salida = "";
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      salida += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return salida;
  }
  return bytes.toString("latin1");
}

function extraerTextoZip(buffer: Buffer): string | null {
  try {
    const eocd = buscarEocd(buffer);
    if (eocd === null) return null;

    const total = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    const partes: string[] = [];

    for (let i = 0; i < total && offset + 46 <= buffer.length; i += 1) {
      if (buffer.readUInt32LE(offset) !== 0x02014b50) break;

      const metodo = buffer.readUInt16LE(offset + 10);
      const comprimido = buffer.readUInt32LE(offset + 20);
      const nombreLen = buffer.readUInt16LE(offset + 28);
      const extraLen = buffer.readUInt16LE(offset + 30);
      const comentarioLen = buffer.readUInt16LE(offset + 32);
      const localOffset = buffer.readUInt32LE(offset + 42);
      const nombre = buffer
        .subarray(offset + 46, offset + 46 + nombreLen)
        .toString("utf8");
      offset += 46 + nombreLen + extraLen + comentarioLen;

      if (!esXmlDeTextoOffice(nombre)) continue;
      if (localOffset + 30 > buffer.length) continue;
      if (buffer.readUInt32LE(localOffset) !== 0x04034b50) continue;

      const localNombreLen = buffer.readUInt16LE(localOffset + 26);
      const localExtraLen = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNombreLen + localExtraLen;
      const dataEnd = dataStart + comprimido;
      if (dataEnd > buffer.length) continue;

      const datos = buffer.subarray(dataStart, dataEnd);
      let xml: Buffer | null = null;
      if (metodo === 0) {
        xml = datos;
      } else if (metodo === 8) {
        try {
          xml = inflateRawSync(datos, { maxOutputLength: MAX_TEXTO * 4 });
        } catch {
          xml = null;
        }
      }
      if (!xml) continue;

      const texto = extraerTextoXml(xml.toString("utf8"));
      if (texto) partes.push(texto);
    }

    return textoPlano(partes.join("\n"));
  } catch {
    return null;
  }
}

function buscarEocd(buffer: Buffer): number | null {
  const min = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= min; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) return i;
  }
  return null;
}

function esXmlDeTextoOffice(nombre: string): boolean {
  return (
    nombre === "word/document.xml" ||
    nombre === "xl/sharedStrings.xml" ||
    /^xl\/worksheets\/sheet\d+\.xml$/.test(nombre) ||
    /^ppt\/slides\/slide\d+\.xml$/.test(nombre)
  );
}

function extraerTextoXml(xml: string): string | null {
  const texto = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/a:p>/g, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) =>
      String.fromCharCode(parseInt(n, 16)),
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return texto.length >= 2 ? texto : null;
}

/* ------------------------------------------------------------------ */
/* Normalización y utilidades de texto                                */
/* ------------------------------------------------------------------ */

const MAPA_ACENTOS: Record<string, string> = {
  á: "a",
  à: "a",
  ä: "a",
  â: "a",
  é: "e",
  è: "e",
  ë: "e",
  ê: "e",
  í: "i",
  ì: "i",
  ï: "i",
  î: "i",
  ó: "o",
  ò: "o",
  ö: "o",
  ô: "o",
  ú: "u",
  ù: "u",
  ü: "u",
  û: "u",
  ñ: "n",
};

/**
 * Minúsculas sin acentos conservando la longitud del texto original. Así los
 * índices de una coincidencia sobre el texto normalizado sirven para recortar
 * el fragmento original sin perder tildes ni mayúsculas.
 */
function normalizar(texto: string): string {
  let salida = "";
  for (let i = 0; i < texto.length; i += 1) {
    const minuscula = texto[i].toLowerCase();
    salida += MAPA_ACENTOS[minuscula] ?? minuscula;
  }
  return salida;
}

function recortar(texto: string, max: number): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= max) return limpio;
  return `${limpio.slice(0, max - 1).trimEnd()}…`;
}

function limpiarTitulo(texto: string): string {
  return texto
    .replace(/^\s*(?:[-•·*–—]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function crearPropuesta(
  doc: DocumentoExtraido,
  tipo: TipoPropuesta,
  titulo: string,
  confianza: ConfianzaPropuesta,
  unidad: Unidad,
  datos: Record<string, unknown>,
): PropuestaExtraccion {
  const tituloLimpio = recortar(limpiarTitulo(titulo), 240);
  const hash = createHash("sha1")
    .update(
      `${doc.id}|${tipo}|${normalizar(tituloLimpio)}|${normalizar(unidad.texto)}`,
    )
    .digest("hex")
    .slice(0, 12);
  const codigo = doc.codigo ?? doc.titulo;

  return {
    id: `${doc.id}-${tipo}-${hash}`,
    tipo,
    titulo: tituloLimpio,
    confianza,
    fragmento: recortar(unidad.texto, 280),
    documentoId: doc.id,
    documentoCodigo: codigo,
    documentoEnlace: `/documentos?q=${encodeURIComponent(codigo)}`,
    fuente: unidad.fuente,
    datos,
  };
}

function evaluarConfianza(
  norm: string,
  fuerte: readonly RegExp[],
  medio: readonly RegExp[],
  debil: readonly RegExp[],
  excluir: readonly RegExp[] = [],
): ConfianzaPropuesta | null {
  if (fuerte.some((re) => re.test(norm))) return "alto";
  if (excluir.some((re) => re.test(norm))) return null;
  if (medio.some((re) => re.test(norm))) return "medio";
  if (debil.some((re) => re.test(norm))) return "bajo";
  return null;
}

/* ------------------------------------------------------------------ */
/* Organizaciones                                                     */
/* ------------------------------------------------------------------ */

const ORG_KEYWORD_SOURCE = [
  "asociacion",
  "federacion",
  "confederacion",
  "sindicato",
  "gremio",
  "cooperativa",
  "comunidad(?:\\s+(?:campesina|nativa|indigena))?",
  "organizacion(?:\\s+social)?",
  "ong",
  "fundacion",
  "instituto",
  "colegio",
  "camara",
  "sociedad",
  "empresa",
  "consorcio",
  "municipalidad",
  "gobierno\\s+(?:regional|local|nacional)",
  "ministerio(?:\\s+publico)?",
  "direccion\\s+(?:regional|general)",
  "gerencia(?:\\s+regional)?",
  "subgerencia",
  "defensoria(?:\\s+del\\s+pueblo)?",
  "fiscalia",
  "poder\\s+judicial",
  "congreso",
  "ejercito",
  "policia(?:\\s+nacional)?",
  "marina",
  "fuerza\\s+aerea",
  "universidad",
  "rondas\\s+campesinas",
  "comite",
  "junta\\s+directiva",
  "mesa\\s+de\\s+dialogo",
  "espacio\\s+de\\s+dialogo",
  "plataforma",
  "colectivo",
  "movimiento",
  "partido",
  "iglesia",
  "parroquia",
  "sutep",
  "cgtp",
  "institucion",
  "entidad",
  "organismo",
  "autoridad",
].join("|");

const ORG_KEYWORD_TEST = new RegExp(ORG_KEYWORD_SOURCE);

const CONECTORES_ORG = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "un",
  "una",
  "unos",
  "unas",
  "y",
  "e",
  "para",
  "por",
  "en",
  "al",
  "a",
  "san",
  "santa",
  "nacional",
  "regional",
  "local",
  "provincial",
  "distrital",
  "peruana",
  "peruano",
  "peruanos",
  "peruanas",
  "central",
  "general",
  "sub",
  "direccion",
  "gobierno",
  "ministerio",
  "federacion",
  "asociacion",
  "comunidad",
  "organizacion",
  "sector",
  "frente",
  "red",
  "mesa",
  "espacio",
  "plataforma",
  "colectivo",
  "movimiento",
  "partido",
  "iglesia",
  "parroquia",
  "instituto",
  "colegio",
  "camara",
  "sociedad",
  "empresa",
  "consorcio",
  "municipalidad",
  "defensoria",
  "fiscalia",
  "poder",
  "congreso",
  "ejercito",
  "policia",
  "marina",
  "fuerza",
  "aerea",
  "universidad",
  "rondas",
  "campesinas",
  "comite",
  "junta",
  "directiva",
  "dialogo",
  "publico",
  "andina",
  "amazonica",
  "institucion",
  "entidad",
  "organismo",
  "autoridad",
]);

const CONECTORES_INICIALES = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "un",
  "una",
  "unos",
  "unas",
  "y",
  "e",
  "para",
  "por",
  "en",
  "a",
  "al",
  "que",
  "segun",
  "sobre",
  "con",
]);

type TokenTexto = { texto: string; inicio: number; fin: number };

function tokenizar(texto: string): TokenTexto[] {
  const tokens: TokenTexto[] = [];
  const re = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(texto))) {
    tokens.push({
      texto: match[0],
      inicio: match.index,
      fin: match.index + match[0].length,
    });
  }
  return tokens;
}

function limpiarToken(token: string): string {
  return token.replace(/^[.,;:()\[\]{}"«»]+|[.,;:()\[\]{}"«»]+$/g, "");
}

function esTokenOrg(token: string): boolean {
  const original = token.trim();
  // Un acrónimo entre paréntesis se añade después como siglas, no como parte
  // del nombre: «Asociación de Pescadores (APPA)».
  if (/^\([^)]*\)[,.;:]?$/.test(original)) return false;
  const limpio = limpiarToken(token);
  if (!limpio) return false;
  const norm = normalizar(limpio);
  if (CONECTORES_ORG.has(norm)) return true;
  if (/^[A-ZÁÉÍÓÚÑ0-9]{2,10}$/.test(limpio)) return true;
  return /^\p{Lu}[\p{L}'’.-]*$/u.test(limpio);
}

function expandirOrganizacion(
  texto: string,
  inicio: number,
  fin: number,
): { nombre: string; siglas: string | null } | null {
  const tokens = tokenizar(texto);
  if (tokens.length === 0) return null;

  let primero = tokens.findIndex(
    (token) => token.fin > inicio && token.inicio < fin,
  );
  if (primero < 0) return null;
  let ultimo = primero;
  while (ultimo + 1 < tokens.length && tokens[ultimo].fin <= fin) {
    ultimo += 1;
  }

  while (
    primero > 0 &&
    ultimo - primero + 1 < 12 &&
    esTokenOrg(tokens[primero - 1].texto)
  ) {
    primero -= 1;
  }

  while (
    ultimo + 1 < tokens.length &&
    ultimo - primero + 1 < 12 &&
    !/[.,;:!?]$/.test(tokens[ultimo].texto) &&
    esTokenOrg(tokens[ultimo + 1].texto)
  ) {
    ultimo += 1;
  }

  const desde = tokens[primero].inicio;
  const hasta = tokens[ultimo].fin;
  let nombre = texto.slice(desde, hasta).trim();
  nombre = nombre.replace(/^[.,;:()\[\]{}"«»]+|[.,;:()\[\]{}"«»]+$/g, "");

  const palabras = nombre.split(/\s+/).filter(Boolean);
  while (
    palabras.length > 0 &&
    CONECTORES_INICIALES.has(normalizar(limpiarToken(palabras[0])))
  ) {
    palabras.shift();
  }
  while (
    palabras.length > 0 &&
    CONECTORES_INICIALES.has(
      normalizar(limpiarToken(palabras[palabras.length - 1])),
    )
  ) {
    palabras.pop();
  }
  nombre = palabras.join(" ").trim();
  if (nombre.length < 4) return null;

  const tokensNombre = nombre.split(/\s+/).filter(Boolean);
  const esAcronimo =
    tokensNombre.length === 1 &&
    /^[A-ZÁÉÍÓÚÑ0-9]{3,10}$/.test(limpiarToken(tokensNombre[0]));
  if (tokensNombre.length < 2 && !esAcronimo) return null;

  const tieneEspecifico = tokensNombre.some((palabra) => {
    const limpio = limpiarToken(palabra);
    if (!limpio) return false;
    if (/^[A-ZÁÉÍÓÚÑ0-9]{2,10}$/.test(limpio)) return true;
    return !CONECTORES_ORG.has(normalizar(limpio));
  });
  if (!tieneEspecifico) return null;

  let siglas: string | null = null;
  const despues = texto.slice(hasta);
  const acronimo = /^\s*\(([A-ZÁÉÍÓÚÑ0-9]{2,10})\)/.exec(despues);
  if (acronimo) {
    siglas = acronimo[1];
    nombre = `${nombre} (${siglas})`;
  }

  return { nombre, siglas };
}

function inferirTipoOrganizacion(nombre: string): string {
  const norm = normalizar(nombre);
  if (
    /\b(municipalidad|gobierno|ministerio|direccion|gerencia|subgerencia|defensoria|fiscalia|poder judicial|congreso|ejercito|policia|marina|fuerza aerea|universidad|instituto|colegio|autoridad|organismo|entidad|sutep|cgtp)\b/.test(
      norm,
    )
  ) {
    return "Actor público";
  }
  if (/\b(empresa|consorcio|camara|sociedad|gremio)\b/.test(norm)) {
    return "Actor privado";
  }
  return "Actor social";
}

function confianzaOrganizacion(
  nombre: string,
  normUnidad: string,
  keyword: string,
): ConfianzaPropuesta {
  if (
    /\b(?:organizacion|institucion|entidad|gremio|empresa|asociacion|federacion|municipalidad|ministerio|gobierno regional|ong)\s*:/.test(
      normUnidad,
    )
  ) {
    return "alto";
  }
  const palabras = nombre.split(/\s+/).filter(Boolean);
  if (palabras.length >= 3) return "alto";
  if (palabras.length >= 2) return "medio";
  if (keyword.length >= 3) return "bajo";
  return "bajo";
}

function extraerOrganizaciones(
  unidades: readonly Unidad[],
  doc: DocumentoExtraido,
): PropuestaExtraccion[] {
  const vistos = new Map<string, PropuestaExtraccion>();

  for (const unidad of unidades) {
    const norm = normalizar(unidad.texto);
    const re = new RegExp(ORG_KEYWORD_SOURCE, "g");
    let match: RegExpExecArray | null;

    while ((match = re.exec(norm))) {
      const inicio = match.index;
      const fin = inicio + match[0].length;
      const expandida = expandirOrganizacion(unidad.texto, inicio, fin);
      if (!expandida) continue;

      const clave = normalizar(expandida.nombre).replace(/\s+/g, " ").trim();
      if (!clave || clave.length < 4) continue;

      const confianza = confianzaOrganizacion(
        expandida.nombre,
        norm,
        match[0],
      );
      const propuesta = crearPropuesta(
        doc,
        "organizaciones",
        expandida.nombre,
        confianza,
        unidad,
        {
          nombre: expandida.nombre,
          naturaleza: "organizacion",
          tipo: inferirTipoOrganizacion(expandida.nombre),
          siglas: expandida.siglas,
        },
      );

      const previa = vistos.get(clave);
      if (
        !previa ||
        RANGO_CONFIANZA[confianza] > RANGO_CONFIANZA[previa.confianza]
      ) {
        vistos.set(clave, propuesta);
      }
    }
  }

  return [...vistos.values()].slice(0, MAX_PROPUESTAS_POR_TIPO);
}

/* ------------------------------------------------------------------ */
/* Actores (personas)                                                 */
/* ------------------------------------------------------------------ */

const TITULOS_PERSONA = [
  "sr",
  "sra",
  "srta",
  "senor",
  "senora",
  "don",
  "dona",
  "dr",
  "dra",
  "ing",
  "lic",
  "abog",
  "presidente",
  "presidenta",
  "dirigente",
  "lider",
  "lideresa",
  "representante",
  "alcalde",
  "alcaldesa",
  "gobernador",
  "gobernadora",
  "ministro",
  "ministra",
  "viceministro",
  "viceministra",
  "congresista",
  "fiscal",
  "juez",
  "jueza",
  "comandante",
  "general",
  "coronel",
  "capitan",
  "padre",
  "monsenor",
  "hermano",
  "hermana",
  "secretario",
  "secretaria",
  "tesorero",
  "tesorera",
  "delegado",
  "delegada",
  "coordinador",
  "coordinadora",
  "vocero",
  "vocera",
  "funcionario",
  "funcionaria",
  "especialista",
  "autoridad",
  "expositor",
  "expositora",
  "ponente",
  "firmante",
  "ciudadano",
  "ciudadana",
];

const ETIQUETAS_PERSONA = [
  "nombre",
  "nombres",
  "participante",
  "participantes",
  "asistente",
  "asistentes",
  "presente",
  "presentes",
  "integrante",
  "integrantes",
  "delegado",
  "delegada",
  "representante",
  "dirigente",
  "lider",
  "lideresa",
  "presidente",
  "presidenta",
  "secretario",
  "secretaria",
  "firmante",
  "expositor",
  "expositora",
  "ponente",
  "contacto",
  "vocero",
  "vocera",
  "coordinador",
  "coordinadora",
];

const CONECTORES_NOMBRE = new Set(["de", "del", "la", "las", "los", "y", "e"]);

const HONORIFICOS = new Set([
  "sr",
  "sra",
  "srta",
  "senor",
  "senora",
  "don",
  "dona",
]);

const PALABRAS_NO_PERSONA = new Set([
  "gobierno regional",
  "gobierno local",
  "gobierno nacional",
  "mesa de dialogo",
  "espacio de dialogo",
  "poder judicial",
  "ministerio publico",
  "defensoria del pueblo",
  "policia nacional",
  "fuerzas armadas",
  "congreso de la republica",
  "estado peruano",
  "republica del peru",
  "actor social",
  "actor publico",
  "actor privado",
  "sociedad civil",
  "estado",
  "peru",
  "lima",
  "cusco",
  "arequipa",
  "puno",
  "piura",
  "trujillo",
  "huancayo",
  "iquitos",
  "chiclayo",
  "tacna",
  "ica",
  "cajamarca",
  "ayacucho",
  "huanuco",
  "pasco",
  "tumbes",
  "moquegua",
  "lambayeque",
  "loreto",
  "ucayali",
  "amazonas",
  "ancash",
  "apurimac",
  "callao",
  "junin",
  "madre de dios",
  "san martin",
]);

const PALABRAS_NO_PERSONA_TOKENS = new Set([
  "gobierno",
  "regional",
  "local",
  "nacional",
  "mesa",
  "dialogo",
  "poder",
  "judicial",
  "ministerio",
  "publico",
  "defensoria",
  "pueblo",
  "policia",
  "fuerzas",
  "armadas",
  "congreso",
  "republica",
  "estado",
  "peruano",
  "peruana",
  "actor",
  "social",
  "privado",
  "sociedad",
  "civil",
  "asociacion",
  "federacion",
  "confederacion",
  "sindicato",
  "gremio",
  "cooperativa",
  "comunidad",
  "organizacion",
  "fundacion",
  "instituto",
  "colegio",
  "camara",
  "empresa",
  "consorcio",
  "municipalidad",
  "direccion",
  "gerencia",
  "subgerencia",
  "fiscalia",
  "ejercito",
  "marina",
  "universidad",
  "rondas",
  "campesinas",
  "comite",
  "junta",
  "directiva",
  "plataforma",
  "colectivo",
  "movimiento",
  "partido",
  "iglesia",
  "parroquia",
]);

function limpiarNombrePersona(texto: string): string | null {
  let nombre = texto
    .replace(/\([^)]*\)/g, " ")
    .replace(/^[.,;:()\[\]{}"«»]+|[.,;:()\[\]{}"«»]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const palabras = nombre.split(/\s+/).filter(Boolean);
  while (
    palabras.length > 0 &&
    CONECTORES_INICIALES.has(normalizar(limpiarToken(palabras[0])))
  ) {
    palabras.shift();
  }
  while (
    palabras.length > 0 &&
    CONECTORES_INICIALES.has(
      normalizar(limpiarToken(palabras[palabras.length - 1])),
    )
  ) {
    palabras.pop();
  }
  nombre = palabras.join(" ").trim();
  if (!nombre) return null;

  const tokens = nombre.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;

  for (const token of tokens) {
    const limpio = limpiarToken(token);
    if (!limpio) continue;
    const norm = normalizar(limpio);
    if (CONECTORES_NOMBRE.has(norm)) continue;
    if (!/^\p{Lu}/u.test(limpio)) return null;
  }

  const norm = normalizar(nombre);
  if (PALABRAS_NO_PERSONA.has(norm)) return null;
  if (ORG_KEYWORD_TEST.test(norm)) return null;
  if (tokens.some((token) => PALABRAS_NO_PERSONA_TOKENS.has(normalizar(limpiarToken(token))))) {
    return null;
  }

  return nombre;
}

function extraerNombreDeFragmento(fragmento: string): string | null {
  const limpio = fragmento
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*(?:el|la|los|las|un|una|sr\.?|sra\.?|srta\.?|don|dona|dr\.?|dra\.?|ing\.?|lic\.?)\s+/i, "")
    .trim();
  if (!limpio) return null;

  const match =
    /^((?:\p{Lu}[\p{L}'’.-]*)(?:\s+(?:de|del|la|las|los|y|e)?\s*\p{Lu}[\p{L}'’.-]*){0,4})/u.exec(
      limpio,
    );
  if (!match) return null;
  return limpiarNombrePersona(match[1]);
}

function extraerActores(
  unidades: readonly Unidad[],
  doc: DocumentoExtraido,
): PropuestaExtraccion[] {
  const vistos = new Map<string, PropuestaExtraccion>();

  const registrar = (
    nombreCrudo: string,
    cargo: string | null,
    confianza: ConfianzaPropuesta,
    unidad: Unidad,
  ): void => {
    const nombre = limpiarNombrePersona(nombreCrudo);
    if (!nombre) return;
    const clave = normalizar(nombre).replace(/\s+/g, " ").trim();
    if (!clave) return;

    const propuesta = crearPropuesta(doc, "actores", nombre, confianza, unidad, {
      nombre,
      naturaleza: "persona",
      cargo,
    });
    const previa = vistos.get(clave);
    if (
      !previa ||
      RANGO_CONFIANZA[confianza] > RANGO_CONFIANZA[previa.confianza]
    ) {
      vistos.set(clave, propuesta);
    }
  };

  const tituloRe = new RegExp(
    String.raw`\b(?:${TITULOS_PERSONA.join("|")})\.?\s+(?:de\s+(?:la\s+|el\s+)?)?([a-z]+(?:\s+(?:de|del|la|las|los|y|e)?\s*[a-z]+){1,4})`,
    "gd",
  );
  const etiquetaRe = new RegExp(
    String.raw`\b(?:${ETIQUETAS_PERSONA.join("|")})\s*:\s*([^\n;]+)`,
    "gd",
  );
  const nombreRolRe = new RegExp(
    String.raw`\b([a-z]+(?:\s+(?:de|del|la|las|los|y|e)?\s*[a-z]+){1,4})\s*(?:,|\()\s*(?:${TITULOS_PERSONA.join("|")})\b`,
    "gd",
  );
  const porParteRe = new RegExp(
    String.raw`\b(?:por\s+parte\s+de|a\s+cargo\s+de|en\s+representacion\s+de|en\s+nombre\s+de)\s+([a-z]+(?:\s+(?:de|del|la|las|los|y|e)?\s*[a-z]+){1,4})`,
    "gd",
  );

  for (const unidad of unidades) {
    const norm = normalizar(unidad.texto);

    // 1. Título o cargo seguido de nombre: «Presidente Juan Pérez».
    let match: RegExpExecArray | null;
    tituloRe.lastIndex = 0;
    while ((match = tituloRe.exec(norm))) {
      const indices = match.indices?.[1];
      if (!indices) continue;
      const nombreOriginal = unidad.texto.slice(indices[0], indices[1]);
      const prefijoOriginal = unidad.texto.slice(match.index, indices[0]);
      const cargoCrudo = prefijoOriginal
        .replace(/\b(?:de|del|la|el|los|las)\s*$/i, "")
        .replace(/[.,;:()]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const cargo = HONORIFICOS.has(normalizar(cargoCrudo)) ? null : cargoCrudo;
      registrar(
        nombreOriginal,
        cargo || null,
        "alto",
        unidad,
      );
    }

    // 2. Etiquetas explícitas: «Participantes: Juan Pérez, María López».
    etiquetaRe.lastIndex = 0;
    while ((match = etiquetaRe.exec(norm))) {
      const indices = match.indices?.[1];
      if (!indices) continue;
      const contenido = unidad.texto.slice(indices[0], indices[1]);
      const partes = contenido.split(/[,;]|\s+y\s+|\s+e\s+/i);
      for (const parte of partes) {
        const nombre = extraerNombreDeFragmento(parte);
        if (nombre) {
          registrar(nombre, null, "alto", unidad);
        }
      }
    }

    // 3. Nombre seguido de rol: «Juan Pérez, dirigente de ...».
    nombreRolRe.lastIndex = 0;
    while ((match = nombreRolRe.exec(norm))) {
      const indices = match.indices?.[1];
      if (!indices) continue;
      const nombreOriginal = unidad.texto.slice(indices[0], indices[1]);
      registrar(nombreOriginal, null, "medio", unidad);
    }

    // 4. «Por parte de Juan Pérez».
    porParteRe.lastIndex = 0;
    while ((match = porParteRe.exec(norm))) {
      const indices = match.indices?.[1];
      if (!indices) continue;
      const nombreOriginal = unidad.texto.slice(indices[0], indices[1]);
      registrar(nombreOriginal, null, "medio", unidad);
    }
  }

  return [...vistos.values()].slice(0, MAX_PROPUESTAS_POR_TIPO);
}

/* ------------------------------------------------------------------ */
/* Compromisos, hitos y hechos                                        */
/* ------------------------------------------------------------------ */

const COMPROMISO_FUERTE = [
  /\bse compromete[n]?\b/,
  /\bcompromiso (?:de|para|a|con)\b/,
  /\bse obliga[n]?\b/,
  /\bse acuerda[n]?\b/,
  /\bacuerda[n]? (?:realizar|ejecutar|implementar|gestionar|coordinar|entregar|presentar|elaborar|desarrollar|capacitar|construir|mejorar|instalar|firmar|suscribir|convocar|conformar|crear|aprobar|publicar|difundir|atender|priorizar|asignar|destinar|invertir|contratar|adquirir|equipar|rehabilitar|ampliar|supervisar|monitorear|evaluar|socializar)\b/,
];

const COMPROMISO_MEDIO = [
  /\b(?:realizara|ejecutara|implementara|gestionara|coordinara|entregara|presentara|elaborara|desarrollara|capacitara|construira|mejorara|instalara|firmara|suscribira|convocara|conformara|creara|aprobara|publicara|difundira|atendera|priorizara|asignara|destinara|invertira|contratara|adquirira|equipara|rehabilitara|ampliara|supervisara|monitoreara|evaluara|socializara)\b/,
  /\bse (?:realizara|ejecutara|implementara|gestionara|coordinara|entregara|presentara|elaborara|desarrollara|capacitara|construira|mejorara|instalara|firmara|suscribira|convocara|conformara|creara|aprobara|publicara|difundira|atendera|priorizara|asignara|destinara|invertira|contratara|adquirira|equipara|rehabilitara|ampliara|supervisara|monitoreara|evaluara|socializara)\b/,
  /\bdebera[n]?\b/,
  /\b(?:en un plazo de|en el plazo de|antes de|hasta el|a mas tardar|en los proximos|durante)\b/,
];

const COMPROMISO_DEBIL = [
  /\bcompromiso\b/,
  /\bacuerdo\b/,
  /\bobligacion\b/,
  /\bresponsabilidad\b/,
];

const COMPROMISO_EXCLUIR = [
  /\bse (?:realizo|realizaron|reunio|reunieron|llevo a cabo|desarrollo|desarrollaron|registro|reporto|denuncio|bloqueo|tomo|instalo|inicio|paralizo|suspendio|levanto|marcho|firmo|suscribio|aprobo|publico|difundio|atendio|priorizo|asigno|destino|invirtio|contrato|adquirio|equipo|rehabilito|amplio|mejoro|implemento|ejecuto|gestiono|coordino|entrego|presento|elaboro|capacito|construyo|convocio|conformo|creo)\b/,
];

const TEMPORAL_RE =
  /\b(?:antes de|hasta el|para el|en el mes de|al finalizar|al concluir|en un plazo|en el plazo|a mas tardar|durante|en los proximos|plazo)\b/;

const HITO_FUERTE = [
  /\bhito\b/,
  /\betapa\b/,
  /\bfase\b/,
  /\bmilestone\b/,
  /\b(?:primer|segundo|tercer|cuarto|quinto)\s+(?:hito|etapa|fase|entrega)\b/,
  /\bfecha limite\b/,
  /\bplazo limite\b/,
  /\binforme final\b/,
  /\bexpediente tecnico\b/,
  /\bperfil tecnico\b/,
  /\bestudio de preinversion\b/,
  /\bexpediente de contratacion\b/,
  /\bacta de (?:instalacion|suscripcion|acuerdo)\b/,
];

const HITO_MILESTONE_RE =
  /\b(?:entrega|presentacion|aprobacion|suscripcion|firma|instalacion|inauguracion|inicio|cierre|conclusion|informe|estudio|diseno|licitacion|contrato|obra|equipamiento|capacitacion|socializacion|evaluacion|seguimiento)\b/;

const HECHO_PASADO_RE =
  /\bse (?:realizo|realizaron|reunio|reunieron|llevo a cabo|desarrollo|desarrollaron|registro|reporto|denuncio|bloqueo|tomo|acordo|instalo|inicio|paralizo|suspendio|levanto|marcho|firmo|suscribio|aprobo|publico|difundio|atendio|priorizo|asigno|destino|invirtio|contrato|adquirio|equipo|rehabilito|amplio|mejoro|implemento|ejecuto|gestiono|coordino|entrego|presento|elaboro|capacito|construyo|convocio|conformo|creo)\b/;

const HECHO_EVENTO_RE =
  /\b(?:protesta|bloqueo|paro|huelga|manifestacion|marcha|reunion|sesion|asamblea|acuerdo|firma|convenio|informe|denuncia|conflicto|tension|enfrentamiento|detencion|herido|fallecido|dano|incendio|inundacion|sequia|helada|lluvia|derrumbe|accidente|emergencia|alerta|crisis)\b/;

const MESES: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  setiembre: 9,
  septiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

function fechaValida(anio: number, mes: number, dia: number): string | null {
  if (
    anio < 1900 ||
    anio > 2100 ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31
  ) {
    return null;
  }
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function extraerFechaExacta(texto: string): string | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(texto);
  if (iso) {
    const fecha = fechaValida(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (fecha) return fecha;
  }

  const dmy = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(texto);
  if (dmy) {
    const fecha = fechaValida(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    if (fecha) return fecha;
  }

  const textual =
    /\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|setiembre|septiembre|octubre|noviembre|diciembre)\s+(?:de\s+)?(\d{4})\b/i.exec(
      texto,
    );
  if (textual) {
    const mes = MESES[textual[2].toLowerCase()];
    if (mes) {
      const fecha = fechaValida(Number(textual[3]), mes, Number(textual[1]));
      if (fecha) return fecha;
    }
  }

  return null;
}

function extraerResponsable(texto: string): string | null {
  const match =
    /\b(?:responsable|a cargo de|encargado de|encargada de|por parte de)\s*:?\s*([^,;\n]{3,120})/i.exec(
      texto,
    );
  if (!match) return null;
  const valor = match[1]
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.]+$/, "");
  return valor.length >= 3 ? valor : null;
}

function extraerCodigoCompromiso(
  texto: string,
  casoCodigo: string | null,
): string | null {
  const completo = /\b[A-Z0-9][A-Z0-9-]*_COMP\d{3}\b/i.exec(texto);
  if (completo) return completo[0].toUpperCase();

  const corto = /\bCOMP\d{3}\b/i.exec(texto);
  if (corto && casoCodigo) {
    return `${casoCodigo}_${corto[0].toUpperCase()}`;
  }
  return null;
}

function inferirTipoHecho(
  norm: string,
  catalogo: ReadonlyMap<string, string>,
): string | null {
  const candidatos: string[] = [];
  if (/\b(bloqueo|paro|huelga|protesta|manifestacion|marcha)\b/.test(norm)) {
    candidatos.push("Bloqueo");
  }
  if (/\b(mesa de dialogo|espacio de dialogo)\b/.test(norm)) {
    candidatos.push("Espacio de diálogo");
  }
  if (/\b(reunion|sesion|asamblea)\b/.test(norm)) {
    candidatos.push("Reunión Técnica");
  }
  if (/\b(comunicado|pronunciamiento|declaracion)\b/.test(norm)) {
    candidatos.push("Comunicado");
  }
  if (/\b(visita|inspeccion|campo)\b/.test(norm)) {
    candidatos.push("Visita de campo");
  }
  if (/\b(norma|ordenanza|ley|resolucion|aprobacion)\b/.test(norm)) {
    candidatos.push("Aprobación de Normatividad");
  }
  candidatos.push("Otro");

  for (const candidato of candidatos) {
    const real = catalogo.get(normalizar(candidato));
    if (real) return real;
  }
  return null;
}

function extraerCompromisos(
  unidades: readonly Unidad[],
  doc: DocumentoExtraido,
): PropuestaExtraccion[] {
  const vistos = new Map<string, PropuestaExtraccion>();

  for (const unidad of unidades) {
    const norm = normalizar(unidad.texto);
    if (/^(?:compromisos?|acuerdos?)\s*:?$/.test(norm.trim())) continue;

    const confianza = evaluarConfianza(
      norm,
      COMPROMISO_FUERTE,
      COMPROMISO_MEDIO,
      COMPROMISO_DEBIL,
      COMPROMISO_EXCLUIR,
    );
    if (!confianza) continue;

    const titulo = limpiarTitulo(unidad.texto);
    const clave = normalizar(titulo).replace(/\s+/g, " ").trim();
    if (!clave || vistos.has(clave)) continue;

    const fecha = extraerFechaExacta(unidad.texto);
    const responsable = extraerResponsable(unidad.texto);
    const tipo = /\b(?:pip|proyecto de inversion|inversion publica)\b/.test(norm)
      ? "PIP"
      : "Actividad";

    const datos: Record<string, unknown> = {
      accion: titulo,
      documentoOrigenId: doc.id,
      tipo,
    };
    if (fecha) datos.fechaVencimiento = fecha;
    if (responsable) datos.responsable = responsable;

    vistos.set(
      clave,
      crearPropuesta(doc, "compromisos", titulo, confianza, unidad, datos),
    );
  }

  return [...vistos.values()].slice(0, MAX_PROPUESTAS_POR_TIPO);
}

function extraerHitos(
  unidades: readonly Unidad[],
  doc: DocumentoExtraido,
  contexto: ContextoExtraccion,
): PropuestaExtraccion[] {
  const vistos = new Map<string, PropuestaExtraccion>();

  for (const unidad of unidades) {
    const norm = normalizar(unidad.texto);
    if (/^(?:hitos?|etapas?|fases?)\s*:?$/.test(norm.trim())) continue;

    const fecha = extraerFechaExacta(unidad.texto);
    const fuerte = HITO_FUERTE.some((re) => re.test(norm));
    const milestone = HITO_MILESTONE_RE.test(norm);
    const temporal = TEMPORAL_RE.test(norm) || fecha !== null;

    let confianza: ConfianzaPropuesta | null = null;
    if (fuerte) confianza = "alto";
    else if (milestone && temporal) confianza = "medio";
    else if (milestone) confianza = "bajo";
    if (!confianza) continue;

    const titulo = limpiarTitulo(unidad.texto);
    const clave = normalizar(titulo).replace(/\s+/g, " ").trim();
    if (!clave || vistos.has(clave)) continue;

    const codigo =
      extraerCodigoCompromiso(unidad.texto, doc.casoCodigo) ??
      contexto.compromisoCodigo;

    const datos: Record<string, unknown> = { descripcion: titulo };
    if (fecha) datos.fecha = fecha;
    if (codigo) datos.compromisoCodigo = codigo;

    vistos.set(
      clave,
      crearPropuesta(doc, "hitos", titulo, confianza, unidad, datos),
    );
  }

  return [...vistos.values()].slice(0, MAX_PROPUESTAS_POR_TIPO);
}

function extraerHechos(
  unidades: readonly Unidad[],
  doc: DocumentoExtraido,
  contexto: ContextoExtraccion,
): PropuestaExtraccion[] {
  const vistos = new Map<string, PropuestaExtraccion>();

  for (const unidad of unidades) {
    const norm = normalizar(unidad.texto);
    if (/^(?:hechos?|antecedentes|cronologia|contexto)\s*:?$/.test(norm.trim())) {
      continue;
    }

    const fecha = extraerFechaExacta(unidad.texto);
    const pasado = HECHO_PASADO_RE.test(norm);
    const evento = HECHO_EVENTO_RE.test(norm);
    const temporal = TEMPORAL_RE.test(norm) || fecha !== null;
    const compromisoFuerte = COMPROMISO_FUERTE.some((re) => re.test(norm));

    // Un encabezado corto («Acta de reunión.») no es un hecho por sí solo.
    if (!pasado && !fecha && !temporal && unidad.texto.length < 30) continue;

    let confianza: ConfianzaPropuesta | null = null;
    if (pasado) confianza = "alto";
    else if (evento && fecha) confianza = "alto";
    else if (evento && temporal) confianza = "medio";
    else if (evento) confianza = "medio";
    else if (
      fecha &&
      /\b(?:se|fue|fueron|hubo|ocurrio|sucedio)\b/.test(norm)
    ) {
      confianza = "medio";
    }

    if (!confianza) continue;
    if (compromisoFuerte && !pasado) continue;

    const titulo = limpiarTitulo(unidad.texto);
    const clave = normalizar(titulo).replace(/\s+/g, " ").trim();
    if (!clave || vistos.has(clave)) continue;

    const tipoHecho = inferirTipoHecho(norm, contexto.catalogoHechos);
    const datos: Record<string, unknown> = {
      descripcion: titulo,
      evidencia: doc.codigo ?? doc.titulo,
    };
    if (fecha) datos.fecha = fecha;
    if (tipoHecho) datos.tipoHecho = tipoHecho;

    vistos.set(
      clave,
      crearPropuesta(doc, "hechos", titulo, confianza, unidad, datos),
    );
  }

  return [...vistos.values()].slice(0, MAX_PROPUESTAS_POR_TIPO);
}
