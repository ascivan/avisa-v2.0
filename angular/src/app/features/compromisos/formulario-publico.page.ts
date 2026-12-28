import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { formatearFecha, formatearFechaHora } from '../../shared/formato-fecha';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ActualizacionFormComponent } from '../seguimiento/actualizacion-form.component';
import { DiffViewComponent } from '../seguimiento/diff-view.component';
import {
  aFormularioPublicoMultisectorial,
  claseClima,
  claseEstadoSeguimiento,
  etiquetaClima,
  etiquetaEstadoSeguimiento,
  etiquetaMadurez,
  type FormularioPublicoMultisectorial,
  type RespuestaPropuestaPublica,
} from '../seguimiento/seguimiento.mapeo';

type EstadoHito = 'Pendiente' | 'Vencido' | 'Cumplido' | 'Desestimado';

type HitoPublico = {
  id: string;
  codigo: string | null;
  descripcion: string | null;
  estado: string;
  estadoReporte: EstadoHito;
  responsableTexto: string | null;
  fecha: string | null;
  fechaReal: string | null;
  actualizadoEn: string | null;
  actualizadoPorNombre: string | null;
};

type CompromisoPublico = {
  id: string;
  codigo: string;
  accion: string;
  tipo: string | null;
  estado: string | null;
  region: string | null;
  unidad: string | null;
  institucion: string | null;
  tematica: string | null;
  casoCodigo: string | null;
  casoTitulo: string | null;
  mesaCodigo: string | null;
  mesaTitulo: string | null;
  hitos: HitoPublico[];
};

type FormularioPublico = {
  formulario: {
    id: string;
    titulo: string;
    creadoEn: string | null;
    expiraEn: string | null;
  };
  compromisos: CompromisoPublico[];
  estadosHito: EstadoHito[];
  total: number;
};

type HitoEditable = {
  hito: HitoPublico;
  estado: EstadoHito;
  comentario: string;
};

type CompromisoEditable = {
  compromiso: CompromisoPublico;
  nuevaActualizacion: string;
  hitos: HitoEditable[];
};

type HitoPayload = {
  hitoId: string;
  estado: EstadoHito;
  comentario?: string;
};

type CompromisoPayload = {
  compromisoId: string;
  nuevaActualizacion?: string;
  hitos: HitoPayload[];
};

type RespuestaEnvio = {
  ok: true;
  reportes: number;
  formularioId: string;
};

const ESTADOS_POR_DEFECTO: readonly EstadoHito[] = [
  'Pendiente',
  'Vencido',
  'Cumplido',
  'Desestimado',
];

@Component({
  selector: 'app-formulario-publico',
  imports: [IconoComponent, ActualizacionFormComponent, DiffViewComponent],
  templateUrl: './formulario-publico.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      color: var(--ink, #1c2a38);
      background: var(--fondo, #f3f6f9);
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .pagina {
      padding: 24px 16px 48px;
    }

    .contenedor {
      max-width: 980px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .cabecera,
    .panel {
      background: var(--paper, #fff);
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 14px;
      padding: 20px;
      box-shadow: 0 4px 14px rgba(28, 42, 56, 0.04);
    }

    .cabecera {
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 8px 24px rgba(28, 42, 56, 0.06);
    }

    .marca {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--blue, #1d4b86);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .cabecera h1 {
      margin: 12px 0 8px;
      font-size: clamp(1.35rem, 2.4vw, 1.8rem);
      line-height: 1.25;
    }

    .nota {
      margin: 0;
      color: var(--muted, #647487);
      font-size: 0.95rem;
      line-height: 1.55;
    }

    .estado-panel {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--muted, #647487);
    }

    .estado-panel p {
      margin: 0;
    }

    .error-panel {
      display: flex;
      gap: 12px;
      border-left: 4px solid var(--red, #b23b32);
    }

    .error-panel h2 {
      margin: 0 0 6px;
      font-size: 1.05rem;
    }

    .error-panel p {
      margin: 0 0 12px;
      color: var(--muted, #647487);
      line-height: 1.45;
    }

    .formulario {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .remitente h2,
    .envio h2 {
      margin: 0 0 4px;
      font-size: 1.05rem;
    }

    .ayuda {
      margin: 0;
      color: var(--muted, #647487);
      font-size: 0.88rem;
      line-height: 1.45;
    }

    .campos-remitente {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
      margin-top: 14px;
    }

    .campo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .campo label {
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--ink, #1c2a38);
    }

    input[type='text'],
    select,
    textarea {
      width: 100%;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 9px;
      padding: 9px 11px;
      font: inherit;
      font-size: 0.92rem;
      color: var(--ink, #1c2a38);
      background: var(--paper, #fff);
    }

    input[type='text']:focus,
    select:focus,
    textarea:focus {
      outline: 2px solid var(--blue, #1d4b86);
      outline-offset: 1px;
      border-color: var(--blue, #1d4b86);
    }

    textarea {
      resize: vertical;
      min-height: 84px;
    }

    .resumen-lista p {
      margin: 0;
      color: var(--muted, #647487);
      font-size: 0.9rem;
    }

    .compromiso {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .compromiso-cabecera {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }

    .codigo {
      margin: 0 0 4px;
      color: var(--blue, #1d4b86);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.04em;
    }

    .compromiso-cabecera h2 {
      margin: 0;
      font-size: 1.08rem;
      line-height: 1.35;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      border: 1px solid var(--line, #dbe3ea);
      background: #f7f9fb;
      color: var(--muted, #647487);
      white-space: nowrap;
    }

    .badge-cumplido {
      color: var(--green, #2e7d5b);
      border-color: var(--green, #2e7d5b);
      background: #eef7f2;
    }

    .badge-vencido {
      color: var(--red, #b23b32);
      border-color: var(--red, #b23b32);
      background: #fbefee;
    }

    .badge-pendiente {
      color: var(--amber, #93621d);
      border-color: var(--amber, #93621d);
      background: #fbf5ea;
    }

    .badge-desestimado {
      color: var(--muted, #647487);
      border-color: var(--muted, #647487);
      background: #f2f4f6;
    }

    .meta {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin: 0;
      padding: 14px;
      background: #f8fafc;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 10px;
    }

    .meta div {
      min-width: 0;
    }

    .meta dt {
      margin-bottom: 3px;
      color: var(--muted, #647487);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .meta dd {
      margin: 0;
      font-size: 0.9rem;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }

    .hitos {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .hitos h3 {
      margin: 0;
      font-size: 0.95rem;
    }

    .hito {
      display: grid;
      grid-template-columns: minmax(0, 1.25fr) minmax(220px, 0.9fr);
      gap: 14px;
      padding: 14px;
      border: 1px solid var(--line, #dbe3ea);
      border-radius: 11px;
      background: var(--paper, #fff);
    }

    .hito-modificado {
      border-color: var(--blue, #1d4b86);
      box-shadow: 0 0 0 1px var(--blue, #1d4b86) inset;
    }

    .hito-info {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    .hito-titulo {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }

    .hito-codigo {
      flex: none;
      padding: 2px 6px;
      border-radius: 6px;
      background: #eef4fb;
      color: var(--blue, #1d4b86);
      font-size: 0.72rem;
      font-weight: 700;
    }

    .hito-descripcion {
      margin: 0;
      font-size: 0.92rem;
      line-height: 1.45;
    }

    .hito-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      margin: 0;
      color: var(--muted, #647487);
      font-size: 0.82rem;
      line-height: 1.4;
    }

    .hito-meta strong {
      color: var(--ink, #1c2a38);
      font-weight: 600;
    }

    .hito-actualizacion {
      margin: 0;
      color: var(--muted, #647487);
      font-size: 0.78rem;
    }

    .hito-controles {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }

    .envio {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .mensajes {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .mensaje {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      padding: 10px 12px;
      border-radius: 9px;
      font-size: 0.9rem;
      line-height: 1.45;
    }

    .mensaje-aviso {
      color: var(--amber, #93621d);
      background: #fbf5ea;
      border: 1px solid var(--amber, #93621d);
    }

    .mensaje-error {
      color: var(--red, #b23b32);
      background: #fbefee;
      border: 1px solid var(--red, #b23b32);
    }

    .mensaje-ok {
      color: var(--green, #2e7d5b);
      background: #eef7f2;
      border: 1px solid var(--green, #2e7d5b);
    }

    .acciones {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .boton-primario,
    .boton-secundario {
      padding: 10px 18px;
      border: 1px solid transparent;
      border-radius: 9px;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }

    .boton-primario {
      color: #fff;
      background: var(--blue, #1d4b86);
    }

    .boton-primario:hover:not(:disabled) {
      filter: brightness(1.08);
    }

    .boton-primario:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .boton-secundario {
      color: var(--blue, #1d4b86);
      background: var(--paper, #fff);
      border-color: var(--blue, #1d4b86);
    }

    .boton-primario:focus-visible,
    .boton-secundario:focus-visible {
      outline: 2px solid var(--blue, #1d4b86);
      outline-offset: 2px;
    }

    @media (max-width: 720px) {
      .pagina {
        padding: 14px 10px 32px;
      }

      .cabecera,
      .panel {
        padding: 16px;
      }

      .hito {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class FormularioPublicoPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private token: string | null = null;

  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly formulario = signal<FormularioPublico | null>(null);
  readonly compromisos = signal<CompromisoEditable[]>([]);

  /** Formulario público multisectorial (migración 114). */
  readonly formularioMulti = signal<FormularioPublicoMultisectorial | null>(null);
  readonly propuestasEnviadas = signal<RespuestaPropuestaPublica | null>(null);
  readonly reportadoPorMulti = signal('');
  readonly reportadoPorCargoMulti = signal('');
  readonly areaSeleccionada = signal<number | null>(null);
  readonly tokenFormulario = signal('');

  readonly modoMultisectorial = computed(() => this.formularioMulti() !== null);

  readonly reportadoPor = signal('');
  readonly reportadoPorCargo = signal('');

  readonly enviando = signal(false);
  readonly validacion = signal('');
  readonly errorEnvio = signal('');
  readonly exito = signal<{ reportes: number } | null>(null);

  readonly estadosHito = computed<readonly EstadoHito[]>(() => {
    const lista = this.formulario()?.estadosHito;
    return lista && lista.length > 0 ? lista : ESTADOS_POR_DEFECTO;
  });

  ngOnInit(): void {
    this.ruta.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const token = params.get('token') ?? '';
      if (token === this.token) return;
      this.token = token;
      void this.cargar(token);
    });
  }

  recargar(): void {
    void this.cargar(this.token ?? '');
  }

  private async cargar(token: string): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set('');
    this.formulario.set(null);
    this.compromisos.set([]);
    this.formularioMulti.set(null);
    this.propuestasEnviadas.set(null);
    this.validacion.set('');
    this.errorEnvio.set('');
    this.exito.set(null);

    if (!token) {
      this.errorCarga.set('El enlace del formulario no es válido.');
      this.cargando.set(false);
      return;
    }
    this.tokenFormulario.set(token);

    try {
      const bruto = await firstValueFrom(
        this.http.get<unknown>(
          urlApi(`/v1/formularios/compromisos/${encodeURIComponent(token)}`),
        ),
      );
      if (this.esMultisectorial(bruto)) {
        const multi = aFormularioPublicoMultisectorial(bruto);
        this.formularioMulti.set(multi);
        this.areaSeleccionada.set(multi.formulario.area?.id ?? null);
        return;
      }
      const datos = bruto as FormularioPublico;
      this.formulario.set(datos);
      this.compromisos.set(
        datos.compromisos.map((compromiso) => ({
          compromiso,
          nuevaActualizacion: '',
          hitos: compromiso.hitos.map((hito) => ({
            hito,
            estado: hito.estadoReporte,
            comentario: '',
          })),
        })),
      );
    } catch (fallo) {
      const error = aErrorApi(fallo, 'No se pudo cargar el formulario.');
      this.errorCarga.set(error.message);
    } finally {
      this.cargando.set(false);
    }
  }

  private esMultisectorial(bruto: unknown): boolean {
    if (!bruto || typeof bruto !== 'object') return false;
    const registro = bruto as Record<string, unknown>;
    const formulario = registro['formulario'];
    if (!formulario || typeof formulario !== 'object') return false;
    const datos = formulario as Record<string, unknown>;
    const clase = String(datos['clase'] ?? '').toLowerCase();
    const tipo = String(datos['tipo'] ?? '').toLowerCase();
    return clase === 'multisectorial' || tipo === 'multisectorial';
  }

  cambiarReportadoPor(evento: Event): void {
    this.reportadoPor.set((evento.target as HTMLInputElement).value);
    this.marcarCambio();
  }

  cambiarReportadoPorMulti(evento: Event): void {
    this.reportadoPorMulti.set((evento.target as HTMLInputElement).value);
  }

  cambiarReportadoPorCargoMulti(evento: Event): void {
    this.reportadoPorCargoMulti.set((evento.target as HTMLInputElement).value);
  }

  alPropuestaEnviada(resultado: RespuestaPropuestaPublica): void {
    this.propuestasEnviadas.set(resultado);
  }

  etiquetaEstado = etiquetaEstadoSeguimiento;
  etiquetaClima = etiquetaClima;
  etiquetaMadurez = etiquetaMadurez;
  claseEstadoSeg = claseEstadoSeguimiento;
  claseClimaSeg = claseClima;

  cambiarReportadoPorCargo(evento: Event): void {
    this.reportadoPorCargo.set((evento.target as HTMLInputElement).value);
    this.marcarCambio();
  }

  cambiarEstado(compromisoIdx: number, hitoIdx: number, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    if (!this.estadosHito().includes(valor as EstadoHito)) return;
    const estado = valor as EstadoHito;

    this.marcarCambio();
    this.compromisos.update((lista) =>
      lista.map((compromiso, ci) =>
        ci !== compromisoIdx
          ? compromiso
          : {
              ...compromiso,
              hitos: compromiso.hitos.map((hito, hi) =>
                hi !== hitoIdx ? hito : { ...hito, estado },
              ),
            },
      ),
    );
  }

  cambiarComentario(compromisoIdx: number, hitoIdx: number, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;

    this.marcarCambio();
    this.compromisos.update((lista) =>
      lista.map((compromiso, ci) =>
        ci !== compromisoIdx
          ? compromiso
          : {
              ...compromiso,
              hitos: compromiso.hitos.map((hito, hi) =>
                hi !== hitoIdx ? hito : { ...hito, comentario: valor },
              ),
            },
      ),
    );
  }

  cambiarActualizacion(compromisoIdx: number, evento: Event): void {
    const valor = (evento.target as HTMLTextAreaElement).value;

    this.marcarCambio();
    this.compromisos.update((lista) =>
      lista.map((compromiso, ci) =>
        ci !== compromisoIdx ? compromiso : { ...compromiso, nuevaActualizacion: valor },
      ),
    );
  }

  async enviar(evento?: Event): Promise<void> {
    evento?.preventDefault();
    if (this.enviando() || this.exito()) return;

    this.validacion.set('');
    this.errorEnvio.set('');
    this.exito.set(null);

    const payloadCompromisos: CompromisoPayload[] = [];

    for (const item of this.compromisos()) {
      const nuevaActualizacion = item.nuevaActualizacion.trim();
      const hitos: HitoPayload[] = [];

      for (const hito of item.hitos) {
        const comentario = hito.comentario.trim();
        const cambioEstado = hito.estado !== hito.hito.estadoReporte;
        if (!cambioEstado && !comentario) continue;

        const hitoPayload: HitoPayload = {
          hitoId: hito.hito.id,
          estado: hito.estado,
        };
        if (comentario) hitoPayload.comentario = comentario;
        hitos.push(hitoPayload);
      }

      if (!nuevaActualizacion && hitos.length === 0) continue;

      const compromisoPayload: CompromisoPayload = {
        compromisoId: item.compromiso.id,
        hitos,
      };
      if (nuevaActualizacion) compromisoPayload.nuevaActualizacion = nuevaActualizacion;
      payloadCompromisos.push(compromisoPayload);
    }

    if (payloadCompromisos.length === 0) {
      this.validacion.set(
        'No hay cambios ni comentarios para enviar. Modifica el estado de un hito o escribe una actualización.',
      );
      return;
    }

    const token = this.token;
    if (!token) {
      this.errorEnvio.set('El enlace del formulario no es válido.');
      return;
    }

    this.enviando.set(true);
    try {
      const respuesta = await firstValueFrom(
        this.http.post<RespuestaEnvio>(
          urlApi(`/v1/formularios/compromisos/${encodeURIComponent(token)}`),
          {
            reportadoPor: this.reportadoPor().trim(),
            reportadoPorCargo: this.reportadoPorCargo().trim(),
            compromisos: payloadCompromisos,
          },
        ),
      );
      this.exito.set({ reportes: respuesta.reportes });
      this.aplicarEnvioRealizado();
    } catch (fallo) {
      const error = aErrorApi(fallo, 'No se pudo enviar el formulario.');
      this.errorEnvio.set(error.message);
    } finally {
      this.enviando.set(false);
    }
  }

  private aplicarEnvioRealizado(): void {
    this.compromisos.update((lista) =>
      lista.map((compromiso) => ({
        ...compromiso,
        nuevaActualizacion: '',
        hitos: compromiso.hitos.map((hito) => ({
          ...hito,
          hito: { ...hito.hito, estadoReporte: hito.estado },
          comentario: '',
        })),
      })),
    );
  }

  private marcarCambio(): void {
    if (this.exito()) this.exito.set(null);
    if (this.validacion()) this.validacion.set('');
    if (this.errorEnvio()) this.errorEnvio.set('');
  }

  esHitoModificado(hito: HitoEditable): boolean {
    return hito.estado !== hito.hito.estadoReporte || hito.comentario.trim().length > 0;
  }

  areaResponsable(compromiso: CompromisoPublico): string {
    const partes = [compromiso.unidad, compromiso.institucion].filter(
      (valor): valor is string => Boolean(valor),
    );
    return partes.length > 0 ? partes.join(' · ') : '—';
  }

  referenciaCaso(compromiso: CompromisoPublico): string {
    if (compromiso.casoCodigo || compromiso.casoTitulo) {
      return [compromiso.casoCodigo, compromiso.casoTitulo].filter(Boolean).join(' · ');
    }
    if (compromiso.mesaCodigo || compromiso.mesaTitulo) {
      return [compromiso.mesaCodigo, compromiso.mesaTitulo].filter(Boolean).join(' · ');
    }
    return '—';
  }

  claseEstado(estado: string | null): string {
    const normalizado = (estado ?? '').toLowerCase();
    if (normalizado.includes('cumplido')) return 'badge badge-cumplido';
    if (normalizado.includes('vencido')) return 'badge badge-vencido';
    if (normalizado.includes('desestimado')) return 'badge badge-desestimado';
    if (normalizado.includes('pendiente')) return 'badge badge-pendiente';
    return 'badge';
  }

  fecha(valor: string | null): string {
    return formatearFecha(valor);
  }

  fechaHora(valor: string | null): string {
    return formatearFechaHora(valor);
  }
}
