import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../config/entorno';
import { esRegistro, lista, texto } from '../../dominio/mapeo';
import {
  ayudaAmbitoSectorista,
  leerRegiones,
  regionesEfectivas,
  usaAmbitoSectorista,
} from './sector-filtro';

export type Sectorista = {
  id: string;
  nombre: string;
  regiones: string[];
};

const CLAVE = 'avisa-sector';

/**
 * Selector «Ámbito» de la cabecera (clave histórica `avisa-sector`).
 *
 * Las opciones son los sectoristas vigentes (`GET /api/v1/sectoristas`) y sus
 * regiones asignadas. Al elegir uno, las vistas usan esas regiones como filtro
 * territorial por defecto, salvo que la propia vista tenga un filtro explícito.
 */
@Injectable({ providedIn: 'root' })
export class SectorService {
  private readonly http = inject(HttpClient);
  private readonly _sectoristas = signal<Sectorista[]>([]);
  private readonly _seleccionado = signal<string | null>(this.leer());

  readonly sectoristas = this._sectoristas.asReadonly();
  readonly seleccionado = this._seleccionado.asReadonly();

  readonly activo = computed(() => {
    const id = this._seleccionado();
    return id ? (this._sectoristas().find((item) => item.id === id) ?? null) : null;
  });

  readonly regiones = computed(() => this.activo()?.regiones ?? []);

  /** Nombre del sectorista activo, o `null` si no hay ninguno elegido. */
  readonly nombreActivo = computed(() => this.activo()?.nombre ?? null);

  /** `true` cuando hay un sectorista con regiones asignadas. */
  readonly haySeleccion = computed(() => this.regiones().length > 0);

  /**
   * Regiones efectivas para una vista: si la vista trae una selección explícita
   * (`regiones` en URL/estado), manda la vista; si no, las del sectorista.
   * Se lee dentro de un `computed` para reaccionar al cambio de cabecera.
   */
  resolverRegiones(explicitas: string | null | undefined): readonly string[] {
    return regionesEfectivas(this.regiones(), leerRegiones(explicitas));
  }

  /** `true` si el filtro vigente proviene del sectorista y no de la vista. */
  usaAmbito(explicitas: string | null | undefined): boolean {
    return usaAmbitoSectorista(this.regiones(), leerRegiones(explicitas));
  }

  /** Texto de ayuda para la barra de filtros cuando el ámbito está activo. */
  ayudaAmbito(explicitas: string | null | undefined): string | null {
    const seleccion = leerRegiones(explicitas);
    if (!usaAmbitoSectorista(this.regiones(), seleccion)) return null;
    return ayudaAmbitoSectorista(this.nombreActivo(), this.regiones());
  }

  async cargar(): Promise<void> {
    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(urlApi('/v1/sectoristas')),
      );
      const items = esRegistro(bruto) ? lista(bruto, ['sectoristas']) : [];
      this._sectoristas.set(
        items.map((item) => {
          const r = esRegistro(item) ? item : {};
          const regiones = Array.isArray(r['regiones'])
            ? (r['regiones'] as unknown[]).filter(
                (valor): valor is string => typeof valor === 'string',
              )
            : [];
          return {
            id: texto(r, ['id']) ?? '',
            nombre: texto(r, ['nombre']) ?? '',
            regiones,
          };
        }),
      );
    } catch {
      this._sectoristas.set([]);
    }
  }

  fijar(id: string | null): void {
    this._seleccionado.set(id);
    try {
      if (id) window.localStorage.setItem(CLAVE, id);
      else window.localStorage.removeItem(CLAVE);
    } catch {
      // Sin persistencia: la selección vive en memoria.
    }
  }

  private leer(): string | null {
    try {
      return window.localStorage.getItem(CLAVE);
    } catch {
      return null;
    }
  }
}
