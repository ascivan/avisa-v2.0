/**
 * Helpers puros del dashboard analítico de pesca mayorista.
 *
 * Se separan del repositorio (`lib/db/repos/pesca.ts`) para poder probarlos con
 * el runner de Node sin cargar Next ni la conexión a la base. El repositorio
 * envuelve `parsearConsultaPescaDashboard` para traducir `ErrorConsultaPesca`
 * a `ApiError`.
 */

export type ConsultaPescaDashboard = {
  desde?: string;
  hasta?: string;
  regiones?: string[];
  tipos?: string[];
  especies?: string[];
  limiteEspecies?: number;
};

export class ErrorConsultaPesca extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "ErrorConsultaPesca";
    this.status = status;
    this.code = code;
  }
}

export const ORDEN_TIPOS = [
  "Pescados",
  "Moluscos",
  "Crustáceos",
  "Equinodermos",
  "Algas",
  "Ovas de Pescado",
  "Otras especies",
] as const;

const CLASIFICACIONES_PESCA: Record<string, string> = {
  pescados: "Pescados",
  moluscos: "Moluscos",
  crustaceos: "Crustáceos",
  equinodermos: "Equinodermos",
  algas: "Algas",
  "ovas de pescado": "Ovas de Pescado",
  "otras especies": "Otras especies",
};

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Normaliza un texto para comparar sin tildes, mayúsculas ni espacios dobles. */
export function normalizarTextoPesca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Clasificación canónica del reporte; `null` si no se reconoce. */
export function normalizarClasificacionPesca(
  valor: string | null | undefined,
): string | null {
  if (!valor) return null;
  return CLASIFICACIONES_PESCA[normalizarTextoPesca(valor)] ?? null;
}

/** `2026-12-24` → `202612` (clave de mes comparable). */
export function mesDeFecha(fecha: string): number {
  const [anio, mes] = fecha.split("-").map(Number);
  return anio * 100 + mes;
}

/** Primer o último día de un mes como `YYYY-MM-DD`. */
export function fechaDeMes(anio: number, mes: number, fin = false): string {
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(
    fin ? ultimo : 1,
  ).padStart(2, "0")}`;
}

export function normalizarListaPesca(
  valores: readonly string[] | undefined,
): string[] | null {
  if (!valores || valores.length === 0) return null;
  return [
    ...new Set(
      valores.map((valor) => normalizarTextoPesca(valor)).filter(Boolean),
    ),
  ];
}

export function normalizarTiposPesca(
  valores: readonly string[] | undefined,
): string[] | null {
  if (!valores || valores.length === 0) return null;
  const normalizados = valores.map(
    (valor) => normalizarClasificacionPesca(valor) ?? valor,
  );
  return normalizarListaPesca(normalizados);
}

function validarFechaPesca(valor: string, parametro: string): string {
  if (!FECHA_ISO.test(valor)) {
    throw new ErrorConsultaPesca(
      422,
      `El parámetro ${parametro} debe tener el formato aaaa-mm-dd.`,
      "FECHA_INVALIDA",
    );
  }
  return valor;
}

function listaParametros(
  params: URLSearchParams,
  claves: readonly string[],
): string[] {
  const valores: string[] = [];
  for (const clave of claves) {
    for (const valor of params.getAll(clave)) {
      for (const parte of valor.split(",")) {
        const limpio = parte.trim();
        if (limpio) valores.push(limpio);
      }
    }
  }
  return [...new Set(valores)];
}

/** Lee y valida la query de `GET /api/v1/pesca/dashboard`. */
export function parsearConsultaPescaDashboard(
  params: URLSearchParams,
): ConsultaPescaDashboard {
  const desdeCrudo = params.get("desde")?.trim() || null;
  const hastaCrudo = params.get("hasta")?.trim() || null;
  const desde = desdeCrudo ? validarFechaPesca(desdeCrudo, "desde") : undefined;
  const hasta = hastaCrudo ? validarFechaPesca(hastaCrudo, "hasta") : undefined;
  if (desde && hasta && hasta < desde) {
    throw new ErrorConsultaPesca(
      422,
      "La fecha «hasta» no puede ser anterior a «desde».",
      "RANGO_INVALIDO",
    );
  }

  const limiteCrudo = params.get("limiteEspecies")?.trim();
  let limiteEspecies: number | undefined;
  if (limiteCrudo) {
    const numero = Number(limiteCrudo);
    if (!Number.isInteger(numero) || numero < 1 || numero > 500) {
      throw new ErrorConsultaPesca(
        422,
        "limiteEspecies debe ser un entero entre 1 y 500.",
        "LIMITE_INVALIDO",
      );
    }
    limiteEspecies = numero;
  }

  return {
    desde,
    hasta,
    regiones: listaParametros(params, ["regiones", "region"]),
    tipos: listaParametros(params, ["tipos", "tipo"]),
    especies: listaParametros(params, ["especies", "especie"]),
    limiteEspecies,
  };
}
