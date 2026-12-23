import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import {
  TAMANO_PAGINA,
  normalizarColeccion,
  paramsDePagina,
  urlConParametros,
  type Coleccion,
} from '../../core/http/coleccion';
import { consulta } from '../../core/http/consulta';
import { aErrorApi } from '../../core/http/errores';
import { IconoComponent } from '../../shared/ui/icono.component';
import { OrdenServidor, type DireccionOrden } from '../../shared/ui/orden-tabla';
import { PaginacionComponent } from '../../shared/ui/paginacion.component';
import { ThOrdenDirective } from '../../shared/ui/th-orden.directive';

type Institucion = {
  id: string;
  clave: string;
  entidadId: number | null;
  unidadOrganicaId: number | null;
  siglas: string;
  nombre: string;
  tipo: 'entidad' | 'unidad';
  padreId: string | null;
  estado: string | null;
  contactos: number;
};

type Contacto = {
  actorUid: string;
  nombre: string;
  cargo: string | null;
  email: string | null;
  telefono: string | null;
  activo: boolean;
};

type FiltrosInstituciones = {
  q: string;
  tipo: string;
  estado: string;
  sort: string;
  pagina: number;
  tamano: number;
};

const FILTROS_INICIALES: FiltrosInstituciones = {
  q: '',
  tipo: '',
  estado: '',
  sort: '',
  pagina: 1,
  tamano: TAMANO_PAGINA,
};

function aInstitucion(bruto: unknown): Institucion | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const r = bruto as Record<string, unknown>;
  const id = typeof r['id'] === 'string' ? r['id'] : '';
  const siglas = typeof r['siglas'] === 'string' ? r['siglas'] : '';
  const nombre = typeof r['nombre'] === 'string' ? r['nombre'] : '';
  if (!id || !siglas) return null;
  return {
    id,
    clave: typeof r['clave'] === 'string' ? r['clave'] : '',
    entidadId: typeof r['entidadId'] === 'number' ? r['entidadId'] : null,
    unidadOrganicaId:
      typeof r['unidadOrganicaId'] === 'number' ? r['unidadOrganicaId'] : null,
    siglas,
    nombre,
    tipo: r['tipo'] === 'unidad' ? 'unidad' : 'entidad',
    padreId: typeof r['padreId'] === 'string' ? r['padreId'] : null,
    estado: typeof r['estado'] === 'string' ? r['estado'] : null,
    contactos: typeof r['contactos'] === 'number' ? r['contactos'] : 0,
  };
}

function aContacto(bruto: unknown): Contacto | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const r = bruto as Record<string, unknown>;
  const actorUid = typeof r['actorUid'] === 'string' ? r['actorUid'] : '';
  const nombre = typeof r['nombre'] === 'string' ? r['nombre'] : '';
  if (!actorUid || !nombre) return null;
  return {
    actorUid,
    nombre,
    cargo: typeof r['cargo'] === 'string' ? r['cargo'] : null,
    email: typeof r['email'] === 'string' ? r['email'] : null,
    telefono: typeof r['telefono'] === 'string' ? r['telefono'] : null,
    activo: r['activo'] === true,
  };
}

/**
 * Directorio · Instituciones.
 *
 * Lista las entidades públicas y sus unidades orgánicas (oficinas,
 * direcciones). Al seleccionar una institución se muestran sus contactos
 * (actores públicos cuyo correo pertenece al dominio de la entidad).
 */
@Component({
  selector: 'app-instituciones-page',
  imports: [IconoComponent, PaginacionComponent, ThOrdenDirective],
  templateUrl: './instituciones.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .instituciones-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(280px, 360px);
      gap: 16px;
      align-items: start;
    }
    .instituciones-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    .instituciones-tabla th,
    .instituciones-tabla td {
      padding: 9px 10px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: middle;
    }
    .instituciones-tabla th {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .instituciones-tabla tbody tr {
      cursor: pointer;
    }
    .instituciones-tabla tbody tr:hover td {
      background: var(--blue-pale);
    }
    .instituciones-tabla tbody tr.seleccionada td {
      background: var(--blue-pale);
    }
    .institucion-siglas {
      font-weight: 700;
      color: var(--ink);
    }
    .institucion-nombre {
      color: var(--ink-2);
    }
    .institucion-tipo {
      color: var(--muted);
      font-size: 11.5px;
    }
    .panel-contactos {
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--paper);
      padding: 14px;
    }
    .panel-contactos h2 {
      margin: 0 0 4px;
      font-size: 14px;
    }
    .panel-contactos p {
      margin: 0 0 10px;
      color: var(--muted);
      font-size: 12px;
    }
    .contacto {
      padding: 9px 0;
      border-top: 1px solid var(--line);
    }
    .contacto strong {
      display: block;
      color: var(--ink);
      font-size: 12.5px;
    }
    .contacto span {
      display: block;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }
    @media (max-width: 900px) {
      .instituciones-layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class InstitucionesPage {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly parametros = toSignal(
    this.ruta.queryParamMap.pipe(
      map((params) => ({
        q: params.get('q') ?? '',
        tipo: params.get('tipo') ?? '',
        estado: params.get('estado') ?? '',
        sort: params.get('sort') ?? '',
        pagina: Math.max(1, Number(params.get('pagina') ?? '1') || 1),
        tamano: Math.max(
          1,
          Number(params.get('tamano') ?? String(TAMANO_PAGINA)) || TAMANO_PAGINA,
        ),
      })),
    ),
    { initialValue: FILTROS_INICIALES },
  );

  readonly filtros = computed(() => this.parametros());

  private readonly listado = consulta<Coleccion<Institucion>>({
    fuente: () => {
      const filtros = this.parametros();
      return urlConParametros(urlApi('/v1/instituciones'), {
        ...paramsDePagina({ pagina: filtros.pagina, tamano: filtros.tamano }),
        q: filtros.q,
        tipo: filtros.tipo,
        estado: filtros.estado,
        sort: filtros.sort,
      });
    },
    esquema: (bruto) => {
      const coleccion = normalizarColeccion<unknown>(bruto);
      return {
        ...coleccion,
        elementos: coleccion.elementos
          .map(aInstitucion)
          .filter((item): item is Institucion => item !== null),
      } satisfies Coleccion<Institucion>;
    },
  });

  readonly instituciones = computed(() => this.listado.valor()?.elementos ?? []);
  readonly total = computed(() => this.listado.valor()?.total ?? 0);
  readonly estadoListado = this.listado.estado;
  readonly errorListado = this.listado.error;

  readonly seleccionada = signal<Institucion | null>(null);
  readonly contactos = signal<readonly Contacto[]>([]);
  readonly cargandoContactos = signal(false);
  readonly errorContactos = signal<string | null>(null);

  private readonly ordenColumna = computed(() => {
    const [columna] = this.filtros().sort.split(':');
    return columna || null;
  });
  private readonly ordenDireccion = computed<DireccionOrden>(() => {
    const [, direccion] = this.filtros().sort.split(':');
    return direccion === 'desc' ? 'desc' : 'asc';
  });
  readonly orden = new OrdenServidor(
    () => ({ columna: this.ordenColumna(), direccion: this.ordenDireccion() }),
    (columna, direccion) => {
      void this.actualizar({ sort: `${columna}:${direccion}`, pagina: 1 });
    },
  );

  buscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    void this.actualizar({ q: valor, pagina: 1 });
  }

  cambiarTipo(evento: Event): void {
    void this.actualizar({ tipo: (evento.target as HTMLSelectElement).value, pagina: 1 });
  }

  cambiarEstado(evento: Event): void {
    void this.actualizar({ estado: (evento.target as HTMLSelectElement).value, pagina: 1 });
  }

  cambiarPagina(pagina: number): void {
    void this.actualizar({ pagina });
  }

  cambiarTamano(tamano: number): void {
    void this.actualizar({ tamano, pagina: 1 });
  }

  limpiar(): void {
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {},
      replaceUrl: true,
    });
  }

  async seleccionar(institucion: Institucion): Promise<void> {
    this.seleccionada.set(institucion);
    this.contactos.set([]);
    this.errorContactos.set(null);
    this.cargandoContactos.set(true);
    try {
      const respuesta = await fetch(
        urlApi(`/v1/instituciones/${encodeURIComponent(institucion.id)}/contactos`),
        { credentials: 'include' },
      );
      if (!respuesta.ok) {
        throw new Error('No se pudieron cargar los contactos.');
      }
      const cuerpo = (await respuesta.json()) as { contactos?: unknown[] };
      const lista = Array.isArray(cuerpo.contactos) ? cuerpo.contactos : [];
      this.contactos.set(
        lista.map(aContacto).filter((item): item is Contacto => item !== null),
      );
    } catch (fallo) {
      this.errorContactos.set(
        aErrorApi(fallo, 'No se pudieron cargar los contactos.').message,
      );
    } finally {
      this.cargandoContactos.set(false);
    }
  }

  private actualizar(cambios: Partial<FiltrosInstituciones>): void {
    const siguiente = { ...this.parametros(), ...cambios };
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: {
        q: siguiente.q || null,
        tipo: siguiente.tipo || null,
        estado: siguiente.estado || null,
        sort: siguiente.sort || null,
        pagina: siguiente.pagina > 1 ? siguiente.pagina : null,
        tamano: siguiente.tamano !== TAMANO_PAGINA ? siguiente.tamano : null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
