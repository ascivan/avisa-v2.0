import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { urlApi } from '../../core/config/entorno';

export type ResultadoValidacion = {
  id: string;
  estado: 'VALIDADO' | 'OBSERVADO';
  resultado: string;
  observacion?: string;
};

/**
 * Escritura de la bandeja de validación.
 *
 * La lectura se hace con `consulta` (sólo GET, ligada a la URL con filtros).
 * Aquí vive la única escritura: registrar el resultado de la consulta en
 * `core.compromisos` mediante `PATCH /api/v1/commitments/validacion`.
 */
@Injectable({ providedIn: 'root' })
export class ValidacionService {
  private readonly http = inject(HttpClient);

  registrarResultado(cambios: ResultadoValidacion): Observable<unknown> {
    return this.http.patch<unknown>(urlApi('/v1/commitments/validacion'), cambios);
  }
}
