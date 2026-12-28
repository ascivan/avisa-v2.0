-- =============================================================================
-- 117 · Extracción asistida por IA en el alta de las tres clases
--
-- Fecha: 2026-12-28
-- Estado: APLICABLE. Aditiva e idempotente.
--
-- POR QUÉ EXISTE
-- --------------
-- El flujo de modificación ya persiste las propuestas IA en
-- `core.compromiso_ia_propuestas`, pero esa tabla exige `compromiso_id NOT NULL`
-- y no sirve para el alta: todavía no existe el compromiso cuando la IA extrae
-- los campos desde las fuentes. Esta migración añade:
--
--   · `core.compromiso_ia_extracciones`: auditoría de extracciones de alta
--     (clase, entrada con fuentes, propuesta con citas/confianza, modelo,
--     estado, creado_por, aprobado_por).
--   · `core.compromisos.ia_extraccion_id` (FK nullable) y
--     `core.compromisos.ia_campos_aprobados` (jsonb) para la trazabilidad del
--     alta: qué extracción y qué campos aprobó el humano.
--
-- La IA nunca escribe el canónico: el endpoint de extracción sólo devuelve
-- propuestas y el alta las persiste cuando el humano guarda el formulario.
--
-- REGLAS
-- ------
-- · Aditiva e idempotente: `if not exists`, `drop policy if exists`, guardas.
-- · RLS y privilegios equivalentes a `core.compromiso_ia_propuestas` (114).
-- =============================================================================

begin;

-- Contexto de sesión para que la RLS no bloquee la migración si el rol de
-- migración no es superusuario. `true` = SET LOCAL (dura la transacción).
select set_config('app.rol_codigo', 'administrador', true),
       set_config('app.ver_anulados', 'on', true);

-- -----------------------------------------------------------------------------
-- 1 · Auditoría de extracciones IA de alta (sin compromiso previo)
-- -----------------------------------------------------------------------------
create table if not exists core.compromiso_ia_extracciones (
  id                    uuid        primary key default gen_random_uuid(),
  clase                 varchar(20) not null
                        check (clase in ('compromiso', 'accion_sensible', 'multisectorial')),
  entrada               jsonb,
  propuesta             jsonb       not null,
  fuentes               jsonb,
  modelo                varchar(80),
  version_modelo        varchar(40),
  estado                varchar(20) not null default 'borrador'
                        check (estado in ('borrador', 'aprobada', 'rechazada', 'aplicada')),
  aprobado_por          uuid        references core.usuarios(id) on delete set null,
  aprobado_en           timestamptz,
  creado_por            uuid        references core.usuarios(id) on delete set null,
  creado_en             timestamptz not null default now(),
  nivel_clasificacion   smallint    not null default 2
                        references core.cat_clasificacion(nivel)
);

comment on table core.compromiso_ia_extracciones is
  'Auditoría de extracciones IA para el alta de compromisos, acciones sensibles y compromisos multisectoriales. La IA nunca escribe el canónico: el humano aprueba campos y guarda el alta.';
comment on column core.compromiso_ia_extracciones.clase is
  'Clase destino de la extracción: compromiso, accion_sensible o multisectorial.';
comment on column core.compromiso_ia_extracciones.entrada is
  'Metadatos de la entrada: instrucción y fuentes (tipo, documentoId, título, fecha, longitud).';
comment on column core.compromiso_ia_extracciones.propuesta is
  'Propuestas por campo con valor, diff, citas, confianza y política de fuente.';
comment on column core.compromiso_ia_extracciones.estado is
  'borrador al generar; aplicada cuando el alta vincula la extracción y guarda el compromiso.';

create index if not exists ix_compromiso_ia_extracciones_clase_creado
  on core.compromiso_ia_extracciones (clase, creado_en desc);
create index if not exists ix_compromiso_ia_extracciones_estado
  on core.compromiso_ia_extracciones (estado);

-- -----------------------------------------------------------------------------
-- 2 · Trazabilidad en core.compromisos
-- -----------------------------------------------------------------------------
alter table core.compromisos
  add column if not exists ia_extraccion_id uuid
    references core.compromiso_ia_extracciones(id) on delete set null,
  add column if not exists ia_campos_aprobados jsonb;

comment on column core.compromisos.ia_extraccion_id is
  'Extracción IA de alta que originó los campos aprobados por el humano (migración 117).';
comment on column core.compromisos.ia_campos_aprobados is
  'Lista JSON de campos aprobados desde la extracción IA al guardar el alta.';

create index if not exists ix_compromisos_ia_extraccion
  on core.compromisos (ia_extraccion_id)
  where ia_extraccion_id is not null;

-- -----------------------------------------------------------------------------
-- 3 · RLS de core.compromiso_ia_extracciones (equivalente a 114 §9.5)
-- -----------------------------------------------------------------------------
alter table core.compromiso_ia_extracciones enable row level security;
alter table core.compromiso_ia_extracciones force row level security;

drop policy if exists p_clasificacion on core.compromiso_ia_extracciones;
create policy p_clasificacion on core.compromiso_ia_extracciones
  as permissive for select to public
  using (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists p_insert on core.compromiso_ia_extracciones;
create policy p_insert on core.compromiso_ia_extracciones
  as permissive for insert to public
  with check (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  );

drop policy if exists p_update on core.compromiso_ia_extracciones;
create policy p_update on core.compromiso_ia_extracciones
  as permissive for update to public
  using (
    core.clasificacion_max() >= 2
    and nivel_clasificacion <= core.clasificacion_max()
  )
  with check (nivel_clasificacion <= core.clasificacion_max());

drop policy if exists r_rol_insert on core.compromiso_ia_extracciones;
create policy r_rol_insert on core.compromiso_ia_extracciones
  as restrictive for insert to public
  with check (core.puede_crear());

drop policy if exists r_rol_update on core.compromiso_ia_extracciones;
create policy r_rol_update on core.compromiso_ia_extracciones
  as restrictive for update to public
  using (core.puede_editar())
  with check (core.puede_editar());

-- -----------------------------------------------------------------------------
-- 4 · Privilegios para avisa_app / avisa_api
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'avisa_app') then
    execute 'grant select, insert, update on core.compromiso_ia_extracciones to avisa_app';
  else
    raise notice 'rol avisa_app ausente: no se otorgaron privilegios sobre la capa 117';
  end if;
  if exists (select 1 from pg_roles where rolname = 'avisa_api') then
    execute 'grant select, insert, update on core.compromiso_ia_extracciones to avisa_api';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5 · Registro de la migración
-- -----------------------------------------------------------------------------
insert into core.migracion_log (clave)
values ('117_compromisos_ia_alta')
on conflict (clave) do nothing;

commit;

-- -----------------------------------------------------------------------------
-- Cómo revertir (manual, fuera de la migración)
-- -----------------------------------------------------------------------------
-- alter table core.compromisos drop column if exists ia_campos_aprobados;
-- alter table core.compromisos drop column if exists ia_extraccion_id;
-- drop table if exists core.compromiso_ia_extracciones;
-- delete from core.migracion_log where clave = '117_compromisos_ia_alta';
