import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import type {
  AmbitoExtraccion,
  CuerpoConfig,
  CuerpoImportar,
  ParametrosMensajesCorreo,
  ParametrosMensajesWhatsapp,
  RespuestaConfig,
  RespuestaEtiquetasCorreo,
  RespuestaGruposWhatsapp,
  RespuestaImportar,
  RespuestaKeyword,
  RespuestaKeywords,
  RespuestaMensajesCorreo,
  RespuestaMensajesWhatsapp,
} from './extraccion.tipos';

/**
 * Cliente HTTP de la extracción de mensajes.
 *
 * Todas las rutas cuelgan de `/api/v1/extraccion` y comparten el mismo
 * tratamiento de errores: `aErrorApi()` traduce el sobre `{ detail, code }` a
 * `ErrorApi` para que la vista y los modales muestren el detalle y el código.
 */
@Injectable({ providedIn: 'root' })
export class ExtraccionService {
  private readonly http = inject(HttpClient);

  obtenerConfig(): Promise<RespuestaConfig> {
    return this.pedir(
      this.http.get<RespuestaConfig>(urlApi('/v1/extraccion/config')),
      'No se pudo cargar la configuración de extracción.',
    );
  }

  guardarConfig(cuerpo: CuerpoConfig): Promise<RespuestaConfig> {
    return this.pedir(
      this.http.put<RespuestaConfig>(urlApi('/v1/extraccion/config'), cuerpo),
      'No se pudo guardar la configuración de extracción.',
    );
  }

  listarGruposWhatsapp(): Promise<RespuestaGruposWhatsapp> {
    return this.pedir(
      this.http.get<RespuestaGruposWhatsapp>(urlApi('/v1/extraccion/whatsapp/grupos')),
      'No se pudieron listar los grupos de WhatsApp.',
    );
  }

  listarMensajesWhatsapp(params: ParametrosMensajesWhatsapp): Promise<RespuestaMensajesWhatsapp> {
    let httpParams = new HttpParams().set('grupoId', params.grupoId);
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);
    if (params.q) httpParams = httpParams.set('q', params.q);
    if (params.limite !== undefined) httpParams = httpParams.set('limite', String(params.limite));
    if (params.orden) httpParams = httpParams.set('orden', params.orden);

    return this.pedir(
      this.http.get<RespuestaMensajesWhatsapp>(urlApi('/v1/extraccion/whatsapp/mensajes'), {
        params: httpParams,
      }),
      'No se pudieron obtener los mensajes de WhatsApp.',
    );
  }

  listarEtiquetasCorreo(): Promise<RespuestaEtiquetasCorreo> {
    return this.pedir(
      this.http.get<RespuestaEtiquetasCorreo>(urlApi('/v1/extraccion/correo/etiquetas')),
      'No se pudieron listar las etiquetas de correo.',
    );
  }

  listarMensajesCorreo(params: ParametrosMensajesCorreo): Promise<RespuestaMensajesCorreo> {
    let httpParams = new HttpParams();
    if (params.etiquetaId) httpParams = httpParams.set('etiquetaId', params.etiquetaId);
    if (params.desde) httpParams = httpParams.set('desde', params.desde);
    if (params.hasta) httpParams = httpParams.set('hasta', params.hasta);
    if (params.q) httpParams = httpParams.set('q', params.q);
    if (params.limite !== undefined) httpParams = httpParams.set('limite', String(params.limite));

    return this.pedir(
      this.http.get<RespuestaMensajesCorreo>(urlApi('/v1/extraccion/correo/mensajes'), {
        params: httpParams,
      }),
      'No se pudieron obtener los mensajes de correo.',
    );
  }

  listarKeywords(ambito?: AmbitoExtraccion): Promise<RespuestaKeywords> {
    let httpParams = new HttpParams();
    if (ambito) httpParams = httpParams.set('ambito', ambito);

    return this.pedir(
      this.http.get<RespuestaKeywords>(urlApi('/v1/extraccion/keywords'), { params: httpParams }),
      'No se pudieron cargar las keywords.',
    );
  }

  agregarKeyword(ambito: AmbitoExtraccion, termino: string): Promise<RespuestaKeyword> {
    return this.pedir(
      this.http.post<RespuestaKeyword>(urlApi('/v1/extraccion/keywords'), { ambito, termino }),
      'No se pudo guardar la keyword.',
    );
  }

  eliminarKeyword(id: string): Promise<void> {
    return this.pedir(
      this.http.delete<void>(urlApi(`/v1/extraccion/keywords/${encodeURIComponent(id)}`)),
      'No se pudo eliminar la keyword.',
    );
  }

  importar(cuerpo: CuerpoImportar): Promise<RespuestaImportar> {
    return this.pedir(
      this.http.post<RespuestaImportar>(urlApi('/v1/extraccion/importar'), cuerpo),
      'No se pudieron importar los mensajes.',
    );
  }

  private async pedir<T>(peticion: Observable<T>, respaldo: string): Promise<T> {
    try {
      return await firstValueFrom(peticion);
    } catch (error) {
      throw aErrorApi(error, respaldo);
    }
  }
}
