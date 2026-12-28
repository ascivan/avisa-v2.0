import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import {
  aActualizacionCorte,
  aConflicto,
  aEnlaceExterno,
  aFormularioPublicoMultisectorial,
  aHitoHistorico,
  aHitoSeguimiento,
  aIaPropuesta,
  aMensajeRetorno,
  aPropuesta,
  aRespuestaActualizacion,
  aRespuestaPropuestaPublica,
  aVinculo,
  type ActualizacionCorte,
  type Conflicto,
  type EnlaceExterno,
  type FormularioPublicoMultisectorial,
  type HitoHistoricoItem,
  type HitoSeguimiento,
  type IaPropuesta,
  type MensajeRetorno,
  type Propuesta,
  type RespuestaActualizacion,
  type RespuestaPropuestaPublica,
  type Vinculo,
} from './seguimiento.mapeo';

export type CuerpoActualizacion = {
  version?: number;
  idempotencyKey?: string;
  estadoSeguimiento?: string;
  titulo?: string | null;
  descripcionInicial?: string | null;
  descripcionActual?: string | null;
  fuenteTipo?: string | null;
  fuenteActualizacion?: string | null;
  documentoFuenteId?: string | null;
  cadenciaMeses?: number | null;
  cadenciaDias?: number | null;
  madurezProbatoria?: string | null;
  climaSocial?: string | null;
  climaSocialNota?: string | null;
  nota?: string | null;
  aplicarHitos?: boolean;
  motivoReapertura?: string | null;
};

export type CuerpoHito = {
  descripcion?: string;
  estado?: string;
  responsableTexto?: string | null;
  unidad?: string | null;
  madurezProbatoria?: string | null;
  fuenteTipo?: string | null;
  fuenteActualizacion?: string | null;
  documentoFuenteId?: string | null;
  observacion?: string | null;
};

export type CuerpoVinculo = {
  destinoId: string;
  tipo: string;
  nota?: string | null;
};

export type CuerpoEnlaceExterno = {
  titulo?: string;
  clase?: string;
  tipo?: string;
  mesaId?: string;
  areaId?: number;
  permitePropuestas?: boolean;
  camposPermitidos?: string[];
  filtros?: Record<string, unknown>;
  expiraEn?: string;
};

export type CuerpoPropuestaPublica = {
  reportadoPor?: string;
  reportadoPorCargo?: string;
  areaId?: number;
  propuestas: {
    compromisoId: string;
    corteId?: string | null;
    idempotencyKey?: string;
    campos?: Record<string, string | number | null>;
    textoPropuesto?: string;
  }[];
};

export type CuerpoAltaCompromiso = {
  clase: 'compromiso' | 'accion_sensible' | 'multisectorial';
  accion: string;
  titulo?: string;
  descripcionInicial?: string;
  descripcionActual?: string;
  casoCode?: string;
  casoId?: string;
  mesaId?: string;
  unidad?: string;
  estadoSeguimiento?: string;
  tipo?: string;
  cadenciaMeses?: number;
  cadenciaDias?: number;
  madurezProbatoria?: string;
  climaSocial?: string;
  climaSocialNota?: string;
  fuenteTipo?: string;
  fuenteActualizacion?: string;
  documentoFuenteId?: string;
  priorizado?: boolean;
};

export type CuerpoIaPropuestas = {
  tipo?: string;
  hitoId?: string | null;
  instruccion?: string;
  fuentes?: {
    tipo: 'documento' | 'texto';
    documentoId?: string;
    titulo?: string;
    texto?: string;
    fecha?: string;
  }[];
};

export type CuerpoAplicarIa = {
  camposAprobados: string[];
  fuenteTipo?: string | null;
  fuenteActualizacion?: string | null;
  documentoFuenteId?: string | null;
  madurezProbatoria?: string | null;
  climaSocial?: string | null;
  version?: number;
  nota?: string | null;
};

export type CuerpoMediacion = {
  propuestaIds?: string[];
  instruccion?: string;
};

export type CuerpoResolverConflicto = {
  sintesis: string;
  propuestaIds?: string[];
  nota?: string | null;
  crearActualizacion?: boolean;
  version?: number;
};

export type CuerpoMensajeRetorno = {
  actualizacionId?: string | null;
  audiencia?: string;
  tono?: string;
};

/**
 * Cliente HTTP del seguimiento de tres clases.
 *
 * Todas las rutas cuelgan de `/api/v1` y comparten el mismo tratamiento de
 * errores: `aErrorApi()` traduce el sobre `{ detail, code }` a `ErrorApi`.
 * Los endpoints de propuestas, conflictos, IA y mensaje de retorno siguen el
 * contrato del diseño aunque WP3 los publique en paralelo.
 */
@Injectable({ providedIn: 'root' })
export class SeguimientoService {
  private readonly http = inject(HttpClient);

  /* ------------------------------------------------------------------ */
  /* Actualizaciones idempotentes y cortes                               */
  /* ------------------------------------------------------------------ */

  actualizar(
    compromisoId: string,
    cuerpo: CuerpoActualizacion,
  ): Promise<RespuestaActualizacion> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/actualizaciones`),
        cuerpo,
      ),
      'No se pudo guardar la actualización.',
    ).then(aRespuestaActualizacion);
  }

  listarActualizaciones(compromisoId: string): Promise<ActualizacionCorte[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/actualizaciones`),
      ),
      'No se pudieron cargar los cortes.',
    ).then((bruto) => {
      const items = this.itemsDe(bruto);
      return items.map(aActualizacionCorte);
    });
  }

  obtenerActualizacion(
    compromisoId: string,
    actualizacionId: string,
  ): Promise<ActualizacionCorte> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/actualizaciones/${encodeURIComponent(actualizacionId)}`,
        ),
      ),
      'No se pudo cargar el corte.',
    ).then((bruto) => aActualizacionCorte(this.objetoDe(bruto, ['actualizacion']) ?? bruto));
  }

  /* ------------------------------------------------------------------ */
  /* Hitos y su historial                                                */
  /* ------------------------------------------------------------------ */

  listarHitos(compromisoId: string): Promise<HitoSeguimiento[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/hitos`),
      ),
      'No se pudieron cargar los hitos.',
    ).then((bruto) => this.itemsDe(bruto).map(aHitoSeguimiento));
  }

  crearHito(compromisoId: string, cuerpo: CuerpoHito): Promise<HitoSeguimiento> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/hitos`),
        cuerpo,
      ),
      'No se pudo registrar el hito.',
    ).then((bruto) => aHitoSeguimiento(this.objetoDe(bruto, ['hito']) ?? bruto));
  }

  actualizarHito(
    compromisoId: string,
    hitoId: string,
    cuerpo: CuerpoHito,
  ): Promise<HitoSeguimiento> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/hitos/${encodeURIComponent(hitoId)}`,
        ),
        cuerpo,
      ),
      'No se pudo actualizar el hito.',
    ).then((bruto) => aHitoSeguimiento(this.objetoDe(bruto, ['hito']) ?? bruto));
  }

  eliminarHito(compromisoId: string, hitoId: string, motivo: string): Promise<void> {
    return this.pedir(
      this.http.delete<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/hitos/${encodeURIComponent(hitoId)}`,
        ),
        { body: { motivo } },
      ),
      'No se pudo anular el hito.',
    ).then(() => undefined);
  }

  historicoHito(compromisoId: string, hitoId: string): Promise<HitoHistoricoItem[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/hitos/${encodeURIComponent(hitoId)}/historico`,
        ),
      ),
      'No se pudo cargar el historial del hito.',
    ).then((bruto) => this.itemsDe(bruto).map(aHitoHistorico));
  }

  /* ------------------------------------------------------------------ */
  /* Vínculos                                                            */
  /* ------------------------------------------------------------------ */

  listarVinculos(compromisoId: string): Promise<Vinculo[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/vinculos`),
      ),
      'No se pudieron cargar los vínculos.',
    ).then((bruto) => this.itemsDe(bruto).map(aVinculo));
  }

  crearVinculo(compromisoId: string, cuerpo: CuerpoVinculo): Promise<Vinculo> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/vinculos`),
        cuerpo,
      ),
      'No se pudo crear el vínculo.',
    ).then((bruto) => aVinculo(bruto));
  }

  eliminarVinculo(compromisoId: string, vinculoId: string, motivo?: string): Promise<void> {
    return this.pedir(
      this.http.delete<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/vinculos/${encodeURIComponent(vinculoId)}`,
        ),
        { body: { motivo: motivo ?? null } },
      ),
      'No se pudo anular el vínculo.',
    ).then(() => undefined);
  }

  /* ------------------------------------------------------------------ */
  /* Enlaces externos y formulario público                               */
  /* ------------------------------------------------------------------ */

  crearEnlaceExterno(cuerpo: CuerpoEnlaceExterno): Promise<EnlaceExterno> {
    return this.pedir(
      this.http.post<unknown>(urlApi('/v1/commitments/formularios'), cuerpo),
      'No se pudo crear el enlace externo.',
    ).then(aEnlaceExterno);
  }

  obtenerFormularioPublico(token: string): Promise<FormularioPublicoMultisectorial> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/formularios/compromisos/${encodeURIComponent(token)}`),
      ),
      'No se pudo abrir el formulario.',
    ).then(aFormularioPublicoMultisectorial);
  }

  enviarPropuestaPublica(
    token: string,
    cuerpo: CuerpoPropuestaPublica,
  ): Promise<RespuestaPropuestaPublica> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/formularios/compromisos/${encodeURIComponent(token)}`),
        cuerpo,
      ),
      'No se pudo enviar la propuesta.',
    ).then(aRespuestaPropuestaPublica);
  }

  /* ------------------------------------------------------------------ */
  /* Propuestas (bandeja interna)                                        */
  /* ------------------------------------------------------------------ */

  listarPropuestas(compromisoId: string, estado?: string): Promise<Propuesta[]> {
    let params = new HttpParams();
    if (estado) params = params.set('estado', estado);
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/propuestas`),
        { params },
      ),
      'No se pudieron cargar las propuestas.',
    ).then((bruto) => this.itemsDe(bruto).map(aPropuesta));
  }

  obtenerPropuesta(compromisoId: string, propuestaId: string): Promise<Propuesta> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/propuestas/${encodeURIComponent(propuestaId)}`,
        ),
      ),
      'No se pudo cargar la propuesta.',
    ).then((bruto) => aPropuesta(this.objetoDe(bruto, ['propuesta']) ?? bruto));
  }

  consolidarPropuesta(
    compromisoId: string,
    propuestaId: string,
    cuerpo: { version?: number; camposAprobados?: string[]; nota?: string | null },
  ): Promise<RespuestaActualizacion> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/propuestas/${encodeURIComponent(propuestaId)}/consolidar`,
        ),
        cuerpo,
      ),
      'No se pudo consolidar la propuesta.',
    ).then((bruto) =>
      aRespuestaActualizacion(this.objetoDe(bruto, ['resultado']) ?? bruto),
    );
  }

  rechazarPropuesta(
    compromisoId: string,
    propuestaId: string,
    cuerpo: { motivo: string },
  ): Promise<void> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/propuestas/${encodeURIComponent(propuestaId)}/rechazar`,
        ),
        cuerpo,
      ),
      'No se pudo rechazar la propuesta.',
    ).then(() => undefined);
  }

  /* ------------------------------------------------------------------ */
  /* Conflictos y mediación                                              */
  /* ------------------------------------------------------------------ */

  listarConflictos(compromisoId: string): Promise<Conflicto[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/conflictos`),
      ),
      'No se pudieron cargar los conflictos.',
    ).then((bruto) => this.itemsDe(bruto).map(aConflicto));
  }

  generarMediacion(
    compromisoId: string,
    conflictoId: string,
    cuerpo: CuerpoMediacion,
  ): Promise<Conflicto> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/conflictos/${encodeURIComponent(conflictoId)}/mediacion`,
        ),
        cuerpo,
      ),
      'No se pudo preparar la mediación.',
    ).then(aConflicto);
  }

  resolverConflicto(
    compromisoId: string,
    conflictoId: string,
    cuerpo: CuerpoResolverConflicto,
  ): Promise<Conflicto> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/conflictos/${encodeURIComponent(conflictoId)}/resolver`,
        ),
        cuerpo,
      ),
      'No se pudo resolver el conflicto.',
    ).then((bruto) => aConflicto(this.objetoDe(bruto, ['conflicto']) ?? bruto));
  }

  /* ------------------------------------------------------------------ */
  /* IA y mensaje de retorno                                             */
  /* ------------------------------------------------------------------ */

  generarPropuestasIa(compromisoId: string, cuerpo: CuerpoIaPropuestas): Promise<IaPropuesta> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/ia/propuestas`),
        cuerpo,
      ),
      'No se pudieron generar las propuestas de IA.',
    ).then(aIaPropuesta);
  }

  aplicarPropuestaIA(
    compromisoId: string,
    propuestaId: string,
    cuerpo: CuerpoAplicarIa,
  ): Promise<RespuestaActualizacion> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/ia/propuestas/${encodeURIComponent(propuestaId)}/aplicar`,
        ),
        cuerpo,
      ),
      'No se pudo aplicar la propuesta de IA.',
    ).then((bruto) =>
      aRespuestaActualizacion(this.objetoDe(bruto, ['resultado']) ?? bruto),
    );
  }

  crearCompromiso(cuerpo: CuerpoAltaCompromiso): Promise<unknown> {
    return this.pedir(
      this.http.post<unknown>(urlApi('/v1/commitments'), cuerpo),
      'No se pudo crear el compromiso.',
    );
  }

  redactarMensajeRetorno(
    compromisoId: string,
    cuerpo: CuerpoMensajeRetorno,
  ): Promise<MensajeRetorno> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/ia/mensaje-retorno`),
        cuerpo,
      ),
      'No se pudo redactar el mensaje de retorno.',
    ).then(aMensajeRetorno);
  }

  enviarCorreo(cuerpo: {
    destinatario: string;
    asunto: string;
    cuerpo: string;
  }): Promise<void> {
    return this.pedir(
      this.http.post<unknown>(urlApi('/v1/mensajes/correo'), cuerpo),
      'No se pudo enviar el correo institucional.',
    ).then(() => undefined);
  }

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  private async pedir<T>(peticion: Observable<T>, respaldo: string): Promise<T> {
    try {
      return await firstValueFrom(peticion);
    } catch (error) {
      throw aErrorApi(error, respaldo);
    }
  }

  private itemsDe(bruto: unknown): unknown[] {
    if (Array.isArray(bruto)) return bruto;
    if (bruto && typeof bruto === 'object') {
      const registro = bruto as Record<string, unknown>;
      for (const clave of ['items', 'elementos', 'data']) {
        const valor = registro[clave];
        if (Array.isArray(valor)) return valor;
      }
    }
    return [];
  }

  private objetoDe(bruto: unknown, claves: string[]): Record<string, unknown> | null {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const registro = bruto as Record<string, unknown>;
    for (const clave of claves) {
      const valor = registro[clave];
      if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
        return valor as Record<string, unknown>;
      }
    }
    return null;
  }
}
