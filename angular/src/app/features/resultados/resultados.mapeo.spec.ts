import { describe, expect, it } from 'vitest';

import {
  aActorOpcion,
  aParticipanteReunion,
  aParticipantesReunion,
  aReunionDetalle,
} from './resultados.mapeo';

describe('aReunionDetalle', () => {
  it('conserva el resumen y expone programada cuando viene como booleano', () => {
    const reunion = aReunionDetalle({
      id: 'r-1',
      codigo: 'REU-001',
      titulo: 'Mesa de diálogo',
      fecha: '2026-12-10',
      lugar: 'Sala 1',
      casoCodigo: 'MD-2026-0001',
      casoNombre: 'Caso de prueba',
      asistentes: '3',
      programada: false,
    });

    expect(reunion).toEqual({
      id: 'r-1',
      codigo: 'REU-001',
      titulo: 'Mesa de diálogo',
      fecha: '2026-12-10',
      lugar: 'Sala 1',
      casoCodigo: 'MD-2026-0001',
      casoNombre: 'Caso de prueba',
      asistentes: 3,
      programada: false,
    });
  });

  it('deja programada en null si no viene o no es booleano', () => {
    const reunion = aReunionDetalle({ id: 'r-1', fecha: '2026-12-10', programada: 'sí' });
    expect(reunion?.programada).toBeNull();
    expect(aReunionDetalle({ fecha: '2026-12-10' })).toBeNull();
  });

  it('mapea duracionMinutos e institucionUid cuando la API los trae', () => {
    const reunion = aReunionDetalle({
      id: 'r-1',
      fecha: '2026-12-10',
      duracionMinutos: 45,
    });
    expect(reunion?.duracionMinutos).toBe(45);

    const participante = aParticipanteReunion({
      actorId: 'a-1',
      nombre: 'Ana Pérez',
      institucionUid: 'i-1',
    });
    expect(participante?.institucionUid).toBe('i-1');
  });
});

describe('aParticipantesReunion', () => {
  it('normaliza items y la cabecera de la reunión', () => {
    const resultado = aParticipantesReunion({
      items: [
        {
          actorId: 'a-1',
          nombre: '  Quispe Ramos, Juan  ',
          cargo: 'Presidente',
          organizacion: 'OSPA',
          asistencia: true,
          tieneTelefono: true,
        },
        { actorId: '', nombre: 'Sin id' },
      ],
      reunion: {
        id: 'r-1',
        codigo: 'REU-001',
        titulo: 'Mesa',
        fecha: '2026-12-10',
        lugar: null,
        casoCodigo: null,
        casoNombre: null,
        asistentes: 1,
        programada: true,
      },
    });

    expect(resultado.items).toEqual([
      {
        actorId: 'a-1',
        nombre: 'Quispe Ramos, Juan',
        cargo: 'Presidente',
        organizacion: 'OSPA',
        asistencia: true,
        tieneTelefono: true,
      },
    ]);
    expect(resultado.reunion?.programada).toBe(true);
    expect(resultado.reunion?.asistentes).toBe(1);
  });

  it('tolera una respuesta vacía o inválida', () => {
    expect(aParticipantesReunion(null)).toEqual({ items: [], reunion: null });
    expect(aParticipanteReunion({ nombre: 'Sin id' })).toBeNull();
  });
});

describe('aActorOpcion', () => {
  it('incluye el cargo para mostrarlo al añadir participantes', () => {
    const actor = aActorOpcion({
      id: 'a-1',
      nombre: 'Ana Pérez',
      tipo: 'Actor social',
      organizacionAncla: 'Gremio',
      cargo: 'Dirigente',
    });

    expect(actor).toEqual({
      id: 'a-1',
      nombre: 'Ana Pérez',
      tipo: 'Actor social',
      institucion: 'Gremio',
      cargo: 'Dirigente',
    });
  });
});
