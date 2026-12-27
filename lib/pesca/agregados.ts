import type { FilaMayorista } from "./xlsx.ts";

/**
 * Agregado mensual de pesca mayorista por departamento y especie.
 *
 * El reporte original trae una fila por mercado, día y especie. Para el mapa
 * territorial se resume a `(departamento, especie, año, mes)`:
 *
 *   · `volumenKg`                 suma de `Volumen_kg`.
 *   · `precioPromPonderado`       media de `Precio_prom` ponderada por volumen.
 *   · `precioPromSimple`          media aritmética de `Precio_prom` (respaldo).
 *   · `precioMin` / `precioMax`   extremos observados.
 *   · `diasConDato`               días distintos con registro (máscara de 31 bits).
 *   · `ultimoDia`                 fecha más reciente del grupo (origen del dato).
 *
 * Las filas «Sin actividad» son marcadores de mercado sin operación (volumen y
 * precios en 0): se descartan para que no aparezcan como una especie más.
 */

export type AgregadoMensual = {
  departamento: string;
  codigoDepartamento: string | null;
  regionUbigeo: string | null;
  especie: string;
  clasificacion: string | null;
  ambito: string | null;
  anio: number;
  mes: number;
  volumenKg: number;
  precioPromPonderado: number | null;
  precioPromSimple: number | null;
  precioMin: number | null;
  precioMax: number | null;
  registros: number;
  diasConDato: number;
  /** Fecha más reciente del grupo, `YYYY-MM-DD`. */
  ultimoDia: string;
};

export type AgregadoMercadoMensual = {
  departamento: string;
  codigoDepartamento: string | null;
  regionUbigeo: string | null;
  mercado: string;
  lugarProcedencia: string | null;
  especie: string;
  clasificacion: string | null;
  ambito: string | null;
  anio: number;
  mes: number;
  volumenKg: number;
  precioPromPonderado: number | null;
  precioPromSimple: number | null;
  precioMin: number | null;
  precioMax: number | null;
  registros: number;
  diasConDato: number;
  /** Fecha más reciente del grupo, `YYYY-MM-DD`. */
  ultimoDia: string;
};

export type ResumenAgregado = {
  filasAceptadas: number;
  filasDescartadas: number;
  grupos: number;
  gruposMercado: number;
  meses: number;
  mesMin: string | null;
  mesMax: string | null;
  origenDia: string | null;
};

type Acumulado = {
  departamento: string;
  codigoDepartamento: string | null;
  mercado: string | null;
  lugarProcedencia: string | null;
  especie: string;
  clasificacion: string | null;
  ambito: string | null;
  anio: number;
  mes: number;
  volumenKg: number;
  pesoPrecio: number;
  pesoVolumen: number;
  precioSimpleSuma: number;
  precioSimpleCuenta: number;
  precioMin: number | null;
  precioMax: number | null;
  registros: number;
  diasMask: number;
  ultimoDia: number;
};

/** Normaliza un nombre para comparar sin tildes, mayúsculas ni espacios dobles. */
export function normalizarNombre(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function limpiarTexto(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

function normalizarAmbito(ambito: string | null): string | null {
  if (!ambito) return null;
  const limpio = limpiarTexto(ambito);
  if (limpio === "") return null;
  const clave = normalizarNombre(limpio);
  if (clave === "sin actividad") return null;
  if (clave === "continental") return "Continental";
  if (clave === "maritimo") return "Maritimo";
  return limpio;
}

function esSinActividad(fila: FilaMayorista): boolean {
  return (
    normalizarNombre(fila.especie) === "sin actividad" ||
    normalizarNombre(fila.ambito ?? "") === "sin actividad"
  );
}

function claveDe(
  departamento: string,
  especie: string,
  anio: number,
  mes: number,
): string {
  return `${departamento}\u0000${especie}\u0000${anio}\u0000${mes}`;
}

function claveMercadoDe(
  departamento: string,
  mercado: string,
  especie: string,
  anio: number,
  mes: number,
): string {
  return `${departamento}\u0000${mercado}\u0000${especie}\u0000${anio}\u0000${mes}`;
}

function contarBits(mascara: number): number {
  let n = mascara >>> 0;
  let cuenta = 0;
  while (n > 0) {
    n &= n - 1;
    cuenta += 1;
  }
  return cuenta;
}

function fechaDeEntero(valor: number): string {
  const anio = Math.floor(valor / 10_000);
  const mes = Math.floor((valor % 10_000) / 100);
  const dia = valor % 100;
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function crearAcumulado(
  fila: FilaMayorista,
  departamento: string,
  especie: string,
  mercado: string | null,
  lugarProcedencia: string | null,
): Acumulado {
  return {
    departamento,
    codigoDepartamento: fila.codigoDepartamento
      ? limpiarTexto(fila.codigoDepartamento)
      : null,
    mercado,
    lugarProcedencia,
    especie,
    clasificacion: fila.clasificacion
      ? limpiarTexto(fila.clasificacion)
      : null,
    ambito: normalizarAmbito(fila.ambito),
    anio: fila.anio,
    mes: fila.mes,
    volumenKg: 0,
    pesoPrecio: 0,
    pesoVolumen: 0,
    precioSimpleSuma: 0,
    precioSimpleCuenta: 0,
    precioMin: null,
    precioMax: null,
    registros: 0,
    diasMask: 0,
    ultimoDia: 0,
  };
}

function acumularEn(
  acumulado: Acumulado,
  fila: FilaMayorista,
  volumen: number,
  precio: number | null,
): void {
  acumulado.volumenKg += volumen;
  if (precio !== null) {
    if (volumen > 0) {
      acumulado.pesoPrecio += precio * volumen;
      acumulado.pesoVolumen += volumen;
    }
    acumulado.precioSimpleSuma += precio;
    acumulado.precioSimpleCuenta += 1;
  }

  if (fila.precioMin !== null && Number.isFinite(fila.precioMin) && fila.precioMin > 0) {
    acumulado.precioMin =
      acumulado.precioMin === null
        ? fila.precioMin
        : Math.min(acumulado.precioMin, fila.precioMin);
  }
  if (fila.precioMax !== null && Number.isFinite(fila.precioMax) && fila.precioMax > 0) {
    acumulado.precioMax =
      acumulado.precioMax === null
        ? fila.precioMax
        : Math.max(acumulado.precioMax, fila.precioMax);
  }

  acumulado.registros += 1;
  acumulado.diasMask |= 1 << (fila.dia - 1);
  const fecha = fila.anio * 10_000 + fila.mes * 100 + fila.dia;
  if (fecha > acumulado.ultimoDia) acumulado.ultimoDia = fecha;

  if (!acumulado.clasificacion && fila.clasificacion) {
    acumulado.clasificacion = limpiarTexto(fila.clasificacion);
  }
  if (!acumulado.ambito) {
    acumulado.ambito = normalizarAmbito(fila.ambito);
  }
  if (!acumulado.codigoDepartamento && fila.codigoDepartamento) {
    acumulado.codigoDepartamento = limpiarTexto(fila.codigoDepartamento);
  }
  if (!acumulado.lugarProcedencia && fila.lugarProcedencia) {
    acumulado.lugarProcedencia = limpiarTexto(fila.lugarProcedencia);
  }
}

function preciosDe(acumulado: Acumulado): {
  precioPromPonderado: number | null;
  precioPromSimple: number | null;
} {
  const precioPromPonderado =
    acumulado.pesoVolumen > 0
      ? acumulado.pesoPrecio / acumulado.pesoVolumen
      : acumulado.precioSimpleCuenta > 0
        ? acumulado.precioSimpleSuma / acumulado.precioSimpleCuenta
        : null;
  const precioPromSimple =
    acumulado.precioSimpleCuenta > 0
      ? acumulado.precioSimpleSuma / acumulado.precioSimpleCuenta
      : null;
  return { precioPromPonderado, precioPromSimple };
}

export class AcumuladorMayorista {
  private readonly grupos = new Map<string, Acumulado>();
  private readonly gruposMercado = new Map<string, Acumulado>();
  private aceptadas = 0;
  private descartadas = 0;

  /** Devuelve `true` si la fila entró al agregado. */
  agregar(fila: FilaMayorista): boolean {
    if (esSinActividad(fila)) {
      this.descartadas += 1;
      return false;
    }

    const departamento = limpiarTexto(fila.departamento);
    const especie = limpiarTexto(fila.especie);
    if (!departamento || !especie) {
      this.descartadas += 1;
      return false;
    }

    const volumen =
      fila.volumenKg !== null && Number.isFinite(fila.volumenKg) && fila.volumenKg > 0
        ? fila.volumenKg
        : 0;
    const precio =
      fila.precioProm !== null &&
      Number.isFinite(fila.precioProm) &&
      fila.precioProm > 0
        ? fila.precioProm
        : null;

    const clave = claveDe(departamento, especie, fila.anio, fila.mes);
    let acumulado = this.grupos.get(clave);
    if (!acumulado) {
      acumulado = crearAcumulado(fila, departamento, especie, null, null);
      this.grupos.set(clave, acumulado);
    }
    acumularEn(acumulado, fila, volumen, precio);

    const mercado = fila.mercado ? limpiarTexto(fila.mercado) : null;
    if (mercado) {
      const claveMercado = claveMercadoDe(
        departamento,
        mercado,
        especie,
        fila.anio,
        fila.mes,
      );
      let acumuladoMercado = this.gruposMercado.get(claveMercado);
      if (!acumuladoMercado) {
        acumuladoMercado = crearAcumulado(
          fila,
          departamento,
          especie,
          mercado,
          fila.lugarProcedencia ? limpiarTexto(fila.lugarProcedencia) : null,
        );
        this.gruposMercado.set(claveMercado, acumuladoMercado);
      }
      acumularEn(acumuladoMercado, fila, volumen, precio);
    }

    this.aceptadas += 1;
    return true;
  }

  resultado(): AgregadoMensual[] {
    const salida: AgregadoMensual[] = [];
    for (const acumulado of this.grupos.values()) {
      const { precioPromPonderado, precioPromSimple } = preciosDe(acumulado);

      salida.push({
        departamento: acumulado.departamento,
        codigoDepartamento: acumulado.codigoDepartamento,
        regionUbigeo: null,
        especie: acumulado.especie,
        clasificacion: acumulado.clasificacion,
        ambito: acumulado.ambito,
        anio: acumulado.anio,
        mes: acumulado.mes,
        volumenKg: redondear(acumulado.volumenKg, 3),
        precioPromPonderado:
          precioPromPonderado === null ? null : redondear(precioPromPonderado, 4),
        precioPromSimple:
          precioPromSimple === null ? null : redondear(precioPromSimple, 4),
        precioMin: acumulado.precioMin,
        precioMax: acumulado.precioMax,
        registros: acumulado.registros,
        diasConDato: contarBits(acumulado.diasMask),
        ultimoDia: fechaDeEntero(acumulado.ultimoDia),
      });
    }

    salida.sort(
      (a, b) =>
        a.anio - b.anio ||
        a.mes - b.mes ||
        a.departamento.localeCompare(b.departamento, "es") ||
        a.especie.localeCompare(b.especie, "es"),
    );
    return salida;
  }

  /** Agregado por `(departamento, mercado, especie, año, mes)`. */
  resultadoMercado(): AgregadoMercadoMensual[] {
    const salida: AgregadoMercadoMensual[] = [];
    for (const acumulado of this.gruposMercado.values()) {
      if (!acumulado.mercado) continue;
      const { precioPromPonderado, precioPromSimple } = preciosDe(acumulado);

      salida.push({
        departamento: acumulado.departamento,
        codigoDepartamento: acumulado.codigoDepartamento,
        regionUbigeo: null,
        mercado: acumulado.mercado,
        lugarProcedencia: acumulado.lugarProcedencia,
        especie: acumulado.especie,
        clasificacion: acumulado.clasificacion,
        ambito: acumulado.ambito,
        anio: acumulado.anio,
        mes: acumulado.mes,
        volumenKg: redondear(acumulado.volumenKg, 3),
        precioPromPonderado:
          precioPromPonderado === null ? null : redondear(precioPromPonderado, 4),
        precioPromSimple:
          precioPromSimple === null ? null : redondear(precioPromSimple, 4),
        precioMin: acumulado.precioMin,
        precioMax: acumulado.precioMax,
        registros: acumulado.registros,
        diasConDato: contarBits(acumulado.diasMask),
        ultimoDia: fechaDeEntero(acumulado.ultimoDia),
      });
    }

    salida.sort(
      (a, b) =>
        a.anio - b.anio ||
        a.mes - b.mes ||
        a.departamento.localeCompare(b.departamento, "es") ||
        a.mercado.localeCompare(b.mercado, "es") ||
        a.especie.localeCompare(b.especie, "es"),
    );
    return salida;
  }

  resumen(): ResumenAgregado {
    const agregados = this.resultado();
    let mesMin: string | null = null;
    let mesMax: string | null = null;
    let origenDia: string | null = null;
    const meses = new Set<string>();

    for (const item of agregados) {
      const mes = `${String(item.anio).padStart(4, "0")}-${String(item.mes).padStart(2, "0")}`;
      meses.add(mes);
      if (mesMin === null || mes < mesMin) mesMin = mes;
      if (mesMax === null || mes > mesMax) mesMax = mes;
      if (origenDia === null || item.ultimoDia > origenDia) origenDia = item.ultimoDia;
    }

    return {
      filasAceptadas: this.aceptadas,
      filasDescartadas: this.descartadas,
      grupos: agregados.length,
      gruposMercado: this.gruposMercado.size,
      meses: meses.size,
      mesMin,
      mesMax,
      origenDia,
    };
  }
}

function redondear(valor: number, decimales: number): number {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}

/** Mapa de nombre normalizado de región → ubigeo INEI de dos dígitos. */
export type MapaRegiones = ReadonlyMap<string, string>;

/**
 * Resuelve el ubigeo de región de un departamento del reporte. Si no hay
 * coincidencia devuelve `null`: no se inventa un código.
 */
export function ubigeoDeDepartamento(
  departamento: string,
  mapa: MapaRegiones,
): string | null {
  return mapa.get(normalizarNombre(departamento)) ?? null;
}

/**
 * Mapa de respaldo con los trece departamentos que trae el reporte. Se usa
 * sólo cuando no hay conexión a la base (por ejemplo, una lectura en seco).
 */
export const REGIONES_PESCA_FALLBACK: MapaRegiones = new Map([
  ["amazonas", "01"],
  ["ancash", "02"],
  ["apurimac", "03"],
  ["arequipa", "04"],
  ["ayacucho", "05"],
  ["cajamarca", "06"],
  ["callao", "07"],
  ["cusco", "08"],
  ["huancavelica", "09"],
  ["huanuco", "10"],
  ["ica", "11"],
  ["junin", "12"],
  ["la libertad", "13"],
  ["lambayeque", "14"],
  ["lima", "15"],
  ["loreto", "16"],
  ["madre de dios", "17"],
  ["moquegua", "18"],
  ["pasco", "19"],
  ["piura", "20"],
  ["puno", "21"],
  ["san martin", "22"],
  ["tacna", "23"],
  ["tumbes", "24"],
  ["ucayali", "25"],
]);
