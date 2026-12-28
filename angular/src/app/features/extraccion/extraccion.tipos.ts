/**
 * Contrato de la API de extracción de mensajes (`/api/v1/extraccion`).
 *
 * Los tipos replican los sobres documentados en
 * `docs/07_frontend/extraccion-mensajes-diseno.md` §5. Los campos opcionales
 * de configuración siguen la semántica del `PUT /config`: omitido conserva,
 * `""` o `null` borra el override y vuelve a las variables de entorno.
 */

export type AmbitoExtraccion = 'whatsapp' | 'correo';

/** Procedencia efectiva de la configuración resuelta por el backend. */
export type OrigenConfig = 'bd' | 'entorno' | 'mixto' | 'ninguno';

export type SecretoWhatsapp = {
  readonly configurada: boolean;
  readonly enmascarada: string | null;
};

export type SecretoCorreo = {
  readonly configurado: boolean;
  readonly enmascarado: string | null;
};

export type ConfigWhatsapp = {
  readonly configurado: boolean;
  readonly origen: OrigenConfig;
  readonly baseUrl: string | null;
  readonly session: string;
  readonly apiKey: SecretoWhatsapp;
  readonly faltantes: readonly string[];
};

export type ConfigCorreo = {
  readonly configurado: boolean;
  readonly origen: OrigenConfig;
  readonly clientId: string | null;
  readonly clientSecret: SecretoCorreo;
  readonly refreshToken: SecretoCorreo;
  readonly userId: string;
  readonly faltantes: readonly string[];
};

export type RespuestaConfig = {
  readonly whatsapp: ConfigWhatsapp;
  readonly correo: ConfigCorreo;
};

export type CuerpoConfigWhatsapp = {
  baseUrl?: string | null;
  session?: string | null;
  apiKey?: string | null;
};

export type CuerpoConfigCorreo = {
  clientId?: string | null;
  clientSecret?: string | null;
  refreshToken?: string | null;
  userId?: string | null;
};

export type CuerpoConfig = {
  whatsapp?: CuerpoConfigWhatsapp;
  correo?: CuerpoConfigCorreo;
};

export type GrupoWhatsapp = {
  readonly id: string;
  readonly nombre: string;
  readonly participantes: number | null;
};

export type RespuestaGruposWhatsapp = {
  readonly grupos: readonly GrupoWhatsapp[];
  readonly origen: OrigenConfig;
};

export type ParametrosMensajesWhatsapp = {
  grupoId: string;
  desde?: string;
  hasta?: string;
  q?: string;
  limite?: number;
  orden?: 'asc' | 'desc';
};

export type MensajeWhatsapp = {
  readonly id: string;
  readonly fecha: string;
  readonly autor: string;
  readonly autorId: string;
  readonly texto: string;
  readonly tieneMedia: boolean;
  readonly tipo: string;
};

export type RespuestaMensajesWhatsapp = {
  readonly grupo: { readonly id: string; readonly nombre: string };
  readonly mensajes: readonly MensajeWhatsapp[];
  readonly total: number;
  readonly truncado: boolean;
};

export type EtiquetaCorreo = {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: 'system' | 'user';
  readonly total: number | null;
  readonly noLeidos: number | null;
};

export type RespuestaEtiquetasCorreo = {
  readonly etiquetas: readonly EtiquetaCorreo[];
  readonly origen: OrigenConfig;
};

export type ParametrosMensajesCorreo = {
  etiquetaId?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  limite?: number;
};

export type AdjuntoCorreo = {
  readonly nombre: string;
  readonly mime: string;
  readonly tamano: number | null;
};

export type MensajeCorreo = {
  readonly id: string;
  readonly fecha: string;
  readonly autor: string;
  readonly destinatarios: string;
  readonly asunto: string;
  readonly texto: string;
  readonly tieneAdjuntos: boolean;
  readonly adjuntos: readonly AdjuntoCorreo[];
  readonly etiquetas: readonly string[];
};

export type RespuestaMensajesCorreo = {
  readonly etiqueta: { readonly id: string; readonly nombre: string };
  readonly mensajes: readonly MensajeCorreo[];
  readonly total: number;
  readonly truncado: boolean;
  readonly omitidos?: number;
};

export type Keyword = {
  readonly id: string;
  readonly ambito: AmbitoExtraccion;
  readonly termino: string;
  readonly terminoNormalizado: string;
  readonly creadoEn: string;
};

export type RespuestaKeywords = {
  readonly keywords: readonly Keyword[];
};

export type RespuestaKeyword = {
  readonly keyword: Keyword;
};

export type AdjuntoImportar = {
  readonly nombre: string;
  readonly mime: string;
  readonly tamano: number | null;
};

export type MensajeImportar = {
  readonly id: string;
  readonly fecha: string;
  readonly autor: string;
  readonly asunto: string | null;
  readonly texto: string;
  readonly tieneAdjuntos: boolean;
  readonly adjuntos: readonly AdjuntoImportar[];
  readonly payload: Record<string, unknown>;
};

export type CuerpoImportar = {
  readonly ambito: AmbitoExtraccion;
  readonly grupoId: string;
  readonly grupoNombre: string;
  readonly loteId?: string;
  readonly mensajes: readonly MensajeImportar[];
};

export type RespuestaImportar = {
  readonly loteId: string;
  readonly ambito: AmbitoExtraccion;
  readonly recibidos: number;
  readonly importados: number;
  readonly duplicados: number;
};

/** Forma del cuerpo de error de la API (`lib/db/errors.ts`). */
export type RespuestaErrorApi = {
  readonly detail?: string;
  readonly code?: string;
};
