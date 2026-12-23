import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from '../../shared/ui/icono.component';
import {
  aRespuestaAnexos,
  descargarBlob,
  pedirAnexo,
  type AnexoDisponible,
  type RespuestaAnexos,
} from '../exportaciones/exportaciones.descargas';
import {
  ANEXOS_GUIA,
  SECCIONES_ANEXOS,
  type AnexoGuia,
  type SeccionAnexos,
} from './anexos-guia';

type FilaAnexo = AnexoGuia & { disponible: AnexoDisponible | null };

type SeccionVista = {
  seccion: SeccionAnexos;
  anexos: readonly FilaAnexo[];
};

/**
 * Vista propia de los 17 anexos de la Guía institucional.
 *
 * Agrupa los instrumentos por secciones y ofrece la descarga en Excel de cada
 * uno. La disponibilidad real (RLS y datos) la decide `GET /v1/export/anexos`;
 * los anexos sin generador se muestran con su estado y sin botón.
 */
@Component({
  selector: 'app-anexos-page',
  imports: [IconoComponent],
  templateUrl: './anexos.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .anexos-grid {
      display: grid;
      gap: 18px;
    }
    .anexos-seccion {
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      overflow: hidden;
    }
    .anexos-seccion h2 {
      margin: 0;
      padding: 12px 16px;
      border-bottom: 1px solid var(--line);
      background: var(--canvas);
      font-size: 14px;
    }
    .anexos-lista {
      display: grid;
      gap: 1px;
      background: var(--line);
    }
    .anexo-fila {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr) auto;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: var(--paper);
    }
    .anexo-numero {
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .anexo-copia {
      min-width: 0;
    }
    .anexo-copia strong {
      display: block;
      color: var(--ink);
      font-size: 13px;
    }
    .anexo-copia small {
      display: block;
      margin-top: 2px;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }
    .anexo-acciones {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .anexo-estado {
      color: var(--muted);
      font-size: 12px;
      white-space: nowrap;
    }
    .anexo-estado.cubierto {
      color: var(--green);
    }
    .anexo-estado.parcial {
      color: #a06a00;
    }
    @media (max-width: 720px) {
      .anexo-fila {
        grid-template-columns: 36px minmax(0, 1fr);
      }
      .anexo-acciones {
        grid-column: 1 / -1;
        justify-content: flex-end;
      }
    }
  `,
})
export class AnexosPage {
  private readonly catalogo = consulta<RespuestaAnexos>({
    fuente: () => urlApi('/v1/export/anexos'),
    esquema: aRespuestaAnexos,
  });

  readonly cargando = computed(
    () => this.catalogo.estado() === 'inactivo' || this.catalogo.estado() === 'cargando',
  );
  readonly errorCarga = computed(() => this.catalogo.error()?.message ?? null);

  readonly ocupado = signal<string | null>(null);
  readonly errorAccion = signal<string | null>(null);

  readonly secciones = computed<readonly SeccionVista[]>(() => {
    const catalogo = this.catalogo.valor()?.anexos ?? [];
    const porNumero = new Map(catalogo.map((anexo) => [anexo.numero, anexo]));
    return SECCIONES_ANEXOS.map((seccion) => ({
      seccion,
      anexos: ANEXOS_GUIA.filter((anexo) => anexo.seccion === seccion).map((anexo) => ({
        ...anexo,
        disponible: porNumero.get(anexo.numero) ?? null,
      })),
    })).filter((grupo) => grupo.anexos.length > 0);
  });

  recargar(): void {
    this.catalogo.recargar();
  }

  puedeDescargar(anexo: FilaAnexo): boolean {
    return anexo.disponible?.disponible === true;
  }

  async descargar(anexo: FilaAnexo): Promise<void> {
    const disponible = anexo.disponible;
    if (!disponible || !disponible.disponible || this.ocupado()) return;

    this.ocupado.set(anexo.numero);
    this.errorAccion.set(null);

    try {
      const ruta = disponible.ruta.replace(/^\/api/, '');
      const url = `${urlApi(ruta)}?formato=xlsx&descarga=true`;
      const archivo = await pedirAnexo(url, 'xlsx', `avisa_anexo_${anexo.numero}.xlsx`);
      descargarBlob(archivo.blob, archivo.nombre);
    } catch (fallo) {
      this.errorAccion.set(aErrorApi(fallo, 'No se pudo descargar el anexo.').message);
    } finally {
      this.ocupado.set(null);
    }
  }
}
