-- Escenario D: borrador anterior de 115 (PK clave, descripcion varchar nullable).
\set ON_ERROR_STOP on
set role mig_owner;

drop table core.feature_flags;

create table core.feature_flags (
  clave           varchar(80) primary key,
  descripcion     varchar(300),
  activo          boolean not null default true,
  es_extension    boolean not null default true,
  valor           jsonb,
  actualizado_en  timestamptz not null default now(),
  actualizado_por uuid references core.usuarios(id) on delete set null
);
insert into core.feature_flags (clave, descripcion) values ('borrador_previo', null);

\i /home/diego/Projects/projects_arch/avisa/scripts/_tmp/_scratch115_secciones.sql

do $$
declare n int; pk text;
begin
  if exists (select 1 from information_schema.columns
     where table_schema='core' and table_name='feature_flags' and column_name='clave') then
    raise exception 'D1: la columna clave no fue renombrada'; end if;
  if not exists (select 1 from information_schema.columns
     where table_schema='core' and table_name='feature_flags' and column_name='codigo') then
    raise exception 'D2: falta la columna codigo'; end if;

  select a.attname into pk
    from pg_index i
    join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
   where i.indrelid='core.feature_flags'::regclass and i.indisprimary;
  if pk <> 'codigo' then raise exception 'D3: PK esperada codigo, es %', pk; end if;

  if not exists (select 1 from information_schema.columns
     where table_schema='core' and table_name='feature_flags'
       and column_name='descripcion' and data_type='text' and is_nullable='NO') then
    raise exception 'D4: descripcion debe quedar text not null'; end if;
  if (select descripcion from core.feature_flags where codigo='borrador_previo') <> '' then
    raise exception 'D5: el nulo de descripcion no se backfilleó a vacío'; end if;

  select count(*) into n from core.feature_flags where activo = true;
  if n <> 18 then raise exception 'D6: se esperaban 18 filas activas (1 previa + 17), hay %', n; end if;
  select count(*) into n from core.feature_flags;
  if n <> 18 then raise exception 'D7: total esperado 18, hay %', n; end if;

  raise notice 'ESCENARIO D OK · rename clave→codigo, descripcion text not null, seed consistente';
end $$;

reset role;