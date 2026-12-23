/**
 * Compromisos · bandeja de validación: contrato de
 * `GET /api/v1/commitments/validacion` y transformaciones puras.
 *
 * La API devuelve los compromisos con su estado de validación y el límite de
 * 24 h. Aquí se normaliza el sobre, se calcula «fuera de plazo» con el reloj
 * del cliente (para que la etiqueta no quede congelada si la pantalla sigue
 * abierta) y se arma la etiqueta «Por validar · fuera de plazo».
 */

import { esRegistro, leer, lista, numero, texto } from '../../dominio/mapeo';

export type EstadoValidacion = 'PENDIENTE' | 'VALIDADO' | 'OBSERVADO';

export type ValidacionItem = {
  id: string;
  codigo: string;
  accion: string;
  casoCodigo: string | null;
  casoTitulo: string | null;
  unidadId: number | null;
  unidadSiglas: string | null;
  unidadNombre: string | null;
  fechaInicio: string | null;
  fechaVencimiento: string | null;
  estadoCompromiso: string | null;
  registradoEn: string | null;
  validacionEstado: EstadoValidacion;
  validacionLimite: string | null;
  validacionRespondidaEn: string | null;
  validacionResultado: string | null;
  validacionObservacion: string | null;
  validacionUsuarioId: string | null;
  validacionUsuarioNombre: string | null;
  fueraDePlazo: boolean;
  etiquetaEstado: string;
};

export type ValidacionUnidad = {
  id: number;
  siglas: string;
  nombre: string;
};

export type ValidacionConteos = {
  pendientes: number;
  fueraDePlazo: number;
  validadas: number;
  observadas: number;
};

export type ValidacionLista = {
  elementos: ValidacionItem[];
  total: number;
  pagina: number;
  tamanoPagina: number;
  conteos: ValidacionConteos;
  unidades: ValidacionUnidad[];
  generadoEn: string;
};

function entero(valor: unknown): number {
  const numerico = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numerico) ? Math.trunc(numerico) : 0;
}

function booleanoTolerante(valor: unknown): boolean {
  return (
    valor === true ||
    valor === 1 ||
    valor === '1' ||
    valor === 'true' ||
    valor === 'si' ||
    valor === 'sí'
  );
}

function isoTexto(valor: unknown): string | null {
  if (typeof valor === 'string' && valor.trim()) return valor.trim();
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) return valor.toISOString();
  return null;
}

function raiz(bruto: unknown): Record<string, unknown> {
  if (!esRegistro(bruto)) return {};
  const envuelto = leer(bruto, ['data']);
  return esRegistro(envuelto) ? envuelto : bruto;
}

export function estadoValidacionDe(valor: string | null): EstadoValidacion {
  const limpio = (valor ?? '').trim().toUpperCase();
  if (limpio === 'VALIDADO' || limpio === 'OBSERVADO') return limpio;
  return 'PENDIENTE';
}

export function etiquetaEstadoValidacion(
  estado: EstadoValidacion,
  fueraDePlazo: boolean,
): string {
  if (estado === 'PENDIENTE') {
    return fueraDePlazo ? 'Por validar · fuera de plazo' : 'Por validar';
  }
  if (estado === 'VALIDADO') return 'Validado';
  return 'Observado';
}

/** `true` si el límite de 24 h ya pasó respecto de `ahora`. */
export function esFueraDePlazo(limite: string | null, ahora: Date = new Date()): boolean {
  if (!limite) return false;
  const fecha = new Date(limite);
  if (Number.isNaN(fecha.getTime())) return false;
  return fecha.getTime() < ahora.getTime();
}

/** Texto legible del plazo restante o vencido. */
export function textoPlazo(limite: string | null, ahora: Date = new Date()): string {
  if (!limite) return '—';
  const fecha = new Date(limite);
  if (Number.isNaN(fecha.getTime())) return '—';

  const diferencia = fecha.getTime() - ahora.getTime();
  const absoluto = Math.abs(diferencia);
  const horas = Math.floor(absoluto / 3_600_000);
  const minutos = Math.floor((absoluto % 3_600_000) / 60_000);
  const dias = Math.floor(horas / 24);

  if (diferencia < 0) {
    if (dias >= 1) return `Vencido hace ${dias} d`;
    return `Vencido hace ${horas} h ${minutos} min`;
  }
  if (dias >= 1) return `Quedan ${dias} d`;
  return `Quedan ${horas} h ${minutos} min`;
}

export function aValidacionItem(bruto: unknown, ahora: Date = new Date()): ValidacionItem {
  const registro = esRegistro(bruto) ? bruto : {};
  const estado = estadoValidacionDe(texto(registro, ['validacionEstado', 'validacion_estado']));
  const limite = isoTexto(leer(registro, ['validacionLimite', 'validacion_limite']));
  const fueraApi = booleanoTolerante(leer(registro, ['fueraDePlazo', 'fuera_de_plazo']));
  const fueraDePlazo =
    estado === 'PENDIENTE' && (limite ? esFueraDePlazo(limite, ahora) : fueraApi);
  const unidadIdNumero = numero(registro, ['unidadId', 'unidad_id']);

  return {
    id: texto(registro, ['id']) ?? '',
    codigo: texto(registro, ['codigo', 'codigoCompromiso', 'codigo_compromiso']) ?? '—',
    accion: texto(registro, ['accion', 'accionCompromiso', 'accion_compromiso']) ?? '',
    casoCodigo: texto(registro, ['casoCodigo', 'caso_codigo']),
    casoTitulo: texto(registro, ['casoTitulo', 'caso_titulo']),
    unidadId: unidadIdNumero === null ? null : entero(unidadIdNumero),
    unidadSiglas: texto(registro, ['unidadSiglas', 'unidad_siglas']),
    unidadNombre: texto(registro, ['unidadNombre', 'unidad_nombre']),
    fechaInicio: texto(registro, ['fechaInicio', 'fecha_inicio']),
    fechaVencimiento: texto(registro, ['fechaVencimiento', 'fecha_vencimiento']),
    estadoCompromiso: texto(registro, ['estadoCompromiso', 'estado_compromiso']),
    registradoEn: isoTexto(
      leer(registro, ['registradoEn', 'registrado_en', 'createdAt', 'created_at']),
    ),
    validacionEstado: estado,
    validacionLimite: limite,
    validacionRespondidaEn: isoTexto(
      leer(registro, ['validacionRespondidaEn', 'validacion_respondida_en']),
    ),
    validacionResultado: texto(registro, ['validacionResultado', 'validacion_resultado']),
    validacionObservacion: texto(registro, ['validacionObservacion', 'validacion_observacion']),
    validacionUsuarioId: texto(registro, ['validacionUsuarioId', 'validacion_usuario_id']),
    validacionUsuarioNombre: texto(registro, [
      'validacionUsuarioNombre',
      'validacion_usuario_nombre',
    ]),
    fueraDePlazo,
    etiquetaEstado: etiquetaEstadoValidacion(estado, fueraDePlazo),
  };
}

export function aValidacionLista(bruto: unknown, ahora: Date = new Date()): ValidacionLista {
  const datos = raiz(bruto);
  const elementos = lista(datos, ['elementos', 'items']).map((item) =>
    aValidacionItem(item, ahora),
  );

  const conteosCrudo = leer(datos, ['conteos']);
  const conteos = esRegistro(conteosCrudo) ? conteosCrudo : {};

  const unidades: ValidacionUnidad[] = lista(datos, ['unidades']).map((fila) => {
    const registro = esRegistro(fila) ? fila : {};
    return {
      id: entero(numero(registro, ['id'])),
      siglas: texto(registro, ['siglas']) ?? '—',
      nombre: texto(registro, ['nombre']) ?? '',
    };
  });

  const pagina = entero(numero(datos, ['pagina', 'page'])) || 1;
  const tamanoPagina = entero(numero(datos, ['tamanoPagina', 'pageSize'])) || 25;

  return {
    elementos,
    total: entero(numero(datos, ['total'])) || elementos.length,
    pagina,
    tamanoPagina,
    conteos: {
      pendientes: entero(numero(conteos, ['pendientes'])),
      fueraDePlazo: entero(numero(conteos, ['fueraDePlazo', 'fuera_de_plazo'])),
      validadas: entero(numero(conteos, ['validadas'])),
      observadas: entero(numero(conteos, ['observadas'])),
    },
    unidades,
    generadoEn: texto(datos, ['generadoEn', 'generatedAt', 'generated_at']) ?? '',
  };
}
