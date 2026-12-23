import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
} from '@angular/core';

import { IconoComponent } from '../../shared/ui/icono.component';
import {
  campoMarcado,
  mensajeErrorAdmin,
  type RegionAdmin,
  type SectoristaAdmin,
} from './administracion.modelos';
import { AdministracionService } from './administracion.service';

/**
 * Sectores y regiones.
 *
 * Gestiona las regiones asignadas a cada sectorista. Regla de negocio: una
 * región no puede estar asignada a más de un sectorista; el backend responde
 * 409 si se intenta y el índice único de `core.usuario_territorio` la respalda.
 */
@Component({
  selector: 'app-admin-sectores-panel',
  imports: [IconoComponent],
  templateUrl: './sectores-panel.component.html',
  styleUrl: './administracion.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectoresPanelComponent {
  private readonly servicio = inject(AdministracionService);

  readonly cambio = output<void>();

  readonly regiones = signal<RegionAdmin[]>([]);
  readonly sectoristas = signal<SectoristaAdmin[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly guardando = signal<string | null>(null);

  readonly aMarcado = campoMarcado;

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [regiones, pagina] = await Promise.all([
        this.servicio.regiones(),
        this.servicio.usuarios('', 1, 100),
      ]);
      this.regiones.set(regiones);
      const sectoristas = pagina.usuarios.elementos.filter((usuario) =>
        usuario.roles.includes('sectorista'),
      );
      const conRegiones = await Promise.all(
        sectoristas.map(async (usuario) => ({
          id: usuario.id,
          nombre: usuario.nombre,
          regiones: await this.servicio.regionesDeUsuario(usuario.id),
        })),
      );
      this.sectoristas.set(conRegiones);
    } catch (fallo) {
      this.error.set(
        mensajeErrorAdmin(fallo, 'No se pudieron cargar las regiones por sectorista.'),
      );
    } finally {
      this.cargando.set(false);
    }
  }

  tieneRegion(sectorista: SectoristaAdmin, regionId: number): boolean {
    return sectorista.regiones.includes(regionId);
  }

  async alternarRegion(
    sectorista: SectoristaAdmin,
    regionId: number,
    evento: Event,
  ): Promise<void> {
    if (this.guardando()) return;
    const marcado = campoMarcado(evento);
    const actuales = new Set(sectorista.regiones);
    if (marcado) actuales.add(regionId);
    else actuales.delete(regionId);
    const regiones = [...actuales].sort((a, b) => a - b);

    this.guardando.set(sectorista.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const guardadas = await this.servicio.asignarRegiones(sectorista.id, regiones);
      this.sectoristas.update((lista) =>
        lista.map((item) =>
          item.id === sectorista.id ? { ...item, regiones: guardadas } : item,
        ),
      );
      this.aviso.set(`Regiones actualizadas para ${sectorista.nombre}.`);
      this.cambio.emit();
    } catch (fallo) {
      this.error.set(
        mensajeErrorAdmin(fallo, 'No se pudieron guardar las regiones.'),
      );
      await this.cargar();
    } finally {
      this.guardando.set(null);
    }
  }
}
