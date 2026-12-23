-- =============================================================================
-- 105 · Eventos (sesiones) y asistencia por actor
--
--  `dim_eventos_final.csv` es la dimensión canónica de eventos (126 sesiones
--  detectadas en las listas escaneadas). La asistencia por actor se guarda en
--  `core.evento_asistencia`; el cálculo de participatividad se hará cuando
--  Neon tenga cargado el hecho de asistencias (`fact_asistencias`).
-- =============================================================================

create table if not exists core.evento (
    evento_canonico_id          text primary key,
    event_ids_origen            text,
    id_evento_pagina            text,
    paginas                     text,
    fecha_evento                date,
    lugar_evento                text,
    tema_evento                 text,
    local_codigo                text,
    local_nombre                text,
    vlm_recomendacion           text,
    vlm_confianza               numeric,
    alerta_origen               text,
    total_asistencias           integer,
    actores_unicos              integer,
    total_firmas                integer,
    ospas_distintas             integer,
    fechas_detectadas_origen    text,
    lugares_detectados_origen   text,
    temas_detectados_origen     text,
    creado_en                   timestamptz not null default now()
);

comment on table core.evento is
    'Dimensión canónica de eventos/sesiones de las listas de asistencia (dim_eventos_final.csv).';
comment on column core.evento.evento_canonico_id is
    'Identificador canónico del evento (EV_007, EV_037, …).';
comment on column core.evento.fecha_evento is
    'Fecha del evento; NULL cuando la fuente no la declara (NA).';

create table if not exists core.evento_asistencia (
    evento_canonico_id  text not null references core.evento(evento_canonico_id) on delete cascade,
    actor_uid           uuid not null references core.actores(actor_uid) on delete cascade,
    asistio             boolean not null default true,
    organizacion_id     text,
    cargo               text,
    nombre_original     text,
    dni                 text,
    fuente              text,
    creado_en           timestamptz not null default now(),
    primary key (evento_canonico_id, actor_uid)
);

comment on table core.evento_asistencia is
    'Asistencia de cada actor a una sesión de evento. Una fila por actor y evento.';
comment on column core.evento_asistencia.asistio is
    'true si el actor figura en la lista de asistencia del evento.';

create index if not exists evento_fecha_idx
    on core.evento (fecha_evento);
create index if not exists evento_asistencia_actor_idx
    on core.evento_asistencia (actor_uid);
create index if not exists evento_asistencia_evento_idx
    on core.evento_asistencia (evento_canonico_id);

grant select on core.evento, core.evento_asistencia to avisa_app;

INSERT INTO core.migracion_log (clave, aplicada_en)
VALUES ('105_eventos_asistencia', now())
ON CONFLICT (clave) DO NOTHING;
