/**
 * Generador de PDF 1.4 mínimo, escrito a mano.
 *
 * No usa fuentes incrustadas: se apoyan las dos Helvetica estándar (`F1`
 * normal y `F2` negrita) con `WinAnsiEncoding`, suficiente para el español.
 * Se emite membrete, título centrado, tablas con cabecera repetida, bloques de
 * prosa, pie con numeración y metadatos. El xref se calcula con los
 * desplazamientos reales de cada objeto, que es lo que hace que el archivo abra
 * sin reparaciones.
 *
 * La versión limpia evita tres degradaciones históricas: el `??` por cada
 * emoji, la cabecera de tabla que invadía la columna vecina y la fila que no
 * cabía y se dibujaba fuera del `MediaBox`.
 */

export type ColumnaPdf = {
  titulo: string;
  /** Ancho relativo; si ninguna columna lo indica, se reparte por igual. */
  ancho?: number;
  alineacion?: "izquierda" | "centro" | "derecha";
};

export type TablaPdf = {
  titulo?: string;
  /** Opcional cuando el bloque es de prosa. */
  columnas?: readonly ColumnaPdf[];
  filas?: readonly (readonly (string | number | null | undefined)[])[];
  /**
   * Bloque de texto libre: cada elemento es un párrafo. Respeta los saltos de
   * línea y las viñetas; si existe, se ignoran `columnas` y `filas`.
   */
  prosa?: readonly (string | number | null | undefined)[];
};

export type DocumentoPdf = {
  titulo: string;
  subtitulo?: string;
  generadoEn?: Date;
  tablas: readonly TablaPdf[];
  /** A4; por defecto vertical. */
  orientacion?: "portrait" | "landscape";
  /** Líneas del membrete institucional, sólo en la primera página. */
  membrete?: readonly string[];
  /** Líneas del pie en todas las páginas; la numeración se añade sola. */
  pie?: readonly string[];
  autor?: string;
};

const A4: Record<"portrait" | "landscape", { ancho: number; alto: number }> = {
  portrait: { ancho: 595.28, alto: 841.89 },
  landscape: { ancho: 841.89, alto: 595.28 },
};

const MARGEN = 40;
const TAM_TITULO = 16;
const TAM_SUBTITULO = 9;
const TAM_SECCION = 10;
const TAM_CABECERA = 8.5;
const TAM_CELDA = 8;
const TAM_PIE = 7;
const ALTO_LINEA = 10;
const PADDING = 3;
/** Reserva inferior para el pie; el cuerpo nunca escribe por debajo. */
const RESERVA_PIE = 18;

/**
 * Caracteres que WinAnsiEncoding no cubre pero que sí tienen un equivalente
 * razonable. Se traducen a texto en vez de perderse: el PDF es para imprimir,
 * así que `→` debe leerse, no convertirse en `?`.
 */
const TRADUCCION: Readonly<Record<string, string>> = {
  "\u2192": "->",
  "\u2190": "<-",
  "\u2194": "<->",
  "\u21d2": "=>",
  "\u21d0": "<=",
  "\u21d4": "<=>",
  "\u2264": "<=",
  "\u2265": ">=",
  "\u2260": "!=",
  "\u2248": "~",
  "\u2212": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2026": "...",
  "\u2022": "-",
  "\u2023": "-",
  "\u25e6": "-",
  "\u25aa": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201a": "'",
  "\u201b": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u201e": '"',
  "\u2032": "'",
  "\u2033": '"',
  "\u00a0": " ",
  "\u2713": "OK",
  "\u2714": "OK",
  "\u2717": "x",
  "\u2718": "x",
};

/** Pictogramas: se descartan porque son decorativos y no aportan al impreso. */
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/u;

/**
 * Normaliza un texto para WinAnsi. Itera por code points (no por unidades
 * UTF-16) para que un emoji cuente una sola vez y nunca produzca `??`.
 */
function normalizarTexto(entrada: string): { texto: string; perdidos: number } {
  const base = entrada
    .normalize("NFC")
    .replace(/[\t\r\n]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "");

  let salida = "";
  let perdidos = 0;

  for (const caracter of base) {
    if (EMOJI.test(caracter)) {
      perdidos += 1;
      continue;
    }

    const traducido = TRADUCCION[caracter];
    if (traducido !== undefined) {
      salida += traducido;
      continue;
    }

    const codigo = caracter.codePointAt(0) ?? 0;
    if (
      (codigo >= 0x20 && codigo <= 0x7e) ||
      (codigo >= 0xa0 && codigo <= 0xff)
    ) {
      salida += caracter;
      continue;
    }

    // Sin equivalente conocido: un único `?` por code point, y se declara.
    salida += "?";
    perdidos += 1;
  }

  return { texto: salida, perdidos };
}

function aTexto(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  return String(valor);
}

function escapar(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/** Ancho aproximado; no se cargan métricas reales de la fuente. */
function anchoTexto(texto: string, tamano: number, negrita = false): number {
  return texto.length * tamano * (negrita ? 0.54 : 0.5);
}

/** Parte por palabras y, si una palabra sola no cabe, por caracteres. */
function partirTexto(
  texto: string,
  ancho: number,
  tamano: number,
  negrita = false,
): string[] {
  const limite = Math.max(8, ancho);
  const palabras = texto.split(/\s+/).filter((palabra) => palabra.length > 0);
  if (palabras.length === 0) return [""];

  const lineas: string[] = [];
  let actual = "";

  for (const palabra of palabras) {
    const candidata = actual ? `${actual} ${palabra}` : palabra;
    if (anchoTexto(candidata, tamano, negrita) <= limite) {
      actual = candidata;
      continue;
    }

    if (actual) lineas.push(actual);

    if (anchoTexto(palabra, tamano, negrita) <= limite) {
      actual = palabra;
      continue;
    }

    let trozo = "";
    for (const caracter of palabra) {
      if (trozo && anchoTexto(trozo + caracter, tamano, negrita) > limite) {
        lineas.push(trozo);
        trozo = caracter;
      } else {
        trozo += caracter;
      }
    }
    actual = trozo;
  }

  if (actual) lineas.push(actual);
  return lineas.length > 0 ? lineas : [""];
}

const FORMATO_LIMA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Lima",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

type PartesLima = {
  anio: string;
  mes: string;
  dia: string;
  hora: string;
  minuto: string;
};

function partesLima(fecha: Date): PartesLima {
  const valida = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  const partes = FORMATO_LIMA.formatToParts(valida);
  const valor = (tipo: string): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? "00";
  return {
    anio: valor("year"),
    mes: valor("month"),
    dia: valor("day"),
    hora: valor("hour") === "24" ? "00" : valor("hour"),
    minuto: valor("minute"),
  };
}

/** `dd/mm/aaaa HH:MM` en hora de Lima, que es la que usa el resto del sistema. */
function fechaLegible(fecha: Date): string {
  const p = partesLima(fecha);
  return `${p.dia}/${p.mes}/${p.anio} ${p.hora}:${p.minuto}`;
}

/** Fecha de creación en el formato del diccionario `/Info`. */
function fechaPdf(fecha: Date): string {
  const p = partesLima(fecha);
  return `D:${p.anio}${p.mes}${p.dia}${p.hora}${p.minuto}00-05'00'`;
}

function codificarLatin1(texto: string): Uint8Array {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    bytes[i] = codigo <= 0xff ? codigo : 0x3f;
  }
  return bytes;
}

/** Operador de texto PDF para una línea suelta. */
function opTexto(
  x: number,
  y: number,
  texto: string,
  tamano: number,
  negrita: boolean,
): string {
  return `BT /${negrita ? "F2" : "F1"} ${tamano.toFixed(2)} Tf ${x.toFixed(
    2,
  )} ${y.toFixed(2)} Td (${escapar(texto)}) Tj ET\n`;
}

function opLinea(x1: number, y1: number, x2: number, y2: number): string {
  return `0.6 w 0.7 0.7 0.7 RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(
    2,
  )} ${y2.toFixed(2)} l S\n`;
}

const PATRON_VINETA = /^\s*(?:[-*•·]|\d+[.)])\s+/;

export function generarPdf(doc: DocumentoPdf): Uint8Array {
  const orientacion =
    doc.orientacion === "landscape" ? "landscape" : "portrait";
  const { ancho: ANCHO_PAGINA, alto: ALTO_PAGINA } = A4[orientacion];
  const ANCHO_UTIL = ANCHO_PAGINA - MARGEN * 2;
  const LIMITE_INFERIOR = MARGEN + RESERVA_PIE;

  const generadoEn = doc.generadoEn ?? new Date();
  const fecha = fechaLegible(generadoEn);

  // Caché de normalización: la misma cadena se dibuja varias veces (cabeceras
  // repetidas) y el recuento de caracteres perdidos no debe multiplicarse.
  const cache = new Map<string, string>();
  let perdidos = 0;
  const limpiar = (texto: string): string => {
    const guardado = cache.get(texto);
    if (guardado !== undefined) return guardado;
    const { texto: limpio, perdidos: cuenta } = normalizarTexto(texto);
    cache.set(texto, limpio);
    perdidos += cuenta;
    return limpio;
  };

  const paginas: string[] = [];
  let actual: string[] = [];
  let y = ALTO_PAGINA - MARGEN;
  let tablaEnCurso: string | null = null;

  const escribir = (
    x: number,
    altura: number,
    texto: string,
    tamano: number,
    negrita: boolean,
  ): void => {
    actual.push(opTexto(x, altura, limpiar(texto), tamano, negrita));
  };

  const escribirCentrado = (
    altura: number,
    texto: string,
    tamano: number,
    negrita: boolean,
  ): void => {
    const limpio = limpiar(texto);
    const x =
      MARGEN +
      Math.max(0, (ANCHO_UTIL - anchoTexto(limpio, tamano, negrita)) / 2);
    escribir(x, altura, texto, tamano, negrita);
  };

  const linea = (y1: number): void => {
    actual.push(opLinea(MARGEN, y1, ANCHO_PAGINA - MARGEN, y1));
  };

  const cerrarPagina = (): void => {
    if (actual.length > 0) paginas.push(actual.join(""));
    actual = [];
  };

  const abrirPrimera = (): void => {
    y = ALTO_PAGINA - MARGEN;

    for (const renglon of doc.membrete ?? []) {
      escribirCentrado(y, renglon, 8, false);
      y -= 11;
    }
    if ((doc.membrete?.length ?? 0) > 0) {
      y += 3;
      linea(y);
      y -= 14;
    }

    for (const renglon of partirTexto(
      doc.titulo.toLocaleUpperCase("es-PE"),
      ANCHO_UTIL,
      TAM_TITULO,
      true,
    )) {
      escribirCentrado(y, renglon, TAM_TITULO, true);
      y -= 18;
    }
    y -= 2;

    escribirCentrado(y, `Generado el ${fecha}`, TAM_SUBTITULO, false);
    y -= 12;

    if (doc.subtitulo) {
      for (const renglon of partirTexto(
        doc.subtitulo,
        ANCHO_UTIL,
        TAM_SUBTITULO,
      )) {
        escribirCentrado(y, renglon, TAM_SUBTITULO, false);
        y -= 12;
      }
    }

    y -= 8;
  };

  /** Cabecera de continuación: título pequeño, fecha a la derecha y filete. */
  const abrirContinuacion = (): void => {
    y = ALTO_PAGINA - MARGEN;

    const tituloLimpio = limpiar(doc.titulo);
    escribir(MARGEN, y, tituloLimpio, 9, true);
    const fechaLimpia = limpiar(fecha);
    escribir(
      ANCHO_PAGINA - MARGEN - anchoTexto(fechaLimpia, TAM_PIE),
      y,
      fechaLimpia,
      TAM_PIE,
      false,
    );
    y -= 10;
    linea(y);
    y -= 14;

    if (tablaEnCurso) {
      escribir(MARGEN, y, `${tablaEnCurso} (cont.)`, TAM_SECCION, true);
      y -= 14;
    }
  };

  const nuevaPagina = (): void => {
    cerrarPagina();
    abrirContinuacion();
  };

  const asegurar = (altura: number): void => {
    if (y - altura < LIMITE_INFERIOR) nuevaPagina();
  };

  const anchosDe = (
    columnas: readonly ColumnaPdf[],
    filas: readonly (readonly (string | number | null | undefined)[])[] = [],
  ): number[] => {
    const conAncho = columnas.every(
      (columna) => typeof columna.ancho === "number" && columna.ancho > 0,
    );

    let base: number[];
    if (conAncho) {
      const suma = columnas.reduce(
        (total, columna) => total + (columna.ancho ?? 0),
        0,
      );
      base =
        suma > 0
          ? columnas.map(
              (columna) => ((columna.ancho ?? 0) / suma) * ANCHO_UTIL,
            )
          : columnas.map(() => ANCHO_UTIL / Math.max(1, columnas.length));
    } else {
      base = columnas.map(() => ANCHO_UTIL / Math.max(1, columnas.length));
    }

    // Ancho mínimo para no partir por caracteres una palabra sin espacios
    // (códigos, identificadores): el mayor token de la columna más el padding.
    const minimos = columnas.map((_, indice) => {
      let maximo = 0;
      for (const fila of filas) {
        for (const palabra of limpiar(aTexto(fila[indice])).split(/\s+/)) {
          if (!palabra) continue;
          const ancho = anchoTexto(palabra, TAM_CELDA) + PADDING * 2;
          if (ancho > maximo) maximo = ancho;
        }
      }
      return maximo;
    });

    const sumaMinimos = minimos.reduce((total, ancho) => total + ancho, 0);
    // Si los mínimos no caben en la página, se conserva el reparto relativo.
    if (sumaMinimos === 0 || sumaMinimos > ANCHO_UTIL) return base;

    const anchos = base.map((ancho, indice) =>
      Math.max(ancho, minimos[indice] ?? 0),
    );
    const sobra = anchos.reduce((total, ancho) => total + ancho, 0) - ANCHO_UTIL;
    if (sobra > 0) {
      const holgura = anchos.reduce(
        (total, ancho, indice) =>
          total + Math.max(0, ancho - (minimos[indice] ?? 0)),
        0,
      );
      if (holgura > 0) {
        return anchos.map(
          (ancho, indice) =>
            ancho -
            (Math.max(0, ancho - (minimos[indice] ?? 0)) / holgura) * sobra,
        );
      }
    }
    return anchos;
  };

  /** Desplazamiento horizontal de una línea según la alineación de su columna. */
  const xAlineado = (
    columna: ColumnaPdf,
    x: number,
    ancho: number,
    texto: string,
    tamano: number,
    negrita: boolean,
  ): number => {
    if (columna.alineacion === "derecha") {
      return x + ancho - PADDING - anchoTexto(texto, tamano, negrita);
    }
    if (columna.alineacion === "centro") {
      return x + Math.max(0, (ancho - anchoTexto(texto, tamano, negrita)) / 2);
    }
    return x + PADDING;
  };

  const altoCabecera = (
    columnas: readonly ColumnaPdf[],
    anchos: readonly number[],
  ): number => {
    let maximo = 1;
    columnas.forEach((columna, indice) => {
      const renglones = partirTexto(
        limpiar(columna.titulo),
        (anchos[indice] ?? 0) - PADDING * 2,
        TAM_CABECERA,
        true,
      ).length;
      if (renglones > maximo) maximo = renglones;
    });
    return maximo * ALTO_LINEA + 5;
  };

  const dibujarCabeceraTabla = (
    columnas: readonly ColumnaPdf[],
    anchos: readonly number[],
  ): void => {
    const alto = altoCabecera(columnas, anchos);
    if (y - alto < LIMITE_INFERIOR) {
      nuevaPagina();
    }

    let x = MARGEN;
    columnas.forEach((columna, indice) => {
      const ancho = anchos[indice] ?? 0;
      const renglones = partirTexto(
        limpiar(columna.titulo),
        ancho - PADDING * 2,
        TAM_CABECERA,
        true,
      );
      renglones.forEach((renglon, numero) => {
        escribir(
          xAlineado(columna, x, ancho, renglon, TAM_CABECERA, true),
          y - TAM_CABECERA - numero * ALTO_LINEA,
          renglon,
          TAM_CABECERA,
          true,
        );
      });
      x += ancho;
    });

    y -= alto;
    linea(y);
  };

  /** Prosa: párrafos con viñeta y sangría francesa, sin tabla de una columna. */
  const dibujarProsa = (
    parrafos: readonly (string | number | null | undefined)[],
  ): void => {
    const anchoTexto_ = ANCHO_UTIL;
    const SANGRIA = 10;

    for (const parrafo of parrafos) {
      const texto = aTexto(parrafo);
      const lineas = texto.split(/\r?\n/);

      for (const lineaTexto of lineas) {
        if (lineaTexto.trim() === "") {
          y -= ALTO_LINEA / 2;
          continue;
        }

        const esVineta = PATRON_VINETA.test(lineaTexto);
        const cuerpo = esVineta
          ? lineaTexto.replace(PATRON_VINETA, "")
          : lineaTexto;
        const primera = esVineta ? "- " : "";
        const disponible = anchoTexto_ - (esVineta ? SANGRIA : 0);
        const renglones = partirTexto(
          limpiar(primera + cuerpo),
          disponible,
          TAM_CELDA,
        );

        renglones.forEach((renglon, numero) => {
          asegurar(ALTO_LINEA);
          escribir(
            MARGEN + (esVineta ? SANGRIA : 0),
            y - TAM_CELDA,
            renglon,
            TAM_CELDA,
            false,
          );
          y -= ALTO_LINEA;
          void numero;
        });
      }
      y -= 3;
    }
  };

  const dibujarTabla = (tabla: TablaPdf): void => {
    // Un bloque de prosa es el caso de la mensajería y el análisis del caso:
    // antes salía como tabla de una columna con cabecera «Detalle» repetida.
    if (tabla.prosa) {
      if (tabla.titulo) {
        for (const renglon of partirTexto(
          limpiar(tabla.titulo),
          ANCHO_UTIL,
          TAM_SECCION,
          true,
        )) {
          asegurar(14);
          escribir(MARGEN, y, renglon, TAM_SECCION, true);
          y -= 13;
        }
      }
      dibujarProsa(tabla.prosa);
      y -= 8;
      return;
    }

    const filas = tabla.filas ?? [];
    // Si no se declaran columnas pero hay filas, se infiere una columna por
    // cada celda de la fila más ancha; así una tabla de "detalle" no se pierde.
    const columnas =
      tabla.columnas && tabla.columnas.length > 0
        ? tabla.columnas
        : Array.from(
            {
              length: filas.reduce(
                (max, fila) => Math.max(max, fila.length),
                0,
              ),
            },
            () => ({ titulo: "" }),
          );

    if (tabla.titulo) {
      for (const renglon of partirTexto(
        limpiar(tabla.titulo),
        ANCHO_UTIL,
        TAM_SECCION,
        true,
      )) {
        asegurar(14);
        escribir(MARGEN, y, renglon, TAM_SECCION, true);
        y -= 13;
      }
      tablaEnCurso = tabla.titulo;
    }

    if (columnas.length === 0 || filas.length === 0) {
      asegurar(ALTO_LINEA);
      escribir(MARGEN, y, "Sin registros", TAM_CELDA, false);
      y -= ALTO_LINEA + 8;
      tablaEnCurso = null;
      return;
    }

    const anchos = anchosDe(columnas, filas);
    // Cabecera sólo si hay algún título; las columnas inferidas van sin ella.
    const conCabecera = columnas.some(
      (columna) => columna.titulo.trim().length > 0,
    );
    if (conCabecera) {
      dibujarCabeceraTabla(columnas, anchos);
    }

    let dibujadas = 0;

    for (const fila of filas) {
      const celdas = columnas.map((_, indice) =>
        partirTexto(
          limpiar(aTexto(fila[indice])),
          (anchos[indice] ?? 0) - PADDING * 2,
          TAM_CELDA,
        ),
      );

      // Una fila que se queda vacía tras normalizar sólo añadiría filetes
      // sueltos a la hoja; se omite.
      if (celdas.every((renglones) => renglones.every((r) => r === ""))) {
        continue;
      }

      let total = 1;
      for (const renglones of celdas) {
        if (renglones.length > total) total = renglones.length;
      }

      let consumidas = 0;
      while (consumidas < total) {
        // Cuántas líneas de esta fila caben en lo que queda de página.
        const disponibles = Math.floor((y - LIMITE_INFERIOR - 4) / ALTO_LINEA);

        if (disponibles <= 0) {
          nuevaPagina();
          if (conCabecera) dibujarCabeceraTabla(columnas, anchos);
          continue;
        }

        const tramo = Math.min(total - consumidas, disponibles);

        let x = MARGEN;
        celdas.forEach((renglones, indice) => {
          const columna = columnas[indice];
          const ancho = anchos[indice] ?? 0;
          for (let k = 0; k < tramo; k += 1) {
            const renglon = renglones[consumidas + k] ?? "";
            escribir(
              xAlineado(columna, x, ancho, renglon, TAM_CELDA, false),
              y - TAM_CELDA - k * ALTO_LINEA,
              renglon,
              TAM_CELDA,
              false,
            );
          }
          x += ancho;
        });

        y -= tramo * ALTO_LINEA;
        consumidas += tramo;

        if (consumidas < total) {
          nuevaPagina();
          if (conCabecera) dibujarCabeceraTabla(columnas, anchos);
        }
      }

      y -= 4;
      linea(y);
      dibujadas += 1;
    }

    if (dibujadas === 0) {
      asegurar(ALTO_LINEA);
      escribir(MARGEN, y, "Sin registros", TAM_CELDA, false);
      y -= ALTO_LINEA + 8;
    }

    y -= 12;
    tablaEnCurso = null;
  };

  abrirPrimera();
  for (const tabla of doc.tablas) dibujarTabla(tabla);
  cerrarPagina();

  if (paginas.length === 0) paginas.push("");

  // Pie: se estampa al final porque necesita el total de páginas y el recuento
  // de caracteres no representados, ambos conocidos sólo tras dibujar el cuerpo.
  const notaPerdidos =
    perdidos > 0
      ? `${perdidos} ${perdidos === 1 ? "carácter" : "caracteres"} no ${
          perdidos === 1 ? "representado" : "representados"
        } en el PDF`
      : null;

  const total = paginas.length;
  const conPie = paginas.map((contenido, indice) => {
    const yPie = MARGEN - 6;
    const yFilete = MARGEN - 12;
    let pie = opLinea(MARGEN, yFilete, ANCHO_PAGINA - MARGEN, yFilete);

    let renglon = yPie;
    for (const lineaPie of doc.pie ?? []) {
      pie += opTexto(MARGEN, renglon, limpiar(lineaPie), TAM_PIE, false);
      renglon -= 9;
    }
    if (notaPerdidos) {
      pie += opTexto(
        MARGEN,
        renglon,
        limpiar(notaPerdidos),
        TAM_PIE - 0.5,
        false,
      );
    }

    const numeracion = `Página ${indice + 1} de ${total}`;
    pie += opTexto(
      ANCHO_PAGINA - MARGEN - anchoTexto(numeracion, TAM_PIE),
      yPie,
      numeracion,
      TAM_PIE,
      false,
    );

    return contenido + pie;
  });

  const objetos: string[] = [];
  const kids: string[] = [];

  objetos[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objetos[3] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objetos[4] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  conPie.forEach((contenido, indice) => {
    const numeroContenido = 5 + indice * 2;
    const numeroPagina = 6 + indice * 2;
    objetos[numeroContenido] =
      `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`;
    objetos[numeroPagina] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO_PAGINA} ${ALTO_PAGINA}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${numeroContenido} 0 R >>`;
    kids.push(`${numeroPagina} 0 R`);
  });

  objetos[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${total} >>`;

  const numeroInfo = 5 + total * 2;
  const metadatos = [
    `<< /Title (${escapar(limpiar(doc.titulo))})`,
    `/Author (${escapar(limpiar(doc.autor ?? "AVISA"))})`,
    "/Producer (AVISA)",
    `/CreationDate (${fechaPdf(generadoEn)})`,
    ">>",
  ].join(" ");
  objetos[numeroInfo] = metadatos;

  const maximo = numeroInfo;
  const desplazamientos: number[] = new Array(maximo + 1).fill(0);

  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  for (let numero = 1; numero <= maximo; numero += 1) {
    desplazamientos[numero] = pdf.length;
    pdf += `${numero} 0 obj\n${objetos[numero] ?? ""}\nendobj\n`;
  }

  const inicioXref = pdf.length;
  pdf += `xref\n0 ${maximo + 1}\n0000000000 65535 f \n`;
  for (let numero = 1; numero <= maximo; numero += 1) {
    pdf += `${String(desplazamientos[numero] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maximo + 1} /Root 1 0 R /Info ${numeroInfo} 0 R >>\nstartxref\n${inicioXref}\n%%EOF`;

  return codificarLatin1(pdf);
}
