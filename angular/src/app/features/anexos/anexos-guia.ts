/**
 * Los 17 anexos de la Guía institucional, agrupados por secciones para la vista
 * propia de descarga en Excel.
 *
 * `estado` describe la cobertura del formato en AVISA; la disponibilidad real
 * para descargar la decide el catálogo `GET /v1/export/anexos` (RLS y datos).
 */
export type EstadoAnexoGuia = 'Cubierto' | 'Parcial' | 'Pendiente';

export type SeccionAnexos =
  | 'Casos y demandas'
  | 'Alertas tempranas'
  | 'Compromisos'
  | 'Conflictividad y territorio'
  | 'Espacios de diálogo y reuniones'
  | 'Reportes';

export type AnexoGuia = {
  numero: string;
  titulo: string;
  estado: EstadoAnexoGuia;
  detalle: string;
  seccion: SeccionAnexos;
};

export const SECCIONES_ANEXOS: readonly SeccionAnexos[] = [
  'Casos y demandas',
  'Alertas tempranas',
  'Compromisos',
  'Conflictividad y territorio',
  'Espacios de diálogo y reuniones',
  'Reportes',
];

export const ANEXOS_GUIA: readonly AnexoGuia[] = [
  {
    numero: '01',
    titulo: 'Matriz de Sistematización de Demandas',
    estado: 'Parcial',
    detalle: 'Demandas del caso en el expediente; falta exportación dedicada.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '02',
    titulo: 'Reporte Regional de Conflictividad y Demandas',
    estado: 'Parcial',
    detalle: 'Panorama regional y matriz de conflictividad (Anexo 15).',
    seccion: 'Conflictividad y territorio',
  },
  {
    numero: '03',
    titulo: 'Formato de Alerta Temprana',
    estado: 'Cubierto',
    detalle: 'Generador de anexos (Anexo 03).',
    seccion: 'Alertas tempranas',
  },
  {
    numero: '04',
    titulo: 'Formato de Clima Social General',
    estado: 'Cubierto',
    detalle: 'Documento tipo 2 y generador de anexos.',
    seccion: 'Alertas tempranas',
  },
  {
    numero: '05',
    titulo: 'Formato de Clima Social Focalizado',
    estado: 'Cubierto',
    detalle: 'Documento tipo 3 y generador de anexos.',
    seccion: 'Alertas tempranas',
  },
  {
    numero: '06',
    titulo: 'Formato de Plan de Acción Rápida',
    estado: 'Cubierto',
    detalle: 'Documento tipo 4 y generador de anexos.',
    seccion: 'Alertas tempranas',
  },
  {
    numero: '07',
    titulo: 'Formato de Plan de Acción Estratégico',
    estado: 'Pendiente',
    detalle: 'Requiere validación de OAIPCS.',
    seccion: 'Alertas tempranas',
  },
  {
    numero: '08',
    titulo: 'Formato de Análisis de Caso',
    estado: 'Parcial',
    detalle: 'Exportación de análisis del caso; falta formato oficial.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '09',
    titulo: 'Formato de Argumentario Institucional',
    estado: 'Pendiente',
    detalle: 'Requiere validación de OAIPCS.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '10',
    titulo: 'Formato de Acta de Acuerdo',
    estado: 'Cubierto',
    detalle: 'Documento tipo 8 y generador de anexos.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '11',
    titulo: 'Formato de Reporte de Actividad',
    estado: 'Pendiente',
    detalle: 'Requiere validación de OAIPCS.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '12',
    titulo: 'Formato de Ayuda Memoria',
    estado: 'Cubierto',
    detalle: 'Documento tipo 10 y generador de anexos.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '13',
    titulo: 'Formato de Relatoría',
    estado: 'Cubierto',
    detalle: 'Documento tipo 11 y generador de anexos.',
    seccion: 'Casos y demandas',
  },
  {
    numero: '14',
    titulo: 'Matriz de Seguimiento de Compromisos',
    estado: 'Cubierto',
    detalle: 'Endpoint /v1/export/anexo-14.',
    seccion: 'Compromisos',
  },
  {
    numero: '15',
    titulo: 'Matriz de Conflictividad',
    estado: 'Cubierto',
    detalle: 'Endpoint /v1/export/anexo-15.',
    seccion: 'Conflictividad y territorio',
  },
  {
    numero: '16',
    titulo: 'Registro de Reuniones y Espacios de Diálogo',
    estado: 'Cubierto',
    detalle: 'Generador de anexos (Anexo 16).',
    seccion: 'Espacios de diálogo y reuniones',
  },
  {
    numero: '17',
    titulo: 'Registro de Reportes',
    estado: 'Cubierto',
    detalle: 'Generador de anexos (Anexo 17).',
    seccion: 'Reportes',
  },
];
