import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { urlApi } from '../../core/config/entorno';
import { normalizarColeccion, paramsDePagina, urlConParametros } from '../../core/http/coleccion';
import { consulta, type Consulta } from '../../core/http/consulta';
import { SectorService } from '../../core/sector/sector.service';
import { parametroRegiones } from '../../core/sector/sector-filtro';
import { PRIORIDADES, RIESGOS, esRegistro, numero } from '../../dominio/mapeo';
import { ExportarMenuComponent } from '../../shared/ui/exportar-menu.component';
import { IconoComponent } from '../../shared/ui/icono.component';
import { OrdenTabla } from '../../shared/ui/orden-tabla';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';
import { DesgloseRegionesService, SIN_REGION } from './desglose-regiones.service';
import { DesgloseSubsectoresService } from './direccion-subsectores.service';
import {
  VARIANTES,
  etiquetaSubsector,
  etiquetaVariante,
  type VarianteDireccion,
} from './direccion.variantes';

const SIN_CLASIFICAR = 'Sin clasificar';

type Grupo = {
  etiqueta: string;
  total: number;
  porcentaje: number;
  /**
   * Filtros que reproducen el grupo en el listado de Casos. `null` cuando el
   * grupo no se corresponde con un filtro del servidor (el resto sin clasificar).
   */
  enlace: Record<string, string> | null;
};

/** Fila de la variante «Por subsector». */
type FilaSubsectorVista = {
  subsector: string;
  total: number;
  alto: number;
  medio: number;
  bajo: number;
  porcentaje: number;
};

/** `total` del sobre paginado (`{items,total,...}`), sin construir filas. */
function totalDe(bruto: unknown): number {
  return normalizarColeccion<unknown>(bruto).total;
}

/** `sinCasoTotal` del sobre de demandas; si falta, el `total` ya filtrado. */
function totalDemandas(bruto: unknown): number {
  const coleccion = normalizarColeccion<unknown>(bruto);
  const registro = esRegistro(bruto) ? bruto : {};
  return numero(registro, ['sinCasoTotal']) ?? coleccion.total;
}

/**
 * Resumen de Dirección.
 *
 * Lectura ejecutiva construida sólo con los `total` de los sobres paginados:
 * cada conteo es una petición `pagina=1&tamano=1` y no se traen filas. No existe
 * `/api/v1/dashboard` y no se crea.
 *
 * El desglose agrupa por los filtros que el servidor expone de forma exacta
 * (`prioridad`, `riesgo`, `region`). La API no acepta filtro por
 * nivel de conflicto, así que esa dimensión no se estima con una muestra: se
 * omite. La región sí se desglosa: `GET /api/v1/catalogs` publica `regiones` y
 * cada grupo se cuenta con el `total` de `region=<nombre>` (o `sinregion=true`
 * para los casos sin región principal), sin traer filas.
 *
 * Base normativa: Guía §8.1.2.3 (Reportes de clima social) y Anexo 2 (Reporte
 * Regional de Conflictividad y Demandas).
 *
 * Cambio 52: la misma pantalla se lee en tres variantes conmutables —nacional,
 * por región y por subsector—. «Nacional» reúne los desgloses por prioridad y
 * riesgo; «por región» reutiliza el desglose regional existente (no se
 * duplica); «por subsector» consume `GET /api/v1/search/subsectores`, el único
 * corte que la API de casos no puede reproducir (no acepta `subsector`).
 */
@Component({
  selector: 'app-direccion',
  imports: [RouterLink, IconoComponent, ExportarMenuComponent, ThOrdenDirective],
  templateUrl: './direccion.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DesgloseRegionesService, DesgloseSubsectoresService],
  styles: `
    :host {
      display: block;
    }

    .view-body {
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: 100%;
      max-width: 1420px;
      margin: 0 auto;
      padding: 27px 34px 50px;
      box-sizing: border-box;
    }

    .view-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
    }

    .executive-kpis {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    a.stat-card {
      color: inherit;
      text-decoration: none;
    }

    a.stat-card:hover {
      border-color: var(--blue);
    }

    .breakdown-card .link-button {
      margin-top: 10px;
    }

    .breakdown-list a {
      color: inherit;
      text-decoration: none;
    }

    .breakdown-list a:hover,
    .breakdown-list a:focus-visible {
      color: var(--blue);
      text-decoration: underline;
    }

    .scope-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 9px 16px;
      padding: 9px 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--paper);
    }

    .scope-bar .scope-label {
      color: #77878f;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .scope-bar .scope-note {
      flex: 1 1 100%;
      margin: 0;
      padding-left: 8px;
      border-left: 2px solid var(--amber, #d69a2d);
      color: #8b97a1;
      font-size: 12px;
      line-height: 1.55;
    }

    .data-table .num {
      text-align: right;
      white-space: nowrap;
    }

    .data-table tfoot td {
      border-top: 1px solid #e6ebef;
      background: #fafbfc;
      color: #465a6c;
      font-weight: 600;
    }

    .breakdown-grid.una-columna {
      grid-template-columns: minmax(0, 1fr);
    }

    .tabla-variante {
      margin-top: 12px;
    }

    .variant-nota {
      margin: 10px 0 0;
      color: #8b97a2;
      font-size: 12px;
      line-height: 1.55;
    }

    @media (max-width: 980px) {
      .executive-kpis {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 720px) {
      .view-body {
        padding: 18px 16px 40px;
      }

      .executive-kpis {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DireccionPage {
  private readonly plataforma = inject(PLATFORM_ID);
  private readonly desgloseRegiones = inject(DesgloseRegionesService);
  private readonly desgloseSubsectores = inject(DesgloseSubsectoresService);
  private readonly sector = inject(SectorService);

  /** Regiones del sectorista elegido en la cabecera (vacío = todas). */
  private readonly regiones = computed(() => parametroRegiones(this.sector.regiones()) ?? '');

  constructor() {
    effect(() => {
      const regiones = this.sector.regiones();
      this.desgloseRegiones.fijarRegiones(regiones);
      this.desgloseSubsectores.fijarRegiones(regiones);
    });
  }

  /** Último fallo del botón de exportación; vacío si no hubo. */
  readonly exportarError = signal<string | null>(null);

  readonly variantes = VARIANTES;

  /** Variante activa; la impresión reproduce la que está en pantalla. */
  readonly variante = signal<VarianteDireccion>('nacional');

  /**
   * Filtros de la exportación: el export descarga casos, no el agregado. Se fija
   * `alcance=todos` para que el archivo no reaplique la preferencia de ámbito.
   */
  get consultaExportacion(): Record<string, string> {
    const regiones = this.regiones();
    return regiones ? { alcance: 'todos', regiones } : { alcance: 'todos' };
  }

  /* ------------------------------------------------------------------ *
   * Totales del servidor: una fila por consulta, se lee `total`
   * ------------------------------------------------------------------ */

  private readonly casosTotal = this.contarCasos({});

  private readonly casosAbiertosRec = this.contarCasos({ abiertos: 'true' });

  private readonly alertasRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/alerts'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly compromisosRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/commitments'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        regiones: this.regiones(),
      }),
    esquema: totalDe,
  });

  private readonly demandasRec = consulta<number>({
    fuente: () =>
      urlConParametros(urlApi('/v1/demandas'), {
        ...paramsDePagina({ pagina: 1, tamano: 1 }),
        sinCaso: 'true',
        regiones: this.regiones(),
      }),
    esquema: totalDemandas,
  });

  /* ------------------------------------------------------------------ *
   * Desglose: cada grupo es el `total` exacto de un filtro del servidor
   * ------------------------------------------------------------------ */

  private readonly prioridad = PRIORIDADES.map((valor) => ({
    etiqueta: valor,
    recurso: this.contarCasos({ prioridad: valor }),
  }));

  private readonly riesgo = RIESGOS.map((valor) => ({
    etiqueta: valor,
    recurso: this.contarCasos({ riesgo: valor }),
  }));

  readonly casosAbiertos = computed(() => this.casosAbiertosRec.valor() ?? null);
  readonly alertas = computed(() => this.alertasRec.valor() ?? null);
  readonly compromisos = computed(() => this.compromisosRec.valor() ?? null);
  readonly demandasSinCaso = computed(() => this.demandasRec.valor() ?? null);
  readonly casosTotales = computed(() => this.casosTotal.valor() ?? 0);

  readonly porPrioridad = computed(() => this.desglosar(this.prioridad, SIN_CLASIFICAR));
  readonly porRiesgo = computed(() => this.desglosar(this.riesgo, SIN_CLASIFICAR));

  /**
   * Desglose por región principal. Cada fila enlaza al listado con el mismo
   * recorte: `region` (o `sinregion`) y `alcance=todos`, porque este resumen
   * cuenta sin filtrar por ámbito y, sin ese parámetro, la lista reaplicaría la
   * preferencia guardada y el número dejaría de coincidir con la fila.
   */
  readonly porRegion = computed(() =>
    this.desglosarTotales(
      this.desgloseRegiones.grupos().map(({ etiqueta, total }) => {
        const enlace: Record<string, string> =
          etiqueta === SIN_REGION
            ? { sinregion: 'true', alcance: 'todos' }
            : { region: etiqueta, alcance: 'todos' };
        return { etiqueta, total, enlace };
      }),
      SIN_CLASIFICAR,
    ),
  );

  private readonly recursos = computed<Consulta<number>[]>(() => [
    this.casosTotal,
    this.casosAbiertosRec,
    this.alertasRec,
    this.compromisosRec,
    this.demandasRec,
    ...this.prioridad.map(({ recurso }) => recurso),
    ...this.riesgo.map(({ recurso }) => recurso),
  ]);

  /* ------------------------------------------------------------------ *
   * Variante «Por subsector» (cambio 52)
   * ------------------------------------------------------------------ */

  readonly porSubsector = computed<FilaSubsectorVista[]>(() => {
    const base = this.desgloseSubsectores.totalCasos();

    return this.desgloseSubsectores.grupos().map((fila) => ({
      subsector: etiquetaSubsector(fila.subsector),
      total: fila.total,
      alto: fila.alto,
      medio: fila.medio,
      bajo: fila.bajo,
      porcentaje: base > 0 ? Math.round((fila.total / base) * 100) : 0,
    }));
  });

  /** Orden local de la tabla por subsector (llega completa). */
  readonly orden = new OrdenTabla<FilaSubsectorVista>();
  private readonly accesoresSubsector: Record<string, (fila: FilaSubsectorVista) => unknown> = {
    subsector: (fila) => fila.subsector,
    alto: (fila) => fila.alto,
    medio: (fila) => fila.medio,
    bajo: (fila) => fila.bajo,
    total: (fila) => fila.total,
    porcentaje: (fila) => fila.porcentaje,
  };
  readonly filasSubsectorOrdenadas = computed(() =>
    this.orden.ordenar(this.porSubsector(), this.accesoresSubsector),
  );

  readonly totalesSubsector = computed(() =>
    this.porSubsector().reduce(
      (acumulado, fila) => ({
        alto: acumulado.alto + fila.alto,
        medio: acumulado.medio + fila.medio,
        bajo: acumulado.bajo + fila.bajo,
        total: acumulado.total + fila.total,
      }),
      { alto: 0, medio: 0, bajo: 0, total: 0 },
    ),
  );

  /**
   * Peso del total de la tabla sobre la base del agregado. No se imprime 100%
   * fijo: si algún caso quedara fuera del corte por subsector, el pie lo delata.
   */
  readonly porcentajeTotalSubsector = computed(() => {
    const base = this.desgloseSubsectores.totalCasos();
    return base > 0 ? Math.round((this.totalesSubsector().total / base) * 100) : 0;
  });

  /**
   * Rótulo de la columna intermedia. Se usa el código real del catálogo que
   * devuelve el agregado; «Medio» sólo como respaldo si el catálogo no responde.
   */
  readonly codigoRiesgoMedio = computed(() => this.desgloseSubsectores.codigoMedio() ?? RIESGOS[1]);

  readonly cargandoSubsectores = computed(() => this.desgloseSubsectores.estado() === 'cargando');

  readonly tituloDesglose = computed(() => {
    switch (this.variante()) {
      case 'region':
        return 'Desglose regional';
      case 'subsector':
        return 'Desglose por subsector';
      default:
        return 'Lectura nacional';
    }
  });

  readonly descripcionVariante = computed(() => {
    switch (this.variante()) {
      case 'region':
        return 'Casos vigentes por región principal. Cada fila abre el listado de casos con el mismo recorte (región o «sin región» y alcance completo).';
      case 'subsector':
        return 'Casos vigentes por subsector y nivel de riesgo. La API de casos no acepta filtro por subsector: este corte viene de un agregado del servidor y no se puede reproducir en el listado.';
      default:
        return 'Cifras del conjunto completo de casos vigentes: prioridad de atención y nivel de riesgo. Es la lectura institucional, sin recorte territorial ni por subsector.';
    }
  });

  /**
   * La tarjeta de región tiene su propio estado: el desglose necesita el catálogo
   * más una consulta por región, así que no debe retrasar el «cargando» de los
   * totales principales.
   */
  readonly cargandoRegiones = computed(() => this.desgloseRegiones.estado() === 'cargando');

  readonly cargando = computed(() =>
    this.recursos().some((fuente) => fuente.estado() === 'cargando'),
  );

  readonly error = computed(
    () =>
      this.desgloseRegiones.error() ??
      this.desgloseSubsectores.error() ??
      this.recursos()
        .map((fuente) => fuente.error())
        .find((fallo) => fallo !== null) ??
      null,
  );

  readonly notaBase = computed(() => {
    const total = this.casosTotales();
    return `${total} casos registrados. Cada grupo se cuenta con el total del servidor para su filtro y su porcentaje se calcula sobre ese total.`;
  });

  imprimir(): void {
    if (!isPlatformBrowser(this.plataforma)) return;
    window.print();
  }

  alFallarExportacion(mensaje: string): void {
    this.exportarError.set(mensaje);
  }

  cambiarVariante(variante: VarianteDireccion): void {
    this.variante.set(variante);
  }

  etiquetaVariante(variante: VarianteDireccion): string {
    return etiquetaVariante(variante);
  }

  recargar(): void {
    this.desgloseRegiones.recargar();
    this.desgloseSubsectores.recargar();
    for (const fuente of this.recursos()) fuente.recargar();
  }

  private contarCasos(filtros: Record<string, string>): Consulta<number> {
    return consulta<number>({
      fuente: () =>
        urlConParametros(urlApi('/v1/cases'), {
          ...paramsDePagina({ pagina: 1, tamano: 1 }),
          regiones: this.regiones(),
          ...filtros,
        }),
      esquema: totalDe,
    });
  }

  private desglosar(
    entradas: readonly { etiqueta: string; recurso: Consulta<number> }[],
    vacio: string,
  ): Grupo[] {
    return this.desglosarTotales(
      entradas.map(({ etiqueta, recurso }) => ({
        etiqueta,
        total: recurso.valor() ?? 0,
        enlace: null,
      })),
      vacio,
    );
  }

  /**
   * Convierte totales ya resueltos en grupos con porcentaje sobre el total de
   * casos. El resto que no cubre ningún grupo se declara como `vacio` en lugar
   * de repartirse: si la suma no alcanza la base, falta una clasificación y eso
   * se muestra.
   */
  private desglosarTotales(
    entradas: readonly { etiqueta: string; total: number; enlace: Record<string, string> | null }[],
    vacio: string,
  ): Grupo[] {
    const base = this.casosTotales();
    const grupos: Grupo[] = entradas.map(({ etiqueta, total, enlace }) => ({
      etiqueta,
      total,
      porcentaje: 0,
      enlace,
    }));

    const sumados = grupos.reduce((acumulado, grupo) => acumulado + grupo.total, 0);
    const resto = Math.max(0, base - sumados);
    if (resto > 0) grupos.push({ etiqueta: vacio, total: resto, porcentaje: 0, enlace: null });

    return grupos.map((grupo) => ({
      ...grupo,
      porcentaje: base > 0 ? Math.round((grupo.total / base) * 100) : 0,
    }));
  }
}
