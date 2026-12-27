/**
 * Especificidad regional de la pesca peruana, extraída del informe de
 * referencia (costa norte, costa centro, costa sur, sierra y Amazonía).
 *
 * Es la fuente única de las **especies estratégicas por región** que usan el
 * filtro de cabecera y el dashboard analítico. Los nombres de especie están
 * escritos tal como aparecen en el reporte de pesca mayorista (`pesca_mayorista.xlsx`)
 * para que casen sin traducción con `pesca.mayorista_mensual.especie`.
 *
 * Las regiones que el informe no menciona quedan con `especies: []` y una nota:
 * no se inventa un ranking. El dashboard puede completarlas con el ranking de
 * datos (volumen del mes) como respaldo declarado.
 */

export type RegionEstrategica = {
  region: string;
  /** Ubigeo INEI de dos dígitos. */
  ubigeo: string;
  /** Especies estratégicas nombradas en el informe, con el nombre del reporte. */
  especies: readonly string[];
  /** Fundamento tomado del informe. */
  nota: string;
};

/**
 * Regiones que el informe no menciona y que, por tanto, no tienen especies
 * estratégicas declaradas. El dashboard debe usar el ranking de datos (volumen
 * del mes) como respaldo declarado, nunca inventar un ranking.
 */
export const REGIONES_SIN_ESPECIES_DECLARADAS = [
  'Apurímac',
  'Ayacucho',
  'Cajamarca',
  'Cusco',
] as const;

/**
 * Advertencias metodológicas del informe que el dashboard debe declarar al
 * lector: el censo de flota no mide lo mismo que el volumen desembarcado, la
 * estadística oficial tiene sesgo marítimo y no hay ranking completo para las
 * 25 regiones.
 */
export const INSIGHTS_PESCA = [
  'El censo de flota y el volumen de desembarque no coinciden: una región puede concentrar mucha flota y poco volumen, o al contrario.',
  'Las estadísticas oficiales tienen sesgo marítimo: la pesca continental y la acuicultura amazónica están subrepresentadas.',
  'No existe un ranking completo de especies para las 25 regiones; las regiones sin especies declaradas usan el ranking de datos como respaldo declarado.',
] as const;

export type OrigenEspecies = 'informe' | 'datos' | 'vacio';

/**
 * Especies estratégicas con respaldo declarado: si el informe no declara
 * especies para la región, se devuelve el ranking de datos que pase el
 * consumidor (por ejemplo, el volumen del mes) y se marca su origen.
 */
export function especiesEstrategicasConRespaldo(
  region: string | null | undefined,
  rankingDatos: readonly string[] = [],
): { especies: readonly string[]; origen: OrigenEspecies } {
  const declaradas = especiesEstrategicasDeRegion(region);
  if (declaradas.length > 0) return { especies: declaradas, origen: 'informe' };
  if (rankingDatos.length > 0) return { especies: rankingDatos, origen: 'datos' };
  return { especies: [], origen: 'vacio' };
}

export const REGIONES_ESTRATEGICAS: readonly RegionEstrategica[] = [
  {
    region: 'Tumbes',
    ubigeo: '24',
    especies: ['Langostino', 'Jurel', 'Pota', 'Cabrilla', 'Perico'],
    nota: 'Principal región acuícola de langostino, con ROP propio; pesca artesanal de jurel, pota y cabrilla; perico y langostino en eventos cálidos.',
  },
  {
    region: 'Piura',
    ubigeo: '20',
    especies: [
      'Pota',
      'Jurel',
      'Cabrilla',
      'Concha de abanico',
      'Tilapia',
      'Pejerrey',
      'Lisa',
      'Cachema',
      'Bonito',
      'Perico',
    ],
    nota: 'Concentra el 30 % de los pescadores artesanales; pota dominante (Paita y Sechura), jurel y cabrilla; concha de abanico y tilapia; especies costeras y bonito/perico en El Niño.',
  },
  {
    region: 'Lambayeque',
    ubigeo: '14',
    especies: ['Pota', 'Jurel', 'Cabrilla'],
    nota: 'Flota artesanal concentrada en pota y jurel, con menor presencia de cabrilla.',
  },
  {
    region: 'La Libertad',
    ubigeo: '13',
    especies: ['Pota'],
    nota: 'Aguas sin gran volumen de jurel ni caballa; el esfuerzo artesanal se orienta a la pota.',
  },
  {
    region: 'Áncash',
    ubigeo: '02',
    especies: ['Anchoveta', 'Concha de abanico', 'Cabrilla', 'Jurel', 'Pota'],
    nota: 'Eje anchovetero; comparte con Piura el liderazgo en concha de abanico; cabrilla, jurel y pota.',
  },
  {
    region: 'Lima',
    ubigeo: '15',
    especies: ['Anchoveta', 'Cabrilla', 'Jurel', 'Pota', 'Algas', 'Pejerrey', 'Lisa', 'Cachema'],
    nota: 'Mayor flota artesanal de cabrilla del país; macroalgas pardas en Pucusana, Ancón y San Lorenzo; especies costeras.',
  },
  {
    region: 'Callao',
    ubigeo: '07',
    especies: ['Anchoveta', 'Jurel', 'Cabrilla', 'Pota'],
    nota: 'Eje anchovetero; flota inclinada a jurel, cabrilla y pota.',
  },
  {
    region: 'Ica',
    ubigeo: '11',
    especies: [
      'Anchoveta',
      'Jurel',
      'Cabrilla',
      'Pota',
      'Erizo',
      'Algas',
      'Concha de abanico',
      'Choro',
      'Abalon/Chanque/Tolina',
    ],
    nota: 'Eje anchovetero; segunda flota artesanal de jurel; bentónicos y orilla (erizo rojo, alga palo, concha de abanico, choro y chanque).',
  },
  {
    region: 'Arequipa',
    ubigeo: '04',
    especies: ['Pota', 'Cabrilla', 'Jurel'],
    nota: 'Segundo polo nacional de pota, acompañado de cabrilla y jurel.',
  },
  {
    region: 'Moquegua',
    ubigeo: '18',
    especies: ['Pota', 'Jurel', 'Cabrilla'],
    nota: 'Flota artesanal repartida entre pota, jurel y cabrilla.',
  },
  {
    region: 'Tacna',
    ubigeo: '23',
    especies: ['Jurel', 'Cabrilla', 'Pota'],
    nota: 'Flota reducida y equilibrada entre jurel, cabrilla y pota.',
  },
  {
    region: 'Junín',
    ubigeo: '12',
    especies: ['Trucha'],
    nota: 'Sierra altoandina: la trucha impulsa la acuicultura continental; alertas sanitarias por mortandad en piscigranjas.',
  },
  {
    region: 'Huancavelica',
    ubigeo: '09',
    especies: ['Trucha'],
    nota: 'Sierra altoandina: trucha como especie clave de acuicultura continental.',
  },
  {
    region: 'Pasco',
    ubigeo: '19',
    especies: ['Trucha'],
    nota: 'Sierra altoandina: trucha como especie clave de acuicultura continental.',
  },
  {
    region: 'Puno',
    ubigeo: '21',
    especies: ['Trucha'],
    nota: 'Sierra altoandina: trucha con ROP específico para el Lago Titicaca.',
  },
  {
    region: 'Loreto',
    ubigeo: '16',
    especies: ['Gamitana', 'Paco', 'Tilapia'],
    nota: 'Amazonía: pesca fluvial de consumo directo; gamitana, paco y tilapia en acuicultura.',
  },
  {
    region: 'Ucayali',
    ubigeo: '25',
    especies: ['Gamitana', 'Paco', 'Tilapia'],
    nota: 'Amazonía: pesca fluvial de consumo directo; gamitana, paco y tilapia en acuicultura.',
  },
  {
    region: 'San Martín',
    ubigeo: '22',
    especies: ['Gamitana', 'Paco', 'Tilapia'],
    nota: 'Amazonía: gamitana, paco y tilapia; San Martín lidera la tilapia junto con Piura.',
  },
  {
    region: 'Madre de Dios',
    ubigeo: '17',
    especies: ['Gamitana', 'Paco', 'Tilapia'],
    nota: 'Amazonía: pesca fluvial de consumo directo; gamitana, paco y tilapia en acuicultura.',
  },
  {
    region: 'Huánuco',
    ubigeo: '10',
    especies: ['Gamitana', 'Paco', 'Tilapia'],
    nota: 'Amazonía: pesca fluvial de consumo directo; gamitana, paco y tilapia en acuicultura.',
  },
  {
    region: 'Amazonas',
    ubigeo: '01',
    especies: ['Gamitana', 'Paco', 'Tilapia'],
    nota: 'Amazonía (extensión del criterio del informe): gamitana, paco y tilapia.',
  },
  {
    region: 'Apurímac',
    ubigeo: '03',
    especies: [],
    nota: 'El informe no declara especies estratégicas para esta región; usar el ranking de datos como respaldo.',
  },
  {
    region: 'Ayacucho',
    ubigeo: '05',
    especies: [],
    nota: 'El informe no declara especies estratégicas para esta región; usar el ranking de datos como respaldo.',
  },
  {
    region: 'Cajamarca',
    ubigeo: '06',
    especies: [],
    nota: 'El informe no declara especies estratégicas para esta región; usar el ranking de datos como respaldo.',
  },
  {
    region: 'Cusco',
    ubigeo: '08',
    especies: [],
    nota: 'El informe no declara especies estratégicas para esta región; usar el ranking de datos como respaldo.',
  },
];

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const POR_REGION = new Map(
  REGIONES_ESTRATEGICAS.map((item) => [normalizar(item.region), item]),
);

const POR_UBIGEO = new Map(REGIONES_ESTRATEGICAS.map((item) => [item.ubigeo, item]));

/** Ficha estratégica de una región por nombre o ubigeo; `null` si no existe. */
export function regionEstrategica(
  region: string | null | undefined,
): RegionEstrategica | null {
  if (!region) return null;
  const limpio = region.trim();
  if (/^\d{2}$/.test(limpio)) return POR_UBIGEO.get(limpio) ?? null;
  return POR_REGION.get(normalizar(limpio)) ?? null;
}

/** Especies estratégicas de una región (vacío si el informe no las declara). */
export function especiesEstrategicasDeRegion(
  region: string | null | undefined,
): readonly string[] {
  return regionEstrategica(region)?.especies ?? [];
}

/** Unión deduplicada de las especies estratégicas de varias regiones. */
export function especiesEstrategicasDeRegiones(
  regiones: readonly string[],
): readonly string[] {
  const vistas = new Set<string>();
  for (const region of regiones) {
    for (const especie of especiesEstrategicasDeRegion(region)) vistas.add(especie);
  }
  return [...vistas];
}

/**
 * Clasificaciones del reporte normalizadas para el conmutador de tipos de
 * producto. El archivo trae variantes en minúscula (`crustaceos`, `moluscos`);
 * aquí se unifican.
 */
export const TIPOS_PRODUCTO = [
  'Pescados',
  'Moluscos',
  'Crustáceos',
  'Equinodermos',
  'Algas',
  'Ovas de Pescado',
  'Otras especies',
] as const;

export type TipoProducto = (typeof TIPOS_PRODUCTO)[number];

const CLASIFICACION_NORMALIZADA: Record<string, TipoProducto> = {
  pescados: 'Pescados',
  moluscos: 'Moluscos',
  crustaceos: 'Crustáceos',
  equinodermos: 'Equinodermos',
  algas: 'Algas',
  'ovas de pescado': 'Ovas de Pescado',
  'otras especies': 'Otras especies',
};

export function normalizarClasificacion(valor: string | null | undefined): TipoProducto | null {
  if (!valor) return null;
  return CLASIFICACION_NORMALIZADA[normalizar(valor)] ?? null;
}
