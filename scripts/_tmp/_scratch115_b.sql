-- Escenario B: base SIN tabla feature_flags → crear + seed; luego re-aplicar.
\set ON_ERROR_STOP on
set role mig_owner;

drop table core.feature_flags;

\i /home/diego/Projects/projects_arch/avisa/scripts/_tmp/_scratch115_secciones.sql

do $$
declare n int; pk text;
begin
  select count(*) into n from core.feature_flags;
  if n <> 17 then raise exception 'B1: se esperaban 17 filas, hay %', n; end if;
  if exists (select 1 from core.feature_flags where activo <> true) then
    raise exception 'B2: algún flag sembrado no está activo'; end if;
  select count(*) into n from core.feature_flags where es_extension = false;
  if n <> 3 then raise exception 'B3: se esperaban 3 núcleo, hay %', n; end if;
  select count(*) into n from core.feature_flags where es_extension = true;
  if n <> 14 then raise exception 'B4: se esperaban 14 extensiones, hay %', n; end if;
  if not exists (select 1 from core.feature_flags where codigo='flujo_interno' and activo=true and es_extension=true) then
    raise exception 'B5: falta flujo_interno'; end if;

  select a.attname into pk
    from pg_index i
    join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
   where i.indrelid='core.feature_flags'::regclass and i.indisprimary;
  if pk <> 'codigo' then raise exception 'B6: PK esperada codigo, es %', pk; end if;

  if not exists (select 1 from information_schema.columns
     where table_schema='core' and table_name='feature_flags'
       and column_name='descripcion' and data_type='text' and is_nullable='NO') then
    raise exception 'B7: descripcion debe ser text not null'; end if;
  if not exists (select 1 from information_schema.columns
     where table_schema='core' and table_name='feature_flags'
       and column_name='activo' and column_default='false') then
    raise exception 'B8: activo debe tener default false (esquema canónico)'; end if;

  if not (select relrowsecurity and relforcerowsecurity from pg_class where oid='core.feature_flags'::regclass) then
    raise exception 'B9: RLS no quedó enable+force'; end if;

  raise notice 'ESCENARIO B OK · creación desde cero + seed canónico';
end $$;

-- Re-aplicación con RLS ya enable+force.
\i /home/diego/Projects/projects_arch/avisa/scripts/_tmp/_scratch115_secciones.sql

do $$
declare n int;
begin
  select count(*) into n from core.feature_flags;
  if n <> 17 then raise exception 'B10: re-aplicación duplicó filas, hay %', n; end if;
  raise notice 'ESCENARIO B OK · re-aplicación idempotente con RLS enable+force';
end $$;

reset role;