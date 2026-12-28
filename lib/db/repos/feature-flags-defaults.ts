/**
 * Valores por defecto de los feature flags (migración 115).
 *
 * Se mantienen en un módulo puro para poder probarlos con el runner de Node y
 * para que el servicio de flags tenga una degradación segura si la tabla aún
 * no existe o si falta una clave.
 */

export type FeatureFlagDefault = {
  clave: string;
  descripcion: string;
  activo: boolean;
  esExtension: boolean;
};

export const FEATURE_FLAG_DEFAULTS: readonly FeatureFlagDefault[] = [
  {
    clave: "nucleo_compromisos",
    descripcion: "Núcleo interoperable de compromisos",
    activo: true,
    esExtension: false,
  },
  {
    clave: "nucleo_acciones_sensibles",
    descripcion: "Núcleo interoperable de acciones sensibles",
    activo: true,
    esExtension: false,
  },
  {
    clave: "nucleo_multisectoriales",
    descripcion: "Núcleo interoperable de compromisos multisectoriales",
    activo: true,
    esExtension: false,
  },
  {
    clave: "ia_chat",
    descripcion: "Chat IA y propuestas asistidas",
    activo: true,
    esExtension: true,
  },
  {
    clave: "enlaces_externos",
    descripcion: "Enlaces externos para formularios de áreas",
    activo: true,
    esExtension: true,
  },
  {
    clave: "alertas_21_dias",
    descripcion: "Alertas de cadencia de 21 días en acciones sensibles",
    activo: true,
    esExtension: true,
  },
  {
    clave: "escalamientos",
    descripcion: "Escalamientos a Dirección / Alta Dirección y bitácora",
    activo: true,
    esExtension: true,
  },
  {
    clave: "sesiones_mediacion",
    descripcion: "Sesiones de mediación y diálogo simétrico",
    activo: true,
    esExtension: true,
  },
  {
    clave: "devolucion_actores",
    descripcion: "Devolución a actores territoriales",
    activo: true,
    esExtension: true,
  },
  {
    clave: "sensemaking",
    descripcion: "Notas de entendimiento compartido y acuse de recibo",
    activo: true,
    esExtension: true,
  },
  {
    clave: "percepcion_actores",
    descripcion: "Percepción de actores y expectativa/confianza",
    activo: true,
    esExtension: true,
  },
  {
    clave: "vinculo_actores",
    descripcion: "Vínculo compromiso ↔ actores locales",
    activo: true,
    esExtension: true,
  },
  {
    clave: "tendencia_clima",
    descripcion: "Historial y tendencia de clima social",
    activo: true,
    esExtension: true,
  },
  {
    clave: "rendicion_cuentas",
    descripcion: "Rendición de cuentas y captura de percepción pública",
    activo: true,
    esExtension: true,
  },
  {
    clave: "descripcion_inicial_ia",
    descripcion: "Auto-generación de descripción inicial",
    activo: true,
    esExtension: true,
  },
  {
    clave: "formulario_minimo",
    descripcion: "Variante mínima del formulario público",
    activo: true,
    esExtension: true,
  },
  {
    clave: "flujo_interno",
    descripcion: "Flujo interno y campos de extensión de gobernanza",
    activo: true,
    esExtension: true,
  },
];

export const FEATURE_FLAG_DEFAULT_MAP: Record<string, FeatureFlagDefault> =
  Object.fromEntries(FEATURE_FLAG_DEFAULTS.map((flag) => [flag.clave, flag]));
