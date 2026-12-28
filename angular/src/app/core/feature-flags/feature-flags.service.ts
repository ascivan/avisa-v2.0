import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { booleano, esRegistro, leer, texto } from '../../dominio/mapeo';
import { urlApi } from '../config/entorno';
import { aErrorApi } from '../http/errores';

/**
 * Interruptor de funcionalidad (`core.feature_flags`).
 *
 * La SPA lee `GET /api/v1/feature-flags` y degrada las extensiones internas
 * cuando el backend las desactiva. Si el endpoint no está disponible se asume
 * activo para no romper el núcleo; el error queda expuesto para mostrarlo.
 *
 * El backend usa claves cortas (`ia_chat`, `sensemaking`, `escalamientos`…).
 * Los códigos del contrato (`compromisos.ia`, `compromisos.sensemaking`…) se
 * resuelven como alias para que la UI no dependa del nombre interno.
 */
export type FeatureFlag = {
  codigo: string;
  descripcion: string | null;
  activo: boolean;
  esExtension: boolean;
  valor: unknown;
  actualizadoEn: string | null;
};

/** Códigos del contrato de la SPA (se resuelven contra el backend). */
export const FEATURE_FLAGS_COMPROMISOS = {
  tresClases: 'compromisos.tres_clases',
  flujoInterno: 'compromisos.flujo_interno',
  ia: 'compromisos.ia',
  alertas21d: 'compromisos.alertas_21d',
  devolucionActores: 'compromisos.devolucion_actores',
  sensemaking: 'compromisos.sensemaking',
  sesionMediacion: 'compromisos.sesion_mediacion',
  escalamientos: 'compromisos.escalamientos',
} as const;

/** Claves reales de `core.feature_flags` (migración 115). */
export const FEATURE_FLAGS_BACKEND = {
  nucleoCompromisos: 'nucleo_compromisos',
  nucleoAccionesSensibles: 'nucleo_acciones_sensibles',
  nucleoMultisectoriales: 'nucleo_multisectoriales',
  iaChat: 'ia_chat',
  enlacesExternos: 'enlaces_externos',
  flujoInterno: 'flujo_interno',
  alertas21d: 'alertas_21_dias',
  escalamientos: 'escalamientos',
  sesionesMediacion: 'sesiones_mediacion',
  devolucionActores: 'devolucion_actores',
  sensemaking: 'sensemaking',
  percepcionActores: 'percepcion_actores',
  vinculoActores: 'vinculo_actores',
  tendenciaClima: 'tendencia_clima',
  rendicionCuentas: 'rendicion_cuentas',
  descripcionInicialIa: 'descripcion_inicial_ia',
  formularioMinimo: 'formulario_minimo',
} as const;

export type CodigoFeatureFlag =
  | (typeof FEATURE_FLAGS_COMPROMISOS)[keyof typeof FEATURE_FLAGS_COMPROMISOS]
  | (typeof FEATURE_FLAGS_BACKEND)[keyof typeof FEATURE_FLAGS_BACKEND];

const ALIASES: Readonly<Record<string, string>> = {
  'compromisos.tres_clases': FEATURE_FLAGS_BACKEND.nucleoCompromisos,
  'compromisos.flujo_interno': FEATURE_FLAGS_BACKEND.flujoInterno,
  'compromisos.ia': FEATURE_FLAGS_BACKEND.iaChat,
  'compromisos.alertas_21d': FEATURE_FLAGS_BACKEND.alertas21d,
  'compromisos.devolucion_actores': FEATURE_FLAGS_BACKEND.devolucionActores,
  'compromisos.sensemaking': FEATURE_FLAGS_BACKEND.sensemaking,
  'compromisos.sesion_mediacion': FEATURE_FLAGS_BACKEND.sesionesMediacion,
  'compromisos.escalamientos': FEATURE_FLAGS_BACKEND.escalamientos,
};

/** Includes del núcleo interoperable que siempre se piden en el detalle. */
export const INCLUDES_NUCLEO = [
  'hitos',
  'vinculos',
  'actualizaciones',
  'conflictos',
  'alerta',
  'propuestas',
] as const;

/**
 * Construye el parámetro `incluir` del detalle de un compromiso respetando los
 * feature flags de las extensiones internas: las deshabilitadas no se piden.
 */
export function incluirDetalleCompromiso(
  flags: FeatureFlagsService,
  extras: readonly string[] = [],
): string {
  const incluir = new Set<string>([...INCLUDES_NUCLEO, ...extras]);
  if (flags.activo(FEATURE_FLAGS_COMPROMISOS.escalamientos)) incluir.add('escalamientos');
  if (flags.activo(FEATURE_FLAGS_COMPROMISOS.sesionMediacion)) incluir.add('sesiones');
  if (flags.activo(FEATURE_FLAGS_COMPROMISOS.devolucionActores)) incluir.add('devoluciones');
  if (flags.activo(FEATURE_FLAGS_COMPROMISOS.sensemaking)) incluir.add('sensemaking');
  if (flags.activo(FEATURE_FLAGS_BACKEND.percepcionActores)) incluir.add('percepciones');
  if (flags.activo(FEATURE_FLAGS_BACKEND.vinculoActores)) incluir.add('actores');
  if (flags.activo(FEATURE_FLAGS_BACKEND.tendenciaClima)) {
    incluir.add('tendenciaClima');
    incluir.add('climaHistorial');
  }
  if (flags.activo(FEATURE_FLAGS_BACKEND.rendicionCuentas)) incluir.add('rendicionCuentas');
  return [...incluir].join(',');
}

export function aFeatureFlag(bruto: unknown): FeatureFlag {
  const registro = esRegistro(bruto) ? bruto : {};
  return {
    codigo: texto(registro, ['codigo', 'code', 'clave']) ?? '',
    descripcion: texto(registro, ['descripcion', 'description']),
    activo: booleano(registro, ['activo', 'enabled', 'habilitado']),
    esExtension: booleano(registro, ['esExtension', 'es_extension']),
    valor: leer(registro, ['valor', 'value']) ?? null,
    actualizadoEn: texto(registro, [
      'actualizadoEn',
      'actualizado_en',
      'activadoEn',
      'activado_en',
      'updatedAt',
      'updated_at',
    ]),
  };
}

@Injectable({ providedIn: 'root' })
export class FeatureFlagsService {
  private readonly http = inject(HttpClient);

  readonly flags = signal<Readonly<Record<string, boolean>>>({});
  readonly lista = signal<readonly FeatureFlag[]>([]);
  readonly cargando = signal(false);
  readonly cargado = signal(false);
  readonly error = signal<string | null>(null);

  private promesa: Promise<void> | null = null;
  private origenCargado: 'privado' | 'publico' | null = null;

  /** `true` si el flag está activo; si aún no se cargó, se asume activo. */
  activo(codigo: string): boolean {
    const mapa = this.flags();
    if (codigo in mapa) return mapa[codigo];
    const alias = ALIASES[codigo];
    if (alias && alias in mapa) return mapa[alias];
    return true;
  }

  activoFlag(codigo: CodigoFeatureFlag): boolean {
    return this.activo(codigo);
  }

  async cargar(forzar = false): Promise<void> {
    return this.cargarDesde('/v1/feature-flags', 'privado', forzar);
  }

  /**
   * Carga los flags públicos (`GET /api/v1/feature-flags/publico`), sin sesión.
   * Lo usa el formulario público para degradar sus extensiones.
   */
  async cargarPublico(forzar = false): Promise<void> {
    return this.cargarDesde('/v1/feature-flags/publico', 'publico', forzar);
  }

  private async cargarDesde(
    ruta: string,
    origen: 'privado' | 'publico',
    forzar: boolean,
  ): Promise<void> {
    if (this.cargando()) return this.promesa ?? undefined;
    if (this.cargado() && this.origenCargado === origen && !forzar) return;
    this.cargando.set(true);
    this.error.set(null);
    this.promesa = (async () => {
      try {
        const bruto = await firstValueFrom(this.http.get<unknown>(urlApi(ruta)));
        const items = this.itemsDe(bruto).map(aFeatureFlag);
        this.lista.set(items);
        this.flags.set(this.mapaDe(bruto, items));
        this.cargado.set(true);
        this.origenCargado = origen;
      } catch (fallo) {
        this.error.set(aErrorApi(fallo, 'No se pudieron cargar los feature flags.').message);
      } finally {
        this.cargando.set(false);
        this.promesa = null;
      }
    })();
    return this.promesa;
  }

  private mapaDe(bruto: unknown, items: readonly FeatureFlag[]): Record<string, boolean> {
    const mapa: Record<string, boolean> = {};
    if (esRegistro(bruto) && esRegistro(bruto['mapa'])) {
      for (const [clave, valor] of Object.entries(bruto['mapa'])) {
        if (typeof valor === 'boolean') mapa[clave] = valor;
      }
    }
    for (const item of items) {
      if (item.codigo && !(item.codigo in mapa)) mapa[item.codigo] = item.activo;
    }
    return mapa;
  }

  private itemsDe(bruto: unknown): unknown[] {
    if (Array.isArray(bruto)) return bruto;
    if (esRegistro(bruto)) {
      for (const clave of ['flags', 'items', 'elementos', 'data']) {
        const valor = bruto[clave];
        if (Array.isArray(valor)) return valor;
      }
      // Algunos backends devuelven un mapa `{ "compromisos.ia": true }`.
      return Object.entries(bruto).map(([codigo, activo]) => ({ codigo, activo }));
    }
    return [];
  }
}
