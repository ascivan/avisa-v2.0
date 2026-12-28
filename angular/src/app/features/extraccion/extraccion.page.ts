import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';

import { aErrorApi } from '../../core/http/errores';
import { CapacidadesService } from '../../core/permisos/capacidades.service';
import { AvisosService } from '../../shared/ui/avisos.service';
import { IconoComponent } from '../../shared/ui/icono.component';
import { ExtraccionConfigModalComponent } from './extraccion-config-modal.component';
import { ExtraccionImportarModalComponent } from './extraccion-importar-modal.component';
import { normalizarTermino } from './extraccion.palabras';
import { ExtraccionService } from './extraccion.service';
import type {
  AmbitoExtraccion,
  Keyword,
  OrigenConfig,
  RespuestaConfig,
} from './extraccion.tipos';

type ModalAbierto = 'whatsapp' | 'correo' | 'config' | null;

function etiquetaOrigen(origen: OrigenConfig | undefined): string {
  switch (origen) {
    case 'bd':
      return 'BD';
    case 'entorno':
      return 'Entorno';
    case 'mixto':
      return 'Mixto';
    case 'ninguno':
      return 'Ninguno';
    default:
      return 'Sin dato';
  }
}

/**
 * Vista de extracción e importación de mensajes de WhatsApp y correos.
 *
 * Muestra el estado de los accesos (sólo lectura salvo para administrador),
 * los botones de importación y las keywords guardadas por ámbito. Los modales
 * de importación y configuración se montan con `@if` y se comunican por
 * `output`; al cerrar un modal de importación se recargan las keywords porque
 * el modal también permite guardar sugerencias.
 */
@Component({
  selector: 'app-extraccion',
  imports: [IconoComponent, ExtraccionImportarModalComponent, ExtraccionConfigModalComponent],
  templateUrl: './extraccion.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .extraccion-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .extraccion-estado-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .extraccion-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 12px;
      background: var(--paper, #fff);
    }

    .extraccion-card-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 12px;
    }

    .extraccion-card-titulo {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 14px;
      font-weight: 700;
    }

    .extraccion-card-titulo app-icono {
      color: var(--blue, #1f5597);
    }

    .extraccion-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    .extraccion-badge-ok {
      background: #e7f4ec;
      color: #1f6b3a;
    }

    .extraccion-badge-pendiente {
      background: #fdeceb;
      color: #a3402f;
    }

    .extraccion-datos {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 10px;
      margin: 0;
      font-size: 12.5px;
    }

    .extraccion-datos dt {
      color: var(--muted, #5d6d7c);
      font-weight: 600;
    }

    .extraccion-datos dd {
      margin: 0;
      color: var(--ink-2, #33475b);
      overflow-wrap: anywhere;
    }

    .extraccion-card-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: auto;
    }

    .extraccion-keywords-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .extraccion-keywords-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 12px;
      background: var(--paper, #fff);
    }

    .extraccion-keywords-card h3 {
      margin: 0;
      color: var(--ink, #17283a);
      font-size: 14px;
      font-weight: 700;
    }

    .extraccion-keyword-form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
    }

    .extraccion-keyword-form .form-field {
      flex: 1 1 180px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .extraccion-keyword-form .form-label {
      font-size: 11px;
    }

    .extraccion-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .extraccion-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 9px;
      border: 1px solid var(--line, #dce4ea);
      border-radius: 999px;
      background: var(--canvas, #f7f9fb);
      color: var(--ink-2, #33475b);
      font-size: 12px;
    }

    .extraccion-chip-quitar {
      padding: 0 2px;
      border: 0;
      background: none;
      color: inherit;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
    }

    .extraccion-chip-quitar:disabled {
      opacity: 0.5;
      cursor: default;
    }

    .extraccion-vacio {
      margin: 0;
      color: var(--muted, #5d6d7c);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .extraccion-error-acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    @media (max-width: 860px) {
      .extraccion-estado-grid,
      .extraccion-keywords-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ExtraccionPage implements OnInit {
  private readonly servicio = inject(ExtraccionService);
  private readonly avisos = inject(AvisosService);
  readonly capacidades = inject(CapacidadesService);
  readonly puedeExtraer = this.capacidades.puedeExtraer;

  readonly config = signal<RespuestaConfig | null>(null);
  readonly cargandoConfig = signal(true);
  readonly errorConfig = signal<string | null>(null);

  readonly keywordsWhatsapp = signal<readonly Keyword[]>([]);
  readonly keywordsCorreo = signal<readonly Keyword[]>([]);
  readonly cargandoKeywords = signal(true);
  readonly errorKeywords = signal<string | null>(null);

  readonly nuevoTerminoWhatsapp = signal('');
  readonly nuevoTerminoCorreo = signal('');
  readonly agregandoWhatsapp = signal(false);
  readonly agregandoCorreo = signal(false);
  readonly eliminandoId = signal<string | null>(null);

  readonly modal = signal<ModalAbierto>(null);

  readonly ambitoModal = computed<'whatsapp' | 'correo' | null>(() => {
    const actual = this.modal();
    return actual === 'whatsapp' || actual === 'correo' ? actual : null;
  });

  readonly whatsappConfigurado = computed(() => this.config()?.whatsapp.configurado ?? false);
  readonly correoConfigurado = computed(() => this.config()?.correo.configurado ?? false);

  readonly origenWhatsapp = computed(() => etiquetaOrigen(this.config()?.whatsapp.origen));
  readonly origenCorreo = computed(() => etiquetaOrigen(this.config()?.correo.origen));

  readonly faltantesWhatsapp = computed(() => {
    const faltantes = this.config()?.whatsapp.faltantes;
    if (!faltantes) return '—';
    return faltantes.length ? faltantes.join(', ') : 'Ninguno';
  });
  readonly faltantesCorreo = computed(() => {
    const faltantes = this.config()?.correo.faltantes;
    if (!faltantes) return '—';
    return faltantes.length ? faltantes.join(', ') : 'Ninguno';
  });

  private terminoValido(valor: string): boolean {
    const termino = valor.trim();
    return (
      termino.length > 0 &&
      termino.length <= 80 &&
      normalizarTermino(termino).length > 0
    );
  }

  readonly puedeAgregarWhatsapp = computed(
    () => this.terminoValido(this.nuevoTerminoWhatsapp()) && !this.agregandoWhatsapp(),
  );
  readonly puedeAgregarCorreo = computed(
    () => this.terminoValido(this.nuevoTerminoCorreo()) && !this.agregandoCorreo(),
  );

  ngOnInit(): void {
    if (!this.puedeExtraer()) {
      this.cargandoConfig.set(false);
      this.cargandoKeywords.set(false);
      return;
    }
    void this.cargarTodo();
  }

  async cargarTodo(): Promise<void> {
    await Promise.all([this.cargarConfig(), this.cargarKeywords()]);
  }

  async cargarConfig(): Promise<void> {
    this.cargandoConfig.set(true);
    this.errorConfig.set(null);
    try {
      this.config.set(await this.servicio.obtenerConfig());
    } catch (error) {
      const api = aErrorApi(error);
      this.errorConfig.set(api.message);
      this.avisos.error('No se pudo cargar la configuración', api.message, api.codigo);
    } finally {
      this.cargandoConfig.set(false);
    }
  }

  async cargarKeywords(): Promise<void> {
    this.cargandoKeywords.set(true);
    this.errorKeywords.set(null);
    try {
      const respuesta = await this.servicio.listarKeywords();
      this.keywordsWhatsapp.set(
        respuesta.keywords.filter((keyword) => keyword.ambito === 'whatsapp'),
      );
      this.keywordsCorreo.set(
        respuesta.keywords.filter((keyword) => keyword.ambito === 'correo'),
      );
    } catch (error) {
      const api = aErrorApi(error);
      this.errorKeywords.set(api.message);
      this.avisos.error('No se pudieron cargar las keywords', api.message, api.codigo);
    } finally {
      this.cargandoKeywords.set(false);
    }
  }

  alEscribirTermino(ambito: AmbitoExtraccion, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (ambito === 'whatsapp') this.nuevoTerminoWhatsapp.set(valor);
    else this.nuevoTerminoCorreo.set(valor);
  }

  alEnviarKeyword(ambito: AmbitoExtraccion, evento: Event): void {
    evento.preventDefault();
    void this.agregarKeyword(ambito);
  }

  async agregarKeyword(ambito: AmbitoExtraccion): Promise<void> {
    const termino = (
      ambito === 'whatsapp' ? this.nuevoTerminoWhatsapp() : this.nuevoTerminoCorreo()
    ).trim();
    if (!termino) return;
    if (termino.length > 80) {
      this.avisos.error(
        'Término demasiado largo',
        'El término debe tener entre 1 y 80 caracteres.',
      );
      return;
    }
    if (!normalizarTermino(termino)) {
      this.avisos.error(
        'Término inválido',
        'El término debe contener al menos una letra o número.',
      );
      return;
    }

    if (ambito === 'whatsapp') this.agregandoWhatsapp.set(true);
    else this.agregandoCorreo.set(true);

    try {
      const { keyword } = await this.servicio.agregarKeyword(ambito, termino);
      if (ambito === 'whatsapp') {
        this.keywordsWhatsapp.update((lista) => [...lista, keyword]);
        this.nuevoTerminoWhatsapp.set('');
      } else {
        this.keywordsCorreo.update((lista) => [...lista, keyword]);
        this.nuevoTerminoCorreo.set('');
      }
    } catch (error) {
      const api = aErrorApi(error);
      this.avisos.error('No se pudo agregar la keyword', api.message, api.codigo);
    } finally {
      if (ambito === 'whatsapp') this.agregandoWhatsapp.set(false);
      else this.agregandoCorreo.set(false);
    }
  }

  async eliminarKeyword(ambito: AmbitoExtraccion, keyword: Keyword): Promise<void> {
    if (this.eliminandoId()) return;
    this.eliminandoId.set(keyword.id);
    try {
      await this.servicio.eliminarKeyword(keyword.id);
      if (ambito === 'whatsapp') {
        this.keywordsWhatsapp.update((lista) => lista.filter((item) => item.id !== keyword.id));
      } else {
        this.keywordsCorreo.update((lista) => lista.filter((item) => item.id !== keyword.id));
      }
    } catch (error) {
      const api = aErrorApi(error);
      this.avisos.error('No se pudo eliminar la keyword', api.message, api.codigo);
    } finally {
      this.eliminandoId.set(null);
    }
  }

  abrirImportar(ambito: AmbitoExtraccion): void {
    this.modal.set(ambito);
  }

  abrirConfig(): void {
    this.modal.set('config');
  }

  cerrarModal(): void {
    const actual = this.modal();
    this.modal.set(null);
    if (actual === 'whatsapp' || actual === 'correo') void this.cargarKeywords();
  }

  alGuardarConfig(config: RespuestaConfig): void {
    this.config.set(config);
  }

  alPedirConfigDesdeImportar(): void {
    this.modal.set('config');
  }
}
