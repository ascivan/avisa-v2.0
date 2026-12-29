import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { normalizarColeccion, urlConParametros } from '../../core/http/coleccion';
import { ErrorApi } from '../../core/http/errores';
import { aCaso } from '../../dominio/mapeo';
import type { Caso } from '../../dominio/modelos';
import { aDetalleDocumento, type Documento } from '../documentos/documento.mapeo';
import { aLocalDirectorio, type LocalDirectorio } from '../directorio/local.mapeo';
import {
  aActores,
  aActorCreado,
  aExtraccion,
  aParticipantesReunion,
  aReunionDetalle,
  aReuniones,
  aVinculacion,
  type ActorOpcion,
  type Extraccion,
  type ParticipantesReunion,
  type ReunionDetalle,
  type ReunionResumen,
  type Vinculacion,
} from './resultados.mapeo';

/** Asistente tal como lo envía la pantalla a `POST /v1/resultados/asistentes`. */
export type AsistenteEnvio = {
  nombre: string;
  cargo?: string | null;
  actorId?: string | null;
  omitido?: boolean;
};

/** Naturaleza para el alta rápida; es lo único obligatorio junto al nombre. */
export type NaturalezaActor = 'persona' | 'organizacion';

/** Cuerpo esperado por el backend para crear/actualizar una reunión (TODO). */
export type ReunionEnvio = {
  titulo?: string | null;
  localId?: string | null;
  localNombre?: string | null;
  region?: string | null;
  fechaInicio?: string | null;
  casoCodigo?: string | null;
  participantes?: {
    actorId?: string | null;
    nombre: string;
    cargo?: string | null;
    asistencia?: boolean;
  }[];
};

/** Cuerpo esperado por el backend para programar una reunión (TODO). */
export type ProgramacionEnvio = {
  fecha: string;
  horaInicio: string;
  duracionMinutos: number;
  notificar: boolean;
  canal: 'correo' | 'whatsapp';
  asunto: string;
  mensaje: string;
};

/**
 * HTTP de la pantalla de resultados de reunión.
 *
 * Lo propio (`/v1/resultados/**`) vive aquí. El alta y la búsqueda de actores
 * usan `/v1/actors`, la misma API del directorio: la pantalla no reimplementa
 * reglas de actor, sólo consume el contrato.
 */
@Injectable({ providedIn: 'root' })
export class ResultadosService {
  private readonly http = inject(HttpClient);

  listarReuniones(
    q: string,
    limite = 20,
    regiones: readonly string[] = [],
  ): Observable<ReunionResumen[]> {
    const url = urlConParametros(urlApi('/v1/resultados/reuniones'), {
      q: q.trim() || undefined,
      regiones: regiones.join(','),
      tamano: limite,
      pageSize: limite,
    });
    return this.http.get<unknown>(url).pipe(map((bruto) => aReuniones(bruto)));
  }

  /**
   * Participantes actuales de la reunión (`GET /v1/reuniones/{id}/participantes`).
   *
   * Es el mismo endpoint que usa la vista de reuniones; aquí se reutiliza para
   * que el modal de reunión abra siempre con la lista y el conteo frescos.
   */
  listarParticipantes(reunionId: string): Observable<ParticipantesReunion> {
    return this.http
      .get<unknown>(urlApi(`/v1/reuniones/${encodeURIComponent(reunionId)}/participantes`))
      .pipe(map((bruto) => aParticipantesReunion(bruto)));
  }

  /** «Iniciar la reunión ahora» (`PATCH /v1/reuniones/{id}`). */
  iniciarReunion(reunionId: string): Observable<ReunionDetalle | null> {
    return this.http
      .patch<unknown>(urlApi(`/v1/reuniones/${encodeURIComponent(reunionId)}`), {})
      .pipe(map((bruto) => aReunionDetalle(bruto)));
  }

  /**
   * Crea una reunión nueva.
   *
   * TODO backend: no existe `POST /v1/reuniones` en la API actual. La UI deja el
   * contrato listo y falla con un error explícito en vez de simular el guardado.
   * Cuando el endpoint exista, reemplazar el `throwError` por la llamada HTTP.
   */
  crearReunion(datos: ReunionEnvio): Observable<ReunionDetalle> {
    void datos;
    return throwError(
      () =>
        new ErrorApi(
          'El backend aún no expone la creación de reuniones (TODO: POST /v1/reuniones).',
          501,
          'NO_IMPLEMENTADO',
        ),
    );
  }

  /**
   * Actualiza la ficha de una reunión (local, región, fecha, caso).
   *
   * TODO backend: `PATCH /v1/reuniones/{id}` hoy sólo implementa «iniciar» e
   * ignora un cuerpo con campos de ficha. No se reutiliza para editar para no
   * mover la fecha al instante actual por accidente.
   */
  actualizarReunion(reunionId: string, datos: ReunionEnvio): Observable<ReunionDetalle> {
    void reunionId;
    void datos;
    return throwError(
      () =>
        new ErrorApi(
          'El backend aún no expone la edición de reuniones (TODO: PATCH /v1/reuniones/{id} con campos de ficha).',
          501,
          'NO_IMPLEMENTADO',
        ),
    );
  }

  /**
   * Programa fecha, hora y duración, con aviso opcional a los participantes.
   *
   * TODO backend: no existe un endpoint de programación. El contrato esperado
   * es `PATCH /v1/reuniones/{id}/programar` (o ampliar `PATCH /v1/reuniones/{id}`)
   * con `fecha`, `horaInicio`, `duracionMinutos` y el aviso.
   */
  programarReunion(
    reunionId: string,
    datos: ProgramacionEnvio,
  ): Observable<ReunionDetalle> {
    void reunionId;
    void datos;
    return throwError(
      () =>
        new ErrorApi(
          'El backend aún no expone la programación de reuniones (TODO: PATCH /v1/reuniones/{id}/programar).',
          501,
          'NO_IMPLEMENTADO',
        ),
    );
  }

  /** Locales disponibles para elegir el lugar de la reunión (`GET /v1/locales`). */
  listarLocales(q = '', limite = 100): Observable<LocalDirectorio[]> {
    const url = urlConParametros(urlApi('/v1/locales'), {
      q: q.trim() || undefined,
      tamano: limite,
      pageSize: limite,
      pagina: 1,
      page: 1,
    });
    return this.http
      .get<unknown>(url)
      .pipe(map((bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aLocalDirectorio)));
  }

  /** Casos para el selector «Caso relacionado» (`GET /v1/cases`). */
  buscarCasos(q: string, limite = 8): Observable<Caso[]> {
    const url = urlConParametros(urlApi('/v1/cases'), {
      q: q.trim() || undefined,
      sort: 'recent',
      tamano: limite,
      pageSize: limite,
      pagina: 1,
      page: 1,
    });
    return this.http
      .get<unknown>(url)
      .pipe(map((bruto) => normalizarColeccion<unknown>(bruto).elementos.map(aCaso)));
  }

  /**
   * Correo público del actor (`GET /v1/actors/{uid}`).
   *
   * El detalle devuelve `email_contacto` (público en organizaciones); para
   * personas el correo cifrado no se expone por este endpoint. Si no viene, se
   * devuelve `null` sin inventar destinatario.
   */
  obtenerCorreoActor(actorId: string): Observable<string | null> {
    return this.http
      .get<unknown>(urlApi(`/v1/actors/${encodeURIComponent(actorId)}`))
      .pipe(
        map((bruto) => {
          if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
          const registro = bruto as Record<string, unknown>;
          const correo =
            registro['email'] ?? registro['emailContacto'] ?? registro['email_contacto'];
          return typeof correo === 'string' && correo.trim() ? correo.trim() : null;
        }),
      );
  }

  /** Envío de correo institucional (`POST /v1/mensajes/correo`). */
  enviarCorreoInstitucional(
    destinatario: string,
    asunto: string,
    cuerpo: string,
  ): Observable<void> {
    return this.http
      .post<unknown>(urlApi('/v1/mensajes/correo'), { destinatario, asunto, cuerpo })
      .pipe(map(() => undefined));
  }

  extraer(reunionId: string, adjuntoId: string): Observable<Extraccion> {
    return this.http
      .post<unknown>(urlApi('/v1/resultados/extraccion'), { reunionId, adjuntoId })
      .pipe(map((bruto) => aExtraccion(bruto)));
  }

  vincular(reunionId: string, asistentes: readonly AsistenteEnvio[]): Observable<Vinculacion> {
    return this.http
      .post<unknown>(urlApi('/v1/resultados/asistentes'), { reunionId, asistentes })
      .pipe(map((bruto) => aVinculacion(bruto)));
  }

  buscarActores(q: string, limite = 20): Observable<ActorOpcion[]> {
    const url = urlConParametros(urlApi('/v1/actors'), {
      q: q.trim(),
      pageSize: limite,
    });
    return this.http.get<unknown>(url).pipe(map((bruto) => aActores(bruto)));
  }

  /**
   * Cambia el paso del flujo de un producto del diálogo.
   *
   * Se reutiliza `PATCH /v1/documents/:id` con `estado`, el mismo contrato que
   * ya usa la ficha de documentos para Validar/Rechazar. No se inventa una
   * ruta ni se reescriben campos: el repositorio valida el literal.
   */
  actualizarEstado(id: string, estado: string): Observable<Documento> {
    return this.http
      .patch<unknown>(urlApi(`/v1/documents/${encodeURIComponent(id)}`), { estado })
      .pipe(map((bruto) => aDetalleDocumento(bruto).documento));
  }

  crearActor(nombre: string, naturaleza: NaturalezaActor): Observable<ActorOpcion> {
    return this.http
      .post<unknown>(urlApi('/v1/actors'), {
        nombre: nombre.trim(),
        naturaleza,
        porCompletar: true,
      })
      .pipe(
        map((bruto) => {
          const actor = aActorCreado(bruto);
          if (!actor) {
            throw new Error('La API no devolvió el actor creado.');
          }
          return actor;
        }),
      );
  }
}
