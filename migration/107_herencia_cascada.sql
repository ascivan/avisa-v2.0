-- 107: Herencia en cascada de región y clasificación del caso hacia sus
-- entidades vinculadas (actores, alertas tempranas, compromisos, hitos y
-- documentos).
--
-- `region_heredada = true` indica que la entidad sigue la región principal del
-- caso; si se marca en false, conserva su propio valor aunque el caso cambie.
-- Los hitos heredan la región de su compromiso, que hereda la del caso.
--
-- Idempotente: se puede aplicar varias veces sin efecto adicional.

alter table core.compromisos
  add column if not exists region_id integer,
  add column if not exists region_heredada boolean not null default true;

alter table core.hitos_compromiso
  add column if not exists region_id integer,
  add column if not exists region_heredada boolean not null default true;

alter table core.documentos
  add column if not exists region_id integer,
  add column if not exists region_heredada boolean not null default true;

alter table core.actores
  add column if not exists region_heredada boolean not null default true;

alter table core.alertas_tempranas
  add column if not exists region_heredada boolean not null default true;

comment on column core.compromisos.region_id is
  'Región heredada del caso (o fijada manualmente si region_heredada = false).';
comment on column core.compromisos.region_heredada is
  'Si es true, region_id se sincroniza con region_principal_id del caso.';
comment on column core.hitos_compromiso.region_id is
  'Región heredada del compromiso/caso (o fijada manualmente si region_heredada = false).';
comment on column core.hitos_compromiso.region_heredada is
  'Si es true, region_id se sincroniza con la región del compromiso/caso.';
comment on column core.documentos.region_id is
  'Región heredada del caso (o fijada manualmente si region_heredada = false).';
comment on column core.documentos.region_heredada is
  'Si es true, region_id se sincroniza con region_principal_id del caso.';
comment on column core.actores.region_heredada is
  'Si es true, region_id se sincroniza con la región del caso cuando el actor está vinculado.';
comment on column core.alertas_tempranas.region_heredada is
  'Si es true, region_id se sincroniza con region_principal_id del caso.';

insert into core.migracion_log (clave, aplicada_en)
values ('107_herencia_cascada', now())
on conflict (clave) do nothing;
