import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { urlApi } from '../../core/config/entorno';
import { aErrorApi } from '../../core/http/errores';
import { esRegistro, leer, lista, texto, type DocumentoCaso } from '../../dominio/mapeo';
import { IconoComponent } from '../../shared/ui/icono.component';

export type TipoPropuesta = 'actores' | 'organizaciones' | 'compromisos' | 'hitos' | 'hechos';
export type ConfianzaPropuesta = 'alto' | 'medio' | 'bajo';
export type EstadoPropuesta = 'pendiente' | 'aceptado' | 'descartado' | 'aplicado' | 'error';

export type PropuestaExtraccion = {
  id: string;
  tipo: TipoPropuesta;
  titulo: string;
  confianza: ConfianzaPropuesta;
  fragmento: string;
  documentoId: string;
  documentoCodigo: string;
  documentoEnlace: string;
  fuente: string | null;
  datos: Record<string, unknown>;
  estado: EstadoPropuesta;
  resultado: string | null;
};

const TIPOS: readonly { clave: TipoPropuesta; etiqueta: string }[] = [
  { clave: 'actores', etiqueta: 'Actores' },
  { clave: 'organizaciones', etiqueta: 'Organizaciones' },
  { clave: 'compromisos', etiqueta: 'Compromisos' },
  { clave: 'hitos', etiqueta: 'Hitos' },
  { clave: 'hechos', etiqueta: 'Hechos' },
];

const CONFIANZAS: readonly ConfianzaPropuesta[] = ['alto', 'medio', 'bajo'];

function aTipoPropuesta(valor: unknown): TipoPropuesta | null {
  return typeof valor === 'string' && TIPOS.some((item) => item.clave === valor)
    ? (valor as TipoPropuesta)
    : null;
}

function aConfianza(valor: unknown): ConfianzaPropuesta {
  return typeof valor === 'string' && (CONFIANZAS as readonly string[]).includes(valor)
    ? (valor as ConfianzaPropuesta)
    : 'bajo';
}

function aPropuesta(
  bruto: unknown,
  documento: DocumentoCaso,
  indice: number,
): PropuestaExtraccion | null {
  if (!esRegistro(bruto)) return null;
  const tipo = aTipoPropuesta(leer(bruto, ['tipo']));
  if (!tipo) return null;
  const titulo = texto(bruto, ['titulo']) ?? '';
  if (!titulo) return null;

  const documentoId = texto(bruto, ['documentoId', 'documento_id']) ?? documento.id;
  const documentoCodigo =
    texto(bruto, ['documentoCodigo', 'documento_codigo']) ??
    documento.codigo ??
    documento.titulo;
  const documentoEnlace =
    texto(bruto, ['documentoEnlace', 'documento_enlace']) ??
    `/documentos?q=${encodeURIComponent(documento.codigo ?? documento.titulo)}`;
  const datosCrudos = leer(bruto, ['datos']);

  return {
    id: texto(bruto, ['id']) ?? `${documentoId}-${tipo}-${indice}`,
    tipo,
    titulo,
    confianza: aConfianza(leer(bruto, ['confianza'])),
    fragmento: texto(bruto, ['fragmento']) ?? '',
    documentoId,
    documentoCodigo,
    documentoEnlace,
    fuente: texto(bruto, ['fuente']),
    datos: esRegistro(datosCrudos) ? datosCrudos : {},
    estado: 'pendiente',
    resultado: null,
  };
}

/**
 * Extracción asistida (RF-03).
 *
 * Llama al motor determinista del backend
 * (`POST /api/v1/documents/:id/extraccion-propuestas`) y muestra las
 * propuestas reales para revisión. Al aplicar, crea los registros con los
 * endpoints existentes de actores, compromisos, hitos y cronología.
 */
@Component({
  selector: 'app-extraccion-ia',
  imports: [IconoComponent],
  templateUrl: './extraccion-ia.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'cerrarPanel()',
  },
  styles: `
    :host {
      display: contents;
    }

    .extraccion-aviso {
      margin: 0 0 12px;
      padding: 9px 11px;
      border: 1px dashed #d9a441;
      border-radius: 8px;
      background: #fff8e8;
      color: #7a5410;
      font-size: 12.5px;
      line-height: 1.5;
    }

    .extraccion-bloque {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 16px;
    }

    .extraccion-bloque h3 {
      margin: 0;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }

    .extraccion-lista {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .extraccion-opcion {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      font-size: 13px;
      cursor: pointer;
    }

    .extraccion-opcion small {
      display: block;
      color: var(--muted);
      font-size: 12px;
    }

    .extraccion-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }

    .extraccion-grupo {
      margin-bottom: 16px;
    }

    .extraccion-grupo h3 {
      margin: 0 0 6px;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
    }

    .extraccion-tabla {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }

    .extraccion-tabla th,
    .extraccion-tabla td {
      padding: 7px 6px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: top;
    }

    .extraccion-tabla input {
      width: 100%;
      min-width: 140px;
      padding: 5px 7px;
      border: 1px solid var(--line);
      border-radius: 6px;
      font: inherit;
    }

    .extraccion-confianza {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .extraccion-confianza.alto {
      background: #e6f4ea;
      color: #1e6b3a;
    }

    .extraccion-confianza.medio {
      background: #fff4d6;
      color: #7a5410;
    }

    .extraccion-confianza.bajo {
      background: #fde8e8;
      color: #8a1f1f;
    }

    .extraccion-fila-acciones {
      display: flex;
      gap: 4px;
    }

    .extraccion-fila-acciones button {
      padding: 4px 7px;
      font-size: 11.5px;
    }

    .extraccion-vacio {
      color: var(--muted);
      font-size: 12.5px;
    }
  `,
})
export class ExtraccionIaComponent {
  private readonly http = inject(HttpClient);

  readonly documentos = input.required<readonly DocumentoCaso[]>();
  readonly codigoCaso = input.required<string>();
  readonly cerrar = output<void>();

  readonly tipos = TIPOS;
  readonly paso = signal<1 | 2>(1);
  readonly seleccionados = signal<ReadonlySet<string>>(new Set());
  readonly tiposSeleccionados = signal<ReadonlySet<TipoPropuesta>>(new Set());
  readonly propuestas = signal<readonly PropuestaExtraccion[]>([]);
  readonly aviso = signal<string | null>(null);
  readonly cargando = signal(false);
  readonly aplicando = signal(false);
  readonly notaExtraccion = signal<string | null>(null);

  readonly puedeContinuar = computed(
    () => this.seleccionados().size > 0 && this.tiposSeleccionados().size > 0,
  );

  readonly propuestasAgrupadas = computed(() => {
    const grupos = new Map<TipoPropuesta, PropuestaExtraccion[]>();
    for (const propuesta of this.propuestas()) {
      const lista = grupos.get(propuesta.tipo) ?? [];
      lista.push(propuesta);
      grupos.set(propuesta.tipo, lista);
    }
    return [...grupos.entries()].map(([tipo, items]) => ({
      tipo,
      etiqueta: this.etiquetaTipo(tipo),
      items,
    }));
  });

  readonly aceptadas = computed(
    () => this.propuestas().filter((propuesta) => propuesta.estado === 'aceptado').length,
  );

  cerrarPanel(): void {
    this.cerrar.emit();
  }

  etiquetaTipo(tipo: TipoPropuesta): string {
    return TIPOS.find((item) => item.clave === tipo)?.etiqueta ?? tipo;
  }

  confianzaTexto(confianza: ConfianzaPropuesta): string {
    return confianza === 'alto' ? 'Alta' : confianza === 'medio' ? 'Media' : 'Baja';
  }

  estaSeleccionado(id: string): boolean {
    return this.seleccionados().has(id);
  }

  alternarDocumento(id: string): void {
    this.seleccionados.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  estaTipoSeleccionado(tipo: TipoPropuesta): boolean {
    return this.tiposSeleccionados().has(tipo);
  }

  alternarTipo(tipo: TipoPropuesta): void {
    this.tiposSeleccionados.update((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(tipo)) siguiente.delete(tipo);
      else siguiente.add(tipo);
      return siguiente;
    });
  }

  async continuar(): Promise<void> {
    if (!this.puedeContinuar() || this.cargando()) return;

    const documentos = this.documentos().filter((doc) => this.seleccionados().has(doc.id));
    const tipos = [...this.tiposSeleccionados()];

    this.cargando.set(true);
    this.aviso.set(null);
    this.notaExtraccion.set(null);

    try {
      const respuestas = await Promise.all(
        documentos.map(async (documento) => {
          const url = urlApi(
            `/v1/documents/${encodeURIComponent(documento.id)}/extraccion-propuestas`,
          );
          const bruto = await firstValueFrom(this.http.post<unknown>(url, { tipos }));
          return { documento, bruto };
        }),
      );

      const propuestas: PropuestaExtraccion[] = [];
      const notas: string[] = [];
      let indice = 0;

      for (const { documento, bruto } of respuestas) {
        const registro = esRegistro(bruto) ? bruto : {};
        for (const item of lista(registro, ['items'])) {
          const propuesta = aPropuesta(item, documento, indice);
          indice += 1;
          if (propuesta) propuestas.push(propuesta);
        }
        const nota = texto(registro, ['nota']);
        if (nota) notas.push(`${documento.titulo}: ${nota}`);
      }

      this.propuestas.set(propuestas);
      this.notaExtraccion.set(notas.length > 0 ? notas.join(' ') : null);
      this.paso.set(2);
    } catch (fallo) {
      this.aviso.set(aErrorApi(fallo, 'No se pudo ejecutar la extracción.').message);
    } finally {
      this.cargando.set(false);
    }
  }

  volver(): void {
    this.paso.set(1);
    this.aviso.set(null);
    this.notaExtraccion.set(null);
  }

  editarTitulo(id: string, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.id === id ? { ...propuesta, titulo: valor } : propuesta,
      ),
    );
  }

  cambiarEstado(id: string, estado: 'aceptado' | 'descartado'): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.id === id && propuesta.estado !== 'aplicado'
          ? { ...propuesta, estado, resultado: null }
          : propuesta,
      ),
    );
  }

  aceptarTodos(): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.estado === 'aplicado'
          ? propuesta
          : { ...propuesta, estado: 'aceptado' as const, resultado: null },
      ),
    );
  }

  descartarTodos(): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.estado === 'aplicado'
          ? propuesta
          : { ...propuesta, estado: 'descartado' as const, resultado: null },
      ),
    );
  }

  async aplicar(): Promise<void> {
    const aceptadas = this.propuestas().filter((propuesta) => propuesta.estado === 'aceptado');
    if (aceptadas.length === 0) {
      this.aviso.set('Seleccione al menos una propuesta aceptada para aplicar.');
      return;
    }
    if (this.aplicando()) return;

    this.aplicando.set(true);
    this.aviso.set(null);

    let creadas = 0;
    let fallidas = 0;
    let limitacion: string | null = null;
    const compromisosCreados: string[] = [];

    for (const propuesta of aceptadas) {
      try {
        const resultado = await this.aplicarPropuesta(propuesta, compromisosCreados);
        if (resultado.ok) {
          creadas += 1;
          this.marcarEstado(propuesta.id, 'aplicado', resultado.mensaje ?? 'Aplicada');
        } else {
          fallidas += 1;
          this.marcarEstado(propuesta.id, 'error', resultado.mensaje ?? 'No aplicable');
          if (resultado.limitacion && !limitacion) {
            limitacion = resultado.mensaje ?? null;
          }
        }
      } catch (fallo) {
        fallidas += 1;
        const mensaje = aErrorApi(fallo, 'No se pudo aplicar la propuesta.').message;
        this.marcarEstado(propuesta.id, 'error', mensaje);
      }
    }

    this.aplicando.set(false);
    const partes: string[] = [`${creadas} propuesta(s) aplicada(s).`];
    if (fallidas > 0) partes.push(`${fallidas} no se pudieron aplicar.`);
    if (limitacion) partes.push(limitacion);
    this.aviso.set(partes.join(' '));
  }

  private marcarEstado(id: string, estado: EstadoPropuesta, resultado: string | null): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) =>
        propuesta.id === id ? { ...propuesta, estado, resultado } : propuesta,
      ),
    );
  }

  private async aplicarPropuesta(
    propuesta: PropuestaExtraccion,
    compromisosCreados: string[],
  ): Promise<{ ok: boolean; mensaje?: string; limitacion?: boolean }> {
    const datos = propuesta.datos;

    switch (propuesta.tipo) {
      case 'actores': {
        const nombre = texto(datos, ['nombre']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = { naturaleza: 'persona', nombre };
        const cargo = texto(datos, ['cargo']);
        if (cargo) cuerpo['cargo'] = cargo;
        await firstValueFrom(this.http.post<unknown>(urlApi('/v1/actors'), cuerpo));
        return { ok: true, mensaje: 'Actor creado.' };
      }

      case 'organizaciones': {
        const nombre = texto(datos, ['nombre']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = { naturaleza: 'organizacion', nombre };
        const tipo = texto(datos, ['tipo']);
        if (tipo && ['Actor público', 'Actor social', 'Actor privado'].includes(tipo)) {
          cuerpo['tipo'] = tipo;
        }
        await firstValueFrom(this.http.post<unknown>(urlApi('/v1/actors'), cuerpo));
        return { ok: true, mensaje: 'Organización creada.' };
      }

      case 'compromisos': {
        const accion = texto(datos, ['accion']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = {
          casoCode: this.codigoCaso(),
          accion,
          tipo: texto(datos, ['tipo']) ?? 'Actividad',
        };
        const fecha = texto(datos, ['fechaVencimiento']);
        if (fecha) cuerpo['fechaVencimiento'] = fecha;
        const documentoOrigenId = texto(datos, ['documentoOrigenId']);
        if (documentoOrigenId) cuerpo['documentoOrigenId'] = documentoOrigenId;

        const respuesta = await firstValueFrom(
          this.http.post<unknown>(urlApi('/v1/commitments'), cuerpo),
        );
        const registro = esRegistro(respuesta) ? respuesta : {};
        const crudo = leer(registro, ['commitment', 'compromiso']);
        const compromiso = esRegistro(crudo) ? crudo : {};
        const codigo = texto(compromiso, ['codigo', 'codigoCompromiso', 'codigo_compromiso']);
        if (codigo) compromisosCreados.push(codigo);
        return {
          ok: true,
          mensaje: codigo ? `Compromiso ${codigo} creado.` : 'Compromiso creado.',
        };
      }

      case 'hitos': {
        const descripcion = texto(datos, ['descripcion']) ?? propuesta.titulo;
        const codigo =
          texto(datos, ['compromisoCodigo', 'compromiso_codigo']) ??
          (compromisosCreados.length === 1 ? compromisosCreados[0] : null);
        if (!codigo) {
          return {
            ok: false,
            limitacion: true,
            mensaje:
              'Los hitos requieren un compromiso. El documento no identifica uno; aplíquelo desde la ficha del compromiso.',
          };
        }
        const cuerpo: Record<string, unknown> = { descripcion };
        const responsable = texto(datos, ['responsable']);
        if (responsable) cuerpo['responsableTexto'] = responsable;
        await firstValueFrom(
          this.http.post<unknown>(
            urlApi(`/v1/commitments/${encodeURIComponent(codigo)}/hitos`),
            cuerpo,
          ),
        );
        return { ok: true, mensaje: `Hito creado en ${codigo}.` };
      }

      case 'hechos': {
        const descripcion = texto(datos, ['descripcion']) ?? propuesta.titulo;
        const cuerpo: Record<string, unknown> = { descripcion };
        const fecha = texto(datos, ['fecha']);
        if (fecha) cuerpo['fecha'] = fecha;
        const tipoHecho = texto(datos, ['tipoHecho']);
        if (tipoHecho) cuerpo['tipoHecho'] = tipoHecho;
        const evidencia = texto(datos, ['evidencia']);
        if (evidencia) cuerpo['evidencia'] = evidencia;

        const url = urlApi(`/v1/cases/${encodeURIComponent(this.codigoCaso())}/events`);
        try {
          await firstValueFrom(this.http.post<unknown>(url, cuerpo));
        } catch (fallo) {
          const error = aErrorApi(fallo);
          if (tipoHecho && error.estado === 422) {
            const sinTipo = { ...cuerpo };
            delete sinTipo['tipoHecho'];
            await firstValueFrom(this.http.post<unknown>(url, sinTipo));
          } else {
            throw fallo;
          }
        }
        return { ok: true, mensaje: 'Hecho registrado en la cronología.' };
      }
    }
  }
}
