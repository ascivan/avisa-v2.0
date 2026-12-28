-- Escenario A: tabla preexistente con el esquema VIEJO de Neon + 3 filas.
\set ON_ERROR_STOP on
set role mig_owner;

create table core.feature_flags (
  codigo        varchar primary key,
  descripcion   text not null,
  activo        boolean not null default false,
  activado_en   timestamptz,
  activado_por  uuid,
  metadata_json jsonb
);
insert into core.feature_flags (codigo, descripcion, activo, activado_en, metadata_json) values
  ('M11_mype', 'Módulo M11 mype', false, null, '{"origen":"neon"}'::jsonb),
  ('chat_v4', 'Chat v4', false, '2026-01-01T00:00:00Z', null),
  ('lex_import', 'Importación lex', false, null, null);

\i /home/diego/Projects/projects_arch/avisa/scripts/_tmp/_scratch115_secciones.sql

do $$
declare n int;
begin
  select count(*) into n from information_schema.columns
   where table_schema='core' and table_name='feature_flags'
     and column_name in ('es_extension','valor','actualizado_en','actualizado_por','activado_en','activado_por','metadata_json');
  if n <> 7 then raise exception 'A1: faltan columnas nuevas, hay %', n; end if;

  select count(*) into n from core.feature_flags where activo = true;
  if n <> 17 then raise exception 'A2: se esperaban 17 flags activos, hay %', n; end if;

  select count(*) into n from core.feature_flags
   where codigo in ('M11_mype','chat_v4','lex_import') and activo = false;
  if n <> 3 then raise exception 'A3: filas viejas modificadas'; end if;
  if (select metadata_json->>'origen' from core.feature_flags where codigo='M11_mype') <> 'neon' then
    raise exception 'A4: metadata_json de fila vieja cambió'; end if;
  if (select activado_en from core.feature_flags where codigo='chat_v4') is null then
    raise exception 'A5: activado_en de fila vieja cambió'; end if;

  select count(*) into n from core.feature_flags;
  if n <> 20 then raise exception 'A6: total esperado 20, hay %', n; end if;

  if not (select relrowsecurity and relforcerowsecurity from pg_class where oid='core.feature_flags'::regclass) then
    raise exception 'A7: RLS no quedó enable+force'; end if;
  select count(*) into n from pg_policies where schemaname='core' and tablename='feature_flags'
    and policyname in ('p_select','p_insert','p_update');
  if n <> 3 then raise exception 'A8: faltan políticas p_select/p_insert/p_update'; end if;

  raise notice 'ESCENARIO A OK · primera aplicación sobre esquema viejo de Neon';
end $$;

-- Re-aplicación: idempotencia con RLS enable+force y filas viejas presentes.
\i /home/diego/Projects/projects_arch/avisa/scripts/_tmp/_scratch115_secciones.sql

do $$
declare n int;
begin
  select count(*) into n from core.feature_flags;
  if n <> 20 then raise exception 'A9: re-aplicación duplicó filas, hay %', n; end if;
  select count(*) into n from core.feature_flags
   where codigo in ('M11_mype','chat_v4','lex_import') and activo = false;
  if n <> 3 then raise exception 'A10: re-aplicación pisó flags viejos'; end if;
  select count(*) into n from core.feature_flags where activo = true;
  if n <> 17 then raise exception 'A11: flags sembrados cambiaron'; end if;
  raise notice 'ESCENARIO A OK · re-aplicación idempotente (RLS force, filas viejas intactas)';
end $$;

-- La query del contrato TS (alias codigo as clave) debe funcionar tal cual.
select codigo as clave, descripcion, activo, es_extension, valor,
       coalesce(actualizado_en, activado_en) as actualizado_en
  from core.feature_flags
 order by es_extension, codigo
 limit 4;

reset role;