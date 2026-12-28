import { describe, expect, it } from 'vitest';

import {
  STOPWORDS_ES,
  contieneKeyword,
  contarPalabras,
  filtrarMensajes,
  normalizarTermino,
  normalizarTexto,
  tokenizar,
} from './extraccion.palabras';

describe('normalización y tokenización', () => {
  it('pasa a minúsculas, quita tildes y signos, y colapsa espacios', () => {
    expect(normalizarTexto('  ¡Sequía, AGUA potable!  ')).toBe('sequia agua potable');
    expect(normalizarTexto('Niño / Piura-2026')).toBe('nino piura 2026');
    expect(normalizarTermino('  Mesa   de  Diálogo ')).toBe('mesa de dialogo');
  });

  it('descarta tokens cortos, números puros y stopwords', () => {
    expect(tokenizar('La sequía en Piura 2026 de agua')).toEqual(['sequia', 'piura', 'agua']);
    expect(tokenizar('de la y a ok')).toEqual([]);
    expect(tokenizar('')).toEqual([]);
  });

  it('incluye las muletillas de mensajería en las stopwords', () => {
    for (const palabra of ['hola', 'gracias', 'estimado', 'adjunto', 'mensaje', 'grupo']) {
      expect(STOPWORDS_ES.has(palabra)).toBe(true);
    }
  });
});

describe('conteo de palabras repetidas', () => {
  it('cuenta frecuencia y mensajes, y ordena por frecuencia, mensajes y alfabético', () => {
    const resultado = contarPalabras([
      'agua agua sequia',
      'agua sequia',
      'sequia',
    ]);

    expect(resultado).toEqual([
      { palabra: 'sequia', frecuencia: 3, mensajes: 3 },
      { palabra: 'agua', frecuencia: 3, mensajes: 2 },
    ]);
  });

  it('aplica minFrecuencia por defecto en 2 y permite bajarla', () => {
    expect(contarPalabras(['agua sequia', 'agua'])).toEqual([
      { palabra: 'agua', frecuencia: 2, mensajes: 2 },
    ]);

    expect(contarPalabras(['agua sequia', 'agua'], { minFrecuencia: 1 })).toEqual([
      { palabra: 'agua', frecuencia: 2, mensajes: 2 },
      { palabra: 'sequia', frecuencia: 1, mensajes: 1 },
    ]);
  });

  it('respeta el límite de sugerencias', () => {
    const resultado = contarPalabras(['agua agua agua sequia sequia piura piura'], { limite: 2 });
    expect(resultado.map((item) => item.palabra)).toEqual(['agua', 'piura']);
  });

  it('excluye términos guardados o seleccionados, normalizando tildes', () => {
    const resultado = contarPalabras(['agua agua sequia sequia'], {
      excluir: new Set(['agua', 'SEQUÍA']),
    });
    expect(resultado).toEqual([]);
  });

  it('no sugiere stopwords', () => {
    const resultado = contarPalabras(['La sequía en Piura y la sequía en Piura']);
    expect(resultado.map((item) => item.palabra)).toEqual(['piura', 'sequia']);
  });

  it('cuenta sobre asunto + texto cuando se concatenan (correo)', () => {
    const resultado = contarPalabras(['Reporte de sequía Sequía en Piura']);
    expect(resultado).toEqual([
      { palabra: 'sequia', frecuencia: 2, mensajes: 1 },
    ]);
  });
});

describe('coincidencia de keywords', () => {
  it('encuentra una palabra simple sin distinguir tildes ni mayúsculas', () => {
    expect(contieneKeyword('Se confirma la reunión de mañana', 'REUNION')).toBe(true);
  });

  it('encuentra una frase por tokens contiguos', () => {
    expect(contieneKeyword('Se confirma la reunión de mañana', 'reunion manana')).toBe(true);
    expect(contieneKeyword('Se confirma la reunión de mañana', 'reunion de manana')).toBe(true);
    expect(contieneKeyword('Se confirma la reunión de mañana', 'manana reunion')).toBe(false);
  });

  it('no produce falsos positivos por subcadena', () => {
    expect(contieneKeyword('El aguacate está maduro', 'agua')).toBe(false);
    expect(contieneKeyword('El aguacate está maduro', 'aguacate')).toBe(true);
    expect(contieneKeyword('Sequías prolongadas', 'sequia')).toBe(false);
  });

  it('ignora keywords vacías o formadas sólo por stopwords', () => {
    expect(contieneKeyword('La reunión de mañana', '')).toBe(false);
    expect(contieneKeyword('La reunión de mañana', 'de la')).toBe(false);
  });
});

describe('filtrado de mensajes', () => {
  const mensajes = [
    { id: '1', texto: 'Sequía en Piura', asunto: null },
    { id: '2', texto: 'Lluvias en Tumbes', asunto: null },
    { id: '3', texto: 'Sequía y lluvias en Piura', asunto: null },
  ];

  it('devuelve todos cuando no hay keywords', () => {
    expect(filtrarMensajes(mensajes, [], 'cualquiera')).toEqual(mensajes);
    expect(filtrarMensajes(mensajes, ['   '], 'todas')).toEqual(mensajes);
  });

  it('con modo cualquiera basta una keyword', () => {
    expect(filtrarMensajes(mensajes, ['sequia'], 'cualquiera').map((m) => m.id)).toEqual([
      '1',
      '3',
    ]);
    expect(filtrarMensajes(mensajes, ['sequia', 'tumbes'], 'cualquiera').map((m) => m.id)).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('con modo todas deben aparecer todas las keywords', () => {
    expect(filtrarMensajes(mensajes, ['sequia', 'piura'], 'todas').map((m) => m.id)).toEqual([
      '1',
      '3',
    ]);
    expect(filtrarMensajes(mensajes, ['sequia', 'tumbes'], 'todas')).toEqual([]);
  });

  it('devuelve vacío cuando ninguna keyword coincide', () => {
    expect(filtrarMensajes(mensajes, ['terremoto'], 'cualquiera')).toEqual([]);
  });

  it('compara sobre asunto + texto cuando el mensaje tiene asunto', () => {
    const correos = [
      { id: 'a', asunto: 'Reporte de sequía', texto: 'Adjunto el informe' },
      { id: 'b', asunto: 'Invitación', texto: 'Reunión de coordinación' },
    ];

    expect(filtrarMensajes(correos, ['sequia'], 'cualquiera').map((m) => m.id)).toEqual(['a']);
    expect(filtrarMensajes(correos, ['informe'], 'cualquiera').map((m) => m.id)).toEqual(['a']);
    expect(filtrarMensajes(correos, ['sequia', 'informe'], 'todas').map((m) => m.id)).toEqual(['a']);
  });
});
