import { Injectable, signal } from '@angular/core';

import type { ActorOpcion, Extraccion } from '../resultados/resultados.mapeo';

/**
 * Archivo de lista de asistencia cacheado en memoria.
 *
 * Se guarda como data URL para conservar la vista previa y poder reconstruir el
 * `File` al crear o actualizar la reunión. No se persiste en `localStorage`: un
 * PDF o imagen de hasta 20 MB no cabe con garantías y el borrador es de sesión.
 */
export type ArchivoListaCache = {
  nombre: string;
  mime: string;
  tamano: number;
  dataUrl: string;
  esImagen: boolean;
};

/** Fila de participante del borrador; independiente de la tabla del modal. */
export type ParticipanteBorrador = {
  id: number;
  actorId: string | null;
  nombre: string;
  cargo: string;
  organizacion: string | null;
  /** Organización o institución explícita del participante (o null). */
  institucionUid?: string | null;
  asistencia: boolean;
  tieneTelefono: boolean;
  omitido: boolean;
  origen: 'existente' | 'directorio' | 'extraido' | 'manual';
  decision: 'sin_verificar' | 'existente' | 'nuevo' | 'duplicado';
  coincidencias: ActorOpcion[];
  correo: string | null;
};

export type ProgramacionBorrador = {
  fecha: string;
  horaInicio: string;
  duracionMinutos: number;
  notificar: boolean;
  canal: 'correo' | 'whatsapp';
  asunto: string;
  mensaje: string;
};

/**
 * Borrador de reunión cacheado entre el modal de reunión y el alta de actor.
 *
 * El requisito pide que, al abrir el alta de un actor nuevo o una autoridad y
 * volver, no se pierdan los datos ni el PDF/imagen de la lista. El modal de
 * reunión monta el alta encima, así que la memoria del componente bastaría;
 * este servicio además conserva el borrador si el alta se abre en otra vista o
 * el modal se desmonta y se vuelve a abrir durante la misma sesión.
 */
@Injectable({ providedIn: 'root' })
export class ReunionesBorradorService {
  private readonly estado = signal<BorradorReunion | null>(null);

  readonly borrador = this.estado.asReadonly();

  guardar(parcial: Partial<BorradorReunion>): void {
    const actual = this.estado() ?? borradorVacio();
    this.estado.set({ ...actual, ...parcial, actualizadoEn: Date.now() });
  }

  leer(): BorradorReunion | null {
    return this.estado();
  }

  limpiar(): void {
    this.estado.set(null);
  }
}

export type BorradorReunion = {
  localId: string;
  localNombre: string;
  region: string;
  fechaInicio: string;
  casoCodigo: string;
  casoTitulo: string;
  titulo: string;
  participantes: ParticipanteBorrador[];
  archivo: ArchivoListaCache | null;
  extraccion: Extraccion | null;
  programacion: ProgramacionBorrador | null;
  actualizadoEn: number;
};

export function borradorVacio(): BorradorReunion {
  return {
    localId: '',
    localNombre: '',
    region: '',
    fechaInicio: '',
    casoCodigo: '',
    casoTitulo: '',
    titulo: '',
    participantes: [],
    archivo: null,
    extraccion: null,
    programacion: null,
    actualizadoEn: 0,
  };
}
