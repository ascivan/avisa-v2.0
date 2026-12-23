import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../config/entorno';
import { esRegistro, lista, texto } from '../../dominio/mapeo';

export type Sectorista = {
  id: string;
  nombre: string;
  regiones: string[];
};

const CLAVE = 'avisa-sector';

/**
 * Selector «Sector» de la cabecera.
 *
 * Las opciones son los sectoristas vigentes (`GET /api/v1/sectoristas`) y sus
 * regiones asignadas. Al elegir uno, las listas filtran por esas regiones.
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
