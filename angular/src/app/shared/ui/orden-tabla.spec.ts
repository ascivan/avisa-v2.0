import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';

import {
  MAX_ORDEN,
  OrdenServidor,
  OrdenTabla,
  ariaSortDe,
  crearOrdenServidorUrl,
  indicadorDe,
  normalizarOrden,
  ordenarFilas,
  parsearOrdenUrl,
  prioridadDe,
  serializarOrden,
  siguienteOrden,
  type DireccionOrden,
  type OrdenColumna,
} from './orden-tabla';

const asc = (clave: string): OrdenColumna => ({ clave, direccion: 'asc' });
const desc = (clave: string): OrdenColumna => ({ clave, direccion: 'desc' });

describe('normalizarOrden', () => {
  it('acepta una columna o una lista y completa la dirección con asc', () => {
    expect(normalizarOrden(null)).toEqual([]);
    expect(normalizarOrden(undefined)).toEqual([]);
    expect(normalizarOrden({ clave: 'a', direccion: 'desc' })).toEqual([desc('a')]);
    expect(
      normalizarOrden([
        { clave: 'a', direccion: 'desc' },
        { clave: 'b', direccion: undefined as unknown as DireccionOrden },
      ]),
    ).toEqual([desc('a'), asc('b')]);
  });

  it('deduplica por clave, gana la primera, y respeta el tope', () => {
    expect(normalizarOrden([asc('a'), desc('a'), asc('b')])).toEqual([asc('a'), asc('b')]);
    expect(
      normalizarOrden([asc('a'), asc('b'), asc('c'), asc('d'), asc('e')]),
    ).toHaveLength(MAX_ORDEN);
    expect(normalizarOrden([asc('a'), asc('b'), asc('c'), asc('d'), asc('e')])).toEqual([
      asc('a'),
      asc('b'),
      asc('c'),
      asc('d'),
    ]);
  });

  it('ignora claves vacías', () => {
    expect(normalizarOrden([asc(''), asc('a')])).toEqual([asc('a')]);
  });
});

describe('siguienteOrden', () => {
  it('reemplaza la ordenación al activar una columna sin acumular', () => {
    expect(siguienteOrden([asc('a'), desc('b')], 'c')).toEqual([asc('c')]);
  });

  it('añade al final cuando se acumula', () => {
    expect(siguienteOrden([asc('a')], 'b', { acumular: true })).toEqual([asc('a'), asc('b')]);
  });

  it('cicla asc → desc sobre la misma columna', () => {
    expect(siguienteOrden([asc('a'), desc('b')], 'a')).toEqual([desc('a'), desc('b')]);
  });

  it('quita la columna al pasar de desc y compacta prioridades', () => {
    expect(siguienteOrden([asc('a'), desc('b'), asc('c')], 'b')).toEqual([asc('a'), asc('c')]);
  });

  it('al acumular en el tope descarta la última prioridad antes de añadir', () => {
    const lleno = [asc('a'), asc('b'), asc('c'), asc('d')];
    expect(siguienteOrden(lleno, 'e', { acumular: true })).toEqual([
      asc('a'),
      asc('b'),
      asc('c'),
      asc('e'),
    ]);
  });

  it('no muta la lista recibida', () => {
    const actual = [asc('a')];
    siguienteOrden(actual, 'a');
    expect(actual).toEqual([asc('a')]);
  });
});

describe('ordenarFilas', () => {
  type Fila = { grupo: string | null; valor: number | null; nombre: string };

  it('aplica varios criterios en orden', () => {
    const filas: Fila[] = [
      { grupo: 'B', valor: 1, nombre: 'b1' },
      { grupo: 'A', valor: 1, nombre: 'a1' },
      { grupo: 'A', valor: 3, nombre: 'a3' },
      { grupo: 'B', valor: 2, nombre: 'b2' },
    ];

    const resultado = ordenarFilas(filas, [
      { acceso: (fila) => fila.grupo, direccion: 'asc' },
      { acceso: (fila) => fila.valor, direccion: 'desc' },
    ]);

    expect(resultado.map((fila) => fila.nombre)).toEqual(['a3', 'a1', 'b2', 'b1']);
  });

  it('deja los huecos al final sin importar la dirección', () => {
    const filas: Fila[] = [
      { grupo: 'A', valor: 2, nombre: 'dos' },
      { grupo: 'A', valor: null, nombre: 'nulo' },
      { grupo: 'A', valor: 1, nombre: 'uno' },
      { grupo: 'A', valor: null, nombre: 'nulo-2' },
    ];

    const ascendente = ordenarFilas(filas, [
      { acceso: (fila) => fila.valor, direccion: 'asc' },
    ]);
    const descendente = ordenarFilas(filas, [
      { acceso: (fila) => fila.valor, direccion: 'desc' },
    ]);

    expect(ascendente.map((fila) => fila.nombre)).toEqual(['uno', 'dos', 'nulo', 'nulo-2']);
    expect(descendente.map((fila) => fila.nombre)).toEqual(['dos', 'uno', 'nulo', 'nulo-2']);
  });

  it('pasa al siguiente criterio cuando ambos valores están vacíos', () => {
    const filas: Fila[] = [
      { grupo: null, valor: 2, nombre: 'n2' },
      { grupo: null, valor: 1, nombre: 'n1' },
      { grupo: 'A', valor: 9, nombre: 'a9' },
    ];

    const resultado = ordenarFilas(filas, [
      { acceso: (fila) => fila.grupo, direccion: 'asc' },
      { acceso: (fila) => fila.valor, direccion: 'asc' },
    ]);

    expect(resultado.map((fila) => fila.nombre)).toEqual(['a9', 'n1', 'n2']);
  });

  it('conserva el orden original en empates completos', () => {
    const filas: Fila[] = [
      { grupo: 'A', valor: 1, nombre: 'primera' },
      { grupo: 'A', valor: 1, nombre: 'segunda' },
      { grupo: 'A', valor: 1, nombre: 'tercera' },
    ];

    const resultado = ordenarFilas(filas, [
      { acceso: (fila) => fila.grupo, direccion: 'asc' },
      { acceso: (fila) => fila.valor, direccion: 'desc' },
    ]);

    expect(resultado.map((fila) => fila.nombre)).toEqual(['primera', 'segunda', 'tercera']);
  });

  it('sin criterios devuelve una copia', () => {
    const filas: Fila[] = [{ grupo: 'A', valor: 1, nombre: 'a' }];
    const resultado = ordenarFilas(filas, []);
    expect(resultado).toEqual(filas);
    expect(resultado).not.toBe(filas);
  });
});

describe('parsearOrdenUrl y serializarOrden', () => {
  it('reconoce primero un valor legado exacto', () => {
    const legado = { prioridad: desc('prioridad') };
    expect(parsearOrdenUrl('prioridad', legado)).toEqual([desc('prioridad')]);
  });

  it('interpreta varias columnas separadas por coma', () => {
    expect(parsearOrdenUrl('a:desc,b:asc,c')).toEqual([desc('a'), asc('b'), asc('c')]);
  });

  it('deduplica, respeta el tope y usa asc por defecto', () => {
    expect(parsearOrdenUrl('a:desc,a:asc,b:raro')).toEqual([desc('a'), asc('b')]);
    expect(parsearOrdenUrl('a:asc,b:asc,c:asc,d:asc,e:asc')).toHaveLength(MAX_ORDEN);
    expect(parsearOrdenUrl(' , a:asc , , ')).toEqual([asc('a')]);
    expect(parsearOrdenUrl(null)).toEqual([]);
    expect(parsearOrdenUrl('')).toEqual([]);
  });

  it('serializa como clave:dir separada por comas', () => {
    expect(serializarOrden([asc('a'), desc('b')])).toBe('a:asc,b:desc');
    expect(serializarOrden([])).toBe('');
    expect(serializarOrden([asc('a'), desc('a')])).toBe('a:asc');
  });
});

describe('ariaSortDe, indicadorDe y prioridadDe', () => {
  const ordenes = [asc('a'), desc('b')];

  it('marca la primaria con su dirección y las secundarias como other', () => {
    expect(ariaSortDe(ordenes, 'a')).toBe('ascending');
    expect(ariaSortDe(ordenes, 'b')).toBe('other');
    expect(ariaSortDe(ordenes, 'c')).toBe('none');
    expect(ariaSortDe([desc('a')], 'a')).toBe('descending');
  });

  it('devuelve la dirección visible de cualquier columna activa', () => {
    expect(indicadorDe(ordenes, 'a')).toBe('asc');
    expect(indicadorDe(ordenes, 'b')).toBe('desc');
    expect(indicadorDe(ordenes, 'c')).toBe('');
  });

  it('numera las prioridades desde 1 y devuelve null si no participa', () => {
    expect(prioridadDe(ordenes, 'a')).toBe(1);
    expect(prioridadDe(ordenes, 'b')).toBe(2);
    expect(prioridadDe(ordenes, 'c')).toBeNull();
  });
});

describe('OrdenTabla', () => {
  type Fila = { grupo: string; valor: number };

  it('acumula columnas, ordena por todas y expone compatibilidad de la primera', () => {
    const orden = new OrdenTabla<Fila>();
    orden.alternar('grupo');
    orden.alternar('valor', { acumular: true });

    expect(orden.ordenes()).toEqual([asc('grupo'), asc('valor')]);
    expect(orden.columna()).toBe('grupo');
    expect(orden.direccion()).toBe('asc');

    const filas: Fila[] = [
      { grupo: 'B', valor: 1 },
      { grupo: 'A', valor: 1 },
      { grupo: 'A', valor: 3 },
    ];
    const resultado = orden.ordenar(filas, {
      grupo: (fila) => fila.grupo,
      valor: (fila) => fila.valor,
    });
    expect(resultado).toEqual([
      { grupo: 'A', valor: 1 },
      { grupo: 'A', valor: 3 },
      { grupo: 'B', valor: 1 },
    ]);
  });

  it('limpia la ordenación', () => {
    const orden = new OrdenTabla<Fila>();
    orden.alternar('grupo');
    orden.alternar('valor', { acumular: true });
    orden.limpiar();

    expect(orden.ordenes()).toEqual([]);
    expect(orden.columna()).toBeNull();
    expect(orden.direccion()).toBe('asc');
  });
});

describe('OrdenServidor', () => {
  it('usa la forma nueva con lista completa y permite limpiar', () => {
    const estado = signal<readonly OrdenColumna[]>([]);
    const control = new OrdenServidor(
      () => estado(),
      (ordenes) => estado.set(ordenes),
    );

    control.alternar('a');
    expect(estado()).toEqual([asc('a')]);
    expect(control.ordenes()).toEqual([asc('a')]);

    control.alternar('b', { acumular: true });
    expect(estado()).toEqual([asc('a'), asc('b')]);
    expect(control.ordenes()).toEqual([asc('a'), asc('b')]);

    control.alternar('a');
    expect(estado()).toEqual([desc('a'), asc('b')]);

    control.limpiar();
    expect(estado()).toEqual([]);
    expect(control.ordenes()).toEqual([]);
  });

  it('conserva el comportamiento antiguo de columna/dirección', () => {
    const columna = signal<string | null>(null);
    const direccion = signal<DireccionOrden>('asc');
    const control = new OrdenServidor(
      () => ({ columna: columna(), direccion: direccion() }),
      (nuevaColumna, nuevaDireccion) => {
        columna.set(nuevaColumna);
        direccion.set(nuevaDireccion);
      },
    );

    expect(control.ordenes()).toEqual([]);

    control.alternar('a');
    expect(columna()).toBe('a');
    expect(direccion()).toBe('asc');
    expect(control.ordenes()).toEqual([asc('a')]);

    control.alternar('a');
    expect(direccion()).toBe('desc');
    expect(control.ordenes()).toEqual([desc('a')]);

    control.alternar('a');
    expect(direccion()).toBe('asc');

    control.alternar('b');
    expect(columna()).toBe('b');
    expect(direccion()).toBe('asc');

    control.limpiar();
    expect(columna()).toBe('b');
    expect(direccion()).toBe('asc');
  });

  it('crearOrdenServidorUrl lee, interpreta legado y serializa', () => {
    const url = signal<string | null>('prioridad');
    const control = crearOrdenServidorUrl({
      leer: () => url(),
      escribir: (sort) => url.set(sort),
      legado: { prioridad: asc('prioridad') },
    });

    expect(control.ordenes()).toEqual([asc('prioridad')]);

    control.alternar('fecha', { acumular: true });
    expect(url()).toBe('prioridad:asc,fecha:asc');
    expect(control.ordenes()).toEqual([asc('prioridad'), asc('fecha')]);

    control.limpiar();
    expect(url()).toBe('');
    expect(control.ordenes()).toEqual([]);
  });
});
