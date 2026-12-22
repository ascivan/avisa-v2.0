import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import type { DocumentoCaso } from '../../dominio/mapeo';
import { IconoComponent } from '../../shared/ui/icono.component';

export type TipoPropuesta = 'actores' | 'organizaciones' | 'compromisos' | 'hitos' | 'hechos';
export type ConfianzaPropuesta = 'alto' | 'medio' | 'bajo';

export type PropuestaExtraccion = {
  id: string;
  tipo: TipoPropuesta;
  titulo: string;
  confianza: ConfianzaPropuesta;
  fragmento: string;
  documentoId: string;
  documentoCodigo: string;
  documentoEnlace: string;
  estado: 'pendiente' | 'aceptado' | 'descartado';
};

const TIPOS: readonly { clave: TipoPropuesta; etiqueta: string }[] = [
  { clave: 'actores', etiqueta: 'Actores' },
  { clave: 'organizaciones', etiqueta: 'Organizaciones' },
  { clave: 'compromisos', etiqueta: 'Compromisos' },
  { clave: 'hitos', etiqueta: 'Hitos' },
  { clave: 'hechos', etiqueta: 'Hechos' },
];

const CONFIANZAS: readonly ConfianzaPropuesta[] = ['alto', 'medio', 'bajo'];

/**
 * Extracción asistida con IA (RF-03).
 *
 * En esta entrega es un modelo visual de referencia: reproduce el flujo de
 * selección y la bandeja de revisión, pero no hay motor de IA conectado ni se
 * crean registros. El aviso permanente lo declara en pantalla.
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
  readonly documentos = input.required<readonly DocumentoCaso[]>();
  readonly codigoCaso = input.required<string>();
  readonly cerrar = output<void>();

  readonly tipos = TIPOS;
  readonly paso = signal<1 | 2>(1);
  readonly seleccionados = signal<ReadonlySet<string>>(new Set());
  readonly tiposSeleccionados = signal<ReadonlySet<TipoPropuesta>>(new Set());
  readonly propuestas = signal<readonly PropuestaExtraccion[]>([]);
  readonly aviso = signal<string | null>(null);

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

  continuar(): void {
    if (!this.puedeContinuar()) return;
    const documentos = this.documentos().filter((doc) => this.seleccionados().has(doc.id));
    const tipos = [...this.tiposSeleccionados()];
    const propuestas: PropuestaExtraccion[] = [];
    let indice = 0;

    for (const documento of documentos) {
      for (const tipo of tipos) {
        const confianza = CONFIANZAS[indice % CONFIANZAS.length];
        propuestas.push({
          id: `${documento.id}-${tipo}`,
          tipo,
          titulo: `${this.etiquetaTipo(tipo)} propuesto desde «${documento.titulo}»`,
          confianza,
          fragmento: `Fragmento de «${documento.titulo}»: información candidata a ${this.etiquetaTipo(tipo).toLowerCase()}.`,
          documentoId: documento.id,
          documentoCodigo: documento.codigo ?? documento.titulo,
          documentoEnlace: `/documentos?q=${encodeURIComponent(documento.codigo ?? documento.titulo)}`,
          estado: 'pendiente',
        });
        indice += 1;
      }
    }

    this.propuestas.set(propuestas);
    this.aviso.set(null);
    this.paso.set(2);
  }

  volver(): void {
    this.paso.set(1);
    this.aviso.set(null);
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
      actual.map((propuesta) => (propuesta.id === id ? { ...propuesta, estado } : propuesta)),
    );
  }

  aceptarTodos(): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) => ({ ...propuesta, estado: 'aceptado' as const })),
    );
  }

  descartarTodos(): void {
    this.propuestas.update((actual) =>
      actual.map((propuesta) => ({ ...propuesta, estado: 'descartado' as const })),
    );
  }

  aplicar(): void {
    if (this.aceptadas() === 0) {
      this.aviso.set('Seleccione al menos una propuesta aceptada para aplicar.');
      return;
    }
    this.aviso.set(
      'Modelo visual de referencia: la extracción con IA no está conectada a un motor real; no se crean registros en esta entrega.',
    );
  }
}
