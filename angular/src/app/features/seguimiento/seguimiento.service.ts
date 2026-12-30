import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aFeatureFlag, type FeatureFlag } from '../../core/feature-flags/feature-flags.service';
import {
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
} from '../../core/http/coleccion';
import { aErrorApi } from '../../core/http/errores';
import {
  aDetalleDocumento,
  aDocumento,
  type AltaDocumento,
  type Documento,
} from '../documentos/documento.mapeo';
import {
  aActualizacionCorte,
  aActorVinculado,
  aClimaHistorialItem,
  aClimaReporte,
  aConflicto,
  aConsentimientoArea,
  aDescripcionInicialSugerida,
  aDevolucionActores,
  aEnlaceExterno,
  aEscalamiento,
  aFormularioPublicoMultisectorial,
  aHitoHistorico,
  aHitoSeguimiento,
  aIaExtraccionAlta,
  aIaPropuesta,
  aMensajeRetorno,
  aPercepcionActor,
  aPropuesta,
  aRendicionCuentas,
  aRespuestaActualizacion,
  aRespuestaPropuestaPublica,
  aSensemakingNota,
  aSesionMediacion,
  aVinculo,
  type ActualizacionCorte,
  type ActorVinculado,
  type ClimaHistorialItem,
  type ClimaReporte,
  type Conflicto,
  type ConsentimientoArea,
  type DescripcionInicialSugerida,
  type DevolucionActores,
  type EnlaceExterno,
  type Escalamiento,
  type FormularioPublicoMultisectorial,
  type HitoHistoricoItem,
  type HitoSeguimiento,
  type IaExtraccionAlta,
  type IaPropuesta,
  type MensajeRetorno,
  type ModoFormulario,
  type PercepcionActor,
  type Propuesta,
  type RendicionCuentas,
  type RespuestaActualizacion,
  type RespuestaPropuestaPublica,
  type SensemakingNota,
  type SesionMediacion,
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
  /* Extensiones internas (migración 115) */
  respaldoDirectivo?: string | null;
  requerimientoOficio?: string | null;
  requerimientoFecha?: string | null;
  requerimientoDestinatario?: string | null;
  causaRaiz?: string | null;
  medidaPreventiva?: string | null;
  riesgoRecurrencia?: string | null;
  proximaRevisionRecurrencia?: string | null;
  resultadosIntangibles?: string | null;
  evidenciaRecepcionSocial?: string | null;
  expectativaConfianza?: string | number | null;
  percepcionActores?: string | null;
  percepcionActoresNota?: string | null;
  legitimidadTerritorial?: string | null;
};

export type CuerpoCompromisoCanonico = {
  version?: number;
  accion?: string;
  titulo?: string | null;
  tipo?: string;
  unidad?: string;
  clasificacionAlcance?: string | null;
  formalVerbal?: string | null;
  asumidoMinistro?: boolean;
  nivelGobierno?: string | null;
  alcance?: string | null;
  puntoFocalUsuarioId?: string | null;
  puntoFocalTexto?: string | null;
  evidenciaUri?: string | null;
  priorizado?: boolean;
  /** Espacio de diálogo / mesa de origen (`PATCH /v1/commitments/{id}`). */
  mesaId?: string | null;
  /** Caso vinculado (`PATCH /v1/commitments/{id}`); `null` desvincula. */
  casoId?: string | null;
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
  modo?: ModoFormulario;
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
  respaldoDirectivo?: string;
  requerimientoOficio?: string;
  requerimientoFecha?: string;
  requerimientoDestinatario?: string;
  causaRaiz?: string;
  medidaPreventiva?: string;
  riesgoRecurrencia?: string;
  proximaRevisionRecurrencia?: string;
  resultadosIntangibles?: string;
  evidenciaRecepcionSocial?: string;
  expectativaConfianza?: string | number;
  percepcionActores?: string;
  percepcionActoresNota?: string;
  legitimidadTerritorial?: string;
  iaExtraccionId?: string;
  iaCamposAprobados?: string[];
};

export type CuerpoIaExtraccionAlta = {
  clase: 'compromiso' | 'accion_sensible' | 'multisectorial';
  instruccion?: string;
  fuentes?: {
    tipo: 'documento' | 'texto';
    documentoId?: string;
    titulo?: string;
    texto?: string;
    fecha?: string;
  }[];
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

export type CuerpoEscalamiento = {
  motivo: string;
  destinatario?: string | null;
  oficio?: string | null;
  nivel?: string | null;
  estado?: string | null;
  respuesta?: string | null;
  fecha?: string | null;
};

export type CuerpoSesionMediacion = {
  conflictoId?: string | null;
  titulo?: string | null;
  fecha?: string | null;
  lugar?: string | null;
  agenda?: string | null;
  enlaceReunion?: string | null;
  participantes?: { nombre: string; asistio: boolean }[];
  estado?: string;
  posiciones?: {
    areaId?: number | null;
    areaTexto?: string | null;
    posicion: string;
    restriccion?: string | null;
    fuente?: string | null;
  }[];
  acuerdos?: {
    descripcion: string;
    sintesis?: string | null;
    estado?: string | null;
    conflictoId?: string | null;
  }[];
  consentimientos?: {
    areaId?: number | null;
    areaTexto?: string | null;
    estado?: string;
    nota?: string | null;
  }[];
};

export type CuerpoDevolucion = {
  corteId?: string | null;
  actorId?: string | null;
  mensaje?: string | null;
  canal?: string;
  fechaEnvio?: string | null;
  fechaRecepcion?: string | null;
  fechaRespuesta?: string | null;
  estado?: string;
  destinatario?: string | null;
  recepcionConfirmada?: boolean;
  comprensionConfirmada?: boolean;
  respuesta?: string | null;
};

export type CuerpoSensemaking = {
  conflictoId?: string | null;
  areaId?: number | null;
  areaTexto?: string | null;
  nota?: string | null;
  queEntendio?: string | null;
  queAmbiguo?: string | null;
  queAcuerdo?: string | null;
  estado?: string;
  acuse?: boolean;
};

export type CuerpoPercepcion = {
  actorId?: string | null;
  actorNombre?: string | null;
  percepcion: string;
  expectativaConfianza?: string | null;
  nota?: string | null;
  fuente?: string | null;
  origen?: string | null;
};

export type PosicionVinculoActor = 'a_favor' | 'neutral' | 'en_contra';

export const POSICIONES_VINCULO_ACTOR: readonly {
  valor: PosicionVinculoActor;
  etiqueta: string;
}[] = [
  { valor: 'a_favor', etiqueta: 'A favor' },
  { valor: 'neutral', etiqueta: 'Neutral' },
  { valor: 'en_contra', etiqueta: 'En contra' },
];

/** Normaliza la posición del vínculo; cualquier valor desconocido cae en `neutral`. */
export function posicionVinculoActorDe(
  valor: string | null | undefined,
): PosicionVinculoActor {
  const clave = (valor ?? '').trim().toLowerCase();
  if (clave === 'a_favor' || clave === 'a favor' || clave === 'afavor' || clave === 'favor') {
    return 'a_favor';
  }
  if (
    clave === 'en_contra' ||
    clave === 'en contra' ||
    clave === 'encontra' ||
    clave === 'contra'
  ) {
    return 'en_contra';
  }
  return 'neutral';
}

export function etiquetaPosicionVinculoActor(
  valor: PosicionVinculoActor | string | null | undefined,
): string {
  const posicion = posicionVinculoActorDe(valor);
  return (
    POSICIONES_VINCULO_ACTOR.find((opcion) => opcion.valor === posicion)?.etiqueta ?? posicion
  );
}

export type CuerpoActorVinculado = {
  actorId: string;
  rol?: string | null;
  posicion?: PosicionVinculoActor | null;
  esPuntoFocal?: boolean;
  expectativaConfianza?: string | null;
  nota?: string | null;
};

export type CuerpoActualizarActorVinculo = {
  posicion?: PosicionVinculoActor | null;
  esPuntoFocal?: boolean;
  expectativaConfianza?: string | null;
  nota?: string | null;
};

/** Actor vinculado con la posición y la marca de punto focal de la migración 118. */
export type ActorVinculadoDetalle = ActorVinculado & {
  posicion: PosicionVinculoActor;
  esPuntoFocal: boolean;
};

/** Item de `GET /api/v1/actors/buscar` (`core.buscar_actores`). */
export type ActorBusqueda = {
  actorUid: string;
  nombre: string;
  abreviatura: string | null;
  /** Valor del catálogo `core.cat_tipos_actor`: Actor público, Actor social o Actor privado. */
  tipo: string;
  tipoActor: string | null;
  /** Cargo actual del actor (`core.actores.cargo_actual`). */
  cargo: string | null;
  /** Rol funcional del actor (`core.cat_roles_funcionales.nombre`). */
  rolFuncional: string | null;
  /** Rol del actor (`core.cat_roles_actor.nombre`). */
  rolActor: string | null;
  organizacion: string | null;
  esOspa: boolean;
  activo: boolean;
};

function registroDe(bruto: unknown): Record<string, unknown> {
  return bruto && typeof bruto === 'object' && !Array.isArray(bruto)
    ? (bruto as Record<string, unknown>)
    : {};
}

function textoOpcional(registro: Record<string, unknown>, claves: readonly string[]): string | null {
  for (const clave of claves) {
    const valor = registro[clave];
    if (typeof valor === 'string') {
      const limpio = valor.trim();
      if (limpio) return limpio;
    }
  }
  return null;
}

function booleanoOpcional(registro: Record<string, unknown>, claves: readonly string[]): boolean {
  for (const clave of claves) {
    const valor = registro[clave];
    if (typeof valor === 'boolean') return valor;
    if (valor === 1 || valor === '1' || valor === 'true') return true;
  }
  return false;
}

export function aActorVinculadoDetalle(bruto: unknown): ActorVinculadoDetalle {
  const registro = registroDe(bruto);
  const base = aActorVinculado(registro);
  return {
    ...base,
    posicion: posicionVinculoActorDe(textoOpcional(registro, ['posicion', 'posición'])),
    esPuntoFocal: booleanoOpcional(registro, ['esPuntoFocal', 'es_punto_focal']),
  };
}

export function aActorBusqueda(bruto: unknown): ActorBusqueda {
  const registro = registroDe(bruto);
  return {
    actorUid:
      textoOpcional(registro, ['actorUid', 'actor_uid', 'actorId', 'actor_id']) ?? '',
    nombre: textoOpcional(registro, ['nombre', 'actorNombre', 'actor_nombre']) ?? 'Actor sin nombre',
    abreviatura: textoOpcional(registro, ['abreviatura']),
    tipo: textoOpcional(registro, ['tipo']) ?? 'Actor',
    tipoActor: textoOpcional(registro, ['tipoActor', 'tipo_actor']),
    cargo: textoOpcional(registro, ['cargo', 'cargo_actual']),
    rolFuncional: textoOpcional(registro, ['rolFuncional', 'rol_funcional']),
    rolActor: textoOpcional(registro, ['rolActor', 'rol_actor']),
    organizacion: textoOpcional(registro, ['organizacion', 'organización']),
    esOspa: booleanoOpcional(registro, ['esOspa', 'es_ospa']),
    activo: registro['activo'] !== false,
  };
}

export type CuerpoDescripcionInicial = {
  accion?: string;
  titulo?: string | null;
  contexto?: string | null;
  fuentes?: {
    tipo: 'documento' | 'texto';
    documentoId?: string;
    titulo?: string;
    texto?: string;
    fecha?: string;
  }[];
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

  /**
   * `PATCH /v1/commitments/{id}`: datos canónicos del compromiso. Se orquesta
   * junto al `POST /actualizaciones` bajo el botón «Guardar actualización».
   */
  actualizarCanonico(
    compromisoId: string,
    cuerpo: CuerpoCompromisoCanonico,
  ): Promise<unknown> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}`),
        cuerpo,
      ),
      'No se pudieron guardar los datos del compromiso.',
    );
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

  listarHitos(compromisoId: string, incluirHistorico = false): Promise<HitoSeguimiento[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlConParametros(
          urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/hitos`),
          incluirHistorico ? { historico: 'true' } : {},
        ),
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
  /* Documentos (búsqueda y alta para la zona de IA)                    */
  /* ------------------------------------------------------------------ */

  /** `GET /v1/documents?q=...`: búsqueda paginada para el selector de fuente. */
  buscarDocumentos(q: string): Promise<Documento[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlConParametros(urlApi('/v1/documents'), {
          ...paramsDePagina({ pagina: 1, tamano: 8 }),
          q,
          sort: 'recent',
        }),
      ),
      'No se pudieron buscar documentos.',
    ).then((bruto) =>
      normalizarColeccion<unknown>(bruto).elementos.map(aDocumento),
    );
  }

  /** `POST /v1/documents`: registra metadatos del documento soltado. */
  crearDocumento(cuerpo: AltaDocumento): Promise<Documento> {
    return this.pedir(
      this.http.post<unknown>(urlApi('/v1/documents'), cuerpo),
      'No se pudo registrar el documento.',
    ).then((bruto) => aDetalleDocumento(bruto).documento);
  }

  /* ------------------------------------------------------------------ */
  /* IA y mensaje de retorno                                             */
  /* ------------------------------------------------------------------ */

  generarExtraccionAltaIa(cuerpo: CuerpoIaExtraccionAlta): Promise<IaExtraccionAlta> {
    return this.pedir(
      this.http.post<unknown>(urlApi('/v1/commitments/ia/extraer-alta'), cuerpo),
      'No se pudo generar la extracción de IA.',
    ).then(aIaExtraccionAlta);
  }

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
  /* Extensiones internas (migración 115)                                */
  /* ------------------------------------------------------------------ */

  listarEscalamientos(compromisoId: string): Promise<Escalamiento[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/escalamientos`),
      ),
      'No se pudieron cargar los escalamientos.',
    ).then((bruto) => this.itemsDe(bruto).map(aEscalamiento));
  }

  crearEscalamiento(
    compromisoId: string,
    cuerpo: CuerpoEscalamiento,
  ): Promise<Escalamiento> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/escalamientos`),
        cuerpo,
      ),
      'No se pudo registrar el escalamiento.',
    ).then((bruto) => aEscalamiento(this.objetoDe(bruto, ['escalamiento']) ?? bruto));
  }

  listarSesionesMediacion(compromisoId: string): Promise<SesionMediacion[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/sesiones-mediacion`),
      ),
      'No se pudieron cargar las sesiones de mediación.',
    ).then((bruto) => this.itemsDe(bruto).map(aSesionMediacion));
  }

  crearSesionMediacion(
    compromisoId: string,
    cuerpo: CuerpoSesionMediacion,
  ): Promise<SesionMediacion> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/sesiones-mediacion`),
        cuerpo,
      ),
      'No se pudo registrar la sesión de mediación.',
    ).then((bruto) => aSesionMediacion(this.objetoDe(bruto, ['sesion']) ?? bruto));
  }

  actualizarSesionMediacion(
    compromisoId: string,
    sesionId: string,
    cuerpo: CuerpoSesionMediacion,
  ): Promise<SesionMediacion> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/sesiones-mediacion/${encodeURIComponent(sesionId)}`,
        ),
        cuerpo,
      ),
      'No se pudo actualizar la sesión de mediación.',
    ).then((bruto) => aSesionMediacion(this.objetoDe(bruto, ['sesion']) ?? bruto));
  }

  listarDevoluciones(compromisoId: string): Promise<DevolucionActores[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/devoluciones`),
      ),
      'No se pudieron cargar las devoluciones a actores.',
    ).then((bruto) => this.itemsDe(bruto).map(aDevolucionActores));
  }

  crearDevolucion(
    compromisoId: string,
    cuerpo: CuerpoDevolucion,
  ): Promise<DevolucionActores> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/devoluciones`),
        cuerpo,
      ),
      'No se pudo registrar la devolución a actores.',
    ).then((bruto) => aDevolucionActores(this.objetoDe(bruto, ['devolucion']) ?? bruto));
  }

  actualizarDevolucion(
    compromisoId: string,
    devolucionId: string,
    cuerpo: CuerpoDevolucion,
  ): Promise<DevolucionActores> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/devoluciones/${encodeURIComponent(devolucionId)}`,
        ),
        cuerpo,
      ),
      'No se pudo actualizar la devolución.',
    ).then((bruto) => aDevolucionActores(this.objetoDe(bruto, ['devolucion']) ?? bruto));
  }

  listarSensemaking(compromisoId: string): Promise<SensemakingNota[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/sensemaking`),
      ),
      'No se pudieron cargar las notas de entendimiento compartido.',
    ).then((bruto) => this.itemsDe(bruto).map(aSensemakingNota));
  }

  crearSensemaking(
    compromisoId: string,
    cuerpo: CuerpoSensemaking,
  ): Promise<SensemakingNota> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/sensemaking`),
        cuerpo,
      ),
      'No se pudo registrar la nota de entendimiento compartido.',
    ).then((bruto) => aSensemakingNota(this.objetoDe(bruto, ['nota', 'sensemaking']) ?? bruto));
  }

  actualizarSensemaking(
    compromisoId: string,
    notaId: string,
    cuerpo: CuerpoSensemaking,
  ): Promise<SensemakingNota> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/sensemaking/${encodeURIComponent(notaId)}`,
        ),
        cuerpo,
      ),
      'No se pudo actualizar el acuse de entendimiento.',
    ).then((bruto) => aSensemakingNota(this.objetoDe(bruto, ['nota', 'sensemaking']) ?? bruto));
  }

  listarPercepciones(compromisoId: string): Promise<PercepcionActor[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/percepciones`),
      ),
      'No se pudieron cargar las percepciones de actores.',
    ).then((bruto) => this.itemsDe(bruto).map(aPercepcionActor));
  }

  crearPercepcion(
    compromisoId: string,
    cuerpo: CuerpoPercepcion,
  ): Promise<PercepcionActor> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/percepciones`),
        cuerpo,
      ),
      'No se pudo registrar la percepción de actores.',
    ).then((bruto) => aPercepcionActor(this.objetoDe(bruto, ['percepcion']) ?? bruto));
  }

  listarClimaHistorial(compromisoId: string): Promise<ClimaHistorialItem[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/clima-historial`),
      ),
      'No se pudo cargar el historial de clima social.',
    ).then((bruto) => this.itemsDe(bruto, ['historial']).map(aClimaHistorialItem));
  }

  /** Reportes de clima social vinculados al compromiso (migración 121). */
  listarClimaReportes(compromisoId: string): Promise<ClimaReporte[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/clima-reportes`),
      ),
      'No se pudieron cargar los reportes de clima social.',
    ).then((bruto) => this.itemsDe(bruto, ['items']).map(aClimaReporte));
  }

  vincularClimaReporte(
    compromisoId: string,
    documentoId: string,
  ): Promise<ClimaReporte> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/clima-reportes`),
        { documentoId },
      ),
      'No se pudo vincular el reporte de clima social.',
    ).then((bruto) =>
      aClimaReporte(this.objetoDe(bruto, ['reporte', 'vinculo']) ?? bruto),
    );
  }

  desvincularClimaReporte(
    compromisoId: string,
    vinculoId: string,
    motivo?: string,
  ): Promise<void> {
    const opciones = motivo
      ? { params: new HttpParams().set('motivo', motivo) }
      : undefined;
    return this.pedir(
      this.http.delete<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/clima-reportes/${encodeURIComponent(vinculoId)}`,
        ),
        opciones,
      ),
      'No se pudo desvincular el reporte de clima social.',
    ).then(() => undefined);
  }

  /**
   * Búsqueda de reportes de clima social existentes (`GET /v1/documents`).
   * El filtro `tipo` del endpoint acepta un solo código, así que se consultan
   * los dos tipos de clima social y se fusionan sin duplicados.
   */
  async buscarReportesClima(q: string, limite = 8): Promise<Documento[]> {
    const termino = q.trim();
    const tipos = ['clima_social_general', 'clima_social_focalizado'] as const;
    const respuestas = await Promise.all(
      tipos.map((tipo) =>
        this.pedir(
          this.http.get<unknown>(
            urlConParametros(urlApi('/v1/documents'), {
              ...paramsDePagina({ pagina: 1, tamano: limite }),
              q: termino,
              tipo,
              sort: 'recent',
            }),
          ),
          'No se pudieron buscar reportes de clima social.',
        ),
      ),
    );
    const vistos = new Set<string>();
    const documentos: Documento[] = [];
    for (const bruto of respuestas) {
      for (const elemento of normalizarColeccion<unknown>(bruto).elementos) {
        const documento = aDocumento(elemento);
        if (documento.id && !vistos.has(documento.id)) {
          vistos.add(documento.id);
          documentos.push(documento);
        }
      }
    }
    return documentos
      .sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''))
      .slice(0, limite);
  }

  listarActoresVinculados(compromisoId: string): Promise<ActorVinculadoDetalle[]> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/actores`),
      ),
      'No se pudieron cargar los actores vinculados.',
    ).then((bruto) => this.itemsDe(bruto).map(aActorVinculadoDetalle));
  }

  vincularActor(
    compromisoId: string,
    cuerpo: CuerpoActorVinculado,
  ): Promise<ActorVinculadoDetalle> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/actores`),
        cuerpo,
      ),
      'No se pudo vincular el actor.',
    ).then((bruto) =>
      aActorVinculadoDetalle(this.objetoDe(bruto, ['actor', 'vinculo']) ?? bruto),
    );
  }

  /** Actualiza posición, punto focal, expectativa/confianza o nota de un vínculo. */
  actualizarVinculoActor(
    compromisoId: string,
    vinculoId: string,
    cuerpo: CuerpoActualizarActorVinculo,
  ): Promise<ActorVinculadoDetalle> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/actores/${encodeURIComponent(vinculoId)}`,
        ),
        cuerpo,
      ),
      'No se pudo actualizar el vínculo del actor.',
    ).then((bruto) =>
      aActorVinculadoDetalle(this.objetoDe(bruto, ['actor', 'vinculo']) ?? bruto),
    );
  }

  /** El borrado es lógico en el backend (`anulado_en`); recibe el id del vínculo. */
  desvincularActor(compromisoId: string, vinculoId: string): Promise<void> {
    return this.pedir(
      this.http.delete<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/actores/${encodeURIComponent(vinculoId)}`,
        ),
      ),
      'No se pudo desvincular el actor.',
    ).then(() => undefined);
  }

  /** Búsqueda rápida de actores por nombre, organización o institución (migración 118). */
  buscarActores(texto: string, limite = 20): Promise<ActorBusqueda[]> {
    const params = new HttpParams().set('q', texto).set('limite', String(limite));
    return this.pedir(
      this.http.get<unknown>(urlApi('/v1/actors/buscar'), { params }),
      'No se pudieron buscar actores.',
    ).then((bruto) => this.itemsDe(bruto, ['items']).map(aActorBusqueda));
  }

  sugerirDescripcionInicial(
    cuerpo: CuerpoDescripcionInicial,
  ): Promise<DescripcionInicialSugerida> {
    return this.pedir(
      this.http.post<unknown>(urlApi('/v1/commitments/ia/descripcion-inicial'), cuerpo),
      'No se pudo sugerir la descripción inicial.',
    ).then(aDescripcionInicialSugerida);
  }

  listarFeatureFlags(): Promise<FeatureFlag[]> {
    return this.pedir(
      this.http.get<unknown>(urlApi('/v1/feature-flags')),
      'No se pudieron cargar los feature flags.',
    ).then((bruto) => this.itemsDe(bruto, ['flags']).map(aFeatureFlag));
  }

  actualizarEscalamiento(
    compromisoId: string,
    escalamientoId: string,
    cuerpo: CuerpoEscalamiento,
  ): Promise<Escalamiento> {
    return this.pedir(
      this.http.patch<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/escalamientos/${encodeURIComponent(escalamientoId)}`,
        ),
        cuerpo,
      ),
      'No se pudo actualizar el escalamiento.',
    ).then((bruto) => aEscalamiento(this.objetoDe(bruto, ['escalamiento']) ?? bruto));
  }

  agregarPosicionSesion(
    compromisoId: string,
    sesionId: string,
    cuerpo: NonNullable<CuerpoSesionMediacion['posiciones']>[number],
  ): Promise<unknown> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/sesiones-mediacion/${encodeURIComponent(sesionId)}/posiciones`,
        ),
        cuerpo,
      ),
      'No se pudo registrar la posición.',
    );
  }

  agregarAcuerdoSesion(
    compromisoId: string,
    sesionId: string,
    cuerpo: NonNullable<CuerpoSesionMediacion['acuerdos']>[number],
  ): Promise<unknown> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/sesiones-mediacion/${encodeURIComponent(sesionId)}/acuerdos`,
        ),
        cuerpo,
      ),
      'No se pudo registrar el acuerdo.',
    );
  }

  registrarConsentimientoSesion(
    compromisoId: string,
    sesionId: string,
    cuerpo: NonNullable<CuerpoSesionMediacion['consentimientos']>[number],
  ): Promise<ConsentimientoArea> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(
          `/v1/commitments/${encodeURIComponent(compromisoId)}/sesiones-mediacion/${encodeURIComponent(sesionId)}/consentimientos`,
        ),
        cuerpo,
      ),
      'No se pudo registrar el consentimiento.',
    ).then((bruto) =>
      aConsentimientoArea(this.objetoDe(bruto, ['consentimiento']) ?? bruto),
    );
  }

  enviarPercepcionPublica(
    token: string,
    cuerpo: CuerpoPercepcion & { compromisoId: string },
  ): Promise<PercepcionActor> {
    return this.pedir(
      this.http.post<unknown>(
        urlApi(`/v1/formularios/compromisos/${encodeURIComponent(token)}/percepcion`),
        cuerpo,
      ),
      'No se pudo registrar la percepción.',
    ).then((bruto) => aPercepcionActor(this.objetoDe(bruto, ['percepcion']) ?? bruto));
  }

  obtenerRendicionCuentas(compromisoId: string): Promise<RendicionCuentas> {
    return this.pedir(
      this.http.get<unknown>(
        urlApi(`/v1/commitments/${encodeURIComponent(compromisoId)}/rendicion-cuentas`),
      ),
      'No se pudo cargar la rendición de cuentas.',
    ).then(aRendicionCuentas);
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

  private itemsDe(bruto: unknown, claves: readonly string[] = ['items', 'elementos', 'data']): unknown[] {
    if (Array.isArray(bruto)) return bruto;
    if (bruto && typeof bruto === 'object') {
      const registro = bruto as Record<string, unknown>;
      for (const clave of claves) {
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
