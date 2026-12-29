import { Injectable } from '@angular/core';

/**
 * Estado editable del panel que sobrevive a una navegación fuera del modal.
 *
 * Se usa cuando el usuario sale del panel para crear una entidad en otra vista
 * (p. ej. Clima social) y luego vuelve al mismo compromiso. El estado se guarda
 * en `sessionStorage` (con respaldo en memoria si el navegador no lo permite)
 * bajo una clave por compromiso.
 *
 * Idempotencia: al reabrir el compromiso se compara el borrador guardado con
 * el valor que ya devolvió el servidor. Si coinciden, el borrador se descarta
 * (los datos ya se persistieron); si difieren, se restaura para que el usuario
 * termine de modificarlos. Así no se reenvía un cambio que ya está guardado.
 */
export type EstadoPanelCompromiso = {
  tituloBorrador?: string;
  eventoTexto?: string;
  actualizadoEn: string;
};

const PREFIJO = 'avisa.panel.compromiso.';

@Injectable({ providedIn: 'root' })
export class PanelEstadoService {
  private readonly memoria = new Map<string, EstadoPanelCompromiso>();

  guardar(compromisoId: string, estado: EstadoPanelCompromiso): void {
    if (!compromisoId) return;
    this.memoria.set(compromisoId, estado);
    try {
      sessionStorage.setItem(PREFIJO + compromisoId, JSON.stringify(estado));
    } catch {
      // Sin sessionStorage (SSR o modo privado): queda el respaldo en memoria.
    }
  }

  leer(compromisoId: string): EstadoPanelCompromiso | null {
    if (!compromisoId) return null;
    try {
      const crudo = sessionStorage.getItem(PREFIJO + compromisoId);
      if (crudo) {
        const parseado = JSON.parse(crudo) as EstadoPanelCompromiso;
        if (parseado && typeof parseado === 'object') return parseado;
      }
    } catch {
      // Se usa el respaldo en memoria.
    }
    return this.memoria.get(compromisoId) ?? null;
  }

  limpiar(compromisoId: string): void {
    if (!compromisoId) return;
    this.memoria.delete(compromisoId);
    try {
      sessionStorage.removeItem(PREFIJO + compromisoId);
    } catch {
      // Nada que limpiar en sessionStorage.
    }
  }
}
