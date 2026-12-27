-- =============================================================================
-- 112 · Pesca mayorista · agregado mensual por departamento, mercado y especie
--
-- POR QUÉ EXISTE
-- --------------
-- El reporte público de precios y volúmenes de pesca mayorista (Google Drive,
-- hoja `Mayoristas`) trae una fila por mercado, día y especie. La migración 111
-- resume el reporte por `(departamento, especie, año, mes)` para el mapa
-- territorial. El dashboard analítico necesita, además, ver el precio de cada
-- mercado: esta migración crea el destino del agregado por
-- `(departamento, mercado, especie, año, mes)` que produce `lib/pesca/sync.ts`.
--
--   pesca.mayorista_mercado_mensual · una fila por
--                                     (departamento, mercado, especie, año, mes)
--
-- El reporte es una foto completa de la serie (2019 → mes en curso): cada
-- sincronización reemplaza los meses que trae, dentro de una transacción.
--
-- REGLA DEL PROYECTO
--   La geometría dice DÓNDE está un territorio, no cuánto pesa. `region_ubigeo`
--   es sólo la llave para pintar el departamento sobre `territorio.region`; si
--   un departamento del reporte no casa con una región, queda NULL y se declara,
--   nunca se inventa un código.
--
-- IDEMPOTENTE / ADITIVA
--   `create schema if not exists`, `create table if not exists`,
--   `create index if not exists` e `insert ... on conflict do nothing`. No borra
--   ni altera objetos preexistentes.
-- =============================================================================

begin;

create schema if not exists pesca;

create table if not exists core.migracion_log (
    clave       text        primary key,
    aplicada_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 1 · pesca.mayorista_mercado_mensual — agregado que consume el dashboard
-- -----------------------------------------------------------------------------
create table if not exists pesca.mayorista_mercado_mensual (
    departamento           text          not null,
    codigo_departamento    text,
    region_ubigeo          char(2)
        check (region_ubigeo is null or region_ubigeo ~ '^[0-9]{2}$'),
    mercado                text          not null,
    lugar_procedencia      text,
    especie                text          not null,
    clasificacion          text,
    ambito                 text,
    anio                   smallint      not null
        check (anio between 2000 and 2100),
    mes                    smallint      not null
        check (mes between 1 and 12),
    volumen_kg             numeric(16,3) not null default 0,
    precio_prom_ponderado  numeric(12,4),
    precio_prom_simple     numeric(12,4),
    precio_min             numeric(12,4),
    precio_max             numeric(12,4),
    registros              integer       not null default 0,
    dias_con_dato          smallint      not null default 0,
    ultimo_dia             date          not null,
    actualizado_en         timestamptz   not null default now(),
    primary key (departamento, mercado, especie, anio, mes)
);

comment on table pesca.mayorista_mercado_mensual is
    'Agregado mensual de pesca mayorista por departamento, mercado y especie, '
    'producido por lib/pesca/sync.ts desde el reporte de Google Drive. Una fila '
    'por (departamento, mercado, especie, año, mes). El reporte es una foto '
    'completa: cada corrida reemplaza los meses que trae.';
comment on column pesca.mayorista_mercado_mensual.departamento is
    'Nombre del departamento tal como lo trae el reporte (p. ej. Lambayeque).';
comment on column pesca.mayorista_mercado_mensual.codigo_departamento is
    'Código del reporte (p. ej. PE-LAM). No es ubigeo INEI.';
comment on column pesca.mayorista_mercado_mensual.region_ubigeo is
    'Ubigeo INEI de dos dígitos resuelto contra territorio.region por nombre. '
    'NULL si el departamento no casa con una región: no se inventa código.';
comment on column pesca.mayorista_mercado_mensual.mercado is
    'Nombre del mercado tal como lo trae la columna F del reporte.';
comment on column pesca.mayorista_mercado_mensual.lugar_procedencia is
    'Lugar de procedencia tal como lo trae la columna R del reporte; se conserva '
    'el primer valor no vacío del grupo.';
comment on column pesca.mayorista_mercado_mensual.especie is
    'Nombre de la especie tal como lo trae el reporte (p. ej. Pota).';
comment on column pesca.mayorista_mercado_mensual.clasificacion is
    'Clasificación del reporte (Pescados, Moluscos, …).';
comment on column pesca.mayorista_mercado_mensual.ambito is
    'Ámbito del reporte (Maritimo, Continental). Las filas «Sin actividad» se '
    'descartan en el parser y no llegan a esta tabla.';
comment on column pesca.mayorista_mercado_mensual.volumen_kg is
    'Suma de Volumen_kg del grupo.';
comment on column pesca.mayorista_mercado_mensual.precio_prom_ponderado is
    'Media de Precio_prom ponderada por volumen. Respaldo: media simple si el '
    'grupo no tiene volumen.';
comment on column pesca.mayorista_mercado_mensual.precio_prom_simple is
    'Media aritmética de Precio_prom del grupo.';
comment on column pesca.mayorista_mercado_mensual.precio_min is
    'Mínimo de Precio_min observado en el grupo.';
comment on column pesca.mayorista_mercado_mensual.precio_max is
    'Máximo de Precio_max observado en el grupo.';
comment on column pesca.mayorista_mercado_mensual.registros is
    'Filas del reporte que alimentaron el grupo.';
comment on column pesca.mayorista_mercado_mensual.dias_con_dato is
    'Días distintos del mes con al menos un registro en el grupo.';
comment on column pesca.mayorista_mercado_mensual.ultimo_dia is
    'Fecha más reciente del grupo. El máximo del mes es el «origen día» que '
    'muestra la interfaz.';
comment on column pesca.mayorista_mercado_mensual.actualizado_en is
    'Momento de la última sincronización que escribió la fila.';

-- -----------------------------------------------------------------------------
-- 2 · Índices de lectura del dashboard
-- -----------------------------------------------------------------------------
create index if not exists mayorista_mercado_periodo_idx
    on pesca.mayorista_mercado_mensual (anio, mes);
create index if not exists mayorista_mercado_departamento_idx
    on pesca.mayorista_mercado_mensual (departamento, anio, mes);
create index if not exists mayorista_mercado_mercado_idx
    on pesca.mayorista_mercado_mensual (mercado, anio, mes);
create index if not exists mayorista_mercado_especie_idx
    on pesca.mayorista_mercado_mensual (lower(especie), anio, mes);

-- -----------------------------------------------------------------------------
-- 3 · FK opcional a territorio.region (la 92 puede no estar en una base nueva)
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('territorio.region') is not null then
    if not exists (
      select 1
        from pg_constraint
       where conname = 'mayorista_mercado_region_fk'
         and conrelid = 'pesca.mayorista_mercado_mensual'::regclass
    ) then
      alter table pesca.mayorista_mercado_mensual
        add constraint mayorista_mercado_region_fk
        foreign key (region_ubigeo) references territorio.region (ubigeo);
    end if;
  else
    raise notice
      'territorio.region no existe: pesca.mayorista_mercado_mensual queda sin FK a la capa de regiones';
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- 4 · Privilegios para el rol de la aplicación (avisa_api hereda de avisa_app)
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant usage on schema pesca to avisa_app';
    execute 'grant select, insert, update, delete on pesca.mayorista_mercado_mensual to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 112';
  end if;
end
$$;

insert into core.migracion_log (clave)
values ('112_pesca_mayorista_mercado')
on conflict (clave) do nothing;

-- -----------------------------------------------------------------------------
-- 5 · Guardas finales
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('pesca.mayorista_mercado_mensual') is null then
    raise exception 'no se creó pesca.mayorista_mercado_mensual';
  end if;
end
$$;

commit;

-- =============================================================================
--  Reversión manual (a mano, en su propia transacción)
-- =============================================================================
--
-- begin;
-- drop table if exists pesca.mayorista_mercado_mensual;
-- delete from core.migracion_log where clave = '112_pesca_mayorista_mercado';
-- commit;
--
-- Comprobaciones útiles (rol dueño):
--   select count(*) from pesca.mayorista_mercado_mensual;               -- 0 hasta la primera carga
--   select anio, mes, count(*) from pesca.mayorista_mercado_mensual
--    group by anio, mes order by anio desc, mes desc limit 5;
