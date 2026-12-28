/**
 * Normalización, stopwords, conteo de palabras y filtrado por keywords.
 *
 * Funciones puras sin dependencias de Angular: las usan los modales de
 * extracción y las pruebas de Vitest. La misma regla de normalización se
 * replica en el backend (`lib/extraccion/keywords.ts`) para guardar
 * `termino_normalizado` y detectar duplicados.
 */

export type PalabraSugerida = {
  palabra: string;
  frecuencia: number;
  mensajes: number;
};

export type OpcionesContarPalabras = {
  minFrecuencia?: number;
  limite?: number;
  excluir?: ReadonlySet<string>;
};

export type ModoKeywords = 'cualquiera' | 'todas';

/**
 * Palabras vacías en español, ya normalizadas (sin tildes ni mayúsculas).
 *
 * Reúne artículos, preposiciones, conjunciones, pronombres, auxiliares,
 * verbos frecuentes y muletillas de mensajería. Es una aproximación a
 * sustantivos por frecuencia, no un etiquetador morfológico.
 */
export const STOPWORDS_ES: ReadonlySet<string> = new Set([
  // Artículos, preposiciones, conjunciones y contracciones.
  'de',
  'la',
  'el',
  'en',
  'y',
  'a',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'por',
  'con',
  'para',
  'del',
  'al',
  'se',
  'que',
  'su',
  'sus',
  'lo',
  'como',
  'mas',
  'pero',
  'o',
  'u',
  'e',
  'ni',
  'sino',
  'este',
  'esta',
  'esto',
  'estos',
  'estas',
  'ese',
  'esa',
  'eso',
  'esos',
  'esas',
  'aquel',
  'aquella',
  'aquello',
  'aquellos',
  'aquellas',
  'mi',
  'mis',
  'tu',
  'tus',
  'nuestro',
  'nuestra',
  'nuestros',
  'nuestras',
  'vuestro',
  'vuestra',
  'vuestros',
  'vuestras',
  'nos',
  'les',
  'le',
  'me',
  'te',
  'os',
  'ya',
  'sin',
  'sobre',
  'entre',
  'hasta',
  'desde',
  'hacia',
  'contra',
  'segun',
  'durante',
  'mediante',
  'tras',
  'ante',
  'bajo',
  'cabe',
  'excepto',
  'salvo',
  'incluso',
  'ademas',
  'cuando',
  'donde',
  'adonde',
  'porque',
  'aunque',
  'mientras',
  'pues',
  'luego',
  'entonces',
  'tambien',
  'tampoco',
  'muy',
  'todo',
  'toda',
  'todos',
  'todas',
  'hay',
  'ser',
  'estar',
  'es',
  'son',
  'soy',
  'eres',
  'somos',
  'sois',
  'fue',
  'fueron',
  'era',
  'eran',
  'sera',
  'seran',
  'seria',
  'serian',
  'ha',
  'han',
  'he',
  'hemos',
  'has',
  'habeis',
  'habia',
  'habian',
  'hubo',
  'hubieron',
  'habra',
  'habran',
  'haber',
  'sido',
  'siendo',
  'estoy',
  'estas',
  'estamos',
  'estan',
  'estaba',
  'estaban',
  'estuvo',
  'estuvieron',
  'puede',
  'pueden',
  'podia',
  'podian',
  'pudo',
  'pudieron',
  'podra',
  'podran',
  'poder',
  'debe',
  'deben',
  'debia',
  'debian',
  'debio',
  'debieron',
  'deber',
  'vamos',
  'va',
  'van',
  'voy',
  'vas',
  'iba',
  'iban',
  'ir',
  // Pronombres personales y posesivos.
  'yo',
  'ella',
  'nosotros',
  'nosotras',
  'vosotros',
  'vosotras',
  'ellos',
  'ellas',
  'usted',
  'ustedes',
  'vos',
  // Cuantificadores y adverbios frecuentes.
  'solo',
  'aun',
  'asi',
  'aqui',
  'alli',
  'siempre',
  'nunca',
  'cada',
  'otro',
  'otra',
  'otros',
  'otras',
  'mismo',
  'misma',
  'mismos',
  'mismas',
  'algo',
  'alguien',
  'nada',
  'nadie',
  'cual',
  'cuales',
  'quien',
  'quienes',
  'cuyo',
  'cuya',
  'tanto',
  'tanta',
  'tantos',
  'tantas',
  'demasiado',
  'poco',
  'poca',
  'mucho',
  'mucha',
  'muchos',
  'muchas',
  'varios',
  'varias',
  'algun',
  'alguna',
  'algunos',
  'algunas',
  'ningun',
  'ninguna',
  'ningunos',
  'ningunas',
  // Verbos frecuentes.
  'hacer',
  'hace',
  'hacen',
  'hacia',
  'hizo',
  'hicieron',
  'hecho',
  'haciendo',
  'tiene',
  'tienen',
  'tenia',
  'tenian',
  'tuvo',
  'tuvieron',
  'tendra',
  'tendran',
  'tener',
  'decir',
  'dice',
  'dicen',
  'dijo',
  'dijeron',
  'dicho',
  'ver',
  've',
  'ven',
  'vio',
  'vieron',
  'visto',
  'dar',
  'da',
  'dan',
  'dio',
  'dieron',
  'dado',
  'saber',
  'sabe',
  'saben',
  'supo',
  'supieron',
  'querer',
  'quiere',
  'quieren',
  'quiso',
  'quisieron',
  'llegar',
  'llega',
  'llegan',
  'llego',
  'llegaron',
  'pasar',
  'pasa',
  'pasan',
  'pasaron',
  'poner',
  'pone',
  'ponen',
  'puso',
  'pusieron',
  'puesto',
  'parecer',
  'parece',
  'parecen',
  'parecio',
  'parecieron',
  'hablar',
  'habla',
  'hablan',
  'hablo',
  'hablaron',
  'encontrar',
  'encuentra',
  'encuentran',
  'encontro',
  'encontraron',
  'pedir',
  'pide',
  'piden',
  'pidio',
  'pidieron',
  'seguir',
  'sigue',
  'siguen',
  'siguio',
  'siguieron',
  'venir',
  'viene',
  'vienen',
  'vino',
  'vinieron',
  'pensar',
  'piensa',
  'piensan',
  'penso',
  'pensaron',
  'salir',
  'sale',
  'salen',
  'salio',
  'salieron',
  'volver',
  'vuelve',
  'vuelven',
  'volvio',
  'volvieron',
  'tomar',
  'toma',
  'toman',
  'tomo',
  'tomaron',
  'conocer',
  'conoce',
  'conocen',
  'conocio',
  'conocieron',
  'vivir',
  'vive',
  'viven',
  'vivio',
  'vivieron',
  'sentir',
  'siente',
  'sienten',
  'sintio',
  'sintieron',
  'tratar',
  'trata',
  'tratan',
  'trato',
  'trataron',
  'mirar',
  'mira',
  'miran',
  'miro',
  'miraron',
  'contar',
  'cuentan',
  'conto',
  'contaron',
  'empezar',
  'empieza',
  'empiezan',
  'empezo',
  'empezaron',
  'esperar',
  'espera',
  'esperan',
  'espero',
  'esperaron',
  'buscar',
  'busca',
  'buscan',
  'busco',
  'buscaron',
  'existir',
  'existe',
  'existen',
  'existio',
  'existieron',
  'entrar',
  'entra',
  'entran',
  'entro',
  'entraron',
  'trabajar',
  'trabaja',
  'trabajan',
  'trabajaron',
  'escribir',
  'escribe',
  'escriben',
  'escribio',
  'escribieron',
  'perder',
  'pierde',
  'pierden',
  'perdio',
  'perdieron',
  'producir',
  'produce',
  'producen',
  'produjo',
  'produjeron',
  'ocurrir',
  'ocurre',
  'ocurren',
  'ocurrio',
  'ocurrieron',
  'entender',
  'entiende',
  'entienden',
  'entendio',
  'entendieron',
  'recordar',
  'recuerda',
  'recuerdan',
  'recordo',
  'recordaron',
  'terminar',
  'termina',
  'terminan',
  'termino',
  'terminaron',
  'permitir',
  'permite',
  'permiten',
  'permitio',
  'permitieron',
  'aparecer',
  'aparece',
  'aparecen',
  'aparecio',
  'aparecieron',
  'conseguir',
  'consigue',
  'consiguen',
  'consiguio',
  'consiguieron',
  'comenzar',
  'comienza',
  'comienzan',
  'comenzo',
  'comenzaron',
  'suponer',
  'supone',
  'suponen',
  'supuso',
  'supusieron',
  'necesitar',
  'necesita',
  'necesitan',
  'necesito',
  'necesitaron',
  'mantener',
  'mantiene',
  'mantienen',
  'mantuvo',
  'mantuvieron',
  'crear',
  'crea',
  'crean',
  'creo',
  'crearon',
  'leer',
  'lee',
  'leen',
  'leyo',
  'leyeron',
  'cambiar',
  'cambia',
  'cambian',
  'cambiaron',
  'presentar',
  'presenta',
  'presentan',
  'presento',
  'presentaron',
  // Muletillas de mensajería.
  'hola',
  'buenas',
  'buenos',
  'tardes',
  'noches',
  'gracias',
  'saludos',
  'estimado',
  'estimada',
  'estimados',
  'estimadas',
  'senor',
  'senora',
  'favor',
  'ok',
  'okay',
  'listo',
  'perfecto',
  'excelente',
  'adjunto',
  'adjunta',
  'imagen',
  'audio',
  'video',
  'mensaje',
  'grupo',
  'reenviado',
]);

/**
 * Minúsculas, sin diacríticos, sólo `[a-z0-9]`, espacios colapsados y recorte.
 */
export function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Divide el texto normalizado en tokens útiles: descarta cortos (< 3),
 * números puros y stopwords.
 */
export function tokenizar(texto: string): string[] {
  const normalizado = normalizarTexto(texto);
  if (!normalizado) return [];
  return normalizado
    .split(' ')
    .filter((token) => token.length >= 3 && !/^\d+$/.test(token) && !STOPWORDS_ES.has(token));
}

/** Normaliza un término de keyword para comparar y persistir. */
export function normalizarTermino(termino: string): string {
  return normalizarTexto(termino);
}

/**
 * Cuenta ocurrencias por token y en cuántos mensajes aparece.
 *
 * Orden: frecuencia descendente, mensajes descendente y alfabético.
 */
export function contarPalabras(
  textos: readonly string[],
  opciones?: OpcionesContarPalabras,
): PalabraSugerida[] {
  const minFrecuencia = opciones?.minFrecuencia ?? 2;
  const limite = opciones?.limite ?? 50;

  const excluir = new Set<string>();
  if (opciones?.excluir) {
    for (const termino of opciones.excluir) {
      const normalizado = normalizarTermino(termino);
      if (!normalizado) continue;
      excluir.add(normalizado);
      for (const token of normalizado.split(' ')) {
        if (token) excluir.add(token);
      }
    }
  }

  const conteo = new Map<string, { frecuencia: number; mensajes: number }>();
  for (const texto of textos) {
    const tokens = tokenizar(texto);
    if (tokens.length === 0) continue;
    const vistos = new Set<string>();
    for (const token of tokens) {
      if (excluir.has(token)) continue;
      const actual = conteo.get(token) ?? { frecuencia: 0, mensajes: 0 };
      actual.frecuencia += 1;
      if (!vistos.has(token)) {
        actual.mensajes += 1;
        vistos.add(token);
      }
      conteo.set(token, actual);
    }
  }

  return [...conteo.entries()]
    .filter(([, datos]) => datos.frecuencia >= minFrecuencia)
    .map(([palabra, datos]) => ({ palabra, ...datos }))
    .sort(
      (a, b) =>
        b.frecuencia - a.frecuencia ||
        b.mensajes - a.mensajes ||
        a.palabra.localeCompare(b.palabra, 'es'),
    )
    .slice(0, Math.max(0, limite));
}

/**
 * `true` si la secuencia de tokens de la keyword aparece contigua en el texto.
 * Evita falsos positivos por subcadena (`agua` no coincide con `aguacate`).
 */
export function contieneKeyword(textoNormalizado: string, keywordNormalizado: string): boolean {
  const tokensTexto = tokenizar(textoNormalizado);
  const tokensKeyword = tokenizar(keywordNormalizado);
  if (tokensKeyword.length === 0 || tokensTexto.length < tokensKeyword.length) return false;

  for (let i = 0; i <= tokensTexto.length - tokensKeyword.length; i += 1) {
    let coincide = true;
    for (let j = 0; j < tokensKeyword.length; j += 1) {
      if (tokensTexto[i + j] !== tokensKeyword[j]) {
        coincide = false;
        break;
      }
    }
    if (coincide) return true;
  }
  return false;
}

/**
 * Filtra mensajes por keywords. Sin keywords devuelve todos.
 * Compara sobre `asunto + " " + texto` cuando hay asunto (correo).
 */
export function filtrarMensajes<T extends { texto: string; asunto?: string | null }>(
  mensajes: readonly T[],
  keywords: readonly string[],
  modo: ModoKeywords,
): T[] {
  const terminos = keywords
    .map((keyword) => normalizarTermino(keyword))
    .filter((keyword) => keyword.length > 0);

  if (terminos.length === 0) return [...mensajes];

  return mensajes.filter((mensaje) => {
    const base = mensaje.asunto ? `${mensaje.asunto} ${mensaje.texto}` : mensaje.texto;
    const normalizado = normalizarTexto(base);
    if (modo === 'todas') {
      return terminos.every((termino) => contieneKeyword(normalizado, termino));
    }
    return terminos.some((termino) => contieneKeyword(normalizado, termino));
  });
}
