import { computed, signal, type Signal } from '@angular/core';

export type DireccionOrden = 'asc' | 'desc';

export type OrdenColumna = {
  clave: string;
  direccion: DireccionOrden;
};

export type OpcionesAlternar = {
  acumular?: boolean;
};

/** Tope de columnas en una ordenación acumulada. */
export const MAX_ORDEN = 4;

/**
 * Contrato que consume la directiva `th[appThOrden]` y `app-tabla`.
 *
 * Evita la varianza de los genéricos: la directiva sólo necesita el estado de
 * orden y las dos operaciones que lo cambian, no el tipo de fila.
 */
export interface ControlOrden {
  readonly ordenes: Signal<readonly OrdenColumna[]>;
  alternar(columna: string, opciones?: OpcionesAlternar): void;
  limpiar(): void;
}

/**
 * Normaliza una ordenación: acepta una columna o una lista, elimina claves
 * repetidas (gana la primera), respeta `MAX_ORDEN` y completa la dirección
 * ausente con `asc`.
 */
export function normalizarOrden(
  valor: OrdenColumna | readonly OrdenColumna[] | null | undefined,
): OrdenColumna[] {
  if (!valor) return [];

  const entrada = Array.isArray(valor) ? valor : [valor];
  const salida: OrdenColumna[] = [];
  const vistas = new Set<string>();

  for (const item of entrada) {
    if (!item || typeof item.clave !== 'string' || item.clave === '') continue;
    if (vistas.has(item.clave)) continue;
    vistas.add(item.clave);
    salida.push({
      clave: item.clave,
      direccion: item.direccion === 'desc' ? 'desc' : 'asc',
    });
    if (salida.length >= MAX_ORDEN) break;
  }

  return salida;
}

/**
 * Siguiente estado de una ordenación acumulada.
 *
 * - Columna inactiva sin `acumular`: reemplaza la ordenación por esa columna.
 * - Columna inactiva con `acumular`: la añade al final; si ya está en el tope,
 *   descarta la de menor prioridad (la última).
 * - Columna activa en `asc`: la pasa a `desc`.
 * - Columna activa en `desc`: la quita y compacta las prioridades.
 */
export function siguienteOrden(
  actual: readonly OrdenColumna[],
  clave: string,
  opciones?: OpcionesAlternar,
): OrdenColumna[] {
  const lista = normalizarOrden(actual);
  const indice = lista.findIndex((item) => item.clave === clave);

  if (indice < 0) {
    if (!opciones?.acumular) return [{ clave, direccion: 'asc' }];
    const base = lista.length >= MAX_ORDEN ? lista.slice(0, MAX_ORDEN - 1) : lista;
    return [...base, { clave, direccion: 'asc' }];
  }

  if (lista[indice].direccion === 'asc') {
    return lista.map((item, i) =>
      i === indice ? { clave: item.clave, direccion: 'desc' } : item,
    );
  }

  return lista.filter((_, i) => i !== indice);
}

/**
 * Ordena filas aplicando los criterios en orden.
 *
 * Un hueco (nulo, `undefined` o cadena vacía) queda siempre al final, sin
 * importar la dirección. Si ambos valores están vacíos se pasa al siguiente
 * criterio; si sólo uno lo está, decide ese criterio. El empate final conserva
 * el orden original (ordenación estable).
 */
export function ordenarFilas<T>(
  filas: readonly T[],
  criterios: readonly { acceso: (fila: T) => unknown; direccion: DireccionOrden }[],
): T[] {
  if (criterios.length === 0) return [...filas];

  const decoradas = filas.map((fila, indice) => ({ fila, indice }));
  decoradas.sort((a, b) => {
    for (const criterio of criterios) {
      const valorA = criterio.acceso(a.fila);
      const valorB = criterio.acceso(b.fila);
      const vacioA = esVacio(valorA);
      const vacioB = esVacio(valorB);

      if (vacioA && vacioB) continue;
      if (vacioA) return 1;
      if (vacioB) return -1;

      const orden = comparar(valorA, valorB);
      if (orden !== 0) return criterio.direccion === 'asc' ? orden : -orden;
    }
    return a.indice - b.indice;
  });

  return decoradas.map((item) => item.fila);
}

/** `aria-sort` de una columna: la primaria lleva dirección; las secundarias `other`. */
export function ariaSortDe(
  ordenes: readonly OrdenColumna[],
  clave: string,
): 'ascending' | 'descending' | 'none' | 'other' {
  const lista = normalizarOrden(ordenes);
  const indice = lista.findIndex((item) => item.clave === clave);
  if (indice < 0) return 'none';
  if (indice > 0) return 'other';
  return lista[0].direccion === 'asc' ? 'ascending' : 'descending';
}

/** Flecha visible de una columna activa, sea primaria o secundaria. */
export function indicadorDe(ordenes: readonly OrdenColumna[], clave: string): 'asc' | 'desc' | '' {
  const item = normalizarOrden(ordenes).find((orden) => orden.clave === clave);
  return item ? item.direccion : '';
}

/** Prioridad 1-based de una columna activa, o `null` si no participa. */
export function prioridadDe(ordenes: readonly OrdenColumna[], clave: string): number | null {
  const indice = normalizarOrden(ordenes).findIndex((orden) => orden.clave === clave);
  return indice < 0 ? null : indice + 1;
}

/**
 * Lee una ordenación de la URL.
 *
 * Primero busca una coincidencia exacta en el mapa `legado` (valores antiguos
 * de una sola columna); si no, interpreta `clave:asc|desc,clave:asc|desc`.
 */
export function parsearOrdenUrl(
  valor: string | null | undefined,
  legado: Record<string, OrdenColumna> = {},
): OrdenColumna[] {
  if (!valor) return [];

  if (Object.prototype.hasOwnProperty.call(legado, valor)) {
    return normalizarOrden(legado[valor]);
  }

  const resultado: OrdenColumna[] = [];
  for (const segmento of valor.split(',')) {
    const texto = segmento.trim();
    if (!texto) continue;

    const separador = texto.indexOf(':');
    const clave = (separador < 0 ? texto : texto.slice(0, separador)).trim();
    if (!clave) continue;

    const direccionBruta =
      separador < 0 ? '' : texto.slice(separador + 1).trim().toLowerCase();
    resultado.push({
      clave,
      direccion: direccionBruta === 'desc' ? 'desc' : 'asc',
    });
  }

  return normalizarOrden(resultado);
}

/** Serializa una ordenación como `clave:dir,clave:dir`. */
export function serializarOrden(ordenes: readonly OrdenColumna[]): string {
  return normalizarOrden(ordenes)
    .map((orden) => `${orden.clave}:${orden.direccion}`)
    .join(',');
}

/**
 * Orden de una tabla paginada: ordenación acumulada en memoria.
 *
 * Ordena la página visible (las filas ya cargadas). Sin columna activa devuelve
 * una copia con el orden original para no alterar el orden del servidor. Cada
 * pantalla crea su propia instancia.
 */
export class OrdenTabla<T> implements ControlOrden {
  private readonly _ordenes = signal<OrdenColumna[]>([]);

  readonly ordenes = this._ordenes.asReadonly();

  /** Compatibilidad: primera columna activa. */
  readonly columna = computed(() => this._ordenes()[0]?.clave ?? null);
  /** Compatibilidad: dirección de la primera columna activa. */
  readonly direccion = computed<DireccionOrden>(() => this._ordenes()[0]?.direccion ?? 'asc');

  alternar(columna: string, opciones?: OpcionesAlternar): void {
    this._ordenes.set(siguienteOrden(this._ordenes(), columna, opciones));
  }

  limpiar(): void {
    this._ordenes.set([]);
  }

  ordenar(filas: readonly T[], accesores: Record<string, (fila: T) => unknown>): T[] {
    const criterios = this._ordenes().flatMap((orden) => {
      if (!Object.prototype.hasOwnProperty.call(accesores, orden.clave)) return [];
      return [{ acceso: accesores[orden.clave], direccion: orden.direccion }];
    });
    if (criterios.length === 0) return [...filas];
    return ordenarFilas(filas, criterios);
  }

  /** Compatibilidad con el contrato anterior de la directiva. */
  ariaSort(columna: string): 'ascending' | 'descending' | 'none' | 'other' {
    return ariaSortDe(this._ordenes(), columna);
  }

  /** Compatibilidad con el contrato anterior de la directiva. */
  indicador(columna: string): 'asc' | 'desc' | '' {
    return indicadorDe(this._ordenes(), columna);
  }
}

type LecturaOrdenServidor =
  | (() => readonly OrdenColumna[])
  | (() => { columna: string | null; direccion: DireccionOrden });

type CambioOrdenServidor =
  | ((ordenes: readonly OrdenColumna[]) => void)
  | ((columna: string, direccion: DireccionOrden) => void);

function esListaOrden(valor: unknown): valor is readonly OrdenColumna[] {
  return Array.isArray(valor);
}

/**
 * Orden de una tabla paginada en el servidor.
 *
 * El estado vive en la pantalla (URL o señales) y aquí sólo se traduce el clic
 * en cabecera a un cambio de ordenación. La forma nueva trabaja con la lista
 * completa; se conserva la forma antigua `(columna, direccion)` para no romper
 * las pantallas pendientes de migrar.
 */
export class OrdenServidor implements ControlOrden {
  constructor(
    leer: () => readonly OrdenColumna[],
    cambiar: (ordenes: readonly OrdenColumna[]) => void,
  );
  constructor(
    leer: () => { columna: string | null; direccion: DireccionOrden },
    cambiar: (columna: string, direccion: DireccionOrden) => void,
  );
  constructor(
    private readonly leer: LecturaOrdenServidor,
    private readonly cambiar: CambioOrdenServidor,
  ) {}

  readonly ordenes: Signal<readonly OrdenColumna[]> = computed(() => {
    const valor = this.leer();
    if (esListaOrden(valor)) return normalizarOrden(valor);
    return valor.columna ? [{ clave: valor.columna, direccion: valor.direccion }] : [];
  });

  alternar(columna: string, opciones?: OpcionesAlternar): void {
    const valor = this.leer();
    if (esListaOrden(valor)) {
      const siguiente = siguienteOrden(valor, columna, opciones);
      (this.cambiar as (ordenes: readonly OrdenColumna[]) => void)(siguiente);
      return;
    }

    const cambiar = this.cambiar as (columna: string, direccion: DireccionOrden) => void;
    if (valor.columna !== columna) {
      cambiar(columna, 'asc');
      return;
    }
    cambiar(columna, valor.direccion === 'asc' ? 'desc' : 'asc');
  }

  limpiar(): void {
    const valor = this.leer();
    if (esListaOrden(valor)) {
      (this.cambiar as (ordenes: readonly OrdenColumna[]) => void)([]);
    }
    // En la forma antigua no existe «sin orden»: se conserva el comportamiento.
  }
}

/**
 * Crea un `OrdenServidor` respaldado por la URL.
 *
 * `leer` devuelve el parámetro crudo (`sort`, `orden`…); `escribir` recibe el
 * valor serializado. `legado` permite reconocer valores antiguos de una sola
 * columna.
 */
export function crearOrdenServidorUrl(opciones: {
  leer: () => string | null | undefined;
  escribir: (sort: string) => void;
  legado?: Record<string, OrdenColumna>;
}): OrdenServidor {
  return new OrdenServidor(
    () => parsearOrdenUrl(opciones.leer(), opciones.legado),
    (ordenes) => opciones.escribir(serializarOrden(ordenes)),
  );
}

function esVacio(valor: unknown): boolean {
  return valor === null || valor === undefined || valor === '';
}

/**
 * Compara números, booleanos, fechas ISO y texto (español). Nulos al final.
 * Las claves compuestas son arrays: se comparan posición a posición.
 */
export function comparar(a: unknown, b: unknown): number {
  if (esVacio(a) && esVacio(b)) return 0;
  if (esVacio(a)) return 1;
  if (esVacio(b)) return -1;

  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      const orden = comparar(a[i], b[i]);
      if (orden !== 0) return orden;
    }
    return a.length - b.length;
  }

  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);

  return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
}
