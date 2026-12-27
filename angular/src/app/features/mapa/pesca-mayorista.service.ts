import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { urlConParametros } from '../../core/http/coleccion';
import { aErrorApi, type ErrorApi } from '../../core/http/errores';
import type {
  EspeciePesca,
  ItemPesca,
  ModoPesca,
  OrigenPesca,
  PeriodoPesca,
  RespuestaPesca,
} from './pesca.agregados';

/**
 * Cliente de `GET /api/v1/pesca/mayorista`.
 *
 * Se registra en los `providers` del panorama para que la caché dure lo que
 * dura la pantalla. El servicio sólo trae y valida la respuesta: el filtro de
 * modo/período/especies lo decide el componente y el dibujo vive en
 * `mapa.page.ts`.
 */

export type EstadoPesca = 'inactivo' | 'cargando' | 'listo' | 'error';

export type FiltrosPesca = {
  modo: ModoPesca;
  anio?: number;
  mes?: number;
  especies?: readonly string[];
};

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

function numero(valor: unknown): number | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string' && valor.trim() !== '') {
    const convertido = Number(valor);
    return Number.isFinite(convertido) ? convertido : null;
  }
  return null;
}

function aItem(bruto: unknown): ItemPesca | null {
  if (!esRegistro(bruto)) return null;
  const departamento = texto(bruto['departamento']);
  if (!departamento) return null;
  return {
    departamento,
    regionUbigeo: texto(bruto['regionUbigeo']),
    volumenKg: numero(bruto['volumenKg']) ?? 0,
    volumenKgAnterior: numero(bruto['volumenKgAnterior']),
    precioProm: numero(bruto['precioProm']),
    precioPromAnterior: numero(bruto['precioPromAnterior']),
    variacionVolumenPct: numero(bruto['variacionVolumenPct']),
    variacionPrecioPct: numero(bruto['variacionPrecioPct']),
    registros: numero(bruto['registros']) ?? 0,
    ultimoDia: texto(bruto['ultimoDia']),
    especies: numero(bruto['especies']) ?? 0,
  };
}

function aPeriodo(bruto: unknown): PeriodoPesca | null {
  if (!esRegistro(bruto)) return null;
  const anio = numero(bruto['anio']);
  const mes = numero(bruto['mes']);
  if (anio === null || mes === null) return null;
  return {
    anio,
    mes,
    ultimoDia: texto(bruto['ultimoDia']),
    volumenKg: numero(bruto['volumenKg']) ?? 0,
  };
}

function aEspecie(bruto: unknown): EspeciePesca | null {
  if (!esRegistro(bruto)) return null;
  const nombre = texto(bruto['nombre']);
  if (!nombre) return null;
  return {
    nombre,
    clasificacion: texto(bruto['clasificacion']),
    volumenKg: numero(bruto['volumenKg']) ?? 0,
    precioProm: numero(bruto['precioProm']),
  };
}

function aOrigen(bruto: unknown): OrigenPesca | null {
  if (!esRegistro(bruto)) return null;
  const mes = texto(bruto['mes']);
  if (!mes) return null;
  return {
    dia: texto(bruto['dia']),
    mes,
    actualizadoEn: texto(bruto['actualizadoEn']),
    ultimaSincronizacion: texto(bruto['ultimaSincronizacion']),
  };
}

function aRespuesta(bruto: unknown): RespuestaPesca | null {
  if (!esRegistro(bruto)) return null;
  const modo = bruto['modo'] === 'precios' ? 'precios' : 'distribucion';
  const periodoBruto = esRegistro(bruto['periodo']) ? bruto['periodo'] : null;
  const anteriorBruto =
    periodoBruto && esRegistro(periodoBruto['anterior']) ? periodoBruto['anterior'] : null;
  const anio = periodoBruto ? numero(periodoBruto['anio']) : null;
  const mes = periodoBruto ? numero(periodoBruto['mes']) : null;
  const anioAnterior = anteriorBruto ? numero(anteriorBruto['anio']) : null;
  const mesAnterior = anteriorBruto ? numero(anteriorBruto['mes']) : null;

  const catalogo = esRegistro(bruto['catalogo']) ? bruto['catalogo'] : {};
  const periodos = Array.isArray(catalogo['periodos'])
    ? catalogo['periodos']
        .map(aPeriodo)
        .filter((periodo): periodo is PeriodoPesca => periodo !== null)
    : [];
  const especies = Array.isArray(catalogo['especies'])
    ? catalogo['especies']
        .map(aEspecie)
        .filter((especie): especie is EspeciePesca => especie !== null)
    : [];
  const items = Array.isArray(bruto['items'])
    ? bruto['items'].map(aItem).filter((item): item is ItemPesca => item !== null)
    : [];
  const seleccionadas = Array.isArray(bruto['especiesSeleccionadas'])
    ? bruto['especiesSeleccionadas'].filter((valor): valor is string => typeof valor === 'string')
    : [];

  return {
    modo,
    periodo:
      anio !== null && mes !== null && anioAnterior !== null && mesAnterior !== null
        ? {
            anio,
            mes,
            anterior: { anio: anioAnterior, mes: mesAnterior },
          }
        : null,
    origen: aOrigen(bruto['origen']),
    items,
    especiesSeleccionadas: seleccionadas,
    catalogo: { periodos, especies },
    total: numero(bruto['total']) ?? items.length,
    generadoEn: texto(bruto['generadoEn']) ?? '',
  };
}

@Injectable()
export class PescaMayoristaService {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  private turno = 0;
  private ultimosFiltros: FiltrosPesca | null = null;

  private readonly _estado = signal<EstadoPesca>('inactivo');
  private readonly _error = signal<ErrorApi | null>(null);
  private readonly _respuesta = signal<RespuestaPesca | null>(null);

  readonly estado = this._estado.asReadonly();
  readonly error = this._error.asReadonly();
  readonly respuesta = this._respuesta.asReadonly();

  readonly items = computed<readonly ItemPesca[]>(() => this._respuesta()?.items ?? []);
  readonly origen = computed<OrigenPesca | null>(() => this._respuesta()?.origen ?? null);
  readonly periodo = computed(() => this._respuesta()?.periodo ?? null);
  readonly catalogoPeriodos = computed<readonly PeriodoPesca[]>(
    () => this._respuesta()?.catalogo.periodos ?? [],
  );
  readonly catalogoEspecies = computed<readonly EspeciePesca[]>(
    () => this._respuesta()?.catalogo.especies ?? [],
  );
  readonly especiesSeleccionadas = computed<readonly string[]>(
    () => this._respuesta()?.especiesSeleccionadas ?? [],
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.turno += 1;
    });
  }

  async cargar(filtros: FiltrosPesca): Promise<void> {
    const turno = ++this.turno;
    this.ultimosFiltros = filtros;
    this._estado.set('cargando');
    this._error.set(null);

    try {
      const parametros: Record<string, string | number | null | undefined> = {
        modo: filtros.modo,
        anio: filtros.anio,
        mes: filtros.mes,
        especies:
          filtros.especies && filtros.especies.length > 0 ? filtros.especies.join(',') : undefined,
      };
      const bruto = await firstValueFrom(
        this.http.get<unknown>(urlConParametros(urlApi('/v1/pesca/mayorista'), parametros)),
      );
      if (turno !== this.turno) return;

      const respuesta = aRespuesta(bruto);
      if (!respuesta) {
        throw new Error('La capa de pesca mayorista no devolvió una respuesta válida.');
      }
      this._respuesta.set(respuesta);
      this._estado.set('listo');
    } catch (fallo) {
      if (turno !== this.turno) return;
      this._error.set(aErrorApi(fallo));
      this._estado.set('error');
    }
  }

  reintentar(): void {
    if (this.ultimosFiltros) void this.cargar(this.ultimosFiltros);
  }
}
