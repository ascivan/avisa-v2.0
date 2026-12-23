/**
 * Directorio: contrato de `GET /api/v1/actors` y vocabulario congelado.
 *
 * La API devuelve los campos ya en camelCase y el tipo/función/perfil resueltos
 * por catálogo (`cat_tipos_actor`, `cat_roles_actor`, `cat_perfiles_actor`). Aquí
 * se normaliza la forma y se alinean las etiquetas con la Guía §7.4; la plantilla
 * no conoce variantes ni guiones bajos.
 *
 * El `email` del listado (`core.actores.email_contacto`) se mapea como dato de
 * contacto de la tabla. No es la PII auditada: el DNI y el teléfono sólo salen
 * por el endpoint `/pii`, y el correo de contacto se distingue del correo
 * personal de esa ficha. El listado no devuelve teléfono, así que la columna
 * correspondiente queda vacía hasta que la ficha pide la PII con motivo.
 */

import {
  booleano,
  esRegistro,
  fechaIso,
  leer,
  lista,
  numero,
  texto,
  type Registro,
} from '../../dominio/mapeo';
import { formatearFechaCompacta } from '../../shared/formato-fecha';

/** `core.cat_tipos_actor.nombre`. Los tres valores del catálogo, congelados. */
export const TIPO_ACTOR_PUBLICO = 'Actor público';

/**
 * Vocabulario del directorio, en un solo sitio.
 *
 * - **Organización**: `core.actores` con naturaleza `organizacion`.
 * - **Institución**: una organización con tipo `Actor público`. No es una
 *   entidad, una tabla ni una página distinta: es la misma ficha con ese tipo
 *   y su nivel de gobierno (Nacional/Regional/Local). El menú «Nuevo» y el
 *   importador ofrecen «Institución» como atajo a esa combinación.
 */
export const TIPOS_ACTOR = [TIPO_ACTOR_PUBLICO, 'Actor social', 'Actor privado'] as const;

/** `core.cat_roles_actor.nombre` según la Guía §7.4.2. */
export const FUNCIONES_ACTOR = [
  'Principal',
  'Secundario',
  'Tercero imparcial',
  'No determinado',
] as const;

/** `core.cat_perfiles_actor.nombre` según la Guía §8.2.4. */
export const POSICIONAMIENTOS_ACTOR = ['Dialogante', 'Legitimante', 'Conflictivo'] as const;

/**
 * `core.actores.naturaleza`. No es un catálogo: la base usa estos dos códigos.
 * Las etiquetas son la única traducción de este archivo.
 */
export const NATURALEZAS = [
  { valor: 'persona', etiqueta: 'Persona' },
  { valor: 'organizacion', etiqueta: 'Organización' },
] as const;

export type ActorDirectorio = {
  id: string;
  nombre: string;
  abreviatura: string | null;
  /** Etiqueta legible: `Persona`, `Organización` o el valor crudo si no se reconoce. */
  naturaleza: string;
  /** `Actor público` · `Actor social` · `Actor privado`. */
  tipo: string | null;
  /** `Principal` · `Secundario` · `Tercero imparcial` · `No determinado`. */
  funcion: string | null;
  /** `Dialogante` · `Legitimante` · `Conflictivo`. */
  posicionamiento: string | null;
  cargo: string | null;
  nivelGobierno: string | null;
  categoria: string | null;
  /** Correo de contacto del listado (`email_contacto`); no es la PII auditada. */
  email?: string | null;
  /** Teléfono de contacto si el listado lo trae; suele llegar sólo por `/pii`. */
  telefono?: string | null;
  region: string | null;
  distrito: string | null;
  /** `core.distritos.id` del distrito declarado; `null` si no tiene. */
  distritoId?: number | null;
  /**
   * `core.provincias.nombre`, derivada de `distrito_id` por la API. Opcional
   * para no romper los literales existentes que no la declaran.
   */
  provincia?: string | null;
  organizacionAncla: string | null;
  validado: boolean;
  activo: boolean;
  clasificacion: number;
  perfil: string | null;
  /** Marca de prioridad del actor (A-S1/A-S6). */
  priorizado?: boolean;
  /** `MANUAL` o `AUTOMATICO`: origen de la marca «Priorizado». */
  priorizadoOrigen?: string | null;
  /** Alta rápida pendiente de completar (A-S9). */
  porCompletar?: boolean;
  /**
   * `core.cat_nivel_identificacion.codigo` (`IDENTIFICADO_DNI`, `SEUDONIMO`…).
   * Opcional para no romper los literales de los specs del directorio.
   */
  nivelIdentificacion?: string | null;
  /** Sólo organizaciones: OSPA capturada, no validada contra padrón. */
  expedienteOspa?: string | null;
  estadoOspa?: string | null;
  vigenciaDesde?: string | null;
  vigenciaHasta?: string | null;
  /** RUC de la organización (`core.organizaciones.ruc`), no PII. */
  ruc?: string | null;
  /**
   * Cantidad de afiliados capturada en `core.organizaciones.numero_integrantes`.
   * Es un conteo declarado, no PII; sólo aplica a organizaciones.
   */
  numeroIntegrantes?: number | null;
  /**
   * Locales donde el actor figura como responsable. La API todavía no los
   * expone: `core.local_responsables` no tiene `actor_uid` y está vacía, así
   * que hoy llega `[]` y la ficha no pinta la sección. El mapeo ya la lee para
   * que, en cuanto exista el JOIN, la vista funcione sin cambios.
   */
  localesDelActor: LocalDeActor[];
};

/** Local del directorio reducido a lo que pinta la ficha del actor. */
export type LocalDeActor = {
  id: string;
  codigo: string | null;
  nombre: string;
  direccion: string | null;
};

/** Pertenencia vigente de una persona a una organización. */
export type MembresiaActor = {
  /** `core.actor_membresia.persona_uid`. */
  actorId: string;
  /** `core.actor_membresia.organizacion_uid`. */
  organizacionId: string;
  nombre: string;
  cargo: string | null;
  /** Fechas ISO `YYYY-MM-DD` del vínculo; `null` si no están declaradas. */
  desde: string | null;
  hasta: string | null;
};

/** `GET /api/v1/catalogs` reducido a lo que necesita el filtro de tipo. */
export type OpcionCatalogo = {
  valor: string;
  etiqueta: string;
};

export type CatalogosDirectorio = {
  tiposActor: OpcionCatalogo[];
  regiones: OpcionCatalogo[];
  /** `core.cat_roles_actor` (Principal, Secundario…). */
  funcionesActor: OpcionCatalogo[];
  /** `core.cat_perfiles_actor` (Dialogante, Legitimante…). */
  perfilesActor: OpcionCatalogo[];
};

/**
 * Respaldo local de las 25 regiones de `core.regiones`, con los nombres exactos
 * que acepta el backend. Se usa cuando `/v1/catalogs` falla, para que el select
 * de la ficha no quede vacío y el usuario pueda elegir región igualmente.
 */
export const REGIONES_RESERVA: readonly OpcionCatalogo[] = [
  'Amazonas',
  'Ancash',
  'Apurimac',
  'Arequipa',
  'Ayacucho',
  'Cajamarca',
  'Callao',
  'Cusco',
  'Huancavelica',
  'Huanuco',
  'Ica',
  'Junin',
  'La Libertad',
  'Lambayeque',
  'Lima',
  'Loreto',
  'Madre de Dios',
  'Moquegua',
  'Pasco',
  'Piura',
  'Puno',
  'San Martín',
  'Tacna',
  'Tumbes',
  'Ucayali',
].map((nombre) => ({ valor: nombre, etiqueta: nombre }));

/** Datos personales descifrados. Nunca se guardan más allá de la vista abierta. */
export type DatosPersonales = {
  dni: string | null;
  email: string | null;
  telefono: string | null;
  /** `true` cuando la API responde 200 con los tres campos en `null`. */
  vacio: boolean;
  /**
   * `true` cuando el actor tiene fila en `core.actor_datos_personales`. Es lo
   * que separa «sin dato» (la fila existe pero el campo está vacío) de «no hay
   * ficha de datos personales» (el actor nunca registró PII).
   */
  tieneFicha: boolean;
};

/** Sin acentos, sin mayúsculas y con espacios colapsados, para comparar etiquetas. */
function claveDe(valor: string | null): string {
  return (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .trim();
}

/**
 * Resuelve una etiqueta congelada por coincidencia tolerante. Si el valor no está
 * en el vocabulario se devuelve tal cual llega: inventar una etiqueta sería
 * afirmar algo que la base no dice.
 */
function etiquetaDe(valor: string | null, permitidos: readonly string[]): string | null {
  if (!valor) return null;
  const clave = claveDe(valor);
  const encontrado = permitidos.find((opcion) => claveDe(opcion) === clave);
  return encontrado ?? valor.trim();
}

export function naturalezaDe(valor: string | null): string {
  const clave = claveDe(valor);
  const opcion = NATURALEZAS.find((naturaleza) => naturaleza.valor === clave);
  if (opcion) return opcion.etiqueta;
  return valor?.trim() || 'Sin determinar';
}

/** `replace(nivel_gobierno, '_', ' ')` ya viene aplicado; se normaliza por si acaso. */
export function nivelGobiernoDe(valor: string | null): string | null {
  const limpio = (valor ?? '').replace(/_/g, ' ').trim();
  return limpio || null;
}

/** Registro de `GET /api/v1/actors` → dominio del directorio. */
export function aActorDirectorio(bruto: unknown): ActorDirectorio {
  const registro = esRegistro(bruto) ? bruto : {};

  return {
    id: texto(registro, ['id', 'uid']) ?? '',
    nombre: texto(registro, ['nombre']) ?? 'Sin nombre',
    abreviatura: texto(registro, ['abreviatura']),
    naturaleza: naturalezaDe(texto(registro, ['naturaleza'])),
    tipo: etiquetaDe(texto(registro, ['tipo']), TIPOS_ACTOR),
    funcion: etiquetaDe(texto(registro, ['funcion']), FUNCIONES_ACTOR),
    posicionamiento: etiquetaDe(texto(registro, ['posicionamiento']), POSICIONAMIENTOS_ACTOR),
    cargo: texto(registro, ['cargo']),
    nivelGobierno: nivelGobiernoDe(texto(registro, ['nivelGobierno', 'nivel_gobierno'])),
    categoria: texto(registro, ['categoria']),
    email: texto(registro, ['email', 'emailContacto', 'email_contacto']),
    telefono: texto(registro, ['telefono', 'telefonoContacto', 'telefono_contacto']),
    region: texto(registro, ['region']),
    distrito: texto(registro, ['distrito']),
    distritoId: numero(registro, ['distritoId', 'distrito_id']),
    provincia: texto(registro, ['provincia']),
    organizacionAncla: texto(registro, ['organizacionAncla', 'organizacion_ancla']),
    validado: booleano(registro, ['validado']),
    activo: booleano(registro, ['activo']),
    clasificacion: numero(registro, ['clasificacion']) ?? 1,
    perfil: texto(registro, ['perfilDescripcion', 'perfil_descripcion']),
    priorizado: booleano(registro, ['priorizado']),
    priorizadoOrigen: texto(registro, ['priorizadoOrigen', 'priorizado_origen']),
    porCompletar: booleano(registro, ['porCompletar', 'por_completar']),
    nivelIdentificacion: texto(registro, ['nivelIdentificacion', 'nivel_identificacion']),
    expedienteOspa: texto(registro, ['expedienteOspa', 'expediente_ospa']),
    estadoOspa: texto(registro, ['estadoOspa', 'estado_ospa']),
    vigenciaDesde: fechaIso(texto(registro, ['vigenciaDesde', 'vigencia_desde'])),
    vigenciaHasta: fechaIso(texto(registro, ['vigenciaHasta', 'vigencia_hasta'])),
    ruc: texto(registro, ['ruc']),
    numeroIntegrantes: numero(registro, ['numeroIntegrantes', 'numero_integrantes']),
    localesDelActor: lista(registro, ['localesDelActor', 'locales_del_actor'])
      .map(aLocalDeActor)
      .filter((local): local is LocalDeActor => local !== null),
  };
}

/** Fila de `localesDelActor` → local mínimo de la ficha; descarta filas sin id. */
function aLocalDeActor(bruto: unknown): LocalDeActor | null {
  if (!esRegistro(bruto)) return null;
  const id = texto(bruto, ['id']);
  if (!id) return null;

  return {
    id,
    codigo: texto(bruto, ['codigo']),
    nombre: texto(bruto, ['nombre']) ?? 'Sin nombre',
    direccion: texto(bruto, ['direccion']),
  };
}

/** Registro de `GET /api/v1/actors/membresias` → membresía del directorio. */
export function aMembresiaActor(bruto: unknown): MembresiaActor | null {
  if (!esRegistro(bruto)) return null;
  const actorId = texto(bruto, ['actorId', 'actor_id']);
  const organizacionId = texto(bruto, ['organizacionId', 'organizacion_id']);
  const nombre = texto(bruto, ['nombre']);
  if (!actorId || !organizacionId || !nombre) return null;

  return {
    actorId,
    organizacionId,
    nombre,
    cargo: texto(bruto, ['cargo']),
    desde: fechaIso(texto(bruto, ['desde'])),
    hasta: fechaIso(texto(bruto, ['hasta'])),
  };
}

/** Caso donde participa el actor (`GET /api/v1/actors/:uid/casos`). */
export type CasoVinculadoActor = {
  codigo: string;
  nombre: string;
  /** Región del caso; `null` cuando ni el caso ni su distrito la resuelven. */
  region: string | null;
};

function aCasoVinculadoActor(bruto: unknown): CasoVinculadoActor | null {
  if (!esRegistro(bruto)) return null;
  const codigo = texto(bruto, ['codigo', 'code', 'codigoCaso', 'codigo_caso']);
  if (!codigo) return null;

  return {
    codigo,
    nombre: texto(bruto, ['nombre', 'nombreCaso', 'nombre_caso', 'title']) ?? 'Sin nombre',
    region: texto(bruto, ['region']),
  };
}

/**
 * `GET /api/v1/actors/:uid/casos` → casos del actor.
 *
 * El endpoint devuelve `{ casos: [...] }`; se acepta también un array directo o
 * `{ items: [...] }` (el sobre de los listados) para no atarse a un detalle del
 * transporte. Las filas sin código se descartan: no se puede enlazar un caso
 * que no tiene identificador.
 */
export function aCasosDeActor(bruto: unknown): CasoVinculadoActor[] {
  const filas = Array.isArray(bruto)
    ? bruto
    : esRegistro(bruto)
      ? lista(bruto, ['casos', 'items'])
      : [];

  return filas.map(aCasoVinculadoActor).filter((caso): caso is CasoVinculadoActor => caso !== null);
}

/**
 * Regiones de los casos del actor, sin repetir y en el orden en que aparecen.
 *
 * La mayoría de actores no declara región; la ficha muestra estas regiones con
 * la nota «Derivada de sus casos» en lugar de inventar una. Si ningún caso
 * resuelve región, la lista queda vacía y el campo se pinta como ausente.
 */
export function regionesDerivadasDeCasos(casos: readonly CasoVinculadoActor[]): string[] {
  const regiones: string[] = [];
  for (const caso of casos) {
    const region = caso.region?.trim();
    if (region && !regiones.includes(region)) regiones.push(region);
  }
  return regiones;
}

function aOpciones(bruto: unknown): OpcionCatalogo[] {
  if (!Array.isArray(bruto)) return [];

  const opciones: OpcionCatalogo[] = [];
  for (const item of bruto) {
    const registro: Registro = esRegistro(item) ? item : {};
    const valor = texto(registro, ['codigo', 'valor', 'nombre']);
    const etiqueta = texto(registro, ['etiqueta', 'nombre']) ?? valor;
    if (valor && etiqueta) opciones.push({ valor, etiqueta });
  }
  return opciones;
}

/**
 * `GET /api/v1/catalogs` → sólo los tipos de actor.
 *
 * El filtro de la API compara `cat_tipos_actor.nombre`, y el catálogo devuelve
 * `codigo === etiqueta === nombre`, así que se puede usar cualquiera de los dos.
 */
export function aCatalogosDirectorio(bruto: unknown): CatalogosDirectorio {
  const registro = esRegistro(bruto) ? bruto : {};
  const crudo = leer(registro, ['catalogs', 'catalogos']);
  const catalogo = esRegistro(crudo) ? crudo : {};

  return {
    tiposActor: aOpciones(leer(catalogo, ['tiposActor'])),
    regiones: aOpciones(leer(catalogo, ['regiones'])),
    funcionesActor: aOpciones(leer(catalogo, ['rolesActor', 'funcionesActor'])),
    perfilesActor: aOpciones(leer(catalogo, ['perfilesActor', 'posicionamientosActor'])),
  };
}

/** Un DNI o teléfono puede llegar como texto; se acepta número por si acaso. */
function datoPii(registro: Registro, claves: readonly string[]): string | null {
  const valor = leer(registro, claves);
  if (typeof valor === 'string' && valor.trim()) return valor.trim();
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
  return null;
}

/**
 * `GET /api/v1/actors/:uid/pii` → `{pii: {dni, email, telefono}, generatedAt}`.
 *
 * Un 200 con los tres campos en `null` significa que el actor no tiene ficha de
 * datos personales; no es un error.
 */
export function aDatosPersonales(bruto: unknown): DatosPersonales {
  const registro = esRegistro(bruto) ? bruto : {};
  const crudo = leer(registro, ['pii']);
  const pii = esRegistro(crudo) ? crudo : {};

  const dni = datoPii(pii, ['dni']);
  const email = datoPii(pii, ['email']);
  const telefono = datoPii(pii, ['telefono']);
  const vacio = !dni && !email && !telefono;

  const fichaCruda = leer(registro, ['tieneFicha', 'tiene_ficha']);
  const tieneFicha = typeof fichaCruda === 'boolean' ? fichaCruda : !vacio;

  return { dni, email, telefono, vacio, tieneFicha };
}

/** Datos de un actor dentro de la respuesta en lote. */
export type PiiLoteActor = { dni: string | null; telefono: string | null };

export type PiiLote = {
  /** Sólo los ids con algún dato; el resto se considera «sin dato». */
  datos: Map<string, PiiLoteActor>;
  /** Motivo por id cuando ese actor falló; el lote no se aborta por uno solo. */
  errores: Map<string, string>;
  /**
   * Filas cuya PII existía pero no se pudo descifrar (dato corrupto o ilegible).
   * Esas filas sí llegan en `datos`, con `dni` y `telefono` en `null`, así que
   * hay que separarlas de los actores que nunca registraron el dato.
   */
  noDescifrados: number;
};

/**
 * `POST /api/v1/actors/pii` → `{datos: {id: {dni, telefono}}, errores: {id: motivo}}`.
 *
 * Un id sin dato no llega en `datos`, igual que el 200 con campos nulos del
 * endpoint individual: no es un error. Se tolera que falte cualquiera de las dos
 * claves para no romper si el servidor devuelve sólo una.
 */
export function aPiiLote(bruto: unknown): PiiLote {
  const registro = esRegistro(bruto) ? bruto : {};

  const crudoDatos = leer(registro, ['datos']);
  const filas = esRegistro(crudoDatos) ? crudoDatos : {};
  const datos = new Map<string, PiiLoteActor>();
  for (const [id, valor] of Object.entries(filas)) {
    const fila = esRegistro(valor) ? valor : {};
    datos.set(id, {
      dni: datoPii(fila, ['dni']),
      telefono: datoPii(fila, ['telefono']),
    });
  }

  const crudoErrores = leer(registro, ['errores']);
  const motivos = esRegistro(crudoErrores) ? crudoErrores : {};
  const errores = new Map<string, string>();
  for (const [id, motivo] of Object.entries(motivos)) {
    if (typeof motivo === 'string' && motivo.trim()) errores.set(id, motivo.trim());
  }

  // Un conteo ausente, negativo o no numérico vale 0: la nota de la lista no
  // debe inventar ilegibles que el servidor no reportó.
  const crudoNoDescifrados = numero(registro, ['noDescifrados']);
  const noDescifrados =
    crudoNoDescifrados !== null && crudoNoDescifrados > 0 ? Math.trunc(crudoNoDescifrados) : 0;

  return { datos, errores, noDescifrados };
}

/**
 * Separa a los actores sin DNI/celular de los que tienen el dato ilegible.
 *
 * `sinPii` los cuenta a ambos, porque una fila ilegible también llega con los
 * dos campos en `null`. Se restan los `noDescifrados` para no contarlos dos
 * veces y se acota a `sinPii` por si el servidor informa de más de los que la
 * lista contiene.
 */
export function desglosarSinPii(
  sinPii: number,
  noDescifrados: number,
): { sinDato: number; ilegibles: number } {
  const total = Math.max(0, Math.trunc(sinPii));
  const ilegibles = Math.min(Math.max(0, Math.trunc(noDescifrados)), total);
  return { sinDato: total - ilegibles, ilegibles };
}

/* ------------------------------------------------------------------ */
/* Identificación, formato del dato ausente y validación de formulario */
/* ------------------------------------------------------------------ */

/** Texto que se muestra cuando el actor no declara un dato. Nunca es un error. */
export const SIN_DATO = 'sin dato';

/** Máscara de un DNI que no se puede revelar sin autorización PII. */
export const MASCARA_DNI = '•••• ••••';

/** Máscara de un correo que no se descifra (por ejemplo, al comparar una fusión). */
export const MASCARA_CORREO = '•••••••@••••••';

/** `core.cat_nivel_identificacion`: de DNI a colectivo anónimo. */
export const NIVELES_IDENTIFICACION = [
  { valor: 'IDENTIFICADO_DNI', etiqueta: 'Identificado con DNI' },
  { valor: 'IDENTIFICADO_OTRO_DOC', etiqueta: 'Identificado con otro documento' },
  { valor: 'IDENTIFICADO_SIN_DOC', etiqueta: 'Identificado sin documento' },
  { valor: 'SEUDONIMO', etiqueta: 'Seudónimo' },
  { valor: 'COLECTIVO_ANONIMO', etiqueta: 'Colectivo anónimo' },
] as const;

/** Código de identificación → etiqueta legible; el desconocido se muestra crudo. */
export function nivelIdentificacionDe(valor: string | null | undefined): string | null {
  const limpio = (valor ?? '').trim();
  if (!limpio) return null;
  const clave = claveDe(limpio).replace(/\s+/g, '_');
  const encontrado = NIVELES_IDENTIFICACION.find((nivel) => claveDe(nivel.valor) === clave);
  return encontrado?.etiqueta ?? limpio;
}

/** ISO o `dd/mm/aaaa` → `05NOV2026`; un valor no reconocible se declara hueco. */
export function formatearFechaActor(valor: string | null | undefined): string | null {
  const iso = fechaIso(valor);
  if (!iso) return null;
  return formatearFechaCompacta(iso);
}

/** Error del DNI, o `null` si es válido. Exige exactamente 8 dígitos. */
export function errorDeDni(valor: string): string | null {
  const limpio = valor.trim();
  if (!limpio) return 'Ingrese el DNI de 8 dígitos.';
  return /^\d{8}$/.test(limpio) ? null : 'El DNI debe tener exactamente 8 dígitos.';
}

/** Error del RUC, o `null` si es válido. Exige exactamente 11 dígitos. */
export function errorDeRuc(valor: string): string | null {
  const limpio = valor.trim();
  if (!limpio) return 'Ingrese el RUC de 11 dígitos.';
  return /^\d{11}$/.test(limpio) ? null : 'El RUC debe tener exactamente 11 dígitos.';
}

/** El correo es opcional: vacío es válido. */
export function errorDeCorreo(valor: string): string | null {
  const limpio = valor.trim();
  if (!limpio) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio) ? null : 'El correo no tiene un formato válido.';
}

/** El teléfono es opcional: vacío es válido. */
export function errorDeTelefono(valor: string): string | null {
  const limpio = valor.trim();
  if (!limpio) return null;
  return /^[0-9+()\s.-]{6,50}$/.test(limpio)
    ? null
    : 'El teléfono sólo admite números y los signos + ( ) . -.';
}

/**
 * El expediente OSPA es texto libre en `core.organizaciones.expediente_ospa`
 * (sin `check` de formato). Se acota a 50 caracteres y a un alfabeto seguro.
 */
export function errorDeExpedienteOspa(valor: string): string | null {
  const limpio = valor.trim();
  if (!limpio) return null;
  return /^[A-Za-z0-9._/-]{2,50}$/.test(limpio)
    ? null
    : 'El expediente OSPA admite letras, números y . _ / - (2 a 50 caracteres).';
}
