import type { PoolClient } from "pg";

import { ApiError } from "../errors";

/**
 * Indicadores de compromisos con ventana temporal y jerarquía por área.
 *
 * Es un repo propio para no tocar `lib/db/repos/commitments.ts` (lo comparte
 * otro frente). Reutiliza las mismas reglas de negocio que
 * `getCommitmentsEstadisticas`:
 *
 *   · `vigentes`    = estados no terminales.
 *   · `cumplidos`   = estado `Cumplido`.
 *   · `noCumplidos` = terminales distintos de `Cumplido`.
 *   · `enProceso`   = estado `Vigente_Vencido`.
 *   · `pendientes`  = estado `Vigente_Pendiente`.
 *
 * La ventana temporal filtra por `core.compromisos.fecha_inicio` (la fecha del
 * compromiso, no la de creación): `desde` y `hasta` son días ISO inclusivos.
 *
 * La jerarquía se arma en JS con `core.cat_unidades_organicas.padre_id`:
 *   · La raíz de cada grupo es el ancestro más alto cuyo padre es el Despacho
 *     Ministerial (`DM`) o que no tiene padre. Así un viceministerio es un
 *     grupo con subtotal y sus direcciones/organismos adscritos cuelgan debajo.
 *   · Cada nodo acumula su propio conteo y el de sus descendientes (subtotal).
 *   · Grupos e hijos se ordenan de mayor a menor % de cumplimiento.
 */

export type IndicadorVentana = {
  desde: string | null;
  hasta: string | null;
};

export type IndicadorNodo = {
  id: number;
  siglas: string;
  nombre: string;
  /** 0 para el grupo (viceministerio/organismo raíz), 1+ para descendientes. */
  nivel: number;
  esGrupo: boolean;
  total: number;
  pendientes: number;
  vencidos: number;
  cumplidos: number;
  porcentajeCumplimiento: number;
};

export type IndicadorGrupo = IndicadorNodo & {
  hijos: IndicadorNodo[];
};

export type CommitmentsIndicadores = {
  total: number;
  establecidos: number;
  vigentes: number;
  vigentesPendientes: number;
  vigentesVencidos: number;
  cumplidos: number;
  desestimados: number;
  noCumplidos: number;
  enProceso: number;
  pendientes: number;
  porEstado: { estado: string; categoria: string; total: number }[];
  porArea: {
    area: string;
    nombre: string;
    total: number;
    cumplidos: number;
    noCumplidos: number;
    porcentajeCumplimiento: number;
  }[];
  porTipo: { tipo: string; total: number }[];
  porTematica: { tematica: string; total: number }[];
  porPlazo: {
    vencidos: number;
    alDia: number;
    sinPlazo: number;
  };
  porEstadoHito: { estado: string; total: number }[];
  jerarquia: IndicadorGrupo[];
  ventana: IndicadorVentana;
  generatedAt: string;
};

export type CommitmentsIndicadoresOpciones = {
  /** Día ISO `YYYY-MM-DD`, inclusivo. */
  desde?: string;
  /** Día ISO `YYYY-MM-DD`, inclusivo. */
  hasta?: string;
};

type UnidadRow = {
  id: number;
  siglas: string;
  nombre: string;
  padreId: number | null;
};

type UnidadConteoRow = {
  unidadId: number;
  total: number;
  cumplidos: number;
  noCumplidos: number;
  pendientes: number;
  vencidos: number;
};

type IndicadoresRow = {
  total: number;
  vigentes: number;
  vigentes_pendientes: number;
  vigentes_vencidos: number;
  cumplidos: number;
  desestimados: number;
  no_cumplidos: number;
  en_proceso: number;
  pendientes: number;
  plazo_vencidos: number;
  plazo_al_dia: number;
  plazo_sin_plazo: number;
  por_estado: { estado: string; categoria: string; total: number }[] | null;
  por_tipo: { tipo: string; total: number }[] | null;
  por_tematica: { tematica: string; total: number }[] | null;
  por_estado_hito: { estado: string; total: number }[] | null;
  unidades: UnidadRow[] | null;
  por_unidad: UnidadConteoRow[] | null;
};

type Conteo = {
  total: number;
  cumplidos: number;
  noCumplidos: number;
  pendientes: number;
  vencidos: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function esFechaReal(valor: string): boolean {
  const fecha = new Date(`${valor}T00:00:00Z`);
  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

function validarFecha(
  valor: string | undefined,
  parametro: string,
): string | undefined {
  if (!valor) return undefined;
  if (!ISO_DATE.test(valor) || !esFechaReal(valor)) {
    throw new ApiError(
      400,
      `El parámetro ${parametro} debe ser una fecha válida en formato YYYY-MM-DD.`,
      "INVALID_DATE",
    );
  }
  return valor;
}

function redondear(valor: number): number {
  return Math.round(valor * 10) / 10;
}

function porcentajeCumplimiento(cumplidos: number, total: number): number {
  if (!total) return 0;
  return redondear((cumplidos / total) * 100);
}

function conteoVacio(): Conteo {
  return { total: 0, cumplidos: 0, noCumplidos: 0, pendientes: 0, vencidos: 0 };
}

function compararNodos(a: IndicadorNodo, b: IndicadorNodo): number {
  return (
    b.porcentajeCumplimiento - a.porcentajeCumplimiento ||
    b.total - a.total ||
    a.siglas.localeCompare(b.siglas, "es")
  );
}

/**
 * Arma la jerarquía de grupos (viceministerios/organismos raíz) con sus
 * descendientes. Cada nodo lleva el subtotal de su subárbol.
 */
function construirJerarquia(
  unidades: readonly UnidadRow[],
  porUnidad: readonly UnidadConteoRow[],
): IndicadorGrupo[] {
  const catalogo = new Map<number, UnidadRow>();
  for (const unidad of unidades) catalogo.set(unidad.id, unidad);

  const propios = new Map<number, Conteo>();
  for (const fila of porUnidad) {
    propios.set(fila.unidadId, {
      total: fila.total,
      cumplidos: fila.cumplidos,
      noCumplidos: fila.noCumplidos,
      pendientes: fila.pendientes,
      vencidos: fila.vencidos,
    });
  }

  const hijosPorPadre = new Map<number | null, number[]>();
  for (const unidad of catalogo.values()) {
    const lista = hijosPorPadre.get(unidad.padreId) ?? [];
    lista.push(unidad.id);
    hijosPorPadre.set(unidad.padreId, lista);
  }

  const subtotales = new Map<number, Conteo>();
  const enCurso = new Set<number>();

  const subtotal = (id: number): Conteo => {
    const memo = subtotales.get(id);
    if (memo) return memo;
    if (enCurso.has(id)) return conteoVacio();
    enCurso.add(id);

    const base = { ...(propios.get(id) ?? conteoVacio()) };
    for (const hijoId of hijosPorPadre.get(id) ?? []) {
      const hijo = subtotal(hijoId);
      base.total += hijo.total;
      base.cumplidos += hijo.cumplidos;
      base.noCumplidos += hijo.noCumplidos;
      base.pendientes += hijo.pendientes;
      base.vencidos += hijo.vencidos;
    }

    enCurso.delete(id);
    subtotales.set(id, base);
    return base;
  };

  for (const id of catalogo.keys()) subtotal(id);

  const despacho =
    [...catalogo.values()].find(
      (unidad) => unidad.siglas.trim().toUpperCase() === "DM",
    ) ?? null;

  const raizGrupo = (id: number): number => {
    let actual = catalogo.get(id);
    if (!actual) return id;
    const vistos = new Set<number>();
    while (
      actual &&
      actual.padreId !== null &&
      actual.padreId !== despacho?.id &&
      !vistos.has(actual.id)
    ) {
      vistos.add(actual.id);
      const padre = catalogo.get(actual.padreId);
      if (!padre) break;
      actual = padre;
    }
    return actual?.id ?? id;
  };

  const profundidad = (id: number, raizId: number): number => {
    let nivel = 0;
    let actual = catalogo.get(id);
    const vistos = new Set<number>();
    while (actual && actual.id !== raizId && !vistos.has(actual.id)) {
      vistos.add(actual.id);
      nivel += 1;
      if (actual.padreId === null) break;
      actual = catalogo.get(actual.padreId);
    }
    return Math.max(1, nivel);
  };

  const descendientesPorGrupo = new Map<number, number[]>();
  for (const id of catalogo.keys()) {
    if (subtotal(id).total <= 0) continue;
    const raiz = raizGrupo(id);
    if (raiz === id) continue;
    const lista = descendientesPorGrupo.get(raiz) ?? [];
    lista.push(id);
    descendientesPorGrupo.set(raiz, lista);
  }

  const jerarquia: IndicadorGrupo[] = [];
  for (const unidad of catalogo.values()) {
    // El Despacho Ministerial es el contenedor de los viceministerios y demás
    // órganos de nivel superior: no se pinta como grupo con subtotal porque
    // duplicaría a sus hijos. Sólo aparece si tiene compromisos propios, y en
    // ese caso con sus conteos directos (sin arrastrar a sus descendientes).
    if (despacho && unidad.id === despacho.id) {
      const propio = propios.get(unidad.id);
      if (!propio || propio.total <= 0) continue;
      jerarquia.push({
        id: unidad.id,
        siglas: unidad.siglas,
        nombre: unidad.nombre,
        nivel: 0,
        esGrupo: true,
        total: propio.total,
        pendientes: propio.pendientes,
        vencidos: propio.vencidos,
        cumplidos: propio.cumplidos,
        porcentajeCumplimiento: porcentajeCumplimiento(
          propio.cumplidos,
          propio.total,
        ),
        hijos: [],
      });
      continue;
    }

    if (raizGrupo(unidad.id) !== unidad.id) continue;
    const total = subtotal(unidad.id);
    if (total.total <= 0) continue;

    const hijos = (descendientesPorGrupo.get(unidad.id) ?? [])
      .map((id) => {
        const hijo = catalogo.get(id);
        const conteo = subtotal(id);
        return {
          id,
          siglas: hijo?.siglas ?? "—",
          nombre: hijo?.nombre ?? `Unidad ${id}`,
          nivel: profundidad(id, unidad.id),
          esGrupo: false,
          total: conteo.total,
          pendientes: conteo.pendientes,
          vencidos: conteo.vencidos,
          cumplidos: conteo.cumplidos,
          porcentajeCumplimiento: porcentajeCumplimiento(
            conteo.cumplidos,
            conteo.total,
          ),
        } satisfies IndicadorNodo;
      })
      .sort(compararNodos);

    jerarquia.push({
      id: unidad.id,
      siglas: unidad.siglas,
      nombre: unidad.nombre,
      nivel: 0,
      esGrupo: true,
      total: total.total,
      pendientes: total.pendientes,
      vencidos: total.vencidos,
      cumplidos: total.cumplidos,
      porcentajeCumplimiento: porcentajeCumplimiento(
        total.cumplidos,
        total.total,
      ),
      hijos,
    });
  }

  return jerarquia.sort(compararNodos);
}

/**
 * Indicadores agregados de compromisos con ventana temporal y jerarquía por
 * área. Se ejecuta dentro de `withSession`, así que la RLS de compromisos e
 * hitos se aplica igual que en el listado.
 */
export async function getCommitmentsIndicadores(
  client: PoolClient,
  opciones: CommitmentsIndicadoresOpciones = {},
): Promise<CommitmentsIndicadores> {
  const desde = validarFecha(opciones.desde, "desde");
  const hasta = validarFecha(opciones.hasta, "hasta");
  if (desde && hasta && desde > hasta) {
    throw new ApiError(
      400,
      "El parámetro desde no puede ser posterior a hasta.",
      "INVALID_DATE",
    );
  }

  const params: unknown[] = [];
  const bind = (valor: unknown) => {
    params.push(valor);
    return `$${params.length}`;
  };

  const where: string[] = ["c.anulado_en is null", "c.clase = 'compromiso'"];
  if (desde) where.push(`c.fecha_inicio >= ${bind(desde)}::date`);
  if (hasta) where.push(`c.fecha_inicio <= ${bind(hasta)}::date`);

  const result = await client.query<IndicadoresRow>(
    `
    with marcado as (
      select
        c.id,
        c.unidad_responsable_id,
        ec.id as estado_id,
        ec.codigo as estado_codigo,
        ec.categoria as estado_categoria,
        ec.es_terminal as terminal,
        c.tipo_compromiso as tipo,
        te.nombre as tematica,
        c.fecha_vencimiento,
        (c.fecha_vencimiento is not null) as con_plazo,
        exists (
          select 1
            from core.hitos_compromiso h
            join core.cat_estados_hito eh on eh.id = h.estado_id
           where h.compromiso_id = c.id
             and h.anulado_en is null
             and core.normalizar_ref(eh.codigo) = core.normalizar_ref('Vencido')
        ) as hito_vencido
      from core.compromisos c
      join core.cat_estados_compromiso ec on ec.id = c.estado_id
      left join core.cat_tematicas te on te.id = c.tematica_id
     where ${where.join(" and ")}
    ),
    base as (
      select
        m.*,
        (
          not m.terminal
          and (
            (m.fecha_vencimiento is not null and m.fecha_vencimiento < current_date)
            or m.hito_vencido
          )
        ) as vencido
      from marcado m
    )
    select
      (select count(*)::int from base) as total,
      (select count(*)::int from base b where not b.terminal) as vigentes,
      (select count(*)::int from base b
        where not b.terminal and not b.vencido) as vigentes_pendientes,
      (select count(*)::int from base b
        where not b.terminal and b.vencido) as vigentes_vencidos,
      (select count(*)::int from base b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Cumplido')) as cumplidos,
      (select count(*)::int from base b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Desestimado')) as desestimados,
      (select count(*)::int from base b
        where b.terminal and core.normalizar_ref(b.estado_codigo) <> core.normalizar_ref('Cumplido')) as no_cumplidos,
      (select count(*)::int from base b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Vigente_Vencido')) as en_proceso,
      (select count(*)::int from base b
        where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Vigente_Pendiente')) as pendientes,
      (select count(*)::int from base b where b.hito_vencido) as plazo_vencidos,
      (select count(*)::int from base b
        where b.con_plazo and not b.hito_vencido) as plazo_al_dia,
      (select count(*)::int from base b where not b.con_plazo) as plazo_sin_plazo,
      coalesce((
        select json_agg(json_build_object(
                 'estado', e.estado_codigo,
                 'categoria', e.estado_categoria,
                 'total', e.total
               ) order by e.estado_id)
          from (
            select
              b.estado_id,
              b.estado_codigo,
              b.estado_categoria,
              count(*)::int as total
              from base b
             group by b.estado_id, b.estado_codigo, b.estado_categoria
          ) e
      ), '[]'::json) as por_estado,
      coalesce((
        select json_agg(json_build_object('tipo', t.tipo, 'total', t.total)
                        order by t.total desc, t.tipo)
          from (
            select coalesce(b.tipo, '—') as tipo, count(*)::int as total
              from base b
             group by 1
          ) t
      ), '[]'::json) as por_tipo,
      coalesce((
        select json_agg(json_build_object('tematica', t.tematica, 'total', t.total)
                        order by t.total desc, t.tematica)
          from (
            select coalesce(b.tematica, '—') as tematica, count(*)::int as total
              from base b
             group by 1
          ) t
      ), '[]'::json) as por_tematica,
      coalesce((
        select json_agg(json_build_object(
                 'estado', eh.codigo,
                 'total', h.total
               ) order by eh.id)
          from (
            select hh.estado_id, count(*)::int as total
              from base b
              join core.hitos_compromiso hh on hh.compromiso_id = b.id
             where hh.anulado_en is null
             group by hh.estado_id
          ) h
          join core.cat_estados_hito eh on eh.id = h.estado_id
      ), '[]'::json) as por_estado_hito,
      coalesce((
        select json_agg(json_build_object(
                 'id', u.id,
                 'siglas', u.siglas,
                 'nombre', u.nombre_completo,
                 'padreId', u.padre_id
               ) order by u.id)
          from core.cat_unidades_organicas u
      ), '[]'::json) as unidades,
      coalesce((
        select json_agg(json_build_object(
                 'unidadId', a.unidad_id,
                 'total', a.total,
                 'cumplidos', a.cumplidos,
                 'noCumplidos', a.no_cumplidos,
                 'pendientes', a.pendientes,
                 'vencidos', a.vencidos
               ) order by a.total desc, a.unidad_id)
          from (
            select
              b.unidad_responsable_id as unidad_id,
              count(*)::int as total,
              (count(*) filter (
                 where core.normalizar_ref(b.estado_codigo) = core.normalizar_ref('Cumplido')
               ))::int as cumplidos,
              (count(*) filter (
                 where b.terminal and core.normalizar_ref(b.estado_codigo) <> core.normalizar_ref('Cumplido')
               ))::int as no_cumplidos,
              (count(*) filter (where not b.terminal and not b.vencido))::int as pendientes,
              (count(*) filter (where b.vencido))::int as vencidos
              from base b
             group by b.unidad_responsable_id
          ) a
      ), '[]'::json) as por_unidad
    `,
    params,
  );

  const row = result.rows[0];
  const unidades = row?.unidades ?? [];
  const porUnidad = row?.por_unidad ?? [];
  const catalogo = new Map(unidades.map((unidad) => [unidad.id, unidad]));

  const porArea = porUnidad
    .filter((fila) => fila.total > 0)
    .map((fila) => {
      const unidad = catalogo.get(fila.unidadId);
      return {
        area: unidad?.siglas ?? "—",
        nombre: unidad?.nombre ?? `Unidad ${fila.unidadId}`,
        total: fila.total,
        cumplidos: fila.cumplidos,
        noCumplidos: fila.noCumplidos,
        porcentajeCumplimiento: porcentajeCumplimiento(
          fila.cumplidos,
          fila.total,
        ),
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total || a.area.localeCompare(b.area, "es"),
    );

  const total = row?.total ?? 0;
  return {
    total,
    establecidos: total,
    vigentes: row?.vigentes ?? 0,
    vigentesPendientes: row?.vigentes_pendientes ?? 0,
    vigentesVencidos: row?.vigentes_vencidos ?? 0,
    cumplidos: row?.cumplidos ?? 0,
    desestimados: row?.desestimados ?? 0,
    noCumplidos: row?.no_cumplidos ?? 0,
    enProceso: row?.en_proceso ?? 0,
    pendientes: row?.pendientes ?? 0,
    porEstado: row?.por_estado ?? [],
    porArea,
    porTipo: row?.por_tipo ?? [],
    porTematica: row?.por_tematica ?? [],
    porPlazo: {
      vencidos: row?.plazo_vencidos ?? 0,
      alDia: row?.plazo_al_dia ?? 0,
      sinPlazo: row?.plazo_sin_plazo ?? 0,
    },
    porEstadoHito: row?.por_estado_hito ?? [],
    jerarquia: construirJerarquia(unidades, porUnidad),
    ventana: { desde: desde ?? null, hasta: hasta ?? null },
    generatedAt: new Date().toISOString(),
  };
}
