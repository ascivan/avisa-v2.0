import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { parsearPlantillaClimaSocial } from './clima-social-plantilla';
import { aDocumentoClima, type DocumentoClima } from './clima-social.mapeo';

export type TipoReporteClima = 'clima_social_general' | 'clima_social_focalizado';
export type NivelRiesgoClima = 'bajo' | 'medio' | 'alto';

export const TIPOS_REPORTE_CLIMA: readonly {
  valor: TipoReporteClima;
  etiqueta: string;
  anexo: string;
}[] = [
  { valor: 'clima_social_general', etiqueta: 'Clima social general', anexo: 'Anexo 04' },
  { valor: 'clima_social_focalizado', etiqueta: 'Clima social focalizado', anexo: 'Anexo 05' },
];

export const NIVELES_RIESGO_CLIMA: readonly {
  valor: NivelRiesgoClima;
  etiqueta: string;
}[] = [
  { valor: 'bajo', etiqueta: 'Bajo' },
  { valor: 'medio', etiqueta: 'Medio' },
  { valor: 'alto', etiqueta: 'Alto' },
];

/** Datos que el formulario envía para formalizar el reporte final. */
export type EntradaReporteClima = {
  tipo: TipoReporteClima;
  titulo: string;
  fecha: string | null;
  region: string | null;
  ambito: string | null;
  nivelRiesgo: NivelRiesgoClima | null;
  resumen: string | null;
  contenido: string | null;
};

export type MensajeCorreoClima = {
  destinatario: string;
  asunto: string;
  cuerpo: string;
};

/**
 * Cuerpo de `POST /api/v1/documents` para un reporte de clima social.
 *
 * `createDocument` rechaza las cadenas vacías en los opcionales (422), así que
 * sólo viajan las claves con contenido. La región/ámbito y el nivel de riesgo
 * no tienen columna propia en `core.documentos`: se guardan en
 * `contenido_json`. El resumen y las observaciones se escriben también en
 * `c13`/`c14` (las columnas que ya lee `construirSecciones`) para que el reporte
 * creado se muestre en la vista sin tocar el mapeo. Si el texto pegado trae su
 * propio encabezado de «Resumen ejecutivo», no se duplica en `c13`.
 */
export function cuerpoCreacionReporte(entrada: EntradaReporteClima): Record<string, unknown> {
  const cuerpo: Record<string, unknown> = {
    tipo: entrada.tipo,
    titulo: entrada.titulo.trim(),
  };

  const fecha = entrada.fecha?.trim();
  if (fecha) cuerpo['fecha'] = fecha;

  const resumen = entrada.resumen?.trim();
  if (resumen) cuerpo['resumen'] = resumen;

  const contenido: Record<string, unknown> = {};
  const region = entrada.region?.trim();
  if (region) contenido['region'] = region;
  const ambito = entrada.ambito?.trim();
  if (ambito) contenido['ambito'] = ambito;
  if (entrada.nivelRiesgo) contenido['nivelRiesgo'] = entrada.nivelRiesgo;

  const observaciones = entrada.contenido?.trim();
  if (observaciones) contenido['c14'] = observaciones;

  const resumenEnContenido = observaciones
    ? (parsearPlantillaClimaSocial(observaciones)?.resumen.length ?? 0) > 0
    : false;
  if (resumen && !resumenEnContenido) contenido['c13'] = resumen;

  if (Object.keys(contenido).length > 0) cuerpo['contenido'] = contenido;
  return cuerpo;
}

/**
 * Alta de un reporte de clima social: crea el documento, sube el archivo final
 * y, si se pide, envía el correo institucional.
 *
 * Cada paso es independiente una vez creado el documento: si falla la subida
 * o el correo, el reporte ya existe y el componente muestra el error sin
 * repetir el alta.
 */
@Injectable({ providedIn: 'root' })
export class ClimaSocialCrearService {
  private readonly http = inject(HttpClient);

  async crearReporte(entrada: EntradaReporteClima): Promise<DocumentoClima> {
    const bruto = await firstValueFrom(
      this.http.post<unknown>(urlApi('/v1/documents'), cuerpoCreacionReporte(entrada)),
    );
    return documentoDeRespuesta(bruto);
  }

  /** `POST /api/v1/documents/{id}/archivo`: binario en base64, máximo 20 MB. */
  async subirArchivo(id: string, archivo: File, nota: string | null = null): Promise<void> {
    const contenidoBase64 = await leerBase64(archivo);
    await firstValueFrom(
      this.http.post<unknown>(urlApi(`/v1/documents/${encodeURIComponent(id)}/archivo`), {
        nombre: archivo.name,
        mime: archivo.type || null,
        nota,
        contenidoBase64,
      }),
    );
  }

  /** `POST /api/v1/mensajes/correo`: un destinatario, sin adjuntos. */
  async enviarCorreo(mensaje: MensajeCorreoClima): Promise<void> {
    await firstValueFrom(
      this.http.post<unknown>(urlApi('/v1/mensajes/correo'), {
        destinatario: mensaje.destinatario.trim(),
        asunto: mensaje.asunto.trim(),
        cuerpo: mensaje.cuerpo.trim(),
      }),
    );
  }
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** `POST /v1/documents` responde `{ document, fuentes, … }`; tolera el suelto. */
function documentoDeRespuesta(bruto: unknown): DocumentoClima {
  const registro = esRegistro(bruto) ? bruto : {};
  const interno = registro['document'] ?? registro['documento'];
  const documento = esRegistro(interno) ? interno : registro;
  return aDocumentoClima(documento);
}

function leerBase64(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => {
      const resultado = lector.result;
      if (typeof resultado !== 'string') {
        rechazar(new Error('No se pudo leer el archivo.'));
        return;
      }
      const coma = resultado.indexOf(',');
      resolver(coma >= 0 ? resultado.slice(coma + 1) : resultado);
    };
    lector.readAsDataURL(archivo);
  });
}
