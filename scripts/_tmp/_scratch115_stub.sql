-- Stub mínimo para probar las secciones 3.10 + 4.4 de 115 en clúster scratch.
-- core.rol_actual() lee app.rol_codigo, que es lo que 115 setea en su cabecera.
create role mig_owner login nosuperuser;
grant create on database postgres to mig_owner;
set role mig_owner;
create schema core;
create table core.usuarios(id uuid primary key);
create table core.migracion_log(clave text primary key, aplicada_en timestamptz not null default now());
create function core.rol_actual() returns text language sql stable as
$$ select coalesce(current_setting('app.rol_codigo', true), 'administrador') $$;
reset role;