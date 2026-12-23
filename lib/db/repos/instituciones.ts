import type { PoolClient } from "pg";

import { filtroTexto } from "../busqueda";
import { ordenTexto, parsearOrden } from "../orden";

/**
 * Instituciones públicas (entidades) y sus oficinas/direcciones (unidades
 * orgánicas). La tabla `core.institucion` se nutre de `core.entidades` y
 * `core.cat_unidades_organicas`; los contactos salen de
 * `core.vw_institucion_contactos` (actores públicos por dominio de correo).
 */
export type InstitucionListQuery = {
  q?: string;
  tipo?: string;
  entidad?: string;
  estado?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
};

export type InstitucionItem = {
  id: string;
  clave: string;
  entidadId: number | null;
  unidadOrganicaId: number | null;
  siglas: string;
  nombre: string;
  tipo: "entidad" | "unidad";
  padreId: string | null;
  estado: string | null;
  contactos: number;
};

export type InstitucionContacto = {
  actorUid: string;
  nombre: string;
  cargo: string | null;
  email: string | null;
  telefono: string | null;
  activo: boolean;
};

export type InstitucionListResult = {
  items: InstitucionItem[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
};

const SORTS_INSTITUCIONES: Record<string, string> = {
  siglas: ordenTexto("i.siglas"),
  nombre: ordenTexto("i.nombre"),
  tipo: ordenTexto("i.tipo"),
  estado: ordenTexto("coalesce(i.estado, '')"),
  contactos: "contactos",
};

function ordenInstituciones(sort: string | undefined): string {
  return parsearOrden(
    sort,
    SORTS_INSTITUCIONES,
    "case i.tipo when 'entidad' then 0 else 1 end, i.siglas asc",
    { desempate: "i.id asc" },
  );
}

export async function listarInstituciones(
  client: PoolClient,
  query: InstitucionListQuery,
): Promise<InstitucionListResult> {
  const params: unknown[] = [];
  const where: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const porTexto = filtroTexto(
    ["i.siglas", "i.nombre", "coalesce(i.estado, '')"],
    query.q,
    bind,
  );
  if (porTexto) where.push(porTexto);
  if (query.tipo?.trim()) where.push(`i.tipo = ${bind(query.tipo.trim())}`);
  if (query.entidad?.trim()) {
    const entidad = Number(query.entidad);
    if (Number.isInteger(entidad) && entidad > 0) {
      where.push(`i.entidad_id = ${bind(entidad)}`);
    }
  }
  if (query.estado?.trim()) {
    where.push(`core.normalizar_ref(coalesce(i.estado, '')) = core.normalizar_ref(${bind(query.estado.trim())})`);
  }

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 25)));
  const order = ordenInstituciones(query.sort);

  const sql = `
    select i.id::text as id,
           i.clave,
           i.entidad_id,
           i.unidad_organica_id,
           i.siglas,
           i.nombre,
           i.tipo,
           i.padre_id::text as padre_id,
           i.estado,
           (select count(*)::int
              from core.vw_institucion_contactos c
             where c.institucion_id = coalesce(
               (select e.id
                  from core.institucion e
                 where e.entidad_id = i.entidad_id and e.tipo = 'entidad'),
               i.id
             )) as contactos,
           count(*) over()::int as total
      from core.institucion i
      ${where.length ? `where ${where.join(" and ")}` : ""}
     order by ${order}
     limit ${bind(pageSize)} offset ${bind((page - 1) * pageSize)}
  `;

  const result = await client.query(sql, params);
  const total = result.rows[0]?.total ?? 0;

  return {
    items: result.rows.map((row) => ({
      id: row.id as string,
      clave: row.clave as string,
      entidadId: row.entidad_id === null ? null : Number(row.entidad_id),
      unidadOrganicaId:
        row.unidad_organica_id === null ? null : Number(row.unidad_organica_id),
      siglas: row.siglas as string,
      nombre: row.nombre as string,
      tipo: row.tipo === "unidad" ? "unidad" : "entidad",
      padreId: row.padre_id as string | null,
      estado: row.estado as string | null,
      contactos: Number(row.contactos ?? 0),
    })),
    total,
    page,
    pageSize,
    generatedAt: new Date().toISOString(),
  };
}

export async function listarContactosInstitucion(
  client: PoolClient,
  institucionId: string,
): Promise<InstitucionContacto[]> {
  const result = await client.query(
    `select c.actor_uid::text as actor_uid,
            c.nombre_actual as nombre,
            c.cargo_actual as cargo,
            c.email_contacto as email,
            c.telefono_contacto as telefono,
            c.activo
       from core.vw_institucion_contactos c
      where c.institucion_id = coalesce(
        (select e.id
           from core.institucion e
          where e.entidad_id = (select entidad_id from core.institucion where id = $1::uuid)
            and e.tipo = 'entidad'),
        $1::uuid
      )
      order by c.nombre_actual asc`,
    [institucionId],
  );

  return result.rows.map((row) => ({
    actorUid: row.actor_uid as string,
    nombre: row.nombre as string,
    cargo: row.cargo as string | null,
    email: row.email as string | null,
    telefono: row.telefono as string | null,
    activo: row.activo === true,
  }));
}
