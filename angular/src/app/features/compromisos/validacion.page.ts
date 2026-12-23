import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';

import { urlApi } from '../../core/config/entorno';
import { urlConParametros } from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { formatearFechaHora } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import {
  aValidacionLista,
  esFueraDePlazo,
  etiquetaEstadoValidacion,
  textoPlazo,
  type ValidacionItem,
  type ValidacionLista,
} from './validacion.mapeo';
import { ValidacionService } from './validacion.service';

type FiltroEstado = 'pendiente' | 'vencida' | 'validado' | 'observado' | 'todas';

const TAMANOS = [25, 50, 100] as const;

const OPCIONES_ESTADO: readonly { valor: FiltroEstado; etiqueta: string }[] = [
  { valor: 'pendiente', etiqueta: 'Pendientes' },
  { valor: 'vencida', etiqueta: 'Fuera de plazo' },
  { valor: 'validado', etiqueta: 'Validadas' },
  { valor: 'observado', etiqueta: 'Observadas' },
  { valor: 'todas', etiqueta: 'Todas' },
];

/**
 * Bandeja de validación de compromisos con plazo de 24 horas.
 *
 * Lista los compromisos pendientes de validación por el área responsable. Si
 * pasaron 24 h desde el registro (`created_at`), el estado se muestra como
 * «Por validar · fuera de plazo». El sectorista registra el resultado de la
 * consulta con `PATCH /api/v1/commitments/validacion`.
 *
 * Los recordatorios y el reporte mensual existen como endpoints de solo
 * lectura; el proyecto no tiene cron ni destinatario por área, así que esta
 * pantalla no promete envíos automáticos.
 */
@Component({
  selector: 'app-validacion-page',
  imports: [IconoComponent, PaginacionComponent],
  templateUrl: './validacion.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .val-nota {
      margin: 0;
      padding: 9px 12px;
      border: 1px solid color-mix(in srgb, var(--amber) 32%, transparent);
      border-radius: 9px;
      background: var(--amber-pale);
      color: var(--ink-2);
      font-size: 11.5px;
      line-height: 1.55;
    }

    .val-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
    }

    .val-kpi {
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
    }

    .val-kpi span {
      display: block;
      color: #6c7b87;
      font-size: 11.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .val-kpi strong {
      display: block;
      margin-top: 4px;
      color: #23384d;
      font: 700 20px/1.1 var(--font-display);
      font-variant-numeric: tabular-nums;
    }

    .val-kpi.vencido strong {
      color: #a34c45;
    }

    .val-tabla-scroll {
      overflow-x: auto;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
    }

    .val-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }

    .val-tabla th,
    .val-tabla td {
      padding: 8px 10px;
      border-bottom: 1px solid #eef1f4;
      text-align: left;
      vertical-align: top;
    }

    .val-tabla thead th {
      color: #6c7b87;
      font-size: 11.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }

    .val-tabla tbody tr:last-child td {
      border-bottom: 0;
    }

    .val-codigo {
      display: block;
      color: #23384d;
      font-weight: 700;
      white-space: nowrap;
    }

    .val-accion {
      display: block;
      max-width: 340px;
      margin-top: 2px;
      color: #526577;
      font-size: 12px;
      line-height: 1.4;
    }

    .val-area {
      display: block;
      color: #33475b;
      font-weight: 600;
      white-space: nowrap;
    }

    .val-area small {
      display: block;
      max-width: 220px;
      color: #8995a0;
      font-weight: 400;
      white-space: normal;
    }

    .val-fecha {
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      color: #526577;
    }

    .val-fecha small {
      display: block;
      color: #9aa6b0;
      font-size: 11px;
    }

    .val-badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .val-badge.pendiente {
      background: #eef4fb;
      color: #2f5f97;
    }

    .val-badge.vencido {
      background: #fdeeee;
      color: #a34c45;
    }

    .val-badge.validado {
      background: #eaf6ef;
      color: #2f7a4f;
    }

    .val-badge.observado {
      background: #fff4e5;
      color: #9a6416;
    }

    .val-resultado {
      max-width: 240px;
      color: #33475b;
      font-size: 12px;
      line-height: 1.4;
    }

    .val-resultado small {
      display: block;
      margin-top: 2px;
      color: #9aa6b0;
      font-size: 11px;
    }

    .val-panel {
      padding: 14px 16px;
      border: 1px solid #cfdff5;
      border-radius: 9px;
      background: #f7faff;
    }

    .val-panel h2 {
      margin: 0 0 4px;
      color: #23384d;
      font: 700 14px/1.3 var(--font-display);
    }

    .val-panel p {
      margin: 0 0 10px;
      color: #526577;
      font-size: 12.5px;
    }

    .val-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .val-campo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      color: #526577;
      font-size: 12px;
      font-weight: 600;
    }

    .val-campo textarea {
      min-height: 70px;
      padding: 8px 10px;
      border: 1px solid #dce3e8;
      border-radius: 6px;
      background: #fff;
      color: #23384d;
      font: inherit;
      font-weight: 400;
      resize: vertical;
    }

    .val-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .val-vacio {
      margin: 0;
      color: #8995a0;
      font-size: 12.5px;
    }

    @media (max-width: 720px) {
      .val-accion {
        max-width: 220px;
      }
    }
  `,
})
export class ValidacionPage {
  private readonly capacidades = inject(CapacidadesService);
  private readonly servicio = inject(ValidacionService);
  private readonly destruccion = inject(DestroyRef);

  readonly opcionesEstado = OPCIONES_ESTADO;

  readonly filtroEstado = signal<FiltroEstado>('pendiente');
  readonly filtroUnidad = signal('');
  readonly filtroTexto = signal('');
  readonly pagina = signal(1);
  readonly tamano = signal(25);

  private readonly recurso = consulta<ValidacionLista>({
    fuente: () =>
      urlConParametros(urlApi('/v1/commitments/validacion'), {
        estado: this.filtroEstado(),
        unidad: this.filtroUnidad(),
        q: this.filtroTexto(),
        pagina: this.pagina(),
        tamano: this.tamano(),
      }),
    esquema: (bruto) => aValidacionLista(bruto),
  });

  readonly datos = this.recurso.valor;
  readonly estadoCarga = this.recurso.estado;
  readonly error = this.recurso.error;

  readonly cargando = computed(
    () => this.estadoCarga() === 'inactivo' || this.estadoCarga() === 'cargando',
  );
  readonly elementos = computed(() => this.datos()?.elementos ?? []);
  readonly total = computed(() => this.datos()?.total ?? 0);
  readonly conteos = computed(
    () =>
      this.datos()?.conteos ?? {
        pendientes: 0,
        fueraDePlazo: 0,
        validadas: 0,
        observadas: 0,
      },
  );
  readonly unidades = computed(() => this.datos()?.unidades ?? []);
  readonly paginaActual = computed(() => this.datos()?.pagina ?? this.pagina());
  readonly tamanoPagina = computed(() => this.datos()?.tamanoPagina ?? this.tamano());

  /** Sólo el sectorista (o el administrador) registra el resultado. */
  readonly puedeRegistrar = computed(() => {
    const roles = this.capacidades.codigosRoles();
    return this.capacidades.esAdmin() || roles.includes('sectorista');
  });

  readonly seleccionado = signal<ValidacionItem | null>(null);
  readonly estadoResultado = signal<'VALIDADO' | 'OBSERVADO'>('VALIDADO');
  readonly resultado = signal('');
  readonly observacion = signal('');
  readonly guardando = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly errorAccion = signal<string | null>(null);

  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destruccion.onDestroy(() => {
      if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    });
  }

  contar(valor: FiltroEstado): string {
    const conteos = this.conteos();
    if (valor === 'pendiente') return String(conteos.pendientes);
    if (valor === 'vencida') return String(conteos.fueraDePlazo);
    if (valor === 'validado') return String(conteos.validadas);
    if (valor === 'observado') return String(conteos.observadas);
    return String(conteos.pendientes + conteos.validadas + conteos.observadas);
  }

  cambiarEstado(valor: FiltroEstado): void {
    this.filtroEstado.set(valor);
    this.pagina.set(1);
  }

  cambiarUnidad(evento: Event): void {
    this.filtroUnidad.set((evento.target as HTMLSelectElement).value);
    this.pagina.set(1);
  }

  alTeclearBusqueda(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.temporizadorBusqueda = null;
      this.filtroTexto.set(valor);
      this.pagina.set(1);
    }, 350);
  }

  cambiarPagina(pagina: number): void {
    this.pagina.set(pagina);
  }

  cambiarTamano(tamano: number): void {
    if (!(TAMANOS as readonly number[]).includes(tamano)) return;
    this.tamano.set(tamano);
    this.pagina.set(1);
  }

  limpiarFiltros(): void {
    if (this.temporizadorBusqueda) {
      clearTimeout(this.temporizadorBusqueda);
      this.temporizadorBusqueda = null;
    }
    this.filtroEstado.set('pendiente');
    this.filtroUnidad.set('');
    this.filtroTexto.set('');
    this.pagina.set(1);
  }

  recargar(): void {
    this.recurso.recargar();
  }

  abrirPanel(item: ValidacionItem): void {
    this.seleccionado.set(item);
    this.estadoResultado.set('VALIDADO');
    this.resultado.set(item.validacionResultado ?? '');
    this.observacion.set(item.validacionObservacion ?? '');
    this.aviso.set(null);
    this.errorAccion.set(null);
  }

  cerrarPanel(): void {
    this.seleccionado.set(null);
  }

  cambiarEstadoResultado(valor: 'VALIDADO' | 'OBSERVADO'): void {
    this.estadoResultado.set(valor);
  }

  alEscribirResultado(evento: Event): void {
    this.resultado.set((evento.target as HTMLTextAreaElement).value);
  }

  alEscribirObservacion(evento: Event): void {
    this.observacion.set((evento.target as HTMLTextAreaElement).value);
  }

  registrar(evento: Event): void {
    evento.preventDefault();
    const item = this.seleccionado();
    if (!item) return;

    const resultado = this.resultado().trim();
    if (!resultado) {
      this.errorAccion.set('El resultado de la consulta es obligatorio.');
      return;
    }

    this.guardando.set(true);
    this.errorAccion.set(null);
    this.servicio
      .registrarResultado({
        id: item.id,
        estado: this.estadoResultado(),
        resultado,
        observacion: this.observacion().trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.aviso.set(`Resultado registrado para ${item.codigo}.`);
          this.seleccionado.set(null);
          this.recargar();
        },
        error: (fallo: unknown) => {
          this.guardando.set(false);
          this.errorAccion.set(aErrorApi(fallo).message);
        },
      });
  }

  private estaFueraDePlazo(item: ValidacionItem): boolean {
    return (
      item.validacionEstado === 'PENDIENTE' &&
      esFueraDePlazo(item.validacionLimite)
    );
  }

  etiqueta(item: ValidacionItem): string {
    return etiquetaEstadoValidacion(item.validacionEstado, this.estaFueraDePlazo(item));
  }

  claseEstado(item: ValidacionItem): string {
    if (item.validacionEstado === 'VALIDADO') return 'val-badge validado';
    if (item.validacionEstado === 'OBSERVADO') return 'val-badge observado';
    return this.estaFueraDePlazo(item) ? 'val-badge vencido' : 'val-badge pendiente';
  }

  fechaHora(valor: string | null): string {
    return formatearFechaHora(valor);
  }

  plazo(item: ValidacionItem): string {
    return textoPlazo(item.validacionLimite);
  }

  etiquetaResultado(item: ValidacionItem): string {
    return item.validacionResultado ?? '—';
  }
}
