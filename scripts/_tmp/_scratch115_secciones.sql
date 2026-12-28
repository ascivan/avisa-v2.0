begin;
select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);
-- 3.10 · Feature flags (núcleo vs. extensiones internas)
-- La tabla canónica (ya existente en Neon) usa `codigo` como PK, no `clave`.
-- El contrato TS (`lib/db/repos/feature-flags.ts`) sigue exponiendo `clave`
-- mediante el alias `codigo as clave`; no hay cambios de contrato.
create table if not exists core.feature_flags (
  codigo            varchar(80) primary key,
  descripcion       text        not null,
  activo            boolean     not null default false,
  activado_en       timestamptz,
  activado_por      uuid,
  metadata_json     jsonb,
  es_extension      boolean     not null default true,
  valor             jsonb,
  actualizado_en    timestamptz not null default now(),
  actualizado_por   uuid        references core.usuarios(id) on delete set null
);

-- Bases donde la tabla ya existía: `create table if not exists` no la altera,
-- así que añadimos las columnas de la capa 115 (y las canónicas ausentes) de
-- forma aditiva e idempotente, sin tocar datos preexistentes.
alter table core.feature_flags
  add column if not exists es_extension    boolean     not null default true,
  add column if not exists valor           jsonb,
  add column if not exists actualizado_en  timestamptz not null default now(),
  add column if not exists actualizado_por uuid references core.usuarios(id) on delete set null,
  add column if not exists activado_en     timestamptz,
  add column if not exists activado_por    uuid,
  add column if not exists metadata_json   jsonb;

-- Compatibilidad con bases creadas con el borrador anterior de 115 (PK `clave`
-- en vez de `codigo`) y con variantes antiguas de `descripcion` (nullable o
-- varchar). Todo condicional: no hace nada sobre el esquema canónico.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'clave'
  ) and not exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'codigo'
  ) then
    alter table core.feature_flags rename column clave to codigo;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'descripcion' and is_nullable = 'YES'
  ) then
    update core.feature_flags set descripcion = '' where descripcion is null;
    alter table core.feature_flags alter column descripcion set not null;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'core' and table_name = 'feature_flags'
       and column_name = 'descripcion' and data_type <> 'text'
  ) then
    alter table core.feature_flags alter column descripcion type text;
  end if;
end $$;

comment on table core.feature_flags is
  'Feature flags de la aplicación (PK `codigo`). `es_extension=false` marca el núcleo interoperable; `true` marca extensiones internas que pueden degradarse.';

-- La tabla preexistente podría tener RLS activado con políticas propias; se
-- desactiva sólo durante la siembra para que el seed sea determinista tanto en
-- primera aplicación como en re-aplicación. La sección 4.4 vuelve a activar
-- RLS (enable + force) con las políticas p_select/p_insert/p_update.
alter table core.feature_flags disable row level security;

insert into core.feature_flags (codigo, descripcion, activo, es_extension)
values
  ('nucleo_compromisos', 'Núcleo interoperable de compromisos', true, false),
  ('nucleo_acciones_sensibles', 'Núcleo interoperable de acciones sensibles', true, false),
  ('nucleo_multisectoriales', 'Núcleo interoperable de compromisos multisectoriales', true, false),
  ('ia_chat', 'Chat IA y propuestas asistidas', true, true),
  ('enlaces_externos', 'Enlaces externos para formularios de áreas', true, true),
  ('alertas_21_dias', 'Alertas de cadencia de 21 días en acciones sensibles', true, true),
  ('escalamientos', 'Escalamientos a Dirección / Alta Dirección y bitácora', true, true),
  ('sesiones_mediacion', 'Sesiones de mediación y diálogo simétrico', true, true),
  ('devolucion_actores', 'Devolución a actores territoriales', true, true),
  ('sensemaking', 'Notas de entendimiento compartido y acuse de recibo', true, true),
  ('percepcion_actores', 'Percepción de actores y expectativa/confianza', true, true),
  ('vinculo_actores', 'Vínculo compromiso ↔ actores locales', true, true),
  ('tendencia_clima', 'Historial y tendencia de clima social', true, true),
  ('rendicion_cuentas', 'Rendición de cuentas y captura de percepción pública', true, true),
  ('descripcion_inicial_ia', 'Auto-generación de descripción inicial', true, true),
  ('formulario_minimo', 'Variante mínima del formulario público', true, true),
  ('flujo_interno', 'Flujo interno y campos de extensión de gobernanza', true, true)
on conflict (codigo) do nothing;

-- 4.4 · Feature flags: lectura abierta, escritura sólo Administrador
alter table core.feature_flags enable row level security;
alter table core.feature_flags force row level security;

drop policy if exists p_select on core.feature_flags;
create policy p_select on core.feature_flags
  as permissive for select to public
  using (true);

drop policy if exists p_insert on core.feature_flags;
create policy p_insert on core.feature_flags
  as permissive for insert to public
  with check (core.rol_actual() = 'administrador');

drop policy if exists p_update on core.feature_flags;
create policy p_update on core.feature_flags
  as permissive for update to public
  using (core.rol_actual() = 'administrador')
  with check (core.rol_actual() = 'administrador');

commit;
